import * as XLSX from 'xlsx';
import {
  detectDelimiter,
  detectHisColumns,
  detectMonthYearFromFilename,
  detectPeriodFromFilename,
  extractPeriodFromRowValues,
  getMonthlyReportBaseNames,
  isExcelSpreadsheetFile,
  normalizeHeaderName,
  splitCsvLine,
} from '../services/hisParser';
import {
  detectCatalogTypeFromSheet,
  detectExtraCatalogKeyColumn,
  detectMasterKeyColumn,
  detectOptionalCatalogKeyColumn,
} from '../services/masterParser';
import {
  CONSOLIDADO_GENERAL_HEADERS,
  CONSOLIDADO_HIS_HEADER_ALIASES,
  type NormalizedHeaderIndex,
  buildNormalizedHeaderIndexMap,
  buildPlanoHorizontalDataset,
  computeExactCalendarAge,
  computeGrupoEdad,
  computeSqlDateDiffs,
  findColumnIndex,
  lookupAbrevTipoDoc,
  lookupDescripcionColegio,
  lookupDescripcionCondicion,
  lookupDescripcionEtnia,
  lookupDescripcionFinanciador,
  parseCalendarDate,
} from '../services/minsaSchema';
import {
  ATTENTION_CHUNK_BUCKETS,
  compressJsonPayload,
  hashBucketForPatient,
  type StoredAttentionChunkRecord,
  type StoredFilterFacetRecord,
} from '../services/hisStorageService';
import {
  EXCEL_MAX_DATA_ROWS_PER_SHEET,
  buildMultiSheetStreamingXlsxArrayBuffer,
  buildStreamingXlsxArrayBuffer,
} from './streamingXlsx';
import type {
  ColumnMappingConfig,
  ConsolidatedResult,
  DetectedHisColumns,
  EmptyCatalogNoticeGroup,
  MonthlyConsolidationSummary,
  MonthlyReportFilePart,
  ProcessingProgress,
  StoredPatientSummary,
  ValidationDetailItem,
  ValidationResultItem,
} from '../types/his.types';
import type {
  CatalogWorkbookLoadResult,
  ExtraCatalogType,
  MasterType,
  OptionalCatalogType,
} from '../types/master.types';

const CHUNK_SIZE = 2 * 1024 * 1024; // 2 MB chunks for responsive streaming
const MAX_DETAILS_PER_RULE = 100;

interface MasterMemoryIndex {
  fileName: string;
  sizeBytes: number;
  headers: string[];
  delimiter: string;
  keyColumn: string | null;
  keyIndex: number;
  recordCount: number;
  uniqueCount: number;
  duplicateKeyCount: number;
  exactDuplicateCount: number;
  historyDuplicateCount: number;
  conflictDuplicateCount: number;
  emptyKeyCount: number;
  malformedRowCount: number;
  map: Map<string, string[]>;
  estabMap: Map<string, string[]>;
  numericFallbackMap: Map<string, string[]>;
}

const masterStore: Record<MasterType, MasterMemoryIndex | null> = {
  paciente: null,
  personal: null,
  registrador: null,
};

interface OptionalCatalogMemoryIndex {
  fileName: string;
  sheetName?: string;
  headers: string[];
  normMap: NormalizedHeaderIndex;
  keyColumn: string | null;
  keyIndex: number;
  recordCount: number;
  map: Map<string, string[]>;
  numericFallbackMap: Map<string, string[]>;
}

const optionalCatalogStore: Record<OptionalCatalogType, OptionalCatalogMemoryIndex | null> = {
  establecimiento: null,
  ups: null,
  item: null,
  centro_poblado: null,
  profesion: null,
};

const extraCatalogStore: Record<ExtraCatalogType, OptionalCatalogMemoryIndex | null> = {
  financiador: null,
  etnia: null,
  colegio: null,
  condicion_contrato: null,
  tipo_doc: null,
};

interface WorkerDatasetCache {
  consolidated: { headers: string[]; rows: string[][] };
  observed: { headers: string[]; rows: string[][] };
  errors: { headers: string[]; rows: string[][] };
}

let lastExportCache: WorkerDatasetCache | null = null;

function isHisCollectiveActivityCode(value: string): boolean {
  return /^(APP|AAA)[A-Z0-9]{2,}$/i.test(value.trim());
}

function normalizeJoinKeyBase(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (s.endsWith('.0') && /^\d+\.0$/.test(s)) {
    return s.slice(0, -2);
  }
  return s;
}

function toNumericUnpaddedKey(key: string): string | null {
  if (!/^\d+$/.test(key)) return null;
  return key.replace(/^0+/, '') || '0';
}

function lookupMasterRow(
  index: MasterMemoryIndex,
  rawKey: string,
  estabId?: string
): string[] | undefined {
  const cleanKey = normalizeJoinKeyBase(rawKey);
  if (!cleanKey) return undefined;

  if (estabId && index.estabMap.size > 0) {
    const cleanEst = normalizeJoinKeyBase(estabId);
    if (cleanEst) {
      const compRow = index.estabMap.get(`${cleanKey}|${cleanEst}`);
      if (compRow) return compRow;
    }
  }

  const exact = index.map.get(cleanKey);
  if (exact) return exact;

  const numKey = toNumericUnpaddedKey(cleanKey);
  if (numKey) {
    if (numKey !== cleanKey) {
      const unpaddedExact = index.map.get(numKey);
      if (unpaddedExact) return unpaddedExact;
    }
    return index.numericFallbackMap.get(numKey);
  }

  return undefined;
}

function lookupOptionalCatalogRow(
  index: OptionalCatalogMemoryIndex | null | undefined,
  rawKey: string
): string[] | undefined {
  if (!index) return undefined;
  const cleanKey = normalizeJoinKeyBase(rawKey);
  if (!cleanKey) return undefined;

  const exact = index.map.get(cleanKey) || index.map.get(cleanKey.toUpperCase());
  if (exact) return exact;

  const numKey = toNumericUnpaddedKey(cleanKey);
  if (numKey) {
    if (numKey !== cleanKey) {
      const unpadded = index.map.get(numKey);
      if (unpadded) return unpadded;
    }
    return index.numericFallbackMap.get(numKey);
  }

  return undefined;
}

function splitCsvLineUnquoted(line: string, delimiter: string): string[] {
  return line.split(delimiter).map((c) => c.trim());
}

function splitCsvLineRobust(line: string, delimiter: string, expectedCols: number): string[] {
  const quoted = splitCsvLine(line, delimiter);
  if (expectedCols > 0 && quoted.length !== expectedCols && line.includes('"')) {
    const unquoted = splitCsvLineUnquoted(line, delimiter);
    if (unquoted.length === expectedCols) {
      return unquoted;
    }
  }
  return quoted;
}

type WorkerRequest =
  | {
      requestId: string;
      type: 'INSPECT_HIS_FILE';
      payload: { id: string; file: File };
    }
  | {
      requestId: string;
      type: 'LOAD_MASTER_FILE';
      payload: { masterType: MasterType; file: File };
    }
  | {
      requestId: string;
      type: 'CLEAR_MASTER';
      payload: { masterType: MasterType };
    }
  | {
      requestId: string;
      type: 'VALIDATE_ALL';
      payload: {
        hisFiles: Array<{
          id: string;
          name: string;
          file: File;
          period: string;
          periodKey: string;
          isDuplicate: boolean;
        }>;
        mapping: ColumnMappingConfig;
      };
    }
    | {
        requestId: string;
        type: 'CONSOLIDATE_ALL';
        payload: {
          hisFiles: Array<{
            id: string;
            name: string;
            file: File;
            period: string;
            periodKey: string;
          }>;
          mapping: ColumnMappingConfig;
        };
      }
    | {
        requestId: string;
        type: 'CONSOLIDATE_MONTH_PACKAGE';
        payload: {
          hisFile: {
            id: string;
            name: string;
            file: File;
            period: string;
            periodKey: string;
            year: number;
            month: number;
          };
          mapping: ColumnMappingConfig;
        };
      }
  | {
      requestId: string;
      type: 'EXPORT_XLSX_SHEET';
      payload: {
        rows: Record<string, string>[];
        headers: string[];
        sheetName: string;
        emptyNotice: string;
      };
    }
  | {
      requestId: string;
      type: 'LOAD_OPTIONAL_CATALOG';
      payload: { catalogType: OptionalCatalogType; file: File };
    }
  | {
      requestId: string;
      type: 'LOAD_CATALOG_WORKBOOK';
      payload: { file: File };
    }
  | {
      requestId: string;
      type: 'CLEAR_OPTIONAL_CATALOG';
      payload: { catalogType: OptionalCatalogType };
    }
  | {
      requestId: string;
      type: 'EXPORT_CACHED_DATASET';
      payload: {
        dataset: 'consolidated' | 'horizontal' | 'observed' | 'errors';
        format: 'xlsx' | 'csv';
        sheetName: string;
        emptyNotice: string;
      };
    };

function postProgress(requestId: string, progress: ProcessingProgress) {
  self.postMessage({ requestId, kind: 'PROGRESS', progress });
}

function postSuccess(requestId: string, result: unknown) {
  self.postMessage({ requestId, kind: 'RESULT', result });
}

function postError(requestId: string, error: string) {
  self.postMessage({ requestId, kind: 'ERROR', error });
}

function fnv1aHash(values: string[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < values.length; i++) {
    const s = values[i];
    for (let j = 0; j < s.length; j++) {
      const c = s.charCodeAt(j);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= c + i;
      h2 = Math.imul(h2, 0x01000193);
    }
    h1 ^= 0x1f;
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

async function detectEncoding(file: File): Promise<'utf-8' | 'windows-1252'> {
  const sampleSlice = file.slice(0, Math.min(file.size, 262144));
  const buffer = await sampleSlice.arrayBuffer();
  const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
  const text = utf8Decoder.decode(buffer);
  if (text.includes('\uFFFD')) {
    return 'windows-1252';
  }
  return 'utf-8';
}

async function streamFlatFileRows(
  file: File,
  onHeaders: (headers: string[], delimiter: string) => void,
  onBatch: (rows: string[][], bytesRead: number) => void | Promise<void>
): Promise<{
  totalRows: number;
  rawNonEmptyDataLines: number;
  mergedMultilineRows: number;
  headers: string[];
  delimiter: string;
}> {
  if (isExcelSpreadsheetFile(file.name)) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return {
        totalRows: 0,
        rawNonEmptyDataLines: 0,
        mergedMultilineRows: 0,
        headers: [],
        delimiter: ',',
      };
    }
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: false,
    });

    if (matrix.length === 0) {
      return {
        totalRows: 0,
        rawNonEmptyDataLines: 0,
        mergedMultilineRows: 0,
        headers: [],
        delimiter: ',',
      };
    }

    const headers = (matrix[0] || []).map((cell) => String(cell ?? '').trim());
    const colCount = headers.length;
    onHeaders(headers, ',');

    const batchSize = 5000;
    let totalRows = 0;
    for (let i = 1; i < matrix.length; i += batchSize) {
      const end = Math.min(i + batchSize, matrix.length);
      const slice: string[][] = new Array(end - i);
      for (let r = i; r < end; r++) {
        const rawRow = matrix[r] || [];
        const padded = new Array<string>(colCount);
        for (let c = 0; c < colCount; c++) {
          padded[c] = String(rawRow[c] ?? '').trim();
        }
        slice[r - i] = padded;
      }
      totalRows += slice.length;
      const ratio = Math.min(1, end / Math.max(1, matrix.length));
      await onBatch(slice, Math.round(file.size * ratio));
    }

    return {
      totalRows,
      rawNonEmptyDataLines: totalRows,
      mergedMultilineRows: 0,
      headers,
      delimiter: ',',
    };
  }

  const encoding = await detectEncoding(file);
  const decoder = new TextDecoder(encoding, { fatal: false });

  let offset = 0;
  let carryOver = '';
  let pendingLine = '';
  let pendingSegments = 0;
  let headers: string[] = [];
  let delimiter = ',';
  let headerParsed = false;
  let totalRows = 0;
  let rawNonEmptyDataLines = 0;
  let mergedMultilineRows = 0;
  let isFirstChunk = true;

  const pushLogicalRow = (lineText: string, batch: string[][]) => {
    const cols = splitCsvLineRobust(lineText, delimiter, headers.length);
    batch.push(cols);
  };

  while (offset < file.size) {
    const end = Math.min(offset + CHUNK_SIZE, file.size);
    const chunkBuffer = await file.slice(offset, end).arrayBuffer();
    offset = end;
    const isLast = offset >= file.size;
    let text = decoder.decode(chunkBuffer, { stream: !isLast });

    if (isFirstChunk) {
      text = text.replace(/^\uFEFF/, '');
      isFirstChunk = false;
    }

    const combined = carryOver + text;
    const rawLines =
      !combined.includes('\n') && combined.includes('\r')
        ? combined.split('\r')
        : combined.split(/\r?\n/);

    if (!isLast) {
      carryOver = rawLines.pop() ?? '';
    } else {
      carryOver = '';
    }

    if (!headerParsed) {
      const sampleLines = rawLines.filter((l) => l.trim().length > 0);
      if (sampleLines.length === 0) {
        continue;
      }
      delimiter = detectDelimiter(sampleLines);
      const firstLineIdx = rawLines.findIndex((l) => l.trim().length > 0);
      if (firstLineIdx !== -1) {
        headers = splitCsvLine(rawLines[firstLineIdx], delimiter).map((h) => h.trim());
        headerParsed = true;
        onHeaders(headers, delimiter);
        rawLines.splice(0, firstLineIdx + 1);
      }
    }

    if (headerParsed && rawLines.length > 0) {
      const parsedBatch: string[][] = [];
      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        const hasText = line.trim().length > 0;
        if (hasText) {
          rawNonEmptyDataLines++;
        }
        if (!hasText && !pendingLine) continue;

        if (pendingLine) {
          const standaloneCols = splitCsvLineRobust(line, delimiter, headers.length);
          if (standaloneCols.length === headers.length) {
            pushLogicalRow(pendingLine, parsedBatch);
            pendingLine = '';
            pendingSegments = 0;
            parsedBatch.push(standaloneCols);
            continue;
          }

          const candidate = `${pendingLine} ${line}`;
          const candidateCols = splitCsvLineRobust(candidate, delimiter, headers.length);
          if (candidateCols.length === headers.length) {
            parsedBatch.push(candidateCols);
            mergedMultilineRows++;
            pendingLine = '';
            pendingSegments = 0;
          } else if (candidateCols.length < headers.length && pendingSegments < 5) {
            pendingLine = candidate;
            pendingSegments++;
          } else {
            pushLogicalRow(pendingLine, parsedBatch);
            pendingLine = '';
            pendingSegments = 0;
            if (standaloneCols.length < headers.length) {
              pendingLine = line;
              pendingSegments = 1;
            } else {
              parsedBatch.push(standaloneCols);
            }
          }
        } else {
          const cols = splitCsvLineRobust(line, delimiter, headers.length);
          if (cols.length < headers.length) {
            pendingLine = line;
            pendingSegments = 1;
          } else {
            parsedBatch.push(cols);
          }
        }
      }

      if (isLast && pendingLine) {
        pushLogicalRow(pendingLine, parsedBatch);
        pendingLine = '';
        pendingSegments = 0;
      }

      if (parsedBatch.length > 0) {
        totalRows += parsedBatch.length;
        await onBatch(parsedBatch, offset);
      }
    } else if (isLast && pendingLine) {
      const finalBatch: string[][] = [];
      pushLogicalRow(pendingLine, finalBatch);
      pendingLine = '';
      totalRows += finalBatch.length;
      await onBatch(finalBatch, offset);
    }
  }

  return { totalRows, rawNonEmptyDataLines, mergedMultilineRows, headers, delimiter };
}

async function handleInspectHisFile(requestId: string, id: string, file: File) {
  const filenameMonthYear = detectMonthYearFromFilename(file.name);
  let periodInfo = detectPeriodFromFilename(file.name);
  let headers: string[] = [];
  let delimiter = 'xlsx';
  let estimatedRows = 0;
  let detectedColumns: DetectedHisColumns = detectHisColumns([]);
  let rowDetectedPeriod: { period: string; periodKey: string } | null = null;

  if (isExcelSpreadsheetFile(file.name)) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('El libro Excel no contiene hojas de cálculo.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: false,
    });
    if (matrix.length === 0) {
      throw new Error('El archivo Excel está vacío.');
    }
    headers = (matrix[0] || []).map((cell) => String(cell ?? '').trim());
    estimatedRows = Math.max(0, matrix.length - 1);
    detectedColumns = detectHisColumns(headers);

    if (matrix.length > 1) {
      for (let i = 1; i < Math.min(matrix.length, 25); i++) {
        const rowObj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          rowObj[h] = String((matrix[i] || [])[idx] ?? '').trim();
        });
        const fromRow = extractPeriodFromRowValues(rowObj, detectedColumns);
        if (fromRow) {
          rowDetectedPeriod = fromRow;
          if (!periodInfo) periodInfo = fromRow;
          break;
        }
      }
    }
  } else {
    const sampleSize = Math.min(file.size, 262144); // 256 KB inspection sample
    const encoding = await detectEncoding(file);
    const sampleBuf = await file.slice(0, sampleSize).arrayBuffer();
    const text = new TextDecoder(encoding, { fatal: false })
      .decode(sampleBuf)
      .replace(/^\uFEFF/, '');

    const splitLines =
      !text.includes('\n') && text.includes('\r')
        ? text.split('\r')
        : text.split(/\r?\n/);
    const lines = splitLines.filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      throw new Error('El archivo está vacío o no contiene líneas legibles.');
    }

    delimiter = detectDelimiter(lines);
    headers = splitCsvLine(lines[0], delimiter).map((h) => h.trim());
    if (headers.length === 0 || headers.every((h) => h === '')) {
      throw new Error('No se pudieron identificar encabezados válidos en la primera fila.');
    }
    detectedColumns = detectHisColumns(headers);

    if (file.size <= sampleSize) {
      estimatedRows = Math.max(0, lines.length - 1);
    } else {
      const dataLines = lines.slice(1);
      const dataBytes = dataLines.reduce((acc, l) => acc + l.length + 1, 0);
      const avgLineBytes = dataLines.length > 0 ? dataBytes / dataLines.length : 120;
      const remainingBytes = Math.max(0, file.size - headers.join(delimiter).length);
      estimatedRows = Math.max(dataLines.length, Math.round(remainingBytes / avgLineBytes));
    }

    for (let i = 1; i < Math.min(lines.length, 25); i++) {
      const cells = splitCsvLineRobust(lines[i], delimiter, headers.length);
      const rowObj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        rowObj[h] = cells[idx] ?? '';
      });
      const fromRow = extractPeriodFromRowValues(rowObj, detectedColumns);
      if (fromRow) {
        rowDetectedPeriod = fromRow;
        if (!periodInfo) periodInfo = fromRow;
        break;
      }
    }
  }

  let detectedYear = filenameMonthYear?.year;
  let detectedMonth = filenameMonthYear?.month;
  if (rowDetectedPeriod?.periodKey) {
    const parts = rowDetectedPeriod.periodKey.split('-');
    if (parts.length === 2) {
      if (!detectedYear) detectedYear = parseInt(parts[0], 10);
      if (!detectedMonth) detectedMonth = parseInt(parts[1], 10);
    }
  }

  postSuccess(requestId, {
    id,
    headers,
    delimiter,
    estimatedRows,
    detectedColumns,
    period: periodInfo?.period ?? 'No identificado',
    periodKey: periodInfo?.periodKey ?? 'Sin período',
    detectedYear,
    detectedMonth,
    contentPeriodKey: rowDetectedPeriod?.periodKey,
  });
}

async function handleLoadMasterFile(requestId: string, masterType: MasterType, file: File) {
  masterStore[masterType] = null;

  let headers: string[] = [];
  let delimiter = ',';
  let keyColumn: string | null = null;
  let keyIndex = -1;
  let fechaAltaIdx = -1;
  let fechaBajaIdx = -1;
  let fechaModIdx = -1;
  let estabIdx = -1;
  let recordCount = 0;
  let duplicateKeyCount = 0;
  let exactDuplicateCount = 0;
  let historyDuplicateCount = 0;
  let conflictDuplicateCount = 0;
  let emptyKeyCount = 0;
  let malformedRowCount = 0;
  const map = new Map<string, string[]>();
  const estabMap = new Map<string, string[]>();
  const numericFallbackMap = new Map<string, string[]>();
  const issues: string[] = [];
  const infoNotes: string[] = [];

  const shouldPreferCandidateRow = (existing: string[], candidate: string[]): boolean => {
    if (fechaBajaIdx >= 0) {
      const existingBaja = (existing[fechaBajaIdx] ?? '').trim();
      const candidateBaja = (candidate[fechaBajaIdx] ?? '').trim();
      if (existingBaja && !candidateBaja) return true;
      if (!existingBaja && candidateBaja) return false;
    }
    if (fechaAltaIdx >= 0) {
      const existingAlta = (existing[fechaAltaIdx] ?? '').trim();
      const candidateAlta = (candidate[fechaAltaIdx] ?? '').trim();
      if (candidateAlta > existingAlta) return true;
      if (candidateAlta < existingAlta) return false;
    }
    if (fechaModIdx >= 0) {
      const existingMod = (existing[fechaModIdx] ?? '').trim();
      const candidateMod = (candidate[fechaModIdx] ?? '').trim();
      if (candidateMod > existingMod) return true;
    }
    return false;
  };

  await streamFlatFileRows(
    file,
    (detectedHeaders, detectedDelimiter) => {
      headers = detectedHeaders;
      delimiter = detectedDelimiter;
      keyColumn = detectMasterKeyColumn(masterType, headers);
      keyIndex = keyColumn ? headers.indexOf(keyColumn) : -1;

      const normIdx = buildNormalizedHeaderIndexMap(headers);
      fechaAltaIdx = findColumnIndex(normIdx, ['fecha_alta', 'fec_alta']);
      fechaBajaIdx = findColumnIndex(normIdx, ['fecha_baja', 'fec_baja']);
      fechaModIdx = findColumnIndex(normIdx, ['fecha_modificacion', 'fec_modificacion']);
      estabIdx = findColumnIndex(normIdx, ['id_establecimiento', 'cod_establecimiento']);
    },
    (rows, bytesRead) => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        recordCount++;

        if (row.length !== headers.length) {
          malformedRowCount++;
        }

        if (keyIndex >= 0) {
          const keyVal = normalizeJoinKeyBase(row[keyIndex] ?? '');
          if (!keyVal) {
            emptyKeyCount++;
          } else {
            if (masterType !== 'paciente' && estabIdx >= 0) {
              const estVal = normalizeJoinKeyBase(row[estabIdx] ?? '');
              if (estVal) {
                const compKey = `${keyVal}|${estVal}`;
                const existingComp = estabMap.get(compKey);
                if (!existingComp || shouldPreferCandidateRow(existingComp, row)) {
                  estabMap.set(compKey, row);
                }
              }
            }

            const existing = map.get(keyVal);
            if (existing) {
              duplicateKeyCount++;
              let isExact = existing.length === row.length;
              let onlyHistoryDiff = true;

              for (let c = 0; c < Math.max(existing.length, row.length); c++) {
                if ((existing[c] ?? '') !== (row[c] ?? '')) {
                  isExact = false;
                  if (
                    c !== fechaAltaIdx &&
                    c !== fechaBajaIdx &&
                    c !== fechaModIdx &&
                    c !== estabIdx
                  ) {
                    onlyHistoryDiff = false;
                  }
                }
              }

              if (isExact) {
                exactDuplicateCount++;
              } else if (onlyHistoryDiff) {
                historyDuplicateCount++;
                if (shouldPreferCandidateRow(existing, row)) {
                  map.set(keyVal, row);
                }
              } else {
                conflictDuplicateCount++;
                if (shouldPreferCandidateRow(existing, row)) {
                  map.set(keyVal, row);
                }
              }
            } else {
              map.set(keyVal, row);
            }

            const numKey = toNumericUnpaddedKey(keyVal);
            if (numKey && numKey !== keyVal && !numericFallbackMap.has(numKey)) {
              numericFallbackMap.set(numKey, map.get(keyVal) ?? row);
            }
          }
        }
      }

      const percent = file.size > 0 ? Math.min(99, Math.round((bytesRead / file.size) * 100)) : 50;
      postProgress(requestId, {
        phase: 'validating',
        percent,
        currentFile: file.name,
        processedFiles: 0,
        totalFiles: 1,
        processedBytes: bytesRead,
        totalBytes: file.size,
        processedRows: recordCount,
        pendingRows: 0,
        errorsFound: malformedRowCount + emptyKeyCount,
        warningsFound: conflictDuplicateCount,
      });
    }
  );

  if (headers.length === 0) {
    issues.push('El archivo no contiene encabezados válidos.');
  }
  if (recordCount === 0) {
    issues.push('El archivo maestro no contiene registros de datos.');
  }
  if (!keyColumn || keyIndex === -1) {
    issues.push(
      `No se detectó la columna clave identificadora para ${masterType}. Verifica el encabezado del archivo.`
    );
  }
  if (emptyKeyCount > 0) {
    issues.push(`Se encontraron ${emptyKeyCount} registros con clave identificadora vacía.`);
  }
  if (malformedRowCount > 0) {
    issues.push(
      `Se detectaron ${malformedRowCount} filas con cantidad de columnas distinta al encabezado.`
    );
  }
  if (conflictDuplicateCount > 0) {
    issues.push(
      `Se detectaron ${conflictDuplicateCount} claves duplicadas con datos personales distintos (se prioriza el registro vigente).`
    );
  }

  if (exactDuplicateCount > 0) {
    infoNotes.push(
      `${exactDuplicateCount.toLocaleString('es-PE')} fila(s) idéntica(s) repetida(s) en el origen depurada(s) automáticamente.`
    );
  }
  if (historyDuplicateCount > 0) {
    infoNotes.push(
      `${historyDuplicateCount.toLocaleString('es-PE')} registro(s) históricos de alta/baja consolidados conservando el vigente.`
    );
  }

  masterStore[masterType] = {
    fileName: file.name,
    sizeBytes: file.size,
    headers,
    delimiter,
    keyColumn,
    keyIndex,
    recordCount,
    uniqueCount: map.size,
    duplicateKeyCount,
    exactDuplicateCount,
    historyDuplicateCount,
    conflictDuplicateCount,
    emptyKeyCount,
    malformedRowCount,
    map,
    estabMap,
    numericFallbackMap,
  };

  postSuccess(requestId, {
    masterType,
    headers,
    delimiter,
    recordCount,
    uniqueCount: map.size,
    keyColumn,
    duplicateKeyCount,
    exactDuplicateCount,
    historyDuplicateCount,
    emptyKeyCount,
    malformedRowCount,
    issues,
    infoNotes,
  });
}

async function handleValidateAll(
  requestId: string,
  hisFiles: Array<{
    id: string;
    name: string;
    file: File;
    period: string;
    periodKey: string;
    isDuplicate: boolean;
  }>,
  mapping: ColumnMappingConfig
) {
  const results: ValidationResultItem[] = [];

  // 1. Mandatory Masters check
  const masterTypes: Array<{ type: MasterType; expected: string }> = [
    { type: 'paciente', expected: 'Maestro_Paciente.csv' },
    { type: 'personal', expected: 'Maestro_Personal.csv' },
    { type: 'registrador', expected: 'Maestro_Registrador.csv' },
  ];

  const missingMasters = masterTypes.filter((m) => !masterStore[m.type]);
  if (missingMasters.length > 0) {
    results.push({
      id: 'VAL-MAESTROS-OBLIGATORIOS',
      code: 'MAE-001',
      category: 'Maestros',
      targetFile: missingMasters.map((m) => m.expected).join(', '),
      ruleName: 'Presencia de los 3 maestros obligatorios',
      severity: 'ROJO',
      summary: `Faltan ${missingMasters.length} maestro(s) obligatorio(s): ${missingMasters
        .map((m) => m.expected)
        .join(', ')}.`,
      affectedCount: missingMasters.length,
      recommendation: 'Cargue los 3 archivos maestros obligatorios en la Sección 2 antes de consolidar.',
      details: missingMasters.map((m) => ({
        file: m.expected,
        reason: 'Archivo maestro obligatorio no cargado en memoria.',
      })),
    });
  } else {
    results.push({
      id: 'VAL-MAESTROS-OBLIGATORIOS',
      code: 'MAE-001',
      category: 'Maestros',
      targetFile: '3 Maestros cargados',
      ruleName: 'Presencia de los 3 maestros obligatorios',
      severity: 'VERDE',
      summary: 'Los 3 archivos maestros obligatorios están cargados e indexados.',
      affectedCount: 0,
      details: masterTypes.map((m) => {
        const idx = masterStore[m.type]!;
        return {
          file: idx.fileName,
          reason: `${idx.recordCount.toLocaleString('es-PE')} registros indexados por columna "${
            idx.keyColumn ?? 'N/A'
          }".`,
        };
      }),
    });
  }

  // 2. Integrity of each loaded Master
  for (const m of masterTypes) {
    const idx = masterStore[m.type];
    if (!idx) continue;

    if (idx.recordCount === 0 || !idx.keyColumn) {
      results.push({
        id: `VAL-MAE-INT-${m.type}`,
        code: `MAE-INT-${m.type.toUpperCase()}`,
        category: 'Integridad',
        targetFile: idx.fileName,
        ruleName: `Integridad estructural de ${m.expected}`,
        severity: 'ROJO',
        summary:
          idx.recordCount === 0
            ? 'El archivo maestro no contiene registros.'
            : `No se encontró columna clave identificadora en ${idx.fileName}.`,
        affectedCount: 1,
        recommendation: `Verifique que ${idx.fileName} tenga encabezados válidos y al menos una columna clave.`,
        details: [
          {
            file: idx.fileName,
            reason: `Encabezados detectados: ${idx.headers.slice(0, 8).join(', ')}`,
          },
        ],
      });
    } else if (idx.conflictDuplicateCount > 0 || idx.emptyKeyCount > 0 || idx.malformedRowCount > 0) {
      const totalIssues = idx.conflictDuplicateCount + idx.emptyKeyCount + idx.malformedRowCount;
      results.push({
        id: `VAL-MAE-INT-${m.type}`,
        code: `MAE-INT-${m.type.toUpperCase()}`,
        category: 'Integridad',
        targetFile: idx.fileName,
        ruleName: `Integridad de registros en ${m.expected}`,
        severity: 'AMBAR',
        summary: `Claves en conflicto: ${idx.conflictDuplicateCount}, claves vacías: ${idx.emptyKeyCount}, filas desalineadas: ${idx.malformedRowCount}.`,
        affectedCount: totalIssues,
        recommendation: 'Revise los registros observados en el archivo maestro de origen.',
        details: [
          {
            file: idx.fileName,
            column: idx.keyColumn,
            reason: `Total filas: ${idx.recordCount}. Únicos indexados: ${idx.uniqueCount}. Conflictos: ${idx.conflictDuplicateCount}. Vacíos: ${idx.emptyKeyCount}. Columnas inconsistentes: ${idx.malformedRowCount}.`,
          },
        ],
      });
    } else {
      const dedupDetails: string[] = [];
      if (idx.exactDuplicateCount > 0) {
        dedupDetails.push(`${idx.exactDuplicateCount.toLocaleString('es-PE')} filas idénticas depuradas`);
      }
      if (idx.historyDuplicateCount > 0) {
        dedupDetails.push(`${idx.historyDuplicateCount.toLocaleString('es-PE')} historiales alta/baja consolidados`);
      }
      const extraNote = dedupDetails.length > 0 ? ` (${dedupDetails.join(', ')})` : '';
      results.push({
        id: `VAL-MAE-INT-${m.type}`,
        code: `MAE-INT-${m.type.toUpperCase()}`,
        category: 'Integridad',
        targetFile: idx.fileName,
        ruleName: `Integridad de registros en ${m.expected}`,
        severity: 'VERDE',
        summary: `${idx.uniqueCount.toLocaleString('es-PE')} registros únicos indexados correctamente${extraNote}.`,
        affectedCount: 0,
        details: [],
      });
    }
  }

  // 3. Check HIS files presence
  if (hisFiles.length === 0) {
    results.push({
      id: 'VAL-HIS-PRESENCIA',
      code: 'HIS-001',
      category: 'Archivos HIS',
      targetFile: 'Lista de archivos HIS',
      ruleName: 'Archivos planos HIS cargados',
      severity: 'ROJO',
      summary: 'No se ha cargado ningún archivo plano HIS para validar o consolidar.',
      affectedCount: 1,
      recommendation: 'Cargue al menos un archivo plano HIS en la Sección 1.',
      details: [],
    });
    postSuccess(requestId, results);
    return;
  }

  const duplicateFiles = hisFiles.filter((f) => f.isDuplicate);
  if (duplicateFiles.length > 0) {
    results.push({
      id: 'VAL-HIS-ARCHIVOS-DUP',
      code: 'HIS-DUP-FILE',
      category: 'Duplicados',
      targetFile: duplicateFiles.map((d) => d.name).join(', '),
      ruleName: 'Detección de archivos HIS duplicados en la cola',
      severity: 'AMBAR',
      summary: `Se detectaron ${duplicateFiles.length} archivo(s) con nombre/tamaño o período potencialmente duplicado.`,
      affectedCount: duplicateFiles.length,
      recommendation: 'Verifique si los archivos corresponden al mismo período antes de generar el consolidado.',
      details: duplicateFiles.map((d) => ({
        file: d.name,
        reason: `Período: ${d.period}`,
      })),
    });
  }

  // Stream every HIS file for deep structural + key cross-reference checks
  const totalBytes = hisFiles.reduce((acc, f) => acc + f.file.size, 0);
  let processedBytesGlobal = 0;
  let totalRowsGlobal = 0;

  const schemaState: { baselineHeaders: string[] | null } = { baselineHeaders: null };
  const schemaMismatches: ValidationDetailItem[] = [];
  const malformedRows: ValidationDetailItem[] = [];
  let malformedTotal = 0;

  const emptyKeyDetails: ValidationDetailItem[] = [];
  let emptyKeyTotal = 0;

  const duplicateRowDetails: ValidationDetailItem[] = [];
  let duplicateRowTotal = 0;
  const seenRowHashes = new Set<string>();

  const unmatchedPatientDetails: ValidationDetailItem[] = [];
  let unmatchedPatientTotal = 0;
  let collectiveActivityTotal = 0;

  const unmatchedPersonnelDetails: ValidationDetailItem[] = [];
  let unmatchedPersonnelTotal = 0;

  const unmatchedRegistrarDetails: ValidationDetailItem[] = [];
  let unmatchedRegistrarTotal = 0;

  const pacMasterIdx = masterStore.paciente;
  const perMasterIdx = masterStore.personal;
  const regMasterIdx = masterStore.registrador;

  for (let fileIdx = 0; fileIdx < hisFiles.length; fileIdx++) {
    const his = hisFiles[fileIdx];
    let fileHeaders: string[] = [];
    let rowNumberInFile = 0;

    let patIdx = -1;
    let perIdx = -1;
    let regIdx = -1;
    let dateIdx = -1;
    let estIdx = -1;

    await streamFlatFileRows(
      his.file,
      (headers) => {
        fileHeaders = headers;
        if (!schemaState.baselineHeaders) {
          schemaState.baselineHeaders = headers;
        } else if (
          headers.length !== schemaState.baselineHeaders.length ||
          headers.some(
            (h, i) =>
              h.trim().toLowerCase() !== schemaState.baselineHeaders![i].trim().toLowerCase()
          )
        ) {
          schemaMismatches.push({
            file: his.name,
            reason: `Encabezados (${headers.length} cols) difieren del archivo base (${schemaState.baselineHeaders.length} cols).`,
          });
        }

        const autoDetected = detectHisColumns(headers);
        const patCol = mapping.hisPatientColumn || autoDetected.patientKey;
        const perCol = mapping.hisPersonnelColumn || autoDetected.personnelKey;
        const regCol = mapping.hisRegistrarColumn || autoDetected.registrarKey;
        const dateCol = mapping.hisDateColumn || autoDetected.dateKey;

        patIdx = patCol ? headers.indexOf(patCol) : -1;
        perIdx = perCol ? headers.indexOf(perCol) : -1;
        regIdx = regCol ? headers.indexOf(regCol) : -1;
        dateIdx = dateCol ? headers.indexOf(dateCol) : -1;
        estIdx = findColumnIndex(buildNormalizedHeaderIndexMap(headers), [
          'id_establecimiento',
          'cod_establecimiento',
        ]);
      },
      (rows, fileBytesRead) => {
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          rowNumberInFile++;
          totalRowsGlobal++;

          if (row.length !== fileHeaders.length) {
            malformedTotal++;
            if (malformedRows.length < MAX_DETAILS_PER_RULE) {
              malformedRows.push({
                file: his.name,
                rowNumber: rowNumberInFile,
                reason: `Se esperaban ${fileHeaders.length} columnas, se encontraron ${row.length}.`,
              });
            }
          }

          // Duplicate exact row check via compact hash
          const hash = fnv1aHash(row);
          if (seenRowHashes.has(hash)) {
            duplicateRowTotal++;
            if (duplicateRowDetails.length < MAX_DETAILS_PER_RULE) {
              duplicateRowDetails.push({
                file: his.name,
                rowNumber: rowNumberInFile,
                reason: 'Registro exactamente duplicado respecto a una fila ya procesada.',
              });
            }
          } else {
            seenRowHashes.add(hash);
          }

          const estVal = estIdx >= 0 ? row[estIdx] ?? '' : '';

          // Empty key checks
          if (patIdx >= 0 && !(row[patIdx] ?? '').trim()) {
            emptyKeyTotal++;
            if (emptyKeyDetails.length < MAX_DETAILS_PER_RULE) {
              emptyKeyDetails.push({
                file: his.name,
                rowNumber: rowNumberInFile,
                column: fileHeaders[patIdx],
                reason: 'Identificador de paciente vacío.',
              });
            }
          } else if (patIdx >= 0 && pacMasterIdx) {
            const patVal = (row[patIdx] ?? '').trim();
            if (patVal && !lookupMasterRow(pacMasterIdx, patVal)) {
              if (isHisCollectiveActivityCode(patVal)) {
                collectiveActivityTotal++;
              } else {
                unmatchedPatientTotal++;
                if (unmatchedPatientDetails.length < MAX_DETAILS_PER_RULE) {
                  unmatchedPatientDetails.push({
                    file: his.name,
                    rowNumber: rowNumberInFile,
                    column: fileHeaders[patIdx],
                    value: patVal,
                    reason: 'Identificador no encontrado en Maestro_Paciente.',
                  });
                }
              }
            }
          }

          if (perIdx >= 0 && !(row[perIdx] ?? '').trim()) {
            emptyKeyTotal++;
            if (emptyKeyDetails.length < MAX_DETAILS_PER_RULE) {
              emptyKeyDetails.push({
                file: his.name,
                rowNumber: rowNumberInFile,
                column: fileHeaders[perIdx],
                reason: 'Identificador de personal vacío.',
              });
            }
          } else if (perIdx >= 0 && perMasterIdx) {
            const perVal = (row[perIdx] ?? '').trim();
            if (perVal && !lookupMasterRow(perMasterIdx, perVal, estVal)) {
              unmatchedPersonnelTotal++;
              if (unmatchedPersonnelDetails.length < MAX_DETAILS_PER_RULE) {
                unmatchedPersonnelDetails.push({
                  file: his.name,
                  rowNumber: rowNumberInFile,
                  column: fileHeaders[perIdx],
                  value: perVal,
                  reason: 'Identificador no encontrado en Maestro_Personal.',
                });
              }
            }
          }

          if (regIdx >= 0 && !(row[regIdx] ?? '').trim()) {
            emptyKeyTotal++;
            if (emptyKeyDetails.length < MAX_DETAILS_PER_RULE) {
              emptyKeyDetails.push({
                file: his.name,
                rowNumber: rowNumberInFile,
                column: fileHeaders[regIdx],
                reason: 'Identificador de registrador vacío.',
              });
            }
          } else if (regIdx >= 0 && regMasterIdx) {
            const regVal = (row[regIdx] ?? '').trim();
            if (regVal && !lookupMasterRow(regMasterIdx, regVal, estVal)) {
              unmatchedRegistrarTotal++;
              if (unmatchedRegistrarDetails.length < MAX_DETAILS_PER_RULE) {
                unmatchedRegistrarDetails.push({
                  file: his.name,
                  rowNumber: rowNumberInFile,
                  column: fileHeaders[regIdx],
                  value: regVal,
                  reason: 'Identificador no encontrado en Maestro_Registrador.',
                });
              }
            }
          }

          if (dateIdx >= 0 && !(row[dateIdx] ?? '').trim()) {
            emptyKeyTotal++;
            if (emptyKeyDetails.length < MAX_DETAILS_PER_RULE) {
              emptyKeyDetails.push({
                file: his.name,
                rowNumber: rowNumberInFile,
                column: fileHeaders[dateIdx],
                reason: 'Fecha de atención vacía.',
              });
            }
          }
        }

        const currentGlobalBytes = processedBytesGlobal + fileBytesRead;
        const percent = totalBytes > 0 ? Math.min(99, Math.round((currentGlobalBytes / totalBytes) * 100)) : 50;
        postProgress(requestId, {
          phase: 'validating',
          percent,
          currentFile: his.name,
          processedFiles: fileIdx,
          totalFiles: hisFiles.length,
          processedBytes: currentGlobalBytes,
          totalBytes,
          processedRows: totalRowsGlobal,
          pendingRows: 0,
          errorsFound: malformedTotal,
          warningsFound:
            duplicateRowTotal +
            emptyKeyTotal +
            unmatchedPatientTotal +
            unmatchedPersonnelTotal +
            unmatchedRegistrarTotal,
        });
      }
    );

    processedBytesGlobal += his.file.size;
  }

  // Build structured validation table entries
  results.push({
    id: 'VAL-HIS-COMPATIBILIDAD',
    code: 'EST-001',
    category: 'Compatibilidad',
    targetFile: `${hisFiles.length} archivo(s) HIS`,
    ruleName: 'Homogeneidad de columnas entre períodos HIS',
    severity: schemaMismatches.length > 0 ? 'AMBAR' : 'VERDE',
    summary:
      schemaMismatches.length > 0
        ? `${schemaMismatches.length} archivo(s) presentan diferencias en la estructura de encabezados.`
        : `Todos los archivos HIS comparten una estructura compatible (${schemaState.baselineHeaders?.length ?? 0} columnas).`,
    affectedCount: schemaMismatches.length,
    recommendation:
      schemaMismatches.length > 0
        ? 'Verifique si los meses cargados provienen de versiones distintas de exportación HIS.'
        : undefined,
    details: schemaMismatches,
  });

  const allRowsMalformed = totalRowsGlobal === 0 || malformedTotal === totalRowsGlobal;
  results.push({
    id: 'VAL-HIS-ESTRUCTURA',
    code: 'EST-002',
    category: 'Estructura',
    targetFile: 'Todos los archivos HIS',
    ruleName: 'Integridad de columnas por fila',
    severity: malformedTotal === 0 ? 'VERDE' : allRowsMalformed ? 'ROJO' : 'AMBAR',
    summary:
      malformedTotal > 0
        ? allRowsMalformed
          ? `Ninguna fila coincide con la cantidad de columnas del encabezado (${malformedTotal.toLocaleString('es-PE')} filas).`
          : `${malformedTotal.toLocaleString('es-PE')} fila(s) presentan un número incorrecto de columnas (se enviarán al Archivo de errores sin bloquear la consolidación).`
        : `${totalRowsGlobal.toLocaleString('es-PE')} registros evaluados con estructura de columnas íntegra.`,
    affectedCount: malformedTotal,
    recommendation:
      malformedTotal > 0
        ? allRowsMalformed
          ? 'Verifique el delimitador y la estructura de encabezados del archivo antes de consolidar.'
          : 'Las filas desalineadas se exportarán por separado en el Archivo de errores.'
        : undefined,
    details: malformedRows,
  });

  results.push({
    id: 'VAL-HIS-VACIOS',
    code: 'INT-001',
    category: 'Integridad',
    targetFile: 'Campos clave HIS',
    ruleName: 'Campos obligatorios o claves no vacías',
    severity: emptyKeyTotal > 0 ? 'AMBAR' : 'VERDE',
    summary:
      emptyKeyTotal > 0
        ? `${emptyKeyTotal.toLocaleString('es-PE')} campo(s) clave o fecha vacíos (se registrarán en Observados).`
        : 'Sin campos vacíos en las columnas identificadoras mapeadas.',
    affectedCount: emptyKeyTotal,
    recommendation:
      emptyKeyTotal > 0 ? 'Revise los registros observados al finalizar la consolidación.' : undefined,
    details: emptyKeyDetails,
  });

  results.push({
    id: 'VAL-HIS-DUPLICADOS',
    code: 'DUP-001',
    category: 'Duplicados',
    targetFile: 'Registros HIS',
    ruleName: 'Detección de filas duplicadas entre períodos/archivos',
    severity: duplicateRowTotal > 0 ? 'AMBAR' : 'VERDE',
    summary:
      duplicateRowTotal > 0
        ? `${duplicateRowTotal.toLocaleString('es-PE')} registro(s) duplicados detectados (se conservarán como Observados).`
        : 'No se encontraron registros duplicados exactos.',
    affectedCount: duplicateRowTotal,
    recommendation:
      duplicateRowTotal > 0
        ? 'Confirme si los períodos cargados contienen atenciones repetidas.'
        : undefined,
    details: duplicateRowDetails,
  });

  const totalUnmatched = unmatchedPatientTotal + unmatchedPersonnelTotal + unmatchedRegistrarTotal;
  const unmatchedDetails = [
    ...unmatchedPatientDetails.slice(0, 34),
    ...unmatchedPersonnelDetails.slice(0, 33),
    ...unmatchedRegistrarDetails.slice(0, 33),
  ];

  const collectiveNote =
    collectiveActivityTotal > 0
      ? ` Incluye ${collectiveActivityTotal.toLocaleString('es-PE')} atenciones colectivas APP/AAA reconocidas.`
      : '';

  results.push({
    id: 'VAL-CRUCE-MAESTROS',
    code: 'MAE-CRU-001',
    category: 'Cruce de Identificadores',
    targetFile: 'HIS ↔ Maestros',
    ruleName: 'Cruce de identificadores contra los 3 Maestros',
    severity: totalUnmatched > 0 ? 'AMBAR' : 'VERDE',
    summary:
      totalUnmatched > 0
        ? `No reconocidos — Paciente: ${unmatchedPatientTotal}, Personal: ${unmatchedPersonnelTotal}, Registrador: ${unmatchedRegistrarTotal}.${collectiveNote}`
        : `Todos los identificadores nominales coinciden con los 3 maestros actuales.${collectiveNote}`,
    affectedCount: totalUnmatched,
    recommendation:
      totalUnmatched > 0
        ? 'Los registros con identificadores no reconocidos se incluirán en el archivo de Observados sin eliminarse.'
        : undefined,
    details: unmatchedDetails,
  });

  postSuccess(requestId, results);
}

function indexCatalogMatrixRows(
  headers: string[],
  rows: string[][],
  keyColumn: string | null,
  fileName: string,
  sheetName?: string
): OptionalCatalogMemoryIndex {
  const keyIndex = keyColumn ? headers.indexOf(keyColumn) : -1;
  const map = new Map<string, string[]>();
  const numericFallbackMap = new Map<string, string[]>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (keyIndex < 0) continue;
    const keyVal = normalizeJoinKeyBase(row[keyIndex] ?? '');
    if (!keyVal) continue;
    if (!map.has(keyVal)) {
      map.set(keyVal, row);
    }
    const upper = keyVal.toUpperCase();
    if (upper !== keyVal && !map.has(upper)) {
      map.set(upper, row);
    }
    const numKey = toNumericUnpaddedKey(keyVal);
    if (numKey && !numericFallbackMap.has(numKey)) {
      numericFallbackMap.set(numKey, row);
    }
  }

  return {
    fileName,
    sheetName,
    headers,
    normMap: buildNormalizedHeaderIndexMap(headers),
    keyColumn,
    keyIndex,
    recordCount: rows.length,
    map,
    numericFallbackMap,
  };
}

function parseSheetMatrixAsStringRows(sheet: XLSX.WorkSheet): {
  headers: string[];
  rows: string[][];
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: false,
  });
  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }
  const headers = (matrix[0] || []).map((cell) => String(cell ?? '').trim());
  const colCount = headers.length;
  const rows: string[][] = [];
  for (let r = 1; r < matrix.length; r++) {
    const rawRow = matrix[r] || [];
    const padded = new Array<string>(colCount);
    let hasValue = false;
    for (let c = 0; c < colCount; c++) {
      const v = String(rawRow[c] ?? '').trim();
      padded[c] = v;
      if (v) hasValue = true;
    }
    if (hasValue) rows.push(padded);
  }
  return { headers, rows };
}

async function handleLoadOptionalCatalog(
  requestId: string,
  catalogType: OptionalCatalogType,
  file: File
) {
  optionalCatalogStore[catalogType] = null;

  if (isExcelSpreadsheetFile(file.name)) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
    if (workbook.SheetNames.length === 0) {
      throw new Error(`El archivo Excel ${file.name} no contiene hojas.`);
    }

    let chosenSheetName = workbook.SheetNames[0];
    let chosenParsed = parseSheetMatrixAsStringRows(workbook.Sheets[chosenSheetName]);

    // If multi-sheet workbook, find the sheet matching the requested catalogType
    if (workbook.SheetNames.length > 1) {
      for (const sName of workbook.SheetNames) {
        const parsed = parseSheetMatrixAsStringRows(workbook.Sheets[sName]);
        if (parsed.headers.length === 0 || parsed.rows.length === 0) continue;
        const detected = detectCatalogTypeFromSheet(sName, parsed.headers);
        if (detected?.kind === 'optional' && detected.type === catalogType) {
          chosenSheetName = sName;
          chosenParsed = parsed;
          break;
        }
      }
    }

    const keyColumn = detectOptionalCatalogKeyColumn(catalogType, chosenParsed.headers);
    if (chosenParsed.headers.length === 0 || chosenParsed.rows.length === 0 || !keyColumn) {
      throw new Error(`El catálogo ${file.name} no tiene encabezados o registros válidos.`);
    }

    const index = indexCatalogMatrixRows(
      chosenParsed.headers,
      chosenParsed.rows,
      keyColumn,
      file.name,
      chosenSheetName
    );
    optionalCatalogStore[catalogType] = index;

    postSuccess(requestId, {
      catalogType,
      recordCount: index.map.size,
      keyColumn,
      sheetName: chosenSheetName,
    });
    return;
  }

  let headers: string[] = [];
  let keyColumn: string | null = null;
  let keyIndex = -1;
  let recordCount = 0;
  const map = new Map<string, string[]>();
  const numericFallbackMap = new Map<string, string[]>();

  await streamFlatFileRows(
    file,
    (detectedHeaders) => {
      headers = detectedHeaders;
      keyColumn = detectOptionalCatalogKeyColumn(catalogType, headers);
      keyIndex = keyColumn ? headers.indexOf(keyColumn) : -1;
    },
    (rows) => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        recordCount++;
        if (keyIndex >= 0) {
          const keyVal = normalizeJoinKeyBase(row[keyIndex] ?? '');
          if (keyVal) {
            if (!map.has(keyVal)) {
              map.set(keyVal, row);
            }
            const upper = keyVal.toUpperCase();
            if (upper !== keyVal && !map.has(upper)) {
              map.set(upper, row);
            }
            const numKey = toNumericUnpaddedKey(keyVal);
            if (numKey && !numericFallbackMap.has(numKey)) {
              numericFallbackMap.set(numKey, row);
            }
          }
        }
      }
    }
  );

  if (headers.length === 0 || recordCount === 0 || keyIndex < 0) {
    throw new Error(`El catálogo ${file.name} no tiene encabezados o registros válidos.`);
  }

  optionalCatalogStore[catalogType] = {
    fileName: file.name,
    headers,
    normMap: buildNormalizedHeaderIndexMap(headers),
    keyColumn,
    keyIndex,
    recordCount,
    map,
    numericFallbackMap,
  };

  postSuccess(requestId, {
    catalogType,
    recordCount: map.size,
    keyColumn,
  });
}

async function handleLoadCatalogWorkbook(requestId: string, file: File) {
  if (!isExcelSpreadsheetFile(file.name)) {
    throw new Error(
      `El archivo "${file.name}" debe ser un libro de Excel (.xlsx, .xlsm, .xlsb o .xls) con las hojas de catálogos.`
    );
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  if (workbook.SheetNames.length === 0) {
    throw new Error(`El libro "${file.name}" no contiene hojas de cálculo.`);
  }

  const loadedCatalogs: CatalogWorkbookLoadResult['loadedCatalogs'] = [];
  const extraTablesLoaded: CatalogWorkbookLoadResult['extraTablesLoaded'] = [];
  const skippedSheets: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      skippedSheets.push(sheetName);
      continue;
    }

    const { headers, rows } = parseSheetMatrixAsStringRows(sheet);
    if (headers.length === 0 || rows.length === 0) {
      skippedSheets.push(sheetName);
      continue;
    }

    const detected = detectCatalogTypeFromSheet(sheetName, headers);
    if (!detected) {
      skippedSheets.push(sheetName);
      continue;
    }

    if (detected.kind === 'optional') {
      const keyColumn = detectOptionalCatalogKeyColumn(detected.type, headers);
      if (!keyColumn) {
        skippedSheets.push(sheetName);
        continue;
      }
      const index = indexCatalogMatrixRows(headers, rows, keyColumn, file.name, sheetName);
      optionalCatalogStore[detected.type] = index;
      loadedCatalogs.push({
        catalogType: detected.type,
        sheetName,
        recordCount: index.map.size,
        keyColumn,
      });
    } else {
      const keyColumn = detectExtraCatalogKeyColumn(detected.type, headers);
      if (!keyColumn) {
        skippedSheets.push(sheetName);
        continue;
      }
      const index = indexCatalogMatrixRows(headers, rows, keyColumn, file.name, sheetName);
      extraCatalogStore[detected.type] = index;
      extraTablesLoaded.push({
        tableType: detected.type,
        sheetName,
        recordCount: index.map.size,
      });
    }
  }

  if (loadedCatalogs.length === 0 && extraTablesLoaded.length === 0) {
    throw new Error(
      `No se reconocieron catálogos HIS-MINSA en las hojas de "${file.name}" (${workbook.SheetNames.join(
        ', '
      )}). Verifica que cada hoja tenga encabezados o nombres como Establecimientos, UPS, Items/CIE, Centros Poblados o Profesiones.`
    );
  }

  const result: CatalogWorkbookLoadResult = {
    fileName: file.name,
    sizeBytes: file.size,
    totalSheets: workbook.SheetNames.length,
    loadedCatalogs,
    extraTablesLoaded,
    skippedSheets,
  };

  postSuccess(requestId, result);
}

function escapeCsvCell(value: string): string {
  if (!value) return '';
  if (
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function buildCsvArrayBuffer(
  headers: string[],
  rows: string[][],
  emptyNotice: string
): ArrayBuffer {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [encoder.encode('\uFEFF')];

  if (rows.length === 0 && headers.length === 0) {
    chunks.push(encoder.encode(`${escapeCsvCell(emptyNotice)}\r\n`));
  } else {
    chunks.push(encoder.encode(headers.map(escapeCsvCell).join(',') + '\r\n'));

    const batchSize = 10_000;
    for (let i = 0; i < rows.length; i += batchSize) {
      const end = Math.min(i + batchSize, rows.length);
      const lines = new Array<string>(end - i);
      for (let r = i; r < end; r++) {
        const row = rows[r];
        const cells = new Array<string>(headers.length);
        for (let c = 0; c < headers.length; c++) {
          cells[c] = escapeCsvCell(row[c] ?? '');
        }
        lines[r - i] = cells.join(',');
      }
      chunks.push(encoder.encode(lines.join('\r\n') + '\r\n'));
    }
  }

  let totalBytes = 0;
  for (const ch of chunks) totalBytes += ch.byteLength;
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const ch of chunks) {
    out.set(ch, pos);
    pos += ch.byteLength;
  }
  return out.buffer;
}

interface CoreConsolidationOutput {
  consolidatedHeaders: string[];
  consolidatedMatrix: string[][];
  observedHeaders: string[];
  observedMatrix: string[][];
  errorHeaders: string[];
  errorMatrix: string[][];
  result: ConsolidatedResult;
  totalBytes: number;
  processedRowsGlobal: number;
  errorsFound: number;
  warningsFound: number;
  rawLinesReadTotal: number;
  mergedMultilineRowsTotal: number;
  codPrimarioDuplicatesRemoved: number;
}

async function runCoreConsolidation(
  requestId: string,
  hisFiles: Array<{
    id: string;
    name: string;
    file: File;
    period: string;
    periodKey: string;
  }>,
  mapping: ColumnMappingConfig
): Promise<CoreConsolidationOutput> {
  const startTime = performance.now();
  lastExportCache = null;

  const pacMaster = masterStore.paciente;
  const perMaster = masterStore.personal;
  const regMaster = masterStore.registrador;

  if (!pacMaster || !perMaster || !regMaster) {
    throw new Error('No es posible consolidar: faltan uno o más archivos maestros obligatorios.');
  }

  const totalBytes = hisFiles.reduce((acc, f) => acc + f.file.size, 0);
  let processedBytesGlobal = 0;
  let processedRowsGlobal = 0;
  let errorsFound = 0;
  let warningsFound = 0;

  // Build normalized lookup indices once per Master
  const pacNorm = buildNormalizedHeaderIndexMap(pacMaster.headers);
  const pacCol = {
    tipoDoc: findColumnIndex(pacNorm, [
      'id_tipo_documento_paciente',
      'tipo_doc_paciente',
      'id_tipo_doc_paciente',
      'id_tipo_documento',
      'tipo_documento_paciente',
      'tipo_doc',
    ]),
    numDoc: findColumnIndex(pacNorm, [
      'numero_documento_paciente',
      'nro_documento_paciente',
      'num_doc_paciente',
      'nro_doc_paciente',
      'numero_documento',
      'nro_documento',
      'dni_paciente',
      'dni',
    ]),
    apPat: findColumnIndex(pacNorm, [
      'apellido_paterno_paciente',
      'ape_paterno_paciente',
      'ap_paterno_paciente',
      'ape_pat_paciente',
      'apellido_paterno',
      'ape_paterno',
    ]),
    apMat: findColumnIndex(pacNorm, [
      'apellido_materno_paciente',
      'ape_materno_paciente',
      'ap_materno_paciente',
      'ape_mat_paciente',
      'apellido_materno',
      'ape_materno',
    ]),
    nombres: findColumnIndex(pacNorm, ['nombres_paciente', 'nombre_paciente', 'nombres']),
    fechaNac: findColumnIndex(pacNorm, [
      'fecha_nacimiento_paciente',
      'fec_nacimiento_paciente',
      'fecha_nac_paciente',
      'fec_nac_paciente',
      'fecha_nacimiento',
      'fec_nacimiento',
      'fecha_nac',
      'fec_nac',
    ]),
    genero: findColumnIndex(pacNorm, ['genero', 'sexo', 'id_genero', 'sexo_paciente']),
    idEtnia: findColumnIndex(pacNorm, ['id_etnia', 'cod_etnia']),
    descEtnia: findColumnIndex(pacNorm, ['descripcion_etnia', 'etnia']),
    historiaClinica: findColumnIndex(pacNorm, [
      'historia_clinica',
      'nro_historia_clinica',
      'num_historia_clinica',
      'nro_hcl',
      'hcl',
    ]),
    fichaFamiliar: findColumnIndex(pacNorm, [
      'ficha_familiar',
      'nro_ficha_familiar',
      'num_ficha_familiar',
    ]),
    idPais: findColumnIndex(pacNorm, ['id_pais', 'pais', 'id_pais_nacimiento']),
  };

  const perNorm = buildNormalizedHeaderIndexMap(perMaster.headers);
  const perCol = {
    tipoDoc: findColumnIndex(perNorm, [
      'tipo_doc_personal',
      'id_tipo_documento_personal',
      'id_tipo_doc_personal',
      'tipo_documento_personal',
      'id_tipo_documento',
      'tipo_doc',
    ]),
    abrevTipoDoc: findColumnIndex(perNorm, [
      'abrev_tipo_doc_personal',
      'abrev_tipo_documento_personal',
      'abrev_tipo_doc',
    ]),
    numDoc: findColumnIndex(perNorm, [
      'numero_documento_personal',
      'nro_documento_personal',
      'num_doc_personal',
      'nro_doc_personal',
      'numero_documento',
      'nro_documento',
      'dni_personal',
      'dni',
    ]),
    apPat: findColumnIndex(perNorm, [
      'apellido_paterno_personal',
      'ape_paterno_personal',
      'ap_paterno_personal',
      'apellido_paterno',
      'ape_paterno',
    ]),
    apMat: findColumnIndex(perNorm, [
      'apellido_materno_personal',
      'ape_materno_personal',
      'ap_materno_personal',
      'apellido_materno',
      'ape_materno',
    ]),
    nombres: findColumnIndex(perNorm, ['nombres_personal', 'nombre_personal', 'nombres']),
    fechaNac: findColumnIndex(perNorm, [
      'fecha_nacimiento_personal',
      'fec_nacimiento_personal',
      'fecha_nac_personal',
      'fec_nac_personal',
      'fecha_nacimiento',
      'fec_nacimiento',
    ]),
    idEstab: findColumnIndex(perNorm, ['id_establecimiento', 'cod_establecimiento']),
    codUnico: findColumnIndex(perNorm, ['codigo_unico', 'cod_unico', 'renipress']),
    red: findColumnIndex(perNorm, ['red', 'descripcion_red', 'nombre_red']),
    microRed: findColumnIndex(perNorm, ['descripcion_microred', 'microred', 'nombre_microred']),
    nombreEstab: findColumnIndex(perNorm, [
      'nombre_establecimiento',
      'descripcion_establecimiento',
      'establecimiento',
    ]),
    idCondicion: findColumnIndex(perNorm, ['id_condicion', 'cod_condicion']),
    descCondicion: findColumnIndex(perNorm, ['descripcion_condicion', 'condicion']),
    idProfesion: findColumnIndex(perNorm, ['id_profesion', 'cod_profesion']),
    descProfesion: findColumnIndex(perNorm, ['descripcion_profesion', 'profesion']),
    idColegio: findColumnIndex(perNorm, ['id_colegio', 'cod_colegio']),
    descColegio: findColumnIndex(perNorm, ['descripcion_colegio', 'colegio']),
    numColegiatura: findColumnIndex(perNorm, [
      'numero_colegiatura',
      'nro_colegiatura',
      'num_colegiatura',
      'colegiatura',
    ]),
  };

  const regNorm = buildNormalizedHeaderIndexMap(regMaster.headers);
  const regCol = {
    tipoDoc: findColumnIndex(regNorm, [
      'tipo_doc_registrador',
      'id_tipo_documento_registrador',
      'id_tipo_doc_registrador',
      'tipo_documento_registrador',
      'id_tipo_documento',
      'tipo_doc',
    ]),
    abrevTipoDoc: findColumnIndex(regNorm, [
      'abrev_tipo_doc_registrador',
      'abrev_tipo_documento_registrador',
      'abrev_tipo_doc',
    ]),
    numDoc: findColumnIndex(regNorm, [
      'numero_documento_registrador',
      'nro_documento_registrador',
      'num_doc_registrador',
      'nro_doc_registrador',
      'numero_documento',
      'nro_documento',
      'dni_registrador',
      'dni',
    ]),
    apPat: findColumnIndex(regNorm, [
      'apellido_paterno_registrador',
      'ape_paterno_registrador',
      'ap_paterno_registrador',
      'apellido_paterno',
      'ape_paterno',
    ]),
    apMat: findColumnIndex(regNorm, [
      'apellido_materno_registrador',
      'ape_materno_registrador',
      'ap_materno_registrador',
      'apellido_materno',
      'ape_materno',
    ]),
    nombres: findColumnIndex(regNorm, ['nombres_registrador', 'nombre_registrador', 'nombres']),
    fechaNac: findColumnIndex(regNorm, [
      'fecha_nacimiento_registrador',
      'fec_nacimiento_registrador',
      'fecha_nac_registrador',
      'fec_nac_registrador',
      'fecha_nacimiento',
      'fec_nacimiento',
    ]),
  };

  // Optional catalog indices
  const estCat = optionalCatalogStore.establecimiento;
  const estCols = estCat
    ? {
        codUnico: findColumnIndex(estCat.normMap, ['codigo_unico', 'cod_unico', 'renipress']),
        red: findColumnIndex(estCat.normMap, ['red', 'descripcion_red', 'nombre_red']),
        microRed: findColumnIndex(estCat.normMap, ['descripcion_microred', 'microred', 'nombre_microred']),
        nombre: findColumnIndex(estCat.normMap, ['nombre_establecimiento', 'descripcion_establecimiento', 'establecimiento']),
      }
    : null;

  const upsCat = optionalCatalogStore.ups;
  const upsDescIdx = upsCat
    ? findColumnIndex(upsCat.normMap, ['descripcion_ups', 'descripcion', 'nombre_ups', 'ups'])
    : -1;

  const itemCat = optionalCatalogStore.item;
  const itemDescIdx = itemCat
    ? findColumnIndex(itemCat.normMap, ['descripcion_item', 'descripcion', 'nombre_item'])
    : -1;
  const itemFgTipoIdx = itemCat
    ? findColumnIndex(itemCat.normMap, ['fg_tipo', 'tipo', 'tipo_item'])
    : -1;

  const cpCat = optionalCatalogStore.centro_poblado;
  const cpDescIdx = cpCat
    ? findColumnIndex(cpCat.normMap, ['descripcion_centro_poblado', 'descripcion', 'nombre_centro_poblado'])
    : -1;

  const profCat = optionalCatalogStore.profesion;
  const profDescIdx = profCat
    ? findColumnIndex(profCat.normMap, ['descripcion_profesion', 'descripcion', 'nombre_profesion'])
    : -1;

  const finCat = extraCatalogStore.financiador;
  const finDescIdx = finCat
    ? findColumnIndex(finCat.normMap, ['descripcion_financiador', 'descripcion', 'financiador'])
    : -1;

  const etniaCat = extraCatalogStore.etnia;
  const etniaDescIdx = etniaCat
    ? findColumnIndex(etniaCat.normMap, ['descripcion_etnia', 'descripcion', 'etnia'])
    : -1;

  const colCat = extraCatalogStore.colegio;
  const colDescIdx = colCat
    ? findColumnIndex(colCat.normMap, ['descripcion_colegio', 'descripcion', 'colegio'])
    : -1;

  const condCat = extraCatalogStore.condicion_contrato;
  const condDescIdx = condCat
    ? findColumnIndex(condCat.normMap, ['descripcion_condicion', 'descripcion', 'condicion'])
    : -1;

  const tipoDocCat = extraCatalogStore.tipo_doc;
  const tipoDocAbrevIdx = tipoDocCat
    ? findColumnIndex(tipoDocCat.normMap, ['abrev_tipo_doc', 'abreviatura', 'descripcion_tipo_documento', 'descripcion'])
    : -1;

  const today = new Date();
  const todayParsed = {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
    day: today.getDate(),
    utcMs: Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()),
  };

  // Determine consolidated header layout: strict 95 columns (A..CQ) when official schema is active
  const useOfficialSchema = mapping.enrichWithMasterColumns;
  const consolidatedHeaders: string[] = useOfficialSchema
    ? [...CONSOLIDADO_GENERAL_HEADERS]
    : [];
  const consolidatedHeaderNormSet = new Set(
    consolidatedHeaders.map((h) => normalizeHeaderName(h))
  );

  const seenRowHashes = new Set<string>();
  const seenCodPrimario = new Set<string>();
  const horizontalCitaKeys = new Set<string>();
  const periodsSet = new Set<string>();

  const consolidatedMatrix: string[][] = [];
  const observedMatrix: string[][] = [];
  const errorMatrix: string[][] = [];

  const observedHeaderSet = new Set<string>();
  const errorHeaderSet = new Set<string>();

  let rawLinesReadTotal = 0;
  let mergedMultilineRowsTotal = 0;
  let codPrimarioDuplicatesRemoved = 0;

  let emptyUpsDescCount = 0;
  let emptyEstabDescCount = 0;
  let emptyProfDescCount = 0;
  let emptyItemDescCount = 0;
  let emptyCentroPobladoDescCount = 0;

  for (let fileIdx = 0; fileIdx < hisFiles.length; fileIdx++) {
    const his = hisFiles[fileIdx];
    let fileHeaders: string[] = [];
    let rowNumberInFile = 0;

    let patIdx = -1;
    let perIdx = -1;
    let regIdx = -1;
    let dateIdx = -1;
    let yearIdx = -1;
    let monthIdx = -1;

    let hisNormMap: NormalizedHeaderIndex = buildNormalizedHeaderIndexMap([]);
    let standardToHisIdx: number[] = [];

    // Commonly needed HIS column indices for fast computations
    let hIdCita = -1;
    let hCodPrimario = -1;
    let hAnio = -1;
    let hMes = -1;
    let hDia = -1;
    let hFechaAtencion = -1;
    let hIdUps = -1;
    let hIdEstab = -1;
    let hCodigoItem = -1;
    let hCodigoItemF = -1;
    let hIdCorrelativoItem = -1;
    let hEdadReg = -1;
    let hTipoEdad = -1;
    let hIdFinanciador = -1;
    let hIdEtnia = -1;
    let hIdCentroPoblado = -1;
    let hIdProfesion = -1;
    let hIdPeriodo = -1;
    let hFechaNacPac = -1;
    let hAnioActPac = -1;
    let hMesActPac = -1;
    let hDiaActPac = -1;
    let hGenero = -1;
    let hHistoriaClinica = -1;
    let hFichaFamiliar = -1;
    let hIdPais = -1;

    const streamStats = await streamFlatFileRows(
      his.file,
      (headers) => {
        fileHeaders = headers;
        const autoDetected = detectHisColumns(headers);
        const patCol = mapping.hisPatientColumn || autoDetected.patientKey;
        const perCol = mapping.hisPersonnelColumn || autoDetected.personnelKey;
        const regCol = mapping.hisRegistrarColumn || autoDetected.registrarKey;
        const dateCol = mapping.hisDateColumn || autoDetected.dateKey;
        const yearCol = mapping.hisYearColumn || autoDetected.yearKey;
        const monthCol = mapping.hisMonthColumn || autoDetected.monthKey;

        patIdx = patCol ? headers.indexOf(patCol) : -1;
        perIdx = perCol ? headers.indexOf(perCol) : -1;
        regIdx = regCol ? headers.indexOf(regCol) : -1;
        dateIdx = dateCol ? headers.indexOf(dateCol) : -1;
        yearIdx = yearCol ? headers.indexOf(yearCol) : -1;
        monthIdx = monthCol ? headers.indexOf(monthCol) : -1;

        hisNormMap = buildNormalizedHeaderIndexMap(headers);

        if (useOfficialSchema) {
          standardToHisIdx = CONSOLIDADO_GENERAL_HEADERS.map((targetCol) => {
            const aliases = CONSOLIDADO_HIS_HEADER_ALIASES[targetCol];
            const candidates = aliases ? [targetCol, ...aliases] : [targetCol];
            return findColumnIndex(hisNormMap, candidates);
          });
        } else {
          for (const h of headers) {
            if (!consolidatedHeaderNormSet.has(normalizeHeaderName(h))) {
              consolidatedHeaderNormSet.add(normalizeHeaderName(h));
              consolidatedHeaders.push(h);
            }
          }
        }

        for (const h of headers) {
          errorHeaderSet.add(h);
        }

        hIdCita = findColumnIndex(hisNormMap, ['id_cita']);
        hCodPrimario = findColumnIndex(hisNormMap, ['cod_primario']);
        hAnio = yearIdx >= 0 ? yearIdx : findColumnIndex(hisNormMap, ['anio', 'ano']);
        hMes = monthIdx >= 0 ? monthIdx : findColumnIndex(hisNormMap, ['mes']);
        hDia = findColumnIndex(hisNormMap, ['dia', 'day']);
        hFechaAtencion = dateIdx >= 0 ? dateIdx : findColumnIndex(hisNormMap, ['fecha_atencion', 'fec_atencion']);
        hIdUps = findColumnIndex(hisNormMap, ['id_ups', 'cod_ups']);
        hIdEstab = findColumnIndex(hisNormMap, ['id_establecimiento', 'cod_establecimiento']);
        hCodigoItem = findColumnIndex(hisNormMap, ['codigo_item']);
        hCodigoItemF = findColumnIndex(hisNormMap, ['codigo_item_f']);
        hIdCorrelativoItem = findColumnIndex(hisNormMap, ['id_correlativo_item', 'id_correlativo']);
        hEdadReg = findColumnIndex(hisNormMap, ['edad_reg']);
        hTipoEdad = findColumnIndex(hisNormMap, ['tipo_edad']);
        hIdFinanciador = findColumnIndex(hisNormMap, ['id_financiador']);
        hIdEtnia = findColumnIndex(hisNormMap, ['id_etnia']);
        hIdCentroPoblado = findColumnIndex(hisNormMap, ['id_centro_poblado']);
        hIdProfesion = findColumnIndex(hisNormMap, ['id_profesion']);
        hIdPeriodo = findColumnIndex(hisNormMap, ['id_periodo']);
        hFechaNacPac = findColumnIndex(hisNormMap, ['fecha_nacimiento_paciente', 'fecha_nacimiento', 'fec_nac_paciente']);
        hAnioActPac = findColumnIndex(hisNormMap, ['anio_actual_paciente', 'ano_actual_paciente']);
        hMesActPac = findColumnIndex(hisNormMap, ['mes_actual_paciente']);
        hDiaActPac = findColumnIndex(hisNormMap, ['dia_actual_paciente']);
        hGenero = findColumnIndex(hisNormMap, ['genero', 'sexo', 'id_genero']);
        hHistoriaClinica = findColumnIndex(hisNormMap, ['historia_clinica', 'nro_historia_clinica', 'hcl']);
        hFichaFamiliar = findColumnIndex(hisNormMap, ['ficha_familiar', 'nro_ficha_familiar']);
        hIdPais = findColumnIndex(hisNormMap, ['id_pais']);
      },
      (rows, fileBytesRead) => {
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          rowNumberInFile++;
          processedRowsGlobal++;

          // Determine row period fast
          let rowPeriod = his.period;
          if (rowPeriod === 'No identificado') {
            const tempObj: Record<string, string> = {};
            if (yearIdx >= 0) tempObj[fileHeaders[yearIdx]] = row[yearIdx] ?? '';
            if (monthIdx >= 0) tempObj[fileHeaders[monthIdx]] = row[monthIdx] ?? '';
            if (dateIdx >= 0) tempObj[fileHeaders[dateIdx]] = row[dateIdx] ?? '';
            const fromRow = extractPeriodFromRowValues(tempObj, {
              patientKey: '',
              personnelKey: '',
              registrarKey: '',
              dateKey: dateIdx >= 0 ? fileHeaders[dateIdx] : '',
              yearKey: yearIdx >= 0 ? fileHeaders[yearIdx] : '',
              monthKey: monthIdx >= 0 ? fileHeaders[monthIdx] : '',
            });
            if (fromRow) rowPeriod = fromRow.period;
          }
          if (rowPeriod && rowPeriod !== 'No identificado') {
            periodsSet.add(rowPeriod);
          }

          // Structural error check
          if (row.length !== fileHeaders.length) {
            errorsFound++;
            const errRow = new Array<string>(fileHeaders.length + 4);
            for (let c = 0; c < fileHeaders.length; c++) {
              errRow[c] = row[c] ?? '';
            }
            errRow[fileHeaders.length] = his.name;
            errRow[fileHeaders.length + 1] = String(rowNumberInFile);
            errRow[fileHeaders.length + 2] = rowPeriod;
            errRow[fileHeaders.length + 3] = `Desajuste de columnas: esperadas ${fileHeaders.length}, encontradas ${row.length}.`;
            errorMatrix.push(errRow);
            continue;
          }

          // Duplicate check & Master joins (SQL Script 004 / 005 / 007)
          const observations: string[] = [];
          const idCitaRaw = hIdCita >= 0 ? (row[hIdCita] ?? '').trim() : '';
          const idCorrItemRaw = hIdCorrelativoItem >= 0 ? (row[hIdCorrelativoItem] ?? '').trim() : '';
          const existingCodPrimRaw = hCodPrimario >= 0 ? (row[hCodPrimario] ?? '').trim() : '';
          const computedCodPrimario =
            existingCodPrimRaw || (idCitaRaw ? `${idCitaRaw}${idCorrItemRaw}` : '');

          let isCodPrimarioDup = false;
          if (mapping.deduplicateByCodPrimario && computedCodPrimario) {
            if (seenCodPrimario.has(computedCodPrimario)) {
              isCodPrimarioDup = true;
              codPrimarioDuplicatesRemoved++;
              observations.push('Cod_primario duplicado (depurado según Script 004/007)');
            } else {
              seenCodPrimario.add(computedCodPrimario);
            }
          }

          const hash = fnv1aHash(row);
          if (seenRowHashes.has(hash)) {
            if (!isCodPrimarioDup) {
              observations.push('Registro duplicado exacto');
            }
          } else {
            seenRowHashes.add(hash);
          }

          const rowEstabId = hIdEstab >= 0 ? row[hIdEstab] ?? '' : '';
          let pacRow: string[] | undefined;
          let perRow: string[] | undefined;
          let regRow: string[] | undefined;

          if (patIdx >= 0) {
            const patVal = (row[patIdx] ?? '').trim();
            if (!patVal) {
              observations.push('Id_Paciente vacío');
            } else if (!isHisCollectiveActivityCode(patVal)) {
              pacRow = lookupMasterRow(pacMaster, patVal);
              if (!pacRow) {
                observations.push('Id_Paciente no encontrado en Maestro_Paciente');
              }
            }
          }

          if (perIdx >= 0) {
            const perVal = (row[perIdx] ?? '').trim();
            if (!perVal) {
              observations.push('Id_Personal vacío');
            } else {
              perRow = lookupMasterRow(perMaster, perVal, rowEstabId);
              if (!perRow) {
                observations.push('Id_Personal no encontrado en Maestro_Personal');
              }
            }
          }

          if (regIdx >= 0) {
            const regVal = (row[regIdx] ?? '').trim();
            if (!regVal) {
              observations.push('Id_Registrador vacío');
            } else {
              regRow = lookupMasterRow(regMaster, regVal, rowEstabId);
              if (!regRow) {
                observations.push('Id_Registrador no encontrado en Maestro_Registrador');
              }
            }
          }

          let outputRow: string[];

          if (useOfficialSchema) {
            outputRow = new Array<string>(95);
            for (let k = 0; k < 95; k++) {
              const sIdx = standardToHisIdx[k];
              outputRow[k] = sIdx >= 0 ? row[sIdx] ?? '' : '';
            }

            // Fill Patient Master fields (indices 17..22 & demographic fallbacks)
            if (pacRow) {
              if (!outputRow[17] && pacCol.tipoDoc >= 0) outputRow[17] = pacRow[pacCol.tipoDoc] ?? '';
              if (!outputRow[18] && pacCol.numDoc >= 0) outputRow[18] = pacRow[pacCol.numDoc] ?? '';
              if (!outputRow[19] && pacCol.apPat >= 0) outputRow[19] = pacRow[pacCol.apPat] ?? '';
              if (!outputRow[20] && pacCol.apMat >= 0) outputRow[20] = pacRow[pacCol.apMat] ?? '';
              if (!outputRow[21] && pacCol.nombres >= 0) outputRow[21] = pacRow[pacCol.nombres] ?? '';
              if (!outputRow[22] && pacCol.fechaNac >= 0) outputRow[22] = pacRow[pacCol.fechaNac] ?? '';

              if (!outputRow[74] && pacCol.idPais >= 0) outputRow[74] = pacRow[pacCol.idPais] ?? '';
              if (!outputRow[80] && pacCol.genero >= 0) outputRow[80] = pacRow[pacCol.genero] ?? '';
              if (!outputRow[81] && pacCol.idEtnia >= 0) outputRow[81] = pacRow[pacCol.idEtnia] ?? '';
              if (!outputRow[82] && pacCol.descEtnia >= 0) outputRow[82] = pacRow[pacCol.descEtnia] ?? '';
              if (!outputRow[84] && pacCol.historiaClinica >= 0) {
                outputRow[84] = pacRow[pacCol.historiaClinica] ?? '';
              }
              if (!outputRow[87] && pacCol.fichaFamiliar >= 0) {
                outputRow[87] = pacRow[pacCol.fichaFamiliar] ?? '';
              }
            }

            // Fill Personal Master fields (indices 24..36 & Id_Profesion fallback 85 + Estab fallback if present)
            if (perRow) {
              if (!outputRow[11] && perCol.idEstab >= 0) outputRow[11] = perRow[perCol.idEstab] ?? '';
              if (!outputRow[12] && perCol.codUnico >= 0) outputRow[12] = perRow[perCol.codUnico] ?? '';
              if (!outputRow[13] && perCol.red >= 0) outputRow[13] = perRow[perCol.red] ?? '';
              if (!outputRow[14] && perCol.microRed >= 0) outputRow[14] = perRow[perCol.microRed] ?? '';
              if (!outputRow[15] && perCol.nombreEstab >= 0) outputRow[15] = perRow[perCol.nombreEstab] ?? '';

              if (!outputRow[24] && perCol.tipoDoc >= 0) outputRow[24] = perRow[perCol.tipoDoc] ?? '';
              if (!outputRow[25] && perCol.abrevTipoDoc >= 0) {
                outputRow[25] = perRow[perCol.abrevTipoDoc] ?? '';
              }
              if (!outputRow[26] && perCol.numDoc >= 0) outputRow[26] = perRow[perCol.numDoc] ?? '';
              if (!outputRow[27] && perCol.apPat >= 0) outputRow[27] = perRow[perCol.apPat] ?? '';
              if (!outputRow[28] && perCol.apMat >= 0) outputRow[28] = perRow[perCol.apMat] ?? '';
              if (!outputRow[29] && perCol.nombres >= 0) outputRow[29] = perRow[perCol.nombres] ?? '';
              if (!outputRow[30] && perCol.fechaNac >= 0) outputRow[30] = perRow[perCol.fechaNac] ?? '';
              if (!outputRow[31] && perCol.idCondicion >= 0) {
                outputRow[31] = perRow[perCol.idCondicion] ?? '';
              }
              if (!outputRow[32] && perCol.descCondicion >= 0) {
                outputRow[32] = perRow[perCol.descCondicion] ?? '';
              }
              if (!outputRow[33] && perCol.descProfesion >= 0) {
                outputRow[33] = perRow[perCol.descProfesion] ?? '';
              }
              if (!outputRow[34] && perCol.idColegio >= 0) {
                outputRow[34] = perRow[perCol.idColegio] ?? '';
              }
              if (!outputRow[35] && perCol.descColegio >= 0) {
                outputRow[35] = perRow[perCol.descColegio] ?? '';
              }
              if (!outputRow[36] && perCol.numColegiatura >= 0) {
                outputRow[36] = perRow[perCol.numColegiatura] ?? '';
              }
              if (!outputRow[85] && perCol.idProfesion >= 0) {
                outputRow[85] = perRow[perCol.idProfesion] ?? '';
              }
            }

            // Fill Registrador Master fields (indices 38..44)
            if (regRow) {
              if (!outputRow[38] && regCol.tipoDoc >= 0) outputRow[38] = regRow[regCol.tipoDoc] ?? '';
              if (!outputRow[39] && regCol.abrevTipoDoc >= 0) {
                outputRow[39] = regRow[regCol.abrevTipoDoc] ?? '';
              }
              if (!outputRow[40] && regCol.numDoc >= 0) outputRow[40] = regRow[regCol.numDoc] ?? '';
              if (!outputRow[41] && regCol.apPat >= 0) outputRow[41] = regRow[regCol.apPat] ?? '';
              if (!outputRow[42] && regCol.apMat >= 0) outputRow[42] = regRow[regCol.apMat] ?? '';
              if (!outputRow[43] && regCol.nombres >= 0) outputRow[43] = regRow[regCol.nombres] ?? '';
              if (!outputRow[44] && regCol.fechaNac >= 0) outputRow[44] = regRow[regCol.fechaNac] ?? '';
            }

            // Optional catalogs enrichment (only if loaded by user and target cell empty)
            if (estCat && estCols) {
              const estRow = lookupOptionalCatalogRow(
                estCat,
                hIdEstab >= 0 ? row[hIdEstab] : outputRow[11]
              );
              if (estRow) {
                if (!outputRow[12] && estCols.codUnico >= 0) outputRow[12] = estRow[estCols.codUnico] ?? '';
                if (!outputRow[13] && estCols.red >= 0) outputRow[13] = estRow[estCols.red] ?? '';
                if (!outputRow[14] && estCols.microRed >= 0) outputRow[14] = estRow[estCols.microRed] ?? '';
                if (!outputRow[15] && estCols.nombre >= 0) outputRow[15] = estRow[estCols.nombre] ?? '';
              }
            }
            if (upsCat && upsDescIdx >= 0 && !outputRow[10]) {
              const upsRow = lookupOptionalCatalogRow(
                upsCat,
                hIdUps >= 0 ? row[hIdUps] : outputRow[9]
              );
              if (upsRow) outputRow[10] = upsRow[upsDescIdx] ?? '';
            }
            if (itemCat) {
              const codItemVal = (hCodigoItem >= 0 ? row[hCodigoItem] : outputRow[54]).trim();
              const itemRow = lookupOptionalCatalogRow(itemCat, codItemVal);
              if (itemRow) {
                if (itemDescIdx >= 0 && !outputRow[55]) outputRow[55] = itemRow[itemDescIdx] ?? '';
                if (itemFgTipoIdx >= 0 && !outputRow[86]) outputRow[86] = itemRow[itemFgTipoIdx] ?? '';
              }
            }
            if (cpCat && cpDescIdx >= 0 && !outputRow[68]) {
              const cpRow = lookupOptionalCatalogRow(
                cpCat,
                hIdCentroPoblado >= 0 ? row[hIdCentroPoblado] : outputRow[67]
              );
              if (cpRow) outputRow[68] = cpRow[cpDescIdx] ?? '';
            }
            if (profCat && profDescIdx >= 0 && !outputRow[33]) {
              const profRow = lookupOptionalCatalogRow(
                profCat,
                outputRow[85] || (hIdProfesion >= 0 ? row[hIdProfesion] : '')
              );
              if (profRow) outputRow[33] = profRow[profDescIdx] ?? '';
            }

            // Deterministic computed fields & verified administrative code lookups
            if (!outputRow[1] && computedCodPrimario) {
              outputRow[1] = computedCodPrimario;
            }

            if (outputRow[12] && /^\d+$/.test(outputRow[12]) && outputRow[12].length < 9) {
              outputRow[12] = outputRow[12].padStart(9, '0');
            }

            if (!outputRow[25] && outputRow[24]) {
              const tdRow =
                tipoDocCat && tipoDocAbrevIdx >= 0
                  ? lookupOptionalCatalogRow(tipoDocCat, outputRow[24])
                  : undefined;
              outputRow[25] =
                (tdRow ? tdRow[tipoDocAbrevIdx] ?? '' : '') || lookupAbrevTipoDoc(outputRow[24]);
            }
            if (!outputRow[32] && outputRow[31]) {
              const condRow =
                condCat && condDescIdx >= 0
                  ? lookupOptionalCatalogRow(condCat, outputRow[31])
                  : undefined;
              outputRow[32] =
                (condRow ? condRow[condDescIdx] ?? '' : '') ||
                lookupDescripcionCondicion(outputRow[31]);
            }
            if (!outputRow[35] && outputRow[34]) {
              const colRow =
                colCat && colDescIdx >= 0
                  ? lookupOptionalCatalogRow(colCat, outputRow[34])
                  : undefined;
              outputRow[35] =
                (colRow ? colRow[colDescIdx] ?? '' : '') ||
                lookupDescripcionColegio(outputRow[34]);
            }
            if (!outputRow[39] && outputRow[38]) {
              const tdRow =
                tipoDocCat && tipoDocAbrevIdx >= 0
                  ? lookupOptionalCatalogRow(tipoDocCat, outputRow[38])
                  : undefined;
              outputRow[39] =
                (tdRow ? tdRow[tipoDocAbrevIdx] ?? '' : '') || lookupAbrevTipoDoc(outputRow[38]);
            }

            const codItem = hCodigoItem >= 0 ? row[hCodigoItem] ?? '' : outputRow[54];
            if (!outputRow[56] && hCodigoItemF === -1 && codItem) {
              outputRow[56] = codItem.trim().slice(0, 3);
            } else if (!outputRow[56] && codItem) {
              outputRow[56] = codItem.trim().slice(0, 3);
            }

            const anioVal = (hAnio >= 0 ? row[hAnio] : outputRow[2]).trim();
            const mesVal = (hMes >= 0 ? row[hMes] : outputRow[3]).trim();
            const diaVal = (hDia >= 0 ? row[hDia] : outputRow[4]).trim();

            if (!outputRow[5] && anioVal && mesVal && diaVal) {
              outputRow[5] = `${anioVal}-${mesVal.padStart(2, '0')}-${diaVal.padStart(2, '0')}`;
            }

            const idEtnia = hIdEtnia >= 0 ? row[hIdEtnia] ?? '' : outputRow[81];
            if (!outputRow[82] && idEtnia) {
              const etRow =
                etniaCat && etniaDescIdx >= 0
                  ? lookupOptionalCatalogRow(etniaCat, idEtnia)
                  : undefined;
              outputRow[82] =
                (etRow ? etRow[etniaDescIdx] ?? '' : '') || lookupDescripcionEtnia(idEtnia);
            }

            const idFinanciador = hIdFinanciador >= 0 ? row[hIdFinanciador] ?? '' : outputRow[45];
            if (!outputRow[83] && idFinanciador) {
              const finRow =
                finCat && finDescIdx >= 0
                  ? lookupOptionalCatalogRow(finCat, idFinanciador)
                  : undefined;
              outputRow[83] =
                (finRow ? finRow[finDescIdx] ?? '' : '') ||
                lookupDescripcionFinanciador(idFinanciador);
            }

            // Preserve HIS values if present, fallback from pacRow already handled above
            if (!outputRow[80] && hGenero >= 0) outputRow[80] = row[hGenero] ?? '';
            if (!outputRow[84] && hHistoriaClinica >= 0) outputRow[84] = row[hHistoriaClinica] ?? '';
            if (!outputRow[87] && hFichaFamiliar >= 0) outputRow[87] = row[hFichaFamiliar] ?? '';
            if (!outputRow[74] && hIdPais >= 0) outputRow[74] = row[hIdPais] ?? '';

            // Script 005: CASE WHEN (NTN.Id_Paciente LIKE 'A%') THEN NTN.Id_Paciente ELSE MPA.Ficha_Familiar END
            const idPacienteOut = (outputRow[16] ?? '').trim();
            if (idPacienteOut && /^A/i.test(idPacienteOut)) {
              outputRow[87] = idPacienteOut;
            }

            // Exact age computations from Fecha_Nacimiento_Paciente + Fecha_Atencion
            const fechaNacStr = outputRow[22] || (hFechaNacPac >= 0 ? row[hFechaNacPac] ?? '' : '');
            const fechaAtencionStr = outputRow[5] || (hFechaAtencion >= 0 ? row[hFechaAtencion] ?? '' : '');
            const birthParsed = parseCalendarDate(fechaNacStr);
            const atencionParsed = parseCalendarDate(fechaAtencionStr);

            if (!outputRow[79]) {
              if (atencionParsed) {
                outputRow[79] = `${atencionParsed.year}${String(atencionParsed.month).padStart(2, '0')}`;
              } else if (anioVal && mesVal) {
                outputRow[79] = `${anioVal}${mesVal.padStart(2, '0')}`;
              }
            }

            if (birthParsed) {
              if (atencionParsed) {
                if (!outputRow[50] && !outputRow[51] && !outputRow[52]) {
                  const calAge = computeExactCalendarAge(birthParsed, atencionParsed);
                  outputRow[50] = hAnioActPac >= 0 && row[hAnioActPac] ? row[hAnioActPac] : calAge.years;
                  outputRow[51] = hMesActPac >= 0 && row[hMesActPac] ? row[hMesActPac] : calAge.months;
                  outputRow[52] = hDiaActPac >= 0 && row[hDiaActPac] ? row[hDiaActPac] : calAge.days;
                }

                const diffAtencion = computeSqlDateDiffs(birthParsed, atencionParsed);
                if (!outputRow[88]) outputRow[88] = diffAtencion.days;
                if (!outputRow[89]) outputRow[89] = diffAtencion.months;
                if (!outputRow[90]) outputRow[90] = diffAtencion.years;
              }

              const diffActual = computeSqlDateDiffs(birthParsed, todayParsed);
              if (!outputRow[91]) outputRow[91] = diffActual.days;
              if (!outputRow[92]) outputRow[92] = diffActual.months;
              if (!outputRow[93]) outputRow[93] = diffActual.years;
            }

            if (!outputRow[94]) {
              const edadReg = hEdadReg >= 0 ? row[hEdadReg] ?? '' : outputRow[48];
              const tipoEdad = hTipoEdad >= 0 ? row[hTipoEdad] ?? '' : outputRow[49];
              outputRow[94] = computeGrupoEdad(edadReg, tipoEdad);
            }
          } else {
            outputRow = new Array<string>(consolidatedHeaders.length);
            for (let c = 0; c < fileHeaders.length; c++) {
              outputRow[c] = row[c] ?? '';
            }
          }

          if (observations.length > 0) {
            warningsFound++;
            const obsRow = [...outputRow, his.name, String(rowNumberInFile), rowPeriod, observations.join(' | ')];
            observedMatrix.push(obsRow);
          }

          // Script 005 V_CONSOLIDADO_NUEVA_TRAMA_HISMINSA uses LEFT JOIN across all tables:
          // keep every row not deduplicated by Cod_primario in Consolidado General.
          if (!isCodPrimarioDup) {
            consolidatedMatrix.push(outputRow);
            if (useOfficialSchema) {
              const corrNum = parseInt((outputRow[59] ?? '').trim(), 10);
              if (!Number.isNaN(corrNum) && corrNum >= 1 && corrNum <= 23) {
                horizontalCitaKeys.add((outputRow[0] ?? '').trim() || `__row_${consolidatedMatrix.length - 1}`);
              }
              if (!outputRow[10]) emptyUpsDescCount++;
              if (!outputRow[13] && !outputRow[14] && !outputRow[15]) emptyEstabDescCount++;
              if (!outputRow[33]) emptyProfDescCount++;
              if (!outputRow[55]) emptyItemDescCount++;
              if (!outputRow[68]) emptyCentroPobladoDescCount++;
            }
          }
        }

        const currentGlobalBytes = processedBytesGlobal + fileBytesRead;
        const percent =
          totalBytes > 0 ? Math.min(99, Math.round((currentGlobalBytes / totalBytes) * 100)) : 50;
        const estimatedTotalRows =
          currentGlobalBytes > 0
            ? Math.round((processedRowsGlobal / currentGlobalBytes) * totalBytes)
            : processedRowsGlobal;
        const pendingRows = Math.max(0, estimatedTotalRows - processedRowsGlobal);

        postProgress(requestId, {
          phase: 'consolidating',
          percent,
          currentFile: his.name,
          processedFiles: fileIdx,
          totalFiles: hisFiles.length,
          processedBytes: currentGlobalBytes,
          totalBytes,
          processedRows: processedRowsGlobal,
          pendingRows,
          errorsFound,
          warningsFound,
        });
      }
    );

    rawLinesReadTotal += streamStats.rawNonEmptyDataLines;
    mergedMultilineRowsTotal += streamStats.mergedMultilineRows;
    processedBytesGlobal += his.file.size;
  }

  for (const h of consolidatedHeaders) {
    observedHeaderSet.add(h);
  }
  observedHeaderSet.add('_Archivo_Origen');
  observedHeaderSet.add('_Fila_Origen');
  observedHeaderSet.add('_Periodo');
  observedHeaderSet.add('_Observaciones');

  errorHeaderSet.add('_Archivo_Origen');
  errorHeaderSet.add('_Fila_Origen');
  errorHeaderSet.add('_Periodo');
  errorHeaderSet.add('_Motivo_Error');

  const observedHeaders = Array.from(observedHeaderSet);
  const errorHeaders = Array.from(errorHeaderSet);

  const emptyCatalogColumns: EmptyCatalogNoticeGroup[] = [];
  if (useOfficialSchema && consolidatedMatrix.length > 0) {
    if (emptyEstabDescCount > 0 && !optionalCatalogStore.establecimiento) {
      emptyCatalogColumns.push({
        group: 'Establecimientos (IPRESS)',
        columns: ['Codigo_Unico', 'Red', 'Descripcion_MicroRed', 'Nombre_Establecimiento'],
        emptyRows: emptyEstabDescCount,
        catalogType: 'establecimiento',
        hint: 'Estos campos no vienen en la trama ni en los 3 Maestros; carga el catálogo de Establecimientos (IPRESS) en la Sección 2 para completarlos.',
      });
    }
    if (emptyUpsDescCount > 0 && !optionalCatalogStore.ups) {
      emptyCatalogColumns.push({
        group: 'Unidades Productoras de Servicios (UPS)',
        columns: ['Descripcion_Ups'],
        emptyRows: emptyUpsDescCount,
        catalogType: 'ups',
        hint: 'Carga el Catálogo UPS en la Sección 2 para completar la descripción según Id_Ups.',
      });
    }
    if (emptyProfDescCount > 0 && !optionalCatalogStore.profesion) {
      emptyCatalogColumns.push({
        group: 'Profesiones',
        columns: ['Descripcion_Profesion'],
        emptyRows: emptyProfDescCount,
        catalogType: 'profesion',
        hint: 'Maestro_Personal solo incluye Id_Profesion; carga el catálogo de Profesiones en la Sección 2 para completar sus nombres.',
      });
    }
    if (emptyItemDescCount > 0 && !optionalCatalogStore.item) {
      emptyCatalogColumns.push({
        group: 'Ítems CIE-10 / CPT',
        columns: ['Descripcion_Item'],
        emptyRows: emptyItemDescCount,
        catalogType: 'item',
        hint: 'Carga el Catálogo de Ítems (CIE-10 / CPT) en la Sección 2 para completar Descripcion_Item.',
      });
    }
    if (emptyCentroPobladoDescCount > 0 && !optionalCatalogStore.centro_poblado) {
      emptyCatalogColumns.push({
        group: 'Centros Poblados',
        columns: ['Descripcion_Centro_Poblado'],
        emptyRows: emptyCentroPobladoDescCount,
        catalogType: 'centro_poblado',
        hint: 'Carga el catálogo de Centros Poblados en la Sección 2 para completar Descripcion_Centro_Poblado.',
      });
    }
  }

  lastExportCache = {
    consolidated: { headers: consolidatedHeaders, rows: consolidatedMatrix },
    observed: { headers: observedHeaders, rows: observedMatrix },
    errors: { headers: errorHeaders, rows: errorMatrix },
  };

  const durationMs = Math.round(performance.now() - startTime);

  const result: ConsolidatedResult = {
    summary: {
      totalFilesProcessed: hisFiles.length,
      totalRecordsFound: processedRowsGlobal,
      rawLinesRead: rawLinesReadTotal,
      mergedMultilineRows: mergedMultilineRowsTotal,
      codPrimarioDuplicatesRemoved,
      totalConsolidated: consolidatedMatrix.length,
      totalHorizontal: horizontalCitaKeys.size,
      totalObserved: observedMatrix.length,
      totalErrors: errorMatrix.length,
      periodsIncluded: Array.from(periodsSet).sort(),
      generatedAt: new Date().toISOString(),
      durationMs,
      consolidatedHeaders,
      observedHeaders,
      errorHeaders,
      emptyCatalogColumns,
    },
    validationResults: [],
  };

  return {
    consolidatedHeaders,
    consolidatedMatrix,
    observedHeaders,
    observedMatrix,
    errorHeaders,
    errorMatrix,
    result,
    totalBytes,
    processedRowsGlobal,
    errorsFound,
    warningsFound,
    rawLinesReadTotal,
    mergedMultilineRowsTotal,
    codPrimarioDuplicatesRemoved,
  };
}

async function handleConsolidateAll(
  requestId: string,
  hisFiles: Array<{
    id: string;
    name: string;
    file: File;
    period: string;
    periodKey: string;
  }>,
  mapping: ColumnMappingConfig
) {
  const core = await runCoreConsolidation(requestId, hisFiles, mapping);

  postProgress(requestId, {
    phase: 'completed',
    percent: 100,
    currentFile: 'Finalizado',
    processedFiles: hisFiles.length,
    totalFiles: hisFiles.length,
    processedBytes: core.totalBytes,
    totalBytes: core.totalBytes,
    processedRows: core.processedRowsGlobal,
    pendingRows: 0,
    errorsFound: core.errorsFound,
    warningsFound: core.warningsFound,
  });

  postSuccess(requestId, core.result);
}

interface WorkerGeneratedBlobEntry {
  kind: 'vertical' | 'horizontal' | 'combined' | 'observed' | 'errors';
  partIndex: number;
  fileName: string;
  dataRowCount: number;
  excelTotalRows: number;
  buffer: ArrayBuffer;
}

function splitRowsIntoParts(
  rows: string[][],
  baseName: string
): Array<{ partIndex: number; totalParts: number; fileName: string; rowsSlice: string[][] }> {
  if (rows.length === 0) {
    return [{ partIndex: 1, totalParts: 1, fileName: `${baseName}.xlsx`, rowsSlice: [] }];
  }
  const totalParts = Math.ceil(rows.length / EXCEL_MAX_DATA_ROWS_PER_SHEET);
  const parts: Array<{
    partIndex: number;
    totalParts: number;
    fileName: string;
    rowsSlice: string[][];
  }> = [];
  for (let p = 0; p < totalParts; p++) {
    const start = p * EXCEL_MAX_DATA_ROWS_PER_SHEET;
    const end = Math.min(start + EXCEL_MAX_DATA_ROWS_PER_SHEET, rows.length);
    const fileName =
      totalParts > 1 ? `${baseName}_Parte_${p + 1}.xlsx` : `${baseName}.xlsx`;
    parts.push({
      partIndex: p + 1,
      totalParts,
      fileName,
      rowsSlice: rows.slice(start, end),
    });
  }
  return parts;
}

function buildSearchArtifactsForMonth(
  periodKey: string,
  year: number,
  month: number,
  headers: string[],
  rows: string[][]
): {
  bucketRows: string[][][];
  patientSummaries: StoredPatientSummary[];
  facets: StoredFilterFacetRecord;
} {
  const norm = buildNormalizedHeaderIndexMap(headers);
  const iAnio = findColumnIndex(norm, ['anio', 'ano']);
  const iMes = findColumnIndex(norm, ['mes']);
  const iDia = findColumnIndex(norm, ['dia']);
  const iMicro = findColumnIndex(norm, ['descripcion_microred', 'microred']);
  const iEstab = findColumnIndex(norm, ['nombre_establecimiento', 'descripcion_establecimiento']);
  const iCodUnico = findColumnIndex(norm, ['codigo_unico']);
  const iIdEstab = findColumnIndex(norm, ['id_establecimiento']);
  const iUps = findColumnIndex(norm, ['descripcion_ups', 'ups']);
  const iIdUps = findColumnIndex(norm, ['id_ups']);
  const iIdPac = findColumnIndex(norm, ['id_paciente']);
  const iTipoDoc = findColumnIndex(norm, ['id_tipo_documento_paciente', 'tipo_doc_paciente']);
  const iDni = findColumnIndex(norm, ['numero_documento_paciente', 'dni']);
  const iApPat = findColumnIndex(norm, ['apellido_paterno_paciente']);
  const iApMat = findColumnIndex(norm, ['apellido_materno_paciente']);
  const iNombres = findColumnIndex(norm, ['nombres_paciente']);
  const iFechaNac = findColumnIndex(norm, ['fecha_nacimiento_paciente']);
  const iGenero = findColumnIndex(norm, ['genero', 'sexo']);
  const iHcl = findColumnIndex(norm, ['historia_clinica']);
  const iFicha = findColumnIndex(norm, ['ficha_familiar']);
  const iIdEtnia = findColumnIndex(norm, ['id_etnia']);
  const iDescEtnia = findColumnIndex(norm, ['descripcion_etnia']);
  const iIdFin = findColumnIndex(norm, ['id_financiador']);
  const iDescFin = findColumnIndex(norm, ['descripcion_financiador']);
  const iEdadAct = findColumnIndex(norm, ['edad_anios_paciente_fechaactual']);

  const bucketRows: string[][][] = Array.from({ length: ATTENTION_CHUNK_BUCKETS }, () => []);
  const patientMap = new Map<
    string,
    {
      summary: StoredPatientSummary;
      daysSet: Set<string>;
      microSet: Set<string>;
      estabSet: Set<string>;
      upsSet: Set<string>;
      scopeMap: Map<string, { m: string; e: string; u: string; d: string; c: number }>;
    }
  >();

  const facetDays = new Set<string>();
  const facetMicroReds = new Set<string>();
  const facetEstabs = new Set<string>();
  const facetUpss = new Set<string>();
  const microRedToEstabsMap = new Map<string, Set<string>>();
  const estabToUpssMap = new Map<string, Set<string>>();
  const microRedToUpssMap = new Map<string, Set<string>>();

  const addRel = (map: Map<string, Set<string>>, key: string, val: string) => {
    if (!key || !val) return;
    let set = map.get(key);
    if (!set) {
      set = new Set<string>();
      map.set(key, set);
    }
    set.add(val);
  };

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const dni = iDni >= 0 ? (row[iDni] ?? '').trim() : '';
    const idPaciente = iIdPac >= 0 ? (row[iIdPac] ?? '').trim() : '';
    const patientKey = dni || idPaciente || `__anon_${r}`;
    const bucket = hashBucketForPatient(patientKey);
    bucketRows[bucket].push(row);

    const micro = iMicro >= 0 ? (row[iMicro] ?? '').trim() : '';
    const estab =
      (iEstab >= 0 ? (row[iEstab] ?? '').trim() : '') ||
      (iCodUnico >= 0 ? (row[iCodUnico] ?? '').trim() : '') ||
      (iIdEstab >= 0 ? (row[iIdEstab] ?? '').trim() : '');
    const ups =
      (iUps >= 0 ? (row[iUps] ?? '').trim() : '') ||
      (iIdUps >= 0 ? (row[iIdUps] ?? '').trim() : '');
    const dia = iDia >= 0 ? (row[iDia] ?? '').trim() : '';

    if (dia) facetDays.add(dia);
    if (micro) facetMicroReds.add(micro);
    if (estab) facetEstabs.add(estab);
    if (ups) facetUpss.add(ups);

    addRel(microRedToEstabsMap, micro, estab);
    addRel(estabToUpssMap, estab, ups);
    addRel(microRedToUpssMap, micro, ups);

    let entry = patientMap.get(patientKey);
    if (!entry) {
      const apPat = iApPat >= 0 ? (row[iApPat] ?? '').trim() : '';
      const apMat = iApMat >= 0 ? (row[iApMat] ?? '').trim() : '';
      const nombres = iNombres >= 0 ? (row[iNombres] ?? '').trim() : '';
      const fullNameNorm = `${apPat} ${apMat} ${nombres}`
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      entry = {
        summary: {
          id: `${periodKey}|${patientKey}`,
          periodKey,
          anio: (iAnio >= 0 ? (row[iAnio] ?? '').trim() : '') || String(year),
          mes: (iMes >= 0 ? (row[iMes] ?? '').trim() : '') || String(month),
          patientKey,
          idPaciente,
          tipoDoc: iTipoDoc >= 0 ? (row[iTipoDoc] ?? '').trim() : '',
          dni,
          apPat,
          apMat,
          nombres,
          fullNameNorm,
          fechaNac: iFechaNac >= 0 ? (row[iFechaNac] ?? '').trim() : '',
          genero: iGenero >= 0 ? (row[iGenero] ?? '').trim() : '',
          historiaClinica: iHcl >= 0 ? (row[iHcl] ?? '').trim() : '',
          fichaFamiliar: iFicha >= 0 ? (row[iFicha] ?? '').trim() : '',
          idEtnia: iIdEtnia >= 0 ? (row[iIdEtnia] ?? '').trim() : '',
          descEtnia: iDescEtnia >= 0 ? (row[iDescEtnia] ?? '').trim() : '',
          idFinanciador: iIdFin >= 0 ? (row[iIdFin] ?? '').trim() : '',
          descFinanciador: iDescFin >= 0 ? (row[iDescFin] ?? '').trim() : '',
          edadAniosActual: iEdadAct >= 0 ? (row[iEdadAct] ?? '').trim() : '',
          attentionsCount: 0,
          chunkBucket: bucket,
          days: [],
          microReds: [],
          establecimientos: [],
          upss: [],
        },
        daysSet: new Set<string>(),
        microSet: new Set<string>(),
        estabSet: new Set<string>(),
        upsSet: new Set<string>(),
        scopeMap: new Map(),
      };
      patientMap.set(patientKey, entry);
    }

    entry.summary.attentionsCount++;
    if (dia) entry.daysSet.add(dia);
    if (micro) entry.microSet.add(micro);
    if (estab) entry.estabSet.add(estab);
    if (ups) entry.upsSet.add(ups);

    const scopeKey = `${micro}\u0001${estab}\u0001${ups}\u0001${dia}`;
    const sc = entry.scopeMap.get(scopeKey);
    if (sc) {
      sc.c++;
    } else {
      entry.scopeMap.set(scopeKey, { m: micro, e: estab, u: ups, d: dia, c: 1 });
    }
  }

  const patientSummaries: StoredPatientSummary[] = [];
  for (const item of patientMap.values()) {
    item.summary.days = Array.from(item.daysSet);
    item.summary.microReds = Array.from(item.microSet);
    item.summary.establecimientos = Array.from(item.estabSet);
    item.summary.upss = Array.from(item.upsSet);
    if (item.scopeMap.size > 1) {
      item.summary.scopeCounts = Array.from(item.scopeMap.values());
    }
    patientSummaries.push(item.summary);
  }

  const mapToSortedRecord = (m: Map<string, Set<string>>): Record<string, string[]> => {
    const out: Record<string, string[]> = {};
    for (const [k, v] of m.entries()) {
      out[k] = Array.from(v).sort((a, b) => a.localeCompare(b, 'es'));
    }
    return out;
  };

  return {
    bucketRows,
    patientSummaries,
    facets: {
      periodKey,
      year: String(year),
      month,
      days: Array.from(facetDays).sort((a, b) => Number(a) - Number(b)),
      microReds: Array.from(facetMicroReds).sort((a, b) => a.localeCompare(b, 'es')),
      establecimientos: Array.from(facetEstabs).sort((a, b) => a.localeCompare(b, 'es')),
      upss: Array.from(facetUpss).sort((a, b) => a.localeCompare(b, 'es')),
      microRedToEstabs: mapToSortedRecord(microRedToEstabsMap),
      estabToUpss: mapToSortedRecord(estabToUpssMap),
      microRedToUpss: mapToSortedRecord(microRedToUpssMap),
    },
  };
}

async function handleConsolidateMonthPackage(
  requestId: string,
  payload: {
    hisFile: {
      id: string;
      name: string;
      file: File;
      period: string;
      periodKey: string;
      year: number;
      month: number;
    };
    mapping: ColumnMappingConfig;
  }
) {
  const { hisFile, mapping } = payload;
  const startTime = performance.now();
  const core = await runCoreConsolidation(requestId, [hisFile], mapping);

  const horizontal = buildPlanoHorizontalDataset(
    core.consolidatedHeaders,
    core.consolidatedMatrix
  );

  const names = getMonthlyReportBaseNames(hisFile.month);
  const periodKey = `${hisFile.year}-${String(hisFile.month).padStart(2, '0')}`;

  const verticalSlices = splitRowsIntoParts(core.consolidatedMatrix, names.verticalBase);
  const horizontalSlices = splitRowsIntoParts(horizontal.rows, names.horizontalBase);

  const maxPartsCombined = Math.max(verticalSlices.length, horizontalSlices.length);
  const generatedBlobs: WorkerGeneratedBlobEntry[] = [];
  const verticalParts: MonthlyReportFilePart[] = [];
  const horizontalParts: MonthlyReportFilePart[] = [];
  const combinedParts: MonthlyReportFilePart[] = [];

  // Build Reporte_Vertical_<MES>.xlsx (parts if > 1,048,575 data rows)
  for (const part of verticalSlices) {
    const buf = await buildStreamingXlsxArrayBuffer(
      core.consolidatedHeaders,
      part.rowsSlice,
      'REPORTE PLANO VERTICAL',
      'No se generaron registros consolidados para este mes.'
    );
    verticalParts.push({
      partIndex: part.partIndex,
      totalParts: part.totalParts,
      fileName: part.fileName,
      dataRowCount: part.rowsSlice.length,
      excelTotalRows: part.rowsSlice.length + 1,
      sizeBytes: buf.byteLength,
    });
    generatedBlobs.push({
      kind: 'vertical',
      partIndex: part.partIndex,
      fileName: part.fileName,
      dataRowCount: part.rowsSlice.length,
      excelTotalRows: part.rowsSlice.length + 1,
      buffer: buf,
    });
  }

  // Build Reporte_Horizontal_<MES>.xlsx (parts if > 1,048,575 data rows)
  for (const part of horizontalSlices) {
    const buf = await buildStreamingXlsxArrayBuffer(
      horizontal.headers,
      part.rowsSlice,
      'REPORTE PLANO HORIZONTAL',
      'No se encontraron atenciones con Id_Correlativo_Item entre 1 y 23 para este mes.'
    );
    horizontalParts.push({
      partIndex: part.partIndex,
      totalParts: part.totalParts,
      fileName: part.fileName,
      dataRowCount: part.rowsSlice.length,
      excelTotalRows: part.rowsSlice.length + 1,
      sizeBytes: buf.byteLength,
    });
    generatedBlobs.push({
      kind: 'horizontal',
      partIndex: part.partIndex,
      fileName: part.fileName,
      dataRowCount: part.rowsSlice.length,
      excelTotalRows: part.rowsSlice.length + 1,
      buffer: buf,
    });
  }

  // Build 2-sheet Reporte_Consolidado_<MES>.xlsx (Hoja 1: REPORTE PLANO VERTICAL, Hoja 2: REPORTE PLANO HORIZONTAL)
  for (let p = 0; p < maxPartsCombined; p++) {
    const vPart = verticalSlices[p];
    const hPart = horizontalSlices[p];
    const partIndex = p + 1;
    const fileName =
      maxPartsCombined > 1
        ? `${names.combinedBase}_Parte_${partIndex}.xlsx`
        : `${names.combinedBase}.xlsx`;

    const sheetsToInclude = [];
    if (vPart) {
      sheetsToInclude.push({
        name: 'REPORTE PLANO VERTICAL',
        headers: core.consolidatedHeaders,
        rows: vPart.rowsSlice,
        emptyNotice: 'No se generaron registros consolidados para este mes.',
      });
    }
    if (hPart) {
      sheetsToInclude.push({
        name: 'REPORTE PLANO HORIZONTAL',
        headers: horizontal.headers,
        rows: hPart.rowsSlice,
        emptyNotice: 'No se encontraron atenciones con Id_Correlativo_Item entre 1 y 23.',
      });
    }

    const buf = await buildMultiSheetStreamingXlsxArrayBuffer(sheetsToInclude);
    const dataCount = (vPart?.rowsSlice.length ?? 0) + (hPart?.rowsSlice.length ?? 0);
    combinedParts.push({
      partIndex,
      totalParts: maxPartsCombined,
      fileName,
      dataRowCount: dataCount,
      excelTotalRows:
        (vPart ? vPart.rowsSlice.length + 1 : 0) + (hPart ? hPart.rowsSlice.length + 1 : 0),
      sizeBytes: buf.byteLength,
    });
    generatedBlobs.push({
      kind: 'combined',
      partIndex,
      fileName,
      dataRowCount: dataCount,
      excelTotalRows: dataCount + sheetsToInclude.length,
      buffer: buf,
    });
  }

  // Build compressed IndexedDB search index buckets & patient summaries
  const artifacts = buildSearchArtifactsForMonth(
    periodKey,
    hisFile.year,
    hisFile.month,
    core.consolidatedHeaders,
    core.consolidatedMatrix
  );

  const attentionChunks: StoredAttentionChunkRecord[] = [];
  for (let b = 0; b < artifacts.bucketRows.length; b++) {
    const bucketData = artifacts.bucketRows[b];
    if (bucketData.length === 0) continue;
    const { compressed, payload: encodedPayload } = await compressJsonPayload(bucketData);
    attentionChunks.push({
      chunkId: `${periodKey}__b${b}`,
      periodKey,
      bucket: b,
      headers: core.consolidatedHeaders,
      compressed,
      payload: encodedPayload,
      rowCount: bucketData.length,
    });
  }

  const totalDurationMs = Math.round(performance.now() - startTime);
  const generatedAt = core.result.summary.generatedAt;

  const monthlySummary: MonthlyConsolidationSummary = {
    periodKey,
    year: hisFile.year,
    month: hisFile.month,
    monthName: names.monthName,
    sourceFileName: hisFile.name,
    sourceFileSize: hisFile.file.size,
    totalRecordsFound: core.processedRowsGlobal,
    rawLinesRead: core.rawLinesReadTotal,
    mergedMultilineRows: core.mergedMultilineRowsTotal,
    codPrimarioDuplicatesRemoved: core.codPrimarioDuplicatesRemoved,
    totalConsolidated: core.consolidatedMatrix.length,
    totalHorizontal: horizontal.rows.length,
    totalObserved: core.observedMatrix.length,
    totalErrors: core.errorMatrix.length,
    durationMs: totalDurationMs,
    generatedAt,
    verticalFileName: `${names.verticalBase}.xlsx`,
    horizontalFileName: `${names.horizontalBase}.xlsx`,
    combinedFileName: `${names.combinedBase}.xlsx`,
    verticalParts,
    horizontalParts,
    combinedParts,
    exceededExcelLimit:
      core.consolidatedMatrix.length > EXCEL_MAX_DATA_ROWS_PER_SHEET ||
      horizontal.rows.length > EXCEL_MAX_DATA_ROWS_PER_SHEET,
  };

  const transferables: Transferable[] = [
    ...generatedBlobs.map((b) => b.buffer),
    ...attentionChunks.map((c) => c.payload),
  ];

  const responsePayload = {
    monthlySummary,
    consolidationResult: core.result,
    generatedBlobs,
    patientSummaries: artifacts.patientSummaries,
    attentionChunks,
    facets: artifacts.facets,
    horizontalHeaders: horizontal.headers,
  };

  (
    self as unknown as { postMessage: (msg: unknown, transfer: Transferable[]) => void }
  ).postMessage({ requestId, kind: 'RESULT', result: responsePayload }, transferables);
}

async function processWorkerRequest(event: MessageEvent<WorkerRequest>) {
  const { requestId, type, payload } = event.data;

  try {
    if (type === 'INSPECT_HIS_FILE') {
      await handleInspectHisFile(requestId, payload.id, payload.file);
    } else if (type === 'LOAD_MASTER_FILE') {
      await handleLoadMasterFile(requestId, payload.masterType, payload.file);
    } else if (type === 'CLEAR_MASTER') {
      masterStore[payload.masterType] = null;
      postSuccess(requestId, { cleared: payload.masterType });
    } else if (type === 'LOAD_OPTIONAL_CATALOG') {
      await handleLoadOptionalCatalog(requestId, payload.catalogType, payload.file);
    } else if (type === 'LOAD_CATALOG_WORKBOOK') {
      await handleLoadCatalogWorkbook(requestId, payload.file);
    } else if (type === 'CLEAR_OPTIONAL_CATALOG') {
      optionalCatalogStore[payload.catalogType] = null;
      postSuccess(requestId, { cleared: payload.catalogType });
    } else if (type === 'VALIDATE_ALL') {
      await handleValidateAll(requestId, payload.hisFiles, payload.mapping);
    } else if (type === 'CONSOLIDATE_ALL') {
      await handleConsolidateAll(requestId, payload.hisFiles, payload.mapping);
    } else if (type === 'CONSOLIDATE_MONTH_PACKAGE') {
      await handleConsolidateMonthPackage(requestId, payload);
    } else if (type === 'EXPORT_CACHED_DATASET') {
      if (!lastExportCache) {
        throw new Error(
          'No hay un consolidado vigente en memoria. Presiona "GENERAR CONSOLIDADO HIS" nuevamente.'
        );
      }
      const { dataset, format, sheetName, emptyNotice } = payload;
      const target =
        dataset === 'horizontal'
          ? buildPlanoHorizontalDataset(
              lastExportCache.consolidated.headers,
              lastExportCache.consolidated.rows
            )
          : lastExportCache[dataset];

      let buffer: ArrayBuffer;
      if (format === 'csv') {
        buffer = buildCsvArrayBuffer(target.headers, target.rows, emptyNotice);
      } else {
        buffer = await buildStreamingXlsxArrayBuffer(
          target.headers,
          target.rows,
          sheetName,
          emptyNotice,
          (percent) => {
            postProgress(requestId, {
              phase: 'consolidating',
              percent,
              currentFile: sheetName,
              processedFiles: 0,
              totalFiles: 1,
              processedBytes: 0,
              totalBytes: 0,
              processedRows: Math.round((percent / 100) * target.rows.length),
              pendingRows: 0,
              errorsFound: 0,
              warningsFound: 0,
            });
          }
        );
      }

      (self as unknown as { postMessage: (msg: unknown, transfer: Transferable[]) => void }).postMessage(
        { requestId, kind: 'RESULT', result: { buffer, rowCount: target.rows.length } },
        [buffer]
      );
    } else if (type === 'EXPORT_XLSX_SHEET') {
      const { rows, headers, sheetName, emptyNotice } = payload;
      const wb = XLSX.utils.book_new();
      if (rows.length === 0) {
        const ws = XLSX.utils.aoa_to_sheet([[emptyNotice]]);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      } else {
        const orderedHeaders = headers.length > 0 ? headers : Object.keys(rows[0] || {});
        const aoa: string[][] = new Array(rows.length + 1);
        aoa[0] = orderedHeaders;
        for (let r = 0; r < rows.length; r++) {
          const rec = rows[r];
          const line = new Array<string>(orderedHeaders.length);
          for (let c = 0; c < orderedHeaders.length; c++) {
            line[c] = rec[orderedHeaders[c]] ?? '';
          }
          aoa[r + 1] = line;
        }
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      }
      const rawOut = XLSX.write(wb, {
        bookType: 'xlsx',
        type: 'array',
        compression: true,
      }) as Uint8Array | number[];
      const uint8 = rawOut instanceof Uint8Array ? rawOut : new Uint8Array(rawOut);
      const buffer =
        uint8.byteOffset === 0 && uint8.byteLength === uint8.buffer.byteLength
          ? uint8.buffer
          : uint8.slice().buffer;
      (self as unknown as { postMessage: (msg: unknown, transfer: Transferable[]) => void }).postMessage(
        { requestId, kind: 'RESULT', result: buffer },
        [buffer]
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error inesperado en el procesador HIS.';
    postError(requestId, message);
  }
}

let workerTaskQueue: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const next = workerTaskQueue.then(() => processWorkerRequest(event));
  workerTaskQueue = next.catch(() => {});
  return next;
};

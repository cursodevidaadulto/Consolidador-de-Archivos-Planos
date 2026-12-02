import { NUMERIC_CONSOLIDADO_COLUMNS } from '../services/minsaSchema';

export const EXCEL_MAX_TOTAL_ROWS_PER_SHEET = 1_048_576;
export const EXCEL_MAX_DATA_ROWS_PER_SHEET = 1_048_575; // 1 header row + 1,048,575 data rows = 1,048,576
const CHUNK_ROWS = 8_000;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function updateCrc32(crc: number, bytes: Uint8Array): number {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function colIndexToLetters(idx: number): string {
  let s = '';
  let n = idx;
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

/**
 * Fast-path XML escaping: returns original string without allocation when no special chars exist.
 */
function escapeXmlFast(value: string): string {
  const len = value.length;
  let needsEscape = false;
  for (let i = 0; i < len; i++) {
    const code = value.charCodeAt(i);
    if (
      code === 38 || // &
      code === 60 || // <
      code === 62 || // >
      code === 34 || // "
      code < 32 && code !== 9 && code !== 10 && code !== 13 ||
      code === 0xfffe ||
      code === 0xffff
    ) {
      needsEscape = true;
      break;
    }
  }
  if (!needsEscape) return value;

  let out = '';
  for (let i = 0; i < len; i++) {
    const code = value.charCodeAt(i);
    if (code === 38) out += '&amp;';
    else if (code === 60) out += '&lt;';
    else if (code === 62) out += '&gt;';
    else if (code === 34) out += '&quot;';
    else if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 0xfffe || code === 0xffff) {
      continue;
    } else {
      out += value[i];
    }
  }
  return out;
}

function isSafeExcelNumberFast(isNumCol: boolean, raw: string): boolean {
  if (!isNumCol) return false;
  const len = raw.length;
  if (len === 0 || len > 15) return false;
  let i = 0;
  if (raw.charCodeAt(0) === 45) {
    if (len === 1) return false;
    i = 1;
  }
  const firstDigit = raw.charCodeAt(i);
  if (firstDigit < 48 || firstDigit > 57) return false;
  if (firstDigit === 48 && i + 1 < len && raw.charCodeAt(i + 1) !== 46) {
    return false; // Leading zero like "05" -> keep as text
  }
  let seenDot = false;
  for (let k = i + 1; k < len; k++) {
    const c = raw.charCodeAt(k);
    if (c === 46) {
      if (seenDot || k === len - 1) return false;
      seenDot = true;
    } else if (c < 48 || c > 57) {
      return false;
    }
  }
  return true;
}

function getColumnWidth(header: string): number {
  const lower = header.toLowerCase();
  if (lower.includes('nombre') || lower.includes('apellido') || lower.includes('descripcion')) {
    return 26;
  }
  if (lower.includes('fecha_registro') || lower.includes('fecha_modificacion')) {
    return 22;
  }
  if (lower.includes('fecha_') || lower.includes('grupo_edad')) {
    return 18;
  }
  if (lower.includes('edad_') || lower.includes('cod_primario') || lower.includes('numero_documento')) {
    return 16;
  }
  if (lower.includes('anio') || lower === 'mes' || lower === 'dia' || lower.includes('tipo_')) {
    return 10;
  }
  return Math.min(28, Math.max(12, header.length + 4));
}

interface ZipEntryRecord {
  nameBytes: Uint8Array;
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
  localHeaderOffset: number;
  chunks: Uint8Array[];
}

const textEncoder = new TextEncoder();

async function compressStreamChunks(
  writeContent: (pushText: (chunk: string) => Promise<void>) => Promise<void>
): Promise<{
  chunks: Uint8Array[];
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
}> {
  let crc = 0;
  let uncompressedSize = 0;

  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      const reader = cs.readable.getReader();
      const compressedChunks: Uint8Array[] = [];
      let compressedSize = 0;

      const drainPromise = (async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            compressedChunks.push(value);
            compressedSize += value.byteLength;
          }
        }
      })();

      await writeContent(async (text) => {
        if (!text) return;
        const bytes = textEncoder.encode(text);
        uncompressedSize += bytes.byteLength;
        crc = updateCrc32(crc, bytes);
        await writer.write(bytes);
      });

      await writer.close();
      await drainPromise;

      return {
        chunks: compressedChunks,
        crc32: crc,
        compressedSize,
        uncompressedSize,
        compressionMethod: 8,
      };
    } catch {
      crc = 0;
      uncompressedSize = 0;
    }
  }

  const rawChunks: Uint8Array[] = [];
  await writeContent(async (text) => {
    if (!text) return;
    const bytes = textEncoder.encode(text);
    uncompressedSize += bytes.byteLength;
    crc = updateCrc32(crc, bytes);
    rawChunks.push(bytes);
  });

  return {
    chunks: rawChunks,
    crc32: crc,
    compressedSize: uncompressedSize,
    uncompressedSize,
    compressionMethod: 0,
  };
}

async function createStaticZipEntry(
  filename: string,
  xmlContent: string,
  localHeaderOffset: number
): Promise<{ entry: ZipEntryRecord; nextOffset: number }> {
  const nameBytes = textEncoder.encode(filename);
  const compressed = await compressStreamChunks(async (pushText) => {
    await pushText(xmlContent);
  });

  const localHeaderSize = 30 + nameBytes.byteLength;
  const nextOffset = localHeaderOffset + localHeaderSize + compressed.compressedSize;

  return {
    entry: {
      nameBytes,
      crc32: compressed.crc32,
      compressedSize: compressed.compressedSize,
      uncompressedSize: compressed.uncompressedSize,
      compressionMethod: compressed.compressionMethod,
      localHeaderOffset,
      chunks: compressed.chunks,
    },
    nextOffset,
  };
}

function buildLocalFileHeader(entry: ZipEntryRecord): Uint8Array {
  const buf = new ArrayBuffer(30 + entry.nameBytes.byteLength);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true);
  view.setUint16(8, entry.compressionMethod, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, 0x5421, true);
  view.setUint32(14, entry.crc32, true);
  view.setUint32(18, entry.compressedSize, true);
  view.setUint32(22, entry.uncompressedSize, true);
  view.setUint16(26, entry.nameBytes.byteLength, true);
  view.setUint16(28, 0, true);
  bytes.set(entry.nameBytes, 30);

  return bytes;
}

function buildCentralDirectoryHeader(entry: ZipEntryRecord): Uint8Array {
  const buf = new ArrayBuffer(46 + entry.nameBytes.byteLength);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0x0800, true);
  view.setUint16(10, entry.compressionMethod, true);
  view.setUint16(12, 0, true);
  view.setUint16(14, 0x5421, true);
  view.setUint32(16, entry.crc32, true);
  view.setUint32(20, entry.compressedSize, true);
  view.setUint32(24, entry.uncompressedSize, true);
  view.setUint16(28, entry.nameBytes.byteLength, true);
  view.setUint16(30, 0, true);
  view.setUint16(32, 0, true);
  view.setUint16(34, 0, true);
  view.setUint16(36, 0, true);
  view.setUint32(38, 0, true);
  view.setUint32(42, entry.localHeaderOffset, true);
  bytes.set(entry.nameBytes, 46);

  return bytes;
}

function buildEndOfCentralDirectory(
  entryCount: number,
  centralDirSize: number,
  centralDirOffset: number
): Uint8Array {
  const buf = new ArrayBuffer(22);
  const view = new DataView(buf);

  view.setUint32(0, 0x06054b50, true);
  view.setUint16(4, 0, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, entryCount, true);
  view.setUint16(10, entryCount, true);
  view.setUint32(12, centralDirSize, true);
  view.setUint32(16, centralDirOffset, true);
  view.setUint16(20, 0, true);

  return new Uint8Array(buf);
}

async function buildWorksheetZipEntry(
  sheetPath: string,
  headers: string[],
  rowsSlice: string[][],
  emptyNotice: string,
  localHeaderOffset: number,
  onProgress?: (rowsWritten: number) => void
): Promise<{ entry: ZipEntryRecord; nextOffset: number }> {
  const nameBytes = textEncoder.encode(sheetPath);
  const colLetters = headers.map((_, idx) => colIndexToLetters(idx));
  const isNumColFlags = headers.map((h) => NUMERIC_CONSOLIDADO_COLUMNS.has(h));
  const lastColLetter = colLetters[colLetters.length - 1] || 'A';

  const compressed = await compressStreamChunks(async (pushText) => {
    const headerStart =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/>';

    await pushText(headerStart);

    if (headers.length > 0) {
      let colsXml = '<cols>';
      for (let c = 0; c < headers.length; c++) {
        const w = getColumnWidth(headers[c]);
        colsXml += `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`;
      }
      colsXml += '</cols>';
      await pushText(colsXml);
    }

    await pushText('<sheetData>');

    if (rowsSlice.length === 0 && headers.length === 0) {
      await pushText(
        `<row r="1"><c r="A1" t="inlineStr"><is><t>${escapeXmlFast(emptyNotice)}</t></is></c></row>`
      );
    } else {
      const hParts: string[] = ['<row r="1" ht="20" customHeight="1">'];
      for (let c = 0; c < headers.length; c++) {
        hParts.push(
          `<c r="${colLetters[c]}1" s="1" t="inlineStr"><is><t>${escapeXmlFast(headers[c])}</t></is></c>`
        );
      }
      hParts.push('</row>');
      await pushText(hParts.join(''));

      if (rowsSlice.length === 0) {
        await pushText(
          `<row r="2"><c r="A2" t="inlineStr"><is><t>${escapeXmlFast(emptyNotice)}</t></is></c></row>`
        );
      } else {
        const chunkParts: string[] = [];
        for (let r = 0; r < rowsSlice.length; r++) {
          const excelRowNum = r + 2;
          const row = rowsSlice[r];
          chunkParts.push(`<row r="${excelRowNum}">`);

          for (let c = 0; c < headers.length; c++) {
            const val = row[c];
            if (!val) continue;
            if (isSafeExcelNumberFast(isNumColFlags[c], val)) {
              chunkParts.push(`<c r="${colLetters[c]}${excelRowNum}"><v>${val}</v></c>`);
            } else {
              const preserve =
                val.charCodeAt(0) === 32 || val.charCodeAt(val.length - 1) === 32
                  ? ' xml:space="preserve"'
                  : '';
              chunkParts.push(
                `<c r="${colLetters[c]}${excelRowNum}" t="inlineStr"><is><t${preserve}>${escapeXmlFast(val)}</t></is></c>`
              );
            }
          }

          chunkParts.push('</row>');

          if ((r + 1) % CHUNK_ROWS === 0) {
            await pushText(chunkParts.join(''));
            chunkParts.length = 0;
            onProgress?.(r + 1);
          }
        }
        if (chunkParts.length > 0) {
          await pushText(chunkParts.join(''));
          chunkParts.length = 0;
        }
        onProgress?.(rowsSlice.length);
      }
    }

    const totalExcelRows = Math.max(1, rowsSlice.length + 1);
    const filterXml =
      headers.length > 0 ? `<autoFilter ref="A1:${lastColLetter}${totalExcelRows}"/>` : '';

    await pushText(`</sheetData>${filterXml}</worksheet>`);
  });

  const localHeaderSize = 30 + nameBytes.byteLength;
  const nextOffset = localHeaderOffset + localHeaderSize + compressed.compressedSize;

  return {
    entry: {
      nameBytes,
      crc32: compressed.crc32,
      compressedSize: compressed.compressedSize,
      uncompressedSize: compressed.uncompressedSize,
      compressionMethod: compressed.compressionMethod,
      localHeaderOffset,
      chunks: compressed.chunks,
    },
    nextOffset,
  };
}

export interface StreamingSheetInput {
  name: string;
  headers: string[];
  rows: string[][];
  emptyNotice: string;
}

function sanitizeExcelSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Hoja1';
}

export async function buildMultiSheetStreamingXlsxArrayBuffer(
  sheetsInput: StreamingSheetInput[],
  onProgress?: (percent: number) => void
): Promise<ArrayBuffer> {
  const sheetSlices: Array<{
    name: string;
    headers: string[];
    rows: string[][];
    emptyNotice: string;
  }> = [];

  const usedNames = new Set<string>();
  const ensureUniqueName = (rawName: string): string => {
    const candidate = sanitizeExcelSheetName(rawName);
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    let counter = 2;
    while (true) {
      const suffix = `_${counter}`;
      const attempt = `${candidate.slice(0, 31 - suffix.length)}${suffix}`;
      if (!usedNames.has(attempt)) {
        usedNames.add(attempt);
        return attempt;
      }
      counter++;
    }
  };

  for (const sheet of sheetsInput) {
    if (sheet.rows.length === 0) {
      sheetSlices.push({
        name: ensureUniqueName(sheet.name),
        headers: sheet.headers,
        rows: [],
        emptyNotice: sheet.emptyNotice,
      });
    } else {
      const totalParts = Math.ceil(sheet.rows.length / EXCEL_MAX_DATA_ROWS_PER_SHEET);
      for (let p = 0; p < totalParts; p++) {
        const start = p * EXCEL_MAX_DATA_ROWS_PER_SHEET;
        const end = Math.min(start + EXCEL_MAX_DATA_ROWS_PER_SHEET, sheet.rows.length);
        const suffix = totalParts > 1 ? `_${p + 1}` : '';
        const base = sanitizeExcelSheetName(sheet.name);
        const sliceName = ensureUniqueName(`${base.slice(0, 31 - suffix.length)}${suffix}`);
        sheetSlices.push({
          name: sliceName,
          headers: sheet.headers,
          rows: sheet.rows.slice(start, end),
          emptyNotice: sheet.emptyNotice,
        });
      }
    }
  }

  const sheetOverridesXml = sheetSlices
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheetOverridesXml +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const sheetsXml = sheetSlices
    .map((s, i) => `<sheet name="${escapeXmlFast(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets>${sheetsXml}</sheets>` +
    '</workbook>';

  const wbSheetRelsXml = sheetSlices
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  const stylesRelId = sheetSlices.length + 1;
  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    wbSheetRelsXml +
    `<Relationship Id="rId${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2">' +
    '<font><sz val="10"/><color rgb="FF1C2430"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF4472C4"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
    '</cellXfs>' +
    '</styleSheet>';

  const entries: ZipEntryRecord[] = [];
  let offset = 0;

  const staticFiles: Array<[string, string]> = [
    ['[Content_Types].xml', contentTypesXml],
    ['_rels/.rels', rootRelsXml],
    ['xl/workbook.xml', workbookXml],
    ['xl/_rels/workbook.xml.rels', workbookRelsXml],
    ['xl/styles.xml', stylesXml],
  ];

  for (const [name, content] of staticFiles) {
    const res = await createStaticZipEntry(name, content, offset);
    entries.push(res.entry);
    offset = res.nextOffset;
  }

  let rowsDoneBeforeSheet = 0;
  const totalRows = Math.max(
    1,
    sheetSlices.reduce((acc, s) => acc + s.rows.length, 0)
  );

  for (let i = 0; i < sheetSlices.length; i++) {
    const slice = sheetSlices[i];
    const res = await buildWorksheetZipEntry(
      `xl/worksheets/sheet${i + 1}.xml`,
      slice.headers,
      slice.rows,
      slice.emptyNotice,
      offset,
      onProgress
        ? (written) => {
            const pct = Math.min(95, Math.round(((rowsDoneBeforeSheet + written) / totalRows) * 95));
            onProgress(pct);
          }
        : undefined
    );
    entries.push(res.entry);
    offset = res.nextOffset;
    rowsDoneBeforeSheet += slice.rows.length;
  }

  const centralDirOffset = offset;
  const centralDirChunks: Uint8Array[] = [];
  let centralDirSize = 0;

  for (const entry of entries) {
    const cdh = buildCentralDirectoryHeader(entry);
    centralDirChunks.push(cdh);
    centralDirSize += cdh.byteLength;
  }

  const eocd = buildEndOfCentralDirectory(entries.length, centralDirSize, centralDirOffset);
  const totalArchiveSize = centralDirOffset + centralDirSize + eocd.byteLength;

  const out = new Uint8Array(totalArchiveSize);
  let pos = 0;

  for (const entry of entries) {
    const lfh = buildLocalFileHeader(entry);
    out.set(lfh, pos);
    pos += lfh.byteLength;
    for (const chunk of entry.chunks) {
      out.set(chunk, pos);
      pos += chunk.byteLength;
    }
    entry.chunks.length = 0;
  }

  for (const cdh of centralDirChunks) {
    out.set(cdh, pos);
    pos += cdh.byteLength;
  }
  out.set(eocd, pos);
  onProgress?.(100);

  return out.buffer;
}

export async function buildStreamingXlsxArrayBuffer(
  headers: string[],
  rows: string[][],
  baseSheetName: string,
  emptyNotice: string,
  onProgress?: (percent: number) => void
): Promise<ArrayBuffer> {
  return buildMultiSheetStreamingXlsxArrayBuffer(
    [{ name: baseSheetName, headers, rows, emptyNotice }],
    onProgress
  );
}

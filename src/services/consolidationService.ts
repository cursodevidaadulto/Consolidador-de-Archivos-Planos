import type {
  ColumnMappingConfig,
  ConsolidatedResult,
  HisFileItem,
  MonthlyConsolidationSummary,
  ProcessingProgress,
  StoredMonthlyReportMetadata,
  StoredPatientSummary,
  ValidationResultItem,
} from '../types/his.types';
import {
  saveMonthlyConsolidationPackage,
  type StoredAttentionChunkRecord,
  type StoredFilterFacetRecord,
  type StoredReportBlobRecord,
} from './hisStorageService';
import { sendWorkerTask } from './validationService';

export async function runConsolidationInWorker(
  hisFiles: HisFileItem[],
  mapping: ColumnMappingConfig,
  validationResults: ValidationResultItem[],
  onProgress?: (progress: ProcessingProgress) => void
): Promise<ConsolidatedResult> {
  const compactFiles = hisFiles.map((h) => ({
    id: h.id,
    name: h.name,
    file: h.file,
    period: h.period,
    periodKey: h.periodKey,
  }));

  const result = await sendWorkerTask<ConsolidatedResult>(
    'CONSOLIDATE_ALL',
    { hisFiles: compactFiles, mapping },
    onProgress
  );

  return {
    ...result,
    validationResults,
  };
}

interface WorkerMonthPackageResponse {
  monthlySummary: MonthlyConsolidationSummary;
  consolidationResult: ConsolidatedResult;
  generatedBlobs: Array<{
    kind: 'vertical' | 'horizontal' | 'combined' | 'observed' | 'errors';
    partIndex: number;
    fileName: string;
    dataRowCount: number;
    excelTotalRows: number;
    buffer: ArrayBuffer;
  }>;
  patientSummaries: StoredPatientSummary[];
  attentionChunks: StoredAttentionChunkRecord[];
  facets: StoredFilterFacetRecord;
  horizontalHeaders: string[];
}

export interface MonthlyBatchRunOutcome {
  consolidatedResult: ConsolidatedResult;
  persistedReports: StoredMonthlyReportMetadata[];
}

export async function runMonthlyBatchConsolidation(
  monthlyFiles: Array<{
    item: HisFileItem;
    year: number;
    month: number;
  }>,
  mapping: ColumnMappingConfig,
  validationResults: ValidationResultItem[],
  options: {
    replaceExistingPeriodKeys: Set<string>;
    onProgress?: (progress: ProcessingProgress) => void;
    onMonthSaved?: (saved: StoredMonthlyReportMetadata) => void;
  }
): Promise<MonthlyBatchRunOutcome> {
  const startTime = performance.now();
  const ordered = [...monthlyFiles].sort((a, b) => a.month - b.month);
  const totalBytes = ordered.reduce((acc, m) => acc + m.item.file.size, 0);
  let processedBytesSoFar = 0;

  const monthlySummaries: MonthlyConsolidationSummary[] = [];
  const persistedReports: StoredMonthlyReportMetadata[] = [];
  let totalRecordsFound = 0;
  let totalRawLinesRead = 0;
  let totalMergedMultiline = 0;
  let totalCodPrimarioRemoved = 0;
  let totalConsolidated = 0;
  let totalHorizontal = 0;
  let totalObserved = 0;
  let totalErrors = 0;
  let lastHeaders: string[] = [];
  let lastObservedHeaders: string[] = [];
  let lastErrorHeaders: string[] = [];
  const periodsIncluded: string[] = [];
  let lastEmptyNoticeGroups: ConsolidatedResult['summary']['emptyCatalogColumns'] = [];

  for (let i = 0; i < ordered.length; i++) {
    const entry = ordered[i];
    const periodKey = `${entry.year}-${String(entry.month).padStart(2, '0')}`;

    const pkg = await sendWorkerTask<WorkerMonthPackageResponse>(
      'CONSOLIDATE_MONTH_PACKAGE',
      {
        hisFile: {
          id: entry.item.id,
          name: entry.item.name,
          file: entry.item.file,
          period: entry.item.period,
          periodKey,
          year: entry.year,
          month: entry.month,
        },
        mapping,
      },
      (p) => {
        const globalBytes = processedBytesSoFar + p.processedBytes;
        const pct =
          totalBytes > 0 ? Math.min(99, Math.round((globalBytes / totalBytes) * 100)) : p.percent;
        options.onProgress?.({
          ...p,
          percent: pct,
          processedFiles: i,
          totalFiles: ordered.length,
          processedBytes: globalBytes,
          totalBytes,
        });
      }
    );

    processedBytesSoFar += entry.item.file.size;
    const ms = pkg.monthlySummary;
    monthlySummaries.push(ms);

    const verticalTotalBytes = ms.verticalParts.reduce((a, p) => a + p.sizeBytes, 0);
    const horizontalTotalBytes = ms.horizontalParts.reduce((a, p) => a + p.sizeBytes, 0);
    const combinedTotalBytes = ms.combinedParts.reduce((a, p) => a + p.sizeBytes, 0);

    const blobRecords: StoredReportBlobRecord[] = pkg.generatedBlobs.map((b) => ({
      blobId: `${periodKey}__v1__${b.kind}__p${b.partIndex}`,
      periodKey,
      version: 1,
      kind: b.kind,
      partIndex: b.partIndex,
      fileName: b.fileName,
      dataRowCount: b.dataRowCount,
      excelTotalRows: b.excelTotalRows,
      blob: new Blob([b.buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    }));

    const metadata: StoredMonthlyReportMetadata = {
      periodKey,
      year: entry.year,
      month: entry.month,
      monthName: ms.monthName,
      version: 1,
      generatedAt: ms.generatedAt,
      sourceFileName: ms.sourceFileName,
      sourceFileSize: ms.sourceFileSize,
      totalSourceRows: ms.totalRecordsFound,
      verticalRowCount: ms.totalConsolidated,
      verticalExcelTotalRows: ms.totalConsolidated + 1,
      horizontalRowCount: ms.totalHorizontal,
      horizontalExcelTotalRows: ms.totalHorizontal + 1,
      observedCount: ms.totalObserved,
      errorCount: ms.totalErrors,
      verticalFileName: ms.verticalFileName,
      horizontalFileName: ms.horizontalFileName,
      combinedFileName: ms.combinedFileName,
      verticalParts: ms.verticalParts,
      horizontalParts: ms.horizontalParts,
      combinedParts: ms.combinedParts,
      verticalTotalBytes,
      horizontalTotalBytes,
      combinedTotalBytes,
      previousVersionsCount: 0,
      consolidatedHeaders: pkg.consolidationResult.summary.consolidatedHeaders,
      horizontalHeaders: pkg.horizontalHeaders,
    };

    const savedMeta = await saveMonthlyConsolidationPackage(
      {
        metadata,
        blobs: blobRecords,
        patientSummaries: pkg.patientSummaries,
        attentionChunks: pkg.attentionChunks,
        facets: pkg.facets,
      },
      { intentionalReplace: options.replaceExistingPeriodKeys.has(periodKey) }
    );

    persistedReports.push(savedMeta);
    options.onMonthSaved?.(savedMeta);

    totalRecordsFound += ms.totalRecordsFound;
    totalRawLinesRead += ms.rawLinesRead;
    totalMergedMultiline += ms.mergedMultilineRows;
    totalCodPrimarioRemoved += ms.codPrimarioDuplicatesRemoved;
    totalConsolidated += ms.totalConsolidated;
    totalHorizontal += ms.totalHorizontal;
    totalObserved += ms.totalObserved;
    totalErrors += ms.totalErrors;
    lastHeaders = pkg.consolidationResult.summary.consolidatedHeaders;
    lastObservedHeaders = pkg.consolidationResult.summary.observedHeaders;
    lastErrorHeaders = pkg.consolidationResult.summary.errorHeaders;
    lastEmptyNoticeGroups = pkg.consolidationResult.summary.emptyCatalogColumns;
    periodsIncluded.push(`${ms.monthName} ${ms.year} (${periodKey})`);
  }

  const durationMs = Math.round(performance.now() - startTime);

  const consolidatedResult: ConsolidatedResult = {
    summary: {
      totalFilesProcessed: ordered.length,
      totalRecordsFound,
      rawLinesRead: totalRawLinesRead,
      mergedMultilineRows: totalMergedMultiline,
      codPrimarioDuplicatesRemoved: totalCodPrimarioRemoved,
      totalConsolidated,
      totalHorizontal,
      totalObserved,
      totalErrors,
      periodsIncluded,
      generatedAt: new Date().toISOString(),
      durationMs,
      consolidatedHeaders: lastHeaders,
      observedHeaders: lastObservedHeaders,
      errorHeaders: lastErrorHeaders,
      emptyCatalogColumns: lastEmptyNoticeGroups,
      monthlySummaries,
    },
    validationResults,
  };

  options.onProgress?.({
    phase: 'completed',
    percent: 100,
    currentFile: 'Finalizado',
    processedFiles: ordered.length,
    totalFiles: ordered.length,
    processedBytes: totalBytes,
    totalBytes,
    processedRows: totalRecordsFound,
    pendingRows: 0,
    errorsFound: totalErrors,
    warningsFound: totalObserved,
  });

  return { consolidatedResult, persistedReports };
}

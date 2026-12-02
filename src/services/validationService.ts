import type {
  ColumnMappingConfig,
  DetectedHisColumns,
  HisFileItem,
  ProcessingProgress,
  ValidationResultItem,
} from '../types/his.types';
import type {
  CatalogWorkbookLoadResult,
  MasterType,
  OptionalCatalogType,
} from '../types/master.types';

interface PendingRequest<T> {
  resolve: (value: T) => void;
  reject: (err: Error) => void;
  onProgress?: (progress: ProcessingProgress) => void;
}

let workerInstance: Worker | null = null;
const pendingRequests = new Map<string, PendingRequest<unknown>>();

function resetWorkerAndRejectAll(message: string) {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // ignore terminate failures
    }
    workerInstance = null;
  }
  for (const [id, pending] of pendingRequests.entries()) {
    pending.reject(new Error(message));
    pendingRequests.delete(id);
  }
}

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL('../workers/hisProcessor.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerInstance.onmessage = (event: MessageEvent) => {
      const { requestId, kind, progress, result, error } = event.data;
      const pending = pendingRequests.get(requestId);
      if (!pending) return;

      if (kind === 'PROGRESS') {
        pending.onProgress?.(progress);
      } else if (kind === 'RESULT') {
        pendingRequests.delete(requestId);
        pending.resolve(result);
      } else if (kind === 'ERROR') {
        pendingRequests.delete(requestId);
        pending.reject(new Error(error || 'Error en el procesamiento en segundo plano.'));
      }
    };
    workerInstance.onerror = (err) => {
      resetWorkerAndRejectAll(
        err.message || 'Fallo crítico en el procesador de archivos. Vuelve a cargar los archivos.'
      );
    };
    workerInstance.onmessageerror = () => {
      resetWorkerAndRejectAll('Error al transferir datos desde el procesador en segundo plano.');
    };
  }
  return workerInstance;
}

export function sendWorkerTask<T>(
  type: string,
  payload: unknown,
  onProgress?: (progress: ProcessingProgress) => void
): Promise<T> {
  const requestId = `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const worker = getWorker();

  return new Promise<T>((resolve, reject) => {
    pendingRequests.set(requestId, {
      resolve: resolve as (val: unknown) => void,
      reject,
      onProgress,
    });
    worker.postMessage({ requestId, type, payload });
  });
}

export interface InspectHisResult {
  id: string;
  headers: string[];
  delimiter: string;
  estimatedRows: number;
  detectedColumns: DetectedHisColumns;
  period: string;
  periodKey: string;
  detectedYear?: number;
  detectedMonth?: number;
  contentPeriodKey?: string;
}

export interface LoadMasterResult {
  masterType: MasterType;
  headers: string[];
  delimiter: string;
  recordCount: number;
  uniqueCount: number;
  keyColumn: string | null;
  duplicateKeyCount: number;
  exactDuplicateCount: number;
  historyDuplicateCount: number;
  emptyKeyCount: number;
  malformedRowCount: number;
  issues: string[];
  infoNotes: string[];
}

export function inspectHisFileInWorker(id: string, file: File): Promise<InspectHisResult> {
  return sendWorkerTask<InspectHisResult>('INSPECT_HIS_FILE', { id, file });
}

export function loadMasterInWorker(
  masterType: MasterType,
  file: File,
  onProgress?: (progress: ProcessingProgress) => void
): Promise<LoadMasterResult> {
  return sendWorkerTask<LoadMasterResult>('LOAD_MASTER_FILE', { masterType, file }, onProgress);
}

export function clearMasterInWorker(masterType: MasterType): Promise<{ cleared: MasterType }> {
  return sendWorkerTask<{ cleared: MasterType }>('CLEAR_MASTER', { masterType });
}

export interface LoadOptionalCatalogResult {
  catalogType: OptionalCatalogType;
  recordCount: number;
  keyColumn: string | null;
  sheetName?: string;
}

export function loadOptionalCatalogInWorker(
  catalogType: OptionalCatalogType,
  file: File
): Promise<LoadOptionalCatalogResult> {
  return sendWorkerTask<LoadOptionalCatalogResult>('LOAD_OPTIONAL_CATALOG', {
    catalogType,
    file,
  });
}

export function loadCatalogWorkbookInWorker(file: File): Promise<CatalogWorkbookLoadResult> {
  return sendWorkerTask<CatalogWorkbookLoadResult>('LOAD_CATALOG_WORKBOOK', { file });
}

export function clearOptionalCatalogInWorker(
  catalogType: OptionalCatalogType
): Promise<{ cleared: OptionalCatalogType }> {
  return sendWorkerTask<{ cleared: OptionalCatalogType }>('CLEAR_OPTIONAL_CATALOG', {
    catalogType,
  });
}

export function runValidationInWorker(
  hisFiles: HisFileItem[],
  mapping: ColumnMappingConfig,
  onProgress?: (progress: ProcessingProgress) => void
): Promise<ValidationResultItem[]> {
  const compactFiles = hisFiles.map((h) => ({
    id: h.id,
    name: h.name,
    file: h.file,
    period: h.period,
    periodKey: h.periodKey,
    isDuplicate: h.isDuplicate,
  }));
  return sendWorkerTask<ValidationResultItem[]>(
    'VALIDATE_ALL',
    { hisFiles: compactFiles, mapping },
    onProgress
  );
}

export function hasCriticalValidationErrors(results: ValidationResultItem[]): boolean {
  return results.some((r) => r.severity === 'ROJO');
}

export function countValidationSeverities(results: ValidationResultItem[]): {
  verde: number;
  ambar: number;
  rojo: number;
} {
  let verde = 0;
  let ambar = 0;
  let rojo = 0;
  for (const r of results) {
    if (r.severity === 'VERDE') verde++;
    else if (r.severity === 'AMBAR') ambar++;
    else rojo++;
  }
  return { verde, ambar, rojo };
}

import * as XLSX from 'xlsx';
import type {
  AttentionSearchFilters,
  ConsolidatedResult,
  PatientSearchResult,
} from '../types/his.types';
import {
  getAllPartsForStoredReport,
  type StoredReportBlobRecord,
} from './hisStorageService';
import { sendWorkerTask } from './validationService';

export interface ExportOutcome {
  filename: string;
  format: 'xlsx' | 'csv';
  rowCount: number;
}

function formatTimestampForFile(iso: string): string {
  const date = new Date(iso);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}${mm}${dd}_${hh}${min}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.style.display = 'none';
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 60_000);
}

async function exportCachedDatasetFromWorker(
  dataset: 'consolidated' | 'horizontal' | 'observed' | 'errors',
  format: 'xlsx' | 'csv',
  sheetName: string,
  filename: string,
  emptyNotice: string,
  onProgress?: (percent: number) => void
): Promise<ExportOutcome> {
  const { buffer, rowCount } = await sendWorkerTask<{
    buffer: ArrayBuffer;
    rowCount: number;
  }>(
    'EXPORT_CACHED_DATASET',
    {
      dataset,
      format,
      sheetName,
      emptyNotice,
    },
    onProgress ? (p) => onProgress(p.percent) : undefined
  );

  const mimeType =
    format === 'csv'
      ? 'text/csv;charset=utf-8;'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const blob = new Blob([buffer], { type: mimeType });
  downloadBlob(blob, filename);
  return { filename, format, rowCount };
}

export async function exportConsolidatedGeneral(
  result: ConsolidatedResult,
  onProgress?: (percent: number) => void
): Promise<ExportOutcome> {
  const stamp = formatTimestampForFile(result.summary.generatedAt);
  return exportCachedDatasetFromWorker(
    'consolidated',
    'xlsx',
    'Consolidado_HIS',
    `HIS_Consolidado_General_${stamp}.xlsx`,
    'No se generaron registros consolidados sin observaciones.',
    onProgress
  );
}

export async function exportPlanoHorizontal(
  result: ConsolidatedResult,
  onProgress?: (percent: number) => void
): Promise<ExportOutcome> {
  const stamp = formatTimestampForFile(result.summary.generatedAt);
  return exportCachedDatasetFromWorker(
    'horizontal',
    'xlsx',
    'Plano_Horizontal',
    `HIS_Plano_Horizontal_${stamp}.xlsx`,
    'No se encontraron atenciones con Id_Correlativo_Item entre 1 y 23 para el Plano Horizontal.',
    onProgress
  );
}

export async function exportConsolidatedCsv(result: ConsolidatedResult): Promise<ExportOutcome> {
  const stamp = formatTimestampForFile(result.summary.generatedAt);
  return exportCachedDatasetFromWorker(
    'consolidated',
    'csv',
    'Consolidado_HIS',
    `HIS_Consolidado_General_${stamp}.csv`,
    'No se generaron registros consolidados sin observaciones.'
  );
}

export async function exportObservedRecords(
  result: ConsolidatedResult,
  onProgress?: (percent: number) => void
): Promise<ExportOutcome> {
  const stamp = formatTimestampForFile(result.summary.generatedAt);
  return exportCachedDatasetFromWorker(
    'observed',
    'xlsx',
    'Registros_Observados',
    `HIS_Registros_Observados_${stamp}.xlsx`,
    'No se detectaron registros observados durante el procesamiento.',
    onProgress
  );
}

export async function exportErrorRecords(
  result: ConsolidatedResult,
  onProgress?: (percent: number) => void
): Promise<ExportOutcome> {
  const stamp = formatTimestampForFile(result.summary.generatedAt);
  return exportCachedDatasetFromWorker(
    'errors',
    'xlsx',
    'Errores_HIS',
    `HIS_Errores_${stamp}.xlsx`,
    'No se registraron errores estructurales en los archivos procesados.',
    onProgress
  );
}

export async function exportValidationReport(result: ConsolidatedResult): Promise<ExportOutcome> {
  const stamp = formatTimestampForFile(result.summary.generatedAt);
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    ['REPORTE DE VALIDACIÓN Y CONSOLIDACIÓN HIS-MINSA'],
    ['Fecha y hora de generación', new Date(result.summary.generatedAt).toLocaleString('es-PE')],
    ['Total de archivos procesados', result.summary.totalFilesProcessed],
    ['Total de registros encontrados', result.summary.totalRecordsFound],
    ['Total de registros consolidados', result.summary.totalConsolidated],
    ['Total de registros observados', result.summary.totalObserved],
    ['Total de errores estructurales', result.summary.totalErrors],
    ['Períodos incluidos', result.summary.periodsIncluded.join(', ') || 'Sin período identificado'],
    ['Tiempo de procesamiento (ms)', result.summary.durationMs],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen_Ejecutivo');

  const rulesHeaders = [
    'Codigo',
    'Categoria',
    'Archivo_Objetivo',
    'Regla',
    'Estado',
    'Afectados',
    'Resumen',
    'Recomendacion',
  ];
  const rulesAoa: Array<Array<string | number>> = [rulesHeaders];
  for (const v of result.validationResults) {
    rulesAoa.push([
      v.code,
      v.category,
      v.targetFile,
      v.ruleName,
      v.severity,
      v.affectedCount,
      v.summary,
      v.recommendation || '',
    ]);
  }
  const wsRules = XLSX.utils.aoa_to_sheet(rulesAoa);
  XLSX.utils.book_append_sheet(wb, wsRules, 'Validaciones');

  const detailHeaders = [
    'Regla',
    'Severidad',
    'Archivo',
    'Fila',
    'Columna',
    'Valor_Detectado',
    'Detalle',
  ];
  const detailAoa: Array<Array<string | number>> = [detailHeaders];
  for (const v of result.validationResults) {
    for (const d of v.details) {
      detailAoa.push([
        v.code,
        v.severity,
        d.file,
        d.rowNumber ?? '',
        d.column ?? '',
        d.value ?? '',
        d.reason,
      ]);
    }
  }
  const wsDetails =
    detailAoa.length > 1
      ? XLSX.utils.aoa_to_sheet(detailAoa)
      : XLSX.utils.aoa_to_sheet([['Sin incidencias detalladas registradas.']]);
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Detalle_Incidencias');

  const rawOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true }) as
    | Uint8Array
    | number[];
  const uint8 = rawOut instanceof Uint8Array ? rawOut : new Uint8Array(rawOut);
  const blob = new Blob([uint8 as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = `HIS_Reporte_Validacion_${stamp}.xlsx`;
  downloadBlob(blob, filename);
  return { filename, format: 'xlsx', rowCount: result.validationResults.length };
}

export async function downloadStoredMonthlyReport(
  periodKey: string,
  version: number,
  kind: StoredReportBlobRecord['kind']
): Promise<{ downloadedFiles: string[]; totalRows: number }> {
  const parts = await getAllPartsForStoredReport(periodKey, version, kind);
  if (parts.length === 0) {
    throw new Error(
      'No se encontró el archivo Excel almacenado para esa versión o período.'
    );
  }

  const downloadedFiles: string[] = [];
  let totalRows = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    downloadBlob(part.blob, part.fileName);
    downloadedFiles.push(part.fileName);
    totalRows += part.dataRowCount;
    if (parts.length > 1 && i < parts.length - 1) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  return { downloadedFiles, totalRows };
}

function sanitizeDownloadFilePart(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

export function buildConsultaExportFileName(
  filters: AttentionSearchFilters,
  singlePatient?: PatientSearchResult | null
): string {
  if (filters.dni.trim().length > 0) {
    return 'Consulta_Paciente.xlsx';
  }
  if (singlePatient) {
    const fullName = [singlePatient.apPat, singlePatient.apMat, singlePatient.nombres]
      .filter(Boolean)
      .join(' ')
      .trim();
    const safeName = sanitizeDownloadFilePart(fullName);
    if (safeName) {
      return `Consulta_${safeName}.xlsx`;
    }
  }
  const nameFromFilters = [filters.apellidoPaterno, filters.apellidoMaterno, filters.nombres]
    .filter((v) => v.trim().length > 0)
    .join(' ')
    .trim();
  const safeFilterName = sanitizeDownloadFilePart(nameFromFilters);
  if (safeFilterName) {
    return `Consulta_${safeFilterName}.xlsx`;
  }
  return 'Consulta_Atenciones.xlsx';
}

export async function exportConsultaAtencionesToExcel(params: {
  headers: string[];
  rows: string[][];
  filters: AttentionSearchFilters;
  totalPatients: number;
  singlePatient?: PatientSearchResult | null;
  extraFilterLabels?: string[];
}): Promise<ExportOutcome> {
  const { headers, rows, filters, totalPatients, singlePatient, extraFilterLabels = [] } = params;
  const generatedAt = new Date().toLocaleString('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const activeFiltersList: string[] = [];
  if (filters.anio) activeFiltersList.push(`Año: ${filters.anio}`);
  if (filters.mes) activeFiltersList.push(`Mes: ${filters.mes}`);
  if (filters.dia) activeFiltersList.push(`Día: ${filters.dia}`);
  if (filters.microRed) activeFiltersList.push(`Microred: ${filters.microRed}`);
  if (filters.establecimiento) activeFiltersList.push(`Establecimiento: ${filters.establecimiento}`);
  if (filters.ups) activeFiltersList.push(`UPSS: ${filters.ups}`);
  if (filters.dni) activeFiltersList.push(`DNI: ${filters.dni}`);
  if (filters.apellidoPaterno) activeFiltersList.push(`Apellido Paterno: ${filters.apellidoPaterno}`);
  if (filters.apellidoMaterno) activeFiltersList.push(`Apellido Materno: ${filters.apellidoMaterno}`);
  if (filters.nombres) activeFiltersList.push(`Nombres: ${filters.nombres}`);
  for (const label of extraFilterLabels) {
    if (label) activeFiltersList.push(label);
  }

  const wb = XLSX.utils.book_new();

  const summarySheetRows: Array<Array<string | number>> = [
    ['REPORTE DE CONSULTAS DE ATENCIONES HIS-MINSA'],
    ['Fecha y hora de generación', generatedAt],
    ['Total de atenciones encontradas', rows.length],
    ['Total de pacientes en consulta', singlePatient ? 1 : totalPatients],
    [
      'Filtros utilizados',
      activeFiltersList.length > 0 ? activeFiltersList.join(' | ') : 'Sin filtros (todos los registros)',
    ],
  ];

  if (singlePatient) {
    summarySheetRows.push(['']);
    summarySheetRows.push(['IDENTIFICACIÓN DEL PACIENTE']);
    summarySheetRows.push(['DNI / Documento', singlePatient.dni || 'No registrado']);
    summarySheetRows.push(['Apellidos y Nombres', singlePatient.fullName]);
    summarySheetRows.push(['Id_Paciente', singlePatient.idPaciente || '—']);
    summarySheetRows.push(['Fecha de Nacimiento', singlePatient.fechaNac || '—']);
    summarySheetRows.push(['Género', singlePatient.genero || '—']);
    summarySheetRows.push(['Historia Clínica', singlePatient.historiaClinica || '—']);
    summarySheetRows.push(['Ficha Familiar', singlePatient.fichaFamiliar || '—']);
    summarySheetRows.push(['Etnia', singlePatient.descEtnia || '—']);
    summarySheetRows.push(['Financiador', singlePatient.descFinanciador || '—']);
    summarySheetRows.push(['Períodos con atenciones', singlePatient.periods.join(', ') || '—']);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen_Consulta');

  const safeHeaders = headers.length > 0 ? headers : ['Sin columnas'];
  const maxDataRows = 1_048_575;
  if (rows.length === 0) {
    const wsEmpty = XLSX.utils.aoa_to_sheet([safeHeaders, ['No se encontraron atenciones.']]);
    XLSX.utils.book_append_sheet(wb, wsEmpty, 'Atenciones_Encontradas');
  } else {
    const parts = Math.ceil(rows.length / maxDataRows);
    for (let p = 0; p < parts; p++) {
      const slice = rows.slice(p * maxDataRows, (p + 1) * maxDataRows);
      const aoa = [safeHeaders, ...slice];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const tabName = parts > 1 ? `Atenciones_${p + 1}` : 'Atenciones_Encontradas';
      XLSX.utils.book_append_sheet(wb, ws, tabName);
    }
  }

  const rawOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true }) as
    | Uint8Array
    | number[];
  const uint8 = rawOut instanceof Uint8Array ? rawOut : new Uint8Array(rawOut);
  const blob = new Blob([uint8 as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = buildConsultaExportFileName(filters, singlePatient);
  downloadBlob(blob, filename);
  return { filename, format: 'xlsx', rowCount: rows.length };
}

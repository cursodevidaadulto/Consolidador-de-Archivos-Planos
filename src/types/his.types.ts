import type { FileSource, MasterType } from './master.types';

export type HisFileStatus =
  | 'Pendiente'
  | 'Cargando'
  | 'Cargado'
  | 'Validado'
  | 'Listo'
  | 'Error'
  | 'Procesando'
  | 'Procesado';

export interface HisMonthDefinition {
  month: number; // 1..12
  label: string; // ENERO .. DICIEMBRE (SETIEMBRE for month 9)
  shortLabel: string;
  padded: string; // '01' .. '12'
}

export const HIS_MONTHS_CATALOG: readonly HisMonthDefinition[] = [
  { month: 1, label: 'ENERO', shortLabel: 'Ene', padded: '01' },
  { month: 2, label: 'FEBRERO', shortLabel: 'Feb', padded: '02' },
  { month: 3, label: 'MARZO', shortLabel: 'Mar', padded: '03' },
  { month: 4, label: 'ABRIL', shortLabel: 'Abr', padded: '04' },
  { month: 5, label: 'MAYO', shortLabel: 'May', padded: '05' },
  { month: 6, label: 'JUNIO', shortLabel: 'Jun', padded: '06' },
  { month: 7, label: 'JULIO', shortLabel: 'Jul', padded: '07' },
  { month: 8, label: 'AGOSTO', shortLabel: 'Ago', padded: '08' },
  { month: 9, label: 'SETIEMBRE', shortLabel: 'Set', padded: '09' },
  { month: 10, label: 'OCTUBRE', shortLabel: 'Oct', padded: '10' },
  { month: 11, label: 'NOVIEMBRE', shortLabel: 'Nov', padded: '11' },
  { month: 12, label: 'DICIEMBRE', shortLabel: 'Dic', padded: '12' },
];

export interface DetectedHisColumns {
  patientKey: string;
  personnelKey: string;
  registrarKey: string;
  dateKey: string;
  yearKey: string;
  monthKey: string;
}

export interface HisFileItem {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  extension: string;
  source: FileSource;
  driveFileId?: string;
  period: string;
  periodKey: string;
  targetYear?: number;
  targetMonth?: number;
  delimiter: string;
  headers: string[];
  estimatedRows: number;
  status: HisFileStatus;
  isDuplicate: boolean;
  duplicateReason?: string;
  errorMessage?: string;
  detectedColumns: DetectedHisColumns;
  addedAt: string;
}

export type ValidationSeverity = 'VERDE' | 'AMBAR' | 'ROJO';

export type ValidationCategory =
  | 'Maestros'
  | 'Archivos HIS'
  | 'Estructura'
  | 'Integridad'
  | 'Cruce de Identificadores'
  | 'Duplicados'
  | 'Compatibilidad';

export interface ValidationDetailItem {
  file: string;
  rowNumber?: number;
  column?: string;
  value?: string;
  reason: string;
}

export interface ValidationResultItem {
  id: string;
  code: string;
  category: ValidationCategory;
  targetFile: string;
  ruleName: string;
  severity: ValidationSeverity;
  summary: string;
  affectedCount: number;
  recommendation?: string;
  details: ValidationDetailItem[];
}

export interface ColumnMappingConfig {
  hisPatientColumn: string;
  hisPersonnelColumn: string;
  hisRegistrarColumn: string;
  hisDateColumn: string;
  hisYearColumn: string;
  hisMonthColumn: string;
  masterPatientKey: string;
  masterPersonnelKey: string;
  masterRegistrarKey: string;
  enrichWithMasterColumns: boolean;
  deduplicateByCodPrimario: boolean;
}

export interface ProcessingProgress {
  phase: 'idle' | 'validating' | 'consolidating' | 'completed' | 'error';
  percent: number;
  currentFile: string;
  processedFiles: number;
  totalFiles: number;
  processedBytes: number;
  totalBytes: number;
  processedRows: number;
  pendingRows: number;
  errorsFound: number;
  warningsFound: number;
}

export interface EmptyCatalogNoticeGroup {
  group: string;
  columns: string[];
  emptyRows: number;
  catalogType?: 'establecimiento' | 'ups' | 'item' | 'centro_poblado' | 'profesion';
  hint: string;
}

export interface MonthlyReportFilePart {
  partIndex: number;
  totalParts: number;
  fileName: string;
  dataRowCount: number;
  excelTotalRows: number;
  sizeBytes: number;
}

export interface MonthlyConsolidationSummary {
  periodKey: string;
  year: number;
  month: number;
  monthName: string;
  sourceFileName: string;
  sourceFileSize: number;
  totalRecordsFound: number;
  rawLinesRead: number;
  mergedMultilineRows: number;
  codPrimarioDuplicatesRemoved: number;
  totalConsolidated: number;
  totalHorizontal: number;
  totalObserved: number;
  totalErrors: number;
  durationMs: number;
  generatedAt: string;
  verticalFileName: string;
  horizontalFileName: string;
  combinedFileName: string;
  verticalParts: MonthlyReportFilePart[];
  horizontalParts: MonthlyReportFilePart[];
  combinedParts: MonthlyReportFilePart[];
  exceededExcelLimit: boolean;
}

export interface ConsolidationSummary {
  totalFilesProcessed: number;
  totalRecordsFound: number;
  rawLinesRead?: number;
  mergedMultilineRows?: number;
  codPrimarioDuplicatesRemoved?: number;
  totalConsolidated: number;
  totalHorizontal?: number;
  totalObserved: number;
  totalErrors: number;
  periodsIncluded: string[];
  generatedAt: string;
  durationMs: number;
  consolidatedHeaders: string[];
  observedHeaders: string[];
  errorHeaders: string[];
  emptyCatalogColumns?: EmptyCatalogNoticeGroup[];
  monthlySummaries?: MonthlyConsolidationSummary[];
}

export interface ConsolidatedResult {
  summary: ConsolidationSummary;
  validationResults: ValidationResultItem[];
}

export type SystemOverallState =
  | 'Sin archivos'
  | 'Maestros incompletos'
  | 'Validación pendiente'
  | 'Validación con errores críticos'
  | 'Validación con advertencias'
  | 'Listo para consolidar'
  | 'Procesando'
  | 'Consolidado generado';

export interface DriveFileEntry {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  modifiedTime?: string;
  isFolder: boolean;
  suggestedTarget?: MasterType | 'his';
}

export type ActiveAppModule = 'consolidador' | 'archivos' | 'consultas';

export interface StoredMonthlyReportMetadata {
  periodKey: string; // e.g. '2026-01'
  year: number;
  month: number;
  monthName: string; // 'ENERO'..'SETIEMBRE'..'DICIEMBRE'
  version: number;
  generatedAt: string;
  replacedAt?: string;
  sourceFileName: string;
  sourceFileSize: number;
  totalSourceRows: number;
  verticalRowCount: number;
  verticalExcelTotalRows: number;
  horizontalRowCount: number;
  horizontalExcelTotalRows: number;
  observedCount: number;
  errorCount: number;
  verticalFileName: string;
  horizontalFileName: string;
  combinedFileName: string;
  verticalParts: MonthlyReportFilePart[];
  horizontalParts: MonthlyReportFilePart[];
  combinedParts: MonthlyReportFilePart[];
  verticalTotalBytes: number;
  horizontalTotalBytes: number;
  combinedTotalBytes: number;
  previousVersionsCount: number;
  consolidatedHeaders: string[];
  horizontalHeaders: string[];
}

export interface StoredReportVersionRecord {
  versionId: string;
  periodKey: string;
  version: number;
  generatedAt: string;
  archivedAt: string;
  sourceFileName: string;
  verticalRowCount: number;
  horizontalRowCount: number;
  observedCount: number;
  errorCount: number;
  verticalFileName: string;
  horizontalFileName: string;
  combinedFileName: string;
  verticalParts: MonthlyReportFilePart[];
  horizontalParts: MonthlyReportFilePart[];
  combinedParts: MonthlyReportFilePart[];
}

export interface PatientScopeCountEntry {
  m: string; // Microred
  e: string; // Establecimiento
  u: string; // UPSS
  d: string; // Día
  c: number; // Count
}

export interface StoredPatientSummary {
  id: string; // `${periodKey}|${patientKey}`
  periodKey: string;
  anio: string;
  mes: string;
  patientKey: string;
  idPaciente: string;
  tipoDoc: string;
  dni: string;
  apPat: string;
  apMat: string;
  nombres: string;
  fullNameNorm: string;
  fechaNac: string;
  genero: string;
  historiaClinica: string;
  fichaFamiliar: string;
  idEtnia: string;
  descEtnia: string;
  idFinanciador: string;
  descFinanciador: string;
  edadAniosActual: string;
  attentionsCount: number;
  chunkBucket: number;
  days: string[];
  microReds: string[];
  establecimientos: string[];
  upss: string[];
  scopeCounts?: PatientScopeCountEntry[];
}

export interface AttentionSearchFilters {
  anio: string;
  mes: string;
  dia: string;
  microRed: string;
  establecimiento: string;
  ups: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  nombres: string;
  dni: string;
}

export type PatientSortField =
  | 'dni'
  | 'fullName'
  | 'fechaNac'
  | 'genero'
  | 'microRed'
  | 'establecimiento'
  | 'attentions';

export type SortDirection = 'asc' | 'desc';

export interface PatientSearchResult {
  patientKey: string;
  idPaciente: string;
  tipoDoc: string;
  dni: string;
  apPat: string;
  apMat: string;
  nombres: string;
  fullName: string;
  fechaNac: string;
  genero: string;
  historiaClinica: string;
  fichaFamiliar: string;
  idEtnia: string;
  descEtnia: string;
  idFinanciador: string;
  descFinanciador: string;
  edadAniosActual: string;
  totalAttentionsInScope: number;
  periods: string[];
  microReds: string[];
  establecimientos: string[];
  upss: string[];
  sourceMonths: Array<{ periodKey: string; chunkBucket: number; patientKey: string }>;
}

export interface AttentionRecordRow {
  id: string;
  periodKey: string;
  idCita: string;
  codPrimario: string;
  anio: string;
  mes: string;
  dia: string;
  fechaAtencion: string;
  lote: string;
  numPag: string;
  numReg: string;
  idUps: string;
  descripcionUps: string;
  idEstablecimiento: string;
  codigoUnico: string;
  red: string;
  descripcionMicroRed: string;
  nombreEstablecimiento: string;
  codigoItem: string;
  descripcionItem: string;
  tipoDiagnostico: string;
  valorLab: string;
  fgTipo: string;
  idCorrelativoItem: string;
  edadReg: string;
  tipoEdad: string;
  grupoEdad: string;
  peso: string;
  talla: string;
  hemoglobina: string;
  personalNombreCompleto: string;
  profesion: string;
  rawRow: string[];
}

export interface FilterCatalogOptions {
  years: string[];
  months: number[];
  days?: number[];
  microReds: string[];
  establecimientos: string[];
  upss: string[];
}

export interface PeriodRelationalFacet {
  periodKey: string;
  year: string;
  month: number;
  days: string[];
  microReds: string[];
  establecimientos: string[];
  upss: string[];
  microRedToEstabs: Record<string, string[]>;
  estabToUpss: Record<string, string[]>;
  microRedToUpss: Record<string, string[]>;
}

export type AttentionColumnKey =
  | 'fechaAtencion'
  | 'anio'
  | 'mes'
  | 'dia'
  | 'microRed'
  | 'establecimiento'
  | 'ups'
  | 'codigoItem'
  | 'descripcionItem'
  | 'dx'
  | 'lab'
  | 'edadReg'
  | 'peso'
  | 'talla'
  | 'hb'
  | 'lote'
  | 'pag'
  | 'reg'
  | 'personal';

export type NumericFilterOperator = 'eq' | 'gt' | 'gte' | 'lt' | 'lte' | 'range';

export interface AttentionColumnFilterValue {
  text?: string;
  selectedValues?: string[];
  dateFrom?: string;
  dateTo?: string;
  numOp?: NumericFilterOperator;
  numVal?: string;
  numMax?: string;
  emptyMode?: 'all' | 'non_empty' | 'empty';
}

export type AttentionColumnFilters = Partial<Record<AttentionColumnKey, AttentionColumnFilterValue>>;

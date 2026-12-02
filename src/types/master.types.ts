export type MasterType = 'paciente' | 'personal' | 'registrador';

export type MasterFileStatus = 'Pendiente' | 'Cargando' | 'Listo' | 'Error';

export type FileSource = 'local' | 'drive';

export interface MasterFileDefinition {
  type: MasterType;
  expectedName: string;
  icon: string;
  description: string;
  keyCandidates: string[];
}

export interface MasterFileItem {
  type: MasterType;
  expectedName: string;
  icon: string;
  description: string;
  file: File | null;
  actualName: string | null;
  sizeBytes: number;
  source: FileSource | null;
  driveFileId?: string;
  status: MasterFileStatus;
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
  sampleIds: string[];
  updatedAt: string | null;
}

export const MASTER_DEFINITIONS: MasterFileDefinition[] = [
  {
    type: 'paciente',
    expectedName: 'Maestro_Paciente.csv',
    icon: '🧑‍⚕️',
    description: 'Padrón nominal actual de pacientes',
    keyCandidates: [
      'id_paciente',
      'idpaciente',
      'codigo_paciente',
      'cod_paciente',
      'numero_documento',
      'nro_documento',
      'dni',
      'num_doc',
    ],
  },
  {
    type: 'personal',
    expectedName: 'Maestro_Personal.csv',
    icon: '👥',
    description: 'Registro actual de personal de salud',
    keyCandidates: [
      'id_personal',
      'idpersonal',
      'codigo_personal',
      'cod_personal',
      'numero_documento',
      'nro_documento',
      'dni',
    ],
  },
  {
    type: 'registrador',
    expectedName: 'Maestro_Registrador.csv',
    icon: '📝',
    description: 'Catálogo actual de digitadores / registradores',
    keyCandidates: [
      'id_registrador',
      'idregistrador',
      'codigo_registrador',
      'cod_registrador',
      'numero_documento',
      'nro_documento',
      'dni',
    ],
  },
];

export type OptionalCatalogType =
  | 'establecimiento'
  | 'ups'
  | 'item'
  | 'centro_poblado'
  | 'profesion';

export type ExtraCatalogType =
  | 'financiador'
  | 'etnia'
  | 'colegio'
  | 'condicion_contrato'
  | 'tipo_doc';

export interface OptionalCatalogDefinition {
  type: OptionalCatalogType;
  label: string;
  description: string;
  keyCandidates: string[];
}

export interface OptionalCatalogItem {
  type: OptionalCatalogType;
  label: string;
  description: string;
  fileName: string | null;
  sheetName?: string | null;
  sizeBytes: number;
  status: MasterFileStatus;
  recordCount: number;
  keyColumn: string | null;
  errorMessage?: string;
}

export interface CatalogWorkbookSheetLoaded {
  catalogType: OptionalCatalogType;
  sheetName: string;
  recordCount: number;
  keyColumn: string | null;
}

export interface CatalogWorkbookLoadResult {
  fileName: string;
  sizeBytes: number;
  totalSheets: number;
  loadedCatalogs: CatalogWorkbookSheetLoaded[];
  extraTablesLoaded: Array<{
    tableType: ExtraCatalogType;
    sheetName: string;
    recordCount: number;
  }>;
  skippedSheets: string[];
}

export const OPTIONAL_CATALOG_DEFINITIONS: OptionalCatalogDefinition[] = [
  {
    type: 'establecimiento',
    label: 'Establecimientos (IPRESS)',
    description: 'Completa Codigo_Unico, Red, Descripcion_MicroRed y Nombre_Establecimiento',
    keyCandidates: [
      'id_establecimiento',
      'cod_establecimiento',
      'codigo_establecimiento',
      'codigo_unico',
      'renipress',
      'id_ipress',
    ],
  },
  {
    type: 'ups',
    label: 'Catálogo UPS',
    description: 'Completa Descripcion_Ups por Id_Ups',
    keyCandidates: ['id_ups', 'cod_ups', 'codigo_ups'],
  },
  {
    type: 'item',
    label: 'Catálogo Ítems (CIE-10 / CPT)',
    description: 'Completa Descripcion_Item y Fg_Tipo por Codigo_Item',
    keyCandidates: ['codigo_item', 'cod_item', 'id_item', 'codigo'],
  },
  {
    type: 'centro_poblado',
    label: 'Centros Poblados',
    description: 'Completa Descripcion_Centro_Poblado por Id_Centro_Poblado',
    keyCandidates: [
      'id_centro_poblado',
      'cod_centro_poblado',
      'codigo_centro_poblado',
      'codigo_cp',
      'cod_cp',
    ],
  },
  {
    type: 'profesion',
    label: 'Profesiones / Colegios',
    description: 'Completa Descripcion_Profesion por Id_Profesion',
    keyCandidates: ['id_profesion', 'cod_profesion', 'codigo_profesion'],
  },
];



import {
  MASTER_DEFINITIONS,
  OPTIONAL_CATALOG_DEFINITIONS,
  type ExtraCatalogType,
  type MasterFileItem,
  type MasterType,
  type OptionalCatalogItem,
  type OptionalCatalogType,
} from '../types/master.types';
import { findMatchingHeader, normalizeHeaderName } from './hisParser';

export function createInitialMastersState(): Record<MasterType, MasterFileItem> {
  const state = {} as Record<MasterType, MasterFileItem>;

  for (const def of MASTER_DEFINITIONS) {
    state[def.type] = {
      type: def.type,
      expectedName: def.expectedName,
      icon: def.icon,
      description: def.description,
      file: null,
      actualName: null,
      sizeBytes: 0,
      source: null,
      status: 'Pendiente',
      headers: [],
      delimiter: ',',
      recordCount: 0,
      uniqueCount: 0,
      keyColumn: null,
      duplicateKeyCount: 0,
      exactDuplicateCount: 0,
      historyDuplicateCount: 0,
      emptyKeyCount: 0,
      malformedRowCount: 0,
      issues: [],
      infoNotes: [],
      sampleIds: [],
      updatedAt: null,
    };
  }

  return state;
}

export function inferMasterTypeFromFilename(fileName: string): MasterType | null {
  const lower = fileName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (lower.includes('paciente')) return 'paciente';
  if (lower.includes('personal')) return 'personal';
  if (lower.includes('registrador')) return 'registrador';
  return null;
}

export function detectMasterKeyColumn(masterType: MasterType, headers: string[]): string | null {
  const def = MASTER_DEFINITIONS.find((d) => d.type === masterType);
  if (!def || headers.length === 0) return null;

  const matched = findMatchingHeader(headers, def.keyCandidates);
  if (matched) return matched;

  // Fallback: look for any column starting with id_ or cod_
  const genericId = headers.find((h) => {
    const norm = h.trim().toLowerCase();
    return norm.startsWith('id_') || norm.startsWith('cod_') || norm === 'id';
  });

  return genericId || null;
}

export function areAllMastersReady(masters: Record<MasterType, MasterFileItem>): boolean {
  return MASTER_DEFINITIONS.every((def) => {
    const item = masters[def.type];
    return item.file !== null && item.status === 'Listo' && item.recordCount > 0;
  });
}

export function createInitialOptionalCatalogsState(): Record<
  OptionalCatalogType,
  OptionalCatalogItem
> {
  const state = {} as Record<OptionalCatalogType, OptionalCatalogItem>;
  for (const def of OPTIONAL_CATALOG_DEFINITIONS) {
    state[def.type] = {
      type: def.type,
      label: def.label,
      description: def.description,
      fileName: null,
      sheetName: null,
      sizeBytes: 0,
      status: 'Pendiente',
      recordCount: 0,
      keyColumn: null,
    };
  }
  return state;
}

export function detectOptionalCatalogKeyColumn(
  catalogType: OptionalCatalogType,
  headers: string[]
): string | null {
  const def = OPTIONAL_CATALOG_DEFINITIONS.find((d) => d.type === catalogType);
  if (!def || headers.length === 0) return null;
  const matched = findMatchingHeader(headers, def.keyCandidates);
  if (matched) return matched;
  return headers[0] || null;
}

export function detectExtraCatalogKeyColumn(
  tableType: ExtraCatalogType,
  headers: string[]
): string | null {
  const map: Record<ExtraCatalogType, string[]> = {
    financiador: ['id_financiador', 'cod_financiador', 'codigo_financiador', 'codigo'],
    etnia: ['id_etnia', 'cod_etnia', 'codigo_etnia', 'codigo'],
    colegio: ['id_colegio', 'cod_colegio', 'codigo_colegio', 'codigo'],
    condicion_contrato: ['id_condicion', 'cod_condicion', 'codigo_condicion', 'codigo'],
    tipo_doc: ['id_tipo_documento', 'id_tipo_doc', 'tipo_doc', 'codigo'],
  };
  return findMatchingHeader(headers, map[tableType]) || headers[0] || null;
}

/**
 * Classifies an Excel sheet (by its headers and/or sheet name) into one of the
 * 5 optional HIS-MINSA catalogs or 5 auxiliary MINSA lookup tables.
 */
export function detectCatalogTypeFromSheet(
  sheetName: string,
  headers: string[]
):
  | { kind: 'optional'; type: OptionalCatalogType }
  | { kind: 'extra'; type: ExtraCatalogType }
  | null {
  const normHeaders = new Set(headers.map((h) => normalizeHeaderName(h)));
  const hasAny = (candidates: string[]) => candidates.some((c) => normHeaders.has(c));

  // Avoid misclassifying nominal patient/personnel/registrar or flat HIS data sheets as catalogs
  if (hasAny(['id_cita', 'cod_primario']) && hasAny(['id_paciente', 'id_personal'])) {
    return null;
  }

  // 1. Header-based detection (most reliable regardless of sheet name)
  if (
    hasAny(['id_establecimiento', 'cod_establecimiento', 'codigo_establecimiento', 'codigo_unico', 'renipress', 'id_ipress']) &&
    hasAny(['nombre_establecimiento', 'descripcion_establecimiento', 'establecimiento', 'microred', 'descripcion_microred', 'red', 'codigo_unico']) &&
    !hasAny(['numero_documento_personal', 'apellido_paterno_personal', 'numero_documento_paciente'])
  ) {
    return { kind: 'optional', type: 'establecimiento' };
  }

  if (
    hasAny(['id_ups', 'cod_ups', 'codigo_ups']) &&
    hasAny(['descripcion_ups', 'nombre_ups', 'ups', 'descripcion'])
  ) {
    return { kind: 'optional', type: 'ups' };
  }

  if (
    hasAny(['codigo_item', 'cod_item', 'id_item']) ||
    (hasAny(['codigo']) && hasAny(['descripcion_item', 'fg_tipo']))
  ) {
    return { kind: 'optional', type: 'item' };
  }

  if (hasAny(['id_centro_poblado', 'cod_centro_poblado', 'codigo_centro_poblado', 'codigo_cp', 'cod_cp'])) {
    return { kind: 'optional', type: 'centro_poblado' };
  }

  if (
    hasAny(['id_profesion', 'cod_profesion', 'codigo_profesion']) &&
    !hasAny(['numero_documento_personal', 'apellido_paterno_personal'])
  ) {
    return { kind: 'optional', type: 'profesion' };
  }

  if (hasAny(['id_financiador', 'cod_financiador', 'codigo_financiador'])) {
    return { kind: 'extra', type: 'financiador' };
  }
  if (hasAny(['id_etnia', 'cod_etnia', 'codigo_etnia'])) {
    return { kind: 'extra', type: 'etnia' };
  }
  if (hasAny(['id_colegio', 'cod_colegio', 'codigo_colegio'])) {
    return { kind: 'extra', type: 'colegio' };
  }
  if (hasAny(['id_condicion', 'cod_condicion']) && hasAny(['descripcion_condicion', 'condicion', 'descripcion'])) {
    return { kind: 'extra', type: 'condicion_contrato' };
  }
  if (hasAny(['id_tipo_documento', 'id_tipo_doc']) && hasAny(['abrev_tipo_doc', 'descripcion_tipo_documento', 'descripcion'])) {
    return { kind: 'extra', type: 'tipo_doc' };
  }

  // 2. Fallback: sheet-name-based detection (when column headers are generic like Codigo / Descripcion)
  const s = normalizeHeaderName(sheetName);
  if (!s) return null;

  if (
    s.includes('establecimiento') ||
    s.includes('ipress') ||
    s.includes('renipress') ||
    s.includes('renaes') ||
    s.includes('mhes') ||
    s === 'eess'
  ) {
    return { kind: 'optional', type: 'establecimiento' };
  }
  if (s.includes('ups') || s === 'mhu') {
    return { kind: 'optional', type: 'ups' };
  }
  if (
    s.includes('cie') ||
    s.includes('cpms') ||
    s.includes('cpt') ||
    s.includes('item') ||
    s === 'mcc'
  ) {
    return { kind: 'optional', type: 'item' };
  }
  if (
    s.includes('centro_poblado') ||
    s.includes('centropoblado') ||
    s.includes('ccpp') ||
    s.includes('poblado') ||
    s === 'mhcp'
  ) {
    return { kind: 'optional', type: 'centro_poblado' };
  }
  if (s.includes('profesion') || s === 'mhpr') {
    return { kind: 'optional', type: 'profesion' };
  }
  if (s.includes('financiador') || s === 'mhf') {
    return { kind: 'extra', type: 'financiador' };
  }
  if (s.includes('etnia') || s === 'mhe') {
    return { kind: 'extra', type: 'etnia' };
  }
  if (s.includes('colegio') || s === 'mhc') {
    return { kind: 'extra', type: 'colegio' };
  }
  if (s.includes('condicion') || s === 'mhcc') {
    return { kind: 'extra', type: 'condicion_contrato' };
  }
  if (s.includes('tipo_doc') || s.includes('tipodoc') || s === 'htd') {
    return { kind: 'extra', type: 'tipo_doc' };
  }

  return null;
}



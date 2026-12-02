import { normalizeHeaderName } from './hisParser';

/**
 * Exact 95-column Consolidado General HIS-MINSA structure.
 */
export const CONSOLIDADO_GENERAL_HEADERS: readonly string[] = [
  'Id_Cita',
  'Cod_primario',
  'Anio',
  'Mes',
  'Dia',
  'Fecha_Atencion',
  'Lote',
  'Num_Pag',
  'Num_Reg',
  'Id_Ups',
  'Descripcion_Ups',
  'Id_Establecimiento',
  'Codigo_Unico',
  'Red',
  'Descripcion_MicroRed',
  'Nombre_Establecimiento',
  'Id_Paciente',
  'Id_Tipo_Documento_Paciente',
  'Numero_Documento_Paciente',
  'Apellido_Paterno_Paciente',
  'Apellido_Materno_Paciente',
  'Nombres_Paciente',
  'Fecha_Nacimiento_Paciente',
  'Id_Personal',
  'Tipo_Doc_Personal',
  'Abrev_Tipo_Doc_Personal',
  'Numero_Documento_Personal',
  'Apellido_Paterno_Personal',
  'Apellido_Materno_Personal',
  'Nombres_Personal',
  'Fecha_Nacimiento_Personal',
  'Id_Condicion',
  'Descripcion_Condicion',
  'Descripcion_Profesion',
  'Id_Colegio',
  'Descripcion_Colegio',
  'Numero_Colegiatura',
  'Id_Registrador',
  'Tipo_Doc_Registrador',
  'Abrev_Tipo_Doc_Registrador',
  'Numero_Documento_Registrador',
  'Apellido_Paterno_Registrador',
  'Apellido_Materno_Registrador',
  'Nombres_Registrador',
  'Fecha_Nacimiento_Registrador',
  'Id_Financiador',
  'Id_Condicion_Establecimiento',
  'Id_Condicion_Servicio',
  'Edad_Reg',
  'Tipo_Edad',
  'Anio_Actual_Paciente',
  'Mes_Actual_Paciente',
  'Dia_Actual_Paciente',
  'Id_Turno',
  'Codigo_Item',
  'Descripcion_Item',
  'Codigo_Item_F',
  'Tipo_Diagnostico',
  'Valor_Lab',
  'Id_Correlativo_Item',
  'Id_Correlativo_Lab',
  'Peso',
  'Talla',
  'Hemoglobina',
  'Perimetro_Abdominal',
  'Perimetro_Cefalico',
  'Id_Otra_Condicion',
  'Id_Centro_Poblado',
  'Descripcion_Centro_Poblado',
  'Fecha_Ultima_Regla',
  'Fecha_Solicitud_Hb',
  'Fecha_Resultado_Hb',
  'Fecha_Registro',
  'Fecha_Modificacion',
  'Id_Pais',
  'gruporiesgo_desc',
  'condicion_gestante',
  'peso_pregestacional',
  'Id_Gruporiesgo',
  'Id_Periodo',
  'Genero',
  'Id_Etnia',
  'Descripcion_Etnia',
  'Descripcion_Financiador',
  'Historia_Clinica',
  'Id_Profesion',
  'Fg_Tipo',
  'Ficha_Familiar',
  'Edad_Dias_Paciente_FechaAtencion',
  'Edad_Meses_Paciente_FechaAtencion',
  'Edad_Anios_Paciente_FechaAtencion',
  'Edad_Dias_Paciente_FechaActual',
  'Edad_Meses_Paciente_FechaActual',
  'Edad_Anios_Paciente_FechaActual',
  'Grupo_Edad',
];

/**
 * Columns exported as numeric values in Excel when they have no leading zeros.
 * IDs like Codigo_Unico (000007019), Id_Colegio (05), Numero_Documento_* (01234567),
 * and long identifiers stay as text so Excel never strips leading zeros or uses 1.48E+11.
 */
export const NUMERIC_CONSOLIDADO_COLUMNS = new Set<string>([
  'Anio',
  'Mes',
  'Dia',
  'Num_Pag',
  'Num_Reg',
  'Id_Establecimiento',
  'Id_Financiador',
  'Edad_Reg',
  'Anio_Actual_Paciente',
  'Mes_Actual_Paciente',
  'Dia_Actual_Paciente',
  'Id_Correlativo_Item',
  'Id_Correlativo_Lab',
  'Peso',
  'Talla',
  'Hemoglobina',
  'Perimetro_Abdominal',
  'Perimetro_Cefalico',
  'peso_pregestacional',
  'Id_Periodo',
  'Id_Etnia',
  'Id_Profesion',
  'Edad_Dias_Paciente_FechaAtencion',
  'Edad_Meses_Paciente_FechaAtencion',
  'Edad_Anios_Paciente_FechaAtencion',
  'Edad_Dias_Paciente_FechaActual',
  'Edad_Meses_Paciente_FechaActual',
  'Edad_Anios_Paciente_FechaActual',
]);

const ABREV_TIPO_DOC_MAP: Record<string, string> = {
  '1': 'DNI',
  '01': 'DNI',
  '2': 'CE',
  '02': 'CE',
  '3': 'PAS',
  '03': 'PAS',
  '4': 'DIE',
  '04': 'DIE',
  '5': 'SIN DOC',
  '05': 'SIN DOC',
  '6': 'CNV',
  '06': 'CNV',
};

const CONDICION_MAP: Record<string, string> = {
  '1': 'NOMBRADO',
  '01': 'NOMBRADO',
  '2': 'CONTRATADO',
  '02': 'CONTRATADO',
  '3': 'SERUM',
  '03': 'SERUM',
  '8': 'OTROS',
  '08': 'OTROS',
};

const COLEGIO_MAP: Record<string, string> = {
  '0': 'PERSONAL DE SALUD SIN COLEGIATURA',
  '00': 'PERSONAL DE SALUD SIN COLEGIATURA',
  '1': 'COLEGIO MEDICO DEL PERU',
  '01': 'COLEGIO MEDICO DEL PERU',
  '2': 'COLEGIO QUIMICO FARMACEUTICO DEL PERU',
  '02': 'COLEGIO QUIMICO FARMACEUTICO DEL PERU',
  '3': 'COLEGIO ODONTOLOGICO DEL PERU',
  '03': 'COLEGIO ODONTOLOGICO DEL PERU',
  '4': 'COLEGIO DE BIOLOGOS DEL PERU',
  '04': 'COLEGIO DE BIOLOGOS DEL PERU',
  '5': 'COLEGIO DE OBSTETRICES DEL PERU',
  '05': 'COLEGIO DE OBSTETRICES DEL PERU',
  '6': 'COLEGIO DE ENFERMEROS DEL PERU',
  '06': 'COLEGIO DE ENFERMEROS DEL PERU',
  '7': 'COLEGIO DE TRABAJADORES SOCIALES DEL PERU',
  '07': 'COLEGIO DE TRABAJADORES SOCIALES DEL PERU',
  '8': 'COLEGIO DE PSICOLOGOS DEL PERU',
  '08': 'COLEGIO DE PSICOLOGOS DEL PERU',
  '9': 'COLEGIO TECNOLOGO MEDICO DEL PERU',
  '09': 'COLEGIO TECNOLOGO MEDICO DEL PERU',
  '18': 'COLEGIO DE NUTRICIONISTAS DEL PERU',
};

const FINANCIADOR_MAP: Record<string, string> = {
  '1': 'USUARIO',
  '01': 'USUARIO',
  '2': 'S.I.S',
  '02': 'S.I.S',
  '3': 'ESSALUD',
  '03': 'ESSALUD',
  '4': 'SOAT',
  '04': 'SOAT',
  '5': 'SANIDAD FAP',
  '05': 'SANIDAD FAP',
  '6': 'SANIDAD NAVAL',
  '06': 'SANIDAD NAVAL',
  '7': 'SANIDAD EJERCITO',
  '07': 'SANIDAD EJERCITO',
  '8': 'SANIDAD PNP',
  '08': 'SANIDAD PNP',
  '9': 'PRIVADOS',
  '09': 'PRIVADOS',
  '10': 'OTROS',
  '11': 'EXONERADO',
};

const ETNIA_MAP: Record<string, string> = {
  '1': 'ASHANINKA',
  '01': 'ASHANINKA',
  '2': 'AYMARA',
  '02': 'AYMARA',
  '40': 'QUECHUA',
  '54': 'YANESHA',
  '55': 'YINE',
  '56': 'AFROPERUANO',
  '57': 'BLANCO',
  '58': 'MESTIZO',
  '59': 'ASIATICO / DESCENDIENTE',
  '60': 'OTRO',
};

export function lookupAbrevTipoDoc(code: string): string {
  const c = code.trim();
  return ABREV_TIPO_DOC_MAP[c] ?? '';
}

export function lookupDescripcionCondicion(code: string): string {
  const c = code.trim();
  return CONDICION_MAP[c] ?? '';
}

export function lookupDescripcionColegio(code: string): string {
  const c = code.trim();
  return COLEGIO_MAP[c] ?? '';
}

export function lookupDescripcionFinanciador(code: string): string {
  const c = code.trim();
  return FINANCIADOR_MAP[c] ?? '';
}

export function lookupDescripcionEtnia(code: string): string {
  const c = code.trim();
  return ETNIA_MAP[c] ?? '';
}

export interface ParsedCalendarDate {
  year: number;
  month: number;
  day: number;
  utcMs: number;
}

export function parseCalendarDate(raw: string): ParsedCalendarDate | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD (optionally followed by timestamp)
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    const year = parseInt(iso[1], 10);
    const month = parseInt(iso[2], 10);
    const day = parseInt(iso[3], 10);
    if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day, utcMs: Date.UTC(year, month - 1, day) };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s.*)?$/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    const year = parseInt(dmy[3], 10);
    if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day, utcMs: Date.UTC(year, month - 1, day) };
    }
  }

  // Compact YYYYMMDD
  const ymdCompact = s.match(/^(19\d{2}|20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/);
  if (ymdCompact) {
    const year = parseInt(ymdCompact[1], 10);
    const month = parseInt(ymdCompact[2], 10);
    const day = parseInt(ymdCompact[3], 10);
    return { year, month, day, utcMs: Date.UTC(year, month - 1, day) };
  }

  return null;
}

const MS_PER_DAY = 86_400_000;

/**
 * Matches SQL Server DATEDIFF(DAY / MONTH / YEAR, birth, target) semantics
 * verified against official HIS-MINSA Consolidado General outputs.
 */
export function computeSqlDateDiffs(
  birth: ParsedCalendarDate | null,
  target: ParsedCalendarDate | null
): { days: string; months: string; years: string } {
  if (!birth || !target) {
    return { days: '', months: '', years: '' };
  }
  const days = Math.floor((target.utcMs - birth.utcMs) / MS_PER_DAY);
  const months = (target.year - birth.year) * 12 + (target.month - birth.month);
  const years = target.year - birth.year;
  return {
    days: String(days),
    months: String(months),
    years: String(years),
  };
}

export function computeExactCalendarAge(
  birth: ParsedCalendarDate | null,
  target: ParsedCalendarDate | null
): { years: string; months: string; days: string } {
  if (!birth || !target || target.utcMs < birth.utcMs) {
    return { years: '', months: '', days: '' };
  }
  let years = target.year - birth.year;
  let months = target.month - birth.month;
  let days = target.day - birth.day;

  if (days < 0) {
    const prevMonthLastDay = new Date(Date.UTC(target.year, target.month - 1, 0)).getUTCDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  return {
    years: String(years),
    months: String(months),
    days: String(days),
  };
}

export function computeGrupoEdad(edadRegRaw: string, tipoEdadRaw: string): string {
  const tipo = tipoEdadRaw.trim().toUpperCase();
  const val = parseInt(edadRegRaw.trim(), 10);
  if (!tipo || Number.isNaN(val) || val < 0) return '';

  if (tipo === 'D') {
    if (val >= 1 && val <= 29) return '01 a 29 días';
    return '';
  }
  if (tipo === 'M') {
    if (val >= 1 && val <= 11) return '01 a 11 meses';
    return '';
  }
  if (tipo === 'A') {
    if (val >= 1 && val <= 4) return '01 a 04 años';
    if (val >= 5 && val <= 11) return '05 a 11 años';
    if (val >= 12 && val <= 17) return '12 a 17 años';
    if (val >= 18 && val <= 29) return '18 a 29 años';
    if (val >= 30 && val <= 59) return '30 a 59 años';
    if (val > 59) return '60 años a más';
    return '';
  }

  return '';
}

export function normalizeCompactHeader(header: string): string {
  return normalizeHeaderName(header).replace(/_/g, '');
}

export interface NormalizedHeaderIndex {
  exactMap: Map<string, number>;
  compactMap: Map<string, number>;
}

export function buildNormalizedHeaderIndexMap(headers: string[]): NormalizedHeaderIndex {
  const exactMap = new Map<string, number>();
  const compactMap = new Map<string, number>();
  for (let i = 0; i < headers.length; i++) {
    const norm = normalizeHeaderName(headers[i]);
    if (norm && !exactMap.has(norm)) {
      exactMap.set(norm, i);
    }
    const compact = norm.replace(/_/g, '');
    if (compact && !compactMap.has(compact)) {
      compactMap.set(compact, i);
    }
  }
  return { exactMap, compactMap };
}

export function findColumnIndex(
  index: NormalizedHeaderIndex,
  candidates: string[]
): number {
  for (const cand of candidates) {
    const norm = normalizeHeaderName(cand);
    const exactIdx = index.exactMap.get(norm);
    if (exactIdx !== undefined) return exactIdx;
  }
  for (const cand of candidates) {
    const compact = normalizeCompactHeader(cand);
    const compactIdx = index.compactMap.get(compact);
    if (compactIdx !== undefined) return compactIdx;
  }
  return -1;
}

/**
 * Known HIS flat-file header aliases mapped into the 95-column Consolidado General (A..CQ).
 */
export const CONSOLIDADO_HIS_HEADER_ALIASES: Record<string, string[]> = {
  Anio: ['anio', 'ano', 'periodo_anio', 'year'],
  Mes: ['mes', 'periodo_mes', 'month'],
  Dia: ['dia', 'day'],
  Fecha_Atencion: ['fecha_atencion', 'fec_atencion', 'fecha_ate'],
  Num_Pag: ['num_pag', 'numero_pagina', 'nro_pagina', 'pagina'],
  Num_Reg: ['num_reg', 'numero_registro', 'nro_registro'],
  Id_Ups: ['id_ups', 'cod_ups', 'codigo_ups'],
  Id_Establecimiento: ['id_establecimiento', 'cod_establecimiento'],
  Codigo_Unico: ['codigo_unico', 'cod_unico', 'renipress', 'renaes'],
  Id_Paciente: ['id_paciente', 'cod_paciente', 'codigo_paciente'],
  Id_Tipo_Documento_Paciente: [
    'id_tipo_documento_paciente',
    'tipo_doc_paciente',
    'id_tipo_doc_paciente',
    'tipo_documento_paciente',
  ],
  Numero_Documento_Paciente: [
    'numero_documento_paciente',
    'nro_documento_paciente',
    'num_doc_paciente',
    'nro_doc_paciente',
    'dni_paciente',
  ],
  Apellido_Paterno_Paciente: ['apellido_paterno_paciente', 'ape_paterno_paciente', 'ape_pat_paciente'],
  Apellido_Materno_Paciente: ['apellido_materno_paciente', 'ape_materno_paciente', 'ape_mat_paciente'],
  Nombres_Paciente: ['nombres_paciente', 'nombre_paciente'],
  Fecha_Nacimiento_Paciente: [
    'fecha_nacimiento_paciente',
    'fec_nacimiento_paciente',
    'fecha_nac_paciente',
    'fec_nac_paciente',
  ],
  Id_Personal: ['id_personal', 'cod_personal', 'codigo_personal'],
  Tipo_Doc_Personal: ['tipo_doc_personal', 'id_tipo_documento_personal', 'id_tipo_doc_personal'],
  Numero_Documento_Personal: [
    'numero_documento_personal',
    'nro_documento_personal',
    'num_doc_personal',
    'nro_doc_personal',
    'dni_personal',
  ],
  Id_Registrador: ['id_registrador', 'cod_registrador', 'codigo_registrador'],
  Tipo_Doc_Registrador: [
    'tipo_doc_registrador',
    'id_tipo_documento_registrador',
    'id_tipo_doc_registrador',
  ],
  Numero_Documento_Registrador: [
    'numero_documento_registrador',
    'nro_documento_registrador',
    'num_doc_registrador',
    'nro_doc_registrador',
    'dni_registrador',
  ],
  Anio_Actual_Paciente: ['anio_actual_paciente', 'ano_actual_paciente'],
  Codigo_Item_F: ['codigo_item_f', 'cod_item_f'],
  Id_Correlativo_Item: ['id_correlativo_item', 'id_correlativo'],
  gruporiesgo_desc: ['gruporiesgo_desc', 'grupo_riesgo_desc', 'descripcion_grupo_riesgo'],
  condicion_gestante: ['condicion_gestante', 'id_condicion_gestante'],
  peso_pregestacional: ['peso_pregestacional', 'peso_pre_gestacional'],
  Id_Gruporiesgo: ['id_gruporiesgo', 'id_grupo_riesgo'],
  Genero: ['genero', 'sexo', 'id_genero'],
  Historia_Clinica: ['historia_clinica', 'nro_historia_clinica', 'num_historia_clinica', 'hcl'],
  Ficha_Familiar: ['ficha_familiar', 'nro_ficha_familiar', 'num_ficha_familiar'],
  Edad_Anios_Paciente_FechaAtencion: [
    'edad_anios_paciente_fechaatencion',
    'edad_anos_paciente_fechaatencion',
  ],
  Edad_Anios_Paciente_FechaActual: [
    'edad_anios_paciente_fechaactual',
    'edad_anos_paciente_fechaactual',
  ],
};

/**
 * Exact 47 base columns + 30 diagnosis triplets (137 total columns)
 * matching SQL view V_REPORTE_PLANO_HORIZONTAL.
 */
export const PLANO_HORIZONTAL_BASE_COLUMNS: ReadonlyArray<{
  header: string;
  consolidadoIndex: number;
}> = [
  { header: 'Id_Cita', consolidadoIndex: 0 },
  { header: 'Anio', consolidadoIndex: 2 },
  { header: 'Mes', consolidadoIndex: 3 },
  { header: 'Dia', consolidadoIndex: 4 },
  { header: 'Lote', consolidadoIndex: 6 },
  { header: 'Num_Pag', consolidadoIndex: 7 },
  { header: 'Num_Reg', consolidadoIndex: 8 },
  { header: 'Descripcion_Ups', consolidadoIndex: 10 },
  { header: 'Codigo_Unico', consolidadoIndex: 12 },
  { header: 'Red', consolidadoIndex: 13 },
  { header: 'Descripcion_MicroRed', consolidadoIndex: 14 },
  { header: 'Nombre_Establecimiento', consolidadoIndex: 15 },
  { header: 'Numero_Documento_Paciente', consolidadoIndex: 18 },
  { header: 'Apellido_Paterno_Paciente', consolidadoIndex: 19 },
  { header: 'Apellido_Materno_Paciente', consolidadoIndex: 20 },
  { header: 'Nombres_Paciente', consolidadoIndex: 21 },
  { header: 'Fecha_Nacimiento_Paciente', consolidadoIndex: 22 },
  { header: 'Historia_Clinica', consolidadoIndex: 84 },
  { header: 'Id_Paciente', consolidadoIndex: 16 },
  { header: 'Tipo_Doc_Personal', consolidadoIndex: 24 },
  { header: 'Numero_Documento_Personal', consolidadoIndex: 26 },
  { header: 'Apellido_Paterno_Personal', consolidadoIndex: 27 },
  { header: 'Apellido_Materno_Personal', consolidadoIndex: 28 },
  { header: 'Nombres_Personal', consolidadoIndex: 29 },
  { header: 'Descripcion_Profesion', consolidadoIndex: 33 },
  { header: 'Id_Financiador', consolidadoIndex: 45 },
  { header: 'Id_Condicion_Establecimiento', consolidadoIndex: 46 },
  { header: 'Id_Condicion_Servicio', consolidadoIndex: 47 },
  { header: 'Edad_Reg', consolidadoIndex: 48 },
  { header: 'Tipo_Edad', consolidadoIndex: 49 },
  { header: 'Id_Turno', consolidadoIndex: 53 },
  { header: 'Peso', consolidadoIndex: 61 },
  { header: 'Talla', consolidadoIndex: 62 },
  { header: 'Hemoglobina', consolidadoIndex: 63 },
  { header: 'Perimetro_Abdominal', consolidadoIndex: 64 },
  { header: 'Perimetro_Cefalico', consolidadoIndex: 65 },
  { header: 'Fecha_Ultima_Regla', consolidadoIndex: 69 },
  { header: 'Fecha_Solicitud_Hb', consolidadoIndex: 70 },
  { header: 'Fecha_Resultado_Hb', consolidadoIndex: 71 },
  { header: 'Fecha_Registro', consolidadoIndex: 72 },
  { header: 'Fecha_Modificacion', consolidadoIndex: 73 },
  { header: 'gruporiesgo_desc', consolidadoIndex: 75 },
  { header: 'condicion_gestante', consolidadoIndex: 76 },
  { header: 'peso_pregestacional', consolidadoIndex: 77 },
  { header: 'Genero', consolidadoIndex: 80 },
  { header: 'Descripcion_Etnia', consolidadoIndex: 82 },
  { header: 'Grupo_Edad', consolidadoIndex: 94 },
];

export const PLANO_HORIZONTAL_HEADERS: readonly string[] = (() => {
  const list = PLANO_HORIZONTAL_BASE_COLUMNS.map((c) => c.header);
  for (let i = 1; i <= 30; i++) {
    list.push(`Codigo_Item ${i}`, `Valor_Lab ${i}`, `Tipo_Diagnostico ${i}`);
  }
  return list;
})();

export function buildPlanoHorizontalDataset(
  consolidatedHeaders: string[],
  consolidatedRows: string[][]
): { headers: string[]; rows: string[][] } {
  const normIdx = buildNormalizedHeaderIndexMap(consolidatedHeaders);
  const baseIndices = PLANO_HORIZONTAL_BASE_COLUMNS.map((col) => {
    if (
      consolidatedHeaders[col.consolidadoIndex] &&
      normalizeHeaderName(consolidatedHeaders[col.consolidadoIndex]) ===
        normalizeHeaderName(col.header)
    ) {
      return col.consolidadoIndex;
    }
    return findColumnIndex(normIdx, [col.header]);
  });

  const idxIdCita = baseIndices[0];
  const idxCorrelativo = findColumnIndex(normIdx, ['id_correlativo_item', 'id_correlativo']);
  const idxCodigoItem = findColumnIndex(normIdx, ['codigo_item']);
  const idxValorLab = findColumnIndex(normIdx, ['valor_lab']);
  const idxTipoDiag = findColumnIndex(normIdx, ['tipo_diagnostico']);

  const grouped = new Map<string, string[]>();
  const totalCols = PLANO_HORIZONTAL_HEADERS.length;
  const baseCount = PLANO_HORIZONTAL_BASE_COLUMNS.length;

  for (let r = 0; r < consolidatedRows.length; r++) {
    const src = consolidatedRows[r];
    const corrRaw = idxCorrelativo >= 0 ? (src[idxCorrelativo] ?? '').trim() : '';
    const corrNum = parseInt(corrRaw, 10);
    if (Number.isNaN(corrNum) || corrNum < 1 || corrNum > 23) {
      continue;
    }

    const idCita = idxIdCita >= 0 ? (src[idxIdCita] ?? '').trim() : '';
    const groupKey = idCita || `__row_${r}`;

    let target = grouped.get(groupKey);
    if (!target) {
      target = new Array<string>(totalCols).fill('');
      for (let b = 0; b < baseCount; b++) {
        const sIdx = baseIndices[b];
        target[b] = sIdx >= 0 ? src[sIdx] ?? '' : '';
      }
      grouped.set(groupKey, target);
    }

    const slotOffset = baseCount + (corrNum - 1) * 3;
    if (idxCodigoItem >= 0) target[slotOffset] = src[idxCodigoItem] ?? '';
    if (idxValorLab >= 0) target[slotOffset + 1] = src[idxValorLab] ?? '';
    if (idxTipoDiag >= 0) target[slotOffset + 2] = src[idxTipoDiag] ?? '';
  }

  return {
    headers: [...PLANO_HORIZONTAL_HEADERS],
    rows: Array.from(grouped.values()),
  };
}

import {
  getMonthCatalogEntry,
} from './hisParser';
import type {
  AttentionColumnFilterValue,
  AttentionColumnFilters,
  AttentionColumnKey,
  AttentionRecordRow,
  NumericFilterOperator,
  SortDirection,
} from '../types/his.types';

export type AttentionColumnFilterType = 'date' | 'select' | 'text' | 'number';

export interface AttentionColumnMeta {
  key: AttentionColumnKey;
  label: string;
  filterType: AttentionColumnFilterType;
  align?: 'left' | 'center' | 'right';
  mono?: boolean;
  minWidthClass?: string;
}

export const ATTENTION_COLUMNS_META: readonly AttentionColumnMeta[] = [
  { key: 'fechaAtencion', label: 'Fecha Atención', filterType: 'date', align: 'left', mono: true, minWidthClass: 'min-w-[116px]' },
  { key: 'anio', label: 'Año', filterType: 'select', align: 'center', mono: true, minWidthClass: 'min-w-[74px]' },
  { key: 'mes', label: 'Mes', filterType: 'select', align: 'left', mono: true, minWidthClass: 'min-w-[118px]' },
  { key: 'dia', label: 'Día', filterType: 'select', align: 'center', mono: true, minWidthClass: 'min-w-[68px]' },
  { key: 'microRed', label: 'Microred', filterType: 'select', align: 'left', minWidthClass: 'min-w-[140px]' },
  { key: 'establecimiento', label: 'Establecimiento', filterType: 'select', align: 'left', minWidthClass: 'min-w-[185px]' },
  { key: 'ups', label: 'UPSS', filterType: 'select', align: 'left', minWidthClass: 'min-w-[145px]' },
  { key: 'codigoItem', label: 'Ítem (CIE-10 / CPT)', filterType: 'text', align: 'left', mono: true, minWidthClass: 'min-w-[138px]' },
  { key: 'descripcionItem', label: 'Descripción del Ítem', filterType: 'text', align: 'left', minWidthClass: 'min-w-[220px]' },
  { key: 'dx', label: 'Dx', filterType: 'select', align: 'center', mono: true, minWidthClass: 'min-w-[66px]' },
  { key: 'lab', label: 'Lab', filterType: 'text', align: 'left', mono: true, minWidthClass: 'min-w-[82px]' },
  { key: 'edadReg', label: 'Edad Reg', filterType: 'number', align: 'right', mono: true, minWidthClass: 'min-w-[96px]' },
  { key: 'peso', label: 'Peso', filterType: 'number', align: 'right', mono: true, minWidthClass: 'min-w-[80px]' },
  { key: 'talla', label: 'Talla', filterType: 'number', align: 'right', mono: true, minWidthClass: 'min-w-[80px]' },
  { key: 'hb', label: 'Hb', filterType: 'number', align: 'right', mono: true, minWidthClass: 'min-w-[76px]' },
  { key: 'lote', label: 'Lote', filterType: 'text', align: 'left', mono: true, minWidthClass: 'min-w-[84px]' },
  { key: 'pag', label: 'Pág', filterType: 'number', align: 'right', mono: true, minWidthClass: 'min-w-[74px]' },
  { key: 'reg', label: 'Reg', filterType: 'number', align: 'right', mono: true, minWidthClass: 'min-w-[74px]' },
  { key: 'personal', label: 'Personal de Salud', filterType: 'text', align: 'left', minWidthClass: 'min-w-[195px]' },
];

export const EMPTY_TOKEN = '__EMPTY__';

export function normalizeMonthKey(raw: string): string {
  const num = parseInt((raw || '').trim(), 10);
  if (Number.isFinite(num) && num >= 1 && num <= 12) {
    return String(num);
  }
  return (raw || '').trim();
}

export function normalizeDayKey(raw: string): string {
  const num = parseInt((raw || '').trim(), 10);
  if (Number.isFinite(num) && num >= 1 && num <= 31) {
    return String(num);
  }
  return (raw || '').trim();
}

export function formatMonthLabel(raw: string): string {
  const num = parseInt((raw || '').trim(), 10);
  if (Number.isFinite(num) && num >= 1 && num <= 12) {
    const entry = getMonthCatalogEntry(num);
    return `${entry.padded} - ${entry.label}`;
  }
  return (raw || '').trim() || '—';
}

export function normalizeDateToIso(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(trimmed);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return trimmed;
}

export function parseNumericValue(raw: string): number | null {
  const trimmed = (raw || '').trim().replace(',', '.');
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getAttentionColumnCanonicalValue(
  row: AttentionRecordRow,
  col: AttentionColumnKey
): string {
  switch (col) {
    case 'fechaAtencion': {
      const direct = (row.fechaAtencion || '').trim();
      if (direct) return direct;
      if (row.anio && row.mes && row.dia) {
        return `${row.anio}-${row.mes.padStart(2, '0')}-${row.dia.padStart(2, '0')}`;
      }
      return '';
    }
    case 'anio':
      return (row.anio || '').trim();
    case 'mes':
      return normalizeMonthKey(row.mes);
    case 'dia':
      return normalizeDayKey(row.dia);
    case 'microRed':
      return (row.descripcionMicroRed || '').trim();
    case 'establecimiento':
      return (row.nombreEstablecimiento || row.codigoUnico || row.idEstablecimiento || '').trim();
    case 'ups':
      return (row.descripcionUps || row.idUps || '').trim();
    case 'codigoItem':
      return (row.codigoItem || '').trim();
    case 'descripcionItem':
      return (row.descripcionItem || '').trim();
    case 'dx':
      return (row.tipoDiagnostico || '').trim();
    case 'lab':
      return (row.valorLab || '').trim();
    case 'edadReg':
      return (row.edadReg || '').trim();
    case 'peso':
      return (row.peso || '').trim();
    case 'talla':
      return (row.talla || '').trim();
    case 'hb':
      return (row.hemoglobina || '').trim();
    case 'lote':
      return (row.lote || '').trim();
    case 'pag':
      return (row.numPag || '').trim();
    case 'reg':
      return (row.numReg || '').trim();
    case 'personal':
      return (row.personalNombreCompleto || '').trim();
  }
}

export function getAttentionColumnDisplayValue(
  row: AttentionRecordRow,
  col: AttentionColumnKey
): string {
  const val = getAttentionColumnCanonicalValue(row, col);
  if (!val) return '—';
  if (col === 'mes') return formatMonthLabel(val);
  if (col === 'dia') {
    const num = parseInt(val, 10);
    return Number.isFinite(num) ? String(num).padStart(2, '0') : val;
  }
  if (col === 'edadReg') {
    return row.tipoEdad ? `${val} ${row.tipoEdad.trim()}` : val;
  }
  return val;
}

export function isColumnFilterActive(filter?: AttentionColumnFilterValue): boolean {
  if (!filter) return false;
  if (filter.text && filter.text.trim() !== '') return true;
  if (filter.selectedValues && filter.selectedValues.length > 0) return true;
  if (filter.dateFrom || filter.dateTo) return true;
  if (filter.numVal !== undefined && filter.numVal.trim() !== '') return true;
  if (filter.numMax !== undefined && filter.numMax.trim() !== '') return true;
  if (filter.emptyMode && filter.emptyMode !== 'all') return true;
  return false;
}

function matchesNumericCondition(
  rawVal: string,
  op: NumericFilterOperator,
  numValStr?: string,
  numMaxStr?: string
): boolean {
  const parsedMin = numValStr !== undefined ? parseNumericValue(numValStr) : null;
  const parsedMax = numMaxStr !== undefined ? parseNumericValue(numMaxStr) : null;

  if (parsedMin === null && (op !== 'range' || parsedMax === null)) {
    return true;
  }

  const rowNum = parseNumericValue(rawVal);
  if (rowNum === null) return false;

  switch (op) {
    case 'eq':
      return parsedMin !== null ? rowNum === parsedMin : true;
    case 'gt':
      return parsedMin !== null ? rowNum > parsedMin : true;
    case 'gte':
      return parsedMin !== null ? rowNum >= parsedMin : true;
    case 'lt':
      return parsedMin !== null ? rowNum < parsedMin : true;
    case 'lte':
      return parsedMin !== null ? rowNum <= parsedMin : true;
    case 'range': {
      if (parsedMin !== null && rowNum < parsedMin) return false;
      if (parsedMax !== null && rowNum > parsedMax) return false;
      return true;
    }
  }
}

export function matchesSingleColumnFilter(
  row: AttentionRecordRow,
  col: AttentionColumnKey,
  filter?: AttentionColumnFilterValue
): boolean {
  if (!isColumnFilterActive(filter) || !filter) return true;

  const raw = getAttentionColumnCanonicalValue(row, col);
  const meta = ATTENTION_COLUMNS_META.find((m) => m.key === col);

  // 1. Empty mode check
  if (filter.emptyMode === 'empty') {
    if (raw !== '') return false;
  } else if (filter.emptyMode === 'non_empty') {
    if (raw === '') return false;
  }

  // 2. Checklist selectedValues (exact match on canonical value or EMPTY_TOKEN)
  if (filter.selectedValues && filter.selectedValues.length > 0) {
    const token = raw === '' ? EMPTY_TOKEN : raw;
    if (!filter.selectedValues.includes(token)) return false;
  }

  // 3. Date range check (for fechaAtencion)
  if (meta?.filterType === 'date' && (filter.dateFrom || filter.dateTo)) {
    const iso = normalizeDateToIso(raw);
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    if (filter.dateFrom && iso < filter.dateFrom) return false;
    if (filter.dateTo && iso > filter.dateTo) return false;
  }

  // 4. Numeric comparison
  if (meta?.filterType === 'number' && (filter.numVal?.trim() || filter.numMax?.trim())) {
    const op = filter.numOp || 'eq';
    if (!matchesNumericCondition(raw, op, filter.numVal, filter.numMax)) {
      return false;
    }
  }

  // 5. Partial text search (case-insensitive)
  if (filter.text && filter.text.trim() !== '') {
    const q = filter.text.trim().toLowerCase();
    const display = getAttentionColumnDisplayValue(row, col).toLowerCase();
    const rawLower = raw.toLowerCase();
    const extraPersonal =
      col === 'personal' ? (row.profesion || '').toLowerCase() : '';
    if (
      !rawLower.includes(q) &&
      !display.includes(q) &&
      (!extraPersonal || !extraPersonal.includes(q))
    ) {
      return false;
    }
  }

  return true;
}

export function matchesAttentionColumnFilters(
  row: AttentionRecordRow,
  filters: AttentionColumnFilters
): boolean {
  for (const meta of ATTENTION_COLUMNS_META) {
    const f = filters[meta.key];
    if (f && !matchesSingleColumnFilter(row, meta.key, f)) {
      return false;
    }
  }
  return true;
}

export interface DistinctColumnOption {
  value: string;
  label: string;
  count: number;
}

export function getDistinctOptionsForColumn(
  rows: AttentionRecordRow[],
  col: AttentionColumnKey
): DistinctColumnOption[] {
  const counts = new Map<string, number>();

  for (const row of rows) {
    const raw = getAttentionColumnCanonicalValue(row, col);
    const key = raw === '' ? EMPTY_TOKEN : raw;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const options: DistinctColumnOption[] = [];
  for (const [value, count] of counts.entries()) {
    let label: string;
    if (value === EMPTY_TOKEN) {
      label = '(En blanco)';
    } else if (col === 'mes') {
      label = formatMonthLabel(value);
    } else if (col === 'dia') {
      const n = parseInt(value, 10);
      label = Number.isFinite(n) ? String(n).padStart(2, '0') : value;
    } else {
      label = value;
    }
    options.push({ value, label, count });
  }

  options.sort((a, b) => {
    if (a.value === EMPTY_TOKEN) return 1;
    if (b.value === EMPTY_TOKEN) return -1;
    if (col === 'anio' || col === 'mes' || col === 'dia' || col === 'edadReg' || col === 'peso' || col === 'talla' || col === 'hb' || col === 'pag' || col === 'reg') {
      const na = parseNumericValue(a.value);
      const nb = parseNumericValue(b.value);
      if (na !== null && nb !== null && na !== nb) return na - nb;
    }
    return a.label.localeCompare(b.label, 'es');
  });

  return options;
}

export function sortAttentionRows(
  rows: AttentionRecordRow[],
  sortCol: AttentionColumnKey,
  sortDir: SortDirection
): AttentionRecordRow[] {
  const dir = sortDir === 'asc' ? 1 : -1;
  const meta = ATTENTION_COLUMNS_META.find((m) => m.key === sortCol);

  return [...rows].sort((a, b) => {
    const va = getAttentionColumnCanonicalValue(a, sortCol);
    const vb = getAttentionColumnCanonicalValue(b, sortCol);

    if (sortCol === 'fechaAtencion') {
      const da = normalizeDateToIso(va);
      const db = normalizeDateToIso(vb);
      const cmp = da.localeCompare(db);
      if (cmp !== 0) return cmp * dir;
      return (Number(a.idCorrelativoItem || 0) - Number(b.idCorrelativoItem || 0)) * dir;
    }

    if (meta?.filterType === 'number' || sortCol === 'anio' || sortCol === 'mes' || sortCol === 'dia') {
      const na = parseNumericValue(va);
      const nb = parseNumericValue(vb);
      if (na === null && nb === null) return 0;
      if (na === null) return 1;
      if (nb === null) return -1;
      if (na !== nb) return (na - nb) * dir;
      return normalizeDateToIso(b.fechaAtencion || '').localeCompare(
        normalizeDateToIso(a.fechaAtencion || '')
      );
    }

    if (!va && !vb) return 0;
    if (!va) return 1;
    if (!vb) return -1;
    const cmp = va.localeCompare(vb, 'es');
    if (cmp !== 0) return cmp * dir;
    return normalizeDateToIso(b.fechaAtencion || '').localeCompare(
      normalizeDateToIso(a.fechaAtencion || '')
    );
  });
}

const OP_LABELS: Record<NumericFilterOperator, string> = {
  eq: '=',
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
  range: 'entre',
};

export function describeSingleColumnFilter(
  col: AttentionColumnKey,
  filter: AttentionColumnFilterValue
): string {
  const meta = ATTENTION_COLUMNS_META.find((m) => m.key === col);
  const label = meta?.label ?? col;
  const parts: string[] = [];

  if (filter.emptyMode === 'empty') parts.push('En blanco');
  if (filter.emptyMode === 'non_empty') parts.push('Con dato');

  if (filter.dateFrom || filter.dateTo) {
    parts.push(`${filter.dateFrom || '...'} a ${filter.dateTo || '...'}`);
  }

  if (filter.numVal?.trim() || filter.numMax?.trim()) {
    const op = filter.numOp || 'eq';
    if (op === 'range') {
      parts.push(`${filter.numVal?.trim() || '...'} - ${filter.numMax?.trim() || '...'}`);
    } else {
      parts.push(`${OP_LABELS[op]} ${filter.numVal?.trim()}`);
    }
  }

  if (filter.text?.trim()) {
    parts.push(`"${filter.text.trim()}"`);
  }

  if (filter.selectedValues && filter.selectedValues.length > 0) {
    if (filter.selectedValues.length === 1) {
      const single = filter.selectedValues[0];
      const formatted =
        single === EMPTY_TOKEN
          ? '(En blanco)'
          : col === 'mes'
          ? formatMonthLabel(single)
          : single;
      parts.push(formatted);
    } else {
      parts.push(`${filter.selectedValues.length} selec.`);
    }
  }

  return `${label}: ${parts.join(', ')}`;
}

export function describeActiveColumnFilters(filters: AttentionColumnFilters): string[] {
  const descriptions: string[] = [];
  for (const meta of ATTENTION_COLUMNS_META) {
    const f = filters[meta.key];
    if (isColumnFilterActive(f) && f) {
      descriptions.push(describeSingleColumnFilter(meta.key, f));
    }
  }
  return descriptions;
}

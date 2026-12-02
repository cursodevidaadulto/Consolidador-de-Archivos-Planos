import { HIS_MONTHS_CATALOG, type DetectedHisColumns } from '../types/his.types';

const MONTH_NAMES: Record<string, string> = {
  '01': 'Enero',
  '02': 'Febrero',
  '03': 'Marzo',
  '04': 'Abril',
  '05': 'Mayo',
  '06': 'Junio',
  '07': 'Julio',
  '08': 'Agosto',
  '09': 'Setiembre',
  '10': 'Octubre',
  '11': 'Noviembre',
  '12': 'Diciembre',
};

const SPANISH_MONTH_TO_NUM: Record<string, string> = {
  ene: '01',
  enero: '01',
  feb: '02',
  febrero: '02',
  mar: '03',
  marzo: '03',
  abr: '04',
  abril: '04',
  may: '05',
  mayo: '05',
  jun: '06',
  junio: '06',
  jul: '07',
  julio: '07',
  ago: '08',
  agosto: '08',
  sep: '09',
  set: '09',
  septiembre: '09',
  setiembre: '09',
  oct: '10',
  octubre: '10',
  nov: '11',
  noviembre: '11',
  dic: '12',
  diciembre: '12',
};

export function formatBytesToKBOrMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatBytesToKB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const kb = bytes / 1024;
  return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
}

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1) return '';
  return fileName.slice(idx).toLowerCase();
}

export function isExcelSpreadsheetFile(fileName: string): boolean {
  const ext = getFileExtension(fileName);
  return ext === '.xlsx' || ext === '.xlsm' || ext === '.xlsb' || ext === '.xls';
}

export function isSupportedSpreadsheetOrFlatFile(fileName: string): boolean {
  const ext = getFileExtension(fileName);
  return ext === '.csv' || ext === '.txt' || ext === '.tsv' || isExcelSpreadsheetFile(fileName);
}

export function detectDelimiter(sampleLines: string[]): string {
  const candidates = [',', ';', '|', '\t'];
  const nonEmpty = sampleLines.filter((line) => line.trim().length > 0).slice(0, 6);
  if (nonEmpty.length === 0) return ',';

  let bestDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = nonEmpty.map((line) => splitCsvLine(line, delim).length);
    const first = counts[0];
    if (first <= 1) continue;
    const consistent = counts.every((c) => c === first);
    const score = first * (consistent ? 10 : 1);
    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

export function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function normalizeHeaderName(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_');
}

export function findMatchingHeader(headers: string[], candidates: string[]): string {
  const normalizedMap = new Map<string, string>();
  for (const h of headers) {
    normalizedMap.set(normalizeHeaderName(h), h);
  }

  for (const candidate of candidates) {
    const exact = normalizedMap.get(candidate);
    if (exact) return exact;
  }

  for (const [norm, original] of normalizedMap.entries()) {
    for (const candidate of candidates) {
      if (norm.includes(candidate)) {
        return original;
      }
    }
  }

  return '';
}

export function detectHisColumns(headers: string[]): DetectedHisColumns {
  return {
    patientKey: findMatchingHeader(headers, [
      'id_paciente',
      'idpaciente',
      'cod_paciente',
      'codigo_paciente',
      'numero_documento_paciente',
      'nro_doc_paciente',
      'dni_paciente',
    ]),
    personnelKey: findMatchingHeader(headers, [
      'id_personal',
      'idpersonal',
      'cod_personal',
      'codigo_personal',
      'dni_personal',
    ]),
    registrarKey: findMatchingHeader(headers, [
      'id_registrador',
      'idregistrador',
      'cod_registrador',
      'codigo_registrador',
      'dni_registrador',
    ]),
    dateKey: findMatchingHeader(headers, [
      'fecha_atencion',
      'fechaatencion',
      'fec_atencion',
      'fecha_registro',
      'fecha',
    ]),
    yearKey: findMatchingHeader(headers, ['anio', 'ano', 'year', 'periodo_anio']),
    monthKey: findMatchingHeader(headers, ['mes', 'month', 'periodo_mes']),
  };
}

function formatPeriodLabel(year: string, month: string): { period: string; periodKey: string } {
  const paddedMonth = month.padStart(2, '0');
  const monthName = MONTH_NAMES[paddedMonth];
  if (!monthName) {
    return { period: `${year}-${paddedMonth}`, periodKey: `${year}-${paddedMonth}` };
  }
  return {
    period: `${monthName} ${year} (${year}-${paddedMonth})`,
    periodKey: `${year}-${paddedMonth}`,
  };
}

export function getExpectedNominalFileName(year: number, month: number): string {
  return `Nominal_Trama_Nuevo_General_${year}_${month}`;
}

export function getMonthCatalogEntry(month: number) {
  return HIS_MONTHS_CATALOG.find((m) => m.month === month) ?? HIS_MONTHS_CATALOG[0];
}

export function getMonthlyReportBaseNames(month: number): {
  monthName: string;
  verticalBase: string;
  horizontalBase: string;
  combinedBase: string;
} {
  const entry = getMonthCatalogEntry(month);
  return {
    monthName: entry.label,
    verticalBase: `Reporte_Vertical_${entry.label}`,
    horizontalBase: `Reporte_Horizontal_${entry.label}`,
    combinedBase: `Reporte_Consolidado_${entry.label}`,
  };
}

export function formatDateTimeDisplay(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function detectMonthYearFromFilename(
  fileName: string
): { year?: number; month: number } | null {
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const clean = baseName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Explicit Nominal_Trama_Nuevo_General_YYYY_M or any YYYY_M / YYYY-M / YYYY.M (1 or 2 digits)
  const ymdDelimited = clean.match(/(?:^|[^0-9])(20[0-4][0-9])[-_.](1[0-2]|0?[1-9])(?:[^0-9]|$)/);
  if (ymdDelimited) {
    return {
      year: parseInt(ymdDelimited[1], 10),
      month: parseInt(ymdDelimited[2], 10),
    };
  }

  // Compact YYYYMM (strictly 2 digits for month)
  const yyyymmCompact = clean.match(/(?:^|[^0-9])(20[0-4][0-9])(0[1-9]|1[0-2])(?:[^0-9]|$)/);
  if (yyyymmCompact) {
    return {
      year: parseInt(yyyymmCompact[1], 10),
      month: parseInt(yyyymmCompact[2], 10),
    };
  }

  // M-YYYY or MM_YYYY
  const myyyy = clean.match(/(?:^|[^0-9])(1[0-2]|0?[1-9])[-_.](20[0-4][0-9])(?:[^0-9]|$)/);
  if (myyyy) {
    return {
      year: parseInt(myyyy[2], 10),
      month: parseInt(myyyy[1], 10),
    };
  }

  // Spanish month name + optional year
  for (const [token, monthStr] of Object.entries(SPANISH_MONTH_TO_NUM)) {
    const regexForward = new RegExp(`(?:^|[^a-z])${token}[-_\\s.]?(20[0-4][0-9])(?:[^0-9]|$)`);
    const matchF = clean.match(regexForward);
    if (matchF) {
      return {
        year: parseInt(matchF[1], 10),
        month: parseInt(monthStr, 10),
      };
    }

    const regexBackward = new RegExp(`(20[0-4][0-9])[-_\\s.]?${token}(?:[^a-z]|$)`);
    const matchB = clean.match(regexBackward);
    if (matchB) {
      return {
        year: parseInt(matchB[1], 10),
        month: parseInt(monthStr, 10),
      };
    }

    // Standalone full month name (e.g. "ENERO.csv", "SETIEMBRE.xlsx")
    if (token.length >= 4) {
      const regexMonthOnly = new RegExp(`(?:^|[^a-z])${token}(?:[^a-z]|$)`);
      if (regexMonthOnly.test(clean)) {
        return { month: parseInt(monthStr, 10) };
      }
    }
  }

  // Trailing standalone month number e.g. nominal_11.csv or mes_03.txt
  const trailingNum = clean.match(/(?:^|[_-])(1[0-2]|0?[1-9])$/);
  if (trailingNum) {
    return { month: parseInt(trailingNum[1], 10) };
  }

  return null;
}

export function detectPeriodFromFilename(
  fileName: string
): { period: string; periodKey: string } | null {
  const detected = detectMonthYearFromFilename(fileName);
  if (!detected || !detected.year) return null;
  return formatPeriodLabel(String(detected.year), String(detected.month).padStart(2, '0'));
}

export function extractPeriodFromRowValues(
  row: Record<string, string>,
  detected: DetectedHisColumns
): { period: string; periodKey: string } | null {
  if (detected.yearKey && detected.monthKey) {
    const rawYear = (row[detected.yearKey] || '').trim();
    const rawMonth = (row[detected.monthKey] || '').trim();
    const yearMatch = rawYear.match(/^(20[0-4][0-9])$/);
    const monthNum = parseInt(rawMonth, 10);
    if (yearMatch && monthNum >= 1 && monthNum <= 12) {
      return formatPeriodLabel(yearMatch[1], String(monthNum).padStart(2, '0'));
    }
  }

  if (detected.dateKey) {
    const rawDate = (row[detected.dateKey] || '').trim();
    // YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = rawDate.match(/^(20[0-4][0-9])[-/](0?[1-9]|1[0-2])[-/]\d{1,2}/);
    if (isoMatch) {
      return formatPeriodLabel(isoMatch[1], isoMatch[2].padStart(2, '0'));
    }
    // DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = rawDate.match(/^\d{1,2}[-/](0?[1-9]|1[0-2])[-/](20[0-4][0-9])/);
    if (dmyMatch) {
      return formatPeriodLabel(dmyMatch[2], dmyMatch[1].padStart(2, '0'));
    }
  }

  return null;
}

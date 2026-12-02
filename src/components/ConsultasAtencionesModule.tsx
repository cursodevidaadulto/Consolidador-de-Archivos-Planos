import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Eye,
  Loader2,
  Search,
  Users,
} from 'lucide-react';
import {
  HIS_MONTHS_CATALOG,
  type AttentionSearchFilters,
  type PatientSearchResult,
  type PatientSortField,
  type PeriodRelationalFacet,
  type SortDirection,
  type StoredMonthlyReportMetadata,
} from '../types/his.types';
import {
  collectAllFilteredAttentionsForExport,
  computeCascadingFilterOptions,
  getStoredRelationalFacets,
  searchPatientsInStorage,
} from '../services/hisStorageService';
import { exportConsultaAtencionesToExcel } from '../services/exportService';
import { PatientAttentionsModal } from './PatientAttentionsModal';

interface ConsultasAtencionesModuleProps {
  storedReports: StoredMonthlyReportMetadata[];
  initialFilters?: Partial<AttentionSearchFilters> | null;
  onGoToConsolidador: () => void;
}

const EMPTY_FILTERS: AttentionSearchFilters = {
  anio: '',
  mes: '',
  dia: '',
  microRed: '',
  establecimiento: '',
  ups: '',
  apellidoPaterno: '',
  apellidoMaterno: '',
  nombres: '',
  dni: '',
};

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

const LEVEL1_COLUMNS: Array<{
  key: string;
  label: string;
  sortField?: PatientSortField;
  align?: 'left' | 'center' | 'right';
}> = [
  { key: 'dni', label: 'DNI/Documento', sortField: 'dni', align: 'left' },
  { key: 'fullName', label: 'Apellidos y Nombre', sortField: 'fullName', align: 'left' },
  { key: 'fechaNac', label: 'Fecha de Nacimiento', sortField: 'fechaNac', align: 'center' },
  { key: 'genero', label: 'Género', sortField: 'genero', align: 'center' },
  { key: 'microRed', label: 'Microred', sortField: 'microRed', align: 'left' },
  { key: 'establecimiento', label: 'Establecimiento', sortField: 'establecimiento', align: 'left' },
  { key: 'attentions', label: 'Atenciones', sortField: 'attentions', align: 'right' },
  { key: 'detalle', label: 'Detalle (Ver atenciones)', align: 'center' },
];

function reconcileDependentFilters(
  candidate: AttentionSearchFilters,
  periodFacets: PeriodRelationalFacet[]
): AttentionSearchFilters {
  const next = { ...candidate };

  const afterYearOpts = computeCascadingFilterOptions(periodFacets, {
    anio: next.anio,
    mes: '',
    microRed: '',
    establecimiento: '',
  });

  if (next.mes) {
    const mesNum = parseInt(next.mes, 10);
    if (!afterYearOpts.months.includes(mesNum)) {
      next.mes = '';
    }
  }

  const afterMonthOpts = computeCascadingFilterOptions(periodFacets, {
    anio: next.anio,
    mes: next.mes,
    microRed: '',
    establecimiento: '',
  });

  if (next.dia) {
    const diaNum = parseInt(next.dia, 10);
    if (!(afterMonthOpts.days ?? []).includes(diaNum)) {
      next.dia = '';
    }
  }

  if (
    next.microRed &&
    !afterMonthOpts.microReds.some(
      (m) => m.toLowerCase() === next.microRed.toLowerCase()
    )
  ) {
    next.microRed = '';
  }

  const afterMicroOpts = computeCascadingFilterOptions(periodFacets, {
    anio: next.anio,
    mes: next.mes,
    microRed: next.microRed,
    establecimiento: '',
  });

  if (
    next.establecimiento &&
    !afterMicroOpts.establecimientos.some(
      (e) => e.toLowerCase() === next.establecimiento.toLowerCase()
    )
  ) {
    next.establecimiento = '';
  }

  const afterEstabOpts = computeCascadingFilterOptions(periodFacets, {
    anio: next.anio,
    mes: next.mes,
    microRed: next.microRed,
    establecimiento: next.establecimiento,
  });

  if (
    next.ups &&
    !afterEstabOpts.upss.some((u) => u.toLowerCase() === next.ups.toLowerCase())
  ) {
    next.ups = '';
  }

  return next;
}

export function ConsultasAtencionesModule({
  storedReports,
  initialFilters = null,
  onGoToConsolidador,
}: ConsultasAtencionesModuleProps) {
  const [draftFilters, setDraftFilters] = useState<AttentionSearchFilters>(() => ({
    ...EMPTY_FILTERS,
    ...(initialFilters ?? {}),
  }));
  const [appliedFilters, setAppliedFilters] = useState<AttentionSearchFilters>(() => ({
    ...EMPTY_FILTERS,
    ...(initialFilters ?? {}),
  }));

  const [periodFacets, setPeriodFacets] = useState<PeriodRelationalFacet[]>([]);
  const [patients, setPatients] = useState<PatientSearchResult[]>([]);
  const [totalPatients, setTotalPatients] = useState(0);
  const [totalAttentionsEstimate, setTotalAttentionsEstimate] = useState(0);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [sortField, setSortField] = useState<PatientSortField>('fullName');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const [isSearching, setIsSearching] = useState(false);
  const [isExportingAll, setIsExportingAll] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [selectedPatient, setSelectedPatient] = useState<PatientSearchResult | null>(null);

  // Sync external pre-filter when jumping from Archivos Almacenados
  useEffect(() => {
    if (!initialFilters) return;
    const next: AttentionSearchFilters = {
      ...EMPTY_FILTERS,
      ...initialFilters,
    };
    setDraftFilters(next);
    setAppliedFilters(next);
    setPage(1);
  }, [initialFilters]);

  // Load relational facets from stored reports (auto-backfilling legacy months if needed)
  useEffect(() => {
    let cancelled = false;
    if (storedReports.length === 0) {
      setPeriodFacets([]);
      return;
    }
    getStoredRelationalFacets().then((f) => {
      if (!cancelled) setPeriodFacets(f);
    });
    return () => {
      cancelled = true;
    };
  }, [storedReports]);

  // Compute cascading dropdown options based on current draft selections
  const cascadingOptions = useMemo(
    () =>
      computeCascadingFilterOptions(periodFacets, {
        anio: draftFilters.anio,
        mes: draftFilters.mes,
        microRed: draftFilters.microRed,
        establecimiento: draftFilters.establecimiento,
      }),
    [
      periodFacets,
      draftFilters.anio,
      draftFilters.mes,
      draftFilters.microRed,
      draftFilters.establecimiento,
    ]
  );

  // Debounce text fields so typing searches smoothly while dropdowns apply immediately
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedFilters((prev) => {
        if (
          prev.apellidoPaterno === draftFilters.apellidoPaterno &&
          prev.apellidoMaterno === draftFilters.apellidoMaterno &&
          prev.nombres === draftFilters.nombres &&
          prev.dni === draftFilters.dni &&
          prev.anio === draftFilters.anio &&
          prev.mes === draftFilters.mes &&
          prev.dia === draftFilters.dia &&
          prev.microRed === draftFilters.microRed &&
          prev.establecimiento === draftFilters.establecimiento &&
          prev.ups === draftFilters.ups
        ) {
          return prev;
        }
        setPage(1);
        return { ...draftFilters };
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [draftFilters]);

  // Execute patient search when appliedFilters, page, pageSize, or sorting change
  useEffect(() => {
    let cancelled = false;
    if (storedReports.length === 0) {
      setPatients([]);
      setTotalPatients(0);
      setTotalAttentionsEstimate(0);
      return;
    }

    setIsSearching(true);
    searchPatientsInStorage(appliedFilters, page, pageSize, sortField, sortDir)
      .then((res) => {
        if (cancelled) return;
        setPatients(res.patients);
        setTotalPatients(res.totalPatients);
        setTotalAttentionsEstimate(res.totalAttentionsEstimate);
      })
      .catch((err) => {
        if (cancelled) return;
        setStatusNotice({
          type: 'error',
          text:
            err instanceof Error ? err.message : 'Error al buscar atenciones almacenadas.',
        });
      })
      .finally(() => {
        if (!cancelled) setIsSearching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, page, pageSize, sortField, sortDir, storedReports]);

  const handleSelectFilterChange = (
    field: 'anio' | 'mes' | 'dia' | 'microRed' | 'establecimiento' | 'ups',
    value: string
  ) => {
    setStatusNotice(null);
    const reconciled = reconcileDependentFilters(
      { ...draftFilters, [field]: value },
      periodFacets
    );
    setDraftFilters(reconciled);
    setAppliedFilters(reconciled);
    setPage(1);
  };

  const handleSubmitSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStatusNotice(null);
    setAppliedFilters({ ...draftFilters });
    setPage(1);
  };

  const handleClearFilters = () => {
    setStatusNotice(null);
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const handleSort = (field: PatientSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'attentions' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const handleExportAllMatching = async () => {
    setIsExportingAll(true);
    setStatusNotice(null);
    try {
      const collected = await collectAllFilteredAttentionsForExport(appliedFilters);
      if (collected.rows.length === 0) {
        setStatusNotice({
          type: 'error',
          text: 'No se encontraron atenciones para exportar con los filtros actuales.',
        });
        return;
      }

      const singleMatchedPatient =
        collected.totalPatients === 1 && patients.length === 1 ? patients[0] : null;

      const outcome = await exportConsultaAtencionesToExcel({
        headers: collected.headers,
        rows: collected.rows,
        filters: appliedFilters,
        totalPatients: collected.totalPatients,
        singlePatient: singleMatchedPatient,
      });

      setStatusNotice({
        type: 'success',
        text: `Exportado ${outcome.filename} (${outcome.rowCount.toLocaleString(
          'es-PE'
        )} atenciones correspondientes a ${collected.totalPatients.toLocaleString(
          'es-PE'
        )} pacientes).`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo exportar la consulta a Excel.',
      });
    } finally {
      setIsExportingAll(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalPatients / pageSize));
  const monthOptions = useMemo(() => {
    if (cascadingOptions.months.length === 0) return HIS_MONTHS_CATALOG;
    return HIS_MONTHS_CATALOG.filter((m) => cascadingOptions.months.includes(m.month));
  }, [cascadingOptions.months]);

  if (storedReports.length === 0) {
    return (
      <section className="his-card p-6 text-center space-y-3" aria-labelledby="consultas-empty-title">
        <Archive className="w-9 h-9 text-[var(--azul-700)] mx-auto opacity-75" aria-hidden="true" />
        <h2 id="consultas-empty-title" className="text-base font-bold text-[var(--azul-900)]">
          CONSULTAS DE ATENCIONES
        </h2>
        <p className="text-xs text-[var(--gris-600)] max-w-xl mx-auto">
          Este módulo consulta directamente los reportes consolidados guardados en el almacenamiento persistente. Aún no existe ningún mes procesado y almacenado.
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={onGoToConsolidador}
            className="his-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Ir al Consolidador Mensual HIS
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Dynamic Cascading Segmentation & Search Panel */}
      <section className="his-card p-5 space-y-4" aria-labelledby="consultas-title">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[var(--gris-300)]">
          <div>
            <h2
              id="consultas-title"
              className="text-base font-bold text-[var(--azul-900)] flex items-center gap-2"
            >
              <Search className="w-5 h-5 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
              CONSULTAS DE ATENCIONES
            </h2>
            <p className="text-xs text-[var(--gris-600)] mt-0.5">
              Segmentación dinámica sobre{' '}
              <strong className="font-mono tabular-nums text-[var(--gris-900)]">
                {storedReports.length}
              </strong>{' '}
              reportes consolidados almacenados. Selecciona filtros o busca por paciente para actualizar resultados al instante.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmitSearch} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* 1. Año */}
            <div className="space-y-1">
              <label htmlFor="f-anio" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Año
              </label>
              <select
                id="f-anio"
                value={draftFilters.anio}
                onChange={(e) => handleSelectFilterChange('anio', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] font-mono tabular-nums"
              >
                <option value="">Todos los años</option>
                {cascadingOptions.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Mes (dependiente de Año) */}
            <div className="space-y-1">
              <label htmlFor="f-mes" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Mes
              </label>
              <select
                id="f-mes"
                value={draftFilters.mes}
                onChange={(e) => handleSelectFilterChange('mes', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              >
                <option value="">Todos los meses</option>
                {monthOptions.map((m) => (
                  <option key={m.month} value={String(m.month)}>
                    {m.padded} - {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Día (dependiente de Año y Mes) */}
            <div className="space-y-1">
              <label htmlFor="f-dia" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Día
              </label>
              <select
                id="f-dia"
                value={draftFilters.dia}
                onChange={(e) => handleSelectFilterChange('dia', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] font-mono tabular-nums"
              >
                <option value="">Todos los días</option>
                {(cascadingOptions.days ?? []).map((d) => (
                  <option key={d} value={String(d)}>
                    {String(d).padStart(2, '0')}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Microred */}
            <div className="space-y-1">
              <label htmlFor="f-microred" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Microred
              </label>
              <select
                id="f-microred"
                value={draftFilters.microRed}
                onChange={(e) => handleSelectFilterChange('microRed', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              >
                <option value="">Todas las microredes</option>
                {cascadingOptions.microReds.map((mr) => (
                  <option key={mr} value={mr}>
                    {mr}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Establecimiento de salud (dependiente de Microred) */}
            <div className="space-y-1">
              <label htmlFor="f-estab" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Establecimiento de salud
              </label>
              <select
                id="f-estab"
                value={draftFilters.establecimiento}
                onChange={(e) => handleSelectFilterChange('establecimiento', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              >
                <option value="">
                  {draftFilters.microRed
                    ? `Todos de ${draftFilters.microRed} (${cascadingOptions.establecimientos.length})`
                    : 'Todos los establecimientos'}
                </option>
                {cascadingOptions.establecimientos.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </div>

            {/* 6. UPSS (dependiente de Establecimiento / Microred) */}
            <div className="space-y-1">
              <label htmlFor="f-ups" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                UPSS
              </label>
              <select
                id="f-ups"
                value={draftFilters.ups}
                onChange={(e) => handleSelectFilterChange('ups', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              >
                <option value="">Todas las UPSS</option>
                {cascadingOptions.upss.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {/* 7. Apellido paterno */}
            <div className="space-y-1">
              <label htmlFor="f-appat" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Apellido paterno
              </label>
              <input
                id="f-appat"
                type="text"
                value={draftFilters.apellidoPaterno}
                onChange={(e) =>
                  setDraftFilters((p) => ({ ...p, apellidoPaterno: e.target.value }))
                }
                placeholder="Ej. PEREZ"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              />
            </div>

            {/* 8. Apellido materno */}
            <div className="space-y-1">
              <label htmlFor="f-apmat" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Apellido materno
              </label>
              <input
                id="f-apmat"
                type="text"
                value={draftFilters.apellidoMaterno}
                onChange={(e) =>
                  setDraftFilters((p) => ({ ...p, apellidoMaterno: e.target.value }))
                }
                placeholder="Ej. GARCIA"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              />
            </div>

            {/* 9. Nombres */}
            <div className="space-y-1">
              <label htmlFor="f-nombres" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Nombres
              </label>
              <input
                id="f-nombres"
                type="text"
                value={draftFilters.nombres}
                onChange={(e) => setDraftFilters((p) => ({ ...p, nombres: e.target.value }))}
                placeholder="Ej. JUAN CARLOS"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              />
            </div>

            {/* 10. Número de DNI */}
            <div className="space-y-1">
              <label htmlFor="f-dni" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Número de DNI
              </label>
              <input
                id="f-dni"
                type="text"
                value={draftFilters.dni}
                onChange={(e) => setDraftFilters((p) => ({ ...p, dni: e.target.value }))}
                placeholder="Ej. 45882190"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--gris-300)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isSearching}
                className="his-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {isSearching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                BUSCAR
              </button>

              <button
                type="button"
                disabled={isSearching}
                onClick={handleClearFilters}
                className="his-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                LIMPIAR FILTROS
              </button>

              <button
                type="button"
                disabled={isSearching || isExportingAll || totalPatients === 0}
                onClick={handleExportAllMatching}
                className="his-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 text-[var(--azul-900)]"
              >
                {isExportingAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
                )}
                EXPORTAR A EXCEL
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[var(--gris-600)] font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
                Total pacientes encontrados:{' '}
                <strong className="text-[var(--gris-900)]">
                  {totalPatients.toLocaleString('es-PE')}
                </strong>
              </span>
              <span>·</span>
              <span>
                Atenciones en alcance:{' '}
                <strong className="text-[var(--gris-900)]">
                  {totalAttentionsEstimate.toLocaleString('es-PE')}
                </strong>
              </span>
            </div>
          </div>
        </form>

        {statusNotice && (
          <div
            role="status"
            className={`p-3 rounded-[var(--radio)] border text-xs font-medium ${
              statusNotice.type === 'success'
                ? 'bg-[var(--verde-100)] border-[var(--verde-600)]/30 text-[var(--verde-600)]'
                : 'bg-[var(--rojo-100)] border-[var(--rojo-600)]/30 text-[var(--rojo-600)]'
            }`}
          >
            {statusNotice.text}
          </div>
        )}
      </section>

      {/* Clean 8-Column Patient Directory Results */}
      <section className="his-card p-5 space-y-4" aria-labelledby="consultas-results-title">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 id="consultas-results-title" className="text-sm font-bold text-[var(--azul-900)]">
              Resultados de Pacientes
            </h3>
            <span className="text-xs text-[var(--gris-600)] font-mono tabular-nums">
              {totalPatients.toLocaleString('es-PE')} paciente(s) encontrado(s)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-[var(--gris-600)]">
              <span>Filas:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Cantidad de pacientes por página"
                className="px-2 py-1 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] font-mono tabular-nums text-[var(--gris-900)]"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>

            <span className="font-mono tabular-nums text-[var(--gris-600)]">
              Página {page.toLocaleString('es-PE')} de {totalPages.toLocaleString('es-PE')}
            </span>
          </div>
        </div>

        {isSearching ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs text-[var(--gris-600)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
            Consultando índice persistente de pacientes...
          </div>
        ) : patients.length === 0 ? (
          <div className="py-14 text-center text-xs text-[var(--gris-600)] border border-dashed border-[var(--gris-300)] rounded-[var(--radio)]">
            No se encontraron pacientes que coincidan con los filtros seleccionados.
          </div>
        ) : (
          <div className="border border-[var(--gris-300)] rounded-[var(--radio)] overflow-auto max-h-[65vh]">
            <table className="w-full border-collapse text-xs text-left">
              <thead className="sticky top-0 z-10 bg-[#edf2f7] border-b border-[var(--gris-300)] shadow-[0_1px_0_0_var(--gris-300)]">
                <tr>
                  {LEVEL1_COLUMNS.map((col) => {
                    const isSorted = col.sortField && sortField === col.sortField;
                    const alignCls =
                      col.align === 'right'
                        ? 'justify-end text-right'
                        : col.align === 'center'
                        ? 'justify-center text-center'
                        : 'justify-start text-left';

                    return (
                      <th
                        key={col.key}
                        className="px-3.5 py-2.5 font-semibold text-[var(--azul-900)] whitespace-nowrap border-r border-[var(--gris-300)]/60 last:border-r-0 select-none"
                      >
                        {col.sortField ? (
                          <button
                            type="button"
                            onClick={() => handleSort(col.sortField!)}
                            className={`w-full inline-flex items-center gap-1.5 hover:text-[var(--azul-700)] cursor-pointer font-semibold ${alignCls}`}
                          >
                            <span>{col.label}</span>
                            {isSorted ? (
                              sortDir === 'asc' ? (
                                <ArrowUp className="w-3.5 h-3.5 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
                              ) : (
                                <ArrowDown className="w-3.5 h-3.5 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3.5 h-3.5 text-[var(--gris-600)]/55 shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        ) : (
                          <div className={`w-full flex items-center ${alignCls}`}>
                            <span>{col.label}</span>
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gris-300)]/60">
                {patients.map((p, idx) => {
                  const stripeBg = idx % 2 === 1 ? 'bg-[#f8fafc]' : 'bg-white';
                  const microRedText = p.microReds.join(', ') || '—';
                  const estabText = p.establecimientos.join(', ') || '—';

                  return (
                    <tr
                      key={`${p.patientKey}_${p.dni}`}
                      className={`${stripeBg} hover:bg-[var(--azul-100)]/50 transition-colors`}
                    >
                      <td className="px-3.5 py-2.5 whitespace-nowrap font-mono tabular-nums font-semibold text-[var(--azul-900)]">
                        {p.dni || p.idPaciente || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-[var(--gris-900)] min-w-[220px]">
                        {p.fullName}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-center font-mono tabular-nums text-[var(--gris-600)]">
                        {p.fechaNac || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-center font-medium text-[var(--gris-900)]">
                        {p.genero || '—'}
                      </td>
                      <td
                        className="px-3.5 py-2.5 text-[var(--gris-900)] min-w-[150px] max-w-[220px] truncate"
                        title={microRedText !== '—' ? microRedText : undefined}
                      >
                        {microRedText}
                      </td>
                      <td
                        className="px-3.5 py-2.5 text-[var(--gris-900)] min-w-[190px] max-w-[260px] truncate"
                        title={estabText !== '—' ? estabText : undefined}
                      >
                        {estabText}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap font-mono tabular-nums font-bold text-right text-[var(--azul-900)]">
                        {p.totalAttentionsInScope.toLocaleString('es-PE')}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedPatient(p)}
                          className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
                          Ver atenciones
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPatients > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[var(--gris-300)] text-xs">
            <span className="text-[var(--gris-600)] font-mono tabular-nums">
              Mostrando {((page - 1) * pageSize + 1).toLocaleString('es-PE')} -{' '}
              {Math.min(page * pageSize, totalPatients).toLocaleString('es-PE')} de{' '}
              {totalPatients.toLocaleString('es-PE')} pacientes
            </span>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || isSearching}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="his-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Anterior
                </button>
                <span className="font-mono tabular-nums text-[var(--gris-900)] px-2">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || isSearching}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="his-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Siguiente
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <PatientAttentionsModal
        patient={selectedPatient}
        activeFilters={appliedFilters}
        onClose={() => setSelectedPatient(null)}
      />
    </div>
  );
}

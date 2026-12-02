import { useEffect, useState } from 'react';
import {
  Archive,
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
  type FilterCatalogOptions,
  type PatientSearchResult,
  type StoredMonthlyReportMetadata,
} from '../types/his.types';
import {
  collectAllFilteredAttentionsForExport,
  getStoredFilterFacets,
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

const PATIENTS_PAGE_SIZE = 30;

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

  const [facets, setFacets] = useState<FilterCatalogOptions>({
    years: [],
    months: [],
    microReds: [],
    establecimientos: [],
    upss: [],
  });

  const [patients, setPatients] = useState<PatientSearchResult[]>([]);
  const [totalPatients, setTotalPatients] = useState(0);
  const [totalAttentionsEstimate, setTotalAttentionsEstimate] = useState(0);
  const [page, setPage] = useState(1);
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

  // Load distinct facet lists (Years, MicroReds, Establecimientos, UPSS) from stored reports
  useEffect(() => {
    let cancelled = false;
    getStoredFilterFacets().then((f) => {
      if (!cancelled) setFacets(f);
    });
    return () => {
      cancelled = true;
    };
  }, [storedReports]);

  // Execute patient search when appliedFilters or page change
  useEffect(() => {
    let cancelled = false;
    if (storedReports.length === 0) {
      setPatients([]);
      setTotalPatients(0);
      setTotalAttentionsEstimate(0);
      return;
    }

    setIsSearching(true);
    searchPatientsInStorage(appliedFilters, page, PATIENTS_PAGE_SIZE)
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
  }, [appliedFilters, page, storedReports]);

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

  const totalPages = Math.max(1, Math.ceil(totalPatients / PATIENTS_PAGE_SIZE));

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
              Búsqueda rápida y combinable sobre los{' '}
              <strong className="font-mono tabular-nums text-[var(--gris-900)]">
                {storedReports.length}
              </strong>{' '}
              reportes mensuales almacenados (sin volver a subir archivos). Haz clic en cualquier paciente para abrir su historial completo.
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
                onChange={(e) => setDraftFilters((p) => ({ ...p, anio: e.target.value }))}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] font-mono tabular-nums"
              >
                <option value="">Todos los años</option>
                {facets.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Mes */}
            <div className="space-y-1">
              <label htmlFor="f-mes" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Mes
              </label>
              <select
                id="f-mes"
                value={draftFilters.mes}
                onChange={(e) => setDraftFilters((p) => ({ ...p, mes: e.target.value }))}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              >
                <option value="">Todos los meses</option>
                {HIS_MONTHS_CATALOG.map((m) => (
                  <option key={m.month} value={String(m.month)}>
                    {m.padded} - {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Día */}
            <div className="space-y-1">
              <label htmlFor="f-dia" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Día
              </label>
              <input
                id="f-dia"
                type="number"
                min={1}
                max={31}
                value={draftFilters.dia}
                onChange={(e) => setDraftFilters((p) => ({ ...p, dia: e.target.value }))}
                placeholder="Ej. 15"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] font-mono tabular-nums"
              />
            </div>

            {/* 4. Microred */}
            <div className="space-y-1">
              <label htmlFor="f-microred" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Microred
              </label>
              <input
                id="f-microred"
                type="text"
                list="datalist-microred"
                value={draftFilters.microRed}
                onChange={(e) => setDraftFilters((p) => ({ ...p, microRed: e.target.value }))}
                placeholder="Buscar Microred..."
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              />
              <datalist id="datalist-microred">
                {facets.microReds.map((mr) => (
                  <option key={mr} value={mr} />
                ))}
              </datalist>
            </div>

            {/* 5. Establecimiento de salud */}
            <div className="space-y-1">
              <label htmlFor="f-estab" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                Establecimiento de salud
              </label>
              <input
                id="f-estab"
                type="text"
                list="datalist-estab"
                value={draftFilters.establecimiento}
                onChange={(e) =>
                  setDraftFilters((p) => ({ ...p, establecimiento: e.target.value }))
                }
                placeholder="Nombre o código..."
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              />
              <datalist id="datalist-estab">
                {facets.establecimientos.map((e) => (
                  <option key={e} value={e} />
                ))}
              </datalist>
            </div>

            {/* 6. UPSS */}
            <div className="space-y-1">
              <label htmlFor="f-ups" className="block text-[11px] font-semibold text-[var(--gris-900)]">
                UPSS
              </label>
              <input
                id="f-ups"
                type="text"
                list="datalist-ups"
                value={draftFilters.ups}
                onChange={(e) => setDraftFilters((p) => ({ ...p, ups: e.target.value }))}
                placeholder="Ej. MEDICINA, ENFERMERIA..."
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)]"
              />
              <datalist id="datalist-ups">
                {facets.upss.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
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
                Pacientes: <strong className="text-[var(--gris-900)]">{totalPatients.toLocaleString('es-PE')}</strong>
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

      {/* Patient Directory Results */}
      <section className="his-card p-5 space-y-4" aria-labelledby="consultas-results-title">
        <div className="flex items-center justify-between gap-3">
          <h3 id="consultas-results-title" className="text-sm font-bold text-[var(--azul-900)]">
            Resultados de Pacientes
          </h3>
          <span className="text-xs font-mono tabular-nums text-[var(--gris-600)]">
            Página {page.toLocaleString('es-PE')} de {totalPages.toLocaleString('es-PE')}
          </span>
        </div>

        {isSearching ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--gris-600)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
            Consultando índice persistente de pacientes...
          </div>
        ) : patients.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--gris-600)] border border-dashed border-[var(--gris-300)] rounded-[var(--radio)]">
            No se encontraron pacientes que coincidan con los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[var(--gris-300)] rounded-[var(--radio)]">
            <table className="his-table text-xs">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">DNI / Documento</th>
                  <th className="whitespace-nowrap">Apellidos y Nombres</th>
                  <th className="whitespace-nowrap">Fec. Nac. / Género</th>
                  <th className="whitespace-nowrap">H.C. / Financiador</th>
                  <th className="whitespace-nowrap">Períodos</th>
                  <th className="whitespace-nowrap">Establecimiento(s) / UPSS</th>
                  <th className="whitespace-nowrap text-right">Atenciones</th>
                  <th className="whitespace-nowrap text-right">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr
                    key={`${p.patientKey}_${p.dni}`}
                    onClick={() => setSelectedPatient(p)}
                    className="hover:bg-[var(--azul-100)]/45 cursor-pointer transition-colors"
                  >
                    <td className="whitespace-nowrap font-mono tabular-nums font-bold text-[var(--azul-900)]">
                      {p.dni || p.idPaciente || '—'}
                    </td>
                    <td className="font-semibold text-[var(--gris-900)] min-w-[200px]">
                      {p.fullName}
                    </td>
                    <td className="whitespace-nowrap font-mono tabular-nums text-[var(--gris-600)]">
                      {p.fechaNac || '—'} · {p.genero || '—'}
                    </td>
                    <td className="whitespace-nowrap text-[var(--gris-600)]">
                      {p.historiaClinica ? `HC ${p.historiaClinica}` : '—'}
                      {p.descFinanciador ? ` · ${p.descFinanciador}` : ''}
                    </td>
                    <td className="whitespace-nowrap font-mono tabular-nums text-[var(--gris-600)]">
                      {p.periods.join(', ')}
                    </td>
                    <td className="max-w-[240px] truncate text-[var(--gris-600)]">
                      {p.establecimientos.slice(0, 2).join(', ') || '—'}
                      {p.upss.length > 0 ? ` (${p.upss.slice(0, 2).join(', ')})` : ''}
                    </td>
                    <td className="whitespace-nowrap font-mono tabular-nums font-bold text-right text-[var(--azul-900)]">
                      {p.totalAttentionsInScope.toLocaleString('es-PE')}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPatient(p);
                        }}
                        className="his-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
                        Ver atenciones
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--gris-300)] text-xs">
            <span className="text-[var(--gris-600)] font-mono tabular-nums">
              Mostrando {((page - 1) * PATIENTS_PAGE_SIZE + 1).toLocaleString('es-PE')} -{' '}
              {Math.min(page * PATIENTS_PAGE_SIZE, totalPatients).toLocaleString('es-PE')} de{' '}
              {totalPatients.toLocaleString('es-PE')} pacientes
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || isSearching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="his-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Anterior
              </button>
              <button
                type="button"
                disabled={page >= totalPages || isSearching}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="his-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                Siguiente
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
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

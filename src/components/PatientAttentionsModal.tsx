import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Eraser,
  Filter,
  Loader2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AttentionColumnFilterValue,
  AttentionColumnFilters,
  AttentionColumnKey,
  AttentionRecordRow,
  AttentionSearchFilters,
  PatientSearchResult,
  SortDirection,
} from '../types/his.types';
import { getPatientAllAttentions } from '../services/hisStorageService';
import { exportConsultaAtencionesToExcel } from '../services/exportService';
import {
  ATTENTION_COLUMNS_META,
  describeActiveColumnFilters,
  describeSingleColumnFilter,
  getAttentionColumnDisplayValue,
  getDistinctOptionsForColumn,
  isColumnFilterActive,
  matchesAttentionColumnFilters,
  matchesSingleColumnFilter,
  sortAttentionRows,
} from '../services/attentionFilters';
import { ColumnFilterPopover } from './ColumnFilterPopover';

interface PatientAttentionsModalProps {
  patient: PatientSearchResult | null;
  activeFilters: AttentionSearchFilters;
  onClose: () => void;
}

const ROW_HEIGHT = 40;
const OVERSCAN = 10;

export function PatientAttentionsModal({
  patient,
  activeFilters,
  onClose,
}: PatientAttentionsModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [attentions, setAttentions] = useState<AttentionRecordRow[]>([]);
  const [columnFilters, setColumnFilters] = useState<AttentionColumnFilters>({});
  const [sortCol, setSortCol] = useState<AttentionColumnKey>('fechaAtencion');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [isExporting, setIsExporting] = useState(false);

  const [openFilterCol, setOpenFilterCol] = useState<{
    key: AttentionColumnKey;
    rect: DOMRect;
  } | null>(null);

  // Virtualization state
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(460);

  useEffect(() => {
    if (!patient) return;
    let cancelled = false;

    setIsLoading(true);
    setErrorMsg(null);
    setColumnFilters({});
    setSortCol('fechaAtencion');
    setSortDir('desc');
    setOpenFilterCol(null);
    setScrollTop(0);

    getPatientAllAttentions(patient, activeFilters)
      .then((res) => {
        if (cancelled) return;
        setHeaders(res.headers);
        setAttentions(res.attentions);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudieron recuperar las atenciones del paciente.'
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [patient, activeFilters]);

  useEffect(() => {
    if (!patient) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !openFilterCol) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [patient, openFilterCol, onClose]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewportHeight(el.clientHeight || 460);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isLoading, attentions.length]);

  const filteredAndSorted = useMemo(() => {
    const filtered = attentions.filter((row) =>
      matchesAttentionColumnFilters(row, columnFilters)
    );
    return sortAttentionRows(filtered, sortCol, sortDir);
  }, [attentions, columnFilters, sortCol, sortDir]);

  // Options for the currently open column popover (scoped by all OTHER active column filters)
  const optionsForOpenColumn = useMemo(() => {
    if (!openFilterCol) return [];
    const targetKey = openFilterCol.key;
    const otherRows = attentions.filter((row) => {
      for (const meta of ATTENTION_COLUMNS_META) {
        if (meta.key === targetKey) continue;
        const f = columnFilters[meta.key];
        if (f && !matchesSingleColumnFilter(row, meta.key, f)) return false;
      }
      return true;
    });
    return getDistinctOptionsForColumn(otherRows, targetKey);
  }, [attentions, columnFilters, openFilterCol]);

  const activeFilterEntries = useMemo(() => {
    return ATTENTION_COLUMNS_META.filter((m) => isColumnFilterActive(columnFilters[m.key])).map(
      (m) => ({
        key: m.key,
        text: describeSingleColumnFilter(m.key, columnFilters[m.key]!),
      })
    );
  }, [columnFilters]);

  // Reset scroll top when filtered data changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [columnFilters, sortCol, sortDir]);

  const totalRows = filteredAndSorted.length;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(
    totalRows,
    Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN
  );
  const visibleRows = filteredAndSorted.slice(startIndex, endIndex);
  const topSpacerHeight = startIndex * ROW_HEIGHT;
  const bottomSpacerHeight = Math.max(0, (totalRows - endIndex) * ROW_HEIGHT);

  if (!patient) return null;

  const handleSortColumn = (col: AttentionColumnKey) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'fechaAtencion' ? 'desc' : 'asc');
    }
  };

  const handleApplyColumnFilter = (
    col: AttentionColumnKey,
    next: AttentionColumnFilterValue | undefined
  ) => {
    setColumnFilters((prev) => {
      const updated = { ...prev };
      if (!next || !isColumnFilterActive(next)) {
        delete updated[col];
      } else {
        updated[col] = next;
      }
      return updated;
    });
  };

  const handleClearAllColumnFilters = () => {
    setColumnFilters({});
    setOpenFilterCol(null);
  };

  const handleExportPatientExcel = async () => {
    setIsExporting(true);
    setErrorMsg(null);
    try {
      await exportConsultaAtencionesToExcel({
        headers,
        rows: filteredAndSorted.map((a) => a.rawRow),
        filters: activeFilters,
        totalPatients: 1,
        singlePatient: patient,
        extraFilterLabels: describeActiveColumnFilters(columnFilters),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo exportar las atenciones del paciente.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const openColumnMeta = openFilterCol
    ? ATTENTION_COLUMNS_META.find((m) => m.key === openFilterCol.key) ?? null
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-modal-title"
    >
      <div className="his-card w-full max-w-[96vw] h-[92vh] bg-white flex flex-col overflow-hidden">
        {/* Compact Patient Identification Summary Bar */}
        <div className="px-4 sm:px-5 py-3 his-header-gradient flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1.5 w-full">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <h3 id="patient-modal-title" className="text-sm sm:text-base font-bold text-white truncate">
                {patient.fullName}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-xs text-sky-100/95">
              <div>
                <span className="text-sky-200/80">DNI/Documento: </span>
                <strong className="font-mono tabular-nums text-white">
                  {patient.dni || patient.idPaciente || '—'}
                </strong>
              </div>
              <div>
                <span className="text-sky-200/80">Fecha de Nacimiento: </span>
                <strong className="font-mono tabular-nums text-white">
                  {patient.fechaNac || '—'}
                </strong>
              </div>
              <div>
                <span className="text-sky-200/80">Género: </span>
                <strong className="text-white">{patient.genero || '—'}</strong>
              </div>
              <div>
                <span className="text-sky-200/80">Total de atenciones encontradas: </span>
                <strong className="font-mono tabular-nums text-white">
                  {attentions.length.toLocaleString('es-PE')}
                </strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded cursor-pointer shrink-0"
            aria-label="Cerrar historial del paciente"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Filter & Export Toolbar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--gris-300)] bg-[var(--gris-100)] flex flex-col gap-2 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--gris-900)]">
              <span>
                Mostrando{' '}
                <strong className="font-mono tabular-nums text-[var(--azul-900)]">
                  {filteredAndSorted.length.toLocaleString('es-PE')}
                </strong>{' '}
                de{' '}
                <strong className="font-mono tabular-nums text-[var(--gris-900)]">
                  {attentions.length.toLocaleString('es-PE')}
                </strong>{' '}
                atenciones
              </span>
              {activeFilterEntries.length > 0 && (
                <span className="text-[var(--gris-600)]">
                  · {activeFilterEntries.length} filtro(s) de columna activo(s)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeFilterEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllColumnFilters}
                  className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Eraser className="w-3.5 h-3.5 text-[var(--gris-600)]" aria-hidden="true" />
                  Limpiar todos los filtros
                </button>
              )}

              <button
                type="button"
                disabled={isLoading || isExporting || filteredAndSorted.length === 0}
                onClick={handleExportPatientExcel}
                className="his-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {isExporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Exportar a Excel ({filteredAndSorted.length.toLocaleString('es-PE')})
              </button>
            </div>
          </div>

          {/* Interactive removable filter buttons */}
          {activeFilterEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {activeFilterEntries.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => handleApplyColumnFilter(entry.key, undefined)}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] bg-white border border-[var(--azul-500)] text-[var(--azul-900)] rounded hover:bg-[var(--azul-100)] cursor-pointer transition-colors"
                  title="Clic para quitar este filtro"
                >
                  <span>{entry.text}</span>
                  <X className="w-3 h-3 text-[var(--azul-700)]" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Virtualized 19-Column Table Area */}
        <div
          ref={scrollContainerRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 overflow-auto bg-white relative"
        >
          {errorMsg && (
            <div className="m-4 p-3 rounded bg-[var(--rojo-100)] border border-[var(--rojo-600)]/30 text-xs text-[var(--rojo-600)]">
              {errorMsg}
            </div>
          )}

          {isLoading ? (
            <div className="py-20 flex items-center justify-center gap-2 text-xs text-[var(--gris-600)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
              Recuperando historial completo de atenciones...
            </div>
          ) : (
            <table className="w-full border-collapse text-[11px] text-left">
              <thead className="sticky top-0 z-20 bg-[#edf2f7] border-b border-[var(--gris-300)] shadow-[0_1px_0_0_var(--gris-300)]">
                <tr>
                  {ATTENTION_COLUMNS_META.map((col) => {
                    const isActiveFilter = isColumnFilterActive(columnFilters[col.key]);
                    const isSorted = sortCol === col.key;

                    return (
                      <th
                        key={col.key}
                        className={`px-2.5 py-2 font-semibold text-[var(--azul-900)] whitespace-nowrap border-r border-[var(--gris-300)]/70 last:border-r-0 select-none ${
                          col.minWidthClass ?? ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSortColumn(col.key)}
                            className="inline-flex items-center gap-1 hover:text-[var(--azul-700)] cursor-pointer text-left font-semibold"
                            title={`Ordenar por ${col.label}`}
                          >
                            <span>{col.label}</span>
                            {isSorted ? (
                              sortDir === 'asc' ? (
                                <ArrowUp className="w-3 h-3 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
                              ) : (
                                <ArrowDown className="w-3 h-3 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3 h-3 text-[var(--gris-600)]/55 shrink-0" aria-hidden="true" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setOpenFilterCol((prev) =>
                                prev?.key === col.key ? null : { key: col.key, rect }
                              );
                            }}
                            aria-label={`Filtrar columna ${col.label}`}
                            aria-expanded={openFilterCol?.key === col.key}
                            className={`p-1 rounded border cursor-pointer shrink-0 transition-colors ${
                              isActiveFilter
                                ? 'bg-[var(--azul-700)] border-[var(--azul-900)] text-white'
                                : 'bg-white/75 border-transparent text-[var(--gris-600)] hover:border-[var(--gris-300)] hover:bg-white hover:text-[var(--azul-900)]'
                            }`}
                          >
                            <Filter className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--gris-300)]/60">
                {filteredAndSorted.length === 0 ? (
                  <tr>
                    <td
                      colSpan={ATTENTION_COLUMNS_META.length}
                      className="px-4 py-14 text-center text-xs text-[var(--gris-600)]"
                    >
                      No se encontraron atenciones que coincidan con los filtros de columna aplicados.
                    </td>
                  </tr>
                ) : (
                  <>
                    {topSpacerHeight > 0 && (
                      <tr aria-hidden="true">
                        <td
                          colSpan={ATTENTION_COLUMNS_META.length}
                          style={{ height: `${topSpacerHeight}px`, padding: 0, border: 0 }}
                        />
                      </tr>
                    )}

                    {visibleRows.map((att, idx) => {
                      const absoluteIndex = startIndex + idx;
                      const stripeBg =
                        absoluteIndex % 2 === 1 ? 'bg-[#f8fafc]' : 'bg-white';

                      return (
                        <tr
                          key={att.id}
                          style={{ height: `${ROW_HEIGHT}px` }}
                          className={`${stripeBg} hover:bg-[var(--azul-100)]/55 transition-colors`}
                        >
                          {ATTENTION_COLUMNS_META.map((col) => {
                            const display = getAttentionColumnDisplayValue(att, col.key);
                            const alignCls =
                              col.align === 'right'
                                ? 'text-right'
                                : col.align === 'center'
                                ? 'text-center'
                                : 'text-left';
                            const fontCls = col.mono
                              ? 'font-mono tabular-nums'
                              : '';
                            const emphasisCls =
                              col.key === 'fechaAtencion'
                                ? 'font-semibold text-[var(--gris-900)]'
                                : col.key === 'codigoItem'
                                ? 'font-bold text-[var(--azul-900)]'
                                : col.key === 'dx'
                                ? 'font-semibold text-[var(--gris-900)]'
                                : 'text-[var(--gris-900)]';

                            return (
                              <td
                                key={col.key}
                                title={display !== '—' ? display : undefined}
                                className={`px-2.5 py-1.5 whitespace-nowrap border-r border-[var(--gris-300)]/40 last:border-r-0 ${alignCls} ${fontCls} ${emphasisCls} ${
                                  col.key === 'descripcionItem' || col.key === 'personal' || col.key === 'establecimiento'
                                    ? 'max-w-[260px] truncate'
                                    : ''
                                }`}
                              >
                                {display}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}

                    {bottomSpacerHeight > 0 && (
                      <tr aria-hidden="true">
                        <td
                          colSpan={ATTENTION_COLUMNS_META.length}
                          style={{ height: `${bottomSpacerHeight}px`, padding: 0, border: 0 }}
                        />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-[var(--gris-300)] bg-[var(--gris-100)] flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[var(--gris-600)]">
            Haz clic en los encabezados para ordenar o usa el icono de filtro en cada columna.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="his-btn-secondary px-4 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Cerrar
          </button>
        </div>
      </div>

      {/* Anchored Popover for Active Column Filter */}
      {openFilterCol && openColumnMeta && (
        <ColumnFilterPopover
          key={openFilterCol.key}
          column={openColumnMeta}
          anchorRect={openFilterCol.rect}
          currentFilter={columnFilters[openFilterCol.key]}
          options={optionsForOpenColumn}
          onApply={(next) => handleApplyColumnFilter(openFilterCol.key, next)}
          onClose={() => setOpenFilterCol(null)}
        />
      )}
    </div>
  );
}

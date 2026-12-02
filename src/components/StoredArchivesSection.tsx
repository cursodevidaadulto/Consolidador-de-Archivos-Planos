import { useEffect, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  History,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  StoredMonthlyReportMetadata,
  StoredReportVersionRecord,
} from '../types/his.types';
import {
  deleteStoredPeriodExplicitly,
  getStoredPreviewRowsPage,
  getStoredReportVersions,
} from '../services/hisStorageService';
import { downloadStoredMonthlyReport } from '../services/exportService';
import { formatBytesToKBOrMB, formatDateTimeDisplay } from '../services/hisParser';

interface StoredArchivesSectionProps {
  reports: StoredMonthlyReportMetadata[];
  isLoading: boolean;
  onRefreshReports: () => Promise<void>;
  onConsultPeriod: (year: number, month: number) => void;
  onRequestReplaceMonth: (year: number, month: number) => void;
}

const PREVIEW_PAGE_SIZE = 40;

export function StoredArchivesSection({
  reports,
  isLoading,
  onRefreshReports,
  onConsultPeriod,
  onRequestReplaceMonth,
}: StoredArchivesSectionProps) {
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('ALL');
  const [expandedHistoryKey, setExpandedHistoryKey] = useState<string | null>(null);
  const [versionsByPeriod, setVersionsByPeriod] = useState<
    Record<string, StoredReportVersionRecord[]>
  >({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Paginated preview modal state
  const [previewTarget, setPreviewTarget] = useState<StoredMonthlyReportMetadata | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewHeaders, setPreviewHeaders] = useState<string[]>([]);
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [previewTotalRows, setPreviewTotalRows] = useState(0);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  // Explicit delete guard state
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const yearsAvailable = Array.from(new Set(reports.map((r) => r.year))).sort((a, b) => b - a);
  const visibleReports =
    selectedYearFilter === 'ALL'
      ? reports
      : reports.filter((r) => String(r.year) === selectedYearFilter);

  const groupedByYear = new Map<number, StoredMonthlyReportMetadata[]>();
  for (const r of visibleReports) {
    const list = groupedByYear.get(r.year) ?? [];
    list.push(r);
    groupedByYear.set(r.year, list);
  }
  const orderedYears = Array.from(groupedByYear.keys()).sort((a, b) => b - a);

  const loadPreviewPage = async (periodKey: string, page: number) => {
    setIsLoadingPreview(true);
    try {
      const res = await getStoredPreviewRowsPage(periodKey, page, PREVIEW_PAGE_SIZE);
      setPreviewHeaders(res.headers);
      setPreviewRows(res.rows);
      setPreviewTotalRows(res.totalRows);
      setPreviewPage(page);
    } catch (err) {
      setActionNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cargar la vista previa.',
      });
    } finally {
      setIsLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (!previewTarget) return;
    loadPreviewPage(previewTarget.periodKey, 1);
  }, [previewTarget?.periodKey]);

  const handleDownload = async (
    periodKey: string,
    version: number,
    kind: 'combined' | 'vertical' | 'horizontal'
  ) => {
    const actionKey = `${periodKey}_v${version}_${kind}`;
    setBusyAction(actionKey);
    setActionNotice(null);
    try {
      const res = await downloadStoredMonthlyReport(periodKey, version, kind);
      setActionNotice({
        type: 'success',
        text: `Descarga iniciada: ${res.downloadedFiles.join(', ')} (${res.totalRows.toLocaleString(
          'es-PE'
        )} filas).`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo descargar el reporte almacenado.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const toggleHistory = async (periodKey: string) => {
    if (expandedHistoryKey === periodKey) {
      setExpandedHistoryKey(null);
      return;
    }
    setExpandedHistoryKey(periodKey);
    if (!versionsByPeriod[periodKey]) {
      const list = await getStoredReportVersions(periodKey);
      setVersionsByPeriod((prev) => ({ ...prev, [periodKey]: list }));
    }
  };

  const handleConfirmDelete = async (periodKey: string) => {
    setBusyAction(`delete_${periodKey}`);
    try {
      await deleteStoredPeriodExplicitly(periodKey);
      setConfirmDeleteKey(null);
      await onRefreshReports();
      setActionNotice({
        type: 'success',
        text: `El período ${periodKey} fue eliminado manualmente del almacenamiento local.`,
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo eliminar el archivo almacenado.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const totalPreviewPages = Math.max(1, Math.ceil(previewTotalRows / PREVIEW_PAGE_SIZE));

  return (
    <section className="his-card p-5 space-y-5" aria-labelledby="section-stored-archives-title">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-[var(--gris-300)]">
        <div>
          <h2
            id="section-stored-archives-title"
            className="text-base font-bold text-[var(--azul-900)] flex items-center gap-2"
          >
            <Archive className="w-5 h-5 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
            ARCHIVOS GENERADOS Y ALMACENADOS
          </h2>
          <p className="text-xs text-[var(--gris-600)] mt-0.5">
            Repositorio persistente local organizado por año y mes. Los reportes permanecen disponibles aunque cierres o recargues la página y nunca se sobrescriben automáticamente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <label
              htmlFor="stored-year-filter"
              className="text-xs font-medium text-[var(--gris-600)] whitespace-nowrap"
            >
              Filtrar año:
            </label>
            <select
              id="stored-year-filter"
              value={selectedYearFilter}
              onChange={(e) => setSelectedYearFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[var(--gris-300)] rounded-[var(--radio)] text-[var(--gris-900)]"
            >
              <option value="ALL">Todos los años ({reports.length})</option>
              {yearsAvailable.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => onRefreshReports()}
            className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Actualizar
          </button>
        </div>
      </div>

      {actionNotice && (
        <div
          role="status"
          className={`p-3 rounded-[var(--radio)] border text-xs font-medium ${
            actionNotice.type === 'success'
              ? 'bg-[var(--verde-100)] border-[var(--verde-600)]/30 text-[var(--verde-600)]'
              : 'bg-[var(--rojo-100)] border-[var(--rojo-600)]/30 text-[var(--rojo-600)]'
          }`}
        >
          {actionNotice.text}
        </div>
      )}

      {isLoading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--gris-600)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
          Cargando repositorio de archivos almacenados...
        </div>
      ) : visibleReports.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-[var(--gris-300)] rounded-[var(--radio)] bg-[var(--gris-100)]/40">
          <Archive className="w-8 h-8 text-[var(--gris-600)] mx-auto opacity-60" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--gris-900)]">
            Aún no hay reportes mensuales generados y almacenados.
          </p>
          <p className="text-xs text-[var(--gris-600)] max-w-lg mx-auto">
            Procesa uno o más meses desde el Consolidador Mensual HIS. Al finalizar cada mes se guardarán automáticamente el Reporte Vertical, el Reporte Horizontal, el Consolidado en 2 hojas y su índice de consultas.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {orderedYears.map((year) => {
            const yearList = (groupedByYear.get(year) ?? []).sort((a, b) => a.month - b.month);
            return (
              <div key={year} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-[var(--gris-300)] pb-1.5">
                  <h3 className="text-sm font-bold text-[var(--azul-900)] font-mono tabular-nums">
                    AÑO {year}
                  </h3>
                  <span className="text-xs text-[var(--gris-600)] font-mono tabular-nums">
                    {yearList.length} {yearList.length === 1 ? 'mes almacenado' : 'meses almacenados'}
                  </span>
                </div>

                <div className="divide-y divide-[var(--gris-300)] border border-[var(--gris-300)] rounded-[var(--radio)] overflow-hidden bg-white">
                  {yearList.map((rep) => {
                    const isHistoryOpen = expandedHistoryKey === rep.periodKey;
                    const versions = versionsByPeriod[rep.periodKey] ?? [];
                    const combinedPartsCount = rep.combinedParts.length;

                    return (
                      <div key={rep.periodKey} className="p-4 space-y-3">
                        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="text-sm font-bold text-[var(--azul-900)] font-mono tabular-nums">
                                {String(rep.month).padStart(2, '0')} · {rep.monthName} {rep.year}
                              </span>
                              <span className="text-xs font-mono tabular-nums font-semibold text-[var(--azul-700)]">
                                Versión v{rep.version}
                              </span>
                              <span className="text-xs text-[var(--gris-600)] font-mono tabular-nums">
                                Generado: {formatDateTimeDisplay(rep.generatedAt)}
                              </span>
                              {rep.replacedAt && (
                                <span className="text-xs text-[var(--ambar-600)] font-mono tabular-nums font-medium">
                                  Reemplazado: {formatDateTimeDisplay(rep.replacedAt)}
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-[var(--gris-600)] flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums">
                              <span>Origen: {rep.sourceFileName}</span>
                              <span>·</span>
                              <span>
                                Vertical: {rep.verticalRowCount.toLocaleString('es-PE')} reg. (
                                {rep.verticalExcelTotalRows.toLocaleString('es-PE')} filas Excel
                                {rep.verticalParts.length > 1
                                  ? ` / ${rep.verticalParts.length} partes`
                                  : ''}
                                )
                              </span>
                              <span>·</span>
                              <span>
                                Horizontal: {rep.horizontalRowCount.toLocaleString('es-PE')} citas (
                                {rep.horizontalParts.length > 1
                                  ? `${rep.horizontalParts.length} partes`
                                  : '1 archivo'}
                                )
                              </span>
                              <span>·</span>
                              <span>Obs.: {rep.observedCount.toLocaleString('es-PE')}</span>
                              <span>·</span>
                              <span>Err.: {rep.errorCount.toLocaleString('es-PE')}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewTarget(rep)}
                              className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
                              Visualizar
                            </button>

                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleDownload(rep.periodKey, rep.version, 'combined')}
                              className="his-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                              title="Descargar libro Excel con Hoja 1 (REPORTE PLANO VERTICAL) y Hoja 2 (REPORTE PLANO HORIZONTAL)"
                            >
                              {busyAction === `${rep.periodKey}_v${rep.version}_combined` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              2 Hojas ({formatBytesToKBOrMB(rep.combinedTotalBytes)}
                              {combinedPartsCount > 1 ? ` · ${combinedPartsCount}p` : ''})
                            </button>

                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleDownload(rep.periodKey, rep.version, 'vertical')}
                              className="his-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                              title={`Descargar ${rep.verticalFileName}`}
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              Vertical ({formatBytesToKBOrMB(rep.verticalTotalBytes)})
                            </button>

                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleDownload(rep.periodKey, rep.version, 'horizontal')}
                              className="his-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                              title={`Descargar ${rep.horizontalFileName}`}
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
                              Horizontal ({formatBytesToKBOrMB(rep.horizontalTotalBytes)})
                            </button>

                            <button
                              type="button"
                              onClick={() => onConsultPeriod(rep.year, rep.month)}
                              className="his-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                            >
                              <Search className="w-3.5 h-3.5 text-[var(--verde-600)]" aria-hidden="true" />
                              Consultar
                            </button>

                            <button
                              type="button"
                              onClick={() => onRequestReplaceMonth(rep.year, rep.month)}
                              className="his-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                              title="Cargar un nuevo nominal para reemplazar este mes tras confirmación"
                            >
                              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                              Reemplazar
                            </button>

                            {rep.previousVersionsCount > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleHistory(rep.periodKey)}
                                className="his-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                              >
                                <History className="w-3.5 h-3.5" aria-hidden="true" />
                                Versiones ({rep.previousVersionsCount})
                                {isHistoryOpen ? (
                                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteKey((prev) =>
                                  prev === rep.periodKey ? null : rep.periodKey
                                )
                              }
                              className="p-1.5 text-[var(--gris-600)] hover:text-[var(--rojo-600)] hover:bg-[var(--rojo-100)] rounded transition-colors cursor-pointer"
                              title={`Eliminar ${rep.monthName} ${rep.year} del almacenamiento local`}
                              aria-label={`Eliminar ${rep.monthName} ${rep.year}`}
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {confirmDeleteKey === rep.periodKey && (
                          <div className="p-3 rounded-[var(--radio)] bg-[var(--rojo-100)] border border-[var(--rojo-600)]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-[var(--rojo-600)]">
                              ¿Confirmas eliminar permanentemente el reporte almacenado de{' '}
                              <strong>
                                {rep.monthName} {rep.year}
                              </strong>
                              ? Esta acción es manual y no se puede deshacer.
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="his-btn-secondary px-3 py-1 text-xs font-medium cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => handleConfirmDelete(rep.periodKey)}
                                className="px-3 py-1 rounded-[var(--radio)] bg-[var(--rojo-600)] text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirmar eliminación
                              </button>
                            </div>
                          </div>
                        )}

                        {isHistoryOpen && (
                          <div className="p-3 rounded-[var(--radio)] bg-[var(--gris-100)] border border-[var(--gris-300)] space-y-2 text-xs">
                            <div className="font-semibold text-[var(--gris-900)]">
                              Historial de versiones anteriores conservadas
                            </div>
                            {versions.length === 0 ? (
                              <div className="text-[var(--gris-600)]">
                                Cargando historial de versiones...
                              </div>
                            ) : (
                              <div className="divide-y divide-[var(--gris-300)] bg-white border border-[var(--gris-300)] rounded">
                                {versions.map((ver) => (
                                  <div
                                    key={ver.versionId}
                                    className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div className="font-mono tabular-nums text-[11px] text-[var(--gris-900)] space-x-2">
                                      <strong>v{ver.version}</strong>
                                      <span>·</span>
                                      <span>Generado: {formatDateTimeDisplay(ver.generatedAt)}</span>
                                      <span>·</span>
                                      <span>Reemplazado: {formatDateTimeDisplay(ver.archivedAt)}</span>
                                      <span>·</span>
                                      <span>Fuente: {ver.sourceFileName}</span>
                                      <span>·</span>
                                      <span>
                                        {ver.verticalRowCount.toLocaleString('es-PE')} reg.
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={busyAction !== null}
                                      onClick={() =>
                                        handleDownload(rep.periodKey, ver.version, 'combined')
                                      }
                                      className="his-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                                    >
                                      <Download className="w-3 h-3" aria-hidden="true" />
                                      Descargar v{ver.version}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Paginated preview modal */}
      {previewTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-modal-title"
        >
          <div className="his-card w-full max-w-6xl max-h-[88vh] bg-white flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 his-header-gradient flex items-center justify-between gap-3">
              <div>
                <h3 id="preview-modal-title" className="text-sm font-bold text-white">
                  Vista previa · {previewTarget.monthName} {previewTarget.year} (v
                  {previewTarget.version})
                </h3>
                <p className="text-[11px] text-sky-100/90 font-mono tabular-nums">
                  {previewTotalRows.toLocaleString('es-PE')} registros consolidados ·{' '}
                  {previewHeaders.length} columnas (A..CQ)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="p-1.5 text-white/80 hover:text-white rounded cursor-pointer"
                aria-label="Cerrar vista previa"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {isLoadingPreview ? (
                <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--gris-600)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
                  Cargando página {previewPage}...
                </div>
              ) : previewRows.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--gris-600)]">
                  No hay registros consolidados en este reporte.
                </div>
              ) : (
                <table className="his-table text-[11px]">
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap">#</th>
                      {previewHeaders.map((h) => (
                        <th key={h} className="whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="font-mono tabular-nums text-[var(--gris-600)]">
                          {((previewPage - 1) * PREVIEW_PAGE_SIZE + idx + 1).toLocaleString('es-PE')}
                        </td>
                        {previewHeaders.map((_, cIdx) => (
                          <td key={cIdx} className="whitespace-nowrap max-w-[240px] truncate">
                            {row[cIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[var(--gris-300)] bg-[var(--gris-100)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="font-mono tabular-nums text-[var(--gris-600)]">
                Página {previewPage.toLocaleString('es-PE')} de{' '}
                {totalPreviewPages.toLocaleString('es-PE')} ({previewTotalRows.toLocaleString('es-PE')}{' '}
                registros)
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={previewPage <= 1 || isLoadingPreview}
                  onClick={() => loadPreviewPage(previewTarget.periodKey, previewPage - 1)}
                  className="his-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={previewPage >= totalPreviewPages || isLoadingPreview}
                  onClick={() => loadPreviewPage(previewTarget.periodKey, previewPage + 1)}
                  className="his-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  Siguiente
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  className="his-btn-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

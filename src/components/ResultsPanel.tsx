import { useState } from 'react';
import {
  Download,
  FileCheck2,
  AlertTriangle,
  AlertCircle,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  Archive,
} from 'lucide-react';
import type { ConsolidatedResult, StoredMonthlyReportMetadata } from '../types/his.types';
import {
  downloadStoredMonthlyReport,
  exportConsolidatedCsv,
  exportConsolidatedGeneral,
  exportErrorRecords,
  exportObservedRecords,
  exportPlanoHorizontal,
  exportValidationReport,
  type ExportOutcome,
} from '../services/exportService';
import { formatBytesToKBOrMB } from '../services/hisParser';

interface ResultsPanelProps {
  result: ConsolidatedResult | null;
  storedReports?: StoredMonthlyReportMetadata[];
  onOpenStoredArchives?: () => void;
}

type ExportButtonKey =
  | 'consolidated'
  | 'horizontal'
  | 'consolidated_csv'
  | 'observed'
  | 'errors'
  | 'report'
  | `month_${string}`;

export function ResultsPanel({
  result,
  storedReports = [],
  onOpenStoredArchives,
}: ResultsPanelProps) {
  const [downloadingKey, setDownloadingKey] = useState<ExportButtonKey | null>(null);
  const [exportPercent, setExportPercent] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!result) {
    return (
      <section className="his-card p-5" aria-labelledby="section-results-title">
        <div className="pb-3 border-b border-[var(--gris-300)]">
          <h2 id="section-results-title" className="text-base font-bold text-[var(--azul-900)]">
            5. Resultados y Reportes Excel Mensuales
          </h2>
          <p className="text-xs text-[var(--gris-600)]">
            Al finalizar la consolidación mes a mes se mostrarán los totales reales, la verificación del límite de filas de Excel (1,048,576) y los botones de descarga.
          </p>
        </div>
        <div className="py-6 text-center text-xs text-[var(--gris-600)]">
          Ejecuta el procesamiento en la Sección 4 para generar los reportes mensuales y guardarlos en el almacenamiento persistente.
        </div>
      </section>
    );
  }

  const { summary } = result;
  const formattedGeneratedAt = new Date(summary.generatedAt).toLocaleString('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const storedMap = new Map(storedReports.map((r) => [r.periodKey, r]));

  const runExport = async (key: ExportButtonKey, task: () => Promise<ExportOutcome>) => {
    setDownloadingKey(key);
    setExportPercent(
      key === 'consolidated' || key === 'horizontal' || key === 'observed' || key === 'errors'
        ? 0
        : null
    );
    setNotice(null);
    try {
      const outcome = await task();
      setNotice({
        type: 'success',
        text: `Descarga iniciada: ${outcome.filename} (${outcome.rowCount.toLocaleString(
          'es-PE'
        )} registros, formato ${outcome.format.toUpperCase()}).`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Ocurrió un error al generar el archivo descargable.';
      setNotice({ type: 'error', text: message });
    } finally {
      setDownloadingKey(null);
      setExportPercent(null);
    }
  };

  const runMonthlyStoredDownload = async (
    periodKey: string,
    kind: 'combined' | 'vertical' | 'horizontal'
  ) => {
    const key: ExportButtonKey = `month_${periodKey}_${kind}`;
    setDownloadingKey(key);
    setExportPercent(null);
    setNotice(null);
    try {
      const version = storedMap.get(periodKey)?.version ?? 1;
      const res = await downloadStoredMonthlyReport(periodKey, version, kind);
      setNotice({
        type: 'success',
        text: `Descarga iniciada: ${res.downloadedFiles.join(', ')} (${res.totalRows.toLocaleString(
          'es-PE'
        )} filas de datos).`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo descargar el reporte almacenado.';
      setNotice({ type: 'error', text: message });
    } finally {
      setDownloadingKey(null);
    }
  };

  const monthlyList = summary.monthlySummaries ?? [];

  return (
    <section className="his-card p-5 space-y-5" aria-labelledby="section-results-title">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[var(--gris-300)]">
        <div>
          <h2 id="section-results-title" className="text-base font-bold text-[var(--azul-900)]">
            5. Resultados de la Consolidación
          </h2>
          <p className="text-xs text-[var(--gris-600)]">
            Generado el{' '}
            <span className="font-mono tabular-nums font-medium text-[var(--gris-900)]">
              {formattedGeneratedAt}
            </span>
            {' · '}
            Tiempo de proceso:{' '}
            <span className="font-mono tabular-nums">
              {summary.durationMs.toLocaleString('es-PE')} ms
            </span>
            {' · '}
            Estructura Vertical:{' '}
            <span className="font-mono tabular-nums">
              {summary.consolidatedHeaders.length} columnas (A..CQ)
            </span>
            {summary.totalHorizontal !== undefined && summary.totalHorizontal > 0 && (
              <>
                {' · '}
                Plano Horizontal:{' '}
                <span className="font-mono tabular-nums font-semibold text-[var(--gris-900)]">
                  {summary.totalHorizontal.toLocaleString('es-PE')}
                </span>{' '}
                <span className="text-[var(--gris-600)]">citas</span>
              </>
            )}
          </p>
        </div>

        {onOpenStoredArchives && (
          <button
            type="button"
            onClick={onOpenStoredArchives}
            className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
            Ver en Archivos Almacenados
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-[var(--radio)] bg-[var(--gris-100)] border border-[var(--gris-300)]">
          <div className="text-xs text-[var(--gris-600)]">Meses / archivos procesados</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[var(--azul-900)] mt-1">
            {summary.totalFilesProcessed.toLocaleString('es-PE')}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--radio)] bg-[var(--gris-100)] border border-[var(--gris-300)]">
          <div className="text-xs text-[var(--gris-600)]">Registros en origen</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[var(--gris-900)] mt-1">
            {summary.totalRecordsFound.toLocaleString('es-PE')}
          </div>
          {summary.rawLinesRead !== undefined && summary.rawLinesRead > 0 && (
            <div className="text-[11px] text-[var(--gris-600)] mt-0.5 font-mono tabular-nums">
              {summary.rawLinesRead.toLocaleString('es-PE')} líneas leídas
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-[var(--radio)] bg-[var(--verde-100)] border border-[var(--verde-600)]/25">
          <div className="text-xs font-medium text-[var(--verde-600)]">Registros consolidados</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[var(--verde-600)] mt-1">
            {summary.totalConsolidated.toLocaleString('es-PE')}
          </div>
          {summary.codPrimarioDuplicatesRemoved !== undefined &&
            summary.codPrimarioDuplicatesRemoved > 0 && (
              <div className="text-[11px] text-[var(--verde-600)]/90 mt-0.5 font-mono tabular-nums">
                {summary.codPrimarioDuplicatesRemoved.toLocaleString('es-PE')} Cod_primario depurados
              </div>
            )}
        </div>

        <div className="p-3.5 rounded-[var(--radio)] bg-[var(--ambar-100)] border border-[var(--ambar-600)]/25">
          <div className="text-xs font-medium text-[var(--ambar-600)]">Registros observados</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[var(--ambar-600)] mt-1">
            {summary.totalObserved.toLocaleString('es-PE')}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--radio)] bg-[var(--rojo-100)] border border-[var(--rojo-600)]/25">
          <div className="text-xs font-medium text-[var(--rojo-600)]">Total de errores</div>
          <div className="font-mono tabular-nums text-xl font-bold text-[var(--rojo-600)] mt-1">
            {summary.totalErrors.toLocaleString('es-PE')}
          </div>
        </div>
      </div>

      {/* Reportes Excel generados mes a mes (Hoja 1 Vertical + Hoja 2 Horizontal) */}
      {monthlyList.length > 0 && (
        <div className="pt-2 border-t border-[var(--gris-300)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--azul-900)]">
                Reportes Excel Mensuales Generados (guardados en Almacenamiento Persistente)
              </h3>
              <p className="text-[11px] text-[var(--gris-600)]">
                Cada reporte mensual consolidado contiene 2 hojas: <strong>REPORTE PLANO VERTICAL</strong> y <strong>REPORTE PLANO HORIZONTAL</strong>, respetando el límite de 1,048,576 filas por hoja.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {monthlyList.map((ms) => {
              const vExcelTotal = ms.totalConsolidated + 1;
              const hExcelTotal = ms.totalHorizontal + 1;
              const vPartsCount = ms.verticalParts.length;
              const hPartsCount = ms.horizontalParts.length;
              const cPartsCount = ms.combinedParts.length;
              const combinedBytes = ms.combinedParts.reduce((a, p) => a + p.sizeBytes, 0);

              return (
                <div
                  key={ms.periodKey}
                  className="p-3.5 rounded-[var(--radio)] border border-[var(--gris-300)] bg-[var(--gris-100)]/45 space-y-2.5"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="text-sm font-bold text-[var(--azul-900)]">
                          {ms.monthName} {ms.year}
                        </span>
                        <span className="text-xs font-mono text-[var(--gris-600)]">
                          ({ms.sourceFileName})
                        </span>
                        {ms.exceededExcelLimit && (
                          <span className="text-xs font-semibold text-[var(--ambar-600)]">
                            · Dividido automáticamente por superar 1,048,576 filas de Excel
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-[var(--gris-600)] font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>Origen: {ms.totalRecordsFound.toLocaleString('es-PE')}</span>
                        <span>
                          Vertical: {ms.totalConsolidated.toLocaleString('es-PE')} reg. (
                          {vExcelTotal.toLocaleString('es-PE')} filas Excel
                          {vPartsCount > 1 ? ` · ${vPartsCount} partes` : ''})
                        </span>
                        <span>
                          Horizontal: {ms.totalHorizontal.toLocaleString('es-PE')} citas (
                          {hExcelTotal.toLocaleString('es-PE')} filas Excel
                          {hPartsCount > 1 ? ` · ${hPartsCount} partes` : ''})
                        </span>
                        <span>Observados: {ms.totalObserved.toLocaleString('es-PE')}</span>
                        <span>Errores: {ms.totalErrors.toLocaleString('es-PE')}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={downloadingKey !== null}
                        onClick={() => runMonthlyStoredDownload(ms.periodKey, 'combined')}
                        className="his-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        title={`Incluye Hoja 1 (REPORTE PLANO VERTICAL) y Hoja 2 (REPORTE PLANO HORIZONTAL)${
                          cPartsCount > 1 ? ` en ${cPartsCount} partes` : ''
                        }`}
                      >
                        {downloadingKey === `month_${ms.periodKey}_combined` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        Consolidado 2 Hojas ({formatBytesToKBOrMB(combinedBytes)})
                        {cPartsCount > 1 ? ` · ${cPartsCount} partes` : ''}
                      </button>

                      <button
                        type="button"
                        disabled={downloadingKey !== null}
                        onClick={() => runMonthlyStoredDownload(ms.periodKey, 'vertical')}
                        className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {downloadingKey === `month_${ms.periodKey}_vertical` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {ms.verticalFileName}
                      </button>

                      <button
                        type="button"
                        disabled={downloadingKey !== null}
                        onClick={() => runMonthlyStoredDownload(ms.periodKey, 'horizontal')}
                        className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {downloadingKey === `month_${ms.periodKey}_horizontal` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--azul-700)]" aria-hidden="true" />
                        )}
                        {ms.horizontalFileName}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {summary.emptyCatalogColumns && summary.emptyCatalogColumns.length > 0 && (
        <div className="p-3.5 rounded-[var(--radio)] bg-[var(--ambar-100)] border border-[var(--ambar-600)]/30 text-xs space-y-1.5">
          <div className="font-bold text-[var(--gris-900)] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-[var(--ambar-600)] shrink-0" aria-hidden="true" />
            Columnas descriptivas sin catálogo externo cargado (quedan en blanco hasta cargar su tabla de referencia en Sección 2):
          </div>
          <ul className="list-disc pl-5 space-y-1 text-[11px] text-[var(--gris-900)]">
            {summary.emptyCatalogColumns.map((g) => (
              <li key={g.group}>
                <strong>{g.group}:</strong>{' '}
                <span className="font-mono">{g.columns.join(', ')}</span> ({g.emptyRows.toLocaleString('es-PE')} filas). {g.hint}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="pt-2 border-t border-[var(--gris-300)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="text-xs font-bold text-[var(--gris-900)]">
            {monthlyList.length > 1
              ? 'Reportes de auditoría y descarga rápida del último mes procesado'
              : 'Archivos descargables (formato Excel .xlsx y auditoría)'}
          </h3>

          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => runExport('consolidated_csv', () => exportConsolidatedCsv(result))}
            className="text-xs font-medium text-[var(--azul-700)] hover:underline cursor-pointer self-start sm:self-auto disabled:opacity-50"
          >
            {downloadingKey === 'consolidated_csv'
              ? 'Generando CSV...'
              : 'Descargar Consolidado Vertical también en CSV (UTF-8)'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {monthlyList.length === 0 && (
            <>
              <button
                type="button"
                disabled={downloadingKey !== null}
                onClick={() =>
                  runExport('consolidated', () =>
                    exportConsolidatedGeneral(result, setExportPercent)
                  )
                }
                className="his-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold cursor-pointer"
              >
                {downloadingKey === 'consolidated' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    Generando Excel... {exportPercent !== null ? `${exportPercent}%` : ''}
                  </>
                ) : (
                  <>
                    <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    1. Consolidado / Plano Vertical (.xlsx)
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={downloadingKey !== null}
                onClick={() =>
                  runExport('horizontal', () => exportPlanoHorizontal(result, setExportPercent))
                }
                className="his-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold cursor-pointer"
              >
                {downloadingKey === 'horizontal' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                    Generando Horizontal... {exportPercent !== null ? `${exportPercent}%` : ''}
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                    2. Plano Horizontal (.xlsx)
                  </>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() =>
              runExport('observed', () => exportObservedRecords(result, setExportPercent))
            }
            className="his-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold cursor-pointer"
          >
            {downloadingKey === 'observed' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                Generando... {exportPercent !== null ? `${exportPercent}%` : ''}
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-[var(--ambar-600)] shrink-0" aria-hidden="true" />
                Registros observados (.xlsx)
              </>
            )}
          </button>

          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => runExport('errors', () => exportErrorRecords(result, setExportPercent))}
            className="his-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold cursor-pointer"
          >
            {downloadingKey === 'errors' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                Generando... {exportPercent !== null ? `${exportPercent}%` : ''}
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4 text-[var(--rojo-600)] shrink-0" aria-hidden="true" />
                Archivo de errores (.xlsx)
              </>
            )}
          </button>

          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => runExport('report', () => exportValidationReport(result))}
            className="his-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold cursor-pointer"
          >
            {downloadingKey === 'report' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                Generando...
              </>
            ) : (
              <>
                <FileSpreadsheet className="w-4 h-4 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
                Reporte de validación (.xlsx)
              </>
            )}
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className={`p-3 rounded-[var(--radio)] border text-xs flex items-center gap-2 font-medium ${
              notice.type === 'success'
                ? 'bg-[var(--verde-100)] border-[var(--verde-600)]/25 text-[var(--verde-600)]'
                : 'bg-[var(--rojo-100)] border-[var(--rojo-600)]/30 text-[var(--rojo-600)]'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <p className="text-[11px] text-[var(--gris-600)] flex items-center gap-1.5">
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Los reportes se almacenan localmente en tu navegador (IndexedDB) para consultarlos y descargarlos sin volver a cargar archivos.
        </p>
      </div>
    </section>
  );
}

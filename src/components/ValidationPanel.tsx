import { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Play,
  Eye,
  X,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';
import type {
  ColumnMappingConfig,
  ValidationResultItem,
  ValidationSeverity,
} from '../types/his.types';
import { countValidationSeverities } from '../services/validationService';

interface ValidationPanelProps {
  results: ValidationResultItem[];
  isValidating: boolean;
  hasAnyInputs: boolean;
  availableHisHeaders: string[];
  mapping: ColumnMappingConfig;
  onUpdateMapping: (next: ColumnMappingConfig) => void;
  onRunValidation: () => void;
}

function renderSeverityTag(severity: ValidationSeverity) {
  if (severity === 'VERDE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--verde-600)] whitespace-nowrap">
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        VERDE · Correcto
      </span>
    );
  }
  if (severity === 'AMBAR') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ambar-600)] whitespace-nowrap">
        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
        ÁMBAR · Revisar
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--rojo-600)] whitespace-nowrap">
      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      ROJO · Crítico
    </span>
  );
}

export function ValidationPanel({
  results,
  isValidating,
  hasAnyInputs,
  availableHisHeaders,
  mapping,
  onUpdateMapping,
  onRunValidation,
}: ValidationPanelProps) {
  const [selectedRule, setSelectedRule] = useState<ValidationResultItem | null>(null);
  const [showMapping, setShowMapping] = useState(false);

  const counts = countValidationSeverities(results);

  return (
    <section className="his-card p-5 space-y-4" aria-labelledby="section-validation-title">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--gris-300)]">
        <div>
          <h2 id="section-validation-title" className="text-base font-bold text-[var(--azul-900)]">
            3. Validación de Archivos
          </h2>
          <p className="text-xs text-[var(--gris-600)]">
            Verificación estructural, integridad de maestros, duplicados, campos vacíos y cruce de identificadores sin alterar registros originales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {availableHisHeaders.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMapping((prev) => !prev)}
              className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              {showMapping ? 'Ocultar mapeo' : 'Verificar columnas'}
            </button>
          )}

          <button
            type="button"
            disabled={isValidating || !hasAnyInputs}
            onClick={onRunValidation}
            className="his-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isValidating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Validando...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Ejecutar validación
              </>
            )}
          </button>
        </div>
      </div>

      {showMapping && availableHisHeaders.length > 0 && (
        <div className="p-4 bg-[var(--gris-100)] border border-[var(--gris-300)] rounded-[var(--radio)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--azul-900)]">
                Mapeo de columnas detectado en archivos HIS
              </h3>
              <p className="text-[11px] text-[var(--gris-600)]">
                Confirma qué columnas de tus archivos planos HIS corresponden a cada clave de cruce con los Maestros.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--gris-900)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={mapping.enrichWithMasterColumns}
                  onChange={(e) =>
                    onUpdateMapping({
                      ...mapping,
                      enrichWithMasterColumns: e.target.checked,
                    })
                  }
                  className="rounded border-[var(--gris-300)]"
                />
                Generar estructura oficial consolidada (95 columnas con Maestros y edades)
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-[var(--gris-900)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={mapping.deduplicateByCodPrimario}
                  onChange={(e) =>
                    onUpdateMapping({
                      ...mapping,
                      deduplicateByCodPrimario: e.target.checked,
                    })
                  }
                  className="rounded border-[var(--gris-300)]"
                />
                Depurar duplicados por Cod_primario (Scripts 004 / 007)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="block font-medium text-[var(--gris-600)]">Columna Paciente (HIS)</span>
              <select
                value={mapping.hisPatientColumn}
                onChange={(e) =>
                  onUpdateMapping({ ...mapping, hisPatientColumn: e.target.value })
                }
                className="w-full px-2.5 py-1.5 bg-white border border-[var(--gris-300)] rounded text-[var(--gris-900)]"
              >
                <option value="">-- No cruzar Paciente --</option>
                {availableHisHeaders.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="block font-medium text-[var(--gris-600)]">Columna Personal (HIS)</span>
              <select
                value={mapping.hisPersonnelColumn}
                onChange={(e) =>
                  onUpdateMapping({ ...mapping, hisPersonnelColumn: e.target.value })
                }
                className="w-full px-2.5 py-1.5 bg-white border border-[var(--gris-300)] rounded text-[var(--gris-900)]"
              >
                <option value="">-- No cruzar Personal --</option>
                {availableHisHeaders.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="block font-medium text-[var(--gris-600)]">Columna Registrador (HIS)</span>
              <select
                value={mapping.hisRegistrarColumn}
                onChange={(e) =>
                  onUpdateMapping({ ...mapping, hisRegistrarColumn: e.target.value })
                }
                className="w-full px-2.5 py-1.5 bg-white border border-[var(--gris-300)] rounded text-[var(--gris-900)]"
              >
                <option value="">-- No cruzar Registrador --</option>
                {availableHisHeaders.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="block font-medium text-[var(--gris-600)]">Columna Fecha Atención (HIS)</span>
              <select
                value={mapping.hisDateColumn}
                onChange={(e) =>
                  onUpdateMapping({ ...mapping, hisDateColumn: e.target.value })
                }
                className="w-full px-2.5 py-1.5 bg-white border border-[var(--gris-300)] rounded text-[var(--gris-900)]"
              >
                <option value="">-- Sin columna de fecha --</option>
                {availableHisHeaders.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {results.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--verde-600)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">{counts.verde}</span> Correctas (VERDE)
            </span>
            <span className="text-[var(--gris-300)]" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ambar-600)]">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">{counts.ambar}</span> Advertencias (ÁMBAR)
            </span>
            <span className="text-[var(--gris-300)]" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--rojo-600)]">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">{counts.rojo}</span> Errores críticos (ROJO)
            </span>
          </div>

          <div className="overflow-x-auto border border-[var(--gris-300)] rounded-[var(--radio)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--gris-100)] border-b border-[var(--gris-300)] text-[var(--gris-600)] font-semibold">
                  <th className="py-2.5 px-3">Clasificación</th>
                  <th className="py-2.5 px-3">Categoría</th>
                  <th className="py-2.5 px-3">Archivo / Objetivo</th>
                  <th className="py-2.5 px-3">Validación</th>
                  <th className="py-2.5 px-3 text-right">Afectados</th>
                  <th className="py-2.5 px-3 text-right">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gris-300)] bg-white">
                {results.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--gris-100)]/60">
                    <td className="py-2.5 px-3">{renderSeverityTag(item.severity)}</td>
                    <td className="py-2.5 px-3 text-[var(--gris-600)] whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[var(--gris-900)]">
                      {item.targetFile}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[var(--gris-900)]">{item.ruleName}</div>
                      <div className="text-[var(--gris-600)] mt-0.5">{item.summary}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[var(--gris-900)]">
                      {item.affectedCount.toLocaleString('es-PE')}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {item.details.length > 0 || item.recommendation ? (
                        <button
                          type="button"
                          onClick={() => setSelectedRule(item)}
                          className="his-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Ver detalle
                        </button>
                      ) : (
                        <span className="text-[var(--gris-600)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="text-center py-5 text-xs text-[var(--gris-600)] border border-dashed border-[var(--gris-300)] rounded-[var(--radio)]">
          Cargue los archivos HIS y los 3 Maestros obligatorios para ejecutar la validación automática.
        </div>
      )}

      {selectedRule && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="validation-detail-title"
        >
          <div className="his-card w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden bg-white">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--gris-300)] bg-[var(--gris-100)]">
              <div>
                <h3 id="validation-detail-title" className="text-sm font-bold text-[var(--azul-900)]">
                  {selectedRule.ruleName} ({selectedRule.code})
                </h3>
                <div className="mt-0.5">{renderSeverityTag(selectedRule.severity)}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRule(null)}
                className="p-1.5 text-[var(--gris-600)] hover:text-[var(--gris-900)] rounded cursor-pointer"
                aria-label="Cerrar detalle de validación"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-[var(--gris-900)]">{selectedRule.summary}</p>
                {selectedRule.recommendation && (
                  <p className="text-[var(--gris-600)]">
                    <strong>Acción recomendada:</strong> {selectedRule.recommendation}
                  </p>
                )}
              </div>

              {selectedRule.details.length > 0 && (
                <div className="border border-[var(--gris-300)] rounded-[var(--radio)] overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[var(--gris-100)] border-b border-[var(--gris-300)] text-[var(--gris-600)]">
                        <th className="py-2 px-3">Archivo</th>
                        <th className="py-2 px-3 text-right">Fila</th>
                        <th className="py-2 px-3">Columna</th>
                        <th className="py-2 px-3">Observación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--gris-300)]">
                      {selectedRule.details.map((d, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-medium text-[var(--gris-900)]">{d.file}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--gris-600)]">
                            {d.rowNumber ?? '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[var(--gris-600)]">
                            {d.column || '—'}
                          </td>
                          <td className="py-2 px-3 text-[var(--gris-900)]">{d.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedRule.affectedCount > selectedRule.details.length && (
                <p className="text-[11px] text-[var(--gris-600)]">
                  Mostrando las primeras {selectedRule.details.length} incidencias de{' '}
                  {selectedRule.affectedCount.toLocaleString('es-PE')}. El listado completo se incluirá en los archivos descargables de Observados/Errores.
                </p>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[var(--gris-300)] flex justify-end bg-[var(--gris-100)]">
              <button
                type="button"
                onClick={() => setSelectedRule(null)}
                className="his-btn-primary px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

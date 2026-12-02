import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import type { StoredMonthlyReportMetadata } from '../types/his.types';
import { formatDateTimeDisplay } from '../services/hisParser';

interface ReplaceConfirmationModalProps {
  isOpen: boolean;
  conflicts: StoredMonthlyReportMetadata[];
  onCancel: () => void;
  onConfirmReplace: () => void;
}

export function ReplaceConfirmationModal({
  isOpen,
  conflicts,
  onCancel,
  onConfirmReplace,
}: ReplaceConfirmationModalProps) {
  if (!isOpen || conflicts.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="replace-confirm-title"
    >
      <div className="his-card w-full max-w-xl bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--gris-300)] bg-[var(--ambar-100)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[var(--ambar-600)]">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h3 id="replace-confirm-title" className="text-sm font-bold text-[var(--gris-900)]">
              YA EXISTE UN REPORTE PARA ESTE MES. ¿DESEA REEMPLAZARLO INTENCIONALMENTE?
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 text-[var(--gris-600)] hover:text-[var(--gris-900)] rounded cursor-pointer"
            aria-label="Cerrar advertencia"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-[var(--gris-900)]">
          <p className="leading-relaxed text-[var(--gris-600)]">
            Los archivos generados están protegidos contra sobrescritura automática. Se encontraron reportes almacenados para el mismo período que estás intentando procesar:
          </p>

          <div className="border border-[var(--gris-300)] rounded-[var(--radio)] divide-y divide-[var(--gris-300)] bg-[var(--gris-100)]/60">
            {conflicts.map((c) => (
              <div key={c.periodKey} className="p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--azul-900)]">
                    {c.monthName} {c.year}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-[var(--gris-600)]">
                    Versión actual: v{c.version} · Generado: {formatDateTimeDisplay(c.generatedAt)}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--gris-600)] font-mono tabular-nums">
                  Archivo fuente: {c.sourceFileName} · Vertical: {c.verticalRowCount.toLocaleString('es-PE')} reg. · Horizontal: {c.horizontalRowCount.toLocaleString('es-PE')} citas
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-[var(--radio)] bg-[var(--azul-100)]/60 border border-[var(--azul-500)]/30 text-[11px] text-[var(--azul-900)] leading-relaxed">
            Si eliges <strong>REEMPLAZAR</strong>, se registrará la fecha y hora exacta del reemplazo, se conservará el historial de la versión anterior y no se modificarán los reportes de otros meses.
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--gris-300)] bg-[var(--gris-100)] flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="his-btn-secondary px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            CANCELAR (Conservar existente)
          </button>
          <button
            type="button"
            onClick={onConfirmReplace}
            className="his-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            REEMPLAZAR INTENCIONALMENTE
          </button>
        </div>
      </div>
    </div>
  );
}

import { Trash2, FileSpreadsheet, AlertTriangle, CheckCircle2, Loader2, AlertCircle, Clock } from 'lucide-react';
import type { HisFileItem, HisFileStatus } from '../types/his.types';
import { formatBytesToKBOrMB } from '../services/hisParser';
import { FileDropzone } from './FileDropzone';

interface HisUploaderProps {
  files: HisFileItem[];
  disabled?: boolean;
  onAddFiles: (files: File[], source: 'local' | 'drive') => void;
  onRemoveFile: (id: string) => void;
  onClearAll: () => void;
  onUpdatePeriod: (id: string, period: string) => void;
  onOpenGoogleDrive: () => void;
}

function renderStatusCell(status: HisFileStatus) {
  switch (status) {
    case 'Listo':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--verde-600)]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Listo
        </span>
      );
    case 'Procesado':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--verde-600)]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Procesado
        </span>
      );
    case 'Cargando':
    case 'Procesando':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--azul-700)]">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          {status}
        </span>
      );
    case 'Error':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--rojo-600)]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Error
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gris-600)]">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Pendiente
        </span>
      );
  }
}

export function HisUploader({
  files,
  disabled = false,
  onAddFiles,
  onRemoveFile,
  onClearAll,
  onUpdatePeriod,
  onOpenGoogleDrive,
}: HisUploaderProps) {
  const totalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
  const uniquePeriods = Array.from(
    new Set(files.map((f) => f.period).filter((p) => p && p !== 'No identificado'))
  );
  const duplicateCount = files.filter((f) => f.isDuplicate).length;

  return (
    <section className="his-card p-5 space-y-4" aria-labelledby="section-his-title">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[var(--gris-300)]">
        <div>
          <h2 id="section-his-title" className="text-base font-bold text-[var(--azul-900)]">
            1. Archivos Planos HIS
          </h2>
          <p className="text-xs text-[var(--gris-600)]">
            Cargue uno o varios archivos mensuales (.csv, .txt, .xlsx, .xlsm, .xls) para acumular múltiples períodos en un solo consolidado.
          </p>
        </div>

        {files.length > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={onClearAll}
            className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--rojo-600)] hover:bg-[var(--rojo-100)] hover:border-[var(--rojo-600)] cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Vaciar lista
          </button>
        )}
      </div>

      <FileDropzone
        title="Arrastra y suelta aquí los archivos planos HIS de uno o varios meses"
        subtitle="Formatos admitidos: CSV, TXT (delimitado por coma, punto y coma, pipe o tab) y Excel (.xlsx / .xlsm / .xls)"
        multiple={true}
        disabled={disabled}
        onFilesSelected={(selected) => onAddFiles(selected, 'local')}
        onOpenGoogleDrive={onOpenGoogleDrive}
        driveLabel="Importar HIS desde Google Drive"
      />

      {files.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--gris-600)]">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Archivos cargados:{' '}
                <strong className="font-mono tabular-nums text-[var(--gris-900)]">
                  {files.length}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Tamaño acumulado:{' '}
                <strong className="font-mono tabular-nums text-[var(--gris-900)]">
                  {formatBytesToKBOrMB(totalBytes)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Períodos detectados:{' '}
                <strong className="font-mono tabular-nums text-[var(--gris-900)]">
                  {uniquePeriods.length}
                </strong>
              </span>
            </div>

            {duplicateCount > 0 && (
              <div className="inline-flex items-center gap-1.5 text-[var(--ambar-600)] font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {duplicateCount} archivo(s) con posible duplicidad detectada
              </div>
            )}
          </div>

          <div className="overflow-x-auto border border-[var(--gris-300)] rounded-[var(--radio)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--gris-100)] border-b border-[var(--gris-300)] text-[var(--gris-600)] font-semibold">
                  <th className="py-2.5 px-3">Archivo</th>
                  <th className="py-2.5 px-3 text-right">Tamaño</th>
                  <th className="py-2.5 px-3">Período</th>
                  <th className="py-2.5 px-3 text-right">Filas est.</th>
                  <th className="py-2.5 px-3">Origen</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gris-300)] bg-white">
                {files.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--gris-100)]/60">
                    <td className="py-2.5 px-3">
                      <div className="flex items-start gap-2">
                        <FileSpreadsheet
                          className="w-4 h-4 text-[var(--azul-700)] mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--gris-900)] break-all">
                            {item.name}
                          </div>
                          {item.isDuplicate && (
                            <div className="inline-flex items-center gap-1 text-[11px] text-[var(--ambar-600)] mt-0.5">
                              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {item.duplicateReason || 'Archivo duplicado'}
                            </div>
                          )}
                          {item.errorMessage && (
                            <div className="text-[11px] text-[var(--rojo-600)] mt-0.5">
                              {item.errorMessage}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--gris-900)] whitespace-nowrap">
                      {formatBytesToKBOrMB(item.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        aria-label={`Período para ${item.name}`}
                        value={item.period}
                        disabled={disabled}
                        onChange={(e) => onUpdatePeriod(item.id, e.target.value)}
                        className="w-full min-w-[140px] max-w-[200px] px-2 py-1 text-xs border border-[var(--gris-300)] rounded bg-white text-[var(--gris-900)] focus:border-[var(--azul-500)]"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--gris-600)] whitespace-nowrap">
                      {item.estimatedRows > 0 ? item.estimatedRows.toLocaleString('es-PE') : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--gris-600)] whitespace-nowrap">
                      {item.source === 'drive' ? 'Google Drive' : 'Local'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {renderStatusCell(item.status)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onRemoveFile(item.id)}
                        className="p-1.5 text-[var(--gris-600)] hover:text-[var(--rojo-600)] hover:bg-[var(--rojo-100)] rounded transition-colors cursor-pointer disabled:opacity-40"
                        title={`Eliminar ${item.name}`}
                        aria-label={`Eliminar ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="text-center py-4 text-xs text-[var(--gris-600)] border border-dashed border-[var(--gris-300)] rounded-[var(--radio)]">
          Aún no se han cargado archivos planos HIS. Seleccione archivos locales o impórtelos desde Google Drive.
        </div>
      )}
    </section>
  );
}

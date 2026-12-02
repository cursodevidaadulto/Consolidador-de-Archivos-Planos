import { useState } from 'react';
import {
  Play,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import type { ProcessingProgress } from '../types/his.types';
import { formatBytesToKBOrMB } from '../services/hisParser';

interface ProcessingPanelProps {
  hasHisFiles: boolean;
  allMastersReady: boolean;
  hasCriticalErrors: boolean;
  isValidationReady: boolean;
  isProcessing: boolean;
  progress: ProcessingProgress;
  onGenerateConsolidation: () => void;
}

export function ProcessingPanel({
  hasHisFiles,
  allMastersReady,
  hasCriticalErrors,
  isValidationReady,
  isProcessing,
  progress,
  onGenerateConsolidation,
}: ProcessingPanelProps) {
  const [showTechNotes, setShowTechNotes] = useState(false);

  const canConsolidate =
    hasHisFiles && allMastersReady && isValidationReady && !hasCriticalErrors && !isProcessing;

  const blockers: string[] = [];
  if (!hasHisFiles) blockers.push('Cargar al menos un archivo plano HIS (Sección 1).');
  if (!allMastersReady) blockers.push('Cargar los 3 archivos Maestros obligatorios (Sección 2).');
  if (!isValidationReady) blockers.push('Completar la validación de archivos (Sección 3).');
  if (hasCriticalErrors) blockers.push('Resolver los errores críticos (ROJO) detectados en la validación.');

  return (
    <section className="his-card p-5 space-y-4" aria-labelledby="section-process-title">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-[var(--gris-300)]">
        <div>
          <h2 id="section-process-title" className="text-base font-bold text-[var(--azul-900)]">
            4. Generar Consolidado
          </h2>
          <p className="text-xs text-[var(--gris-600)]">
            Procesamiento asíncrono en Web Worker con cruce relacional contra los 3 Maestros y conservación íntegra de datos originales.
          </p>
        </div>

        <button
          type="button"
          disabled={!canConsolidate}
          onClick={onGenerateConsolidation}
          className="his-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Procesando consolidado...
            </>
          ) : (
            <>
              <Play className="w-4 h-4" aria-hidden="true" />
              GENERAR CONSOLIDADO HIS
            </>
          )}
        </button>
      </div>

      {blockers.length > 0 && !isProcessing && (
        <div className="p-3 rounded-[var(--radio)] bg-[var(--gris-100)] border border-[var(--gris-300)] text-xs space-y-1.5">
          <div className="font-semibold text-[var(--gris-900)] flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-[var(--ambar-600)] shrink-0" aria-hidden="true" />
            Requisitos previos para habilitar la consolidación:
          </div>
          <ul className="list-disc pl-6 text-[var(--gris-600)] space-y-0.5">
            {blockers.map((b, idx) => (
              <li key={idx}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      {blockers.length === 0 && progress.phase === 'idle' && (
        <div className="p-3 rounded-[var(--radio)] bg-[var(--verde-100)] border border-[var(--verde-600)]/25 text-xs text-[var(--verde-600)] flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          Todos los requisitos previos están verificados. Presiona "GENERAR CONSOLIDADO HIS" para iniciar.
        </div>
      )}

      {(isProcessing || progress.phase === 'consolidating' || progress.phase === 'completed' || progress.phase === 'validating') && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-semibold text-[var(--azul-900)]">
              {progress.phase === 'completed'
                ? 'Procesamiento completado'
                : progress.phase === 'validating'
                ? `Validando: ${progress.currentFile}`
                : `Procesando: ${progress.currentFile}`}
            </div>
            <div className="font-mono tabular-nums font-bold text-[var(--azul-700)]">
              {progress.percent}%
            </div>
          </div>

          <div
            className="his-progress-track h-3 w-full"
            role="progressbar"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="his-progress-fill h-full"
              style={{ width: `${progress.percent}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
            <div className="p-2.5 rounded bg-[var(--gris-100)] border border-[var(--gris-300)]">
              <div className="text-[var(--gris-600)]">Registros procesados</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[var(--gris-900)] mt-0.5">
                {progress.processedRows.toLocaleString('es-PE')}
              </div>
            </div>
            <div className="p-2.5 rounded bg-[var(--gris-100)] border border-[var(--gris-300)]">
              <div className="text-[var(--gris-600)]">Registros pendientes (est.)</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[var(--gris-900)] mt-0.5">
                {progress.pendingRows.toLocaleString('es-PE')}
              </div>
            </div>
            <div className="p-2.5 rounded bg-[var(--gris-100)] border border-[var(--gris-300)]">
              <div className="text-[var(--gris-600)]">Volumen leído</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[var(--gris-900)] mt-0.5">
                {formatBytesToKBOrMB(progress.processedBytes)} / {formatBytesToKBOrMB(progress.totalBytes)}
              </div>
            </div>
            <div className="p-2.5 rounded bg-[var(--gris-100)] border border-[var(--gris-300)]">
              <div className="text-[var(--gris-600)]">Errores / Observados</div>
              <div className="font-mono tabular-nums text-sm font-bold text-[var(--gris-900)] mt-0.5">
                <span className={progress.errorsFound > 0 ? 'text-[var(--rojo-600)]' : ''}>
                  {progress.errorsFound.toLocaleString('es-PE')}
                </span>
                {' / '}
                <span className={progress.warningsFound > 0 ? 'text-[var(--ambar-600)]' : ''}>
                  {progress.warningsFound.toLocaleString('es-PE')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-[var(--gris-300)]">
        <button
          type="button"
          onClick={() => setShowTechNotes((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--azul-700)] hover:text-[var(--azul-900)] cursor-pointer"
        >
          <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Alcance del motor actual y puntos normativos HIS-MINSA pendientes de definición
          {showTechNotes ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        {showTechNotes && (
          <div className="mt-2.5 p-3.5 rounded bg-[var(--gris-100)] border border-[var(--gris-300)] text-xs text-[var(--gris-600)] space-y-2">
            <p className="text-[var(--gris-900)] font-semibold">
              Criterios implementados sin suposiciones ni reglas inventadas:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Motor verificado:</strong> lectura por bloques en Web Worker, detección de delimitadores y codificación, verificación estructural de columnas, indexación real de los 3 Maestros, cruce por clave verificada y clasificación transparente en Consolidado, Observados y Errores conservando intactas todas las columnas originales.
              </li>
              <li>
                <strong>Pendiente de archivos/reglas de referencia oficiales HIS-MINSA:</strong> validación clínica específica de catálogos CIE-10 / CPT, reglas de consistencia por grupo etario/sexo, criterios particulares de agrupación o deduplicación de atenciones HIS propios de cada DIRESA/RED. Pueden incorporarse como tablas de referencia externas sin modificar el núcleo de procesamiento.
              </li>
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

import { useRef, useState, type DragEvent } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  FolderOpen,
  Cloud,
  RefreshCw,
  Trash2,
  Upload,
  FileSpreadsheet,
} from 'lucide-react';
import {
  HIS_MONTHS_CATALOG,
  type HisFileItem,
  type HisFileStatus,
} from '../types/his.types';
import {
  formatBytesToKBOrMB,
  formatDateTimeDisplay,
  getExpectedNominalFileName,
} from '../services/hisParser';

interface MonthlyNominalUploaderProps {
  selectedYear: number;
  monthlySlots: Record<number, HisFileItem | null>;
  disabled?: boolean;
  onChangeYear: (year: number) => void;
  onAssignFileToMonth: (month: number, file: File, source: 'local' | 'drive') => void;
  onBulkAddNominalFiles: (files: File[], source: 'local' | 'drive') => void;
  onClearMonth: (month: number) => void;
  onClearAllMonths: () => void;
  onOpenGoogleDriveForMonth: (month: number) => void;
  onOpenGoogleDriveBulk: () => void;
}

function renderSlotStatus(status: HisFileStatus | 'Pendiente') {
  switch (status) {
    case 'Validado':
    case 'Listo':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--verde-600)]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Validado
        </span>
      );
    case 'Cargado':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--azul-700)]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Cargado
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
          {status === 'Cargando' ? 'Cargando...' : 'Procesando...'}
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

export function MonthlyNominalUploader({
  selectedYear,
  monthlySlots,
  disabled = false,
  onChangeYear,
  onAssignFileToMonth,
  onBulkAddNominalFiles,
  onClearMonth,
  onClearAllMonths,
  onOpenGoogleDriveForMonth,
  onOpenGoogleDriveBulk,
}: MonthlyNominalUploaderProps) {
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const slotInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const [dragTarget, setDragTarget] = useState<'bulk' | number | null>(null);

  const loadedItems = HIS_MONTHS_CATALOG.map((m) => monthlySlots[m.month]).filter(
    (item): item is HisFileItem => item !== null
  );
  const loadedCount = loadedItems.length;
  const totalBytes = loadedItems.reduce((acc, item) => acc + item.sizeBytes, 0);

  const handleBulkDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    if (disabled) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      onBulkAddNominalFiles(files, 'local');
    }
  };

  const handleRowDrop = (month: number, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    if (disabled) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 1) {
      onAssignFileToMonth(month, files[0], 'local');
    } else if (files.length > 1) {
      onBulkAddNominalFiles(files, 'local');
    }
  };

  return (
    <section
      className="his-card p-5 space-y-4"
      aria-labelledby="section-nominal-monthly-title"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-[var(--gris-300)]">
        <div>
          <h2
            id="section-nominal-monthly-title"
            className="text-base font-bold text-[var(--azul-900)]"
          >
            1. Carga de Archivos Nominales (hasta 12 meses)
          </h2>
          <p className="text-xs text-[var(--gris-600)] mt-0.5">
            Carga uno o varios meses de forma independiente (no es obligatorio cargar los 12 meses). El sistema identifica el mes por su nombre y valida que corresponda al casillero asignado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <label
              htmlFor="nominal-year-select"
              className="text-xs font-semibold text-[var(--gris-900)] whitespace-nowrap"
            >
              Año de proceso:
            </label>
            <select
              id="nominal-year-select"
              value={selectedYear}
              disabled={disabled}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-mono tabular-nums font-semibold bg-white border border-[var(--gris-300)] rounded-[var(--radio)] text-[var(--gris-900)]"
            >
              {[2023, 2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-[var(--gris-600)] font-mono tabular-nums">
            {loadedCount}/12 meses · {formatBytesToKBOrMB(totalBytes)}
          </span>

          {loadedCount > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={onClearAllMonths}
              className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--rojo-600)] hover:bg-[var(--rojo-100)] cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Vaciar meses
            </button>
          )}
        </div>
      </div>

      {/* Carga múltiple automática por arrastre, computadora o Google Drive */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!disabled) setDragTarget('bulk');
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragTarget(null);
        }}
        onDrop={handleBulkDrop}
        className={`his-dropzone p-4 text-center ${
          dragTarget === 'bulk' ? 'his-dropzone-active' : ''
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <input
          ref={bulkInputRef}
          type="file"
          multiple
          accept=".csv,.txt,.tsv,.xlsx,.xlsm,.xlsb,.xls"
          onChange={(e) => {
            const selected = Array.from(e.target.files || []);
            if (selected.length > 0) {
              onBulkAddNominalFiles(selected, 'local');
            }
            e.target.value = '';
          }}
          className="hidden"
        />

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-left">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[var(--azul-100)] text-[var(--azul-700)] flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--gris-900)]">
                Arrastra y suelta aquí uno o varios archivos nominales ({getExpectedNominalFileName(selectedYear, 1)} ... _{selectedYear}_12)
              </p>
              <p className="text-[11px] text-[var(--gris-600)]">
                Formatos admitidos: CSV, TXT (coma, punto y coma, pipe o tab) y Excel (.xlsx, .xlsm, .xlsb, .xls). Cada archivo se ubicará automáticamente en su mes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={disabled}
              onClick={() => bulkInputRef.current?.click()}
              className="his-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Seleccionar archivos
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={onOpenGoogleDriveBulk}
              className="his-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Cloud className="w-3.5 h-3.5 text-[var(--azul-500)]" aria-hidden="true" />
              Importar desde Google Drive
            </button>
          </div>
        </div>
      </div>

      {/* 12 tarjetillas / filas independientes por cada mes */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
        {HIS_MONTHS_CATALOG.map((monthDef) => {
          const item = monthlySlots[monthDef.month];
          const expectedName = getExpectedNominalFileName(selectedYear, monthDef.month);
          const isOver = dragTarget === monthDef.month;

          return (
            <div
              key={monthDef.month}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!disabled) setDragTarget(monthDef.month);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragTarget(null);
              }}
              onDrop={(e) => handleRowDrop(monthDef.month, e)}
              className={`p-3 rounded-[var(--radio)] border transition-colors ${
                isOver
                  ? 'border-[var(--azul-500)] bg-[var(--azul-100)]/60'
                  : item?.status === 'Error'
                  ? 'border-[var(--rojo-600)]/45 bg-[var(--rojo-100)]/30'
                  : item
                  ? 'border-[var(--azul-500)]/35 bg-white'
                  : 'border-[var(--gris-300)] bg-[var(--gris-100)]/45'
              }`}
            >
              <input
                ref={(el) => {
                  slotInputRefs.current[monthDef.month] = el;
                }}
                type="file"
                accept=".csv,.txt,.tsv,.xlsx,.xlsm,.xlsb,.xls"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onAssignFileToMonth(monthDef.month, file, 'local');
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                <div className="min-w-0 space-y-1 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-mono tabular-nums text-xs font-bold text-[var(--azul-900)]">
                      {monthDef.padded} · {monthDef.label}
                    </span>
                    <span aria-hidden="true" className="text-[var(--gris-300)]">
                      |
                    </span>
                    {renderSlotStatus(item ? item.status : 'Pendiente')}
                  </div>

                  {item ? (
                    <div className="space-y-0.5 text-[11px]">
                      <div className="flex items-center gap-1.5 font-medium text-[var(--gris-900)]">
                        <FileSpreadsheet
                          className="w-3.5 h-3.5 text-[var(--azul-700)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate" title={item.name}>
                          {item.name}
                        </span>
                      </div>
                      <div className="text-[var(--gris-600)] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{formatBytesToKBOrMB(item.sizeBytes)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.estimatedRows > 0
                            ? `${item.estimatedRows.toLocaleString('es-PE')} filas est.`
                            : 'Inspeccionando...'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.source === 'drive' ? 'Drive' : 'Local'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Cargado: {formatDateTimeDisplay(item.addedAt)}</span>
                      </div>
                      {item.errorMessage && (
                        <div className="text-[11px] text-[var(--rojo-600)] font-medium pt-0.5">
                          {item.errorMessage}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-[var(--gris-600)]">
                      Esperado:{' '}
                      <span className="font-mono text-[var(--gris-900)]">{expectedName}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => slotInputRefs.current[monthDef.month]?.click()}
                    className="his-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    {item ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Reemplazar
                      </>
                    ) : (
                      <>
                        <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        Cargar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onOpenGoogleDriveForMonth(monthDef.month)}
                    className="his-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                    title={`Importar ${monthDef.label} desde Google Drive`}
                  >
                    <Cloud className="w-3.5 h-3.5 text-[var(--azul-500)]" aria-hidden="true" />
                    Drive
                  </button>

                  {item && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onClearMonth(monthDef.month)}
                      className="p-1.5 text-[var(--gris-600)] hover:text-[var(--rojo-600)] hover:bg-[var(--rojo-100)] rounded transition-colors cursor-pointer disabled:opacity-40"
                      title={`Quitar archivo de ${monthDef.label}`}
                      aria-label={`Quitar archivo de ${monthDef.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

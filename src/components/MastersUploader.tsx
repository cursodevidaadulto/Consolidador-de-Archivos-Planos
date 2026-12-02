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
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
} from 'lucide-react';
import {
  MASTER_DEFINITIONS,
  OPTIONAL_CATALOG_DEFINITIONS,
  type CatalogWorkbookLoadResult,
  type MasterFileItem,
  type MasterType,
  type OptionalCatalogItem,
  type OptionalCatalogType,
} from '../types/master.types';
import { formatBytesToKB, formatDateTimeDisplay } from '../services/hisParser';

interface MastersUploaderProps {
  masters: Record<MasterType, MasterFileItem>;
  optionalCatalogs: Record<OptionalCatalogType, OptionalCatalogItem>;
  disabled?: boolean;
  isCatalogWorkbookLoading?: boolean;
  catalogWorkbookSummary?: CatalogWorkbookLoadResult | null;
  onSelectMasterFile: (masterType: MasterType, file: File, source: 'local' | 'drive') => void;
  onBulkDropMasters: (files: File[]) => void;
  onClearMaster: (masterType: MasterType) => void;
  onOpenGoogleDriveForMaster: (masterType: MasterType) => void;
  onSelectOptionalCatalog: (catalogType: OptionalCatalogType, file: File) => void;
  onClearOptionalCatalog: (catalogType: OptionalCatalogType) => void;
  onOpenGoogleDriveForOptionalCatalog: (catalogType: OptionalCatalogType) => void;
  onLoadCatalogWorkbook: (file: File) => void;
  onOpenGoogleDriveForCatalogWorkbook: () => void;
}

function renderMasterStatus(item: MasterFileItem) {
  switch (item.status) {
    case 'Listo':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--verde-600)]">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          Listo
        </span>
      );
    case 'Cargando':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--azul-700)]">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          Cargando
        </span>
      );
    case 'Error':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--rojo-600)]">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          Error
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gris-600)]">
          <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
          Pendiente
        </span>
      );
  }
}

export function MastersUploader({
  masters,
  optionalCatalogs,
  disabled = false,
  isCatalogWorkbookLoading = false,
  catalogWorkbookSummary = null,
  onSelectMasterFile,
  onBulkDropMasters,
  onClearMaster,
  onOpenGoogleDriveForMaster,
  onSelectOptionalCatalog,
  onClearOptionalCatalog,
  onOpenGoogleDriveForOptionalCatalog,
  onLoadCatalogWorkbook,
  onOpenGoogleDriveForCatalogWorkbook,
}: MastersUploaderProps) {
  const inputRefs = useRef<Record<MasterType, HTMLInputElement | null>>({
    paciente: null,
    personal: null,
    registrador: null,
  });

  const catalogInputRefs = useRef<Record<OptionalCatalogType, HTMLInputElement | null>>({
    establecimiento: null,
    ups: null,
    item: null,
    centro_poblado: null,
    profesion: null,
  });

  const workbookInputRef = useRef<HTMLInputElement | null>(null);
  const [dragTarget, setDragTarget] = useState<MasterType | 'bulk' | 'workbook' | null>(null);
  const [showOptionalCatalogs, setShowOptionalCatalogs] = useState(false);

  const readyCount = MASTER_DEFINITIONS.filter((d) => masters[d.type].status === 'Listo').length;
  const loadedCatalogsCount = OPTIONAL_CATALOG_DEFINITIONS.filter(
    (d) => optionalCatalogs[d.type].status === 'Listo'
  ).length;

  const isDetailsOpen = showOptionalCatalogs || loadedCatalogsCount > 0;

  const handleRowDrop = (masterType: MasterType, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    if (disabled) return;
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length === 1) {
      onSelectMasterFile(masterType, dropped[0], 'local');
    } else if (dropped.length > 1) {
      onBulkDropMasters(dropped);
    }
  };

  const handleWorkbookDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    if (disabled || isCatalogWorkbookLoading) return;
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped[0]) {
      onLoadCatalogWorkbook(dropped[0]);
    }
  };

  const handleBulkDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    if (disabled) return;
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      onBulkDropMasters(dropped);
    }
  };

  return (
    <section
      className="his-card p-5 space-y-4"
      aria-labelledby="section-masters-title"
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && dragTarget === null) setDragTarget('bulk');
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragTarget(null);
        }
      }}
      onDrop={handleBulkDrop}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[var(--gris-300)]">
        <div>
          <h2 id="section-masters-title" className="text-base font-bold text-[var(--azul-900)]">
            2. Archivos Maestros Obligatorios (se aplican a todos los meses cargados)
          </h2>
          <p className="text-xs text-[var(--gris-600)] mt-0.5">
            <strong className="text-[var(--gris-900)]">Los 3 son obligatorios</strong> (
            <code className="font-mono">Maestro_Paciente</code>,{' '}
            <code className="font-mono">Maestro_Personal</code> y{' '}
            <code className="font-mono">Maestro_Registrador</code>). Se cargan una sola vez para todos los meses.
          </p>
        </div>

        <div className="text-xs font-medium text-[var(--gris-600)] whitespace-nowrap shrink-0">
          Estado maestros:{' '}
          <span
            className={`font-mono tabular-nums font-bold ${
              readyCount === 3 ? 'text-[var(--verde-600)]' : 'text-[var(--ambar-600)]'
            }`}
          >
            {readyCount}/3 listos
          </span>
        </div>
      </div>

      <div className="divide-y divide-[var(--gris-300)] border border-[var(--gris-300)] rounded-[var(--radio)] overflow-hidden">
        {MASTER_DEFINITIONS.map((def) => {
          const item = masters[def.type];
          const isRowDragging = dragTarget === def.type;

          return (
            <div
              key={def.type}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!disabled) setDragTarget(def.type);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragTarget(null);
              }}
              onDrop={(e) => handleRowDrop(def.type, e)}
              className={`p-4 transition-colors ${
                isRowDragging ? 'bg-[var(--azul-100)]' : 'bg-white hover:bg-[var(--gris-100)]/50'
              }`}
            >
              <input
                ref={(el) => {
                  inputRefs.current[def.type] = el;
                }}
                type="file"
                accept=".csv,.txt,.tsv,.xlsx,.xlsm,.xlsb,.xls"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onSelectMasterFile(def.type, file, 'local');
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="text-xl leading-none select-none shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-sm font-bold text-[var(--gris-900)] font-mono">
                        {item.expectedName}
                      </span>
                      {item.sizeBytes > 0 && (
                        <span className="text-xs font-mono tabular-nums text-[var(--gris-600)]">
                          {formatBytesToKB(item.sizeBytes)}
                        </span>
                      )}
                      <span className="text-[var(--gris-300)]" aria-hidden="true">
                        —
                      </span>
                      {renderMasterStatus(item)}
                    </div>

                    <div className="text-xs text-[var(--gris-600)] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{item.description}</span>
                      {item.file && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Archivo: <strong className="text-[var(--gris-900)]">{item.actualName}</strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {item.uniqueCount > 0
                              ? `${item.uniqueCount.toLocaleString('es-PE')} únicos`
                              : `${item.recordCount.toLocaleString('es-PE')} registros`}
                          </span>
                          {item.keyColumn && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                Clave: <code className="font-mono">{item.keyColumn}</code>
                              </span>
                            </>
                          )}
                          {item.updatedAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                Cargado: {formatDateTimeDisplay(item.updatedAt)}
                              </span>
                            </>
                          )}
                        </>
                      )}
                    </div>

                    {item.infoNotes.length > 0 && (
                      <div className="mt-1 text-[11px] text-[var(--gris-600)]">
                        {item.infoNotes.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => inputRefs.current[def.type]?.click()}
                    className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {item.file ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Reemplazar
                      </>
                    ) : (
                      <>
                        <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        Cargar archivo
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onOpenGoogleDriveForMaster(def.type)}
                    className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                    title={`Importar ${item.expectedName} desde Google Drive`}
                  >
                    <Cloud className="w-3.5 h-3.5 text-[var(--azul-500)]" aria-hidden="true" />
                    Drive
                  </button>

                  {item.file && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onClearMaster(def.type)}
                      className="p-1.5 text-[var(--gris-600)] hover:text-[var(--rojo-600)] hover:bg-[var(--rojo-100)] rounded transition-colors cursor-pointer disabled:opacity-40"
                      title={`Quitar ${item.expectedName}`}
                      aria-label={`Quitar ${item.expectedName}`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {item.issues.length > 0 && (
                <div className="mt-2.5 p-2.5 rounded bg-[var(--ambar-100)] border border-[var(--ambar-600)]/30 text-xs text-[var(--gris-900)] space-y-1">
                  {item.issues.map((issue, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertCircle
                        className="w-3.5 h-3.5 text-[var(--ambar-600)] mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{issue}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[var(--gris-600)]">
        Sugerencia: también puedes arrastrar los 3 archivos maestros o un Excel de catálogos directamente sobre esta sección.
      </p>

      <div className="pt-3 border-t border-[var(--gris-300)] space-y-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled && !isCatalogWorkbookLoading) setDragTarget('workbook');
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragTarget(null);
          }}
          onDrop={handleWorkbookDrop}
          className={`p-3.5 rounded-[var(--radio)] border transition-colors ${
            dragTarget === 'workbook'
              ? 'bg-[var(--azul-100)] border-[var(--azul-500)]'
              : 'bg-[var(--azul-100)]/45 border-[var(--azul-500)]/30'
          }`}
        >
          <input
            ref={workbookInputRef}
            type="file"
            accept=".xlsx,.xlsm,.xlsb,.xls"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onLoadCatalogWorkbook(file);
              e.target.value = '';
            }}
            className="hidden"
          />

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[var(--azul-700)] shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold text-[var(--azul-900)]">
                  Catálogos de referencia (Excel único multi-hoja o archivos individuales)
                </span>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--azul-700)]">
                  {loadedCatalogsCount}/5 cargados
                </span>
              </div>
              <p className="text-[11px] text-[var(--gris-600)]">
                Si tienes un solo archivo Excel (.xlsx, .xlsm con macros, .xlsb o .xls) con varias hojas (Establecimientos, UPS, Ítems CIE/CPT, Centros Poblados, Profesiones, Financiador, Etnia, etc.), súbelo aquí y detectaremos todas las hojas automáticamente.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={disabled || isCatalogWorkbookLoading}
                onClick={() => workbookInputRef.current?.click()}
                className="his-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {isCatalogWorkbookLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Leyendo hojas Excel...
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                    Subir Excel con todos los catálogos
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={disabled || isCatalogWorkbookLoading}
                onClick={onOpenGoogleDriveForCatalogWorkbook}
                className="his-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                title="Importar libro Excel de catálogos desde Google Drive"
              >
                <Cloud className="w-3.5 h-3.5 text-[var(--azul-500)]" aria-hidden="true" />
                Drive
              </button>
            </div>
          </div>

          {catalogWorkbookSummary && (
            <div className="mt-2.5 p-2.5 rounded bg-white border border-[var(--verde-600)]/30 text-[11px] text-[var(--gris-900)] flex flex-wrap items-center gap-x-2 gap-y-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--verde-600)] shrink-0" aria-hidden="true" />
              <span>
                Libro <strong>{catalogWorkbookSummary.fileName}</strong> procesado (
                {catalogWorkbookSummary.totalSheets} hojas):{' '}
                <strong>
                  {catalogWorkbookSummary.loadedCatalogs.length} catálogo(s) principales
                </strong>
                {catalogWorkbookSummary.extraTablesLoaded.length > 0 &&
                  ` + ${catalogWorkbookSummary.extraTablesLoaded.length} tabla(s) auxiliares`}
                .
              </span>
              {catalogWorkbookSummary.skippedSheets.length > 0 && (
                <span className="text-[var(--gris-600)]">
                  Hojas omitidas: {catalogWorkbookSummary.skippedSheets.join(', ')}
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowOptionalCatalogs((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--azul-700)] hover:text-[var(--azul-900)] cursor-pointer"
        >
          {isDetailsOpen ? (
            <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          {isDetailsOpen
            ? `Ocultar detalle por catálogo individual (${loadedCatalogsCount}/5 cargados)`
            : `Cargar o revisar catálogos individuales (${loadedCatalogsCount}/5 cargados)`}
        </button>

        {isDetailsOpen && (
          <div className="p-3.5 rounded-[var(--radio)] bg-[var(--gris-100)] border border-[var(--gris-300)] space-y-2.5">
            <p className="text-[11px] text-[var(--gris-600)]">
              También puedes cargar o reemplazar cualquiera de estos 5 catálogos por separado (.csv, .txt, .xlsx, .xlsm o .xls):
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {OPTIONAL_CATALOG_DEFINITIONS.map((def) => {
                const cat = optionalCatalogs[def.type];
                return (
                  <div
                    key={def.type}
                    className="p-2.5 bg-white border border-[var(--gris-300)] rounded flex items-center justify-between gap-2 text-xs"
                  >
                    <input
                      ref={(el) => {
                        catalogInputRefs.current[def.type] = el;
                      }}
                      type="file"
                      accept=".csv,.txt,.tsv,.xlsx,.xlsm,.xlsb,.xls"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onSelectOptionalCatalog(def.type, file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--gris-900)] truncate">{cat.label}</div>
                      <div className="text-[11px] text-[var(--gris-600)] truncate">
                        {cat.status === 'Listo'
                          ? `${cat.fileName}${
                              cat.sheetName ? ` [${cat.sheetName}]` : ''
                            } (${cat.recordCount.toLocaleString('es-PE')} registros)`
                          : cat.status === 'Cargando'
                          ? 'Indexando catálogo...'
                          : cat.status === 'Error'
                          ? cat.errorMessage || 'Error al leer catálogo'
                          : cat.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => catalogInputRefs.current[def.type]?.click()}
                        className="his-btn-secondary px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                      >
                        {cat.fileName ? 'Cambiar' : 'Cargar'}
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onOpenGoogleDriveForOptionalCatalog(def.type)}
                        className="his-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer"
                        title={`Importar ${cat.label} desde Google Drive`}
                      >
                        <Cloud className="w-3 h-3 text-[var(--azul-500)]" aria-hidden="true" />
                        Drive
                      </button>
                      {cat.fileName && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onClearOptionalCatalog(def.type)}
                          className="p-1 text-[var(--gris-600)] hover:text-[var(--rojo-600)] cursor-pointer"
                          aria-label={`Quitar ${cat.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}


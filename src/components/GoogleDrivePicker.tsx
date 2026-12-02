import { useEffect, useState } from 'react';
import {
  Folder,
  FileSpreadsheet,
  ChevronRight,
  Search,
  X,
  Loader2,
  Download,
  AlertCircle,
  Check,
  Link2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DriveFileEntry } from '../types/his.types';
import type { MasterType, OptionalCatalogType } from '../types/master.types';
import {
  formatBytesToKBOrMB,
  getMonthCatalogEntry,
} from '../services/hisParser';
import {
  DriveAuthExpiredError,
  downloadDriveFileAsLocalFile,
  listDriveFolderItems,
} from '../services/googleDriveService';

export type DrivePickerTargetMode =
  | 'his'
  | MasterType
  | OptionalCatalogType
  | 'catalog_workbook';

interface GoogleDrivePickerProps {
  isOpen: boolean;
  mode: DrivePickerTargetMode;
  targetMonth?: number | null;
  driveUser: User | null;
  hasAccessToken: boolean;
  isAuthLoading?: boolean;
  authError?: string | null;
  onRequestSignIn: () => Promise<void>;
  onAuthExpired: () => void;
  onClose: () => void;
  onFilesImported: (files: File[], mode: DrivePickerTargetMode) => void;
}

interface BreadcrumbItem {
  id: string;
  name: string;
}

export function GoogleDrivePicker({
  isOpen,
  mode,
  targetMonth = null,
  driveUser,
  hasAccessToken,
  isAuthLoading = false,
  authError = null,
  onRequestSignIn,
  onAuthExpired,
  onClose,
  onFilesImported,
}: GoogleDrivePickerProps) {
  const [tab, setTab] = useState<'drive' | 'shared'>('drive');
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
    { id: 'root', name: 'Mi unidad' },
  ]);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [folderUrlInput, setFolderUrlInput] = useState('');
  const [items, setItems] = useState<DriveFileEntry[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    currentIndex: number;
    totalFiles: number;
    currentName: string;
    loadedBytes: number;
    totalBytes: number;
  } | null>(null);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];
  const isSingleSelect = mode !== 'his' || targetMonth !== null;

  const loadItems = async (pageToken?: string) => {
    if (!hasAccessToken) return;
    if (pageToken) {
      setIsLoadingMore(true);
    } else {
      setIsLoadingList(true);
    }
    setErrorMsg(null);
    try {
      const res = await listDriveFolderItems({
        folderId: currentFolder.id,
        sharedOnly: tab === 'shared' && breadcrumbs.length === 1 && !activeSearch,
        searchQuery: activeSearch,
        pageToken,
      });
      setItems((prev) => (pageToken ? [...prev, ...res.files] : res.files));
      setNextPageToken(res.nextPageToken);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthExpired();
      }
      setErrorMsg(err instanceof Error ? err.message : 'Error al explorar Google Drive.');
    } finally {
      setIsLoadingList(false);
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    if (isOpen && hasAccessToken) {
      loadItems();
    }
  }, [isOpen, hasAccessToken, tab, currentFolder.id, activeSearch]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedIds(new Set());
      setImportProgress(null);
      setErrorMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleEnterFolder = (folder: DriveFileEntry) => {
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const handleBreadcrumbClick = (index: number) => {
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const handleSwitchTab = (nextTab: 'drive' | 'shared') => {
    setTab(nextTab);
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs([
      {
        id: 'root',
        name: nextTab === 'drive' ? 'Mi unidad' : 'Compartidos conmigo',
      },
    ]);
  };

  const handleOpenFolderLink = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = folderUrlInput.trim();
    if (!raw) return;

    const match = raw.match(/\/folders\/([a-zA-Z0-9_-]+)/) || raw.match(/id=([a-zA-Z0-9_-]+)/);
    const folderId = match ? match[1] : /^[a-zA-Z0-9_-]{15,}$/.test(raw) ? raw : null;

    if (!folderId) {
      setErrorMsg('Enlace de carpeta de Google Drive no válido. Pega una URL con /folders/...');
      return;
    }

    setErrorMsg(null);
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs([
      { id: 'root', name: 'Mi unidad' },
      { id: folderId, name: 'Carpeta por enlace' },
    ]);
    setFolderUrlInput('');
  };

  const toggleSelect = (entry: DriveFileEntry) => {
    if (entry.isFolder) {
      handleEnterFolder(entry);
      return;
    }

    setSelectedIds((prev) => {
      const next = new Set(isSingleSelect ? [] : prev);
      if (prev.has(entry.id)) {
        next.delete(entry.id);
      } else {
        next.add(entry.id);
      }
      return next;
    });
  };

  const handleImportSelected = async () => {
    const selectedEntries = items.filter((i) => !i.isFolder && selectedIds.has(i.id));
    if (selectedEntries.length === 0) return;

    setIsImporting(true);
    setErrorMsg(null);
    const downloadedFiles: File[] = [];

    try {
      for (let idx = 0; idx < selectedEntries.length; idx++) {
        const entry = selectedEntries[idx];
        setImportProgress({
          currentIndex: idx + 1,
          totalFiles: selectedEntries.length,
          currentName: entry.name,
          loadedBytes: 0,
          totalBytes: entry.sizeBytes,
        });

        const file = await downloadDriveFileAsLocalFile(entry, (loaded, total) => {
          setImportProgress({
            currentIndex: idx + 1,
            totalFiles: selectedEntries.length,
            currentName: entry.name,
            loadedBytes: loaded,
            totalBytes: total,
          });
        });

        downloadedFiles.push(file);
      }

      onFilesImported(downloadedFiles, mode);
      onClose();
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        onAuthExpired();
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Error durante la importación desde Google Drive.'
      );
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  const modeTitle =
    mode === 'his' && targetMonth
      ? `Importar nominal de ${getMonthCatalogEntry(targetMonth).label} desde Google Drive`
      : mode === 'his'
      ? 'Importar archivos planos HIS desde Google Drive'
      : mode === 'catalog_workbook'
      ? 'Seleccionar Excel único con todos los catálogos (.xlsx / .xlsm / .xls)'
      : `Seleccionar archivo para catálogo / maestro (${mode})`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-picker-title"
    >
      <div className="his-card w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden bg-white">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--gris-300)] his-header-gradient">
          <div>
            <h3 id="drive-picker-title" className="text-sm font-bold text-white">
              {modeTitle}
            </h3>
            <p className="text-[11px] text-sky-100/90">
              {driveUser
                ? `Cuenta autorizada: ${driveUser.email}`
                : 'Conecta tu cuenta de Google para explorar carpetas y archivos autorizados.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded cursor-pointer"
            aria-label="Cerrar selector de Google Drive"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {!hasAccessToken ? (
          <div className="p-8 text-center space-y-4">
            <p className="text-sm font-semibold text-[var(--gris-900)]">
              Autorización requerida para acceder a Google Drive
            </p>
            <p className="text-xs text-[var(--gris-600)] max-w-md mx-auto">
              Solo solicitamos permiso de lectura sobre los archivos que selecciones importar. Nunca almacenamos contraseñas ni tokens en almacenamiento persistente.
            </p>
            {(errorMsg || authError) && (
              <div className="max-w-md mx-auto p-3 rounded bg-[var(--rojo-100)] border border-[var(--rojo-600)]/30 text-xs text-[var(--rojo-600)] flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg || authError}</span>
              </div>
            )}
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={isAuthLoading}
                onClick={onRequestSignIn}
                className="gsi-material-button disabled:opacity-60 disabled:cursor-wait"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    {isAuthLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
                    ) : (
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                    )}
                  </div>
                  <span>{isAuthLoading ? 'Conectando con Google...' : 'Autorizar con Google'}</span>
                </div>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="px-5 py-3 border-b border-[var(--gris-300)] bg-[var(--gris-100)] space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 bg-white border border-[var(--gris-300)] rounded-[var(--radio)] self-start">
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('drive')}
                    className={`px-3 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                      tab === 'drive'
                        ? 'bg-[var(--azul-700)] text-white'
                        : 'text-[var(--gris-600)] hover:text-[var(--gris-900)]'
                    }`}
                  >
                    Mi unidad
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('shared')}
                    className={`px-3 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                      tab === 'shared'
                        ? 'bg-[var(--azul-700)] text-white'
                        : 'text-[var(--gris-600)] hover:text-[var(--gris-900)]'
                    }`}
                  >
                    Compartidos conmigo
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = searchInput.trim();
                    const folderMatch =
                      trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/) ||
                      trimmed.match(/id=([a-zA-Z0-9_-]+)/);
                    if (folderMatch) {
                      setErrorMsg(null);
                      setActiveSearch('');
                      setSearchInput('');
                      setBreadcrumbs([
                        { id: 'root', name: 'Mi unidad' },
                        { id: folderMatch[1], name: 'Carpeta por enlace' },
                      ]);
                      return;
                    }
                    setActiveSearch(trimmed);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 text-[var(--gris-600)] absolute left-2.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Buscar por nombre..."
                      className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] text-[var(--gris-900)] w-52"
                    />
                  </div>
                  <button
                    type="submit"
                    className="his-btn-secondary px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    Buscar
                  </button>
                </form>
              </div>

              <form onSubmit={handleOpenFolderLink} className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Link2
                    className="w-3.5 h-3.5 text-[var(--gris-600)] absolute left-2.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={folderUrlInput}
                    onChange={(e) => setFolderUrlInput(e.target.value)}
                    placeholder="O pega un enlace de carpeta de Google Drive (https://drive.google.com/drive/folders/...)"
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[var(--gris-300)] rounded-[var(--radio)] text-[var(--gris-900)]"
                  />
                </div>
                <button
                  type="submit"
                  className="his-btn-secondary px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Abrir carpeta
                </button>
              </form>

              <nav className="flex flex-wrap items-center gap-1 text-xs text-[var(--gris-600)]">
                {breadcrumbs.map((bc, idx) => (
                  <span key={bc.id} className="inline-flex items-center gap-1">
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
                    <button
                      type="button"
                      onClick={() => handleBreadcrumbClick(idx)}
                      className={`hover:underline cursor-pointer ${
                        idx === breadcrumbs.length - 1
                          ? 'font-bold text-[var(--azul-900)]'
                          : 'text-[var(--azul-700)]'
                      }`}
                    >
                      {bc.name}
                    </button>
                  </span>
                ))}
                {activeSearch && (
                  <span className="ml-2 text-[var(--azul-700)]">
                    · Buscando: "{activeSearch}"
                  </span>
                )}
              </nav>
            </div>

            <div className="flex-1 overflow-y-auto p-4 min-h-[260px]">
              {errorMsg && (
                <div className="mb-3 p-3 rounded bg-[var(--rojo-100)] border border-[var(--rojo-600)]/30 text-xs text-[var(--rojo-600)] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {isLoadingList ? (
                <div className="flex items-center justify-center py-12 gap-2 text-xs text-[var(--gris-600)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--azul-700)]" aria-hidden="true" />
                  Explorando carpeta de Google Drive...
                </div>
              ) : items.length === 0 ? (
                <div className="text-center py-12 text-xs text-[var(--gris-600)]">
                  No se encontraron carpetas ni archivos compatibles (.csv, .txt, .xlsx, .xlsm, .xls) en esta ubicación.
                </div>
              ) : (
                <div className="border border-[var(--gris-300)] rounded-[var(--radio)] overflow-hidden divide-y divide-[var(--gris-300)]">
                  {items.map((entry) => {
                    const isSelected = selectedIds.has(entry.id);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        disabled={isImporting}
                        onClick={() => toggleSelect(entry)}
                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--azul-100)]'
                            : 'bg-white hover:bg-[var(--gris-100)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {!entry.isFolder ? (
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-[var(--azul-700)] border-[var(--azul-700)] text-white'
                                  : 'border-[var(--gris-300)] bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" aria-hidden="true" />}
                            </span>
                          ) : (
                            <span className="w-4 shrink-0" />
                          )}

                          {entry.isFolder ? (
                            <Folder
                              className="w-4 h-4 text-[var(--ambar-600)] shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <FileSpreadsheet
                              className="w-4 h-4 text-[var(--azul-700)] shrink-0"
                              aria-hidden="true"
                            />
                          )}

                          <span className="font-medium text-[var(--gris-900)] truncate">
                            {entry.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 text-[var(--gris-600)]">
                          {!entry.isFolder && (
                            <span className="font-mono tabular-nums">
                              {entry.sizeBytes > 0
                                ? formatBytesToKBOrMB(entry.sizeBytes)
                                : 'Google Sheet'}
                            </span>
                          )}
                          {entry.isFolder && (
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {nextPageToken && !isLoadingList && (
                <div className="pt-3 text-center">
                  <button
                    type="button"
                    disabled={isLoadingMore}
                    onClick={() => loadItems(nextPageToken)}
                    className="his-btn-secondary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    {isLoadingMore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        Cargando más...
                      </>
                    ) : (
                      'Cargar más archivos'
                    )}
                  </button>
                </div>
              )}
            </div>

            {importProgress && (
              <div className="px-5 py-3 border-t border-[var(--gris-300)] bg-[var(--azul-100)]/50 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--azul-900)] truncate">
                    Importando ({importProgress.currentIndex}/{importProgress.totalFiles}):{' '}
                    {importProgress.currentName}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--azul-700)]">
                    {formatBytesToKBOrMB(importProgress.loadedBytes)}
                    {importProgress.totalBytes > 0
                      ? ` / ${formatBytesToKBOrMB(importProgress.totalBytes)}`
                      : ''}
                  </span>
                </div>
                <div className="his-progress-track h-2 w-full">
                  <div
                    className="his-progress-fill h-full"
                    style={{
                      width: `${
                        importProgress.totalBytes > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (importProgress.loadedBytes / importProgress.totalBytes) * 100
                              )
                            )
                          : 50
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="px-5 py-3 border-t border-[var(--gris-300)] bg-[var(--gris-100)] flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--gris-600)]">
                Seleccionados:{' '}
                <strong className="font-mono tabular-nums text-[var(--gris-900)]">
                  {selectedIds.size}
                </strong>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={onClose}
                  className="his-btn-secondary px-3.5 py-1.5 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0 || isImporting}
                  onClick={handleImportSelected}
                  className="his-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Importando...
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Importar seleccionados
                    </>
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

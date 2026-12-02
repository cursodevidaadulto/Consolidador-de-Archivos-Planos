import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { Header } from './components/Header';
import { MonthlyNominalUploader } from './components/MonthlyNominalUploader';
import { MastersUploader } from './components/MastersUploader';
import { ValidationPanel } from './components/ValidationPanel';
import { ProcessingPanel } from './components/ProcessingPanel';
import { ResultsPanel } from './components/ResultsPanel';
import { StoredArchivesSection } from './components/StoredArchivesSection';
import { ConsultasAtencionesModule } from './components/ConsultasAtencionesModule';
import { ReplaceConfirmationModal } from './components/ReplaceConfirmationModal';
import { GoogleDrivePicker, type DrivePickerTargetMode } from './components/GoogleDrivePicker';
import {
  detectMonthYearFromFilename,
  getFileExtension,
  getMonthCatalogEntry,
  isExcelSpreadsheetFile,
  isSupportedSpreadsheetOrFlatFile,
} from './services/hisParser';
import {
  areAllMastersReady,
  createInitialMastersState,
  createInitialOptionalCatalogsState,
  inferMasterTypeFromFilename,
} from './services/masterParser';
import {
  clearMasterInWorker,
  clearOptionalCatalogInWorker,
  hasCriticalValidationErrors,
  inspectHisFileInWorker,
  loadCatalogWorkbookInWorker,
  loadMasterInWorker,
  loadOptionalCatalogInWorker,
  runValidationInWorker,
} from './services/validationService';
import { runMonthlyBatchConsolidation } from './services/consolidationService';
import {
  checkExistingPeriodsConflict,
  getAllStoredMonthlyReports,
} from './services/hisStorageService';
import {
  getCachedDriveToken,
  initDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './services/googleDriveService';
import {
  HIS_MONTHS_CATALOG,
  type ActiveAppModule,
  type AttentionSearchFilters,
  type ColumnMappingConfig,
  type ConsolidatedResult,
  type HisFileItem,
  type ProcessingProgress,
  type StoredMonthlyReportMetadata,
  type SystemOverallState,
  type ValidationResultItem,
} from './types/his.types';
import type {
  CatalogWorkbookLoadResult,
  MasterFileItem,
  MasterType,
  OptionalCatalogItem,
  OptionalCatalogType,
} from './types/master.types';

const APP_VERSION = '2.0.0';

const INITIAL_PROGRESS: ProcessingProgress = {
  phase: 'idle',
  percent: 0,
  currentFile: '',
  processedFiles: 0,
  totalFiles: 0,
  processedBytes: 0,
  totalBytes: 0,
  processedRows: 0,
  pendingRows: 0,
  errorsFound: 0,
  warningsFound: 0,
};

const INITIAL_MAPPING: ColumnMappingConfig = {
  hisPatientColumn: '',
  hisPersonnelColumn: '',
  hisRegistrarColumn: '',
  hisDateColumn: '',
  hisYearColumn: '',
  hisMonthColumn: '',
  masterPatientKey: '',
  masterPersonnelKey: '',
  masterRegistrarKey: '',
  enrichWithMasterColumns: true,
  deduplicateByCodPrimario: true,
};

function createEmptyMonthlySlots(): Record<number, HisFileItem | null> {
  const slots: Record<number, HisFileItem | null> = {};
  for (const m of HIS_MONTHS_CATALOG) {
    slots[m.month] = null;
  }
  return slots;
}

function buildPeriodStrings(year: number, month: number): { period: string; periodKey: string } {
  const entry = getMonthCatalogEntry(month);
  const padded = entry.padded;
  return {
    period: `${entry.label} ${year} (${year}-${padded})`,
    periodKey: `${year}-${padded}`,
  };
}

export default function App() {
  const [activeModule, setActiveModule] = useState<ActiveAppModule>('consolidador');
  const [nominalYear, setNominalYear] = useState<number>(2026);
  const [monthlySlots, setMonthlySlots] = useState<Record<number, HisFileItem | null>>(() =>
    createEmptyMonthlySlots()
  );

  const [masters, setMasters] = useState<Record<MasterType, MasterFileItem>>(() =>
    createInitialMastersState()
  );
  const [optionalCatalogs, setOptionalCatalogs] = useState<
    Record<OptionalCatalogType, OptionalCatalogItem>
  >(() => createInitialOptionalCatalogsState());
  const [mapping, setMapping] = useState<ColumnMappingConfig>(INITIAL_MAPPING);
  const [validationResults, setValidationResults] = useState<ValidationResultItem[]>([]);
  const [isValidating, setIsValidating] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress>(INITIAL_PROGRESS);
  const [consolidatedResult, setConsolidatedResult] = useState<ConsolidatedResult | null>(null);
  const [lastProcessedAt, setLastProcessedAt] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);
  const [appInfo, setAppInfo] = useState<string | null>(null);
  const [isCatalogWorkbookLoading, setIsCatalogWorkbookLoading] = useState(false);
  const [catalogWorkbookSummary, setCatalogWorkbookSummary] =
    useState<CatalogWorkbookLoadResult | null>(null);

  // Persistent IndexedDB state
  const [storedReports, setStoredReports] = useState<StoredMonthlyReportMetadata[]>([]);
  const [isLoadingStored, setIsLoadingStored] = useState(true);
  const [consultasPreFilter, setConsultasPreFilter] =
    useState<Partial<AttentionSearchFilters> | null>(null);

  // Intentional replacement confirmation modal state
  const [replaceConflicts, setReplaceConflicts] = useState<StoredMonthlyReportMetadata[]>([]);
  const [pendingBatchEntries, setPendingBatchEntries] = useState<
    Array<{ item: HisFileItem; year: number; month: number }> | null
  >(null);

  // Google Drive Auth & Picker state
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [hasDriveToken, setHasDriveToken] = useState(false);
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [driveAuthError, setDriveAuthError] = useState<string | null>(null);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [drivePickerMode, setDrivePickerMode] = useState<DrivePickerTargetMode>('his');
  const [driveTargetMonth, setDriveTargetMonth] = useState<number | null>(null);

  const refreshStoredReports = useCallback(async () => {
    setIsLoadingStored(true);
    try {
      const list = await getAllStoredMonthlyReports();
      setStoredReports(list);
    } catch (err) {
      console.error('Error cargando reportes almacenados:', err);
    } finally {
      setIsLoadingStored(false);
    }
  }, []);

  useEffect(() => {
    refreshStoredReports();
  }, [refreshStoredReports]);

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (user) => {
        setDriveUser(user);
        setHasDriveToken(Boolean(getCachedDriveToken()));
        setDriveAuthError(null);
      },
      () => {
        setDriveUser(null);
        setHasDriveToken(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleDriveSignIn = async () => {
    setIsDriveLoading(true);
    setAppError(null);
    setDriveAuthError(null);
    try {
      const { user } = await signInWithGoogleDrive();
      setDriveUser(user);
      setHasDriveToken(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo conectar con Google Drive.';
      setAppError(message);
      setDriveAuthError(message);
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleDriveSignOut = async () => {
    await signOutGoogleDrive();
    setDriveUser(null);
    setHasDriveToken(false);
    setDriveAuthError(null);
  };

  // Ordered list of loaded nominal files across the 12 months
  const hisFilesList = useMemo(() => {
    const list: HisFileItem[] = [];
    for (const m of HIS_MONTHS_CATALOG) {
      const item = monthlySlots[m.month];
      if (item) list.push(item);
    }
    return list;
  }, [monthlySlots]);

  const availableHisHeaders = useMemo(() => {
    const set = new Set<string>();
    for (const file of hisFilesList) {
      for (const h of file.headers) {
        if (h) set.add(h);
      }
    }
    return Array.from(set);
  }, [hisFilesList]);

  const mastersReady = useMemo(() => areAllMastersReady(masters), [masters]);
  const hasCriticalErrors = useMemo(
    () => hasCriticalValidationErrors(validationResults),
    [validationResults]
  );

  const systemState: SystemOverallState = useMemo(() => {
    if (isProcessing || isValidating) return 'Procesando';
    if (consolidatedResult) return 'Consolidado generado';
    if (hisFilesList.length === 0 && !mastersReady) return 'Sin archivos';
    if (!mastersReady) return 'Maestros incompletos';
    if (validationResults.length === 0) return 'Validación pendiente';
    if (hasCriticalErrors) return 'Validación con errores críticos';
    if (validationResults.some((v) => v.severity === 'AMBAR')) {
      return 'Validación con advertencias';
    }
    return 'Listo para consolidar';
  }, [
    isProcessing,
    isValidating,
    consolidatedResult,
    hisFilesList.length,
    mastersReady,
    validationResults,
    hasCriticalErrors,
  ]);

  const assignAndInspectMonthSlot = useCallback(
    async (targetMonth: number, targetYear: number, file: File, source: 'local' | 'drive') => {
      const ext = getFileExtension(file.name);
      const validFormat = isSupportedSpreadsheetOrFlatFile(file.name);
      const monthInfo = getMonthCatalogEntry(targetMonth);
      const { period, periodKey } = buildPeriodStrings(targetYear, targetMonth);
      const itemId = `his_${targetYear}_${targetMonth}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      const detectedFromName = detectMonthYearFromFilename(file.name);
      if (detectedFromName && detectedFromName.month !== targetMonth) {
        const wrongMonthLabel = getMonthCatalogEntry(detectedFromName.month).label;
        setAppError(
          `El archivo "${file.name}" corresponde al mes de ${wrongMonthLabel} y no puede cargarse en el casillero de ${monthInfo.label}. Cárgalo en su mes correspondiente o usa el área de carga automática.`
        );
        return;
      }

      const initialItem: HisFileItem = {
        id: itemId,
        file,
        name: file.name,
        sizeBytes: file.size,
        extension: ext,
        source,
        period,
        periodKey,
        targetYear,
        targetMonth,
        delimiter: ',',
        headers: [],
        estimatedRows: 0,
        status: validFormat ? 'Cargando' : 'Error',
        isDuplicate: false,
        errorMessage: validFormat
          ? undefined
          : `Formato no compatible (${ext || 'sin extensión'}). Usa .csv, .txt, .xlsx, .xlsm o .xls.`,
        detectedColumns: {
          patientKey: '',
          personnelKey: '',
          registrarKey: '',
          dateKey: '',
          yearKey: '',
          monthKey: '',
        },
        addedAt: new Date().toISOString(),
      };

      setMonthlySlots((prev) => ({
        ...prev,
        [targetMonth]: initialItem,
      }));

      if (!validFormat) return;

      try {
        const inspected = await inspectHisFileInWorker(itemId, file);

        // Validate month inside file data against target slot
        if (inspected.detectedMonth && inspected.detectedMonth !== targetMonth) {
          const contentMonthLabel = getMonthCatalogEntry(inspected.detectedMonth).label;
          setMonthlySlots((prev) => {
            const current = prev[targetMonth];
            if (!current || current.id !== itemId) return prev;
            return {
              ...prev,
              [targetMonth]: {
                ...current,
                headers: inspected.headers,
                delimiter: inspected.delimiter,
                estimatedRows: inspected.estimatedRows,
                detectedColumns: inspected.detectedColumns,
                status: 'Error',
                errorMessage: `Los datos internos pertenecen a ${contentMonthLabel} y no coinciden con ${monthInfo.label}.`,
              },
            };
          });
          setAppError(
            `Error de validación mensual: "${file.name}" contiene registros de ${contentMonthLabel}, pero intentaste cargarlo en ${monthInfo.label}.`
          );
          return;
        }

        const resolvedYear = detectedFromName?.year ?? inspected.detectedYear ?? targetYear;
        const resolvedPeriods = buildPeriodStrings(resolvedYear, targetMonth);

        setMonthlySlots((prev) => {
          const current = prev[targetMonth];
          if (!current || current.id !== itemId) return prev;
          return {
            ...prev,
            [targetMonth]: {
              ...current,
              headers: inspected.headers,
              delimiter: inspected.delimiter,
              estimatedRows: inspected.estimatedRows,
              detectedColumns: inspected.detectedColumns,
              targetYear: resolvedYear,
              targetMonth,
              period: resolvedPeriods.period,
              periodKey: resolvedPeriods.periodKey,
              status: 'Cargado',
            },
          };
        });

        setMapping((prev) => ({
          ...prev,
          hisPatientColumn: prev.hisPatientColumn || inspected.detectedColumns.patientKey,
          hisPersonnelColumn: prev.hisPersonnelColumn || inspected.detectedColumns.personnelKey,
          hisRegistrarColumn: prev.hisRegistrarColumn || inspected.detectedColumns.registrarKey,
          hisDateColumn: prev.hisDateColumn || inspected.detectedColumns.dateKey,
          hisYearColumn: prev.hisYearColumn || inspected.detectedColumns.yearKey,
          hisMonthColumn: prev.hisMonthColumn || inspected.detectedColumns.monthKey,
        }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo leer el archivo nominal.';
        setMonthlySlots((prev) => {
          const current = prev[targetMonth];
          if (!current || current.id !== itemId) return prev;
          return {
            ...prev,
            [targetMonth]: {
              ...current,
              status: 'Error',
              errorMessage: msg,
            },
          };
        });
      }
    },
    []
  );

  const handleAssignFileToMonth = useCallback(
    async (month: number, file: File, source: 'local' | 'drive') => {
      setAppError(null);
      setAppInfo(null);
      setConsolidatedResult(null);
      setValidationResults([]);
      await assignAndInspectMonthSlot(month, nominalYear, file, source);
    },
    [assignAndInspectMonthSlot, nominalYear]
  );

  const handleBulkAddNominalFiles = useCallback(
    async (files: File[], source: 'local' | 'drive') => {
      setAppError(null);
      setAppInfo(null);
      setConsolidatedResult(null);
      setValidationResults([]);

      const unidentified: string[] = [];
      let activeYear = nominalYear;

      for (const file of files) {
        if (!isSupportedSpreadsheetOrFlatFile(file.name)) {
          unidentified.push(`${file.name} (formato no compatible)`);
          continue;
        }

        const fromName = detectMonthYearFromFilename(file.name);
        if (fromName) {
          if (fromName.year && hisFilesList.length === 0 && fromName.year !== activeYear) {
            activeYear = fromName.year;
            setNominalYear(fromName.year);
          }
          await assignAndInspectMonthSlot(
            fromName.month,
            fromName.year ?? activeYear,
            file,
            source
          );
          continue;
        }

        // Inspect file headers/rows to resolve month automatically
        try {
          const probeId = `probe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const inspected = await inspectHisFileInWorker(probeId, file);
          if (inspected.detectedMonth && inspected.detectedMonth >= 1 && inspected.detectedMonth <= 12) {
            const yr = inspected.detectedYear ?? activeYear;
            await assignAndInspectMonthSlot(inspected.detectedMonth, yr, file, source);
          } else {
            unidentified.push(file.name);
          }
        } catch {
          unidentified.push(file.name);
        }
      }

      if (unidentified.length > 0) {
        setAppError(
          `No se pudo identificar automáticamente el mes de: ${unidentified.join(
            ', '
          )}. Cárgalos directamente en el casillero del mes correspondiente.`
        );
      }
    },
    [assignAndInspectMonthSlot, hisFilesList.length, nominalYear]
  );

  const handleClearMonth = (month: number) => {
    setMonthlySlots((prev) => ({
      ...prev,
      [month]: null,
    }));
    setConsolidatedResult(null);
    setValidationResults([]);
  };

  const handleClearAllMonths = () => {
    setMonthlySlots(createEmptyMonthlySlots());
    setConsolidatedResult(null);
    setValidationResults([]);
    setProgress(INITIAL_PROGRESS);
    setAppError(null);
    setAppInfo(null);
  };

  const handleChangeNominalYear = (year: number) => {
    setNominalYear(year);
    setMonthlySlots((prev) => {
      const next = { ...prev };
      for (const m of HIS_MONTHS_CATALOG) {
        const item = next[m.month];
        if (item) {
          const { period, periodKey } = buildPeriodStrings(year, m.month);
          next[m.month] = {
            ...item,
            targetYear: year,
            period,
            periodKey,
          };
        }
      }
      return next;
    });
    setValidationResults([]);
    setConsolidatedResult(null);
  };

  const handleSelectMasterFile = useCallback(
    async (masterType: MasterType, file: File, source: 'local' | 'drive') => {
      setAppError(null);
      setAppInfo(null);
      setConsolidatedResult(null);
      setValidationResults([]);

      const validFormat = isSupportedSpreadsheetOrFlatFile(file.name);
      if (!validFormat) {
        setMasters((prev) => ({
          ...prev,
          [masterType]: {
            ...prev[masterType],
            file,
            actualName: file.name,
            sizeBytes: file.size,
            source,
            status: 'Error',
            issues: [
              `Formato no compatible para ${prev[masterType].expectedName}. Usa .csv, .txt, .xlsx, .xlsm o .xls.`,
            ],
          },
        }));
        return;
      }

      setMasters((prev) => ({
        ...prev,
        [masterType]: {
          ...prev[masterType],
          file,
          actualName: file.name,
          sizeBytes: file.size,
          source,
          status: 'Cargando',
          issues: [],
          infoNotes: [],
        },
      }));

      try {
        const loaded = await loadMasterInWorker(masterType, file);
        const hasFatal = loaded.recordCount === 0 || !loaded.keyColumn;

        setMasters((prev) => ({
          ...prev,
          [masterType]: {
            ...prev[masterType],
            status: hasFatal ? 'Error' : 'Listo',
            headers: loaded.headers,
            delimiter: loaded.delimiter,
            recordCount: loaded.recordCount,
            uniqueCount: loaded.uniqueCount,
            keyColumn: loaded.keyColumn,
            duplicateKeyCount: loaded.duplicateKeyCount,
            exactDuplicateCount: loaded.exactDuplicateCount,
            historyDuplicateCount: loaded.historyDuplicateCount,
            emptyKeyCount: loaded.emptyKeyCount,
            malformedRowCount: loaded.malformedRowCount,
            issues: loaded.issues,
            infoNotes: loaded.infoNotes,
            updatedAt: new Date().toISOString(),
          },
        }));
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'No se pudo procesar el archivo maestro.';
        setMasters((prev) => ({
          ...prev,
          [masterType]: {
            ...prev[masterType],
            status: 'Error',
            issues: [msg],
            infoNotes: [],
          },
        }));
      }
    },
    []
  );

  const handleLoadCatalogWorkbook = useCallback(async (file: File) => {
    setAppError(null);
    setConsolidatedResult(null);
    setIsCatalogWorkbookLoading(true);
    setCatalogWorkbookSummary(null);
    try {
      const res = await loadCatalogWorkbookInWorker(file);
      setCatalogWorkbookSummary(res);
      setOptionalCatalogs((prev) => {
        const next = { ...prev };
        for (const loaded of res.loadedCatalogs) {
          next[loaded.catalogType] = {
            ...next[loaded.catalogType],
            fileName: res.fileName,
            sheetName: loaded.sheetName,
            sizeBytes: res.sizeBytes,
            status: 'Listo',
            recordCount: loaded.recordCount,
            keyColumn: loaded.keyColumn,
            errorMessage: undefined,
          };
        }
        return next;
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo leer el archivo Excel de catálogos.';
      setAppError(msg);
    } finally {
      setIsCatalogWorkbookLoading(false);
    }
  }, []);

  const handleBulkDropMasters = useCallback(
    (files: File[]) => {
      const hisCandidates: File[] = [];
      const catalogWorkbooks: File[] = [];
      const unmatched: string[] = [];
      for (const file of files) {
        const inferred = inferMasterTypeFromFilename(file.name);
        if (inferred) {
          handleSelectMasterFile(inferred, file, 'local');
        } else {
          const lower = file.name.toLowerCase();
          if (
            lower.includes('nominal') ||
            lower.includes('trama') ||
            (lower.includes('his') && !lower.includes('catalog') && !lower.includes('maestro'))
          ) {
            hisCandidates.push(file);
          } else if (isExcelSpreadsheetFile(file.name)) {
            catalogWorkbooks.push(file);
          } else {
            unmatched.push(file.name);
          }
        }
      }
      if (hisCandidates.length > 0) {
        handleBulkAddNominalFiles(hisCandidates, 'local');
      }
      if (catalogWorkbooks.length > 0) {
        for (const wb of catalogWorkbooks) {
          handleLoadCatalogWorkbook(wb);
        }
      }
      if (unmatched.length > 0) {
        setAppError(
          `No se pudo identificar automáticamente a qué maestro corresponde(n): ${unmatched.join(
            ', '
          )}. Cárgalos desde la fila específica correspondiente.`
        );
      }
    },
    [handleSelectMasterFile, handleBulkAddNominalFiles, handleLoadCatalogWorkbook]
  );

  const handleClearMaster = async (masterType: MasterType) => {
    await clearMasterInWorker(masterType);
    const initial = createInitialMastersState();
    setMasters((prev) => ({
      ...prev,
      [masterType]: initial[masterType],
    }));
    setConsolidatedResult(null);
    setValidationResults([]);
  };

  const handleSelectOptionalCatalog = useCallback(
    async (catalogType: OptionalCatalogType, file: File) => {
      setAppError(null);
      setConsolidatedResult(null);
      setOptionalCatalogs((prev) => ({
        ...prev,
        [catalogType]: {
          ...prev[catalogType],
          fileName: file.name,
          sheetName: null,
          sizeBytes: file.size,
          status: 'Cargando',
          errorMessage: undefined,
        },
      }));
      try {
        const res = await loadOptionalCatalogInWorker(catalogType, file);
        setOptionalCatalogs((prev) => ({
          ...prev,
          [catalogType]: {
            ...prev[catalogType],
            status: 'Listo',
            sheetName: res.sheetName ?? null,
            recordCount: res.recordCount,
            keyColumn: res.keyColumn,
          },
        }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo cargar el catálogo.';
        setOptionalCatalogs((prev) => ({
          ...prev,
          [catalogType]: {
            ...prev[catalogType],
            status: 'Error',
            errorMessage: msg,
          },
        }));
      }
    },
    []
  );

  const handleClearOptionalCatalog = async (catalogType: OptionalCatalogType) => {
    await clearOptionalCatalogInWorker(catalogType);
    const initial = createInitialOptionalCatalogsState();
    setOptionalCatalogs((prev) => ({
      ...prev,
      [catalogType]: initial[catalogType],
    }));
    setConsolidatedResult(null);
  };

  const handleRunValidation = useCallback(async () => {
    setAppError(null);
    setIsValidating(true);
    try {
      const validHisFiles = hisFilesList.filter((f) => f.status !== 'Error');
      const results = await runValidationInWorker(validHisFiles, mapping, setProgress);
      setValidationResults(results);
      setProgress(INITIAL_PROGRESS);

      // Update status transitions (Cargado -> Validado or Error per file)
      const filesWithCriticalStructureError = new Set(
        results
          .filter((r) => r.severity === 'ROJO' && r.category !== 'Maestros')
          .map((r) => r.targetFile)
      );

      setMonthlySlots((prev) => {
        const next = { ...prev };
        for (const m of HIS_MONTHS_CATALOG) {
          const slot = next[m.month];
          if (!slot || slot.status === 'Error' || slot.status === 'Cargando' || slot.status === 'Procesado') {
            continue;
          }
          if (filesWithCriticalStructureError.has(slot.name)) {
            next[m.month] = { ...slot, status: 'Error' };
          } else {
            next[m.month] = { ...slot, status: 'Validado' };
          }
        }
        return next;
      });
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Error durante la validación.');
      setProgress(INITIAL_PROGRESS);
    } finally {
      setIsValidating(false);
    }
  }, [hisFilesList, mapping]);

  // Auto-run validation once files/masters settle
  useEffect(() => {
    const anyLoadingHis = hisFilesList.some((f) => f.status === 'Cargando');
    const anyLoadingMaster = Object.values(masters).some((m) => m.status === 'Cargando');
    if (anyLoadingHis || anyLoadingMaster || isProcessing) return;

    if (hisFilesList.length > 0 || mastersReady) {
      const timer = setTimeout(() => {
        handleRunValidation();
      }, 260);
      return () => clearTimeout(timer);
    }
  }, [hisFilesList.length, masters, mastersReady, mapping, isProcessing]);

  const executeMonthlyBatch = useCallback(
    async (
      entries: Array<{ item: HisFileItem; year: number; month: number }>,
      replaceKeys: Set<string>
    ) => {
      setAppError(null);
      setAppInfo(null);
      setIsProcessing(true);
      setConsolidatedResult(null);

      const activeMonthsSet = new Set(entries.map((e) => e.month));
      setMonthlySlots((prev) => {
        const next = { ...prev };
        for (const m of activeMonthsSet) {
          const slot = next[m];
          if (slot) next[m] = { ...slot, status: 'Procesando' };
        }
        return next;
      });

      try {
        const outcome = await runMonthlyBatchConsolidation(entries, mapping, validationResults, {
          replaceExistingPeriodKeys: replaceKeys,
          onProgress: setProgress,
          onMonthSaved: (saved) => {
            setStoredReports((prev) => {
              const filtered = prev.filter((r) => r.periodKey !== saved.periodKey);
              return [...filtered, saved].sort((a, b) =>
                a.year !== b.year ? b.year - a.year : a.month - b.month
              );
            });
          },
        });

        setConsolidatedResult(outcome.consolidatedResult);
        setLastProcessedAt(outcome.consolidatedResult.summary.generatedAt);
        setMonthlySlots((prev) => {
          const next = { ...prev };
          for (const m of activeMonthsSet) {
            const slot = next[m];
            if (slot) next[m] = { ...slot, status: 'Procesado' };
          }
          return next;
        });
        await refreshStoredReports();
        setAppInfo(
          `Consolidación completada para ${outcome.persistedReports.length} mes(es). Todos los reportes Excel se guardaron en el almacenamiento persistente.`
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Fallo durante la consolidación mensual de archivos HIS.';
        setAppError(msg);
        setProgress({ ...INITIAL_PROGRESS, phase: 'error' });
        setMonthlySlots((prev) => {
          const next = { ...prev };
          for (const m of activeMonthsSet) {
            const slot = next[m];
            if (slot && slot.status === 'Procesando') {
              next[m] = { ...slot, status: 'Validado' };
            }
          }
          return next;
        });
      } finally {
        setIsProcessing(false);
      }
    },
    [mapping, refreshStoredReports, validationResults]
  );

  const handleGenerateConsolidation = async () => {
    setAppError(null);
    setAppInfo(null);

    if (!mastersReady) {
      setAppError('Faltan archivos maestros obligatorios (Paciente, Personal y Registrador).');
      return;
    }

    const readyEntries = HIS_MONTHS_CATALOG.map((m) => monthlySlots[m.month])
      .filter(
        (item): item is HisFileItem =>
          item !== null && item.status !== 'Error' && item.status !== 'Cargando'
      )
      .map((item) => ({
        item,
        year: item.targetYear ?? nominalYear,
        month: item.targetMonth ?? 1,
      }));

    if (readyEntries.length === 0) {
      setAppError('Carga al menos un archivo nominal mensual válido antes de consolidar.');
      return;
    }

    const periodKeys = readyEntries.map(
      (e) => `${e.year}-${String(e.month).padStart(2, '0')}`
    );

    try {
      const conflicts = await checkExistingPeriodsConflict(periodKeys);
      if (conflicts.length > 0) {
        setReplaceConflicts(conflicts);
        setPendingBatchEntries(readyEntries);
        return;
      }
      await executeMonthlyBatch(readyEntries, new Set());
    } catch (err) {
      setAppError(
        err instanceof Error
          ? err.message
          : 'Error al verificar reportes existentes en almacenamiento local.'
      );
    }
  };

  const handleCancelReplaceModal = () => {
    setReplaceConflicts([]);
    setPendingBatchEntries(null);
    setAppInfo(
      'Operación cancelada. Los reportes existentes en Archivos Generados y Almacenados se conservaron intactos.'
    );
  };

  const handleConfirmReplaceModal = async () => {
    const entries = pendingBatchEntries;
    const keys = new Set(replaceConflicts.map((c) => c.periodKey));
    setReplaceConflicts([]);
    setPendingBatchEntries(null);
    if (entries) {
      await executeMonthlyBatch(entries, keys);
    }
  };

  const handleOpenDriveForMonth = (month: number) => {
    setDrivePickerMode('his');
    setDriveTargetMonth(month);
    setDrivePickerOpen(true);
  };

  const handleOpenDriveBulk = () => {
    setDrivePickerMode('his');
    setDriveTargetMonth(null);
    setDrivePickerOpen(true);
  };

  const handleOpenDriveForMaster = (masterType: MasterType) => {
    setDrivePickerMode(masterType);
    setDriveTargetMonth(null);
    setDrivePickerOpen(true);
  };

  const handleOpenDriveForOptionalCatalog = (catalogType: OptionalCatalogType) => {
    setDrivePickerMode(catalogType);
    setDriveTargetMonth(null);
    setDrivePickerOpen(true);
  };

  const handleOpenDriveForCatalogWorkbook = () => {
    setDrivePickerMode('catalog_workbook');
    setDriveTargetMonth(null);
    setDrivePickerOpen(true);
  };

  const handleDriveFilesImported = (files: File[], mode: DrivePickerTargetMode) => {
    if (mode === 'his') {
      if (driveTargetMonth !== null && files[0]) {
        handleAssignFileToMonth(driveTargetMonth, files[0], 'drive');
      } else {
        handleBulkAddNominalFiles(files, 'drive');
      }
    } else if (mode === 'catalog_workbook') {
      if (files[0]) {
        handleLoadCatalogWorkbook(files[0]);
      }
    } else if (mode === 'paciente' || mode === 'personal' || mode === 'registrador') {
      if (files[0]) {
        handleSelectMasterFile(mode, files[0], 'drive');
      }
    } else if (files[0]) {
      handleSelectOptionalCatalog(mode, files[0]);
    }
  };

  const handleConsultStoredPeriod = (year: number, month: number) => {
    setConsultasPreFilter({
      anio: String(year),
      mes: String(month),
    });
    setActiveModule('consultas');
  };

  const handleRequestReplaceMonthFromArchive = (year: number, month: number) => {
    const monthName = getMonthCatalogEntry(month).label;
    setNominalYear(year);
    setActiveModule('consolidador');
    setAppInfo(
      `Carga el nuevo archivo nominal para ${monthName} ${year} en la Sección 1. Al consolidar se solicitará confirmación explícita antes de reemplazar el reporte existente.`
    );
  };

  const hasAnyInputs =
    hisFilesList.length > 0 || Object.values(masters).some((m) => m.file !== null);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--gris-100)] text-[var(--gris-900)]">
      <Header
        systemState={systemState}
        lastProcessedAt={lastProcessedAt}
        appVersion={APP_VERSION}
        driveUser={driveUser}
        isDriveLoading={isDriveLoading}
        activeModule={activeModule}
        storedReportsCount={storedReports.length}
        onChangeModule={setActiveModule}
        onDriveSignIn={handleDriveSignIn}
        onDriveSignOut={handleDriveSignOut}
      />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {appError && (
          <div
            role="alert"
            className="his-card p-3.5 bg-[var(--rojo-100)] border-[var(--rojo-600)]/40 text-xs text-[var(--rojo-600)] flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{appError}</span>
            </div>
            <button
              type="button"
              onClick={() => setAppError(null)}
              className="p-1 hover:bg-black/5 rounded cursor-pointer"
              aria-label="Cerrar aviso de error"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {appInfo && (
          <div
            role="status"
            className="his-card p-3.5 bg-[var(--verde-100)] border-[var(--verde-600)]/30 text-xs text-[var(--verde-600)] flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{appInfo}</span>
            </div>
            <button
              type="button"
              onClick={() => setAppInfo(null)}
              className="p-1 hover:bg-black/5 rounded cursor-pointer"
              aria-label="Cerrar aviso informativo"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeModule === 'consolidador' && (
          <>
            <MonthlyNominalUploader
              selectedYear={nominalYear}
              monthlySlots={monthlySlots}
              disabled={isProcessing}
              onChangeYear={handleChangeNominalYear}
              onAssignFileToMonth={handleAssignFileToMonth}
              onBulkAddNominalFiles={handleBulkAddNominalFiles}
              onClearMonth={handleClearMonth}
              onClearAllMonths={handleClearAllMonths}
              onOpenGoogleDriveForMonth={handleOpenDriveForMonth}
              onOpenGoogleDriveBulk={handleOpenDriveBulk}
            />

            <MastersUploader
              masters={masters}
              optionalCatalogs={optionalCatalogs}
              disabled={isProcessing}
              isCatalogWorkbookLoading={isCatalogWorkbookLoading}
              catalogWorkbookSummary={catalogWorkbookSummary}
              onSelectMasterFile={handleSelectMasterFile}
              onBulkDropMasters={handleBulkDropMasters}
              onClearMaster={handleClearMaster}
              onOpenGoogleDriveForMaster={handleOpenDriveForMaster}
              onSelectOptionalCatalog={handleSelectOptionalCatalog}
              onClearOptionalCatalog={handleClearOptionalCatalog}
              onOpenGoogleDriveForOptionalCatalog={handleOpenDriveForOptionalCatalog}
              onLoadCatalogWorkbook={handleLoadCatalogWorkbook}
              onOpenGoogleDriveForCatalogWorkbook={handleOpenDriveForCatalogWorkbook}
            />

            <ValidationPanel
              results={validationResults}
              isValidating={isValidating}
              hasAnyInputs={hasAnyInputs}
              availableHisHeaders={availableHisHeaders}
              mapping={mapping}
              onUpdateMapping={(next) => {
                setMapping(next);
                setConsolidatedResult(null);
              }}
              onRunValidation={handleRunValidation}
            />

            <ProcessingPanel
              hasHisFiles={hisFilesList.some(
                (f) => f.status !== 'Error' && f.status !== 'Cargando'
              )}
              allMastersReady={mastersReady}
              hasCriticalErrors={hasCriticalErrors}
              isValidationReady={validationResults.length > 0 && !isValidating}
              isProcessing={isProcessing}
              progress={progress}
              onGenerateConsolidation={handleGenerateConsolidation}
            />

            <ResultsPanel
              result={consolidatedResult}
              storedReports={storedReports}
              onOpenStoredArchives={() => setActiveModule('archivos')}
            />
          </>
        )}

        {activeModule === 'archivos' && (
          <StoredArchivesSection
            reports={storedReports}
            isLoading={isLoadingStored}
            onRefreshReports={refreshStoredReports}
            onConsultPeriod={handleConsultStoredPeriod}
            onRequestReplaceMonth={handleRequestReplaceMonthFromArchive}
          />
        )}

        {activeModule === 'consultas' && (
          <ConsultasAtencionesModule
            storedReports={storedReports}
            initialFilters={consultasPreFilter}
            onGoToConsolidador={() => setActiveModule('consolidador')}
          />
        )}
      </main>

      <footer className="border-t border-[var(--gris-300)] bg-white py-4 mt-8">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--gris-600)]">
          <span>
            Consolidador Web HIS-MINSA · Procesamiento independiente 100% local en navegador
          </span>
          <span>
            Los datos clínicos, reportes guardados y consultas se procesan localmente sin enviar información a servidores externos.
          </span>
        </div>
      </footer>

      <ReplaceConfirmationModal
        isOpen={replaceConflicts.length > 0}
        conflicts={replaceConflicts}
        onCancel={handleCancelReplaceModal}
        onConfirmReplace={handleConfirmReplaceModal}
      />

      <GoogleDrivePicker
        isOpen={drivePickerOpen}
        mode={drivePickerMode}
        targetMonth={driveTargetMonth}
        driveUser={driveUser}
        hasAccessToken={hasDriveToken}
        isAuthLoading={isDriveLoading}
        authError={driveAuthError}
        onRequestSignIn={handleDriveSignIn}
        onAuthExpired={() => setHasDriveToken(false)}
        onClose={() => {
          setDrivePickerOpen(false);
          setDriveTargetMonth(null);
        }}
        onFilesImported={handleDriveFilesImported}
      />
    </div>
  );
}

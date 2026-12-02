import type {
  AttentionRecordRow,
  AttentionSearchFilters,
  FilterCatalogOptions,
  MonthlyReportFilePart,
  PatientSearchResult,
  PatientSortField,
  PeriodRelationalFacet,
  SortDirection,
  StoredMonthlyReportMetadata,
  StoredPatientSummary,
  StoredReportVersionRecord,
} from '../types/his.types';
import { buildNormalizedHeaderIndexMap, findColumnIndex } from './minsaSchema';

const DB_NAME = 'HIS_CONSOLIDADOR_PERSISTENT_DB';
const DB_VERSION = 1;

const STORE_MONTHLY_REPORTS = 'monthly_reports';
const STORE_REPORT_VERSIONS = 'report_versions';
const STORE_REPORT_BLOBS = 'report_blobs';
const STORE_PATIENT_SUMMARIES = 'patient_summaries';
const STORE_ATTENTION_CHUNKS = 'attention_chunks';
const STORE_FILTER_FACETS = 'filter_facets';

export const ATTENTION_CHUNK_BUCKETS = 64;

export interface StoredReportBlobRecord {
  blobId: string;
  periodKey: string;
  version: number;
  kind: 'vertical' | 'horizontal' | 'combined' | 'observed' | 'errors';
  partIndex: number;
  fileName: string;
  dataRowCount: number;
  excelTotalRows: number;
  blob: Blob;
}

export interface StoredAttentionChunkRecord {
  chunkId: string; // `${periodKey}__b${bucket}`
  periodKey: string;
  bucket: number;
  headers: string[];
  compressed: boolean;
  payload: ArrayBuffer; // gzip or utf-8 json of rows grouped or flat
  rowCount: number;
}

export interface StoredFilterFacetRecord {
  periodKey: string;
  year: string;
  month: number;
  days?: string[];
  microReds: string[];
  establecimientos: string[];
  upss: string[];
  microRedToEstabs?: Record<string, string[]>;
  estabToUpss?: Record<string, string[]>;
  microRedToUpss?: Record<string, string[]>;
}

export interface MonthlyPackageToPersist {
  metadata: StoredMonthlyReportMetadata;
  blobs: StoredReportBlobRecord[];
  patientSummaries: StoredPatientSummary[];
  attentionChunks: StoredAttentionChunkRecord[];
  facets: StoredFilterFacetRecord;
}

function normalizeSearchToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function hashBucketForPatient(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % ATTENTION_CHUNK_BUCKETS;
}

export async function compressJsonPayload(obj: unknown): Promise<{
  compressed: boolean;
  payload: ArrayBuffer;
}> {
  const jsonText = JSON.stringify(obj);
  const rawBytes = new TextEncoder().encode(jsonText);

  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('gzip');
      const writer = cs.writable.getWriter();
      const reader = cs.readable.getReader();
      const chunks: Uint8Array[] = [];
      let totalLen = 0;

      const drain = (async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            chunks.push(value);
            totalLen += value.byteLength;
          }
        }
      })();

      await writer.write(rawBytes);
      await writer.close();
      await drain;

      const out = new Uint8Array(totalLen);
      let pos = 0;
      for (const ch of chunks) {
        out.set(ch, pos);
        pos += ch.byteLength;
      }
      return { compressed: true, payload: out.buffer };
    } catch {
      // fallback to uncompressed json
    }
  }

  return { compressed: false, payload: rawBytes.buffer };
}

export async function decompressJsonPayload<T>(
  payload: ArrayBuffer,
  compressed: boolean
): Promise<T> {
  if (compressed && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let totalLen = 0;

    const drain = (async () => {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          chunks.push(value);
          totalLen += value.byteLength;
        }
      }
    })();

    await writer.write(new Uint8Array(payload));
    await writer.close();
    await drain;

    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const ch of chunks) {
      out.set(ch, pos);
      pos += ch.byteLength;
    }
    const text = new TextDecoder().decode(out);
    return JSON.parse(text) as T;
  }

  const text = new TextDecoder().decode(new Uint8Array(payload));
  return JSON.parse(text) as T;
}

function openHisDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('El navegador no soporta IndexedDB para almacenamiento persistente.'));
      return;
    }

    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains(STORE_MONTHLY_REPORTS)) {
        const store = db.createObjectStore(STORE_MONTHLY_REPORTS, { keyPath: 'periodKey' });
        store.createIndex('by_year', 'year', { unique: false });
        store.createIndex('by_generatedAt', 'generatedAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_REPORT_VERSIONS)) {
        const store = db.createObjectStore(STORE_REPORT_VERSIONS, { keyPath: 'versionId' });
        store.createIndex('by_periodKey', 'periodKey', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_REPORT_BLOBS)) {
        const store = db.createObjectStore(STORE_REPORT_BLOBS, { keyPath: 'blobId' });
        store.createIndex('by_periodKey', 'periodKey', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_PATIENT_SUMMARIES)) {
        const store = db.createObjectStore(STORE_PATIENT_SUMMARIES, { keyPath: 'id' });
        store.createIndex('by_periodKey', 'periodKey', { unique: false });
        store.createIndex('by_dni', 'dni', { unique: false });
        store.createIndex('by_anio_mes', ['anio', 'mes'], { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_ATTENTION_CHUNKS)) {
        const store = db.createObjectStore(STORE_ATTENTION_CHUNKS, { keyPath: 'chunkId' });
        store.createIndex('by_periodKey', 'periodKey', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_FILTER_FACETS)) {
        db.createObjectStore(STORE_FILTER_FACETS, { keyPath: 'periodKey' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error('No se pudo abrir la base de datos local persistente.'));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error en operación de IndexedDB.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Error en transacción de IndexedDB.'));
    tx.onabort = () => reject(tx.error || new Error('Transacción de IndexedDB abortada.'));
  });
}

async function deleteByPeriodIndex(
  db: IDBDatabase,
  storeName: string,
  periodKey: string
): Promise<void> {
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  const index = store.index('by_periodKey');
  const keys = await requestToPromise(index.getAllKeys(IDBKeyRange.only(periodKey)));
  for (const key of keys) {
    store.delete(key);
  }
  await transactionDone(tx);
}

export async function getAllStoredMonthlyReports(): Promise<StoredMonthlyReportMetadata[]> {
  const db = await openHisDatabase();
  const tx = db.transaction(STORE_MONTHLY_REPORTS, 'readonly');
  const all = await requestToPromise<StoredMonthlyReportMetadata[]>(
    tx.objectStore(STORE_MONTHLY_REPORTS).getAll()
  );
  await transactionDone(tx);
  return all.sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    return a.month - b.month;
  });
}

export async function getStoredReportVersions(
  periodKey: string
): Promise<StoredReportVersionRecord[]> {
  const db = await openHisDatabase();
  const tx = db.transaction(STORE_REPORT_VERSIONS, 'readonly');
  const index = tx.objectStore(STORE_REPORT_VERSIONS).index('by_periodKey');
  const list = await requestToPromise<StoredReportVersionRecord[]>(
    index.getAll(IDBKeyRange.only(periodKey))
  );
  await transactionDone(tx);
  return list.sort((a, b) => b.version - a.version);
}

export async function checkExistingPeriodsConflict(
  periodKeys: string[]
): Promise<StoredMonthlyReportMetadata[]> {
  const existing = await getAllStoredMonthlyReports();
  const map = new Map(existing.map((e) => [e.periodKey, e]));
  const conflicts: StoredMonthlyReportMetadata[] = [];
  for (const pk of periodKeys) {
    const found = map.get(pk);
    if (found) conflicts.push(found);
  }
  return conflicts;
}

export async function saveMonthlyConsolidationPackage(
  pkg: MonthlyPackageToPersist,
  options: { intentionalReplace: boolean }
): Promise<StoredMonthlyReportMetadata> {
  const db = await openHisDatabase();
  const periodKey = pkg.metadata.periodKey;

  // Check if current period already exists
  const readTx = db.transaction(STORE_MONTHLY_REPORTS, 'readonly');
  const existing = await requestToPromise<StoredMonthlyReportMetadata | undefined>(
    readTx.objectStore(STORE_MONTHLY_REPORTS).get(periodKey)
  );
  await transactionDone(readTx);

  if (existing && !options.intentionalReplace) {
    throw new Error(
      `YA EXISTE UN REPORTE PARA EL PERÍODO ${existing.monthName} ${existing.year}. Se requiere confirmación explícita para reemplazarlo.`
    );
  }

  let nextVersion = 1;
  let previousVersionsCount = 0;
  let replacedAt: string | undefined;

  if (existing) {
    nextVersion = existing.version + 1;
    replacedAt = new Date().toISOString();

    const verTx = db.transaction(STORE_REPORT_VERSIONS, 'readwrite');
    const verIndex = verTx.objectStore(STORE_REPORT_VERSIONS).index('by_periodKey');
    const existingVers = await requestToPromise<StoredReportVersionRecord[]>(
      verIndex.getAll(IDBKeyRange.only(periodKey))
    );

    const archivedSnapshot: StoredReportVersionRecord = {
      versionId: `${periodKey}__v${existing.version}`,
      periodKey,
      version: existing.version,
      generatedAt: existing.generatedAt,
      archivedAt: replacedAt,
      sourceFileName: existing.sourceFileName,
      verticalRowCount: existing.verticalRowCount,
      horizontalRowCount: existing.horizontalRowCount,
      observedCount: existing.observedCount,
      errorCount: existing.errorCount,
      verticalFileName: existing.verticalFileName,
      horizontalFileName: existing.horizontalFileName,
      combinedFileName: existing.combinedFileName,
      verticalParts: existing.verticalParts,
      horizontalParts: existing.horizontalParts,
      combinedParts: existing.combinedParts,
    };
    verTx.objectStore(STORE_REPORT_VERSIONS).put(archivedSnapshot);
    await transactionDone(verTx);
    previousVersionsCount = existingVers.length + 1;

    // Preserve previous version blobs if possible (tag versioned blobIds don't collide because blobId includes version!)
    // Clean up only searchable chunks & patient summaries for this periodKey before writing the updated ones
    await deleteByPeriodIndex(db, STORE_PATIENT_SUMMARIES, periodKey);
    await deleteByPeriodIndex(db, STORE_ATTENTION_CHUNKS, periodKey);
  }

  const finalMeta: StoredMonthlyReportMetadata = {
    ...pkg.metadata,
    version: nextVersion,
    replacedAt,
    previousVersionsCount,
  };

  // Write metadata + facets
  {
    const tx = db.transaction([STORE_MONTHLY_REPORTS, STORE_FILTER_FACETS], 'readwrite');
    tx.objectStore(STORE_MONTHLY_REPORTS).put(finalMeta);
    tx.objectStore(STORE_FILTER_FACETS).put(pkg.facets);
    await transactionDone(tx);
  }

  // Write searchable patient summaries in batches
  const SUMMARY_BATCH = 2_000;
  for (let i = 0; i < pkg.patientSummaries.length; i += SUMMARY_BATCH) {
    const slice = pkg.patientSummaries.slice(i, i + SUMMARY_BATCH);
    const tx = db.transaction(STORE_PATIENT_SUMMARIES, 'readwrite');
    const store = tx.objectStore(STORE_PATIENT_SUMMARIES);
    for (const item of slice) {
      store.put(item);
    }
    await transactionDone(tx);
  }

  // Write compressed attention chunks (batched cleanly)
  const CHUNK_BATCH = 8;
  for (let i = 0; i < pkg.attentionChunks.length; i += CHUNK_BATCH) {
    const slice = pkg.attentionChunks.slice(i, i + CHUNK_BATCH);
    const tx = db.transaction(STORE_ATTENTION_CHUNKS, 'readwrite');
    const store = tx.objectStore(STORE_ATTENTION_CHUNKS);
    for (const chunk of slice) {
      store.put(chunk);
    }
    await transactionDone(tx);
  }

  // Write binary Excel report blobs (update version to nextVersion)
  for (const blobRec of pkg.blobs) {
    const versionedRecord: StoredReportBlobRecord = {
      ...blobRec,
      blobId: `${periodKey}__v${nextVersion}__${blobRec.kind}__p${blobRec.partIndex}`,
      version: nextVersion,
    };
    try {
      const tx = db.transaction(STORE_REPORT_BLOBS, 'readwrite');
      tx.objectStore(STORE_REPORT_BLOBS).put(versionedRecord);
      await transactionDone(tx);
    } catch (err) {
      // If disk quota is tight due to older archived versions, prune previous version blobs for this period and retry
      const oldBlobsTx = db.transaction(STORE_REPORT_BLOBS, 'readwrite');
      const oldIndex = oldBlobsTx.objectStore(STORE_REPORT_BLOBS).index('by_periodKey');
      const oldKeys = await requestToPromise(oldIndex.getAllKeys(IDBKeyRange.only(periodKey)));
      for (const k of oldKeys) {
        if (!String(k).includes(`__v${nextVersion}__`)) {
          oldBlobsTx.objectStore(STORE_REPORT_BLOBS).delete(k);
        }
      }
      await transactionDone(oldBlobsTx);

      const retryTx = db.transaction(STORE_REPORT_BLOBS, 'readwrite');
      retryTx.objectStore(STORE_REPORT_BLOBS).put(versionedRecord);
      await transactionDone(retryTx).catch(() => {
        throw err;
      });
    }
  }

  return finalMeta;
}

export async function getStoredReportBlob(
  periodKey: string,
  version: number,
  kind: StoredReportBlobRecord['kind'],
  partIndex = 1
): Promise<StoredReportBlobRecord | null> {
  const db = await openHisDatabase();
  const blobId = `${periodKey}__v${version}__${kind}__p${partIndex}`;
  const tx = db.transaction(STORE_REPORT_BLOBS, 'readonly');
  const rec = await requestToPromise<StoredReportBlobRecord | undefined>(
    tx.objectStore(STORE_REPORT_BLOBS).get(blobId)
  );
  await transactionDone(tx);
  return rec ?? null;
}

export async function getAllPartsForStoredReport(
  periodKey: string,
  version: number,
  kind: StoredReportBlobRecord['kind']
): Promise<StoredReportBlobRecord[]> {
  const db = await openHisDatabase();
  const tx = db.transaction(STORE_REPORT_BLOBS, 'readonly');
  const index = tx.objectStore(STORE_REPORT_BLOBS).index('by_periodKey');
  const allForPeriod = await requestToPromise<StoredReportBlobRecord[]>(
    index.getAll(IDBKeyRange.only(periodKey))
  );
  await transactionDone(tx);
  return allForPeriod
    .filter((b) => b.version === version && b.kind === kind)
    .sort((a, b) => a.partIndex - b.partIndex);
}

export async function deleteStoredPeriodExplicitly(periodKey: string): Promise<void> {
  const db = await openHisDatabase();
  const tx = db.transaction([STORE_MONTHLY_REPORTS, STORE_FILTER_FACETS], 'readwrite');
  tx.objectStore(STORE_MONTHLY_REPORTS).delete(periodKey);
  tx.objectStore(STORE_FILTER_FACETS).delete(periodKey);
  await transactionDone(tx);

  await deleteByPeriodIndex(db, STORE_REPORT_VERSIONS, periodKey);
  await deleteByPeriodIndex(db, STORE_REPORT_BLOBS, periodKey);
  await deleteByPeriodIndex(db, STORE_PATIENT_SUMMARIES, periodKey);
  await deleteByPeriodIndex(db, STORE_ATTENTION_CHUNKS, periodKey);
}

export async function getStoredPreviewRowsPage(
  periodKey: string,
  page: number,
  pageSize: number
): Promise<{ headers: string[]; rows: string[][]; totalRows: number }> {
  const db = await openHisDatabase();
  const metaTx = db.transaction(STORE_MONTHLY_REPORTS, 'readonly');
  const meta = await requestToPromise<StoredMonthlyReportMetadata | undefined>(
    metaTx.objectStore(STORE_MONTHLY_REPORTS).get(periodKey)
  );
  await transactionDone(metaTx);

  if (!meta) {
    return { headers: [], rows: [], totalRows: 0 };
  }

  const startOffset = Math.max(0, (page - 1) * pageSize);
  const endOffset = startOffset + pageSize;
  const collected: string[][] = [];
  let cursorRow = 0;

  for (let b = 0; b < ATTENTION_CHUNK_BUCKETS; b++) {
    const chunkId = `${periodKey}__b${b}`;
    const tx = db.transaction(STORE_ATTENTION_CHUNKS, 'readonly');
    const chunk = await requestToPromise<StoredAttentionChunkRecord | undefined>(
      tx.objectStore(STORE_ATTENTION_CHUNKS).get(chunkId)
    );
    await transactionDone(tx);

    if (!chunk || chunk.rowCount === 0) continue;

    if (cursorRow + chunk.rowCount <= startOffset) {
      cursorRow += chunk.rowCount;
      continue;
    }

    const decodedRows = await decompressJsonPayload<string[][]>(chunk.payload, chunk.compressed);
    for (let r = 0; r < decodedRows.length; r++) {
      const globalIdx = cursorRow + r;
      if (globalIdx >= startOffset && globalIdx < endOffset) {
        collected.push(decodedRows[r]);
      }
      if (collected.length >= pageSize) break;
    }
    cursorRow += chunk.rowCount;
    if (collected.length >= pageSize) break;
  }

  return {
    headers: meta.consolidatedHeaders,
    rows: collected,
    totalRows: meta.verticalRowCount,
  };
}

export async function getStoredFilterFacets(): Promise<FilterCatalogOptions> {
  const periodFacets = await getStoredRelationalFacets();
  return computeCascadingFilterOptions(periodFacets, {
    anio: '',
    mes: '',
    microRed: '',
    establecimiento: '',
  });
}

async function backfillRelationalFacetForPeriod(
  db: IDBDatabase,
  existingFacet: StoredFilterFacetRecord
): Promise<PeriodRelationalFacet> {
  const daysSet = new Set<string>(existingFacet.days ?? []);
  const microSet = new Set<string>(existingFacet.microReds ?? []);
  const estabSet = new Set<string>(existingFacet.establecimientos ?? []);
  const upsSet = new Set<string>(existingFacet.upss ?? []);
  const microToEstab = new Map<string, Set<string>>();
  const estabToUps = new Map<string, Set<string>>();
  const microToUps = new Map<string, Set<string>>();

  const addRel = (map: Map<string, Set<string>>, k: string, v: string) => {
    if (!k || !v) return;
    let s = map.get(k);
    if (!s) {
      s = new Set<string>();
      map.set(k, s);
    }
    s.add(v);
  };

  const txChunks = db.transaction(STORE_ATTENTION_CHUNKS, 'readonly');
  const idx = txChunks.objectStore(STORE_ATTENTION_CHUNKS).index('by_periodKey');
  const chunks = await requestToPromise<StoredAttentionChunkRecord[]>(
    idx.getAll(IDBKeyRange.only(existingFacet.periodKey))
  );
  await transactionDone(txChunks);

  for (const chunk of chunks) {
    const ext = buildRowExtractor(chunk.headers);
    const rows = await decompressJsonPayload<string[][]>(chunk.payload, chunk.compressed);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const dia = ext.dia >= 0 ? (row[ext.dia] ?? '').trim() : '';
      const micro = ext.descripcionMicroRed >= 0 ? (row[ext.descripcionMicroRed] ?? '').trim() : '';
      const estab =
        (ext.nombreEstablecimiento >= 0 ? (row[ext.nombreEstablecimiento] ?? '').trim() : '') ||
        (ext.codigoUnico >= 0 ? (row[ext.codigoUnico] ?? '').trim() : '') ||
        (ext.idEstablecimiento >= 0 ? (row[ext.idEstablecimiento] ?? '').trim() : '');
      const ups =
        (ext.descripcionUps >= 0 ? (row[ext.descripcionUps] ?? '').trim() : '') ||
        (ext.idUps >= 0 ? (row[ext.idUps] ?? '').trim() : '');

      if (dia) daysSet.add(dia);
      if (micro) microSet.add(micro);
      if (estab) estabSet.add(estab);
      if (ups) upsSet.add(ups);
      addRel(microToEstab, micro, estab);
      addRel(estabToUps, estab, ups);
      addRel(microToUps, micro, ups);
    }
  }

  const mapToRec = (m: Map<string, Set<string>>): Record<string, string[]> => {
    const out: Record<string, string[]> = {};
    for (const [k, v] of m.entries()) {
      out[k] = Array.from(v).sort((a, b) => a.localeCompare(b, 'es'));
    }
    return out;
  };

  const upgraded: StoredFilterFacetRecord = {
    periodKey: existingFacet.periodKey,
    year: existingFacet.year,
    month: existingFacet.month,
    days: Array.from(daysSet).sort((a, b) => Number(a) - Number(b)),
    microReds: Array.from(microSet).sort((a, b) => a.localeCompare(b, 'es')),
    establecimientos: Array.from(estabSet).sort((a, b) => a.localeCompare(b, 'es')),
    upss: Array.from(upsSet).sort((a, b) => a.localeCompare(b, 'es')),
    microRedToEstabs: mapToRec(microToEstab),
    estabToUpss: mapToRec(estabToUps),
    microRedToUpss: mapToRec(microToUps),
  };

  try {
    const saveTx = db.transaction(STORE_FILTER_FACETS, 'readwrite');
    saveTx.objectStore(STORE_FILTER_FACETS).put(upgraded);
    await transactionDone(saveTx);
  } catch {
    // Non-fatal if cache write fails
  }

  return upgraded as PeriodRelationalFacet;
}

export async function getStoredRelationalFacets(): Promise<PeriodRelationalFacet[]> {
  const db = await openHisDatabase();
  const tx = db.transaction(STORE_FILTER_FACETS, 'readonly');
  const all = await requestToPromise<StoredFilterFacetRecord[]>(
    tx.objectStore(STORE_FILTER_FACETS).getAll()
  );
  await transactionDone(tx);

  const resolved: PeriodRelationalFacet[] = [];
  for (const rec of all) {
    if (rec.microRedToEstabs && rec.estabToUpss && rec.microRedToUpss && rec.days) {
      resolved.push(rec as PeriodRelationalFacet);
    } else {
      const upgraded = await backfillRelationalFacetForPeriod(db, rec);
      resolved.push(upgraded);
    }
  }
  return resolved;
}

export function computeCascadingFilterOptions(
  periodFacets: PeriodRelationalFacet[],
  filters: Pick<AttentionSearchFilters, 'anio' | 'mes' | 'microRed' | 'establecimiento'>
): FilterCatalogOptions {
  const yearsSet = new Set<string>();
  const monthsSet = new Set<number>();
  const daysSet = new Set<number>();
  const microRedsSet = new Set<string>();
  const estabsSet = new Set<string>();
  const upssSet = new Set<string>();

  for (const f of periodFacets) {
    if (f.year) yearsSet.add(f.year);
  }

  const facetsForYear = filters.anio
    ? periodFacets.filter((f) => f.year === filters.anio)
    : periodFacets;

  for (const f of facetsForYear) {
    if (f.month >= 1 && f.month <= 12) monthsSet.add(f.month);
  }

  const facetsForYearMonth = filters.mes
    ? facetsForYear.filter((f) => String(f.month) === String(parseInt(filters.mes, 10)))
    : facetsForYear;

  const selectedMicroNorm = normalizeSearchToken(filters.microRed);
  const selectedEstabNorm = normalizeSearchToken(filters.establecimiento);

  for (const f of facetsForYearMonth) {
    for (const d of f.days ?? []) {
      const num = parseInt(d, 10);
      if (Number.isFinite(num) && num >= 1 && num <= 31) daysSet.add(num);
    }

    for (const m of f.microReds ?? []) {
      if (m) microRedsSet.add(m);
    }

    // Strict Microred -> Establecimiento relationship
    if (selectedMicroNorm) {
      for (const [mrKey, mrEstabs] of Object.entries(f.microRedToEstabs ?? {})) {
        if (normalizeSearchToken(mrKey) === selectedMicroNorm) {
          for (const e of mrEstabs) {
            if (e) estabsSet.add(e);
          }
        }
      }
    } else {
      for (const e of f.establecimientos ?? []) {
        if (e) estabsSet.add(e);
      }
    }

    // Strict Establecimiento / Microred -> UPSS relationship
    if (selectedEstabNorm) {
      for (const [estKey, estUps] of Object.entries(f.estabToUpss ?? {})) {
        if (normalizeSearchToken(estKey) === selectedEstabNorm) {
          for (const u of estUps) {
            if (u) upssSet.add(u);
          }
        }
      }
    } else if (selectedMicroNorm) {
      for (const [mrKey, mrUps] of Object.entries(f.microRedToUpss ?? {})) {
        if (normalizeSearchToken(mrKey) === selectedMicroNorm) {
          for (const u of mrUps) {
            if (u) upssSet.add(u);
          }
        }
      }
    } else {
      for (const u of f.upss ?? []) {
        if (u) upssSet.add(u);
      }
    }
  }

  return {
    years: Array.from(yearsSet).sort((a, b) => b.localeCompare(a)),
    months: Array.from(monthsSet).sort((a, b) => a - b),
    days: Array.from(daysSet).sort((a, b) => a - b),
    microReds: Array.from(microRedsSet).sort((a, b) => a.localeCompare(b, 'es')),
    establecimientos: Array.from(estabsSet).sort((a, b) => a.localeCompare(b, 'es')),
    upss: Array.from(upssSet).sort((a, b) => a.localeCompare(b, 'es')),
  };
}

function matchesArrayExactOrContains(values: string[], queryNorm: string): boolean {
  if (!queryNorm) return true;
  return values.some((v) => normalizeSearchToken(v) === queryNorm);
}

function computeScopedStatsForSummary(
  item: StoredPatientSummary,
  filters: AttentionSearchFilters
): {
  matches: boolean;
  scopedCount: number;
  scopedMicroReds: string[];
  scopedEstabs: string[];
  scopedUpss: string[];
} {
  if (filters.anio && item.anio !== filters.anio) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }
  if (filters.mes && String(parseInt(item.mes || '0', 10)) !== String(parseInt(filters.mes, 10))) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }

  const dniQ = filters.dni.trim().toLowerCase();
  if (dniQ && !item.dni.toLowerCase().includes(dniQ)) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }

  const patQ = normalizeSearchToken(filters.apellidoPaterno);
  if (patQ && !normalizeSearchToken(item.apPat).includes(patQ)) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }

  const matQ = normalizeSearchToken(filters.apellidoMaterno);
  if (matQ && !normalizeSearchToken(item.apMat).includes(matQ)) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }

  const nomQ = normalizeSearchToken(filters.nombres);
  if (nomQ && !normalizeSearchToken(item.nombres).includes(nomQ)) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }

  const targetDay = filters.dia.trim() ? String(parseInt(filters.dia.trim(), 10)) : '';
  const microQ = normalizeSearchToken(filters.microRed);
  const estQ = normalizeSearchToken(filters.establecimiento);
  const upsQ = normalizeSearchToken(filters.ups);

  // If patient has granular scopeCounts, evaluate exact intersection across (m, e, u, d)
  if (item.scopeCounts && item.scopeCounts.length > 0) {
    let scopedCount = 0;
    const microSet = new Set<string>();
    const estabSet = new Set<string>();
    const upsSet = new Set<string>();

    for (const sc of item.scopeCounts) {
      if (targetDay && String(parseInt(sc.d || '0', 10)) !== targetDay) continue;
      if (microQ && normalizeSearchToken(sc.m) !== microQ) continue;
      if (estQ && normalizeSearchToken(sc.e) !== estQ) continue;
      if (upsQ && normalizeSearchToken(sc.u) !== upsQ) continue;

      scopedCount += sc.c;
      if (sc.m) microSet.add(sc.m);
      if (sc.e) estabSet.add(sc.e);
      if (sc.u) upsSet.add(sc.u);
    }

    if (scopedCount === 0) {
      return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
    }

    return {
      matches: true,
      scopedCount,
      scopedMicroReds: Array.from(microSet),
      scopedEstabs: Array.from(estabSet),
      scopedUpss: Array.from(upsSet),
    };
  }

  // Single-location or legacy summary path
  if (targetDay) {
    const hasDay = item.days.some((d) => String(parseInt(d, 10)) === targetDay);
    if (!hasDay) {
      return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
    }
  }
  if (microQ && !matchesArrayExactOrContains(item.microReds, microQ)) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }
  if (estQ && !matchesArrayExactOrContains(item.establecimientos, estQ)) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }
  if (upsQ && !matchesArrayExactOrContains(item.upss, upsQ)) {
    return { matches: false, scopedCount: 0, scopedMicroReds: [], scopedEstabs: [], scopedUpss: [] };
  }

  return {
    matches: true,
    scopedCount: item.attentionsCount,
    scopedMicroReds: microQ ? item.microReds.filter((m) => normalizeSearchToken(m) === microQ) : item.microReds,
    scopedEstabs: estQ ? item.establecimientos.filter((e) => normalizeSearchToken(e) === estQ) : item.establecimientos,
    scopedUpss: upsQ ? item.upss.filter((u) => normalizeSearchToken(u) === upsQ) : item.upss,
  };
}

function mergePatientSummaryIntoResult(
  targetMap: Map<string, PatientSearchResult>,
  item: StoredPatientSummary,
  scoped: {
    scopedCount: number;
    scopedMicroReds: string[];
    scopedEstabs: string[];
    scopedUpss: string[];
  }
) {
  const dedupKey = item.dni ? `dni:${item.dni.trim()}` : `id:${item.patientKey}`;
  let agg = targetMap.get(dedupKey);
  if (!agg) {
    const fullName = [item.apPat, item.apMat, item.nombres].filter(Boolean).join(' ').trim();
    agg = {
      patientKey: item.patientKey,
      idPaciente: item.idPaciente,
      tipoDoc: item.tipoDoc,
      dni: item.dni,
      apPat: item.apPat,
      apMat: item.apMat,
      nombres: item.nombres,
      fullName: fullName || item.idPaciente || 'SIN NOMBRE REGISTRADO',
      fechaNac: item.fechaNac,
      genero: item.genero,
      historiaClinica: item.historiaClinica,
      fichaFamiliar: item.fichaFamiliar,
      idEtnia: item.idEtnia,
      descEtnia: item.descEtnia,
      idFinanciador: item.idFinanciador,
      descFinanciador: item.descFinanciador,
      edadAniosActual: item.edadAniosActual,
      totalAttentionsInScope: 0,
      periods: [],
      microReds: [],
      establecimientos: [],
      upss: [],
      sourceMonths: [],
    };
    targetMap.set(dedupKey, agg);
  }

  agg.totalAttentionsInScope += scoped.scopedCount;
  if (!agg.periods.includes(item.periodKey)) agg.periods.push(item.periodKey);
  for (const m of scoped.scopedMicroReds) if (m && !agg.microReds.includes(m)) agg.microReds.push(m);
  for (const e of scoped.scopedEstabs)
    if (e && !agg.establecimientos.includes(e)) agg.establecimientos.push(e);
  for (const u of scoped.scopedUpss) if (u && !agg.upss.includes(u)) agg.upss.push(u);

  if (!agg.historiaClinica && item.historiaClinica) agg.historiaClinica = item.historiaClinica;
  if (!agg.fichaFamiliar && item.fichaFamiliar) agg.fichaFamiliar = item.fichaFamiliar;
  if (!agg.descEtnia && item.descEtnia) agg.descEtnia = item.descEtnia;
  if (!agg.descFinanciador && item.descFinanciador) agg.descFinanciador = item.descFinanciador;
  if (!agg.edadAniosActual && item.edadAniosActual) agg.edadAniosActual = item.edadAniosActual;

  const alreadySource = agg.sourceMonths.some(
    (s) => s.periodKey === item.periodKey && s.patientKey === item.patientKey
  );
  if (!alreadySource) {
    agg.sourceMonths.push({
      periodKey: item.periodKey,
      chunkBucket: item.chunkBucket,
      patientKey: item.patientKey,
    });
  }
}

export async function searchPatientsInStorage(
  filters: AttentionSearchFilters,
  page = 1,
  pageSize = 25,
  sortField: PatientSortField = 'fullName',
  sortDir: SortDirection = 'asc'
): Promise<{
  patients: PatientSearchResult[];
  totalPatients: number;
  totalAttentionsEstimate: number;
  storedPeriodsCount: number;
}> {
  const db = await openHisDatabase();
  const reports = await getAllStoredMonthlyReports();
  const storedPeriodsCount = reports.length;
  if (storedPeriodsCount === 0) {
    return {
      patients: [],
      totalPatients: 0,
      totalAttentionsEstimate: 0,
      storedPeriodsCount: 0,
    };
  }

  const mergedMap = new Map<string, PatientSearchResult>();
  const trimmedDni = filters.dni.trim();

  if (trimmedDni.length >= 6) {
    const tx = db.transaction(STORE_PATIENT_SUMMARIES, 'readonly');
    const idx = tx.objectStore(STORE_PATIENT_SUMMARIES).index('by_dni');
    const exactMatches = await requestToPromise<StoredPatientSummary[]>(
      idx.getAll(IDBKeyRange.only(trimmedDni))
    );
    await transactionDone(tx);

    if (exactMatches.length > 0) {
      for (const item of exactMatches) {
        const scoped = computeScopedStatsForSummary(item, filters);
        if (scoped.matches) {
          mergePatientSummaryIntoResult(mergedMap, item, scoped);
        }
      }
    } else {
      const tx2 = db.transaction(STORE_PATIENT_SUMMARIES, 'readonly');
      const idx2 = tx2.objectStore(STORE_PATIENT_SUMMARIES).index('by_dni');
      const rangeMatches = await requestToPromise<StoredPatientSummary[]>(
        idx2.getAll(IDBKeyRange.bound(trimmedDni, `${trimmedDni}\uffff`))
      );
      await transactionDone(tx2);
      for (const item of rangeMatches) {
        const scoped = computeScopedStatsForSummary(item, filters);
        if (scoped.matches) {
          mergePatientSummaryIntoResult(mergedMap, item, scoped);
        }
      }
    }
  } else {
    const periodKeysToScan = reports
      .filter((r) => {
        if (filters.anio && String(r.year) !== filters.anio) return false;
        if (filters.mes && String(r.month) !== String(parseInt(filters.mes, 10))) return false;
        return true;
      })
      .map((r) => r.periodKey);

    for (const pk of periodKeysToScan) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PATIENT_SUMMARIES, 'readonly');
        const idx = tx.objectStore(STORE_PATIENT_SUMMARIES).index('by_periodKey');
        const req = idx.openCursor(IDBKeyRange.only(pk));
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve();
            return;
          }
          const item = cursor.value as StoredPatientSummary;
          const scoped = computeScopedStatsForSummary(item, filters);
          if (scoped.matches) {
            mergePatientSummaryIntoResult(mergedMap, item, scoped);
          }
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      });
    }
  }

  const factor = sortDir === 'desc' ? -1 : 1;
  const allPatients = Array.from(mergedMap.values()).sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case 'dni':
        cmp = (a.dni || a.idPaciente).localeCompare(b.dni || b.idPaciente, 'es');
        break;
      case 'fechaNac':
        cmp = (a.fechaNac || '').localeCompare(b.fechaNac || '');
        break;
      case 'genero':
        cmp = (a.genero || '').localeCompare(b.genero || '', 'es');
        break;
      case 'microRed':
        cmp = (a.microReds[0] || '').localeCompare(b.microReds[0] || '', 'es');
        break;
      case 'establecimiento':
        cmp = (a.establecimientos[0] || '').localeCompare(b.establecimientos[0] || '', 'es');
        break;
      case 'attentions':
        cmp = a.totalAttentionsInScope - b.totalAttentionsInScope;
        break;
      case 'fullName':
      default:
        cmp = a.fullName.localeCompare(b.fullName, 'es');
        break;
    }
    if (cmp !== 0) return cmp * factor;
    return a.fullName.localeCompare(b.fullName, 'es');
  });

  const totalAttentionsEstimate = allPatients.reduce(
    (acc, p) => acc + p.totalAttentionsInScope,
    0
  );

  const start = Math.max(0, (page - 1) * pageSize);
  const sliced = allPatients.slice(start, start + pageSize);

  return {
    patients: sliced,
    totalPatients: allPatients.length,
    totalAttentionsEstimate,
    storedPeriodsCount,
  };
}

function buildRowExtractor(headers: string[]) {
  const norm = buildNormalizedHeaderIndexMap(headers);
  return {
    idCita: findColumnIndex(norm, ['id_cita']),
    codPrimario: findColumnIndex(norm, ['cod_primario']),
    anio: findColumnIndex(norm, ['anio', 'ano']),
    mes: findColumnIndex(norm, ['mes']),
    dia: findColumnIndex(norm, ['dia']),
    fechaAtencion: findColumnIndex(norm, ['fecha_atencion']),
    lote: findColumnIndex(norm, ['lote']),
    numPag: findColumnIndex(norm, ['num_pag']),
    numReg: findColumnIndex(norm, ['num_reg']),
    idUps: findColumnIndex(norm, ['id_ups']),
    descripcionUps: findColumnIndex(norm, ['descripcion_ups']),
    idEstablecimiento: findColumnIndex(norm, ['id_establecimiento']),
    codigoUnico: findColumnIndex(norm, ['codigo_unico']),
    red: findColumnIndex(norm, ['red']),
    descripcionMicroRed: findColumnIndex(norm, ['descripcion_microred']),
    nombreEstablecimiento: findColumnIndex(norm, ['nombre_establecimiento']),
    idPaciente: findColumnIndex(norm, ['id_paciente']),
    dni: findColumnIndex(norm, ['numero_documento_paciente']),
    apPatPac: findColumnIndex(norm, ['apellido_paterno_paciente']),
    apMatPac: findColumnIndex(norm, ['apellido_materno_paciente']),
    nombresPac: findColumnIndex(norm, ['nombres_paciente']),
    codigoItem: findColumnIndex(norm, ['codigo_item']),
    descripcionItem: findColumnIndex(norm, ['descripcion_item']),
    tipoDiagnostico: findColumnIndex(norm, ['tipo_diagnostico']),
    valorLab: findColumnIndex(norm, ['valor_lab']),
    fgTipo: findColumnIndex(norm, ['fg_tipo']),
    idCorrelativoItem: findColumnIndex(norm, ['id_correlativo_item']),
    edadReg: findColumnIndex(norm, ['edad_reg']),
    tipoEdad: findColumnIndex(norm, ['tipo_edad']),
    grupoEdad: findColumnIndex(norm, ['grupo_edad']),
    peso: findColumnIndex(norm, ['peso']),
    talla: findColumnIndex(norm, ['talla']),
    hemoglobina: findColumnIndex(norm, ['hemoglobina']),
    apPatPer: findColumnIndex(norm, ['apellido_paterno_personal']),
    apMatPer: findColumnIndex(norm, ['apellido_materno_personal']),
    nombresPer: findColumnIndex(norm, ['nombres_personal']),
    profesion: findColumnIndex(norm, ['descripcion_profesion']),
  };
}

function rowMatchesExactFilters(
  row: string[],
  ext: ReturnType<typeof buildRowExtractor>,
  filters?: AttentionSearchFilters
): boolean {
  if (!filters) return true;
  if (filters.anio && (row[ext.anio] ?? '').trim() !== filters.anio) return false;
  if (filters.mes) {
    const rMes = parseInt((row[ext.mes] ?? '').trim(), 10);
    if (rMes !== parseInt(filters.mes, 10)) return false;
  }
  if (filters.dia) {
    const rDia = parseInt((row[ext.dia] ?? '').trim(), 10);
    if (rDia !== parseInt(filters.dia, 10)) return false;
  }
  if (filters.microRed) {
    const q = normalizeSearchToken(filters.microRed);
    if (normalizeSearchToken(row[ext.descripcionMicroRed] ?? '') !== q) return false;
  }
  if (filters.establecimiento) {
    const q = normalizeSearchToken(filters.establecimiento);
    const est =
      (row[ext.nombreEstablecimiento] ?? '').trim() ||
      (row[ext.codigoUnico] ?? '').trim() ||
      (row[ext.idEstablecimiento] ?? '').trim();
    if (normalizeSearchToken(est) !== q) return false;
  }
  if (filters.ups) {
    const q = normalizeSearchToken(filters.ups);
    const ups =
      (row[ext.descripcionUps] ?? '').trim() || (row[ext.idUps] ?? '').trim();
    if (normalizeSearchToken(ups) !== q) return false;
  }
  if (filters.dni.trim()) {
    if (!(row[ext.dni] ?? '').toLowerCase().includes(filters.dni.trim().toLowerCase())) {
      return false;
    }
  }
  if (filters.apellidoPaterno) {
    if (
      !normalizeSearchToken(row[ext.apPatPac] ?? '').includes(
        normalizeSearchToken(filters.apellidoPaterno)
      )
    ) {
      return false;
    }
  }
  if (filters.apellidoMaterno) {
    if (
      !normalizeSearchToken(row[ext.apMatPac] ?? '').includes(
        normalizeSearchToken(filters.apellidoMaterno)
      )
    ) {
      return false;
    }
  }
  if (filters.nombres) {
    if (
      !normalizeSearchToken(row[ext.nombresPac] ?? '').includes(
        normalizeSearchToken(filters.nombres)
      )
    ) {
      return false;
    }
  }
  return true;
}

export async function getPatientAllAttentions(
  patient: PatientSearchResult,
  filters?: AttentionSearchFilters
): Promise<{ headers: string[]; attentions: AttentionRecordRow[] }> {
  const db = await openHisDatabase();
  const attentions: AttentionRecordRow[] = [];
  let sharedHeaders: string[] = [];

  for (const src of patient.sourceMonths) {
    const chunkId = `${src.periodKey}__b${src.chunkBucket}`;
    const tx = db.transaction(STORE_ATTENTION_CHUNKS, 'readonly');
    const chunk = await requestToPromise<StoredAttentionChunkRecord | undefined>(
      tx.objectStore(STORE_ATTENTION_CHUNKS).get(chunkId)
    );
    await transactionDone(tx);

    if (!chunk) continue;
    if (sharedHeaders.length === 0) sharedHeaders = chunk.headers;

    const ext = buildRowExtractor(chunk.headers);
    const rows = await decompressJsonPayload<string[][]>(chunk.payload, chunk.compressed);

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const rowDni = ext.dni >= 0 ? (row[ext.dni] ?? '').trim() : '';
      const rowIdPac = ext.idPaciente >= 0 ? (row[ext.idPaciente] ?? '').trim() : '';
      const matchesPatient = patient.dni
        ? rowDni === patient.dni.trim()
        : rowIdPac === patient.idPaciente.trim();

      if (!matchesPatient) continue;
      if (!rowMatchesExactFilters(row, ext, filters)) continue;

      const personalNombre = [
        ext.apPatPer >= 0 ? row[ext.apPatPer] ?? '' : '',
        ext.apMatPer >= 0 ? row[ext.apMatPer] ?? '' : '',
        ext.nombresPer >= 0 ? row[ext.nombresPer] ?? '' : '',
      ]
        .filter(Boolean)
        .join(' ')
        .trim();

      attentions.push({
        id: `${src.periodKey}_${r}_${ext.codPrimario >= 0 ? row[ext.codPrimario] ?? '' : ''}`,
        periodKey: src.periodKey,
        idCita: ext.idCita >= 0 ? row[ext.idCita] ?? '' : '',
        codPrimario: ext.codPrimario >= 0 ? row[ext.codPrimario] ?? '' : '',
        anio: ext.anio >= 0 ? row[ext.anio] ?? '' : '',
        mes: ext.mes >= 0 ? row[ext.mes] ?? '' : '',
        dia: ext.dia >= 0 ? row[ext.dia] ?? '' : '',
        fechaAtencion: ext.fechaAtencion >= 0 ? row[ext.fechaAtencion] ?? '' : '',
        lote: ext.lote >= 0 ? row[ext.lote] ?? '' : '',
        numPag: ext.numPag >= 0 ? row[ext.numPag] ?? '' : '',
        numReg: ext.numReg >= 0 ? row[ext.numReg] ?? '' : '',
        idUps: ext.idUps >= 0 ? row[ext.idUps] ?? '' : '',
        descripcionUps: ext.descripcionUps >= 0 ? row[ext.descripcionUps] ?? '' : '',
        idEstablecimiento: ext.idEstablecimiento >= 0 ? row[ext.idEstablecimiento] ?? '' : '',
        codigoUnico: ext.codigoUnico >= 0 ? row[ext.codigoUnico] ?? '' : '',
        red: ext.red >= 0 ? row[ext.red] ?? '' : '',
        descripcionMicroRed:
          ext.descripcionMicroRed >= 0 ? row[ext.descripcionMicroRed] ?? '' : '',
        nombreEstablecimiento:
          ext.nombreEstablecimiento >= 0 ? row[ext.nombreEstablecimiento] ?? '' : '',
        codigoItem: ext.codigoItem >= 0 ? row[ext.codigoItem] ?? '' : '',
        descripcionItem: ext.descripcionItem >= 0 ? row[ext.descripcionItem] ?? '' : '',
        tipoDiagnostico: ext.tipoDiagnostico >= 0 ? row[ext.tipoDiagnostico] ?? '' : '',
        valorLab: ext.valorLab >= 0 ? row[ext.valorLab] ?? '' : '',
        fgTipo: ext.fgTipo >= 0 ? row[ext.fgTipo] ?? '' : '',
        idCorrelativoItem: ext.idCorrelativoItem >= 0 ? row[ext.idCorrelativoItem] ?? '' : '',
        edadReg: ext.edadReg >= 0 ? row[ext.edadReg] ?? '' : '',
        tipoEdad: ext.tipoEdad >= 0 ? row[ext.tipoEdad] ?? '' : '',
        grupoEdad: ext.grupoEdad >= 0 ? row[ext.grupoEdad] ?? '' : '',
        peso: ext.peso >= 0 ? row[ext.peso] ?? '' : '',
        talla: ext.talla >= 0 ? row[ext.talla] ?? '' : '',
        hemoglobina: ext.hemoglobina >= 0 ? row[ext.hemoglobina] ?? '' : '',
        personalNombreCompleto: personalNombre,
        profesion: ext.profesion >= 0 ? row[ext.profesion] ?? '' : '',
        rawRow: row,
      });
    }
  }

  attentions.sort((a, b) => {
    const dateCmp = (b.fechaAtencion || '').localeCompare(a.fechaAtencion || '');
    if (dateCmp !== 0) return dateCmp;
    return Number(a.idCorrelativoItem || 0) - Number(b.idCorrelativoItem || 0);
  });

  return { headers: sharedHeaders, attentions };
}

export async function collectAllFilteredAttentionsForExport(
  filters: AttentionSearchFilters
): Promise<{ headers: string[]; rows: string[][]; totalPatients: number }> {
  const { patients } = await searchPatientsInStorage(filters, 1, 1_000_000);
  if (patients.length === 0) {
    return { headers: [], rows: [], totalPatients: 0 };
  }

  const db = await openHisDatabase();

  // Group needed buckets across all matched patients so each chunk is decompressed at most ONCE!
  const bucketsMap = new Map<string, Set<string>>();
  for (const p of patients) {
    const matchToken = p.dni ? `D:${p.dni.trim()}` : `I:${p.idPaciente.trim()}`;
    for (const src of p.sourceMonths) {
      const chunkId = `${src.periodKey}__b${src.chunkBucket}`;
      let set = bucketsMap.get(chunkId);
      if (!set) {
        set = new Set<string>();
        bucketsMap.set(chunkId, set);
      }
      set.add(matchToken);
    }
  }

  let exportHeaders: string[] = [];
  const exportRows: string[][] = [];

  for (const [chunkId, tokens] of bucketsMap.entries()) {
    const tx = db.transaction(STORE_ATTENTION_CHUNKS, 'readonly');
    const chunk = await requestToPromise<StoredAttentionChunkRecord | undefined>(
      tx.objectStore(STORE_ATTENTION_CHUNKS).get(chunkId)
    );
    await transactionDone(tx);
    if (!chunk) continue;
    if (exportHeaders.length === 0) exportHeaders = chunk.headers;

    const ext = buildRowExtractor(chunk.headers);
    const rows = await decompressJsonPayload<string[][]>(chunk.payload, chunk.compressed);

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const dniVal = ext.dni >= 0 ? (row[ext.dni] ?? '').trim() : '';
      const pacVal = ext.idPaciente >= 0 ? (row[ext.idPaciente] ?? '').trim() : '';
      if (!tokens.has(`D:${dniVal}`) && !tokens.has(`I:${pacVal}`)) continue;
      if (!rowMatchesExactFilters(row, ext, filters)) continue;
      exportRows.push(row);
    }
  }

  return {
    headers: exportHeaders,
    rows: exportRows,
    totalPatients: patients.length,
  };
}

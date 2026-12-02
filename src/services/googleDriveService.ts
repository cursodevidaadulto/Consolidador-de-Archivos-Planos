import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { DriveFileEntry } from '../types/his.types';
import { isExcelSpreadsheetFile } from './hisParser';
import { inferMasterTypeFromFilename } from './masterParser';

const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

// Strict in-memory token cache (never persisted in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initDriveAuth(
  onAuthSuccess: (user: User, token: string) => void,
  onAuthCleared: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthCleared();
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se pudo obtener el token de acceso de Google Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code || '')
        : '';
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'El navegador bloqueó la ventana emergente de Google. Habilita las ventanas emergentes para este sitio e intenta nuevamente.'
      );
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Se cerró la ventana de autorización antes de completar el inicio de sesión.');
    }
    if (code === 'auth/cancelled-popup-request') {
      throw new Error('Ya hay una ventana de autorización de Google abierta. Espera un momento o vuelve a intentarlo.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'Este dominio no está autorizado en la configuración OAuth de Firebase/Google.'
      );
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export function getCachedDriveToken(): string | null {
  return cachedAccessToken;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'La autorización de Google Drive expiró. Vuelve a conectar tu cuenta.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export interface DriveListResponse {
  files: DriveFileEntry[];
  nextPageToken?: string;
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  shortcutDetails?: {
    targetId?: string;
    targetMimeType?: string;
  };
}

function isSupportedDriveFile(name: string, mimeType: string): boolean {
  if (mimeType === 'application/vnd.google-apps.folder') return true;
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return true;
  if (
    mimeType === 'application/vnd.ms-excel.sheet.macroEnabled.12' ||
    mimeType === 'application/vnd.ms-excel.sheet.binary.macroEnabled.12'
  ) {
    return true;
  }
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.csv') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.tsv') ||
    isExcelSpreadsheetFile(lower)
  );
}

export async function listDriveFolderItems(options: {
  folderId: string;
  searchQuery?: string;
  sharedOnly?: boolean;
  pageToken?: string;
}): Promise<DriveListResponse> {
  const token = cachedAccessToken;
  if (!token) {
    throw new DriveAuthExpiredError('La sesión de Google Drive ha expirado o no está conectada.');
  }

  const queryParts: string[] = ['trashed = false'];

  if (options.searchQuery && options.searchQuery.trim().length > 0) {
    const safeSearch = options.searchQuery.trim().replace(/'/g, "\\'");
    queryParts.push(`name contains '${safeSearch}'`);
  } else if (options.sharedOnly) {
    queryParts.push('sharedWithMe = true');
  } else {
    queryParts.push(`'${options.folderId}' in parents`);
  }

  const params = new URLSearchParams({
    q: queryParts.join(' and '),
    fields:
      'nextPageToken, files(id, name, mimeType, size, modifiedTime, shortcutDetails(targetId, targetMimeType))',
    orderBy: 'folder, name',
    pageSize: '200',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  if ((!options.sharedOnly && options.folderId !== 'root') || options.searchQuery) {
    params.set('corpora', 'allDrives');
  }

  if (options.pageToken) {
    params.set('pageToken', options.pageToken);
  }

  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Error al consultar Google Drive (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const rawFiles: RawDriveFile[] = Array.isArray(data.files) ? data.files : [];

  const entries: DriveFileEntry[] = rawFiles
    .map((f) => {
      const resolvedId =
        f.mimeType === 'application/vnd.google-apps.shortcut' && f.shortcutDetails?.targetId
          ? f.shortcutDetails.targetId
          : f.id;
      const resolvedMime =
        f.mimeType === 'application/vnd.google-apps.shortcut' && f.shortcutDetails?.targetMimeType
          ? f.shortcutDetails.targetMimeType
          : f.mimeType;
      return {
        ...f,
        id: resolvedId,
        mimeType: resolvedMime,
      };
    })
    .filter((f) => isSupportedDriveFile(f.name || '', f.mimeType || ''))
    .map((f) => {
      const isFolder = f.mimeType === 'application/vnd.google-apps.folder';
      const inferredMaster = isFolder ? undefined : inferMasterTypeFromFilename(f.name) ?? 'his';
      return {
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        sizeBytes: f.size ? parseInt(f.size, 10) : 0,
        modifiedTime: f.modifiedTime,
        isFolder,
        suggestedTarget: inferredMaster,
      };
    });

  return {
    files: entries,
    nextPageToken: data.nextPageToken,
  };
}

export async function downloadDriveFileAsLocalFile(
  entry: DriveFileEntry,
  onByteProgress?: (loadedBytes: number, totalBytes: number) => void
): Promise<File> {
  const token = cachedAccessToken;
  if (!token) {
    throw new DriveAuthExpiredError('No hay una sesión activa de Google Drive.');
  }

  const isGoogleSheet = entry.mimeType === 'application/vnd.google-apps.spreadsheet';
  const endpoint = isGoogleSheet
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        entry.id
      )}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        entry.id
      )}?alt=media&supportsAllDrives=true`;

  const response = await fetch(endpoint, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError('La autorización de Google Drive expiró. Reconecta tu cuenta.');
  }

  if (!response.ok) {
    let reason = '';
    try {
      const errBody = await response.text();
      if (errBody) reason = ` — ${errBody.slice(0, 180)}`;
    } catch {
      // ignore body read error
    }
    throw new Error(
      `No se pudo descargar "${entry.name}" desde Google Drive (HTTP ${response.status})${reason}`
    );
  }

  const totalBytes = entry.sizeBytes || Number(response.headers.get('content-length') || 0);
  const reader = response.body?.getReader();

  let blob: Blob;
  if (reader) {
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onByteProgress?.(loaded, totalBytes || loaded);
      }
    }
    blob = new Blob(chunks as BlobPart[], {
      type: isGoogleSheet
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : entry.mimeType || 'text/csv',
    });
  } else {
    blob = await response.blob();
    onByteProgress?.(blob.size, blob.size);
  }

  const finalName = isGoogleSheet && !entry.name.toLowerCase().endsWith('.xlsx')
    ? `${entry.name}.xlsx`
    : entry.name;

  return new File([blob], finalName, {
    type: blob.type,
    lastModified: entry.modifiedTime ? new Date(entry.modifiedTime).getTime() : Date.now(),
  });
}

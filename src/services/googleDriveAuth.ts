/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Client-side Google Drive OAuth 2.0, Google Picker & HI THE POWERFUL Folder Client
 *
 * Implements workspace-integration security & architecture:
 * - Least-privilege scopes: drive.file + drive.metadata.readonly (required together for Picker)
 * - Primary Firebase Auth popup sign-in (gen-lang-client-0780586915) + onAuthStateChanged cleanup
 * - GIS token request support inside explicit click handlers without infinite popup loops
 * - In-memory only access token caching (never localStorage or sessionStorage)
 * - Google Picker API folder selector (no developer key; ancestorOrigins iframe-safe origin)
 * - Full Phase 4 & 5 folder-confined Drive operations + Phase 6 live verification client
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_METADATA_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly';
export const SCOPES: string[] = [DRIVE_FILE_SCOPE, DRIVE_METADATA_READONLY_SCOPE];
export const TARGET_FOLDER_NAME = 'HI THE POWERFUL';

export function getConfiguredGoogleClientId(): string {
  const appletClientId = typeof firebaseConfig.oAuthClientId === 'string' ? firebaseConfig.oAuthClientId.trim() : '';
  const envClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  return appletClientId || envClientId || '363839700390-6pimfos2nfkfg9fpr4nd8lr0e8loe5nd.apps.googleusercontent.com';
}

export interface DriveUserProfile {
  displayName?: string;
  emailAddress?: string;
  photoLink?: string;
}

export type DriveAuthErrorKind =
  | 'popup_closed'
  | 'popup_blocked'
  | 'access_denied'
  | 'insufficient_permissions'
  | 'token_error'
  | 'api_error';

export interface DriveApiErrorDetails extends Error {
  httpStatus?: number;
  reason?: string | null;
  errorKind?: DriveAuthErrorKind;
  googleStatus?: string | null;
  endpoint?: string | null;
  method?: string | null;
  requiresPickerSelection?: boolean;
  diagnostic?: any;
  steps?: Phase6VerificationStep[];
  grantedScopes?: string[] | null;
  existingFile?: DriveFileItem | null;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  version?: string;
  parents?: string[];
  createdTime?: string;
  modifiedTime?: string;
  webViewLink?: string;
  webContentLink?: string;
  sha256Checksum?: string;
  md5Checksum?: string;
  capabilities?: Record<string, boolean>;
}

export interface DriveFolderConnection {
  folderName: string;
  folderId: string;
  parentFolderId: string | null;
  parents: string[];
  driveId: string | null;
  mimeType: string;
  webViewLink: string | null;
  connectionStatus: 'connected';
  selectionMethod?: 'picker' | 'metadata_lookup';
  capabilities: {
    canAddChildren: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canListChildren: boolean;
    canReadRevisions: boolean;
  };
  permissionsSummary: Array<{
    id: string;
    role: string;
    type: string;
    displayName?: string;
    emailAddress?: string;
  }>;
  connectedByEmail: string | null;
  connectedAt: string;
  lastVerifiedAt: string;
}

export interface DrivePermissionCheckResult {
  authorized: boolean;
  clientId?: string;
  expectedClientId?: string;
  hasUploadPermission: boolean;
  hasMetadataReadonly?: boolean;
  grantedScopes: string[];
  expiresInSeconds: number | null;
  user: DriveUserProfile | null;
  storageQuota: {
    limit?: string;
    usage?: string;
    usageInDrive?: string;
  } | null;
  folderConnection?: DriveFolderConnection | null;
  localArchive: {
    fileName: string;
    exists: boolean;
    sizeBytes: number;
    expectedSha256: string;
  };
}

export interface DriveUploadCompleteSourceResult {
  success: boolean;
  clientId?: string;
  permissionVerified: boolean;
  grantedScopes?: string[];
  file: DriveFileItem & { createdTime?: string; md5Checksum?: string };
  verification: {
    localSizeBytes: number;
    driveSizeBytes: number | null;
    sizeMatch: boolean;
    localSha256: string;
    driveSha256: string | null;
    sha256Match: boolean;
  };
  links: {
    webViewLink: string;
    webContentLink: string | null;
    directOpenUrl: string;
  };
}

export interface Phase6VerificationStep {
  step: string;
  status: 'pass' | 'fail';
  detail: string;
  timestamp: string;
}

export interface Phase6VerificationResult {
  success: boolean;
  folderId: string;
  folderName: string;
  tempTestFilename?: string | null;
  steps: Phase6VerificationStep[];
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

interface GisErrorResponse {
  type?: string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: string;
    scope?: string;
    hint?: string;
  }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            include_granted_scopes?: boolean;
            ux_mode?: 'popup' | 'redirect';
            prompt?: string;
            callback: (response: GisTokenResponse) => void;
            error_callback?: (error: GisErrorResponse) => void;
          }) => GisTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
      picker?: {
        PickerBuilder: new () => any;
        DocsView: new (viewId?: any) => any;
        ViewId: {
          DOCS: any;
          FOLDERS: any;
        };
        Action: {
          PICKED: string;
          CANCEL: string;
        };
      };
    };
    gapi?: {
      load: (apiName: string, options: { callback: () => void; onerror?: () => void }) => void;
    };
  }
}

function makeDriveError(message: string, details?: Partial<DriveApiErrorDetails>): DriveApiErrorDetails {
  const err = new Error(message) as DriveApiErrorDetails;
  err.httpStatus = details?.httpStatus;
  err.reason = details?.reason ?? null;
  err.errorKind = details?.errorKind ?? 'api_error';
  err.googleStatus = details?.googleStatus ?? null;
  err.endpoint = details?.endpoint ?? null;
  err.method = details?.method ?? null;
  err.requiresPickerSelection = Boolean(details?.requiresPickerSelection);
  err.diagnostic = details?.diagnostic ?? null;
  err.steps = details?.steps;
  err.grantedScopes = details?.grantedScopes ?? null;
  err.existingFile = details?.existingFile ?? null;
  return err;
}

// In-memory token state only (NEVER localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedGrantedScopes: string[] = [];
let cachedUser: DriveUserProfile | null = null;
let tokenExpiresAtMs = 0;
let isSigningIn = false;

let gsiLoadPromise: Promise<void> | null = null;
let pickerLoadPromise: Promise<void> | null = null;
let prewarmedClientId: string | null = null;
let prewarmedTokenClient: GisTokenClient | null = null;
let pendingGisResolve: ((res: { user: DriveUserProfile | null; accessToken: string; grantedScopes: string[] }) => void) | null = null;
let pendingGisReject: ((err: DriveApiErrorDetails) => void) | null = null;
let authRequestInFlight = false;

type AuthListener = {
  onSuccess?: (user: DriveUserProfile | null, token: string) => void;
  onFailure?: () => void;
};

const authListeners = new Set<AuthListener>();

function getFirebaseAppInstance() {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

function notifyAuthState() {
  const valid = Boolean(cachedAccessToken && Date.now() < tokenExpiresAtMs - 60_000);
  for (const listener of authListeners) {
    if (valid && cachedAccessToken) {
      listener.onSuccess?.(cachedUser, cachedAccessToken);
    } else {
      listener.onFailure?.();
    }
  }
}

function clearInMemoryToken() {
  cachedAccessToken = null;
  cachedGrantedScopes = [];
  cachedUser = null;
  tokenExpiresAtMs = 0;
}

function handleGisCallback(resp: GisTokenResponse) {
  const resolve = pendingGisResolve;
  const reject = pendingGisReject;
  pendingGisResolve = null;
  pendingGisReject = null;
  authRequestInFlight = false;
  isSigningIn = false;

  if (!resolve || !reject) return;

  if (resp.error) {
    if (resp.error === 'access_denied') {
      reject(
        makeDriveError(
          resp.error_description || 'Access denied: Google Drive permission was declined on the consent screen.',
          { httpStatus: 403, reason: 'access_denied', errorKind: 'access_denied' }
        )
      );
      return;
    }
    reject(
      makeDriveError(resp.error_description || `Google OAuth token request failed (${resp.error}).`, {
        httpStatus: 401,
        reason: resp.error,
        errorKind: 'token_error'
      })
    );
    return;
  }

  if (!resp.access_token) {
    reject(
      makeDriveError('Google OAuth completed without returning an access token.', {
        httpStatus: 401,
        reason: 'missing_access_token',
        errorKind: 'token_error'
      })
    );
    return;
  }

  const grantedScopes = String(resp.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const hasDriveFile =
    grantedScopes.includes(DRIVE_FILE_SCOPE) ||
    grantedScopes.includes('https://www.googleapis.com/auth/drive');

  if (!hasDriveFile) {
    clearInMemoryToken();
    notifyAuthState();
    reject(
      makeDriveError(
        `Required Google Drive scope (${DRIVE_FILE_SCOPE}) was not granted. Check the Google Drive permission checkbox.`,
        {
          httpStatus: 403,
          reason: 'insufficientPermissions',
          errorKind: 'insufficient_permissions',
          googleStatus: 'PERMISSION_DENIED',
          grantedScopes
        }
      )
    );
    return;
  }

  const expiresIn = Number(resp.expires_in) || 3599;
  cachedAccessToken = resp.access_token;
  cachedGrantedScopes = grantedScopes;
  tokenExpiresAtMs = Date.now() + expiresIn * 1000;
  notifyAuthState();

  resolve({
    user: cachedUser,
    accessToken: resp.access_token,
    grantedScopes
  });
}

function handleGisErrorCallback(err: GisErrorResponse) {
  const reject = pendingGisReject;
  pendingGisResolve = null;
  pendingGisReject = null;
  authRequestInFlight = false;
  isSigningIn = false;

  if (!reject) return;

  const errType = err?.type || 'oauth_popup_error';
  if (errType === 'popup_closed') {
    reject(
      makeDriveError(
        'Google Sign-In popup was closed before completing authorization. No token was issued.',
        { reason: 'popup_closed', errorKind: 'popup_closed' }
      )
    );
    return;
  }
  if (errType === 'popup_failed_to_open') {
    reject(
      makeDriveError(
        'Google Sign-In popup was blocked by your browser. Allow popups and try again.',
        { reason: 'popup_failed_to_open', errorKind: 'popup_blocked' }
      )
    );
    return;
  }
  reject(
    makeDriveError(err?.message || `Google OAuth popup error (${errType}).`, {
      reason: errType,
      errorKind: 'token_error'
    })
  );
}

function ensureTokenClientInitialized(): GisTokenClient | null {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) return null;

  const clientId = getConfiguredGoogleClientId();
  if (!prewarmedTokenClient || prewarmedClientId !== clientId) {
    prewarmedTokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES.join(' '),
      include_granted_scopes: true,
      ux_mode: 'popup',
      callback: handleGisCallback,
      error_callback: handleGisErrorCallback
    });
    prewarmedClientId = clientId;
  }
  return prewarmedTokenClient;
}

export function preloadGsi(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(makeDriveError('Google OAuth requires a browser environment.'));
  }
  if (ensureTokenClientInitialized()) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const start = Date.now();
    const existingScript = document.querySelector<HTMLScriptElement>('script[src*="accounts.google.com/gsi/client"]');
    const poll = () => {
      if (ensureTokenClientInitialized()) {
        resolve();
        return;
      }
      if (Date.now() - start > 10_000) {
        gsiLoadPromise = null;
        reject(makeDriveError('Google Identity Services script did not initialize.', { httpStatus: 503, reason: 'gsi_script_unavailable', errorKind: 'token_error' }));
        return;
      }
      window.setTimeout(poll, 50);
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        gsiLoadPromise = null;
        reject(makeDriveError('Failed to load Google Identity Services.', { httpStatus: 503, reason: 'gsi_script_load_failed', errorKind: 'token_error' }));
      };
      document.head.appendChild(script);
    }
    poll();
  });

  return gsiLoadPromise;
}

export function loadGooglePickerApi(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(makeDriveError('Google Picker requires a browser environment.'));
  }
  if (window.google?.picker?.PickerBuilder) {
    return Promise.resolve();
  }
  if (pickerLoadPromise) return pickerLoadPromise;

  pickerLoadPromise = new Promise<void>((resolve, reject) => {
    const initPicker = () => {
      if (!window.gapi?.load) {
        pickerLoadPromise = null;
        reject(makeDriveError('Google API loader (gapi) is unavailable.', { httpStatus: 503, reason: 'picker_gapi_unavailable' }));
        return;
      }
      window.gapi.load('picker', {
        callback: () => {
          if (window.google?.picker?.PickerBuilder) {
            resolve();
          } else {
            pickerLoadPromise = null;
            reject(makeDriveError('Google Picker module did not expose PickerBuilder.', { httpStatus: 503, reason: 'picker_init_failed' }));
          }
        },
        onerror: () => {
          pickerLoadPromise = null;
          reject(makeDriveError('Failed loading Google Picker module.', { httpStatus: 503, reason: 'picker_load_error' }));
        }
      });
    };

    if (window.gapi?.load) {
      initPicker();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[src*="apis.google.com/js/api.js"]');
    if (existing) {
      const start = Date.now();
      const poll = () => {
        if (window.gapi?.load) {
          initPicker();
          return;
        }
        if (Date.now() - start > 10_000) {
          pickerLoadPromise = null;
          reject(makeDriveError('Timed out waiting for Google Picker script.', { httpStatus: 503, reason: 'picker_timeout' }));
          return;
        }
        window.setTimeout(poll, 50);
      };
      poll();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = initPicker;
    script.onerror = () => {
      pickerLoadPromise = null;
      reject(makeDriveError('Failed to load https://apis.google.com/js/api.js for Google Picker.', { httpStatus: 503, reason: 'picker_script_error' }));
    };
    document.head.appendChild(script);
  });

  return pickerLoadPromise;
}

export const initAuth = (
  onAuthSuccess?: (user: DriveUserProfile | null, token: string) => void,
  onAuthFailure?: () => void
) => {
  const listener: AuthListener = { onSuccess: onAuthSuccess, onFailure: onAuthFailure };
  authListeners.add(listener);

  preloadGsi().catch(() => {});

  const auth = getAuth(getFirebaseAppInstance());
  const unsubFirebase = onAuthStateChanged(auth, (fbUser) => {
    if (fbUser) {
      if (!cachedUser) {
        cachedUser = {
          displayName: fbUser.displayName || undefined,
          emailAddress: fbUser.email || undefined,
          photoLink: fbUser.photoURL || undefined
        };
      }
      if (cachedAccessToken && Date.now() < tokenExpiresAtMs - 60_000) {
        onAuthSuccess?.(cachedUser, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else if (!cachedAccessToken && !isSigningIn) {
      clearInMemoryToken();
      onAuthFailure?.();
    }
  });

  return () => {
    authListeners.delete(listener);
    unsubFirebase();
  };
};

/**
 * Primary OAuth Sign-In via Firebase Authentication (works inside iframe previews without GSI relay issues).
 * Invoked synchronously from a button click so popup blockers never intercept the window.
 */
export const googleSignInViaFirebasePopup = async (promptMode: string = 'consent'): Promise<{
  user: DriveUserProfile | null;
  accessToken: string;
  grantedScopes: string[];
}> => {
  const app = getFirebaseAppInstance();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  for (const s of SCOPES) {
    provider.addScope(s);
  }
  provider.setCustomParameters({
    prompt: promptMode,
    include_granted_scopes: 'true'
  });

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw makeDriveError('Google sign-in completed without returning a Drive access token.', {
        httpStatus: 401,
        reason: 'missing_access_token',
        errorKind: 'token_error'
      });
    }

    // Inspect actual tokeninfo scopes so unchecked checkboxes on the Google consent screen are caught immediately
    let actualGrantedScopes: string[] = [...SCOPES];
    let expiresInSeconds = 3300;
    try {
      const tiRes = await fetch(
        `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(credential.accessToken)}`
      );
      if (tiRes.ok) {
        const ti = await tiRes.json();
        if (typeof ti?.scope === 'string') {
          actualGrantedScopes = ti.scope
            .split(/\s+/)
            .map((s: string) => s.trim())
            .filter(Boolean);
        }
        if (Number(ti?.expires_in) > 0) {
          expiresInSeconds = Number(ti.expires_in);
        }
      }
    } catch {
      // Backend /api/drive/verify-permission also performs authoritative tokeninfo verification
    }

    const hasDriveFile =
      actualGrantedScopes.includes(DRIVE_FILE_SCOPE) ||
      actualGrantedScopes.includes('https://www.googleapis.com/auth/drive');

    if (!hasDriveFile) {
      clearInMemoryToken();
      notifyAuthState();
      throw makeDriveError(
        `Required Google Drive scope (${DRIVE_FILE_SCOPE}) was not checked on the Google consent screen. Re-authenticate and grant Drive file access.`,
        {
          httpStatus: 403,
          reason: 'insufficientPermissions',
          errorKind: 'insufficient_permissions',
          googleStatus: 'PERMISSION_DENIED',
          endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo',
          method: 'GET',
          grantedScopes: actualGrantedScopes
        }
      );
    }

    cachedAccessToken = credential.accessToken;
    cachedGrantedScopes = actualGrantedScopes;
    cachedUser = {
      displayName: result.user.displayName || undefined,
      emailAddress: result.user.email || undefined,
      photoLink: result.user.photoURL || undefined
    };
    tokenExpiresAtMs = Date.now() + expiresInSeconds * 1000;
    notifyAuthState();

    return {
      user: cachedUser,
      accessToken: cachedAccessToken,
      grantedScopes: [...cachedGrantedScopes]
    };
  } catch (err: any) {
    const code = String(err?.code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw makeDriveError(
        'Google Sign-In popup was closed before completing authorization. No token was issued.',
        { reason: 'popup_closed', errorKind: 'popup_closed' }
      );
    }
    if (code === 'auth/popup-blocked') {
      throw makeDriveError(
        'Browser blocked the Google Sign-In popup. Allow popups for this site and try again.',
        { reason: 'popup_failed_to_open', errorKind: 'popup_blocked' }
      );
    }
    if (code === 'auth/user-cancelled' || String(err?.message || '').includes('access_denied')) {
      throw makeDriveError('Google Drive authorization was denied on the consent screen.', {
        httpStatus: 403,
        reason: 'access_denied',
        errorKind: 'access_denied'
      });
    }
    if (err?.errorKind) throw err;
    throw makeDriveError(err?.message || 'Google Sign-In popup failed.', {
      httpStatus: 401,
      reason: code || 'firebase_oauth_failed',
      errorKind: 'token_error'
    });
  } finally {
    isSigningIn = false;
  }
};

/**
 * Secondary GIS OAuth Sign-In (useful for incremental Drive scope consent).
 */
export const googleSignInViaGis = (promptMode: string = 'consent'): Promise<{
  user: DriveUserProfile | null;
  accessToken: string;
  grantedScopes: string[];
}> => {
  if (authRequestInFlight) {
    return Promise.reject(
      makeDriveError('A Google Sign-In authorization window is already open.', {
        reason: 'auth_in_progress',
        errorKind: 'popup_closed'
      })
    );
  }

  const tokenClient = ensureTokenClientInitialized();
  if (!tokenClient) {
    preloadGsi().catch(() => {});
    return Promise.reject(
      makeDriveError('Google Identity Services is still loading. Try again in 1 second.', {
        httpStatus: 503,
        reason: 'gsi_not_ready',
        errorKind: 'token_error'
      })
    );
  }

  return new Promise((resolve, reject) => {
    authRequestInFlight = true;
    isSigningIn = true;
    pendingGisResolve = resolve;
    pendingGisReject = reject;

    try {
      tokenClient.requestAccessToken({
        prompt: promptMode,
        scope: SCOPES.join(' ')
      });
    } catch (err: any) {
      pendingGisResolve = null;
      pendingGisReject = null;
      authRequestInFlight = false;
      isSigningIn = false;
      reject(
        makeDriveError(err?.message || 'Failed to open Google OAuth popup.', {
          reason: 'popup_failed_to_open',
          errorKind: 'popup_blocked'
        })
      );
    }
  });
};

// Primary entry point per workspace-integration skill (Firebase Auth)
export const googleSignIn = (promptMode: string = 'consent') => googleSignInViaFirebasePopup(promptMode);

export const requestUploadScopeOnly = () => googleSignInViaFirebasePopup('consent');

export const refreshDriveAccessToken = async (): Promise<string> => {
  const res = await googleSignInViaFirebasePopup('consent');
  return res.accessToken;
};

export const getAccessToken = async (): Promise<string | null> => {
  if (!cachedAccessToken) return null;
  if (tokenExpiresAtMs > 0 && Date.now() >= tokenExpiresAtMs - 60_000) {
    return null;
  }
  return cachedAccessToken;
};

export const getTokenRemainingSeconds = (): number => {
  if (!cachedAccessToken || !tokenExpiresAtMs) return 0;
  return Math.max(0, Math.floor((tokenExpiresAtMs - Date.now()) / 1000));
};

export const getCurrentDriveUser = (): DriveUserProfile | null => cachedUser;

export const getGrantedDriveScopes = (): string[] => [...cachedGrantedScopes];

export const logout = async () => {
  const tokenToRevoke = cachedAccessToken;
  clearInMemoryToken();
  notifyAuthState();

  try {
    if (getApps().length > 0) {
      await getAuth(getApp()).signOut();
    }
  } catch {
    // Ignore if already signed out
  }

  if (tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    await new Promise<void>((resolve) => {
      window.google!.accounts!.oauth2!.revoke!(tokenToRevoke, () => resolve());
    });
  }
};

async function requireValidToken(): Promise<string> {
  const valid = await getAccessToken();
  if (valid) return valid;
  throw makeDriveError(
    'Your Google Drive access token is missing or expired. Click Sign in with Google to re-authenticate.',
    {
      httpStatus: 401,
      reason: 'token_missing_or_expired',
      errorKind: 'token_error'
    }
  );
}

async function fetchBackendDriveJson<T>(url: string, init: RequestInit): Promise<T> {
  const token = await requireValidToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });

  const data: any = await res.json().catch(() => ({}));

  if (!res.ok) {
    const status = data?.httpStatus || res.status;
    const reason = data?.reason || null;
    if (status === 401 && (reason === 'token_expired' || reason === 'invalid_or_expired_token')) {
      clearInMemoryToken();
      notifyAuthState();
    }
    throw makeDriveError(data?.error || `Google Drive request failed (HTTP ${res.status})`, {
      httpStatus: status,
      reason,
      errorKind:
        status === 401
          ? 'token_error'
          : reason === 'insufficientPermissions' || reason === 'insufficientFilePermissions'
            ? 'insufficient_permissions'
            : 'api_error',
      googleStatus: data?.googleStatus || null,
      endpoint: data?.endpoint || null,
      method: data?.method || null,
      requiresPickerSelection: Boolean(data?.requiresPickerSelection),
      diagnostic: data?.diagnostic || null,
      steps: Array.isArray(data?.steps) ? data.steps : undefined,
      grantedScopes: data?.grantedScopes || null,
      existingFile: data?.existingFile || null
    });
  }

  return data as T;
}

export async function verifyDriveUploadPermission(): Promise<DrivePermissionCheckResult> {
  const data = await fetchBackendDriveJson<DrivePermissionCheckResult>('/api/drive/verify-permission', {
    method: 'GET'
  });
  if (data.user) cachedUser = data.user;
  if (Array.isArray(data.grantedScopes)) cachedGrantedScopes = data.grantedScopes;
  if (typeof data.expiresInSeconds === 'number' && data.expiresInSeconds > 0) {
    tokenExpiresAtMs = Date.now() + data.expiresInSeconds * 1000;
  }
  notifyAuthState();
  return data;
}

/**
 * Phase 2/4: Opens the Google Picker UI (no developer key per workspace-integration reference)
 * configured for selecting the existing "HI THE POWERFUL" Google Drive folder.
 */
export async function openHiFolderPicker(): Promise<{
  id: string;
  name: string;
  mimeType?: string;
} | null> {
  const accessToken = await requireValidToken();
  await loadGooglePickerApi();

  const pickerApi = window.google?.picker as any;
  if (!pickerApi) {
    throw makeDriveError('Google Picker API did not initialize.', { httpStatus: 503, reason: 'picker_unavailable' });
  }

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise((resolve, reject) => {
    try {
      const folderView = new pickerApi.DocsView(pickerApi.ViewId.FOLDERS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(true)
        .setMimeTypes('application/vnd.google-apps.folder');
      if (typeof folderView.setEnableDrives === 'function') {
        folderView.setEnableDrives(true);
      }

      const builder = new pickerApi.PickerBuilder()
        .addView(folderView)
        .setTitle(`Select the existing "${TARGET_FOLDER_NAME}" folder`)
        .setOAuthToken(accessToken)
        .setOrigin(pickerOrigin)
        .setCallback((data: any) => {
          if (data?.action === pickerApi.Action.PICKED) {
            const doc = Array.isArray(data.docs) ? data.docs[0] : null;
            if (!doc?.id) {
              reject(makeDriveError('No folder was returned by Google Picker.', { reason: 'picker_empty' }));
              return;
            }
            resolve({
              id: doc.id,
              name: doc.name || '',
              mimeType: doc.mimeType
            });
          } else if (data?.action === pickerApi.Action.CANCEL) {
            resolve(null);
          }
        });

      if (pickerApi.Feature?.SUPPORT_DRIVES && typeof builder.enableFeature === 'function') {
        builder.enableFeature(pickerApi.Feature.SUPPORT_DRIVES);
      }

      const picker = builder.build();
      picker.setVisible(true);
    } catch (err: any) {
      reject(makeDriveError(err?.message || 'Failed opening Google Picker.', { reason: 'picker_open_failed' }));
    }
  });
}

export async function connectSelectedHiFolder(
  folderId: string,
  selectionMethod: 'picker' | 'metadata_lookup' = 'picker'
): Promise<{
  connected: boolean;
  pickerAuthorized?: boolean;
  warning?: string | null;
  connection: DriveFolderConnection;
}> {
  return fetchBackendDriveJson('/api/drive/connect-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folderId, selectionMethod })
  });
}

export async function getFolderConnectionStatus(liveVerify = false): Promise<{
  connected: boolean;
  liveVerified?: boolean;
  pickerAuthorized?: boolean;
  canAddChildren?: boolean;
  writeProbeOk?: boolean;
  targetFolderName: string;
  connection: DriveFolderConnection | null;
}> {
  if (liveVerify && (await getAccessToken())) {
    return fetchBackendDriveJson('/api/drive/folder-connection', { method: 'GET' });
  }
  const res = await fetch('/api/drive/folder-connection');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw makeDriveError(err?.error || 'Could not inspect folder connection.', { httpStatus: res.status });
  }
  return res.json();
}

export async function disconnectHiFolder(): Promise<void> {
  await fetch('/api/drive/folder-connection', { method: 'DELETE' });
}

export async function findExistingHiFolders(): Promise<{
  targetFolderName: string;
  count: number;
  requiresPickerForDriveFileWrite?: boolean;
  folders: DriveFileItem[];
}> {
  return fetchBackendDriveJson('/api/drive/find-hi-folder', { method: 'GET' });
}

export async function getDriveDiagnostics(includeLiveCheck = false): Promise<any> {
  const token = await getAccessToken();
  if (includeLiveCheck && token) {
    return fetchBackendDriveJson('/api/drive/diagnostics', { method: 'GET' });
  }
  const res = await fetch('/api/drive/diagnostics');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw makeDriveError(data?.error || 'Failed to fetch Drive diagnostics.', {
      httpStatus: res.status,
      reason: data?.reason || null,
      requiresPickerSelection: Boolean(data?.requiresPickerSelection)
    });
  }
  return data;
}

export async function listConnectedFolderFiles(
  parentId?: string,
  searchQuery = ''
): Promise<{
  rootFolderId: string;
  rootFolderName: string;
  currentFolderId: string;
  breadcrumbs: Array<{ id: string; name: string }>;
  files: DriveFileItem[];
}> {
  const params = new URLSearchParams();
  if (parentId) params.set('parentId', parentId);
  if (searchQuery.trim()) params.set('q', searchQuery.trim());
  const qs = params.toString();
  return fetchBackendDriveJson(`/api/drive/folder/files${qs ? `?${qs}` : ''}`, {
    method: 'GET'
  });
}

export async function createSubfolderInConnectedFolder(
  name: string,
  parentId?: string
): Promise<{ created: boolean; alreadyExists: boolean; folder: DriveFileItem }> {
  return fetchBackendDriveJson('/api/drive/folder/subfolders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parentId })
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function uploadFileToConnectedFolder(params: {
  name: string;
  file?: File;
  contentText?: string;
  mimeType?: string;
  parentId?: string;
  duplicateStrategy?: 'error' | 'rename' | 'overwrite';
}): Promise<{
  success: boolean;
  action: 'created' | 'overwritten' | 'renamed';
  file: DriveFileItem;
  verification: {
    localSizeBytes: number;
    driveSizeBytes: number | null;
    sizeMatch: boolean;
    localSha256: string;
    driveSha256: string | null;
    sha256Match: boolean;
    verified: boolean;
  };
}> {
  if (params.file && params.file.size > 8 * 1024 * 1024) {
    // Large files use explicit chunked resumable upload with 308 resume recovery
    return resumableUploadLargeFileToConnectedFolder({
      file: params.file,
      parentId: params.parentId,
      duplicateStrategy: params.duplicateStrategy || 'error'
    });
  }

  let contentBase64: string | undefined;
  let contentText = params.contentText;
  let mimeType = params.mimeType;

  if (params.file) {
    const ab = await params.file.arrayBuffer();
    contentBase64 = arrayBufferToBase64(ab);
    mimeType = mimeType || params.file.type || 'application/octet-stream';
  }

  return fetchBackendDriveJson('/api/drive/folder/upload-file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: params.name,
      parentId: params.parentId,
      mimeType,
      contentBase64,
      contentText,
      duplicateStrategy: params.duplicateStrategy || 'error'
    })
  });
}

async function computeArrayBufferSha256(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function resumableUploadLargeFileToConnectedFolder(params: {
  file: File;
  parentId?: string;
  duplicateStrategy?: 'error' | 'rename' | 'overwrite';
  onProgress?: (uploadedBytes: number, totalBytes: number) => void;
}) {
  const existingList = await listConnectedFolderFiles(params.parentId);
  const existingMatch = existingList.files.find(
    (f) => f.name === params.file.name && f.mimeType !== 'application/vnd.google-apps.folder'
  );

  let targetName = params.file.name;
  let overwriteFileId: string | undefined;

  if (existingMatch) {
    const strategy = params.duplicateStrategy || 'error';
    if (strategy === 'error') {
      throw makeDriveError(`A file named "${params.file.name}" already exists in this folder.`, {
        httpStatus: 409,
        reason: 'duplicate_filename',
        existingFile: existingMatch
      });
    }
    if (strategy === 'overwrite') {
      overwriteFileId = existingMatch.id;
    } else if (strategy === 'rename') {
      const taken = new Set(existingList.files.map((f) => f.name));
      const dot = targetName.lastIndexOf('.');
      const stem = dot > 0 ? targetName.slice(0, dot) : targetName;
      const ext = dot > 0 ? targetName.slice(dot) : '';
      let n = 1;
      while (taken.has(`${stem} (${n})${ext}`)) n++;
      targetName = `${stem} (${n})${ext}`;
    }
  }

  const totalSize = params.file.size;
  const mimeType = params.file.type || 'application/octet-stream';
  const session = await fetchBackendDriveJson<{ uploadUrl: string }>('/api/drive/folder/resumable/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: targetName,
      totalSize,
      mimeType,
      parentId: params.parentId,
      overwriteFileId
    })
  });

  const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MiB aligned (16 * 256 KiB)
  let offset = 0;
  let uploadedFile: DriveFileItem | null = null;
  let retries = 0;

  while (offset < totalSize || totalSize === 0) {
    const end = Math.min(totalSize, offset + CHUNK_SIZE);
    const chunkBuf = await params.file.slice(offset, end).arrayBuffer();
    const chunkBase64 = arrayBufferToBase64(chunkBuf);

    try {
      const resp = await fetchBackendDriveJson<{ completed: boolean; nextOffset?: number; file?: DriveFileItem }>(
        '/api/drive/folder/resumable/chunk',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uploadUrl: session.uploadUrl,
            chunkBase64,
            offset,
            totalSize,
            mimeType
          })
        }
      );

      retries = 0;
      if (resp.completed && resp.file) {
        uploadedFile = resp.file;
        params.onProgress?.(totalSize, totalSize);
        break;
      }
      offset = typeof resp.nextOffset === 'number' ? resp.nextOffset : end;
      params.onProgress?.(offset, totalSize);
    } catch (err) {
      if (retries < 3 && totalSize > 0) {
        retries++;
        const statusResp = await fetchBackendDriveJson<{ completed: boolean; nextOffset?: number; file?: DriveFileItem }>(
          '/api/drive/folder/resumable/status',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uploadUrl: session.uploadUrl, totalSize })
          }
        );
        if (statusResp.completed && statusResp.file) {
          uploadedFile = statusResp.file;
          break;
        }
        offset = typeof statusResp.nextOffset === 'number' ? statusResp.nextOffset : offset;
        continue;
      }
      throw err;
    }
  }

  if (!uploadedFile?.id) {
    throw makeDriveError('Resumable upload completed without returning Drive file metadata.');
  }

  const fullAb = await params.file.arrayBuffer();
  const localSha256 = await computeArrayBufferSha256(fullAb);
  const { metadata } = await getConnectedFolderFileMetadata(uploadedFile.id);
  const driveSizeBytes = metadata.size !== undefined ? Number(metadata.size) : null;
  const driveSha256 = metadata.sha256Checksum ? String(metadata.sha256Checksum).toLowerCase() : null;
  const sizeMatch = driveSizeBytes === totalSize;
  const sha256Match = driveSha256 ? driveSha256 === localSha256.toLowerCase() : false;

  return {
    success: sizeMatch && (driveSha256 ? sha256Match : true),
    action: (overwriteFileId ? 'overwritten' : existingMatch ? 'renamed' : 'created') as
      | 'created'
      | 'overwritten'
      | 'renamed',
    file: metadata,
    verification: {
      localSizeBytes: totalSize,
      driveSizeBytes,
      sizeMatch,
      localSha256,
      driveSha256,
      sha256Match,
      verified: sizeMatch && (driveSha256 ? sha256Match : true)
    }
  };
}

export async function updateConnectedFolderFile(
  fileId: string,
  params: { name?: string; contentText?: string; contentBase64?: string; mimeType?: string }
) {
  return fetchBackendDriveJson<{
    success: boolean;
    file: DriveFileItem;
    verification: {
      localSizeBytes: number;
      driveSizeBytes: number | null;
      sizeMatch: boolean;
      localSha256: string;
      driveSha256: string | null;
      sha256Match: boolean;
      verified: boolean;
    };
  }>(`/api/drive/folder/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
}

export async function getConnectedFolderFileMetadata(fileId: string): Promise<{
  metadata: DriveFileItem;
  breadcrumbs: Array<{ id: string; name: string }>;
}> {
  return fetchBackendDriveJson(`/api/drive/folder/files/${encodeURIComponent(fileId)}/metadata`, {
    method: 'GET'
  });
}

export async function downloadConnectedFolderFile(
  fileId: string,
  fallbackName = 'download'
): Promise<{ fileName: string; sizeBytes: number; sha256: string | null; textPreview?: string }> {
  const token = await requireValidToken();
  const res = await fetch(`/api/drive/folder/files/${encodeURIComponent(fileId)}/download`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw makeDriveError(errData?.error || `Download failed (HTTP ${res.status})`, {
      httpStatus: res.status,
      reason: errData?.reason || null
    });
  }

  const blob = await res.blob();
  const sha256 = res.headers.get('X-Drive-Sha256');
  const fileName = res.headers.get('X-Drive-File-Name') || fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  let textPreview: string | undefined;
  if (blob.size <= 512 * 1024 && (blob.type.startsWith('text/') || /\.(?:ts|tsx|js|jsx|py|json|md|txt|css|html)$/i.test(fileName))) {
    textPreview = await blob.text().catch(() => undefined);
  }

  return { fileName, sizeBytes: blob.size, sha256, textPreview };
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  await fetchBackendDriveJson(`/api/drive/folder/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'X-Confirm-Delete': 'true'
    },
    body: JSON.stringify({ confirmDelete: true })
  });
}

export async function syncHigherRepoProjectToDrive(
  projectId: string,
  parentId?: string,
  duplicateStrategy: 'overwrite' | 'rename' | 'error' = 'overwrite'
) {
  return fetchBackendDriveJson<{
    success: boolean;
    projectId: string;
    projectFolderId: string;
    projectFolderName: string;
    uploadedCount: number;
    files: Array<{
      path: string;
      fileId: string;
      action: string;
      sizeMatch: boolean;
      sha256Match: boolean;
    }>;
  }>('/api/drive/folder/upload-higher-repo-project', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, parentId, duplicateStrategy })
  });
}

export async function runPhase6LiveVerificationSuite(): Promise<Phase6VerificationResult> {
  return fetchBackendDriveJson<Phase6VerificationResult>('/api/drive/folder/run-verification-test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmVerificationTest: true })
  });
}

export async function uploadCompleteSourceArchiveToDrive(
  parentId?: string
): Promise<DriveUploadCompleteSourceResult> {
  return fetchBackendDriveJson<DriveUploadCompleteSourceResult>('/api/drive/upload-complete-source', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(parentId ? { parentId } : {})
  });
}

export interface Batch989Summary {
  zipExists: boolean;
  manifestExists: boolean;
  folderId: string | null;
  folderName: string;
  totalFiles: number;
  uploadedCount: number;
  failedCount: number;
  pendingCount: number;
  totalBatches: number;
  updatedAt: string | null;
  batches: Array<{
    batchNumber: number;
    rangeLabel: string;
    total: number;
    uploaded: number;
    failed: number;
    pending: number;
  }>;
  failedEntries: Array<{
    index: number;
    path: string;
    error: string | null;
  }>;
}

export interface Batch989VerifyReport {
  verifiedAt: string;
  folderName: string;
  folderId: string;
  expectedTotal: number;
  driveTotalFilesFound: number;
  driveSubdirectoriesCount: number;
  verifiedExactCount: number;
  missingCount: number;
  mismatchCount: number;
  complete989Verified: boolean;
  missingInDrive: string[];
  sizeOrHashMismatches: string[];
  manifestSavedPath: string;
}

export async function getBatch989UploadStatus(): Promise<Batch989Summary> {
  const res = await fetch('/api/drive/folder/batch-989/status');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw makeDriveError(err?.error || 'Could not load 989-file batch upload status.', { httpStatus: res.status });
  }
  return res.json();
}

export async function uploadBatch989ToDrive(params: {
  batchNumber?: number;
  mode?: 'batch' | 'retry-failed';
}): Promise<{
  completed: boolean;
  tokenExpiredMidBatch: boolean;
  fatal403Error?: {
    httpStatus: number;
    reason: string | null;
    message: string;
    endpoint?: string | null;
    method?: string | null;
    requiresPickerSelection?: boolean;
  } | null;
  requiresPickerSelection?: boolean;
  batchNumber: number | null;
  processedInCall: number;
  uploadedNow: number;
  failedNow: number;
  summary: Batch989Summary;
}> {
  return fetchBackendDriveJson('/api/drive/folder/batch-989/upload-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
}

export async function verifyAll989FilesInDrive(): Promise<Batch989VerifyReport> {
  return fetchBackendDriveJson('/api/drive/folder/batch-989/verify-drive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
}


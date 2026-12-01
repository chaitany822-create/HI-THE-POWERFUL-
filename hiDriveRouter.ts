/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Server-side Google Drive API & Folder Confinement Router for "HI THE POWERFUL"
 *
 * Security & Confinement Guarantees:
 * - Never stores OAuth client secrets, access tokens, or refresh tokens on disk or in responses
 * - Validates Bearer token validity, expiration, OAuth Client ID, and drive.file scope on every call
 * - Enforces connection strictly to an existing folder named exactly "HI THE POWERFUL"
 * - Prevents duplicate folder creation by checking existing subfolders before creation
 * - Confines all listing, upload, update, download, metadata, and delete operations to the connected
 *   "HI THE POWERFUL" folder and its verified descendant subfolders
 * - Supports resumable uploads with transient retry & 308 Resume Incomplete byte-offset recovery
 * - Verifies uploaded byte size and SHA-256 checksums against real Google Drive API metadata
 */

import express, { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { hiHigherRepository } from './src/server/hiHigherRepository';
import { attachBatch989Routes } from './src/server/hiDrive989BatchUploader';

const ARCHIVE_FILENAME = 'HI_3.0_COMPLETE_SOURCE.zip';
const TARGET_FOLDER_NAME = 'HI THE POWERFUL';
const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
const FIREBASE_PROJECT_NUMBER = '363839700390';
const FIREBASE_APPLET_OAUTH_CLIENT_ID = '363839700390-6pimfos2nfkfg9fpr4nd8lr0e8loe5nd.apps.googleusercontent.com';

const REQUIRED_DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const METADATA_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly';

const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB (32 * 256 KiB alignment)
const FOLDER_CONNECTION_STATE_PATH = path.resolve(
  process.cwd(),
  'HI',
  'HIGHER_REPO',
  '_drive_connection.json'
);

const DRIVE_FILE_FIELDS =
  'id,name,mimeType,size,sha256Checksum,md5Checksum,parents,version,createdTime,modifiedTime,webViewLink,webContentLink,capabilities,trashed';

const RATE_LIMIT_403_REASONS = new Set([
  'userRateLimitExceeded',
  'rateLimitExceeded',
  'dailyLimitExceeded',
  'sharingRateLimitExceeded',
  'quotaExceeded',
  'backendError',
  'internalError'
]);

interface StoredFolderConnection {
  folderName: string;
  folderId: string;
  parentFolderId: string | null;
  parents: string[];
  driveId: string | null;
  mimeType: string;
  webViewLink: string | null;
  connectionStatus: 'connected';
  selectionMethod: 'picker' | 'metadata_lookup';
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

export interface DriveFailureDiagnosticRecord {
  timestamp: string;
  endpoint: string;
  method: string;
  httpStatus: number;
  reason: string | null;
  googleStatus: string | null;
  domain: string | null;
  message: string;
  requiresPickerSelection: boolean;
  authState: {
    hasToken: boolean;
    clientId: string | null;
    grantedScopes: string[] | null;
    folderConnected: boolean;
    folderId: string | null;
    selectionMethod: string | null;
  };
}

interface GoogleStructuredError {
  status: number;
  message: string;
  reason?: string;
  googleStatus?: string;
  domain?: string;
  endpoint?: string;
  method?: string;
  requiresPickerSelection?: boolean;
  details?: any;
  grantedScopes?: string[];
  diagnostic?: DriveFailureDiagnosticRecord;
}

const RECENT_DRIVE_FAILURES: DriveFailureDiagnosticRecord[] = [];
const TOKEN_VERIFY_CACHE = new Map<
  string,
  {
    expiresAtMs: number;
    result: {
      clientId: string;
      expectedClientId: string;
      grantedScopes: string[];
      hasUploadPermission: boolean;
      hasMetadataReadonly: boolean;
      expiresInSeconds: number | null;
      user: any;
      storageQuota: any;
    };
  }
>();

function recordDriveFailureDiagnostic(rec: DriveFailureDiagnosticRecord): void {
  RECENT_DRIVE_FAILURES.unshift(rec);
  if (RECENT_DRIVE_FAILURES.length > 30) {
    RECENT_DRIVE_FAILURES.length = 30;
  }
}

function redactEndpointUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (u.searchParams.has('access_token')) {
      u.searchParams.set('access_token', '[REDACTED]');
    }
    return `${u.origin}${u.pathname}${u.search ? u.search.slice(0, 140) : ''}`;
  } catch {
    return String(rawUrl || '').split('?')[0];
  }
}

function getConfiguredGoogleClientId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed?.oAuthClientId && typeof parsed.oAuthClientId === 'string') {
        return parsed.oAuthClientId.trim();
      }
    }
  } catch {
    // Fallback to env/default
  }
  return process.env.GOOGLE_CLIENT_ID?.trim() || FIREBASE_APPLET_OAUTH_CLIENT_ID;
}

function isAllowedGoogleClientId(tokenClientId: string | null): boolean {
  if (!tokenClientId) return true;
  const expected = getConfiguredGoogleClientId();
  if (tokenClientId === expected || tokenClientId === FIREBASE_APPLET_OAUTH_CLIENT_ID) {
    return true;
  }
  const envId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (envId && tokenClientId === envId) {
    return true;
  }
  // Allow OAuth Web Clients minted by Firebase Auth / Identity Toolkit within the same GCP project
  if (new RegExp(`^${FIREBASE_PROJECT_NUMBER}-[a-z0-9]+\\.apps\\.googleusercontent\\.com$`, 'i').test(tokenClientId)) {
    return true;
  }
  return false;
}

function createApiError(info: GoogleStructuredError): Error & GoogleStructuredError {
  const err = new Error(info.message) as Error & GoogleStructuredError;
  err.status = info.status;
  err.reason = info.reason;
  err.googleStatus = info.googleStatus;
  err.domain = info.domain;
  err.endpoint = info.endpoint;
  err.method = info.method;
  err.requiresPickerSelection = info.requiresPickerSelection;
  err.details = info.details;
  err.grantedScopes = info.grantedScopes;
  err.diagnostic = info.diagnostic;
  return err;
}

async function parseGoogleApiFailure(
  res: globalThis.Response,
  fallbackMessage: string,
  grantedScopes?: string[],
  meta?: { endpoint?: string; method?: string; hasToken?: boolean; clientId?: string | null }
): Promise<Error & GoogleStructuredError> {
  const rawText = await res.text().catch(() => '');
  let parsed: any = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = null;
  }

  const gErr = parsed?.error;
  const firstError = Array.isArray(gErr?.errors) && gErr.errors.length > 0 ? gErr.errors[0] : null;
  const reason =
    firstError?.reason ||
    gErr?.details?.[0]?.reason ||
    parsed?.error_description ||
    gErr?.status ||
    undefined;
  const domain = firstError?.domain || gErr?.details?.[0]?.domain || undefined;
  const googleStatus = gErr?.status || undefined;
  const rawMessage = gErr?.message || parsed?.error_description || parsed?.error || rawText || fallbackMessage;

  const stored = readStoredFolderConnection();
  let requiresPickerSelection = false;
  let diagnosticHint = '';

  if (res.status === 403) {
    if (reason === 'insufficientFilePermissions') {
      requiresPickerSelection = true;
      diagnosticHint = stored?.selectionMethod === 'metadata_lookup'
        ? ` The "${TARGET_FOLDER_NAME}" folder was connected via metadata lookup rather than Google Picker. Under the drive.file permission, select "${TARGET_FOLDER_NAME}" via Google Picker so Google Drive grants upload access.`
        : ` Under the drive.file permission, re-select "${TARGET_FOLDER_NAME}" via Google Picker and confirm your Google account has Editor/Owner rights.`;
    } else if (reason === 'insufficientPermissions') {
      diagnosticHint =
        ' Grant Google Drive (drive.file) permission on the sign-in screen, then select "HI THE POWERFUL" in Google Picker.';
    } else if (reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED') {
      diagnosticHint =
        ' Google Drive API (drive.googleapis.com) is disabled on the Google Cloud project.';
    } else if (reason === 'storageQuotaExceeded') {
      diagnosticHint = ' Google Drive account storage quota is full.';
    } else if (RATE_LIMIT_403_REASONS.has(String(reason || ''))) {
      diagnosticHint = ' Google Drive API per-user rate limit exceeded; retry with backoff.';
    } else if (reason === 'domainPolicy' || reason === 'orgPolicyConstraint') {
      diagnosticHint = ' Google Workspace domain/organization policy restricts external Drive app access.';
    }
  }

  const fullMessage = `${rawMessage}${reason ? ` [reason: ${reason}]` : ''}${diagnosticHint}`;
  const cleanEndpoint = redactEndpointUrl(meta?.endpoint || res.url || '');
  const diagnostic: DriveFailureDiagnosticRecord = {
    timestamp: new Date().toISOString(),
    endpoint: cleanEndpoint,
    method: meta?.method || 'GET',
    httpStatus: res.status || 502,
    reason: reason || null,
    googleStatus: googleStatus || null,
    domain: domain || null,
    message: fullMessage,
    requiresPickerSelection,
    authState: {
      hasToken: meta?.hasToken ?? true,
      clientId: meta?.clientId ?? null,
      grantedScopes: grantedScopes || null,
      folderConnected: Boolean(stored?.folderId),
      folderId: stored?.folderId || null,
      selectionMethod: stored?.selectionMethod || null
    }
  };
  recordDriveFailureDiagnostic(diagnostic);

  return createApiError({
    status: res.status || 502,
    message: fullMessage,
    reason,
    googleStatus,
    domain,
    endpoint: cleanEndpoint,
    method: meta?.method || 'GET',
    requiresPickerSelection,
    details: gErr?.details || gErr?.errors || undefined,
    grantedScopes,
    diagnostic
  });
}

async function driveFetchWithRetry(
  url: string,
  init: RequestInit,
  options?: { maxRetries?: number; endpointLabel?: string; grantedScopes?: string[] }
): Promise<globalThis.Response> {
  const maxRetries = options?.maxRetries ?? 4;
  let attempt = 0;

  while (true) {
    const res = await fetch(url, init);
    if (res.ok || res.status === 308) {
      return res;
    }

    const shouldInspectRetry = res.status === 429 || res.status === 408 || res.status === 403 || res.status >= 500;
    if (!shouldInspectRetry || attempt >= maxRetries) {
      return res;
    }

    let retryable = res.status === 429 || res.status === 408 || res.status >= 500;
    if (res.status === 403) {
      const cloneText = await res.clone().text().catch(() => '');
      try {
        const parsed = JSON.parse(cloneText);
        const reason =
          parsed?.error?.errors?.[0]?.reason ||
          parsed?.error?.details?.[0]?.reason ||
          parsed?.error?.status ||
          '';
        retryable = RATE_LIMIT_403_REASONS.has(String(reason));
      } catch {
        retryable = /rateLimitExceeded|userRateLimitExceeded|quotaExceeded/i.test(cloneText);
      }
    }

    if (!retryable) {
      return res;
    }

    attempt++;
    const retryAfterHdr = Number(res.headers.get('retry-after') || 0);
    const baseMs = retryAfterHdr > 0 ? retryAfterHdr * 1000 : Math.min(12_000, 500 * Math.pow(2, attempt - 1));
    const jitterMs = Math.floor(Math.random() * 250);
    await new Promise((r) => setTimeout(r, baseMs + jitterMs));
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

function escapeDriveQueryValue(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

function isAllowedUploadUrl(uploadUrl: string): boolean {
  try {
    const u = new URL(uploadUrl);
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'www.googleapis.com' || u.hostname === 'upload.googleapis.com')
    );
  } catch {
    return false;
  }
}

function validateCleanName(rawName: unknown, label = 'filename'): string {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (!name || name.length > 255) {
    throw createApiError({
      status: 400,
      reason: 'invalid_name',
      message: `Invalid ${label}: must be 1–255 characters.`
    });
  }
  if (/[\x00-\x1f/]/.test(name) || name === '.' || name === '..') {
    throw createApiError({
      status: 400,
      reason: 'invalid_name',
      message: `Invalid ${label}: slashes and control characters are not allowed.`
    });
  }
  return name;
}

async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function readStoredFolderConnection(): StoredFolderConnection | null {
  try {
    if (!fs.existsSync(FOLDER_CONNECTION_STATE_PATH)) return null;
    const parsed = JSON.parse(fs.readFileSync(FOLDER_CONNECTION_STATE_PATH, 'utf8'));
    if (!parsed?.folderId || parsed?.folderName !== TARGET_FOLDER_NAME) return null;
    return parsed as StoredFolderConnection;
  } catch {
    return null;
  }
}

function saveStoredFolderConnection(conn: StoredFolderConnection): void {
  fs.mkdirSync(path.dirname(FOLDER_CONNECTION_STATE_PATH), { recursive: true });
  const tmpPath = `${FOLDER_CONNECTION_STATE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(conn, null, 2), 'utf8');
  fs.renameSync(tmpPath, FOLDER_CONNECTION_STATE_PATH);
}

function clearStoredFolderConnection(): void {
  if (fs.existsSync(FOLDER_CONNECTION_STATE_PATH)) {
    fs.unlinkSync(FOLDER_CONNECTION_STATE_PATH);
  }
}

async function verifyGoogleTokenAndDriveAccess(accessToken: string, bypassCache = false) {
  const tokenKey = crypto.createHash('sha256').update(accessToken).digest('hex');
  if (!bypassCache) {
    const cached = TOKEN_VERIFY_CACHE.get(tokenKey);
    if (cached && Date.now() < cached.expiresAtMs) {
      return cached.result;
    }
  }

  const expectedClientId = getConfiguredGoogleClientId();
  const tokenInfoUrl = `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`;
  const tokenInfoRes = await driveFetchWithRetry(tokenInfoUrl, { method: 'GET' }, { maxRetries: 2 });
  if (!tokenInfoRes.ok) {
    TOKEN_VERIFY_CACHE.delete(tokenKey);
    const tokenErr = await parseGoogleApiFailure(
      tokenInfoRes,
      'Invalid or expired Google OAuth access token.',
      undefined,
      { endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo', method: 'GET', hasToken: true }
    );
    tokenErr.status = 401;
    tokenErr.reason = tokenErr.reason || 'invalid_or_expired_token';
    throw tokenErr;
  }

  const tokenInfo = await tokenInfoRes.json().catch(() => ({}));
  const expiresInSeconds = tokenInfo.expires_in ? Number(tokenInfo.expires_in) : null;
  if (expiresInSeconds !== null && expiresInSeconds <= 0) {
    TOKEN_VERIFY_CACHE.delete(tokenKey);
    throw createApiError({
      status: 401,
      reason: 'token_expired',
      endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo',
      method: 'GET',
      message: 'Google OAuth access token has expired. Please sign in again to refresh.'
    });
  }

  const tokenClientId = String(tokenInfo.azp || tokenInfo.aud || '').trim() || null;
  if (!isAllowedGoogleClientId(tokenClientId)) {
    throw createApiError({
      status: 403,
      reason: 'client_id_mismatch',
      googleStatus: 'PERMISSION_DENIED',
      endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo',
      method: 'GET',
      message: `Access token belongs to unrecognized OAuth Client ID ${tokenClientId} (expected project ${FIREBASE_PROJECT_NUMBER}).`
    });
  }

  const grantedScopes = String(tokenInfo.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const hasUploadPermission =
    grantedScopes.includes(REQUIRED_DRIVE_FILE_SCOPE) ||
    grantedScopes.includes('https://www.googleapis.com/auth/drive');
  const hasMetadataReadonly =
    grantedScopes.includes(METADATA_READONLY_SCOPE) ||
    grantedScopes.includes('https://www.googleapis.com/auth/drive') ||
    grantedScopes.includes('https://www.googleapis.com/auth/drive.readonly');

  if (!hasUploadPermission) {
    throw createApiError({
      status: 403,
      reason: 'insufficientPermissions',
      googleStatus: 'PERMISSION_DENIED',
      endpoint: 'https://www.googleapis.com/oauth2/v3/tokeninfo',
      method: 'GET',
      grantedScopes,
      message: `OAuth token is missing required scope (${REQUIRED_DRIVE_FILE_SCOPE}). Granted: ${grantedScopes.join(', ') || 'none'}`
    });
  }

  const aboutEndpoint = 'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink),storageQuota';
  const aboutRes = await driveFetchWithRetry(aboutEndpoint, {
    headers: { Authorization: `Bearer ${accessToken}` }
  }, { grantedScopes });
  if (!aboutRes.ok) {
    throw await parseGoogleApiFailure(
      aboutRes,
      `Google Drive API check failed (HTTP ${aboutRes.status})`,
      grantedScopes,
      { endpoint: aboutEndpoint, method: 'GET', clientId: tokenClientId }
    );
  }

  const aboutData = await aboutRes.json().catch(() => ({}));

  const verifiedResult = {
    clientId: tokenClientId || expectedClientId,
    expectedClientId,
    grantedScopes,
    hasUploadPermission,
    hasMetadataReadonly,
    expiresInSeconds,
    user: aboutData.user || null,
    storageQuota: aboutData.storageQuota || null
  };

  const ttlMs = Math.min(45_000, Math.max(5_000, ((expiresInSeconds ?? 60) - 10) * 1000));
  TOKEN_VERIFY_CACHE.set(tokenKey, {
    expiresAtMs: Date.now() + ttlMs,
    result: verifiedResult
  });

  return verifiedResult;
}

async function fetchDriveItemMetadata(
  accessToken: string,
  itemId: string,
  fields = `${DRIVE_FILE_FIELDS},owners(displayName,emailAddress),driveId`,
  includePermissionsBestEffort = false
): Promise<any> {
  const endpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(itemId)}?supportsAllDrives=true&fields=${encodeURIComponent(fields)}`;
  const res = await driveFetchWithRetry(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!res.ok) {
    throw await parseGoogleApiFailure(
      res,
      `Failed to retrieve Drive metadata for "${itemId}" (HTTP ${res.status})`,
      undefined,
      { endpoint, method: 'GET' }
    );
  }
  const meta = await res.json();

  if (includePermissionsBestEffort) {
    try {
      const permRes = await driveFetchWithRetry(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(itemId)}?supportsAllDrives=true&fields=permissions(id,role,type,displayName,emailAddress)`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        { maxRetries: 1 }
      );
      if (permRes.ok) {
        const pData = await permRes.json().catch(() => ({}));
        if (Array.isArray(pData?.permissions)) {
          meta.permissions = pData.permissions;
        }
      }
    } catch {
      // Optional permissions field must never block folder access under drive.file or shared folders
    }
  }

  return meta;
}

async function assertConnectedHiFolder(accessToken: string): Promise<{
  stored: StoredFolderConnection;
  liveMeta: any;
}> {
  const stored = readStoredFolderConnection();
  if (!stored) {
    throw createApiError({
      status: 409,
      reason: 'folder_not_connected',
      message: `No "${TARGET_FOLDER_NAME}" folder is currently connected. Use Google Picker to select the existing "${TARGET_FOLDER_NAME}" folder first.`
    });
  }

  const liveMeta = await fetchDriveItemMetadata(accessToken, stored.folderId);
  if (liveMeta.trashed) {
    throw createApiError({
      status: 410,
      reason: 'folder_trashed',
      message: `The connected "${TARGET_FOLDER_NAME}" folder (${stored.folderId}) is currently in Google Drive Trash.`
    });
  }
  if (liveMeta.mimeType !== DRIVE_FOLDER_MIME) {
    throw createApiError({
      status: 422,
      reason: 'not_a_folder',
      message: `Connected Drive item "${stored.folderId}" is not a folder.`
    });
  }
  if (liveMeta.name !== TARGET_FOLDER_NAME) {
    throw createApiError({
      status: 422,
      reason: 'folder_name_mismatch',
      message: `Connected folder must be named "${TARGET_FOLDER_NAME}", but found "${liveMeta.name}".`
    });
  }

  return { stored, liveMeta };
}

/**
 * Confines every operation strictly to the connected "HI THE POWERFUL" folder or its verified subfolders.
 * Returns the breadcrumb chain from "HI THE POWERFUL" down to the target item (if it's inside).
 */
async function assertInsideConnectedFolder(
  accessToken: string,
  rootFolderId: string,
  targetItemId: string
): Promise<Array<{ id: string; name: string }>> {
  if (targetItemId === rootFolderId) {
    return [{ id: rootFolderId, name: TARGET_FOLDER_NAME }];
  }

  const chain: Array<{ id: string; name: string }> = [];
  let cursorId: string | null = targetItemId;
  const visited = new Set<string>();

  for (let depth = 0; depth < 16 && cursorId; depth++) {
    if (visited.has(cursorId)) break;
    visited.add(cursorId);

    const meta = await fetchDriveItemMetadata(accessToken, cursorId, 'id,name,mimeType,parents,trashed');
    if (meta.trashed) {
      throw createApiError({
        status: 404,
        reason: 'item_trashed',
        message: `Target Drive item "${meta.name || cursorId}" is in Trash.`
      });
    }

    chain.unshift({ id: meta.id, name: meta.name });
    if (meta.id === rootFolderId) {
      return chain;
    }

    const parents: string[] = Array.isArray(meta.parents) ? meta.parents : [];
    if (parents.includes(rootFolderId)) {
      chain.unshift({ id: rootFolderId, name: TARGET_FOLDER_NAME });
      return chain;
    }
    cursorId = parents[0] || null;
  }

  throw createApiError({
    status: 403,
    reason: 'folder_scope_violation',
    googleStatus: 'PERMISSION_DENIED',
    message: `Access denied: item "${targetItemId}" is outside the connected "${TARGET_FOLDER_NAME}" folder.`
  });
}

async function queryFilesInParent(
  accessToken: string,
  parentId: string,
  options?: { exactName?: string; foldersOnly?: boolean; searchContains?: string; pageSize?: number }
): Promise<any[]> {
  const parts: string[] = [`'${escapeDriveQueryValue(parentId)}' in parents`, 'trashed = false'];
  if (options?.exactName) {
    parts.push(`name = '${escapeDriveQueryValue(options.exactName)}'`);
  }
  if (options?.foldersOnly) {
    parts.push(`mimeType = '${DRIVE_FOLDER_MIME}'`);
  }
  if (options?.searchContains) {
    parts.push(`name contains '${escapeDriveQueryValue(options.searchContains)}'`);
  }

  const params = new URLSearchParams({
    q: parts.join(' and '),
    pageSize: String(options?.pageSize || 100),
    orderBy: 'folder,name',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    fields: `files(${DRIVE_FILE_FIELDS})`
  });

  const listUrl = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
  const res = await driveFetchWithRetry(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!res.ok) {
    throw await parseGoogleApiFailure(res, `Failed to list files in folder "${parentId}"`, undefined, {
      endpoint: listUrl,
      method: 'GET'
    });
  }
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.files) ? data.files : [];
}

/**
 * Executes a resumable Drive upload (create POST or update PATCH) from a Buffer
 * with transient & 403 rate-limit backoff retry + 308 Resume Incomplete byte-offset recovery,
 * then verifies Drive size & SHA-256 checksum via files.get metadata.
 */
async function resumableUploadBufferToDrive(params: {
  accessToken: string;
  name: string;
  mimeType: string;
  buffer: Buffer;
  parentId?: string;
  existingFileId?: string;
  description?: string;
  grantedScopes?: string[];
}) {
  const totalSize = params.buffer.byteLength;
  const localSha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

  const isUpdate = Boolean(params.existingFileId);
  const endpoint = isUpdate
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(params.existingFileId!)}?uploadType=resumable&supportsAllDrives=true&fields=${encodeURIComponent(DRIVE_FILE_FIELDS)}`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=${encodeURIComponent(DRIVE_FILE_FIELDS)}`;

  const metadataBody: Record<string, any> = {
    name: params.name,
    mimeType: params.mimeType || 'application/octet-stream'
  };
  if (!isUpdate && params.parentId) {
    metadataBody.parents = [params.parentId];
  }
  if (params.description) {
    metadataBody.description = params.description;
  }

  const initRes = await driveFetchWithRetry(
    endpoint,
    {
      method: isUpdate ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': params.mimeType || 'application/octet-stream',
        'X-Upload-Content-Length': String(totalSize)
      },
      body: JSON.stringify(metadataBody)
    },
    { grantedScopes: params.grantedScopes }
  );

  if (!initRes.ok) {
    throw await parseGoogleApiFailure(
      initRes,
      `Failed to initialize Drive resumable upload (HTTP ${initRes.status})`,
      params.grantedScopes,
      { endpoint, method: isUpdate ? 'PATCH' : 'POST' }
    );
  }

  const uploadUrl = initRes.headers.get('location');
  if (!uploadUrl) {
    throw createApiError({
      status: 502,
      reason: 'missing_resumable_location',
      endpoint,
      method: isUpdate ? 'PATCH' : 'POST',
      message: 'Google Drive resumable upload did not return a session Location URI.'
    });
  }

  let uploadedMeta: any = null;

  // Handle zero-byte files cleanly in a single PUT
  if (totalSize === 0) {
    const emptyPut = await driveFetchWithRetry(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Length': '0',
        'Content-Type': params.mimeType || 'application/octet-stream'
      },
      body: new Uint8Array(0)
    }, { grantedScopes: params.grantedScopes });
    if (!emptyPut.ok) {
      throw await parseGoogleApiFailure(emptyPut, 'Failed uploading 0-byte file', params.grantedScopes, {
        endpoint: uploadUrl,
        method: 'PUT'
      });
    }
    uploadedMeta = await emptyPut.json();
  } else {
    let offset = 0;
    let retries = 0;
    while (offset < totalSize) {
      const chunkSize = Math.min(UPLOAD_CHUNK_BYTES, totalSize - offset);
      const slice = params.buffer.subarray(offset, offset + chunkSize);
      const endByte = offset + slice.byteLength - 1;

      const putRes = await driveFetchWithRetry(
        uploadUrl,
        {
          method: 'PUT',
          headers: {
            'Content-Length': String(slice.byteLength),
            'Content-Range': `bytes ${offset}-${endByte}/${totalSize}`,
            'Content-Type': params.mimeType || 'application/octet-stream'
          },
          body: Uint8Array.from(slice)
        },
        { maxRetries: 4, grantedScopes: params.grantedScopes }
      );

      if (putRes.status === 308) {
        retries = 0;
        const rangeHeader = putRes.headers.get('range');
        if (rangeHeader) {
          const m = rangeHeader.match(/bytes=0-(\d+)/);
          offset = m ? Number(m[1]) + 1 : offset + slice.byteLength;
        } else {
          offset += slice.byteLength;
        }
        continue;
      }

      if (putRes.status === 200 || putRes.status === 201) {
        uploadedMeta = await putRes.json();
        offset = totalSize;
        break;
      }

      // Transient interruption recovery via Content-Range status probe
      if ((putRes.status === 408 || putRes.status === 429 || putRes.status >= 500) && retries < 3) {
        retries++;
        await new Promise((r) => setTimeout(r, 400 * retries));
        const statusRes = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Length': '0',
            'Content-Range': `bytes */${totalSize}`
          }
        });
        if (statusRes.status === 308) {
          const rangeHeader = statusRes.headers.get('range');
          const m = rangeHeader?.match(/bytes=0-(\d+)/);
          offset = m ? Number(m[1]) + 1 : 0;
          continue;
        }
        if (statusRes.status === 200 || statusRes.status === 201) {
          uploadedMeta = await statusRes.json();
          break;
        }
      }

      throw await parseGoogleApiFailure(
        putRes,
        `Resumable upload chunk failed at byte ${offset} (HTTP ${putRes.status})`,
        params.grantedScopes,
        { endpoint: uploadUrl, method: 'PUT' }
      );
    }
  }

  if (!uploadedMeta?.id) {
    throw createApiError({
      status: 502,
      reason: 'missing_drive_file_id',
      message: 'Resumable upload completed without returning a Drive file ID.'
    });
  }

  const verifiedMeta = await fetchDriveItemMetadata(params.accessToken, uploadedMeta.id, DRIVE_FILE_FIELDS);
  const driveSizeBytes = verifiedMeta.size !== undefined ? Number(verifiedMeta.size) : null;
  const driveSha256 = verifiedMeta.sha256Checksum ? String(verifiedMeta.sha256Checksum).toLowerCase() : null;
  const sizeMatch = driveSizeBytes === totalSize;
  const sha256Match = driveSha256 ? driveSha256 === localSha256.toLowerCase() : false;

  return {
    file: verifiedMeta,
    uploadSessionUri: uploadUrl,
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

function sendErrorResponse(res: Response, err: any, fallbackMessage: string) {
  const statusCode = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500;
  res.status(statusCode).json({
    error: err?.message || fallbackMessage,
    httpStatus: statusCode,
    reason: err?.reason || null,
    googleStatus: err?.googleStatus || null,
    domain: err?.domain || null,
    endpoint: err?.endpoint || null,
    method: err?.method || null,
    requiresPickerSelection: Boolean(err?.requiresPickerSelection),
    grantedScopes: err?.grantedScopes || null,
    diagnostic: err?.diagnostic || null,
    details: err?.details || null
  });
}

export function createGoogleDriveRouter() {
  const router = express.Router();

  router.get('/oauth-config', (_req: Request, res: Response) => {
    const archivePath = path.resolve(process.cwd(), ARCHIVE_FILENAME);
    const exists = fs.existsSync(archivePath) && fs.statSync(archivePath).isFile();
    const sizeBytes = exists ? fs.statSync(archivePath).size : 0;
    const storedFolder = readStoredFolderConnection();

    res.json({
      clientId: getConfiguredGoogleClientId(),
      requiredScopes: [REQUIRED_DRIVE_FILE_SCOPE, METADATA_READONLY_SCOPE],
      requiredScope: REQUIRED_DRIVE_FILE_SCOPE,
      backendSecretConfigured: Boolean(process.env.GOOGLE_CLIENT_SECRET?.trim()),
      targetFolderName: TARGET_FOLDER_NAME,
      folderConnection: storedFolder,
      archive: {
        fileName: ARCHIVE_FILENAME,
        exists,
        sizeBytes
      }
    });
  });

  router.get('/diagnostics', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const stored = readStoredFolderConnection();
    const expectedClientId = getConfiguredGoogleClientId();
    const envFlags = {
      hasGoogleClientSecret: Boolean(process.env.GOOGLE_CLIENT_SECRET?.trim()),
      hasGoogleClientIdEnv: Boolean(process.env.GOOGLE_CLIENT_ID?.trim()),
      expectedProjectNumber: FIREBASE_PROJECT_NUMBER,
      expectedClientId
    };

    if (!token) {
      res.json({
        oauthConfig: envFlags,
        authState: {
          hasToken: false,
          tokenValid: false,
          grantedScopes: null,
          user: null
        },
        folderConnection: stored
          ? {
              folderId: stored.folderId,
              folderName: stored.folderName,
              selectionMethod: stored.selectionMethod || 'metadata_lookup',
              pickerAuthorized: (stored.selectionMethod || 'metadata_lookup') === 'picker',
              capabilities: stored.capabilities
            }
          : null,
        folderProbe: null,
        recentFailures: RECENT_DRIVE_FAILURES
      });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token, true);
      let folderProbe: any = null;
      if (stored?.folderId) {
        try {
          const { liveMeta } = await assertConnectedHiFolder(token);
          const probeList = await queryFilesInParent(token, stored.folderId, { pageSize: 1 });
          folderProbe = {
            accessible: true,
            folderId: stored.folderId,
            name: liveMeta.name,
            canAddChildren: Boolean(liveMeta.capabilities?.canAddChildren),
            canEdit: Boolean(liveMeta.capabilities?.canEdit),
            listChildrenOk: true,
            sampleChildCount: probeList.length,
            selectionMethod: stored.selectionMethod || 'metadata_lookup',
            pickerAuthorized: (stored.selectionMethod || 'metadata_lookup') === 'picker'
          };
        } catch (probeErr: any) {
          folderProbe = {
            accessible: false,
            httpStatus: probeErr?.status || 500,
            reason: probeErr?.reason || null,
            requiresPickerSelection: Boolean(probeErr?.requiresPickerSelection),
            message: probeErr?.message || 'Folder probe failed'
          };
        }
      }

      res.json({
        oauthConfig: envFlags,
        authState: {
          hasToken: true,
          tokenValid: true,
          clientId: perm.clientId,
          expiresInSeconds: perm.expiresInSeconds,
          grantedScopes: perm.grantedScopes,
          hasUploadPermission: perm.hasUploadPermission,
          hasMetadataReadonly: perm.hasMetadataReadonly,
          user: perm.user,
          storageQuota: perm.storageQuota
        },
        folderConnection: stored
          ? {
              folderId: stored.folderId,
              folderName: stored.folderName,
              selectionMethod: stored.selectionMethod || 'metadata_lookup',
              pickerAuthorized: (stored.selectionMethod || 'metadata_lookup') === 'picker',
              capabilities: stored.capabilities
            }
          : null,
        folderProbe,
        recentFailures: RECENT_DRIVE_FAILURES
      });
    } catch (err: any) {
      res.status(Number(err?.status) >= 400 ? Number(err.status) : 500).json({
        oauthConfig: envFlags,
        authState: {
          hasToken: true,
          tokenValid: false,
          reason: err?.reason || null,
          grantedScopes: err?.grantedScopes || null
        },
        error: err?.message || 'Diagnostics token check failed',
        httpStatus: Number(err?.status) || 500,
        reason: err?.reason || null,
        requiresPickerSelection: Boolean(err?.requiresPickerSelection),
        recentFailures: RECENT_DRIVE_FAILURES
      });
    }
  });

  router.post('/diagnostics/clear', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'Missing Authorization Bearer token',
        httpStatus: 401,
        reason: 'missing_bearer_token'
      });
      return;
    }
    RECENT_DRIVE_FAILURES.length = 0;
    res.json({ cleared: true, recentFailuresCount: 0 });
  });

  router.get('/verify-permission', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'Missing Authorization Bearer token',
        httpStatus: 401,
        reason: 'missing_bearer_token'
      });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token, true);
      const archivePath = path.resolve(process.cwd(), ARCHIVE_FILENAME);
      const exists = fs.existsSync(archivePath) && fs.statSync(archivePath).isFile();
      const sizeBytes = exists ? fs.statSync(archivePath).size : 0;
      const expectedSha256 = exists ? await computeFileSha256(archivePath) : '';
      const folderConnection = readStoredFolderConnection();

      res.json({
        authorized: true,
        clientId: perm.clientId,
        expectedClientId: perm.expectedClientId,
        hasUploadPermission: perm.hasUploadPermission,
        hasMetadataReadonly: perm.hasMetadataReadonly,
        grantedScopes: perm.grantedScopes,
        expiresInSeconds: perm.expiresInSeconds,
        user: perm.user,
        storageQuota: perm.storageQuota,
        folderConnection,
        folderWriteCapable: Boolean(folderConnection?.capabilities?.canAddChildren),
        pickerAuthorized: folderConnection ? (folderConnection.selectionMethod || 'metadata_lookup') === 'picker' : false,
        localArchive: {
          fileName: ARCHIVE_FILENAME,
          exists,
          sizeBytes,
          expectedSha256
        }
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Permission verification failed');
    }
  });

  // =========================================================================
  // PHASE 4 — FOLDER CONNECTION ("HI THE POWERFUL")
  // =========================================================================

  router.get('/folder-connection', async (req: Request, res: Response) => {
    const stored = readStoredFolderConnection();
    const token = extractBearerToken(req);
    if (!stored) {
      res.json({
        connected: false,
        targetFolderName: TARGET_FOLDER_NAME,
        connection: null
      });
      return;
    }
    const selectionMethod: 'picker' | 'metadata_lookup' =
      stored.selectionMethod === 'picker' ? 'picker' : 'metadata_lookup';

    if (!token) {
      res.json({
        connected: true,
        liveVerified: false,
        pickerAuthorized: selectionMethod === 'picker',
        targetFolderName: TARGET_FOLDER_NAME,
        connection: {
          ...stored,
          selectionMethod
        }
      });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const liveMeta = await fetchDriveItemMetadata(token, stored.folderId, undefined, true);
      if (liveMeta.trashed) {
        throw createApiError({
          status: 410,
          reason: 'folder_trashed',
          message: `The connected "${TARGET_FOLDER_NAME}" folder (${stored.folderId}) is in Trash.`
        });
      }
      if (liveMeta.mimeType !== DRIVE_FOLDER_MIME || liveMeta.name !== TARGET_FOLDER_NAME) {
        throw createApiError({
          status: 422,
          reason: 'folder_name_mismatch',
          message: `Connected folder does not match "${TARGET_FOLDER_NAME}".`
        });
      }

      let writeProbeOk = true;
      try {
        await queryFilesInParent(token, stored.folderId, { pageSize: 1 });
      } catch {
        writeProbeOk = false;
      }

      const updated: StoredFolderConnection = {
        ...stored,
        selectionMethod,
        parentFolderId: Array.isArray(liveMeta.parents) && liveMeta.parents[0] ? liveMeta.parents[0] : null,
        parents: Array.isArray(liveMeta.parents) ? liveMeta.parents : [],
        driveId: liveMeta.driveId || stored.driveId || null,
        webViewLink: liveMeta.webViewLink || stored.webViewLink,
        capabilities: {
          canAddChildren: Boolean(liveMeta.capabilities?.canAddChildren),
          canEdit: Boolean(liveMeta.capabilities?.canEdit),
          canDelete: Boolean(liveMeta.capabilities?.canDelete),
          canListChildren: Boolean(liveMeta.capabilities?.canListChildren),
          canReadRevisions: Boolean(liveMeta.capabilities?.canReadRevisions)
        },
        permissionsSummary: Array.isArray(liveMeta.permissions)
          ? liveMeta.permissions.map((p: any) => ({
              id: p.id,
              role: p.role,
              type: p.type,
              displayName: p.displayName,
              emailAddress: p.emailAddress
            }))
          : stored.permissionsSummary,
        connectedByEmail: perm.user?.emailAddress || stored.connectedByEmail,
        lastVerifiedAt: new Date().toISOString()
      };
      saveStoredFolderConnection(updated);
      res.json({
        connected: true,
        liveVerified: true,
        pickerAuthorized: selectionMethod === 'picker',
        canAddChildren: updated.capabilities.canAddChildren,
        writeProbeOk,
        targetFolderName: TARGET_FOLDER_NAME,
        connection: updated
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to verify connected Drive folder');
    }
  });

  router.post('/connect-folder', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'Missing Authorization Bearer token',
        httpStatus: 401,
        reason: 'missing_bearer_token'
      });
      return;
    }

    const folderId = typeof req.body?.folderId === 'string' ? req.body.folderId.trim() : '';
    const selectionMethod: 'picker' | 'metadata_lookup' =
      req.body?.selectionMethod === 'picker' ? 'picker' : 'metadata_lookup';

    if (!folderId) {
      res.status(400).json({
        error: 'folderId is required.',
        httpStatus: 400,
        reason: 'missing_folder_id'
      });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const liveMeta = await fetchDriveItemMetadata(token, folderId, undefined, true);

      if (liveMeta.trashed) {
        res.status(410).json({
          error: `Selected item "${liveMeta.name}" is in Google Drive Trash. Restore it or pick the active "${TARGET_FOLDER_NAME}" folder.`,
          httpStatus: 410,
          reason: 'folder_trashed'
        });
        return;
      }

      if (liveMeta.mimeType !== DRIVE_FOLDER_MIME) {
        res.status(422).json({
          error: `Selected item "${liveMeta.name}" is not a Google Drive folder (mimeType: ${liveMeta.mimeType}).`,
          httpStatus: 422,
          reason: 'not_a_folder'
        });
        return;
      }

      if (liveMeta.name !== TARGET_FOLDER_NAME) {
        res.status(422).json({
          error: `Selected folder is "${liveMeta.name}", but this connection requires the exact folder "${TARGET_FOLDER_NAME}".`,
          httpStatus: 422,
          reason: 'folder_name_mismatch'
        });
        return;
      }

      // Live child-read check against connected folder
      await queryFilesInParent(token, liveMeta.id, { pageSize: 1 });

      const now = new Date().toISOString();
      const connection: StoredFolderConnection = {
        folderName: liveMeta.name,
        folderId: liveMeta.id,
        parentFolderId: Array.isArray(liveMeta.parents) && liveMeta.parents[0] ? liveMeta.parents[0] : null,
        parents: Array.isArray(liveMeta.parents) ? liveMeta.parents : [],
        driveId: liveMeta.driveId || null,
        mimeType: liveMeta.mimeType,
        webViewLink: liveMeta.webViewLink || `https://drive.google.com/drive/folders/${liveMeta.id}`,
        connectionStatus: 'connected',
        selectionMethod,
        capabilities: {
          canAddChildren: Boolean(liveMeta.capabilities?.canAddChildren),
          canEdit: Boolean(liveMeta.capabilities?.canEdit),
          canDelete: Boolean(liveMeta.capabilities?.canDelete),
          canListChildren: Boolean(liveMeta.capabilities?.canListChildren),
          canReadRevisions: Boolean(liveMeta.capabilities?.canReadRevisions)
        },
        permissionsSummary: Array.isArray(liveMeta.permissions)
          ? liveMeta.permissions.map((p: any) => ({
              id: p.id,
              role: p.role,
              type: p.type,
              displayName: p.displayName,
              emailAddress: p.emailAddress
            }))
          : [],
        connectedByEmail: perm.user?.emailAddress || null,
        connectedAt: now,
        lastVerifiedAt: now
      };

      saveStoredFolderConnection(connection);
      const pickerAuthorized = selectionMethod === 'picker';
      res.json({
        connected: true,
        pickerAuthorized,
        warning: !pickerAuthorized
          ? `Connected via metadata lookup. Under the least-privilege drive.file scope, uploading files into an existing folder requires selecting "${TARGET_FOLDER_NAME}" through Google Picker at least once.`
          : null,
        connection
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to connect folder');
    }
  });

  router.delete('/folder-connection', (_req: Request, res: Response) => {
    clearStoredFolderConnection();
    res.json({ connected: false, cleared: true });
  });

  router.get('/find-hi-folder', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'Missing Authorization Bearer token',
        httpStatus: 401,
        reason: 'missing_bearer_token'
      });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const q = `name = '${escapeDriveQueryValue(TARGET_FOLDER_NAME)}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false`;
      const params = new URLSearchParams({
        q,
        pageSize: '20',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
        fields: 'files(id,name,mimeType,parents,webViewLink,capabilities,modifiedTime)'
      });
      const findUrl = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
      const apiRes = await driveFetchWithRetry(findUrl, {
        headers: { Authorization: `Bearer ${token}` }
      }, { grantedScopes: perm.grantedScopes });
      if (!apiRes.ok) {
        throw await parseGoogleApiFailure(
          apiRes,
          'Failed to search for existing HI THE POWERFUL folder',
          perm.grantedScopes,
          { endpoint: findUrl, method: 'GET', clientId: perm.clientId }
        );
      }
      const data = await apiRes.json().catch(() => ({}));
      const folders = Array.isArray(data.files) ? data.files : [];
      res.json({
        targetFolderName: TARGET_FOLDER_NAME,
        count: folders.length,
        requiresPickerForDriveFileWrite: true,
        folders
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed searching for HI THE POWERFUL folder');
    }
  });

  // =========================================================================
  // PHASE 5 — SCOPED FILE MANAGEMENT INSIDE "HI THE POWERFUL"
  // =========================================================================

  router.get('/folder/files', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);
      const requestedParentId =
        typeof req.query.parentId === 'string' && req.query.parentId.trim()
          ? req.query.parentId.trim()
          : stored.folderId;
      const searchContains = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      const breadcrumbs = await assertInsideConnectedFolder(token, stored.folderId, requestedParentId);
      const items = await queryFilesInParent(token, requestedParentId, {
        searchContains: searchContains || undefined
      });

      res.json({
        rootFolderId: stored.folderId,
        rootFolderName: stored.folderName,
        currentFolderId: requestedParentId,
        breadcrumbs,
        files: items
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to list files inside HI THE POWERFUL');
    }
  });

  router.post('/folder/subfolders', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);
      const folderName = validateCleanName(req.body?.name, 'subfolder name');
      const parentId =
        typeof req.body?.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim()
          : stored.folderId;

      await assertInsideConnectedFolder(token, stored.folderId, parentId);

      // Anti-duplicate folder check before creation
      const existing = await queryFilesInParent(token, parentId, {
        exactName: folderName,
        foldersOnly: true
      });
      if (existing.length > 0) {
        res.json({
          created: false,
          alreadyExists: true,
          folder: existing[0]
        });
        return;
      }

      const createFolderEndpoint = `https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=${encodeURIComponent(DRIVE_FILE_FIELDS)}`;
      const createRes = await driveFetchWithRetry(
        createFolderEndpoint,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json; charset=UTF-8'
          },
          body: JSON.stringify({
            name: folderName,
            mimeType: DRIVE_FOLDER_MIME,
            parents: [parentId]
          })
        }
      );
      if (!createRes.ok) {
        throw await parseGoogleApiFailure(
          createRes,
          `Failed to create subfolder "${folderName}"`,
          undefined,
          { endpoint: createFolderEndpoint, method: 'POST' }
        );
      }
      const created = await createRes.json();
      res.status(201).json({
        created: true,
        alreadyExists: false,
        folder: created
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to create subfolder');
    }
  });

  router.post('/folder/upload-file', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);

      const rawName = validateCleanName(req.body?.name, 'filename');
      const parentId =
        typeof req.body?.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim()
          : stored.folderId;
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
          ? req.body.mimeType.trim()
          : 'text/plain; charset=utf-8';
      const duplicateStrategy: 'error' | 'rename' | 'overwrite' =
        req.body?.duplicateStrategy === 'rename' || req.body?.duplicateStrategy === 'overwrite'
          ? req.body.duplicateStrategy
          : 'error';

      let buffer: Buffer;
      if (typeof req.body?.contentBase64 === 'string') {
        buffer = Buffer.from(req.body.contentBase64, 'base64');
      } else if (typeof req.body?.contentText === 'string') {
        buffer = Buffer.from(req.body.contentText, 'utf8');
      } else {
        throw createApiError({
          status: 400,
          reason: 'missing_file_content',
          message: 'Provide contentBase64 or contentText.'
        });
      }

      await assertInsideConnectedFolder(token, stored.folderId, parentId);

      // Duplicate filename handling inside target parent
      const existingMatches = (
        await queryFilesInParent(token, parentId, { exactName: rawName })
      ).filter((item) => item.mimeType !== DRIVE_FOLDER_MIME);

      let finalName = rawName;
      let existingFileId: string | undefined;

      if (existingMatches.length > 0) {
        if (duplicateStrategy === 'error') {
          res.status(409).json({
            error: `A file named "${rawName}" already exists in this folder.`,
            httpStatus: 409,
            reason: 'duplicate_filename',
            existingFile: existingMatches[0]
          });
          return;
        }
        if (duplicateStrategy === 'overwrite') {
          existingFileId = existingMatches[0].id;
        } else if (duplicateStrategy === 'rename') {
          const parsed = path.posix.parse(rawName);
          const allInDir = await queryFilesInParent(token, parentId);
          const taken = new Set(allInDir.map((f) => f.name));
          let idx = 1;
          let candidate = `${parsed.name} (${idx})${parsed.ext}`;
          while (taken.has(candidate)) {
            idx++;
            candidate = `${parsed.name} (${idx})${parsed.ext}`;
          }
          finalName = candidate;
        }
      }

      const uploaded = await resumableUploadBufferToDrive({
        accessToken: token,
        name: finalName,
        mimeType,
        buffer,
        parentId: existingFileId ? undefined : parentId,
        existingFileId,
        grantedScopes: perm.grantedScopes
      });

      res.status(existingFileId ? 200 : 201).json({
        success: uploaded.verification.verified,
        action: existingFileId ? 'overwritten' : existingMatches.length > 0 ? 'renamed' : 'created',
        file: uploaded.file,
        verification: uploaded.verification
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to upload file inside HI THE POWERFUL');
    }
  });

  // Explicit Resumable Upload Session Endpoints for Large / Interrupted Uploads
  router.post('/folder/resumable/init', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);
      const rawName = validateCleanName(req.body?.name, 'filename');
      const totalSize = Number(req.body?.totalSize);
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
          ? req.body.mimeType.trim()
          : 'application/octet-stream';
      const parentId =
        typeof req.body?.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim()
          : stored.folderId;
      const overwriteFileId =
        typeof req.body?.overwriteFileId === 'string' && req.body.overwriteFileId.trim()
          ? req.body.overwriteFileId.trim()
          : null;

      if (!Number.isFinite(totalSize) || totalSize < 0) {
        throw createApiError({ status: 400, reason: 'invalid_size', message: 'Valid totalSize is required.' });
      }

      await assertInsideConnectedFolder(token, stored.folderId, parentId);
      if (overwriteFileId) {
        await assertInsideConnectedFolder(token, stored.folderId, overwriteFileId);
      }

      const endpoint = overwriteFileId
        ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(overwriteFileId)}?uploadType=resumable&supportsAllDrives=true&fields=${encodeURIComponent(DRIVE_FILE_FIELDS)}`
        : `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=${encodeURIComponent(DRIVE_FILE_FIELDS)}`;

      const initRes = await driveFetchWithRetry(endpoint, {
        method: overwriteFileId ? 'PATCH' : 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': mimeType,
          'X-Upload-Content-Length': String(totalSize)
        },
        body: JSON.stringify(
          overwriteFileId ? { name: rawName, mimeType } : { name: rawName, mimeType, parents: [parentId] }
        )
      }, { grantedScopes: perm.grantedScopes });

      if (!initRes.ok) {
        throw await parseGoogleApiFailure(
          initRes,
          'Failed to create resumable upload session',
          perm.grantedScopes,
          { endpoint, method: overwriteFileId ? 'PATCH' : 'POST', clientId: perm.clientId }
        );
      }
      const uploadUrl = initRes.headers.get('location');
      if (!uploadUrl || !isAllowedUploadUrl(uploadUrl)) {
        throw createApiError({
          status: 502,
          reason: 'invalid_resumable_url',
          endpoint,
          method: overwriteFileId ? 'PATCH' : 'POST',
          message: 'Invalid Drive resumable Location URI.'
        });
      }

      res.json({ uploadUrl, name: rawName, parentId, totalSize, mimeType });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to initiate resumable upload');
    }
  });

  router.put('/folder/resumable/chunk', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }
    try {
      await verifyGoogleTokenAndDriveAccess(token);
      const uploadUrl = typeof req.body?.uploadUrl === 'string' ? req.body.uploadUrl : '';
      const chunkBase64 = typeof req.body?.chunkBase64 === 'string' ? req.body.chunkBase64 : '';
      const offset = Number(req.body?.offset);
      const totalSize = Number(req.body?.totalSize);
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
          ? req.body.mimeType.trim()
          : 'application/octet-stream';

      if (!isAllowedUploadUrl(uploadUrl)) {
        throw createApiError({ status: 400, reason: 'invalid_upload_url', message: 'Invalid resumable upload URL.' });
      }
      if (!Number.isFinite(offset) || offset < 0 || !Number.isFinite(totalSize) || totalSize < 0) {
        throw createApiError({ status: 400, reason: 'invalid_range', message: 'Invalid offset/totalSize.' });
      }

      const buf = Buffer.from(chunkBase64, 'base64');
      const endByte = offset + buf.byteLength - 1;
      const headers: Record<string, string> = {
        'Content-Length': String(buf.byteLength),
        'Content-Type': mimeType
      };
      if (totalSize > 0) {
        headers['Content-Range'] = `bytes ${offset}-${endByte}/${totalSize}`;
      }

      const putRes = await driveFetchWithRetry(uploadUrl, {
        method: 'PUT',
        headers,
        body: Uint8Array.from(buf)
      });

      if (putRes.status === 308) {
        const rangeHeader = putRes.headers.get('range');
        const m = rangeHeader?.match(/bytes=0-(\d+)/);
        const committedEnd = m ? Number(m[1]) : offset + buf.byteLength - 1;
        res.json({ completed: false, nextOffset: committedEnd + 1, range: rangeHeader || null });
        return;
      }

      if (putRes.status === 200 || putRes.status === 201) {
        const fileMeta = await putRes.json();
        res.json({ completed: true, file: fileMeta });
        return;
      }

      throw await parseGoogleApiFailure(putRes, `Chunk upload failed at offset ${offset}`, undefined, {
        endpoint: uploadUrl,
        method: 'PUT'
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Chunk upload failed');
    }
  });

  router.post('/folder/resumable/status', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }
    try {
      await verifyGoogleTokenAndDriveAccess(token);
      const uploadUrl = typeof req.body?.uploadUrl === 'string' ? req.body.uploadUrl : '';
      const totalSize = Number(req.body?.totalSize);
      if (!isAllowedUploadUrl(uploadUrl) || !Number.isFinite(totalSize) || totalSize <= 0) {
        throw createApiError({ status: 400, reason: 'invalid_probe', message: 'Valid uploadUrl and totalSize required.' });
      }
      const probeRes = await driveFetchWithRetry(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Length': '0',
          'Content-Range': `bytes */${totalSize}`
        }
      });
      if (probeRes.status === 308) {
        const rangeHeader = probeRes.headers.get('range');
        const m = rangeHeader?.match(/bytes=0-(\d+)/);
        res.json({ completed: false, nextOffset: m ? Number(m[1]) + 1 : 0, range: rangeHeader || null });
        return;
      }
      if (probeRes.status === 200 || probeRes.status === 201) {
        const fileMeta = await probeRes.json();
        res.json({ completed: true, file: fileMeta });
        return;
      }
      throw await parseGoogleApiFailure(probeRes, 'Resumable session status check failed', undefined, {
        endpoint: uploadUrl,
        method: 'PUT'
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Resumable status check failed');
    }
  });

  router.post('/folder/upload-higher-repo-project', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);
      const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
      const targetParentId =
        typeof req.body?.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim()
          : stored.folderId;
      const duplicateStrategy: 'error' | 'rename' | 'overwrite' =
        req.body?.duplicateStrategy === 'rename' || req.body?.duplicateStrategy === 'overwrite'
          ? req.body.duplicateStrategy
          : 'overwrite';

      if (!projectId) {
        throw createApiError({ status: 400, reason: 'missing_project_id', message: 'projectId is required.' });
      }

      await assertInsideConnectedFolder(token, stored.folderId, targetParentId);
      const retrieved = hiHigherRepository.retrieveProject(projectId);

      // Ensure single subfolder for this project inside targetParentId (no duplicate folders)
      const projectFolderName = validateCleanName(retrieved.manifest.name || retrieved.manifest.projectId, 'project folder');
      const ensureSubfolder = async (parentDriveId: string, folderName: string): Promise<string> => {
        const found = await queryFilesInParent(token, parentDriveId, {
          exactName: folderName,
          foldersOnly: true
        });
        if (found.length > 0) return found[0].id;
        const subCreateUrl = `https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name`;
        const cRes = await driveFetchWithRetry(
          subCreateUrl,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json; charset=UTF-8'
            },
            body: JSON.stringify({
              name: folderName,
              mimeType: DRIVE_FOLDER_MIME,
              parents: [parentDriveId]
            })
          },
          { grantedScopes: perm.grantedScopes }
        );
        if (!cRes.ok) {
          throw await parseGoogleApiFailure(
            cRes,
            `Failed creating subfolder "${folderName}"`,
            perm.grantedScopes,
            { endpoint: subCreateUrl, method: 'POST', clientId: perm.clientId }
          );
        }
        const created = await cRes.json();
        return created.id;
      };

      const folderCache = new Map<string, string>();
      const projectDriveFolderId = await ensureSubfolder(targetParentId, projectFolderName);
      folderCache.set('', projectDriveFolderId);

      const results: Array<{
        path: string;
        fileId: string;
        action: string;
        sizeMatch: boolean;
        sha256Match: boolean;
      }> = [];

      for (const fileRec of retrieved.files) {
        if (!fileRec.existsOnDisk) continue;
        const dirSegments = fileRec.directory ? fileRec.directory.split('/').filter(Boolean) : [];
        let currParent = projectDriveFolderId;
        let acc = '';
        for (const seg of dirSegments) {
          acc = acc ? `${acc}/${seg}` : seg;
          if (!folderCache.has(acc)) {
            folderCache.set(acc, await ensureSubfolder(currParent, seg));
          }
          currParent = folderCache.get(acc)!;
        }

        const existingMatches = (
          await queryFilesInParent(token, currParent, { exactName: fileRec.filename })
        ).filter((item) => item.mimeType !== DRIVE_FOLDER_MIME);

        let existingFileId: string | undefined;
        let finalName = fileRec.filename;
        if (existingMatches.length > 0) {
          if (duplicateStrategy === 'overwrite') {
            existingFileId = existingMatches[0].id;
          } else if (duplicateStrategy === 'rename') {
            const p = path.posix.parse(finalName);
            finalName = `${p.name} (v${retrieved.manifest.latestVersion})${p.ext}`;
          } else {
            throw createApiError({
              status: 409,
              reason: 'duplicate_filename',
              message: `File "${fileRec.path}" already exists in Drive folder.`
            });
          }
        }

        const uploaded = await resumableUploadBufferToDrive({
          accessToken: token,
          name: finalName,
          mimeType: 'text/plain; charset=utf-8',
          buffer: Buffer.from(fileRec.content, 'utf8'),
          parentId: existingFileId ? undefined : currParent,
          existingFileId,
          grantedScopes: perm.grantedScopes
        });

        results.push({
          path: fileRec.path,
          fileId: uploaded.file.id,
          action: existingFileId ? 'overwritten' : 'created',
          sizeMatch: uploaded.verification.sizeMatch,
          sha256Match: uploaded.verification.sha256Match
        });
      }

      res.json({
        success: results.every((r) => r.sizeMatch && r.sha256Match),
        projectId: retrieved.manifest.projectId,
        projectFolderId: projectDriveFolderId,
        projectFolderName,
        uploadedCount: results.length,
        files: results
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to sync Higher Repository project to Drive');
    }
  });

  router.get('/folder/files/:fileId/metadata', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);
      const fileId = String(req.params.fileId || '').trim();
      const breadcrumbs = await assertInsideConnectedFolder(token, stored.folderId, fileId);
      const metadata = await fetchDriveItemMetadata(token, fileId);
      res.json({ metadata, breadcrumbs });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to retrieve file metadata');
    }
  });

  router.get('/folder/files/:fileId/download', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);
      const fileId = String(req.params.fileId || '').trim();
      await assertInsideConnectedFolder(token, stored.folderId, fileId);
      const metadata = await fetchDriveItemMetadata(token, fileId);

      if (metadata.mimeType === DRIVE_FOLDER_MIME) {
        throw createApiError({
          status: 400,
          reason: 'cannot_download_folder',
          message: 'Selected item is a folder. Choose a file inside the folder to download.'
        });
      }

      const dlEndpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
      const dlRes = await driveFetchWithRetry(dlEndpoint, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!dlRes.ok) {
        throw await parseGoogleApiFailure(dlRes, `Failed to download "${metadata.name}"`, undefined, {
          endpoint: dlEndpoint,
          method: 'GET'
        });
      }

      const arrayBuf = await dlRes.arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

      const safeFilename = String(metadata.name || 'download').replace(/["\r\n]/g, '_');
      res.setHeader('Content-Type', metadata.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('Content-Length', String(buf.byteLength));
      res.setHeader('X-Drive-File-Name', safeFilename);
      res.setHeader('X-Drive-Sha256', sha256);
      if (metadata.sha256Checksum) {
        res.setHeader('X-Drive-Expected-Sha256', String(metadata.sha256Checksum));
      }
      res.send(buf);
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to download file from Drive');
    }
  });

  router.patch('/folder/files/:fileId', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await assertConnectedHiFolder(token);
      const fileId = String(req.params.fileId || '').trim();
      if (fileId === stored.folderId) {
        throw createApiError({
          status: 403,
          reason: 'cannot_modify_root_folder',
          message: `Modifying root folder "${TARGET_FOLDER_NAME}" itself is restricted.`
        });
      }

      await assertInsideConnectedFolder(token, stored.folderId, fileId);
      const existingMeta = await fetchDriveItemMetadata(token, fileId);
      if (existingMeta.mimeType === DRIVE_FOLDER_MIME) {
        throw createApiError({
          status: 400,
          reason: 'target_is_folder',
          message: 'Content update endpoint applies to files, not folders.'
        });
      }

      const nextName = req.body?.name ? validateCleanName(req.body.name, 'filename') : existingMeta.name;
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
          ? req.body.mimeType.trim()
          : existingMeta.mimeType || 'text/plain; charset=utf-8';

      let buffer: Buffer;
      if (typeof req.body?.contentBase64 === 'string') {
        buffer = Buffer.from(req.body.contentBase64, 'base64');
      } else if (typeof req.body?.contentText === 'string') {
        buffer = Buffer.from(req.body.contentText, 'utf8');
      } else {
        throw createApiError({
          status: 400,
          reason: 'missing_file_content',
          message: 'Provide contentBase64 or contentText to update the file.'
        });
      }

      const updated = await resumableUploadBufferToDrive({
        accessToken: token,
        name: nextName,
        mimeType,
        buffer,
        existingFileId: fileId,
        grantedScopes: perm.grantedScopes
      });

      res.json({
        success: updated.verification.verified,
        file: updated.file,
        verification: updated.verification
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to update file inside HI THE POWERFUL');
    }
  });

  router.delete('/folder/files/:fileId', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    try {
      await verifyGoogleTokenAndDriveAccess(token);
      const confirmed =
        req.body?.confirmDelete === true || req.headers['x-confirm-delete'] === 'true';
      if (!confirmed) {
        res.status(400).json({
          error: 'Explicit user confirmation is required before deleting a Drive file.',
          httpStatus: 400,
          reason: 'confirmation_required'
        });
        return;
      }
      const { stored } = await assertConnectedHiFolder(token);
      const fileId = String(req.params.fileId || '').trim();

      if (fileId === stored.folderId) {
        throw createApiError({
          status: 403,
          reason: 'cannot_delete_root_folder',
          message: `Refusing to delete the root "${TARGET_FOLDER_NAME}" folder.`
        });
      }

      await assertInsideConnectedFolder(token, stored.folderId, fileId);
      const meta = await fetchDriveItemMetadata(token, fileId);

      const delEndpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`;
      const delRes = await driveFetchWithRetry(delEndpoint, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!delRes.ok && delRes.status !== 204) {
        throw await parseGoogleApiFailure(delRes, `Failed to delete "${meta.name}"`, undefined, {
          endpoint: delEndpoint,
          method: 'DELETE'
        });
      }

      res.json({
        deleted: true,
        id: fileId,
        name: meta.name
      });
    } catch (err: any) {
      sendErrorResponse(res, err, 'Failed to delete item from HI THE POWERFUL');
    }
  });

  // =========================================================================
  // PHASE 6 — REAL END-TO-END FOLDER VERIFICATION SUITE
  // =========================================================================

  router.post('/folder/run-verification-test', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    if (req.body?.confirmVerificationTest !== true) {
      res.status(400).json({
        error: 'Explicit confirmation (confirmVerificationTest: true) is required before running write/delete verification.',
        httpStatus: 400,
        reason: 'confirmation_required'
      });
      return;
    }

    const steps: Array<{
      step: string;
      status: 'pass' | 'fail';
      detail: string;
      timestamp: string;
    }> = [];
    const recordStep = (step: string, status: 'pass' | 'fail', detail: string) => {
      steps.push({ step, status, detail, timestamp: new Date().toISOString() });
    };

    let createdTempFileId: string | null = null;
    let createdTempFileName: string | null = null;

    try {
      // Step 1: Authenticate & verify Drive API permissions (bypass cache for live check)
      const perm = await verifyGoogleTokenAndDriveAccess(token, true);
      recordStep(
        'Authenticate User & Drive API',
        'pass',
        `Authenticated as ${perm.user?.emailAddress || 'Google user'} with scopes: ${perm.grantedScopes.join(', ')}`
      );

      // Step 2: Access & retrieve selected HI THE POWERFUL folder metadata
      const { stored, liveMeta } = await assertConnectedHiFolder(token);
      recordStep(
        'Access HI THE POWERFUL Folder & Metadata',
        'pass',
        `Verified folder "${liveMeta.name}" (ID: ${stored.folderId}, via ${stored.selectionMethod || 'metadata_lookup'}, canAddChildren=${Boolean(liveMeta.capabilities?.canAddChildren)})`
      );

      // Step 3: List pre-existing files (preserve all existing user files)
      const beforeItems = await queryFilesInParent(token, stored.folderId);
      recordStep(
        'Snapshot Existing Folder Contents',
        'pass',
        `Listed ${beforeItems.length} existing item(s) in "${TARGET_FOLDER_NAME}" (untouched).`
      );

      // Step 4: Create a unique temporary test file inside HI THE POWERFUL
      createdTempFileName = `__hi_drive_verification_test_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.txt`;
      const testPayload = [
        'HI THE POWERFUL — GOOGLE DRIVE LIVE VERIFICATION TEST',
        `Timestamp: ${new Date().toISOString()}`,
        `Target Folder: ${TARGET_FOLDER_NAME} (${stored.folderId})`,
        `Nonce: ${crypto.randomBytes(16).toString('hex')}`
      ].join('\n');
      const testBuffer = Buffer.from(testPayload, 'utf8');

      const uploaded = await resumableUploadBufferToDrive({
        accessToken: token,
        name: createdTempFileName,
        mimeType: 'text/plain; charset=utf-8',
        buffer: testBuffer,
        parentId: stored.folderId,
        description: 'Temporary Phase 6 verification file created and cleaned up by HI.',
        grantedScopes: perm.grantedScopes
      });
      const tempFileId = String(uploaded.file.id || '');
      if (!tempFileId) {
        throw createApiError({
          status: 502,
          reason: 'missing_drive_file_id',
          message: 'Drive upload did not return a temporary verification file ID.'
        });
      }
      createdTempFileId = tempFileId;
      recordStep(
        'Create Temporary Test File (Resumable Upload)',
        uploaded.verification.verified ? 'pass' : 'fail',
        `Created "${createdTempFileName}" (ID: ${tempFileId}, ${testBuffer.byteLength} B, local SHA-256: ${uploaded.verification.localSha256})`
      );

      // Step 5: Verify file exists via list + metadata + real download & SHA-256 comparison
      const listedMatches = await queryFilesInParent(token, stored.folderId, {
        exactName: createdTempFileName
      });
      if (!listedMatches.some((f) => f.id === tempFileId)) {
        throw createApiError({
          status: 500,
          reason: 'temp_file_not_listed',
          message: `Temporary test file ${tempFileId} was not returned by Drive files.list.`
        });
      }

      const testDlEndpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(tempFileId)}?alt=media&supportsAllDrives=true`;
      const dlRes = await driveFetchWithRetry(testDlEndpoint, {
        headers: { Authorization: `Bearer ${token}` }
      }, { grantedScopes: perm.grantedScopes });
      if (!dlRes.ok) {
        throw await parseGoogleApiFailure(dlRes, 'Temporary test file download check failed', perm.grantedScopes, {
          endpoint: testDlEndpoint,
          method: 'GET',
          clientId: perm.clientId
        });
      }
      const downloadedBuf = Buffer.from(await dlRes.arrayBuffer());
      const downloadedSha256 = crypto.createHash('sha256').update(downloadedBuf).digest('hex');
      const contentMatches = downloadedSha256 === uploaded.verification.localSha256;

      recordStep(
        'Verify Existence, Download & SHA-256 Integrity',
        contentMatches ? 'pass' : 'fail',
        `Confirmed in files.list and downloaded ${downloadedBuf.byteLength} B (SHA-256 match=${contentMatches}).`
      );
      if (!contentMatches) {
        throw createApiError({
          status: 422,
          reason: 'download_sha256_mismatch',
          message: 'Downloaded temporary test file SHA-256 did not match uploaded bytes.'
        });
      }

      // Step 6: Delete ONLY that temporary test file
      if (!createdTempFileId || !createdTempFileName.startsWith('__hi_drive_verification_test_')) {
        throw createApiError({
          status: 500,
          reason: 'unsafe_delete_guard',
          message: 'Refused delete guard check for temporary test file.'
        });
      }
      const testDelEndpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(createdTempFileId)}?supportsAllDrives=true`;
      const delRes = await driveFetchWithRetry(testDelEndpoint, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }, { grantedScopes: perm.grantedScopes });
      if (!delRes.ok && delRes.status !== 204) {
        throw await parseGoogleApiFailure(delRes, 'Failed to delete temporary verification test file', perm.grantedScopes, {
          endpoint: testDelEndpoint,
          method: 'DELETE',
          clientId: perm.clientId
        });
      }
      recordStep(
        'Delete Temporary Test File Only',
        'pass',
        `Deleted temporary file "${createdTempFileName}" (ID: ${createdTempFileId}); all user files untouched.`
      );
      createdTempFileId = null;

      // Step 7: Confirm HI THE POWERFUL folder remains accessible and existing user file count unchanged
      const afterMeta = await fetchDriveItemMetadata(token, stored.folderId);
      const afterItems = await queryFilesInParent(token, stored.folderId);
      const intact = afterMeta.name === TARGET_FOLDER_NAME && afterItems.length === beforeItems.length;
      recordStep(
        'Confirm Folder Remains Accessible & Clean',
        intact ? 'pass' : 'fail',
        `Folder "${afterMeta.name}" accessible; item count matches pre-test count (${afterItems.length} items).`
      );

      res.json({
        success: steps.every((s) => s.status === 'pass'),
        folderId: stored.folderId,
        folderName: stored.folderName,
        tempTestFilename: createdTempFileName,
        steps
      });
    } catch (err: any) {
      recordStep(
        'Verification Interrupted / Failed',
        'fail',
        err?.message || 'Verification failed'
      );
      const errStatus = Number(err?.status) >= 400 ? Number(err.status) : 500;
      res.status(errStatus).json({
        success: false,
        error: err?.message || 'Verification suite failed',
        httpStatus: errStatus,
        reason: err?.reason || null,
        endpoint: err?.endpoint || null,
        method: err?.method || null,
        requiresPickerSelection: Boolean(err?.requiresPickerSelection),
        grantedScopes: err?.grantedScopes || null,
        diagnostic: err?.diagnostic || null,
        danglingTempFileId: createdTempFileId,
        steps
      });
    }
  });

  // =========================================================================
  // EXISTING COMPLETE ARCHIVE UPLOAD (Preserved & Optionally Folder-Targeted)
  // =========================================================================

  router.post('/upload-complete-source', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error: 'Missing Authorization Bearer token',
        httpStatus: 401,
        reason: 'missing_bearer_token'
      });
      return;
    }

    res.setTimeout(10 * 60 * 1000);

    try {
      const perm = await verifyGoogleTokenAndDriveAccess(token);
      const requestedParentId =
        typeof req.body?.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim()
          : null;

      if (requestedParentId) {
        const { stored } = await assertConnectedHiFolder(token);
        await assertInsideConnectedFolder(token, stored.folderId, requestedParentId);
      }

      const archivePath = path.resolve(process.cwd(), ARCHIVE_FILENAME);
      if (!fs.existsSync(archivePath) || !fs.statSync(archivePath).isFile()) {
        res.status(404).json({
          error: `Existing archive not found at ${archivePath}`,
          httpStatus: 404,
          reason: 'local_archive_missing'
        });
        return;
      }

      const stat = fs.statSync(archivePath);
      const totalSize = stat.size;
      const localSha256 = await computeFileSha256(archivePath);

      if (perm.storageQuota?.limit && perm.storageQuota?.usage) {
        const remaining = Number(perm.storageQuota.limit) - Number(perm.storageQuota.usage);
        if (Number.isFinite(remaining) && remaining < totalSize) {
          res.status(403).json({
            error: `Insufficient Google Drive storage quota (${remaining} bytes free, need ${totalSize} bytes).`,
            httpStatus: 403,
            reason: 'storageQuotaExceeded',
            grantedScopes: perm.grantedScopes
          });
          return;
        }
      }

      const fields = 'id,name,size,sha256Checksum,md5Checksum,webViewLink,webContentLink,mimeType,createdTime,parents';
      const metadataPayload: Record<string, any> = {
        name: ARCHIVE_FILENAME,
        description: `HI 3.0 Complete Source Code Archive (SHA-256: ${localSha256})`,
        mimeType: 'application/zip'
      };
      if (requestedParentId) {
        metadataPayload.parents = [requestedParentId];
      }

      const archiveInitEndpoint = `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=${encodeURIComponent(fields)}`;
      const initRes = await driveFetchWithRetry(
        archiveInitEndpoint,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json; charset=UTF-8',
            'X-Upload-Content-Type': 'application/zip',
            'X-Upload-Content-Length': String(totalSize)
          },
          body: JSON.stringify(metadataPayload)
        },
        { grantedScopes: perm.grantedScopes }
      );

      if (!initRes.ok) {
        throw await parseGoogleApiFailure(
          initRes,
          `Failed to start Google Drive resumable upload (HTTP ${initRes.status})`,
          perm.grantedScopes,
          { endpoint: archiveInitEndpoint, method: 'POST', clientId: perm.clientId }
        );
      }

      const uploadUrl = initRes.headers.get('location');
      if (!uploadUrl) {
        throw createApiError({
          status: 502,
          reason: 'missing_resumable_location',
          endpoint: archiveInitEndpoint,
          method: 'POST',
          message: 'Google Drive resumable upload session did not return a Location URL.'
        });
      }

      const fileHandle = await fs.promises.open(archivePath, 'r');
      let uploadedFileMeta: any = null;

      try {
        let offset = 0;
        let retries = 0;
        while (offset < totalSize) {
          const chunkSize = Math.min(16 * 1024 * 1024, totalSize - offset);
          const buffer = Buffer.allocUnsafe(chunkSize);
          const { bytesRead } = await fileHandle.read(buffer, 0, chunkSize, offset);
          if (bytesRead <= 0) break;

          const slice = bytesRead === chunkSize ? buffer : buffer.subarray(0, bytesRead);
          const endByte = offset + bytesRead - 1;

          const putRes = await driveFetchWithRetry(
            uploadUrl,
            {
              method: 'PUT',
              headers: {
                'Content-Length': String(bytesRead),
                'Content-Range': `bytes ${offset}-${endByte}/${totalSize}`,
                'Content-Type': 'application/zip'
              },
              body: Uint8Array.from(slice)
            },
            { maxRetries: 4, grantedScopes: perm.grantedScopes }
          );

          if (putRes.status === 308) {
            retries = 0;
            const rangeHeader = putRes.headers.get('range');
            if (rangeHeader) {
              const match = rangeHeader.match(/bytes=0-(\d+)/);
              offset = match ? Number(match[1]) + 1 : offset + bytesRead;
            } else {
              offset += bytesRead;
            }
            continue;
          }

          if (putRes.status === 200 || putRes.status === 201) {
            uploadedFileMeta = await putRes.json();
            offset += bytesRead;
            break;
          }

          if ((putRes.status === 408 || putRes.status === 429 || putRes.status >= 500) && retries < 3) {
            retries++;
            await new Promise((r) => setTimeout(r, 500 * retries));
            const probeRes = await fetch(uploadUrl, {
              method: 'PUT',
              headers: {
                'Content-Length': '0',
                'Content-Range': `bytes */${totalSize}`
              }
            });
            if (probeRes.status === 308) {
              const rangeHeader = probeRes.headers.get('range');
              const m = rangeHeader?.match(/bytes=0-(\d+)/);
              offset = m ? Number(m[1]) + 1 : 0;
              continue;
            }
          }

          throw await parseGoogleApiFailure(
            putRes,
            `Drive resumable upload chunk failed at byte ${offset} (HTTP ${putRes.status})`,
            perm.grantedScopes,
            { endpoint: uploadUrl, method: 'PUT', clientId: perm.clientId }
          );
        }
      } finally {
        await fileHandle.close();
      }

      if (!uploadedFileMeta?.id) {
        throw createApiError({
          status: 502,
          reason: 'missing_drive_file_id',
          message: 'Upload finished without returning a Google Drive file ID.'
        });
      }

      const verifyEndpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploadedFileMeta.id)}?supportsAllDrives=true&fields=${encodeURIComponent(fields)}`;
      const verifyRes = await driveFetchWithRetry(verifyEndpoint, {
        headers: { Authorization: `Bearer ${token}` }
      }, { grantedScopes: perm.grantedScopes });

      if (!verifyRes.ok && !uploadedFileMeta.sha256Checksum) {
        throw await parseGoogleApiFailure(
          verifyRes,
          `Post-upload Drive metadata verification failed (HTTP ${verifyRes.status})`,
          perm.grantedScopes,
          { endpoint: verifyEndpoint, method: 'GET', clientId: perm.clientId }
        );
      }

      const verifiedMeta = verifyRes.ok ? await verifyRes.json() : uploadedFileMeta;
      const driveSizeBytes = verifiedMeta.size !== undefined ? Number(verifiedMeta.size) : null;
      const driveSha256 = verifiedMeta.sha256Checksum ? String(verifiedMeta.sha256Checksum).toLowerCase() : null;
      const sizeMatch = driveSizeBytes === totalSize;
      const sha256Match = driveSha256 === localSha256.toLowerCase();
      const verified = sizeMatch && sha256Match;

      const payload = {
        success: verified,
        clientId: perm.clientId,
        permissionVerified: true,
        grantedScopes: perm.grantedScopes,
        file: verifiedMeta,
        verification: {
          localSizeBytes: totalSize,
          driveSizeBytes,
          sizeMatch,
          localSha256,
          driveSha256,
          sha256Match
        },
        links: {
          webViewLink: verifiedMeta.webViewLink || `https://drive.google.com/file/d/${verifiedMeta.id}/view`,
          webContentLink: verifiedMeta.webContentLink || null,
          directOpenUrl: `https://drive.google.com/file/d/${verifiedMeta.id}/view`
        }
      };

      if (!verified) {
        res.status(422).json({
          ...payload,
          httpStatus: 422,
          reason: !sizeMatch ? 'size_mismatch' : 'sha256_mismatch',
          error: `Drive verification failed: local=${totalSize}B (${localSha256}), drive=${driveSizeBytes}B (${driveSha256 || 'missing'}).`
        });
        return;
      }

      res.json(payload);
    } catch (err: any) {
      sendErrorResponse(res, err, 'Google Drive upload failed');
    }
  });

  attachBatch989Routes(router, {
    extractBearerToken,
    verifyGoogleTokenAndDriveAccess,
    assertConnectedHiFolder,
    resumableUploadBufferToDrive,
    driveFetchWithRetry,
    parseGoogleApiFailure,
    sendErrorResponse
  });

  return router;
}

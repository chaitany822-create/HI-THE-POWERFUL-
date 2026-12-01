/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI THE POWERFUL — Persistent 989-File Batch Uploader & Drive Verifier
 *
 * Reads the verified 989-file offline HI repository (HI_COMPLETE_SOURCE_989.zip +
 * HI_COMPLETE_SOURCE_989_MANIFEST.json), organizes uploads into 10 persistent batches
 * (001–100, ..., 901–989), creates deduplicated subdirectories inside the connected
 * "HI THE POWERFUL" Google Drive folder, uploads each file via Google Drive Resumable
 * Upload, persists real Drive file IDs & SHA-256 verification atomically after every file,
 * and validates all 989 files directly against live Google Drive folder contents.
 */

import express, { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const ZIP_989_PATH = path.resolve(process.cwd(), 'HI_COMPLETE_SOURCE_989.zip');
const MANIFEST_989_PATH = path.resolve(process.cwd(), 'HI_COMPLETE_SOURCE_989_MANIFEST.json');
const UPLOAD_STATE_PATH = path.resolve(
  process.cwd(),
  'HI',
  'HIGHER_REPO',
  '_drive_989_upload_manifest.json'
);
const VERIFIED_MANIFEST_PATH = path.resolve(
  process.cwd(),
  'HI',
  'HIGHER_REPO',
  '_drive_989_verified_manifest.json'
);

const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
const TARGET_FOLDER_NAME = 'HI THE POWERFUL';
const BATCH_SIZE = 100;

export interface Batch989EntryState {
  index: number;
  batch: number;
  path: string;
  sizeBytes: number;
  localSha256: string;
  status: 'pending' | 'uploaded' | 'failed';
  driveFileId: string | null;
  driveFolderId: string | null;
  driveSha256: string | null;
  driveSizeBytes: number | null;
  error: string | null;
  attempts: number;
  uploadedAt: string | null;
}

export interface Persistent989UploadState {
  folderId: string;
  folderName: string;
  totalFiles: number;
  batchSize: number;
  totalBatches: number;
  createdAt: string;
  updatedAt: string;
  subfoldersMap: Record<string, string>;
  entries: Batch989EntryState[];
}

export interface DriveRouterAuthHooks {
  extractBearerToken: (req: Request) => string | null;
  verifyGoogleTokenAndDriveAccess: (token: string) => Promise<{
    clientId: string;
    grantedScopes: string[];
    user: { displayName?: string; emailAddress?: string } | null;
  }>;
  assertConnectedHiFolder: (token: string) => Promise<{
    stored: { folderId: string; folderName: string };
    liveMeta: any;
  }>;
  resumableUploadBufferToDrive: (params: {
    accessToken: string;
    name: string;
    mimeType: string;
    buffer: Buffer;
    parentId?: string;
    existingFileId?: string;
    description?: string;
    grantedScopes?: string[];
  }) => Promise<{
    file: any;
    verification: {
      localSizeBytes: number;
      driveSizeBytes: number | null;
      sizeMatch: boolean;
      localSha256: string;
      driveSha256: string | null;
      sha256Match: boolean;
      verified: boolean;
    };
  }>;
  sendErrorResponse: (res: Response, err: any, fallbackMessage: string) => void;
  driveFetchWithRetry: (
    url: string,
    init: RequestInit,
    options?: { maxRetries?: number; endpointLabel?: string; grantedScopes?: string[] }
  ) => Promise<globalThis.Response>;
  parseGoogleApiFailure: (
    res: globalThis.Response,
    fallbackMessage: string,
    grantedScopes?: string[],
    meta?: { endpoint?: string; method?: string; hasToken?: boolean; clientId?: string | null }
  ) => Promise<
    Error & {
      status: number;
      reason?: string;
      endpoint?: string;
      method?: string;
      requiresPickerSelection?: boolean;
      diagnostic?: any;
    }
  >;
}

const FATAL_403_STOP_REASONS = new Set([
  'insufficientFilePermissions',
  'insufficientPermissions',
  'storageQuotaExceeded',
  'accessNotConfigured',
  'SERVICE_DISABLED',
  'domainPolicy',
  'orgPolicyConstraint'
]);

function escapeDriveQuery(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

function inferMimeType(filePath: string): string {
  const ext = path.posix.extname(filePath).toLowerCase();
  switch (ext) {
    case '.json':
    case '.jsonl':
      return 'application/json; charset=utf-8';
    case '.ts':
    case '.tsx':
    case '.js':
    case '.jsx':
    case '.py':
    case '.md':
    case '.txt':
    case '.css':
    case '.html':
    case '.sh':
    case '.yaml':
    case '.yml':
      return 'text/plain; charset=utf-8';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}

function writeJsonAtomic(targetPath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function loadSource989Manifest(): Array<{ path: string; sizeBytes: number; sha256: string }> {
  if (!fs.existsSync(MANIFEST_989_PATH)) {
    throw new Error('HI_COMPLETE_SOURCE_989_MANIFEST.json was not found in workspace.');
  }
  const raw = JSON.parse(fs.readFileSync(MANIFEST_989_PATH, 'utf8'));
  const files = Array.isArray(raw?.files) ? raw.files : [];
  return files.map((f: any) => ({
    path: String(f.path),
    sizeBytes: Number(f.sizeBytes || 0),
    sha256: String(f.sha256 || '')
  }));
}

function loadOrInitUploadState(folderId: string): Persistent989UploadState {
  const manifestFiles = loadSource989Manifest();
  const totalBatches = Math.ceil(manifestFiles.length / BATCH_SIZE);

  if (fs.existsSync(UPLOAD_STATE_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(UPLOAD_STATE_PATH, 'utf8')) as Persistent989UploadState;
      if (existing.folderId === folderId && Array.isArray(existing.entries) && existing.entries.length === manifestFiles.length) {
        return existing;
      }
    } catch {
      // Re-initialize cleanly below
    }
  }

  const now = new Date().toISOString();
  const state: Persistent989UploadState = {
    folderId,
    folderName: TARGET_FOLDER_NAME,
    totalFiles: manifestFiles.length,
    batchSize: BATCH_SIZE,
    totalBatches,
    createdAt: now,
    updatedAt: now,
    subfoldersMap: {},
    entries: manifestFiles.map((f, idx) => ({
      index: idx + 1,
      batch: Math.floor(idx / BATCH_SIZE) + 1,
      path: f.path,
      sizeBytes: f.sizeBytes,
      localSha256: f.sha256,
      status: 'pending',
      driveFileId: null,
      driveFolderId: null,
      driveSha256: null,
      driveSizeBytes: null,
      error: null,
      attempts: 0,
      uploadedAt: null
    }))
  };
  writeJsonAtomic(UPLOAD_STATE_PATH, state);
  return state;
}

function summarizeUploadState(state: Persistent989UploadState | null, manifestCount: number) {
  const totalBatches = Math.ceil(manifestCount / BATCH_SIZE);
  const batches = [];
  for (let b = 1; b <= totalBatches; b++) {
    const startIdx = (b - 1) * BATCH_SIZE + 1;
    const endIdx = Math.min(b * BATCH_SIZE, manifestCount);
    const slice = state ? state.entries.filter((e) => e.batch === b) : [];
    const uploaded = slice.filter((e) => e.status === 'uploaded' && e.driveFileId).length;
    const failed = slice.filter((e) => e.status === 'failed').length;
    const pending = endIdx - startIdx + 1 - uploaded - failed;
    batches.push({
      batchNumber: b,
      rangeLabel: `${String(startIdx).padStart(3, '0')}–${String(endIdx).padStart(3, '0')}`,
      total: endIdx - startIdx + 1,
      uploaded,
      failed,
      pending
    });
  }

  const uploadedCount = state ? state.entries.filter((e) => e.status === 'uploaded' && e.driveFileId).length : 0;
  const failedCount = state ? state.entries.filter((e) => e.status === 'failed').length : 0;
  const pendingCount = manifestCount - uploadedCount - failedCount;

  return {
    zipExists: fs.existsSync(ZIP_989_PATH),
    manifestExists: fs.existsSync(MANIFEST_989_PATH),
    folderId: state?.folderId || null,
    folderName: TARGET_FOLDER_NAME,
    totalFiles: manifestCount,
    uploadedCount,
    failedCount,
    pendingCount,
    totalBatches,
    updatedAt: state?.updatedAt || null,
    batches,
    failedEntries: state
      ? state.entries.filter((e) => e.status === 'failed').map((e) => ({ index: e.index, path: e.path, error: e.error }))
      : []
  };
}

async function listAllChildrenInFolder(
  token: string,
  parentId: string,
  hooks: DriveRouterAuthHooks
): Promise<any[]> {
  const collected: any[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${escapeDriveQuery(parentId)}' in parents and trashed = false`,
      pageSize: '200',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      fields: 'nextPageToken,files(id,name,mimeType,size,sha256Checksum,parents,modifiedTime)'
    });
    if (pageToken) params.set('pageToken', pageToken);

    const listUrl = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
    const res = await hooks.driveFetchWithRetry(listUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      throw await hooks.parseGoogleApiFailure(res, `Drive folder listing failed (${res.status})`, undefined, {
        endpoint: listUrl,
        method: 'GET'
      });
    }
    const data = await res.json();
    if (Array.isArray(data.files)) {
      collected.push(...data.files);
    }
    pageToken = data.nextPageToken || undefined;
  } while (pageToken);

  return collected;
}

async function ensureDriveSubfolderChain(
  token: string,
  state: Persistent989UploadState,
  relativeDir: string,
  hooks: DriveRouterAuthHooks,
  grantedScopes?: string[]
): Promise<string> {
  if (!relativeDir || relativeDir === '.') return state.folderId;
  if (state.subfoldersMap[relativeDir]) {
    return state.subfoldersMap[relativeDir];
  }

  const segments = relativeDir.split('/').filter(Boolean);
  let parentId = state.folderId;
  let acc = '';

  for (const seg of segments) {
    acc = acc ? `${acc}/${seg}` : seg;
    if (state.subfoldersMap[acc]) {
      parentId = state.subfoldersMap[acc];
      continue;
    }

    // Check existing folder on Drive first to prevent duplicates
    const q = `'${escapeDriveQuery(parentId)}' in parents and name = '${escapeDriveQuery(seg)}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false`;
    const params = new URLSearchParams({
      q,
      pageSize: '5',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      fields: 'files(id,name)'
    });
    const listUrl = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
    const listRes = await hooks.driveFetchWithRetry(
      listUrl,
      { headers: { Authorization: `Bearer ${token}` } },
      { grantedScopes }
    );
    if (!listRes.ok) {
      throw await hooks.parseGoogleApiFailure(
        listRes,
        `Failed querying subfolder "${acc}" (${listRes.status})`,
        grantedScopes,
        { endpoint: listUrl, method: 'GET' }
      );
    }
    const listData = await listRes.json();
    if (Array.isArray(listData.files) && listData.files.length > 0) {
      parentId = listData.files[0].id;
      state.subfoldersMap[acc] = parentId;
      continue;
    }

    const createUrl = `https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name`;
    const createRes = await hooks.driveFetchWithRetry(
      createUrl,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8'
        },
        body: JSON.stringify({
          name: seg,
          mimeType: DRIVE_FOLDER_MIME,
          parents: [parentId]
        })
      },
      { grantedScopes }
    );
    if (!createRes.ok) {
      throw await hooks.parseGoogleApiFailure(
        createRes,
        `Failed creating subfolder "${acc}" (${createRes.status})`,
        grantedScopes,
        { endpoint: createUrl, method: 'POST' }
      );
    }
    const created = await createRes.json();
    parentId = created.id;
    state.subfoldersMap[acc] = parentId;
  }

  return parentId;
}

export function attachBatch989Routes(router: express.Router, hooks: DriveRouterAuthHooks): void {
  router.get('/folder/batch-989/status', (_req: Request, res: Response) => {
    try {
      const manifestFiles = loadSource989Manifest();
      let state: Persistent989UploadState | null = null;
      if (fs.existsSync(UPLOAD_STATE_PATH)) {
        state = JSON.parse(fs.readFileSync(UPLOAD_STATE_PATH, 'utf8'));
      }
      res.json(summarizeUploadState(state, manifestFiles.length));
    } catch (err: any) {
      hooks.sendErrorResponse(res, err, 'Failed loading 989-file batch upload status');
    }
  });

  router.post('/folder/batch-989/reset', (req: Request, res: Response) => {
    const token = hooks.extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401 });
      return;
    }
    if (fs.existsSync(UPLOAD_STATE_PATH)) {
      fs.unlinkSync(UPLOAD_STATE_PATH);
    }
    if (fs.existsSync(VERIFIED_MANIFEST_PATH)) {
      fs.unlinkSync(VERIFIED_MANIFEST_PATH);
    }
    res.json({ reset: true });
  });

  router.post('/folder/batch-989/upload-batch', async (req: Request, res: Response) => {
    const token = hooks.extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    res.setTimeout(10 * 60 * 1000);

    try {
      const perm = await hooks.verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await hooks.assertConnectedHiFolder(token);

      if (!fs.existsSync(ZIP_989_PATH)) {
        res.status(404).json({ error: 'HI_COMPLETE_SOURCE_989.zip not found.', httpStatus: 404 });
        return;
      }

      const mode = req.body?.mode === 'retry-failed' ? 'retry-failed' : 'batch';
      const batchNumber = Number(req.body?.batchNumber || 1);
      const state = loadOrInitUploadState(stored.folderId);

      const targets =
        mode === 'retry-failed'
          ? state.entries.filter((e) => e.status === 'failed')
          : state.entries.filter((e) => e.batch === batchNumber && e.status !== 'uploaded');

      if (targets.length === 0) {
        res.json({
          completed: true,
          tokenExpiredMidBatch: false,
          fatal403Error: null,
          requiresPickerSelection: false,
          processedInCall: 0,
          summary: summarizeUploadState(state, state.totalFiles)
        });
        return;
      }

      const zipBuf = await fs.promises.readFile(ZIP_989_PATH);
      const zip = await JSZip.loadAsync(zipBuf);

      let uploadedNow = 0;
      let failedNow = 0;
      let tokenExpiredMidBatch = false;
      let fatal403Error: {
        httpStatus: number;
        reason: string | null;
        message: string;
        endpoint?: string | null;
        method?: string | null;
        requiresPickerSelection: boolean;
        diagnostic?: any;
      } | null = null;

      for (let i = 0; i < targets.length; i++) {
        const entry = targets[i];
        const zipEntry = zip.file(entry.path);
        if (!zipEntry) {
          entry.status = 'failed';
          entry.attempts += 1;
          entry.error = `Entry missing in HI_COMPLETE_SOURCE_989.zip: ${entry.path}`;
          state.updatedAt = new Date().toISOString();
          writeJsonAtomic(UPLOAD_STATE_PATH, state);
          failedNow++;
          continue;
        }

        try {
          const contentBuf = await zipEntry.async('nodebuffer');
          const actualSha = crypto.createHash('sha256').update(contentBuf).digest('hex');
          const dirName = path.posix.dirname(entry.path);
          const fileName = path.posix.basename(entry.path);
          const targetParentId = await ensureDriveSubfolderChain(
            token,
            state,
            dirName === '.' ? '' : dirName,
            hooks,
            perm.grantedScopes
          );

          // Check if file already exists inside target Drive folder to avoid duplicates
          const existingQuery = `'${escapeDriveQuery(targetParentId)}' in parents and name = '${escapeDriveQuery(fileName)}' and mimeType != '${DRIVE_FOLDER_MIME}' and trashed = false`;
          const existingParams = new URLSearchParams({
            q: existingQuery,
            pageSize: '5',
            supportsAllDrives: 'true',
            includeItemsFromAllDrives: 'true',
            fields: 'files(id,name,size,sha256Checksum)'
          });
          const checkUrl = `https://www.googleapis.com/drive/v3/files?${existingParams.toString()}`;
          const checkRes = await hooks.driveFetchWithRetry(
            checkUrl,
            { headers: { Authorization: `Bearer ${token}` } },
            { grantedScopes: perm.grantedScopes }
          );
          let existingId: string | undefined;
          if (checkRes.ok) {
            const checkData = await checkRes.json();
            const match = Array.isArray(checkData.files) && checkData.files[0];
            if (match?.id) {
              const existingSha = match.sha256Checksum ? String(match.sha256Checksum).toLowerCase() : null;
              if (existingSha && existingSha === actualSha.toLowerCase()) {
                entry.status = 'uploaded';
                entry.driveFileId = match.id;
                entry.driveFolderId = targetParentId;
                entry.driveSha256 = existingSha;
                entry.driveSizeBytes = match.size !== undefined ? Number(match.size) : contentBuf.byteLength;
                entry.error = null;
                entry.attempts += 1;
                entry.uploadedAt = new Date().toISOString();
                state.updatedAt = new Date().toISOString();
                writeJsonAtomic(UPLOAD_STATE_PATH, state);
                uploadedNow++;
                continue;
              }
              existingId = match.id;
            }
          }

          const uploaded = await hooks.resumableUploadBufferToDrive({
            accessToken: token,
            name: fileName,
            mimeType: inferMimeType(entry.path),
            buffer: contentBuf,
            parentId: existingId ? undefined : targetParentId,
            existingFileId: existingId,
            description: `HI 989 Repository File #${entry.index} (${entry.path})`,
            grantedScopes: perm.grantedScopes
          });

          entry.status = uploaded.verification.verified ? 'uploaded' : 'failed';
          entry.driveFileId = uploaded.file.id;
          entry.driveFolderId = targetParentId;
          entry.driveSha256 = uploaded.verification.driveSha256;
          entry.driveSizeBytes = uploaded.verification.driveSizeBytes;
          entry.error = uploaded.verification.verified ? null : 'Size/SHA-256 verification mismatch';
          entry.attempts += 1;
          entry.uploadedAt = new Date().toISOString();

          if (uploaded.verification.verified) uploadedNow++;
          else failedNow++;

          // Gentle adaptive pacing to stay well below Drive per-user QPS caps across 989 files
          if (i < targets.length - 1) {
            await new Promise((r) => setTimeout(r, 40));
          }
        } catch (fileErr: any) {
          const errStatus = Number(fileErr?.status || 0);
          const errReason = fileErr?.reason ? String(fileErr.reason) : null;
          entry.status = 'failed';
          entry.attempts += 1;
          entry.error = fileErr?.message || 'Upload failed';
          failedNow++;

          if (errStatus === 401) {
            tokenExpiredMidBatch = true;
            state.updatedAt = new Date().toISOString();
            writeJsonAtomic(UPLOAD_STATE_PATH, state);
            break;
          }

          if (errStatus === 403 && (!errReason || FATAL_403_STOP_REASONS.has(errReason))) {
            fatal403Error = {
              httpStatus: 403,
              reason: errReason,
              message: fileErr?.message || 'Google Drive rejected upload with HTTP 403.',
              endpoint: fileErr?.endpoint || null,
              method: fileErr?.method || null,
              requiresPickerSelection: Boolean(fileErr?.requiresPickerSelection),
              diagnostic: fileErr?.diagnostic || null
            };
            state.updatedAt = new Date().toISOString();
            writeJsonAtomic(UPLOAD_STATE_PATH, state);
            break;
          }
        }

        state.updatedAt = new Date().toISOString();
        writeJsonAtomic(UPLOAD_STATE_PATH, state);
      }

      res.json({
        completed: !tokenExpiredMidBatch && !fatal403Error,
        tokenExpiredMidBatch,
        fatal403Error,
        requiresPickerSelection: Boolean(fatal403Error?.requiresPickerSelection),
        batchNumber: mode === 'batch' ? batchNumber : null,
        processedInCall: uploadedNow + failedNow,
        uploadedNow,
        failedNow,
        summary: summarizeUploadState(state, state.totalFiles)
      });
    } catch (err: any) {
      hooks.sendErrorResponse(res, err, 'Batch 989 upload failed');
    }
  });

  router.post('/folder/batch-989/verify-drive', async (req: Request, res: Response) => {
    const token = hooks.extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token', httpStatus: 401, reason: 'missing_bearer_token' });
      return;
    }

    res.setTimeout(10 * 60 * 1000);

    try {
      await hooks.verifyGoogleTokenAndDriveAccess(token);
      const { stored } = await hooks.assertConnectedHiFolder(token);
      const manifestFiles = loadSource989Manifest();

      // Walk the actual live Google Drive folder tree under "HI THE POWERFUL"
      const driveFilesByPath = new Map<string, { id: string; sizeBytes: number; sha256: string | null }>();
      const driveDirectories: string[] = [];

      const walkDrive = async (folderId: string, prefix: string) => {
        const children = await listAllChildrenInFolder(token, folderId, hooks);
        for (const item of children) {
          const itemPath = prefix ? `${prefix}/${item.name}` : item.name;
          if (item.mimeType === DRIVE_FOLDER_MIME) {
            driveDirectories.push(itemPath);
            await walkDrive(item.id, itemPath);
          } else {
            driveFilesByPath.set(itemPath, {
              id: item.id,
              sizeBytes: item.size !== undefined ? Number(item.size) : 0,
              sha256: item.sha256Checksum ? String(item.sha256Checksum).toLowerCase() : null
            });
          }
        }
      };

      await walkDrive(stored.folderId, '');

      const missingInDrive: string[] = [];
      const sizeOrHashMismatches: string[] = [];
      const verifiedEntries: Array<{
        index: number;
        path: string;
        driveFileId: string;
        sizeBytes: number;
        localSha256: string;
        driveSha256: string | null;
      }> = [];

      manifestFiles.forEach((expected, idx) => {
        const found = driveFilesByPath.get(expected.path);
        if (!found) {
          missingInDrive.push(expected.path);
          return;
        }
        const sizeOk = found.sizeBytes === expected.sizeBytes && found.sizeBytes > 0;
        const hashOk = !found.sha256 || found.sha256 === expected.sha256.toLowerCase();
        if (!sizeOk || !hashOk) {
          sizeOrHashMismatches.push(expected.path);
          return;
        }
        verifiedEntries.push({
          index: idx + 1,
          path: expected.path,
          driveFileId: found.id,
          sizeBytes: found.sizeBytes,
          localSha256: expected.sha256,
          driveSha256: found.sha256
        });
      });

      const report = {
        verifiedAt: new Date().toISOString(),
        folderName: TARGET_FOLDER_NAME,
        folderId: stored.folderId,
        expectedTotal: manifestFiles.length,
        driveTotalFilesFound: driveFilesByPath.size,
        driveSubdirectoriesCount: driveDirectories.length,
        verifiedExactCount: verifiedEntries.length,
        missingCount: missingInDrive.length,
        mismatchCount: sizeOrHashMismatches.length,
        complete989Verified:
          verifiedEntries.length === manifestFiles.length &&
          missingInDrive.length === 0 &&
          sizeOrHashMismatches.length === 0,
        missingInDrive: missingInDrive.slice(0, 100),
        sizeOrHashMismatches: sizeOrHashMismatches.slice(0, 100),
        files: verifiedEntries
      };

      writeJsonAtomic(VERIFIED_MANIFEST_PATH, report);
      res.json({
        ...report,
        filesPreview: verifiedEntries.slice(0, 20),
        manifestSavedPath: 'HI/HIGHER_REPO/_drive_989_verified_manifest.json'
      });
    } catch (err: any) {
      hooks.sendErrorResponse(res, err, 'Failed validating 989 files in Google Drive');
    }
  });
}

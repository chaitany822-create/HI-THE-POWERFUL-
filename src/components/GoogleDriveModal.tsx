/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI THE POWERFUL — Google Drive Integration Modal
 *
 * Implements full authenticated Google Drive workflow:
 * - Official Google Sign-In via Firebase Auth (least-privilege drive.file + drive.metadata.readonly)
 * - Google Picker folder selector restricted to exact existing "HI THE POWERFUL" folder
 * - Persistent folder metadata view (folder ID, parent ID, permissions, capabilities, status)
 * - Scoped file/subfolder explorer inside "HI THE POWERFUL":
 *   create subfolders (no duplicates), create/upload source files, sync HI Higher Repository
 *   projects, handle duplicate filenames (overwrite/rename/cancel), update files, download files,
 *   inspect metadata, and delete files with explicit confirmation dialogs
 * - Phase 6 live verification test suite (auth -> folder check -> create temp file -> verify -> download -> delete temp -> confirm folder accessible)
 * - Resumable upload of HI_3.0_COMPLETE_SOURCE.zip with byte-size & SHA-256 verification
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  Upload,
  RefreshCw,
  ExternalLink,
  Trash2,
  Search,
  ShieldCheck,
  Loader2,
  LogOut,
  FileArchive,
  FileText,
  KeyRound,
  FolderOpen,
  FolderPlus,
  Download,
  FileCode2,
  Edit3,
  Info,
  Play,
  ChevronRight,
  Layers
} from 'lucide-react';
import {
  initAuth,
  preloadGsi,
  getConfiguredGoogleClientId,
  googleSignIn,
  googleSignInViaGis,
  requestUploadScopeOnly,
  logout,
  getCurrentDriveUser,
  getTokenRemainingSeconds,
  verifyDriveUploadPermission,
  openHiFolderPicker,
  connectSelectedHiFolder,
  getFolderConnectionStatus,
  disconnectHiFolder,
  findExistingHiFolders,
  listConnectedFolderFiles,
  createSubfolderInConnectedFolder,
  uploadFileToConnectedFolder,
  updateConnectedFolderFile,
  downloadConnectedFolderFile,
  getConnectedFolderFileMetadata,
  deleteDriveFile,
  syncHigherRepoProjectToDrive,
  runPhase6LiveVerificationSuite,
  uploadCompleteSourceArchiveToDrive,
  getBatch989UploadStatus,
  uploadBatch989ToDrive,
  verifyAll989FilesInDrive,
  getDriveDiagnostics,
  TARGET_FOLDER_NAME,
  DriveUserProfile,
  DriveFileItem,
  DriveFolderConnection,
  DrivePermissionCheckResult,
  DriveUploadCompleteSourceResult,
  DriveApiErrorDetails,
  DriveAuthErrorKind,
  Phase6VerificationResult,
  Batch989Summary,
  Batch989VerifyReport
} from '../services/googleDriveAuth';

interface GoogleDriveModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface HigherRepoSummary {
  projectId: string;
  name: string;
  latestVersion: number;
  fileCount: number;
  totalBytes: number;
}

const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

function formatBytes(raw?: string | number | null): string {
  const num = Number(raw || 0);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({ isOpen, onClose }) => {
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<DriveUserProfile | null>(() => getCurrentDriveUser());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [tokenRemainingMin, setTokenRemainingMin] = useState<number>(0);

  const [permissionInfo, setPermissionInfo] = useState<DrivePermissionCheckResult | null>(null);
  const [verifyingPerm, setVerifyingPerm] = useState(false);

  // Phase 4: Connected folder state ("HI THE POWERFUL")
  const [folderConnection, setFolderConnection] = useState<DriveFolderConnection | null>(null);
  const [selectingFolder, setSelectingFolder] = useState(false);
  const [candidateFolders, setCandidateFolders] = useState<DriveFileItem[] | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | undefined>(undefined);
  const [breadcrumbs, setBreadcrumbs] = useState<Array<{ id: string; name: string }>>([]);

  // Phase 5: File management state inside connected folder
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [driveQuery, setDriveQuery] = useState('');
  const [newSubfolderName, setNewSubfolderName] = useState('');
  const [creatingSubfolder, setCreatingSubfolder] = useState(false);
  const [uploadingLocalFile, setUploadingLocalFile] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);

  // Create / Edit source file state
  const [editorMode, setEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editorFileId, setEditorFileId] = useState<string | null>(null);
  const [editorFileName, setEditorFileName] = useState('example.ts');
  const [editorContent, setEditorContent] = useState('');
  const [savingEditorFile, setSavingEditorFile] = useState(false);

  // Duplicate filename prompt & overwrite confirmation
  const [duplicateConflict, setDuplicateConflict] = useState<{
    pendingType: 'file' | 'text';
    name: string;
    file?: File;
    contentText?: string;
    mimeType?: string;
    existingFile: DriveFileItem;
  } | null>(null);
  const [confirmOverwriteEditor, setConfirmOverwriteEditor] = useState(false);

  // Metadata inspection modal
  const [inspectedMetadata, setInspectedMetadata] = useState<{
    metadata: DriveFileItem;
    breadcrumbs: Array<{ id: string; name: string }>;
  } | null>(null);

  // Delete confirmation modal
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<DriveFileItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // HI Higher Repository sync
  const [higherRepoProjects, setHigherRepoProjects] = useState<HigherRepoSummary[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [syncingRepo, setSyncingRepo] = useState(false);

  // Phase 6 Live Verification Test
  const [confirmPhase6Test, setConfirmPhase6Test] = useState(false);
  const [runningPhase6, setRunningPhase6] = useState(false);
  const [phase6Result, setPhase6Result] = useState<Phase6VerificationResult | null>(null);

  // Complete source zip upload
  const [uploadingSourceZip, setUploadingSourceZip] = useState(false);
  const [uploadResult, setUploadResult] = useState<DriveUploadCompleteSourceResult | null>(null);

  // 989-file persistent batch uploader into HI THE POWERFUL
  const [batch989Status, setBatch989Status] = useState<Batch989Summary | null>(null);
  const [runningBatch989, setRunningBatch989] = useState(false);
  const [activeBatchNum, setActiveBatchNum] = useState<number | null>(null);
  const [verifying989Drive, setVerifying989Drive] = useState(false);
  const [batch989VerifyReport, setBatch989VerifyReport] = useState<Batch989VerifyReport | null>(null);

  const [diagnosticsReport, setDiagnosticsReport] = useState<any | null>(null);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);

  const [errorDetails, setErrorDetails] = useState<{
    message: string;
    httpStatus?: number;
    reason?: string | null;
    errorKind?: DriveAuthErrorKind;
    endpoint?: string | null;
    method?: string | null;
    requiresPickerSelection?: boolean;
    grantedScopes?: string[] | null;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
        setTokenRemainingMin(Math.round(getTokenRemainingSeconds() / 60));
      },
      () => {
        setNeedsAuth(true);
        setTokenRemainingMin(0);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen || needsAuth) return;
    const timer = window.setInterval(() => {
      const rem = getTokenRemainingSeconds();
      setTokenRemainingMin(Math.round(rem / 60));
      if (rem <= 0) {
        setNeedsAuth(true);
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [isOpen, needsAuth]);

  const captureError = (err: unknown, fallback: string) => {
    const d = err as Partial<DriveApiErrorDetails>;
    setErrorDetails({
      message: d?.message || fallback,
      httpStatus: d?.httpStatus,
      reason: d?.reason ?? null,
      errorKind: d?.errorKind,
      endpoint: d?.endpoint ?? null,
      method: d?.method ?? null,
      requiresPickerSelection: Boolean(d?.requiresPickerSelection),
      grantedScopes: d?.grantedScopes ?? null
    });
  };

  const loadHigherRepoProjects = async () => {
    try {
      const res = await fetch('/api/hi-repo/projects');
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data?.projects) ? data.projects : [];
      setHigherRepoProjects(list);
      if (list.length > 0 && !selectedRepoId) {
        setSelectedRepoId(list[0].projectId);
      }
    } catch {
      // Optional local integration
    }
  };

  const refreshConnectedFiles = async (targetFolderId = currentFolderId, q = driveQuery) => {
    setLoadingFiles(true);
    try {
      const res = await listConnectedFolderFiles(targetFolderId, q);
      setFiles(res.files);
      setCurrentFolderId(res.currentFolderId);
      setBreadcrumbs(res.breadcrumbs);
    } catch (err: any) {
      if (err?.reason === 'folder_not_connected') {
        setFiles([]);
        setBreadcrumbs([]);
      } else {
        captureError(err, `Could not load files inside ${TARGET_FOLDER_NAME}.`);
      }
    } finally {
      setLoadingFiles(false);
    }
  };

  const refreshFolderConnection = async (liveVerify = !needsAuth) => {
    try {
      const status = await getFolderConnectionStatus(liveVerify);
      setFolderConnection(status.connection);
      if (status.connection && !needsAuth) {
        await refreshConnectedFiles(currentFolderId || status.connection.folderId, driveQuery);
      }
    } catch {
      // Handled when user connects folder
    }
  };

  const loadBatch989Status = async () => {
    try {
      const st = await getBatch989UploadStatus();
      setBatch989Status(st);
    } catch {
      // Optional status fetch
    }
  };

  useEffect(() => {
    if (isOpen) {
      preloadGsi().catch(() => {});
      void refreshFolderConnection(!needsAuth);
      void loadHigherRepoProjects();
      void loadBatch989Status();
    }
  }, [isOpen]);

  const verifyAfterAuth = async () => {
    setVerifyingPerm(true);
    try {
      const perm = await verifyDriveUploadPermission();
      setPermissionInfo(perm);
      if (perm.user) setUser(perm.user);
      if (perm.expiresInSeconds) {
        setTokenRemainingMin(Math.round(perm.expiresInSeconds / 60));
      }
      if (perm.folderConnection) {
        setFolderConnection(perm.folderConnection);
        await refreshFolderConnection(true);
      }
      setErrorDetails(null);
      setStatusMsg('Authenticated with Google Drive API (drive.file + drive.metadata.readonly).');
    } catch (err) {
      captureError(err, 'Drive permission verification failed.');
    } finally {
      setVerifyingPerm(false);
    }
  };

  const runAuthPopup = async (
    authFn: () => Promise<{ user: DriveUserProfile | null; accessToken: string; grantedScopes: string[] }>,
    pendingText: string,
    fallbackMsg: string
  ) => {
    const authPromise = authFn();
    setIsLoggingIn(true);
    setErrorDetails(null);
    setStatusMsg(pendingText);
    try {
      const res = await authPromise;
      if (res.user) setUser(res.user);
      setNeedsAuth(false);
      setStatusMsg('Signed in. Verifying Google Drive permissions...');
      await verifyAfterAuth();
    } catch (err) {
      captureError(err, fallbackMsg);
      setStatusMsg(null);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogin = () => {
    void runAuthPopup(
      () => googleSignIn('consent'),
      'Waiting for Google Sign-In authorization...',
      'Google sign-in failed.'
    );
  };

  const handleAlternativeGisLogin = () => {
    void runAuthPopup(
      () => googleSignInViaGis('consent'),
      'Waiting for Google Identity Services consent...',
      'Google Identity Services sign-in failed.'
    );
  };

  const handleGrantUploadScope = () => {
    void runAuthPopup(
      () => requestUploadScopeOnly(),
      'Requesting Google Drive permissions...',
      'Failed to refresh Google Drive authorization.'
    );
  };

  if (!isOpen) return null;

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setPermissionInfo(null);
    setUploadResult(null);
    setFiles([]);
    setBreadcrumbs([]);
    setPhase6Result(null);
    setErrorDetails(null);
    setStatusMsg('Signed out of Google Drive (in-memory token cleared).');
  };

  const handleVerifyPermission = async () => {
    setVerifyingPerm(true);
    setErrorDetails(null);
    setStatusMsg(null);
    try {
      const perm = await verifyDriveUploadPermission();
      setPermissionInfo(perm);
      setStatusMsg('Verified Google Drive API token, scopes, and connectivity.');
    } catch (err) {
      captureError(err, 'Permission check failed.');
    } finally {
      setVerifyingPerm(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setLoadingDiagnostics(true);
    setErrorDetails(null);
    try {
      const report = await getDriveDiagnostics(!needsAuth);
      setDiagnosticsReport(report);
    } catch (err) {
      captureError(err, 'Failed running Drive diagnostics.');
    } finally {
      setLoadingDiagnostics(false);
    }
  };

  const handleSelectFolderViaPicker = async () => {
    setSelectingFolder(true);
    setErrorDetails(null);
    setStatusMsg(`Opening Google Picker — select the existing "${TARGET_FOLDER_NAME}" folder...`);
    try {
      const picked = await openHiFolderPicker();
      if (!picked) {
        setStatusMsg('Folder selection cancelled.');
        return;
      }
      if (picked.name !== TARGET_FOLDER_NAME) {
        throw new Error(
          `Selected folder "${picked.name}" is not "${TARGET_FOLDER_NAME}". Please select the exact "${TARGET_FOLDER_NAME}" folder.`
        );
      }
      const res = await connectSelectedHiFolder(picked.id, 'picker');
      setFolderConnection(res.connection);
      setCandidateFolders(null);
      setCurrentFolderId(res.connection.folderId);
      setStatusMsg(
        `Connected "${res.connection.folderName}" (${res.connection.folderId}) via Google Picker — upload write access granted.`
      );
      await refreshConnectedFiles(res.connection.folderId, '');
    } catch (err) {
      captureError(err, `Failed selecting "${TARGET_FOLDER_NAME}" folder.`);
      setStatusMsg(null);
    } finally {
      setSelectingFolder(false);
    }
  };

  const handleFindExistingFolder = async () => {
    setSelectingFolder(true);
    setErrorDetails(null);
    try {
      const res = await findExistingHiFolders();
      if (res.count === 0) {
        setCandidateFolders([]);
        setStatusMsg(
          `No folder named "${TARGET_FOLDER_NAME}" was visible via metadata search. Use Google Picker to browse your Drive and select "${TARGET_FOLDER_NAME}".`
        );
        return;
      }
      if (res.count === 1) {
        const connected = await connectSelectedHiFolder(res.folders[0].id, 'metadata_lookup');
        setFolderConnection(connected.connection);
        setCandidateFolders(null);
        setCurrentFolderId(connected.connection.folderId);
        setStatusMsg(
          connected.warning ||
            `Located "${connected.connection.folderName}" (${connected.connection.folderId}). Use Google Picker if upload returns HTTP 403.`
        );
        await refreshConnectedFiles(connected.connection.folderId, '');
      } else {
        setCandidateFolders(res.folders);
        setStatusMsg(`Found ${res.count} folders named "${TARGET_FOLDER_NAME}". Select the exact one below.`);
      }
    } catch (err) {
      captureError(err, `Failed locating "${TARGET_FOLDER_NAME}".`);
    } finally {
      setSelectingFolder(false);
    }
  };

  const handleConnectCandidateFolder = async (folderId: string) => {
    setSelectingFolder(true);
    setErrorDetails(null);
    try {
      const res = await connectSelectedHiFolder(folderId, 'metadata_lookup');
      setFolderConnection(res.connection);
      setCandidateFolders(null);
      setCurrentFolderId(res.connection.folderId);
      setStatusMsg(res.warning || `Connected to "${res.connection.folderName}" (${res.connection.folderId}).`);
      await refreshConnectedFiles(res.connection.folderId, '');
    } catch (err) {
      captureError(err, 'Failed connecting selected folder.');
    } finally {
      setSelectingFolder(false);
    }
  };

  const handleDisconnectFolder = async () => {
    await disconnectHiFolder();
    setFolderConnection(null);
    setFiles([]);
    setBreadcrumbs([]);
    setCurrentFolderId(undefined);
    setPhase6Result(null);
    setStatusMsg('Disconnected Drive folder binding locally (Drive files untouched).');
  };

  const handleCreateSubfolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSubfolderName.trim();
    if (!clean) return;
    setCreatingSubfolder(true);
    setErrorDetails(null);
    try {
      const res = await createSubfolderInConnectedFolder(clean, currentFolderId);
      setNewSubfolderName('');
      if (res.alreadyExists) {
        setStatusMsg(`Subfolder "${res.folder.name}" already exists — reused existing folder (no duplicate created).`);
      } else {
        setStatusMsg(`Created subfolder "${res.folder.name}" inside ${TARGET_FOLDER_NAME}.`);
      }
      await refreshConnectedFiles(currentFolderId, driveQuery);
    } catch (err) {
      captureError(err, 'Failed creating subfolder.');
    } finally {
      setCreatingSubfolder(false);
    }
  };

  const handleDeviceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLocalFile(true);
    setUploadProgressText(`Uploading "${file.name}"...`);
    setErrorDetails(null);
    try {
      const res = await uploadFileToConnectedFolder({
        name: file.name,
        file,
        parentId: currentFolderId,
        duplicateStrategy: 'error'
      });
      setStatusMsg(
        `Uploaded "${res.file.name}" (${res.verification.localSizeBytes.toLocaleString()} B, SHA-256 verified=${res.verification.verified}).`
      );
      await refreshConnectedFiles(currentFolderId, driveQuery);
    } catch (err: any) {
      if (err?.reason === 'duplicate_filename' && err?.existingFile) {
        setDuplicateConflict({
          pendingType: 'file',
          name: file.name,
          file,
          mimeType: file.type || 'application/octet-stream',
          existingFile: err.existingFile
        });
      } else {
        captureError(err, 'File upload failed.');
      }
    } finally {
      setUploadingLocalFile(false);
      setUploadProgressText(null);
    }
  };

  const handleResolveDuplicateConflict = async (strategy: 'overwrite' | 'rename') => {
    if (!duplicateConflict) return;
    const conflict = duplicateConflict;
    setDuplicateConflict(null);
    setUploadingLocalFile(true);
    setErrorDetails(null);
    try {
      const res = await uploadFileToConnectedFolder({
        name: conflict.name,
        file: conflict.file,
        contentText: conflict.contentText,
        mimeType: conflict.mimeType,
        parentId: currentFolderId,
        duplicateStrategy: strategy
      });
      setStatusMsg(
        `${res.action === 'overwritten' ? 'Updated existing' : 'Uploaded renamed'} "${res.file.name}" (SHA-256 verified=${res.verification.verified}).`
      );
      setEditorMode('closed');
      await refreshConnectedFiles(currentFolderId, driveQuery);
    } catch (err) {
      captureError(err, 'Duplicate resolution upload failed.');
    } finally {
      setUploadingLocalFile(false);
    }
  };

  const handleSaveEditorFile = async (confirmedOverwrite = false) => {
    const name = editorFileName.trim();
    if (!name) return;
    if (editorMode === 'edit' && editorFileId && !confirmedOverwrite) {
      setConfirmOverwriteEditor(true);
      return;
    }

    setConfirmOverwriteEditor(false);
    setSavingEditorFile(true);
    setErrorDetails(null);
    try {
      if (editorMode === 'edit' && editorFileId) {
        const res = await updateConnectedFolderFile(editorFileId, {
          name,
          contentText: editorContent,
          mimeType: 'text/plain; charset=utf-8'
        });
        setStatusMsg(
          `Updated "${res.file.name}" (${res.verification.localSizeBytes} B, SHA-256 verified=${res.verification.verified}).`
        );
        setEditorMode('closed');
        await refreshConnectedFiles(currentFolderId, driveQuery);
      } else {
        const res = await uploadFileToConnectedFolder({
          name,
          contentText: editorContent,
          mimeType: 'text/plain; charset=utf-8',
          parentId: currentFolderId,
          duplicateStrategy: 'error'
        });
        setStatusMsg(
          `Created "${res.file.name}" (${res.verification.localSizeBytes} B, SHA-256 verified=${res.verification.verified}).`
        );
        setEditorMode('closed');
        await refreshConnectedFiles(currentFolderId, driveQuery);
      }
    } catch (err: any) {
      if (err?.reason === 'duplicate_filename' && err?.existingFile) {
        setDuplicateConflict({
          pendingType: 'text',
          name,
          contentText: editorContent,
          mimeType: 'text/plain; charset=utf-8',
          existingFile: err.existingFile
        });
      } else {
        captureError(err, 'Failed saving source file to Google Drive.');
      }
    } finally {
      setSavingEditorFile(false);
    }
  };

  const handleOpenFileInEditor = async (item: DriveFileItem) => {
    setErrorDetails(null);
    setStatusMsg(`Downloading "${item.name}" for editing...`);
    try {
      const tokenRes = await downloadConnectedFolderFile(item.id, item.name);
      setEditorMode('edit');
      setEditorFileId(item.id);
      setEditorFileName(item.name);
      setEditorContent(tokenRes.textPreview ?? '');
      setStatusMsg(`Loaded "${item.name}" (${tokenRes.sizeBytes} B).`);
    } catch (err) {
      captureError(err, `Failed opening "${item.name}".`);
    }
  };

  const handleDownloadFile = async (item: DriveFileItem) => {
    setErrorDetails(null);
    try {
      const dl = await downloadConnectedFolderFile(item.id, item.name);
      setStatusMsg(
        `Downloaded "${dl.fileName}" (${dl.sizeBytes.toLocaleString()} B${dl.sha256 ? `, SHA-256: ${dl.sha256.slice(0, 16)}...` : ''}).`
      );
    } catch (err) {
      captureError(err, `Failed downloading "${item.name}".`);
    }
  };

  const handleInspectMetadata = async (item: DriveFileItem) => {
    setErrorDetails(null);
    try {
      const info = await getConnectedFolderFileMetadata(item.id);
      setInspectedMetadata(info);
    } catch (err) {
      captureError(err, `Failed fetching metadata for "${item.name}".`);
    }
  };

  const handleConfirmedDelete = async () => {
    if (!confirmDeleteTarget) return;
    const target = confirmDeleteTarget;
    setDeletingId(target.id);
    setErrorDetails(null);
    try {
      await deleteDriveFile(target.id);
      setFiles((prev) => prev.filter((f) => f.id !== target.id));
      setConfirmDeleteTarget(null);
      setStatusMsg(`Deleted "${target.name}" from ${TARGET_FOLDER_NAME}.`);
    } catch (err) {
      captureError(err, `Failed to delete "${target.name}".`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSyncHigherRepo = async () => {
    if (!selectedRepoId) return;
    setSyncingRepo(true);
    setErrorDetails(null);
    setStatusMsg(`Syncing HI Higher Repository project "${selectedRepoId}" into ${TARGET_FOLDER_NAME}...`);
    try {
      const res = await syncHigherRepoProjectToDrive(selectedRepoId, currentFolderId, 'overwrite');
      setStatusMsg(
        `Synced "${res.projectFolderName}" (${res.uploadedCount} file(s), all SHA-256 verified=${res.success}).`
      );
      await refreshConnectedFiles(currentFolderId, driveQuery);
    } catch (err) {
      captureError(err, 'Failed syncing HI Higher Repository project to Drive.');
    } finally {
      setSyncingRepo(false);
    }
  };

  const handleRunPhase6Test = async () => {
    setConfirmPhase6Test(false);
    setRunningPhase6(true);
    setErrorDetails(null);
    setStatusMsg(`Running Phase 6 live verification suite inside "${TARGET_FOLDER_NAME}"...`);
    try {
      const res = await runPhase6LiveVerificationSuite();
      setPhase6Result(res);
      setStatusMsg(
        res.success
          ? `Phase 6 live verification PASSED (${res.steps.length} steps verified, temp file deleted cleanly).`
          : 'Phase 6 verification completed with failures — inspect step log below.'
      );
      await refreshConnectedFiles(currentFolderId, driveQuery);
    } catch (err: any) {
      if (err?.steps) {
        setPhase6Result({
          success: false,
          folderId: folderConnection?.folderId || '',
          folderName: TARGET_FOLDER_NAME,
          steps: err.steps
        });
      }
      captureError(err, 'Phase 6 live verification test failed.');
    } finally {
      setRunningPhase6(false);
    }
  };

  const handleUploadCompleteSource = async () => {
    setUploadingSourceZip(true);
    setErrorDetails(null);
    setStatusMsg(
      `Uploading HI_3.0_COMPLETE_SOURCE.zip (179.98 MB)${folderConnection ? ` into "${folderConnection.folderName}"` : ''} via Resumable Upload...`
    );
    try {
      const result = await uploadCompleteSourceArchiveToDrive(folderConnection?.folderId);
      setUploadResult(result);
      if (result.verification.sizeMatch && result.verification.sha256Match) {
        setStatusMsg('Upload complete and verified: byte size and SHA-256 checksum match 100%.');
      } else {
        setStatusMsg('Upload finished; inspect size/checksum verification details below.');
      }
      if (folderConnection) {
        await refreshConnectedFiles(currentFolderId, driveQuery);
      }
    } catch (err) {
      captureError(err, 'Failed uploading HI_3.0_COMPLETE_SOURCE.zip to Google Drive.');
      setStatusMsg(null);
    } finally {
      setUploadingSourceZip(false);
    }
  };

  const handleRunSingleBatch989 = async (batchNumber: number) => {
    setRunningBatch989(true);
    setActiveBatchNum(batchNumber);
    setErrorDetails(null);
    setStatusMsg(`Uploading Batch ${batchNumber}/10 of the 989-file HI repository to ${TARGET_FOLDER_NAME}...`);
    try {
      const res = await uploadBatch989ToDrive({ batchNumber, mode: 'batch' });
      setBatch989Status(res.summary);
      if (res.fatal403Error) {
        setErrorDetails({
          httpStatus: res.fatal403Error.httpStatus || 403,
          reason: res.fatal403Error.reason,
          message: res.fatal403Error.message,
          endpoint: res.fatal403Error.endpoint || null,
          method: res.fatal403Error.method || null,
          requiresPickerSelection: Boolean(res.fatal403Error.requiresPickerSelection)
        });
        setStatusMsg(null);
      } else if (res.tokenExpiredMidBatch) {
        setStatusMsg(
          `Batch ${batchNumber} paused safely because your OAuth token expired. Click Refresh Token and click Batch ${batchNumber} (or Run All) to resume without losing completed files.`
        );
      } else {
        setStatusMsg(
          `Batch ${batchNumber} finished: ${res.uploadedNow} uploaded, ${res.failedNow} failed. Total uploaded: ${res.summary.uploadedCount}/${res.summary.totalFiles}.`
        );
      }
      await refreshConnectedFiles(currentFolderId, driveQuery);
    } catch (err) {
      captureError(err, `Batch ${batchNumber} upload failed.`);
    } finally {
      setRunningBatch989(false);
      setActiveBatchNum(null);
    }
  };

  const handleRunAllBatches989 = async () => {
    setRunningBatch989(true);
    setErrorDetails(null);
    try {
      let current = await getBatch989UploadStatus();
      setBatch989Status(current);
      for (const b of current.batches) {
        if (b.pending === 0 && b.failed === 0) continue;
        setActiveBatchNum(b.batchNumber);
        setStatusMsg(
          `Uploading Batch ${b.batchNumber}/${current.totalBatches} (${b.rangeLabel}) into "${TARGET_FOLDER_NAME}"...`
        );
        const res = await uploadBatch989ToDrive({ batchNumber: b.batchNumber, mode: 'batch' });
        setBatch989Status(res.summary);
        current = res.summary;
        if (res.fatal403Error) {
          setErrorDetails({
            httpStatus: res.fatal403Error.httpStatus || 403,
            reason: res.fatal403Error.reason,
            message: res.fatal403Error.message,
            endpoint: res.fatal403Error.endpoint || null,
            method: res.fatal403Error.method || null,
            requiresPickerSelection: Boolean(res.fatal403Error.requiresPickerSelection)
          });
          setStatusMsg(null);
          return;
        }
        if (res.tokenExpiredMidBatch) {
          setStatusMsg(
            `Paused cleanly at Batch ${b.batchNumber} (${current.uploadedCount}/${current.totalFiles} uploaded) because the OAuth access token expired. Click Refresh Token, then click Run All Remaining Batches to resume.`
          );
          return;
        }
      }
      setStatusMsg(
        `All batches processed: ${current.uploadedCount}/${current.totalFiles} uploaded, ${current.failedCount} failed. Click "Validate All 989 Files in Drive" to verify.`
      );
      await refreshConnectedFiles(currentFolderId, driveQuery);
    } catch (err) {
      captureError(err, 'Batch 989 upload sequence stopped due to error.');
    } finally {
      setRunningBatch989(false);
      setActiveBatchNum(null);
    }
  };

  const handleRetryFailed989 = async () => {
    setRunningBatch989(true);
    setErrorDetails(null);
    setStatusMsg('Retrying failed 989-repository uploads...');
    try {
      const res = await uploadBatch989ToDrive({ mode: 'retry-failed' });
      setBatch989Status(res.summary);
      if (res.fatal403Error) {
        setErrorDetails({
          httpStatus: res.fatal403Error.httpStatus || 403,
          reason: res.fatal403Error.reason,
          message: res.fatal403Error.message,
          endpoint: res.fatal403Error.endpoint || null,
          method: res.fatal403Error.method || null,
          requiresPickerSelection: Boolean(res.fatal403Error.requiresPickerSelection)
        });
        setStatusMsg(null);
      } else {
        setStatusMsg(
          `Retry finished: ${res.uploadedNow} uploaded, ${res.failedNow} failed. Total: ${res.summary.uploadedCount}/${res.summary.totalFiles}.`
        );
      }
    } catch (err) {
      captureError(err, 'Retry failed.');
    } finally {
      setRunningBatch989(false);
    }
  };

  const handleVerify989InDrive = async () => {
    setVerifying989Drive(true);
    setErrorDetails(null);
    setStatusMsg(`Walking live "${TARGET_FOLDER_NAME}" folder tree on Google Drive to validate all 989 files...`);
    try {
      const report = await verifyAll989FilesInDrive();
      setBatch989VerifyReport(report);
      setStatusMsg(
        report.complete989Verified
          ? `VERIFIED 989/989 unique source files inside "${TARGET_FOLDER_NAME}" across ${report.driveSubdirectoriesCount} folders.`
          : `Drive validation found ${report.verifiedExactCount}/${report.expectedTotal} verified files (${report.missingCount} missing, ${report.mismatchCount} mismatch).`
      );
    } catch (err) {
      captureError(err, 'Failed validating 989 files inside Google Drive.');
    } finally {
      setVerifying989Drive(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Google Drive Integration — {TARGET_FOLDER_NAME}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Least-privilege Google Drive connection via Google Picker, confined strictly to "{TARGET_FOLDER_NAME}".
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close Google Drive dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status / Diagnostic Error Banners */}
        {errorDetails && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-200 space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <div className="space-y-1 min-w-0">
                <div className="font-bold">
                  {errorDetails.errorKind === 'popup_closed'
                    ? 'Authorization Popup Closed (popup_closed)'
                    : errorDetails.errorKind === 'popup_blocked'
                      ? 'Authorization Popup Blocked'
                      : errorDetails.httpStatus
                        ? `HTTP ${errorDetails.httpStatus}${errorDetails.reason ? ` (${errorDetails.reason})` : ''}`
                        : `Drive Error${errorDetails.reason ? ` (${errorDetails.reason})` : ''}`}
                </div>
                <div className="break-words">{errorDetails.message}</div>
                {errorDetails.endpoint && (
                  <div className="font-mono text-[10px] text-rose-600 dark:text-rose-300 break-all">
                    Endpoint: {errorDetails.method || 'GET'} {errorDetails.endpoint}
                  </div>
                )}
                {errorDetails.grantedScopes && (
                  <div className="font-mono text-[10px] text-rose-600 dark:text-rose-300 break-all">
                    Granted scopes: {errorDetails.grantedScopes.join(', ') || 'none'}
                  </div>
                )}
              </div>
            </div>
            {(errorDetails.httpStatus === 403 || errorDetails.httpStatus === 401 || errorDetails.errorKind === 'popup_closed') && (
              <div className="pt-1 flex flex-wrap gap-2">
                {(errorDetails.requiresPickerSelection || errorDetails.reason === 'insufficientFilePermissions') && !needsAuth && (
                  <button
                    type="button"
                    onClick={handleSelectFolderViaPicker}
                    disabled={selectingFolder}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Select "{TARGET_FOLDER_NAME}" via Google Picker</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGrantUploadScope}
                  disabled={isLoggingIn}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Re-Authenticate Google Drive</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunDiagnostics}
                  disabled={loadingDiagnostics}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Inspect 403 Diagnostics</span>
                </button>
              </div>
            )}
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-words">{statusMsg}</span>
          </div>
        )}

        {/* Authentication Gate */}
        {needsAuth ? (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sign In to Connect "{TARGET_FOLDER_NAME}"
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                Sign in with Google using least-privilege permissions (Drive file &amp; metadata access) to select your
                existing <strong className="text-slate-900 dark:text-white">{TARGET_FOLDER_NAME}</strong> folder via
                Google Picker and manage HI project files inside it.
              </p>
            </div>

            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={handleLogin}
                disabled={isLoggingIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="block">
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
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                  <span className="hidden">Sign in with Google</span>
                </div>
              </button>

              <button
                type="button"
                onClick={handleAlternativeGisLogin}
                disabled={isLoggingIn}
                className="text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                Or authorize via Google Identity Services popup
              </button>
              <div className="text-[10px] font-mono text-slate-400 break-all max-w-md">
                OAuth Client: {getConfiguredGoogleClientId()}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Connected Account Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white truncate">
                  {permissionInfo?.user?.displayName || user?.displayName || 'Connected Google Account'}
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {permissionInfo?.user?.emailAddress || user?.emailAddress || 'Authenticated'} · Token TTL ~
                  {tokenRemainingMin}m
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunDiagnostics}
                  disabled={loadingDiagnostics}
                  className="px-3 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loadingDiagnostics ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-cyan-500" />
                  )}
                  <span>Run 403 Diagnostics</span>
                </button>
                <button
                  type="button"
                  onClick={handleVerifyPermission}
                  disabled={verifyingPerm}
                  className="px-3 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {verifyingPerm ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                  <span>Verify API &amp; Scopes</span>
                </button>
                <button
                  type="button"
                  onClick={handleGrantUploadScope}
                  disabled={isLoggingIn}
                  className="px-3 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Refresh Token</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-rose-500/20 text-slate-700 dark:text-slate-300 hover:text-rose-500 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            {diagnosticsReport && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-cyan-500/30 text-[11px] font-mono space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-sans text-xs font-bold text-slate-900 dark:text-white">
                  <span>Google Drive API &amp; HTTP 403 Diagnostics</span>
                  <button
                    type="button"
                    onClick={() => setDiagnosticsReport(null)}
                    className="text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="text-slate-600 dark:text-slate-300 break-all">
                  OAuth Client: {diagnosticsReport.oauthConfig?.expectedClientId} · Project #{diagnosticsReport.oauthConfig?.expectedProjectNumber} · Secret Configured: {String(Boolean(diagnosticsReport.oauthConfig?.hasGoogleClientSecret))}
                </div>
                <div className="text-slate-600 dark:text-slate-300 break-all">
                  Token Valid: {String(Boolean(diagnosticsReport.authState?.tokenValid))} · Upload Scope (drive.file): {String(Boolean(diagnosticsReport.authState?.hasUploadPermission))} · Folder Mode: {diagnosticsReport.folderConnection?.selectionMethod || 'none'}
                </div>
                {diagnosticsReport.folderProbe && (
                  <div className="text-slate-600 dark:text-slate-300 break-all">
                    Folder Probe: accessible={String(Boolean(diagnosticsReport.folderProbe.accessible))}, canAddChildren={String(Boolean(diagnosticsReport.folderProbe.canAddChildren))}, pickerAuthorized={String(Boolean(diagnosticsReport.folderProbe.pickerAuthorized))}
                  </div>
                )}
                {Array.isArray(diagnosticsReport.recentFailures) && diagnosticsReport.recentFailures.length > 0 && (
                  <div className="text-rose-600 dark:text-rose-300 break-all">
                    Latest API Failure: HTTP {diagnosticsReport.recentFailures[0].httpStatus} ({diagnosticsReport.recentFailures[0].reason || 'unknown'}) at {diagnosticsReport.recentFailures[0].method} {diagnosticsReport.recentFailures[0].endpoint}
                  </div>
                )}
              </div>
            )}

            {/* PHASE 4: Folder Connection Card ("HI THE POWERFUL") */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <FolderOpen className="w-5 h-5 text-cyan-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        Target Folder: {TARGET_FOLDER_NAME}
                      </span>
                      {folderConnection ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase">
                          Connected
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase">
                          Not Connected
                        </span>
                      )}
                      {folderConnection && folderConnection.selectionMethod !== 'picker' && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold">
                          Metadata Lookup — Select via Picker for Write Access
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      All Drive operations are strictly confined to "{TARGET_FOLDER_NAME}". Under least-privilege drive.file, Google Picker selection authorizes folder uploads.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSelectFolderViaPicker}
                    disabled={selectingFolder}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {selectingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5" />}
                    <span>{folderConnection ? 'Re-Select via Google Picker' : 'Select via Google Picker'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFindExistingFolder}
                    disabled={selectingFolder}
                    className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                    title="Finds the folder ID by name, though Google Picker is still required to authorize file uploads under drive.file"
                  >
                    Locate Folder
                  </button>
                  {folderConnection && (
                    <button
                      type="button"
                      onClick={handleDisconnectFolder}
                      className="px-2.5 py-2 rounded-xl text-xs text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </div>

              {candidateFolders && candidateFolders.length > 1 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                  <div className="font-bold text-amber-700 dark:text-amber-300">
                    Multiple "{TARGET_FOLDER_NAME}" folders found — select one:
                  </div>
                  <div className="space-y-1">
                    {candidateFolders.map((cf) => (
                      <div
                        key={cf.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="font-mono text-[11px] truncate">
                          {cf.name} · ID: {cf.id}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConnectCandidateFolder(cf.id)}
                          className="px-2.5 py-1 rounded bg-cyan-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          Connect
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {folderConnection && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-[11px] font-mono">
                  <div className="truncate">
                    <span className="text-slate-400">Folder Name: </span>
                    <span className="text-slate-900 dark:text-slate-100 font-semibold">{folderConnection.folderName}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">Folder ID: </span>
                    <span className="text-cyan-600 dark:text-cyan-400">{folderConnection.folderId}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">Parent Folder ID: </span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {folderConnection.parentFolderId || 'My Drive root'}
                    </span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">Access Capabilities: </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      addChildren={String(folderConnection.capabilities.canAddChildren)}, edit=
                      {String(folderConnection.capabilities.canEdit)}
                    </span>
                  </div>
                  {folderConnection.webViewLink && (
                    <div className="sm:col-span-2 flex items-center justify-between pt-1">
                      <span className="text-slate-400 truncate">
                        Last verified: {new Date(folderConnection.lastVerifiedAt).toLocaleString()}
                      </span>
                      <a
                        href={folderConnection.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                      >
                        <span>Open Folder in Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* PHASE 5 & 6: Scoped Explorer & Live Verification Suite inside HI THE POWERFUL */}
            {folderConnection && (
              <>
                {/* Action Bar & Breadcrumbs */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-xs font-semibold flex-wrap">
                      {breadcrumbs.map((bc, idx) => (
                        <React.Fragment key={bc.id}>
                          {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                          <button
                            type="button"
                            onClick={() => refreshConnectedFiles(bc.id, driveQuery)}
                            className={`px-2 py-1 rounded-lg cursor-pointer ${
                              idx === breadcrumbs.length - 1
                                ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                            }`}
                          >
                            {bc.name}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmPhase6Test(true)}
                        disabled={runningPhase6}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {runningPhase6 ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        <span>Run Phase 6 Live Test</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditorMode('create');
                          setEditorFileId(null);
                          setEditorFileName('hi_module.ts');
                          setEditorContent('// HI source file managed inside HI THE POWERFUL\nexport const hiVersion = "3.0";\n');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-cyan-500" />
                        <span>New Source File</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        onChange={handleDeviceFileSelected}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingLocalFile}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {uploadingLocalFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        <span>{uploadProgressText || 'Upload File'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => refreshConnectedFiles(currentFolderId, driveQuery)}
                        disabled={loadingFiles}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Subfolder Creator & Search */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <form onSubmit={handleCreateSubfolder} className="flex gap-1.5">
                      <input
                        type="text"
                        value={newSubfolderName}
                        onChange={(e) => setNewSubfolderName(e.target.value)}
                        placeholder="Create subfolder (no duplicates)..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                      />
                      <button
                        type="submit"
                        disabled={creatingSubfolder || !newSubfolderName.trim()}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>Subfolder</span>
                      </button>
                    </form>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void refreshConnectedFiles(currentFolderId, driveQuery);
                      }}
                      className="flex gap-1.5"
                    >
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={driveQuery}
                          onChange={(e) => setDriveQuery(e.target.value)}
                          placeholder={`Filter files in ${TARGET_FOLDER_NAME}...`}
                          className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        Filter
                      </button>
                    </form>
                  </div>

                  {/* HI Higher Repository Sync Bar */}
                  {higherRepoProjects.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/70 text-xs">
                      <Layers className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Sync HI Higher Repository Project:
                      </span>
                      <select
                        value={selectedRepoId}
                        onChange={(e) => setSelectedRepoId(e.target.value)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      >
                        {higherRepoProjects.map((p) => (
                          <option key={p.projectId} value={p.projectId}>
                            {p.name} (v{p.latestVersion}, {p.fileCount} files)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleSyncHigherRepo}
                        disabled={syncingRepo || !selectedRepoId}
                        className="px-3 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-600 dark:text-cyan-400 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {syncingRepo ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                        <span>Sync to Current Folder</span>
                      </button>
                    </div>
                  )}

                  {/* Source Code File Create / Edit Drawer */}
                  {editorMode !== 'closed' && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-cyan-500/40 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {editorMode === 'edit' ? `Update File in ${TARGET_FOLDER_NAME}` : `Create Source File in ${TARGET_FOLDER_NAME}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditorMode('closed')}
                          className="text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      <input
                        type="text"
                        value={editorFileName}
                        onChange={(e) => setEditorFileName(e.target.value)}
                        placeholder="Filename (e.g. hi_engine.ts)"
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-900 dark:text-white"
                      />
                      <textarea
                        rows={6}
                        value={editorContent}
                        onChange={(e) => setEditorContent(e.target.value)}
                        placeholder="Enter file contents..."
                        className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-900 dark:text-white"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveEditorFile(false)}
                          disabled={savingEditorFile || !editorFileName.trim()}
                          className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {savingEditorFile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{editorMode === 'edit' ? 'Update Drive File' : 'Upload & Verify'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* File List */}
                  <div className="rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 max-h-64 overflow-y-auto">
                    {loadingFiles && files.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Loading contents of "{TARGET_FOLDER_NAME}"...
                      </div>
                    ) : files.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        This folder is currently empty (or has no matching items).
                      </div>
                    ) : (
                      files.map((item) => {
                        const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
                        return (
                          <div
                            key={item.id}
                            className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-900/50"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {isFolder ? (
                                <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 text-cyan-500 shrink-0" />
                              )}
                              <div className="min-w-0">
                                {isFolder ? (
                                  <button
                                    type="button"
                                    onClick={() => refreshConnectedFiles(item.id, '')}
                                    className="font-semibold text-slate-900 dark:text-slate-100 hover:text-cyan-500 truncate text-left cursor-pointer"
                                  >
                                    {item.name}
                                  </button>
                                ) : (
                                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {item.name}
                                  </div>
                                )}
                                <div className="text-[10px] font-mono text-slate-500 truncate">
                                  {isFolder ? 'Folder' : formatBytes(item.size)} ·{' '}
                                  {item.modifiedTime ? new Date(item.modifiedTime).toLocaleDateString() : 'Drive item'}
                                  {item.sha256Checksum ? ` · SHA256:${item.sha256Checksum.slice(0, 10)}...` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleInspectMetadata(item)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-500 hover:bg-cyan-500/10 cursor-pointer"
                                title="Inspect Metadata"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                              {!isFolder && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenFileInEditor(item)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-500/10 cursor-pointer"
                                    title="Edit / Update File"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadFile(item)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                                    title="Download File"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {item.webViewLink && (
                                <a
                                  href={item.webViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10"
                                  title="Open in Google Drive"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTarget(item)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                title={`Delete ${item.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* PHASE 6: Live Verification Result Audit Table */}
                {phase6Result && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-950/80 border border-emerald-500/40 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-bold inline-flex items-center gap-1.5 ${
                          phase6Result.success ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          Phase 6 Live Verification: {phase6Result.success ? 'ALL STEPS PASSED' : 'FAILED'}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        Folder: {phase6Result.folderName} ({phase6Result.folderId})
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {phase6Result.steps.map((s, i) => (
                        <div
                          key={`${s.step}-${i}`}
                          className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {i + 1}. {s.step}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                              {s.detail}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                              s.status === 'pass'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {s.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* 989-File HI Complete Source Batch Uploader -> HI THE POWERFUL */}
            {folderConnection && batch989Status && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-cyan-500/30 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>Complete 989-File HI Repository → "{TARGET_FOLDER_NAME}"</span>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                            {batch989Status.uploadedCount}/{batch989Status.totalFiles} uploaded
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Resumable 10-batch pipeline (001–100 … 901–989) with persistent manifest, deduplicated folders,
                          and live Drive tree SHA-256 validation.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleRunAllBatches989}
                          disabled={runningBatch989 || verifying989Drive}
                          className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {runningBatch989 ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                          <span>
                            {runningBatch989 && activeBatchNum
                              ? `Uploading Batch ${activeBatchNum}/10...`
                              : batch989Status.uploadedCount > 0 && batch989Status.pendingCount > 0
                                ? 'Resume Remaining Batches'
                                : 'Upload All 989 Files (10 Batches)'}
                          </span>
                        </button>
                        {batch989Status.failedCount > 0 && (
                          <button
                            type="button"
                            onClick={handleRetryFailed989}
                            disabled={runningBatch989}
                            className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                          >
                            Retry Failed ({batch989Status.failedCount})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleVerify989InDrive}
                          disabled={runningBatch989 || verifying989Drive}
                          className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {verifying989Drive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                          <span>Validate 989 in Drive</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {batch989Status.batches.map((b) => {
                        const done = b.uploaded === b.total;
                        return (
                          <button
                            key={b.batchNumber}
                            type="button"
                            onClick={() => handleRunSingleBatch989(b.batchNumber)}
                            disabled={runningBatch989}
                            className={`p-2 rounded-lg border text-left font-mono text-[10px] cursor-pointer disabled:opacity-50 ${
                              done
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                : b.failed > 0
                                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
                                  : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-cyan-500/50'
                            }`}
                          >
                            <div className="font-bold">Batch {b.batchNumber} ({b.rangeLabel})</div>
                            <div>
                              {b.uploaded}/{b.total} uploaded{b.failed > 0 ? ` · ${b.failed} err` : ''}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {batch989VerifyReport && (
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1">
                        <div className={batch989VerifyReport.complete989Verified ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>
                          Drive Tree Count: {batch989VerifyReport.driveTotalFilesFound} files across{' '}
                          {batch989VerifyReport.driveSubdirectoriesCount} subdirectories · Exact 989 Verified:{' '}
                          {batch989VerifyReport.verifiedExactCount}/{batch989VerifyReport.expectedTotal}
                        </div>
                        <div className="text-slate-400">
                          Missing: {batch989VerifyReport.missingCount} · Mismatches: {batch989VerifyReport.mismatchCount} · Manifest:{' '}
                          {batch989VerifyReport.manifestSavedPath}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Direct HI_3.0_COMPLETE_SOURCE.zip Transfer Card (Preserved) */}
            <div className="p-4 rounded-2xl bg-cyan-500/5 border border-cyan-500/30 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileArchive className="w-5 h-5 text-cyan-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      HI_3.0_COMPLETE_SOURCE.zip (Existing Archive)
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                      179,978,972 bytes · Resumable upload{folderConnection ? ` into "${folderConnection.folderName}"` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUploadCompleteSource}
                  disabled={uploadingSourceZip}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {uploadingSourceZip ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Uploading to Drive...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>
                        {folderConnection ? `Upload Archive to ${TARGET_FOLDER_NAME}` : 'Upload Archive to Drive'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {uploadResult && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-950/80 border border-emerald-500/40 space-y-2 text-xs font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 font-sans">
                      Drive Archive Verified
                    </span>
                    <a
                      href={uploadResult.links.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-500 underline inline-flex items-center gap-1"
                    >
                      <span>Open in Drive</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 break-all">
                    Size: {uploadResult.verification.driveSizeBytes?.toLocaleString() ?? 'N/A'} B (
                    {uploadResult.verification.sizeMatch ? 'MATCH' : 'MISMATCH'}) · SHA-256:{' '}
                    {uploadResult.verification.driveSha256 || 'Pending'} (
                    {uploadResult.verification.sha256Match ? 'MATCH' : 'MISMATCH'})
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Duplicate Filename Conflict Resolution Modal */}
        {duplicateConflict && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0b1120] border border-amber-500/40 shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Duplicate Filename Exists
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    "{duplicateConflict.name}" already exists inside "{TARGET_FOLDER_NAME}" (ID:{' '}
                    {duplicateConflict.existingFile.id}). Choose how to proceed:
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDuplicateConflict(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleResolveDuplicateConflict('rename')}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Save Renamed Copy
                </button>
                <button
                  type="button"
                  onClick={() => handleResolveDuplicateConflict('overwrite')}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Overwrite Existing
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mandatory Explicit Confirmation Before Updating Existing File */}
        {confirmOverwriteEditor && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0b1120] border border-amber-500/40 shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Overwrite "{editorFileName}"?
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Are you sure you want to update the contents of "{editorFileName}" inside "{TARGET_FOLDER_NAME}"?
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteEditor(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveEditorFile(true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Confirm Update
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Phase 6 Live Test Confirmation Modal */}
        {confirmPhase6Test && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0b1120] border border-emerald-500/40 shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Run Phase 6 Live Drive Verification?
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    This will verify access to "{TARGET_FOLDER_NAME}", create one temporary test file (
                    <code>__hi_drive_verification_test_*.txt</code>), download and verify its SHA-256 checksum, then
                    delete ONLY that temporary test file. Existing user files will not be modified or deleted.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmPhase6Test(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRunPhase6Test}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Run Live Test
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Metadata Inspection Modal */}
        {inspectedMetadata && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-700 shadow-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Drive Item Metadata: {inspectedMetadata.metadata.name}
                </h4>
                <button
                  type="button"
                  onClick={() => setInspectedMetadata(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-[11px] font-mono bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 max-h-72 overflow-auto space-y-1">
                <div>Path: {inspectedMetadata.breadcrumbs.map((b) => b.name).join(' / ')}</div>
                <div>ID: {inspectedMetadata.metadata.id}</div>
                <div>MIME: {inspectedMetadata.metadata.mimeType}</div>
                <div>Size: {inspectedMetadata.metadata.size ?? 'N/A'} bytes</div>
                <div className="break-all">SHA-256: {inspectedMetadata.metadata.sha256Checksum || 'N/A'}</div>
                <div>Version: {inspectedMetadata.metadata.version || 'N/A'}</div>
                <div>Modified: {inspectedMetadata.metadata.modifiedTime || 'N/A'}</div>
              </div>
            </div>
          </div>
        )}

        {/* Mandatory Explicit Confirmation Dialog for Destructive Deletion */}
        {confirmDeleteTarget && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0b1120] border border-rose-500/40 shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-rose-500/15 text-rose-500 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Delete Item from {TARGET_FOLDER_NAME}?
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                    Are you sure you want to permanently delete{' '}
                    <strong className="text-slate-900 dark:text-white">"{confirmDeleteTarget.name}"</strong> from Google
                    Drive? This action cannot be undone.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTarget(null)}
                  disabled={Boolean(deletingId)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmedDelete}
                  disabled={Boolean(deletingId)}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {deletingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>Confirm Delete</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Higher-Level Repository & Python-Like Exact Source Retrieval
 *
 * Persistent filesystem-backed repository for Agent 1 (HI Implementation Agent).
 * Stores real source files, complete directory hierarchies, SHA-256 integrity
 * metadata, and immutable version snapshots under HI/HIGHER_REPO/.
 *
 * Strictly Gemini-free: zero external LLM imports or network calls.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { detectLanguageFromPath } from '../utils/codeSyntaxHighlight';

export const HIGHER_REPO_ROOT = path.resolve(process.cwd(), 'HI', 'HIGHER_REPO');
export const HIGHER_REPO_PROJECTS_DIR = path.join(HIGHER_REPO_ROOT, 'projects');
export const HIGHER_REPO_ARCHIVES_DIR = path.join(HIGHER_REPO_ROOT, '_archives');
export const HIGHER_REPO_REGISTRY_FILE = path.join(HIGHER_REPO_ROOT, 'registry.json');

const FORBIDDEN_PATH_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.cache',
  '__pycache__',
  '.venv',
  'venv',
  'tmp',
  '.tmp'
]);

const FORBIDDEN_FILE_PATTERNS: RegExp[] = [
  /^\.env(?:\..+)?$/i,
  /\.(?:pem|key|p12|pfx|keystore)$/i,
  /^id_(?:rsa|ed25519|ecdsa)(?:\.pub)?$/i,
  /^credentials\.json$/i,
  /^service[-_]?account.*\.json$/i,
  /secret/i
];

const LIVE_SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Google API Key', regex: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { label: 'Google OAuth Client Secret', regex: /\bGOCSPX-[0-9A-Za-z_-]{12,}\b/ },
  { label: 'Private Key Block', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { label: 'Bearer/OpenAI-style Secret', regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}\b/ },
  { label: 'GEMINI_API_KEY assignment', regex: /\bGEMINI_API_KEY\s*=\s*["']?[A-Za-z0-9_-]{12,}["']?/ },
  { label: 'GOOGLE_CLIENT_SECRET assignment', regex: /\bGOOGLE_CLIENT_SECRET\s*=\s*["']?[A-Za-z0-9_-]{12,}["']?/ }
];

export interface HigherRepoFileRecord {
  path: string;
  filename: string;
  extension: string;
  directory: string;
  language: string;
  sizeBytes: number;
  lineCount: number;
  sha256: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface HigherRepoVersionSnapshot {
  version: number;
  createdAt: string;
  summary: string;
  sourceOrigin: string;
  fileCount: number;
  totalBytes: number;
  files: HigherRepoFileRecord[];
}

export interface HigherRepoProjectManifest {
  projectId: string;
  name: string;
  description: string;
  sourceOrigin: 'ask_ai' | 'hi_code' | 'api' | 'extraction';
  conversationId?: string;
  createdAt: string;
  updatedAt: string;
  latestVersion: number;
  fileCount: number;
  totalBytes: number;
  files: HigherRepoFileRecord[];
  versions: HigherRepoVersionSnapshot[];
}

export interface HigherRepoRegistry {
  updatedAt: string;
  activeProjectId: string | null;
  conversationProjectMap: Record<string, string>;
  projects: Array<{
    projectId: string;
    name: string;
    description: string;
    latestVersion: number;
    fileCount: number;
    totalBytes: number;
    updatedAt: string;
    conversationId?: string;
  }>;
}

export interface RetrievedRepoFile extends HigherRepoFileRecord {
  content: string;
  absolutePath: string;
  existsOnDisk: boolean;
  integrityVerified: boolean;
}

export interface RetrievedRepoProject {
  manifest: HigherRepoProjectManifest;
  files: RetrievedRepoFile[];
  missingFiles: string[];
  corruptedFiles: string[];
  directoryTree: string[];
  totalFilesRegistered: number;
  totalFilesOnDisk: number;
  allVerified: boolean;
}

export interface DirectoryTreeNode {
  name: string;
  path: string;
  type: 'directory' | 'file';
  sizeBytes?: number;
  sha256?: string;
  children?: DirectoryTreeNode[];
}

export interface UpsertRepoFileInput {
  path: string;
  content: string;
  language?: string;
}

export interface UpsertRepoResult {
  project: HigherRepoProjectManifest;
  version: number;
  addedPaths: string[];
  updatedPaths: string[];
  unchangedPaths: string[];
  excludedSecurityPaths: Array<{ path: string; reason: string }>;
  allFiles: HigherRepoFileRecord[];
}

function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function sanitizeProjectId(rawId: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `proj_${Date.now().toString(36)}`;
}

export function validateAndNormalizeRepoPath(rawPath: string): {
  ok: true;
  normalizedPath: string;
} | {
  ok: false;
  reason: string;
} {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    return { ok: false, reason: 'Empty file path' };
  }
  if (rawPath.includes('\0')) {
    return { ok: false, reason: 'Null byte in file path' };
  }
  const slashNormalized = rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (slashNormalized.startsWith('/') || /^[A-Za-z]:/.test(slashNormalized)) {
    return { ok: false, reason: `Absolute path rejected: ${rawPath}` };
  }

  const segments = slashNormalized.split('/').filter((seg) => seg.length > 0 && seg !== '.');
  if (segments.length === 0) {
    return { ok: false, reason: 'Path has no filename segment' };
  }

  for (const seg of segments) {
    if (seg === '..' || seg.includes('..')) {
      return { ok: false, reason: `Directory traversal segment rejected: ${rawPath}` };
    }
    if (FORBIDDEN_PATH_SEGMENTS.has(seg.toLowerCase())) {
      return { ok: false, reason: `Forbidden directory segment excluded: ${seg}` };
    }
  }

  const filename = segments[segments.length - 1];
  for (const rx of FORBIDDEN_FILE_PATTERNS) {
    if (rx.test(filename)) {
      return { ok: false, reason: `Sensitive file excluded by policy: ${filename}` };
    }
  }

  const normalizedPath = path.posix.normalize(segments.join('/'));
  if (!normalizedPath || normalizedPath === '.' || normalizedPath.startsWith('..')) {
    return { ok: false, reason: `Invalid normalized path: ${rawPath}` };
  }

  return { ok: true, normalizedPath };
}

export function scanContentForLiveSecrets(content: string): {
  hasSecrets: boolean;
  matches: string[];
} {
  const matches: string[] = [];
  for (const rule of LIVE_SECRET_PATTERNS) {
    if (rule.regex.test(content)) {
      matches.push(rule.label);
    }
  }
  return { hasSecrets: matches.length > 0, matches };
}

export function resolveSafeInside(rootDir: string, relativePath: string): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, relativePath);
  const rootPrefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(rootPrefix)) {
    throw new Error(`Security violation: path escapes confined root (${relativePath})`);
  }
  return resolvedTarget;
}

class HIHigherRepositoryStore {
  private ensureDirs(): void {
    fs.mkdirSync(HIGHER_REPO_ROOT, { recursive: true });
    fs.mkdirSync(HIGHER_REPO_PROJECTS_DIR, { recursive: true });
    fs.mkdirSync(HIGHER_REPO_ARCHIVES_DIR, { recursive: true });
  }

  private readRegistry(): HigherRepoRegistry {
    this.ensureDirs();
    if (!fs.existsSync(HIGHER_REPO_REGISTRY_FILE)) {
      const initial: HigherRepoRegistry = {
        updatedAt: new Date().toISOString(),
        activeProjectId: null,
        conversationProjectMap: {},
        projects: []
      };
      this.writeJsonAtomic(HIGHER_REPO_REGISTRY_FILE, initial);
      return initial;
    }
    try {
      const raw = fs.readFileSync(HIGHER_REPO_REGISTRY_FILE, 'utf8');
      const parsed = JSON.parse(raw) as HigherRepoRegistry;
      return {
        updatedAt: parsed.updatedAt || new Date().toISOString(),
        activeProjectId: parsed.activeProjectId || null,
        conversationProjectMap: parsed.conversationProjectMap || {},
        projects: Array.isArray(parsed.projects) ? parsed.projects : []
      };
    } catch {
      return {
        updatedAt: new Date().toISOString(),
        activeProjectId: null,
        conversationProjectMap: {},
        projects: []
      };
    }
  }

  private writeJsonAtomic(targetPath: string, data: unknown): void {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, targetPath);
  }

  private writeTextAtomic(targetPath: string, content: string): void {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, targetPath);
  }

  private getProjectRoot(projectId: string): string {
    const safeId = sanitizeProjectId(projectId);
    return resolveSafeInside(HIGHER_REPO_PROJECTS_DIR, safeId);
  }

  private getProjectManifestPath(projectId: string): string {
    return path.join(this.getProjectRoot(projectId), 'manifest.json');
  }

  private getProjectFilesDir(projectId: string): string {
    return path.join(this.getProjectRoot(projectId), 'files');
  }

  private loadManifest(projectId: string): HigherRepoProjectManifest | null {
    const manifestPath = this.getProjectManifestPath(projectId);
    if (!fs.existsSync(manifestPath)) return null;
    try {
      return JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as HigherRepoProjectManifest;
    } catch {
      return null;
    }
  }

  public listProjects(): HigherRepoRegistry['projects'] {
    const reg = this.readRegistry();
    return reg.projects
      .filter((p) => fs.existsSync(this.getProjectManifestPath(p.projectId)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getActiveProjectId(conversationId?: string): string | null {
    const reg = this.readRegistry();
    if (conversationId && reg.conversationProjectMap[conversationId]) {
      const mappedId = reg.conversationProjectMap[conversationId];
      if (fs.existsSync(this.getProjectManifestPath(mappedId))) {
        return mappedId;
      }
    }
    if (reg.activeProjectId && fs.existsSync(this.getProjectManifestPath(reg.activeProjectId))) {
      return reg.activeProjectId;
    }
    const existing = this.listProjects();
    return existing.length > 0 ? existing[0].projectId : null;
  }

  public setActiveProject(projectId: string, conversationId?: string): void {
    const safeId = sanitizeProjectId(projectId);
    if (!fs.existsSync(this.getProjectManifestPath(safeId))) {
      throw new Error(`Project "${safeId}" does not exist in HI Higher Repository.`);
    }
    const reg = this.readRegistry();
    reg.activeProjectId = safeId;
    if (conversationId) {
      reg.conversationProjectMap[conversationId] = safeId;
    }
    reg.updatedAt = new Date().toISOString();
    this.writeJsonAtomic(HIGHER_REPO_REGISTRY_FILE, reg);
  }

  public upsertProjectFiles(params: {
    projectId?: string;
    name: string;
    description?: string;
    sourceOrigin: 'ask_ai' | 'hi_code' | 'api' | 'extraction';
    conversationId?: string;
    summary?: string;
    files: UpsertRepoFileInput[];
  }): UpsertRepoResult {
    this.ensureDirs();
    const now = new Date().toISOString();
    const reg = this.readRegistry();

    const resolvedId = params.projectId
      ? sanitizeProjectId(params.projectId)
      : params.conversationId && reg.conversationProjectMap[params.conversationId]
      ? sanitizeProjectId(reg.conversationProjectMap[params.conversationId])
      : sanitizeProjectId(`${params.name}-${Date.now().toString(36)}`);

    const projectRoot = this.getProjectRoot(resolvedId);
    const filesDir = this.getProjectFilesDir(resolvedId);
    fs.mkdirSync(filesDir, { recursive: true });

    const existingManifest = this.loadManifest(resolvedId);
    const nextVersion = existingManifest ? existingManifest.latestVersion + 1 : 1;

    // Preserve all existing files that are not touched in this incremental update (safe update rule)
    const existingMap = new Map<string, HigherRepoFileRecord>();
    for (const rec of existingManifest?.files || []) {
      existingMap.set(rec.path, rec);
    }

    const addedPaths: string[] = [];
    const updatedPaths: string[] = [];
    const unchangedPaths: string[] = [];
    const excludedSecurityPaths: Array<{ path: string; reason: string }> = [];

    for (const item of params.files) {
      const pathCheck = validateAndNormalizeRepoPath(item.path);
      if (!pathCheck.ok) {
        excludedSecurityPaths.push({ path: item.path, reason: pathCheck.reason });
        continue;
      }
      const normPath = pathCheck.normalizedPath;
      const content = typeof item.content === 'string' ? item.content : '';
      if (!content.trim()) {
        excludedSecurityPaths.push({ path: normPath, reason: 'Empty file content rejected' });
        continue;
      }

      const secretCheck = scanContentForLiveSecrets(content);
      if (secretCheck.hasSecrets) {
        excludedSecurityPaths.push({
          path: normPath,
          reason: `Credential/secret detected and excluded (${secretCheck.matches.join(', ')})`
        });
        continue;
      }

      const absDiskPath = resolveSafeInside(filesDir, normPath);
      const buf = Buffer.from(content, 'utf8');
      const hash = sha256Hex(buf);
      const prev = existingMap.get(normPath);

      if (prev && prev.sha256 === hash && fs.existsSync(absDiskPath)) {
        unchangedPaths.push(normPath);
        continue;
      }

      this.writeTextAtomic(absDiskPath, content);

      const ext = path.posix.extname(normPath).toLowerCase();
      const dir = path.posix.dirname(normPath);
      const record: HigherRepoFileRecord = {
        path: normPath,
        filename: path.posix.basename(normPath),
        extension: ext,
        directory: dir === '.' ? '' : dir,
        language: item.language || detectLanguageFromPath(normPath),
        sizeBytes: buf.byteLength,
        lineCount: content.split(/\r?\n/).length,
        sha256: hash,
        version: nextVersion,
        createdAt: prev?.createdAt || now,
        updatedAt: now
      };

      existingMap.set(normPath, record);
      if (prev) {
        updatedPaths.push(normPath);
      } else {
        addedPaths.push(normPath);
      }
    }

    const allFiles = Array.from(existingMap.values()).sort((a, b) => a.path.localeCompare(b.path));
    if (allFiles.length === 0) {
      throw new Error('No valid non-empty source files remained after validation.');
    }

    const totalBytes = allFiles.reduce((acc, f) => acc + f.sizeBytes, 0);

    // Save immutable version snapshot of the full project tree for version tracking
    const versionDir = resolveSafeInside(path.join(projectRoot, 'versions'), `v${nextVersion}`);
    const versionFilesDir = path.join(versionDir, 'files');
    fs.mkdirSync(versionFilesDir, { recursive: true });
    for (const f of allFiles) {
      const srcDisk = resolveSafeInside(filesDir, f.path);
      if (fs.existsSync(srcDisk)) {
        const snapDisk = resolveSafeInside(versionFilesDir, f.path);
        fs.mkdirSync(path.dirname(snapDisk), { recursive: true });
        fs.copyFileSync(srcDisk, snapDisk);
      }
    }

    const snapshot: HigherRepoVersionSnapshot = {
      version: nextVersion,
      createdAt: now,
      summary:
        params.summary ||
        `v${nextVersion}: +${addedPaths.length} added, ${updatedPaths.length} updated, ${unchangedPaths.length} preserved`,
      sourceOrigin: params.sourceOrigin,
      fileCount: allFiles.length,
      totalBytes,
      files: allFiles
    };
    this.writeJsonAtomic(path.join(versionDir, 'manifest.json'), snapshot);

    const manifest: HigherRepoProjectManifest = {
      projectId: resolvedId,
      name: params.name.trim() || existingManifest?.name || resolvedId,
      description:
        (params.description || '').trim() ||
        existingManifest?.description ||
        'Project managed by HI Implementation Agent in HI Higher Repository',
      sourceOrigin: params.sourceOrigin,
      conversationId: params.conversationId || existingManifest?.conversationId,
      createdAt: existingManifest?.createdAt || now,
      updatedAt: now,
      latestVersion: nextVersion,
      fileCount: allFiles.length,
      totalBytes,
      files: allFiles,
      versions: [...(existingManifest?.versions || []), snapshot]
    };
    this.writeJsonAtomic(this.getProjectManifestPath(resolvedId), manifest);

    // Update global registry safely
    const entry = {
      projectId: resolvedId,
      name: manifest.name,
      description: manifest.description,
      latestVersion: manifest.latestVersion,
      fileCount: manifest.fileCount,
      totalBytes: manifest.totalBytes,
      updatedAt: manifest.updatedAt,
      conversationId: manifest.conversationId
    };
    const projIdx = reg.projects.findIndex((p) => p.projectId === resolvedId);
    if (projIdx >= 0) {
      reg.projects[projIdx] = entry;
    } else {
      reg.projects.unshift(entry);
    }
    reg.activeProjectId = resolvedId;
    if (params.conversationId) {
      reg.conversationProjectMap[params.conversationId] = resolvedId;
    }
    reg.updatedAt = now;
    this.writeJsonAtomic(HIGHER_REPO_REGISTRY_FILE, reg);

    return {
      project: manifest,
      version: nextVersion,
      addedPaths,
      updatedPaths,
      unchangedPaths,
      excludedSecurityPaths,
      allFiles
    };
  }

  public retrieveFile(projectId: string, filePath: string): RetrievedRepoFile {
    const manifest = this.loadManifest(projectId);
    if (!manifest) {
      throw new Error(`Project "${projectId}" not found in HI Higher Repository.`);
    }
    const normCheck = validateAndNormalizeRepoPath(filePath);
    if (!normCheck.ok) {
      throw new Error(normCheck.reason);
    }
    const record = manifest.files.find((f) => f.path === normCheck.normalizedPath);
    if (!record) {
      throw new Error(`File "${normCheck.normalizedPath}" is not registered in project "${manifest.projectId}".`);
    }

    const filesDir = this.getProjectFilesDir(manifest.projectId);
    const absPath = resolveSafeInside(filesDir, record.path);
    if (!fs.existsSync(absPath)) {
      return {
        ...record,
        content: '',
        absolutePath: absPath,
        existsOnDisk: false,
        integrityVerified: false
      };
    }

    const content = fs.readFileSync(absPath, 'utf8');
    const actualHash = sha256Hex(Buffer.from(content, 'utf8'));
    return {
      ...record,
      content,
      absolutePath: absPath,
      existsOnDisk: true,
      integrityVerified: actualHash === record.sha256
    };
  }

  public retrieveProject(projectId: string): RetrievedRepoProject {
    const manifest = this.loadManifest(projectId);
    if (!manifest) {
      throw new Error(`Project "${projectId}" not found in HI Higher Repository.`);
    }
    const filesDir = this.getProjectFilesDir(manifest.projectId);
    const files: RetrievedRepoFile[] = [];
    const missingFiles: string[] = [];
    const corruptedFiles: string[] = [];

    for (const record of manifest.files) {
      const absPath = resolveSafeInside(filesDir, record.path);
      if (!fs.existsSync(absPath)) {
        missingFiles.push(record.path);
        files.push({
          ...record,
          content: '',
          absolutePath: absPath,
          existsOnDisk: false,
          integrityVerified: false
        });
        continue;
      }
      const content = fs.readFileSync(absPath, 'utf8');
      const actualHash = sha256Hex(Buffer.from(content, 'utf8'));
      const verified = actualHash === record.sha256;
      if (!verified) corruptedFiles.push(record.path);
      files.push({
        ...record,
        content,
        absolutePath: absPath,
        existsOnDisk: true,
        integrityVerified: verified
      });
    }

    return {
      manifest,
      files,
      missingFiles,
      corruptedFiles,
      directoryTree: manifest.files.map((f) => f.path),
      totalFilesRegistered: manifest.files.length,
      totalFilesOnDisk: files.filter((f) => f.existsOnDisk).length,
      allVerified: missingFiles.length === 0 && corruptedFiles.length === 0
    };
  }

  public retrieveDirectoryRecursive(projectId: string, subDir = ''): {
    projectId: string;
    subDirectory: string;
    tree: DirectoryTreeNode[];
    files: RetrievedRepoFile[];
  } {
    const fullProject = this.retrieveProject(projectId);
    const cleanSub = subDir
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\.?\//, '')
      .replace(/\/+$/, '');

    if (cleanSub.includes('..')) {
      throw new Error('Directory traversal rejected in recursive retrieval.');
    }

    const matchingFiles = cleanSub
      ? fullProject.files.filter(
          (f) => f.path === cleanSub || f.path.startsWith(`${cleanSub}/`)
        )
      : fullProject.files;

    const rootNodes: DirectoryTreeNode[] = [];
    const dirCache = new Map<string, DirectoryTreeNode>();

    for (const file of matchingFiles) {
      const parts = file.path.split('/');
      let currentLevel = rootNodes;
      let acc = '';
      for (let i = 0; i < parts.length; i++) {
        const segment = parts[i];
        acc = acc ? `${acc}/${segment}` : segment;
        const isLeaf = i === parts.length - 1;
        if (isLeaf) {
          currentLevel.push({
            name: segment,
            path: file.path,
            type: 'file',
            sizeBytes: file.sizeBytes,
            sha256: file.sha256
          });
        } else {
          let dirNode = dirCache.get(acc);
          if (!dirNode) {
            dirNode = {
              name: segment,
              path: acc,
              type: 'directory',
              children: []
            };
            dirCache.set(acc, dirNode);
            currentLevel.push(dirNode);
          }
          currentLevel = dirNode.children!;
        }
      }
    }

    return {
      projectId: fullProject.manifest.projectId,
      subDirectory: cleanSub || '/',
      tree: rootNodes,
      files: matchingFiles
    };
  }

  public getFileCount(projectId: string): {
    projectId: string;
    registeredCount: number;
    onDiskCount: number;
    missingCount: number;
    latestVersion: number;
  } {
    const project = this.retrieveProject(projectId);
    return {
      projectId: project.manifest.projectId,
      registeredCount: project.totalFilesRegistered,
      onDiskCount: project.totalFilesOnDisk,
      missingCount: project.missingFiles.length,
      latestVersion: project.manifest.latestVersion
    };
  }

  public detectMissingFiles(projectId: string): {
    projectId: string;
    healthy: boolean;
    missingFiles: string[];
    corruptedFiles: string[];
    unregisteredDiskFiles: string[];
  } {
    const project = this.retrieveProject(projectId);
    const filesDir = this.getProjectFilesDir(project.manifest.projectId);
    const registeredSet = new Set(project.manifest.files.map((f) => f.path));
    const unregisteredDiskFiles: string[] = [];

    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else {
          const rel = path.relative(filesDir, full).replace(/\\/g, '/');
          if (!registeredSet.has(rel)) unregisteredDiskFiles.push(rel);
        }
      }
    };
    walk(filesDir);

    return {
      projectId: project.manifest.projectId,
      healthy:
        project.missingFiles.length === 0 &&
        project.corruptedFiles.length === 0,
      missingFiles: project.missingFiles,
      corruptedFiles: project.corruptedFiles,
      unregisteredDiskFiles
    };
  }

  /**
   * Conceptual Python-like interface: print(actual_source_code)
   * Returns exact stored contents verbatim from HI Higher Repository on disk
   * without invoking any AI model to regenerate or summarize.
   */
  public printActualSourceCode(projectId: string, filePath?: string): {
    projectId: string;
    projectName: string;
    version: number;
    fileCount: number;
    missingFiles: string[];
    corruptedFiles: string[];
    printedOutput: string;
    files: Array<{
      path: string;
      sizeBytes: number;
      sha256: string;
      integrityVerified: boolean;
      content: string;
    }>;
  } {
    if (filePath) {
      const f = this.retrieveFile(projectId, filePath);
      const manifest = this.loadManifest(projectId)!;
      const printed = [
        `# HI HIGHER REPOSITORY — print(actual_source_code)`,
        `# Project: ${manifest.name} (${manifest.projectId}) v${manifest.latestVersion}`,
        `=== FILE: ${f.path} | bytes=${f.sizeBytes} | sha256=${f.sha256} | verified=${f.integrityVerified} ===`,
        f.content
      ].join('\n');
      return {
        projectId: manifest.projectId,
        projectName: manifest.name,
        version: manifest.latestVersion,
        fileCount: 1,
        missingFiles: f.existsOnDisk ? [] : [f.path],
        corruptedFiles: f.existsOnDisk && !f.integrityVerified ? [f.path] : [],
        printedOutput: printed,
        files: [
          {
            path: f.path,
            sizeBytes: f.sizeBytes,
            sha256: f.sha256,
            integrityVerified: f.integrityVerified,
            content: f.content
          }
        ]
      };
    }

    const full = this.retrieveProject(projectId);
    const sections = full.files.map((f) =>
      [
        `=== FILE: ${f.path} | bytes=${f.sizeBytes} | sha256=${f.sha256} | verified=${f.integrityVerified} ===`,
        f.content
      ].join('\n')
    );
    const printed = [
      `# HI HIGHER REPOSITORY — print(actual_source_code)`,
      `# Project: ${full.manifest.name} (${full.manifest.projectId}) v${full.manifest.latestVersion} | Files: ${full.totalFilesOnDisk}/${full.totalFilesRegistered}`,
      '',
      ...sections
    ].join('\n\n');

    return {
      projectId: full.manifest.projectId,
      projectName: full.manifest.name,
      version: full.manifest.latestVersion,
      fileCount: full.files.length,
      missingFiles: full.missingFiles,
      corruptedFiles: full.corruptedFiles,
      printedOutput: printed,
      files: full.files.map((f) => ({
        path: f.path,
        sizeBytes: f.sizeBytes,
        sha256: f.sha256,
        integrityVerified: f.integrityVerified,
        content: f.content
      }))
    };
  }
}

export const hiHigherRepository = new HIHigherRepositoryStore();

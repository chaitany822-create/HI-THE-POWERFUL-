/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Universal Knowledge Vault — Persistent Disk Storage, Chunked Search Index & Vector Retrieval
 * Stores raw originals, extracted full plain text, structured JSON, verified metadata, and chunked SEARCH_INDEX
 * cleanly under HI/KNOWLEDGE_VAULT/<SUBJECT>/ plus vault-wide TF-IDF full-text & vector search index.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import {
  ExtractedDocument,
  LocalVaultSearchHit,
  VAULT_SUBJECT_DIRECTORIES,
  VaultDocumentFormat,
  VaultKnowledgeGraph,
  VaultManifest,
  VaultResourceCategory,
  VaultResourceEntry,
  VaultSearchChunk,
  VaultSubjectDirectory
} from './vaultTypes';
import { globalOfflineMode, OfflineModeState } from '../../ecosystem/offlineModeManager';

export const VAULT_ROOT = path.resolve(process.cwd(), 'HI', 'KNOWLEDGE_VAULT');
export const VAULT_CANONICAL_LAYERS = [
  'ORIGINAL',
  'EXTRACTED',
  'STRUCTURED',
  'EMBEDDINGS',
  'KNOWLEDGE_GRAPH',
  'SOURCE_REGISTRY',
  'INDEX',
  'BACKUPS',
  'REPORTS'
] as const;

export const VAULT_MAX_STORAGE_QUOTA_BYTES = 4 * 1024 * 1024 * 1024; // 4 GiB soft quota inside host workspace
export const MANIFEST_PATH = path.join(VAULT_ROOT, 'manifest.json');
export const KNOWLEDGE_GRAPH_PATH = path.join(VAULT_ROOT, 'knowledge_graph.json');
export const ACQUISITION_REPORT_PATH = path.join(VAULT_ROOT, 'acquisition_report.json');
export const COVERAGE_REGISTRY_PATH = path.join(VAULT_ROOT, 'coverage_registry.json');
export const LOCAL_SEARCH_INDEX_PATH = path.join(VAULT_ROOT, 'local_search_index.json');
export const EMBEDDINGS_VECTORS_PATH = path.join(VAULT_ROOT, 'EMBEDDINGS', 'chunk_vectors.json');

export interface PreDownloadCheckResult {
  permittedToDownload: boolean;
  trainingPermitted: boolean;
  freeDiskGB: number;
  freeRamGB: number;
  currentVaultBytes: number;
  estimatedTotalBytes: number;
  quotaBytes: number;
  warnings: string[];
  reason?: string;
}

const KNOWN_OPEN_LICENCE_PATTERNS = [
  /\bcc[\s-]*by\b(?!.*nc)(?!.*nd)/i,
  /\bcc0\b/i,
  /\bpublic\s*domain\b/i,
  /\bmit\b/i,
  /\bapache[\s-]*2/i,
  /\bbsd\b/i,
  /\bpsf\b/i,
  /\bgpl\b/i
];

export function evaluateLicenceForTraining(licence?: string, explicitFlag?: boolean): {
  trainingPermitted: boolean;
  note: string;
} {
  const clean = (licence || '').trim();
  if (!clean || /unknown|unspecified|all rights reserved|proprietary|copyright ncert|no commercial/i.test(clean)) {
    return {
      trainingPermitted: false,
      note: 'Unknown or restrictive licence defaults strictly to trainingPermitted=false.'
    };
  }
  if (/cc[\s-]*by[\s-]*nc|non[\s-]*commercial|nd\b/i.test(clean)) {
    return {
      trainingPermitted: false,
      note: 'Non-Commercial/No-Derivs licence excludes neural weight training (Path A citation reference only).'
    };
  }
  if (explicitFlag === false) {
    return {
      trainingPermitted: false,
      note: 'Explicitly marked trainingPermitted=false by source policy.'
    };
  }
  const recognizedOpen = KNOWN_OPEN_LICENCE_PATTERNS.some((re) => re.test(clean));
  if (!recognizedOpen) {
    return {
      trainingPermitted: false,
      note: `Unrecognized licence "${clean}" defaults to trainingPermitted=false per HI-UDA compliance.`
    };
  }
  return {
    trainingPermitted: true,
    note: `Verified open licence (${clean}).`
  };
}

export function checkPreDownloadResources(options: {
  estimatedBytes?: number;
  currentVaultBytes?: number;
  licence?: string;
  explicitTrainingPermitted?: boolean;
}): PreDownloadCheckResult {
  const warnings: string[] = [];
  let freeDiskBytes = 0;
  try {
    const stats = fs.statfsSync(VAULT_ROOT);
    freeDiskBytes = Number(stats.bavail) * Number(stats.bsize);
  } catch {
    freeDiskBytes = 10 * 1024 * 1024 * 1024;
  }
  const freeRamBytes = os.freemem();
  const est = Math.max(4096, Number(options.estimatedBytes || 256 * 1024));
  const currentVault = Math.max(0, Number(options.currentVaultBytes || 0));
  const projected = currentVault + est;

  const licenceDecision = evaluateLicenceForTraining(options.licence, options.explicitTrainingPermitted);
  if (!licenceDecision.trainingPermitted) {
    warnings.push(licenceDecision.note);
  }

  let permittedToDownload = true;
  let reason: string | undefined;

  if (freeDiskBytes < Math.max(128 * 1024 * 1024, est * 2)) {
    permittedToDownload = false;
    reason = 'Insufficient free disk space to safely write and verify download.';
  } else if (projected > VAULT_MAX_STORAGE_QUOTA_BYTES) {
    permittedToDownload = false;
    reason = `Projected Vault storage (${(projected / (1024 * 1024)).toFixed(1)} MB) exceeds configured storage quota.`;
  } else if (freeRamBytes < 96 * 1024 * 1024) {
    permittedToDownload = false;
    reason = 'Low free RAM (< 96 MB); deferring download to avoid host OOM.';
  }

  return {
    permittedToDownload,
    trainingPermitted: licenceDecision.trainingPermitted,
    freeDiskGB: Number((freeDiskBytes / (1024 ** 3)).toFixed(2)),
    freeRamGB: Number((freeRamBytes / (1024 ** 3)).toFixed(2)),
    currentVaultBytes: currentVault,
    estimatedTotalBytes: projected,
    quotaBytes: VAULT_MAX_STORAGE_QUOTA_BYTES,
    warnings,
    reason
  };
}

export function resolveSubjectDirectory(
  subjectHint: string,
  title: string,
  category: VaultResourceCategory,
  explicit?: VaultSubjectDirectory
): VaultSubjectDirectory {
  if (explicit && VAULT_SUBJECT_DIRECTORIES.includes(explicit)) return explicit;
  const hay = `${subjectHint || ''} ${title || ''}`.toLowerCase();
  if (/quantum|qubit|cirq|pennylane|qiskit|cuda-quantum/.test(hay)) return 'QUANTUM_COMPUTING';
  if (/artificial intelligence|machine learning|deep learning|neural network|transformer|huggingface|llm|reinforcement learning|scikit-learn|pytorch|keras|jax/.test(hay)) return 'ARTIFICIAL_INTELLIGENCE';
  if (/open source librar|sympy|numpy|pandas|scipy|onnx|open-source library/.test(hay)) return 'OPEN_SOURCE_LIBRARIES';
  if (/government data|world bank|data\.gov|census|public indicator|intergovernmental/.test(hay)) return 'GOVERNMENT_DATA';
  if (/political science|democracy|constitution|governance|parliament|geopolitics|public policy|international relations/.test(hay)) return 'POLITICAL_SCIENCE';
  if (/arts and culture|art history|architecture|painting|music theory|heritage|sculpture|museum/.test(hay)) return 'ARTS_AND_CULTURE';
  if (/calculus|algebra|geometry|theorem|number theory|mathematics|statistics|probability|bayesian/.test(hay)) return 'MATHEMATICS';
  if (/astronomy|astrophysics|galaxy|jwst|planet|exoplanet|cosmos|nasa/.test(hay)) return 'ASTRONOMY';
  if (/physics|thermodynamics|relativity|electromagnetism|mechanics|optics/.test(hay)) return 'PHYSICS';
  if (/chemistry|molecule|periodic table|organic|catalysis|electrochem/.test(hay)) return 'CHEMISTRY';
  if (/medicine|clinical|disease|pharmacology|vaccine|who|health|anatomy/.test(hay)) return 'MEDICINE';
  if (/photosynthesis|biology|genetics|dna|evolution|cell|ecology|botany/.test(hay)) return 'BIOLOGY';
  if (/climate|environment|carbon|renewable|ecosystem|biodiversity|conservation/.test(hay)) return 'ENVIRONMENT';
  if (/agriculture|crop|soil|irrigation|agronomy|fao/.test(hay)) return 'AGRICULTURE';
  if (/engineering|robotics|structural|aerospace|circuit|control engineering/.test(hay)) return 'ENGINEERING';
  if (/computer science|algorithm|data structure|python|rust|javascript|programming|compiler|operating system|git|linux|cryptography|cybersecurity/.test(hay)) return 'COMPUTER_SCIENCE';
  if (/technology|semiconductor|telecommunications|internet protocol|hardware|5g|renewable tech/.test(hay)) return 'TECHNOLOGY';
  if (/economics|macroeconomics|microeconomics|gdp|trade|monetary|finance|inflation/.test(hay)) return 'ECONOMICS';
  if (/law|jurisprudence|legal|human rights|statute|treaty/.test(hay)) return 'LAW';
  if (/psychology|cognitive|memory|perception|behavior|neuroscience/.test(hay)) return 'PSYCHOLOGY';
  if (/philosophy|epistemology|ethics|metaphysics|logic|plato|aristotle/.test(hay)) return 'PHILOSOPHY';
  if (/history|civilization|ancient|empire|revolution|archaeology/.test(hay)) return 'HISTORY';
  if (/geography|topography|plate tectonics|continent|cartography|monsoon/.test(hay)) return 'GEOGRAPHY';
  if (/linguistics|syntax|phonetics|grammar|language|sanskrit|hindi|wiktionary|lexicon/.test(hay)) return 'LANGUAGES';
  if (/literature|poetry|novel|shakespeare|gutenberg|epic|drama|wikisource|origin of species/.test(hay)) return 'LITERATURE';
  if (/science|scientific method|empiricism|peer review|laboratory/.test(hay)) return 'SCIENCE';
  if (category === 'ai_ml_quantum') return 'ARTIFICIAL_INTELLIGENCE';
  if (category === 'programming_tech') return 'COMPUTER_SCIENCE';
  if (category === 'scientific_research') return 'SCIENCE';
  if (category === 'gov_intl_data') return 'GOVERNMENT_DATA';
  return 'OTHER_KNOWLEDGE';
}

function detectHostOcrSupport(): { available: boolean; note: string } {
  try {
    const tesseractPath = execSync('which tesseract 2>/dev/null || true', { encoding: 'utf8' }).trim();
    if (tesseractPath) {
      return {
        available: true,
        note: `Tesseract OCR detected at ${tesseractPath}.`
      };
    }
  } catch {}
  return {
    available: false,
    note: 'Tesseract/OCR binary not installed on host; born-digital PDF/EPUB/HTML/XML/TXT/DOCX extraction is active, and image-only scanned PDFs are marked needs_ocr.'
  };
}

export function slugifySafe(input: string, maxLen = 68): string {
  const clean = (input || 'document')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (clean || 'document').slice(0, maxLen);
}

export function computeSha256(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

const INDEX_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'where',
  'which', 'while', 'about', 'under', 'over', 'after', 'before', 'between',
  'are', 'was', 'were', 'been', 'being', 'have', 'has', 'had', 'not', 'but',
  'can', 'may', 'will', 'all', 'any', 'more', 'most', 'some', 'such', 'than',
  'its', 'also', 'they', 'their', 'them', 'these', 'those', 'how', 'what', 'why'
]);

function tokenizeForSearch(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !INDEX_STOP_WORDS.has(w));
}

function buildDocumentChunks(
  doc: ExtractedDocument,
  subjectDir: VaultSubjectDirectory,
  extractedTextPathRel: string
): VaultSearchChunk[] {
  const words = (doc.fullText || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const chunkSize = 260;
  const overlap = 40;
  const step = Math.max(120, chunkSize - overlap);
  const rawChunks: string[] = [];

  for (let start = 0; start < words.length; start += step) {
    const slice = words.slice(start, start + chunkSize).join(' ').trim();
    if (slice.length > 0) {
      rawChunks.push(slice);
    }
    if (start + chunkSize >= words.length) break;
    if (rawChunks.length >= 80) break; // cap extremely long raw books cleanly while retaining coverage
  }

  return rawChunks.map((chunkText, idx) => ({
    chunkId: `${doc.docId}_c${idx}`,
    docId: doc.docId,
    chunkIndex: idx,
    totalChunks: rawChunks.length,
    title: doc.title,
    subjectDir,
    subject: doc.subject,
    sourceId: doc.sourceId,
    sourceName: doc.sourceName,
    author: doc.author,
    publicationDate: doc.publicationDate,
    licence: doc.licence,
    url: doc.url,
    extractedTextPath: extractedTextPathRel,
    headingHint: doc.headings[idx] || doc.headings[0] || doc.title,
    wordCount: chunkText.split(/\s+/).filter(Boolean).length,
    text: chunkText
  }));
}

interface PersistedChunkEntry {
  chunk: VaultSearchChunk;
  tf: Record<string, number>;
  norm: number;
}

interface LocalSearchIndexFile {
  updatedAt: string;
  totalChunks: number;
  totalDocuments: number;
  df: Record<string, number>;
  avgChunkWords: number;
  chunks: PersistedChunkEntry[];
}

function createEmptyManifest(): VaultManifest {
  const ocr = detectHostOcrSupport();
  return {
    version: '1.2.0',
    vaultRoot: VAULT_ROOT,
    updatedAt: new Date().toISOString(),
    ocrAvailable: ocr.available,
    ocrNote: ocr.note,
    resources: {},
    documents: {},
    sha256Index: {},
    blockedOrFailedUrls: [],
    storageStats: {
      totalDocuments: 0,
      totalCatalogItems: 0,
      trainingPermittedDocs: 0,
      restrictedMetadataOnlyDocs: 0,
      totalWordsExtracted: 0,
      totalBytesRawAndExtracted: 0,
      totalMB: 0,
      byCategory: {},
      bySubjectDirectory: {}
    }
  };
}

export class VaultStorageManager {
  private manifest: VaultManifest;
  private localIndexCache: LocalSearchIndexFile | null = null;

  constructor() {
    fs.mkdirSync(VAULT_ROOT, { recursive: true });
    fs.mkdirSync(path.join(VAULT_ROOT, 'raw'), { recursive: true });
    fs.mkdirSync(path.join(VAULT_ROOT, 'extracted'), { recursive: true });
    for (const layer of VAULT_CANONICAL_LAYERS) {
      fs.mkdirSync(path.join(VAULT_ROOT, layer), { recursive: true });
    }
    const systemDir = path.resolve(process.cwd(), 'HI', 'SYSTEM');
    const offlineStatePath = path.join(systemDir, 'offline_mode.json');
    globalOfflineMode.bindPersistenceAdapter({
      load: (): OfflineModeState | null => {
        try {
          if (fs.existsSync(offlineStatePath)) {
            const loaded = JSON.parse(fs.readFileSync(offlineStatePath, 'utf8')) as OfflineModeState;
            const reason = String(loaded?.reason || '');
            const isManualOperatorIsolation = reason.startsWith('Operator activated');
            if (loaded?.mode === 'OFFLINE_INTELLIGENCE' && !isManualOperatorIsolation) {
              return {
                mode: 'ONLINE_ACQUISITION',
                updatedAt: new Date().toISOString(),
                reason: 'Auto-restored ONLINE_ACQUISITION on unified HI startup',
                blockedAttemptCount: Number(loaded.blockedAttemptCount || 0),
                recentBlockedAttempts: Array.isArray(loaded.recentBlockedAttempts)
                  ? loaded.recentBlockedAttempts
                  : []
              };
            }
            return loaded;
          }
        } catch {}
        return null;
      },
      save: (st: OfflineModeState) => {
        try {
          fs.mkdirSync(systemDir, { recursive: true });
          const tmp = `${offlineStatePath}.tmp`;
          fs.writeFileSync(tmp, JSON.stringify(st, null, 2), 'utf8');
          fs.renameSync(tmp, offlineStatePath);
        } catch {}
      }
    });
    if (
      globalOfflineMode.getMode() === 'ONLINE_ACQUISITION' &&
      fs.existsSync(offlineStatePath)
    ) {
      try {
        const disk = JSON.parse(fs.readFileSync(offlineStatePath, 'utf8')) as OfflineModeState;
        if (disk?.mode !== 'ONLINE_ACQUISITION') {
          globalOfflineMode.setMode('ONLINE_ACQUISITION', 'Unified HI online startup sync');
        }
      } catch {}
    }
    this.manifest = this.loadManifestFromDisk();
    this.localIndexCache = this.loadLocalSearchIndexFromDisk();
  }

  private loadManifestFromDisk(): VaultManifest {
    try {
      if (fs.existsSync(MANIFEST_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as VaultManifest;
        const ocr = detectHostOcrSupport();
        parsed.ocrAvailable = ocr.available;
        parsed.ocrNote = ocr.note;
        if (!parsed.resources) parsed.resources = {};
        if (!parsed.documents) parsed.documents = {};
        if (!parsed.sha256Index) parsed.sha256Index = {};
        if (!parsed.blockedOrFailedUrls) parsed.blockedOrFailedUrls = [];
        return parsed;
      }
    } catch {}
    return createEmptyManifest();
  }

  private loadLocalSearchIndexFromDisk(): LocalSearchIndexFile | null {
    try {
      if (fs.existsSync(LOCAL_SEARCH_INDEX_PATH)) {
        return JSON.parse(fs.readFileSync(LOCAL_SEARCH_INDEX_PATH, 'utf8')) as LocalSearchIndexFile;
      }
    } catch {}
    return null;
  }

  public getManifest(): VaultManifest {
    return this.manifest;
  }

  public getResource(sourceId: string): VaultResourceEntry | undefined {
    return this.manifest.resources[sourceId];
  }

  public upsertResource(entry: VaultResourceEntry): void {
    this.manifest.resources[entry.id] = entry;
  }

  public hasSha256(sha256: string): string | undefined {
    return this.manifest.sha256Index[sha256];
  }

  public recordBlockedOrFailed(entry: {
    url: string;
    sourceId: string;
    reason: string;
    httpStatus?: number;
  }): void {
    const exists = this.manifest.blockedOrFailedUrls.some(
      (x) => x.url === entry.url && x.reason === entry.reason
    );
    if (!exists) {
      this.manifest.blockedOrFailedUrls.push({
        ...entry,
        timestamp: new Date().toISOString()
      });
      if (this.manifest.blockedOrFailedUrls.length > 500) {
        this.manifest.blockedOrFailedUrls = this.manifest.blockedOrFailedUrls.slice(-500);
      }
    }
  }

  public saveRawAsset(
    category: VaultResourceCategory,
    sourceId: string,
    docId: string,
    title: string,
    format: VaultDocumentFormat,
    rawBytes: Buffer | string
  ): { relativePath: string; absolutePath: string; byteSize: number; sha256: string } {
    const dir = path.join(VAULT_ROOT, 'raw', category, sourceId);
    fs.mkdirSync(dir, { recursive: true });
    const ext = format === 'md' ? 'md' : format;
    const filename = `${slugifySafe(title, 48)}_${slugifySafe(docId, 20)}.${ext}`;
    const absPath = path.join(dir, filename);
    const buf = typeof rawBytes === 'string' ? Buffer.from(rawBytes, 'utf8') : rawBytes;
    const tmpPath = `${absPath}.tmp`;
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, absPath);
    return {
      relativePath: path.relative(process.cwd(), absPath),
      absolutePath: absPath,
      byteSize: buf.byteLength,
      sha256: computeSha256(buf)
    };
  }

  public saveExtractedDocument(doc: ExtractedDocument): ExtractedDocument {
    const extDir = path.join(VAULT_ROOT, 'extracted', doc.category, doc.sourceId);
    fs.mkdirSync(extDir, { recursive: true });

    const mdFile = `${slugifySafe(doc.title, 48)}_${slugifySafe(doc.docId, 20)}.md`;
    const mdAbs = path.join(extDir, mdFile);
    const jsonlAbs = path.join(extDir, 'documents.jsonl');

    const mdContent = [
      `# ${doc.title}`,
      '',
      `- **Document ID:** ${doc.docId}`,
      `- **Source:** ${doc.sourceName} (${doc.sourceId})`,
      `- **Category:** ${doc.category} | **Subject:** ${doc.subject}${doc.level ? ` | **Level:** ${doc.level}` : ''}`,
      `- **Language:** ${doc.language}${doc.edition ? ` | **Edition:** ${doc.edition}` : ''}${doc.publicationDate ? ` | **Published:** ${doc.publicationDate}` : ''}`,
      `- **Author / Attribution:** ${doc.author || doc.sourceName}`,
      `- **Licence:** ${doc.licence} | **Training Permitted:** ${doc.trainingPermitted ? 'YES' : 'NO (Reference / Metadata Only)'}`,
      `- **Completeness:** ${doc.completeness} | **Words:** ${doc.wordCount} | **SHA-256:** \`${doc.sha256}\``,
      `- **Canonical URL:** ${doc.url}`,
      '',
      ...(doc.headings.length > 0 ? ['## Structure & Headings', ...doc.headings.slice(0, 30).map((h) => `- ${h}`), ''] : []),
      ...(doc.definitions.length > 0 ? ['## Extracted Definitions', ...doc.definitions.slice(0, 20).map((d) => `- ${d}`), ''] : []),
      ...(doc.equations.length > 0 ? ['## Equations & Formulas', ...doc.equations.slice(0, 25).map((eq) => `- \`${eq}\``), ''] : []),
      ...(doc.tables.length > 0 ? ['## Extracted Tables', ...doc.tables.slice(0, 8).map((t) => `${t}\n`), ''] : []),
      ...(doc.codeBlocks.length > 0
        ? [
            '## Extracted Code Blocks',
            ...doc.codeBlocks.slice(0, 12).map((c) => `\`\`\`${c.language || ''}\n${c.code}\n\`\`\``),
            ''
          ]
        : []),
      '## Extracted Text',
      doc.fullText,
      '',
      ...(doc.references.length > 0 ? ['## References & Citations', ...doc.references.slice(0, 20).map((r) => `- ${r}`), ''] : [])
    ].join('\n');

    const mdTmp = `${mdAbs}.tmp`;
    fs.writeFileSync(mdTmp, mdContent, 'utf8');
    fs.renameSync(mdTmp, mdAbs);

    // Subject directory tree with ALL 5 required folders:
    // ORIGINAL_DOCUMENTS/, EXTRACTED_TEXT/, STRUCTURED_KNOWLEDGE/, SOURCE_METADATA/, SEARCH_INDEX/
    const subjectDir = resolveSubjectDirectory(doc.subject, doc.title, doc.category, doc.subjectDir);
    const subjBase = path.join(VAULT_ROOT, subjectDir);
    const origDir = path.join(subjBase, 'ORIGINAL_DOCUMENTS');
    const txtDir = path.join(subjBase, 'EXTRACTED_TEXT');
    const structDir = path.join(subjBase, 'STRUCTURED_KNOWLEDGE');
    const metaDir = path.join(subjBase, 'SOURCE_METADATA');
    const indexDir = path.join(subjBase, 'SEARCH_INDEX');

    fs.mkdirSync(origDir, { recursive: true });
    fs.mkdirSync(txtDir, { recursive: true });
    fs.mkdirSync(structDir, { recursive: true });
    fs.mkdirSync(metaDir, { recursive: true });
    fs.mkdirSync(indexDir, { recursive: true });

    const baseSlug = `${slugifySafe(doc.title, 44)}_${slugifySafe(doc.docId, 20)}`;

    let subjOriginalAbs = '';
    if (doc.rawFilePath) {
      const srcRawAbs = path.resolve(process.cwd(), doc.rawFilePath);
      if (fs.existsSync(srcRawAbs)) {
        const ext = path.extname(srcRawAbs) || `.${doc.format}`;
        subjOriginalAbs = path.join(origDir, `${baseSlug}${ext}`);
        fs.copyFileSync(srcRawAbs, subjOriginalAbs);
      }
    }

    const subjTxtAbs = path.join(txtDir, `${baseSlug}.txt`);
    const plainTxtOut = [
      `TITLE: ${doc.title}`,
      `SOURCE: ${doc.sourceName} (${doc.url})`,
      `SUBJECT DIRECTORY: ${subjectDir} | SUBJECT: ${doc.subject}`,
      `AUTHOR: ${doc.author || doc.sourceName} | PUBLISHED: ${doc.publicationDate || 'N/A'}`,
      `LICENCE: ${doc.licence} | COMPLETENESS: ${doc.completeness} | WORDS: ${doc.wordCount}`,
      '='.repeat(72),
      '',
      doc.fullText
    ].join('\n');
    const txtTmp = `${subjTxtAbs}.tmp`;
    fs.writeFileSync(txtTmp, plainTxtOut, 'utf8');
    fs.renameSync(txtTmp, subjTxtAbs);

    const subjStructAbs = path.join(structDir, `${baseSlug}.json`);
    const structPayload = {
      docId: doc.docId,
      title: doc.title,
      subjectDirectory: subjectDir,
      subject: doc.subject,
      language: doc.language,
      wordCount: doc.wordCount,
      headings: doc.headings,
      definitions: doc.definitions,
      equations: doc.equations,
      tables: doc.tables,
      codeBlocks: doc.codeBlocks,
      examples: doc.examples,
      references: doc.references
    };
    const structTmp = `${subjStructAbs}.tmp`;
    fs.writeFileSync(structTmp, JSON.stringify(structPayload, null, 2), 'utf8');
    fs.renameSync(structTmp, subjStructAbs);

    // Chunked SEARCH_INDEX artifact per document preserving canonical source references
    const subjTxtRel = path.relative(process.cwd(), subjTxtAbs);
    const chunks = buildDocumentChunks(doc, subjectDir, subjTxtRel);
    const subjIndexAbs = path.join(indexDir, `${baseSlug}.chunks.json`);
    const idxTmp = `${subjIndexAbs}.tmp`;
    fs.writeFileSync(
      idxTmp,
      JSON.stringify(
        {
          docId: doc.docId,
          title: doc.title,
          subjectDirectory: subjectDir,
          sourceName: doc.sourceName,
          url: doc.url,
          licence: doc.licence,
          extractedTextPath: subjTxtRel,
          chunkCount: chunks.length,
          chunks
        },
        null,
        2
      ),
      'utf8'
    );
    fs.renameSync(idxTmp, subjIndexAbs);

    // Post-write existence, readability & SHA-256 verification
    const txtExists = fs.existsSync(subjTxtAbs) && fs.statSync(subjTxtAbs).size > 0;
    const origExists = subjOriginalAbs ? fs.existsSync(subjOriginalAbs) && fs.statSync(subjOriginalAbs).size > 0 : false;
    const mdExists = fs.existsSync(mdAbs) && fs.statSync(mdAbs).size > 0;
    const idxExists = fs.existsSync(subjIndexAbs) && fs.statSync(subjIndexAbs).size > 0;

    let checksumValid = Boolean(doc.sha256);
    if (subjOriginalAbs && origExists) {
      const diskSha = computeSha256(fs.readFileSync(subjOriginalAbs));
      checksumValid = diskSha === doc.sha256;
    }

    const extractionSucceeded = txtExists && mdExists && idxExists && doc.wordCount >= 12;
    let verificationStatus: 'VERIFIED' | 'INCOMPLETE' | 'FAILED' = 'VERIFIED';
    if (!txtExists || !mdExists || !checksumValid || doc.wordCount === 0) {
      verificationStatus = 'FAILED';
    } else if (
      doc.completeness === 'abstract_only' ||
      doc.completeness === 'needs_ocr' ||
      doc.completeness === 'partial' ||
      doc.wordCount < 35
    ) {
      verificationStatus = 'INCOMPLETE';
    }

    const subjMetaAbs = path.join(metaDir, `${baseSlug}.meta.json`);
    const metadataPayload = {
      docId: doc.docId,
      sourceId: doc.sourceId,
      sourceName: doc.sourceName,
      sourceUrl: doc.url,
      downloadDate: doc.extractedAt,
      edition: doc.edition || null,
      publicationDate: doc.publicationDate || null,
      author: doc.author || doc.sourceName,
      licence: doc.licence,
      trainingPermitted: doc.trainingPermitted,
      format: doc.format,
      subjectDirectory: subjectDir,
      subject: doc.subject,
      completeness: doc.completeness,
      sha256Checksum: doc.sha256,
      rawByteSize: doc.byteSize,
      wordCount: doc.wordCount,
      chunkCount: chunks.length,
      verificationStatus,
      fileExistsVerified: txtExists && mdExists && idxExists && (!subjOriginalAbs || origExists),
      extractionSucceeded,
      checksumValid,
      verifiedAt: new Date().toISOString()
    };
    const metaTmp = `${subjMetaAbs}.tmp`;
    fs.writeFileSync(metaTmp, JSON.stringify(metadataPayload, null, 2), 'utf8');
    fs.renameSync(metaTmp, subjMetaAbs);

    const updatedDoc: ExtractedDocument = {
      ...doc,
      subjectDir,
      extractedMdPath: path.relative(process.cwd(), mdAbs),
      extractedJsonlPath: path.relative(process.cwd(), jsonlAbs),
      subjectPaths: {
        subjectDir,
        originalPath: subjOriginalAbs ? path.relative(process.cwd(), subjOriginalAbs) : '',
        extractedTextPath: subjTxtRel,
        structuredPath: path.relative(process.cwd(), subjStructAbs),
        metadataPath: path.relative(process.cwd(), subjMetaAbs),
        searchIndexPath: path.relative(process.cwd(), subjIndexAbs)
      },
      verification: {
        verificationStatus,
        fileExists: txtExists && mdExists && idxExists,
        extractionSucceeded,
        checksumValid,
        chunkCount: chunks.length,
        verifiedAt: metadataPayload.verifiedAt
      }
    };

    const jsonlRecords = this.readJsonlFile(jsonlAbs).filter((r) => r.docId !== updatedDoc.docId);
    jsonlRecords.push(updatedDoc);
    const jsonlTmp = `${jsonlAbs}.tmp`;
    fs.writeFileSync(jsonlTmp, jsonlRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
    fs.renameSync(jsonlTmp, jsonlAbs);

    // Sync cleanly into canonical 9-layer VAULT directories (ORIGINAL, EXTRACTED, STRUCTURED)
    const canonOrigDir = path.join(VAULT_ROOT, 'ORIGINAL', subjectDir);
    const canonExtDir = path.join(VAULT_ROOT, 'EXTRACTED', subjectDir);
    const canonStructDir = path.join(VAULT_ROOT, 'STRUCTURED', subjectDir);
    fs.mkdirSync(canonOrigDir, { recursive: true });
    fs.mkdirSync(canonExtDir, { recursive: true });
    fs.mkdirSync(canonStructDir, { recursive: true });
    if (subjOriginalAbs && fs.existsSync(subjOriginalAbs)) {
      fs.copyFileSync(subjOriginalAbs, path.join(canonOrigDir, path.basename(subjOriginalAbs)));
    }
    fs.copyFileSync(subjTxtAbs, path.join(canonExtDir, `${baseSlug}.txt`));
    fs.copyFileSync(subjStructAbs, path.join(canonStructDir, `${baseSlug}.json`));

    const { fullText: _ft, paragraphs: _p, ...metaOnly } = updatedDoc;
    this.manifest.documents[updatedDoc.docId] = metaOnly;
    if (updatedDoc.sha256) {
      this.manifest.sha256Index[updatedDoc.sha256] = updatedDoc.docId;
    }
    this.updateLocalSearchIndexIncremental(chunks);
    this.recomputeStatsAndPersist();
    return updatedDoc;
  }

  private updateLocalSearchIndexIncremental(newChunks: VaultSearchChunk[]): void {
    if (newChunks.length === 0) return;
    const currentChunks: VaultSearchChunk[] = (this.localIndexCache?.chunks || []).map((c) => c.chunk);
    const incomingDocIds = new Set(newChunks.map((c) => c.docId));
    const merged = currentChunks.filter((c) => !incomingDocIds.has(c.docId)).concat(newChunks);
    this.persistBuiltSearchIndex(merged);
  }

  public rebuildLocalSearchIndexFromDisk(): LocalSearchIndexFile {
    const allChunks: VaultSearchChunk[] = [];
    for (const sDir of VAULT_SUBJECT_DIRECTORIES) {
      const idxDir = path.join(VAULT_ROOT, sDir, 'SEARCH_INDEX');
      if (!fs.existsSync(idxDir)) continue;
      for (const fname of fs.readdirSync(idxDir)) {
        if (!fname.endsWith('.chunks.json')) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(path.join(idxDir, fname), 'utf8'));
          if (Array.isArray(parsed?.chunks)) {
            allChunks.push(...parsed.chunks);
          }
        } catch {}
      }
    }
    return this.persistBuiltSearchIndex(allChunks);
  }

  private persistBuiltSearchIndex(allChunks: VaultSearchChunk[]): LocalSearchIndexFile {
    const df: Record<string, number> = {};
    let totalWords = 0;
    const entries: PersistedChunkEntry[] = [];
    const docIds = new Set<string>();

    for (const chunk of allChunks) {
      docIds.add(chunk.docId);
      totalWords += chunk.wordCount || 1;
      const tokens = tokenizeForSearch(`${chunk.title} ${chunk.headingHint || ''} ${chunk.text}`);
      const tfCounts: Record<string, number> = {};
      for (const tok of tokens) {
        tfCounts[tok] = (tfCounts[tok] || 0) + 1;
      }
      const uniqueToks = Object.keys(tfCounts);
      for (const tok of uniqueToks) {
        df[tok] = (df[tok] || 0) + 1;
      }
      const len = Math.max(1, tokens.length);
      let sqSum = 0;
      const tfNorm: Record<string, number> = {};
      for (const [tok, cnt] of Object.entries(tfCounts)) {
        const w = cnt / len;
        tfNorm[tok] = Number(w.toFixed(5));
        sqSum += w * w;
      }
      entries.push({
        chunk,
        tf: tfNorm,
        norm: Number(Math.sqrt(sqSum).toFixed(5)) || 1
      });
    }

    const indexObj: LocalSearchIndexFile = {
      updatedAt: new Date().toISOString(),
      totalChunks: entries.length,
      totalDocuments: docIds.size,
      df,
      avgChunkWords: entries.length > 0 ? Number((totalWords / entries.length).toFixed(1)) : 200,
      chunks: entries
    };
    this.localIndexCache = indexObj;
    const tmp = `${LOCAL_SEARCH_INDEX_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(indexObj), 'utf8');
    fs.renameSync(tmp, LOCAL_SEARCH_INDEX_PATH);

    // Sync into INDEX/ and generate 32-dim deterministic feature projection vectors into EMBEDDINGS/
    try {
      const indexLayerPath = path.join(VAULT_ROOT, 'INDEX', 'local_search_index.json');
      fs.writeFileSync(`${indexLayerPath}.tmp`, JSON.stringify(indexObj), 'utf8');
      fs.renameSync(`${indexLayerPath}.tmp`, indexLayerPath);

      const embVectors = entries.map((e) => {
        const vec = new Array<number>(32).fill(0);
        for (const [tok, w] of Object.entries(e.tf)) {
          let h = 2166136261;
          for (let i = 0; i < tok.length; i++) {
            h ^= tok.charCodeAt(i);
            h = Math.imul(h, 16777619);
          }
          const slot = Math.abs(h) % 32;
          const sign = (h & 1) === 0 ? 1 : -1;
          vec[slot] += sign * w;
        }
        const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
        return {
          chunkId: e.chunk.chunkId,
          docId: e.chunk.docId,
          subjectDir: e.chunk.subjectDir,
          vector32: vec.map((v) => Number((v / norm).toFixed(4)))
        };
      });
      const embPayload = {
        updatedAt: indexObj.updatedAt,
        dimensions: 32,
        method: 'signed_sparse_tfidf_hash_projection_v1',
        totalVectors: embVectors.length,
        vectors: embVectors
      };
      fs.writeFileSync(`${EMBEDDINGS_VECTORS_PATH}.tmp`, JSON.stringify(embPayload), 'utf8');
      fs.renameSync(`${EMBEDDINGS_VECTORS_PATH}.tmp`, EMBEDDINGS_VECTORS_PATH);
    } catch {}

    return indexObj;
  }

  public getLocalSearchStats(): { totalChunks: number; totalDocuments: number; updatedAt: string | null } {
    const idx = this.localIndexCache || this.loadLocalSearchIndexFromDisk();
    if (!idx) return { totalChunks: 0, totalDocuments: 0, updatedAt: null };
    return {
      totalChunks: idx.totalChunks,
      totalDocuments: idx.totalDocuments,
      updatedAt: idx.updatedAt
    };
  }

  /**
   * Executes hybrid offline BM25 full-text + TF-IDF sparse vector cosine similarity search
   * strictly against HI/KNOWLEDGE_VAULT/ persisted disk chunks.
   */
  public searchLocalIndex(
    query: string,
    opts?: { topK?: number; subjectDir?: string }
  ): {
    hits: LocalVaultSearchHit[];
    totalIndexedChunks: number;
    totalIndexedDocs: number;
    missingTerms: string[];
  } {
    let idx = this.localIndexCache || this.loadLocalSearchIndexFromDisk();
    if (!idx || idx.chunks.length === 0) {
      idx = this.rebuildLocalSearchIndexFromDisk();
    }
    const qTokens = tokenizeForSearch(query);
    if (qTokens.length === 0 || idx.chunks.length === 0) {
      return {
        hits: [],
        totalIndexedChunks: idx.totalChunks,
        totalIndexedDocs: idx.totalDocuments,
        missingTerms: qTokens
      };
    }

    const N = idx.chunks.length;
    const qLower = query.toLowerCase().trim();
    const observedQueryTokens = new Set<string>();

    // Build TF-IDF query vector
    const qTf: Record<string, number> = {};
    for (const t of qTokens) qTf[t] = (qTf[t] || 0) + 1;
    const qVec: Record<string, number> = {};
    let qSq = 0;
    for (const [t, count] of Object.entries(qTf)) {
      const dfVal = idx.df[t] || 0;
      if (dfVal > 0) observedQueryTokens.add(t);
      const idf = Math.log(1 + (N - dfVal + 0.5) / (dfVal + 0.5));
      const w = (count / qTokens.length) * idf;
      qVec[t] = w;
      qSq += w * w;
    }
    const qNorm = Math.sqrt(qSq) || 1;

    const uniqueQTerms = Array.from(new Set(qTokens));
    const minMatchedTerms = uniqueQTerms.length <= 1 ? 1 : uniqueQTerms.length === 2 ? 2 : Math.max(2, Math.ceil(uniqueQTerms.length * 0.5));

    const scored: LocalVaultSearchHit[] = [];
    for (const entry of idx.chunks) {
      if (opts?.subjectDir && opts.subjectDir !== 'all' && entry.chunk.subjectDir !== opts.subjectDir) {
        continue;
      }

      let dot = 0;
      let bm25 = 0;
      let dSq = 0;
      let matchedTermsCount = 0;
      const chunkLen = Math.max(1, entry.chunk.wordCount || 200);
      const k1 = 1.4;
      const b = 0.75;

      for (const [t, tfVal] of Object.entries(entry.tf)) {
        const dfVal = idx.df[t] || 1;
        const idf = Math.log(1 + (N - dfVal + 0.5) / (dfVal + 0.5));
        const tfidf = tfVal * idf;
        dSq += tfidf * tfidf;
        if (qVec[t]) {
          matchedTermsCount++;
          dot += qVec[t] * tfidf;
          const rawFreq = tfVal * chunkLen;
          const denom = rawFreq + k1 * (1 - b + b * (chunkLen / Math.max(1, idx.avgChunkWords)));
          bm25 += idf * ((rawFreq * (k1 + 1)) / Math.max(0.1, denom));
        }
      }

      if (bm25 === 0 && dot === 0) continue;

      const dNorm = Math.sqrt(dSq) || 1;
      const cosine = dot / (qNorm * dNorm);
      const titleLower = entry.chunk.title.toLowerCase();
      const titleContainsPhrase = qLower.length >= 3 && titleLower.includes(qLower);
      const titleBoost = titleContainsPhrase ? 1.8 : 0;
      const combined = bm25 * 0.72 + cosine * 6.0 + titleBoost;

      // Filter out unrelated incidental 1-word matches on multi-word queries
      if (!titleContainsPhrase && matchedTermsCount < minMatchedTerms) continue;
      if (!titleContainsPhrase && combined < 1.35) continue;

      scored.push({
        chunkId: entry.chunk.chunkId,
        docId: entry.chunk.docId,
        title: entry.chunk.title,
        subjectDir: entry.chunk.subjectDir,
        sourceName: entry.chunk.sourceName,
        author: entry.chunk.author,
        publicationDate: entry.chunk.publicationDate,
        licence: entry.chunk.licence,
        url: entry.chunk.url,
        extractedTextPath: entry.chunk.extractedTextPath,
        excerpt: entry.chunk.text.slice(0, 540),
        bm25Score: Number(bm25.toFixed(3)),
        vectorCosineScore: Number(cosine.toFixed(4)),
        combinedScore: Number(combined.toFixed(3))
      });
    }

    scored.sort((a, b) => b.combinedScore - a.combinedScore);
    const missingTerms = qTokens.filter((t) => !observedQueryTokens.has(t));
    return {
      hits: scored.slice(0, opts?.topK ?? 10),
      totalIndexedChunks: idx.totalChunks,
      totalIndexedDocs: idx.totalDocuments,
      missingTerms: Array.from(new Set(missingTerms))
    };
  }

  private readJsonlFile(filePath: string): ExtractedDocument[] {
    if (!fs.existsSync(filePath)) return [];
    const lines = fs.readFileSync(filePath, 'utf8').split('\n').filter((l) => l.trim().length > 0);
    const out: ExtractedDocument[] = [];
    for (const line of lines) {
      try {
        out.push(JSON.parse(line));
      } catch {}
    }
    return out;
  }

  public readAllExtractedDocuments(filter?: {
    category?: string;
    sourceId?: string;
    trainingPermittedOnly?: boolean;
  }): ExtractedDocument[] {
    const extRoot = path.join(VAULT_ROOT, 'extracted');
    if (!fs.existsSync(extRoot)) return [];
    const docs: ExtractedDocument[] = [];

    const categories = fs.readdirSync(extRoot);
    for (const cat of categories) {
      if (filter?.category && filter.category !== 'all' && cat !== filter.category) continue;
      const catDir = path.join(extRoot, cat);
      if (!fs.statSync(catDir).isDirectory()) continue;
      for (const src of fs.readdirSync(catDir)) {
        if (filter?.sourceId && src !== filter.sourceId) continue;
        const jsonl = path.join(catDir, src, 'documents.jsonl');
        if (!fs.existsSync(jsonl)) continue;
        for (const doc of this.readJsonlFile(jsonl)) {
          if (filter?.trainingPermittedOnly && !doc.trainingPermitted) continue;
          docs.push(doc);
        }
      }
    }
    return docs;
  }

  public readDocumentById(docId: string): ExtractedDocument | null {
    const meta = this.manifest.documents[docId];
    if (!meta) return null;
    const absJsonl = path.resolve(process.cwd(), meta.extractedJsonlPath);
    const list = this.readJsonlFile(absJsonl);
    return list.find((d) => d.docId === docId) || null;
  }

  public saveKnowledgeGraph(graph: VaultKnowledgeGraph): void {
    const json = JSON.stringify(graph, null, 2);
    const tmp = `${KNOWLEDGE_GRAPH_PATH}.tmp`;
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, KNOWLEDGE_GRAPH_PATH);

    try {
      const layerGraph = path.join(VAULT_ROOT, 'KNOWLEDGE_GRAPH', 'knowledge_graph.json');
      fs.writeFileSync(`${layerGraph}.tmp`, json, 'utf8');
      fs.renameSync(`${layerGraph}.tmp`, layerGraph);
    } catch {}
  }

  public loadKnowledgeGraph(): VaultKnowledgeGraph | null {
    try {
      if (fs.existsSync(KNOWLEDGE_GRAPH_PATH)) {
        return JSON.parse(fs.readFileSync(KNOWLEDGE_GRAPH_PATH, 'utf8')) as VaultKnowledgeGraph;
      }
    } catch {}
    return null;
  }

  public recomputeStatsAndPersist(): void {
    const docs = Object.values(this.manifest.documents);
    const resources = Object.values(this.manifest.resources);
    const byCategory: Record<string, { docs: number; words: number; bytes: number }> = {};
    const bySubjectDirectory: Record<string, { docs: number; verified: number; incomplete: number; words: number; bytes: number }> = {};

    let totalWords = 0;
    let totalBytes = 0;
    let trainingPermittedDocs = 0;
    let restrictedMetadataOnlyDocs = 0;

    for (const d of docs) {
      totalWords += d.wordCount || 0;
      const mdSize = fs.existsSync(path.resolve(process.cwd(), d.extractedMdPath))
        ? fs.statSync(path.resolve(process.cwd(), d.extractedMdPath)).size
        : 0;
      const subjTxtSize =
        d.subjectPaths?.extractedTextPath && fs.existsSync(path.resolve(process.cwd(), d.subjectPaths.extractedTextPath))
          ? fs.statSync(path.resolve(process.cwd(), d.subjectPaths.extractedTextPath)).size
          : 0;
      const bytesForDoc = (d.byteSize || 0) + mdSize + subjTxtSize;
      totalBytes += bytesForDoc;

      if (d.trainingPermitted && d.completeness !== 'blocked_by_licence') {
        trainingPermittedDocs++;
      } else {
        restrictedMetadataOnlyDocs++;
      }

      if (!byCategory[d.category]) {
        byCategory[d.category] = { docs: 0, words: 0, bytes: 0 };
      }
      byCategory[d.category].docs++;
      byCategory[d.category].words += d.wordCount || 0;
      byCategory[d.category].bytes += bytesForDoc;

      const sDir =
        d.subjectDir && VAULT_SUBJECT_DIRECTORIES.includes(d.subjectDir)
          ? d.subjectDir
          : resolveSubjectDirectory(d.subject, d.title, d.category);
      if (!bySubjectDirectory[sDir]) {
        bySubjectDirectory[sDir] = { docs: 0, verified: 0, incomplete: 0, words: 0, bytes: 0 };
      }
      bySubjectDirectory[sDir].docs++;
      if (d.verification?.verificationStatus === 'VERIFIED') bySubjectDirectory[sDir].verified++;
      else if (d.verification?.verificationStatus === 'INCOMPLETE') bySubjectDirectory[sDir].incomplete++;
      bySubjectDirectory[sDir].words += d.wordCount || 0;
      bySubjectDirectory[sDir].bytes += bytesForDoc;
    }

    const totalCatalogItems = resources.reduce((sum, r) => sum + (r.discoveredItemsCount || 0), 0);

    this.manifest.updatedAt = new Date().toISOString();
    this.manifest.storageStats = {
      totalDocuments: docs.length,
      totalCatalogItems,
      trainingPermittedDocs,
      restrictedMetadataOnlyDocs,
      totalWordsExtracted: totalWords,
      totalBytesRawAndExtracted: totalBytes,
      totalMB: Number((totalBytes / (1024 * 1024)).toFixed(3)),
      byCategory,
      bySubjectDirectory
    };

    const jsonStr = JSON.stringify(this.manifest, null, 2);
    const tmp = `${MANIFEST_PATH}.tmp`;
    fs.writeFileSync(tmp, jsonStr, 'utf8');
    fs.renameSync(tmp, MANIFEST_PATH);

    // Maintain synchronized snapshots inside SOURCE_REGISTRY/ and BACKUPS/
    try {
      const regPath = path.join(VAULT_ROOT, 'SOURCE_REGISTRY', 'manifest.snapshot.json');
      fs.writeFileSync(`${regPath}.tmp`, jsonStr, 'utf8');
      fs.renameSync(`${regPath}.tmp`, regPath);

      const backupPath = path.join(VAULT_ROOT, 'BACKUPS', 'vault_manifest_backup.json');
      fs.writeFileSync(`${backupPath}.tmp`, jsonStr, 'utf8');
      fs.renameSync(`${backupPath}.tmp`, backupPath);
    } catch {}
  }

  public persistManifest(): void {
    this.recomputeStatsAndPersist();
  }
}

export const globalVaultStorage = new VaultStorageManager();

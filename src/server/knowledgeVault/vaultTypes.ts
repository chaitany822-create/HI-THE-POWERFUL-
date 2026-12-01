/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Universal Knowledge Vault — Core Types & Metadata Contracts
 */

export type VaultResourceCategory =
  | 'ncert_education'
  | 'open_books'
  | 'encyclopedic'
  | 'scientific_research'
  | 'programming_tech'
  | 'ai_ml_quantum'
  | 'gov_intl_data';

export type VaultRetrievalMethod =
  | 'rest_api'
  | 'mediawiki_api'
  | 'sparql'
  | 'oai_pmh'
  | 'catalog_html'
  | 'direct_document'
  | 'robots_restricted';

export type VaultDownloadStatus =
  | 'pending'
  | 'queued'
  | 'downloading'
  | 'completed'
  | 'partial'
  | 'restricted'
  | 'error';

export type VaultProcessingStatus =
  | 'pending'
  | 'extracted'
  | 'graphed'
  | 'trained'
  | 'blocked'
  | 'error';

export type VaultDocumentFormat =
  | 'pdf'
  | 'epub'
  | 'html'
  | 'txt'
  | 'docx'
  | 'xml'
  | 'json'
  | 'jsonl'
  | 'csv'
  | 'md';

export const VAULT_SUBJECT_DIRECTORIES = [
  'SCIENCE',
  'MATHEMATICS',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'MEDICINE',
  'ENGINEERING',
  'COMPUTER_SCIENCE',
  'ARTIFICIAL_INTELLIGENCE',
  'QUANTUM_COMPUTING',
  'HISTORY',
  'GEOGRAPHY',
  'POLITICAL_SCIENCE',
  'ECONOMICS',
  'LAW',
  'PHILOSOPHY',
  'PSYCHOLOGY',
  'LANGUAGES',
  'LITERATURE',
  'AGRICULTURE',
  'ASTRONOMY',
  'ENVIRONMENT',
  'TECHNOLOGY',
  'ARTS_AND_CULTURE',
  'GOVERNMENT_DATA',
  'OPEN_SOURCE_LIBRARIES',
  'OTHER_KNOWLEDGE'
] as const;

export type VaultSubjectDirectory = (typeof VAULT_SUBJECT_DIRECTORIES)[number];

export type VaultCompletenessStatus =
  | 'complete'
  | 'partial'
  | 'abstract_only'
  | 'metadata_only'
  | 'needs_ocr'
  | 'blocked_by_licence';

export interface CatalogItem {
  itemId: string;
  sourceId: string;
  title: string;
  url: string;
  format: VaultDocumentFormat;
  category: VaultResourceCategory;
  subject: string;
  subjectDir?: VaultSubjectDirectory;
  level?: string;
  language: string;
  edition?: string;
  publicationDate?: string;
  licence: string;
  trainingPermitted: boolean;
  author?: string;
  chapters?: string[];
  notes?: string;
}

export interface VaultResourceEntry {
  id: string;
  name: string;
  url: string;
  category: VaultResourceCategory;
  subject: string;
  language: string;
  publicationDate: string;
  edition: string;
  licence: string;
  trainingPermitted: boolean;
  restrictionsNote: string;
  retrievalMethod: VaultRetrievalMethod;
  downloadStatus: VaultDownloadStatus;
  processingStatus: VaultProcessingStatus;
  lastUpdated: string;
  discoveredItemsCount: number;
  acquiredDocsCount: number;
  bytesStored: number;
  lastHttpStatus?: number;
  robotsAllowed?: boolean;
  lastError?: string;
  discoveredCatalog?: CatalogItem[];
}

export interface ExtractedDocument {
  docId: string;
  sourceId: string;
  sourceName: string;
  category: VaultResourceCategory;
  subject: string;
  subjectDir?: VaultSubjectDirectory;
  level?: string;
  language: string;
  edition?: string;
  publicationDate?: string;
  author?: string;
  licence: string;
  trainingPermitted: boolean;
  url: string;
  format: VaultDocumentFormat;
  completeness: VaultCompletenessStatus;
  sha256: string;
  byteSize: number;
  wordCount: number;
  title: string;
  headings: string[];
  paragraphs: string[];
  tables: string[];
  equations: string[];
  codeBlocks: Array<{ language: string; code: string }>;
  definitions: string[];
  examples: string[];
  references: string[];
  fullText: string;
  rawFilePath?: string;
  extractedMdPath: string;
  extractedJsonlPath: string;
  subjectPaths?: {
    subjectDir: VaultSubjectDirectory;
    originalPath: string;
    extractedTextPath: string;
    structuredPath: string;
    metadataPath: string;
    searchIndexPath?: string;
  };
  verification?: {
    verificationStatus: 'VERIFIED' | 'INCOMPLETE' | 'FAILED';
    fileExists: boolean;
    extractionSucceeded: boolean;
    checksumValid: boolean;
    chunkCount?: number;
    verifiedAt: string;
    note?: string;
  };
  extractedAt: string;
}

export interface VaultSearchChunk {
  chunkId: string;
  docId: string;
  chunkIndex: number;
  totalChunks: number;
  title: string;
  subjectDir: VaultSubjectDirectory;
  subject: string;
  sourceId: string;
  sourceName: string;
  author?: string;
  publicationDate?: string;
  licence: string;
  url: string;
  extractedTextPath: string;
  headingHint?: string;
  wordCount: number;
  text: string;
}

export interface LocalVaultSearchHit {
  chunkId: string;
  docId: string;
  title: string;
  subjectDir: VaultSubjectDirectory;
  sourceName: string;
  author?: string;
  publicationDate?: string;
  licence: string;
  url: string;
  extractedTextPath: string;
  excerpt: string;
  bm25Score: number;
  vectorCosineScore: number;
  combinedScore: number;
}

export interface CoverageDomainEntry {
  knowledgeDomain: string;
  knownRepositories: string[];
  discoveredRepositories: string[];
  accessibleDocuments: number;
  acquiredDocuments: number;
  failedAcquisitions: number;
  restrictedCollections: number;
  remainingUnprocessedMaterials: number;
  measuredCoveragePct: number;
}

export interface CoverageRegistryReport {
  generatedAt: string;
  vaultRoot: string;
  totalKnownRepositories: number;
  totalDiscoveredRepositories: number;
  totalAccessibleDocuments: number;
  totalAcquiredDocuments: number;
  totalFailedAcquisitions: number;
  totalRestrictedCollections: number;
  totalRemainingUnprocessed: number;
  measuredCoveragePct: number;
  coverageMeasurementNote: string;
  domains: CoverageDomainEntry[];
  subjectsCovered: Array<{
    subjectDir: VaultSubjectDirectory;
    acquiredDocuments: number;
    verifiedDocuments: number;
    wordsExtracted: number;
    bytesStored: number;
  }>;
}

export interface KnowledgeConceptNode {
  conceptId: string;
  name: string;
  normalizedKey: string;
  category: string;
  definitions: Array<{ text: string; docId: string; sourceName: string; url: string }>;
  formulas: string[];
  examples: string[];
  sourceDocIds: string[];
  sourceNames: string[];
  mentionCount: number;
}

export interface KnowledgeRelationEdge {
  edgeId: string;
  sourceConceptId: string;
  sourceName: string;
  relation: string;
  targetConceptId: string;
  targetName: string;
  evidenceSentence: string;
  docId: string;
  sourceNameOrigin: string;
  url: string;
  confidence: number;
}

export interface VaultKnowledgeGraph {
  updatedAt: string;
  concepts: Record<string, KnowledgeConceptNode>;
  edges: KnowledgeRelationEdge[];
  crossSourceConceptCount: number;
}

export interface MultiSourceClaimEntry {
  docId: string;
  sourceName: string;
  category: VaultResourceCategory;
  url: string;
  publicationDate?: string;
  authorityWeight: number;
  licence: string;
  completeness: VaultCompletenessStatus;
  excerpt: string;
  relevantNumbers: string[];
  score: number;
}

export interface MultiSourceVerificationReport {
  query: string;
  topicConcepts: string[];
  sourcesCompared: MultiSourceClaimEntry[];
  agreementLevel: 'strong_agreement' | 'partial_agreement' | 'potential_conflict' | 'single_source' | 'insufficient_data';
  agreementNotes: string[];
  contradictionFlags: string[];
  uncertaintyFlags: string[];
  prioritizedCitationOrder: Array<{ rank: number; sourceName: string; url: string; authorityWeight: number; publicationDate?: string }>;
}

export interface VaultPathAQueryResult {
  query: string;
  identifiedConcepts: string[];
  relatedGraphRelations: Array<{ source: string; relation: string; target: string; sourceOrigin: string }>;
  matchedPassages: Array<{
    docId: string;
    title: string;
    sourceName: string;
    url: string;
    licence: string;
    completeness: VaultCompletenessStatus;
    excerpt: string;
    relevanceScore: number;
  }>;
  verification: MultiSourceVerificationReport;
  synthesizedAnswer: string;
  citations: Array<{ index: number; title: string; sourceName: string; url: string; licence: string; publicationDate?: string }>;
  usedPredefinedQA: false;
}

export interface AcquisitionQueueItem {
  taskId: string;
  sourceId: string;
  title: string;
  url: string;
  format: VaultDocumentFormat;
  category: VaultResourceCategory;
  subject: string;
  language: string;
  licence: string;
  trainingPermitted: boolean;
  priority: number;
  attempts: number;
  status: 'queued' | 'downloading' | 'completed' | 'skipped_duplicate' | 'blocked_licence' | 'error';
  error?: string;
}

export interface AcquisitionJobState {
  status: 'idle' | 'discovering' | 'acquiring' | 'completed' | 'stopped';
  startedAt?: string;
  finishedAt?: string;
  activeWorkers: number;
  queuedCount: number;
  completedCount: number;
  duplicateSkippedCount: number;
  blockedByLicenceCount: number;
  errorCount: number;
  lastProcessedTitle?: string;
  recentEvents: Array<{ timestamp: string; sourceId: string; message: string; level: 'info' | 'warn' | 'error' }>;
}

export interface VaultManifest {
  version: string;
  vaultRoot: string;
  updatedAt: string;
  ocrAvailable: boolean;
  ocrNote: string;
  resources: Record<string, VaultResourceEntry>;
  documents: Record<string, Omit<ExtractedDocument, 'fullText' | 'paragraphs'>>;
  sha256Index: Record<string, string>;
  blockedOrFailedUrls: Array<{
    url: string;
    sourceId: string;
    reason: string;
    httpStatus?: number;
    timestamp: string;
  }>;
  storageStats: {
    totalDocuments: number;
    totalCatalogItems: number;
    trainingPermittedDocs: number;
    restrictedMetadataOnlyDocs: number;
    totalWordsExtracted: number;
    totalBytesRawAndExtracted: number;
    totalMB: number;
    byCategory: Record<string, { docs: number; words: number; bytes: number }>;
    bySubjectDirectory?: Record<string, { docs: number; verified: number; incomplete: number; words: number; bytes: number }>;
  };
}

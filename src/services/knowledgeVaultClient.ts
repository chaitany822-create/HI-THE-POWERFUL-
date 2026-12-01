/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Frontend API Client for HI 3.0 Universal Knowledge Vault
 */

import { safeFetchJson } from '../utils/safeFetchJson';
import type {
  VaultResourceEntry,
  ExtractedDocument,
  KnowledgeConceptNode,
  KnowledgeRelationEdge,
  VaultPathAQueryResult,
  AcquisitionQueueItem,
  AcquisitionJobState,
  LocalVaultSearchHit,
  CoverageRegistryReport
} from '../server/knowledgeVault/vaultTypes';

export interface VaultStatusResponse {
  manifest: {
    version: string;
    vaultRoot: string;
    updatedAt: string;
    ocrAvailable: boolean;
    ocrNote: string;
    documents: Array<Omit<ExtractedDocument, 'fullText' | 'paragraphs'>>;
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
  };
  resources: VaultResourceEntry[];
  queueJob: AcquisitionJobState;
  queuePreview: AcquisitionQueueItem[];
  knowledgeGraphSummary: {
    updatedAt: string | null;
    totalConcepts: number;
    totalEdges: number;
    crossSourceConceptCount: number;
  };
  lastVaultPretraining?: VaultTrainReport | null;
  localSearchStats?: {
    totalChunks: number;
    totalDocuments: number;
    updatedAt: string | null;
  };
  runtimeCapabilities: {
    ocrAvailable: boolean;
    ocrNote: string;
    pytorchAvailable: boolean;
    neuralEngineLabel: string;
  };
}

export interface VaultTrainReport {
  trainedAt: string;
  checkpointId: string;
  resumedFromCheckpoint: string | null;
  modelName: string;
  parameterCount: number;
  eligibleDocCount: number;
  excludedRestrictedDocsCount: number;
  eligibleSources: string[];
  trainBlocksCount: number;
  unseenValBlocksCount: number;
  corpusTokensProcessed: number;
  stepsCompleted: number;
  initialTrainLoss: number;
  finalTrainLoss: number;
  initialUnseenValLoss: number;
  finalUnseenValLoss: number;
  valLossDelta: number;
  perplexityBefore: number;
  perplexityAfter: number;
  top1AccBeforePct: number;
  top1AccAfterPct: number;
  statisticalPatterns: {
    vocabTokensObserved: number;
    unigramEntropyBits: number;
    scientificTermsSampled: string[];
  };
  samplePrompt: string;
  sampleContinuation: string;
  lossCurve: Array<{ step: number; trainLoss: number; unseenValLoss?: number; lr: number }>;
  honestHardwareNote: string;
}

export interface VaultGraphResponse {
  updatedAt: string | null;
  totalConcepts: number;
  totalEdges: number;
  crossSourceConceptCount: number;
  concepts: KnowledgeConceptNode[];
  edges: KnowledgeRelationEdge[];
}

export async function getVaultStatus(): Promise<VaultStatusResponse> {
  const res = await safeFetchJson<VaultStatusResponse>('/api/vault/status', {}, 10000, {
    retries: 1,
    providerName: 'KnowledgeVault'
  });
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Unable to load Knowledge Vault status');
  }
  return res.data;
}

export async function discoverVaultResources(opts?: {
  sourceIds?: string[];
  topicQuery?: string;
  allSubjects?: boolean;
}): Promise<{ discoveredSources: number; totalCatalogItems: number; resources: VaultResourceEntry[] }> {
  const res = await safeFetchJson<{
    discoveredSources: number;
    totalCatalogItems: number;
    resources: VaultResourceEntry[];
  }>(
    '/api/vault/discover',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts || {})
    },
    45000,
    { retries: 0, providerName: 'VaultDiscover' }
  );
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Resource discovery failed');
  }
  return res.data;
}

export async function startVaultAcquisition(opts: {
  sourceIds?: string[];
  topicQuery?: string;
  maxDocs?: number;
  concurrency?: number;
  async?: boolean;
  allSubjects?: boolean;
  includeRestrictedCatalogCheck?: boolean;
}): Promise<{ started?: boolean; queueJob: AcquisitionJobState; storageStats?: any }> {
  const res = await safeFetchJson<{ started?: boolean; queueJob: AcquisitionJobState; storageStats?: any }>(
    '/api/vault/acquire',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts)
    },
    opts.async ? 15000 : 120000,
    { retries: 0, providerName: 'VaultAcquire' }
  );
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Vault acquisition failed');
  }
  return res.data;
}

export async function stopVaultAcquisition(): Promise<{ stopped: boolean; queueJob: AcquisitionJobState }> {
  const res = await safeFetchJson<{ stopped: boolean; queueJob: AcquisitionJobState }>(
    '/api/vault/acquire/stop',
    { method: 'POST' },
    6000,
    { retries: 0, providerName: 'VaultStop' }
  );
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Failed to stop acquisition');
  }
  return res.data;
}

export async function listVaultDocuments(opts?: {
  category?: string;
  sourceId?: string;
}): Promise<{ total: number; documents: Array<Omit<ExtractedDocument, 'fullText' | 'paragraphs'>> }> {
  const params = new URLSearchParams();
  if (opts?.category && opts.category !== 'all') params.set('category', opts.category);
  if (opts?.sourceId) params.set('sourceId', opts.sourceId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await safeFetchJson<{
    total: number;
    documents: Array<Omit<ExtractedDocument, 'fullText' | 'paragraphs'>>;
  }>(`/api/vault/documents${qs}`, {}, 8000, { retries: 1, providerName: 'VaultDocs' });
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Unable to list extracted documents');
  }
  return res.data;
}

export async function getVaultDocumentById(docId: string): Promise<ExtractedDocument> {
  const res = await safeFetchJson<{ document: ExtractedDocument }>(
    `/api/vault/documents/${encodeURIComponent(docId)}`,
    {},
    8000,
    { retries: 0, providerName: 'VaultDocRead' }
  );
  if (!res.ok || !res.data?.document) {
    throw new Error(res.error || 'Unable to read extracted document');
  }
  return res.data.document;
}

export async function buildVaultKnowledgeGraph(): Promise<{
  updatedAt: string;
  totalConcepts: number;
  totalEdges: number;
  crossSourceConceptCount: number;
  topConcepts: KnowledgeConceptNode[];
  sampleEdges: KnowledgeRelationEdge[];
}> {
  const res = await safeFetchJson<any>(
    '/api/vault/graph/build',
    { method: 'POST' },
    25000,
    { retries: 0, providerName: 'VaultGraphBuild' }
  );
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Knowledge Graph build failed');
  }
  return res.data;
}

export async function getVaultKnowledgeGraph(): Promise<VaultGraphResponse> {
  const res = await safeFetchJson<VaultGraphResponse>('/api/vault/graph', {}, 8000, {
    retries: 1,
    providerName: 'VaultGraph'
  });
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Unable to load Vault Knowledge Graph');
  }
  return res.data;
}

export async function queryVaultPathA(query: string): Promise<VaultPathAQueryResult> {
  const res = await safeFetchJson<VaultPathAQueryResult>(
    '/api/vault/query',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    },
    12000,
    { retries: 0, providerName: 'VaultQuery' }
  );
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Knowledge Vault query failed');
  }
  return res.data;
}

export async function trainVaultPretraining(opts: {
  steps?: number;
  learningRate?: number;
  maxDocs?: number;
  resumeCheckpointId?: string;
  resetToRandomBaseline?: boolean;
}): Promise<VaultTrainReport> {
  const res = await safeFetchJson<VaultTrainReport>(
    '/api/vault/train',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts)
    },
    180000,
    { retries: 0, providerName: 'VaultTrain' }
  );
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Vault Path B neural pretraining failed');
  }
  return res.data;
}

export async function getVaultReport(): Promise<Record<string, any>> {
  const res = await safeFetchJson<Record<string, any>>('/api/vault/report', {}, 8000, {
    retries: 1,
    providerName: 'VaultReport'
  });
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Unable to load Knowledge Vault audit report');
  }
  return res.data;
}

export interface LocalVaultSearchResponse {
  query: string;
  offlineReady: boolean;
  hits: LocalVaultSearchHit[];
  totalIndexedChunks: number;
  totalIndexedDocs: number;
  missingTerms: string[];
  incompleteNotice: string | null;
}

export async function localSearchVault(query: string, subjectDir?: string): Promise<LocalVaultSearchResponse> {
  const res = await safeFetchJson<LocalVaultSearchResponse>(
    '/api/vault/local-search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, subjectDir, topK: 8 })
    },
    8000,
    { retries: 0, providerName: 'VaultLocalSearch' }
  );
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Offline local vault search failed');
  }
  return res.data;
}

export async function getVaultCoverage(): Promise<CoverageRegistryReport> {
  const res = await safeFetchJson<CoverageRegistryReport>('/api/vault/coverage', {}, 8000, {
    retries: 1,
    providerName: 'VaultCoverage'
  });
  if (!res.ok || !res.data) {
    throw new Error(res.error || 'Unable to load Knowledge Vault coverage registry');
  }
  return res.data;
}

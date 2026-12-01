/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Universal Knowledge Vault Console
 * 5 Interactive Operational Tabs:
 *   1. Repositories & Discovery
 *   2. Acquisition Queue & Storage
 *   3. Extracted Documents
 *   4. Knowledge Graph & Path A Verification Query
 *   5. Path B Neural Pretraining
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Database,
  RefreshCw,
  Compass,
  FileText,
  Network,
  Cpu,
  Play,
  Square,
  Search,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Loader2,
  BookOpen
} from 'lucide-react';
import {
  getVaultStatus,
  discoverVaultResources,
  startVaultAcquisition,
  stopVaultAcquisition,
  listVaultDocuments,
  getVaultDocumentById,
  buildVaultKnowledgeGraph,
  getVaultKnowledgeGraph,
  queryVaultPathA,
  trainVaultPretraining,
  localSearchVault,
  type VaultStatusResponse,
  type VaultGraphResponse,
  type VaultTrainReport,
  type LocalVaultSearchResponse
} from '../services/knowledgeVaultClient';
import type { ExtractedDocument, VaultPathAQueryResult } from '../server/knowledgeVault/vaultTypes';

interface KnowledgeVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type VaultTabId = 'sources' | 'queue' | 'documents' | 'graph_query' | 'training' | 'federation';

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Categories',
  ncert_education: 'Indian & School Education',
  open_books: 'Open Textbooks & Books',
  encyclopedic: 'Encyclopedic & Structured',
  scientific_research: 'Scientific Research & Journals',
  programming_tech: 'Programming & Technical Docs',
  ai_ml_quantum: 'AI / ML / Physics / Quantum',
  gov_intl_data: 'Government & Intl Open Data'
};

export const KnowledgeVaultModal: React.FC<KnowledgeVaultModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<VaultTabId>('sources');
  const [status, setStatus] = useState<VaultStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Discovery & Acquisition Controls
  const [topicQuery, setTopicQuery] = useState('photosynthesis quantum transformer python');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [maxDocsAcquire, setMaxDocsAcquire] = useState<number>(18);
  const [includeRestrictedMeta, setIncludeRestrictedMeta] = useState<boolean>(true);

  // Documents Explorer
  const [docList, setDocList] = useState<Array<Omit<ExtractedDocument, 'fullText' | 'paragraphs'>>>([]);
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>('all');
  const [selectedDoc, setSelectedDoc] = useState<ExtractedDocument | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Graph & Path A Verification Query
  const [graphData, setGraphData] = useState<VaultGraphResponse | null>(null);
  const [pathAQuery, setPathAQuery] = useState('How does photosynthesis convert light energy and water?');
  const [pathAResult, setPathAResult] = useState<VaultPathAQueryResult | null>(null);
  const [localSearchRes, setLocalSearchRes] = useState<LocalVaultSearchResponse | null>(null);

  // Path B Training
  const [trainSteps, setTrainSteps] = useState<number>(10);
  const [trainMaxDocs, setTrainMaxDocs] = useState<number>(20);
  const [resumeCheckpointId, setResumeCheckpointId] = useState<string>('stage4-dpo');
  const [trainReport, setTrainReport] = useState<VaultTrainReport | null>(null);

  // Federation 27+ Regions Dashboard State
  const [federationReport, setFederationReport] = useState<any | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string>('HI-REG-01');
  const [fedSearchQuery, setFedSearchQuery] = useState<string>('SVD Pramana Navier-Stokes');
  const [fedSearchRes, setFedSearchRes] = useState<any | null>(null);
  const [fedLoading, setFedLoading] = useState<boolean>(false);

  const loadFederationReport = useCallback(async () => {
    setFedLoading(true);
    try {
      const resp = await fetch('/api/federation/architecture-report');
      if (resp.ok) {
        const data = await resp.json();
        setFederationReport(data);
      }
    } catch {
      // ignore transient network errors during poll
    } finally {
      setFedLoading(false);
    }
  }, []);

  const handleFederationSearch = async () => {
    if (!fedSearchQuery.trim()) return;
    setFedLoading(true);
    try {
      const resp = await fetch(`/api/federation/search?q=${encodeURIComponent(fedSearchQuery.trim())}`);
      if (resp.ok) {
        setFedSearchRes(await resp.json());
      }
    } catch {
    } finally {
      setFedLoading(false);
    }
  };

  const refreshStatus = useCallback(async () => {
    try {
      const data = await getVaultStatus();
      setStatus(data);
      if (data.lastVaultPretraining) {
        setTrainReport((prev) => prev || data.lastVaultPretraining || null);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch Knowledge Vault status');
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    try {
      const out = await listVaultDocuments({ category: docCategoryFilter });
      setDocList(out.documents || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to list extracted documents');
    }
  }, [docCategoryFilter]);

  const refreshGraph = useCallback(async () => {
    try {
      const g = await getVaultKnowledgeGraph();
      setGraphData(g);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Vault Knowledge Graph');
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    Promise.all([refreshStatus(), refreshDocuments(), refreshGraph(), loadFederationReport()]).finally(() => setLoading(false));
  }, [isOpen, refreshStatus, refreshDocuments, refreshGraph, loadFederationReport]);

  // Poll while background acquisition is active
  useEffect(() => {
    if (!isOpen || status?.queueJob?.status !== 'acquiring') return;
    const timer = setInterval(() => {
      void refreshStatus();
      void refreshDocuments();
    }, 1500);
    return () => clearInterval(timer);
  }, [isOpen, status?.queueJob?.status, refreshStatus, refreshDocuments]);

  useEffect(() => {
    if (!isOpen) return;
    void refreshDocuments();
  }, [isOpen, docCategoryFilter, refreshDocuments]);

  if (!isOpen) return null;

  const handleDiscover = async () => {
    setBusyAction('discover');
    setError(null);
    setNotice(null);
    try {
      const res = await discoverVaultResources({
        topicQuery: topicQuery.trim() || undefined,
        allSubjects: true
      });
      setNotice(
        `Discovered ${res.totalCatalogItems} catalog items across ${res.discoveredSources} configured portals.`
      );
      await refreshStatus();
    } catch (err: any) {
      setError(err?.message || 'Resource discovery failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcquire = async () => {
    setBusyAction('acquire');
    setError(null);
    setNotice(null);
    try {
      await startVaultAcquisition({
        topicQuery: topicQuery.trim() || undefined,
        maxDocs: maxDocsAcquire,
        concurrency: 3,
        async: true,
        allSubjects: true,
        includeRestrictedCatalogCheck: includeRestrictedMeta
      });
      setNotice('Acquisition queue started (3 parallel workers with per-host throttling & licence enforcement).');
      setActiveTab('queue');
      await refreshStatus();
    } catch (err: any) {
      setError(err?.message || 'Failed to start acquisition queue');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopAcquire = async () => {
    setBusyAction('stop');
    setError(null);
    try {
      await stopVaultAcquisition();
      setNotice('Stop signal sent to acquisition workers.');
      await refreshStatus();
    } catch (err: any) {
      setError(err?.message || 'Failed to stop acquisition');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenDocument = async (docId: string) => {
    setLoadingDoc(true);
    setError(null);
    try {
      const fullDoc = await getVaultDocumentById(docId);
      setSelectedDoc(fullDoc);
    } catch (err: any) {
      setError(err?.message || 'Unable to load extracted document');
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleBuildGraph = async () => {
    setBusyAction('build_graph');
    setError(null);
    setNotice(null);
    try {
      const res = await buildVaultKnowledgeGraph();
      setNotice(
        `Built persistent Knowledge Graph: ${res.totalConcepts} concepts, ${res.totalEdges} edges, ${res.crossSourceConceptCount} cross-source concepts.`
      );
      await Promise.all([refreshGraph(), refreshStatus()]);
    } catch (err: any) {
      setError(err?.message || 'Knowledge Graph construction failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunPathAQuery = async () => {
    if (!pathAQuery.trim()) return;
    setBusyAction('query_path_a');
    setError(null);
    try {
      const [res, localRes] = await Promise.all([
        queryVaultPathA(pathAQuery.trim()),
        localSearchVault(pathAQuery.trim())
      ]);
      setPathAResult(res);
      setLocalSearchRes(localRes);
    } catch (err: any) {
      setError(err?.message || 'Path A query failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunVaultTraining = async () => {
    setBusyAction('train_vault');
    setError(null);
    setNotice(null);
    try {
      const report = await trainVaultPretraining({
        steps: trainSteps,
        maxDocs: trainMaxDocs,
        resumeCheckpointId: resumeCheckpointId === 'random' ? undefined : resumeCheckpointId,
        resetToRandomBaseline: resumeCheckpointId === 'random'
      });
      setTrainReport(report);
      setNotice(
        `Vault Path B neural pretraining completed (${report.stepsCompleted} steps on ${report.eligibleDocCount} open-licensed docs; ${report.excludedRestrictedDocsCount} restricted docs excluded).`
      );
      await refreshStatus();
    } catch (err: any) {
      setError(err?.message || 'Vault neural pretraining failed');
    } finally {
      setBusyAction(null);
    }
  };

  const stats = status?.manifest?.storageStats;
  const resources = (status?.resources || []).filter(
    (r) => selectedCategoryFilter === 'all' || r.category === selectedCategoryFilter
  );
  const job = status?.queueJob;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="HI Universal Knowledge Vault"
    >
      <div className="w-full max-w-6xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[93dvh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-cyan-500 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                HI Universal Knowledge Vault (HI/KNOWLEDGE_VAULT/)
              </h2>
            </div>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums truncate">
              {status
                ? `${stats?.totalDocuments ?? 0} docs · ${(stats?.totalWordsExtracted ?? 0).toLocaleString()} words · ${(stats?.totalMB ?? 0).toFixed(2)} MB · Open Trainable: ${stats?.trainingPermittedDocs ?? 0} · Restricted Meta: ${stats?.restrictedMetadataOnlyDocs ?? 0}`
                : 'Loading persistent vault telemetry...'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshStatus()}
              disabled={loading}
              className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Close Knowledge Vault"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip & Runtime Honesty */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
            <span>
              Catalog Discovered: <strong className="text-slate-900 dark:text-white">{stats?.totalCatalogItems ?? 0}</strong>
            </span>
            <span>
              Graph Concepts:{' '}
              <strong className="text-cyan-600 dark:text-cyan-400">
                {status?.knowledgeGraphSummary?.totalConcepts ?? 0}
              </strong>{' '}
              ({status?.knowledgeGraphSummary?.crossSourceConceptCount ?? 0} cross-source)
            </span>
            <span>
              Local Index:{' '}
              <strong className="text-slate-900 dark:text-white">
                {status?.localSearchStats?.totalChunks ?? 0} chunks
              </strong>
            </span>
            <span>
              Queue:{' '}
              <strong
                className={
                  job?.status === 'acquiring'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white'
                }
              >
                {job?.status || 'idle'}
              </strong>
            </span>
          </div>
          <div className="text-slate-500 dark:text-slate-400">
            {status?.runtimeCapabilities?.ocrAvailable ? 'OCR: Tesseract Ready' : 'OCR: Unavailable (born-digital PDFs parsed; scanned flagged)'} ·{' '}
            {status?.runtimeCapabilities?.neuralEngineLabel || 'Pure-TS CPU Transformer'}
          </div>
        </div>

        {/* Segmented Tab Bar */}
        <div className="px-4 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {[
            { id: 'sources', label: '1. Portals & Discovery', icon: Compass },
            { id: 'queue', label: '2. Acquisition & Storage', icon: Database },
            { id: 'documents', label: '3. Extracted Corpus', icon: FileText },
            { id: 'graph_query', label: '4. Graph & Path A Query', icon: Network },
            { id: 'training', label: '5. Path B Neural Training', icon: Cpu },
            { id: 'federation', label: '6. Federation (27+ Regions)', icon: ShieldCheck }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as VaultTabId)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Alerts */}
        {(error || notice) && (
          <div className="px-4 sm:px-5 pt-3 shrink-0 space-y-2">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}
          </div>
        )}

        {/* Tab Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* TAB 1: PORTALS & DISCOVERY */}
          {activeTab === 'sources' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                      Discovery Topic Query
                    </label>
                    <input
                      type="text"
                      value={topicQuery}
                      onChange={(e) => setTopicQuery(e.target.value)}
                      placeholder="e.g. photosynthesis quantum transformer python"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                      Portal Category Filter
                    </label>
                    <select
                      value={selectedCategoryFilter}
                      onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                      Max Docs / Run
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={maxDocsAcquire}
                      onChange={(e) => setMaxDocsAcquire(Math.max(1, Math.min(60, Number(e.target.value) || 12)))}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDiscover()}
                      disabled={busyAction !== null}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === 'discover' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
                      <span>Discover</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeRestrictedMeta}
                      onChange={(e) => setIncludeRestrictedMeta(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-700"
                    />
                    <span>Inspect NCERT / Copyright-Restricted Portals (Metadata Only — Full Text Excluded from Training)</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAcquire()}
                      disabled={busyAction !== null || job?.status === 'acquiring'}
                      className="min-h-[40px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Acquire Eligible Docs</span>
                    </button>
                    {job?.status === 'acquiring' && (
                      <button
                        type="button"
                        onClick={() => void handleStopAcquire()}
                        className="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {resources.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white hover:text-cyan-500 inline-flex items-center gap-1 truncate"
                        >
                          <span className="truncate">{r.name}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                        </a>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {CATEGORY_LABELS[r.category] || r.category} · {r.retrievalMethod} · {r.licence}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                        <div
                          className={
                            r.trainingPermitted
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                          }
                        >
                          {r.trainingPermitted ? 'Trainable' : 'Restricted'}
                        </div>
                        <div className="text-slate-500">{r.downloadStatus}</div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{r.restrictionsNote}</p>

                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>
                        Catalog: {r.discoveredItemsCount} · Acquired: {r.acquiredDocsCount} ·{' '}
                        {(r.bytesStored / 1024).toFixed(1)} KB
                      </span>
                      <span>
                        HTTP {r.lastHttpStatus ?? '—'} · robots: {r.robotsAllowed === false ? 'restricted' : 'checked'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: ACQUISITION QUEUE & STORAGE */}
          {activeTab === 'queue' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono tabular-nums">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <div className="text-[10px] uppercase text-slate-500">Queue State</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{job?.status || 'idle'}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <div className="text-[10px] uppercase text-slate-500">Completed Docs</div>
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {job?.completedCount ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <div className="text-[10px] uppercase text-slate-500">Dupes Skipped (SHA256)</div>
                  <div className="text-sm font-bold text-cyan-600 dark:text-cyan-400 mt-0.5">
                    {job?.duplicateSkippedCount ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <div className="text-[10px] uppercase text-slate-500">Licence Blocked</div>
                  <div className="text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                    {job?.blockedByLicenceCount ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                  <div className="text-[10px] uppercase text-slate-500">Errors</div>
                  <div className="text-sm font-bold text-rose-600 dark:text-rose-400 mt-0.5">{job?.errorCount ?? 0}</div>
                </div>
              </div>

              {/* Storage Breakdown by Subject Directory & Category */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Persistent Subject Vault Directories (HI/KNOWLEDGE_VAULT/&lt;SUBJECT&gt;/)
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {Object.keys(stats?.bySubjectDirectory || {}).length} populated folders
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                  {Object.entries(stats?.bySubjectDirectory || {}).map(([dir, val]) => (
                    <div
                      key={dir}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2"
                    >
                      <span className="truncate text-slate-700 dark:text-slate-300">{dir}</span>
                      <span className="text-cyan-600 dark:text-cyan-400 shrink-0">
                        {val.docs} docs · {val.verified} ok · {(val.bytes / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  ))}
                  {Object.keys(stats?.bySubjectDirectory || {}).length === 0 && (
                    <div className="text-xs text-slate-500">No subject directories populated yet. Run Discovery &amp; Acquire first.</div>
                  )}
                </div>

                {Object.keys(stats?.byCategory || {}).length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-mono uppercase text-slate-500">By Source Category</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                      {Object.entries(stats?.byCategory || {}).map(([cat, val]) => (
                        <div
                          key={cat}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 flex items-center justify-between"
                        >
                          <span className="truncate text-slate-700 dark:text-slate-300">{CATEGORY_LABELS[cat] || cat}</span>
                          <span className="text-slate-600 dark:text-slate-300 shrink-0 ml-2">
                            {val.docs} docs · {(val.bytes / 1024).toFixed(1)} KB
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Acquisition Events & Blocked URLs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Recent Acquisition Events</div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto font-mono text-[11px]">
                    {(job?.recentEvents || []).map((ev, i) => (
                      <div key={i} className="text-slate-600 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800/70 pb-1">
                        <span className="text-cyan-600 dark:text-cyan-400">[{ev.sourceId}]</span> {ev.message}
                      </div>
                    ))}
                    {(job?.recentEvents || []).length === 0 && (
                      <div className="text-slate-500">No recent worker events logged.</div>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Blocked / Restricted / Failed URLs Audit</div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto font-mono text-[11px]">
                    {(status?.manifest?.blockedOrFailedUrls || []).slice(-15).map((b, i) => (
                      <div key={i} className="text-amber-700 dark:text-amber-300 border-b border-slate-100 dark:border-slate-800/70 pb-1">
                        [{b.sourceId}] HTTP {b.httpStatus ?? '—'} · {b.reason} ({b.url})
                      </div>
                    ))}
                    {(status?.manifest?.blockedOrFailedUrls || []).length === 0 && (
                      <div className="text-slate-500">No blocked or failed URLs recorded yet.</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EXTRACTED CORPUS */}
          {activeTab === 'documents' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center gap-2">
                  <select
                    value={docCategoryFilter}
                    onChange={(e) => setDocCategoryFilter(e.target.value)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">{docList.length} docs</span>
                </div>

                <div className="space-y-2 max-h-[54dvh] overflow-y-auto pr-1">
                  {docList.map((doc) => {
                    const selected = selectedDoc?.docId === doc.docId;
                    return (
                      <button
                        key={doc.docId}
                        type="button"
                        onClick={() => void handleOpenDocument(doc.docId)}
                        className={`w-full p-3 rounded-xl border text-left space-y-1 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-cyan-500/15 border-cyan-500'
                            : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 hover:border-cyan-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                          <span className="truncate">{doc.title}</span>
                          <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {doc.sourceName} · {doc.format.toUpperCase()} · {doc.wordCount.toLocaleString()} words ·{' '}
                          {doc.trainingPermitted ? 'Trainable' : 'Metadata Only'}
                        </div>
                      </button>
                    );
                  })}
                  {docList.length === 0 && (
                    <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center text-xs text-slate-500">
                      No extracted documents yet for this filter.
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 max-h-[60dvh] overflow-y-auto">
                {loadingDoc ? (
                  <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
                    <span>Reading structured Markdown/JSONL artifact...</span>
                  </div>
                ) : selectedDoc ? (
                  <div className="space-y-3 text-xs">
                    <div className="border-b border-slate-200 dark:border-slate-800 pb-2 space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{selectedDoc.title}</h3>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {selectedDoc.sourceName} · Licence: {selectedDoc.licence} · Completeness: {selectedDoc.completeness} ·
                        Words: {selectedDoc.wordCount.toLocaleString()} · SHA256: {selectedDoc.sha256.slice(0, 12)}...
                      </div>
                      <div className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400 truncate">
                        File: {selectedDoc.extractedMdPath}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px] tabular-nums">
                      <div className="p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                        Headings: {selectedDoc.headings.length}
                      </div>
                      <div className="p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                        Equations: {selectedDoc.equations.length}
                      </div>
                      <div className="p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                        Code Blocks: {selectedDoc.codeBlocks.length}
                      </div>
                      <div className="p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                        Definitions: {selectedDoc.definitions.length}
                      </div>
                    </div>

                    {selectedDoc.definitions.length > 0 && (
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">Extracted Definitions</div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                          {selectedDoc.definitions.slice(0, 4).map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">Structured Full Text Preview</div>
                      <pre className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300 max-h-64 overflow-y-auto">
                        {selectedDoc.fullText.slice(0, 6000)}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Select any extracted document on the left to inspect its structured headings, definitions, equations, code blocks, and saved Markdown path.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: KNOWLEDGE GRAPH & PATH A QUERY */}
          {activeTab === 'graph_query' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  Graph: <strong>{graphData?.totalConcepts ?? 0}</strong> concepts ·{' '}
                  <strong>{graphData?.totalEdges ?? 0}</strong> causal/structural edges ·{' '}
                  <strong className="text-cyan-600 dark:text-cyan-400">
                    {graphData?.crossSourceConceptCount ?? 0}
                  </strong>{' '}
                  cross-source concepts
                </div>
                <button
                  type="button"
                  onClick={() => void handleBuildGraph()}
                  disabled={busyAction !== null}
                  className="min-h-[38px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busyAction === 'build_graph' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Network className="w-3.5 h-3.5" />}
                  <span>Build / Refresh Knowledge Graph</span>
                </button>
              </div>

              {/* Path A Unseen Question + Multi-Source Verification */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Path A — Unseen Question Answering, Concept Traversal &amp; Multi-Source Verification
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pathAQuery}
                    onChange={(e) => setPathAQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void handleRunPathAQuery()}
                    placeholder="Ask any science, programming, textbook, or research question..."
                    className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRunPathAQuery()}
                    disabled={busyAction !== null || !pathAQuery.trim()}
                    className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {busyAction === 'query_path_a' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    <span>Query Vault</span>
                  </button>
                </div>

                {pathAResult && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                    <div className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
                      Agreement: {pathAResult.verification.agreementLevel} · Predefined Q&amp;A Pair Used: No · Concepts:{' '}
                      {pathAResult.identifiedConcepts.join(', ') || 'None matched'}
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                      {pathAResult.synthesizedAnswer}
                    </div>
                    {pathAResult.verification.contradictionFlags.length > 0 && (
                      <div className="text-amber-600 dark:text-amber-400 font-mono text-[11px]">
                        Conflicts: {pathAResult.verification.contradictionFlags.join(' | ')}
                      </div>
                    )}
                    {pathAResult.citations.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="font-semibold text-slate-700 dark:text-slate-300">Ranked Citations</div>
                        {pathAResult.citations.map((c) => (
                          <div key={c.index} className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                            [{c.index}] {c.sourceName} — {c.title} ({c.licence}) · {c.url}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {localSearchRes && (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                      Offline Local BM25 + TF-IDF Vector Index: {localSearchRes.hits.length} chunk hit(s) across{' '}
                      {localSearchRes.totalIndexedDocs} docs ({localSearchRes.totalIndexedChunks} indexed chunks)
                    </div>
                    {localSearchRes.incompleteNotice && (
                      <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                        {localSearchRes.incompleteNotice}
                      </div>
                    )}
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {localSearchRes.hits.slice(0, 4).map((h) => (
                        <div key={h.chunkId} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                            <span className="truncate">{h.title} · {h.subjectDir}</span>
                            <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400 shrink-0 tabular-nums">
                              BM25 {h.bm25Score} · Vec {h.vectorCosineScore}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">{h.excerpt}</div>
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                            {h.sourceName} · {h.licence} · File: {h.extractedTextPath}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Graph Sample Concepts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(graphData?.concepts || []).slice(0, 10).map((c) => (
                  <div
                    key={c.conceptId}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                      <span className="truncate">{c.name}</span>
                      <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400 tabular-nums">
                        {c.sourceDocIds.length} docs · {c.mentionCount} mentions
                      </span>
                    </div>
                    {c.definitions[0] && (
                      <p className="text-slate-600 dark:text-slate-300 line-clamp-2">{c.definitions[0].text}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: PATH B NEURAL PRETRAINING */}
          {activeTab === 'training' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Path B — Real Causal Next-Token Pretraining on Open-Licensed Vault Documents
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Trains HI&apos;s native decoder-only Transformer exclusively on complete acquired documents marked{' '}
                  <code>trainingPermitted: true</code> with an 85/15 non-overlapping unseen validation split. Copyright-restricted
                  sources (NCERT, Britannica, CC-NC) are automatically excluded.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">Training Steps</label>
                    <input
                      type="number"
                      min={2}
                      max={40}
                      value={trainSteps}
                      onChange={(e) => setTrainSteps(Math.max(2, Math.min(40, Number(e.target.value) || 10)))}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">Max Open Docs</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={trainMaxDocs}
                      onChange={(e) => setTrainMaxDocs(Math.max(1, Math.min(100, Number(e.target.value) || 20)))}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">Resume Starting Weights</label>
                    <select
                      value={resumeCheckpointId}
                      onChange={(e) => setResumeCheckpointId(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    >
                      <option value="stage4-dpo">stage4-dpo (Active DPO Weights)</option>
                      <option value="stage-vault-pretrain">stage-vault-pretrain (Resume Vault)</option>
                      <option value="random">Random Baseline Reset</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRunVaultTraining()}
                    disabled={busyAction !== null}
                    className="min-h-[40px] px-4 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {busyAction === 'train_vault' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                    <span>Train on Vault</span>
                  </button>
                </div>
              </div>

              {trainReport && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">Unseen Val Loss</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {trainReport.initialUnseenValLoss.toFixed(4)} →{' '}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {trainReport.finalUnseenValLoss.toFixed(4)}
                        </span>
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">Perplexity</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {trainReport.perplexityBefore.toFixed(1)} → {trainReport.perplexityAfter.toFixed(1)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">Permitted / Excluded</div>
                      <div className="font-bold text-cyan-600 dark:text-cyan-400">
                        {trainReport.eligibleDocCount} docs / {trainReport.excludedRestrictedDocsCount} excluded
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">Checkpoint Saved</div>
                      <div className="font-bold text-slate-900 dark:text-white">{trainReport.checkpointId}</div>
                    </div>
                  </div>

                  <div className="font-mono text-[11px] text-slate-500">
                    Resumed From: {trainReport.resumedFromCheckpoint || 'random'} · Corpus Tokens:{' '}
                    {trainReport.corpusTokensProcessed.toLocaleString()} · Entropy:{' '}
                    {trainReport.statisticalPatterns?.unigramEntropyBits ?? 0} bits
                  </div>

                  {trainReport.honestHardwareNote && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {trainReport.honestHardwareNote}
                    </div>
                  )}

                  <div className="p-3 rounded-lg bg-slate-950 text-cyan-200 font-mono text-[11px] whitespace-pre-wrap">
                    <div className="text-slate-400 mb-1">Post-Training Neural Sample Continuation:</div>
                    {trainReport.sampleContinuation}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: FEDERATION (27+ INDEPENDENT REGIONS & 18-METRIC DASHBOARDS) */}
          {activeTab === 'federation' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      Trillion-Scale Universal Knowledge Federation ({federationReport?.federationSummary?.totalRegisteredRegions ?? 27} Regions)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Preserves HI-UEO ({federationReport?.initialTargetsPreserved?.hiUeoCurrentRecords ?? 0} / 900k target) &amp; HI-UKA ({federationReport?.initialTargetsPreserved?.hiUkaCurrentRecords ?? 0} / 600k target) independently alongside 27+ modular regions.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadFederationReport()}
                    disabled={fedLoading}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${fedLoading ? 'animate-spin' : ''}`} />
                    <span>Audit All Regions</span>
                  </button>
                </div>

                {/* 14-Mode Federated Hybrid Search */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={fedSearchQuery}
                    onChange={(e) => setFedSearchQuery(e.target.value)}
                    placeholder="Hybrid search across Regions 01..27+, HI-UEO, and HI-UKA (multilingual / math / geography)..."
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleFederationSearch()}
                    disabled={fedLoading}
                    className="min-h-[38px] px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Hybrid Search (14 Modes)</span>
                  </button>
                </div>

                {fedSearchRes && (
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 max-h-56 overflow-y-auto">
                    <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                      Hits — Regions: {fedSearchRes.regionHits?.length ?? 0} · HI-UEO: {fedSearchRes.ueoHits?.length ?? 0} · HI-UKA: {fedSearchRes.ukaHits?.length ?? 0} · Interop Bridges: {fedSearchRes.crossRegionLinksMatched?.length ?? 0}
                    </div>
                    {(fedSearchRes.regionHits || []).map((h: any) => (
                      <div key={h.recordId} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                          <span>{h.exactName}</span>
                          <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                            {h.regionId} · {h.knowledgeStatus}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{h.formalDefinition}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Per-Region Selector & Honest 18-Metric Dashboard */}
              {federationReport?.regionDashboards && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-[420px] overflow-y-auto">
                    {(federationReport.regionDashboards || []).map((rd: any) => {
                      const active = selectedRegionId === rd.regionId;
                      return (
                        <button
                          key={rd.regionId}
                          type="button"
                          onClick={() => setSelectedRegionId(rd.regionId)}
                          className={`w-full text-left px-3 py-2.5 border-b border-slate-100 dark:border-slate-800/80 transition-colors cursor-pointer ${
                            active
                              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-900/60 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-[10px]">
                            <span>{rd.regionId}</span>
                            <span>{rd.recordCountsByType.uniqueConcepts + rd.recordCountsByType.structures + rd.recordCountsByType.mechanisms + rd.recordCountsByType.algorithms + rd.recordCountsByType.theories + rd.recordCountsByType.equations + rd.recordCountsByType.scientificObservations + rd.recordCountsByType.unresolvedQuestions} recs</span>
                          </div>
                          <div className="font-semibold text-[11px] truncate mt-0.5">{rd.title}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="md:col-span-2 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-3">
                    {(() => {
                      const d = (federationReport.regionDashboards || []).find((x: any) => x.regionId === selectedRegionId);
                      if (!d) return <div className="text-slate-500">Select a knowledge region to inspect metrics.</div>;
                      return (
                        <>
                          <div>
                            <div className="font-bold text-sm text-slate-900 dark:text-white">{d.title}</div>
                            <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                              Root: {d.storageRoot} {d.coupledLegacySystem ? `· Linked Peer: ${d.coupledLegacySystem}` : ''}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Concepts: <strong>{d.recordCountsByType.uniqueConcepts}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Entities: <strong>{d.recordCountsByType.uniqueEntities}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Structures/Algo: <strong>{d.recordCountsByType.structures + d.recordCountsByType.algorithms}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Theories/Eqs: <strong>{d.recordCountsByType.theories + d.recordCountsByType.equations}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Formal Proofs: <strong>{d.recordCountsByType.mathematicalProofs}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Observations: <strong>{d.recordCountsByType.scientificObservations}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Claims/Evidence: <strong>{d.recordCountsByType.evidenceSupportedClaims}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Relationships: <strong>{d.recordCountsByType.relationships}</strong></div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">Open Questions: <strong>{d.recordCountsByType.unresolvedQuestions}</strong></div>
                          </div>

                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            Verified: <strong>{d.verificationAndQuality.verifiedRecords}</strong> · Review Required: <strong>{d.verificationAndQuality.recordsRequiringReview}</strong> · Duplicates Blocked: <strong>{d.verificationAndQuality.duplicateCandidatesBlocked}</strong> · Safety Blocked: <strong>{d.verificationAndQuality.safetyBlockedCount}</strong>
                          </div>

                          <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5">
                            {d.honestAssessmentNote}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

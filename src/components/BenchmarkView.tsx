/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 699-Domain Intelligence Benchmark & Persistent Evaluation Suite
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  HelpCircle,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Zap
} from 'lucide-react';
import { AIEcosystemService } from '../services/aiEcosystemService';
import { MarkdownRenderer } from './MarkdownRenderer';
import {
  BenchmarkCatalogInfo,
  BenchmarkDomainId,
  BenchmarkQuestion,
  BenchmarkRunRecord,
  BenchmarkRunSummary
} from '../benchmark/types';

interface BenchmarkViewProps {
  aiService: AIEcosystemService;
  onNavigateHome: () => void;
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({ aiService, onNavigateHome }) => {
  const [catalog, setCatalog] = useState<BenchmarkCatalogInfo | null>(null);
  const [runs, setRuns] = useState<BenchmarkRunRecord[]>([]);
  const [activeRun, setActiveRun] = useState<BenchmarkRunRecord | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [runningBatch, setRunningBatch] = useState(false);
  const [creatingRun, setCreatingRun] = useState(false);
  const [selectedDomainFilter, setSelectedDomainFilter] = useState<string>('all');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'inspector' | 'history'>('dashboard');

  const fetchCatalogAndRuns = async () => {
    try {
      setLoadingCatalog(true);
      const [catRes, runsRes] = await Promise.all([
        fetch('/api/benchmark/catalog').then((r) => r.json()),
        fetch('/api/benchmark/runs').then((r) => r.json())
      ]);
      if (catRes) setCatalog(catRes);
      if (runsRes && Array.isArray(runsRes.runs)) {
        setRuns(runsRes.runs);
        if (runsRes.runs.length > 0 && !activeRun) {
          setActiveRun(runsRes.runs[0]);
        }
      }
    } catch (e) {
      console.error('Failed to load benchmark data', e);
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    fetchCatalogAndRuns();
  }, []);

  const handleCreateRun = async (mode: 'full_699' | 'unseen_retest') => {
    setCreatingRun(true);
    try {
      const res = await fetch('/api/benchmark/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, batchSize: 25 })
      }).then((r) => r.json());
      if (res && res.run) {
        setRuns((prev) => [res.run, ...prev]);
        setActiveRun(res.run);
      }
    } catch (e) {
      console.error('Failed to create run', e);
    } finally {
      setCreatingRun(false);
    }
  };

  const handleRunNextBatch = async () => {
    if (!activeRun || runningBatch || activeRun.status === 'completed') return;
    setRunningBatch(true);
    try {
      const res = await fetch(`/api/benchmark/runs/${activeRun.id}/next-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batchSize: 25 })
      }).then((r) => r.json());
      if (res && res.run) {
        setActiveRun(res.run);
        setRuns((prev) => prev.map((r) => (r.id === res.run.id ? res.run : r)));
      }
    } catch (e) {
      console.error('Failed to run next batch', e);
    } finally {
      setRunningBatch(false);
    }
  };

  const handleDeleteRun = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await fetch(`/api/benchmark/runs/${id}`, { method: 'DELETE' });
      setRuns((prev) => prev.filter((r) => r.id !== id));
      if (activeRun?.id === id) {
        const remaining = runs.filter((r) => r.id !== id);
        setActiveRun(remaining[0] || null);
      }
    } catch {}
  };

  const summary = activeRun ? {
    evaluatedCount: activeRun.evaluatedCount,
    totalCount: activeRun.totalQuestions,
    meanAccuracy: activeRun.overallScores.accuracy,
    meanReasoning: activeRun.overallScores.reasoning,
    meanCompleteness: activeRun.overallScores.completeness,
    meanUncertaintyHandling: activeRun.overallScores.uncertaintyHandling,
    domainStats: activeRun.domainStats,
    weakRecommendations: activeRun.weakDomains.map((w) => ({
      domainName: w.domainName,
      score: w.overallScore,
      recommendation: w.recommendation
    }))
  } : null;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070b14] dark:text-slate-100 overflow-x-hidden">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#090e1a]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateHome}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Home</span>
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-500" />
                <span>HI 699-Question Intelligence Benchmark</span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <nav className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'dashboard'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('inspector')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'inspector'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Response Inspector
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'history'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Runs ({runs.length})
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Diagnostic Disclaimer Banner */}
      <div className="bg-cyan-500/10 border-b border-cyan-500/20 px-4 py-2.5 text-xs text-cyan-800 dark:text-cyan-200 flex items-center justify-center gap-2 text-center">
        <Sparkles className="w-4 h-4 text-cyan-500 shrink-0" />
        <span>
          <strong>Diagnostic Evaluation Suite:</strong> Measures Accuracy, Reasoning, Completeness &amp; Uncertainty Handling across 699 unique questions in 20 domains. Does NOT perform automatic model training or claim weight learning.
        </span>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Controls Bar */}
        <section className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-slate-500 uppercase tracking-wider">
              Active Evaluation Run
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{activeRun ? activeRun.label : 'No Active Run Selected'}</span>
              {activeRun && (
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full uppercase ${
                    activeRun.status === 'completed'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400'
                  }`}
                >
                  {activeRun.status}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleCreateRun('full_699')}
              disabled={creatingRun || runningBatch}
              className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {creatingRun ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>New Full 699-Question Run</span>
            </button>

            <button
              type="button"
              onClick={() => handleCreateRun('unseen_retest')}
              disabled={creatingRun || runningBatch}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-500" />
              <span>Start Unseen Retest (25 New)</span>
            </button>

            {activeRun && activeRun.status !== 'completed' && (
              <button
                type="button"
                onClick={handleRunNextBatch}
                disabled={runningBatch}
                className="min-h-[40px] px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {runningBatch ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                <span>Run Next Batch ({activeRun.batchSize || 25})</span>
              </button>
            )}
          </div>
        </section>

        {activeTab === 'dashboard' && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <Target className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Evaluated / Total</span>
                </div>
                <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
                  {summary ? `${summary.evaluatedCount} / ${summary.totalCount}` : '0 / 699'}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {summary ? `${Math.round((summary.evaluatedCount / summary.totalCount) * 100)}% complete` : '0%'}
                </div>
              </div>

              <div className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Mean Accuracy</span>
                </div>
                <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                  {summary ? `${summary.meanAccuracy.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Exact math &amp; rubric score</div>
              </div>

              <div className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <BarChart3 className="w-3.5 h-3.5 text-sky-500" />
                  <span>Mean Reasoning</span>
                </div>
                <div className="text-2xl font-bold font-mono text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
                  {summary ? `${summary.meanReasoning.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Step-by-step logic audit</div>
              </div>

              <div className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-purple-500" />
                  <span>Completeness</span>
                </div>
                <div className="text-2xl font-bold font-mono text-purple-600 dark:text-purple-400 mt-1 tabular-nums">
                  {summary ? `${summary.meanCompleteness.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Answer depth check</div>
              </div>

              <div className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 col-span-2 sm:col-span-1">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                  <span>Uncertainty Handling</span>
                </div>
                <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                  {summary ? `${summary.meanUncertaintyHandling.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Epistemic calibration</div>
              </div>
            </div>

            {/* 20-Domain Performance Matrix & Recommendations */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Domain Performance */}
              <div className="lg:col-span-8 bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    20 Knowledge Domain Performance Matrix
                  </h2>
                  <span className="text-xs text-slate-500 font-mono">
                    {catalog ? `${catalog.domainCount} Domains · 699 Total Items` : ''}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 overflow-y-auto max-h-[500px]">
                  {summary &&
                    Object.values(summary.domainStats).map((stat) => (
                      <div
                        key={stat.domainId}
                        onClick={() => {
                          setSelectedDomainFilter(stat.domainId);
                          setActiveTab('inspector');
                        }}
                        className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-900/60 px-2 rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 dark:text-white capitalize">
                            {stat.domainName.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            Evaluated: {stat.evaluatedCount} / {stat.targetCount} items
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="w-28 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-cyan-500"
                              style={{ width: `${Math.max(4, stat.accuracy)}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200 w-12 text-right">
                            {stat.accuracy.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Weak Domains & Targeted Recommendations */}
              <div className="lg:col-span-4 bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Weak Domains &amp; Recommendations
                </h2>
                <div className="space-y-3">
                  {summary && summary.weakRecommendations.length > 0 ? (
                    summary.weakRecommendations.map((rec, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs"
                      >
                        <div className="font-bold text-slate-900 dark:text-white capitalize flex items-center justify-between">
                          <span>{rec.domainName.replace(/_/g, ' ')}</span>
                          <span className="font-mono text-amber-500 font-bold">
                            Score: {rec.score.toFixed(1)}%
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          {rec.recommendation}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500 py-6 text-center">
                      Run benchmark batches above to identify weak domains and generate targeted engineering recommendations.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'inspector' && (
          <div className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Question &amp; Verbatim Response Inspector
              </h2>
              <div className="flex items-center gap-2">
                <select
                  value={selectedDomainFilter}
                  onChange={(e) => setSelectedDomainFilter(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All 20 Domains</option>
                  {catalog?.domains.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedTypeFilter}
                  onChange={(e) => setSelectedTypeFilter(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Question Types</option>
                  <option value="factual">Factual</option>
                  <option value="conceptual">Conceptual</option>
                  <option value="reasoning">Reasoning</option>
                  <option value="calculation">Calculation</option>
                  <option value="application">Application</option>
                  <option value="cross_domain">Cross-Domain</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 overflow-y-auto max-h-[600px] space-y-4">
              {activeRun && activeRun.results.length > 0 ? (
                activeRun.results
                  .filter((r) => selectedDomainFilter === 'all' || r.domainId === selectedDomainFilter)
                  .map((resItem) => (
                    <div key={resItem.questionId} className="pt-4 first:pt-0 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 capitalize">
                            {resItem.domainId.replace(/_/g, ' ')} · {resItem.questionType}
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                            {resItem.prompt}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-xs tabular-nums">
                          <span
                            className={`px-2 py-0.5 rounded ${
                              resItem.scores.accuracy >= 80
                                ? 'bg-emerald-500/15 text-emerald-600'
                                : 'bg-amber-500/15 text-amber-600'
                            }`}
                          >
                            Acc: {resItem.scores.accuracy}%
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1">
                          <div className="font-semibold text-slate-500 uppercase text-[10px] font-mono">
                            Verbatim HI Response
                          </div>
                          <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                            {resItem.hiResponse || '(Not yet evaluated)'}
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1">
                          <div className="font-semibold text-slate-500 uppercase text-[10px] font-mono">
                            Verified Reference Answer
                          </div>
                          <div className="text-emerald-700 dark:text-emerald-300 font-mono">
                            {resItem.referenceAnswer}
                          </div>
                          {resItem.evaluatorNotes && (
                            <div className="text-slate-500 italic mt-1">
                              Note: {resItem.evaluatorNotes}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
              ) : (
                <div className="text-center py-12 text-slate-500 text-xs">
                  No evaluated items in current run. Click &quot;Run Next Batch&quot; above to start evaluating questions.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="bg-white dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Evaluation Runs History
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {runs.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setActiveRun(r)}
                  className={`py-3.5 flex items-center justify-between gap-4 px-3 rounded-xl cursor-pointer transition-colors ${
                    activeRun?.id === r.id
                      ? 'bg-cyan-500/10 border border-cyan-500/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{r.label}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        ({r.mode})
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {new Date(r.createdAt).toLocaleString()} · Evaluated: {r.evaluatedCount} / {r.totalQuestions} · Acc: {r.overallScores.accuracy.toFixed(1)}%
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => handleDeleteRun(r.id, e)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

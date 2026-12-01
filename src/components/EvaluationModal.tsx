/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Search Quality Evaluation & Acceptance Test Benchmark Suite
 */

import React, { useState } from 'react';
import { X, Play, ShieldCheck, CheckCircle2, AlertCircle, Clock, Zap, Target } from 'lucide-react';
import { searchService } from '../services/searchService';
import { SystemQualityReport } from '../engine/types';

interface EvaluationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectQuery?: (q: string) => void;
}

export const EvaluationModal: React.FC<EvaluationModalProps> = ({
  isOpen,
  onClose,
  onSelectQuery
}) => {
  const [isRunning, setIsRunning] = useState(false);
  const [report, setReport] = useState<SystemQualityReport | null>(null);

  const handleRunEvaluation = async () => {
    setIsRunning(true);
    try {
      const rep = await searchService.runEvaluationSuite();
      setReport(rep);
    } finally {
      setIsRunning(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                HI Search Quality Evaluation Lab
              </h2>
              <p className="text-xs text-slate-400">
                Phase 1 & Phase 8 Acceptance Testing: Precision@5, NDCG@10, MRR & Latency
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleRunEvaluation}
              disabled={isRunning}
              className="px-4 py-2 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm shadow-cyan-400/20"
            >
              <Play className={`w-3.5 h-3.5 fill-current ${isRunning ? 'animate-spin' : ''}`} />
              <span>{isRunning ? 'Evaluating 10 Queries...' : 'Run All 10 Acceptance Tests'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          {report ? (
            <>
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center gap-1">
                    <Target className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Mean Precision@5</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-cyan-400 mt-1">
                    {Math.round(report.meanPrecisionAt5 * 100)}%
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Top-5 relevant ratio</div>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Mean NDCG@10</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                    {report.meanNDCGAt10}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Ranking quality gain</div>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-sky-400" />
                    <span>Mean Reciprocal Rank</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-sky-400 mt-1">
                    {report.meanReciprocalRank}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">1 / rank of first relevant doc</div>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Avg Retrieval Latency</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-amber-400 mt-1">
                    {report.avgLatencyMs}ms
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Full 15-stage pipeline</div>
                </div>
              </div>

              {/* Acceptance Queries Table */}
              <div>
                <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  10 Acceptance Test Queries Evaluation Matrix
                </div>
                <div className="border border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-800/80 bg-slate-950/60 text-xs">
                  <div className="grid grid-cols-12 gap-2 p-3 font-semibold text-slate-400 bg-slate-950">
                    <div className="col-span-6">Benchmark Query</div>
                    <div className="col-span-2 text-right">P@5</div>
                    <div className="col-span-2 text-right">NDCG@10</div>
                    <div className="col-span-1 text-right">Latency</div>
                    <div className="col-span-1 text-center">Status</div>
                  </div>

                  {report.evaluations.map((ev, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        if (onSelectQuery) {
                          onSelectQuery(ev.query);
                          onClose();
                        }
                      }}
                      className="grid grid-cols-12 gap-2 p-3 items-center hover:bg-slate-900 transition-colors cursor-pointer"
                    >
                      <div className="col-span-6 font-medium text-slate-200 truncate flex items-center gap-2">
                        <span className="text-slate-500 font-mono text-[10px]">{idx + 1}.</span>
                        <span className="hover:text-cyan-300 transition-colors truncate">{ev.query}</span>
                      </div>
                      <div className="col-span-2 text-right font-mono text-slate-300">
                        {Math.round(ev.precisionAt5 * 100)}%
                      </div>
                      <div className="col-span-2 text-right font-mono text-emerald-400">
                        {ev.ndcgAt10}
                      </div>
                      <div className="col-span-1 text-right font-mono text-slate-400">
                        {ev.retrievalLatencyMs}ms
                      </div>
                      <div className="col-span-1 flex justify-center">
                        {ev.passedSanityCheck ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-rose-400">
                            <AlertCircle className="w-3.5 h-3.5" />
                            FAIL
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-12 space-y-4">
              <div className="w-12 h-12 rounded-xl bg-slate-800 mx-auto flex items-center justify-center text-slate-400">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-200">
                  Automated Search Evaluation Suite
                </h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                  Run the 10 acceptance benchmarks specified in Phase 8 to evaluate ranking quality, precision, NDCG, and latency across the 15 search subsystems.
                </p>
              </div>
              <button
                onClick={handleRunEvaluation}
                disabled={isRunning}
                className="px-5 py-2.5 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm rounded-lg transition-colors cursor-pointer inline-flex items-center gap-2 shadow-md shadow-cyan-400/20"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Execute Benchmark Suite</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

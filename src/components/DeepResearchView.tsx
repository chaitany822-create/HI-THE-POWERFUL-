/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — 9-Step Deep Research Report View
 */

import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Layers
} from 'lucide-react';
import { DeepResearchReport } from '../engine/types';

interface DeepResearchViewProps {
  report: DeepResearchReport;
}

export const DeepResearchView: React.FC<DeepResearchViewProps> = ({ report }) => {
  const [showSteps, setShowSteps] = useState(false);

  return (
    <div className="space-y-6">
      {/* Verification & Workflow Header */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#0b1120]/95 border border-cyan-500/35 shadow-sm dark:shadow-[0_0_32px_-12px_rgba(6,182,212,0.35)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              <BookOpenCheck className="w-4 h-4" />
              <span>HI Deep Research Synthesis · 9-Step Pipeline</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">{report.query}</h2>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
            <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
              Consensus {report.verificationSummary.consensusScore}%
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
              {report.verificationSummary.totalSourcesReviewed} Sources · {report.totalLatencyMs}ms
            </div>
          </div>
        </div>

        {/* Sub-questions analyzed */}
        {report.subQuestions.length > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Sub-Questions Investigated
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {report.subQuestions.map((sq, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2"
                >
                  <span className="text-slate-800 dark:text-slate-200">{sq.question}</span>
                  <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400 shrink-0 tabular-nums">
                    {sq.findingsCount} hits
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowSteps((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{showSteps ? 'Hide 9-Step Execution Log' : 'Inspect 9-Step Research Execution Log'}</span>
          {showSteps ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {showSteps && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            {report.workflowSteps.map((ws) => (
              <div
                key={ws.step}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-[11px]"
              >
                <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                  <span>
                    {ws.step}. {ws.title}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">{ws.durationMs}ms</span>
                </div>
                <div className="text-slate-600 dark:text-slate-400 mt-1">{ws.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Explicit Unverified Notice if Applicable */}
      {report.verificationSummary.unverifiedNote && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{report.verificationSummary.unverifiedNote}</span>
        </div>
      )}

      {/* Conflicting Claims Detected */}
      {report.conflictingClaims.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/60 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>Cross-Source Discrepancies Flagged</span>
          </div>
          {report.conflictingClaims.map((c, idx) => (
            <div key={idx} className="text-xs space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">{c.claim}</div>
              {c.perspectives.map((p, pIdx) => (
                <div key={pIdx} className="pl-3 border-l-2 border-amber-400/60 text-slate-700 dark:text-slate-300">
                  <span>{p.viewpoint}</span>
                  <span className="text-slate-500 ml-1">({p.sources.join(', ')})</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 7 Structured Report Sections */}
      <div className="space-y-4">
        {report.sections.map((section) => (
          <section
            key={section.key}
            className="p-5 rounded-2xl bg-white dark:bg-[#0b1120]/85 border border-slate-200 dark:border-slate-800/90 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-cyan-300">{section.heading}</h3>
              {section.citationIndices.length > 0 && (
                <span className="text-[11px] font-mono text-slate-500">
                  Cited: {section.citationIndices.map((i) => `[${i}]`).join(' ')}
                </span>
              )}
            </div>
            <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {section.content}
            </div>
          </section>
        ))}
      </div>

      {/* Real References List */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#0b1120]/90 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
          <span>Verified References ({report.references.length})</span>
        </div>

        {report.references.length === 0 ? (
          <div className="text-xs text-slate-500">No external citations met verification criteria for this report.</div>
        ) : (
          <ol className="space-y-2 text-xs">
            {report.references.map((ref) => (
              <li
                key={ref.index}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    <span className="font-mono text-cyan-600 dark:text-cyan-400 mr-1.5">[{ref.index}]</span>
                    <a
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline inline-flex items-center gap-1"
                    >
                      <span>{ref.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate font-mono">
                    {ref.publisher} {ref.publishedAt ? `· ${ref.publishedAt}` : ''}{' '}
                    {ref.doi ? `· DOI: ${ref.doi}` : ''}
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase text-slate-500 shrink-0">{ref.category}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Search-Grounded Generative AI Response View
 * Displays grounded answer, claim-level citations, PARDA verification ratings,
 * evidence bundle, contradiction resolution, and provider transparency badge.
 */

import React from 'react';
import {
  Sparkles,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
  Cpu,
  Layers,
  CheckCircle2,
  GitCompare,
  FileText
} from 'lucide-react';
import { GroundedAnswerResult } from '../gre/searchGroundedPipeline';

interface GroundedResultViewProps {
  result: GroundedAnswerResult;
  onFollowUpQuery?: (query: string) => void;
}

export const GroundedResultView: React.FC<GroundedResultViewProps> = ({
  result,
  onFollowUpQuery
}) => {
  const {
    groundedAnswer,
    citations,
    evidenceBundle,
    providerUsed,
    modelUsed,
    pardaConfidence,
    searchMode,
    timings,
    totalLatencyMs
  } = result;

  // Formatter for markdown, citations, lists, and code blocks
  const renderFormattedText = (rawText: string) => {
    const lines = rawText.split('\n');
    let inCodeBlock = false;
    let codeLanguage = '';
    let codeBuffer: string[] = [];

    const elements: React.ReactNode[] = [];

    lines.forEach((line, idx) => {
      if (line.startsWith('```')) {
        if (inCodeBlock) {
          // Close codeblock
          inCodeBlock = false;
          const codeContent = codeBuffer.join('\n');
          codeBuffer = [];
          elements.push(
            <div key={`code_${idx}`} className="my-3 p-4 bg-slate-950 border border-slate-800 rounded-lg font-mono text-xs overflow-x-auto text-cyan-300">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-2 font-semibold flex justify-between">
                <span>{codeLanguage || 'code'}</span>
                <span>PyTorch / Python Kernel</span>
              </div>
              <pre>{codeContent}</pre>
            </div>
          );
        } else {
          inCodeBlock = true;
          codeLanguage = line.slice(3).trim();
        }
        return;
      }

      if (inCodeBlock) {
        codeBuffer.push(line);
        return;
      }

      if (!line.trim()) {
        elements.push(<div key={`sp_${idx}`} className="h-2" />);
        return;
      }

      // Headers ### or ####
      if (line.startsWith('#### ')) {
        elements.push(
          <h4 key={`h4_${idx}`} className="text-base font-bold text-cyan-300 mt-4 mb-2">
            {line.replace(/^####\s*/, '')}
          </h4>
        );
        return;
      }
      if (line.startsWith('### ')) {
        elements.push(
          <h3 key={`h3_${idx}`} className="text-lg font-bold text-white mt-4 mb-2 pb-1 border-b border-slate-800">
            {line.replace(/^###\s*/, '')}
          </h3>
        );
        return;
      }

      // Bullets
      if (line.trim().startsWith('•') || line.trim().startsWith('-')) {
        elements.push(
          <div key={`bullet_${idx}`} className="flex items-start gap-2 pl-2 my-1">
            <span className="text-cyan-400 font-bold">•</span>
            <div className="flex-1">{renderLineWithCitations(line.replace(/^[•-]\s*/, ''))}</div>
          </div>
        );
        return;
      }

      // Numbered
      if (/^\d+\.\s/.test(line.trim())) {
        elements.push(
          <div key={`num_${idx}`} className="flex items-start gap-2 pl-2 my-1">
            <span className="text-cyan-400 font-mono font-medium">{line.match(/^\d+\./)?.[0]}</span>
            <div className="flex-1">{renderLineWithCitations(line.replace(/^\d+\.\s*/, ''))}</div>
          </div>
        );
        return;
      }

      elements.push(<div key={`p_${idx}`} className="my-1.5">{renderLineWithCitations(line)}</div>);
    });

    return <div className="space-y-1 text-slate-200 leading-relaxed text-[15px]">{elements}</div>;
  };

  const renderLineWithCitations = (lineStr: string) => {
    const parts = lineStr.split(/(\*\*.*?\*\*|\[\d+\])/g);

    return parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={pIdx} className="font-semibold text-slate-100">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (/^\[\d+\]$/.test(part)) {
        const citeIndex = parseInt(part.slice(1, -1), 10);
        const citation = citations.find(c => c.index === citeIndex);
        if (citation) {
          return (
            <a
              key={pIdx}
              href={citation.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${citation.title} (${citation.url})`}
              className="inline-flex items-center justify-center mx-0.5 px-1.5 py-0.2 bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-800/80 rounded text-[11px] font-mono hover:text-white transition-colors cursor-pointer"
            >
              {citeIndex}
            </a>
          );
        }
      }
      return <span key={pIdx}>{part}</span>;
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Metadata Card */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 flex items-center justify-center text-cyan-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-white">HI Search-Grounded Generative Answer</span>
                <span className="px-2 py-0.5 bg-cyan-950 border border-cyan-800 rounded text-[11px] font-mono text-cyan-300 uppercase">
                  {searchMode} Mode
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Synthesized across 13 integration stages with claim-level attribution
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            {/* Provider Transparency */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-950 border border-slate-800 rounded-md text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Model:</span>
              <span className="text-cyan-300 font-semibold">{modelUsed}</span>
            </div>

            {/* PARDA Rating */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-950/60 border border-emerald-800/80 rounded-md text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>PARDA Rating:</span>
              <span className="font-bold">{pardaConfidence}%</span>
            </div>
          </div>
        </div>

        {/* Insufficient Evidence Warning Box */}
        {evidenceBundle.insufficientEvidence.isInsufficient && (
          <div className="mt-4 p-4 bg-amber-950/40 border border-amber-800/80 rounded-lg text-xs text-amber-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-amber-300">Epistemic Limit & Insufficient Evidence Notice</div>
              <p>{evidenceBundle.insufficientEvidence.limitationNotice}</p>
            </div>
          </div>
        )}

        {/* Contradictions & Discrepancies Box */}
        {evidenceBundle.contradictions.length > 0 && (
          <div className="mt-4 p-4 bg-sky-950/40 border border-sky-800/80 rounded-lg text-xs text-sky-200 flex items-start gap-3">
            <GitCompare className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sky-300">Contradiction Resolution & Discrepancy Analysis</div>
              <p>{evidenceBundle.contradictions[0].description}</p>
            </div>
          </div>
        )}

        {/* Generated Answer Content */}
        <div className="mt-4">
          {renderFormattedText(groundedAnswer)}
        </div>

        {/* Claim-Level Citations Grid */}
        {citations.length > 0 && (
          <div className="mt-6 pt-4 border-t border-slate-800">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>Claim-Level Grounded Sources ({citations.length})</span>
              <span className="text-slate-500 font-mono normal-case">Zero Hallucination Attribution</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {citations.map((c) => (
                <a
                  key={c.index}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 bg-slate-950/80 hover:bg-slate-950 border border-slate-800/80 hover:border-cyan-500/50 text-slate-300 hover:text-cyan-300 rounded-lg flex items-center justify-between transition-colors group"
                >
                  <div className="flex items-center gap-2.5 truncate pr-2">
                    <span className="w-5 h-5 rounded bg-cyan-950 border border-cyan-800 text-cyan-400 font-mono text-[11px] flex items-center justify-center shrink-0">
                      {c.index}
                    </span>
                    <div className="truncate">
                      <div className="font-medium truncate group-hover:text-cyan-300">{c.title}</div>
                      <div className="text-[10px] text-slate-500 font-mono truncate">{c.source}</div>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Pipeline Stage Latency Breakdown */}
      <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800 text-xs font-mono">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="font-semibold text-cyan-300 flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            <span>13-Stage Grounded Pipeline Timing Trace</span>
          </div>
          <span className="text-slate-400">Total: {totalLatencyMs}ms</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-[11px]">
          {timings.map((t, idx) => (
            <div key={idx} className="p-2 bg-slate-950/60 rounded border border-slate-800/60 flex justify-between items-center">
              <span className="text-slate-300 truncate pr-2">{t.stage}</span>
              <span className="text-cyan-400 shrink-0">{t.durationMs}ms</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

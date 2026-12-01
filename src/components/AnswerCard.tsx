/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Grounded Answer Synthesis Display
 */

import React from 'react';
import { Sparkles, ExternalLink, CheckCircle2 } from 'lucide-react';

interface AnswerCardProps {
  answer: {
    text: string;
    citations: { docId: string; title: string; url: string; index: number }[];
    confidence: number;
    synthesizedFromSources: number;
  };
}

export const AnswerCard: React.FC<AnswerCardProps> = ({ answer }) => {
  // Render text with clickable citation badges
  const renderFormattedText = (rawText: string) => {
    // Process markdown-like tables, bold text, bullet points
    const lines = rawText.split('\n');
    return (
      <div className="space-y-3 text-slate-200 leading-relaxed text-[15px]">
        {lines.map((line, idx) => {
          if (!line.trim()) return <div key={idx} className="h-1" />;

          // Table header or row detection
          if (line.includes('|')) {
            const cells = line.split('|').filter((_, cIdx, arr) => cIdx > 0 && cIdx < arr.length - 1);
            if (line.includes('---')) {
              return null; // separator row
            }
            return (
              <div key={idx} className="grid grid-cols-3 gap-2 p-2 bg-slate-900/60 rounded border border-slate-800 text-xs font-mono">
                {cells.map((cell, cIdx) => (
                  <div key={cIdx} className="overflow-hidden truncate font-medium text-slate-300">
                    {cell.trim()}
                  </div>
                ))}
              </div>
            );
          }

          // Bullet points
          if (line.trim().startsWith('•') || line.trim().startsWith('-')) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-2">
                <span className="text-cyan-400 font-bold">•</span>
                <div className="flex-1">
                  {renderLineWithCitations(line.replace(/^[•-]\s*/, ''))}
                </div>
              </div>
            );
          }

          // Numbered list
          if (/^\d+\.\s/.test(line.trim())) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-2">
                <span className="text-cyan-400 font-mono font-medium">{line.match(/^\d+\./)?.[0]}</span>
                <div className="flex-1">
                  {renderLineWithCitations(line.replace(/^\d+\.\s*/, ''))}
                </div>
              </div>
            );
          }

          return <div key={idx}>{renderLineWithCitations(line)}</div>;
        })}
      </div>
    );
  };

  const renderLineWithCitations = (lineStr: string) => {
    // Replace markdown bold **bold**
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
        const citation = answer.citations.find(c => c.index === citeIndex);
        if (citation) {
          return (
            <a
              key={pIdx}
              href={citation.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${citation.title} (${citation.url})`}
              className="inline-flex items-center justify-center mx-0.5 px-1.5 py-0.2 bg-cyan-950/70 hover:bg-cyan-900 text-cyan-300 border border-cyan-800/80 rounded text-[11px] font-mono hover:text-white transition-colors cursor-pointer"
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
    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 mb-6 shadow-sm">
      <div className="flex items-center justify-between gap-4 mb-3 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-md bg-cyan-500/10 flex items-center justify-center text-cyan-400">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <span className="text-sm font-semibold text-slate-200">
            HI Search Synthesized Answer
          </span>
          <span className="text-xs text-slate-500">·</span>
          <span className="text-xs text-slate-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Verified against {answer.synthesizedFromSources} independent sources
          </span>
        </div>

        <div className="text-xs font-mono text-cyan-400">
          Confidence {Math.round(answer.confidence * 100)}%
        </div>
      </div>

      <div className="mt-2">
        {renderFormattedText(answer.text)}
      </div>

      {/* Citations Footer */}
      {answer.citations.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-800/60 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Grounded Sources:</span>
          {answer.citations.map((c) => (
            <a
              key={c.index}
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-cyan-300 border border-slate-700/60 rounded-md transition-colors truncate max-w-[260px]"
            >
              <span className="font-mono text-cyan-400 text-[10px]">[{c.index}]</span>
              <span className="truncate">{c.title}</span>
              <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
};

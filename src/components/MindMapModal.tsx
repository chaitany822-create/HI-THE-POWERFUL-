/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Interactive Mind Map Modal
 */

import React from 'react';
import { X, Network, Search } from 'lucide-react';
import { DeepResearchReport, UnifiedPipelineResult } from '../engine/types';

interface MindMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  query: string;
  searchResult: UnifiedPipelineResult | null;
  deepReport: DeepResearchReport | null;
  onSelectBranchQuery: (q: string) => void;
}

export const MindMapModal: React.FC<MindMapModalProps> = ({
  isOpen,
  onClose,
  query,
  searchResult,
  deepReport,
  onSelectBranchQuery
}) => {
  if (!isOpen) return null;

  const branches: Array<{ title: string; subtitle: string; queryText: string; color: string }> = [];

  if (deepReport && deepReport.subQuestions.length > 0) {
    const palette = ['#22d3ee', '#38bdf8', '#a855f7', '#10b981', '#f59e0b', '#ec4899'];
    deepReport.subQuestions.forEach((sq, i) => {
      branches.push({
        title: sq.question.slice(0, 34),
        subtitle: `${sq.findingsCount} cited findings`,
        queryText: sq.question,
        color: palette[i % palette.length]
      });
    });
  }

  if (searchResult) {
    const palette = ['#22d3ee', '#38bdf8', '#a855f7', '#10b981', '#f59e0b', '#ec4899'];
    for (const ent of searchResult.recognizedEntities.slice(0, 3)) {
      if (branches.length >= 6) break;
      branches.push({
        title: ent.name,
        subtitle: ent.category,
        queryText: ent.name,
        color: palette[branches.length % palette.length]
      });
    }
    for (const rel of searchResult.relatedSearches.slice(0, 4)) {
      if (branches.length >= 6) break;
      if (!branches.some((b) => b.title.toLowerCase() === rel.toLowerCase())) {
        branches.push({
          title: rel.slice(0, 32),
          subtitle: 'Related Exploration',
          queryText: rel,
          color: palette[branches.length % palette.length]
        });
      }
    }
    for (const r of searchResult.results.slice(0, 3)) {
      if (branches.length >= 6) break;
      branches.push({
        title: r.document.title.slice(0, 30),
        subtitle: r.document.verification?.publisher || r.document.source,
        queryText: r.document.title,
        color: palette[branches.length % palette.length]
      });
    }
  }

  const cx = 360;
  const cy = 220;
  const rx = 225;
  const ry = 145;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-cyan-500/35 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Network className="w-5 h-5 text-cyan-500 dark:text-cyan-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">HI Interactive Mind Map</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any branch concept to launch a focused search query
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close mind map"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-auto flex-1 bg-slate-50 dark:bg-[#050811]">
          {branches.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Run a search or Deep Research query first to generate a live Mind Map.
            </div>
          ) : (
            <svg viewBox="0 0 720 440" className="w-full h-auto max-h-[60vh]">
              {branches.map((br, idx) => {
                const angle = (idx / branches.length) * Math.PI * 2 - Math.PI / 2;
                const bx = cx + Math.cos(angle) * rx;
                const by = cy + Math.sin(angle) * ry;
                return (
                  <g
                    key={`${br.title}-${idx}`}
                    onClick={() => {
                      onSelectBranchQuery(br.queryText);
                      onClose();
                    }}
                    className="cursor-pointer group"
                  >
                    <path
                      d={`M ${cx} ${cy} Q ${(cx + bx) / 2} ${cy} ${bx} ${by}`}
                      fill="none"
                      stroke={br.color}
                      strokeOpacity={0.45}
                      strokeWidth={2}
                    />
                    <rect
                      x={bx - 88}
                      y={by - 26}
                      width={176}
                      height={52}
                      rx={12}
                      className="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700 group-hover:stroke-cyan-400"
                      strokeWidth={1.6}
                    />
                    <text
                      x={bx}
                      y={by - 4}
                      textAnchor="middle"
                      className="fill-slate-900 dark:fill-slate-100 text-[11px] font-semibold"
                    >
                      {br.title.length > 24 ? br.title.slice(0, 23) + '…' : br.title}
                    </text>
                    <text
                      x={bx}
                      y={by + 14}
                      textAnchor="middle"
                      fill={br.color}
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {br.subtitle.slice(0, 24)}
                    </text>
                  </g>
                );
              })}

              {/* Center Topic Hub */}
              <rect
                x={cx - 95}
                y={cy - 30}
                width={190}
                height={60}
                rx={16}
                fill="#0891b2"
                stroke="#67e8f9"
                strokeWidth={2}
              />
              <text x={cx} y={cy + 4} textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="700">
                {(query || 'HI Search').slice(0, 22)}
              </text>
            </svg>
          )}

          {branches.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 justify-center">
              {branches.map((br, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    onSelectBranchQuery(br.queryText);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-cyan-500 text-xs text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3 h-3 text-cyan-500" />
                  <span>{br.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

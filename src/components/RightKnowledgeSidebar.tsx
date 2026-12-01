/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Right Sidebar: Interactive Knowledge Graph + Quick Information Panel
 */

import React from 'react';
import {
  Network,
  Info,
  ExternalLink,
  CheckCircle2,
  Clock,
  Tag,
  Sparkles,
  AlertTriangle
} from 'lucide-react';
import { UnifiedPipelineResult } from '../engine/types';

interface RightKnowledgeSidebarProps {
  searchResult: UnifiedPipelineResult;
  onSelectEntity: (entityQuery: string) => void;
  onOpenFullGraphModal: () => void;
}

export const RightKnowledgeSidebar: React.FC<RightKnowledgeSidebarProps> = ({
  searchResult,
  onSelectEntity,
  onOpenFullGraphModal
}) => {
  const panelEntity = searchResult.knowledgePanel || searchResult.recognizedEntities[0];

  // Build interactive radial graph from real retrieved entities, related topics & top sources
  const centerLabel = panelEntity?.name || searchResult.query;
  const satelliteLabels: Array<{ label: string; relation: string; kind: 'entity' | 'related' }> = [];

  if (panelEntity?.relatedEntities?.length) {
    for (const rel of panelEntity.relatedEntities.slice(0, 4)) {
      const cleanName = rel.entityId.replace(/^ent_/, '').replace(/_/g, ' ');
      satelliteLabels.push({
        label: cleanName.replace(/\b\w/g, (c) => c.toUpperCase()),
        relation: rel.relation.replace(/_/g, ' '),
        kind: 'entity'
      });
    }
  }

  for (const r of searchResult.relatedSearches || []) {
    if (satelliteLabels.length >= 6) break;
    if (!satelliteLabels.some((s) => s.label.toLowerCase() === r.toLowerCase())) {
      satelliteLabels.push({ label: r.slice(0, 26), relation: 'related query', kind: 'related' });
    }
  }

  const topDoc = searchResult.results[0]?.document;
  const cx = 140;
  const cy = 105;
  const radius = 72;

  return (
    <aside className="space-y-5">
      {/* A. Interactive Knowledge Graph Preview */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1120]/90 border border-slate-200 dark:border-cyan-500/25 shadow-sm dark:shadow-[0_0_28px_-12px_rgba(6,182,212,0.3)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
            <Network className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
            <span>Knowledge Graph</span>
          </div>
          <button
            type="button"
            onClick={onOpenFullGraphModal}
            className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
          >
            Expand Explorer
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-[#060913] border border-slate-200 dark:border-slate-800/80 p-2">
          <svg
            viewBox="0 0 280 210"
            className="w-full h-48 select-none"
            role="img"
            aria-label={`Interactive knowledge graph centered on ${centerLabel}`}
          >
            <defs>
              <radialGradient id="hiNodeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx={cx} cy={cy} r={44} fill="url(#hiNodeGlow)" />

            {satelliteLabels.map((sat, idx) => {
              const angle = (idx / Math.max(1, satelliteLabels.length)) * Math.PI * 2 - Math.PI / 2;
              const nx = cx + Math.cos(angle) * radius;
              const ny = cy + Math.sin(angle) * (radius * 0.85);
              return (
                <g
                  key={sat.label}
                  onClick={() => onSelectEntity(sat.label)}
                  className="cursor-pointer group"
                >
                  <line
                    x1={cx}
                    y1={cy}
                    x2={nx}
                    y2={ny}
                    stroke="rgba(34, 211, 238, 0.35)"
                    strokeWidth={1.4}
                    strokeDasharray={sat.kind === 'related' ? '3 3' : undefined}
                  />
                  <circle
                    cx={nx}
                    cy={ny}
                    r={18}
                    className="fill-slate-900 dark:fill-slate-900 stroke-cyan-500/70 group-hover:stroke-cyan-300"
                    strokeWidth={1.5}
                  />
                  <text
                    x={nx}
                    y={ny + 29}
                    textAnchor="middle"
                    className="fill-slate-700 dark:fill-slate-300 text-[9px] font-medium"
                  >
                    {sat.label.length > 16 ? sat.label.slice(0, 15) + '…' : sat.label}
                  </text>
                  <text
                    x={nx}
                    y={ny + 3}
                    textAnchor="middle"
                    className="fill-cyan-300 text-[8px] font-mono font-bold"
                  >
                    {sat.label.slice(0, 2).toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Central Active Node */}
            <circle cx={cx} cy={cy} r={25} fill="#0891b2" stroke="#67e8f9" strokeWidth={2} />
            <text x={cx} y={cy + 3} textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="700">
              {centerLabel.length > 12 ? centerLabel.slice(0, 11) + '…' : centerLabel}
            </text>
          </svg>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          Click any connected node to pivot search focus across retrieved concepts.
        </div>
      </div>

      {/* B. Quick Information Panel */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1120]/90 border border-slate-200 dark:border-slate-800/90 shadow-sm space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              <Info className="w-3.5 h-3.5" />
              <span>Quick Information Panel</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5 leading-snug">
              {panelEntity ? panelEntity.name : searchResult.query}
            </h3>
            {panelEntity?.category && (
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Category: {panelEntity.category}
              </span>
            )}
          </div>
          {panelEntity?.imageUrl && (
            <img
              src={panelEntity.imageUrl}
              alt={panelEntity.name}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          )}
        </div>

        {panelEntity ? (
          <>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {panelEntity.description}
            </p>

            {Object.keys(panelEntity.attributes || {}).length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Verified Key Facts
                </div>
                {Object.entries(panelEntity.attributes)
                  .slice(0, 5)
                  .map(([k, v]) => (
                    <div key={k} className="flex items-start justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 capitalize">{k.replace(/_/g, ' ')}</span>
                      <span className="text-slate-800 dark:text-slate-200 font-medium text-right">
                        {Array.isArray(v) ? v.join(', ') : String(v)}
                      </span>
                    </div>
                  ))}
              </div>
            )}

            {panelEntity.aliases?.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  <span>Related Concepts</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {panelEntity.aliases.slice(0, 5).map((alias) => (
                    <button
                      key={alias}
                      type="button"
                      onClick={() => onSelectEntity(alias)}
                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/15 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
                    >
                      {alias}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {panelEntity.wikiUrl && (
              <a
                href={panelEntity.wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline pt-1"
              >
                <span>Open Encyclopedic Reference</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </>
        ) : topDoc ? (
          <div className="space-y-2 text-xs">
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{topDoc.snippet}</p>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-cyan-500 shrink-0 mt-0.5" />
              <span>Summary derived from top verified source ({topDoc.source}). Click title to verify full document.</span>
            </div>
          </div>
        ) : (
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>No verified entity card in graph for this specific query yet.</span>
          </div>
        )}
      </div>

      {/* C. Source Telemetry & Route Summary */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0b1120]/85 border border-slate-200 dark:border-slate-800/90 text-xs space-y-2.5">
        <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            <span>Active Retrieval Route</span>
          </span>
          <span className="font-mono text-cyan-600 dark:text-cyan-400 tabular-nums">
            {searchResult.totalLatencyMs}ms
          </span>
        </div>
        <div className="text-slate-600 dark:text-slate-400 text-[11px]">{searchResult.activeRoute}</div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
          {(searchResult.providerDiagnostics || []).map((diag) => (
            <div key={diag.id} className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-slate-600 dark:text-slate-400 truncate pr-2">{diag.name}</span>
              <span
                className={
                  diag.status === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : diag.status === 'error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : diag.status === 'unconfigured'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-500'
                }
              >
                {diag.status === 'ok' ? `${diag.resultCount} hits` : diag.status}
              </span>
            </div>
          ))}
        </div>

        <div className="pt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
          <Clock className="w-3 h-3" />
          <span>Source-verified retrieval · Zero synthetic URLs</span>
        </div>
      </div>
    </aside>
  );
};

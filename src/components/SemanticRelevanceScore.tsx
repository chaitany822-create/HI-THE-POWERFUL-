/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Semantic Relevance Score Confidence Indicator
 */

import React from 'react';
import { Gauge } from 'lucide-react';
import { SearchResultItem } from '../engine/types';
import { getSemanticRelevanceConfidencePercent } from '../engine/ranking/ranker';

interface SemanticRelevanceScoreProps {
  item: SearchResultItem;
  variant?: 'default' | 'compact';
}

export const SemanticRelevanceScore: React.FC<SemanticRelevanceScoreProps> = ({
  item,
  variant = 'default'
}) => {
  const confidencePercent = getSemanticRelevanceConfidencePercent(item);
  const semanticPct = Math.round((item.rankingBreakdown?.semanticScore ?? 0) * 100);
  const bm25Pct = Math.round((item.rankingBreakdown?.bm25Score ?? 0) * 100);

  const tier =
    confidencePercent >= 75
      ? {
          container:
            'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
          value: 'text-emerald-700 dark:text-emerald-300',
          track: 'text-slate-200 dark:text-slate-800',
          fill: 'text-emerald-500 dark:text-emerald-400'
        }
      : confidencePercent >= 50
      ? {
          container:
            'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
          value: 'text-cyan-700 dark:text-cyan-300',
          track: 'text-slate-200 dark:text-slate-800',
          fill: 'text-cyan-500 dark:text-cyan-400'
        }
      : {
          container:
            'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
          value: 'text-amber-700 dark:text-amber-300',
          track: 'text-slate-200 dark:text-slate-800',
          fill: 'text-amber-500 dark:text-amber-400'
        };

  const tooltip = `Semantic Relevance Score: ${confidencePercent}% confidence (Vector Cosine ${semanticPct}%, BM25 ${bm25Pct}%, Rank ${item.score})`;

  if (variant === 'compact') {
    return (
      <span
        title={tooltip}
        aria-label={`Semantic Relevance Score ${confidencePercent}%`}
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono text-[11px] tabular-nums shrink-0 ${tier.container}`}
      >
        <Gauge className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="text-[10px] font-sans font-medium opacity-85">Semantic Relevance Score</span>
        <span className={`font-bold ${tier.value}`}>{confidencePercent}%</span>
      </span>
    );
  }

  return (
    <div
      title={tooltip}
      aria-label={`Semantic Relevance Score ${confidencePercent}% confidence`}
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px] shrink-0 ${tier.container}`}
    >
      <Gauge className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="font-medium text-slate-600 dark:text-slate-300">
        Semantic Relevance Score
      </span>
      <svg
        viewBox="0 0 100 8"
        className="w-12 h-1.5 rounded-full overflow-hidden shrink-0"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="100" height="8" rx="4" className={`fill-current ${tier.track}`} />
        <rect
          x="0"
          y="0"
          width={Math.max(4, confidencePercent)}
          height="8"
          rx="4"
          className={`fill-current ${tier.fill}`}
        />
      </svg>
      <span className={`font-mono font-bold tabular-nums ${tier.value}`}>
        {confidencePercent}%
      </span>
    </div>
  );
};

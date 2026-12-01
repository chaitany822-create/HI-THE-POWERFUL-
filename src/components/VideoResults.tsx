/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Video Search Vertical Component
 */

import React from 'react';
import { PlayCircle, ExternalLink, Clock, Eye } from 'lucide-react';
import { IndexedDocument, SearchResultItem } from '../engine/types';
import { SemanticRelevanceScore } from './SemanticRelevanceScore';

interface VideoResultsProps {
  items: SearchResultItem[];
  onQuickView?: (doc: IndexedDocument) => void;
  activePreviewId?: string | null;
}

function formatDuration(sec?: number): string | null {
  if (!sec || sec <= 0) return null;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const VideoResults: React.FC<VideoResultsProps> = ({
  items,
  onQuickView,
  activePreviewId
}) => {
  if (!items || items.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
        No verified video streams matched this query.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {items.map((item, idx) => {
        const doc = item.document;
        const dur = formatDuration(doc.videoDurationSec);
        return (
          <a
            key={doc.id || idx}
            href={doc.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-2xl bg-white dark:bg-[#0b1120]/90 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 overflow-hidden flex flex-col transition-all shadow-sm"
          >
            <div className="relative h-44 bg-slate-900 overflow-hidden flex items-center justify-center">
              {doc.imageUrl ? (
                <img
                  src={doc.imageUrl}
                  alt={doc.title}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
                />
              ) : (
                <PlayCircle className="w-12 h-12 text-cyan-400/80" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end justify-between p-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 text-[11px] font-bold">
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>Watch Source</span>
                </span>
                {dur && (
                  <span className="px-2 py-0.5 rounded bg-slate-950/85 text-slate-200 font-mono text-[11px] tabular-nums inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {dur}
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between space-y-2">
              <div>
                <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between gap-2">
                  <span>{doc.verification?.publisher || doc.source}</span>
                  <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-cyan-400" />
                </div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-cyan-600 dark:group-hover:text-cyan-300 line-clamp-2 mt-1">
                  {doc.title}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-1.5 leading-relaxed">
                  {doc.snippet}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {doc.author ? (
                    <span className="text-[11px] text-slate-500 truncate">
                      Creator: {doc.author}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500 font-mono">Rank {item.score}</span>
                  )}
                  {onQuickView && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onQuickView(doc);
                      }}
                      className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                        activePreviewId === doc.id
                          ? 'text-cyan-600 dark:text-cyan-400 font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Quick View</span>
                    </button>
                  )}
                </div>
                <SemanticRelevanceScore item={item} variant="compact" />
              </div>
            </div>
          </a>
        );
      })}
    </div>
  );
};

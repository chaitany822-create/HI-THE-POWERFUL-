/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Left Navigation, Search History, Quick Filters & Advanced Search Sidebar
 */

import React, { useState } from 'react';
import {
  PlusCircle,
  History,
  Trash2,
  SlidersHorizontal,
  Clock,
  Filter,
  RotateCcw,
  X,
  Search
} from 'lucide-react';
import { DocumentType, FileTypeFilter, SearchFilter } from '../engine/types';

export interface SearchHistoryEntry {
  id: string;
  query: string;
  category: DocumentType | 'all';
  timestamp: number;
}

interface LeftSearchSidebarProps {
  history: SearchHistoryEntry[];
  filter: SearchFilter;
  activeQuery: string;
  isHomeActive?: boolean;
  onNavigateHome: () => void;
  onNewSearch: () => void;
  onSelectHistory: (entry: SearchHistoryEntry) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearHistory: () => void;
  onUpdateFilter: (nextFilter: SearchFilter, triggerSearch?: boolean) => void;
  onResetFilters: () => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

const LANGUAGES = [
  { code: 'en', label: 'English (en)' },
  { code: 'es', label: 'Español (es)' },
  { code: 'fr', label: 'Français (fr)' },
  { code: 'de', label: 'Deutsch (de)' },
  { code: 'hi', label: 'हिन्दी (hi)' },
  { code: 'ja', label: '日本語 (ja)' }
];

function formatRelativeTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const LeftSearchSidebar: React.FC<LeftSearchSidebarProps> = ({
  history,
  filter,
  activeQuery,
  isHomeActive = false,
  onNavigateHome,
  onNewSearch,
  onSelectHistory,
  onDeleteHistoryItem,
  onClearHistory,
  onUpdateFilter,
  onResetFilters,
  isOpenMobile = false,
  onCloseMobile
}) => {
  const [advancedOpen, setAdvancedOpen] = useState(true);

  const sidebarBody = (
    <div className="flex flex-col h-full space-y-4">
      {/* Top: Home (⌂) & New Search */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0b1120]/90 border border-slate-200 dark:border-cyan-500/20 shadow-sm dark:shadow-[0_0_24px_-10px_rgba(6,182,212,0.3)] space-y-2">
        <button
          type="button"
          onClick={() => {
            onNavigateHome();
            onCloseMobile?.();
          }}
          aria-current={isHomeActive ? 'page' : undefined}
          className={`w-full py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-between gap-2 transition-all cursor-pointer min-h-[38px] ${
            isHomeActive
              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40'
              : 'bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="text-sm leading-none font-bold text-cyan-500">
              ⌂
            </span>
            <span>Home</span>
          </span>
          {isHomeActive && <span className="text-[10px] font-mono uppercase text-cyan-500">Active</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            onNewSearch();
            onCloseMobile?.();
          }}
          className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-slate-950 font-bold text-xs tracking-wide uppercase flex items-center justify-center gap-2 shadow-md shadow-cyan-500/20 transition-all active:scale-[0.98] cursor-pointer min-h-[42px]"
        >
          <PlusCircle className="w-4 h-4" />
          <span>New Search</span>
        </button>
      </div>

      {/* B. Search History */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0b1120]/85 border border-slate-200 dark:border-slate-800/80 flex flex-col max-h-64">
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
            <History className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400" />
            <span>Search History</span>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-[11px] text-slate-500 hover:text-rose-500 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
            Recent searches appear here.
          </div>
        ) : (
          <div className="overflow-y-auto space-y-1 pr-0.5">
            {history.map((item) => (
              <div
                key={item.id}
                className="group flex items-center justify-between gap-1.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectHistory(item);
                    onCloseMobile?.();
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate flex items-center gap-1.5">
                    <Search className="w-3 h-3 text-cyan-500 dark:text-cyan-400 shrink-0" />
                    <span className="truncate">{item.query}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 mt-0.5 flex items-center gap-1.5 pl-4">
                    <span className="uppercase">{item.category}</span>
                    <span>·</span>
                    <span>{formatRelativeTime(item.timestamp)}</span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteHistoryItem(item.id)}
                  className="p-1 text-slate-400 hover:text-rose-500 opacity-70 lg:opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  aria-label={`Remove ${item.query} from history`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* C. Quick Filters */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0b1120]/85 border border-slate-200 dark:border-slate-800/80 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
          <Clock className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
          <span>Time Horizon</span>
        </div>
        <div className="grid grid-cols-1 gap-1 text-xs">
          {[
            { id: 'all', label: 'Any Time' },
            { id: 'past24h', label: 'Past 24 Hours' },
            { id: 'pastWeek', label: 'Past Week' },
            { id: 'pastMonth', label: 'Past Month' },
            { id: 'pastYear', label: 'Past Year' }
          ].map((opt) => {
            const active = (filter.dateRange || 'all') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateFilter(
                    { ...filter, dateRange: opt.id as SearchFilter['dateRange'], page: 1 },
                    Boolean(activeQuery.trim())
                  )
                }
                className={`px-3 py-1.5 rounded-lg text-left transition-all cursor-pointer flex items-center justify-between ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <span>{opt.label}</span>
                {active && <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* D. Advanced Search */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0b1120]/85 border border-slate-200 dark:border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
            <span>Advanced Filters</span>
          </button>
          <button
            type="button"
            onClick={onResetFilters}
            className="text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        {advancedOpen && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Domain / Site Filter
              </label>
              <input
                type="text"
                value={filter.domain || ''}
                onChange={(e) => onUpdateFilter({ ...filter, domain: e.target.value, page: 1 }, false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && activeQuery.trim()) {
                    onUpdateFilter({ ...filter, domain: (e.target as HTMLInputElement).value, page: 1 }, true);
                  }
                }}
                placeholder="e.g. arxiv.org, nasa.gov"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Document Format
              </label>
              <select
                value={filter.fileType || 'all'}
                onChange={(e) =>
                  onUpdateFilter(
                    { ...filter, fileType: e.target.value as FileTypeFilter, page: 1 },
                    Boolean(activeQuery.trim())
                  )
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500 cursor-pointer"
              >
                <option value="all">All Formats</option>
                <option value="pdf">PDF Papers / Preprints</option>
                <option value="doi">Peer-Reviewed DOI</option>
                <option value="html">Web &amp; Reference Pages</option>
                <option value="video">Video Streams</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Region &amp; Language
              </label>
              <select
                value={filter.lang || 'en'}
                onChange={(e) =>
                  onUpdateFilter({ ...filter, lang: e.target.value, page: 1 }, Boolean(activeQuery.trim()))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500 cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                <span>Min Authority</span>
                <span className="font-mono text-cyan-600 dark:text-cyan-400 tabular-nums">
                  {Math.round((filter.minAuthority || 0) * 100)}%
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={90}
                step={10}
                value={Math.round((filter.minAuthority || 0) * 100)}
                onChange={(e) =>
                  onUpdateFilter(
                    { ...filter, minAuthority: Number(e.target.value) / 100, page: 1 },
                    Boolean(activeQuery.trim())
                  )
                }
                className="w-full accent-cyan-500 cursor-pointer"
              />
            </div>

            {activeQuery.trim() && (
              <button
                type="button"
                onClick={() => onUpdateFilter(filter, true)}
                className="w-full py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5 text-cyan-400" />
                <span>Apply Filters</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-20 self-start">{sidebarBody}</aside>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-[60] lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full overflow-y-auto bg-slate-50 dark:bg-[#070b16] border-r border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Search Workspace &amp; Filters
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Close filters drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};

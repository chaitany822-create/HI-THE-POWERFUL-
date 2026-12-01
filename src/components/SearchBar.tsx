/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Real-Time Search Bar with Live Autocomplete, Trending Topics, Spelling & Keyboard Navigation
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  History,
  TrendingUp,
  CornerDownLeft,
  SlidersHorizontal,
  ArrowRight,
  Mic,
  MicOff,
  Loader2
} from 'lucide-react';
import { searchService } from '../services/searchService';

interface SearchBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  onSearch: (q: string) => void;
  isLoading: boolean;
  isCompact?: boolean;
  placeholder?: string;
}

interface SelectableSuggestion {
  text: string;
  kind: 'correction' | 'completion' | 'refinement' | 'trending' | 'history';
}

function renderHighlightedMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return text;
  const before = text.slice(0, idx);
  const matched = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  return (
    <>
      {before}
      <span className="font-semibold text-cyan-600 dark:text-cyan-300">{matched}</span>
      {after}
    </>
  );
}

export const SearchBar: React.FC<SearchBarProps> = ({
  query,
  onQueryChange,
  onSearch,
  isLoading,
  isCompact = false,
  placeholder = 'Search universal knowledge, academic papers, research, news, images, videos...'
}) => {
  const [completions, setCompletions] = useState<string[]>([]);
  const [relatedSearches, setRelatedSearches] = useState<string[]>([]);
  const [trendingSearches, setTrendingSearches] = useState<string[]>([]);
  const [spellingCorrection, setSpellingCorrection] = useState<string | undefined>(undefined);
  const [isSuggestLoading, setIsSuggestLoading] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [isListening, setIsListening] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('hi_search_history_v2') || localStorage.getItem('hi_search_history');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setHistory(
            parsed.slice(0, 6).map((x: any) => (typeof x === 'string' ? x : x.query)).filter(Boolean)
          );
        }
      }
    } catch {}
  }, []);

  // Real-time debounced fetch as the user types (or fetches trending when empty & focused)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed && !isFocused && !isOpen) {
      return;
    }

    let isMounted = true;
    suggestAbortRef.current?.abort();

    const timer = setTimeout(async () => {
      const controller = new AbortController();
      suggestAbortRef.current = controller;
      setIsSuggestLoading(true);
      try {
        const res = await searchService.getSuggestions(trimmed, {
          signal: controller.signal,
          mode: trimmed ? 'all' : 'trending',
          limit: 6
        });
        if (!isMounted || controller.signal.aborted) return;

        if (trimmed) {
          setCompletions(Array.isArray(res.completions) ? res.completions : []);
          setRelatedSearches(Array.isArray(res.relatedSearches) ? res.relatedSearches : []);
          setSpellingCorrection(
            res.spellingCorrection && res.spellingCorrection.toLowerCase() !== trimmed.toLowerCase()
              ? res.spellingCorrection
              : undefined
          );
        } else {
          setCompletions([]);
          setRelatedSearches([]);
          setSpellingCorrection(undefined);
        }
        if (Array.isArray(res.trendingSearches)) {
          setTrendingSearches(res.trendingSearches);
        }
      } catch {
        // Ignored on abort/network timeout
      } finally {
        if (isMounted) setIsSuggestLoading(false);
      }
    }, trimmed ? 120 : 0);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      suggestAbortRef.current?.abort();
    };
  }, [query, isFocused, isOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      suggestAbortRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  const selectableItems = useMemo<SelectableSuggestion[]>(() => {
    const items: SelectableSuggestion[] = [];
    const seen = new Set<string>();
    const pushItem = (text: string, kind: SelectableSuggestion['kind']) => {
      const k = text.trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      items.push({ text: text.trim(), kind });
    };

    if (query.trim()) {
      if (spellingCorrection) pushItem(spellingCorrection, 'correction');
      completions.forEach((c) => pushItem(c, 'completion'));
      relatedSearches.slice(0, 4).forEach((r) => pushItem(r, 'refinement'));
    } else {
      history.slice(0, 4).forEach((h) => pushItem(h, 'history'));
      trendingSearches.slice(0, 5).forEach((t) => pushItem(t, 'trending'));
    }
    return items;
  }, [query, spellingCorrection, completions, relatedSearches, history, trendingSearches]);

  const handleExecuteSearch = (qToRun: string) => {
    const clean = qToRun.trim();
    if (!clean) return;
    setHistory((prev) => [clean, ...prev.filter((h) => h !== clean)].slice(0, 8));
    setIsOpen(false);
    setSelectedIndex(-1);
    onSearch(clean);
  };

  const handleVoiceSearch = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const SpeechCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechCtor) return;

    try {
      const rec = new SpeechCtor();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.onstart = () => setIsListening(true);
      rec.onresult = (event: any) => {
        let txt = '';
        for (let i = 0; i < event.results.length; i++) {
          txt += event.results[i][0]?.transcript || '';
        }
        onQueryChange(txt.trim());
        setIsOpen(true);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      if (selectableItems.length > 0) {
        setSelectedIndex((prev) => (prev < selectableItems.length - 1 ? prev + 1 : 0));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (selectableItems.length > 0) {
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : selectableItems.length - 1));
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < selectableItems.length) {
        const selected = selectableItems[selectedIndex].text;
        onQueryChange(selected);
        handleExecuteSearch(selected);
      } else {
        handleExecuteSearch(query);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSelectedIndex(-1);
    }
  };

  const correctionItems = selectableItems.filter((i) => i.kind === 'correction');
  const completionItems = selectableItems.filter((i) => i.kind === 'completion');
  const refinementItems = selectableItems.filter((i) => i.kind === 'refinement');
  const historyItems = selectableItems.filter((i) => i.kind === 'history');
  const trendingItems = selectableItems.filter((i) => i.kind === 'trending');

  const getGlobalIdx = (item: SelectableSuggestion) =>
    selectableItems.findIndex((s) => s.text === item.text && s.kind === item.kind);

  return (
    <div ref={containerRef} className={`relative w-full ${isCompact ? 'max-w-4xl' : 'max-w-3xl'} mx-auto`}>
      <div
        className={`relative flex items-center w-full transition-all duration-300 bg-white dark:bg-[#0b1120]/95 border rounded-2xl overflow-hidden ${
          isFocused || isOpen
            ? 'border-cyan-500 shadow-[0_0_28px_-6px_rgba(6,182,212,0.45)] ring-1 ring-cyan-500/30'
            : 'border-slate-300 dark:border-slate-800 hover:border-cyan-500/40 shadow-sm'
        }`}
      >
        <div className="pl-4 pr-2 text-slate-400">
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin text-cyan-500" />
          ) : (
            <Search className={`w-5 h-5 transition-colors ${isFocused ? 'text-cyan-500' : 'text-slate-400'}`} />
          )}
        </div>

        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen && selectableItems.length > 0}
          aria-controls="hi-search-suggestions-listbox"
          aria-autocomplete="list"
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => {
            setIsFocused(true);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full ${isCompact ? 'py-3' : 'py-3.5'} pr-28 bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm sm:text-base focus:outline-none`}
        />

        <div className="absolute right-2.5 flex items-center gap-1.5">
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                setSelectedIndex(-1);
                setIsOpen(true);
              }}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Clear query"
              aria-label="Clear query"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleVoiceSearch}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isListening
                ? 'bg-rose-500/20 text-rose-500 animate-pulse'
                : 'text-slate-400 hover:text-cyan-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Voice search"
            aria-label="Voice search"
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => handleExecuteSearch(query)}
            disabled={!query.trim() || isLoading}
            className="px-3 py-2 text-slate-950 bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 disabled:opacity-40 transition-all rounded-xl cursor-pointer disabled:cursor-not-allowed active:scale-95 shadow-sm shadow-cyan-500/25 flex items-center gap-1 text-xs font-bold"
            title="Search"
            aria-label="Execute search"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {(isLoading || isSuggestLoading) && (
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-cyan-400 via-blue-500 to-cyan-400 animate-pulse" />
        )}
      </div>

      {/* Real-Time Suggestions, Trending & Refinements Dropdown */}
      {isOpen && selectableItems.length > 0 && (
        <div
          id="hi-search-suggestions-listbox"
          role="listbox"
          className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-[#0b1120]/98 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl backdrop-blur-md z-50 overflow-hidden divide-y divide-slate-200 dark:divide-slate-800/60"
        >
          {correctionItems.length > 0 && (
            <div className="py-1.5 bg-amber-500/5">
              {correctionItems.map((item) => {
                const idx = getGlobalIdx(item);
                return (
                  <button
                    key={`corr_${item.text}`}
                    type="button"
                    role="option"
                    aria-selected={selectedIndex === idx}
                    onClick={() => {
                      onQueryChange(item.text);
                      handleExecuteSearch(item.text);
                    }}
                    className={`w-full text-left px-4 py-2 flex items-center justify-between text-sm transition-colors cursor-pointer ${
                      selectedIndex === idx
                        ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="truncate">
                      <span className="text-xs text-slate-500 dark:text-slate-400 mr-1.5">Did you mean:</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-300">{item.text}</span>
                    </span>
                    <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {completionItems.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1 text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center justify-between">
                <span>Live Suggestions</span>
                {isSuggestLoading && <Loader2 className="w-3 h-3 animate-spin text-cyan-500" />}
              </div>
              {completionItems.map((item) => {
                const idx = getGlobalIdx(item);
                return (
                  <button
                    key={`comp_${item.text}`}
                    type="button"
                    role="option"
                    aria-selected={selectedIndex === idx}
                    onClick={() => {
                      onQueryChange(item.text);
                      handleExecuteSearch(item.text);
                    }}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between text-sm transition-colors cursor-pointer ${
                      selectedIndex === idx
                        ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Search className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                      <span className="truncate">{renderHighlightedMatch(item.text, query)}</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
                  </button>
                );
              })}
            </div>
          )}

          {refinementItems.length > 0 && (
            <div className="py-2 bg-slate-50/70 dark:bg-slate-900/40">
              <div className="px-4 py-1 text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center gap-1.5">
                <SlidersHorizontal className="w-3 h-3 text-sky-500" />
                <span>Related Refinements</span>
              </div>
              {refinementItems.map((item) => {
                const idx = getGlobalIdx(item);
                return (
                  <button
                    key={`ref_${item.text}`}
                    type="button"
                    role="option"
                    aria-selected={selectedIndex === idx}
                    onClick={() => {
                      onQueryChange(item.text);
                      handleExecuteSearch(item.text);
                    }}
                    className={`w-full text-left px-4 py-2 flex items-center justify-between text-xs sm:text-sm transition-colors cursor-pointer ${
                      selectedIndex === idx
                        ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <TrendingUp className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span className="truncate">{item.text}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
                  </button>
                );
              })}
            </div>
          )}

          {historyItems.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1 text-[10px] font-bold text-slate-500 tracking-wider uppercase">
                Recent Queries
              </div>
              {historyItems.map((item) => {
                const idx = getGlobalIdx(item);
                return (
                  <button
                    key={`hist_${item.text}`}
                    type="button"
                    role="option"
                    aria-selected={selectedIndex === idx}
                    onClick={() => {
                      onQueryChange(item.text);
                      handleExecuteSearch(item.text);
                    }}
                    className={`w-full text-left px-4 py-2 flex items-center gap-2.5 text-sm transition-colors cursor-pointer ${
                      selectedIndex === idx
                        ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{item.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {trendingItems.length > 0 && (
            <div className="py-2">
              <div className="px-4 py-1 text-[10px] font-bold text-slate-500 tracking-wider uppercase flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3 text-cyan-500" />
                <span>Trending Searches</span>
              </div>
              {trendingItems.map((item) => {
                const idx = getGlobalIdx(item);
                return (
                  <button
                    key={`trend_${item.text}`}
                    type="button"
                    role="option"
                    aria-selected={selectedIndex === idx}
                    onClick={() => {
                      onQueryChange(item.text);
                      handleExecuteSearch(item.text);
                    }}
                    className={`w-full text-left px-4 py-2 flex items-center justify-between text-sm transition-colors cursor-pointer ${
                      selectedIndex === idx
                        ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <TrendingUp className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                      <span className="truncate">{item.text}</span>
                    </div>
                    <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

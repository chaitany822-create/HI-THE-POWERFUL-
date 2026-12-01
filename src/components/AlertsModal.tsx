/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 — Workspace Hub Modal (History, Saved Bookmarks, Search Alerts & Settings)
 */

import React, { useEffect, useState } from 'react';
import {
  X,
  Bell,
  Bookmark,
  Settings as SettingsIcon,
  Trash2,
  RefreshCw,
  ExternalLink,
  Plus,
  Search,
  History,
  MessageSquare
} from 'lucide-react';
import { DocumentType, SearchAlertRecord, SearchFilter } from '../engine/types';
import { searchService } from '../services/searchService';
import type { SearchHistoryEntry } from './LeftSearchSidebar';
import type { ChatConversation } from './TalkView';

export interface BookmarkedResult {
  id: string;
  title: string;
  url: string;
  source: string;
  snippet: string;
  savedAt: number;
}

interface AlertsModalProps {
  isOpen: boolean;
  initialTab?: 'alerts' | 'bookmarks' | 'settings' | 'history';
  currentQuery: string;
  activeTabCategory: DocumentType | 'all';
  bookmarks: BookmarkedResult[];
  searchHistory?: SearchHistoryEntry[];
  filter: SearchFilter;
  theme: 'dark' | 'light';
  onClose: () => void;
  onRemoveBookmark: (id: string) => void;
  onRunSearch: (q: string, category?: DocumentType | 'all') => void;
  onResumeChat?: (conversationId: string) => void;
  onDeleteSearchHistory?: (id: string) => void;
  onUpdateFilter: (next: SearchFilter) => void;
  onToggleTheme: () => void;
}

const TALK_STORAGE_KEY = 'hi_talk_conversations_v1';

export const AlertsModal: React.FC<AlertsModalProps> = ({
  isOpen,
  initialTab = 'history',
  currentQuery,
  activeTabCategory,
  bookmarks,
  searchHistory = [],
  filter,
  theme,
  onClose,
  onRemoveBookmark,
  onRunSearch,
  onResumeChat,
  onDeleteSearchHistory,
  onUpdateFilter,
  onToggleTheme
}) => {
  const [tab, setTab] = useState<'alerts' | 'bookmarks' | 'settings' | 'history'>(initialTab);
  const [alerts, setAlerts] = useState<SearchAlertRecord[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatConversation[]>([]);
  const [newAlertQuery, setNewAlertQuery] = useState(currentQuery);
  const [frequency, setFrequency] = useState<'hourly' | 'daily' | 'weekly'>('daily');
  const [loading, setLoading] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setNewAlertQuery(currentQuery);
    if (isOpen) {
      try {
        const raw = localStorage.getItem(TALK_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          setChatHistory(parsed.filter((c) => c && Array.isArray(c.messages) && c.messages.length > 0));
        }
      } catch {
        setChatHistory([]);
      }
    }
  }, [initialTab, currentQuery, isOpen]);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const list = await searchService.getAlerts();
      setAlerts(list);
    } catch (err: any) {
      setStatusNote(err?.message || 'Unable to load alerts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadAlerts();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlertQuery.trim()) return;
    setLoading(true);
    setStatusNote(null);
    try {
      const created = await searchService.createAlert({
        query: newAlertQuery.trim(),
        category: activeTabCategory,
        frequency
      });
      setAlerts((prev) => [created, ...prev]);
      setStatusNote(`Alert active for "${created.query}" (${created.lastHitCount} baseline hits).`);
    } catch (err: any) {
      setStatusNote(err?.message || 'Unable to save alert.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckNow = async (id: string) => {
    setCheckingId(id);
    setStatusNote(null);
    try {
      const res = await searchService.checkAlert(id);
      setAlerts((prev) => prev.map((a) => (a.id === id ? res.alert : a)));
      setStatusNote(
        `Checked "${res.alert.query}": ${res.currentHitCount} hits (${res.delta >= 0 ? '+' : ''}${res.delta} change).`
      );
    } catch (err: any) {
      setStatusNote(err?.message || 'Alert refresh failed.');
    } finally {
      setCheckingId(null);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    try {
      await searchService.deleteAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch (err: any) {
      setStatusNote(err?.message || 'Unable to delete alert.');
    }
  };

  const handleDeleteChat = (id: string) => {
    const next = chatHistory.filter((c) => c.id !== id);
    setChatHistory(next);
    try {
      const raw = localStorage.getItem(TALK_STORAGE_KEY);
      const parsed: ChatConversation[] = raw ? JSON.parse(raw) : [];
      localStorage.setItem(TALK_STORAGE_KEY, JSON.stringify(parsed.filter((c) => c.id !== id)));
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-cyan-500/35 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['history', 'bookmarks', 'alerts', 'settings'] as const).map((t) => {
              const Icon =
                t === 'history' ? History : t === 'alerts' ? Bell : t === 'bookmarks' ? Bookmark : SettingsIcon;
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="capitalize">
                    {t === 'history'
                      ? 'History'
                      : t === 'alerts'
                      ? `Alerts (${alerts.length})`
                      : t === 'bookmarks'
                      ? `Saved (${bookmarks.length})`
                      : 'Settings'}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
            aria-label="Close workspace modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {statusNote && (
            <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 text-xs text-cyan-800 dark:text-cyan-200">
              {statusNote}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Recent AI Conversations ({chatHistory.length})
                </div>
                {chatHistory.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-500 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
                    No saved AI conversations yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {chatHistory.slice(0, 12).map((conv) => (
                      <div
                        key={conv.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onResumeChat?.(conv.id);
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="text-sm font-semibold text-slate-900 dark:text-white hover:text-cyan-500 truncate flex items-center gap-2">
                            <MessageSquare className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                            <span className="truncate">{conv.title}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            {conv.messages.length} messages · {new Date(conv.updatedAt).toLocaleString()}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteChat(conv.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                          aria-label={`Delete conversation ${conv.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Recent Web Searches ({searchHistory.length})
                </div>
                {searchHistory.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-500 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
                    No web searches recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {searchHistory.slice(0, 15).map((entry) => (
                      <div
                        key={entry.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onRunSearch(entry.query, entry.category);
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="text-sm font-semibold text-slate-900 dark:text-white hover:text-cyan-500 truncate flex items-center gap-2">
                            <Search className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span className="truncate">{entry.query}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            {entry.category} · {new Date(entry.timestamp).toLocaleString()}
                          </div>
                        </button>
                        {onDeleteSearchHistory && (
                          <button
                            type="button"
                            onClick={() => onDeleteSearchHistory(entry.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                            aria-label={`Delete search ${entry.query}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'alerts' && (
            <div className="space-y-4">
              <form onSubmit={handleCreateAlert} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newAlertQuery}
                  onChange={(e) => setNewAlertQuery(e.target.value)}
                  placeholder="Monitor topic (e.g. Quantum Error Correction)"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as any)}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
                <button
                  type="submit"
                  disabled={loading || !newAlertQuery.trim()}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Set Alert</span>
                </button>
              </form>

              {alerts.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No search alerts configured yet. Create one above to track new papers, articles, or news.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {alerts.map((al) => (
                    <div
                      key={al.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            onRunSearch(al.query, al.category);
                            onClose();
                          }}
                          className="text-sm font-semibold text-slate-900 dark:text-white hover:text-cyan-500 truncate inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5 text-cyan-500" />
                          <span>{al.query}</span>
                        </button>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                          {al.frequency} · {al.category} · {al.lastHitCount} hits
                          {al.latestTopTitle ? ` · Top: ${al.latestTopTitle.slice(0, 42)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCheckNow(al.id)}
                          disabled={checkingId === al.id}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-cyan-500/20 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${checkingId === al.id ? 'animate-spin' : ''}`} />
                          <span>Check</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAlert(al.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                          aria-label={`Delete alert ${al.query}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'bookmarks' && (
            <div className="space-y-2.5">
              {bookmarks.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No saved results yet. Click the Save action on any search card to keep it here.
                </div>
              ) : (
                bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <a
                        href={bm.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-cyan-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                      >
                        <span className="truncate max-w-md">{bm.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">{bm.source}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{bm.snippet}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(bm.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label={`Remove bookmark ${bm.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white text-sm">Interface Theme</div>
                  <div className="text-slate-500 mt-0.5">Switch between Dark Navy and High-Contrast Light Mode</div>
                </div>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold cursor-pointer shrink-0"
                >
                  {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
                </button>
              </div>

              <details className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
                <summary className="font-semibold text-slate-900 dark:text-white text-sm cursor-pointer">
                  Advanced Retrieval &amp; Ranking Options
                </summary>
                <div className="pt-3 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span>Minimum source authority threshold</span>
                    <span className="font-mono text-cyan-600 dark:text-cyan-400 tabular-nums">
                      {Math.round((filter.minAuthority || 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={90}
                    step={10}
                    value={Math.round((filter.minAuthority || 0) * 100)}
                    onChange={(e) => onUpdateFilter({ ...filter, minAuthority: Number(e.target.value) / 100 })}
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>
              </details>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

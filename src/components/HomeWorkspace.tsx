/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Responsive Home Workspace
 * - Clean futuristic HI Home with Voice Input, Send & Search controls, History access,
 *   and seamless conversation sync into TalkView (`hi_talk_conversations_v1`).
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Code2,
  Cpu,
  Globe,
  Crown,
  Search,
  Sparkles,
  Image as ImageIcon,
  Compass,
  Zap,
  Send,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Loader2,
  RotateCcw,
  Mic,
  MicOff,
  History,
  TrendingUp,
  CornerDownLeft
} from 'lucide-react';
import { StarfieldCanvas } from './StarfieldCanvas';
import { MarkdownRenderer } from './MarkdownRenderer';
import { AIEcosystemService } from '../services/aiEcosystemService';
import { searchService } from '../services/searchService';
import type { ChatConversation } from './TalkView';
import {
  ExtractedProjectMeta,
  HIProjectAndZipCard,
  ZipArchiveAttachmentMeta
} from './HIProjectAndZipCard';

export type LeftNavId = 'ask_ai' | 'code' | 'hi_studio' | 'languages' | 'play_chess';
export type RightNavId = 'search' | 'visual_imagination' | 'vision_image' | 'explore' | 'new_facts';

interface NavEntry<T extends string> {
  id: T;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  accentClass: string;
}

const LEFT_NAV_ITEMS: NavEntry<LeftNavId>[] = [
  {
    id: 'ask_ai',
    label: 'Ask AI',
    subtitle: 'Streaming conversation',
    icon: MessageSquare,
    accentClass: 'text-cyan-500'
  },
  {
    id: 'code',
    label: 'Code',
    subtitle: 'Conversational IDE',
    icon: Code2,
    accentClass: 'text-sky-500'
  },
  {
    id: 'hi_studio',
    label: 'HI Studio',
    subtitle: 'Advanced ML tools',
    icon: Cpu,
    accentClass: 'text-purple-500'
  },
  {
    id: 'languages',
    label: 'Languages',
    subtitle: 'Translate & localize',
    icon: Globe,
    accentClass: 'text-indigo-500'
  },
  {
    id: 'play_chess',
    label: 'Play Chess',
    subtitle: '8×8 Tactical match',
    icon: Crown,
    accentClass: 'text-emerald-500'
  }
];

const RIGHT_NAV_ITEMS: NavEntry<RightNavId>[] = [
  {
    id: 'search',
    label: 'Search',
    subtitle: 'Web, Wiki & Research',
    icon: Search,
    accentClass: 'text-cyan-500'
  },
  {
    id: 'visual_imagination',
    label: 'Visual Imagination',
    subtitle: 'Generative scene studio',
    icon: Sparkles,
    accentClass: 'text-purple-500'
  },
  {
    id: 'vision_image',
    label: 'HI Discovery',
    subtitle: 'Visual search & AI vision',
    icon: ImageIcon,
    accentClass: 'text-sky-500'
  },
  {
    id: 'explore',
    label: 'Explore',
    subtitle: 'Knowledge topics',
    icon: Compass,
    accentClass: 'text-blue-500'
  },
  {
    id: 'new_facts',
    label: 'New Facts',
    subtitle: 'Recent discoveries',
    icon: Zap,
    accentClass: 'text-amber-500'
  }
];

const QUICK_STARTERS = [
  'Why is the sky blue?',
  'Explain photosynthesis',
  'Write Python binary search',
  'Translate Hello into 5 languages'
];

const TALK_STORAGE_KEY = 'hi_talk_conversations_v1';

interface HomeWorkspaceProps {
  query: string;
  indexDocCount: number;
  isSearchLoading: boolean;
  aiService: AIEcosystemService;
  onQueryChange: (q: string) => void;
  onRunSearch: (q: string) => void;
  onSelectLeftNav: (id: LeftNavId) => void;
  onSelectRightNav: (id: RightNavId) => void;
  onOpenFullTalk: (conversationId?: string) => void;
  onOpenHistory?: () => void;
}

export const HomeWorkspace: React.FC<HomeWorkspaceProps> = ({
  query,
  isSearchLoading,
  aiService,
  onQueryChange,
  onRunSearch,
  onSelectLeftNav,
  onSelectRightNav,
  onOpenFullTalk,
  onOpenHistory
}) => {
  const [promptInput, setPromptInput] = useState(query);
  const [inlineQuestion, setInlineQuestion] = useState<string>('');
  const [inlineAnswer, setInlineAnswer] = useState<string>('');
  const [inlineModelUsed, setInlineModelUsed] = useState<string | null>(null);
  const [inlineExtractedProject, setInlineExtractedProject] = useState<ExtractedProjectMeta | undefined>(undefined);
  const [inlineZipAttachment, setInlineZipAttachment] = useState<ZipArchiveAttachmentMeta | undefined>(undefined);
  const [activeConvId, setActiveConvId] = useState<string>(() => `conv_home_${Date.now().toString(36)}`);
  const [isStreamingReply, setIsStreamingReply] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);

  const [leftMobileOpen, setLeftMobileOpen] = useState(false);
  const [rightMobileOpen, setRightMobileOpen] = useState(false);

  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestFocused, setSuggestFocused] = useState(false);
  const [suggestItems, setSuggestItems] = useState<Array<{ text: string; kind: string }>>([]);
  const [suggestIdx, setSuggestIdx] = useState(-1);

  const abortRef = useRef<AbortController | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const composerBoxRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPromptInput(query);
  }, [query]);

  useEffect(() => {
    const trimmed = promptInput.trim();
    if (!trimmed && !suggestFocused && !suggestOpen) return;

    let mounted = true;
    suggestAbortRef.current?.abort();
    const timer = setTimeout(async () => {
      const controller = new AbortController();
      suggestAbortRef.current = controller;
      try {
        const res = await searchService.getSuggestions(trimmed, {
          signal: controller.signal,
          mode: trimmed ? 'all' : 'trending',
          limit: 5
        });
        if (!mounted || controller.signal.aborted) return;

        const next: Array<{ text: string; kind: string }> = [];
        const seen = new Set<string>();
        const push = (text: string, kind: string) => {
          const k = text.trim().toLowerCase();
          if (!k || seen.has(k) || k === trimmed.toLowerCase()) return;
          seen.add(k);
          next.push({ text: text.trim(), kind });
        };

        if (trimmed) {
          if (res.spellingCorrection) push(res.spellingCorrection, 'correction');
          (res.completions || []).forEach((c: string) => push(c, 'completion'));
          (res.relatedSearches || []).slice(0, 3).forEach((r: string) => push(r, 'refinement'));
        } else {
          (res.trendingSearches || []).slice(0, 5).forEach((t: string) => push(t, 'trending'));
        }
        setSuggestItems(next.slice(0, 7));
      } catch {
        // Ignore aborted or failed suggestion requests
      }
    }, trimmed ? 120 : 0);

    return () => {
      mounted = false;
      clearTimeout(timer);
      suggestAbortRef.current?.abort();
    };
  }, [promptInput, suggestFocused, suggestOpen]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (composerBoxRef.current && !composerBoxRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
        setSuggestFocused(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      abortRef.current?.abort();
      suggestAbortRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  const syncConversationToHistory = (
    userPrompt: string,
    assistantReply: string,
    extras?: {
      extractedProject?: ExtractedProjectMeta;
      zipArchiveAttachment?: ZipArchiveAttachmentMeta;
    }
  ) => {
    try {
      const saved = localStorage.getItem(TALK_STORAGE_KEY);
      const list: ChatConversation[] = saved ? JSON.parse(saved) : [];
      const idx = list.findIndex((c) => c.id === activeConvId);
      const now = Date.now();
      const userMsg = { id: `hm_${now}_u`, role: 'user' as const, content: userPrompt, timestamp: now };
      const botMsg = {
        id: `hm_${now}_a`,
        role: 'assistant' as const,
        content: assistantReply,
        timestamp: now + 1,
        extractedProject: extras?.extractedProject,
        zipArchiveAttachment: extras?.zipArchiveAttachment
      };

      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          updatedAt: now,
          messages: [...list[idx].messages, userMsg, botMsg]
        };
      } else {
        list.unshift({
          id: activeConvId,
          title: userPrompt.length > 42 ? userPrompt.slice(0, 42) + '…' : userPrompt,
          updatedAt: now,
          responseDepth: 'sorted',
          messages: [userMsg, botMsg]
        });
      }
      localStorage.setItem(TALK_STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
    } catch {}
  };

  const handleToggleMic = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicNote('Voice input is not supported in this browser.');
      setTimeout(() => setMicNote(null), 3000);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setPromptInput(transcript);
        onQueryChange(transcript);
      };
      rec.onerror = () => {
        setIsListening(false);
        setMicNote('Microphone unavailable or permission denied.');
        setTimeout(() => setMicNote(null), 3000);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleAskInlineAI = async (rawPrompt?: string) => {
    const clean = (rawPrompt !== undefined ? rawPrompt : promptInput).trim();
    if (!clean || isStreamingReply) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setInlineQuestion(clean);
    setInlineAnswer('');
    setInlineModelUsed(null);
    setInlineExtractedProject(undefined);
    setInlineZipAttachment(undefined);
    setInlineError(null);
    setIsStreamingReply(true);

    try {
      const result = await aiService.streamAskAIResponse({
        prompt: clean,
        conversationId: activeConvId,
        responseLevel: 'sorted',
        signal: controller.signal,
        onDelta: (chunk) => {
          setInlineAnswer((prev) => prev + chunk);
        }
      });
      const finalText = result.generatedText || '';
      const extractedProject = result?.structuredData?.extractedProject as ExtractedProjectMeta | undefined;
      const zipArchiveAttachment = result?.structuredData?.zipArchiveAttachment as ZipArchiveAttachmentMeta | undefined;
      setInlineModelUsed(result.modelUsed || 'HI Native Transformer');
      setInlineExtractedProject(extractedProject);
      setInlineZipAttachment(zipArchiveAttachment);
      if (finalText) {
        setInlineAnswer(finalText);
        syncConversationToHistory(clean, finalText, { extractedProject, zipArchiveAttachment });
      }
    } catch (err: any) {
      if (!controller.signal.aborted) {
        setInlineError(err?.message || 'Unable to generate response right now.');
      }
    } finally {
      setIsStreamingReply(false);
    }
  };

  const handleTriggerSearch = (rawPrompt?: string) => {
    const clean = (rawPrompt !== undefined ? rawPrompt : promptInput).trim();
    if (!clean) {
      onSelectRightNav('search');
      return;
    }
    onQueryChange(clean);
    onRunSearch(clean);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestItems.length > 0) {
      e.preventDefault();
      setSuggestOpen(true);
      setSuggestIdx((prev) => (prev < suggestItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp' && suggestItems.length > 0) {
      e.preventDefault();
      setSuggestIdx((prev) => (prev > 0 ? prev - 1 : suggestItems.length - 1));
    } else if (e.key === 'Escape') {
      setSuggestOpen(false);
      setSuggestIdx(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (suggestOpen && suggestIdx >= 0 && suggestIdx < suggestItems.length) {
        const picked = suggestItems[suggestIdx].text;
        setPromptInput(picked);
        onQueryChange(picked);
        setSuggestOpen(false);
        setSuggestIdx(-1);
        handleTriggerSearch(picked);
      } else {
        setSuggestOpen(false);
        handleAskInlineAI();
      }
    }
  };

  const renderNavButton = <T extends string>(
    item: NavEntry<T>,
    onSelect: (id: T) => void,
    compact = false
  ) => {
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelect(item.id)}
        className={`group w-full min-h-[44px] ${
          compact ? 'px-3 py-2.5' : 'px-3.5 py-2.5'
        } rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0a1020]/90 hover:border-cyan-500/50 hover:bg-slate-50 dark:hover:bg-slate-900/90 text-left flex items-center gap-3 transition-colors cursor-pointer`}
      >
        <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0">
          <Icon className={`w-4 h-4 ${item.accentClass}`} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-cyan-600 dark:group-hover:text-cyan-300 truncate">
            {item.label}
          </span>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {item.subtitle}
          </span>
        </span>
      </button>
    );
  };

  return (
    <main className="flex-1 w-full max-w-[1480px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 flex flex-col justify-center overflow-x-hidden">
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
        {/* DESKTOP LEFT PANEL */}
        <aside aria-label="Primary AI Actions" className="hidden lg:flex lg:col-span-3 xl:col-span-2 flex-col justify-center">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#080d1a]/85 backdrop-blur-md p-3 space-y-2 shadow-sm">
            <div className="px-1.5 pt-1 pb-1 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              AI &amp; Code
            </div>
            <nav className="space-y-2">
              {LEFT_NAV_ITEMS.map((item) => renderNavButton(item, onSelectLeftNav))}
            </nav>
          </div>
        </aside>

        {/* CENTRAL STAR-FIELD CONVERSATIONAL HUB */}
        <section
          aria-label="HI Central Workspace"
          className="lg:col-span-6 xl:col-span-8 relative rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-800 dark:border-cyan-500/25 bg-[#040814] text-white shadow-2xl min-h-[400px] sm:min-h-[480px] lg:min-h-[540px] flex flex-col justify-center"
        >
          <StarfieldCanvas />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(4,8,20,0.42)_0%,rgba(4,8,20,0.68)_75%,rgba(4,8,20,0.85)_100%)]"
          />

          <div className="relative z-10 w-full max-w-2xl mx-auto px-4 sm:px-8 py-6 sm:py-10 flex flex-col items-center text-center space-y-5">
            <div className="space-y-2.5">
              <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-2xl bg-gradient-to-tr from-cyan-400 via-sky-400 to-purple-500 text-slate-950 font-black text-lg sm:text-xl flex items-center justify-center shadow-[0_0_28px_-4px_rgba(56,189,248,0.65)]">
                HI
              </div>
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
                Welcome to HI
              </h1>
              <p className="text-xs sm:text-sm lg:text-base text-slate-300 max-w-lg mx-auto leading-relaxed">
                Your universal AI assistant for reasoning, math, coding, live web search, and multilingual translation.
              </p>
            </div>

            {/* Central Composer with Voice Input, Search, and Send */}
            <div className="w-full space-y-2.5">
              {micNote && (
                <div className="text-xs text-amber-300 bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-1.5 inline-block">
                  {micNote}
                </div>
              )}

              <div ref={composerBoxRef} className="relative w-full">
                <div className="w-full rounded-2xl bg-[#0a1022]/90 backdrop-blur-md border border-slate-700/80 focus-within:border-cyan-400/70 focus-within:ring-1 focus-within:ring-cyan-400/35 p-1.5 sm:p-2 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2 transition-all">
                  <input
                    ref={inputRef}
                    type="text"
                    role="combobox"
                    aria-expanded={suggestOpen && suggestItems.length > 0}
                    aria-controls="hi-home-suggestions-list"
                    aria-autocomplete="list"
                    value={promptInput}
                    onChange={(e) => {
                      setPromptInput(e.target.value);
                      onQueryChange(e.target.value);
                      setSuggestOpen(true);
                      setSuggestIdx(-1);
                    }}
                    onFocus={() => {
                      setSuggestFocused(true);
                      setSuggestOpen(true);
                    }}
                    onKeyDown={handleInputKeyDown}
                    placeholder="Ask HI anything, translate, calculate, or search..."
                    aria-label="Ask HI or search the web"
                    className="flex-1 min-w-0 min-h-[44px] bg-transparent px-3 py-2 text-sm sm:text-[15px] text-white placeholder:text-slate-400 focus:outline-none"
                  />

                  <div className="flex items-center justify-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      className={`min-w-[44px] min-h-[44px] p-2.5 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        isListening
                          ? 'bg-purple-500/25 border border-purple-400/60 text-purple-200'
                          : 'bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white'
                      }`}
                      aria-label={isListening ? 'Stop voice input' : 'Voice input'}
                      title={isListening ? 'Stop voice input' : 'Voice input'}
                    >
                      {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>

                    {onOpenHistory && (
                      <button
                        type="button"
                        onClick={onOpenHistory}
                        className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                        aria-label="Conversation history"
                        title="History"
                      >
                        <History className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSuggestOpen(false);
                        handleTriggerSearch();
                      }}
                      disabled={isSearchLoading}
                      className="min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      aria-label="Search the web"
                    >
                      <Search className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Search</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSuggestOpen(false);
                        handleAskInlineAI();
                      }}
                      disabled={!promptInput.trim() || isStreamingReply}
                      className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 hover:from-cyan-300 hover:to-sky-300 disabled:opacity-45 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shadow-md shadow-cyan-500/20 transition-all cursor-pointer whitespace-nowrap"
                      aria-label="Send message to HI"
                    >
                      {isStreamingReply ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{isStreamingReply ? 'Thinking' : 'Ask'}</span>
                    </button>
                  </div>
                </div>

                {suggestOpen && suggestItems.length > 0 && (
                  <div
                    id="hi-home-suggestions-list"
                    role="listbox"
                    className="absolute left-0 right-0 top-full mt-2 rounded-2xl bg-[#070d1d]/98 border border-slate-700/85 shadow-2xl backdrop-blur-md z-40 overflow-hidden text-left divide-y divide-slate-800/80"
                  >
                    <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>{promptInput.trim() ? 'Real-Time Query Refinements' : 'Trending Topics'}</span>
                      <span className="font-mono text-[10px] text-slate-500">Enter to Search</span>
                    </div>
                    {suggestItems.map((item, idx) => (
                      <div
                        key={`${item.kind}_${item.text}`}
                        role="option"
                        aria-selected={suggestIdx === idx}
                        className={`flex items-center justify-between gap-2 px-4 py-2 text-xs sm:text-sm transition-colors ${
                          suggestIdx === idx ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-200 hover:bg-slate-800/75'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPromptInput(item.text);
                            onQueryChange(item.text);
                            setSuggestOpen(false);
                            handleTriggerSearch(item.text);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer truncate py-0.5"
                        >
                          {item.kind === 'trending' || item.kind === 'refinement' ? (
                            <TrendingUp className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          ) : (
                            <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                          <span className="truncate">{item.text}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPromptInput(item.text);
                            onQueryChange(item.text);
                            setSuggestOpen(false);
                            handleAskInlineAI(item.text);
                          }}
                          className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-cyan-500/20 border border-slate-700 text-[11px] text-cyan-300 shrink-0 cursor-pointer inline-flex items-center gap-1"
                          title="Ask HI directly"
                        >
                          <span>Ask</span>
                          <CornerDownLeft className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center gap-1.5 pt-1">
                {QUICK_STARTERS.map((qText) => (
                  <button
                    key={qText}
                    type="button"
                    onClick={() => {
                      setPromptInput(qText);
                      onQueryChange(qText);
                      handleAskInlineAI(qText);
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-900/75 hover:bg-slate-800/90 border border-slate-700/70 hover:border-cyan-400/50 text-[11px] sm:text-xs text-slate-200 hover:text-cyan-300 transition-colors truncate cursor-pointer text-center"
                  >
                    {qText}
                  </button>
                ))}
              </div>
            </div>

            {(inlineQuestion || inlineError) && (
              <div className="w-full text-left rounded-2xl bg-[#070c1c]/90 backdrop-blur-md border border-slate-700/80 p-3.5 sm:p-4 space-y-2.5 shadow-xl">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <span className="text-xs font-semibold text-cyan-300 truncate">{inlineQuestion}</span>
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      setInlineQuestion('');
                      setInlineAnswer('');
                      setInlineExtractedProject(undefined);
                      setInlineZipAttachment(undefined);
                      setInlineError(null);
                      setActiveConvId(`conv_home_${Date.now().toString(36)}`);
                    }}
                    className="text-[11px] font-mono text-slate-400 hover:text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>

                {inlineError ? (
                  <p className="text-xs text-rose-300">{inlineError}</p>
                ) : !inlineAnswer && isStreamingReply ? (
                  <div className="text-xs text-slate-300 py-2 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                    <span>Constructing response...</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="max-h-56 overflow-y-auto pr-1 text-sm text-slate-100">
                      <MarkdownRenderer content={inlineAnswer} isStreaming={isStreamingReply} />
                    </div>
                    {!isStreamingReply && (inlineExtractedProject || inlineZipAttachment) && (
                      <HIProjectAndZipCard
                        extractedProject={inlineExtractedProject}
                        zipArchiveAttachment={inlineZipAttachment}
                        disableActions={isStreamingReply}
                        onTriggerZip={() => {
                          setPromptInput('.zip');
                          handleAskInlineAI('.zip');
                        }}
                      />
                    )}
                  </div>
                )}

                {!isStreamingReply && inlineAnswer && (
                  <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenFullTalk(activeConvId)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Continue in Chat</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTriggerSearch(inlineQuestion)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5 text-sky-400" />
                        <span>Search Web</span>
                      </button>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      HI Independent Model · {inlineModelUsed || 'HI-Native'} · Local Knowledge Vault
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* DESKTOP RIGHT PANEL */}
        <aside aria-label="Search and Visual Tools" className="hidden lg:flex lg:col-span-3 xl:col-span-2 flex-col justify-center">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#080d1a]/85 backdrop-blur-md p-3 space-y-2 shadow-sm">
            <div className="px-1.5 pt-1 pb-1 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Search &amp; Media
            </div>
            <nav className="space-y-2">
              {RIGHT_NAV_ITEMS.map((item) => renderNavButton(item, onSelectRightNav))}
            </nav>
          </div>
        </aside>
      </div>

      {/* MOBILE ADAPTIVE NAVIGATION DECK (< lg) */}
      <div className="lg:hidden mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <section aria-label="Mobile AI Actions" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#080d1a]/90 overflow-hidden">
          <button
            type="button"
            onClick={() => setLeftMobileOpen((v) => !v)}
            aria-expanded={leftMobileOpen}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-left border-b border-slate-100 dark:border-slate-800/80 cursor-pointer"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              AI, Code &amp; Tools
            </span>
            {leftMobileOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>
          {leftMobileOpen && (
            <nav className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {LEFT_NAV_ITEMS.map((item) => renderNavButton(item, onSelectLeftNav, true))}
            </nav>
          )}
        </section>

        <section aria-label="Mobile Search and Media" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#080d1a]/90 overflow-hidden">
          <button
            type="button"
            onClick={() => setRightMobileOpen((v) => !v)}
            aria-expanded={rightMobileOpen}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-left border-b border-slate-100 dark:border-slate-800/80 cursor-pointer"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Search, Images &amp; Explore
            </span>
            {rightMobileOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>
          {rightMobileOpen && (
            <nav className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {RIGHT_NAV_ITEMS.map((item) => renderNavButton(item, onSelectRightNav, true))}
            </nav>
          )}
        </section>
      </div>
    </main>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 — Unified Navigation Bar (Simple Top-Level Experience + Advanced Section)
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Compass,
  Database,
  Activity,
  MessageSquare,
  Sun,
  Moon,
  Settings,
  ChevronDown,
  User,
  Bell,
  Bookmark,
  Cpu,
  Globe,
  SlidersHorizontal,
  Menu,
  X,
  Search,
  Code2,
  ShieldCheck,
  Image as ImageIcon,
  History,
  HardDrive
} from 'lucide-react';
import { DocumentType } from '../engine/types';

interface NavbarProps {
  activeScreen: 'home' | 'ai_talk' | 'search_curiosity' | 'hi_languages' | 'hi_code' | 'benchmark' | 'hi_discovery';
  activeCategory: DocumentType | 'all';
  activeSearchMode?: 'standard' | 'deep_research';
  indexDocCount: number;
  theme: 'dark' | 'light';
  lang: string;
  bookmarkCount: number;
  onToggleTheme: () => void;
  onSelectLanguage: (langCode: string) => void;
  onSelectCategory: (cat: DocumentType | 'all') => void;
  onNavigateHome: () => void;
  onNavigateAiTalk: () => void;
  onNavigateSearch: () => void;
  onNavigateResearch?: () => void;
  onNavigateDiscovery?: () => void;
  onNavigateLanguages?: () => void;
  onNavigateCode?: () => void;
  onNavigateBenchmark?: () => void;
  onOpenCrawler: () => void;
  onOpenEvaluation: () => void;
  onOpenKnowledgeGraph: () => void;
  onOpenNeuralLab: () => void;
  onOpenKnowledgeVault?: () => void;
  onOpenEcosystemHub?: () => void;
  onOpenGoogleDrive?: () => void;
  onOpenWorkspaceModal: (tab: 'alerts' | 'bookmarks' | 'settings' | 'history') => void;
  onOpenMobileFilters?: () => void;
}

const ADVANCED_VERTICALS: Array<{ id: DocumentType | 'all'; label: string }> = [
  { id: 'all', label: 'All Sources' },
  { id: 'web', label: 'General Web' },
  { id: 'wikipedia', label: 'Wikipedia' },
  { id: 'academic', label: 'Academic' },
  { id: 'research', label: 'Scientific Research' },
  { id: 'news', label: 'News' },
  { id: 'video', label: 'Videos' },
  { id: 'google', label: 'Google Connector' }
];

const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'es', label: 'ES' },
  { code: 'fr', label: 'FR' },
  { code: 'de', label: 'DE' },
  { code: 'hi', label: 'HI' },
  { code: 'ja', label: 'JA' }
];

export const Navbar: React.FC<NavbarProps> = ({
  activeScreen,
  activeCategory,
  activeSearchMode = 'standard',
  indexDocCount,
  theme,
  lang,
  bookmarkCount,
  onToggleTheme,
  onSelectLanguage,
  onSelectCategory,
  onNavigateHome,
  onNavigateAiTalk,
  onNavigateSearch,
  onNavigateResearch,
  onNavigateDiscovery,
  onNavigateLanguages,
  onNavigateCode,
  onNavigateBenchmark,
  onOpenCrawler,
  onOpenEvaluation,
  onOpenKnowledgeGraph,
  onOpenNeuralLab,
  onOpenKnowledgeVault,
  onOpenEcosystemHub,
  onOpenGoogleDrive,
  onOpenWorkspaceModal,
  onOpenMobileFilters
}) => {
  const [hamburgerOpen, setHamburgerOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeMenus = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setHamburgerOpen(false);
        setAdvancedOpen(false);
        setProfileOpen(false);
      }
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHamburgerOpen(false);
        setAdvancedOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', closeMenus);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeMenus);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const isSearchActive =
    activeScreen === 'search_curiosity' && activeSearchMode === 'standard' && activeCategory !== 'image';
  const isResearchActive = activeScreen === 'search_curiosity' && activeSearchMode === 'deep_research';
  const isImagesActive = activeScreen === 'hi_discovery' || (activeScreen === 'search_curiosity' && activeCategory === 'image');

  return (
    <header
      ref={navRef}
      className="px-2.5 sm:px-6 py-2 sm:py-2.5 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#050811]/95 backdrop-blur-xl sticky top-0 z-40 transition-colors"
    >
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        {/* Left: Hamburger + HI Brand */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 relative">
          <button
            type="button"
            onClick={() => {
              setHamburgerOpen((v) => !v);
              setAdvancedOpen(false);
              setProfileOpen(false);
            }}
            className={`p-2 rounded-lg border transition-colors cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center ${
              hamburgerOpen
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-600 dark:text-cyan-300'
                : 'bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
            aria-label="Open navigation menu"
            aria-expanded={hamburgerOpen}
            aria-haspopup="menu"
          >
            {hamburgerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          {hamburgerOpen && (
            <div
              role="menu"
              aria-label="HI navigation menu"
              className="absolute left-0 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] max-h-[80dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-cyan-500/25 shadow-2xl p-2 z-[70] text-xs space-y-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onNavigateHome();
                  setHamburgerOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-xl text-left font-semibold flex items-center gap-2.5 cursor-pointer min-h-[40px] ${
                  activeScreen === 'home'
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-transparent'
                }`}
              >
                <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-cyan-600 dark:text-cyan-400 flex items-center justify-center font-bold">
                  ⌂
                </span>
                <span>Home</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onNavigateAiTalk();
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer min-h-[40px]"
              >
                <MessageSquare className="w-4 h-4 text-cyan-500" />
                <span>Chat</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onNavigateSearch();
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer min-h-[40px]"
              >
                <Search className="w-4 h-4 text-sky-500" />
                <span>Search</span>
              </button>

              {onNavigateResearch && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onNavigateResearch();
                    setHamburgerOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer min-h-[40px]"
                >
                  <Compass className="w-4 h-4 text-blue-500" />
                  <span>Research</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (onNavigateDiscovery) onNavigateDiscovery();
                  else onSelectCategory('image');
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer min-h-[40px]"
              >
                <ImageIcon className="w-4 h-4 text-purple-500" />
                <span>HI Discovery (Vision &amp; Images)</span>
              </button>

              {onNavigateCode && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onNavigateCode();
                    setHamburgerOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer min-h-[40px]"
                >
                  <Code2 className="w-4 h-4 text-sky-500" />
                  <span>Code</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenWorkspaceModal('history');
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer min-h-[40px]"
              >
                <History className="w-4 h-4 text-cyan-500" />
                <span>History</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenWorkspaceModal('settings');
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer min-h-[40px]"
              >
                <Settings className="w-4 h-4 text-slate-500" />
                <span>Settings</span>
              </button>

              {onOpenGoogleDrive && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenGoogleDrive();
                    setHamburgerOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 flex items-center gap-2.5 cursor-pointer min-h-[40px] font-semibold"
                >
                  <HardDrive className="w-4 h-4 text-cyan-500" />
                  <span>Google Drive</span>
                </button>
              )}

              <div className="border-t border-slate-200 dark:border-slate-800 my-1" />
              <div className="px-2 pt-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Advanced
              </div>

              {onNavigateLanguages && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onNavigateLanguages();
                    setHamburgerOpen(false);
                  }}
                  className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer min-h-[36px]"
                >
                  <Globe className="w-3.5 h-3.5 text-indigo-500" />
                  <span>HI Languages</span>
                </button>
              )}

              {onNavigateBenchmark && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onNavigateBenchmark();
                    setHamburgerOpen(false);
                  }}
                  className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer min-h-[36px]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>699 Benchmark Suite</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenWorkspaceModal('bookmarks');
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between cursor-pointer min-h-[36px]"
              >
                <span className="flex items-center gap-2">
                  <Bookmark className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Saved Results</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">{bookmarkCount}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenWorkspaceModal('alerts');
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer min-h-[36px]"
              >
                <Bell className="w-3.5 h-3.5 text-sky-500" />
                <span>Search Alerts</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenKnowledgeGraph();
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer min-h-[36px]"
              >
                <Compass className="w-3.5 h-3.5 text-sky-500" />
                <span>Knowledge Graph</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenNeuralLab();
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer min-h-[36px]"
              >
                <Cpu className="w-3.5 h-3.5 text-purple-500" />
                <span>HI Neural Lab</span>
              </button>

              {onOpenKnowledgeVault && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenKnowledgeVault();
                    setHamburgerOpen(false);
                  }}
                  className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer min-h-[36px]"
                >
                  <Database className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Knowledge Vault</span>
                </button>
              )}

              {onOpenEcosystemHub && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenEcosystemHub();
                    setHamburgerOpen(false);
                  }}
                  className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer min-h-[36px]"
                >
                  <Activity className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Ecosystem Hub (20 Specialists)</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenCrawler();
                  setHamburgerOpen(false);
                }}
                className="w-full px-3 py-1.5 rounded-xl text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between cursor-pointer min-h-[36px]"
              >
                <span className="flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Crawler &amp; Index</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">{indexDocCount}</span>
              </button>
            </div>
          )}

          {activeScreen === 'search_curiosity' && onOpenMobileFilters && (
            <button
              type="button"
              onClick={onOpenMobileFilters}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              aria-label="Open filters"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onNavigateHome}
            className="flex items-center gap-2 group cursor-pointer min-w-0"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-black text-slate-950 text-sm shadow-lg shadow-cyan-500/25 shrink-0">
              HI
            </div>
            <div className="text-left min-w-0">
              <span className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors truncate block leading-none">
                HI 3.0
              </span>
              <span className="hidden sm:block text-[10px] font-mono text-slate-500 dark:text-cyan-400/80 mt-0.5">
                UNIVERSAL AI
              </span>
            </div>
          </button>
        </div>

        {/* Center: Clean Unified Primary Tabs */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 text-xs font-medium">
          <button
            type="button"
            onClick={onNavigateAiTalk}
            className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[38px]"
          >
            <MessageSquare className="w-3.5 h-3.5 text-cyan-500" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={onNavigateSearch}
            className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[38px] ${
              isSearchActive
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-semibold border border-cyan-500/30'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Search className="w-3.5 h-3.5 text-sky-500" />
            <span>Search</span>
          </button>

          {onNavigateResearch && (
            <button
              type="button"
              onClick={onNavigateResearch}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[38px] ${
                isResearchActive
                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold border border-blue-500/30'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-blue-500" />
              <span>Research</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (activeScreen === 'search_curiosity') {
                onSelectCategory('image');
              } else if (onNavigateDiscovery) {
                onNavigateDiscovery();
              } else {
                onSelectCategory('image');
              }
            }}
            className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[38px] ${
              isImagesActive
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-semibold border border-cyan-500/30'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-purple-500" />
            <span>Discovery</span>
          </button>

          {onNavigateCode && (
            <button
              type="button"
              onClick={onNavigateCode}
              className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[38px]"
            >
              <Code2 className="w-3.5 h-3.5 text-sky-500" />
              <span>Code</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenWorkspaceModal('history')}
            className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[38px]"
          >
            <History className="w-3.5 h-3.5 text-cyan-500" />
            <span>History</span>
          </button>

          {/* Advanced Tools & Engine Internals */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setAdvancedOpen((v) => !v);
                setProfileOpen(false);
              }}
              className="px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer min-h-[38px]"
            >
              <span>Advanced</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {advancedOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 shadow-2xl py-2 z-50 text-xs">
                <div className="px-3.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Source Filters
                </div>
                <div className="grid grid-cols-2 gap-1 px-2 pb-2">
                  {ADVANCED_VERTICALS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        onSelectCategory(cat.id);
                        setAdvancedOpen(false);
                      }}
                      className={`px-2 py-1.5 rounded-lg text-left text-[11px] truncate cursor-pointer ${
                        activeScreen === 'search_curiosity' && activeCategory === cat.id
                          ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                <div className="px-3.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Labs &amp; Architecture
                </div>
                {onNavigateLanguages && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateLanguages();
                      setAdvancedOpen(false);
                    }}
                    className="w-full px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-indigo-500" />
                    <span>HI Languages</span>
                  </button>
                )}
                {onNavigateBenchmark && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateBenchmark();
                      setAdvancedOpen(false);
                    }}
                    className="w-full px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>699 Benchmark Suite</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onOpenCrawler();
                    setAdvancedOpen(false);
                  }}
                  className="w-full px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Database className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Crawler &amp; Index</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">{indexDocCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenKnowledgeGraph();
                    setAdvancedOpen(false);
                  }}
                  className="w-full px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-sky-500" />
                  <span>Knowledge Graph</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenEvaluation();
                    setAdvancedOpen(false);
                  }}
                  className="w-full px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Evaluation Lab</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenNeuralLab();
                    setAdvancedOpen(false);
                  }}
                  className="w-full px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5 text-purple-500" />
                  <span>HI Neural Lab</span>
                </button>
                {onOpenKnowledgeVault && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenKnowledgeVault();
                      setAdvancedOpen(false);
                    }}
                    className="w-full px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Knowledge Vault</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <select
            aria-label="Search language"
            value={lang}
            onChange={(e) => onSelectLanguage(e.target.value)}
            className="min-h-[38px] px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:border-cyan-500"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleTheme}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-amber-300 cursor-pointer transition-colors flex items-center justify-center"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          {onOpenGoogleDrive && (
            <button
              type="button"
              onClick={onOpenGoogleDrive}
              className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              aria-label="Google Drive"
              title="Google Drive Integration & Archive Transfer"
            >
              <HardDrive className="w-3.5 h-3.5 text-cyan-500" />
              <span>Drive</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenWorkspaceModal('settings')}
            className="hidden sm:flex min-w-[40px] min-h-[40px] p-2 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer items-center justify-center"
            aria-label="Settings"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setAdvancedOpen(false);
              }}
              className="w-9 h-9 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs flex items-center justify-center shadow-md shadow-cyan-500/20 cursor-pointer"
              aria-label="HI workspace menu"
            >
              <User className="w-4 h-4" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 shadow-2xl py-1.5 z-50 text-xs">
                <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800">
                  <div className="font-bold text-slate-900 dark:text-white">HI Workspace</div>
                  <div className="text-[10px] font-mono text-slate-500">HI 3.0</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenWorkspaceModal('history');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Conversation History</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenWorkspaceModal('bookmarks');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Bookmark className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Saved Results</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">{bookmarkCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenWorkspaceModal('alerts');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 text-sky-500" />
                  <span>Search Alerts</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenWorkspaceModal('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-2 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" />
                  <span>Settings</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

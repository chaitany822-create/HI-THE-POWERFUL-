/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Universal Search Intelligence Engine & Independent HYDROGEN Ecosystem
 * Preserves Home screen & AI Talk while delivering the 3-column HI SEARCH ENGINE 3.0 workspace:
 *   - Top Navigation + Theme Switcher (Dark/Light) + Language Selector + More & Workspace Profile
 *   - Left Sidebar: New Search, Persistent History, Quick Filters, Advanced Search
 *   - Center Workspace: Standard Search + 9-Step Deep Research + 8 Categories (All, Web, Wiki, Academic, Research, News, Images, Videos)
 *   - Research Tools: Generate AI Summary, Create Mind Map, Export (TXT/CSV/JSON/PDF), Set Alert
 *   - Right Sidebar: Interactive SVG Knowledge Graph + Quick Information Panel + Live Source Diagnostics
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  Globe,
  Image as ImageIcon,
  Newspaper,
  GraduationCap,
  Microscope,
  BookOpen,
  Video,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  AlertTriangle,
  MessageSquare,
  RotateCcw,
  Info,
  Download,
  Network,
  Bell,
  Layers,
  Compass,
  FileText
} from 'lucide-react';
import { Navbar } from './components/Navbar';
import { SearchBar } from './components/SearchBar';
import { AnswerCard } from './components/AnswerCard';
import { ResultItem } from './components/ResultItem';
import { ImageResults } from './components/ImageResults';
import { AcademicResults } from './components/AcademicResults';
import { VideoResults } from './components/VideoResults';
import { DeepResearchView } from './components/DeepResearchView';
import { QuickViewPanel } from './components/QuickViewPanel';
import { LeftSearchSidebar, SearchHistoryEntry } from './components/LeftSearchSidebar';
import { RightKnowledgeSidebar } from './components/RightKnowledgeSidebar';
import { InnovationTabs } from './components/InnovationTabs';
import { CrawlerModal } from './components/CrawlerModal';
import { EvaluationModal } from './components/EvaluationModal';
import { KnowledgeGraphModal } from './components/KnowledgeGraphModal';
import { WikipediaArticleModal } from './components/WikipediaArticleModal';
import { HINeuralLabModal } from './components/HINeuralLabModal';
import { KnowledgeVaultModal } from './components/KnowledgeVaultModal';
import { EcosystemHubModal } from './components/EcosystemHubModal';
import { MindMapModal } from './components/MindMapModal';
import { AlertsModal, BookmarkedResult } from './components/AlertsModal';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { TalkView } from './components/TalkView';
import { LanguagesView } from './components/LanguagesView';
import { HICodeView } from './components/HICodeView';
import { BenchmarkView } from './components/BenchmarkView';
import { HomeWorkspace, LeftNavId, RightNavId } from './components/HomeWorkspace';
import { ChessModal } from './components/ChessModal';
import { HIDiscoveryWorkspace } from './components/HIDiscoveryWorkspace';
import {
  CodeStudioModal,
  HIStudioModal,
  LanguagesModal,
  VisualImaginationModal,
  VisionImageModal,
  ExploreModal,
  NewFactsModal
} from './components/HomeFeatureModals';

import { searchService } from './services/searchService';
import { AIEcosystemService } from './services/aiEcosystemService';
import {
  UnifiedPipelineResult,
  DeepResearchReport,
  DocumentType,
  IndexedDocument,
  SearchFilter,
  SearchResultItem
} from './engine/types';
import type { WikipediaFullArticle } from './engine/connectors/sourceConnectors';
import type { SearchIntegrationsConfigStatus } from './server/searchIntegrations';
import { ACCEPTANCE_BENCHMARKS } from './engine/evaluation/qualityEvaluator';

const aiService = new AIEcosystemService();

const HISTORY_STORAGE_KEY = 'hi_search_history_v2';
const BOOKMARKS_STORAGE_KEY = 'hi_bookmarks_v1';
const THEME_STORAGE_KEY = 'hi_theme_mode';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeScreen, setActiveScreen] = useState<'home' | 'ai_talk' | 'search_curiosity' | 'hi_languages' | 'hi_code' | 'benchmark' | 'hi_discovery'>('home');
  const [discoveryInitialQuery, setDiscoveryInitialQuery] = useState('Show me images of Saturn');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return 'dark';
  });

  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'standard' | 'deep_research'>('standard');
  const [activeTab, setActiveTab] = useState<DocumentType | 'all'>('all');
  const [filter, setFilter] = useState<SearchFilter>({
    dateRange: 'all',
    minAuthority: 0,
    lang: 'en',
    domain: '',
    fileType: 'all',
    page: 1
  });

  // Search History & Bookmarks
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [bookmarks, setBookmarks] = useState<BookmarkedResult[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Results & Deep Research States
  const [searchResult, setSearchResult] = useState<UnifiedPipelineResult | null>(null);
  const [deepReport, setDeepReport] = useState<DeepResearchReport | null>(null);
  const [searchConfig, setSearchConfig] = useState<SearchIntegrationsConfigStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // On-demand HYDROGEN AI Summary Overlay
  const [aiSummaryText, setAiSummaryText] = useState<string | null>(null);
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);
  const [aiSummaryError, setAiSummaryError] = useState<string | null>(null);

  // Wikipedia Full Article Reader State
  const [wikiArticle, setWikiArticle] = useState<WikipediaFullArticle | null>(null);
  const [isWikiArticleLoading, setIsWikiArticleLoading] = useState(false);
  const [wikiArticleError, setWikiArticleError] = useState<string | null>(null);

  // Persistent Inline Quick View Preview State
  const [activePreviewDocument, setActivePreviewDocument] = useState<IndexedDocument | null>(null);

  // Thematic Clusters State
  const [showClusters, setShowClusters] = useState(false);
  const [expandedClusters, setExpandedClusters] = useState<Record<string, boolean>>({});
  const toggleClusterExpand = (clusterId: string) => {
    setExpandedClusters((prev) => ({ ...prev, [clusterId]: !prev[clusterId] }));
  };

  // Modals & Drawers
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [showCrawlerModal, setShowCrawlerModal] = useState(false);
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [showGraphModal, setShowGraphModal] = useState(false);
  const [showNeuralLabModal, setShowNeuralLabModal] = useState(false);
  const [showKnowledgeVaultModal, setShowKnowledgeVaultModal] = useState(false);
  const [showEcosystemHubModal, setShowEcosystemHubModal] = useState(false);
  const [showGoogleDriveModal, setShowGoogleDriveModal] = useState(false);
  const [showMindMapModal, setShowMindMapModal] = useState(false);
  const [showChessModal, setShowChessModal] = useState(false);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [showHIStudioModal, setShowHIStudioModal] = useState(false);
  const [showLanguagesModal, setShowLanguagesModal] = useState(false);
  const [showVisualImaginationModal, setShowVisualImaginationModal] = useState(false);
  const [visualStudioPrefill, setVisualStudioPrefill] = useState<{ prompt?: string; referenceUrl?: string }>({});
  const [showVisionImageModal, setShowVisionImageModal] = useState(false);
  const [showExploreModal, setShowExploreModal] = useState(false);
  const [showNewFactsModal, setShowNewFactsModal] = useState(false);
  const [workspaceModal, setWorkspaceModal] = useState<{ open: boolean; tab: 'alerts' | 'bookmarks' | 'settings' | 'history' }>({
    open: false,
    tab: 'history'
  });
  const [resumeChatId, setResumeChatId] = useState<string | null>(null);
  const [showAdvancedSearchTabs, setShowAdvancedSearchTabs] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const [indexDocCount, setIndexDocCount] = useState(23);
  const [currentPage, setCurrentPage] = useState(1);
  const resultsPerPage = 8;

  // Apply Tailwind dark mode root class cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(searchHistory.slice(0, 30)));
    } catch {}
  }, [searchHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks.slice(0, 50)));
    } catch {}
  }, [bookmarks]);

  useEffect(() => {
    searchService.getIndexStats().then((s) => setIndexDocCount(s?.totalDocuments || 23));
    searchService.getSearchConfigStatus().then(setSearchConfig).catch(() => {});
  }, []);

  const recordSearchHistory = (q: string, category: DocumentType | 'all') => {
    const entry: SearchHistoryEntry = {
      id: `hist_${Date.now().toString(36)}`,
      query: q,
      category,
      timestamp: Date.now()
    };
    setSearchHistory((prev) => [entry, ...prev.filter((h) => h.query.toLowerCase() !== q.toLowerCase())].slice(0, 25));
  };

  // Execute HI Search Engine Pipeline (Standard or 9-Step Deep Research)
  const handleExecuteSearch = async (
    targetQuery: string,
    overrideTab?: DocumentType | 'all',
    overrideFilter?: SearchFilter,
    overrideMode?: 'standard' | 'deep_research'
  ) => {
    const q = targetQuery.trim();
    if (!q) return;

    const effectiveTab = overrideTab !== undefined ? overrideTab : activeTab;
    const effectiveFilter: SearchFilter = overrideFilter || { ...filter, page: 1 };
    const effectiveMode = overrideMode || searchMode;

    setIsLoading(true);
    setError(null);
    setAiSummaryText(null);
    setAiSummaryError(null);
    setCurrentPage(effectiveFilter.page || 1);
    setActiveScreen('search_curiosity');
    recordSearchHistory(q, effectiveTab);

    try {
      if (effectiveMode === 'deep_research') {
        const [report, standard] = await Promise.all([
          searchService.runDeepResearch(q, {
            lang: effectiveFilter.lang,
            domain: effectiveFilter.domain,
            dateRange: effectiveFilter.dateRange
          }),
          searchService.search(q, effectiveFilter, effectiveTab)
        ]);
        setDeepReport(report);
        setSearchResult(standard);
      } else {
        const result = await searchService.search(q, effectiveFilter, effectiveTab);
        setSearchResult(result);
        setDeepReport(null);
      }
    } catch (err: any) {
      setError(err?.message || 'An error occurred while executing the search request.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTryOfflineFallback = async () => {
    const q = query.trim();
    if (!q) return;
    setIsLoading(true);
    setError(null);
    try {
      const localRes = await searchService.searchOfflineLocal(q, filter, activeTab);
      setSearchResult(localRes);
      setDeepReport(null);
    } catch (err: any) {
      setError(err?.message || 'Local index search failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTabChange = (newTab: DocumentType | 'all') => {
    setActiveTab(newTab);
    setActiveScreen('search_curiosity');
    const nextFilter = { ...filter, page: 1 };
    setFilter(nextFilter);
    if (query.trim()) {
      handleExecuteSearch(query, newTab, nextFilter, 'standard');
      setSearchMode('standard');
    }
  };

  const handleLangChange = (langCode: string) => {
    const nextFilter = { ...filter, lang: langCode, page: 1 };
    setFilter(nextFilter);
    if (query.trim()) {
      handleExecuteSearch(query, activeTab, nextFilter);
    }
  };

  const handleNavigateHome = () => {
    setActiveScreen('home');
    setActiveTab('all');
    setSearchMode('standard');
    setQuery('');
    setSearchResult(null);
    setDeepReport(null);
    setError(null);
    setAiSummaryText(null);
    setAiSummaryError(null);
    setShowMobileFilters(false);
    setExportOpen(false);
    setActivePreviewDocument(null);
  };

  const handleNewSearch = () => {
    setQuery('');
    setSearchResult(null);
    setDeepReport(null);
    setError(null);
    setAiSummaryText(null);
    setAiSummaryError(null);
    setActivePreviewDocument(null);
    setActiveScreen('search_curiosity');
  };

  const handleToggleBookmark = (item: SearchResultItem) => {
    const doc = item.document;
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.url === doc.url);
      if (exists) {
        return prev.filter((b) => b.url !== doc.url);
      }
      return [
        {
          id: doc.id,
          title: doc.title,
          url: doc.url,
          source: doc.verification?.publisher || doc.source,
          snippet: doc.snippet,
          savedAt: Date.now()
        },
        ...prev
      ];
    });
  };

  const handleGenerateAISummary = async () => {
    if (!query.trim()) return;
    setAiSummaryLoading(true);
    setAiSummaryError(null);
    try {
      const grounded = await aiService.executeGroundedGeneration(query, 'web', 'session_search_summary');
      setAiSummaryText(grounded.groundedAnswer);
    } catch (err: any) {
      setAiSummaryError(err?.message || 'HYDROGEN AI summary is currently unavailable.');
    } finally {
      setAiSummaryLoading(false);
    }
  };

  const handleExportResults = (format: 'txt' | 'csv' | 'json' | 'pdf') => {
    setExportOpen(false);
    if (format === 'pdf') {
      window.print();
      return;
    }

    const baseName = `hi-search-${(query || 'results').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
    const items = searchResult?.results || [];

    if (format === 'json') {
      downloadTextFile(
        `${baseName}.json`,
        JSON.stringify({ query, generatedAt: new Date().toISOString(), deepReport, results: items }, null, 2),
        'application/json'
      );
      return;
    }

    if (format === 'csv') {
      const header = ['Rank', 'Title', 'Publisher', 'Type', 'Score', 'URL', 'Snippet'];
      const rows = items.map((it, idx) => [
        String(idx + 1),
        `"${(it.document.title || '').replace(/"/g, '""')}"`,
        `"${(it.document.verification?.publisher || it.document.source || '').replace(/"/g, '""')}"`,
        it.document.type,
        String(it.score),
        `"${(it.document.url || '').replace(/"/g, '""')}"`,
        `"${(it.document.snippet || '').replace(/"/g, '""')}"`
      ]);
      downloadTextFile(`${baseName}.csv`, [header.join(','), ...rows.map((r) => r.join(','))].join('\n'), 'text/csv');
      return;
    }

    const lines = [
      `HI SEARCH ENGINE 3.0 — Export Report`,
      `Query: ${query}`,
      `Exported: ${new Date().toISOString()}`,
      ''
    ];
    if (deepReport) {
      for (const sec of deepReport.sections) {
        lines.push(`## ${sec.heading}\n${sec.content}\n`);
      }
    }
    items.forEach((it, idx) => {
      lines.push(`${idx + 1}. ${it.document.title} (${it.document.source})`);
      lines.push(`   ${it.document.url}`);
      lines.push(`   ${it.document.snippet}\n`);
    });
    downloadTextFile(`${baseName}.txt`, lines.join('\n'), 'text/plain');
  };

  const handleOpenWikipediaArticle = async (title: string, pageId?: number, lang?: string) => {
    setIsWikiArticleLoading(true);
    setWikiArticleError(null);
    try {
      const article = await searchService.getWikipediaArticle({
        title,
        pageId,
        lang: lang || filter.lang || 'en'
      });
      setWikiArticle(article);
    } catch (err: any) {
      setWikiArticleError(err?.message || 'Unable to load full Wikipedia article.');
    } finally {
      setIsWikiArticleLoading(false);
    }
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1) return;
    setCurrentPage(nextPage);
    if (activeTab === 'wikipedia' || activeTab === 'google') {
      const nextFilter = { ...filter, page: nextPage };
      setFilter(nextFilter);
      handleExecuteSearch(query, activeTab, nextFilter);
    }
  };

  const displayedResults = searchResult ? searchResult.results : [];
  const isServerPaginated = activeTab === 'wikipedia' || activeTab === 'google';
  const totalPages = isServerPaginated
    ? searchResult?.pagination?.hasNextPage
      ? currentPage + 1
      : currentPage
    : Math.max(1, Math.ceil(displayedResults.length / resultsPerPage));

  const paginatedItems = isServerPaginated
    ? displayedResults.slice(0, resultsPerPage)
    : displayedResults.slice((currentPage - 1) * resultsPerPage, currentPage * resultsPerPage);

  const clusteredResults = React.useMemo(() => {
    if (!showClusters || displayedResults.length === 0) return [];
    return searchService.clusterResults(displayedResults);
  }, [showClusters, displayedResults]);

  if (activeScreen === 'ai_talk') {
    return (
      <TalkView
        aiService={aiService}
        initialConversationId={resumeChatId}
        onNavigateHome={handleNavigateHome}
        onNavigateSearch={() => setActiveScreen('search_curiosity')}
      />
    );
  }

  if (activeScreen === 'hi_languages') {
    return (
      <LanguagesView
        activeSearchLang={filter.lang || 'en'}
        theme={theme}
        aiService={aiService}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSelectSearchLang={handleLangChange}
        onSearchInLanguage={(q, langCode) => {
          const nextF = { ...filter, lang: langCode, page: 1 };
          setFilter(nextF);
          setQuery(q);
          setActiveScreen('search_curiosity');
          handleExecuteSearch(q, 'wikipedia', nextF);
        }}
        onNavigateHome={handleNavigateHome}
      />
    );
  }

  if (activeScreen === 'hi_code') {
    return (
      <HICodeView
        aiService={aiService}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onNavigateHome={handleNavigateHome}
      />
    );
  }

  if (activeScreen === 'benchmark') {
    return (
      <BenchmarkView
        aiService={aiService}
        onNavigateHome={handleNavigateHome}
      />
    );
  }

  if (activeScreen === 'hi_discovery') {
    return (
      <>
        <HIDiscoveryWorkspace
          initialQuery={discoveryInitialQuery}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onNavigateHome={handleNavigateHome}
          onOpenInVisualStudio={(imageUrl, title) => {
            setVisualStudioPrefill({
              prompt: `Reimagine and enhance: ${title}`,
              referenceUrl: imageUrl
            });
            setShowVisualImaginationModal(true);
          }}
        />
        <VisualImaginationModal
          isOpen={showVisualImaginationModal}
          onClose={() => setShowVisualImaginationModal(false)}
          aiService={aiService}
          initialPrompt={visualStudioPrefill.prompt}
          initialReferenceUrl={visualStudioPrefill.referenceUrl}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#050811] dark:text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200 relative overflow-x-hidden transition-colors duration-200">
      {/* Background Ambient Glows */}
      <div className="hidden dark:block absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-gradient-to-b from-cyan-600/15 via-blue-600/10 to-transparent blur-[130px] pointer-events-none" />
      <div className="hidden dark:block absolute top-1/3 -left-40 w-[500px] h-[500px] bg-cyan-500/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="hidden dark:block absolute top-2/3 -right-40 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[140px] pointer-events-none" />

      {/* Universal Top Navbar */}
      <Navbar
        activeScreen={activeScreen}
        activeCategory={activeTab}
        activeSearchMode={searchMode}
        indexDocCount={indexDocCount}
        theme={theme}
        lang={filter.lang || 'en'}
        bookmarkCount={bookmarks.length}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSelectLanguage={handleLangChange}
        onSelectCategory={handleTabChange}
        onNavigateHome={handleNavigateHome}
        onNavigateAiTalk={() => {
          setResumeChatId(null);
          setActiveScreen('ai_talk');
        }}
        onNavigateSearch={() => {
          setSearchMode('standard');
          setActiveScreen('search_curiosity');
        }}
        onNavigateResearch={() => {
          setSearchMode('deep_research');
          setActiveScreen('search_curiosity');
          if (query.trim()) {
            handleExecuteSearch(query, activeTab, filter, 'deep_research');
          }
        }}
        onNavigateDiscovery={() => {
          setDiscoveryInitialQuery(query.trim() || 'Show me images of Saturn');
          setActiveScreen('hi_discovery');
        }}
        onNavigateLanguages={() => setActiveScreen('hi_languages')}
        onNavigateCode={() => setActiveScreen('hi_code')}
        onNavigateBenchmark={() => setActiveScreen('benchmark')}
        onOpenCrawler={() => setShowCrawlerModal(true)}
        onOpenEvaluation={() => setShowEvaluationModal(true)}
        onOpenKnowledgeGraph={() => setShowGraphModal(true)}
        onOpenNeuralLab={() => setShowNeuralLabModal(true)}
        onOpenKnowledgeVault={() => setShowKnowledgeVaultModal(true)}
        onOpenEcosystemHub={() => setShowEcosystemHubModal(true)}
        onOpenGoogleDrive={() => setShowGoogleDriveModal(true)}
        onOpenWorkspaceModal={(tab) => setWorkspaceModal({ open: true, tab })}
        onOpenMobileFilters={() => setShowMobileFilters(true)}
      />

      {/* ========================================== */}
      {/* 1. UPGRADED RESPONSIVE HOME WORKSPACE      */}
      {/* ========================================== */}
      {activeScreen === 'home' && (
        <HomeWorkspace
          query={query}
          indexDocCount={indexDocCount}
          isSearchLoading={isLoading}
          aiService={aiService}
          onQueryChange={setQuery}
          onRunSearch={(q) => {
            setQuery(q);
            handleExecuteSearch(q);
          }}
          onSelectLeftNav={(id: LeftNavId) => {
            if (id === 'ask_ai') {
              setResumeChatId(null);
              setActiveScreen('ai_talk');
            } else if (id === 'code') setActiveScreen('hi_code');
            else if (id === 'hi_studio') setShowHIStudioModal(true);
            else if (id === 'languages') setActiveScreen('hi_languages');
            else if (id === 'play_chess') setShowChessModal(true);
          }}
          onSelectRightNav={(id: RightNavId) => {
            if (id === 'search') {
              if (query.trim()) handleExecuteSearch(query);
              else setActiveScreen('search_curiosity');
            } else if (id === 'visual_imagination') {
              setShowVisualImaginationModal(true);
            } else if (id === 'vision_image') {
              setDiscoveryInitialQuery(query.trim() || 'Show me images of Saturn');
              setActiveScreen('hi_discovery');
            } else if (id === 'explore') {
              setShowExploreModal(true);
            } else if (id === 'new_facts') {
              setShowNewFactsModal(true);
            }
          }}
          onOpenFullTalk={(convId) => {
            setResumeChatId(convId || null);
            setActiveScreen('ai_talk');
          }}
          onOpenHistory={() => setWorkspaceModal({ open: true, tab: 'history' })}
        />
      )}

      {/* ========================================== */}
      {/* 2. HI SEARCH ENGINE 3.0 3-COLUMN WORKSPACE */}
      {/* ========================================== */}
      {activeScreen === 'search_curiosity' && (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 relative">
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* LEFT SIDEBAR: Home, New Search, History, Quick Filters, Advanced Search */}
            <LeftSearchSidebar
              history={searchHistory}
              filter={filter}
              activeQuery={query}
              isHomeActive={false}
              onNavigateHome={handleNavigateHome}
              onNewSearch={handleNewSearch}
              onSelectHistory={(entry) => {
                setQuery(entry.query);
                setActiveTab(entry.category);
                handleExecuteSearch(entry.query, entry.category);
              }}
              onDeleteHistoryItem={(id) => setSearchHistory((prev) => prev.filter((h) => h.id !== id))}
              onClearHistory={() => setSearchHistory([])}
              onUpdateFilter={(nextF, trigger) => {
                setFilter(nextF);
                if (trigger && query.trim()) {
                  handleExecuteSearch(query, activeTab, nextF);
                }
              }}
              onResetFilters={() => {
                const reset: SearchFilter = {
                  dateRange: 'all',
                  minAuthority: 0,
                  lang: 'en',
                  domain: '',
                  fileType: 'all',
                  page: 1
                };
                setFilter(reset);
                if (query.trim()) handleExecuteSearch(query, activeTab, reset);
              }}
              isOpenMobile={showMobileFilters}
              onCloseMobile={() => setShowMobileFilters(false)}
            />

            {/* CENTER WORKSPACE */}
            <div className="flex-1 min-w-0 w-full space-y-5">
              {/* Centered Brand Search Hero Band */}
              <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0b1120]/90 border border-slate-200 dark:border-cyan-500/25 shadow-sm dark:shadow-[0_0_32px_-14px_rgba(6,182,212,0.35)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Search the World with Intelligence
                  </h1>

                  {/* Web Search vs Deep Research Toggle */}
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMode('standard');
                        if (query.trim()) handleExecuteSearch(query, activeTab, filter, 'standard');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        searchMode === 'standard'
                          ? 'bg-cyan-500 text-slate-950 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Web Search
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMode('deep_research');
                        if (query.trim()) handleExecuteSearch(query, activeTab, filter, 'deep_research');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                        searchMode === 'deep_research'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Research</span>
                    </button>
                  </div>
                </div>

                <SearchBar
                  query={query}
                  onQueryChange={setQuery}
                  onSearch={(q) => handleExecuteSearch(q)}
                  isLoading={isLoading}
                  isCompact={true}
                />

                {/* Simple Primary Tabs + Collapsible Advanced Source Verticals */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    { id: 'all', label: 'All', icon: Layers },
                    { id: 'web', label: 'Web', icon: Globe },
                    { id: 'news', label: 'News', icon: Newspaper },
                    { id: 'image', label: 'Images', icon: ImageIcon }
                  ].map((t) => {
                    const Icon = t.icon;
                    const isSelected = activeTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleTabChange(t.id as DocumentType | 'all')}
                        className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-700 dark:text-cyan-300 font-semibold'
                            : 'bg-slate-100 dark:bg-slate-900/70 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setShowAdvancedSearchTabs((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                      showAdvancedSearchTabs || ['wikipedia', 'academic', 'research', 'video', 'google'].includes(activeTab)
                        ? 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium'
                        : 'bg-slate-100 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>
                      {['wikipedia', 'academic', 'research', 'video', 'google'].includes(activeTab)
                        ? `Source: ${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`
                        : 'Advanced Sources'}
                    </span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showAdvancedSearchTabs ? 'rotate-90' : ''}`} />
                  </button>
                </div>

                {showAdvancedSearchTabs && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                    {[
                      { id: 'wikipedia', label: 'Wikipedia', icon: BookOpen },
                      { id: 'academic', label: 'Academic', icon: GraduationCap },
                      { id: 'research', label: 'Scientific Research', icon: Microscope },
                      { id: 'video', label: 'Videos', icon: Video }
                    ].map((t) => {
                      const Icon = t.icon;
                      const isSelected = activeTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleTabChange(t.id as DocumentType | 'all')}
                          className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-700 dark:text-cyan-300 font-semibold'
                              : 'bg-slate-100 dark:bg-slate-900/70 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Research Tools Action Bar */}
                {(searchResult || deepReport || query.trim()) && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleGenerateAISummary}
                        disabled={!query.trim() || aiSummaryLoading}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{aiSummaryLoading ? 'Summarizing via HYDROGEN...' : 'Generate AI Summary'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowMindMapModal(true)}
                        disabled={!searchResult && !deepReport}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Network className="w-3.5 h-3.5 text-sky-500" />
                        <span>Create Mind Map</span>
                      </button>

                      {/* Export Dropdown */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setExportOpen((v) => !v)}
                          disabled={!searchResult && !deepReport}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Export Results</span>
                        </button>
                        {exportOpen && (
                          <div className="absolute left-0 mt-1 w-40 rounded-xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 shadow-xl py-1 z-40">
                            {(['txt', 'csv', 'json', 'pdf'] as const).map((fmt) => (
                              <button
                                key={fmt}
                                type="button"
                                onClick={() => handleExportResults(fmt)}
                                className="w-full px-3 py-1.5 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <FileText className="w-3 h-3 text-cyan-500" />
                                <span className="uppercase font-mono">{fmt === 'pdf' ? 'PDF (Print)' : fmt}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setWorkspaceModal({ open: true, tab: 'alerts' })}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5 text-amber-500" />
                        <span>Set Alert</span>
                      </button>

                      {/* Thematic Clusters Toggle */}
                      {searchResult && searchResult.results.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowClusters((v) => !v)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                            showClusters
                              ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-700 dark:text-cyan-300'
                              : 'bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                          title="Group similar results into thematic clusters"
                        >
                          <Layers className="w-3.5 h-3.5 text-cyan-500" />
                          <span>{showClusters ? 'Thematic Clusters: On' : 'Thematic Clusters'}</span>
                        </button>
                      )}
                    </div>

                    {searchResult && (
                      <button
                        type="button"
                        onClick={() => setShowDiagnostics((v) => !v)}
                        className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer tabular-nums"
                      >
                        {showDiagnostics
                          ? 'Hide Diagnostics'
                          : `${searchResult.totalFound} verified hits · ${searchResult.totalLatencyMs}ms`}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Google Config Status Note if selected directly */}
              {activeTab === 'google' && searchConfig && !searchConfig.googleSearch.configured && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/50 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Programmable Search Connector Credentials Not Configured</span>
                  </div>
                  <p>
                    Missing environment variables:{' '}
                    <code className="font-mono">{searchConfig.googleSearch.missingCredentials.join(', ')}</code>. Switch to General Web, Wikipedia, Academic, Research, or Videos for live independent results.
                  </p>
                </div>
              )}

              {/* HYDROGEN On-Demand AI Summary Panel */}
              {(aiSummaryText || aiSummaryError) && (
                <div className="p-4 rounded-2xl bg-cyan-50/70 dark:bg-cyan-950/25 border border-cyan-300 dark:border-cyan-500/40 text-sm space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>HYDROGEN Neural Synthesis (Grounded)</span>
                    </span>
                  </div>
                  {aiSummaryError ? (
                    <div className="text-xs text-amber-700 dark:text-amber-300">{aiSummaryError}</div>
                  ) : (
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {aiSummaryText}
                    </p>
                  )}
                </div>
              )}

              {/* Honest Error Banner */}
              {error && (
                <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/80 rounded-xl text-sm text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Search Request Error</div>
                      <div className="text-xs opacity-90 mt-0.5">{error}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {error.includes('OFFLINE_INTELLIGENCE') && (
                      <button
                        type="button"
                        onClick={async () => {
                          await aiService.setOfflineOperationMode('ONLINE_ACQUISITION', 'User restored unified online search');
                          handleExecuteSearch(query);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Restore Online Mode &amp; Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExecuteSearch(query)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleTryOfflineFallback}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-white font-medium cursor-pointer"
                    >
                      Search Local Index
                    </button>
                  </div>
                </div>
              )}

              {/* Loading Skeleton */}
              {isLoading && (
                <div className="space-y-4 animate-pulse py-2">
                  <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-900/70 border border-slate-300 dark:border-slate-800" />
                  <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-900/60 border border-slate-300 dark:border-slate-800" />
                  <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-900/60 border border-slate-300 dark:border-slate-800" />
                </div>
              )}

              {/* Diagnostics Panel */}
              {!isLoading && showDiagnostics && searchResult?.providerDiagnostics && (
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/85 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                  <div className="font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[10px]">
                    Live Source Verification &amp; Connector Telemetry
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono tabular-nums">
                    {searchResult.providerDiagnostics.map((d) => (
                      <div
                        key={d.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800/80 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-800 dark:text-slate-200 font-semibold truncate">{d.name}</div>
                          {d.error && <div className="text-rose-500 text-[10px] mt-0.5 line-clamp-2">{d.error}</div>}
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={
                              d.status === 'ok'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : d.status === 'error'
                                ? 'text-rose-600 dark:text-rose-400'
                                : d.status === 'unconfigured'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500'
                            }
                          >
                            {d.status} ({d.resultCount})
                          </div>
                          <div className="text-[10px] text-slate-500">{d.latencyMs}ms</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Persistent Inline Quick View Preview Panel (persists across tabs & pages) */}
              {activePreviewDocument && searchMode === 'standard' && (
                <QuickViewPanel
                  document={activePreviewDocument}
                  onClose={() => setActivePreviewDocument(null)}
                  onSearchTag={(tagQ) => {
                    setQuery(tagQ);
                    handleExecuteSearch(tagQ);
                  }}
                  onOpenWikipediaArticle={handleOpenWikipediaArticle}
                />
              )}

              {/* Idle or Image Discovery Tab Directly in Search */}
              {!isLoading && searchMode === 'standard' && activeTab === 'image' ? (
                <ImageResults items={displayedResults} query={query} theme={theme} />
              ) : (
                <>
                  {/* Idle Workspace Before First Search */}
                  {!isLoading && !searchResult && !deepReport && !error && (
                    <div className="p-10 rounded-2xl bg-white dark:bg-[#0b1120]/80 border border-slate-200 dark:border-slate-800/90 text-center space-y-5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                        <Info className="w-3.5 h-3.5" />
                        <span>Ready for Multi-Source Retrieval</span>
                      </div>
                      <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                        Explore Verified Knowledge, Papers, Media &amp; Deep Research
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
                        Query live Wikipedia, Semantic Scholar, OpenAlex, Crossref, PubMed, arXiv, Wikimedia Commons, Openverse, NASA Images, Internet Archive Videos, GDELT/Algolia News, and HI&apos;s 18-Domain Index.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        {[
                          'HI',
                          'Artificial Intelligence',
                          'History of India',
                          'Quantum Computing',
                          'Photosynthesis',
                          'Machine Learning Research'
                        ].map((sample) => (
                          <button
                            key={sample}
                            type="button"
                            onClick={() => {
                              setQuery(sample);
                              handleExecuteSearch(sample);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/15 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors cursor-pointer"
                          >
                            {sample}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Deep Research Report Mode */}
                  {!isLoading && searchMode === 'deep_research' && deepReport && (
                    <DeepResearchView report={deepReport} />
                  )}

                  {/* Empty Result State */}
                  {!isLoading && searchMode === 'standard' && searchResult && searchResult.results.length === 0 && !error && (
                    <div className="p-8 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center space-y-3">
                      <div className="text-base font-semibold text-slate-900 dark:text-white">
                        No results found for &ldquo;{searchResult.query}&rdquo;
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Try adjusting filters or switching to All Sources.
                      </p>
                      {activeTab !== 'all' && (
                        <button
                          type="button"
                          onClick={() => handleTabChange('all')}
                          className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          Search Across All Sources
                        </button>
                      )}
                    </div>
                  )}

                  {/* Standard Search Feed */}
                  {!isLoading && searchMode === 'standard' && searchResult && searchResult.results.length > 0 && (
                    <div className="space-y-6">
                      {searchResult.answerSummary && searchResult.answerSummary.synthesizedFromSources > 0 && (
                        <AnswerCard answer={searchResult.answerSummary} />
                      )}

                      {showClusters && clusteredResults.length > 0 ? (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1 font-mono tabular-nums">
                            <span>
                              {clusteredResults.length} thematic {clusteredResults.length === 1 ? 'cluster' : 'clusters'} formed from {displayedResults.length} results
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const allExpanded = clusteredResults.every((c) => expandedClusters[c.id]);
                                const nextState: Record<string, boolean> = {};
                                clusteredResults.forEach((c) => {
                                  nextState[c.id] = !allExpanded;
                                });
                                setExpandedClusters(nextState);
                              }}
                              className="text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                            >
                              {clusteredResults.every((c) => expandedClusters[c.id]) ? 'Collapse All' : 'Expand All Similar'}
                            </button>
                          </div>

                          {clusteredResults.map((cluster, cIdx) => {
                            const isExpanded = expandedClusters[cluster.id] ?? false;
                            return (
                              <div
                                key={cluster.id || cIdx}
                                className="bg-white dark:bg-[#0b1120]/85 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm space-y-3"
                              >
                                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800/60 text-xs">
                                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm truncate">
                                      {cluster.theme}
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-600">·</span>
                                    <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px] tabular-nums whitespace-nowrap">
                                      {cluster.itemCount} {cluster.itemCount === 1 ? 'item' : 'items'}
                                    </span>
                                    {cluster.keywords.length > 0 && (
                                      <>
                                        <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">·</span>
                                        <span className="text-slate-400 dark:text-slate-500 text-[11px] hidden sm:inline truncate max-w-xs font-mono">
                                          {cluster.keywords.slice(0, 3).join(', ')}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  {cluster.similarItems.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => toggleClusterExpand(cluster.id)}
                                      className="px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                                    >
                                      <span>{isExpanded ? 'Hide similar' : `+${cluster.similarItems.length} similar`}</span>
                                      <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                                    </button>
                                  )}
                                </div>

                                <ResultItem
                                  item={cluster.primaryItem}
                                  rankIndex={cIdx + 1}
                                  isBookmarked={bookmarks.some((b) => b.url === cluster.primaryItem.document.url)}
                                  isQuickViewed={activePreviewDocument?.id === cluster.primaryItem.document.id}
                                  onQuickView={(doc) => setActivePreviewDocument(doc)}
                                  onToggleBookmark={handleToggleBookmark}
                                  onSearchTag={(tagQ) => {
                                    setQuery(tagQ);
                                    handleExecuteSearch(tagQ);
                                  }}
                                  onOpenWikipediaArticle={handleOpenWikipediaArticle}
                                />

                                {isExpanded && cluster.similarItems.length > 0 && (
                                  <div className="pl-3 sm:pl-4 border-l-2 border-cyan-500/30 space-y-2 pt-1">
                                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                      Similar Results in this Cluster
                                    </div>
                                    {cluster.similarItems.map((sim, sIdx) => (
                                      <ResultItem
                                        key={sim.document.id || sIdx}
                                        item={sim}
                                        rankIndex={sIdx + 1}
                                        isBookmarked={bookmarks.some((b) => b.url === sim.document.url)}
                                        isQuickViewed={activePreviewDocument?.id === sim.document.id}
                                        onQuickView={(doc) => setActivePreviewDocument(doc)}
                                        onToggleBookmark={handleToggleBookmark}
                                        onSearchTag={(tagQ) => {
                                          setQuery(tagQ);
                                          handleExecuteSearch(tagQ);
                                        }}
                                        onOpenWikipediaArticle={handleOpenWikipediaArticle}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : activeTab === 'video' ? (
                        <VideoResults
                          items={displayedResults}
                          onQuickView={(doc) => setActivePreviewDocument(doc)}
                          activePreviewId={activePreviewDocument?.id || null}
                        />
                      ) : activeTab === 'academic' || activeTab === 'research' ? (
                        <AcademicResults
                          items={paginatedItems}
                          onQuickView={(doc) => setActivePreviewDocument(doc)}
                          activePreviewId={activePreviewDocument?.id || null}
                        />
                      ) : (
                    <div className="bg-white dark:bg-[#0b1120]/85 border border-slate-200 dark:border-slate-800/80 rounded-2xl px-5 py-2 shadow-sm">
                      {paginatedItems.map((item, idx) => (
                        <ResultItem
                          key={item.document.id || idx}
                          item={item}
                          rankIndex={(currentPage - 1) * resultsPerPage + idx + 1}
                          isBookmarked={bookmarks.some((b) => b.url === item.document.url)}
                          isQuickViewed={activePreviewDocument?.id === item.document.id}
                          onQuickView={(doc) => setActivePreviewDocument(doc)}
                          onToggleBookmark={handleToggleBookmark}
                          onSearchTag={(tagQ) => {
                            setQuery(tagQ);
                            handleExecuteSearch(tagQ);
                          }}
                          onOpenWikipediaArticle={handleOpenWikipediaArticle}
                        />
                      ))}
                    </div>
                  )}

                  {!showClusters && totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => handlePageChange(currentPage - 1)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 border border-slate-200 dark:border-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Previous</span>
                      </button>
                      <span>
                        Page {currentPage} {isServerPaginated ? '' : `of ${totalPages}`}
                      </span>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages && !searchResult.pagination?.hasNextPage}
                        onClick={() => handlePageChange(currentPage + 1)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 border border-slate-200 dark:border-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <InnovationTabs
                    innovations={searchResult.innovations}
                    onRunSuggestedQuery={(rq) => {
                      setQuery(rq);
                      handleExecuteSearch(rq);
                    }}
                  />

                  {searchResult.relatedSearches.length > 0 && (
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                        Related Searches
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {searchResult.relatedSearches.map((rel, rIdx) => (
                          <button
                            key={rIdx}
                            type="button"
                            onClick={() => {
                              setQuery(rel);
                              handleExecuteSearch(rel);
                            }}
                            className="p-2.5 bg-white dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="truncate">{rel}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
                </>
              )}
            </div>

            {/* RIGHT SIDEBAR: Interactive SVG Knowledge Graph + Quick Information Panel */}
            {!isLoading && searchResult && (
              <div className="w-full lg:w-80 xl:w-[340px] shrink-0">
                <RightKnowledgeSidebar
                  searchResult={searchResult}
                  onSelectEntity={(entQ) => {
                    setQuery(entQ);
                    handleExecuteSearch(entQ);
                  }}
                  onOpenFullGraphModal={() => setShowGraphModal(true)}
                />
              </div>
            )}
          </div>
        </main>
      )}

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 dark:border-slate-900 py-5 px-6 text-center text-xs text-slate-500">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>HI SEARCH ENGINE 3.0 · Independent HYDROGEN Generative Architecture</div>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => setShowCrawlerModal(true)} className="hover:text-cyan-500 cursor-pointer">
              Crawler Frontier
            </button>
            <button type="button" onClick={() => setShowEvaluationModal(true)} className="hover:text-cyan-500 cursor-pointer">
              Evaluation Lab
            </button>
            <button type="button" onClick={() => setShowGraphModal(true)} className="hover:text-cyan-500 cursor-pointer">
              Knowledge Graph
            </button>
            <button type="button" onClick={() => setShowNeuralLabModal(true)} className="hover:text-cyan-500 cursor-pointer">
              HI Neural Lab
            </button>
            <button type="button" onClick={() => setShowEcosystemHubModal(true)} className="hover:text-cyan-500 cursor-pointer">
              Ecosystem Hub (20 Specialists)
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <CrawlerModal
        isOpen={showCrawlerModal}
        onClose={() => setShowCrawlerModal(false)}
        onIndexUpdated={() => {
          searchService.getIndexStats().then((s) => setIndexDocCount(s?.totalDocuments || 23));
        }}
      />
      <EvaluationModal
        isOpen={showEvaluationModal}
        onClose={() => setShowEvaluationModal(false)}
        onSelectQuery={(q) => {
          setQuery(q);
          handleExecuteSearch(q);
        }}
      />
      <KnowledgeGraphModal
        isOpen={showGraphModal}
        onClose={() => setShowGraphModal(false)}
        onSelectEntityQuery={(q) => {
          setQuery(q);
          handleExecuteSearch(q);
        }}
      />
      <HINeuralLabModal
        isOpen={showNeuralLabModal}
        onClose={() => setShowNeuralLabModal(false)}
        aiService={aiService}
      />
      <KnowledgeVaultModal
        isOpen={showKnowledgeVaultModal}
        onClose={() => setShowKnowledgeVaultModal(false)}
      />
      <EcosystemHubModal
        isOpen={showEcosystemHubModal}
        onClose={() => setShowEcosystemHubModal(false)}
        aiService={aiService}
      />
      <GoogleDriveModal
        isOpen={showGoogleDriveModal}
        onClose={() => setShowGoogleDriveModal(false)}
      />
      <WikipediaArticleModal
        article={wikiArticle}
        isLoading={isWikiArticleLoading}
        error={wikiArticleError}
        onClose={() => {
          setWikiArticle(null);
          setWikiArticleError(null);
        }}
        onSelectRelated={(title) => handleOpenWikipediaArticle(title, undefined, wikiArticle?.lang || filter.lang || 'en')}
      />
      <MindMapModal
        isOpen={showMindMapModal}
        onClose={() => setShowMindMapModal(false)}
        query={query}
        searchResult={searchResult}
        deepReport={deepReport}
        onSelectBranchQuery={(branchQ) => {
          setQuery(branchQ);
          handleExecuteSearch(branchQ);
        }}
      />
      <AlertsModal
        isOpen={workspaceModal.open}
        initialTab={workspaceModal.tab}
        currentQuery={query}
        activeTabCategory={activeTab}
        bookmarks={bookmarks}
        searchHistory={searchHistory}
        filter={filter}
        theme={theme}
        onClose={() => setWorkspaceModal((w) => ({ ...w, open: false }))}
        onRemoveBookmark={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
        onRunSearch={(q, cat) => {
          setQuery(q);
          if (cat) setActiveTab(cat);
          handleExecuteSearch(q, cat);
        }}
        onResumeChat={(convId) => {
          setResumeChatId(convId);
          setActiveScreen('ai_talk');
        }}
        onDeleteSearchHistory={(id) => setSearchHistory((prev) => prev.filter((h) => h.id !== id))}
        onUpdateFilter={(next) => setFilter(next)}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />
      <ChessModal isOpen={showChessModal} onClose={() => setShowChessModal(false)} />
      <CodeStudioModal
        isOpen={showCodeModal}
        onClose={() => setShowCodeModal(false)}
        aiService={aiService}
      />
      <HIStudioModal
        isOpen={showHIStudioModal}
        onClose={() => setShowHIStudioModal(false)}
        aiService={aiService}
        onOpenNeuralLab={() => setShowNeuralLabModal(true)}
        onOpenCrawler={() => setShowCrawlerModal(true)}
        onOpenEvaluation={() => setShowEvaluationModal(true)}
        onOpenKnowledgeGraph={() => setShowGraphModal(true)}
        onOpenKnowledgeVault={() => setShowKnowledgeVaultModal(true)}
      />
      <LanguagesModal
        isOpen={showLanguagesModal}
        onClose={() => setShowLanguagesModal(false)}
        activeLang={filter.lang || 'en'}
        aiService={aiService}
        onSelectLang={(code) => handleLangChange(code)}
        onSearchInLanguage={(q, langCode) => {
          const nextF = { ...filter, lang: langCode, page: 1 };
          setFilter(nextF);
          setQuery(q);
          handleExecuteSearch(q, 'wikipedia', nextF);
        }}
      />
      <VisualImaginationModal
        isOpen={showVisualImaginationModal}
        onClose={() => setShowVisualImaginationModal(false)}
        aiService={aiService}
        initialPrompt={visualStudioPrefill.prompt}
        initialReferenceUrl={visualStudioPrefill.referenceUrl}
      />
      <VisionImageModal
        isOpen={showVisionImageModal}
        onClose={() => setShowVisionImageModal(false)}
        aiService={aiService}
        filter={filter}
        onOpenFullImageSearch={(q) => {
          setDiscoveryInitialQuery(q || 'Show me images of Saturn');
          setActiveScreen('hi_discovery');
        }}
      />
      <ExploreModal
        isOpen={showExploreModal}
        onClose={() => setShowExploreModal(false)}
        onSelectTopicSearch={(q) => {
          setQuery(q);
          handleExecuteSearch(q);
        }}
        onOpenKnowledgeGraph={() => setShowGraphModal(true)}
      />
      <NewFactsModal
        isOpen={showNewFactsModal}
        onClose={() => setShowNewFactsModal(false)}
        aiService={aiService}
        filter={filter}
        onSelectSearch={(q, cat) => {
          setQuery(q);
          if (cat) setActiveTab(cat);
          handleExecuteSearch(q, cat);
        }}
      />
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Discovery — Vision & Imagination
 * Genuine multi-source visual exploration platform + HI optical & perceptual Vision analysis.
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  ExternalLink,
  Heart,
  Eye,
  GitCompare,
  X,
  ChevronLeft,
  ChevronRight,
  Upload,
  Loader2,
  AlertTriangle,
  ArrowLeft,
  Image as ImageIcon,
  SlidersHorizontal,
  Info,
  Sun,
  Moon,
  Download,
  Wand2
} from 'lucide-react';
import {
  discoveryClient,
  DiscoveryImageItem,
  DiscoverySearchResponse,
  VisionAnalysisResult,
  VisionComparisonResult
} from '../services/discoveryClient';

const FAVORITES_STORAGE_KEY = 'hi_discovery_favorites_v1';

const FEATURED_DISCOVERY_PROMPTS = [
  'Show me images of Saturn',
  'Find pictures of ancient Indian architecture',
  'Microscopic plant cells',
  'Human heart',
  'Futuristic city designs',
  'Electric cars',
  'Solar energy systems',
  'Ocean animals',
  'Quantum computers',
  'Different types of aircraft'
];

interface DiscoveryCardMediaProps {
  item: DiscoveryImageItem;
  className?: string;
}

const DiscoveryCardMedia: React.FC<DiscoveryCardMediaProps> = ({ item, className = '' }) => {
  const [src, setSrc] = useState(item.thumbnailUrl || item.imageUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSrc(item.thumbnailUrl || item.imageUrl);
    setFailed(false);
  }, [item.thumbnailUrl, item.imageUrl]);

  const handleImgError = () => {
    if (src !== item.originalUrl && item.originalUrl) {
      setSrc(item.originalUrl);
    } else {
      setFailed(true);
    }
  };

  if (failed || !src) {
    return (
      <div className={`w-full h-full flex flex-col items-center justify-center p-4 text-center bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 ${className}`}>
        <ImageIcon className="w-7 h-7 mb-2 opacity-50" />
        <span className="text-xs font-medium line-clamp-2">{item.title}</span>
        <span className="text-[11px] opacity-75 mt-1">{item.sourceName}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={item.title}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={handleImgError}
      className={className}
    />
  );
};

interface HIDiscoveryWorkspaceProps {
  initialQuery?: string;
  embeddedInSearch?: boolean;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onNavigateHome?: () => void;
  onOpenInVisualStudio?: (imageUrl: string, title: string) => void;
}

export const HIDiscoveryWorkspace: React.FC<HIDiscoveryWorkspaceProps> = ({
  initialQuery = 'Show me images of Saturn',
  embeddedInSearch = false,
  theme = 'dark',
  onToggleTheme,
  onNavigateHome,
  onOpenInVisualStudio
}) => {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [orientationFilter, setOrientationFilter] = useState<'all' | 'landscape' | 'portrait' | 'square'>('all');
  const [licenseFilter, setLicenseFilter] = useState<'all' | 'public_domain' | 'cc'>('all');
  const [viewTab, setViewTab] = useState<'discover' | 'favorites'>('discover');

  const [data, setData] = useState<DiscoverySearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSourcesDrawer, setShowSourcesDrawer] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [favorites, setFavorites] = useState<DiscoveryImageItem[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Lightbox / Viewer State
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [zoomFill, setZoomFill] = useState(false);

  // Vision AI Understanding State (Single Image)
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionResult, setVisionResult] = useState<VisionAnalysisResult | null>(null);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [visionQuestion, setVisionQuestion] = useState('');

  // Custom Upload Visual Understanding Modal
  const [uploadedPreview, setUploadedPreview] = useState<{ dataUrl: string; name: string } | null>(null);
  const [uploadVisionResult, setUploadVisionResult] = useState<VisionAnalysisResult | null>(null);
  const [uploadVisionLoading, setUploadVisionLoading] = useState(false);
  const [uploadVisionError, setUploadVisionError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Two-Image Comparison State
  const [compareTray, setCompareTray] = useState<DiscoveryImageItem[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareResult, setCompareResult] = useState<VisionComparisonResult | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites.slice(0, 80)));
    } catch {}
  }, [favorites]);

  const executeDiscoverySearch = useCallback(
    async (
      rawQ: string,
      opts?: {
        source?: string;
        orientation?: 'all' | 'landscape' | 'portrait' | 'square';
        license?: 'all' | 'public_domain' | 'cc';
      }
    ) => {
      const clean = rawQ.trim();
      if (!clean) return;
      setViewTab('discover');
      setActiveQuery(clean);
      setQueryInput(clean);
      setLoading(true);
      setError(null);
      setSelectedIndex(null);

      try {
        const result = await discoveryClient.searchImages(clean, {
          source: opts?.source ?? sourceFilter,
          orientation: opts?.orientation ?? orientationFilter,
          license: opts?.license ?? licenseFilter,
          limit: 32
        });
        setData(result);
      } catch (err: any) {
        setError(err?.message || 'Unable to load discovery images.');
      } finally {
        setLoading(false);
      }
    },
    [sourceFilter, orientationFilter, licenseFilter]
  );

  useEffect(() => {
    if (initialQuery.trim()) {
      executeDiscoverySearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const visibleImages: DiscoveryImageItem[] = viewTab === 'favorites' ? favorites : data?.images || [];
  const selectedItem = selectedIndex !== null && visibleImages[selectedIndex] ? visibleImages[selectedIndex] : null;

  // Reset per-image vision panel when switching viewer item
  useEffect(() => {
    setVisionResult(null);
    setVisionError(null);
    setVisionQuestion('');
    setZoomFill(false);
  }, [selectedItem?.id]);

  // Keyboard navigation in viewer
  useEffect(() => {
    if (selectedIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIndex(null);
      } else if (e.key === 'ArrowRight') {
        setSelectedIndex((prev) => (prev !== null && prev < visibleImages.length - 1 ? prev + 1 : prev));
      } else if (e.key === 'ArrowLeft') {
        setSelectedIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedIndex, visibleImages.length]);

  const isFavorite = (id: string) => favorites.some((f) => f.id === id);

  const toggleFavorite = (item: DiscoveryImageItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavorites((prev) => {
      if (prev.some((f) => f.id === item.id)) {
        return prev.filter((f) => f.id !== item.id);
      }
      return [item, ...prev];
    });
  };

  const toggleCompareItem = (item: DiscoveryImageItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCompareTray((prev) => {
      if (prev.some((c) => c.id === item.id)) {
        return prev.filter((c) => c.id !== item.id);
      }
      if (prev.length >= 2) {
        return [prev[1], item];
      }
      return [...prev, item];
    });
  };

  const handleAnalyzeSelectedImage = async (customQ?: string) => {
    if (!selectedItem || visionLoading) return;
    setVisionLoading(true);
    setVisionError(null);
    try {
      const res = await discoveryClient.analyzeImage({
        imageUrl: selectedItem.thumbnailUrl || selectedItem.imageUrl,
        title: selectedItem.title,
        question: (customQ ?? visionQuestion).trim() || undefined
      });
      setVisionResult(res);
    } catch (err: any) {
      setVisionError(err?.message || 'Visual analysis failed for this image.');
    } finally {
      setVisionLoading(false);
    }
  };

  const handleRunCompare = async () => {
    if (compareTray.length !== 2) return;
    setCompareOpen(true);
    setCompareLoading(true);
    setCompareResult(null);
    setCompareError(null);
    try {
      const res = await discoveryClient.compareImages({
        imageA: { imageUrl: compareTray[0].thumbnailUrl || compareTray[0].imageUrl, title: compareTray[0].title },
        imageB: { imageUrl: compareTray[1].thumbnailUrl || compareTray[1].imageUrl, title: compareTray[1].title }
      });
      setCompareResult(res);
    } catch (err: any) {
      setCompareError(err?.message || 'Unable to compare the two images.');
    } finally {
      setCompareLoading(false);
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadVisionError('Please select a valid PNG, JPEG, WEBP, or GIF image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setUploadedPreview({ dataUrl, name: file.name });
      setUploadVisionResult(null);
      setUploadVisionError(null);
      setUploadVisionLoading(true);
      try {
        const res = await discoveryClient.analyzeImage({
          imageDataUrl: dataUrl,
          title: file.name
        });
        setUploadVisionResult(res);
      } catch (err: any) {
        setUploadVisionError(err?.message || 'Unable to analyze uploaded image.');
      } finally {
        setUploadVisionLoading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const activeProvidersCount = data?.providers.filter((p) => p.status === 'ok').length || 0;

  return (
    <div
      className={
        embeddedInSearch
          ? 'w-full space-y-5'
          : 'min-h-screen bg-slate-50 dark:bg-[#050811] text-slate-900 dark:text-slate-100 flex flex-col transition-colors'
      }
    >
      {/* Top Bar when Fullscreen */}
      {!embeddedInSearch && (
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#050811]/95 backdrop-blur-xl px-4 sm:px-6 py-3">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {onNavigateHome && (
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Home</span>
                </button>
              )}
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                HI Discovery
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <button
                type="button"
                onClick={() => setViewTab('discover')}
                className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 transition-colors ${
                  viewTab === 'discover'
                    ? 'text-slate-900 dark:text-white border-b-2 border-cyan-500 font-semibold'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Explore Gallery
              </button>
              <button
                type="button"
                onClick={() => setViewTab('favorites')}
                className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 transition-colors tabular-nums ${
                  viewTab === 'favorites'
                    ? 'text-slate-900 dark:text-white border-b-2 border-cyan-500 font-semibold'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Favourites ({favorites.length})
              </button>
              <button
                type="button"
                onClick={() => setShowSourcesDrawer((v) => !v)}
                className="whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Connected Sources
              </button>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Inspect Image</span>
              </button>
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                  aria-label="Toggle color theme"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <main className={embeddedInSearch ? 'w-full space-y-5' : 'flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6'}>
        {/* Hero Search & Discovery Controls */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0b1120]/90 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Vision &amp; Visual Discovery
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Explore open-licensed photography, NASA imagery, scientific specimens, and visual encyclopedias across multiple live repositories.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {embeddedInSearch && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Upload &amp; Analyze</span>
                  </button>
                </>
              )}
              <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setViewTab('discover')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    viewTab === 'discover'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Results
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('favorites')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap tabular-nums cursor-pointer ${
                    viewTab === 'favorites'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Favourites ({favorites.length})
                </button>
              </div>
            </div>
          </div>

          {/* Search Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeDiscoverySearch(queryInput);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Search naturally, e.g. 'Show me images of Saturn' or 'Ancient Indian architecture'..."
                aria-label="Visual discovery search input"
                className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 focus:outline-none text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`min-h-[46px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  showFilters
                    ? 'bg-cyan-500/10 border-cyan-500/50 text-cyan-700 dark:text-cyan-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
              </button>
              <button
                type="submit"
                disabled={loading || !queryInput.trim()}
                className="min-h-[46px] px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>Discover</span>
              </button>
            </div>
          </form>

          {/* Simple Interactive Filter Strip */}
          {showFilters && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block text-slate-500 dark:text-slate-400 font-medium">Image Provider</span>
                <select
                  value={sourceFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSourceFilter(next);
                    executeDiscoverySearch(activeQuery || queryInput, { source: next });
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Available Sources</option>
                  <option value="wikimedia">Wikimedia Commons</option>
                  <option value="openverse">Openverse Commons</option>
                  <option value="nasa">NASA Image Library</option>
                  <option value="wikipedia">Wikipedia Media</option>
                  <option value="unsplash">Unsplash (if configured)</option>
                  <option value="pexels">Pexels (if configured)</option>
                  <option value="pixabay">Pixabay (if configured)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-slate-500 dark:text-slate-400 font-medium">Orientation</span>
                <select
                  value={orientationFilter}
                  onChange={(e) => {
                    const next = e.target.value as any;
                    setOrientationFilter(next);
                    executeDiscoverySearch(activeQuery || queryInput, { orientation: next });
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="all">Any Orientation</option>
                  <option value="landscape">Landscape</option>
                  <option value="portrait">Portrait</option>
                  <option value="square">Square</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-slate-500 dark:text-slate-400 font-medium">License Type</span>
                <select
                  value={licenseFilter}
                  onChange={(e) => {
                    const next = e.target.value as any;
                    setLicenseFilter(next);
                    executeDiscoverySearch(activeQuery || queryInput, { license: next });
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Open Licenses</option>
                  <option value="public_domain">Public Domain / CC0</option>
                  <option value="cc">Creative Commons</option>
                </select>
              </label>
            </div>
          )}

          {/* Featured Exploration Prompts */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {FEATURED_DISCOVERY_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => executeDiscoverySearch(q)}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeQuery.toLowerCase() === q.toLowerCase() && viewTab === 'discover'
                    ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-700 dark:text-cyan-300 font-semibold'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          {/* Query Understanding & Honest Provider Summary Line */}
          {data && viewTab === 'discover' && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span>Topic: <strong className="text-slate-800 dark:text-slate-200 font-medium">{data.understoodQuery}</strong></span>
                <span aria-hidden="true">·</span>
                <span>{data.categoryHint}</span>
                <span aria-hidden="true">·</span>
                <span>{data.totalCount} unique images ({activeProvidersCount} active sources)</span>
                {data.duplicatesRemoved > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{data.duplicatesRemoved} duplicates removed</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowSourcesDrawer((v) => !v)}
                className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Info className="w-3.5 h-3.5" />
                <span>{showSourcesDrawer ? 'Hide Source Status' : `Sources (${data.latencyMs}ms)`}</span>
              </button>
            </div>
          )}

          {/* Honest Multi-Source Provider Diagnostics */}
          {showSourcesDrawer && data && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs tabular-nums">
              {data.providers.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {p.status === 'unconfigured'
                        ? p.note || 'API key not set'
                        : p.error
                        ? p.error
                        : `${p.latencyMs}ms`}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      p.status === 'ok'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : p.status === 'unconfigured'
                        ? 'text-amber-600 dark:text-amber-400'
                        : p.status === 'error'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {p.status === 'unconfigured' ? 'unconfigured' : `${p.status} (${p.resultCount})`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Related Discovery Suggestions */}
        {data && data.relatedConcepts.length > 0 && viewTab === 'discover' && (
          <section aria-label="Related Visual Concepts" className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap shrink-0">
              Related explorations:
            </span>
            {data.relatedConcepts.map((rel) => (
              <button
                key={rel}
                type="button"
                onClick={() => executeDiscoverySearch(rel)}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/60 text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {rel}
              </button>
            ))}
          </section>
        )}

        {/* Uploaded Custom Image Vision Panel */}
        {uploadedPreview && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1120] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Visual Inspection: {uploadedPreview.name}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setUploadedPreview(null);
                  setUploadVisionResult(null);
                  setUploadVisionError(null);
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Close uploaded inspection"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-5 rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                <img
                  src={uploadedPreview.dataUrl}
                  alt={uploadedPreview.name}
                  className="w-full max-h-72 object-contain mx-auto"
                />
              </div>
              <div className="md:col-span-7 space-y-3 text-xs sm:text-sm">
                {uploadVisionLoading ? (
                  <div className="py-8 flex items-center gap-2 text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
                    <span>Analyzing image content, objects, and scene context...</span>
                  </div>
                ) : uploadVisionError ? (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs">
                    {uploadVisionError}
                  </div>
                ) : uploadVisionResult ? (
                  <div className="space-y-3">
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{uploadVisionResult.description}</p>
                    {uploadVisionResult.identifiedObjects.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-slate-500 mb-1">Identified Objects &amp; Features</div>
                        <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                          {uploadVisionResult.identifiedObjects.slice(0, 6).map((obj, idx) => (
                            <div key={idx}>
                              <strong className="text-slate-900 dark:text-white">{obj.name}:</strong> {obj.detail}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong className="text-slate-900 dark:text-white">Educational Context: </strong>
                      {uploadVisionResult.educationalExplanation}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {uploadVisionResult.similarVisualConcepts.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => executeDiscoverySearch(c)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs hover:border-cyan-500 cursor-pointer"
                        >
                          Search: {c}
                        </button>
                      ))}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">Model: {uploadVisionResult.modelUsed}</div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        )}

        {/* Error Banner */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => executeDiscoverySearch(activeQuery)}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading Grid */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 animate-pulse">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-[4/3] rounded-2xl bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800"
              />
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && visibleImages.length === 0 && !error && (
          <div className="p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1120] text-center space-y-2">
            <ImageIcon className="w-8 h-8 mx-auto text-slate-400" />
            <div className="text-base font-semibold text-slate-900 dark:text-white">
              {viewTab === 'favorites' ? 'No saved favourites yet' : `No matching images found for "${activeQuery}"`}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {viewTab === 'favorites'
                ? 'Click the heart icon on any discovered image to save it here for quick exploration.'
                : 'Try broadening your filters or choosing a different visual term.'}
            </p>
          </div>
        )}

        {/* Main Responsive Image Grid */}
        {!loading && visibleImages.length > 0 && (
          <section aria-label="Discovered Images Gallery" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {visibleImages.map((item, idx) => {
              const fav = isFavorite(item.id);
              const inCompare = compareTray.some((c) => c.id === item.id);
              return (
                <article
                  key={item.id}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0b1120] overflow-hidden flex flex-col hover:border-cyan-500/60 transition-colors"
                >
                  <div
                    onClick={() => setSelectedIndex(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedIndex(idx);
                      }
                    }}
                    className="relative aspect-[4/3] bg-slate-950 overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-500"
                  >
                    <DiscoveryCardMedia
                      item={item}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                      <span className="text-xs font-medium text-white line-clamp-2">{item.title}</span>
                    </div>

                    {/* Top-right floating action controls */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => toggleCompareItem(item, e)}
                        title={inCompare ? 'Remove from comparison' : 'Select to compare (2 images)'}
                        aria-label={inCompare ? 'Remove from comparison' : 'Add to visual comparison'}
                        className={`w-9 h-9 rounded-lg flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
                          inCompare
                            ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                            : 'bg-slate-950/70 border-white/15 text-white hover:bg-slate-900'
                        }`}
                      >
                        <GitCompare className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => toggleFavorite(item, e)}
                        title={fav ? 'Remove from favourites' : 'Save to favourites'}
                        aria-label={fav ? 'Remove from favourites' : 'Save to favourites'}
                        className={`w-9 h-9 rounded-lg flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
                          fav
                            ? 'bg-rose-500 border-rose-400 text-white'
                            : 'bg-slate-950/70 border-white/15 text-white hover:bg-slate-900'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Card Footer: Clean Unboxed Metadata */}
                  <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedIndex(idx)}
                        className="text-left text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-cyan-600 dark:hover:text-cyan-300 line-clamp-1 w-full cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-1 truncate tabular-nums">
                        <span className="truncate">{item.sourceName}</span>
                        {item.width && item.height && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">{item.width}×{item.height}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        {item.license}
                      </span>
                      <a
                        href={item.sourcePageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                      >
                        <span>Source</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {/* Two-Image Comparison Floating Dock */}
      {compareTray.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-2rem)] max-w-2xl rounded-2xl bg-white/95 dark:bg-[#0b1120]/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {compareTray.map((c, i) => (
              <div key={c.id} className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 rounded-lg p-1.5 pr-2.5 border border-slate-200 dark:border-slate-800 max-w-[180px]">
                <img
                  src={c.thumbnailUrl}
                  alt={c.title}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded object-cover shrink-0"
                />
                <span className="text-xs text-slate-800 dark:text-slate-200 truncate">
                  {i === 0 ? 'A: ' : 'B: '}
                  {c.title}
                </span>
                <button
                  type="button"
                  onClick={() => toggleCompareItem(c)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Remove image from comparison"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {compareTray.length === 1 && (
              <span className="text-xs text-slate-500 dark:text-slate-400">Select a 2nd image to compare</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompareTray([])}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={compareTray.length !== 2}
              onClick={handleRunCompare}
              className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>Compare Images</span>
            </button>
          </div>
        </div>
      )}

      {/* High-Resolution Lightbox & Visual Understanding Viewer */}
      {selectedItem && selectedIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Image viewer: ${selectedItem.title}`}
          onClick={() => setSelectedIndex(null)}
        >
          <div
            className="w-full max-w-6xl max-h-[94dvh] bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Viewer Top Bar */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {selectedItem.title}
                </h2>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5 tabular-nums">
                  <span>{selectedItem.sourceName}</span>
                  <span aria-hidden="true">·</span>
                  <span>By {selectedItem.creator}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedItem.license}</span>
                  {selectedItem.width && selectedItem.height && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedItem.width}×{selectedItem.height}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  onClick={() => setSelectedIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
                  className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-35 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={selectedIndex >= visibleImages.length - 1}
                  onClick={() => setSelectedIndex((i) => (i !== null && i < visibleImages.length - 1 ? i + 1 : i))}
                  className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-35 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                  aria-label="Next image"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndex(null)}
                  className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                  aria-label="Close viewer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Viewer Content Split */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
              {/* Main Image Canvas */}
              <div className="lg:col-span-7 bg-slate-950 flex flex-col justify-between min-h-[280px] sm:min-h-[420px]">
                <div
                  onClick={() => setZoomFill((z) => !z)}
                  className="flex-1 flex items-center justify-center p-3 sm:p-5 cursor-zoom-in overflow-hidden max-h-[60dvh]"
                >
                  <DiscoveryCardMedia
                    item={selectedItem}
                    className={
                      zoomFill
                        ? 'w-full h-full object-cover rounded-lg'
                        : 'max-h-[54dvh] max-w-full object-contain rounded-lg'
                    }
                  />
                </div>

                {/* Action Strip */}
                <div className="px-4 py-3 bg-slate-900/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(selectedItem)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        isFavorite(selectedItem.id)
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                          : 'border-slate-700 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFavorite(selectedItem.id) ? 'fill-current' : ''}`} />
                      <span>{isFavorite(selectedItem.id) ? 'Saved' : 'Save Favourite'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleCompareItem(selectedItem)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <GitCompare className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{compareTray.some((c) => c.id === selectedItem.id) ? 'In Compare' : 'Compare'}</span>
                    </button>

                    {onOpenInVisualStudio && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInVisualStudio(
                            selectedItem.thumbnailUrl || selectedItem.imageUrl,
                            selectedItem.title
                          )
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-purple-500/50 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-purple-400" />
                        <span>Reimagine / Edit</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={selectedItem.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Original Image</span>
                    </a>
                    <a
                      href={selectedItem.sourcePageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Visit Source Page</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Information & Vision Understanding Panel */}
              <div className="lg:col-span-5 p-4 sm:p-5 space-y-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 overflow-y-auto">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Image Details</div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {selectedItem.description}
                  </p>
                  {selectedItem.publishedAt && (
                    <div className="text-xs text-slate-500 tabular-nums">Date: {selectedItem.publishedAt}</div>
                  )}
                </div>

                {/* Vision AI Understanding Block */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Eye className="w-4 h-4 text-cyan-500" />
                      <span>Visual Understanding</span>
                    </span>
                    {!data?.visionAvailable && (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400">Vision model unconfigured</span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={visionQuestion}
                      onChange={(e) => setVisionQuestion(e.target.value)}
                      placeholder="Optional question about this image..."
                      className="flex-1 min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={visionLoading}
                      onClick={() => handleAnalyzeSelectedImage()}
                      className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {visionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>Analyze</span>
                    </button>
                  </div>

                  {visionError && (
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                      {visionError}
                    </div>
                  )}

                  {visionResult && (
                    <div className="space-y-3 text-xs">
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-white">Scene Description</div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{visionResult.description}</p>
                      </div>

                      {visionResult.identifiedObjects.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-900 dark:text-white">Identified Objects &amp; Features</div>
                          <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                            {visionResult.identifiedObjects.slice(0, 6).map((obj, idx) => (
                              <li key={idx}>
                                <strong>{obj.name}:</strong> {obj.detail}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-white">Scene Context</div>
                        <div className="text-slate-600 dark:text-slate-300 space-y-0.5">
                          {visionResult.sceneUnderstanding.setting && <div>Setting: {visionResult.sceneUnderstanding.setting}</div>}
                          {visionResult.sceneUnderstanding.composition && <div>Composition: {visionResult.sceneUnderstanding.composition}</div>}
                          {visionResult.sceneUnderstanding.lightingAndColor && <div>Lighting: {visionResult.sceneUnderstanding.lightingAndColor}</div>}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-white">Educational Explanation</div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{visionResult.educationalExplanation}</p>
                      </div>

                      {visionResult.similarVisualConcepts.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-semibold text-slate-900 dark:text-white">Explore Similar Concepts</div>
                          <div className="flex flex-wrap gap-1.5">
                            {visionResult.similarVisualConcepts.map((concept) => (
                              <button
                                key={concept}
                                type="button"
                                onClick={() => executeDiscoverySearch(concept)}
                                className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500 text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                {concept}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="text-[11px] font-mono text-slate-500">Analyzed via {visionResult.modelUsed}</div>
                    </div>
                  )}
                </div>

                {/* Related Images Strip inside Viewer */}
                {visibleImages.length > 1 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Related in This Discovery</div>
                    <div className="grid grid-cols-4 gap-2">
                      {visibleImages
                        .map((img, i) => ({ img, i }))
                        .filter(({ i }) => i !== selectedIndex)
                        .slice(0, 4)
                        .map(({ img, i }) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => setSelectedIndex(i)}
                            className="aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 hover:border-cyan-500 cursor-pointer"
                          >
                            <DiscoveryCardMedia item={img} className="w-full h-full object-cover" />
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Two-Image Comparison Result Modal */}
      {compareOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Visual Comparison"
          onClick={() => setCompareOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[92dvh] bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-cyan-500" />
                <span>Visual Image Comparison</span>
              </h2>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close comparison"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {compareTray.map((img, i) => (
                  <div key={img.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                    <div className="aspect-[4/3] bg-slate-950">
                      <DiscoveryCardMedia item={img} className="w-full h-full object-contain" />
                    </div>
                    <div className="p-2.5 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        Image {i === 0 ? 'A' : 'B'}: {img.title}
                      </div>
                      <div className="text-slate-500 truncate">{img.sourceName} · {img.license}</div>
                    </div>
                  </div>
                ))}
              </div>

              {compareLoading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
                  <span>Comparing visual structure, subjects, and composition...</span>
                </div>
              ) : compareError ? (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                  {compareError}
                </div>
              ) : compareResult ? (
                <div className="space-y-3 text-xs sm:text-sm">
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{compareResult.summary}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Visual Similarities</div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {compareResult.similarities.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Key Differences</div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {compareResult.differences.map((d, idx) => (
                          <li key={idx}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white">Educational Synthesis: </strong>
                    {compareResult.educationalSynthesis}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">Compared via {compareResult.modelUsed}</div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

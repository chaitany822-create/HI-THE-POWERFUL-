/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Web Crawler & Inverted Index Studio Modal
 */

import React, { useState, useEffect } from 'react';
import { X, Play, Square, RefreshCw, Plus, Database, ShieldAlert, CheckCircle, FileText } from 'lucide-react';
import { searchService } from '../services/searchService';
import { CrawlerStats, IndexStatistics, IndexedDocument } from '../engine/types';
import { globalIndex } from '../engine/indexer/invertedIndex';

interface CrawlerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onIndexUpdated?: () => void;
}

export const CrawlerModal: React.FC<CrawlerModalProps> = ({
  isOpen,
  onClose,
  onIndexUpdated
}) => {
  const [stats, setStats] = useState<CrawlerStats | null>(null);
  const [indexStats, setIndexStats] = useState<IndexStatistics | null>(null);
  const [seedUrlInput, setSeedUrlInput] = useState('');
  const [maxPages, setMaxPages] = useState(20);
  const [activeTab, setActiveTab] = useState<'crawler' | 'index'>('crawler');
  const [sampleDocs, setSampleDocs] = useState<IndexedDocument[]>([]);

  const loadData = async () => {
    const cStats = await searchService.getCrawlerStats();
    setStats(cStats);
    const iStats = await searchService.getIndexStats();
    setIndexStats(iStats);
    setSampleDocs(globalIndex.getAllDocuments().slice(0, 15));
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
      const interval = setInterval(loadData, 2000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  const handleStartCrawler = async () => {
    await searchService.startCrawler(maxPages);
    loadData();
    if (onIndexUpdated) onIndexUpdated();
  };

  const handleStopCrawler = async () => {
    await searchService.stopCrawler();
    loadData();
  };

  const handleAddSeed = async () => {
    if (!seedUrlInput.trim()) return;
    const urls = seedUrlInput.split('\n').map(u => u.trim()).filter(Boolean);
    await searchService.addCrawlSeeds(urls);
    setSeedUrlInput('');
    loadData();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 flex items-center justify-center text-cyan-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                HI Web Crawler & Inverted Index Studio
              </h2>
              <p className="text-xs text-slate-400">
                URL frontier, robots.txt compliance, content extraction & inverted posting storage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 bg-slate-950/50 border-b border-slate-800 text-xs font-medium">
          <button
            onClick={() => setActiveTab('crawler')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeTab === 'crawler' ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Web Crawler Engine
          </button>
          <button
            onClick={() => setActiveTab('index')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeTab === 'index' ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Inverted Index Storage ({indexStats?.totalDocuments || 0} Docs)
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          {activeTab === 'crawler' ? (
            <>
              {/* Crawler KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Pages Crawled</div>
                  <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                    {stats?.pagesCrawled || 0}
                  </div>
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Queue Frontier</div>
                  <div className="text-xl font-bold font-mono text-slate-200 mt-1">
                    {stats?.queueLength || 0}
                  </div>
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Duplicates Filtered</div>
                  <div className="text-xl font-bold font-mono text-amber-400 mt-1">
                    {stats?.duplicatesBlocked || 0}
                  </div>
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Robots Disallowed</div>
                  <div className="text-xl font-bold font-mono text-rose-400 mt-1">
                    {stats?.robotsDisallowed || 0}
                  </div>
                </div>
              </div>

              {/* Crawl Control Form */}
              <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Enqueue Target Seed URLs
                </div>
                <textarea
                  value={seedUrlInput}
                  onChange={(e) => setSeedUrlInput(e.target.value)}
                  placeholder="https://en.wikipedia.org/wiki/Quantum_computing&#10;https://en.wikipedia.org/wiki/Photosynthesis&#10;https://arxiv.org"
                  rows={3}
                  className="w-full p-3 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleAddSeed}
                      disabled={!seedUrlInput.trim()}
                      className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-medium text-xs rounded-md flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Frontier Queue</span>
                    </button>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span>Max Pages:</span>
                      <input
                        type="number"
                        value={maxPages}
                        onChange={(e) => setMaxPages(parseInt(e.target.value) || 10)}
                        className="w-16 px-2 py-1 bg-slate-900 border border-slate-800 rounded font-mono text-xs text-slate-200 text-center"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {stats?.status === 'crawling' ? (
                      <button
                        onClick={handleStopCrawler}
                        className="px-4 py-2 bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop Crawl</span>
                      </button>
                    ) : (
                      <button
                        onClick={handleStartCrawler}
                        className="px-4 py-2 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm shadow-cyan-400/20"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Launch Crawler</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Crawler Protocol Specifications */}
              <div className="text-xs text-slate-400 space-y-1.5 pl-2 border-l border-cyan-500/30">
                <div>• User-Agent: <code className="text-cyan-300 font-mono">HI-Universal-Search-Bot/3.0</code></div>
                <div>• Strict RFC 9309 robots.txt validation prior to fetching any origin</div>
                <div>• 64-bit SimHash hamming distance &lt;= 3 prevents duplicate content ingestion</div>
                <div>• Politeness scheduler enforces 250ms spacing between host requests</div>
              </div>
            </>
          ) : (
            <>
              {/* Inverted Index Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Indexed Documents</div>
                  <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                    {indexStats?.totalDocuments || 0}
                  </div>
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Stemmed Vocabulary</div>
                  <div className="text-xl font-bold font-mono text-sky-400 mt-1">
                    {indexStats?.totalTerms || 0}
                  </div>
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Total Postings</div>
                  <div className="text-xl font-bold font-mono text-purple-400 mt-1">
                    {indexStats?.totalPostings || 0}
                  </div>
                </div>
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                  <div className="text-xs text-slate-400">Avg Tokens/Doc</div>
                  <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
                    {indexStats?.avgDocLength || 0}
                  </div>
                </div>
              </div>

              {/* Sample Documents in Inverted Index */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Indexed Document Corpus Sample
                </div>
                {sampleDocs.map((doc, idx) => (
                  <div key={doc.id || idx} className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200 truncate">{doc.title}</span>
                      <span className="font-mono text-[10px] text-cyan-400 uppercase">{doc.type}</span>
                    </div>
                    <div className="text-slate-500 font-mono text-[11px] truncate mt-0.5">{doc.url}</div>
                    <p className="text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">{doc.snippet || doc.body}</p>
                    <div className="mt-2 flex items-center gap-3 text-slate-500 font-mono text-[10px]">
                      <span>Quality: {doc.contentQualityScore}</span>
                      <span>·</span>
                      <span>Authority: {doc.authorityScore}</span>
                      <span>·</span>
                      <span>Keywords: {doc.keywords.slice(0, 5).join(', ')}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

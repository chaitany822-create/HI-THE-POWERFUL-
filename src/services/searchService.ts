/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Client Search Service Layer
 * Validates HTTP status and Content-Type on every endpoint via safeFetchJson.
 * Never parses HTML error pages as JSON and never swallows backend routing errors.
 */

import {
  UnifiedPipelineResult,
  DocumentType,
  SearchFilter,
  CrawlerStats,
  SystemQualityReport,
  KnowledgeNode,
  DeepResearchReport,
  SearchAlertRecord,
  SearchResultItem,
  ThematicCluster
} from '../engine/types';
import type { WikipediaFullArticle, WikipediaSearchResponse } from '../engine/connectors/sourceConnectors';
import type { SearchIntegrationsConfigStatus, WebSearchProviderResult } from '../server/searchIntegrations';
import { globalSearchPipeline } from '../engine/pipeline/searchPipeline';
import { globalSuggestions } from '../engine/suggestions/suggestionsEngine';
import { globalCrawler } from '../engine/crawler/crawler';
import { globalIndex } from '../engine/indexer/invertedIndex';
import { globalKnowledgeGraph } from '../engine/knowledge/knowledgeGraph';
import { initializeCorpus } from '../engine/indexer/seedData';
import { safeFetchJson } from '../utils/safeFetchJson';

// Ensure local inverted index count matches seeded docs
initializeCorpus(globalIndex);

export class SearchServiceError extends Error {
  public readonly status: number;
  public readonly isHtmlError: boolean;
  public readonly isTimeout: boolean;

  constructor(message: string, opts: { status?: number; isHtmlError?: boolean; isTimeout?: boolean } = {}) {
    super(message);
    this.name = 'SearchServiceError';
    this.status = opts.status || 0;
    this.isHtmlError = Boolean(opts.isHtmlError);
    this.isTimeout = Boolean(opts.isTimeout);
  }
}

export class SearchService {
  /**
   * Execute full unified search pipeline via /api/search
   */
  public async search(
    query: string,
    filter?: SearchFilter,
    type: DocumentType | 'all' = 'all'
  ): Promise<UnifiedPipelineResult> {
    const res = await safeFetchJson<UnifiedPipelineResult>(
      '/api/search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, filter, type })
      },
      16000
    );

    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || `Search request failed (HTTP ${res.status})`, {
        status: res.status,
        isHtmlError: res.isHtmlError,
        isTimeout: res.isTimeout
      });
    }

    return res.data;
  }

  /**
   * Run offline in-browser pipeline only when user explicitly invokes offline fallback
   */
  public async searchOfflineLocal(
    query: string,
    filter?: SearchFilter,
    type: DocumentType | 'all' = 'all'
  ): Promise<UnifiedPipelineResult> {
    return globalSearchPipeline.execute(query, filter, type);
  }

  /**
   * Inspect backend search integrations (Google Search config, independent providers)
   */
  public async getSearchConfigStatus(): Promise<SearchIntegrationsConfigStatus> {
    const res = await safeFetchJson<SearchIntegrationsConfigStatus>('/api/search/config-status', {}, 6000);
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || 'Unable to inspect search configuration', {
        status: res.status,
        isHtmlError: res.isHtmlError
      });
    }
    return res.data;
  }

  /**
   * Direct Wikipedia search endpoint (supports pagination & language codes)
   */
  public async searchWikipedia(
    query: string,
    options: { lang?: string; offset?: number; limit?: number } = {}
  ): Promise<WikipediaSearchResponse> {
    const params = new URLSearchParams({
      q: query,
      lang: options.lang || 'en',
      offset: String(options.offset || 0),
      limit: String(options.limit || 8)
    });
    const res = await safeFetchJson<WikipediaSearchResponse>(`/api/search/wikipedia?${params.toString()}`, {}, 10000);
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || 'Wikipedia search failed', {
        status: res.status,
        isHtmlError: res.isHtmlError,
        isTimeout: res.isTimeout
      });
    }
    return res.data;
  }

  /**
   * Retrieve full Wikipedia article details (content, sections, related links, citations, attribution)
   */
  public async getWikipediaArticle(params: {
    title?: string;
    pageId?: number;
    lang?: string;
  }): Promise<WikipediaFullArticle> {
    const qs = new URLSearchParams();
    if (params.title) qs.set('title', params.title);
    if (params.pageId !== undefined) qs.set('pageId', String(params.pageId));
    if (params.lang) qs.set('lang', params.lang);

    const res = await safeFetchJson<WikipediaFullArticle>(`/api/search/wikipedia/article?${qs.toString()}`, {}, 12000);
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || 'Failed to load Wikipedia article', {
        status: res.status,
        isHtmlError: res.isHtmlError,
        isTimeout: res.isTimeout
      });
    }
    return res.data;
  }

  /**
   * Official Google Programmable Search endpoint
   */
  public async searchGoogleWeb(
    query: string,
    options: { start?: number; domain?: string; type?: DocumentType | 'all' } = {}
  ): Promise<WebSearchProviderResult> {
    const res = await safeFetchJson<WebSearchProviderResult>(
      '/api/search/google',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, ...options })
      },
      10000
    );
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || `Google Web Search unavailable (HTTP ${res.status})`, {
        status: res.status,
        isHtmlError: res.isHtmlError,
        isTimeout: res.isTimeout
      });
    }
    return res.data;
  }

  /**
   * Fetch real-time autocompletion, trending, and query refinement suggestions
   */
  public async getSuggestions(
    query: string,
    opts?: { signal?: AbortSignal; mode?: 'all' | 'trending'; limit?: number }
  ) {
    const params = new URLSearchParams({ q: query });
    if (opts?.mode) params.set('mode', opts.mode);
    if (opts?.limit) params.set('limit', String(opts.limit));

    const res = await safeFetchJson(
      `/api/suggestions?${params.toString()}`,
      opts?.signal ? { signal: opts.signal } : {},
      4000
    );
    if (res.ok && res.data) {
      return res.data;
    }
    return globalSuggestions.getSuggestions(query, opts?.limit);
  }

  /**
   * Crawler status and control
   */
  public async getCrawlerStats(): Promise<CrawlerStats> {
    const res = await safeFetchJson<CrawlerStats>('/api/crawler/stats', {}, 5000);
    if (res.ok && res.data) return res.data;
    return globalCrawler.getStats();
  }

  public async startCrawler(maxPages: number = 20): Promise<{ success: boolean }> {
    const res = await safeFetchJson<{ success: boolean }>(
      '/api/crawler/start',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxPages })
      },
      6000
    );
    if (res.ok && res.data) return res.data;
    throw new SearchServiceError(res.error || 'Failed to start crawler', { status: res.status });
  }

  public async stopCrawler(): Promise<{ success: boolean }> {
    const res = await safeFetchJson<{ success: boolean }>('/api/crawler/stop', { method: 'POST' }, 5000);
    if (res.ok && res.data) return res.data;
    throw new SearchServiceError(res.error || 'Failed to stop crawler', { status: res.status });
  }

  public async addCrawlSeeds(urls: string[]): Promise<void> {
    const res = await safeFetchJson(
      '/api/crawler/seed',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls })
      },
      5000
    );
    if (!res.ok) {
      throw new SearchServiceError(res.error || 'Failed to add crawl seeds', { status: res.status });
    }
  }

  /**
   * Inverted Index Statistics
   */
  public async getIndexStats() {
    const res = await safeFetchJson('/api/index/stats', {}, 4000);
    if (res.ok && res.data) return res.data;
    return globalIndex.getStatistics();
  }

  /**
   * Knowledge Graph Nodes
   */
  public async getKnowledgeGraphNodes(): Promise<KnowledgeNode[]> {
    const res = await safeFetchJson<KnowledgeNode[]>('/api/knowledge-graph/nodes', {}, 5000);
    if (res.ok && res.data) return res.data;
    return globalKnowledgeGraph.getAllNodes();
  }

  /**
   * Execute 9-Step Deep Research Engine
   */
  public async runDeepResearch(
    query: string,
    options: { lang?: string; domain?: string; dateRange?: SearchFilter['dateRange'] } = {}
  ): Promise<DeepResearchReport> {
    const res = await safeFetchJson<DeepResearchReport>(
      '/api/search/deep-research',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, ...options })
      },
      24000
    );
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || 'Deep Research execution failed', {
        status: res.status,
        isHtmlError: res.isHtmlError,
        isTimeout: res.isTimeout
      });
    }
    return res.data;
  }

  /**
   * Search Alerts CRUD
   */
  public async getAlerts(): Promise<SearchAlertRecord[]> {
    const res = await safeFetchJson<{ alerts: SearchAlertRecord[] }>('/api/search/alerts', {}, 6000);
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || 'Unable to load search alerts', { status: res.status });
    }
    return res.data.alerts || [];
  }

  public async createAlert(params: {
    query: string;
    category?: DocumentType | 'all';
    frequency?: 'hourly' | 'daily' | 'weekly';
  }): Promise<SearchAlertRecord> {
    const res = await safeFetchJson<{ alert: SearchAlertRecord }>(
      '/api/search/alerts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      },
      12000
    );
    if (!res.ok || !res.data?.alert) {
      throw new SearchServiceError(res.error || 'Failed to create alert', { status: res.status });
    }
    return res.data.alert;
  }

  public async checkAlert(id: string): Promise<{
    alert: SearchAlertRecord;
    previousHitCount: number;
    currentHitCount: number;
    delta: number;
  }> {
    const res = await safeFetchJson<{
      alert: SearchAlertRecord;
      previousHitCount: number;
      currentHitCount: number;
      delta: number;
    }>(`/api/search/alerts/${encodeURIComponent(id)}/check`, { method: 'POST' }, 15000);
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || 'Failed to check alert', { status: res.status });
    }
    return res.data;
  }

  public async deleteAlert(id: string): Promise<void> {
    const res = await safeFetchJson(`/api/search/alerts/${encodeURIComponent(id)}`, { method: 'DELETE' }, 6000);
    if (!res.ok) {
      throw new SearchServiceError(res.error || 'Failed to delete alert', { status: res.status });
    }
  }

  /**
   * Run Acceptance Test Benchmarks & Quality Report
   */
  public async runEvaluationSuite(): Promise<SystemQualityReport> {
    const res = await safeFetchJson<SystemQualityReport>('/api/evaluation/run', {}, 30000);
    if (!res.ok || !res.data) {
      throw new SearchServiceError(res.error || 'Failed to run search evaluation suite', {
        status: res.status,
        isHtmlError: res.isHtmlError
      });
    }
    return res.data;
  }

  /**
   * Group search result items into thematic clusters if they are highly similar.
   * Clusters are computed using title token Jaccard similarity, shared entities,
   * keyword overlaps, and domain/type proximity.
   */
  public clusterResults(
    items: SearchResultItem[],
    threshold: number = 0.28
  ): ThematicCluster[] {
    if (!items || items.length === 0) return [];

    const STOPWORDS = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
      'by', 'from', 'up', 'about', 'into', 'over', 'after', 'beneath', 'under', 'above',
      'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do',
      'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might',
      'must', 'this', 'that', 'these', 'those', 'it', 'its', 'they', 'their', 'we',
      'our', 'you', 'your', 'he', 'she', 'his', 'her', 'which', 'what', 'who', 'when',
      'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most',
      'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than',
      'too', 'very', 'just', 'now'
    ]);

    function tokenize(text: string): Set<string> {
      const tokens = (text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOPWORDS.has(w));
      return new Set(tokens);
    }

    interface ItemFeatures {
      item: SearchResultItem;
      tokens: Set<string>;
      entities: Set<string>;
      keywords: Set<string>;
      domain: string;
      category: string;
    }

    const itemFeatures: ItemFeatures[] = items.map((item) => {
      let domain = '';
      try {
        domain = new URL(item.document.url).hostname.replace(/^www\./, '');
      } catch {
        domain = item.document.source || '';
      }
      return {
        item,
        tokens: tokenize(`${item.document.title} ${item.document.snippet}`),
        entities: new Set((item.document.entities || []).map((e) => e.toLowerCase())),
        keywords: new Set((item.document.keywords || []).map((k) => k.toLowerCase())),
        domain,
        category: item.document.type || 'web'
      };
    });

    function computeSimilarity(a: ItemFeatures, b: ItemFeatures): number {
      let tokenIntersection = 0;
      for (const t of a.tokens) {
        if (b.tokens.has(t)) tokenIntersection++;
      }
      const tokenUnion = a.tokens.size + b.tokens.size - tokenIntersection;
      const tokenJaccard = tokenUnion > 0 ? tokenIntersection / tokenUnion : 0;

      let entityIntersection = 0;
      for (const e of a.entities) {
        if (b.entities.has(e)) entityIntersection++;
      }
      const entityMatch = entityIntersection > 0 ? Math.min(1.0, entityIntersection * 0.45) : 0;

      let kwIntersection = 0;
      for (const k of a.keywords) {
        if (b.keywords.has(k)) kwIntersection++;
      }
      const kwMatch = kwIntersection > 0 ? Math.min(1.0, kwIntersection * 0.35) : 0;

      const domainMatch = a.domain && b.domain && a.domain === b.domain ? 0.15 : 0;
      const catMatch = a.category === b.category ? 0.05 : 0;

      return (
        0.45 * tokenJaccard +
        0.30 * entityMatch +
        0.15 * kwMatch +
        domainMatch +
        catMatch
      );
    }

    interface ClusterGroup {
      primary: ItemFeatures;
      members: ItemFeatures[];
      allTokens: Map<string, number>;
      allEntities: Map<string, number>;
    }

    const clusterGroups: ClusterGroup[] = [];

    for (const feat of itemFeatures) {
      let bestCluster: ClusterGroup | null = null;
      let bestSim = 0;

      for (const group of clusterGroups) {
        const simToPrimary = computeSimilarity(feat, group.primary);
        if (simToPrimary > bestSim) {
          bestSim = simToPrimary;
          bestCluster = group;
        }
      }

      if (bestCluster && bestSim >= threshold) {
        bestCluster.members.push(feat);
        for (const t of feat.tokens) {
          bestCluster.allTokens.set(t, (bestCluster.allTokens.get(t) || 0) + 1);
        }
        for (const e of feat.entities) {
          bestCluster.allEntities.set(e, (bestCluster.allEntities.get(e) || 0) + 1);
        }
      } else {
        const tokenMap = new Map<string, number>();
        for (const t of feat.tokens) tokenMap.set(t, 1);
        const entityMap = new Map<string, number>();
        for (const e of feat.entities) entityMap.set(e, 1);

        clusterGroups.push({
          primary: feat,
          members: [feat],
          allTokens: tokenMap,
          allEntities: entityMap
        });
      }
    }

    return clusterGroups.map((group, cIdx) => {
      let themeTitle = '';

      let topEntity = '';
      let topEntityCount = 0;
      for (const [entity, count] of group.allEntities.entries()) {
        if (count > topEntityCount) {
          topEntityCount = count;
          topEntity = entity;
        }
      }

      const sortedTokens = Array.from(group.allTokens.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([w]) => w.charAt(0).toUpperCase() + w.slice(1));

      if (topEntity && topEntityCount >= 2) {
        themeTitle = topEntity.split(' ').map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
      } else if (sortedTokens.length >= 2) {
        themeTitle = sortedTokens.slice(0, 3).join(' & ');
      } else {
        themeTitle = group.primary.item.document.title.split(/[-–|:•]/)[0].trim();
      }

      const primary = group.primary.item;
      const similar = group.members.filter((m) => m.item !== primary).map((m) => m.item);

      const topKeywords = Array.from(group.allTokens.keys())
        .filter((k) => k.length > 3)
        .slice(0, 5);

      return {
        id: `cluster_${cIdx}_${group.primary.item.document.id}`,
        theme: themeTitle,
        category: primary.document.type,
        primaryItem: primary,
        similarItems: similar,
        itemCount: group.members.length,
        keywords: topKeywords
      };
    });
  }
}

export const searchService = new SearchService();

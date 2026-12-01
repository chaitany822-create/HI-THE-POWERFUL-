/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Hybrid Information Retrieval (IR) Orchestrator
 * Coordinates local Inverted Index BM25/Semantic retrieval with live independent
 * external sources (Wikipedia MediaWiki Action API, Crossref, OpenAlex, arXiv,
 * GDELT/Algolia News, Wikimedia Commons Images) plus per-provider diagnostics.
 */

import {
  IndexedDocument,
  SearchResultItem,
  SearchFilter,
  DocumentType,
  SearchProviderDiagnostic
} from '../types';
import { InvertedIndex, globalIndex } from '../indexer/invertedIndex';
import { SearchRanker, globalRanker } from '../ranking/ranker';
import {
  SourceConnectors,
  globalSourceConnectors,
  ConnectorSearchOutcome,
  WikipediaSearchResponse
} from '../connectors/sourceConnectors';
import { tokenize } from '../nlp/tokenizer';
import { isNonEvidenceCategoryOrIndexPage } from '../../gre/responseValidator';
import { globalOfflineMode } from '../../ecosystem/offlineModeManager';

export interface HybridRetrievalOutput {
  results: SearchResultItem[];
  providerDiagnostics: SearchProviderDiagnostic[];
  externalIntegrations?: {
    googleCustomSearch?: {
      configured: boolean;
      attempted: boolean;
      used: boolean;
      error?: string;
      statusCode?: number;
      nextPageStart?: number | null;
      totalResultsEstimate?: number;
    };
  };
  pagination: {
    page: number;
    hasNextPage: boolean;
    totalEstimated?: number;
  };
}

export interface ExternalWebSearchHook {
  id: string;
  search: (
    query: string,
    options: { type: DocumentType | 'all'; start: number; domain?: string }
  ) => Promise<{
    documents: IndexedDocument[];
    diagnostic: SearchProviderDiagnostic;
    configured: boolean;
    attempted: boolean;
    used: boolean;
    error?: string;
    httpStatus?: number;
    nextPageStart?: number | null;
    totalResultsEstimate?: number;
    model?: string;
    summaryText?: string;
  }>;
}

export interface LocalVaultSearchHook {
  id: string;
  search: (
    query: string,
    options: { topK: number }
  ) => {
    documents: IndexedDocument[];
    diagnostic: SearchProviderDiagnostic;
  };
}

const QUESTION_PREFIX_RX = /^(?:please\s+)?(?:can\s+you\s+|could\s+you\s+)?(?:tell\s+me\s+|explain\s+|define\s+|describe\s+|what\s+is\s+|what\s+are\s+|what\s+was\s+|what\s+were\s+|why\s+is\s+|why\s+are\s+|why\s+does\s+|why\s+do\s+|why\s+did\s+|how\s+does\s+|how\s+do\s+|how\s+did\s+|how\s+is\s+|how\s+are\s+|how\s+to\s+|when\s+did\s+|when\s+was\s+|where\s+is\s+|where\s+are\s+|who\s+was\s+|who\s+is\s+|who\s+discovered\s+|who\s+invented\s+)/i;

function normalizeExternalSearchQuery(raw: string): string {
  const cleaned = raw.trim().replace(/[?!.]+$/g, '').trim();
  const stripped = cleaned.replace(QUESTION_PREFIX_RX, '').replace(/^(?:the|a|an)\s+/i, '').trim();
  return stripped.length >= 2 ? stripped : cleaned;
}

function attachDefaultVerification(doc: IndexedDocument): IndexedDocument {
  if (doc.verification) return doc;
  const sourceCategory =
    doc.type === 'wikipedia'
      ? 'wikipedia'
      : doc.type === 'google'
      ? 'google'
      : doc.type === 'academic'
      ? 'academic'
      : doc.type === 'research'
      ? 'research'
      : doc.type === 'news'
      ? 'news'
      : doc.type === 'image'
      ? 'image'
      : doc.type === 'video'
      ? 'video'
      : 'internal';

  const epistemicType =
    doc.type === 'academic'
      ? 'peer_reviewed'
      : doc.type === 'research'
      ? 'preprint'
      : doc.type === 'news'
      ? 'news_report'
      : doc.type === 'image'
      ? 'media_asset'
      : doc.type === 'video'
      ? 'video_media'
      : doc.type === 'wikipedia'
      ? 'factual_reference'
      : 'repository';

  return {
    ...doc,
    verification: {
      publisher: doc.source || 'HI Knowledge Repository',
      canonicalUrl: doc.url,
      publishedAt: doc.publishedAt,
      epistemicType,
      sourceCategory,
      factVsOpinionNote:
        sourceCategory === 'internal'
          ? 'Curated entry in HI local inverted index; cross-check against primary external sources.'
          : 'Retrieved from external source; verify publisher and publication date.'
    }
  };
}

export class HybridRetriever {
  private index: InvertedIndex;
  private ranker: SearchRanker;
  private connectors: SourceConnectors;
  private externalHooks: Map<string, ExternalWebSearchHook> = new Map();
  private localVaultHook: LocalVaultSearchHook | null = null;

  constructor(
    index: InvertedIndex = globalIndex,
    ranker: SearchRanker = globalRanker,
    connectors: SourceConnectors = globalSourceConnectors
  ) {
    this.index = index;
    this.ranker = ranker;
    this.connectors = connectors;
  }

  public registerExternalWebHook(hook: ExternalWebSearchHook): void {
    this.externalHooks.set(hook.id, hook);
  }

  public registerLocalVaultHook(hook: LocalVaultSearchHook): void {
    this.localVaultHook = hook;
  }

  public async retrieve(
    query: string,
    filter?: SearchFilter,
    requestedType: DocumentType | 'all' = 'all'
  ): Promise<SearchResultItem[]> {
    const out = await this.retrieveWithDiagnostics(query, filter, requestedType);
    return out.results;
  }

  /**
   * Execute unified hybrid multi-source retrieval across Local Knowledge Index,
   * Wikipedia, OpenAlex, arXiv, GDELT/News, Crossref, PubMed, Open Web (DuckDuckGo),
   * and optional Google Custom Search.
   */
  public async retrieveWithDiagnostics(
    query: string,
    filter?: SearchFilter,
    requestedType: DocumentType | 'all' = 'all'
  ): Promise<HybridRetrievalOutput> {
    const candidateMap = new Map<string, IndexedDocument>();
    const diagnostics: SearchProviderDiagnostic[] = [];

    const page = Math.max(1, filter?.page || 1);
    const pageSize = 8;
    const offset = (page - 1) * pageSize;
    const wikiLang = filter?.lang || 'en';
    const domainFilter = filter?.domain?.trim().toLowerCase() || '';
    const externalQuery = normalizeExternalSearchQuery(query);

    // 1. Local Inverted Index Lookup (skip when searching in a non-English edition so native results rank cleanly)
    const indexT0 = performance.now();
    const includeLocalIndex =
      requestedType !== 'google' && requestedType !== 'wikipedia' && wikiLang === 'en';
    let localMatchCount = 0;

    if (includeLocalIndex) {
      const tokens = tokenize(query, true);
      const lowerQuery = query.toLowerCase().trim();

      for (const t of tokens) {
        const postings = this.index.getPostings(t.stemmed);
        for (const p of postings) {
          if (!candidateMap.has(p.docId)) {
            const doc = this.index.getDocument(p.docId);
            if (doc) {
              candidateMap.set(doc.id, attachDefaultVerification(doc));
              localMatchCount++;
            }
          }
        }
      }

      if (localMatchCount === 0 && lowerQuery.length >= 2) {
        for (const doc of this.index.getAllDocuments()) {
          const hay = `${doc.title} ${doc.snippet} ${doc.entities.join(' ')}`.toLowerCase();
          if (hay.includes(lowerQuery) || hay.includes(externalQuery.toLowerCase())) {
            candidateMap.set(doc.id, attachDefaultVerification(doc));
            localMatchCount++;
          }
        }
      }

      diagnostics.push({
        id: 'hi_internal_index',
        name: 'HI Local Knowledge Index',
        category: 'internal',
        configured: true,
        status: localMatchCount > 0 ? 'ok' : 'empty',
        resultCount: localMatchCount,
        latencyMs: Math.round(performance.now() - indexT0)
      });

      // 1B. Persistent Local Knowledge Vault (BM25 + TF-IDF Vector Chunk Retrieval FIRST)
      if (this.localVaultHook) {
        try {
          const lv = this.localVaultHook.search(query, { topK: 8 });
          for (const d of lv.documents) {
            if (!candidateMap.has(d.id)) {
              candidateMap.set(d.id, attachDefaultVerification(d));
              localMatchCount++;
            }
          }
          diagnostics.push(lv.diagnostic);
        } catch {}
      }
    }

    // Respect explicit offline mode OR global OFFLINE_INTELLIGENCE toggle: rely purely on persistent Local Knowledge Vault & Index
    if (filter?.offlineOnly || globalOfflineMode.isOffline()) {
      diagnostics.push({
        id: 'offline_mode_isolation',
        name: 'Offline Intelligence Isolation Guard',
        category: 'internal',
        configured: true,
        status: 'skipped',
        resultCount: 0,
        latencyMs: 0,
        error: 'External connectors skipped because HI is in OFFLINE_INTELLIGENCE mode.'
      });
      const results = this.ranker.rank(query, Array.from(candidateMap.values()), this.index, filter);
      return {
        results,
        providerDiagnostics: diagnostics,
        pagination: { page, hasNextPage: false, totalEstimated: results.length }
      };
    }

    // 2. Unified Multi-Source Federation based on requested tab & query intent
    const lowerQuery = query.toLowerCase();
    const isAcademicIntent = /\b(academic|research|paper|study|journal|doi|citations|peer-reviewed|physics|biology|quantum|renewable|ai|artificial intelligence|machine learning|science|thermodynamics|genetics|chemistry|math|calculus)\b/i.test(lowerQuery);
    const isImageIntent = /\b(image|images|photo|photos|picture|telescope|visual)\b/i.test(lowerQuery);
    const isVideoIntent = /\b(video|videos|documentary|lecture|talk|recording|film)\b/i.test(lowerQuery);
    const isNewsIntent = /\b(news|latest|breaking|today|yesterday|developments|recent|update|discoveries|current)\b/i.test(lowerQuery);

    const tasks: Array<Promise<{ kind: 'wiki' | 'connector'; payload: WikipediaSearchResponse | ConnectorSearchOutcome }>> = [];

    if (requestedType === 'wikipedia') {
      tasks.push(
        this.connectors
          .searchWikipediaDetailed(externalQuery, { limit: pageSize, offset, lang: wikiLang })
          .then((payload) => ({ kind: 'wiki', payload }))
      );
    } else if (requestedType === 'academic') {
      tasks.push(
        this.connectors.searchCrossrefDetailed(externalQuery, 7).then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchOpenAlexDetailed(externalQuery, 7).then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchSemanticScholarDetailed(externalQuery, 6).then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchArXivDetailed(externalQuery, 5).then((payload) => ({ kind: 'connector', payload }))
      );
    } else if (requestedType === 'research') {
      tasks.push(
        this.connectors.searchArXivDetailed(externalQuery, 7).then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchPubMedDetailed(externalQuery, 6).then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchOpenAlexDetailed(externalQuery, 6).then((payload) => ({ kind: 'connector', payload }))
      );
    } else if (requestedType === 'news') {
      tasks.push(
        this.connectors.searchNewsDetailed(externalQuery, 10).then((payload) => ({ kind: 'connector', payload }))
      );
    } else if (requestedType === 'image') {
      tasks.push(
        this.connectors.searchImagesDetailed(externalQuery, 12).then((payload) => ({ kind: 'connector', payload }))
      );
    } else if (requestedType === 'video') {
      tasks.push(
        this.connectors.searchVideosDetailed(externalQuery, 10).then((payload) => ({ kind: 'connector', payload }))
      );
    } else if (requestedType === 'web') {
      tasks.push(
        this.connectors
          .searchWikipediaDetailed(externalQuery, { limit: 6, offset, lang: wikiLang })
          .then((payload) => ({ kind: 'wiki', payload })),
        this.connectors
          .searchOpenWebDetailed(externalQuery, { limit: 6, domain: filter?.domain })
          .then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchNewsDetailed(externalQuery, 4).then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchOpenAlexDetailed(externalQuery, 3).then((payload) => ({ kind: 'connector', payload }))
      );
    } else if (requestedType === 'all') {
      // Unified Universal Hybrid Route: Wikipedia + Open Web + OpenAlex + GDELT + arXiv
      tasks.push(
        this.connectors
          .searchWikipediaDetailed(externalQuery, { limit: 6, offset, lang: wikiLang })
          .then((payload) => ({ kind: 'wiki', payload })),
        this.connectors
          .searchOpenWebDetailed(externalQuery, { limit: 6, domain: filter?.domain })
          .then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchOpenAlexDetailed(externalQuery, 4).then((payload) => ({ kind: 'connector', payload })),
        this.connectors.searchNewsDetailed(externalQuery, 4).then((payload) => ({ kind: 'connector', payload }))
      );
      if (isAcademicIntent) {
        tasks.push(
          this.connectors.searchCrossrefDetailed(externalQuery, 4).then((payload) => ({ kind: 'connector', payload })),
          this.connectors.searchArXivDetailed(externalQuery, 4).then((payload) => ({ kind: 'connector', payload }))
        );
      } else if (!isNewsIntent && externalQuery.length > 2) {
        tasks.push(
          this.connectors.searchArXivDetailed(externalQuery, 3).then((payload) => ({ kind: 'connector', payload }))
        );
      }
      if (isVideoIntent) {
        tasks.push(
          this.connectors.searchVideosDetailed(externalQuery, 4).then((payload) => ({ kind: 'connector', payload }))
        );
      }
      if (isImageIntent) {
        tasks.push(
          this.connectors.searchImagesDetailed(externalQuery, 8).then((payload) => ({ kind: 'connector', payload }))
        );
      }
    }

    // 2B. Execute registered server-side external hooks (e.g., Google Custom Search)
    const shouldAttemptGoogle =
      requestedType === 'google' ||
      requestedType === 'all' ||
      requestedType === 'web' ||
      requestedType === 'image' ||
      requestedType === 'news';

    const hookTasks: Array<Promise<{ id: string; result: Awaited<ReturnType<ExternalWebSearchHook['search']>> }>> = [];
    if (shouldAttemptGoogle) {
      for (const hook of this.externalHooks.values()) {
        hookTasks.push(
          hook
            .search(query, {
              type: requestedType === 'google' ? 'web' : requestedType,
              start: Math.max(1, (page - 1) * pageSize + 1),
              domain: filter?.domain
            })
            .then((result) => ({ id: hook.id, result }))
        );
      }
    }

    let wikiNextOffset: number | null = null;
    let wikiTotalHits: number | undefined = undefined;
    let googleMeta: NonNullable<HybridRetrievalOutput['externalIntegrations']>['googleCustomSearch'] | undefined;

    const [settled, hookSettled] = await Promise.all([
      Promise.allSettled(tasks),
      Promise.allSettled(hookTasks)
    ]);

    const externalDocsToEnrich: IndexedDocument[] = [];
    let hasCrossrefOutcome = false;
    let openAlexSkippedOrEmpty = false;

    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        const { kind, payload } = outcome.value;
        diagnostics.push(payload.diagnostic);
        if (payload.diagnostic.id === 'crossref') hasCrossrefOutcome = true;
        if (payload.diagnostic.id === 'openalex' && (payload.diagnostic.status === 'skipped' || payload.documents.length === 0)) {
          openAlexSkippedOrEmpty = true;
        }

        if (kind === 'wiki') {
          const wikiPayload = payload as WikipediaSearchResponse;
          wikiNextOffset = wikiPayload.nextOffset;
          wikiTotalHits = wikiPayload.totalHits;
        }

        for (const doc of payload.documents) {
          externalDocsToEnrich.push(attachDefaultVerification(doc));
        }
      } else {
        console.warn('[HybridRetriever] Connector task rejected:', outcome.reason);
      }
    }

    if (
      openAlexSkippedOrEmpty &&
      !hasCrossrefOutcome &&
      (requestedType === 'all' || requestedType === 'web' || requestedType === 'research')
    ) {
      try {
        const crossrefFallback = await this.connectors.searchCrossrefDetailed(externalQuery, 4);
        diagnostics.push(crossrefFallback.diagnostic);
        for (const doc of crossrefFallback.documents) {
          externalDocsToEnrich.push(attachDefaultVerification(doc));
        }
      } catch {}
    }

    for (const hookOutcome of hookSettled) {
      if (hookOutcome.status === 'fulfilled') {
        const { id, result } = hookOutcome.value;
        diagnostics.push(result.diagnostic);
        if (id === 'google_custom_search') {
          googleMeta = {
            configured: result.configured,
            attempted: result.attempted,
            used: result.used,
            error: result.error,
            statusCode: result.httpStatus,
            nextPageStart: result.nextPageStart,
            totalResultsEstimate: result.totalResultsEstimate
          };
        }
        for (const doc of result.documents) {
          externalDocsToEnrich.push(attachDefaultVerification(doc));
        }
      } else {
        console.warn('[HybridRetriever] External hook rejected:', hookOutcome.reason);
      }
    }

    // Enrich top Wikipedia results with deeper article sections if body is short
    const enrichedExternal = await this.connectors.enrichTopDocuments(externalDocsToEnrich, 2);
    for (const doc of enrichedExternal) {
      if (isNonEvidenceCategoryOrIndexPage(doc.title, doc.url, doc.snippet)) {
        continue;
      }
      if (requestedType !== 'wikipedia' && requestedType !== 'google') {
        this.index.addDocument(doc);
      }
      candidateMap.set(doc.id, doc);
    }

    // Apply optional domain filter before ranking
    let candidates = Array.from(candidateMap.values());
    if (domainFilter) {
      candidates = candidates.filter((doc) => doc.url.toLowerCase().includes(domainFilter));
    }

    // 3. Multi-Signal Ranking across ALL collected candidates
    const rankFilter: SearchFilter | undefined = filter
      ? { ...filter, type: undefined }
      : undefined;
    const rankedResults = this.ranker.rank(query, candidates, this.index, rankFilter);

    // Filter strictly by requestedType when user chose a specific vertical
    let filteredResults = rankedResults;
    if (requestedType === 'wikipedia') {
      filteredResults = rankedResults.filter((r) => r.document.type === 'wikipedia');
    } else if (requestedType === 'google') {
      filteredResults = rankedResults.filter((r) => r.document.type === 'google');
    } else if (requestedType === 'academic') {
      filteredResults = rankedResults.filter(
        (r) => r.document.type === 'academic' || r.document.type === 'research'
      );
    } else if (requestedType === 'research') {
      filteredResults = rankedResults.filter(
        (r) => r.document.type === 'research' || r.document.type === 'academic'
      );
    } else if (requestedType === 'news' || requestedType === 'image' || requestedType === 'video') {
      filteredResults = rankedResults.filter((r) => r.document.type === requestedType);
    } else if (requestedType === 'web') {
      filteredResults = rankedResults.filter(
        (r) =>
          r.document.type === 'web' ||
          r.document.type === 'wikipedia' ||
          r.document.type === 'google' ||
          r.document.type === 'news' ||
          r.document.type === 'academic'
      );
    }

    // When a specific non-English language is selected, float native-language Wikipedia articles to top
    if (wikiLang !== 'en') {
      filteredResults = [...filteredResults].sort((a, b) => {
        const aNative = a.document.wikipediaMeta?.lang === wikiLang ? 1 : 0;
        const bNative = b.document.wikipediaMeta?.lang === wikiLang ? 1 : 0;
        if (aNative !== bNative) return bNative - aNative;
        return b.score - a.score;
      });
    }

    return {
      results: filteredResults,
      providerDiagnostics: diagnostics,
      externalIntegrations: googleMeta ? { googleCustomSearch: googleMeta } : undefined,
      pagination: {
        page,
        hasNextPage: Boolean(
          wikiNextOffset !== null ||
            googleMeta?.nextPageStart ||
            filteredResults.length > page * pageSize
        ),
        totalEstimated: googleMeta?.totalResultsEstimate || wikiTotalHits
      }
    };
  }
}

export const globalRetriever = new HybridRetriever();

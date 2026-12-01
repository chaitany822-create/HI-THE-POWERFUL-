/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 — Universal Search Intelligence Engine Core Types
 */

export type DocumentType = 'web' | 'google' | 'wikipedia' | 'news' | 'academic' | 'research' | 'image' | 'video';

export type SearchMode =
  | 'all'
  | 'web'
  | 'google'
  | 'wikipedia'
  | 'academic'
  | 'research'
  | 'news'
  | 'image'
  | 'video'
  | 'technical'
  | 'educational'
  | 'realtime';

export type FileTypeFilter = 'all' | 'pdf' | 'html' | 'doi' | 'video';

export interface IndexedDocument {
  id: string;
  url: string;
  title: string;
  snippet: string;
  body: string;
  type: DocumentType;
  source: string;
  publishedAt?: string;
  crawlTimestamp: number;
  author?: string;
  citations?: number;
  doi?: string;
  institution?: string;
  fileFormat?: string;
  imageUrl?: string;
  imageDimensions?: { width: number; height: number };
  imageAlt?: string;
  videoDurationSec?: number;
  authorityScore: number; // 0.0 - 1.0
  contentQualityScore: number; // 0.0 - 1.0
  spamScore: number; // 0.0 - 1.0
  entities: string[];
  keywords: string[];
  contentHash: string;
  inboundLinks?: string[];
  outboundLinks?: string[];
  temporalIndicators?: {
    isCurrent: boolean;
    validYear?: number;
    timelineTags?: string[];
  };
  verification?: {
    publisher: string;
    canonicalUrl: string;
    publishedAt?: string;
    epistemicType:
      | 'factual_reference'
      | 'peer_reviewed'
      | 'preprint'
      | 'news_report'
      | 'web_page'
      | 'media_asset'
      | 'video_media'
      | 'repository';
    sourceCategory: 'google' | 'wikipedia' | 'academic' | 'research' | 'news' | 'image' | 'video' | 'web' | 'internal';
    factVsOpinionNote: string;
  };
  wikipediaMeta?: {
    pageId: number;
    lang: string;
    wordCount?: number;
  };
}

export interface SearchProviderDiagnostic {
  id: string;
  name: string;
  category: 'google' | 'wikipedia' | 'academic' | 'research' | 'news' | 'image' | 'video' | 'web' | 'internal';
  configured: boolean;
  status: 'ok' | 'empty' | 'unconfigured' | 'error' | 'skipped';
  resultCount: number;
  latencyMs: number;
  error?: string;
  httpStatus?: number;
}

export interface Posting {
  docId: string;
  termFrequency: number;
  positions: number[];
  field: 'title' | 'body' | 'meta' | 'url';
}

export interface InvertedIndexData {
  vocabulary: Map<string, Posting[]>;
  docLengths: Map<string, number>;
  totalDocs: number;
  avgDocLength: number;
}

export interface IndexStatistics {
  totalDocuments: number;
  totalTerms: number;
  totalPostings: number;
  avgDocLength: number;
  entitiesIndexed: number;
}

export interface SearchFilter {
  type?: DocumentType | 'all';
  dateRange?: 'all' | 'past24h' | 'pastWeek' | 'pastMonth' | 'pastYear';
  minAuthority?: number;
  source?: string;
  domain?: string;
  fileType?: FileTypeFilter;
  lang?: string;
  page?: number;
  offlineOnly?: boolean;
}

export interface RankingBreakdown {
  bm25Score: number;
  semanticScore: number;
  freshnessScore: number;
  authorityScore: number;
  qualityScore: number;
  spamPenalty: number;
  duplicatePenalty: number;
  finalScore: number;
  semanticConfidencePercent?: number;
}

export interface SearchResultItem {
  document: IndexedDocument;
  score: number;
  rankingBreakdown: RankingBreakdown;
  matchedHighlights: string[];
  matchedEntities: string[];
  isOutdated?: boolean;
  truthStatus?: 'verified' | 'consensus' | 'disputed' | 'unconfirmed';
}

export interface ThematicCluster {
  id: string;
  theme: string;
  category?: string;
  primaryItem: SearchResultItem;
  similarItems: SearchResultItem[];
  itemCount: number;
  keywords: string[];
}

// Knowledge Graph
export type EntityCategory = 'Person' | 'Place' | 'Organization' | 'ScientificConcept' | 'Event' | 'Topic' | 'Taxon';

export interface KnowledgeNode {
  id: string;
  name: string;
  category: EntityCategory;
  description: string;
  attributes: Record<string, string | number | string[]>;
  aliases: string[];
  wikiUrl?: string;
  imageUrl?: string;
  relatedEntities: { entityId: string; relation: string; weight: number }[];
}

export interface KnowledgeEdge {
  sourceId: string;
  targetId: string;
  relation: string;
  weight: number;
  evidenceSnippet?: string;
}

export interface KnowledgeGraphData {
  nodes: Map<string, KnowledgeNode>;
  edges: KnowledgeEdge[];
}

// 5 HI Innovations Types
export interface KnowledgeGap {
  topic: string;
  missingFacet: string;
  severity: 'low' | 'medium' | 'high';
  explanation: string;
  recommendedQueries: string[];
}

export interface TruthReconstruction {
  topic: string;
  establishedFacts: { statement: string; sources: string[]; confidence: number }[];
  disputedClaims: { claim: string; perspectives: { viewpoint: string; sources: string[] }[] }[];
  consensusScore: number;
  synthesis: string;
}

export interface TemporalFact {
  fact: string;
  temporalScope: string;
  isCurrent: boolean;
  validPeriod?: string;
  supersededBy?: string;
  sources: string[];
}

export interface QuestionSubQuery {
  id: string;
  subQuestion: string;
  purpose: string;
  retrievedEvidence: string[];
  status: 'pending' | 'resolved';
}

export interface QuestionDecomposition {
  originalQuery: string;
  isComplex: boolean;
  subQueries: QuestionSubQuery[];
  synthesizedAnswer: string;
}

export interface KnowledgeBridgeConnection {
  entityA: string;
  entityB: string;
  shortestPath: string[];
  connectingTheme: string;
  evidence: string[];
  relationshipStrength: number;
}

export interface PipelineTiming {
  stage: string;
  durationMs: number;
  detail?: string;
}

export interface UnifiedPipelineResult {
  query: string;
  normalizedQuery: string;
  intent: {
    primaryIntent: 'informational' | 'academic' | 'news' | 'visual' | 'navigational' | 'comparative' | 'temporal';
    confidence: number;
    detectedType: DocumentType;
  };
  recognizedEntities: KnowledgeNode[];
  expandedTerms: string[];
  activeRoute: string;
  totalFound: number;
  duplicatesRemovedCount?: number;
  results: SearchResultItem[];
  knowledgePanel?: KnowledgeNode;
  answerSummary?: {
    text: string;
    citations: { docId: string; title: string; url: string; index: number }[];
    confidence: number;
    synthesizedFromSources: number;
  };
  innovations: {
    knowledgeGaps?: KnowledgeGap[];
    truthReconstruction?: TruthReconstruction;
    temporalIntelligence?: TemporalFact[];
    questionDecomposition?: QuestionDecomposition;
    connectionDiscovery?: KnowledgeBridgeConnection;
  };
  relatedSearches: string[];
  spellingCorrection?: string;
  timings: PipelineTiming[];
  totalLatencyMs: number;
  providerDiagnostics?: SearchProviderDiagnostic[];
  pagination?: {
    page: number;
    hasNextPage: boolean;
    totalEstimated?: number;
  };
  integrations?: {
    independentSourcesUsed: string[];
    googleCustomSearch: {
      configured: boolean;
      attempted: boolean;
      used: boolean;
      error?: string;
      statusCode?: number;
    };
  };
}

// Deep Research Structured Report
export interface DeepResearchCitation {
  index: number;
  title: string;
  url: string;
  publisher: string;
  publishedAt?: string;
  doi?: string;
  category: string;
}

export interface DeepResearchSection {
  key: 'introduction' | 'definition' | 'explanation' | 'evidence' | 'examples' | 'comparisons' | 'conclusion';
  heading: string;
  content: string;
  citationIndices: number[];
}

export interface DeepResearchReport {
  id: string;
  query: string;
  createdAt: number;
  totalLatencyMs: number;
  workflowSteps: {
    step: number;
    title: string;
    status: 'completed' | 'warning';
    detail: string;
    durationMs: number;
  }[];
  subQuestions: { question: string; findingsCount: number }[];
  sections: DeepResearchSection[];
  conflictingClaims: { claim: string; perspectives: { viewpoint: string; sources: string[] }[] }[];
  verificationSummary: {
    totalSourcesReviewed: number;
    verifiedStatements: number;
    consensusScore: number;
    unverifiedNote?: string;
  };
  references: DeepResearchCitation[];
  providerDiagnostics: SearchProviderDiagnostic[];
  sourceResults: SearchResultItem[];
}

// Search Alert Record
export interface SearchAlertRecord {
  id: string;
  query: string;
  category: DocumentType | 'all';
  frequency: 'hourly' | 'daily' | 'weekly';
  createdAt: number;
  lastCheckedAt: number;
  lastHitCount: number;
  latestTopTitle?: string;
  latestTopUrl?: string;
}

// Evaluation Metrics
export interface QueryEvalMetric {
  query: string;
  precisionAt5: number;
  precisionAt10: number;
  recallAt10: number;
  ndcgAt10: number;
  reciprocalRank: number;
  retrievalLatencyMs: number;
  totalDocumentsRetrieved: number;
  passedSanityCheck: boolean;
}

export interface SystemQualityReport {
  timestamp: number;
  meanPrecisionAt5: number;
  meanNDCGAt10: number;
  meanReciprocalRank: number;
  avgLatencyMs: number;
  testedQueriesCount: number;
  indexStats: {
    totalDocuments: number;
    totalTerms: number;
    avgTokensPerDoc: number;
    entitiesIndexed: number;
  };
  evaluations: QueryEvalMetric[];
}

// Crawler Types
export interface CrawlQueueItem {
  url: string;
  depth: number;
  priority: number;
  referrer?: string;
}

export interface CrawlResult {
  url: string;
  status: 'indexed' | 'skipped' | 'robots_disallowed' | 'error' | 'duplicate';
  httpStatus?: number;
  title?: string;
  extractedLinksCount?: number;
  extractedImagesCount?: number;
  bytesCrawled?: number;
  durationMs: number;
  errorMessage?: string;
}

export interface CrawlerStats {
  pagesCrawled: number;
  queueLength: number;
  activeWorkers: number;
  domainsVisited: number;
  duplicatesBlocked: number;
  robotsDisallowed: number;
  status: 'idle' | 'crawling' | 'paused';
}

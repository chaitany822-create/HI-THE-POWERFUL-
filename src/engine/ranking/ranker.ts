/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Multi-Signal Search Ranking Engine
 */

import { IndexedDocument, SearchResultItem, RankingBreakdown, SearchFilter } from '../types';
import { BM25Scorer, globalBM25 } from './bm25';
import { InvertedIndex, globalIndex } from '../indexer/invertedIndex';
import { SemanticEngine, globalSemantic } from '../semantic/embeddings';
import { tokenize } from '../nlp/tokenizer';

export interface RankingWeights {
  bm25: number;
  semantic: number;
  exactMatch: number;
  authority: number;
  freshness: number;
  quality: number;
  spamPenaltyMultiplier: number;
}

export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  bm25: 0.38,
  semantic: 0.25,
  exactMatch: 0.15,
  authority: 0.10,
  freshness: 0.07,
  quality: 0.05,
  spamPenaltyMultiplier: 0.4
};

function matchesDateRange(doc: IndexedDocument, dateRange?: SearchFilter['dateRange']): boolean {
  if (!dateRange || dateRange === 'all') return true;
  if (!doc.publishedAt) return false;
  const pubMs = new Date(doc.publishedAt).getTime();
  if (Number.isNaN(pubMs)) return false;

  const ageMs = Math.max(0, Date.now() - pubMs);
  const dayMs = 24 * 60 * 60 * 1000;
  if (dateRange === 'past24h') return ageMs <= dayMs;
  if (dateRange === 'pastWeek') return ageMs <= 7 * dayMs;
  if (dateRange === 'pastMonth') return ageMs <= 31 * dayMs;
  if (dateRange === 'pastYear') return ageMs <= 366 * dayMs;
  return true;
}

function matchesFileType(doc: IndexedDocument, fileType?: SearchFilter['fileType']): boolean {
  if (!fileType || fileType === 'all') return true;
  const lowerUrl = doc.url.toLowerCase();
  const fmt = (doc.fileFormat || '').toLowerCase();

  if (fileType === 'pdf') {
    return lowerUrl.includes('.pdf') || fmt === 'pdf' || doc.type === 'research' || doc.url.includes('arxiv.org');
  }
  if (fileType === 'doi') {
    return Boolean(doc.doi) || lowerUrl.includes('doi.org');
  }
  if (fileType === 'video') {
    return doc.type === 'video' || /\.(mp4|webm|ogv|mov)(\?|$)/i.test(lowerUrl);
  }
  if (fileType === 'html') {
    return doc.type !== 'image' && doc.type !== 'video' && !lowerUrl.endsWith('.pdf');
  }
  return true;
}

export class SearchRanker {
  private bm25: BM25Scorer;
  private semantic: SemanticEngine;
  private weights: RankingWeights;

  constructor(
    bm25: BM25Scorer = globalBM25,
    semantic: SemanticEngine = globalSemantic,
    weights: RankingWeights = DEFAULT_RANKING_WEIGHTS
  ) {
    this.bm25 = bm25;
    this.semantic = semantic;
    this.weights = weights;
  }

  /**
   * Rank all documents retrieved from the index against user query
   */
  public rank(
    query: string,
    candidateDocuments: IndexedDocument[],
    index: InvertedIndex = globalIndex,
    filter?: SearchFilter
  ): SearchResultItem[] {
    if (!candidateDocuments || candidateDocuments.length === 0) return [];

    const queryLower = query.toLowerCase().trim();
    const isFreshnessIntent = /\b(latest|recent|new|today|2024|2025|2026|update|current|developments)\b/i.test(queryLower);
    const queryVector = this.semantic.generateEmbedding(query);
    const bm25RawScores = this.bm25.scoreQuery(query, index);

    let maxBm25 = 0.0001;
    for (const score of bm25RawScores.values()) {
      if (score > maxBm25) maxBm25 = score;
    }

    const now = Date.now();
    const results: SearchResultItem[] = [];
    const domainFilter = filter?.domain?.trim().toLowerCase() || '';

    for (const doc of candidateDocuments) {
      if (filter) {
        if (filter.type && filter.type !== 'all' && doc.type !== filter.type) {
          continue;
        }
        if (filter.minAuthority && doc.authorityScore < filter.minAuthority) {
          continue;
        }
        if (domainFilter && !doc.url.toLowerCase().includes(domainFilter)) {
          continue;
        }
        if (!matchesDateRange(doc, filter.dateRange)) {
          continue;
        }
        if (!matchesFileType(doc, filter.fileType)) {
          continue;
        }
      }

      const rawBm25 = bm25RawScores.get(doc.id) || 0;
      const bm25Norm = Math.min(1.0, rawBm25 / maxBm25);

      const docVector = this.semantic.generateEmbedding(doc.title + ' ' + (doc.snippet || doc.body.slice(0, 500)));
      const semanticScore = this.semantic.cosineSimilarity(queryVector, docVector);

      let exactMatchBonus = 0;
      const titleLower = doc.title.toLowerCase();
      if (titleLower === queryLower) {
        exactMatchBonus = 1.0;
      } else if (titleLower.includes(queryLower)) {
        exactMatchBonus = 0.75;
      } else {
        const queryWords = queryLower.split(/\s+/).filter((w) => w.length > 2);
        const matchCount = queryWords.filter((w) => titleLower.includes(w)).length;
        exactMatchBonus = queryWords.length > 0 ? (matchCount / queryWords.length) * 0.5 : 0;
      }

      let freshnessScore = 0.5;
      if (doc.publishedAt) {
        const pubTime = new Date(doc.publishedAt).getTime();
        if (!isNaN(pubTime)) {
          const ageDays = Math.max(0, (now - pubTime) / (1000 * 60 * 60 * 24));
          freshnessScore = Math.exp(-ageDays / (isFreshnessIntent ? 45 : 365));
        }
      } else if (doc.crawlTimestamp) {
        const ageDays = (now - doc.crawlTimestamp) / (1000 * 60 * 60 * 24);
        freshnessScore = Math.exp(-ageDays / 180);
      }

      const effFreshnessWeight = isFreshnessIntent ? this.weights.freshness * 2.5 : this.weights.freshness;
      const authorityScore = Math.max(0, Math.min(1.0, doc.authorityScore || 0.5));

      let qualityScore = doc.contentQualityScore || 0.6;
      if (doc.body.length < 100) qualityScore *= 0.4;
      if (doc.citations && doc.citations > 5) qualityScore = Math.min(1.0, qualityScore + 0.15);

      let spamPenalty = (doc.spamScore || 0) * this.weights.spamPenaltyMultiplier;
      const tokens = tokenize(doc.body, false);
      if (tokens.length > 30) {
        const uniqueTokens = new Set(tokens.map((t) => t.token));
        const ttr = uniqueTokens.size / tokens.length;
        if (ttr < 0.25) {
          spamPenalty += 0.35;
        }
      }

      const duplicatePenalty = 0;

      const weightedSum =
        bm25Norm * this.weights.bm25 +
        semanticScore * this.weights.semantic +
        exactMatchBonus * this.weights.exactMatch +
        authorityScore * this.weights.authority +
        freshnessScore * effFreshnessWeight +
        qualityScore * this.weights.quality;

      const finalScore = Math.max(0, weightedSum - spamPenalty - duplicatePenalty);
      const roundedSemantic = Math.round(semanticScore * 100) / 100;
      const roundedBm25 = Math.round(bm25Norm * 100) / 100;
      const roundedSpam = Math.round(spamPenalty * 100) / 100;
      const roundedFinal = Math.round(finalScore * 1000) / 1000;
      const semanticConfidencePercent = deriveSemanticConfidencePercent({
        semanticScore: roundedSemantic,
        bm25Score: roundedBm25,
        finalScore: roundedFinal,
        spamPenalty: roundedSpam,
        exactMatchBonus
      });
      const matchedHighlights = this.extractSnippetHighlights(doc, query);
      const isOutdated = doc.temporalIndicators?.isCurrent === false;

      results.push({
        document: doc,
        score: roundedFinal,
        rankingBreakdown: {
          bm25Score: roundedBm25,
          semanticScore: roundedSemantic,
          freshnessScore: Math.round(freshnessScore * 100) / 100,
          authorityScore: Math.round(authorityScore * 100) / 100,
          qualityScore: Math.round(qualityScore * 100) / 100,
          spamPenalty: roundedSpam,
          duplicatePenalty,
          finalScore: roundedFinal,
          semanticConfidencePercent
        },
        matchedHighlights,
        matchedEntities: doc.entities || [],
        isOutdated,
        truthStatus: isOutdated ? 'disputed' : 'verified'
      });
    }

    results.sort((a, b) => b.score - a.score);
    return results;
  }

  private extractSnippetHighlights(doc: IndexedDocument, query: string): string[] {
    const text = doc.snippet || doc.body;
    const queryWords = query.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    if (queryWords.length === 0) return [text.slice(0, 180) + (text.length > 180 ? '...' : '')];

    const sentences = text.split(/(?<=[.?!])\s+/);
    const matchedSentences: { sentence: string; matches: number }[] = [];

    for (const s of sentences) {
      const sLower = s.toLowerCase();
      let matchCount = 0;
      for (const w of queryWords) {
        if (sLower.includes(w)) matchCount++;
      }
      if (matchCount > 0) {
        matchedSentences.push({ sentence: s.trim(), matches: matchCount });
      }
    }

    matchedSentences.sort((a, b) => b.matches - a.matches);
    if (matchedSentences.length > 0) {
      return matchedSentences.slice(0, 2).map((m) => m.sentence);
    }

    return [text.slice(0, 180) + (text.length > 180 ? '...' : '')];
  }
}

export function deriveSemanticConfidencePercent(breakdown: {
  semanticScore: number;
  bm25Score: number;
  finalScore: number;
  spamPenalty?: number;
  exactMatchBonus?: number;
}): number {
  const sem = Math.max(0, Math.min(1, breakdown.semanticScore || 0));
  const bm25 = Math.max(0, Math.min(1, breakdown.bm25Score || 0));
  const net = Math.max(0, Math.min(1, breakdown.finalScore || 0));
  const penalty = Math.max(0, breakdown.spamPenalty || 0);
  const exact = Math.max(0, Math.min(1, breakdown.exactMatchBonus ?? net));
  const calibrated = sem * 0.50 + net * 0.25 + bm25 * 0.15 + exact * 0.10 - penalty * 0.4;
  return Math.max(0, Math.min(100, Math.round(calibrated * 100)));
}

export function getSemanticRelevanceConfidencePercent(item: SearchResultItem): number {
  const explicit = item.rankingBreakdown?.semanticConfidencePercent;
  if (typeof explicit === 'number' && !Number.isNaN(explicit)) {
    return Math.max(0, Math.min(100, Math.round(explicit)));
  }
  if (item.rankingBreakdown) {
    return deriveSemanticConfidencePercent(item.rankingBreakdown);
  }
  return Math.max(0, Math.min(100, Math.round((item.score || 0) * 100)));
}

export const globalRanker = new SearchRanker();

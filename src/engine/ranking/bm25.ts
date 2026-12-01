/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Okapi BM25 Information Retrieval Scoring Engine
 */

import { InvertedIndex } from '../indexer/invertedIndex';
import { tokenize } from '../nlp/tokenizer';

export interface BM25Config {
  k1: number; // Term frequency saturation parameter (standard: 1.2 - 2.0)
  b: number;  // Document length normalization parameter (standard: 0.75)
  fieldWeights: {
    title: number;
    body: number;
    meta: number;
    url: number;
  };
}

export const DEFAULT_BM25_CONFIG: BM25Config = {
  k1: 1.5,
  b: 0.75,
  fieldWeights: {
    title: 3.5,
    url: 2.0,
    meta: 1.8,
    body: 1.0,
  }
};

export class BM25Scorer {
  private config: BM25Config;

  constructor(config: Partial<BM25Config> = {}) {
    this.config = {
      ...DEFAULT_BM25_CONFIG,
      ...config,
      fieldWeights: {
        ...DEFAULT_BM25_CONFIG.fieldWeights,
        ...(config.fieldWeights || {})
      }
    };
  }

  /**
   * Calculate Inverse Document Frequency (Robertson-Spärck Jones IDF)
   * IDF(q) = ln((N - n(q) + 0.5) / (n(q) + 0.5) + 1)
   */
  public calculateIDF(totalDocs: number, docFrequency: number): number {
    if (totalDocs === 0) return 0;
    return Math.log(((totalDocs - docFrequency + 0.5) / (docFrequency + 0.5)) + 1.0);
  }

  /**
   * Score all matching documents for a parsed query using Okapi BM25 with field weights
   */
  public scoreQuery(query: string, index: InvertedIndex): Map<string, number> {
    const scores = new Map<string, number>();
    const totalDocs = index.totalDocs;
    if (totalDocs === 0) return scores;

    const avgDocLength = Math.max(1, index.avgDocLength);
    const queryTokens = tokenize(query, true);
    if (queryTokens.length === 0) return scores;

    // Process each query term
    for (const qToken of queryTokens) {
      const stemmed = qToken.stemmed;
      const postings = index.getPostings(stemmed);
      const docFrequency = postings.length;
      if (docFrequency === 0) continue;

      const idf = this.calculateIDF(totalDocs, docFrequency);

      for (const post of postings) {
        const docId = post.docId;
        const docLength = Math.max(1, index.getDocLength(docId));
        
        // Field multiplier
        const fieldWeight = this.config.fieldWeights[post.field] || 1.0;
        const tf = post.termFrequency * fieldWeight;

        // Okapi BM25 formula:
        // Score = IDF * (TF * (k1 + 1)) / (TF + k1 * (1 - b + b * (docLength / avgDocLength)))
        const lengthNorm = 1.0 - this.config.b + (this.config.b * (docLength / avgDocLength));
        const numerator = tf * (this.config.k1 + 1.0);
        const denominator = tf + (this.config.k1 * lengthNorm);
        const termScore = idf * (numerator / denominator);

        const currentScore = scores.get(docId) || 0;
        scores.set(docId, currentScore + termScore);
      }
    }

    return scores;
  }
}

export const globalBM25 = new BM25Scorer();

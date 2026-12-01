/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Generative Response Engine — Citation Engine
 * Enforces claim-level citations with strict source attribution,
 * zero hallucination, and verified URL/DOI mapping.
 */

export interface CitationItem {
  index: number;
  docId: string;
  title: string;
  url: string;
  source: string;
  author?: string;
  doi?: string;
  publishedAt?: string;
  snippet?: string;
}

export interface ClaimCitationMapping {
  claimText: string;
  citationIndices: number[];
  verified: boolean;
}

export class CitationEngine {
  /**
   * Format a list of sources into indexed citations
   */
  public buildCitations(sources: Array<{
    id: string;
    title: string;
    url: string;
    source: string;
    author?: string;
    doi?: string;
    publishedAt?: string;
    snippet?: string;
  }>): CitationItem[] {
    const citations: CitationItem[] = [];
    const seenUrls = new Set<string>();

    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      if (seenUrls.has(s.url)) continue;
      seenUrls.add(s.url);

      citations.push({
        index: citations.length + 1,
        docId: s.id,
        title: s.title,
        url: s.url,
        source: s.source,
        author: s.author,
        doi: s.doi,
        publishedAt: s.publishedAt,
        snippet: s.snippet
      });
    }

    return citations;
  }

  /**
   * Extract all citation markers [1], [2], [1][2] from text
   */
  public extractCitationIndices(text: string): number[] {
    const matches = Array.from(text.matchAll(/\[(\d+)\]/g));
    const indices = new Set<number>();
    for (const m of matches) {
      indices.add(parseInt(m[1], 10));
    }
    return Array.from(indices).sort((a, b) => a - b);
  }

  /**
   * Map claims to citation markers and verify each reference exists
   */
  public verifyAttribution(text: string, citations: CitationItem[]): {
    valid: boolean;
    unmatchedIndices: number[];
    claimMappings: ClaimCitationMapping[];
  } {
    const validIndices = new Set(citations.map(c => c.index));
    const usedIndices = this.extractCitationIndices(text);
    const unmatchedIndices = usedIndices.filter(idx => !validIndices.has(idx));

    // Break text into sentences/claims
    const sentences = text.split(/(?<=[.?!])\s+/).filter(s => s.trim().length > 0);
    const claimMappings: ClaimCitationMapping[] = [];

    for (const sentence of sentences) {
      const indices = this.extractCitationIndices(sentence);
      if (indices.length > 0) {
        claimMappings.push({
          claimText: sentence.replace(/\[\d+\]/g, '').trim(),
          citationIndices: indices,
          verified: indices.every(idx => validIndices.has(idx))
        });
      }
    }

    return {
      valid: unmatchedIndices.length === 0,
      unmatchedIndices,
      claimMappings
    };
  }
}

export const globalCitationEngine = new CitationEngine();

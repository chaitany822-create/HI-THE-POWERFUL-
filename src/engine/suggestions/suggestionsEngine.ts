/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Real-Time Search Suggestions, Live Autocomplete, Trending Topics & Query Refinement
 *
 * Browser-safe and server-safe (zero Node.js built-ins).
 */

import { InvertedIndex, globalIndex } from '../indexer/invertedIndex';
import { levenshteinDistance } from '../nlp/tokenizer';
import { CONCEPT_CLUSTERS } from '../semantic/embeddings';

export type SuggestionKind = 'completion' | 'trending' | 'refinement' | 'correction';

export interface SuggestionItem {
  text: string;
  kind: SuggestionKind;
  source: string;
}

export interface SuggestionResult {
  query: string;
  completions: string[];
  suggestionItems: SuggestionItem[];
  trendingSearches: string[];
  spellingCorrection?: string;
  expandedTerms: string[];
  relatedSearches: string[];
}

export interface AsyncSuggestionOptions {
  allowLiveFetch?: boolean;
  mode?: 'all' | 'trending';
  limit?: number;
  signal?: AbortSignal;
}

interface LiveCacheEntry {
  titles: string[];
  expiresAt: number;
}

const LIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

export class SuggestionsEngine {
  private index: InvertedIndex;
  private liveCache = new Map<string, LiveCacheEntry>();
  private queryFrequency = new Map<string, { display: string; count: number; lastSeenAt: number }>();

  private popularQueries: string[] = [
    'What is quantum computing?',
    'Latest developments in quantum computing',
    'How does photosynthesis work?',
    'Compare two scientific explanations of photosynthesis',
    'Find academic research about renewable energy',
    'What discoveries connect physics and biology?',
    'India constitution fundamental rights overview',
    'James Webb Space Telescope infrared discoveries',
    'Artificial intelligence neural transformer architecture',
    'Explain the causes of the French Revolution',
    'Quantum error correction surface codes',
    'CRISPR gene editing clinical trials',
    'ISRO lunar south pole Chandrayaan mission',
    'Indian monsoon climate patterns and El Nino',
    'Typography, symmetry, and fractal geometry in nature'
  ];

  private trendingDefaults: string[] = [
    'Quantum error correction breakthroughs',
    'James Webb Space Telescope deep field',
    'ISRO Chandrayaan lunar south pole',
    'Artificial intelligence reasoning architectures',
    'Perovskite tandem solar cell efficiency',
    'India renewable energy grid expansion'
  ];

  constructor(index: InvertedIndex = globalIndex) {
    this.index = index;
  }

  /**
   * Record executed search queries so live trending suggestions reflect real usage
   */
  public recordQuery(query: string): void {
    const clean = (query || '').trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || clean.length > 120) return;

    const key = clean.toLowerCase();
    const existing = this.queryFrequency.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastSeenAt = Date.now();
      existing.display = clean;
    } else {
      if (this.queryFrequency.size >= 250) {
        let oldestKey: string | null = null;
        let oldestTs = Infinity;
        for (const [k, v] of this.queryFrequency.entries()) {
          if (v.lastSeenAt < oldestTs) {
            oldestTs = v.lastSeenAt;
            oldestKey = k;
          }
        }
        if (oldestKey) this.queryFrequency.delete(oldestKey);
      }
      this.queryFrequency.set(key, {
        display: clean,
        count: 1,
        lastSeenAt: Date.now()
      });
    }
  }

  /**
   * Retrieve top trending topics combining recorded user queries + curated topics
   */
  public getTrendingQueries(limit: number = 6): string[] {
    const seen = new Set<string>();
    const results: string[] = [];

    const rankedRecorded = Array.from(this.queryFrequency.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.lastSeenAt - a.lastSeenAt;
    });

    for (const item of rankedRecorded) {
      const k = item.display.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        results.push(item.display);
        if (results.length >= limit) return results;
      }
    }

    for (const fallback of this.trendingDefaults) {
      const k = fallback.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        results.push(fallback);
        if (results.length >= limit) return results;
      }
    }

    return results;
  }

  /**
   * Get instant local query completions and prefix matches
   */
  public getCompletions(prefix: string, limit: number = 6): string[] {
    const norm = prefix.toLowerCase().trim();
    if (!norm) return [];

    const seen = new Set<string>();
    const matches: string[] = [];
    const addMatch = (candidate: string) => {
      const clean = candidate.trim();
      const k = clean.toLowerCase();
      if (!clean || seen.has(k) || k === norm) return;
      seen.add(k);
      matches.push(clean);
    };

    // 1. User-recorded recent/popular queries matching substring/prefix
    const recordedMatches = Array.from(this.queryFrequency.values())
      .filter((entry) => entry.display.toLowerCase().includes(norm))
      .sort((a, b) => b.count - a.count || b.lastSeenAt - a.lastSeenAt);
    for (const item of recordedMatches) {
      addMatch(item.display);
      if (matches.length >= limit) return matches;
    }

    // 2. Curated popular & trending queries prioritizing prefix hits first
    const prefixHits = this.popularQueries.filter((q) => q.toLowerCase().startsWith(norm));
    const substringHits = this.popularQueries.filter(
      (q) => !q.toLowerCase().startsWith(norm) && q.toLowerCase().includes(norm)
    );
    for (const q of [...prefixHits, ...substringHits, ...this.trendingDefaults.filter((t) => t.toLowerCase().includes(norm))]) {
      addMatch(q);
      if (matches.length >= limit) return matches;
    }

    // 3. Index vocabulary terms & contextual refinements
    const termMatches = this.index.getTermsByPrefix(norm, limit);
    for (const t of termMatches) {
      addMatch(t);
      if (matches.length >= limit) return matches;
    }

    if (matches.length < limit && norm.length >= 2) {
      for (const rel of this.getRelatedSearches(prefix)) {
        addMatch(rel);
        if (matches.length >= limit) break;
      }
    }

    return matches;
  }

  /**
   * Levenshtein spelling correction
   */
  public getSpellingCorrection(query: string): string | undefined {
    const words = query.toLowerCase().trim().split(/\s+/).filter((w) => w.length > 3);
    if (words.length === 0) return undefined;

    const vocabulary = this.index.getTermsByPrefix('', 500);
    const correctedWords: string[] = [];
    let hasCorrection = false;

    const coreLexicon = [
      'tyrannosaurus', 'quantum', 'computing', 'photosynthesis', 'renewable',
      'energy', 'physics', 'biology', 'population', 'telescope', 'intelligence',
      'revolution', 'demographics', 'infrared', 'superposition', 'chloroplast',
      'constitution', 'mathematics', 'neuroscience', 'astrophysics', 'biochemistry',
      'cryptography', 'chandrayaan', 'perovskite', 'algorithms', 'photovoltaic'
    ];
    const candidates = Array.from(new Set(coreLexicon.concat(vocabulary)));

    for (const word of words) {
      if (candidates.includes(word)) {
        correctedWords.push(word);
        continue;
      }

      let bestCandidate = word;
      let minDistance = 3;

      for (const cand of candidates) {
        if (Math.abs(cand.length - word.length) <= 2) {
          const dist = levenshteinDistance(word, cand);
          if (dist > 0 && dist < minDistance && dist <= 2) {
            minDistance = dist;
            bestCandidate = cand;
            hasCorrection = true;
          }
        }
      }
      correctedWords.push(bestCandidate);
    }

    if (hasCorrection) {
      return correctedWords.join(' ');
    }
    return undefined;
  }

  /**
   * Generate contextual related search terms and query refinements
   */
  public getRelatedSearches(query: string): string[] {
    const clean = query.trim();
    const lower = clean.toLowerCase();
    if (!lower) return [];

    const related: string[] = [];

    if (lower.includes('tyrannosaurus') || lower.includes('t-rex') || lower.includes('dinosaur')) {
      related.push('Tyrannosaurus rex bite force and anatomy');
      related.push('Cretaceous–Paleogene extinction event theropods');
      related.push('Comparison between T. rex and Spinosaurus');
    } else if (lower.includes('quantum')) {
      related.push('Quantum computing vs classical supercomputers');
      related.push('Qubit implementations: superconducting vs trapped ion');
      related.push('Quantum error correction fault-tolerant thresholds');
    } else if (lower.includes('photosynthesis')) {
      related.push('Light-dependent reactions vs Calvin-Benson cycle');
      related.push('C3 vs C4 vs CAM photosynthetic efficiency');
      related.push('Quantum coherence in photosynthetic complexes');
    } else if (lower.includes('renewable') || lower.includes('solar') || lower.includes('energy')) {
      related.push('Grid-scale battery energy storage systems');
      related.push('Perovskite silicon tandem solar cell efficiency');
      related.push('India renewable energy capacity trajectory');
    } else if (lower.includes('india')) {
      related.push('Constitution of India key amendments and articles');
      related.push('ISRO space exploration milestones and missions');
      related.push('Indian states geography, rivers, and heritage');
    } else if (lower.includes('telescope') || lower.includes('webb') || lower.includes('jwst')) {
      related.push('James Webb Space Telescope deep field galaxies');
      related.push('Lagrange point L2 infrared astronomy orbit');
      related.push('Comparison between JWST and Hubble Space Telescope');
    } else if (lower.includes('revolution') || lower.includes('history')) {
      related.push(`${clean} primary historical sources and timeline`);
      related.push(`${clean} key causes and long-term impact`);
    } else {
      for (const [key, cluster] of Object.entries(CONCEPT_CLUSTERS)) {
        if (lower.includes(key)) {
          cluster.slice(0, 3).forEach((c) => related.push(`${clean} ${c}`));
        }
      }
      if (related.length === 0 && clean.length >= 3) {
        related.push(`${clean} overview and key principles`);
        related.push(`${clean} recent research and discoveries`);
        related.push(`${clean} real-world applications`);
      }
    }

    return Array.from(new Set(related))
      .filter((r) => r.toLowerCase() !== lower)
      .slice(0, 5);
  }

  /**
   * Synchronous local suggestion bundle
   */
  public getSuggestions(query: string, limit: number = 6): SuggestionResult {
    const clean = (query || '').trim().slice(0, 140);
    const trendingSearches = this.getTrendingQueries(limit);
    if (!clean) {
      return {
        query: '',
        completions: trendingSearches,
        suggestionItems: trendingSearches.map((text) => ({
          text,
          kind: 'trending',
          source: 'HI Trending'
        })),
        trendingSearches,
        expandedTerms: [],
        relatedSearches: []
      };
    }

    const completions = this.getCompletions(clean, limit);
    const spellingCorrection = this.getSpellingCorrection(clean);
    const relatedSearches = this.getRelatedSearches(clean);
    const suggestionItems: SuggestionItem[] = [];
    const seen = new Set<string>();

    if (spellingCorrection && spellingCorrection.toLowerCase() !== clean.toLowerCase()) {
      seen.add(spellingCorrection.toLowerCase());
      suggestionItems.push({
        text: spellingCorrection,
        kind: 'correction',
        source: 'Spelling Check'
      });
    }
    for (const c of completions) {
      const k = c.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        suggestionItems.push({
          text: c,
          kind: 'completion',
          source: 'HI Index'
        });
      }
    }
    for (const r of relatedSearches) {
      const k = r.toLowerCase();
      if (!seen.has(k) && suggestionItems.length < limit + 3) {
        seen.add(k);
        suggestionItems.push({
          text: r,
          kind: 'refinement',
          source: 'Query Refinement'
        });
      }
    }

    return {
      query: clean,
      completions,
      suggestionItems,
      trendingSearches,
      spellingCorrection,
      expandedTerms: relatedSearches.slice(0, 3),
      relatedSearches
    };
  }

  /**
   * Fetch live autocomplete suggestions from Wikipedia OpenSearch (with TTL cache + fast timeout)
   */
  private async fetchLiveOpenSearchSuggestions(
    query: string,
    limit: number,
    externalSignal?: AbortSignal
  ): Promise<string[]> {
    const cacheKey = `${query.toLowerCase()}::${limit}`;
    const cached = this.liveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.titles;
    }

    if (typeof fetch !== 'function' || query.length < 2) {
      return [];
    }

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), 1400);
    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        return [];
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const url = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
        query
      )}&limit=${Math.min(8, Math.max(3, limit))}&namespace=0&format=json`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'HI-SearchEngine/3.0'
        },
        signal: timeoutController.signal
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as unknown;
      if (!Array.isArray(payload) || !Array.isArray(payload[1])) return [];

      const titles = (payload[1] as unknown[])
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, limit);

      if (this.liveCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = this.liveCache.keys().next().value;
        if (firstKey) this.liveCache.delete(firstKey);
      }
      this.liveCache.set(cacheKey, {
        titles,
        expiresAt: Date.now() + LIVE_CACHE_TTL_MS
      });
      return titles;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  /**
   * Real-time asynchronous suggestions merging local corpus, trending terms, and live OpenSearch titles
   */
  public async getSuggestionsAsync(
    query: string,
    opts: AsyncSuggestionOptions = {}
  ): Promise<SuggestionResult> {
    const limit = Math.min(10, Math.max(3, opts.limit || 6));
    const clean = (query || '').trim().slice(0, 140);
    const localResult = this.getSuggestions(clean, limit);

    if (opts.mode === 'trending' || !clean) {
      return localResult;
    }

    if (!opts.allowLiveFetch || clean.length < 2) {
      return localResult;
    }

    const liveTitles = await this.fetchLiveOpenSearchSuggestions(clean, limit, opts.signal);
    if (liveTitles.length === 0) {
      return localResult;
    }

    const mergedCompletions: string[] = [];
    const seen = new Set<string>();
    const items: SuggestionItem[] = [];

    if (localResult.spellingCorrection && localResult.spellingCorrection.toLowerCase() !== clean.toLowerCase()) {
      const k = localResult.spellingCorrection.toLowerCase();
      seen.add(k);
      items.push({
        text: localResult.spellingCorrection,
        kind: 'correction',
        source: 'Spelling Check'
      });
    }

    // Prioritize exact-prefix local completions, then live titles, then remaining local completions
    const prefixLocal = localResult.completions.filter((c) => c.toLowerCase().startsWith(clean.toLowerCase()));
    const otherLocal = localResult.completions.filter((c) => !c.toLowerCase().startsWith(clean.toLowerCase()));

    for (const c of prefixLocal) {
      const k = c.toLowerCase();
      if (!seen.has(k) && mergedCompletions.length < limit) {
        seen.add(k);
        mergedCompletions.push(c);
        items.push({ text: c, kind: 'completion', source: 'HI Index' });
      }
    }

    for (const t of liveTitles) {
      const k = t.toLowerCase();
      if (!seen.has(k) && k !== clean.toLowerCase() && mergedCompletions.length < limit) {
        seen.add(k);
        mergedCompletions.push(t);
        items.push({ text: t, kind: 'completion', source: 'Live Suggestions' });
      }
    }

    for (const c of otherLocal) {
      const k = c.toLowerCase();
      if (!seen.has(k) && mergedCompletions.length < limit) {
        seen.add(k);
        mergedCompletions.push(c);
        items.push({ text: c, kind: 'completion', source: 'HI Index' });
      }
    }

    for (const r of localResult.relatedSearches) {
      const k = r.toLowerCase();
      if (!seen.has(k) && items.length < limit + 3) {
        seen.add(k);
        items.push({ text: r, kind: 'refinement', source: 'Query Refinement' });
      }
    }

    return {
      query: clean,
      completions: mergedCompletions,
      suggestionItems: items,
      trendingSearches: localResult.trendingSearches,
      spellingCorrection: localResult.spellingCorrection,
      expandedTerms: localResult.expandedTerms,
      relatedSearches: localResult.relatedSearches
    };
  }
}

export const globalSuggestions = new SuggestionsEngine();

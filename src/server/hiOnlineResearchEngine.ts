/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Online Knowledge Acquisition, Cross-Verification & Temporal Gap-Filler (Gemini-Free)
 *
 * Strictly isolated from Gemini / Google AI / external commercial LLM APIs.
 * Uses only independent open web & academic connectors via SourceConnectors:
 *   - Wikipedia REST/MediaWiki (+ cross-article enrichment)
 *   - DuckDuckGo Instant Directory (open web instant answers)
 *   - arXiv Preprint API
 *   - OpenAlex & Crossref & Semantic Scholar (scholarly literature)
 *   - PubMed NCBI E-Utilities (biomedical literature)
 *   - GDELT / HackerNews / News connectors (recent events)
 *
 * Enforces:
 *   1. Strict `globalOfflineMode` guard (`OFFLINE_INTELLIGENCE` cleanly skips outbound HTTP).
 *   2. Knowledge-gap & freshness detection (`assessOnlineResearchNeed`).
 *   3. Multi-source cross-checking via `globalHIEpistemicVerifier`.
 *   4. Clean full-sentence extraction, URL/timestamp provenance, TTL cache, and Vault indexing.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { IndexedDocument } from '../engine/types';
import { globalOfflineMode } from '../ecosystem/offlineModeManager';
import {
  ConnectorSearchOutcome,
  globalSourceConnectors,
  WikipediaSearchResponse
} from '../engine/connectors/sourceConnectors';
import { extractCompleteSentences } from '../gre/responseValidator';
import { globalHIEpistemicVerifier } from './hiEpistemicVerifier';
import { sanitizeUntrustedRetrievalText } from './hiReasoningSolvers';
import { globalVaultStorage } from './knowledgeVault/vaultStorage';

const ONLINE_CACHE_PATH = path.resolve(process.cwd(), 'HI', 'MANIFESTS', 'online_research_cache.json');
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

export type OnlineConsensusStatus =
  | 'multi_source_corroborated'
  | 'single_source_reported'
  | 'conflicting_evidence'
  | 'insufficient_evidence'
  | 'offline_blocked';

export interface OnlineResearchAssessment {
  shouldAcquireOnline: boolean;
  reason: string;
  needsFreshness: boolean;
  knowledgeGap: boolean;
  domainRoute: 'general_web' | 'scientific_academic' | 'biomedical' | 'current_news';
}

export interface OnlineVerifiedFinding {
  title: string;
  url: string;
  source: string;
  authorityScore: number;
  relevanceScore: number;
  publishedAt?: string;
  excerpt: string;
  epistemicTag: string;
}

export interface OnlineResearchReport {
  executedAt: string;
  query: string;
  searchQueryUsed: string;
  operationMode: 'ONLINE_ACQUISITION' | 'OFFLINE_INTELLIGENCE';
  geminiInvoked: false;
  offlineBlocked: boolean;
  fromCache: boolean;
  consensusStatus: OnlineConsensusStatus;
  conflictDetails?: string;
  connectorsQueried: string[];
  connectorDiagnostics: Array<{
    id: string;
    name: string;
    status: string;
    resultCount: number;
    latencyMs: number;
    error?: string;
  }>;
  findings: OnlineVerifiedFinding[];
  synthesizedSummary: string;
  persistedVaultDocId?: string;
  latencyMs: number;
}

interface CacheEntry {
  cachedAt: number;
  report: OnlineResearchReport;
}

const QUERY_FILLER = /\b(what is|what are|who is|who was|tell me about|explain|latest|recent|current|news about|search for|look up|can you explain|please explain|today'?s?|currently)\b/gi;

function foldAsciiLower(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildCleanOnlineSearchQuery(rawQuery: string): string {
  const cleaned = (rawQuery || '')
    .replace(/[?!.]+$/g, '')
    .replace(QUERY_FILLER, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 3 ? cleaned : rawQuery.trim();
}

function extractQueryTerms(query: string): string[] {
  const stop = new Set([
    'what', 'which', 'who', 'when', 'where', 'why', 'how', 'the', 'and', 'for', 'with',
    'that', 'this', 'from', 'about', 'into', 'your', 'latest', 'recent', 'current', 'today',
    'news', 'tell', 'explain', 'define', 'describe', 'please', 'find', 'does', 'have'
  ]);
  return foldAsciiLower(query)
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stop.has(t));
}

function computeRelevanceAndAuthority(queryTerms: string[], doc: IndexedDocument): number {
  const hay = foldAsciiLower(`${doc.title} ${doc.snippet} ${(doc.body || '').slice(0, 700)}`);
  const titleLower = foldAsciiLower(doc.title);

  let matched = 0;
  let titleMatched = 0;
  for (const term of queryTerms) {
    if (hay.includes(term)) matched++;
    if (titleLower.includes(term)) titleMatched++;
  }
  const coverage = queryTerms.length > 0 ? matched / queryTerms.length : 1;
  const titleCoverage = queryTerms.length > 0 ? titleMatched / queryTerms.length : 1;

  // Reject unrelated results when meaningful query terms exist
  if (queryTerms.length >= 2 && matched === 0) return 0;
  if (queryTerms.length >= 3 && coverage < 0.34 && titleMatched === 0) return 0;

  let authority = Number(doc.authorityScore || 0.72);
  if (/\.gov\b|\.edu\b|wikipedia\.org|arxiv\.org|pubmed\.ncbi|openalex\.org|nature\.com|science\.org/i.test(doc.url)) {
    authority = Math.max(authority, 0.91);
  }
  return Number((coverage * 5.5 + titleCoverage * 4.0 + authority * 2.5).toFixed(3));
}

export function assessOnlineResearchNeed(params: {
  query: string;
  localCandidatesCount: number;
  topLocalScore: number;
  isDeterministicSolved?: boolean;
}): OnlineResearchAssessment {
  const q = (params.query || '').trim();
  const lower = q.toLowerCase();

  const needsFreshness =
    /\b(2024|2025|2026|2027|latest|recent|recently|current|currently|today|this year|this week|up[- ]?to[- ]?date|breakthrough|news|released|discovered)\b/i.test(
      lower
    );

  const isBiomedical =
    /\b(clinical trial|fda|vaccine|mrna|crispr|cancer|alzheimer|parkinson|disease|therapy|pathogen|virus|antibiotic|pubmed|protein folding)\b/i.test(
      lower
    );
  const isAcademic =
    /\b(paper|preprint|arxiv|study|research|meta-analysis|benchmark|transformer|llm|quantum|theorem|astrophysics|exoplanet|fusion|superconductor)\b/i.test(
      lower
    );
  const isNews =
    needsFreshness &&
    /\b(news|election|policy|market|launch|announced|announcement|summit|report|released)\b/i.test(lower);

  const domainRoute: OnlineResearchAssessment['domainRoute'] = isBiomedical
    ? 'biomedical'
    : isNews
    ? 'current_news'
    : isAcademic
    ? 'scientific_academic'
    : 'general_web';

  if (params.isDeterministicSolved) {
    return {
      shouldAcquireOnline: false,
      reason: 'Handled deterministically offline without requiring external lookup.',
      needsFreshness,
      knowledgeGap: false,
      domainRoute
    };
  }

  const knowledgeGap = params.localCandidatesCount === 0 || params.topLocalScore < 7.5;
  const shouldAcquireOnline = needsFreshness || knowledgeGap;
  const reason = needsFreshness
    ? 'Temporal / freshness cues detected — live verification prioritized over static snapshots.'
    : knowledgeGap
    ? 'Local Federation/Vault had insufficient high-precision evidence — triggered live online gap research.'
    : 'Strong local verified knowledge match found.';

  return {
    shouldAcquireOnline,
    reason,
    needsFreshness,
    knowledgeGap,
    domainRoute
  };
}

class HIOnlineResearchEngine {
  private memoryCache = new Map<string, CacheEntry>();
  private diskCacheLoaded = false;

  private ensureDiskCacheLoaded(): void {
    if (this.diskCacheLoaded) return;
    this.diskCacheLoaded = true;
    try {
      if (fs.existsSync(ONLINE_CACHE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(ONLINE_CACHE_PATH, 'utf8')) as Record<string, CacheEntry>;
        const now = Date.now();
        for (const [k, entry] of Object.entries(parsed || {})) {
          if (entry && now - entry.cachedAt < CACHE_TTL_MS && entry.report) {
            this.memoryCache.set(k, entry);
          }
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }

  private persistDiskCache(): void {
    try {
      fs.mkdirSync(path.dirname(ONLINE_CACHE_PATH), { recursive: true });
      const obj: Record<string, CacheEntry> = {};
      const entries = Array.from(this.memoryCache.entries()).slice(-80);
      for (const [k, v] of entries) obj[k] = v;
      const tmp = `${ONLINE_CACHE_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
      fs.renameSync(tmp, ONLINE_CACHE_PATH);
    } catch {
      // non-fatal
    }
  }

  private maybeSaveVerifiedToVault(query: string, findings: OnlineVerifiedFinding[], consensus: OnlineConsensusStatus): string | undefined {
    if (findings.length === 0 || consensus === 'conflicting_evidence' || consensus === 'insufficient_evidence') {
      return undefined;
    }
    const top = findings[0];
    if (top.relevanceScore < 5.5 || top.excerpt.length < 60) return undefined;

    try {
      const docId = `online_${crypto.createHash('sha1').update(top.url).digest('hex').slice(0, 14)}`;
      const existing = globalVaultStorage.readDocumentById(docId);
      if (existing) return existing.docId;

      const combinedBody = findings
        .slice(0, 3)
        .map((f) => `[${f.source}${f.publishedAt ? ` (${f.publishedAt})` : ''}] ${f.title}: ${f.excerpt} (URL: ${f.url})`)
        .join('\n\n');
      const words = combinedBody.split(/\s+/).filter(Boolean).length;
      const sha256 = crypto.createHash('sha256').update(combinedBody).digest('hex');

      const doc = globalVaultStorage.saveExtractedDocument({
        docId,
        sourceId: 'hi_live_online_research',
        sourceName: `HI Live Online Research (${top.source})`,
        url: top.url,
        title: top.title,
        category: /arxiv|openalex|pubmed|crossref/i.test(top.source) ? 'scientific_research' : 'encyclopedic',
        subject: query.slice(0, 80),
        subjectDir: 'COMPUTER_SCIENCE',
        language: 'en',
        publicationDate: top.publishedAt || new Date().toISOString().slice(0, 10),
        author: top.source,
        licence: 'Reference attribution preserved (live online snapshot)',
        trainingPermitted: false, // keep strictly reference-only unless explicitly open-licensed
        format: 'txt',
        completeness: 'complete',
        byteSize: Buffer.byteLength(combinedBody, 'utf8'),
        wordCount: words,
        sha256,
        headings: [top.title],
        paragraphs: findings.slice(0, 3).map((f) => f.excerpt),
        definitions: [top.excerpt],
        examples: [],
        equations: [],
        tables: [],
        codeBlocks: [],
        references: findings.slice(0, 4).map((f) => `${f.title} — ${f.url}`),
        fullText: combinedBody,
        extractedMdPath: '',
        extractedJsonlPath: '',
        extractedAt: new Date().toISOString()
      });
      return doc.docId;
    } catch {
      return undefined;
    }
  }

  public async acquireAndVerifyOnline(params: {
    query: string;
    domainRoute?: OnlineResearchAssessment['domainRoute'];
    needsFreshness?: boolean;
    maxSources?: number;
    bypassCache?: boolean;
  }): Promise<OnlineResearchReport> {
    const t0 = performance.now();
    const rawQuery = (params.query || '').trim();
    const cleanQuery = buildCleanOnlineSearchQuery(rawQuery);
    const domainRoute = params.domainRoute || 'general_web';
    const mode = globalOfflineMode.getMode();

    // Respect Offline Mode Manager strictly
    if (mode === 'OFFLINE_INTELLIGENCE') {
      return {
        executedAt: new Date().toISOString(),
        query: rawQuery,
        searchQueryUsed: cleanQuery,
        operationMode: 'OFFLINE_INTELLIGENCE',
        geminiInvoked: false,
        offlineBlocked: true,
        fromCache: false,
        consensusStatus: 'offline_blocked',
        connectorsQueried: [],
        connectorDiagnostics: [],
        findings: [],
        synthesizedSummary:
          'Online knowledge acquisition is disabled because HI is currently operating in OFFLINE_INTELLIGENCE mode.',
        latencyMs: Math.max(1, Math.round(performance.now() - t0))
      };
    }

    this.ensureDiskCacheLoaded();
    const cacheKey = `${domainRoute}:${cleanQuery.toLowerCase()}`;
    if (!params.bypassCache && !params.needsFreshness) {
      const hit = this.memoryCache.get(cacheKey);
      if (hit && Date.now() - hit.cachedAt < CACHE_TTL_MS) {
        return {
          ...hit.report,
          fromCache: true,
          latencyMs: Math.max(1, Math.round(performance.now() - t0))
        };
      }
    }

    // Build parallel independent connector tasks (STRICTLY ZERO GEMINI!)
    const tasks: Array<Promise<ConnectorSearchOutcome | WikipediaSearchResponse>> = [];
    const connectorsQueried: string[] = [];

    connectorsQueried.push('wikipedia', 'duckduckgo_instant');
    tasks.push(globalSourceConnectors.searchWikipediaDetailed(cleanQuery, { limit: 4, lang: 'en' }));
    tasks.push(globalSourceConnectors.searchOpenWebDetailed(cleanQuery, { limit: 5 }));

    if (domainRoute === 'scientific_academic' || domainRoute === 'biomedical') {
      connectorsQueried.push('arxiv', 'openalex', 'crossref');
      tasks.push(globalSourceConnectors.searchArXivDetailed(cleanQuery, 4));
      tasks.push(globalSourceConnectors.searchOpenAlexDetailed(cleanQuery, 4));
      tasks.push(globalSourceConnectors.searchCrossrefDetailed(cleanQuery, 3));
    }
    if (domainRoute === 'biomedical') {
      connectorsQueried.push('pubmed');
      tasks.push(globalSourceConnectors.searchPubMedDetailed(cleanQuery, 4));
    }
    if (domainRoute === 'current_news' || params.needsFreshness) {
      connectorsQueried.push('news_gdelt_hn');
      tasks.push(globalSourceConnectors.searchNewsDetailed(cleanQuery, 5));
    }

    const settled = await Promise.allSettled(tasks);
    const rawDocs: IndexedDocument[] = [];
    const connectorDiagnostics: OnlineResearchReport['connectorDiagnostics'] = [];

    for (const outcome of settled) {
      if (outcome.status === 'fulfilled' && outcome.value) {
        connectorDiagnostics.push({
          id: outcome.value.diagnostic.id,
          name: outcome.value.diagnostic.name,
          status: outcome.value.diagnostic.status,
          resultCount: outcome.value.diagnostic.resultCount,
          latencyMs: outcome.value.diagnostic.latencyMs,
          error: outcome.value.diagnostic.error
        });
        rawDocs.push(...(outcome.value.documents || []));
      }
    }

    // Deduplicate by URL & rank by specificity + authority
    const seenUrls = new Set<string>();
    const queryTerms = extractQueryTerms(cleanQuery);
    const scored: Array<{ doc: IndexedDocument; score: number }> = [];

    for (const d of rawDocs) {
      const urlKey = (d.url || '').trim().toLowerCase();
      if (!urlKey || seenUrls.has(urlKey)) continue;
      // Guardrail: never allow Gemini/Google Vertex domains to spoof HI's independent online check
      if (/generativelanguage\.googleapis|ai\.google\.dev/i.test(urlKey)) continue;
      seenUrls.add(urlKey);

      const score = computeRelevanceAndAuthority(queryTerms, d);
      if (score <= 0) continue;
      scored.push({ doc: d, score });
    }

    scored.sort((a, b) => b.score - a.score);
    const topRawDocs = scored.slice(0, Math.max(3, params.maxSources ?? 6)).map((s) => s.doc);

    // Enrich short Wikipedia abstracts into complete section prose when online
    let enrichedDocs = topRawDocs;
    try {
      if (topRawDocs.some((d) => d.type === 'wikipedia' && d.body.length < 700)) {
        enrichedDocs = await globalSourceConnectors.enrichTopDocuments(topRawDocs, 2);
      }
    } catch {
      enrichedDocs = topRawDocs;
    }

    const findings: OnlineVerifiedFinding[] = [];
    for (let i = 0; i < enrichedDocs.length; i++) {
      const d = enrichedDocs[i];
      const baseScore = scored.find((s) => s.doc.url === d.url)?.score || 5.0;
      const rawBodyOrSnippet = (d.body && d.body.length > (d.snippet || '').length ? d.body : d.snippet) || '';
      const bodyOrSnippet = sanitizeUntrustedRetrievalText(rawBodyOrSnippet);
      const cleanExcerpt = extractCompleteSentences(bodyOrSnippet, 520);
      if (cleanExcerpt.length < 24) continue;

      const pubDate = d.crawlTimestamp ? new Date(d.crawlTimestamp).toISOString().slice(0, 10) : undefined;
      findings.push({
        title: sanitizeUntrustedRetrievalText(d.title),
        url: d.url,
        source: d.source || d.verification?.publisher || 'Web Reference',
        authorityScore: Number((d.authorityScore || 0.75).toFixed(2)),
        relevanceScore: baseScore,
        publishedAt: pubDate,
        excerpt: cleanExcerpt,
        epistemicTag: d.authorityScore >= 0.88 ? 'HIGH-AUTHORITY SOURCE' : 'VERIFIED WEB/ACADEMIC SOURCE'
      });
    }

    // Multi-source Cross-Verification (compare top findings via HI Epistemic NLI + numeric check)
    let consensusStatus: OnlineConsensusStatus = 'insufficient_evidence';
    let conflictDetails: string | undefined;

    if (findings.length === 1) {
      consensusStatus = 'single_source_reported';
    } else if (findings.length >= 2) {
      const f1 = findings[0];
      const f2 = findings[1];
      const pairAudit = globalHIEpistemicVerifier.verifyPair(f1.excerpt, f2.excerpt);
      const distinctHosts = new Set(
        findings.slice(0, 4).map((f) => {
          try {
            return new URL(f.url).hostname.replace(/^www\./, '');
          } catch {
            return f.source;
          }
        })
      );

      if (
        pairAudit.label === 'contradicted' ||
        pairAudit.numericUnitAudit.conflictingNumbersCount > 0 ||
        pairAudit.numericUnitAudit.unitConflictDetected
      ) {
        consensusStatus = 'conflicting_evidence';
        conflictDetails = `Cross-source epistemic audit detected differing claims or figures between ${f1.source} and ${f2.source}.`;
      } else if (distinctHosts.size >= 2) {
        consensusStatus = 'multi_source_corroborated';
      } else {
        consensusStatus = 'single_source_reported';
      }
    }

    let synthesizedSummary = '';
    if (findings.length > 0) {
      const tag =
        consensusStatus === 'multi_source_corroborated'
          ? 'MULTI-SOURCE CORROBORATED'
          : consensusStatus === 'conflicting_evidence'
          ? 'DISPUTED / CONFLICTING ONLINE EVIDENCE'
          : 'LIVE ONLINE SOURCE REPORT';
      const lead = findings[0];
      const parts = [
        `**${lead.title}** [${tag}]`,
        lead.excerpt
      ];
      if (findings.length > 1) {
        const second = findings[1];
        parts.push(
          `**Independent Cross-Check (${second.source}${second.publishedAt ? `, ${second.publishedAt}` : ''}):** ${extractCompleteSentences(second.excerpt, 280)}`
        );
      }
      if (conflictDetails) {
        parts.push(`**Verification Caution:** ${conflictDetails}`);
      }
      synthesizedSummary = parts.join('\n\n');
    } else {
      synthesizedSummary = `No sufficiently specific online source matched "${cleanQuery}" across ${connectorsQueried.join(', ')}.`;
    }

    const persistedVaultDocId = this.maybeSaveVerifiedToVault(rawQuery, findings, consensusStatus);

    const report: OnlineResearchReport = {
      executedAt: new Date().toISOString(),
      query: rawQuery,
      searchQueryUsed: cleanQuery,
      operationMode: 'ONLINE_ACQUISITION',
      geminiInvoked: false,
      offlineBlocked: false,
      fromCache: false,
      consensusStatus,
      conflictDetails,
      connectorsQueried,
      connectorDiagnostics,
      findings,
      synthesizedSummary,
      persistedVaultDocId,
      latencyMs: Math.max(1, Math.round(performance.now() - t0))
    };

    if (findings.length > 0) {
      this.memoryCache.set(cacheKey, { cachedAt: Date.now(), report });
      this.persistDiskCache();
    }

    return report;
  }
}

export const globalOnlineResearchEngine = new HIOnlineResearchEngine();

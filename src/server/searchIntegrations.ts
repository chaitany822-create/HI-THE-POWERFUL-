/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Search Engine — Modular Web Search Providers
 *
 * STRICT ARCHITECTURAL BOUNDARY:
 *  - Used ONLY by HI Search Engine. NEVER required by HI Generative AI.
 *  - Modular `WebSearchProvider` interface lets multiple legitimate web search APIs
 *    plug in cleanly:
 *      1) GoogleCustomSearchProvider (official Google Programmable Search JSON API)
 *      2) DuckDuckGoInstantProvider (keyless DuckDuckGo Instant Answer JSON API fallback
 *         when Google Custom Search is unconfigured or restricted)
 *  - Never scrapes HTML result pages and never exposes server API keys to the frontend.
 */

import { DocumentType, IndexedDocument, SearchProviderDiagnostic } from '../engine/types';
import { globalSourceConnectors } from '../engine/connectors/sourceConnectors';
import { safeFetchJson } from '../utils/safeFetchJson';
import { globalOfflineMode } from '../ecosystem/offlineModeManager';

export interface WebSearchProviderOptions {
  type?: DocumentType | 'all';
  start?: number;
  num?: number;
  domain?: string;
  dateRestrict?: string;
  lang?: string;
  enableGoogleSearch?: boolean;
}

export interface WebSearchProviderResult {
  providerId: string;
  providerName: string;
  attempted: boolean;
  configured: boolean;
  used: boolean;
  documents: IndexedDocument[];
  totalResultsEstimate?: number;
  nextPageStart?: number | null;
  httpStatus?: number;
  latencyMs: number;
  error?: string;
  model?: string;
  summaryText?: string;
  diagnostic: SearchProviderDiagnostic;
}

export interface WebSearchProvider {
  readonly id: string;
  readonly name: string;
  isConfigured(): boolean;
  search(query: string, options?: WebSearchProviderOptions): Promise<WebSearchProviderResult>;
}

export interface SearchIntegrationsConfigStatus {
  googleSearch: {
    configured: boolean;
    hasApiKey: boolean;
    hasSearchEngineId: boolean;
    missingCredentials: string[];
    endpoint: string;
    note: string;
  };
  independentSearchSources: string[];
  registeredWebProviders: { id: string; name: string; configured: boolean }[];
}

function getGoogleCredentials(): { apiKey: string; engineId: string } {
  const apiKey =
    process.env.GOOGLE_SEARCH_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    process.env.CUSTOM_SEARCH_API_KEY?.trim() ||
    process.env.GOOGLE_CSE_API_KEY?.trim() ||
    '';
  const engineId =
    process.env.GOOGLE_SEARCH_ENGINE_ID?.trim() ||
    process.env.GOOGLE_SEARCH_CX?.trim() ||
    process.env.GOOGLE_CSE_ID?.trim() ||
    process.env.GOOGLE_CX?.trim() ||
    '';
  return { apiKey, engineId };
}

export class GoogleCustomSearchProvider implements WebSearchProvider {
  public readonly id = 'google_custom_search';
  public readonly name = 'Google Programmable Search (Custom Search JSON API)';
  public readonly endpoint = 'https://www.googleapis.com/customsearch/v1';

  private disabledUntil = 0;
  private disabledReason: string | null = null;
  private disabledStatus: number | undefined = undefined;
  private disabledFingerprint = '';

  private getCredentialFingerprint(apiKey: string, engineId: string): string {
    return `${apiKey.slice(-6)}:${engineId}`;
  }

  private getActiveCooldown(apiKey: string, engineId: string): { active: boolean; reason?: string; status?: number } {
    const fp = this.getCredentialFingerprint(apiKey, engineId);
    if (this.disabledFingerprint !== fp) {
      this.disabledUntil = 0;
      this.disabledReason = null;
      this.disabledStatus = undefined;
      this.disabledFingerprint = fp;
      return { active: false };
    }
    if (Date.now() < this.disabledUntil) {
      return {
        active: true,
        reason: this.disabledReason || undefined,
        status: this.disabledStatus
      };
    }
    return { active: false };
  }

  public getEntitlementNote(): string | null {
    const { apiKey, engineId } = getGoogleCredentials();
    if (!apiKey || !engineId) return null;
    const cooldown = this.getActiveCooldown(apiKey, engineId);
    return cooldown.active ? cooldown.reason || null : null;
  }

  public isConfigured(): boolean {
    const { apiKey, engineId } = getGoogleCredentials();
    if (!apiKey || !engineId) return false;
    return !this.getActiveCooldown(apiKey, engineId).active;
  }

  public async search(
    query: string,
    options: WebSearchProviderOptions = {}
  ): Promise<WebSearchProviderResult> {
    globalOfflineMode.assertOnlineAllowed('google_custom_search', query);
    const t0 = performance.now();
    const { apiKey, engineId } = getGoogleCredentials();
    const hasCredentials = Boolean(apiKey && engineId);

    if (options.enableGoogleSearch === false) {
      return {
        providerId: this.id,
        providerName: this.name,
        attempted: false,
        configured: this.isConfigured(),
        used: false,
        documents: [],
        latencyMs: 0,
        diagnostic: {
          id: this.id,
          name: 'Google Custom Search JSON API',
          category: 'google',
          configured: this.isConfigured(),
          status: 'skipped',
          resultCount: 0,
          latencyMs: 0
        }
      };
    }

    if (!hasCredentials) {
      const missing: string[] = [];
      if (!apiKey) missing.push('GOOGLE_SEARCH_API_KEY');
      if (!engineId) missing.push('GOOGLE_SEARCH_ENGINE_ID');
      const errMsg = `Missing server environment variable(s): ${missing.join(', ')}`;
      return {
        providerId: this.id,
        providerName: this.name,
        attempted: false,
        configured: false,
        used: false,
        documents: [],
        latencyMs: 0,
        error: errMsg,
        diagnostic: {
          id: this.id,
          name: 'Google Custom Search JSON API',
          category: 'google',
          configured: false,
          status: 'unconfigured',
          resultCount: 0,
          latencyMs: 0
        }
      };
    }

    const cooldown = this.getActiveCooldown(apiKey, engineId);
    if (cooldown.active) {
      return {
        providerId: this.id,
        providerName: this.name,
        attempted: false,
        configured: false,
        used: false,
        documents: [],
        httpStatus: cooldown.status,
        latencyMs: 0,
        error: cooldown.reason,
        diagnostic: {
          id: this.id,
          name: 'Google Custom Search JSON API',
          category: 'google',
          configured: false,
          status: 'skipped',
          resultCount: 0,
          latencyMs: 0,
          httpStatus: cooldown.status
        }
      };
    }

    const num = Math.min(10, Math.max(1, options.num || 8));
    const start = Math.min(91, Math.max(1, options.start || 1));
    const params = new URLSearchParams({
      key: apiKey,
      cx: engineId,
      q: query.trim(),
      num: String(num),
      start: String(start),
      safe: 'active'
    });

    if (options.lang && /^[a-z]{2}(-[a-zA-Z]{2})?$/.test(options.lang.trim())) {
      params.set('hl', options.lang.trim());
    }
    if (options.domain?.trim()) {
      params.set('siteSearch', options.domain.trim());
      params.set('siteSearchFilter', 'i');
    }
    if (options.type === 'image') {
      params.set('searchType', 'image');
    } else if (options.type === 'news') {
      params.set('dateRestrict', options.dateRestrict || 'm1');
      params.set('sort', 'date');
    } else if (options.dateRestrict) {
      params.set('dateRestrict', options.dateRestrict);
    }

    const res = await safeFetchJson<any>(
      `${this.endpoint}?${params.toString()}`,
      { headers: { Accept: 'application/json' } },
      6500,
      {
        retries: 0,
        providerName: 'GoogleCustomSearch',
        silentStatuses: [400, 401, 403, 429]
      }
    );
    const latencyMs = Math.round(performance.now() - t0);

    if (!res.ok) {
      let cleanErr = res.error || `Google Custom Search failed (HTTP ${res.status})`;
      const isEntitlementError =
        res.status === 401 ||
        res.status === 403 ||
        /does not have the access|not been used|disabled|forbidden|permission_denied|api key not valid/i.test(cleanErr);

      if (res.status === 400) {
        cleanErr = `Google Custom Search invalid request parameters or cx (${res.error || 'HTTP 400'}).`;
      } else if (isEntitlementError) {
        cleanErr = `Google Custom Search JSON API is unavailable for this project (${res.error || `HTTP ${res.status}`}); falling back to open web retrieval.`;
        this.disabledFingerprint = this.getCredentialFingerprint(apiKey, engineId);
        this.disabledStatus = res.status;
        this.disabledReason = cleanErr;
        this.disabledUntil = Date.now() + 60 * 60 * 1000;
        return {
          providerId: this.id,
          providerName: this.name,
          attempted: true,
          configured: false,
          used: false,
          documents: [],
          httpStatus: res.status,
          latencyMs,
          error: cleanErr,
          diagnostic: {
            id: this.id,
            name: 'Google Custom Search JSON API',
            category: 'google',
            configured: false,
            status: 'skipped',
            resultCount: 0,
            latencyMs,
            httpStatus: res.status
          }
        };
      } else if (res.status === 429) {
        cleanErr = `Google Custom Search daily quota or rate limit exceeded (HTTP 429); falling back to open web retrieval.`;
        this.disabledFingerprint = this.getCredentialFingerprint(apiKey, engineId);
        this.disabledStatus = 429;
        this.disabledReason = cleanErr;
        this.disabledUntil = Date.now() + 15 * 60 * 1000;
        return {
          providerId: this.id,
          providerName: this.name,
          attempted: true,
          configured: true,
          used: false,
          documents: [],
          httpStatus: 429,
          latencyMs,
          error: cleanErr,
          diagnostic: {
            id: this.id,
            name: 'Google Custom Search JSON API',
            category: 'google',
            configured: true,
            status: 'skipped',
            resultCount: 0,
            latencyMs,
            httpStatus: 429
          }
        };
      }

      console.warn(`[GoogleCustomSearch] Request degraded (${res.status}): ${cleanErr}`);
      return {
        providerId: this.id,
        providerName: this.name,
        attempted: true,
        configured: true,
        used: false,
        documents: [],
        httpStatus: res.status,
        latencyMs,
        error: cleanErr,
        diagnostic: {
          id: this.id,
          name: 'Google Custom Search JSON API',
          category: 'google',
          configured: true,
          status: 'error',
          resultCount: 0,
          latencyMs,
          httpStatus: res.status,
          error: cleanErr
        }
      };
    }

    const items: any[] = res.data?.items || [];
    const totalResultsEstimate = Number(res.data?.searchInformation?.totalResults || items.length);
    const nextPageStart = res.data?.queries?.nextPage?.[0]?.startIndex
      ? Number(res.data.queries.nextPage[0].startIndex)
      : null;

    const docs: IndexedDocument[] = items
      .filter((item) => Boolean(item?.link || item?.image?.contextLink))
      .map((item, idx) => {
        const isImage = options.type === 'image' || Boolean(item.image);
        const docType: DocumentType = isImage
          ? 'image'
          : options.type === 'news'
          ? 'news'
          : 'google';
        const title = String(item.title || 'Web Search Result').trim();
        const url = String(item.link || item.image?.contextLink || '').trim();
        const snippet = String(item.snippet || title).replace(/\s+/g, ' ').trim();
        const meta = item.pagemap?.metatags?.[0] || {};
        const metaDesc = String(meta['og:description'] || meta['twitter:description'] || meta['description'] || '')
          .replace(/\s+/g, ' ')
          .trim();
        const richBody = metaDesc && metaDesc.length > snippet.length
          ? `${title}. ${metaDesc} ${snippet}`
          : `${title}. ${snippet}`;
        const displayDomain = String(item.displayLink || 'Web');

        return {
          id: `google_${start}_${idx}_${Math.abs(url.length * 31).toString(16)}`,
          url,
          title,
          snippet: metaDesc && metaDesc.length > snippet.length ? metaDesc.slice(0, 280) : snippet,
          body: richBody,
          type: docType,
          source: displayDomain,
          publishedAt: meta['article:published_time'] || new Date().toISOString(),
          crawlTimestamp: Date.now(),
          imageUrl: isImage ? String(item.link || item.image?.thumbnailLink || '') : item.pagemap?.cse_thumbnail?.[0]?.src,
          imageDimensions: item.image
            ? { width: Number(item.image.width) || 800, height: Number(item.image.height) || 600 }
            : undefined,
          imageAlt: isImage ? title : undefined,
          authorityScore: 0.94,
          contentQualityScore: 0.91,
          spamScore: 0.0,
          entities: [displayDomain],
          keywords: title.toLowerCase().split(/\s+/).slice(0, 10),
          contentHash: `google_${url}`,
          verification: {
            publisher: displayDomain,
            canonicalUrl: url,
            epistemicType: docType === 'news' ? 'news_report' : isImage ? 'media_asset' : 'web_page',
            sourceCategory: 'google',
            factVsOpinionNote: 'Retrieved via official Google Programmable Search JSON API.'
          }
        };
      });

    return {
      providerId: this.id,
      providerName: this.name,
      attempted: true,
      configured: true,
      used: docs.length > 0,
      documents: docs,
      totalResultsEstimate,
      nextPageStart,
      httpStatus: res.status,
      latencyMs,
      diagnostic: {
        id: this.id,
        name: 'Google Custom Search JSON API',
        category: 'google',
        configured: true,
        status: docs.length > 0 ? 'ok' : 'empty',
        resultCount: docs.length,
        latencyMs,
        httpStatus: res.status
      }
    };
  }
}

/**
 * Modular Alternative Open Web Knowledge Provider (Keyless DuckDuckGo Instant Answer JSON API)
 * Delegates to SourceConnectors.searchOpenWebDetailed to avoid duplicate logic.
 */
export class DuckDuckGoInstantProvider implements WebSearchProvider {
  public readonly id = 'duckduckgo_instant';
  public readonly name = 'Open Web Knowledge (DuckDuckGo Instant API)';
  public readonly endpoint = 'https://api.duckduckgo.com/';

  public isConfigured(): boolean {
    return true;
  }

  public async search(query: string, options: WebSearchProviderOptions = {}): Promise<WebSearchProviderResult> {
    const out = await globalSourceConnectors.searchOpenWebDetailed(query, {
      limit: options.num || 6,
      domain: options.domain
    });
    return {
      providerId: this.id,
      providerName: this.name,
      attempted: true,
      configured: true,
      used: out.documents.length > 0,
      documents: out.documents,
      httpStatus: out.diagnostic.httpStatus,
      latencyMs: out.diagnostic.latencyMs,
      error: out.diagnostic.error,
      diagnostic: out.diagnostic
    };
  }
}

export const googleCustomSearchProvider = new GoogleCustomSearchProvider();
export const duckDuckGoInstantProvider = new DuckDuckGoInstantProvider();

const webSearchRegistry: Map<string, WebSearchProvider> = new Map<string, WebSearchProvider>([
  [googleCustomSearchProvider.id, googleCustomSearchProvider],
  [duckDuckGoInstantProvider.id, duckDuckGoInstantProvider]
]);

export function registerWebSearchProvider(provider: WebSearchProvider): void {
  webSearchRegistry.set(provider.id, provider);
}

export function getRegisteredWebSearchProviders(): WebSearchProvider[] {
  return Array.from(webSearchRegistry.values());
}

export function getSearchIntegrationsStatus(): SearchIntegrationsConfigStatus {
  const { apiKey, engineId } = getGoogleCredentials();
  const missing: string[] = [];
  if (!apiKey) missing.push('GOOGLE_SEARCH_API_KEY');
  if (!engineId) missing.push('GOOGLE_SEARCH_ENGINE_ID');
  const entitlementNote = googleCustomSearchProvider.getEntitlementNote();
  const googleReady = googleCustomSearchProvider.isConfigured();

  return {
    googleSearch: {
      configured: googleReady,
      hasApiKey: Boolean(apiKey),
      hasSearchEngineId: Boolean(engineId),
      missingCredentials: missing,
      endpoint: googleCustomSearchProvider.endpoint,
      note: entitlementNote
        ? entitlementNote
        : googleReady
        ? 'Google Custom Search JSON API credentials detected on server.'
        : 'Google Custom Search JSON API credentials are not configured on the server.'
    },
    independentSearchSources: [
      'Google Programmable Search JSON API (Official Web Search)',
      'Wikipedia MediaWiki Action API (Multi-language + Full Articles)',
      'Open Web Instant Directory (Keyless)',
      'OpenAlex Scholarly Works Index',
      'Crossref Peer-Reviewed Academic Search',
      'Semantic Scholar Academic Graph',
      'arXiv Scientific Preprints',
      'PubMed (NCBI NIH Biomedical Literature)',
      'GDELT Project 2.0 & HackerNews Real-Time News',
      'Wikimedia Commons Visual & Video Archive + Internet Archive Video'
    ],
    registeredWebProviders: getRegisteredWebSearchProviders().map((p) => ({
      id: p.id,
      name: p.name,
      configured: p.isConfigured()
    }))
  };
}

export async function executeGoogleCustomSearch(
  query: string,
  options: WebSearchProviderOptions = {}
): Promise<WebSearchProviderResult> {
  return googleCustomSearchProvider.search(query, options);
}

export async function executeAlternativeWebSearch(
  query: string,
  options: WebSearchProviderOptions = {}
): Promise<WebSearchProviderResult> {
  return duckDuckGoInstantProvider.search(query, options);
}

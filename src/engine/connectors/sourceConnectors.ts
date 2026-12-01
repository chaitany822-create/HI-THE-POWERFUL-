/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Real-World External Source Connectors
 * Wikipedia (MediaWiki Action API), Wikimedia Commons, Crossref, OpenAlex, arXiv & News
 * All HTTP JSON calls use safeFetchJson to inspect status & Content-Type before parsing.
 */

import { IndexedDocument, SearchProviderDiagnostic } from '../types';
import { safeFetchJson } from '../../utils/safeFetchJson';
import { isNonEvidenceCategoryOrIndexPage } from '../../gre/responseValidator';
import { globalOfflineMode } from '../../ecosystem/offlineModeManager';

export interface WikipediaSearchResponse {
  documents: IndexedDocument[];
  lang: string;
  totalHits: number;
  offset: number;
  nextOffset: number | null;
  diagnostic: SearchProviderDiagnostic;
}

export interface WikipediaFullArticle {
  pageId: number;
  title: string;
  lang: string;
  url: string;
  attribution: string;
  lastEdited?: string;
  summary: string;
  fullText: string;
  sections: { heading: string; content: string }[];
  thumbnailUrl?: string;
  relatedArticles: string[];
  externalReferences: string[];
  categories: string[];
}

export interface ConnectorSearchOutcome {
  documents: IndexedDocument[];
  diagnostic: SearchProviderDiagnostic;
}

function sanitizeWikiLang(lang?: string): string {
  const clean = (lang || 'en').toLowerCase().trim();
  return /^[a-z]{2,3}(-[a-z]{2,4})?$/.test(clean) ? clean : 'en';
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function reconstructOpenAlexAbstract(invertedIndex?: Record<string, number[]> | null): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words: string[] = [];
  for (const [token, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && pos >= 0 && pos < 1200) {
        words[pos] = token;
      }
    }
  }
  return words.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export class SourceConnectors {
  private cache: Map<string, { data: any; expiry: number }> = new Map();
  private cacheTTLMs: number = 1000 * 60 * 20;
  private openAlexCooldownUntil = 0;
  private openAlexLastRequestAt = 0;
  private openAlexInFlight: Map<string, Promise<ConnectorSearchOutcome>> = new Map();
  private semanticScholarCooldownUntil = 0;

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as T;
  }

  private setCached(key: string, data: any): void {
    this.cache.set(key, { data, expiry: Date.now() + this.cacheTTLMs });
  }

  /**
   * Resolve an ASCII/English query to the exact native article title on `${targetLang}.wikipedia.org`
   * using MediaWiki interlanguage links (`prop=langlinks`) with search fallback.
   */
  public async resolveCrossLingualWikiTitle(query: string, targetLang: string): Promise<string | null> {
    const cleanQ = (query || '').trim();
    const lang = sanitizeWikiLang(targetLang);
    if (!cleanQ || lang === 'en') return null;

    // Only attempt English-to-target interwiki resolution when query looks Latin/ASCII
    if (!/^[\x20-\x7E\u00C0-\u024F]+$/.test(cleanQ)) {
      return null;
    }

    const cacheKey = `wiki_langlink_${lang}_${cleanQ.toLowerCase()}`;
    const cached = this.getCached<string | null>(cacheKey);
    if (cached !== null) return cached;

    try {
      // 1. Direct normalized/redirected title lookup on en.wikipedia.org
      const directUrl =
        `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cleanQ)}` +
        `&redirects=1&prop=langlinks&lllang=${encodeURIComponent(lang)}&lllimit=1&format=json&origin=*`;
      const directRes = await safeFetchJson<any>(
        directUrl,
        { headers: { Accept: 'application/json', 'User-Agent': 'HI-Universal-Search-Engine/3.0' } },
        5000
      );

      if (directRes.ok && directRes.data?.query?.pages) {
        for (const page of Object.values(directRes.data.query.pages) as any[]) {
          const linkTitle = page?.langlinks?.[0]?.['*'];
          if (typeof linkTitle === 'string' && linkTitle.trim()) {
            this.setCached(cacheKey, linkTitle.trim());
            return linkTitle.trim();
          }
        }
      }

      // 2. Fallback: search top en.wikipedia.org article then resolve its langlink
      const enSearchUrl =
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}` +
        `&srlimit=2&format=json&origin=*`;
      const enSearchRes = await safeFetchJson<any>(
        enSearchUrl,
        { headers: { Accept: 'application/json', 'User-Agent': 'HI-Universal-Search-Engine/3.0' } },
        5000
      );
      const topPageId = enSearchRes.data?.query?.search?.[0]?.pageid;
      if (topPageId) {
        const llUrl =
          `https://en.wikipedia.org/w/api.php?action=query&pageids=${encodeURIComponent(String(topPageId))}` +
          `&prop=langlinks&lllang=${encodeURIComponent(lang)}&lllimit=1&format=json&origin=*`;
        const llRes = await safeFetchJson<any>(
          llUrl,
          { headers: { Accept: 'application/json', 'User-Agent': 'HI-Universal-Search-Engine/3.0' } },
          5000
        );
        const pageObj = llRes.data?.query?.pages?.[String(topPageId)];
        const linkTitle = pageObj?.langlinks?.[0]?.['*'];
        if (typeof linkTitle === 'string' && linkTitle.trim()) {
          this.setCached(cacheKey, linkTitle.trim());
          return linkTitle.trim();
        }
      }
    } catch {}

    return null;
  }

  /**
   * Full MediaWiki Action API Search (summaries, thumbnails, pagination, language support, attribution)
   */
  public async searchWikipediaDetailed(
    query: string,
    options: { limit?: number; offset?: number; lang?: string; translatedHint?: string } = {}
  ): Promise<WikipediaSearchResponse> {
    globalOfflineMode.assertOnlineAllowed('wikipedia_search', query);
    const limit = Math.min(20, Math.max(1, options.limit || 8));
    const offset = Math.max(0, options.offset || 0);
    const lang = sanitizeWikiLang(options.lang);
    const cacheKey = `wiki_v3_${lang}_${query}_${options.translatedHint || ''}_${limit}_${offset}`;
    const cached = this.getCached<WikipediaSearchResponse>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    let effectiveQuery = query;
    if (lang !== 'en' && offset === 0) {
      const resolvedNative =
        (options.translatedHint && options.translatedHint.trim()) ||
        (await this.resolveCrossLingualWikiTitle(query, lang));
      if (resolvedNative) {
        effectiveQuery = resolvedNative;
      }
    }

    const baseApi = `https://${lang}.wikipedia.org/w/api.php`;
    const searchUrl =
      `${baseApi}?action=query&list=search` +
      `&srsearch=${encodeURIComponent(effectiveQuery)}` +
      `&srlimit=${limit}&sroffset=${offset}` +
      `&srprop=snippet|titlesnippet|timestamp|size|wordcount` +
      `&utf8=1&format=json&origin=*`;

    const res = await safeFetchJson<any>(
      searchUrl,
      { headers: { Accept: 'application/json', 'User-Agent': 'HI-Universal-Search-Engine/3.0' } },
      8500,
      { retries: 2, retryDelayMs: 300, providerName: 'WikipediaSearch' }
    );

    if (!res.ok) {
      return {
        documents: [],
        lang,
        totalHits: 0,
        offset,
        nextOffset: null,
        diagnostic: {
          id: 'wikipedia',
          name: `Wikipedia (${lang}.wikipedia.org)`,
          category: 'wikipedia',
          configured: true,
          status: 'error',
          resultCount: 0,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: res.status,
          error: res.error || 'Wikipedia API request failed'
        }
      };
    }

    const searchItems: any[] = res.data?.query?.search || [];
    const totalHits = Number(res.data?.query?.searchinfo?.totalhits || 0);
    const nextOffset =
      typeof res.data?.continue?.sroffset === 'number' ? Number(res.data.continue.sroffset) : null;

    if (searchItems.length === 0) {
      return {
        documents: [],
        lang,
        totalHits,
        offset,
        nextOffset: null,
        diagnostic: {
          id: 'wikipedia',
          name: `Wikipedia (${lang}.wikipedia.org)`,
          category: 'wikipedia',
          configured: true,
          status: 'empty',
          resultCount: 0,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: res.status
        }
      };
    }

    // Batch-fetch lead summaries + multi-paragraph plain-text extracts, thumbnails, and canonical URLs
    const pageIds = searchItems.map((it) => it.pageid).filter(Boolean).join('|');
    let detailsById: Record<string, any> = {};
    if (pageIds) {
      const detailUrl =
        `${baseApi}?action=query&pageids=${encodeURIComponent(pageIds)}` +
        `&prop=extracts|pageimages|info&exintro=1&explaintext=1&exlimit=max&exchars=2400` +
        `&piprop=thumbnail&pithumbsize=480&inprop=url&format=json&origin=*`;
      const detailRes = await safeFetchJson<any>(
        detailUrl,
        { headers: { Accept: 'application/json', 'User-Agent': 'HI-Universal-Search-Engine/3.0' } },
        7500,
        { retries: 2, retryDelayMs: 300, providerName: 'WikipediaExtracts' }
      );
      if (detailRes.ok && detailRes.data?.query?.pages) {
        detailsById = detailRes.data.query.pages;
      }
    }

    const docs: IndexedDocument[] = [];
    for (const item of searchItems) {
      const pid = String(item.pageid);
      const detail = detailsById[pid] || {};
      const pageTitle = String(item.title || 'Wikipedia Article');
      const fallbackUrl = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`;
      const canonicalUrl = String(detail.fullurl || fallbackUrl);
      const rawSnippet = decodeHtmlEntities(String(item.snippet || '').replace(/<[^>]+>/g, '')).trim();
      const extractedText = typeof detail.extract === 'string' && detail.extract.trim()
        ? detail.extract.replace(/==+\s*[^=\n]+?\s*==+/g, ' ').replace(/\s+/g, ' ').trim()
        : '';
      if (isNonEvidenceCategoryOrIndexPage(pageTitle, canonicalUrl, extractedText || rawSnippet)) {
        continue;
      }
      const snippet = extractedText
        ? extractedText.slice(0, 320) + (extractedText.length > 320 ? '...' : '')
        : (rawSnippet ? `${rawSnippet}...` : pageTitle);
      const thumb = detail.thumbnail?.source ? String(detail.thumbnail.source) : undefined;
      const wordCount = typeof item.wordcount === 'number' ? item.wordcount : undefined;
      const publisher = `Wikipedia (${lang}.wikipedia.org)`;

      docs.push({
        id: `wiki_${lang}_${pid}`,
        url: canonicalUrl,
        title: pageTitle,
        snippet,
        body: extractedText || `${pageTitle}. ${rawSnippet}.`,
        type: 'wikipedia',
        source: publisher,
        publishedAt: item.timestamp,
        crawlTimestamp: Date.now(),
        imageUrl: thumb,
        imageAlt: thumb ? pageTitle : undefined,
        authorityScore: 0.95,
        contentQualityScore: 0.93,
        spamScore: 0.0,
        entities: [pageTitle],
        keywords: pageTitle.toLowerCase().split(/\s+/),
        contentHash: `wiki_${lang}_${pid}`,
        wikipediaMeta: {
          pageId: Number(item.pageid),
          lang,
          wordCount
        },
        verification: {
          publisher,
          canonicalUrl,
          publishedAt: item.timestamp,
          epistemicType: 'factual_reference',
          sourceCategory: 'wikipedia',
          factVsOpinionNote: 'Collaborative encyclopedic summary verified by cited Wikipedia references.'
        }
      });
    }

    const outcome: WikipediaSearchResponse = {
      documents: docs,
      lang,
      totalHits,
      offset,
      nextOffset,
      diagnostic: {
        id: 'wikipedia',
        name: `Wikipedia (${lang}.wikipedia.org)`,
        category: 'wikipedia',
        configured: true,
        status: docs.length > 0 ? 'ok' : 'empty',
        resultCount: docs.length,
        latencyMs: Math.round(performance.now() - t0),
        httpStatus: res.status
      }
    };

    this.setCached(cacheKey, outcome);
    return outcome;
  }

  public async searchWikipedia(query: string, limit: number = 8, lang: string = 'en'): Promise<IndexedDocument[]> {
    const res = await this.searchWikipediaDetailed(query, { limit, lang });
    return res.documents;
  }

  /**
   * Retrieve Full Wikipedia Article: complete content, sections, summary, thumbnail,
   * related article discovery, external references/citations, and attribution.
   */
  public async getWikipediaArticle(
    params: { title?: string; pageId?: number; lang?: string }
  ): Promise<{ ok: boolean; article?: WikipediaFullArticle; error?: string; status: number }> {
    globalOfflineMode.assertOnlineAllowed('wikipedia_article', params.title || String(params.pageId || ''));
    const lang = sanitizeWikiLang(params.lang);
    const baseApi = `https://${lang}.wikipedia.org/w/api.php`;
    const targetParam = params.pageId
      ? `pageids=${encodeURIComponent(String(params.pageId))}`
      : `titles=${encodeURIComponent((params.title || '').trim())}`;

    if (!params.pageId && !(params.title || '').trim()) {
      return { ok: false, status: 400, error: 'Either title or pageId is required.' };
    }

    const url =
      `${baseApi}?action=query&${targetParam}&redirects=1` +
      `&prop=extracts|pageimages|info|extlinks|links|categories|revisions` +
      `&explaintext=1&inprop=url&piprop=thumbnail|original&pithumbsize=720` +
      `&plnamespace=0&pllimit=16&ellimit=18&cllimit=12&rvprop=timestamp` +
      `&format=json&origin=*`;

    const res = await safeFetchJson<any>(
      url,
      { headers: { Accept: 'application/json', 'User-Agent': 'HI-Universal-Search-Engine/3.0' } },
      9500,
      { retries: 2, retryDelayMs: 350, providerName: 'WikipediaArticle' }
    );
    if (!res.ok) {
      return { ok: false, status: res.status || 502, error: res.error || 'Failed to fetch Wikipedia article.' };
    }

    const pages = res.data?.query?.pages || {};
    const firstKey = Object.keys(pages)[0];
    const page = firstKey ? pages[firstKey] : null;
    if (!page || page.missing !== undefined || Number(firstKey) < 0) {
      return { ok: false, status: 404, error: 'Wikipedia article not found.' };
    }

    const fullText = String(page.extract || '').trim();
    const rawSections = fullText.split(/\n==+\s*([^=\n]+?)\s*==+\n/g);
    const leadSummary = (rawSections[0] || '').trim().slice(0, 1400);
    const sections: { heading: string; content: string }[] = [];

    for (let i = 1; i + 1 < rawSections.length; i += 2) {
      const heading = rawSections[i].trim();
      const content = rawSections[i + 1].trim();
      if (heading && content && !/^(references|external links|further reading|see also)$/i.test(heading)) {
        sections.push({ heading, content: content.slice(0, 2500) });
      }
      if (sections.length >= 10) break;
    }

    const relatedArticles: string[] = (page.links || [])
      .map((l: any) => String(l.title || '').trim())
      .filter(Boolean)
      .slice(0, 14);

    const externalReferences: string[] = (page.extlinks || [])
      .map((e: any) => String(e['*'] || e.url || '').trim())
      .filter((u: string) => u.startsWith('http'))
      .slice(0, 15);

    const categories: string[] = (page.categories || [])
      .map((c: any) => String(c.title || '').replace(/^Category:/i, '').trim())
      .filter(Boolean)
      .slice(0, 10);

    const article: WikipediaFullArticle = {
      pageId: Number(page.pageid),
      title: String(page.title || params.title || 'Wikipedia Article'),
      lang,
      url: String(page.fullurl || `https://${lang}.wikipedia.org/?curid=${page.pageid}`),
      attribution: `Wikipedia (${lang}.wikipedia.org) — CC BY-SA 4.0`,
      lastEdited: page.revisions?.[0]?.timestamp,
      summary: leadSummary || fullText.slice(0, 800),
      fullText: fullText.slice(0, 20000),
      sections,
      thumbnailUrl: page.thumbnail?.source || page.original?.source,
      relatedArticles,
      externalReferences,
      categories
    };

    return { ok: true, status: 200, article };
  }

  /**
   * Multi-Source Visual Search (Wikimedia Commons + Openverse + NASA Image Library)
   */
  public async searchImagesDetailed(query: string, limit: number = 15): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('image_connectors_search', query);
    const cacheKey = `images_multi_v3_${query}_${limit}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    const cleanedQ = query
      .replace(/^(show me images of|find pictures of|pictures of|images of|photos of|what does|look like)\s+/i, '')
      .replace(/\s+(look like|images|pictures|photos)$/i, '')
      .trim() || query.trim();

    const perProvider = Math.max(6, Math.ceil(limit / 2));

    const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanedQ)}&gsrnamespace=6&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=800&format=json&origin=*&gsrlimit=${perProvider}`;
    const openverseUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanedQ)}&page_size=${perProvider}`;
    const nasaUrl = `https://images-api.nasa.gov/search?q=${encodeURIComponent(cleanedQ)}&media_type=image&page_size=${Math.min(8, perProvider)}`;

    const [wikiRes, ovRes, nasaRes] = await Promise.all([
      safeFetchJson<any>(wikiUrl, { headers: { Accept: 'application/json' } }, 8000),
      safeFetchJson<any>(openverseUrl, { headers: { Accept: 'application/json' } }, 8500),
      safeFetchJson<any>(nasaUrl, { headers: { Accept: 'application/json' } }, 7500)
    ]);

    const docs: IndexedDocument[] = [];
    const seenKeys = new Set<string>();
    const addDoc = (doc: IndexedDocument) => {
      const rawUrl = (doc.imageUrl || doc.url || '').toLowerCase();
      const thumbMatch = rawUrl.match(/\/thumb\/[^/]+\/[^/]+\/([^/]+)\//);
      const key = (thumbMatch ? thumbMatch[1] : rawUrl.split('?')[0]).trim();
      if (!key || seenKeys.has(key)) return;
      seenKeys.add(key);
      docs.push(doc);
    };

    if (wikiRes.ok) {
      const pages = wikiRes.data?.query?.pages || {};
      for (const pageId of Object.keys(pages)) {
        const page = pages[pageId];
        const info = page.imageinfo?.[0];
        if (!info) continue;
        const cleanTitle = String(page.title || '')
          .replace(/^File:/i, '')
          .replace(/\.[a-zA-Z0-9]+$/, '')
          .replace(/_/g, ' ');
        const imgUrl = info.thumburl || info.url;
        if (!imgUrl || /\.(pdf|ogg|ogv|webm|djvu|tif|tiff)$/i.test(imgUrl)) continue;
        const width = info.thumbwidth || info.width || 800;
        const height = info.thumbheight || info.height || 600;
        const license = info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons CC';
        const artist = info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '').trim() || 'Wikimedia Contributor';
        const canonicalUrl = String(info.descriptionurl || imgUrl);

        addDoc({
          id: `img_wm_${pageId}`,
          url: canonicalUrl,
          title: cleanTitle,
          snippet: `Wikimedia Commons (${license}) · Creator: ${artist}.`,
          body: cleanTitle,
          type: 'image',
          source: 'Wikimedia Commons',
          imageUrl: imgUrl,
          imageDimensions: { width, height },
          imageAlt: cleanTitle,
          author: `${artist} (${license})`,
          crawlTimestamp: Date.now(),
          authorityScore: 0.90,
          contentQualityScore: 0.91,
          spamScore: 0.0,
          entities: [cleanTitle],
          keywords: cleanTitle.toLowerCase().split(/\s+/),
          contentHash: `img_wm_${pageId}`,
          verification: {
            publisher: 'Wikimedia Commons',
            canonicalUrl,
            epistemicType: 'media_asset',
            sourceCategory: 'image',
            factVsOpinionNote: `Licensed visual media (${license}).`
          }
        });
      }
    }

    if (ovRes.ok) {
      const results = Array.isArray(ovRes.data?.results) ? ovRes.data.results : [];
      for (const item of results) {
        const imgUrl = item.thumbnail || item.url;
        if (!imgUrl) continue;
        const title = String(item.title || cleanedQ).trim();
        const license = [item.license, item.license_version].filter(Boolean).join(' ').toUpperCase() || 'Open License';
        const creator = item.creator || 'Openverse Contributor';
        const canonicalUrl = String(item.foreign_landing_url || item.url || imgUrl);
        addDoc({
          id: `img_ov_${item.id}`,
          url: canonicalUrl,
          title,
          snippet: `Openverse (${item.source || 'Commons'}) · License: ${license} · Creator: ${creator}.`,
          body: title,
          type: 'image',
          source: `Openverse · ${item.source || 'Archive'}`,
          imageUrl: String(imgUrl),
          imageDimensions: {
            width: Number(item.width) || 800,
            height: Number(item.height) || 600
          },
          imageAlt: title,
          author: `${creator} (${license})`,
          crawlTimestamp: Date.now(),
          authorityScore: 0.87,
          contentQualityScore: 0.89,
          spamScore: 0.0,
          entities: [title],
          keywords: title.toLowerCase().split(/\s+/),
          contentHash: `img_ov_${item.id}`,
          verification: {
            publisher: `Openverse (${item.source || 'Open Media'})`,
            canonicalUrl,
            epistemicType: 'media_asset',
            sourceCategory: 'image',
            factVsOpinionNote: `Creative Commons media (${license}).`
          }
        });
      }
    }

    if (nasaRes.ok) {
      const items = nasaRes.data?.collection?.items || [];
      for (const item of items) {
        const meta = item.data?.[0];
        const preview = (item.links || []).find((l: any) => l.rel === 'preview' || l.render === 'image');
        if (!meta || !preview?.href) continue;
        const nasaId = String(meta.nasa_id || Math.random());
        const canonicalUrl = `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`;
        const title = String(meta.title || cleanedQ);
        addDoc({
          id: `img_nasa_${nasaId}`,
          url: canonicalUrl,
          title,
          snippet: String(meta.description || 'NASA Image Library public domain media asset.').slice(0, 220),
          body: title,
          type: 'image',
          source: 'NASA Image Library',
          imageUrl: String(preview.href),
          imageDimensions: { width: 800, height: 600 },
          imageAlt: title,
          author: `${meta.photographer || meta.center || 'NASA'} (Public Domain)`,
          crawlTimestamp: Date.now(),
          authorityScore: 0.94,
          contentQualityScore: 0.94,
          spamScore: 0.0,
          entities: [title],
          keywords: title.toLowerCase().split(/\s+/),
          contentHash: `img_nasa_${nasaId}`,
          verification: {
            publisher: 'NASA Image Library',
            canonicalUrl,
            epistemicType: 'media_asset',
            sourceCategory: 'image',
            factVsOpinionNote: 'NASA public domain imagery.'
          }
        });
      }
    }

    const anyOk = wikiRes.ok || ovRes.ok || nasaRes.ok;
    const outcome: ConnectorSearchOutcome = {
      documents: docs.slice(0, limit),
      diagnostic: {
        id: 'wikimedia_images',
        name: 'HI Multi-Source Visuals (Wikimedia · Openverse · NASA)',
        category: 'image',
        configured: true,
        status: !anyOk ? 'error' : docs.length > 0 ? 'ok' : 'empty',
        resultCount: Math.min(docs.length, limit),
        latencyMs: Math.round(performance.now() - t0),
        httpStatus: wikiRes.ok ? wikiRes.status : ovRes.ok ? ovRes.status : nasaRes.status,
        error: !anyOk ? (wikiRes.error || ovRes.error || nasaRes.error) : undefined
      }
    };
    this.setCached(cacheKey, outcome);
    return outcome;
  }

  public async searchImages(query: string, limit: number = 12): Promise<IndexedDocument[]> {
    return (await this.searchImagesDetailed(query, limit)).documents;
  }

  /**
   * Crossref Peer-Reviewed Academic Literature Search
   */
  public async searchCrossrefDetailed(query: string, rows: number = 8): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('crossref_search', query);
    const cacheKey = `crossref_v2_${query}_${rows}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${rows}&sort=relevance`;
    const res = await safeFetchJson<any>(
      url,
      { headers: { 'User-Agent': 'HI-Universal-Search-Engine/3.0 (mailto:search-eval@hi-engine.org)' } },
      8500,
      { retries: 2, retryDelayMs: 350, providerName: 'Crossref' }
    );

    if (!res.ok) {
      return {
        documents: [],
        diagnostic: {
          id: 'crossref',
          name: 'Crossref Peer-Reviewed Academic',
          category: 'academic',
          configured: true,
          status: 'error',
          resultCount: 0,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: res.status,
          error: res.error
        }
      };
    }

    const items = res.data?.message?.items || [];
    const docs: IndexedDocument[] = [];
    for (const item of items) {
      const title = Array.isArray(item.title) ? item.title[0] : (item.title || 'Untitled Academic Paper');
      const doi = item.DOI;
      if (!doi) continue;
      const citations = item['is-referenced-by-count'] || 0;
      const publisher = item.publisher || 'Academic Publisher';
      const authorNames = (item.author || []).map((a: any) => `${a.given || ''} ${a.family || ''}`.trim()).filter(Boolean);
      const authorsStr = authorNames.join(', ') || 'Research Collaborators';
      const pubYear = item.published?.['date-parts']?.[0]?.[0] || 2024;
      const abstract = item.abstract
        ? item.abstract.replace(/<[^>]+>/g, '')
        : `Peer-reviewed academic work published by ${publisher} (${pubYear}). Citations: ${citations}. DOI: ${doi}.`;
      const canonicalUrl = `https://doi.org/${doi}`;
      const pubIso = `${pubYear}-01-01T00:00:00Z`;

      docs.push({
        id: `academic_${doi.replace(/[^a-zA-Z0-9]/g, '_')}`,
        url: canonicalUrl,
        title,
        snippet: abstract.slice(0, 240) + (abstract.length > 240 ? '...' : ''),
        body: `${title}. Authors: ${authorsStr}. Published by ${publisher} (${pubYear}). ${abstract}`,
        type: 'academic',
        source: publisher,
        publishedAt: pubIso,
        crawlTimestamp: Date.now(),
        author: authorsStr,
        citations,
        doi,
        authorityScore: Math.min(0.99, 0.76 + (citations > 50 ? 0.2 : citations * 0.003)),
        contentQualityScore: 0.95,
        spamScore: 0.0,
        entities: authorNames.concat([publisher]),
        keywords: title.toLowerCase().split(/\s+/),
        contentHash: `academic_${doi}`,
        verification: {
          publisher,
          canonicalUrl,
          publishedAt: pubIso,
          epistemicType: 'peer_reviewed',
          sourceCategory: 'academic',
          factVsOpinionNote: `Peer-reviewed DOI publication (${citations} citations).`
        }
      });
    }

    const outcome: ConnectorSearchOutcome = {
      documents: docs,
      diagnostic: {
        id: 'crossref',
        name: 'Crossref Peer-Reviewed Academic',
        category: 'academic',
        configured: true,
        status: docs.length > 0 ? 'ok' : 'empty',
        resultCount: docs.length,
        latencyMs: Math.round(performance.now() - t0),
        httpStatus: res.status
      }
    };
    this.setCached(cacheKey, outcome);
    return outcome;
  }

  public async searchCrossref(query: string, rows: number = 8): Promise<IndexedDocument[]> {
    return (await this.searchCrossrefDetailed(query, rows)).documents;
  }

  /**
   * OpenAlex Scholarly Works Search (Open Academic Index)
   */
  public async searchOpenAlexDetailed(query: string, rows: number = 6): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('openalex_search', query);
    const cacheKey = `openalex_v2_${query}_${rows}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    if (Date.now() < this.openAlexCooldownUntil) {
      return {
        documents: [],
        diagnostic: {
          id: 'openalex',
          name: 'OpenAlex Scholarly Index',
          category: 'academic',
          configured: true,
          status: 'skipped',
          resultCount: 0,
          latencyMs: 0,
          httpStatus: 429
        }
      };
    }

    const existingInFlight = this.openAlexInFlight.get(cacheKey);
    if (existingInFlight) {
      return existingInFlight;
    }

    const task = (async (): Promise<ConnectorSearchOutcome> => {
      const t0 = performance.now();
      const elapsed = Date.now() - this.openAlexLastRequestAt;
      if (elapsed < 250) {
        await new Promise((resolve) => setTimeout(resolve, 250 - elapsed));
      }
      this.openAlexLastRequestAt = Date.now();

      const mailto = process.env.OPENALEX_MAILTO?.trim() || 'search-eval@hi-engine.org';
      const apiKey = process.env.OPENALEX_API_KEY?.trim() || '';
      const params = new URLSearchParams({
        search: query,
        'per-page': String(rows),
        sort: 'relevance_score:desc',
        mailto
      });
      if (apiKey) {
        params.set('api_key', apiKey);
      }

      const url = `https://api.openalex.org/works?${params.toString()}`;
      const res = await safeFetchJson<any>(
        url,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': `HI-Universal-Search-Engine/3.0 (mailto:${mailto})`
          }
        },
        8500,
        {
          retries: 1,
          retryDelayMs: 450,
          providerName: 'OpenAlex',
          skipRetryOn429: true,
          silentStatuses: [401, 403, 429]
        }
      );

      if (!res.ok) {
        if (res.status === 429 || res.status === 401 || res.status === 403) {
          const waitMs =
            res.status === 429
              ? Math.min(600, Math.max(120, res.retryAfterSec || 300)) * 1000
              : 15 * 60 * 1000;
          this.openAlexCooldownUntil = Date.now() + waitMs;
          return {
            documents: [],
            diagnostic: {
              id: 'openalex',
              name: 'OpenAlex Scholarly Index',
              category: 'academic',
              configured: true,
              status: 'skipped',
              resultCount: 0,
              latencyMs: Math.round(performance.now() - t0),
              httpStatus: res.status
            }
          };
        }

        return {
          documents: [],
          diagnostic: {
            id: 'openalex',
            name: 'OpenAlex Scholarly Index',
            category: 'academic',
            configured: true,
            status: 'error',
            resultCount: 0,
            latencyMs: Math.round(performance.now() - t0),
            httpStatus: res.status,
            error: res.error
          }
        };
      }

      const docs: IndexedDocument[] = [];
      for (const work of res.data?.results || []) {
        const title = String(work.display_name || work.title || '').trim();
        if (!title) continue;
        const doiUrl = work.doi || work.id;
        if (!doiUrl) continue;
        const citations = Number(work.cited_by_count || 0);
        const year = work.publication_year || 2024;
        const venue = work.primary_location?.source?.display_name || 'OpenAlex Scholarly Index';
        const authors = (work.authorships || [])
          .map((a: any) => a.author?.display_name)
          .filter(Boolean)
          .slice(0, 6)
          .join(', ');
        const pubDate = work.publication_date || `${year}-01-01`;
        const reconstructedAbstract = reconstructOpenAlexAbstract(work.abstract_inverted_index);
        const snippetText = reconstructedAbstract
          ? reconstructedAbstract.slice(0, 280) + (reconstructedAbstract.length > 280 ? '...' : '')
          : `Scholarly work published in ${venue} (${year}). Cited by ${citations} works.${authors ? ` Authors: ${authors}.` : ''}`;
        const bodyText = reconstructedAbstract
          ? `${title}. ${reconstructedAbstract} (Published in ${venue}, ${year}; ${citations} citations.)`
          : `${title}. Venue: ${venue} (${year}). Citations: ${citations}. Authors: ${authors || 'Collaborators'}.`;

        docs.push({
          id: `openalex_${String(work.id || title).split('/').pop()}`,
          url: String(doiUrl),
          title,
          snippet: snippetText,
          body: bodyText,
          type: 'academic',
          source: venue,
          publishedAt: `${pubDate}T00:00:00Z`,
          crawlTimestamp: Date.now(),
          author: authors || undefined,
          citations,
          doi: typeof work.doi === 'string' ? work.doi.replace(/^https:\/\/doi\.org\//i, '') : undefined,
          authorityScore: Math.min(0.98, 0.78 + (citations > 40 ? 0.18 : citations * 0.003)),
          contentQualityScore: 0.94,
          spamScore: 0.0,
          entities: [venue],
          keywords: title.toLowerCase().split(/\s+/),
          contentHash: `openalex_${doiUrl}`,
          verification: {
            publisher: venue,
            canonicalUrl: String(doiUrl),
            publishedAt: `${pubDate}T00:00:00Z`,
            epistemicType: 'peer_reviewed',
            sourceCategory: 'academic',
            factVsOpinionNote: `Indexed by OpenAlex (${citations} citations).`
          }
        });
      }

      const outcome: ConnectorSearchOutcome = {
        documents: docs,
        diagnostic: {
          id: 'openalex',
          name: 'OpenAlex Scholarly Index',
          category: 'academic',
          configured: true,
          status: docs.length > 0 ? 'ok' : 'empty',
          resultCount: docs.length,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: res.status
        }
      };
      this.setCached(cacheKey, outcome);
      return outcome;
    })();

    this.openAlexInFlight.set(cacheKey, task);
    try {
      return await task;
    } finally {
      this.openAlexInFlight.delete(cacheKey);
    }
  }

  /**
   * arXiv Scientific Preprints & Research Search
   */
  public async searchArXivDetailed(query: string, maxResults: number = 6): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('arxiv_search', query);
    const cacheKey = `arxiv_v2_${query}_${maxResults}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${maxResults}&sortBy=relevance`;
    const maxRetries = 2;
    let lastStatus = 0;
    let lastError = 'arXiv request failed';

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'HI-Universal-Search-Engine/3.0' }
        });
        clearTimeout(timer);
        lastStatus = res.status;
        const bodyText = await res.text();
        const ct = (res.headers.get('content-type') || '').toLowerCase();

        if (!res.ok || /^<!doctype\s+html/i.test(bodyText.trim()) || ct.includes('text/html')) {
          lastError = `arXiv returned HTTP ${res.status} (${ct || 'unknown'}) instead of Atom XML.`;
          const retryable = res.status === 429 || (res.status >= 500 && res.status <= 599);
          console.warn(`[Retrieval:arXiv] Attempt ${attempt}/${maxRetries + 1} failed (${res.status}): ${lastError}`);
          if (attempt <= maxRetries && retryable) {
            await new Promise((r) => setTimeout(r, 400 * attempt));
            continue;
          }
          return {
            documents: [],
            diagnostic: {
              id: 'arxiv',
              name: 'arXiv Scientific Research',
              category: 'research',
              configured: true,
              status: 'error',
              resultCount: 0,
              latencyMs: Math.round(performance.now() - t0),
              httpStatus: res.status,
              error: lastError
            }
          };
        }

        const entries = bodyText.split('<entry>');
        const docs: IndexedDocument[] = [];
        for (let i = 1; i < entries.length; i++) {
          const entry = entries[i];
          const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
          const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
          const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
          const publishedMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
          const authorMatches = Array.from(entry.matchAll(/<author>[\s\S]*?<name>(.*?)<\/name>/g));

          const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : 'Research Preprint';
          const summary = summaryMatch ? summaryMatch[1].replace(/\s+/g, ' ').trim() : '';
          const arxivUrl = idMatch ? idMatch[1].trim() : 'https://arxiv.org';
          const publishedAt = publishedMatch ? publishedMatch[1].trim() : new Date().toISOString();
          const authors = authorMatches.map((m) => m[1].trim()).join(', ') || 'arXiv Researchers';

          docs.push({
            id: `arxiv_${i}_` + Math.abs(title.length * 31).toString(16),
            url: arxivUrl,
            title,
            snippet: summary.slice(0, 260) + (summary.length > 260 ? '...' : ''),
            body: `${title}. Authors: ${authors}. Published on arXiv (${publishedAt.slice(0, 10)}). ${summary}`,
            type: 'research',
            source: 'arXiv.org e-Print Archive',
            publishedAt,
            crawlTimestamp: Date.now(),
            author: authors,
            citations: 0,
            authorityScore: 0.91,
            contentQualityScore: 0.93,
            spamScore: 0.0,
            entities: [authors],
            keywords: title.toLowerCase().split(/\s+/),
            contentHash: `arxiv_${arxivUrl}`,
            verification: {
              publisher: 'arXiv.org (Cornell University)',
              canonicalUrl: arxivUrl,
              publishedAt,
              epistemicType: 'preprint',
              sourceCategory: 'research',
              factVsOpinionNote: 'Scientific preprint manuscript (pre-peer-review research archive).'
            }
          });
        }

        const outcome: ConnectorSearchOutcome = {
          documents: docs,
          diagnostic: {
            id: 'arxiv',
            name: 'arXiv Scientific Research',
            category: 'research',
            configured: true,
            status: docs.length > 0 ? 'ok' : 'empty',
            resultCount: docs.length,
            latencyMs: Math.round(performance.now() - t0),
            httpStatus: res.status
          }
        };
        this.setCached(cacheKey, outcome);
        return outcome;
      } catch (err: any) {
        clearTimeout(timer);
        lastError = err?.message || 'arXiv request failed';
        console.warn(`[Retrieval:arXiv] Attempt ${attempt}/${maxRetries + 1} exception: ${lastError}`);
        if (attempt <= maxRetries) {
          await new Promise((r) => setTimeout(r, 400 * attempt));
          continue;
        }
      }
    }

    return {
      documents: [],
      diagnostic: {
        id: 'arxiv',
        name: 'arXiv Scientific Research',
        category: 'research',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs: Math.round(performance.now() - t0),
        httpStatus: lastStatus || undefined,
        error: lastError
      }
    };
  }

  public async searchArXiv(query: string, maxResults: number = 6): Promise<IndexedDocument[]> {
    return (await this.searchArXivDetailed(query, maxResults)).documents;
  }

  /**
   * Real-time News Search (GDELT Project Doc 2.0 + HackerNews Algolia) with Safe JSON Validation
   */
  public async searchNewsDetailed(query: string, limit: number = 8): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('news_connectors_search', query);
    const cacheKey = `news_v2_${query}_${limit}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    const docs: IndexedDocument[] = [];
    const seenUrls = new Set<string>();
    const errors: string[] = [];

    const gdeltUrl = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=ArtList&maxrecords=${limit}&format=json`;
    const gdeltRes = await safeFetchJson<{ articles?: Array<any> }>(
      gdeltUrl,
      {},
      6500,
      { retries: 1, retryDelayMs: 300, providerName: 'GDELT' }
    );
    if (gdeltRes.ok && gdeltRes.data?.articles) {
      for (const art of gdeltRes.data.articles) {
        const url = String(art.url || '');
        const title = String(art.title || '').trim();
        if (!url || !title || seenUrls.has(url)) continue;
        seenUrls.add(url);
        const domain = String(art.domain || 'News Source');
        const seenDate = art.seendate
          ? `${art.seendate.slice(0, 4)}-${art.seendate.slice(4, 6)}-${art.seendate.slice(6, 8)}T00:00:00Z`
          : new Date().toISOString();

        docs.push({
          id: `news_gdelt_${Math.abs(url.length * 37 + docs.length).toString(16)}`,
          url,
          title,
          snippet: `News coverage from ${domain} (${art.sourcecountry || 'Global'}) published ${seenDate.slice(0, 10)}.`,
          body: `${title}. Published by ${domain} on ${seenDate.slice(0, 10)}.`,
          type: 'news',
          source: `${domain} (GDELT News)`,
          publishedAt: seenDate,
          crawlTimestamp: Date.now(),
          authorityScore: 0.87,
          contentQualityScore: 0.86,
          spamScore: 0.0,
          entities: [domain],
          keywords: title.toLowerCase().split(/\s+/).slice(0, 10),
          contentHash: `news_${url}`,
          temporalIndicators: { isCurrent: true, validYear: new Date().getFullYear() },
          verification: {
            publisher: domain,
            canonicalUrl: url,
            publishedAt: seenDate,
            epistemicType: 'news_report',
            sourceCategory: 'news',
            factVsOpinionNote: 'Timely journalistic report (verify against multiple independent outlets).'
          }
        });
      }
    } else if (gdeltRes.error) {
      errors.push(`GDELT: ${gdeltRes.error}`);
    }

    if (docs.length < 4) {
      const hnUrl = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${limit}`;
      const hnRes = await safeFetchJson<{ hits?: Array<any> }>(
        hnUrl,
        {},
        6000,
        { retries: 1, retryDelayMs: 300, providerName: 'AlgoliaNews' }
      );
      if (hnRes.ok && hnRes.data?.hits) {
        for (const hit of hnRes.data.hits) {
          const url = String(hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`);
          const title = String(hit.title || '').trim();
          if (!title || seenUrls.has(url)) continue;
          seenUrls.add(url);
          let host = 'news.ycombinator.com';
          try {
            host = new URL(url).hostname.replace(/^www\./, '');
          } catch {}
          const pubAt = hit.created_at || new Date().toISOString();
          docs.push({
            id: `news_hn_${hit.objectID}`,
            url,
            title,
            snippet: `Recent technology & current events link (${hit.points || 0} points, ${hit.num_comments || 0} comments).`,
            body: `${title}. Publisher: ${host}. Published: ${pubAt}.`,
            type: 'news',
            source: `${host} (Real-Time Feed)`,
            publishedAt: pubAt,
            crawlTimestamp: Date.now(),
            author: hit.author,
            authorityScore: 0.85,
            contentQualityScore: 0.85,
            spamScore: 0.0,
            entities: [host],
            keywords: title.toLowerCase().split(/\s+/).slice(0, 10),
            contentHash: `news_${url}`,
            temporalIndicators: { isCurrent: true, validYear: new Date().getFullYear() },
            verification: {
              publisher: host,
              canonicalUrl: url,
              publishedAt: pubAt,
              epistemicType: 'news_report',
              sourceCategory: 'news',
              factVsOpinionNote: 'Community-indexed external news/tech publication.'
            }
          });
        }
      } else if (hnRes.error) {
        errors.push(`Algolia News: ${hnRes.error}`);
      }
    }

    const outcome: ConnectorSearchOutcome = {
      documents: docs,
      diagnostic: {
        id: 'news',
        name: 'GDELT & Real-Time News',
        category: 'news',
        configured: true,
        status: docs.length > 0 ? 'ok' : errors.length > 0 ? 'error' : 'empty',
        resultCount: docs.length,
        latencyMs: Math.round(performance.now() - t0),
        error: docs.length === 0 && errors.length > 0 ? errors.join(' | ') : undefined
      }
    };
    this.setCached(cacheKey, outcome);
    return outcome;
  }

  public async searchNews(query: string, limit: number = 8): Promise<IndexedDocument[]> {
    return (await this.searchNewsDetailed(query, limit)).documents;
  }

  /**
   * Semantic Scholar Academic Graph Search
   */
  public async searchSemanticScholarDetailed(query: string, limit: number = 6): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('semanticscholar_search', query);
    const cacheKey = `s2_v1_${query}_${limit}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    if (Date.now() < this.semanticScholarCooldownUntil) {
      return {
        documents: [],
        diagnostic: {
          id: 'semanticscholar',
          name: 'Semantic Scholar Academic Graph',
          category: 'academic',
          configured: true,
          status: 'skipped',
          resultCount: 0,
          latencyMs: 0,
          httpStatus: 429
        }
      };
    }

    const t0 = performance.now();
    const fields = 'title,abstract,url,year,citationCount,authors,venue,externalIds';
    const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${limit}&fields=${fields}`;

    const res = await safeFetchJson<any>(
      url,
      { headers: { Accept: 'application/json', 'User-Agent': 'HI-Search-Engine/3.0' } },
      7000,
      {
        retries: 1,
        retryDelayMs: 450,
        providerName: 'SemanticScholar',
        skipRetryOn429: true,
        silentStatuses: [429]
      }
    );

    if (!res.ok) {
      if (res.status === 429) {
        const waitMs = Math.min(600, Math.max(120, res.retryAfterSec || 300)) * 1000;
        this.semanticScholarCooldownUntil = Date.now() + waitMs;
        return {
          documents: [],
          diagnostic: {
            id: 'semanticscholar',
            name: 'Semantic Scholar Academic Graph',
            category: 'academic',
            configured: true,
            status: 'skipped',
            resultCount: 0,
            latencyMs: Math.round(performance.now() - t0),
            httpStatus: 429
          }
        };
      }
      return {
        documents: [],
        diagnostic: {
          id: 'semanticscholar',
          name: 'Semantic Scholar Academic Graph',
          category: 'academic',
          configured: true,
          status: 'error',
          resultCount: 0,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: res.status,
          error: res.error || 'Semantic Scholar request failed'
        }
      };
    }

    const docs: IndexedDocument[] = [];
    for (const paper of res.data?.data || []) {
      const title = String(paper.title || '').trim();
      const paperUrl = String(paper.url || (paper.paperId ? `https://www.semanticscholar.org/paper/${paper.paperId}` : ''));
      if (!title || !paperUrl) continue;

      const authors = Array.isArray(paper.authors)
        ? paper.authors.map((a: any) => a?.name).filter(Boolean).slice(0, 6).join(', ')
        : undefined;
      const doi = paper.externalIds?.DOI ? String(paper.externalIds.DOI) : undefined;
      const venue = String(paper.venue || 'Semantic Scholar');
      const year = paper.year || 2024;
      const citations = Number(paper.citationCount || 0);
      const abstract = String(paper.abstract || '').trim() || `Scholarly publication in ${venue} (${year}). Cited by ${citations} works.`;

      docs.push({
        id: `s2_${paper.paperId || Math.abs(title.length * 41 + docs.length).toString(16)}`,
        url: paperUrl,
        title,
        snippet: abstract.slice(0, 240) + (abstract.length > 240 ? '...' : ''),
        body: `${title}. Venue: ${venue} (${year}). ${abstract}`,
        type: 'academic',
        source: venue,
        publishedAt: `${year}-01-01T00:00:00Z`,
        crawlTimestamp: Date.now(),
        author: authors,
        citations,
        doi,
        fileFormat: doi ? 'doi' : 'html',
        authorityScore: Math.min(0.98, 0.77 + (citations > 50 ? 0.18 : citations * 0.003)),
        contentQualityScore: 0.94,
        spamScore: 0.0,
        entities: [venue],
        keywords: title.toLowerCase().split(/\s+/),
        contentHash: `s2_${paperUrl}`,
        verification: {
          publisher: venue,
          canonicalUrl: paperUrl,
          publishedAt: `${year}-01-01T00:00:00Z`,
          epistemicType: 'peer_reviewed',
          sourceCategory: 'academic',
          factVsOpinionNote: `Indexed by Semantic Scholar (${citations} citations).`
        }
      });
    }

    const outcome: ConnectorSearchOutcome = {
      documents: docs,
      diagnostic: {
        id: 'semanticscholar',
        name: 'Semantic Scholar Academic Graph',
        category: 'academic',
        configured: true,
        status: docs.length > 0 ? 'ok' : 'empty',
        resultCount: docs.length,
        latencyMs: Math.round(performance.now() - t0),
        httpStatus: res.status
      }
    };
    this.setCached(cacheKey, outcome);
    return outcome;
  }

  /**
   * PubMed (NCBI NIH E-utilities) Scientific & Biomedical Literature Search
   */
  public async searchPubMedDetailed(query: string, limit: number = 6): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('pubmed_search', query);
    const cacheKey = `pubmed_v1_${query}_${limit}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=${limit}&retmode=json&sort=relevance`;
    const searchRes = await safeFetchJson<any>(searchUrl, { headers: { Accept: 'application/json' } }, 7000);

    if (!searchRes.ok) {
      return {
        documents: [],
        diagnostic: {
          id: 'pubmed',
          name: 'PubMed (NCBI NIH)',
          category: 'research',
          configured: true,
          status: 'error',
          resultCount: 0,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: searchRes.status,
          error: searchRes.error || 'PubMed esearch failed'
        }
      };
    }

    const idList: string[] = searchRes.data?.esearchresult?.idlist || [];
    if (idList.length === 0) {
      return {
        documents: [],
        diagnostic: {
          id: 'pubmed',
          name: 'PubMed (NCBI NIH)',
          category: 'research',
          configured: true,
          status: 'empty',
          resultCount: 0,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: searchRes.status
        }
      };
    }

    const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${encodeURIComponent(idList.join(','))}&retmode=json`;
    const summaryRes = await safeFetchJson<any>(summaryUrl, { headers: { Accept: 'application/json' } }, 7000);

    if (!summaryRes.ok) {
      return {
        documents: [],
        diagnostic: {
          id: 'pubmed',
          name: 'PubMed (NCBI NIH)',
          category: 'research',
          configured: true,
          status: 'error',
          resultCount: 0,
          latencyMs: Math.round(performance.now() - t0),
          httpStatus: summaryRes.status,
          error: summaryRes.error || 'PubMed esummary failed'
        }
      };
    }

    const resultObj = summaryRes.data?.result || {};
    const docs: IndexedDocument[] = [];

    for (const pmid of idList) {
      const rec = resultObj[pmid];
      if (!rec || !rec.title) continue;

      const title = String(rec.title).replace(/\.$/, '').trim();
      const canonicalUrl = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
      const journal = String(rec.fulljournalname || rec.source || 'PubMed / MEDLINE');
      const authors = Array.isArray(rec.authors)
        ? rec.authors.map((a: any) => a?.name).filter(Boolean).slice(0, 6).join(', ')
        : undefined;
      const doiEntry = Array.isArray(rec.articleids)
        ? rec.articleids.find((x: any) => x?.idtype === 'doi')
        : undefined;
      const doi = doiEntry?.value ? String(doiEntry.value) : undefined;
      const pubDateRaw = String(rec.pubdate || '');
      const yearMatch = pubDateRaw.match(/\b(19|20)\d{2}\b/);
      const pubIso = yearMatch ? `${yearMatch[0]}-01-01T00:00:00Z` : undefined;

      docs.push({
        id: `pubmed_${pmid}`,
        url: canonicalUrl,
        title,
        snippet: `Biomedical & life sciences study published in ${journal}${pubDateRaw ? ` (${pubDateRaw})` : ''}.${authors ? ` Authors: ${authors}.` : ''} PMID: ${pmid}.`,
        body: `${title}. Journal: ${journal}. Date: ${pubDateRaw}. Authors: ${authors || 'Contributors'}. PMID: ${pmid}.`,
        type: 'research',
        source: `${journal} (PubMed)`,
        publishedAt: pubIso,
        crawlTimestamp: Date.now(),
        author: authors,
        doi,
        fileFormat: doi ? 'doi' : 'html',
        authorityScore: 0.94,
        contentQualityScore: 0.94,
        spamScore: 0.0,
        entities: [journal],
        keywords: title.toLowerCase().split(/\s+/),
        contentHash: `pubmed_${pmid}`,
        verification: {
          publisher: journal,
          canonicalUrl,
          publishedAt: pubIso,
          epistemicType: 'peer_reviewed',
          sourceCategory: 'research',
          factVsOpinionNote: `Indexed in NCBI NIH PubMed / MEDLINE (PMID: ${pmid}).`
        }
      });
    }

    const outcome: ConnectorSearchOutcome = {
      documents: docs,
      diagnostic: {
        id: 'pubmed',
        name: 'PubMed (NCBI NIH)',
        category: 'research',
        configured: true,
        status: docs.length > 0 ? 'ok' : 'empty',
        resultCount: docs.length,
        latencyMs: Math.round(performance.now() - t0),
        httpStatus: summaryRes.status
      }
    };
    this.setCached(cacheKey, outcome);
    return outcome;
  }

  /**
   * Real-World Video Search (Internet Archive Movies API + Wikimedia Commons Video)
   */
  public async searchVideosDetailed(query: string, limit: number = 10): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('video_connectors_search', query);
    const cacheKey = `videos_v1_${query}_${limit}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    const docs: IndexedDocument[] = [];
    const seenUrls = new Set<string>();
    const errors: string[] = [];

    const iaUrl =
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}+AND+mediatype:movies` +
      `&fl[]=identifier,title,description,creator,publicdate,downloads&sort[]=downloads+desc&rows=${limit}&output=json`;
    const iaRes = await safeFetchJson<any>(iaUrl, { headers: { Accept: 'application/json' } }, 8000);

    if (iaRes.ok && iaRes.data?.response?.docs) {
      for (const item of iaRes.data.response.docs) {
        const identifier = String(item.identifier || '').trim();
        const title = Array.isArray(item.title) ? String(item.title[0] || '') : String(item.title || '').trim();
        if (!identifier || !title) continue;

        const canonicalUrl = `https://archive.org/details/${encodeURIComponent(identifier)}`;
        if (seenUrls.has(canonicalUrl)) continue;
        seenUrls.add(canonicalUrl);

        const rawDesc = Array.isArray(item.description)
          ? String(item.description[0] || '')
          : String(item.description || '');
        const cleanDesc = rawDesc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const creator = Array.isArray(item.creator)
          ? String(item.creator[0] || '')
          : String(item.creator || 'Internet Archive Contributor');

        docs.push({
          id: `vid_ia_${identifier}`,
          url: canonicalUrl,
          title,
          snippet: cleanDesc ? cleanDesc.slice(0, 220) + (cleanDesc.length > 220 ? '...' : '') : `Video archive recording from Internet Archive (${creator}).`,
          body: `${title}. ${cleanDesc || 'Internet Archive Open Video Recording.'}`,
          type: 'video',
          source: 'Internet Archive Video',
          publishedAt: item.publicdate ? String(item.publicdate) : undefined,
          crawlTimestamp: Date.now(),
          author: creator || undefined,
          fileFormat: 'video',
          imageUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
          imageAlt: title,
          authorityScore: 0.87,
          contentQualityScore: 0.88,
          spamScore: 0.0,
          entities: [creator || 'Internet Archive'],
          keywords: title.toLowerCase().split(/\s+/),
          contentHash: `vid_${identifier}`,
          verification: {
            publisher: 'Internet Archive',
            canonicalUrl,
            publishedAt: item.publicdate ? String(item.publicdate) : undefined,
            epistemicType: 'video_media',
            sourceCategory: 'video',
            factVsOpinionNote: 'Verified video asset hosted on Internet Archive.'
          }
        });
      }
    } else if (iaRes.error) {
      errors.push(`Internet Archive: ${iaRes.error}`);
    }

    // Supplement with Wikimedia Commons open educational/documentary video files if needed
    if (docs.length < limit) {
      const wmUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}+filetype:video&gsrnamespace=6&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=640&format=json&origin=*&gsrlimit=${Math.max(4, limit - docs.length)}`;
      const wmRes = await safeFetchJson<any>(wmUrl, { headers: { Accept: 'application/json' } }, 6500);
      if (wmRes.ok && wmRes.data?.query?.pages) {
        for (const pid of Object.keys(wmRes.data.query.pages)) {
          const page = wmRes.data.query.pages[pid];
          const info = page?.imageinfo?.[0];
          if (!info) continue;
          const mime = String(info.mime || '');
          const fileUrl = String(info.url || '');
          if (!mime.startsWith('video/') && !/\.(webm|ogv|mp4)$/i.test(fileUrl)) continue;

          const canonicalUrl = String(info.descriptionurl || fileUrl);
          if (seenUrls.has(canonicalUrl)) continue;
          seenUrls.add(canonicalUrl);

          const cleanTitle = String(page.title || '').replace(/^File:/i, '').replace(/\.[a-zA-Z0-9]+$/, '').replace(/_/g, ' ');
          const artist = info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '') || 'Wikimedia Commons';

          docs.push({
            id: `vid_wm_${pid}`,
            url: canonicalUrl,
            title: cleanTitle,
            snippet: `Open video file (${mime || 'video'}) on Wikimedia Commons. Contributor: ${artist}.`,
            body: `${cleanTitle}. Open educational video media.`,
            type: 'video',
            source: 'Wikimedia Commons Video',
            crawlTimestamp: Date.now(),
            author: artist,
            fileFormat: 'video',
            imageUrl: info.thumburl || undefined,
            imageAlt: cleanTitle,
            authorityScore: 0.86,
            contentQualityScore: 0.87,
            spamScore: 0.0,
            entities: ['Wikimedia Commons'],
            keywords: cleanTitle.toLowerCase().split(/\s+/),
            contentHash: `vid_wm_${pid}`,
            verification: {
              publisher: 'Wikimedia Commons',
              canonicalUrl,
              epistemicType: 'video_media',
              sourceCategory: 'video',
              factVsOpinionNote: 'Open-licensed video file from Wikimedia Commons.'
            }
          });
        }
      } else if (wmRes.error && docs.length === 0) {
        errors.push(`Wikimedia Video: ${wmRes.error}`);
      }
    }

    const outcome: ConnectorSearchOutcome = {
      documents: docs.slice(0, limit),
      diagnostic: {
        id: 'video_archive',
        name: 'Internet Archive & Wikimedia Video',
        category: 'video',
        configured: true,
        status: docs.length > 0 ? 'ok' : errors.length > 0 ? 'error' : 'empty',
        resultCount: Math.min(limit, docs.length),
        latencyMs: Math.round(performance.now() - t0),
        error: docs.length === 0 && errors.length > 0 ? errors.join(' | ') : undefined
      }
    };
    this.setCached(cacheKey, outcome);
    return outcome;
  }

  /**
   * Open Web Knowledge Connector (Keyless DuckDuckGo Instant Answer API)
   * Integrated directly in SourceConnectors for unified hybrid retrieval.
   */
  public async searchOpenWebDetailed(
    query: string,
    options: { limit?: number; domain?: string } = {}
  ): Promise<ConnectorSearchOutcome> {
    globalOfflineMode.assertOnlineAllowed('open_web_search', query);
    const limit = Math.min(10, Math.max(1, options.limit || 6));
    const cacheKey = `openweb_v2_${query}_${limit}_${options.domain || ''}`;
    const cached = this.getCached<ConnectorSearchOutcome>(cacheKey);
    if (cached) return cached;

    const t0 = performance.now();
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await safeFetchJson<any>(
      url,
      { headers: { Accept: 'application/json', 'User-Agent': 'HI-Universal-Search-Engine/3.0' } },
      6500,
      { retries: 2, retryDelayMs: 300, providerName: 'DuckDuckGoInstant' }
    );
    const latencyMs = Math.round(performance.now() - t0);

    if (!res.ok || !res.data) {
      return {
        documents: [],
        diagnostic: {
          id: 'duckduckgo_instant',
          name: 'Open Web Instant Directory',
          category: 'web',
          configured: true,
          status: 'error',
          resultCount: 0,
          latencyMs,
          httpStatus: res.status,
          error: res.error || 'Open Web Instant API request failed'
        }
      };
    }

    const docs: IndexedDocument[] = [];
    const seen = new Set<string>();

    if (res.data.AbstractText && res.data.AbstractURL) {
      const absUrl = String(res.data.AbstractURL);
      const abstractText = String(res.data.AbstractText).trim();
      const heading = String(res.data.Heading || query).trim();
      if (!isNonEvidenceCategoryOrIndexPage(heading, absUrl, abstractText)) {
        seen.add(absUrl);
        let host = String(res.data.AbstractSource || 'Web Reference');
        try {
          host = new URL(absUrl).hostname.replace(/^www\./, '');
        } catch {}

        docs.push({
          id: `ddg_abs_${Math.abs(absUrl.length * 17).toString(16)}`,
          url: absUrl,
          title: heading,
          snippet: abstractText.slice(0, 280) + (abstractText.length > 280 ? '...' : ''),
          body: `${heading}. ${abstractText}`,
          type: 'web',
          source: host,
          crawlTimestamp: Date.now(),
          imageUrl: res.data.Image
            ? String(res.data.Image).startsWith('http')
              ? String(res.data.Image)
              : `https://duckduckgo.com${res.data.Image}`
            : undefined,
          authorityScore: 0.9,
          contentQualityScore: 0.9,
          spamScore: 0.0,
          entities: [heading],
          keywords: query.toLowerCase().split(/\s+/),
          contentHash: `ddg_${absUrl}`,
          verification: {
            publisher: String(res.data.AbstractSource || host),
            canonicalUrl: absUrl,
            epistemicType: 'web_page',
            sourceCategory: 'web',
            factVsOpinionNote: 'Open web instant encyclopedic reference record.'
          }
        });
      }
    }

    const flattenTopics = (items: any[]) => {
      for (const item of items) {
        if (docs.length >= limit) break;
        if (Array.isArray(item?.Topics)) {
          flattenTopics(item.Topics);
          continue;
        }
        const firstUrl = item?.FirstURL;
        const text = String(item?.Text || '').trim();
        if (!firstUrl || !text || seen.has(firstUrl)) continue;
        const title = text.includes(' - ') ? text.split(' - ')[0].trim() : text.slice(0, 72);
        if (isNonEvidenceCategoryOrIndexPage(title, firstUrl, text)) continue;
        seen.add(firstUrl);
        let host = 'duckduckgo.com';
        try {
          host = new URL(firstUrl).hostname.replace(/^www\./, '');
        } catch {}

        docs.push({
          id: `ddg_rel_${docs.length}_${Math.abs(firstUrl.length * 23).toString(16)}`,
          url: firstUrl,
          title,
          snippet: text,
          body: text,
          type: 'web',
          source: host,
          crawlTimestamp: Date.now(),
          authorityScore: 0.84,
          contentQualityScore: 0.83,
          spamScore: 0.0,
          entities: [title],
          keywords: title.toLowerCase().split(/\s+/).slice(0, 8),
          contentHash: `ddg_${firstUrl}`,
          verification: {
            publisher: host,
            canonicalUrl: firstUrl,
            epistemicType: 'web_page',
            sourceCategory: 'web',
            factVsOpinionNote: 'Verified web directory topic reference.'
          }
        });
      }
    };

    if (Array.isArray(res.data.RelatedTopics)) {
      flattenTopics(res.data.RelatedTopics);
    }

    const domainFilter = options.domain?.trim().toLowerCase();
    const filteredDocs = domainFilter ? docs.filter((d) => d.url.toLowerCase().includes(domainFilter)) : docs;

    const outcome: ConnectorSearchOutcome = {
      documents: filteredDocs,
      diagnostic: {
        id: 'duckduckgo_instant',
        name: 'Open Web Instant Directory',
        category: 'web',
        configured: true,
        status: filteredDocs.length > 0 ? 'ok' : 'empty',
        resultCount: filteredDocs.length,
        latencyMs,
        httpStatus: res.status
      }
    };
    this.setCached(cacheKey, outcome);
    return outcome;
  }

  /**
   * Enrich top retrieved Wikipedia documents with fuller article sections when their
   * extracted body is short so downstream synthesis has full document evidence.
   */
  public async enrichTopDocuments(docs: IndexedDocument[], maxEnrich: number = 2): Promise<IndexedDocument[]> {
    const enriched = [...docs];
    let enrichedCount = 0;

    for (let i = 0; i < enriched.length && enrichedCount < maxEnrich; i++) {
      const doc = enriched[i];
      if (doc.type === 'wikipedia' && doc.wikipediaMeta?.pageId && doc.body.length < 900) {
        enrichedCount++;
        try {
          const full = await this.getWikipediaArticle({
            pageId: doc.wikipediaMeta.pageId,
            lang: doc.wikipediaMeta.lang || 'en'
          });
          if (full.ok && full.article) {
            const sectionText = full.article.sections
              .slice(0, 2)
              .map((s) => `${s.heading}: ${s.content.slice(0, 500)}`)
              .join(' ');
            const combinedBody = `${full.article.summary} ${sectionText}`.replace(/\s+/g, ' ').trim();
            if (combinedBody.length > doc.body.length) {
              enriched[i] = {
                ...doc,
                body: combinedBody,
                snippet: full.article.summary.slice(0, 320) + (full.article.summary.length > 320 ? '...' : '')
              };
            }
          }
        } catch (err: any) {
          console.warn(`[Retrieval:Enrich] Could not expand Wikipedia article ${doc.title}: ${err?.message || err}`);
        }
      }
    }

    return enriched;
  }
}

export const globalSourceConnectors = new SourceConnectors();

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Universal Web Crawler Engine
 */

import { CrawlQueueItem, CrawlResult, CrawlerStats, IndexedDocument } from '../types';
import { InvertedIndex, globalIndex } from '../indexer/invertedIndex';
import { computeSimHash } from '../nlp/tokenizer';

export interface RobotsRule {
  disallowed: string[];
  allowed: string[];
  crawlDelayMs: number;
  sitemaps: string[];
}

export class WebCrawler {
  private queue: CrawlQueueItem[] = [];
  private visitedUrls: Set<string> = new Set();
  private robotsCache: Map<string, RobotsRule> = new Map();
  private lastDomainAccess: Map<string, number> = new Map();
  private isCrawling: boolean = false;
  private isPaused: boolean = false;
  private stats: CrawlerStats = {
    pagesCrawled: 0,
    queueLength: 0,
    activeWorkers: 0,
    domainsVisited: 0,
    duplicatesBlocked: 0,
    robotsDisallowed: 0,
    status: 'idle'
  };

  private index: InvertedIndex;
  private maxDepth: number = 3;
  private maxPages: number = 50;
  private onCrawlUpdate?: (stats: CrawlerStats, lastResult?: CrawlResult) => void;

  constructor(index: InvertedIndex = globalIndex) {
    this.index = index;
  }

  public setUpdateListener(listener: (stats: CrawlerStats, lastResult?: CrawlResult) => void) {
    this.onCrawlUpdate = listener;
  }

  public getStats(): CrawlerStats {
    return {
      ...this.stats,
      queueLength: this.queue.length
    };
  }

  /**
   * Add seed URLs to the crawl frontier
   */
  public addSeedUrls(urls: string[], priority: number = 10): void {
    for (const rawUrl of urls) {
      try {
        const parsed = new URL(rawUrl);
        const normalized = parsed.href;
        if (!this.visitedUrls.has(normalized) && !this.queue.some(q => q.url === normalized)) {
          this.queue.push({
            url: normalized,
            depth: 0,
            priority
          });
        }
      } catch {
        // Skip invalid URL
      }
    }
    // Sort queue by priority descending
    this.queue.sort((a, b) => b.priority - a.priority);
    this.notifyUpdate();
  }

  /**
   * Start crawling worker process
   */
  public async startCrawl(maxPages: number = 20): Promise<void> {
    if (this.isCrawling) return;
    this.isCrawling = true;
    this.isPaused = false;
    this.maxPages = maxPages;
    this.stats.status = 'crawling';
    this.notifyUpdate();

    while (this.isCrawling && !this.isPaused && this.queue.length > 0 && this.stats.pagesCrawled < this.maxPages) {
      const item = this.queue.shift()!;
      this.stats.activeWorkers = 1;
      
      const result = await this.crawlUrl(item);
      this.stats.pagesCrawled++;
      this.stats.activeWorkers = 0;
      this.notifyUpdate(result);

      // Politeness pause (300ms)
      await new Promise(r => setTimeout(r, 250));
    }

    this.isCrawling = false;
    this.stats.status = 'idle';
    this.notifyUpdate();
  }

  public pauseCrawl(): void {
    this.isPaused = true;
    this.stats.status = 'paused';
    this.notifyUpdate();
  }

  public resumeCrawl(): void {
    if (this.isPaused) {
      this.startCrawl(this.maxPages);
    }
  }

  public stopCrawl(): void {
    this.isCrawling = false;
    this.isPaused = false;
    this.stats.status = 'idle';
    this.notifyUpdate();
  }

  /**
   * Crawl a single page with full robots.txt compliance and content extraction
   */
  public async crawlUrl(item: CrawlQueueItem): Promise<CrawlResult> {
    const startTime = performance.now();
    const url = item.url;
    this.visitedUrls.add(url);

    try {
      const parsedUrl = new URL(url);
      const origin = parsedUrl.origin;

      // 1. Robots.txt Compliance Check
      const isAllowed = await this.checkRobotsCompliance(parsedUrl);
      if (!isAllowed) {
        this.stats.robotsDisallowed++;
        return {
          url,
          status: 'robots_disallowed',
          durationMs: Math.round(performance.now() - startTime),
          errorMessage: 'Disallowed by robots.txt policy'
        };
      }

      // 2. Fetch page with timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'HI-Universal-Search-Bot/3.0 (+https://hi-engine.internal/bot; search-crawler@hi.ai)'
        }
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        return {
          url,
          status: 'error',
          httpStatus: response.status,
          durationMs: Math.round(performance.now() - startTime),
          errorMessage: `HTTP Error ${response.status} ${response.statusText}`
        };
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('text/plain') && !contentType.includes('application/xhtml')) {
        return {
          url,
          status: 'skipped',
          httpStatus: response.status,
          durationMs: Math.round(performance.now() - startTime),
          errorMessage: `Non-HTML content type: ${contentType}`
        };
      }

      const html = await response.text();
      const bytesCrawled = html.length;

      // 3. Extract content
      const extracted = this.extractContentFromHtml(html, url);

      // 4. Duplicate content detection
      const contentHash = computeSimHash(extracted.title + ' ' + extracted.body);

      // 5. Build Document
      const doc: IndexedDocument = {
        id: 'doc_' + Math.abs(this.hashString(url)).toString(16),
        url,
        title: extracted.title || url,
        snippet: extracted.snippet || extracted.body.slice(0, 200),
        body: extracted.body,
        type: this.categorizeDocumentType(url, extracted.title),
        source: parsedUrl.hostname,
        publishedAt: extracted.publishedDate || new Date().toISOString(),
        crawlTimestamp: Date.now(),
        authorityScore: this.calculateAuthority(url, extracted.outboundLinks.length),
        contentQualityScore: Math.min(1.0, extracted.body.length / 1000),
        spamScore: 0.05,
        entities: extracted.entities,
        keywords: extracted.keywords,
        contentHash,
        outboundLinks: extracted.outboundLinks
      };

      // 6. Index Document
      const indexResult = this.index.addDocument(doc);
      if (indexResult.isDuplicate) {
        this.stats.duplicatesBlocked++;
        return {
          url,
          status: 'duplicate',
          title: doc.title,
          durationMs: Math.round(performance.now() - startTime),
          errorMessage: `Near-duplicate of ${indexResult.duplicateOf}`
        };
      }

      // 7. Enqueue discovered outbound links if within maxDepth
      if (item.depth < this.maxDepth) {
        for (const link of extracted.outboundLinks.slice(0, 8)) {
          if (!this.visitedUrls.has(link) && !this.queue.some(q => q.url === link)) {
            this.queue.push({
              url: link,
              depth: item.depth + 1,
              priority: Math.max(1, item.priority - 1),
              referrer: url
            });
          }
        }
      }

      return {
        url,
        status: 'indexed',
        httpStatus: response.status,
        title: doc.title,
        extractedLinksCount: extracted.outboundLinks.length,
        extractedImagesCount: extracted.images.length,
        bytesCrawled,
        durationMs: Math.round(performance.now() - startTime)
      };
    } catch (err: any) {
      return {
        url,
        status: 'error',
        durationMs: Math.round(performance.now() - startTime),
        errorMessage: err.message || 'Crawl request failed'
      };
    }
  }

  /**
   * Robots.txt compliance checker
   */
  private async checkRobotsCompliance(url: URL): Promise<boolean> {
    const origin = url.origin;
    let rule = this.robotsCache.get(origin);

    if (!rule) {
      try {
        const robotsUrl = `${origin}/robots.txt`;
        const res = await fetch(robotsUrl, {
          headers: { 'User-Agent': 'HI-Universal-Search-Bot/3.0' }
        });
        if (res.ok) {
          const text = await res.text();
          rule = this.parseRobotsTxt(text);
        } else {
          // If 404, default to allow all
          rule = { disallowed: [], allowed: [], crawlDelayMs: 0, sitemaps: [] };
        }
      } catch {
        rule = { disallowed: [], allowed: [], crawlDelayMs: 0, sitemaps: [] };
      }
      this.robotsCache.set(origin, rule);
    }

    const path = url.pathname;
    // Check specific allow first
    for (const allow of rule.allowed) {
      if (path.startsWith(allow)) return true;
    }
    // Check disallow
    for (const disallow of rule.disallowed) {
      if (path.startsWith(disallow)) return false;
    }

    return true;
  }

  private parseRobotsTxt(text: string): RobotsRule {
    const lines = text.split('\n');
    const disallowed: string[] = [];
    const allowed: string[] = [];
    const sitemaps: string[] = [];
    let isTargetAgent = true;

    for (const line of lines) {
      const clean = line.split('#')[0].trim();
      if (!clean) continue;

      const [key, ...vals] = clean.split(':');
      const val = vals.join(':').trim();

      if (key.toLowerCase() === 'user-agent') {
        isTargetAgent = val === '*' || val.toLowerCase().includes('hi-universal-search-bot');
      } else if (isTargetAgent) {
        if (key.toLowerCase() === 'disallow' && val) {
          disallowed.push(val);
        } else if (key.toLowerCase() === 'allow' && val) {
          allowed.push(val);
        } else if (key.toLowerCase() === 'sitemap' && val) {
          sitemaps.push(val);
        }
      }
    }

    return { disallowed, allowed, crawlDelayMs: 0, sitemaps };
  }

  /**
   * High-fidelity HTML text, metadata, images, and link extractor
   */
  public extractContentFromHtml(html: string, baseUrl: string): {
    title: string;
    snippet: string;
    body: string;
    outboundLinks: string[];
    images: { url: string; alt: string }[];
    publishedDate?: string;
    entities: string[];
    keywords: string[];
  } {
    // 1. Title
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';

    // 2. Meta description
    const metaDescMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i) ||
                          html.match(/<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["']/i);
    const snippet = metaDescMatch ? metaDescMatch[1].trim() : '';

    // 3. Published Date
    const dateMatch = html.match(/<meta[^>]*property=["']article:published_time["'][^>]*content=["']([^"']*)["']/i) ||
                      html.match(/<time[^>]*datetime=["']([^"']*)["']/i);
    const publishedDate = dateMatch ? dateMatch[1] : undefined;

    // 4. Clean body text: remove scripts, styles, SVGs, noscript, nav, header, footer
    let cleaned = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
      .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/\s+/g, ' ')
      .trim();

    // 5. Extract links
    const linkMatches = html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi);
    const outboundLinks: string[] = [];
    for (const match of linkMatches) {
      try {
        const fullUrl = new URL(match[1], baseUrl).href;
        if (fullUrl.startsWith('http') && !outboundLinks.includes(fullUrl)) {
          outboundLinks.push(fullUrl);
        }
      } catch {
        // Skip malformed link
      }
    }

    // 6. Extract images
    const imgMatches = html.matchAll(/<img\b[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*>/gi);
    const images: { url: string; alt: string }[] = [];
    for (const m of imgMatches) {
      try {
        const fullImg = new URL(m[1], baseUrl).href;
        images.push({ url: fullImg, alt: m[2] || '' });
      } catch {
        // Skip
      }
    }

    // 7. Keywords and entities extraction
    const words = (title + ' ' + cleaned.slice(0, 1000)).match(/\b[A-Za-z]{4,}\b/g) || [];
    const keywords = Array.from(new Set(words.slice(0, 12)));

    return {
      title,
      snippet,
      body: cleaned.slice(0, 8000), // Cap at 8KB text body for search
      outboundLinks,
      images,
      publishedDate,
      entities: keywords.slice(0, 5),
      keywords
    };
  }

  private categorizeDocumentType(url: string, title: string): IndexedDocument['type'] {
    const lower = (url + ' ' + title).toLowerCase();
    if (lower.includes('news') || lower.includes('/article/') || lower.includes('reuters') || lower.includes('bbc')) {
      return 'news';
    }
    if (lower.includes('arxiv') || lower.includes('doi.org') || lower.includes('journal') || lower.includes('paper') || lower.includes('scholar')) {
      return 'academic';
    }
    if (lower.includes('research') || lower.includes('study') || lower.includes('institute')) {
      return 'research';
    }
    return 'web';
  }

  private calculateAuthority(url: string, linkCount: number): number {
    let auth = 0.5;
    if (url.includes('.edu') || url.includes('.gov')) auth += 0.35;
    else if (url.includes('.org') || url.includes('wikipedia.org')) auth += 0.25;
    if (linkCount > 20) auth += 0.1;
    return Math.min(0.99, auth);
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return hash;
  }

  private notifyUpdate(lastResult?: CrawlResult) {
    if (this.onCrawlUpdate) {
      this.onCrawlUpdate(this.getStats(), lastResult);
    }
  }
}

export const globalCrawler = new WebCrawler();

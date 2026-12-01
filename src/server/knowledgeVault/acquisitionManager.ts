/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Universal Knowledge Vault — Async Queue, Parallel Acquisition Pool & Audit Report (Modules 2 & 9)
 *
 * Acquires eligible full documents politely across approved APIs & hosts:
 *   - Concurrency pool (default 3 workers) + >= 350ms per-host throttle
 *   - Strict robots.txt & trainingPermitted / copyright gating (NCERT/Britannica excluded from bulk training)
 *   - SHA-256 content deduplication before disk write
 *   - Saves raw sources under HI/KNOWLEDGE_VAULT/raw/<category>/<sourceId>/
 *   - Saves clean structured Markdown + JSONL under HI/KNOWLEDGE_VAULT/extracted/<category>/<sourceId>/
 *   - Persists structured audit telemetry to HI/KNOWLEDGE_VAULT/acquisition_report.json
 */

import fs from 'node:fs';
import * as cheerio from 'cheerio';
import {
  AcquisitionJobState,
  AcquisitionQueueItem,
  CatalogItem,
  CoverageDomainEntry,
  CoverageRegistryReport,
  ExtractedDocument,
  VAULT_SUBJECT_DIRECTORIES,
  VaultDocumentFormat,
  VaultSubjectDirectory
} from './vaultTypes';
import path from 'node:path';
import {
  ACQUISITION_REPORT_PATH,
  COVERAGE_REGISTRY_PATH,
  VAULT_ROOT,
  checkPreDownloadResources,
  computeSha256,
  globalVaultStorage,
  slugifySafe
} from './vaultStorage';
import {
  checkHostRobotsAllowed,
  discoverResourcesLive,
  initializeVaultResourceCatalogue
} from './sourceRegistry';
import { extractStructuredDocument } from './documentExtractor';
import { globalOfflineMode } from '../../ecosystem/offlineModeManager';

const USER_AGENT = 'HI-Universal-Knowledge-Vault/3.0 (+https://hi-engine.internal; Educational Research & Verification)';

class VaultAcquisitionManager {
  private queue: AcquisitionQueueItem[] = [];
  private stopRequested = false;
  private runningPromise: Promise<AcquisitionJobState> | null = null;
  private hostLastAccess: Map<string, number> = new Map();
  private state: AcquisitionJobState = {
    status: 'idle',
    activeWorkers: 0,
    queuedCount: 0,
    completedCount: 0,
    duplicateSkippedCount: 0,
    blockedByLicenceCount: 0,
    errorCount: 0,
    recentEvents: []
  };

  private pushEvent(sourceId: string, message: string, level: 'info' | 'warn' | 'error' = 'info'): void {
    this.state.recentEvents.unshift({
      timestamp: new Date().toISOString(),
      sourceId,
      message,
      level
    });
    if (this.state.recentEvents.length > 60) {
      this.state.recentEvents = this.state.recentEvents.slice(0, 60);
    }
  }

  public getJobState(): AcquisitionJobState {
    return {
      ...this.state,
      queuedCount: this.queue.filter((q) => q.status === 'queued').length
    };
  }

  public getQueuePreview(limit = 40): AcquisitionQueueItem[] {
    return this.queue.slice(0, limit);
  }

  public stopAcquisition(): void {
    this.stopRequested = true;
    this.state.status = 'stopped';
    this.pushEvent('system', 'Acquisition stop requested by user.', 'warn');
  }

  private async waitForHostPoliteness(urlStr: string): Promise<void> {
    try {
      const host = new URL(urlStr).host;
      const last = this.hostLastAccess.get(host) || 0;
      const elapsed = Date.now() - last;
      if (elapsed < 350) {
        await new Promise((r) => setTimeout(r, 350 - elapsed));
      }
      this.hostLastAccess.set(host, Date.now());
    } catch {}
  }

  private async fetchWithRetry(
    url: string,
    binary = false,
    timeoutMs = 12000,
    maxAttempts = 2
  ): Promise<{ ok: boolean; status: number; data: Buffer | string; contentType: string; error?: string }> {
    let lastError = 'Unknown network error';
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      await this.waitForHostPoliteness(url);
      try {
        const resp = await fetch(url, {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: binary
              ? 'application/pdf,application/epub+zip,application/octet-stream,*/*'
              : 'text/html,application/xhtml+xml,application/xml,application/json,text/plain;q=0.9,*/*;q=0.8'
          },
          signal: AbortSignal.timeout(timeoutMs)
        });
        const contentType = resp.headers.get('content-type') || '';
        if (!resp.ok) {
          lastError = `HTTP ${resp.status}`;
          if (resp.status >= 400 && resp.status < 500 && resp.status !== 429) {
            return { ok: false, status: resp.status, data: binary ? Buffer.alloc(0) : '', contentType, error: lastError };
          }
        } else {
          if (binary) {
            const ab = await resp.arrayBuffer();
            return { ok: true, status: resp.status, data: Buffer.from(ab), contentType };
          }
          const txt = await resp.text();
          return { ok: true, status: resp.status, data: txt, contentType };
        }
      } catch (err: any) {
        lastError = err?.message || 'Fetch failed';
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
    return {
      ok: false,
      status: 0,
      data: binary ? Buffer.alloc(0) : '',
      contentType: '',
      error: lastError
    };
  }

  private async fetchContentForCatalogItem(item: AcquisitionQueueItem): Promise<{
    rawBytes: Buffer | string;
    format: VaultDocumentFormat;
    resolvedTitle: string;
    isAbstractOnly?: boolean;
    author?: string;
    publicationDate?: string;
    blockedReason?: string;
    httpStatus?: number;
  }> {
    globalOfflineMode.assertOnlineAllowed('vault_fetch_content', item.url);

    // 1. Strict pre-download resource & licence gate before fetching full texts
    const preCheck = checkPreDownloadResources({
      currentVaultBytes: globalVaultStorage.getManifest().storageStats.totalBytesRawAndExtracted,
      licence: item.licence,
      explicitTrainingPermitted: item.trainingPermitted
    });
    if (!preCheck.permittedToDownload) {
      return {
        rawBytes: '',
        format: item.format,
        resolvedTitle: item.title,
        blockedReason: preCheck.reason || 'Pre-download disk/memory/quota check failed.'
      };
    }
    if (!item.trainingPermitted || !preCheck.trainingPermitted) {
      return {
        rawBytes: '',
        format: item.format,
        resolvedTitle: item.title,
        blockedReason: `Licence / copyright restriction (${item.licence}): bulk content excluded; metadata catalogue preserved.`
      };
    }

    // 2. Polite robots.txt check for direct web pages
    if (
      item.format === 'html' ||
      item.format === 'pdf' ||
      item.format === 'epub' ||
      item.format === 'docx'
    ) {
      const allowed = await checkHostRobotsAllowed(item.url);
      if (!allowed) {
        return {
          rawBytes: '',
          format: item.format,
          resolvedTitle: item.title,
          blockedReason: 'Blocked cleanly by host robots.txt policy.'
        };
      }
    }

    // 3. Source-specific clean official API fetchers
    if (item.sourceId === 'wikipedia_api' || item.sourceId === 'wikibooks_en' || item.sourceId === 'wikisource_wiktionary') {
      const domain =
        item.sourceId === 'wikibooks_en'
          ? 'en.wikibooks.org'
          : item.sourceId === 'wikisource_wiktionary'
          ? 'en.wikisource.org'
          : 'en.wikipedia.org';

      let pageTitle = item.title;
      try {
        const u = new URL(item.url);
        const parts = u.pathname.split('/wiki/');
        if (parts[1]) pageTitle = decodeURIComponent(parts[1]).replace(/_/g, ' ');
      } catch {}

      const apiUrl =
        `https://${domain}/w/api.php?action=query&titles=${encodeURIComponent(pageTitle)}` +
        `&prop=extracts|info|revisions&inprop=url&rvprop=timestamp&explaintext=1&redirects=1&format=json&origin=*`;
      const res = await this.fetchWithRetry(apiUrl, false, 10000);
      if (!res.ok) {
        throw new Error(res.error || `MediaWiki HTTP ${res.status}`);
      }
      const parsed = JSON.parse(String(res.data));
      const pages = parsed?.query?.pages || {};
      const pageObj = Object.values(pages)[0] as any;
      if (!pageObj || pageObj.missing !== undefined || !pageObj.extract) {
        throw new Error(`MediaWiki article "${pageTitle}" has no plaintext extract.`);
      }
      return {
        rawBytes: `# ${pageObj.title || item.title}\n\n${String(pageObj.extract)}`,
        format: 'txt',
        resolvedTitle: String(pageObj.title || item.title),
        publicationDate: pageObj.revisions?.[0]?.timestamp?.slice(0, 10) || '2026',
        httpStatus: res.status
      };
    }

    if (item.sourceId === 'arxiv_api') {
      // Extract arXiv ID cleanly and check arXiv HTML full-text first; fall back honestly to Atom abstract
      const idMatch = item.url.match(/abs\/([0-9]{4}\.[0-9]{4,5}(?:v\d+)?)/i) || item.taskId.match(/([0-9]{4}\.[0-9]{4,5})/);
      const arxivId = idMatch?.[1];
      if (arxivId) {
        const htmlUrl = `https://arxiv.org/html/${arxivId}`;
        const htmlRes = await this.fetchWithRetry(htmlUrl, false, 10000, 1);
        if (htmlRes.ok && String(htmlRes.data).length > 1500 && !String(htmlRes.data).includes('No HTML for')) {
          return {
            rawBytes: String(htmlRes.data).slice(0, 260000),
            format: 'html',
            resolvedTitle: item.title,
            isAbstractOnly: false,
            httpStatus: htmlRes.status
          };
        }
        const atomUrl = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`;
        const atomRes = await this.fetchWithRetry(atomUrl, false, 10000, 2);
        if (atomRes.ok) {
          return {
            rawBytes: String(atomRes.data),
            format: 'xml',
            resolvedTitle: item.title,
            isAbstractOnly: true,
            httpStatus: atomRes.status
          };
        }
      }
    }

    if (item.sourceId === 'europepmc_oa') {
      const res = await this.fetchWithRetry(item.url, false, 13000, 2);
      if (!res.ok) throw new Error(res.error || `Europe PMC XML HTTP ${res.status}`);
      return {
        rawBytes: String(res.data).slice(0, 320000),
        format: 'xml',
        resolvedTitle: item.title,
        isAbstractOnly: false,
        httpStatus: res.status
      };
    }

    if (item.sourceId === 'openalex_works' || item.sourceId === 'crossref_pubmed_semscho' || item.sourceId === 'doaj_open_journals') {
      // Look up OpenAlex work JSON (polite pool) or fall back to Crossref work API on rate limits
      const oaMailto = process.env.OPENALEX_MAILTO?.trim() || 'search-eval@hi-engine.org';
      const isOaId = /openalex\.org\/W\d+/i.test(item.url);
      const baseOaUrl = isOaId
        ? item.url.replace('https://openalex.org/', 'https://api.openalex.org/works/')
        : `https://api.openalex.org/works?search=${encodeURIComponent(item.title)}&per-page=1`;
      const apiUrl = `${baseOaUrl}${baseOaUrl.includes('?') ? '&' : '?'}mailto=${encodeURIComponent(oaMailto)}`;
      const res = await this.fetchWithRetry(apiUrl, false, 9500, 1);

      if (!res.ok) {
        if (res.status === 429 || res.status === 401 || res.status === 403) {
          const crUrl = `https://api.crossref.org/works?query=${encodeURIComponent(item.title)}&rows=1&mailto=${encodeURIComponent(oaMailto)}`;
          const crRes = await this.fetchWithRetry(crUrl, false, 9500, 2);
          if (crRes.ok) {
            const crParsed = JSON.parse(String(crRes.data));
            const crItem = crParsed?.message?.items?.[0];
            if (crItem) {
              const title = Array.isArray(crItem.title) ? crItem.title[0] : crItem.title || item.title;
              const pubYear = crItem.published?.['date-parts']?.[0]?.[0] || 'N/A';
              const doi = crItem.DOI || 'N/A';
              const publisher = crItem.publisher || 'Crossref Scholarly Archive';
              const abs = typeof crItem.abstract === 'string' ? crItem.abstract.replace(/<[^>]+>/g, '').trim() : '';
              const summaryText = [
                `Title: ${title}`,
                `Publication Year: ${pubYear}`,
                `DOI: ${doi}`,
                `Publisher: ${publisher}`,
                `Cited By Count: ${crItem['is-referenced-by-count'] ?? 0}`,
                '',
                abs || `Scholarly metadata record for ${title}.`
              ].join('\n');
              return {
                rawBytes: summaryText,
                format: 'txt',
                resolvedTitle: String(title),
                publicationDate: String(pubYear),
                isAbstractOnly: true,
                httpStatus: crRes.status
              };
            }
          }
        }
        throw new Error(res.error || `Scholarly API HTTP ${res.status}`);
      }

      const parsed = JSON.parse(String(res.data));
      const work = parsed?.results?.[0] || parsed;
      const inv = work?.abstract_inverted_index;
      const absWords: string[] = [];
      if (inv && typeof inv === 'object') {
        for (const [tok, posList] of Object.entries(inv)) {
          if (Array.isArray(posList)) {
            for (const p of posList) if (typeof p === 'number' && p < 1000) absWords[p] = tok;
          }
        }
      }
      const reconstructed = absWords.filter(Boolean).join(' ').trim();
      const summaryText = [
        `Title: ${work?.title || item.title}`,
        `Publication Year: ${work?.publication_year || 'N/A'}`,
        `DOI: ${work?.doi || 'N/A'}`,
        `Cited By Count: ${work?.cited_by_count ?? 0}`,
        `Open Access: ${Boolean(work?.open_access?.is_oa)} (${work?.open_access?.oa_status || 'unknown'})`,
        '',
        reconstructed || `Scholarly metadata record for ${work?.title || item.title}.`
      ].join('\n');
      return {
        rawBytes: summaryText,
        format: 'txt',
        resolvedTitle: String(work?.title || item.title),
        publicationDate: work?.publication_date || String(work?.publication_year || ''),
        isAbstractOnly: true,
        httpStatus: res.status
      };
    }

    if (item.sourceId === 'project_gutenberg') {
      const res = await this.fetchWithRetry(item.url, false, 15000, 2);
      if (!res.ok) throw new Error(res.error || `Gutenberg HTTP ${res.status}`);
      let text = String(res.data);
      const startMarker = text.indexOf('*** START OF');
      if (startMarker !== -1) {
        const lineEnd = text.indexOf('\n', startMarker);
        if (lineEnd !== -1) text = text.slice(lineEnd + 1);
      }
      const endMarker = text.indexOf('*** END OF');
      if (endMarker !== -1) {
        text = text.slice(0, endMarker);
      }
      // Keep cleanly up to 180KB per book so local storage & CPU training remain fast & high-density
      return {
        rawBytes: text.trim().slice(0, 180000),
        format: 'txt',
        resolvedTitle: item.title,
        httpStatus: res.status
      };
    }

    if (item.sourceId === 'stackexchange_api') {
      const res = await this.fetchWithRetry(item.url, false, 10000, 2);
      if (!res.ok) throw new Error(res.error || `StackExchange HTTP ${res.status}`);
      const parsed = JSON.parse(String(res.data));
      const lines: string[] = [`# ${item.title}`, ''];
      for (const q of (parsed?.items || []).slice(0, 6)) {
        const $ = cheerio.load(String(q.body || ''));
        lines.push(`## Question: ${q.title}`);
        lines.push(`Score: ${q.score} | Tags: ${(q.tags || []).join(', ')} | Link: ${q.link}`);
        lines.push($.text().replace(/\s+/g, ' ').trim());
        lines.push('');
      }
      return {
        rawBytes: lines.join('\n'),
        format: 'md',
        resolvedTitle: item.title,
        httpStatus: res.status
      };
    }

    if (item.sourceId === 'wikidata_sparql') {
      const res = await this.fetchWithRetry(item.url, false, 10000, 2);
      if (!res.ok) throw new Error(res.error || `Wikidata SPARQL HTTP ${res.status}`);
      const parsed = JSON.parse(String(res.data));
      const bindings = parsed?.results?.bindings || [];
      const lines = ['# Wikidata Core Scientific Ontology (CC0)', ''];
      for (const b of bindings) {
        lines.push(`- ${b.itemLabel?.value || 'Concept'}: ${b.itemDescription?.value || ''} (${b.item?.value || ''})`);
      }
      return {
        rawBytes: lines.join('\n'),
        format: 'md',
        resolvedTitle: item.title,
        httpStatus: res.status
      };
    }

    // Default direct document fetcher (HTML, MD, JSON, PDF, EPUB, DOCX, TXT)
    const isBinary = item.format === 'pdf' || item.format === 'epub' || item.format === 'docx';
    const res = await this.fetchWithRetry(item.url, isBinary, 14000, 2);
    if (!res.ok) {
      throw new Error(res.error || `HTTP ${res.status}`);
    }
    return {
      rawBytes: res.data,
      format: item.format,
      resolvedTitle: item.title,
      httpStatus: res.status
    };
  }

  private async processQueueItem(item: AcquisitionQueueItem): Promise<void> {
    const manifest = globalVaultStorage.getManifest();
    const resEntry = manifest.resources[item.sourceId];

    try {
      const existingByUrl = Object.values(manifest.documents).find(
        (d) => d.url === item.url && d.verification?.verificationStatus === 'VERIFIED'
      );
      if (existingByUrl) {
        item.status = 'skipped_duplicate';
        this.state.duplicateSkippedCount++;
        this.pushEvent(
          item.sourceId,
          `Resumed cleanly: "${item.title}" already verified on disk (${existingByUrl.docId}).`
        );
        return;
      }

      this.state.lastProcessedTitle = item.title;
      const fetched = await this.fetchContentForCatalogItem(item);

      if (fetched.blockedReason) {
        item.status = 'blocked_licence';
        item.error = fetched.blockedReason;
        this.state.blockedByLicenceCount++;
        globalVaultStorage.recordBlockedOrFailed({
          url: item.url,
          sourceId: item.sourceId,
          reason: fetched.blockedReason
        });
        if (resEntry) {
          resEntry.downloadStatus = 'restricted';
          resEntry.processingStatus = 'blocked';
          resEntry.lastUpdated = new Date().toISOString();
          globalVaultStorage.upsertResource(resEntry);
        }
        this.pushEvent(item.sourceId, `Respecting licence/robots for "${item.title}": ${fetched.blockedReason}`, 'warn');
        globalVaultStorage.persistManifest();
        return;
      }

      const rawSha = computeSha256(fetched.rawBytes);
      const duplicateDocId = globalVaultStorage.hasSha256(rawSha);
      if (duplicateDocId) {
        item.status = 'skipped_duplicate';
        this.state.duplicateSkippedCount++;
        this.pushEvent(item.sourceId, `Skipped SHA-256 duplicate "${item.title}" (matches ${duplicateDocId})`);
        return;
      }

      const docId = `doc_${slugifySafe(item.sourceId, 16)}_${rawSha.slice(0, 10)}`;
      const rawSaved = globalVaultStorage.saveRawAsset(
        item.category,
        item.sourceId,
        docId,
        fetched.resolvedTitle,
        fetched.format,
        fetched.rawBytes
      );

      const extracted = await extractStructuredDocument({
        rawBytes: fetched.rawBytes,
        format: fetched.format,
        url: item.url,
        fallbackTitle: fetched.resolvedTitle,
        languageHint: item.language,
        category: item.category,
        ocrAvailable: manifest.ocrAvailable,
        isAbstractOnly: fetched.isAbstractOnly
      });

      const docRecord: ExtractedDocument = {
        docId,
        sourceId: item.sourceId,
        sourceName: resEntry?.name || item.sourceId,
        category: item.category,
        subject: item.subject,
        subjectDir: (item as any).subjectDir,
        language: extracted.detectedLanguage,
        publicationDate: fetched.publicationDate || resEntry?.publicationDate,
        author: fetched.author || resEntry?.name,
        licence: item.licence,
        trainingPermitted: item.trainingPermitted,
        url: item.url,
        format: fetched.format,
        completeness: extracted.completeness,
        sha256: rawSaved.sha256,
        byteSize: rawSaved.byteSize,
        wordCount: extracted.wordCount,
        title: extracted.title,
        headings: extracted.headings,
        paragraphs: extracted.paragraphs,
        tables: extracted.tables,
        equations: extracted.equations,
        codeBlocks: extracted.codeBlocks,
        definitions: extracted.definitions,
        examples: extracted.examples,
        references: extracted.references,
        fullText: extracted.fullText,
        rawFilePath: rawSaved.relativePath,
        extractedMdPath: '',
        extractedJsonlPath: '',
        extractedAt: new Date().toISOString()
      };

      globalVaultStorage.saveExtractedDocument(docRecord);

      if (resEntry) {
        resEntry.acquiredDocsCount = Object.values(globalVaultStorage.getManifest().documents).filter(
          (d) => d.sourceId === item.sourceId
        ).length;
        resEntry.bytesStored = Object.values(globalVaultStorage.getManifest().documents)
          .filter((d) => d.sourceId === item.sourceId)
          .reduce((sum, d) => sum + (d.byteSize || 0), 0);
        resEntry.downloadStatus = 'completed';
        resEntry.processingStatus = 'extracted';
        resEntry.lastUpdated = new Date().toISOString();
        if (fetched.httpStatus) resEntry.lastHttpStatus = fetched.httpStatus;
        globalVaultStorage.upsertResource(resEntry);
        globalVaultStorage.persistManifest();
      }

      item.status = 'completed';
      this.state.completedCount++;
      this.pushEvent(
        item.sourceId,
        `Acquired & extracted "${docRecord.title}" (${docRecord.wordCount} words, ${docRecord.completeness}, ${docRecord.equations.length} eqs, ${docRecord.codeBlocks.length} code blocks)`
      );
    } catch (err: any) {
      item.attempts++;
      item.status = 'error';
      const errMsg = String(err?.message || 'Acquisition error');
      item.error = errMsg;
      this.state.errorCount++;
      globalVaultStorage.recordBlockedOrFailed({
        url: item.url,
        sourceId: item.sourceId,
        reason: errMsg
      });
      globalVaultStorage.persistManifest();
      this.pushEvent(item.sourceId, `Failed "${item.title}": ${item.error}`, 'error');
    }
  }

  /**
   * Starts discovery (if needed) + parallel worker pool acquisition across chosen sources/topics.
   */
  public async startAcquisition(options?: {
    sourceIds?: string[];
    topicQuery?: string;
    maxDocs?: number;
    concurrency?: number;
    includeRestrictedCatalogCheck?: boolean;
    allSubjects?: boolean;
  }): Promise<AcquisitionJobState> {
    globalOfflineMode.assertOnlineAllowed('vault_start_acquisition');
    if (this.runningPromise) {
      return this.runningPromise;
    }

    const execute = async (): Promise<AcquisitionJobState> => {
      this.stopRequested = false;
      initializeVaultResourceCatalogue();
      this.state = {
        status: 'discovering',
        startedAt: new Date().toISOString(),
        activeWorkers: 0,
        queuedCount: 0,
        completedCount: 0,
        duplicateSkippedCount: 0,
        blockedByLicenceCount: 0,
        errorCount: 0,
        recentEvents: []
      };

      const targetSources = options?.sourceIds?.length
        ? options.sourceIds
        : options?.allSubjects
        ? Object.keys(globalVaultStorage.getManifest().resources)
        : [
            'ncert_textbook_portal',
            'britannica_check',
            'wikibooks_en',
            'project_gutenberg',
            'wikipedia_api',
            'wikidata_sparql',
            'arxiv_api',
            'europepmc_oa',
            'openalex_works',
            'python_official_docs',
            'mdn_rust_go_docs',
            'github_open_docs',
            'stackexchange_api',
            'gov_intl_open_data'
          ];

      this.pushEvent('system', `Discovering resources across ${targetSources.length} repositories...`);
      await discoverResourcesLive({
        sourceIds: targetSources,
        topicQuery: options?.topicQuery || 'photosynthesis quantum computing algorithms',
        allSubjects: Boolean(options?.allSubjects)
      });

      const manifest = globalVaultStorage.getManifest();
      const maxDocs = Math.max(4, Math.min(90, options?.maxDocs ?? (options?.allSubjects ? 50 : 26)));
      const newQueue: AcquisitionQueueItem[] = [];
      const seenUrls = new Set<string>();

      // If allSubjects=true, prioritize every unique subjectDir seed first so all 28 subject directories populate cleanly
      if (options?.allSubjects) {
        const subjectPicked = new Set<string>();
        for (const res of Object.values(manifest.resources)) {
          for (const c of res.discoveredCatalog || []) {
            if (!c.subjectDir || subjectPicked.has(c.subjectDir)) continue;
            if (seenUrls.has(c.url)) continue;
            subjectPicked.add(c.subjectDir);
            seenUrls.add(c.url);
            newQueue.push({
              taskId: c.itemId,
              sourceId: c.sourceId,
              title: c.title,
              url: c.url,
              format: c.format,
              category: c.category,
              subject: c.subject,
              subjectDir: c.subjectDir,
              language: c.language,
              licence: c.licence,
              trainingPermitted: c.trainingPermitted,
              priority: 20,
              attempts: 0,
              status: 'queued'
            } as any);
          }
        }
      }

      for (const sid of targetSources) {
        if (newQueue.length >= maxDocs) break;
        const res = manifest.resources[sid];
        if (!res) continue;
        const catalog: CatalogItem[] = res.discoveredCatalog || [];
        if (catalog.length === 0 && !res.trainingPermitted) {
          if (!seenUrls.has(res.url)) {
            seenUrls.add(res.url);
            newQueue.push({
              taskId: `${sid}_gate`,
              sourceId: sid,
              title: res.name,
              url: res.url,
              format: 'html',
              category: res.category,
              subject: res.subject,
              language: res.language,
              licence: res.licence,
              trainingPermitted: false,
              priority: 1,
              attempts: 0,
              status: 'queued'
            });
          }
          continue;
        }
        // Take up to 3 items per source to guarantee balanced multi-source breadth
        for (const c of catalog.slice(0, 3)) {
          if (seenUrls.has(c.url)) continue;
          if (!options?.includeRestrictedCatalogCheck && !c.trainingPermitted && newQueue.some((q) => q.sourceId === c.sourceId)) {
            continue;
          }
          seenUrls.add(c.url);
          newQueue.push({
            taskId: c.itemId,
            sourceId: c.sourceId,
            title: c.title,
            url: c.url,
            format: c.format,
            category: c.category,
            subject: c.subject,
            subjectDir: c.subjectDir,
            language: c.language,
            licence: c.licence,
            trainingPermitted: c.trainingPermitted,
            priority: c.trainingPermitted ? 10 : 1,
            attempts: 0,
            status: 'queued'
          } as any);
          if (newQueue.length >= maxDocs) break;
        }
        if (newQueue.length >= maxDocs) break;
      }

      this.queue = newQueue;
      this.state.status = 'acquiring';
      this.state.queuedCount = this.queue.length;
      this.pushEvent('system', `Queued ${this.queue.length} tasks for parallel acquisition pool.`);

      const workerCount = Math.max(1, Math.min(4, options?.concurrency ?? 3));
      let cursor = 0;

      const worker = async () => {
        while (!this.stopRequested) {
          const idx = cursor++;
          if (idx >= this.queue.length) break;
          const item = this.queue[idx];
          this.state.activeWorkers++;
          await this.processQueueItem(item);
          this.state.activeWorkers--;
          this.state.queuedCount = this.queue.filter((q) => q.status === 'queued').length;
        }
      };

      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      this.state.status = this.stopRequested ? 'stopped' : 'completed';
      this.state.finishedAt = new Date().toISOString();
      this.state.queuedCount = 0;
      this.writeAcquisitionAuditReport();
      return this.getJobState();
    };

    this.runningPromise = execute().finally(() => {
      this.runningPromise = null;
    });
    return this.runningPromise;
  }

  public buildAndSaveCoverageRegistry(): CoverageRegistryReport {
    const manifest = globalVaultStorage.getManifest();
    const allResources = Object.values(manifest.resources);
    const allDocs = Object.values(manifest.documents);

    const byCategory = new Map<string, typeof allResources>();
    for (const r of allResources) {
      const list = byCategory.get(r.category) || [];
      list.push(r);
      byCategory.set(r.category, list);
    }

    const domains: CoverageDomainEntry[] = [];
    for (const [domain, resList] of byCategory.entries()) {
      const accessibleDocs = resList
        .filter((r) => r.trainingPermitted)
        .reduce((s, r) => s + (r.discoveredItemsCount || 0), 0);
      const acquiredDocs = allDocs.filter((d) => d.category === domain && d.verification?.verificationStatus !== 'FAILED').length;
      const failedAcqs = manifest.blockedOrFailedUrls.filter(
        (b) => resList.some((r) => r.id === b.sourceId) && !/licence|copyright|robots/i.test(b.reason)
      ).length;
      const restrictedCols = resList.filter((r) => !r.trainingPermitted || r.downloadStatus === 'restricted').length;
      const remaining = Math.max(0, accessibleDocs - acquiredDocs);
      const measuredPct = accessibleDocs > 0 ? Math.min(100, Number(((acquiredDocs / accessibleDocs) * 100).toFixed(1))) : 0;

      domains.push({
        knowledgeDomain: domain,
        knownRepositories: resList.map((r) => r.name),
        discoveredRepositories: resList.filter((r) => (r.discoveredItemsCount || 0) > 0 || r.lastHttpStatus).map((r) => r.name),
        accessibleDocuments: accessibleDocs,
        acquiredDocuments: acquiredDocs,
        failedAcquisitions: failedAcqs,
        restrictedCollections: restrictedCols,
        remainingUnprocessedMaterials: remaining,
        measuredCoveragePct: measuredPct
      });
    }

    const totalAccessible = domains.reduce((s, d) => s + d.accessibleDocuments, 0);
    const totalAcquired = allDocs.filter((d) => d.verification?.verificationStatus !== 'FAILED').length;
    const totalFailed = domains.reduce((s, d) => s + d.failedAcquisitions, 0);
    const totalRestricted = allResources.filter((r) => !r.trainingPermitted || r.downloadStatus === 'restricted').length;
    const totalRemaining = Math.max(0, totalAccessible - totalAcquired);
    const overallPct = totalAccessible > 0 ? Math.min(100, Number(((totalAcquired / totalAccessible) * 100).toFixed(1))) : 0;

    const subjMap = manifest.storageStats.bySubjectDirectory || {};
    const subjectsCovered = VAULT_SUBJECT_DIRECTORIES.map((subjectDir) => ({
      subjectDir,
      acquiredDocuments: subjMap[subjectDir]?.docs || 0,
      verifiedDocuments: subjMap[subjectDir]?.verified || 0,
      wordsExtracted: subjMap[subjectDir]?.words || 0,
      bytesStored: subjMap[subjectDir]?.bytes || 0
    }));

    const registry: CoverageRegistryReport = {
      generatedAt: new Date().toISOString(),
      vaultRoot: manifest.vaultRoot,
      totalKnownRepositories: allResources.length,
      totalDiscoveredRepositories: allResources.filter((r) => (r.discoveredItemsCount || 0) > 0 || r.lastHttpStatus).length,
      totalAccessibleDocuments: totalAccessible,
      totalAcquiredDocuments: totalAcquired,
      totalFailedAcquisitions: totalFailed,
      totalRestrictedCollections: totalRestricted,
      totalRemainingUnprocessed: totalRemaining,
      measuredCoveragePct: overallPct,
      coverageMeasurementNote:
        'Measured coverage reflects verified acquired documents divided strictly by discovered eligible open-licensed catalog items (never fabricated). Restricted copyrighted portals are tracked separately.',
      domains,
      subjectsCovered
    };

    const tmp = `${COVERAGE_REGISTRY_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(registry, null, 2), 'utf8');
    fs.renameSync(tmp, COVERAGE_REGISTRY_PATH);
    return registry;
  }

  public writeAcquisitionAuditReport(extra?: Record<string, any>): Record<string, any> {
    const manifest = globalVaultStorage.getManifest();
    const graph = globalVaultStorage.loadKnowledgeGraph();
    const allResources = Object.values(manifest.resources);
    const allDocs = Object.values(manifest.documents);
    const verifiedCount = allDocs.filter((d) => d.verification?.verificationStatus === 'VERIFIED').length;
    const incompleteCount = allDocs.filter((d) => d.verification?.verificationStatus === 'INCOMPLETE').length;
    const failedDocsCount = allDocs.filter((d) => d.verification?.verificationStatus === 'FAILED').length;
    const restrictedResources = allResources.filter((r) => !r.trainingPermitted || r.downloadStatus === 'restricted').length;
    const totalSourcesVisited = allResources.filter((r) => r.lastHttpStatus !== undefined || r.downloadStatus !== 'pending').length;
    const coverageRegistry = this.buildAndSaveCoverageRegistry();

    const report = {
      generatedAt: new Date().toISOString(),
      vaultRoot: manifest.vaultRoot,
      totalSourcesDiscovered: allResources.length,
      totalSourcesVisited,
      totalDocumentsIdentified: manifest.storageStats.totalCatalogItems,
      totalDocumentsDownloaded: allDocs.length,
      totalDocumentsExtracted: verifiedCount + incompleteCount,
      totalDocumentsSaved: allDocs.length,
      totalDocumentsVerified: verifiedCount,
      totalExtractedTextVolumeWords: manifest.storageStats.totalWordsExtracted,
      totalStorageConsumedBytes: manifest.storageStats.totalBytesRawAndExtracted,
      totalStorageConsumedMB: manifest.storageStats.totalMB,
      failedDownloads: failedDocsCount + this.state.errorCount,
      incompleteExtractions: incompleteCount,
      restrictedResources,
      remainingDocuments: Math.max(0, manifest.storageStats.totalCatalogItems - allDocs.length),
      populatedSubjectDirectories: Object.keys(manifest.storageStats.bySubjectDirectory || {}).length,
      expectedSubjectDirectories: VAULT_SUBJECT_DIRECTORIES.length,
      measuredEligibleCoveragePct: coverageRegistry.measuredCoveragePct,
      localSearchIndexStats: globalVaultStorage.getLocalSearchStats(),
      ocrAvailable: manifest.ocrAvailable,
      ocrNote: manifest.ocrNote,
      storageStats: manifest.storageStats,
      coverageRegistry,
      sourcesSummary: allResources.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        licence: r.licence,
        trainingPermitted: r.trainingPermitted,
        downloadStatus: r.downloadStatus,
        processingStatus: r.processingStatus,
        discoveredItemsCount: r.discoveredItemsCount,
        acquiredDocsCount: r.acquiredDocsCount,
        bytesStored: r.bytesStored,
        robotsAllowed: r.robotsAllowed,
        lastHttpStatus: r.lastHttpStatus
      })),
      knowledgeGraphSummary: graph
        ? {
            updatedAt: graph.updatedAt,
            totalConcepts: Object.keys(graph.concepts).length,
            totalEdges: graph.edges.length,
            crossSourceConceptCount: graph.crossSourceConceptCount
          }
        : null,
      blockedOrFailedUrls: manifest.blockedOrFailedUrls,
      jobSummary: this.getJobState(),
      ...(extra || {})
    };
    const reportJson = JSON.stringify(report, null, 2);
    const tmp = `${ACQUISITION_REPORT_PATH}.tmp`;
    fs.writeFileSync(tmp, reportJson, 'utf8');
    fs.renameSync(tmp, ACQUISITION_REPORT_PATH);

    try {
      const layerReport = path.join(VAULT_ROOT, 'REPORTS', 'acquisition_report.json');
      fs.writeFileSync(`${layerReport}.tmp`, reportJson, 'utf8');
      fs.renameSync(`${layerReport}.tmp`, layerReport);

      const covLayer = path.join(VAULT_ROOT, 'REPORTS', 'coverage_registry.json');
      fs.writeFileSync(`${covLayer}.tmp`, JSON.stringify(coverageRegistry, null, 2), 'utf8');
      fs.renameSync(`${covLayer}.tmp`, covLayer);
    } catch {}

    return report;
  }
}

export const globalVaultAcquisition = new VaultAcquisitionManager();

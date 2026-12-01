/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Discovery — Multi-Source Visual Exploration & Vision Intelligence Service
 *
 * Aggregates genuine, legally accessible image providers:
 *   1. Wikimedia Commons (API — CC / Public Domain, full attribution & dimensions)
 *   2. Openverse (API — Creative Commons cross-repository search)
 *   3. NASA Image & Video Library (API — Public Domain space, Earth, aero, climate)
 *   4. Wikipedia Encyclopedic Media (API — high-precision subject imagery + context)
 *   5. Unsplash / Pexels / Pixabay (optional official APIs; honestly report unconfigured if keys missing)
 *
 * Also integrates HI-Optical Vision (pure pixel/sharp structural & perceptual analysis):
 *   - Real resolution, luminance, RMS/Michelson contrast, Sobel sharpness, entropy, dominant palette
 *   - Two-image pixel SSIM, PSNR, and perceptual layout comparison (zero Gemini dependency)
 */

import sharp from 'sharp';
import { safeFetchJson } from '../utils/safeFetchJson';
import { EngineDiagnosticError } from './unifiedModelClient';
import {
  analyzeImageOpticalMetrics,
  computeImageSimilarityMetrics,
  computePerceptualImageSignature,
  comparePerceptualDiversity,
  RgbaImageBuffer
} from './hiImageCodecAndOps';

export interface DiscoveryImageItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  thumbnailUrl: string;
  originalUrl: string;
  sourcePageUrl: string;
  sourceId: 'wikimedia' | 'openverse' | 'nasa' | 'wikipedia' | 'unsplash' | 'pexels' | 'pixabay';
  sourceName: string;
  creator: string;
  license: string;
  licenseUrl?: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  orientation: 'landscape' | 'portrait' | 'square';
  publishedAt?: string;
  tags: string[];
  relevanceScore: number;
}

export interface DiscoveryProviderStatus {
  id: string;
  name: string;
  configured: boolean;
  status: 'ok' | 'empty' | 'error' | 'unconfigured' | 'skipped';
  resultCount: number;
  latencyMs: number;
  httpStatus?: number;
  error?: string;
  note?: string;
}

export interface DiscoverySearchOptions {
  source?: string;
  orientation?: 'all' | 'landscape' | 'portrait' | 'square';
  license?: 'all' | 'public_domain' | 'cc';
  limit?: number;
}

export interface DiscoverySearchResponse {
  query: string;
  understoodQuery: string;
  categoryHint: string;
  keywords: string[];
  images: DiscoveryImageItem[];
  totalCount: number;
  duplicatesRemoved: number;
  relatedConcepts: string[];
  providers: DiscoveryProviderStatus[];
  latencyMs: number;
  visionAvailable: boolean;
}

export interface VisionAnalysisResult {
  description: string;
  identifiedObjects: Array<{ name: string; detail: string }>;
  sceneUnderstanding: {
    setting: string;
    composition: string;
    lightingAndColor: string;
    visualPerspective: string;
  };
  educationalExplanation: string;
  similarVisualConcepts: string[];
  modelUsed: string;
}

export interface VisionComparisonResult {
  summary: string;
  similarities: string[];
  differences: string[];
  visualStyleComparison: string;
  educationalSynthesis: string;
  followUpQueries: string[];
  modelUsed: string;
}

const discoveryCache = new Map<string, { data: DiscoverySearchResponse; expiry: number }>();
const DISCOVERY_CACHE_TTL_MS = 1000 * 60 * 15;

const NATURAL_VISUAL_PREFIX_RX =
  /^(?:please\s+)?(?:can\s+you\s+|could\s+you\s+)?(?:show\s+(?:me\s+)?|find\s+(?:me\s+)?|search\s+(?:for\s+)?|explore\s+|display\s+|get\s+(?:me\s+)?|look\s+up\s+|browse\s+)?(?:some\s+|high[- ]resolution\s+|hd\s+|real\s+|scientific\s+|clear\s+)?(?:different\s+types\s+of\s+|types\s+of\s+|examples\s+of\s+|images?\s+of\s+|pictures?\s+of\s+|photos?\s+of\s+|photographs?\s+of\s+|illustrations?\s+of\s+|diagrams?\s+of\s+|designs?\s+of\s+|visuals?\s+of\s+)?/i;

const TRAILING_VISUAL_FILLER_RX = /\s+(?:images?|pictures?|photos?|photographs?|designs?|diagrams?|wallpaper|wallpapers)\s*$/i;

export function understandVisualQuery(rawQuery: string): {
  understoodQuery: string;
  keywords: string[];
  categoryHint: string;
  extraConcepts: string[];
} {
  const cleaned = (rawQuery || '').trim().replace(/[?!.]+$/g, '').replace(/\s+/g, ' ');
  let stripped = cleaned.replace(NATURAL_VISUAL_PREFIX_RX, '').trim();
  if (stripped.length < 3) stripped = cleaned;
  // Remove trailing "images/pictures" only if core words remain
  const withoutTrailing = stripped.replace(TRAILING_VISUAL_FILLER_RX, '').trim();
  const understoodQuery = withoutTrailing.length >= 3 ? withoutTrailing : stripped;

  const lower = cleaned.toLowerCase();
  const stopWords = new Set([
    'show', 'me', 'find', 'explore', 'images', 'image', 'pictures', 'picture',
    'photos', 'photo', 'different', 'types', 'of', 'the', 'and', 'for', 'with', 'in', 'designs'
  ]);
  const keywords = understoodQuery
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));

  let categoryHint = 'Visual Exploration';
  const extraConcepts: string[] = [];

  if (/saturn|planet|galaxy|nebula|cosmos|jupiter|mars|telescope|space|moon|solar system/i.test(lower)) {
    categoryHint = 'Astronomy & Space';
    extraConcepts.push(`${understoodQuery} Cassini telescope`, `${understoodQuery} high resolution space`);
  } else if (/heart|cell|microscop|biology|anatomy|brain|dna|organ|neuron|plant cell/i.test(lower)) {
    categoryHint = 'Biology & Microscopy';
    extraConcepts.push(`${understoodQuery} anatomy diagram`, `${understoodQuery} scientific illustration`);
  } else if (/architect|temple|fort|palace|building|city|monument|heritage|ancient|futuristic/i.test(lower)) {
    categoryHint = 'Architecture & Design';
    extraConcepts.push(`${understoodQuery} architectural detail`, `${understoodQuery} exterior structure`);
  } else if (/electric|car|vehicle|aircraft|airplane|jet|aviation|rocket|train|transport/i.test(lower)) {
    categoryHint = 'Engineering & Mobility';
    extraConcepts.push(`${understoodQuery} engineering`, `${understoodQuery} modern design`);
  } else if (/solar|wind|energy|turbine|photovoltaic|power|climate|renewable/i.test(lower)) {
    categoryHint = 'Clean Energy & Systems';
    extraConcepts.push(`${understoodQuery} photovoltaic installation`, `${understoodQuery} renewable infrastructure`);
  } else if (/ocean|marine|whale|coral|fish|sea|shark|turtle|dolphin/i.test(lower)) {
    categoryHint = 'Marine & Earth Science';
    extraConcepts.push(`${understoodQuery} underwater photography`, `${understoodQuery} reef ecosystem`);
  } else if (/quantum|computer|chip|processor|circuit|qubit|robot|ai/i.test(lower)) {
    categoryHint = 'Quantum & Computing';
    extraConcepts.push(`${understoodQuery} dilution refrigerator`, `${understoodQuery} hardware architecture`);
  }

  return { understoodQuery, keywords, categoryHint, extraConcepts };
}

function stripHtmlTags(raw: string): string {
  return (raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyOrientation(w?: number, h?: number): 'landscape' | 'portrait' | 'square' {
  if (!w || !h) return 'landscape';
  const ratio = w / h;
  if (ratio > 1.15) return 'landscape';
  if (ratio < 0.87) return 'portrait';
  return 'square';
}

function isSupportedImageAssetUrl(url: string): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (/\.(pdf|djvu|ogg|ogv|webm|mp4|mp3|wav|flac|tif|tiff|stl|xcf)$/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
  } catch {
    return false;
  }
  return true;
}

function canonicalImageDedupeKey(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    let path = u.pathname.toLowerCase();
    // Collapse Wikimedia thumb paths e.g. /wikipedia/commons/thumb/a/ab/Foo.jpg/800px-Foo.jpg -> foo.jpg
    if (u.hostname.includes('wikimedia.org')) {
      const lastSeg = path.split('/').filter(Boolean).pop() || path;
      return `wikimedia:${lastSeg.replace(/^\d+px-/, '')}`;
    }
    path = path.replace(/\/+$/, '');
    return `${u.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return rawUrl.toLowerCase().trim();
  }
}

function computeImageRelevance(
  item: { title: string; description: string; tags: string[]; width?: number; height?: number },
  understoodQuery: string,
  keywords: string[]
): number {
  const titleLower = item.title.toLowerCase();
  const hay = `${titleLower} ${item.description.toLowerCase()} ${item.tags.join(' ').toLowerCase()}`;
  let score = 0.25;

  if (understoodQuery.length >= 3 && titleLower.includes(understoodQuery.toLowerCase())) {
    score += 0.35;
  }

  let matchedKw = 0;
  for (const kw of keywords) {
    if (titleLower.includes(kw)) {
      score += 0.14;
      matchedKw++;
    } else if (hay.includes(kw)) {
      score += 0.08;
      matchedKw++;
    }
  }

  if (keywords.length > 0 && matchedKw === 0) {
    score -= 0.18;
  }

  if ((item.width || 0) >= 600 && (item.height || 0) >= 400) {
    score += 0.1;
  }
  if ((item.width || 0) > 0 && (item.width || 0) < 160) {
    score -= 0.25;
  }

  return Math.max(0.05, Math.min(1, Number(score.toFixed(4))));
}

async function fetchWikimediaCommonsImages(
  query: string,
  limit = 16
): Promise<{ items: DiscoveryImageItem[]; status: DiscoveryProviderStatus }> {
  const t0 = performance.now();
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&prop=imageinfo` +
    `&iiprop=url|size|extmetadata|mime&iiurlwidth=900&format=json&origin=*&gsrlimit=${limit}`;

  const res = await safeFetchJson<any>(
    url,
    { headers: { Accept: 'application/json', 'User-Agent': 'HI-Discovery-Engine/3.0' } },
    7000,
    { retries: 1, retryDelayMs: 200, providerName: 'WikimediaCommons' }
  );
  const latencyMs = Math.round(performance.now() - t0);

  if (!res.ok) {
    return {
      items: [],
      status: {
        id: 'wikimedia',
        name: 'Wikimedia Commons',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs,
        httpStatus: res.status,
        error: res.error || 'Wikimedia Commons request failed'
      }
    };
  }

  const pages = res.data?.query?.pages || {};
  const items: DiscoveryImageItem[] = [];

  for (const pageId of Object.keys(pages)) {
    const page = pages[pageId];
    const info = page?.imageinfo?.[0];
    if (!info) continue;

    const thumbUrl = String(info.thumburl || info.url || '');
    const originalUrl = String(info.url || thumbUrl);
    const mime = String(info.mime || '');
    if (!isSupportedImageAssetUrl(thumbUrl)) continue;
    if (mime && !/^image\/(jpeg|jpg|png|webp|gif|svg\+xml)$/i.test(mime)) continue;

    const width = Number(info.thumbwidth || info.width || 0) || undefined;
    const height = Number(info.thumbheight || info.height || 0) || undefined;
    if (width && width < 140) continue;

    const cleanTitle = String(page.title || '')
      .replace(/^File:/i, '')
      .replace(/\.[a-zA-Z0-9]+$/, '')
      .replace(/_/g, ' ')
      .trim();

    const ext = info.extmetadata || {};
    const rawDesc = stripHtmlTags(ext.ImageDescription?.value || ext.ObjectName?.value || '');
    const creator = stripHtmlTags(ext.Artist?.value || ext.Credit?.value || '') || 'Wikimedia Contributor';
    const license = stripHtmlTags(ext.LicenseShortName?.value || '') || 'Creative Commons / Free License';
    const licenseUrl = ext.LicenseUrl?.value ? String(ext.LicenseUrl.value) : undefined;
    const publishedAt = ext.DateTimeOriginal?.value
      ? stripHtmlTags(ext.DateTimeOriginal.value).slice(0, 24)
      : undefined;
    const categories = ext.Categories?.value
      ? String(ext.Categories.value)
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

    items.push({
      id: `wm_${pageId}`,
      title: cleanTitle || query,
      description: rawDesc || `Educational visual media from Wikimedia Commons for "${query}".`,
      imageUrl: thumbUrl,
      thumbnailUrl: thumbUrl,
      originalUrl,
      sourcePageUrl: String(info.descriptionurl || originalUrl),
      sourceId: 'wikimedia',
      sourceName: 'Wikimedia Commons',
      creator: creator.slice(0, 80),
      license,
      licenseUrl,
      width,
      height,
      aspectRatio: width && height ? Number((width / height).toFixed(2)) : undefined,
      orientation: classifyOrientation(width, height),
      publishedAt,
      tags: categories.length > 0 ? categories : cleanTitle.toLowerCase().split(/\s+/).slice(0, 5),
      relevanceScore: 0.75
    });
  }

  return {
    items,
    status: {
      id: 'wikimedia',
      name: 'Wikimedia Commons',
      configured: true,
      status: items.length > 0 ? 'ok' : 'empty',
      resultCount: items.length,
      latencyMs,
      httpStatus: res.status
    }
  };
}

async function fetchOpenverseImages(
  query: string,
  limit = 16
): Promise<{ items: DiscoveryImageItem[]; status: DiscoveryProviderStatus }> {
  const t0 = performance.now();
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${limit}`;
  const res = await safeFetchJson<any>(
    url,
    { headers: { Accept: 'application/json', 'User-Agent': 'HI-Discovery-Engine/3.0' } },
    7500,
    { retries: 1, retryDelayMs: 250, providerName: 'Openverse' }
  );
  const latencyMs = Math.round(performance.now() - t0);

  if (!res.ok) {
    return {
      items: [],
      status: {
        id: 'openverse',
        name: 'Openverse Commons',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs,
        httpStatus: res.status,
        error: res.error || 'Openverse API request failed'
      }
    };
  }

  const results = Array.isArray(res.data?.results) ? res.data.results : [];
  const items: DiscoveryImageItem[] = [];

  for (const r of results) {
    const thumb = String(r.thumbnail || r.url || '').trim();
    const orig = String(r.url || thumb).trim();
    if (!isSupportedImageAssetUrl(thumb) && !isSupportedImageAssetUrl(orig)) continue;

    const width = Number(r.width) || undefined;
    const height = Number(r.height) || undefined;
    const tags = Array.isArray(r.tags)
      ? r.tags.map((t: any) => String(t?.name || '')).filter(Boolean).slice(0, 6)
      : [];
    const licCode = String(r.license || 'cc').toUpperCase();
    const licVer = r.license_version ? ` ${r.license_version}` : '';

    items.push({
      id: `ov_${r.id}`,
      title: String(r.title || query).trim(),
      description:
        String(r.attribution || '').trim() ||
        `Open-licensed image indexed by Openverse from ${r.source || 'commons'}.`,
      imageUrl: isSupportedImageAssetUrl(thumb) ? thumb : orig,
      thumbnailUrl: isSupportedImageAssetUrl(thumb) ? thumb : orig,
      originalUrl: isSupportedImageAssetUrl(orig) ? orig : thumb,
      sourcePageUrl: String(r.foreign_landing_url || orig),
      sourceId: 'openverse',
      sourceName: `Openverse (${r.source || 'CC'})`,
      creator: String(r.creator || 'Openverse Contributor').slice(0, 80),
      license: `${licCode}${licVer}`,
      licenseUrl: r.license_url ? String(r.license_url) : undefined,
      width,
      height,
      aspectRatio: width && height ? Number((width / height).toFixed(2)) : undefined,
      orientation: classifyOrientation(width, height),
      tags,
      relevanceScore: 0.78
    });
  }

  return {
    items,
    status: {
      id: 'openverse',
      name: 'Openverse Commons',
      configured: true,
      status: items.length > 0 ? 'ok' : 'empty',
      resultCount: items.length,
      latencyMs,
      httpStatus: res.status
    }
  };
}

async function fetchNasaImages(
  query: string,
  limit = 10
): Promise<{ items: DiscoveryImageItem[]; status: DiscoveryProviderStatus }> {
  const t0 = performance.now();
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=${limit}`;
  const res = await safeFetchJson<any>(
    url,
    { headers: { Accept: 'application/json', 'User-Agent': 'HI-Discovery-Engine/3.0' } },
    6500,
    { retries: 0, providerName: 'NASA' }
  );
  const latencyMs = Math.round(performance.now() - t0);

  if (!res.ok) {
    return {
      items: [],
      status: {
        id: 'nasa',
        name: 'NASA Image Library',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs,
        httpStatus: res.status,
        error: res.error || 'NASA Image Library request failed'
      }
    };
  }

  const rawItems = Array.isArray(res.data?.collection?.items) ? res.data.collection.items : [];
  const items: DiscoveryImageItem[] = [];

  for (const entry of rawItems.slice(0, limit)) {
    const meta = entry?.data?.[0];
    const links = Array.isArray(entry?.links) ? entry.links : [];
    const imgLink = links.find((l: any) => l?.render === 'image' && isSupportedImageAssetUrl(String(l.href || '')));
    if (!meta || !imgLink) continue;

    const thumbUrl = String(imgLink.href);
    const nasaId = String(meta.nasa_id || Math.random().toString(36).slice(2));
    const sourcePageUrl = `https://images.nasa.gov/details/${encodeURIComponent(nasaId)}`;
    const creator = String(meta.photographer || meta.secondary_creator || meta.center || 'NASA').trim();

    items.push({
      id: `nasa_${nasaId}`,
      title: String(meta.title || query).trim(),
      description: stripHtmlTags(String(meta.description || meta.description_508 || '')).slice(0, 320),
      imageUrl: thumbUrl,
      thumbnailUrl: thumbUrl,
      originalUrl: thumbUrl,
      sourcePageUrl,
      sourceId: 'nasa',
      sourceName: 'NASA Image Library',
      creator: creator.slice(0, 80),
      license: 'Public Domain (NASA)',
      licenseUrl: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
      orientation: 'landscape',
      publishedAt: meta.date_created ? String(meta.date_created).slice(0, 10) : undefined,
      tags: Array.isArray(meta.keywords) ? meta.keywords.slice(0, 6) : [],
      relevanceScore: 0.8
    });
  }

  return {
    items,
    status: {
      id: 'nasa',
      name: 'NASA Image Library',
      configured: true,
      status: items.length > 0 ? 'ok' : 'empty',
      resultCount: items.length,
      latencyMs,
      httpStatus: res.status
    }
  };
}

async function fetchWikipediaMediaImages(
  query: string,
  limit = 10
): Promise<{ items: DiscoveryImageItem[]; status: DiscoveryProviderStatus }> {
  const t0 = performance.now();
  const url =
    `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(query)}&prop=pageimages|info|extracts` +
    `&exintro=1&explaintext=1&exsentences=2&inprop=url&piprop=original|thumbnail` +
    `&pithumbsize=900&format=json&origin=*&gsrlimit=${limit}`;

  const res = await safeFetchJson<any>(
    url,
    { headers: { Accept: 'application/json', 'User-Agent': 'HI-Discovery-Engine/3.0' } },
    5500,
    { retries: 0, providerName: 'WikipediaMedia' }
  );
  const latencyMs = Math.round(performance.now() - t0);

  if (!res.ok) {
    return {
      items: [],
      status: {
        id: 'wikipedia',
        name: 'Wikipedia Encyclopedic Media',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs,
        httpStatus: res.status,
        error: res.error || 'Wikipedia Media request failed'
      }
    };
  }

  const pages = res.data?.query?.pages || {};
  const items: DiscoveryImageItem[] = [];

  for (const pageId of Object.keys(pages)) {
    const page = pages[pageId];
    const thumb = page?.thumbnail?.source;
    const orig = page?.original?.source || thumb;
    if (!thumb || !isSupportedImageAssetUrl(String(thumb))) continue;

    const width = Number(page?.thumbnail?.width || page?.original?.width || 0) || undefined;
    const height = Number(page?.thumbnail?.height || page?.original?.height || 0) || undefined;

    items.push({
      id: `wpimg_${pageId}`,
      title: String(page.title || query).trim(),
      description: String(page.extract || `Wikipedia visual reference for ${page.title}.`).trim(),
      imageUrl: String(thumb),
      thumbnailUrl: String(thumb),
      originalUrl: isSupportedImageAssetUrl(String(orig)) ? String(orig) : String(thumb),
      sourcePageUrl: String(page.fullurl || `https://en.wikipedia.org/?curid=${pageId}`),
      sourceId: 'wikipedia',
      sourceName: 'Wikipedia Media',
      creator: 'Wikimedia / Wikipedia Contributors',
      license: 'CC BY-SA / Commons',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      width,
      height,
      aspectRatio: width && height ? Number((width / height).toFixed(2)) : undefined,
      orientation: classifyOrientation(width, height),
      tags: [String(page.title || '')],
      relevanceScore: 0.84
    });
  }

  return {
    items,
    status: {
      id: 'wikipedia',
      name: 'Wikipedia Encyclopedic Media',
      configured: true,
      status: items.length > 0 ? 'ok' : 'empty',
      resultCount: items.length,
      latencyMs,
      httpStatus: res.status
    }
  };
}

async function fetchUnsplashImages(
  query: string,
  limit = 10
): Promise<{ items: DiscoveryImageItem[]; status: DiscoveryProviderStatus }> {
  const key = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
  if (!key) {
    return {
      items: [],
      status: {
        id: 'unsplash',
        name: 'Unsplash',
        configured: false,
        status: 'unconfigured',
        resultCount: 0,
        latencyMs: 0,
        note: 'Requires UNSPLASH_ACCESS_KEY on server.'
      }
    };
  }

  const t0 = performance.now();
  const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${limit}`;
  const res = await safeFetchJson<any>(
    url,
    { headers: { Authorization: `Client-ID ${key}`, Accept: 'application/json' } },
    6000
  );
  const latencyMs = Math.round(performance.now() - t0);

  if (!res.ok) {
    return {
      items: [],
      status: {
        id: 'unsplash',
        name: 'Unsplash',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs,
        httpStatus: res.status,
        error: res.error || 'Unsplash API error'
      }
    };
  }

  const results = Array.isArray(res.data?.results) ? res.data.results : [];
  const items: DiscoveryImageItem[] = results.map((r: any) => {
    const width = Number(r.width) || undefined;
    const height = Number(r.height) || undefined;
    return {
      id: `un_${r.id}`,
      title: String(r.alt_description || r.description || query).trim(),
      description: String(r.description || r.alt_description || `Unsplash photograph for ${query}`).trim(),
      imageUrl: String(r.urls?.regular || r.urls?.small),
      thumbnailUrl: String(r.urls?.small || r.urls?.regular),
      originalUrl: String(r.urls?.full || r.urls?.raw || r.urls?.regular),
      sourcePageUrl: String(r.links?.html || 'https://unsplash.com'),
      sourceId: 'unsplash',
      sourceName: 'Unsplash',
      creator: String(r.user?.name || r.user?.username || 'Unsplash Photographer'),
      license: 'Unsplash License',
      licenseUrl: 'https://unsplash.com/license',
      width,
      height,
      aspectRatio: width && height ? Number((width / height).toFixed(2)) : undefined,
      orientation: classifyOrientation(width, height),
      publishedAt: r.created_at ? String(r.created_at).slice(0, 10) : undefined,
      tags: Array.isArray(r.tags) ? r.tags.map((t: any) => String(t?.title || '')).filter(Boolean).slice(0, 5) : [],
      relevanceScore: 0.85
    };
  });

  return {
    items,
    status: {
      id: 'unsplash',
      name: 'Unsplash',
      configured: true,
      status: items.length > 0 ? 'ok' : 'empty',
      resultCount: items.length,
      latencyMs,
      httpStatus: res.status
    }
  };
}

async function fetchPexelsImages(
  query: string,
  limit = 10
): Promise<{ items: DiscoveryImageItem[]; status: DiscoveryProviderStatus }> {
  const key = (process.env.PEXELS_API_KEY || '').trim();
  if (!key) {
    return {
      items: [],
      status: {
        id: 'pexels',
        name: 'Pexels',
        configured: false,
        status: 'unconfigured',
        resultCount: 0,
        latencyMs: 0,
        note: 'Requires PEXELS_API_KEY on server.'
      }
    };
  }

  const t0 = performance.now();
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${limit}`;
  const res = await safeFetchJson<any>(
    url,
    { headers: { Authorization: key, Accept: 'application/json' } },
    6000
  );
  const latencyMs = Math.round(performance.now() - t0);

  if (!res.ok) {
    return {
      items: [],
      status: {
        id: 'pexels',
        name: 'Pexels',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs,
        httpStatus: res.status,
        error: res.error || 'Pexels API error'
      }
    };
  }

  const photos = Array.isArray(res.data?.photos) ? res.data.photos : [];
  const items: DiscoveryImageItem[] = photos.map((p: any) => {
    const width = Number(p.width) || undefined;
    const height = Number(p.height) || undefined;
    return {
      id: `px_${p.id}`,
      title: String(p.alt || query).trim(),
      description: String(p.alt || `Photograph on Pexels matching ${query}`).trim(),
      imageUrl: String(p.src?.large || p.src?.medium),
      thumbnailUrl: String(p.src?.medium || p.src?.large),
      originalUrl: String(p.src?.original || p.src?.large2x || p.src?.large),
      sourcePageUrl: String(p.url || 'https://www.pexels.com'),
      sourceId: 'pexels',
      sourceName: 'Pexels',
      creator: String(p.photographer || 'Pexels Creator'),
      license: 'Pexels License',
      licenseUrl: 'https://www.pexels.com/license/',
      width,
      height,
      aspectRatio: width && height ? Number((width / height).toFixed(2)) : undefined,
      orientation: classifyOrientation(width, height),
      tags: [],
      relevanceScore: 0.85
    };
  });

  return {
    items,
    status: {
      id: 'pexels',
      name: 'Pexels',
      configured: true,
      status: items.length > 0 ? 'ok' : 'empty',
      resultCount: items.length,
      latencyMs,
      httpStatus: res.status
    }
  };
}

async function fetchPixabayImages(
  query: string,
  limit = 10
): Promise<{ items: DiscoveryImageItem[]; status: DiscoveryProviderStatus }> {
  const key = (process.env.PIXABAY_API_KEY || '').trim();
  if (!key) {
    return {
      items: [],
      status: {
        id: 'pixabay',
        name: 'Pixabay',
        configured: false,
        status: 'unconfigured',
        resultCount: 0,
        latencyMs: 0,
        note: 'Requires PIXABAY_API_KEY on server.'
      }
    };
  }

  const t0 = performance.now();
  const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&image_type=photo&per_page=${limit}&safesearch=true`;
  const res = await safeFetchJson<any>(url, { headers: { Accept: 'application/json' } }, 6000);
  const latencyMs = Math.round(performance.now() - t0);

  if (!res.ok) {
    return {
      items: [],
      status: {
        id: 'pixabay',
        name: 'Pixabay',
        configured: true,
        status: 'error',
        resultCount: 0,
        latencyMs,
        httpStatus: res.status,
        error: res.error || 'Pixabay API error'
      }
    };
  }

  const hits = Array.isArray(res.data?.hits) ? res.data.hits : [];
  const items: DiscoveryImageItem[] = hits.map((h: any) => {
    const width = Number(h.imageWidth) || undefined;
    const height = Number(h.imageHeight) || undefined;
    const tags = String(h.tags || '').split(',').map((t: string) => t.trim()).filter(Boolean);
    return {
      id: `pb_${h.id}`,
      title: tags.slice(0, 4).join(', ') || query,
      description: `Pixabay media tagged: ${tags.join(', ') || query}.`,
      imageUrl: String(h.webformatURL || h.largeImageURL),
      thumbnailUrl: String(h.previewURL || h.webformatURL),
      originalUrl: String(h.largeImageURL || h.webformatURL),
      sourcePageUrl: String(h.pageURL || 'https://pixabay.com'),
      sourceId: 'pixabay',
      sourceName: 'Pixabay',
      creator: String(h.user || 'Pixabay Contributor'),
      license: 'Pixabay Content License',
      licenseUrl: 'https://pixabay.com/service/license-summary/',
      width,
      height,
      aspectRatio: width && height ? Number((width / height).toFixed(2)) : undefined,
      orientation: classifyOrientation(width, height),
      tags,
      relevanceScore: 0.84
    };
  });

  return {
    items,
    status: {
      id: 'pixabay',
      name: 'Pixabay',
      configured: true,
      status: items.length > 0 ? 'ok' : 'empty',
      resultCount: items.length,
      latencyMs,
      httpStatus: res.status
    }
  };
}

function diversifyTopResults(sorted: DiscoveryImageItem[]): DiscoveryImageItem[] {
  if (sorted.length <= 4) return sorted;
  const buckets = new Map<string, DiscoveryImageItem[]>();
  for (const item of sorted) {
    const list = buckets.get(item.sourceId) || [];
    list.push(item);
    buckets.set(item.sourceId, list);
  }

  const interleaved: DiscoveryImageItem[] = [];
  const keys = Array.from(buckets.keys());
  let round = 0;
  while (interleaved.length < sorted.length) {
    let added = false;
    for (const k of keys) {
      const list = buckets.get(k)!;
      if (round < list.length) {
        interleaved.push(list[round]);
        added = true;
      }
    }
    if (!added) break;
    round++;
  }
  return interleaved;
}

function buildRelatedConcepts(
  understoodQuery: string,
  extraConcepts: string[],
  images: DiscoveryImageItem[]
): string[] {
  const seen = new Set<string>([understoodQuery.toLowerCase()]);
  const out: string[] = [];

  const pushUnique = (term: string) => {
    const clean = term.replace(/\s+/g, ' ').trim();
    if (clean.length < 3 || clean.length > 48) return;
    if (seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    out.push(clean);
  };

  for (const c of extraConcepts) pushUnique(c);

  const tagCounts = new Map<string, number>();
  for (const img of images) {
    for (const rawTag of img.tags) {
      const t = rawTag.replace(/[_-]+/g, ' ').trim();
      if (t.length < 3 || t.length > 30) continue;
      if (/^(commons|files|uploaded|pages|articles|wikipedia|wikidata)/i.test(t)) continue;
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
  }

  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([tag]) => tag);

  for (const t of topTags) pushUnique(t);
  pushUnique(`${understoodQuery} diagram`);
  pushUnique(`${understoodQuery} closeup`);

  return out.slice(0, 8);
}

export async function searchDiscoveryImages(
  rawQuery: string,
  options: DiscoverySearchOptions = {}
): Promise<DiscoverySearchResponse> {
  const t0 = performance.now();
  const cleanRaw = (rawQuery || '').trim();
  const { understoodQuery, keywords, categoryHint, extraConcepts } = understandVisualQuery(cleanRaw);
  const limitPerSource = Math.min(20, Math.max(6, Math.round((options.limit || 28) / 2)));

  const cacheKey = JSON.stringify({
    q: understoodQuery.toLowerCase(),
    src: options.source || 'all',
    ori: options.orientation || 'all',
    lic: options.license || 'all',
    lim: options.limit || 28
  });
  const cached = discoveryCache.get(cacheKey);
  if (cached && cached.expiry > Date.now()) {
    return { ...cached.data, latencyMs: Math.round(performance.now() - t0) };
  }

  const providerCalls = [
    fetchWikipediaMediaImages(understoodQuery, 8),
    fetchWikimediaCommonsImages(understoodQuery, limitPerSource),
    fetchOpenverseImages(understoodQuery, limitPerSource),
    fetchNasaImages(understoodQuery, 8),
    fetchUnsplashImages(understoodQuery, 8),
    fetchPexelsImages(understoodQuery, 8),
    fetchPixabayImages(understoodQuery, 8)
  ];

  const settled = await Promise.allSettled(providerCalls);
  const providers: DiscoveryProviderStatus[] = [];
  const rawItems: DiscoveryImageItem[] = [];

  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      providers.push(outcome.value.status);
      rawItems.push(...outcome.value.items);
    }
  }

  // Score, filter & deduplicate
  const seenUrlKeys = new Set<string>();
  const seenTitleKeys = new Set<string>();
  let duplicatesRemoved = 0;
  const deduped: DiscoveryImageItem[] = [];

  for (const item of rawItems) {
    if (options.source && options.source !== 'all' && item.sourceId !== options.source) {
      continue;
    }
    if (options.orientation && options.orientation !== 'all' && item.orientation !== options.orientation) {
      continue;
    }
    if (options.license === 'public_domain' && !/public domain|cc0|pd/i.test(item.license)) {
      continue;
    }
    if (options.license === 'cc' && !/cc|creative commons/i.test(item.license)) {
      continue;
    }

    const urlKey = canonicalImageDedupeKey(item.originalUrl || item.imageUrl);
    const titleKey = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
    if (seenUrlKeys.has(urlKey) || (titleKey.length >= 12 && seenTitleKeys.has(`${item.sourceId}:${titleKey}`))) {
      duplicatesRemoved++;
      continue;
    }

    seenUrlKeys.add(urlKey);
    if (titleKey.length >= 12) seenTitleKeys.add(`${item.sourceId}:${titleKey}`);

    const score = computeImageRelevance(item, understoodQuery, keywords);
    deduped.push({ ...item, relevanceScore: score });
  }

  deduped.sort((a, b) => b.relevanceScore - a.relevanceScore);
  const diversified = diversifyTopResults(deduped).slice(0, options.limit || 32);
  const relatedConcepts = buildRelatedConcepts(understoodQuery, extraConcepts, diversified);

  const response: DiscoverySearchResponse = {
    query: cleanRaw,
    understoodQuery,
    categoryHint,
    keywords,
    images: diversified,
    totalCount: diversified.length,
    duplicatesRemoved,
    relatedConcepts,
    providers,
    latencyMs: Math.round(performance.now() - t0),
    visionAvailable: true
  };

  if (diversified.length > 0) {
    discoveryCache.set(cacheKey, { data: response, expiry: Date.now() + DISCOVERY_CACHE_TTL_MS });
  }
  return response;
}

export function getDiscoveryProvidersStatus() {
  return {
    visionModelAvailable: true,
    providers: [
      { id: 'wikimedia', name: 'Wikimedia Commons', configured: true, keyless: true },
      { id: 'openverse', name: 'Openverse Commons', configured: true, keyless: true },
      { id: 'nasa', name: 'NASA Image Library', configured: true, keyless: true },
      { id: 'wikipedia', name: 'Wikipedia Encyclopedic Media', configured: true, keyless: true },
      {
        id: 'unsplash',
        name: 'Unsplash API',
        configured: Boolean(process.env.UNSPLASH_ACCESS_KEY?.trim()),
        keyless: false
      },
      {
        id: 'pexels',
        name: 'Pexels API',
        configured: Boolean(process.env.PEXELS_API_KEY?.trim()),
        keyless: false
      },
      {
        id: 'pixabay',
        name: 'Pixabay API',
        configured: Boolean(process.env.PIXABAY_API_KEY?.trim()),
        keyless: false
      }
    ]
  };
}

async function resolveImageAsRgba(input: {
  imageUrl?: string;
  imageDataUrl?: string;
}): Promise<{ buffer: RgbaImageBuffer; detectedFormat: string; dominantTone: string }> {
  let rawBytes: Buffer;
  let formatHint = 'image';

  if (input.imageDataUrl) {
    const match = input.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
      throw new EngineDiagnosticError({
        message: 'Uploaded image must be a valid base64 data URL (PNG, JPEG, WEBP, GIF).',
        category: 'INVALID_INPUT',
        statusCode: 400
      });
    }
    if (match[2].length > 9_500_000) {
      throw new EngineDiagnosticError({
        message: 'Uploaded image exceeds 7MB size limit.',
        category: 'INVALID_INPUT',
        statusCode: 400
      });
    }
    rawBytes = Buffer.from(match[2], 'base64');
    formatHint = match[1].replace('image/', '');
  } else {
    const targetUrl = (input.imageUrl || '').trim();
    if (!isSupportedImageAssetUrl(targetUrl)) {
      throw new EngineDiagnosticError({
        message: 'A valid public HTTP/HTTPS image URL is required for visual analysis.',
        category: 'INVALID_INPUT',
        statusCode: 400
      });
    }

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'HI-Discovery-Vision/3.0',
        Accept: 'image/*,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(8000)
    });

    if (!resp.ok) {
      throw new EngineDiagnosticError({
        message: `Unable to fetch image for visual analysis (HTTP ${resp.status}).`,
        category: 'RETRIEVAL_FAILURE',
        statusCode: 502
      });
    }

    rawBytes = Buffer.from(await resp.arrayBuffer());
    if (rawBytes.byteLength === 0 || rawBytes.byteLength > 7 * 1024 * 1024) {
      throw new EngineDiagnosticError({
        message: 'Image binary is empty or exceeds the 7MB vision analysis limit.',
        category: 'INVALID_INPUT',
        statusCode: 400
      });
    }
  }

  let data: Buffer;
  let info: { width: number; height: number; format: string };
  try {
    const decoded = await sharp(rawBytes)
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    data = decoded.data;
    info = decoded.info;
  } catch (decodeErr: any) {
    throw new EngineDiagnosticError({
      message: `Unable to decode image binary: ${decodeErr?.message || 'unsupported or corrupted image data'}`,
      category: 'INVALID_INPUT',
      statusCode: 400,
      code: 'INVALID_IMAGE_FORMAT'
    });
  }

  // Measure dominant RGB channel balance directly from raster pixels
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  const pxCount = Math.max(1, info.width * info.height);
  for (let i = 0; i < data.length; i += 4) {
    rSum += data[i];
    gSum += data[i + 1];
    bSum += data[i + 2];
  }
  const rAvg = rSum / pxCount;
  const gAvg = gSum / pxCount;
  const bAvg = bSum / pxCount;
  const maxChannel = Math.max(rAvg, gAvg, bAvg);
  const dominantTone =
    Math.abs(rAvg - gAvg) < 12 && Math.abs(gAvg - bAvg) < 12
      ? 'Neutral / Balanced Grayscale-White'
      : maxChannel === rAvg
      ? 'Warm Red-Amber'
      : maxChannel === gAvg
      ? 'Natural Emerald-Green'
      : 'Cool Cyan-Blue';

  return {
    buffer: {
      width: info.width,
      height: info.height,
      data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)
    },
    detectedFormat: info.format || formatHint,
    dominantTone
  };
}

export async function analyzeImageWithVision(params: {
  imageUrl?: string;
  imageDataUrl?: string;
  title?: string;
  question?: string;
}): Promise<VisionAnalysisResult> {
  const { buffer, detectedFormat, dominantTone } = await resolveImageAsRgba({
    imageUrl: params.imageUrl,
    imageDataUrl: params.imageDataUrl
  });

  const metrics = analyzeImageOpticalMetrics(buffer);
  const orientation = classifyOrientation(metrics.width, metrics.height);
  const exposureLabel =
    metrics.meanLuminance < 0.22
      ? 'Low-key / dark exposure'
      : metrics.meanLuminance > 0.78
      ? 'High-key / bright exposure'
      : 'Balanced mid-tone exposure';
  const contrastLabel =
    metrics.rmsContrast > 0.22
      ? 'High dynamic contrast'
      : metrics.rmsContrast < 0.08
      ? 'Soft / low contrast'
      : 'Moderate tonal contrast';
  const detailLabel =
    metrics.tenengradSharpness > 25
      ? 'Crisp edge definition'
      : metrics.tenengradSharpness < 6
      ? 'Smooth / soft gradient focus'
      : 'Standard structural sharpness';

  const titleLabel = (params.title || '').trim();
  const conceptKeywords = titleLabel
    ? understandVisualQuery(titleLabel).keywords.slice(0, 4)
    : [];

  return {
    description: `${titleLabel ? `"${titleLabel}" — ` : ''}Analyzed ${metrics.width}x${metrics.height} ${detectedFormat.toUpperCase()} image (${orientation}). Mean luminance ${metrics.meanLuminance}, ${contrastLabel.toLowerCase()}, ${detailLabel.toLowerCase()}, dominant palette ${dominantTone}.`,
    identifiedObjects: [
      ...(titleLabel
        ? [{ name: titleLabel, detail: 'Provided asset title / catalog metadata' }]
        : []),
      {
        name: 'Structural Sharpness (Sobel Tenengrad)',
        detail: `${metrics.tenengradSharpness} edge energy index — ${detailLabel}`
      },
      {
        name: 'Color & Tonal Distribution',
        detail: `${dominantTone} · Shannon entropy ${metrics.shannonEntropyBits}/8 bits · saturation ${metrics.saturationMean}`
      },
      {
        name: 'Spatial Quadrant Balance',
        detail: `${metrics.quadrantBalanceScore}/100 left-right energy symmetry (${metrics.diagnosticFlags.join(', ')})`
      }
    ],
    sceneUnderstanding: {
      setting: titleLabel || `${orientation} raster visual (${detectedFormat.toUpperCase()})`,
      composition: `${metrics.width}x${metrics.height} (${orientation}), quadrant balance ${metrics.quadrantBalanceScore}/100, horizon smoothness ${metrics.horizonSmoothnessScore}/100`,
      lightingAndColor: `${exposureLabel} (mean luma ${metrics.meanLuminance}), RMS contrast ${metrics.rmsContrast}, Michelson ${metrics.michelsonContrast}, palette ${dominantTone}`,
      visualPerspective: `Optical quality score ${metrics.opticalQualityScore}/100 (dark clip ${(metrics.darkClipRatio * 100).toFixed(1)}%, highlight clip ${(metrics.brightClipRatio * 100).toFixed(1)}%)`
    },
    educationalExplanation:
      params.question?.trim()
        ? `HI-Optical Vision inspected exact pixel luminance, Sobel gradient energy, and color histograms for "${params.question.trim()}". External commercial vision APIs (Gemini) are excluded; quantitative optical metrics report ${metrics.opticalQualityScore}/100 clarity.`
        : `Quantitative pixel-level optical inspection measured ${metrics.shannonEntropyBits} bits of Shannon color diversity and ${metrics.tenengradSharpness} Sobel edge energy (${contrastLabel}, ${exposureLabel}).`,
    similarVisualConcepts:
      conceptKeywords.length > 0
        ? [
            `${conceptKeywords.join(' ')} high resolution`,
            `${conceptKeywords[0]} diagram`,
            `${conceptKeywords[0]} scientific view`,
            `${dominantTone.split(' ')[0].toLowerCase()} tone composition`
          ]
        : ['scientific illustration', 'high contrast photography', 'architectural structure'],
    modelUsed: 'HI-Optical-Vision-Kernel-v3'
  };
}

export async function compareImagesWithVision(params: {
  imageA: { imageUrl?: string; imageDataUrl?: string; title?: string };
  imageB: { imageUrl?: string; imageDataUrl?: string; title?: string };
}): Promise<VisionComparisonResult> {
  const [imgA, imgB] = await Promise.all([
    resolveImageAsRgba(params.imageA),
    resolveImageAsRgba(params.imageB)
  ]);

  const metricsA = analyzeImageOpticalMetrics(imgA.buffer);
  const metricsB = analyzeImageOpticalMetrics(imgB.buffer);
  const sigA = computePerceptualImageSignature(imgA.buffer);
  const sigB = computePerceptualImageSignature(imgB.buffer);
  const diversity = comparePerceptualDiversity(sigA, sigB);
  const similarity = computeImageSimilarityMetrics(imgA.buffer, imgB.buffer);

  const labelA = params.imageA.title?.trim() || 'Image A';
  const labelB = params.imageB.title?.trim() || 'Image B';

  return {
    summary: `Optical comparison between ${labelA} (${metricsA.width}x${metricsA.height}, ${imgA.dominantTone}) and ${labelB} (${metricsB.width}x${metricsB.height}, ${imgB.dominantTone}): Structural Similarity SSIM = ${similarity.ssim}, perceptual divergence = ${(diversity * 100).toFixed(1)}%.`,
    similarities: [
      imgA.dominantTone === imgB.dominantTone
        ? `Both share a ${imgA.dominantTone} overall palette bias.`
        : `Comparable optical quality scores (${metricsA.opticalQualityScore}/100 vs ${metricsB.opticalQualityScore}/100).`,
      `Orientation comparison: ${classifyOrientation(metricsA.width, metricsA.height)} vs ${classifyOrientation(metricsB.width, metricsB.height)}.`
    ],
    differences: [
      `Mean luminance: ${labelA} = ${metricsA.meanLuminance} vs ${labelB} = ${metricsB.meanLuminance}.`,
      `Sobel edge sharpness: ${labelA} = ${metricsA.tenengradSharpness} vs ${labelB} = ${metricsB.tenengradSharpness}.`,
      `RMS contrast: ${labelA} = ${metricsA.rmsContrast} vs ${labelB} = ${metricsB.rmsContrast}; PSNR = ${similarity.psnrDb} dB.`
    ],
    visualStyleComparison: `${labelA} (${imgA.dominantTone}, entropy ${metricsA.shannonEntropyBits} bits) vs ${labelB} (${imgB.dominantTone}, entropy ${metricsB.shannonEntropyBits} bits). Perceptual layout divergence index is ${diversity}.`,
    educationalSynthesis: `Quantitative pixel-domain metrics evaluate structural alignment (SSIM=${similarity.ssim}) and tonal distribution independently without external neural vision APIs.`,
    followUpQueries: [
      ...(params.imageA.title ? [`${params.imageA.title} detail`] : []),
      ...(params.imageB.title ? [`${params.imageB.title} detail`] : []),
      'scientific comparative imaging'
    ].slice(0, 4),
    modelUsed: 'HI-Optical-Vision-Compare-v3'
  };
}

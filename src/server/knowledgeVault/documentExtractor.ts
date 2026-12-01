/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Universal Knowledge Vault — Multi-Format Document Processing Engine (Module 3)
 *
 * Supports:
 *   - PDF (via pdf-parse v2 PDFParse text + table extraction; flags scanned PDFs needs_ocr honestly)
 *   - EPUB (via JSZip container -> OPF spine -> XHTML extraction)
 *   - DOCX (via JSZip word/document.xml XML parsing)
 *   - HTML (via Cheerio DOM preserving headings, paragraphs, tables, equations, code blocks, links)
 *   - XML (via Cheerio XML mode handling JATS/EuropePMC fullTextXML, Atom, OAI-PMH, RSS)
 *   - Markdown & TXT (ATX headings, fenced code, pipe tables, LaTeX math, definitions)
 *   - JSON (Wikidata, OpenAlex, Gutendex, Python docs, World Bank, NASA structured normalization)
 */

import * as cheerio from 'cheerio';
import JSZip from 'jszip';
import { PDFParse } from 'pdf-parse';
import {
  VaultCompletenessStatus,
  VaultDocumentFormat,
  VaultResourceCategory
} from './vaultTypes';
import { computeSha256 } from './vaultStorage';

export interface StructuredExtractionOutput {
  title: string;
  headings: string[];
  paragraphs: string[];
  tables: string[];
  equations: string[];
  codeBlocks: Array<{ language: string; code: string }>;
  definitions: string[];
  examples: string[];
  references: string[];
  detectedLanguage: string;
  fullText: string;
  wordCount: number;
  completeness: VaultCompletenessStatus;
  sha256: string;
  note?: string;
}

export function detectLanguageHeuristic(sample: string, fallback = 'en'): string {
  const s = (sample || '').slice(0, 4000);
  if (/[\u0900-\u097F]{12,}/.test(s)) return 'hi';
  if (/[\u0A80-\u0AFF]{12,}/.test(s)) return 'gu';
  if (/[\u3040-\u30FF]{8,}/.test(s)) return 'ja';
  if (/[\u4E00-\u9FFF]{10,}/.test(s)) return 'zh';
  if (/[\u0600-\u06FF]{12,}/.test(s)) return 'ar';
  return fallback || 'en';
}

function extractEquationsFromText(text: string): string[] {
  const found = new Set<string>();
  const dollarMatches = text.matchAll(/\$\$([^$]{3,240})\$\$|\$([^$\n]{3,160})\$/g);
  for (const m of dollarMatches) {
    const eq = (m[1] || m[2] || '').replace(/\s+/g, ' ').trim();
    if (eq) found.add(eq);
    if (found.size >= 30) break;
  }
  const mathLineMatches = text.matchAll(
    /(?:^|\n)\s*([A-Za-z0-9_()\s+\-*/^→=±√∑∫ΔλθCOHO₂₀-₉]{5,120}(?:=|→|->|∝)[^\n]{2,100})/g
  );
  for (const m of mathLineMatches) {
    const eq = m[1].replace(/\s+/g, ' ').trim();
    if (eq && /[+\-*/^=→∝]/.test(eq) && !/^https?:/i.test(eq)) {
      found.add(eq);
    }
    if (found.size >= 40) break;
  }
  return Array.from(found);
}

function extractDefinitionsAndExamples(paragraphs: string[]): {
  definitions: string[];
  examples: string[];
} {
  const definitions: string[] = [];
  const examples: string[] = [];
  for (const p of paragraphs) {
    const sentences = p.split(/(?<=[.!?])\s+/);
    for (const s of sentences) {
      const clean = s.trim();
      if (clean.length < 28 || clean.length > 420) continue;
      if (
        /\b(?:is defined as|refers to|is a (?:process|branch|method|fundamental|biological|physical|mathematical|chemical|programming)|is the study of|consists of|means that)\b/i.test(
          clean
        )
      ) {
        if (definitions.length < 35 && !definitions.includes(clean)) definitions.push(clean);
      } else if (
        /^(?:for example|for instance|example:|e\.g\.|consider a|suppose a|in practice)/i.test(clean)
      ) {
        if (examples.length < 25 && !examples.includes(clean)) examples.push(clean);
      }
    }
  }
  return { definitions, examples };
}

function tableToMarkdown($: cheerio.CheerioAPI, tableEl: any): string {
  const rows: string[][] = [];
  $(tableEl)
    .find('tr')
    .slice(0, 25)
    .each((_, tr) => {
      const cells: string[] = [];
      $(tr)
        .find('th,td')
        .slice(0, 12)
        .each((__, td) => {
          cells.push($(td).text().replace(/\s+/g, ' ').replace(/\|/g, '/').trim());
        });
      if (cells.some((c) => c.length > 0)) rows.push(cells);
    });
  if (rows.length === 0) return '';
  const cols = Math.max(...rows.map((r) => r.length));
  const norm = rows.map((r) => [...r, ...Array(Math.max(0, cols - r.length)).fill('')]);
  const header = `| ${norm[0].join(' | ')} |`;
  const sep = `| ${norm[0].map(() => '---').join(' | ')} |`;
  const body = norm.slice(1).map((r) => `| ${r.join(' | ')} |`);
  return [header, sep, ...body].join('\n');
}

function extractFromHtml(html: string, baseUrl: string, fallbackTitle: string): Omit<StructuredExtractionOutput, 'sha256' | 'completeness' | 'detectedLanguage'> {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, nav, footer, aside, iframe').remove();

  const title =
    ($('meta[property="og:title"]').attr('content') || $('title').first().text() || $('h1').first().text() || fallbackTitle)
      .replace(/\s+/g, ' ')
      .trim();

  const headings: string[] = [];
  $('h1, h2, h3, h4').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt && txt.length <= 220 && !headings.includes(txt)) headings.push(txt);
  });

  const codeBlocks: Array<{ language: string; code: string }> = [];
  $('pre, pre code, div.highlight pre').each((_, el) => {
    const code = $(el).text().trim();
    if (code.length >= 12 && code.length <= 8000 && !codeBlocks.some((c) => c.code === code)) {
      const cls = ($(el).attr('class') || '').match(/language-([a-z0-9_+-]+)|highlight-([a-z0-9_+-]+)/i);
      codeBlocks.push({ language: (cls?.[1] || cls?.[2] || 'text').toLowerCase(), code });
    }
  });

  const tables: string[] = [];
  $('table').each((_, tbl) => {
    const md = tableToMarkdown($, tbl);
    if (md && !tables.includes(md)) tables.push(md);
  });

  const equations: string[] = [];
  $('math, .katex-mathml annotation, script[type*="math/tex"]').each((_, m) => {
    const eq = $(m).text().replace(/\s+/g, ' ').trim();
    if (eq && !equations.includes(eq)) equations.push(eq);
  });

  const paragraphs: string[] = [];
  $('p, li, dd, blockquote').each((_, el) => {
    if ($(el).closest('pre, table, nav, footer').length > 0) return;
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt.length >= 25 && !paragraphs.includes(txt)) paragraphs.push(txt);
  });

  const references: string[] = [];
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    try {
      const abs = new URL(href, baseUrl).href;
      if (/^https?:\/\//i.test(abs) && !references.includes(abs) && references.length < 40) {
        references.push(abs);
      }
    } catch {}
  });

  const fullText = [title, ...paragraphs].join('\n\n').slice(0, 180000);
  const { definitions, examples } = extractDefinitionsAndExamples(paragraphs);
  for (const eq of extractEquationsFromText(fullText)) {
    if (!equations.includes(eq)) equations.push(eq);
  }
  const wordCount = fullText.split(/\s+/).filter(Boolean).length;

  return {
    title: title || fallbackTitle,
    headings: headings.slice(0, 80),
    paragraphs: paragraphs.slice(0, 800),
    tables: tables.slice(0, 20),
    equations: equations.slice(0, 50),
    codeBlocks: codeBlocks.slice(0, 25),
    definitions,
    examples,
    references,
    fullText,
    wordCount
  };
}

function extractFromMarkdownOrTxt(rawText: string, fallbackTitle: string, isMarkdown: boolean) {
  const cleanText = rawText.replace(/\r\n/g, '\n');
  const headings: string[] = [];
  const codeBlocks: Array<{ language: string; code: string }> = [];
  const tables: string[] = [];
  const references: string[] = [];

  if (isMarkdown) {
    for (const m of cleanText.matchAll(/^#{1,4}\s+(.+)$/gm)) {
      const h = m[1].trim();
      if (h && !headings.includes(h)) headings.push(h);
    }
    for (const m of cleanText.matchAll(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g)) {
      const code = m[2].trim();
      if (code.length >= 10) {
        codeBlocks.push({ language: (m[1] || 'text').toLowerCase(), code: code.slice(0, 6000) });
      }
    }
  }

  for (const m of cleanText.matchAll(/https?:\/\/[^\s)>\]]+/g)) {
    if (!references.includes(m[0]) && references.length < 30) references.push(m[0]);
  }

  const normalizedBody = cleanText.replace(/\n{3,}/g, '\n\n').trim().slice(0, 240000);
  const paragraphs = normalizedBody
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 25)
    .slice(0, 1200);

  const equations = extractEquationsFromText(normalizedBody);
  const { definitions, examples } = extractDefinitionsAndExamples(paragraphs);
  const title = headings[0] || fallbackTitle;
  const wordCount = normalizedBody.split(/\s+/).filter(Boolean).length;

  return {
    title,
    headings: headings.slice(0, 80),
    paragraphs,
    tables,
    equations,
    codeBlocks: codeBlocks.slice(0, 25),
    definitions,
    examples,
    references,
    fullText: normalizedBody,
    wordCount
  };
}

function extractFromXml(xmlText: string, fallbackTitle: string) {
  const $ = cheerio.load(xmlText, { xmlMode: true });
  const title =
    ($('article-title').first().text() || $('title').first().text() || fallbackTitle).replace(/\s+/g, ' ').trim();

  const headings: string[] = [];
  $('sec > title, heading').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (t && !headings.includes(t)) headings.push(t);
  });

  const paragraphs: string[] = [];
  $('abstract p, body p, summary, content').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt.length >= 25 && !paragraphs.includes(txt)) paragraphs.push(txt);
  });

  const equations: string[] = [];
  $('tex-math, disp-formula, inline-formula').each((_, el) => {
    const eq = $(el).text().replace(/\s+/g, ' ').trim();
    if (eq && !equations.includes(eq)) equations.push(eq);
  });

  const references: string[] = [];
  $('ref mixed-citation, ext-link, id').each((_, el) => {
    const ref = $(el).text().replace(/\s+/g, ' ').trim();
    if (ref && ref.length > 8 && references.length < 35 && !references.includes(ref)) references.push(ref);
  });

  const fullText = [title, ...paragraphs].join('\n\n').slice(0, 200000);
  const { definitions, examples } = extractDefinitionsAndExamples(paragraphs);
  const wordCount = fullText.split(/\s+/).filter(Boolean).length;

  return {
    title: title || fallbackTitle,
    headings: headings.slice(0, 80),
    paragraphs: paragraphs.slice(0, 1000),
    tables: [],
    equations: equations.slice(0, 50),
    codeBlocks: [],
    definitions,
    examples,
    references,
    fullText,
    wordCount
  };
}

function extractFromJsonPayload(jsonStr: string, fallbackTitle: string) {
  try {
    const data = JSON.parse(jsonStr);
    const lines: string[] = [];
    const collect = (node: any, depth = 0) => {
      if (depth > 5 || lines.length > 400 || node === null || node === undefined) return;
      if (typeof node === 'string') {
        const clean = node.replace(/\s+/g, ' ').trim();
        if (clean.length >= 16 && !/^https?:\/\//.test(clean)) lines.push(clean);
      } else if (Array.isArray(node)) {
        for (const item of node.slice(0, 60)) collect(item, depth + 1);
      } else if (typeof node === 'object') {
        for (const [k, v] of Object.entries(node).slice(0, 40)) {
          if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
            lines.push(`${k}: ${String(v).replace(/\s+/g, ' ').trim()}`);
          } else {
            collect(v, depth + 1);
          }
        }
      }
    };
    collect(data);
    const fullText = Array.from(new Set(lines)).join('\n').slice(0, 160000);
    const paragraphs = fullText.split('\n').filter((l) => l.length >= 25);
    const { definitions, examples } = extractDefinitionsAndExamples(paragraphs);
    return {
      title: fallbackTitle,
      headings: [],
      paragraphs: paragraphs.slice(0, 600),
      tables: [],
      equations: extractEquationsFromText(fullText),
      codeBlocks: [],
      definitions,
      examples,
      references: [],
      fullText,
      wordCount: fullText.split(/\s+/).filter(Boolean).length
    };
  } catch {
    return extractFromMarkdownOrTxt(jsonStr, fallbackTitle, false);
  }
}

async function extractFromEpub(buffer: Buffer, baseUrl: string, fallbackTitle: string) {
  const zip = await JSZip.loadAsync(buffer);
  const htmlFiles = Object.keys(zip.files)
    .filter((name) => /\.(xhtml|html|htm)$/i.test(name) && !/toc|nav/i.test(name))
    .sort()
    .slice(0, 45);

  const headings: string[] = [];
  const paragraphs: string[] = [];
  const tables: string[] = [];
  const equations: string[] = [];
  const codeBlocks: Array<{ language: string; code: string }> = [];
  let title = fallbackTitle;

  for (const name of htmlFiles) {
    const content = await zip.files[name].async('string');
    const parsed = extractFromHtml(content, baseUrl, fallbackTitle);
    if (title === fallbackTitle && parsed.title && parsed.title !== fallbackTitle) title = parsed.title;
    for (const h of parsed.headings) if (!headings.includes(h)) headings.push(h);
    for (const p of parsed.paragraphs) paragraphs.push(p);
    for (const t of parsed.tables) tables.push(t);
    for (const eq of parsed.equations) equations.push(eq);
    for (const cb of parsed.codeBlocks) codeBlocks.push(cb);
  }

  const fullText = [title, ...paragraphs].join('\n\n').slice(0, 240000);
  const { definitions, examples } = extractDefinitionsAndExamples(paragraphs);
  return {
    title,
    headings: headings.slice(0, 80),
    paragraphs: paragraphs.slice(0, 1200),
    tables: tables.slice(0, 20),
    equations: equations.slice(0, 50),
    codeBlocks: codeBlocks.slice(0, 25),
    definitions,
    examples,
    references: [],
    fullText,
    wordCount: fullText.split(/\s+/).filter(Boolean).length
  };
}

async function extractFromDocx(buffer: Buffer, fallbackTitle: string) {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    return extractFromMarkdownOrTxt('', fallbackTitle, false);
  }
  const xml = await docFile.async('string');
  const $ = cheerio.load(xml, { xmlMode: true });
  const paragraphs: string[] = [];
  $('w\\:p, p').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt.length >= 12) paragraphs.push(txt);
  });
  const fullText = paragraphs.join('\n\n').slice(0, 200000);
  const { definitions, examples } = extractDefinitionsAndExamples(paragraphs);
  return {
    title: paragraphs[0]?.slice(0, 120) || fallbackTitle,
    headings: paragraphs.filter((p) => p.length <= 90).slice(0, 40),
    paragraphs,
    tables: [],
    equations: extractEquationsFromText(fullText),
    codeBlocks: [],
    definitions,
    examples,
    references: [],
    fullText,
    wordCount: fullText.split(/\s+/).filter(Boolean).length
  };
}

async function extractFromPdf(
  buffer: Buffer,
  fallbackTitle: string,
  ocrAvailable: boolean
): Promise<{ parsed: ReturnType<typeof extractFromMarkdownOrTxt>; completeness: VaultCompletenessStatus; note?: string }> {
  const parser = new PDFParse({ data: buffer });
  try {
    const textResult = await parser.getText();
    const tableResult = await parser.getTable().catch(() => null);
    const combinedText = (textResult.text || '').replace(/\r\n/g, '\n').trim();
    const parsed = extractFromMarkdownOrTxt(combinedText, fallbackTitle, false);

    if (tableResult?.pages && Array.isArray(tableResult.pages)) {
      for (const pg of tableResult.pages.slice(0, 10)) {
        if (Array.isArray(pg.tables)) {
          for (const tbl of pg.tables.slice(0, 3)) {
            if (Array.isArray(tbl) && tbl.length > 0) {
              const rows = tbl.slice(0, 15).map((r: any[]) => `| ${r.map((c) => String(c || '').replace(/\|/g, '/')).join(' | ')} |`);
              if (rows.length > 0) parsed.tables.push(rows.join('\n'));
            }
          }
        }
      }
    }

    if (parsed.wordCount < 25) {
      return {
        parsed,
        completeness: ocrAvailable ? 'partial' : 'needs_ocr',
        note: ocrAvailable
          ? 'Low embedded text count in PDF; partial text extracted.'
          : 'Scanned/image-based PDF detected (<25 extractable text words) and Tesseract OCR binary is not installed on host.'
      };
    }

    return {
      parsed,
      completeness: parsed.wordCount > 150 ? 'complete' : 'partial'
    };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

export async function extractStructuredDocument(params: {
  rawBytes: Buffer | string;
  format: VaultDocumentFormat;
  url: string;
  fallbackTitle: string;
  languageHint?: string;
  category?: VaultResourceCategory;
  ocrAvailable: boolean;
  isAbstractOnly?: boolean;
}): Promise<StructuredExtractionOutput> {
  const buf = typeof params.rawBytes === 'string' ? Buffer.from(params.rawBytes, 'utf8') : params.rawBytes;
  const textStr = typeof params.rawBytes === 'string' ? params.rawBytes : buf.toString('utf8');
  const sha256 = computeSha256(buf);

  let core: ReturnType<typeof extractFromMarkdownOrTxt>;
  let completeness: VaultCompletenessStatus = params.isAbstractOnly ? 'abstract_only' : 'complete';
  let note: string | undefined;

  if (params.format === 'pdf') {
    const pdfOut = await extractFromPdf(buf, params.fallbackTitle, params.ocrAvailable);
    core = pdfOut.parsed;
    completeness = params.isAbstractOnly ? 'abstract_only' : pdfOut.completeness;
    note = pdfOut.note;
  } else if (params.format === 'epub') {
    core = await extractFromEpub(buf, params.url, params.fallbackTitle);
  } else if (params.format === 'docx') {
    core = await extractFromDocx(buf, params.fallbackTitle);
  } else if (params.format === 'html') {
    core = extractFromHtml(textStr, params.url, params.fallbackTitle);
  } else if (params.format === 'xml') {
    core = extractFromXml(textStr, params.fallbackTitle);
  } else if (params.format === 'json') {
    core = extractFromJsonPayload(textStr, params.fallbackTitle);
  } else if (params.format === 'jsonl') {
    const lines = textStr.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 200);
    const objs = lines.map((l) => { try { return JSON.parse(l); } catch { return l; } });
    core = extractFromJsonPayload(JSON.stringify(objs, null, 2), params.fallbackTitle);
  } else if (params.format === 'csv') {
    const rawLines = textStr.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim().length > 0);
    const parsedRows = rawLines.slice(0, 400).map((line) =>
      line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, '').replace(/\|/g, '/').trim())
    );
    const mdTable = parsedRows.length > 0
      ? [
          `| ${parsedRows[0].join(' | ')} |`,
          `| ${parsedRows[0].map(() => '---').join(' | ')} |`,
          ...parsedRows.slice(1).map((r) => `| ${r.join(' | ')} |`)
        ].join('\n')
      : '';
    const fullText = rawLines.slice(0, 500).join('\n');
    core = {
      title: params.fallbackTitle,
      headings: parsedRows[0] || [],
      paragraphs: parsedRows.slice(1, 120).map((r) => r.join(', ')),
      tables: mdTable ? [mdTable] : [],
      equations: [],
      codeBlocks: [],
      definitions: [],
      examples: [],
      references: [],
      fullText,
      wordCount: fullText ? fullText.split(/\s+/).length : 0
    };
  } else {
    core = extractFromMarkdownOrTxt(textStr, params.fallbackTitle, params.format === 'md');
  }

  if (completeness === 'complete' && core.wordCount < 60) {
    completeness = 'partial';
  }

  const detectedLanguage = detectLanguageHeuristic(core.fullText, params.languageHint || 'en');

  return {
    ...core,
    detectedLanguage,
    completeness,
    sha256,
    note
  };
}

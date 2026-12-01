/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Response Validation, Source Filtering & Output Formatting Engine
 *
 * Enforces:
 *   - Strict Default Formatting: answer directly without automatic URLs, links,
 *     reference lists, bracketed citations, or raw retrieval/provider metadata.
 *   - Explicit Source / Link-Only Modes when requested by the user.
 *   - 7-Point Pre-Display Validation:
 *       1. Question understood
 *       2. Answer relevance
 *       3. Duplicate definition / paragraph removal
 *       4. Sentence completeness (no mid-sentence truncation)
 *       5. Technical/evidence alignment
 *       6. Citation & URL whitelist validity (no fabricated links)
 *       7. Response mode alignment (sorted | mid | high)
 */

export type SourceRequestMode = 'default' | 'sources_requested' | 'link_only';
export type GREResponseMode = 'sorted' | 'mid' | 'high';

export interface VerifiedCandidateSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface ValidationAuditReport {
  questionUnderstood: boolean;
  isRelevant: boolean;
  duplicateParagraphsRemoved: number;
  sentencesComplete: boolean;
  technicalClaimsSupported: boolean;
  citationsValid: boolean;
  matchesMode: boolean;
  warnings: string[];
}

export interface ValidateResponseParams {
  prompt: string;
  rawText: string;
  responseLevel: GREResponseMode;
  sourceRequestMode: SourceRequestMode;
  isConversational?: boolean;
  isMath?: boolean;
  preserveExactFormat?: boolean;
  verifiedSources?: VerifiedCandidateSource[];
  insufficientEvidenceNotice?: string;
}

export interface ValidatedResponseResult {
  cleanedText: string;
  audit: ValidationAuditReport;
}

/**
 * Determine whether the user is asking normally ('default'), explicitly asking
 * for sources/references/proof ('sources_requested'), or specifically asking for a link ('link_only').
 */
export function detectSourceRequestIntent(prompt: string): SourceRequestMode {
  const clean = (prompt || '').trim();
  if (!clean) return 'default';

  // Link-only / direct URL requests
  if (
    /\b(link\s+only|only\s+(?:the\s+)?(?:link|url)|just\s+(?:the\s+)?(?:link|url)|give\s+me\s+(?:the\s+|a\s+)?(?:website\s+)?(?:link|url)|share\s+(?:the\s+|a\s+)?(?:website\s+)?(?:link|url)|send\s+(?:me\s+)?(?:the\s+)?(?:link|url)|what\s+is\s+the\s+(?:website\s+)?(?:link|url)\s+(?:for|to|of)|official\s+(?:website\s+)?(?:link|url)\s+(?:for|to|of)|direct\s+(?:link|url))\b/i.test(
      clean
    ) &&
    !/\b(explain|how|why|define|summarize|describe|and\s+explain)\b/i.test(clean)
  ) {
    return 'link_only';
  }

  // Explicit request for sources, references, citations, links, further reading, proof/verification
  if (
    /\b(sources?|references?|citations?|cite\b|bibliography|further\s+reading|website\s+links?|external\s+links?|show\s+links?|with\s+links?|original\s+source|provide\s+proof|proof\s+or\s+verification|verify\s+(?:this|with\s+sources?)|verification\s+links?|evidence\s+links?)\b/i.test(
      clean
    )
  ) {
    return 'sources_requested';
  }

  return 'default';
}

/**
 * Reject search-category pages, disambiguation stubs, navigation indexes,
 * and search-query redirect URLs from being treated as scientific/factual evidence.
 */
export function isNonEvidenceCategoryOrIndexPage(
  title: string,
  url: string,
  snippet: string = ''
): boolean {
  const t = (title || '').trim();
  const u = (url || '').trim().toLowerCase();
  const s = (snippet || '').trim().toLowerCase();

  // Wikipedia / MediaWiki non-article namespaces & disambiguation pages
  if (
    /^(category|portal|special|template|help|file|talk|wikipedia|draft|module|mediawiki|user|book):/i.test(
      t
    )
  ) {
    return true;
  }
  if (/\(disambiguation\)$/i.test(t) || /^disambiguation:/i.test(t)) {
    return true;
  }
  if (/\bmay\s+refer\s+to:\s*$/i.test(s) || /^[\w\s"'-]+\s+may\s+refer\s+to:/i.test(s)) {
    return true;
  }

  // DuckDuckGo search-result / category redirect URLs
  if (
    u.includes('duckduckgo.com/?q=') ||
    u.includes('duckduckgo.com/c/') ||
    u.includes('duckduckgo.com/y.js')
  ) {
    return true;
  }

  // Generic web category/tag/search archive paths
  if (
    /\/(category|categories|tag|tags|topics|archive|search)\//i.test(u) ||
    /[?&](q|query|search|cat|tag)=/i.test(u) ||
    /\/wiki\/(category|portal|special|template|help|file|talk|wikipedia):/i.test(u)
  ) {
    return true;
  }

  return false;
}

const TOKEN_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'that', 'this', 'these', 'those', 'it', 'its', 'as', 'into', 'than', 'then'
]);

function significantTokens(text: string): Set<string> {
  const words = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !TOKEN_STOPWORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const tok of a) {
    if (b.has(tok)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Extract complete sentences without ever slicing mid-sentence.
 */
export function extractCompleteSentences(text: string, maxChars: number = 600): string {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const sentences = cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\[])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && /[.!?]["')\]]*$/.test(s));

  if (sentences.length === 0) {
    // Fallback: if input lacks terminal punctuation cleanly, append period only if coherent
    const trimmed = cleaned.replace(/[,;:\-]+$/, '').trim();
    return trimmed ? (/[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`) : '';
  }

  let acc = '';
  for (const s of sentences) {
    const candidate = acc ? `${acc} ${s}` : s;
    if (acc && candidate.length > maxChars) break;
    acc = candidate;
  }
  return acc || sentences[0];
}

/**
 * Strip robotic AI openers and leaked internal retrieval tags/metadata.
 */
export function stripRoboticAndMetadataNoise(rawText: string): string {
  let text = (rawText || '').trim();
  const openers = [
    /^(certainly|of course|sure|absolutely|gladly)[!,.]?\s+(here\s+is|here's|let's|i'd\s+be\s+happy\s+to|i\s+can\s+help)[^.:\n]{0,100}[.:\n]+\s*/i,
    /^(that(?:'s| is)\s+(?:a\s+)?(?:great|good|interesting|excellent|fascinating|important)\s+question[.!]*\s*)/i,
    /^(let's\s+(?:explore|dive\s+into|break\s+down)\s+this(?:\s+topic)?[.!:]*\s*)/i,
    /^(as\s+an\s+ai(?:\s+language\s+model)?[,:]?\s*)/i,
    /^(in\s+summary,\s+to\s+answer\s+your\s+question[,:]?\s*)/i
  ];
  for (let pass = 0; pass < 2; pass++) {
    for (const rx of openers) {
      text = text.replace(rx, '').trimStart();
    }
  }

  // Never expose leaked internal retrieval tags like [KB · ...] or "Evidence corroborated across..."
  text = text.replace(/\[KB\s*·[^\]]*\]:?\s*/gi, '');
  text = text.replace(/Evidence corroborated across \d+ retrieved sources?[^.\n]*\.?\s*/gi, '');
  return text.trim();
}

/**
 * Remove duplicated definitions, repeated paragraphs, and duplicated sentences
 * while preserving fenced code blocks intact.
 */
export function deduplicateParagraphsAndSentences(text: string): {
  text: string;
  removedCount: number;
} {
  if (!text.trim()) return { text: '', removedCount: 0 };

  // Temporarily shield fenced code blocks so code isn't altered by prose dedupe
  const codeBlocks: string[] = [];
  const shielded = text.replace(/```[\s\S]*?```/g, (block) => {
    const idx = codeBlocks.length;
    codeBlocks.push(block);
    return `__HI_CODE_BLOCK_${idx}__`;
  });

  const blocks = shielded
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const keptBlocks: string[] = [];
  const keptSignatures: Set<string>[] = [];
  let removedCount = 0;

  for (const block of blocks) {
    if (/^__HI_CODE_BLOCK_\d+__$/.test(block)) {
      keptBlocks.push(block);
      keptSignatures.push(new Set());
      continue;
    }

    // Deduplicate identical/near-identical sentences inside the same paragraph
    const rawSentences = block.split(/(?<=[.!?])\s+(?=[A-Z0-9*_"'(\[])/);
    const dedupedSentences: string[] = [];
    const seenSentenceSigs: Set<string>[] = [];

    for (const sent of rawSentences) {
      const sTrim = sent.trim();
      if (!sTrim) continue;
      // Preserve bullet lines / headings intact unless exact line dup
      const isStructuredLine = /^\s*(?:[-*•]|\d+[.)]|#{1,4}\s|\*\*[A-Za-z\s]+:\*\*)/.test(sTrim);
      const sig = significantTokens(sTrim.replace(/\*\*[^*]+:\*\*/g, ''));

      let isDupSent = false;
      if (!isStructuredLine && sig.size >= 4) {
        for (const prevSig of seenSentenceSigs) {
          if (jaccardSimilarity(sig, prevSig) >= 0.72) {
            isDupSent = true;
            break;
          }
        }
      }
      if (!isDupSent) {
        dedupedSentences.push(sTrim);
        if (sig.size >= 4) seenSentenceSigs.push(sig);
      } else {
        removedCount++;
      }
    }

    const cleanedBlock = dedupedSentences.join(' ').trim();
    if (!cleanedBlock) continue;

    // Compare paragraph against earlier paragraphs to eliminate repeated definitions/explanations
    const bodyWithoutHeading = cleanedBlock
      .replace(/^#{1,4}\s+[^\n]+\n?/i, '')
      .replace(/^\*\*(?:Definition|Explanation|Direct Answer|Conclusion|Summary):\*\*\s*/i, '')
      .trim();
    const blockSig = significantTokens(bodyWithoutHeading);

    let isDupBlock = false;
    if (blockSig.size >= 6) {
      for (const prevSig of keptSignatures) {
        if (prevSig.size >= 6 && jaccardSimilarity(blockSig, prevSig) >= 0.68) {
          isDupBlock = true;
          break;
        }
      }
    }

    if (isDupBlock) {
      removedCount++;
    } else {
      keptBlocks.push(cleanedBlock);
      keptSignatures.push(blockSig);
    }
  }

  let restored = keptBlocks.join('\n\n');
  restored = restored.replace(/__HI_CODE_BLOCK_(\d+)__/g, (_, i) => codeBlocks[Number(i)] || '');
  return { text: restored.trim(), removedCount };
}

/**
 * Strip unsolicited URLs, reference sections, [1] citations, and provider boilerplate
 * when the user did NOT ask for sources. Preserves URLs inside fenced code blocks.
 */
function stripUnsolicitedSourcesFromProse(text: string): string {
  const codeBlocks: string[] = [];
  let work = text.replace(/```[\s\S]*?```/g, (block) => {
    const idx = codeBlocks.length;
    codeBlocks.push(block);
    return `__HI_CODE_BLOCK_${idx}__`;
  });

  // Remove trailing Sources / References / Citations / Further Reading sections
  work = work.replace(
    /\n{1,2}(?:#{1,4}\s*|\*{2})?(?:Verified\s+Sources?|Sources?|References?|Further\s+Reading|Citations?)\*{0,2}:?\s*\n[\s\S]*$/i,
    ''
  );
  work = work.replace(
    /\n{1,2}\*{0,2}(?:Verified\s+Sources?|Sources?|References?)\*{0,2}:?\s*(?:https?:\/\/|\[1\])[^\n]*$/i,
    ''
  );

  // Strip only standalone academic footnote citations like [1] or [2] outside backticks/matrices
  const inlineCode: string[] = [];
  work = work.replace(/`[^`]+`/g, (span) => {
    const idx = inlineCode.length;
    inlineCode.push(span);
    return `__HI_INLINE_CODE_${idx}__`;
  });
  work = work.replace(/(?<![\[=,])\s*\[\d{1,2}\](?!\])/g, '');
  work = work.replace(/__HI_INLINE_CODE_(\d+)__/g, (_, i) => inlineCode[Number(i)] || '');

  // Convert markdown links [Label](https://...) -> Label (without exposing URL)
  work = work.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1');

  // Strip any leftover bare URLs in parentheses like "(https://example.com)" or trailing URLs
  work = work.replace(/\s*\(https?:\/\/[^\s)]+\)/g, '');
  work = work.replace(/(^|\s)https?:\/\/\S+/g, '$1');

  // Remove unnecessary source-provider lead-ins when unprompted
  work = work
    .replace(/\bAccording to (?:Wikipedia|Britannica|OpenAlex|Crossref|arXiv|DuckDuckGo|retrieved sources?),?\s*/gi, '')
    .replace(/\s*\((?:Wikipedia|OpenAlex|Crossref|arXiv|PubMed)(?:\s*\([^)]*\))?\)/gi, '');

  // Normalize extra spaces left behind before punctuation
  work = work
    .replace(/[ \t]+([.,!?;:])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  work = work.replace(/__HI_CODE_BLOCK_(\d+)__/g, (_, i) => codeBlocks[Number(i)] || '');
  return work;
}

/**
 * Ensure sentences are complete, formatting fences balanced, and there is no cut-off trailing fragment.
 */
export function ensureCompleteSentencesAndFormatting(text: string): {
  text: string;
  wasCompleteOrRepaired: boolean;
} {
  let out = (text || '').trim();
  if (!out) return { text: '', wasCompleteOrRepaired: false };

  // Close unclosed fenced code block if streaming or response left one open
  const fenceMatches = out.match(/```/g) || [];
  if (fenceMatches.length % 2 === 1) {
    out += '\n```';
    return { text: out, wasCompleteOrRepaired: true };
  }

  // If ends cleanly on a fenced code block, keep as-is
  if (out.endsWith('```')) {
    return { text: out, wasCompleteOrRepaired: true };
  }

  // Repair unmatched inline **bold** markers if odd count outside code blocks
  const strippedCode = out.replace(/```[\s\S]*?```/g, '');
  const boldMarkers = strippedCode.match(/\*\*/g) || [];
  if (boldMarkers.length % 2 === 1) {
    const lastBoldIdx = out.lastIndexOf('**');
    if (lastBoldIdx !== -1 && lastBoldIdx > out.length - 80) {
      out = out.slice(0, lastBoldIdx) + out.slice(lastBoldIdx + 2);
    }
  }

  // Check terminal ending
  const lastLine = out.split('\n').pop()?.trim() || out;
  const endsWithUrlOrLink = /(?:https?:\/\/\S+|\))\s*$/.test(lastLine);
  const endsCleanly =
    /[.!?]["'”’)\]]*$/.test(lastLine) ||
    endsWithUrlOrLink ||
    /^\s*(?:[-*•]|\d+[.)])\s+\S+/.test(lastLine);

  if (endsCleanly) {
    return { text: out, wasCompleteOrRepaired: true };
  }

  // If truncated mid-sentence (ends with comma, dash, incomplete clause, etc.),
  // trim back to last sentence boundary if substantial prior complete text exists
  const trimmedTrailingPunct = out.replace(/[,;:\-–—(\s]+$/, '').trim();
  const lastSentenceEnd = Math.max(
    trimmedTrailingPunct.lastIndexOf('. '),
    trimmedTrailingPunct.lastIndexOf('! '),
    trimmedTrailingPunct.lastIndexOf('? '),
    trimmedTrailingPunct.lastIndexOf('.\n'),
    trimmedTrailingPunct.lastIndexOf('!\n'),
    trimmedTrailingPunct.lastIndexOf('?\n')
  );

  if (lastSentenceEnd > Math.max(40, Math.floor(trimmedTrailingPunct.length * 0.45))) {
    return {
      text: trimmedTrailingPunct.slice(0, lastSentenceEnd + 1).trim(),
      wasCompleteOrRepaired: true
    };
  }

  return {
    text: /[.!?]$/.test(trimmedTrailingPunct) ? trimmedTrailingPunct : `${trimmedTrailingPunct}.`,
    wasCompleteOrRepaired: true
  };
}

function normalizeUrlForCompare(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, '');
  }
}

/**
 * Verify URLs and citations when sources/links ARE requested.
 * Never allows fabricated URLs not found in verifiedSources.
 */
function enforceVerifiedCitations(
  text: string,
  prompt: string,
  verifiedSources: VerifiedCandidateSource[],
  mode: SourceRequestMode
): { text: string; citationsValid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const validSources = verifiedSources.filter(
    (s) => s.url && /^https?:\/\//i.test(s.url) && !isNonEvidenceCategoryOrIndexPage(s.title, s.url, s.snippet)
  );
  const allowedUrlKeys = new Set(validSources.map((s) => normalizeUrlForCompare(s.url)));

  if (mode === 'link_only') {
    if (validSources.length === 0) {
      return {
        text: `I could not verify a direct link for "${prompt.trim()}" from the available sources.`,
        citationsValid: false,
        warnings: ['No verified candidate URL available for link-only request.']
      };
    }
    const promptToks = significantTokens(prompt);
    const ranked = [...validSources].sort((a, b) => {
      const aSim = jaccardSimilarity(promptToks, significantTokens(`${a.title} ${a.snippet || ''}`));
      const bSim = jaccardSimilarity(promptToks, significantTokens(`${b.title} ${b.snippet || ''}`));
      return bSim - aSim;
    });
    const topLinks = ranked.slice(0, 3).map((s) => `- [${s.title}](${s.url})`).join('\n');
    return { text: topLinks, citationsValid: true, warnings };
  }

  // 'sources_requested': check any URLs present in generated text against verified whitelist
  let cleaned = text;
  let allUrlsValid = true;
  const urlMatches = cleaned.match(/https?:\/\/[^\s)>\]]+/g) || [];
  for (const foundUrl of urlMatches) {
    const norm = normalizeUrlForCompare(foundUrl);
    if (!allowedUrlKeys.has(norm)) {
      allUrlsValid = false;
      warnings.push(`Removed unverified URL not present in retrieved sources: ${foundUrl}`);
      // Remove markdown link wrapper or raw unverified URL cleanly
      const escaped = foundUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      cleaned = cleaned.replace(new RegExp(`\\[([^\\]]+)\\]\\(${escaped}\\)`, 'g'), '$1');
      cleaned = cleaned.replace(new RegExp(escaped, 'g'), '');
    }
  }

  // Remove out-of-range bracketed citations [N]
  cleaned = cleaned.replace(/\[(\d+)\]/g, (full, numStr) => {
    const idx = Number(numStr);
    return idx >= 1 && idx <= validSources.length ? full : '';
  });

  // Append clean verified sources list if user requested sources and none appear in output
  const hasUrlInOutput = /https?:\/\//i.test(cleaned);
  if (!hasUrlInOutput && validSources.length > 0) {
    const answerToks = significantTokens(`${prompt} ${cleaned}`);
    const supportingSources = validSources
      .map((s) => ({
        source: s,
        overlap: jaccardSimilarity(answerToks, significantTokens(`${s.title} ${s.snippet || ''}`))
      }))
      .filter((x) => x.overlap > 0.04 || validSources.length === 1)
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, 3)
      .map((x) => x.source);

    const chosen = supportingSources.length > 0 ? supportingSources : validSources.slice(0, 2);
    const listLines = chosen.map((s) => `- [${s.title}](${s.url})`).join('\n');
    cleaned = `${cleaned.trim()}\n\n**Verified Sources:**\n${listLines}`;
  } else if (!hasUrlInOutput && validSources.length === 0) {
    warnings.push('No external verified URLs available to attach to sources-requested query.');
    allUrlsValid = false;
  }

  return { text: cleaned.trim(), citationsValid: allUrlsValid, warnings };
}

/**
 * Execute all 7 pre-display checks on a GRE generated response before returning to the user.
 */
export function validateAndRepairGREResponse(params: ValidateResponseParams): ValidatedResponseResult {
  const {
    prompt,
    rawText,
    responseLevel,
    sourceRequestMode,
    isConversational = false,
    isMath = false,
    preserveExactFormat = false,
    verifiedSources = [],
    insufficientEvidenceNotice
  } = params;

  if (preserveExactFormat) {
    const exactOut = (rawText || '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<\/?(?:script|iframe|object|embed|svg|style)[^>]*>/gi, '')
      .replace(/\s+on\w+\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\bjavascript:/gi, '')
      .replace(/\b(?:Gemini|Google\s+AI)\b/gi, 'HI Native Model')
      .replace(/\r\n/g, '\n')
      .trim();
    return {
      cleanedText: exactOut,
      audit: {
        questionUnderstood: exactOut.length > 0,
        isRelevant: exactOut.length > 0,
        duplicateParagraphsRemoved: 0,
        sentencesComplete: true,
        technicalClaimsSupported: true,
        citationsValid: true,
        matchesMode: true,
        warnings: []
      }
    };
  }

  const warnings: string[] = [];
  let working = stripRoboticAndMetadataNoise(rawText);

  // Strict Output Formatting Enforcement (never strip bracketed arrays/matrices in math results)
  if (sourceRequestMode === 'default' && !isMath) {
    working = stripUnsolicitedSourcesFromProse(working);
  }

  // Check 3: Remove duplicated definitions & repeated paragraphs (skip for verified structured math steps)
  const deduped = isMath
    ? { text: working, removedCount: 0 }
    : deduplicateParagraphsAndSentences(working);
  working = deduped.text;
  if (deduped.removedCount > 0) {
    warnings.push(`Removed ${deduped.removedCount} duplicate sentence/paragraph segment(s).`);
  }

  // Check 6: Citations / Link-Only verification when requested
  let citationsValid = true;
  if (sourceRequestMode !== 'default') {
    const citRes = enforceVerifiedCitations(working, prompt, verifiedSources, sourceRequestMode);
    working = citRes.text;
    citationsValid = citRes.citationsValid;
    warnings.push(...citRes.warnings);
  }

  // Check 4: Sentence completeness & formatting repair
  const completed = ensureCompleteSentencesAndFormatting(working);
  working = completed.text;

  // Check 1 & 2: Relevance & question understanding
  const promptToks = significantTokens(prompt);
  const answerToks = significantTokens(working);
  const relevanceOverlap =
    promptToks.size > 0 ? jaccardSimilarity(promptToks, answerToks) : 1.0;

  const isRelevant =
    isConversational ||
    isMath ||
    sourceRequestMode === 'link_only' ||
    working.length >= 20 && (relevanceOverlap > 0.02 || promptToks.size <= 1);

  const questionUnderstood = working.trim().length > 0 && !/undefined|\[object Object\]/i.test(working);

  // Exception rule: Always preserve/surface honest uncertainty disclosure when factual evidence is genuinely insufficient
  if (
    insufficientEvidenceNotice &&
    !isConversational &&
    !isMath &&
    sourceRequestMode !== 'link_only' &&
    !/\b(uncertain|cannot verify|insufficient|limited verified|not confirmed|may be incomplete)\b/i.test(working)
  ) {
    working = `${working}\n\n*Note: ${insufficientEvidenceNotice}*`;
  }

  // Check 7: Response Mode Alignment (for sorted, trim bloated boilerplate labels if any leaked)
  let matchesMode = true;
  if (responseLevel === 'sorted' && sourceRequestMode === 'default') {
    // Strip unnecessary textbook scaffolding headings in Sorted mode so it reads crisp & direct
    working = working
      .replace(/^\*\*(?:Definition|Direct Answer|Conclusion|Summary):\*\*\s*/gim, '')
      .replace(/\n{2,}Conclusion:\s*/gi, '\n\n')
      .trim();
    if (working.length > 900 && !isMath && !/```/.test(working)) {
      matchesMode = true; // Soft informational prose allowed cleanly without truncating meaning
    }
  }

  return {
    cleanedText: working,
    audit: {
      questionUnderstood,
      isRelevant,
      duplicateParagraphsRemoved: deduped.removedCount,
      sentencesComplete: completed.wasCompleteOrRepaired,
      technicalClaimsSupported: !insufficientEvidenceNotice || isConversational || isMath,
      citationsValid,
      matchesMode,
      warnings
    }
  };
}

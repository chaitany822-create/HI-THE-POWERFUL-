/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Central Intelligence Engine (Tool Planner & Parallel Orchestrator)
 *
 * Coordinates:
 *   1. Pre-Retrieval Intent & Multimodal Analysis (classifyGREIntent)
 *   2. Conversation Memory Resolution
 *   3. Parallel Independent Tool Execution:
 *      - Arbitrary-Precision Math Engine (BigInt + Decimal)
 *      - Dedicated Translation Engine (Server Translation Service)
 *      - Multimodal Vision/Document Attachment Processor
 *      - Knowledge Base + Live Web Search Acquisition (only when factually warranted)
 *   4. Honest Tool Execution Audit Trail (executed / skipped / failed)
 */

import { GREAttachmentInput, ToolExecutionRecord } from '../aie/types';
import { classifyGREIntent, IntentClassification } from './intentClassifier';
import { evaluateExactMathExpression, MathEvaluationOutput } from './mathEngine';
import { globalContextManager } from './contextManager';
import {
  translateMultiTargetBatch,
  TRANSLATION_LANGUAGES,
  TranslationResult
} from '../server/translationService';

export interface ProcessedAttachment {
  name: string;
  mimeType: string;
  kind: GREAttachmentInput['kind'];
  sizeBytes: number;
  cleanBase64?: string;
  textContent?: string;
  isInlineMedia: boolean;
}

export interface EmbeddedMathItem {
  fragment: string;
  evaluation: MathEvaluationOutput;
}

export interface CentralIntelligencePlanResult {
  routingDecision: string;
  intentInfo: IntentClassification;
  resolvedQuery: string;
  wasReferenceResolved: boolean;
  standaloneMathEval: MathEvaluationOutput | null;
  embeddedMathResults: EmbeddedMathItem[];
  translationResult: TranslationResult | null;
  multiTranslationResults: TranslationResult[];
  processedAttachments: ProcessedAttachment[];
  supplementalToolFacts: string[];
  toolsUsed: ToolExecutionRecord[];
}

const INLINE_MEDIA_MIME_PREFIXES = ['image/', 'audio/'];
const INLINE_MEDIA_EXACT_MIMES = new Set(['application/pdf']);

function stripBase64DataUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  const commaIdx = trimmed.indexOf('base64,');
  if (commaIdx !== -1 && trimmed.startsWith('data:')) {
    return trimmed.slice(commaIdx + 7).replace(/\s+/g, '');
  }
  return trimmed.replace(/\s+/g, '');
}

export function processMediaAttachments(
  attachments?: GREAttachmentInput[]
): { processed: ProcessedAttachment[]; toolRecord: ToolExecutionRecord } {
  const start = performance.now();
  if (!attachments || attachments.length === 0) {
    return {
      processed: [],
      toolRecord: {
        tool: 'multimodal_vision_doc',
        label: 'Multimodal Vision & Docs',
        status: 'skipped',
        latencyMs: 0,
        summary: 'No files or images attached.'
      }
    };
  }

  const processed: ProcessedAttachment[] = [];
  for (const att of attachments.slice(0, 6)) {
    const mime = (att.mimeType || 'application/octet-stream').toLowerCase().trim();
    const isBinaryMedia =
      INLINE_MEDIA_MIME_PREFIXES.some((p) => mime.startsWith(p)) ||
      INLINE_MEDIA_EXACT_MIMES.has(mime);

    const cleanBase64 = isBinaryMedia ? stripBase64DataUrl(att.dataBase64) : undefined;
    const textContent =
      att.textContent && typeof att.textContent === 'string'
        ? att.textContent.slice(0, 28000)
        : !isBinaryMedia && att.dataBase64
        ? Buffer.from(stripBase64DataUrl(att.dataBase64) || '', 'base64').toString('utf8').slice(0, 28000)
        : undefined;

    if (cleanBase64 || textContent) {
      processed.push({
        name: att.name || 'attachment',
        mimeType: mime,
        kind: att.kind || (mime.startsWith('image/') ? 'image' : mime === 'application/pdf' ? 'pdf' : mime.startsWith('audio/') ? 'audio' : 'text'),
        sizeBytes: Number(att.sizeBytes || 0),
        cleanBase64,
        textContent,
        isInlineMedia: Boolean(cleanBase64 && isBinaryMedia)
      });
    }
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - start));
  if (processed.length === 0) {
    return {
      processed: [],
      toolRecord: {
        tool: 'multimodal_vision_doc',
        label: 'Multimodal Vision & Docs',
        status: 'failed',
        latencyMs,
        summary: 'Attached files had empty or unsupported payloads.'
      }
    };
  }

  const summaryNames = processed.map((p) => `${p.name} (${p.kind})`).join(', ');
  return {
    processed,
    toolRecord: {
      tool: 'multimodal_vision_doc',
      label: 'Multimodal Vision & Docs',
      status: 'executed',
      latencyMs,
      summary: `Prepared ${processed.length} attachment(s): ${summaryNames}`
    }
  };
}

/**
 * Extract embedded math expressions from compound prompts, e.g.:
 * "Calculate 999! and translate 'hello' to Hindi" -> ["999!"]
 * "What is 123456789 * 987654321 and also explain photosynthesis?" -> ["123456789 * 987654321"]
 */
function extractEmbeddedMathFragments(prompt: string): string[] {
  const candidates = new Set<string>();
  const factorialMatches = prompt.match(/\b\d{1,5}\s*!/g) || [];
  for (const m of factorialMatches) candidates.add(m.trim());

  const arithRx = /(?:\b|^|\()(-?\d+(?:\.\d+)?(?:\s*(?:\^|\*\*|[+\-*/×÷%])\s*-?\d+(?:\.\d+)?)+)/g;
  let match: RegExpExecArray | null;
  while ((match = arithRx.exec(prompt)) !== null) {
    if (match[1]) candidates.add(match[1].trim());
  }

  const pctMatch = prompt.match(/\b\d+(?:\.\d+)?%\s+of\s+-?\d+(?:\.\d+)?/gi) || [];
  for (const m of pctMatch) candidates.add(m.trim());

  return Array.from(candidates).slice(0, 4);
}

/**
 * Detect quoted or clause-level translation request across ONE OR MANY target languages.
 * Examples:
 *   - "Translate 'Good morning, friend' into Hindi, Gujarati, French, German, and Japanese."
 *   - "Calculate 999! and translate 'Good morning' to Hindi"
 */
function extractTranslationRequestParts(prompt: string): {
  phrase: string;
  targetLangCodes: string[];
  targetLangNames: string[];
} | null {
  const matchedLangs: Array<{ code: string; name: string; index: number }> = [];
  for (const l of TRANSLATION_LANGUAGES) {
    const rx = new RegExp(`\\b${l.name}\\b`, 'i');
    const m = rx.exec(prompt);
    if (m) {
      // Ensure it isn't actually "from <Lang>"
      const before = prompt.slice(Math.max(0, m.index - 12), m.index).toLowerCase();
      if (!/\bfrom\s+$/.test(before)) {
        matchedLangs.push({ code: l.code, name: l.name, index: m.index });
      }
    }
  }
  if (matchedLangs.length === 0) return null;

  matchedLangs.sort((a, b) => a.index - b.index);
  const targetLangCodes = matchedLangs.map((l) => l.code);
  const targetLangNames = matchedLangs.map((l) => l.name);

  // Check quoted string first: translate "Good morning, friend" into ...
  const quoted = prompt.match(/(?:translate|say)\s+["'“‘]([^"'”’]{1,400})["'”’]/i);
  if (quoted && quoted[1]) {
    return {
      phrase: quoted[1].trim(),
      targetLangCodes,
      targetLangNames
    };
  }

  // Fallback clause extraction: translate X into <FirstLang>...
  const firstLang = matchedLangs[0];
  const clause = prompt.match(
    new RegExp(`(?:translate|how do you say)\\s+(.{1,250}?)\\s+(?:to|into|in)\\s+${firstLang.name}\\b`, 'i')
  );
  if (clause && clause[1]) {
    const cleaned = clause[1].replace(/^["'“‘]|["'”’]$/g, '').trim();
    if (cleaned) {
      return {
        phrase: cleaned,
        targetLangCodes,
        targetLangNames
      };
    }
  }

  return null;
}

export interface ToolOrchestrationCallbacks<TKnowledge> {
  acquireKnowledge?: (resolvedQuery: string, intentInfo: IntentClassification) => Promise<{
    result: TKnowledge;
    kbHitsCount: number;
    webDocsCount: number;
    sourcesCount: number;
    skippedReason?: string;
  }>;
}

export async function orchestrateParallelTools<TKnowledge = null>(
  params: {
    userPrompt: string;
    sessionId: string;
    attachments?: GREAttachmentInput[];
    hasHistory?: boolean;
    disableExternalTranslationLLM?: boolean;
  },
  callbacks: ToolOrchestrationCallbacks<TKnowledge> = {}
): Promise<{
  plan: CentralIntelligencePlanResult;
  knowledgePayload: TKnowledge | null;
}> {
  const { userPrompt, sessionId, attachments } = params;
  const toolsUsed: ToolExecutionRecord[] = [];

  // 1. Pre-Retrieval Intent & Multimodal Routing
  const intentStart = performance.now();
  const hasHistory =
    typeof params.hasHistory === 'boolean'
      ? params.hasHistory
      : globalContextManager.getSessionHistory(sessionId).length > 0;
  const intentInfo = classifyGREIntent(userPrompt, {
    attachmentCount: attachments?.length || 0,
    hasHistory
  });
  const resolution = globalContextManager.resolveFollowUpQuery(sessionId, userPrompt.trim());
  const resolvedQuery = resolution.resolvedQuery || userPrompt.trim();

  toolsUsed.push({
    tool: 'intent_router',
    label: 'Intent Router',
    status: 'executed',
    latencyMs: Math.max(1, Math.round(performance.now() - intentStart)),
    summary: `Classified as ${intentInfo.category}${intentInfo.isCompoundRequest ? ' (compound multi-tool)' : ''}`
  });

  toolsUsed.push({
    tool: 'conversation_memory',
    label: 'Conversation Memory',
    status: 'executed',
    latencyMs: 1,
    summary: resolution.wasResolved
      ? `Resolved follow-up reference ("${resolution.referencedTopic || 'prior topic'}")`
      : `Session memory loaded (${sessionId})`
  });

  // 2. Multimodal Attachment Processing
  const attOutcome = processMediaAttachments(attachments);
  toolsUsed.push(attOutcome.toolRecord);

  // 3. Standalone exact math shortcut check (pure math expression, no word problems, no attachments, no compound non-math intents)
  const standaloneMathEval =
    !intentInfo.isCompoundRequest &&
    intentInfo.category === 'math_calculation' &&
    attOutcome.processed.length === 0 &&
    !intentInfo.hasTranslationIntent &&
    !intentInfo.hasCodingIntent
      ? evaluateExactMathExpression(userPrompt)
      : null;

  if (standaloneMathEval) {
    toolsUsed.push({
      tool: 'math_engine',
      label: 'BigInt & Decimal Math Engine',
      status: 'executed',
      latencyMs: 2,
      summary: `Verified exact arithmetic: ${standaloneMathEval.verification.method}`
    });
    toolsUsed.push({
      tool: 'live_search',
      label: 'Live Web & Knowledge Search',
      status: 'skipped',
      latencyMs: 0,
      summary: 'Bypassed external search for deterministic exact arithmetic.'
    });

    return {
      plan: {
        routingDecision: `deterministic_math (${standaloneMathEval.verification.method})`,
        intentInfo,
        resolvedQuery,
        wasReferenceResolved: resolution.wasResolved,
        standaloneMathEval,
        embeddedMathResults: [{ fragment: standaloneMathEval.expression, evaluation: standaloneMathEval }],
        translationResult: null,
        multiTranslationResults: [],
        processedAttachments: attOutcome.processed,
        supplementalToolFacts: [],
        toolsUsed
      },
      knowledgePayload: null
    };
  }

  // 4. Parallel Execution of Independent Tools for Compound / Factual / Multimodal / Conversational Flows
  const mathTask = (async (): Promise<{
    items: EmbeddedMathItem[];
    record: ToolExecutionRecord;
  }> => {
    if (!intentInfo.hasMathIntent) {
      return {
        items: [],
        record: {
          tool: 'math_engine',
          label: 'BigInt & Decimal Math Engine',
          status: 'skipped',
          latencyMs: 0,
          summary: 'No mathematical calculation detected.'
        }
      };
    }
    const t0 = performance.now();
    const fragments = extractEmbeddedMathFragments(userPrompt);
    const items: EmbeddedMathItem[] = [];
    const direct = evaluateExactMathExpression(userPrompt);
    if (direct) {
      items.push({ fragment: direct.expression, evaluation: direct });
    } else {
      for (const frag of fragments) {
        const evalRes = evaluateExactMathExpression(frag);
        if (evalRes) {
          items.push({ fragment: frag, evaluation: evalRes });
        }
      }
    }
    const ms = Math.max(1, Math.round(performance.now() - t0));
    if (items.length === 0) {
      return {
        items: [],
        record: {
          tool: 'math_engine',
          label: 'BigInt & Decimal Math Engine',
          status: 'skipped',
          latencyMs: ms,
          summary: 'Symbolic/narrative math query routed to reasoning generator.'
        }
      };
    }
    return {
      items,
      record: {
        tool: 'math_engine',
        label: 'BigInt & Decimal Math Engine',
        status: 'executed',
        latencyMs: ms,
        summary: `Computed ${items.length} exact expression(s) via BigInt/Decimal`
      }
    };
  })();

  const translationTask = (async (): Promise<{
    results: TranslationResult[];
    record: ToolExecutionRecord;
    error?: any;
  }> => {
    if (!intentInfo.hasTranslationIntent) {
      return {
        results: [],
        record: {
          tool: 'translation_engine',
          label: 'Translation Engine',
          status: 'skipped',
          latencyMs: 0,
          summary: 'No translation request detected.'
        }
      };
    }
    if (params.disableExternalTranslationLLM) {
      return {
        results: [],
        record: {
          tool: 'translation_engine',
          label: 'Translation Engine',
          status: 'skipped',
          latencyMs: 0,
          summary: 'External commercial translation bypassed; handled directly by HI Native Transformer.'
        }
      };
    }
    const parts = extractTranslationRequestParts(userPrompt);
    if (!parts) {
      return {
        results: [],
        record: {
          tool: 'translation_engine',
          label: 'Translation Engine',
          status: 'skipped',
          latencyMs: 1,
          summary: 'Handled directly by multilingual generative model.'
        }
      };
    }
    const t0 = performance.now();
    try {
      const trList = await translateMultiTargetBatch({
        text: parts.phrase,
        sourceLang: 'auto',
        targetLangCodes: parts.targetLangCodes
      });
      return {
        results: trList,
        record: {
          tool: 'translation_engine',
          label: 'Translation Engine',
          status: 'executed',
          latencyMs: Math.max(1, Math.round(performance.now() - t0)),
          summary: `Translated "${parts.phrase.slice(0, 40)}" → ${parts.targetLangNames.join(', ')}`
        }
      };
    } catch (err: any) {
      return {
        results: [],
        error: err,
        record: {
          tool: 'translation_engine',
          label: 'Translation Engine',
          status: 'failed',
          latencyMs: Math.max(1, Math.round(performance.now() - t0)),
          summary: `Translation engine error: ${err?.message || 'unavailable'}`
        }
      };
    }
  })();

  const knowledgeTask = (async (): Promise<{
    payload: TKnowledge | null;
    kbRecord: ToolExecutionRecord;
    searchRecord: ToolExecutionRecord;
  }> => {
    if (!intentInfo.requiresKnowledgeRetrieval || !callbacks.acquireKnowledge) {
      const reason = intentInfo.isConversationalDirect
        ? `Bypassed retrieval for direct ${intentInfo.category}`
        : 'Retrieval not required for this query';
      return {
        payload: null,
        kbRecord: {
          tool: 'knowledge_base',
          label: 'Knowledge Base',
          status: 'skipped',
          latencyMs: 0,
          summary: reason
        },
        searchRecord: {
          tool: 'live_search',
          label: 'Live Web Search',
          status: 'skipped',
          latencyMs: 0,
          summary: reason
        }
      };
    }

    const t0 = performance.now();
    try {
      const acq = await callbacks.acquireKnowledge(resolvedQuery, intentInfo);
      const ms = Math.max(1, Math.round(performance.now() - t0));
      return {
        payload: acq.result,
        kbRecord: {
          tool: 'knowledge_base',
          label: 'Knowledge Base',
          status: acq.kbHitsCount > 0 ? 'executed' : 'skipped',
          latencyMs: ms,
          summary: acq.kbHitsCount > 0 ? `Matched ${acq.kbHitsCount} internal knowledge entry(s)` : 'No local KB override needed'
        },
        searchRecord: {
          tool: 'live_search',
          label: 'Live Web Search',
          status: acq.webDocsCount > 0 ? 'executed' : acq.skippedReason ? 'skipped' : 'executed',
          latencyMs: ms,
          summary: acq.skippedReason
            ? acq.skippedReason
            : `Retrieved ${acq.webDocsCount} live reference document(s)`
        }
      };
    } catch (err: any) {
      const ms = Math.max(1, Math.round(performance.now() - t0));
      return {
        payload: null,
        kbRecord: {
          tool: 'knowledge_base',
          label: 'Knowledge Base',
          status: 'failed',
          latencyMs: ms,
          summary: err?.message || 'Knowledge lookup error'
        },
        searchRecord: {
          tool: 'live_search',
          label: 'Live Web Search',
          status: 'failed',
          latencyMs: ms,
          summary: err?.message || 'Live search failed'
        }
      };
    }
  })();

  const [mathRes, trRes, knRes] = await Promise.all([mathTask, translationTask, knowledgeTask]);

  toolsUsed.push(mathRes.record, trRes.record, knRes.kbRecord, knRes.searchRecord);

  // 5. Build supplemental verified tool facts so the generative synthesizer reflects exact math & translations
  const supplementalToolFacts: string[] = [];
  for (const m of mathRes.items) {
    const stepSummary = m.evaluation.steps.map((s) => `${s.label}: ${s.detail}`).join(' | ');
    supplementalToolFacts.push(
      `VERIFIED EXACT MATH RESULT (${m.evaluation.expression}): EXACT RESULT = ${m.evaluation.exactResult} [${m.evaluation.verification.method}]. Steps: ${stepSummary}`
    );
  }
  for (const tr of trRes.results) {
    supplementalToolFacts.push(
      `VERIFIED TRANSLATION (${tr.detectedSourceName} -> ${tr.targetName}): "${tr.translatedText}"${
        tr.romanization ? ` (Pronunciation: ${tr.romanization})` : ''
      }`
    );
  }
  if (attOutcome.processed.length > 0) {
    const attDesc = attOutcome.processed
      .map((a) => `${a.name} (${a.mimeType}, ${a.isInlineMedia ? 'attached media stream' : 'attached text document'})`)
      .join('; ');
    supplementalToolFacts.push(`ATTACHED USER MEDIA/DOCUMENTS: ${attDesc}`);
  }

  const routingDecision = `${intentInfo.category} -> [${toolsUsed
    .filter((t) => t.status === 'executed')
    .map((t) => t.tool)
    .join(', ')}]`;

  return {
    plan: {
      routingDecision,
      intentInfo,
      resolvedQuery,
      wasReferenceResolved: resolution.wasResolved,
      standaloneMathEval: null,
      embeddedMathResults: mathRes.items,
      translationResult: trRes.results[0] || null,
      multiTranslationResults: trRes.results,
      processedAttachments: attOutcome.processed,
      supplementalToolFacts,
      toolsUsed
    },
    knowledgePayload: knRes.payload
  };
}

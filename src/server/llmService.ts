/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Server-Side Generative Response Engine (GRE) Inference Service
 *
 * Inference Hierarchy:
 *   1. Native HI Transformer (`hi_native_llm` via `HIForCausalLM`) when trained
 *      and loaded from a verified active checkpoint.
 *   2. Evidence-Grounded Synthesis Engine: Deterministic mathematical evaluator,
 *      multilingual lexicon translation, conversational identity handler, and
 *      complete-sentence KB + Vault + live evidence synthesis across Sorted, Mid,
 *      and High modes. Zero external commercial LLM APIs or Gemini calls.
 */

import { GREAttachmentInput, LLMProviderId, ToolExecutionRecord } from '../aie/types';
import { globalSourceConnectors } from '../engine/connectors/sourceConnectors';
import { globalContextManager } from '../gre/contextManager';
import { globalKnowledgeBase, detectQuestionType, KnowledgeEntry } from '../engine/knowledge/knowledgeBase';
import { IndexedDocument } from '../engine/types';
import { executeGoogleCustomSearch, getSearchIntegrationsStatus } from './searchIntegrations';
import {
  detectSourceRequestIntent,
  extractCompleteSentences,
  isNonEvidenceCategoryOrIndexPage,
  SourceRequestMode,
  validateAndRepairGREResponse,
  ValidationAuditReport
} from '../gre/responseValidator';
import {
  generateWithHINativeLLM,
  getHINativeHealth,
  HINativeHealthStatus,
  reloadHINativeCheckpoint,
  streamWithHINativeLLM
} from './hiLLMClient';
import { globalVaultStorage } from './knowledgeVault/vaultStorage';

import {
  classifyGREIntent,
  GREIntentCategory
} from '../gre/intentClassifier';
import {
  evaluateExactMathExpression,
  MathEvaluationOutput
} from '../gre/mathEngine';
import {
  orchestrateParallelTools,
  ProcessedAttachment
} from '../gre/centralIntelligenceEngine';
import {
  EngineDiagnosticError,
  getUnifiedModelDiagnostics
} from './unifiedModelClient';
import { globalHINativeTrainer } from './hiNativeTrainingService';
import { globalProviderRoutingAudit } from './providerRoutingAudit';

export type ResponseLevel = 'sorted' | 'mid' | 'high';

export type ConversationalIntent =
  | 'greeting'
  | 'identity'
  | 'casual'
  | 'translation_tutor'
  | 'clarification_needed'
  | 'factual'
  | 'technical'
  | 'explanation'
  | 'research'
  | 'creative'
  | 'practical'
  | 'empathetic';

export type EmotionalTone = 'neutral' | 'curious' | 'frustrated' | 'stressed' | 'excited' | 'uncertain';

export interface PromptAnalysis {
  intent: ConversationalIntent;
  intentCategory: GREIntentCategory;
  tone: EmotionalTone;
  sourceRequestMode: SourceRequestMode;
  needsKnowledgeRetrieval: boolean;
  isConversational: boolean;
  preserveExactFormat: boolean;
  resolvedQuery: string;
  adaptiveMaxTokens: number;
  adaptiveTemperature: number;
}

export interface GroundingSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface LLMGenerationRequest {
  userPrompt: string;
  conversationId?: string;
  history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  responseLevel?: ResponseLevel;
  domainContext?: string[];
  mediaAttachments?: GREAttachmentInput[];
  systemInstructionOverride?: string;
  preferredProviderId?: LLMProviderId;
  checkpoint?: string;
  signal?: AbortSignal;
  askAiNativeOnly?: boolean;
}

export interface LLMGenerationOutput {
  text: string;
  providerUsed: LLMProviderId;
  model: string;
  groundingSources?: GroundingSource[];
  toolsUsed?: ToolExecutionRecord[];
  routingDecision?: string;
  promptTokensEstimate: number;
  completionTokensEstimate: number;
  tokensPerSec?: number;
  analysis?: PromptAnalysis;
  validationAudit?: ValidationAuditReport;
}

export interface IndependentLLMStatus {
  configured: boolean;
  activeProvider: LLMProviderId | null;
  activeModel: string | null;
  fastModel: string | null;
  missingInfrastructureMessage: string | null;
  hiNativeHealth: HINativeHealthStatus;
  modelDiagnostics?: Awaited<ReturnType<typeof getUnifiedModelDiagnostics>>;
}

export class IndependentLLMNotConfiguredError extends Error {
  public readonly code = 'LLM_NOT_CONFIGURED';
  constructor(message: string) {
    super(message);
    this.name = 'IndependentLLMNotConfiguredError';
  }
}

export const HI_SYSTEM_IDENTITY = {
  name: 'HI',
  platformName: 'HI 3.0',
  summary:
    'HI is an intelligent conversational assistant and knowledge-grounded response engine.',
  capabilities: [
    'Answering everyday questions as well as science, math, history, geography, and technology topics clearly',
    'Adapting explanation depth to Sorted (concise), Mid (balanced with an example), or High (comprehensive with examples and conclusion)',
    'Solving mathematical calculations step by step',
    'Writing, debugging, and explaining software code across languages',
    'Translating phrases and assisting with language learning',
    'Cross-checking factual claims internally against authoritative encyclopedic and scientific knowledge'
  ]
};

export function stripRoboticFillers(rawText: string): string {
  const openers = [
    /^(certainly|of course|sure|absolutely|gladly)[!,.]?\s+(here\s+is|here's|let's|i'd\s+be\s+happy\s+to|i\s+can\s+help)[^.:\n]{0,90}[.:\n]+\s*/i,
    /^(that(?:'s| is)\s+(?:a\s+)?(?:great|good|interesting|excellent|fascinating)\s+question[.!]*\s*)/i,
    /^(let's\s+explore\s+this\s+topic[.!]*\s*)/i,
    /^(as\s+an\s+ai(?:\s+language\s+model)?[,:]?\s*)/i,
    /^(in\s+summary,\s+to\s+answer\s+your\s+question[,:]?\s*)/i
  ];
  let cleaned = (rawText || '').trim();
  for (let pass = 0; pass < 2; pass++) {
    for (const rx of openers) {
      cleaned = cleaned.replace(rx, '').trimStart();
    }
  }
  return cleaned || (rawText || '').trim();
}

/**
 * Arbitary-precision exact mathematical expression evaluator powered by BigInt & Decimal.
 */
export function evaluateExactMath(prompt: string): MathEvaluationOutput | null {
  return evaluateExactMathExpression(prompt);
}

export function classifyPrompt(
  prompt: string,
  sessionId: string = 'default_session',
  responseLevel: ResponseLevel = 'sorted',
  attachmentCount: number = 0,
  hasHistory: boolean = false
): PromptAnalysis {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();
  const sourceRequestMode = detectSourceRequestIntent(clean);
  const sessionHasHistory = hasHistory || globalContextManager.getSessionHistory(sessionId).length > 0;
  const preIntent = classifyGREIntent(clean, { attachmentCount, hasHistory: sessionHasHistory });

  const resolution = globalContextManager.resolveFollowUpQuery(sessionId, clean);
  const resolvedQuery = resolution.resolvedQuery || clean;

  let tone: EmotionalTone = 'neutral';
  if (/\b(stuck|frustrated|broken|failing|doesn't work|not working|keeps crashing|error|bug)\b/i.test(lower)) {
    tone = 'frustrated';
  } else if (/\b(worried|anxious|overwhelmed|stressed|confused|lost|struggling)\b/i.test(lower)) {
    tone = 'stressed';
  } else if (/\b(awesome|amazing|excited|cool|love|curious|fascinating)\b/i.test(lower)) {
    tone = 'excited';
  } else if (/\b(maybe|not sure|unsure|i think|possibly|could it be)\b/i.test(lower)) {
    tone = 'uncertain';
  } else if (/\?$/.test(clean) || /^(what|why|how|when|where|who|which)\b/i.test(lower)) {
    tone = 'curious';
  }

  let intent: ConversationalIntent = 'explanation';
  if (preIntent.category === 'greeting') {
    intent = 'greeting';
  } else if (preIntent.category === 'assistant_identity') {
    intent = 'identity';
  } else if (preIntent.category === 'small_talk') {
    intent = 'casual';
  } else if (preIntent.category === 'translation_request') {
    intent = 'translation_tutor';
  } else if (/\b(i feel|feeling stressed|overwhelmed|sad|anxious|burned out|tired|rough day)\b/i.test(lower)) {
    intent = 'empathetic';
  } else if (preIntent.category === 'general_conversation') {
    intent = 'casual';
  } else if (preIntent.category === 'coding_request') {
    intent = 'technical';
  } else if (preIntent.category === 'research_request') {
    intent = 'research';
  } else if (preIntent.category === 'creative_writing') {
    intent = 'creative';
  } else if (
    preIntent.category === 'multimodal_analysis' ||
    preIntent.category === 'compound_multi_tool' ||
    preIntent.category === 'instruction_following' ||
    preIntent.category === 'text_analysis'
  ) {
    intent = 'practical';
  } else if (preIntent.category === 'logical_reasoning' || preIntent.category === 'word_math_problem' || preIntent.category === 'contextual_followup') {
    intent = 'explanation';
  } else if (/\b(story|poem|creative|metaphor|imagine|tagline|brainstorm)\b/i.test(lower)) {
    intent = 'creative';
  } else if (/\b(how to|steps to|guide|checklist|plan|schedule|practical|improve)\b/i.test(lower)) {
    intent = 'practical';
  } else if (preIntent.category === 'factual_question') {
    intent = 'factual';
  }

  const mathHit =
    preIntent.category === 'math_calculation' && !preIntent.isCompoundRequest && attachmentCount === 0
      ? evaluateExactMathExpression(clean)
      : null;
  const isConversational =
    preIntent.isConversationalDirect ||
    intent === 'greeting' ||
    intent === 'identity' ||
    intent === 'casual' ||
    intent === 'empathetic' ||
    (intent as string) === 'clarification_needed';

  const needsKnowledgeRetrieval = !mathHit && preIntent.requiresKnowledgeRetrieval && !isConversational;

  const adaptiveMaxTokens = responseLevel === 'high' ? 750 : responseLevel === 'mid' ? 420 : 180;
  let adaptiveTemperature = 0.4;
  if (intent === 'factual' || intent === 'technical' || intent === 'research') {
    adaptiveTemperature = 0.3;
  } else if (intent === 'creative' || intent === 'casual' || intent === 'empathetic' || intent === 'identity' || intent === 'greeting') {
    adaptiveTemperature = 0.5;
  }

  return {
    intent,
    intentCategory: preIntent.category,
    tone,
    sourceRequestMode,
    needsKnowledgeRetrieval,
    isConversational,
    preserveExactFormat: preIntent.preserveExactFormat,
    resolvedQuery,
    adaptiveMaxTokens,
    adaptiveTemperature
  };
}

export async function getIndependentLLMStatus(): Promise<IndependentLLMStatus> {
  const [legacyHealth, modelDiagnostics] = await Promise.all([
    getHINativeHealth(),
    getUnifiedModelDiagnostics()
  ]);
  const nativeReport = globalHINativeTrainer.getStatusReport();
  const health: HINativeHealthStatus = nativeReport.modelReady
    ? {
        ...legacyHealth,
        modelReady: true,
        activeCheckpointReady: true,
        tokenizerReady: nativeReport.tokenizer?.ready ?? true,
        weightsFinite: true,
        lastError: null,
        architecture: nativeReport.architecture
          ? {
              modelName: nativeReport.architecture.modelName,
              parameterCount: nativeReport.parameterCount,
              layers: nativeReport.architecture.nLayers,
              heads: nativeReport.architecture.nHeads,
              dModel: nativeReport.architecture.dModel,
              vocabSize: nativeReport.tokenizer?.vocabSize || nativeReport.architecture.vocabSize,
              contextLength: nativeReport.architecture.maxSeqLen
            }
          : legacyHealth.architecture
      }
    : legacyHealth;

  const configured = true;

  const activeModel = health.modelReady
    ? ((health.architecture?.modelName as string) || 'HI-Micro-Native')
    : modelDiagnostics.activeModel;

  let missingMsg: string | null = null;
  if (!health.modelReady) {
    const progress = health.trainingProgress;
    if (health.lastError) {
      missingMsg = `HI Transformer checkpoint note: ${health.lastError}`;
    } else if (progress && progress.status === 'training') {
      missingMsg = `HI's local Transformer training (${progress.stage || 'training'} · step ${progress.step}/${progress.totalSteps}) is active; inference routes through HI Evidence-Grounded Synthesis.`;
    } else {
      missingMsg = `Primary inference active via ${modelDiagnostics.activeModel} (HI independent neuro-symbolic + evidence synthesis).`;
    }
  }

  return {
    configured,
    activeProvider: 'hi_native_llm',
    activeModel,
    fastModel: modelDiagnostics.healthyModels[0] || activeModel,
    missingInfrastructureMessage: missingMsg,
    hiNativeHealth: health,
    modelDiagnostics
  };
}

export async function reloadHIModelCheckpoint(checkpoint?: string): Promise<Record<string, any>> {
  return reloadHINativeCheckpoint(checkpoint);
}

const SEARCH_STOP_WORDS = new Set([
  'what', 'is', 'are', 'was', 'were', 'why', 'how', 'when', 'where', 'who', 'which',
  'explain', 'define', 'describe', 'tell', 'me', 'about', 'does', 'do', 'did',
  'the', 'a', 'an', 'of', 'in', 'on', 'to', 'for', 'with', 'and', 'or', 'can', 'you',
  'give', 'show', 'sources', 'source', 'references', 'reference', 'links', 'link', 'url', 'proof',
  'retrieve', 'analyze', 'verified', 'information', 'internet', 'web', 'online', 'search', 'find', 'check', 'from', 'using'
]);

export function extractSearchKeywords(query: string): string {
  const cleaned = query.replace(/[?!.,;:"'()[\]{}]/g, ' ').trim();
  const tokens = cleaned
    .split(/\s+/)
    .filter((w) => w.length > 1 && !SEARCH_STOP_WORDS.has(w.toLowerCase()));
  if (tokens.length > 0 && !(tokens.length === 1 && /^(current|latest|recent|news)$/i.test(tokens[0]))) {
    return tokens.join(' ');
  }
  if (/\b(current|latest|recent|news|today|world|events|internet)\b/i.test(query)) {
    return 'world news science technology';
  }
  return cleaned;
}

interface AcquiredContext {
  internalFacts: string[];
  sources: GroundingSource[];
  kbEntries: KnowledgeEntry[];
  searchDocs: IndexedDocument[];
  insufficientEvidenceNotice?: string;
  mathEval: MathEvaluationOutput | null;
}

// Fast 5-minute TTL cache so switching Sorted / Mid / High or repeating queries skips redundant network latency
const KNOWLEDGE_CONTEXT_CACHE = new Map<string, { data: AcquiredContext; expiry: number }>();
const KNOWLEDGE_CACHE_TTL_MS = 1000 * 60 * 5;

function normalizeTitleKey(title: string): string {
  return (title || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeUrlKey(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, '');
  }
}

function docKeywordRelevance(
  doc: IndexedDocument,
  queryKeywords: string[],
  preferNews: boolean = false
): number {
  if (queryKeywords.length === 0) return doc.type === 'news' && preferNews ? 0.85 : 0.5;
  const titleLower = doc.title.toLowerCase();
  const hay = `${doc.title} ${doc.snippet} ${doc.body}`.toLowerCase();
  let titleHits = 0;
  let bodyHits = 0;
  for (const kw of queryKeywords) {
    if (titleLower.includes(kw.toLowerCase())) titleHits++;
    if (hay.includes(kw.toLowerCase())) bodyHits++;
  }
  const titleScore = titleHits / queryKeywords.length;
  const bodyScore = bodyHits / queryKeywords.length;

  if (preferNews && doc.type === 'news') {
    return titleScore * 0.35 + bodyScore * 0.3 + 0.52;
  }

  // Boost authoritative encyclopedic & scholarly sources cleanly
  const authBoost =
    doc.type === 'wikipedia'
      ? preferNews
        ? 0.08
        : 0.22
      : doc.type === 'academic' || doc.type === 'research'
      ? 0.2
      : /\.edu|\.gov|britannica|ncert|nasa|nih|reuters|apnews|bbc|nature/i.test(doc.url)
      ? 0.22
      : 0.08;
  return titleScore * 0.5 + bodyScore * 0.45 + authBoost;
}

function dedupeRankedDocs(
  docs: IndexedDocument[],
  queryKeywords: string[],
  allowBroadNews: boolean = false,
  preferNews: boolean = false
): IndexedDocument[] {
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const kept: Array<{ doc: IndexedDocument; score: number }> = [];

  for (const doc of docs) {
    if (!doc || isNonEvidenceCategoryOrIndexPage(doc.title, doc.url, doc.snippet)) {
      continue;
    }
    const urlKey = normalizeUrlKey(doc.url);
    const titleKey = normalizeTitleKey(doc.title);
    if ((urlKey && seenUrls.has(urlKey)) || (titleKey.length > 6 && seenTitles.has(titleKey))) {
      continue;
    }

    const relScore = docKeywordRelevance(doc, queryKeywords, preferNews);
    // For broad current-events queries ("current information from the internet"), keep valid retrieved news/web docs
    const threshold =
      preferNews && doc.type === 'news'
        ? 0.05
        : allowBroadNews && (doc.type === 'news' || doc.type === 'web' || doc.type === 'wikipedia')
        ? 0.08
        : 0.25;
    if (relScore < threshold) continue;

    if (urlKey) seenUrls.add(urlKey);
    if (titleKey.length > 6) seenTitles.add(titleKey);
    kept.push({ doc, score: relScore });
  }

  kept.sort((a, b) => b.score - a.score);
  return kept.map((k) => k.doc);
}

async function acquireKnowledgeContext(
  prompt: string,
  analysis: PromptAnalysis,
  existingDomainContext?: string[]
): Promise<AcquiredContext> {
  if (analysis.intentCategory === 'math_calculation') {
    const mathEval = evaluateExactMathExpression(prompt);
    if (mathEval) {
      return {
        internalFacts: [
          `Exact computed result: ${mathEval.summaryLine}`,
          ...mathEval.steps.map((s) => `${s.label}: ${s.detail}`)
        ],
        sources: [],
        kbEntries: [],
        searchDocs: [],
        mathEval
      };
    }
  }

  if (existingDomainContext && existingDomainContext.length > 0) {
    return {
      internalFacts: existingDomainContext.slice(0, 4).map((c) => extractCompleteSentences(c, 500)),
      sources: [],
      kbEntries: [],
      searchDocs: [],
      mathEval: null
    };
  }

  if (!analysis.needsKnowledgeRetrieval) {
    return { internalFacts: [], sources: [], kbEntries: [], searchDocs: [], mathEval: null };
  }

  const keywordQuery = extractSearchKeywords(analysis.resolvedQuery.trim());
  const isBroadCurrentInfoQuery =
    keywordQuery === 'world news science technology' ||
    /\b(current\s+information|from\s+the\s+internet|latest\s+news|recent\s+events|current\s+events)\b/i.test(prompt);
  const isNewsQuery =
    isBroadCurrentInfoQuery ||
    /\b(news|latest|today|2025|2026|recent|breaking|current|internet)\b/i.test(prompt);
  const cacheKey = `${keywordQuery.toLowerCase()}::${isBroadCurrentInfoQuery ? 'current_news' : analysis.intent === 'research' ? 'research' : 'general'}`;
  const cached = KNOWLEDGE_CONTEXT_CACHE.get(cacheKey);
  if (cached && cached.expiry > Date.now()) {
    return cached.data;
  }

  // 1. Instant local Centralized Knowledge Base check (filtered by strong keyword overlap so broad partial words don't hijack!)
  const kbResult = isBroadCurrentInfoQuery
    ? { matchedEntries: [] }
    : globalKnowledgeBase.queryKnowledge(analysis.resolvedQuery);
  const queryKeywords = keywordQuery.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const relevantKbEntries = kbResult.matchedEntries.filter((entry) => {
    if (queryKeywords.length === 0) return true;
    const hay = `${entry.title} ${entry.keywords.join(' ')} ${entry.summary}`.toLowerCase();
    const matched = queryKeywords.filter((kw) => hay.includes(kw)).length;
    return matched / queryKeywords.length >= 0.5;
  });

  // 2. Targeted parallel live retrieval (Wikipedia + Open Web + selective OpenAlex/News/Google)
  const externalDocs: IndexedDocument[] = [];
  if (keywordQuery.length >= 2) {
    const isScientificOrAcademic =
      !isBroadCurrentInfoQuery &&
      (analysis.intent === 'research' ||
        analysis.intent === 'technical' ||
        /\b(science|physics|biology|chemistry|photosynthesis|gravity|scattering|atmosphere|computer|quantum|cell|dna|theory|effect)\b/i.test(
          keywordQuery
        ));
    const googleConfigured = getSearchIntegrationsStatus().googleSearch.configured;

    const tasks: Array<Promise<IndexedDocument[]>> = [];

    if (!isBroadCurrentInfoQuery) {
      tasks.push(
        globalSourceConnectors
          .searchWikipediaDetailed(keywordQuery, { limit: 5, lang: 'en' })
          .then((r) => r.documents)
          .catch(() => []),
        globalSourceConnectors
          .searchOpenWebDetailed(keywordQuery, { limit: 4 })
          .then((r) => r.documents)
          .catch(() => [])
      );
    } else {
      tasks.push(
        globalSourceConnectors
          .searchNewsDetailed('technology science', 6)
          .then((r) => r.documents)
          .catch(() => []),
        globalSourceConnectors
          .searchNewsDetailed('world science', 4)
          .then((r) => r.documents)
          .catch(() => []),
        globalSourceConnectors
          .searchOpenWebDetailed('science technology', { limit: 3 })
          .then((r) => r.documents)
          .catch(() => [])
      );
    }

    if (isScientificOrAcademic) {
      tasks.push(
        globalSourceConnectors
          .searchOpenAlexDetailed(keywordQuery, 3)
          .then(async (r) => {
            if (r.documents.length > 0) return r.documents;
            const crossref = await globalSourceConnectors.searchCrossrefDetailed(keywordQuery, 3);
            return crossref.documents;
          })
          .catch(() => [])
      );
    }

    if (isNewsQuery && !isBroadCurrentInfoQuery) {
      tasks.push(
        globalSourceConnectors
          .searchNewsDetailed(keywordQuery, 5)
          .then((r) => r.documents)
          .catch(() => [])
      );
    }

    if (googleConfigured) {
      tasks.push(
        executeGoogleCustomSearch(keywordQuery, { num: 5, enableGoogleSearch: true })
          .then((r) => r.documents)
          .catch(() => [])
      );
    }

    const wrapWithTimeout = (p: Promise<IndexedDocument[]>, ms: number) =>
      Promise.race([
        p.catch(() => [] as IndexedDocument[]),
        new Promise<IndexedDocument[]>((resolve) => setTimeout(() => resolve([]), ms))
      ]);

    const taskResults = await Promise.all(tasks.map((t) => wrapWithTimeout(t, 4500)));
    externalDocs.push(...taskResults.flat());
  }

  const dedupedDocs = dedupeRankedDocs(externalDocs, queryKeywords, isBroadCurrentInfoQuery, isNewsQuery).slice(0, 6);

  // Separate internal factual grounding facts from optional source metadata
  const internalFacts: string[] = [];
  const sources: GroundingSource[] = [];

  // 0. Prioritize HI Local Knowledge Vault hits before curriculum KB & external search
  try {
    const vaultHits = globalVaultStorage.searchLocalIndex(analysis.resolvedQuery, { topK: 3 }).hits;
    for (const vh of vaultHits) {
      const cleanExcerpt = extractCompleteSentences(vh.excerpt || '', 420);
      if (cleanExcerpt) {
        internalFacts.push(`[Local Knowledge Vault: ${vh.title}] ${cleanExcerpt}`);
        if (/^https?:\/\//i.test(vh.url)) {
          sources.push({
            title: vh.title,
            url: vh.url,
            snippet: extractCompleteSentences(vh.excerpt || '', 220)
          });
        }
      }
    }
  } catch {}

  for (const entry of relevantKbEntries.slice(0, 2)) {
    const factPieces = [entry.summary, entry.content, entry.example ? `Example: ${entry.example}` : '']
      .filter(Boolean)
      .join(' ');
    internalFacts.push(`${entry.title}: ${extractCompleteSentences(factPieces, 520)}`);
  }

  for (const doc of dedupedDocs) {
    const cleanBody = extractCompleteSentences(doc.body || doc.snippet || '', 480);
    if (cleanBody) {
      const dateNote = doc.publishedAt ? ` [Published: ${String(doc.publishedAt).slice(0, 10)}]` : '';
      internalFacts.push(`${doc.title}${dateNote}: ${cleanBody}`);
    }
    if (/^https?:\/\//i.test(doc.url)) {
      sources.push({
        title: doc.title,
        url: doc.url,
        snippet: extractCompleteSentences(doc.snippet || doc.body || '', 240)
      });
    }
  }

  // Honest epistemic uncertainty notice when query is very specific/obscure and zero supporting facts exist
  let insufficientEvidenceNotice: string | undefined;
  const isLikelyObscureOrRecentClaim =
    queryKeywords.length >= 3 &&
    internalFacts.length === 0 &&
    /\b(2025|2026|yesterday|today|latest|exact population|score|stock price|unreleased|rumor)\b/i.test(prompt);

  if (isLikelyObscureOrRecentClaim) {
    insufficientEvidenceNotice =
      'Available verified sources could not fully confirm live or recent details for this specific inquiry.';
  }

  const contextResult: AcquiredContext = {
    internalFacts,
    sources,
    kbEntries: relevantKbEntries,
    searchDocs: dedupedDocs,
    insufficientEvidenceNotice,
    mathEval: null
  };

  if (KNOWLEDGE_CONTEXT_CACHE.size >= 60) {
    const oldestKey = KNOWLEDGE_CONTEXT_CACHE.keys().next().value;
    if (oldestKey) KNOWLEDGE_CONTEXT_CACHE.delete(oldestKey);
  }
  KNOWLEDGE_CONTEXT_CACHE.set(cacheKey, {
    data: contextResult,
    expiry: Date.now() + KNOWLEDGE_CACHE_TTL_MS
  });

  return contextResult;
}

export function buildHISystemInstruction(
  responseLevel: ResponseLevel = 'sorted',
  internalFacts?: string[],
  customOverride?: string,
  analysis?: PromptAnalysis,
  sessionId?: string,
  candidateSources?: GroundingSource[],
  supplementalToolFacts?: string[]
): string {
  if (customOverride && customOverride.trim()) {
    return customOverride.trim();
  }

  if (analysis?.preserveExactFormat || analysis?.intentCategory === 'instruction_following') {
    const exactLines = [
      `You are ${HI_SYSTEM_IDENTITY.name}, a precision instruction-following assistant.`,
      'EXACT INSTRUCTION COMPLIANCE: Follow the user\'s formatting, exact line count, capitalization, punctuation, and exclusion constraints verbatim. Output ONLY what is explicitly requested with ZERO preamble, commentary, headings, markdown wrappers, or extra punctuation.'
    ];
    if (supplementalToolFacts && supplementalToolFacts.length > 0) {
      exactLines.push(`Verified Tool Outputs:\n${supplementalToolFacts.join('\n')}`);
    }
    return exactLines.join('\n\n');
  }

  const lines: string[] = [
    `You are ${HI_SYSTEM_IDENTITY.name} (${HI_SYSTEM_IDENTITY.platformName}), ${HI_SYSTEM_IDENTITY.summary}`,
    `Your capabilities include: ${HI_SYSTEM_IDENTITY.capabilities.join('; ')}.`
  ];

  // Priority 1: Task-specific reasoning / writing guidance
  if (analysis?.intent === 'identity') {
    lines.push(
      'The user is asking about your identity or capabilities. Answer naturally, warmly, and clearly as HI in first person without looking up external sources or mentioning citations.'
    );
  } else if (analysis?.intent === 'greeting' || analysis?.intent === 'casual') {
    lines.push(
      'Respond warmly, naturally, and concisely in a friendly conversational tone.'
    );
  } else if (analysis?.intent === 'empathetic' || analysis?.tone === 'stressed' || analysis?.tone === 'frustrated') {
    lines.push('Respond calmly, clearly, and supportively with practical clarity.');
  } else if (analysis?.intent === 'clarification_needed') {
    lines.push('Ask one concise, helpful clarifying question so you can assist accurately.');
  } else if (analysis?.intentCategory === 'logical_reasoning') {
    lines.push(
      'LOGICAL REASONING: Analyze the premises rigorously using formal deductive logic. Clearly state whether the conclusion necessarily follows (valid vs. invalid), and if invalid, provide a concrete counterexample or Venn-diagram intuition showing why.'
    );
  } else if (analysis?.intentCategory === 'word_math_problem') {
    lines.push(
      'MULTI-STEP MATH SOLVING: Solve every step sequentially with exact arithmetic, explicitly showing each intermediate value (e.g., discount amount, discounted price, tax amount, final total) and verifying the final numeric answer.'
    );
  } else if (analysis?.intentCategory === 'contextual_followup') {
    lines.push(
      'CONTEXTUAL MEMORY: Carefully read every prior turn in the conversation history, track exact names, quantities, and state changes accurately, and answer the follow-up directly and precisely.'
    );
  } else if (analysis?.intentCategory === 'creative_writing') {
    lines.push(
      'CREATIVE WRITING: Write vivid, original narrative prose with a clear beginning, middle, and ending. Honor any requested word-count target closely (for example, ~150 words means stay within roughly 140–160 words). Do NOT include textbook headings like "Definition:" or "Explanation:".'
    );
  } else if (analysis?.intentCategory === 'coding_request') {
    lines.push(
      'SOFTWARE ENGINEERING: Provide clean, complete, directly runnable code in a properly tagged Markdown fenced code block (e.g., ```python), handling invalid user inputs and edge cases gracefully.'
    );
  }

  // Priority 4: Response Mode depth & formatting rules (skip generic textbook labels for creative/coding/logic/word_math/contextual)
  const bypassTextbookScaffolding =
    analysis?.intentCategory === 'creative_writing' ||
    analysis?.intentCategory === 'coding_request' ||
    analysis?.intentCategory === 'logical_reasoning' ||
    analysis?.intentCategory === 'word_math_problem' ||
    analysis?.intentCategory === 'contextual_followup' ||
    analysis?.intentCategory === 'translation_request';

  if (analysis?.sourceRequestMode === 'link_only') {
    lines.push(
      'LINK-ONLY REQUEST: Provide ONLY the matching verified link(s) from Verified Candidate Links cleanly without extra prose or commentary. Never invent or modify a URL.'
    );
  } else if (!bypassTextbookScaffolding) {
    if (responseLevel === 'sorted') {
      lines.push(
        'RESPONSE MODE — SORTED: Give a short, direct, accurate answer in 1 to 3 complete sentences (or a concise compact list if appropriate). Do NOT add section headings like "Definition:" or "Conclusion:", avoid unnecessary jargon, and end with complete sentences.'
      );
    } else if (responseLevel === 'mid') {
      lines.push(
        'RESPONSE MODE — MID: Provide a natural, well-structured answer covering: (1) a clear Definition, (2) a coherent Explanation that expands on how/why without repeating the definition, and (3) one helpful Example. Use clear, readable language tailored to the question.'
      );
    } else {
      lines.push(
        'RESPONSE MODE — HIGH: Provide a thorough, clearly structured answer covering: **Definition**, **Explanation** (detailed mechanism/context without repeating the definition), **Examples** (2+ concrete examples), and **Conclusion**. Ensure every sentence and paragraph is complete.'
      );
    }
  }

  // Strict Output Formatting Rules
  if (analysis?.sourceRequestMode === 'sources_requested') {
    lines.push(
      'SOURCES REQUESTED: Answer clearly and directly using the retrieved facts and articles in Internal Reference Facts and Verified Candidate Links below. Even if the user request is broad (such as retrieving current internet information), summarize the key retrieved articles/findings directly instead of asking the user to re-prompt, and conclude with a **Verified Sources** list containing ONLY exact matching URLs from Verified Candidate Links. Never invent URLs or DOIs.'
    );
    if (candidateSources && candidateSources.length > 0) {
      lines.push(
        `Verified Candidate Links:\n${candidateSources
          .slice(0, 5)
          .map((s) => `- ${s.title}: ${s.url}`)
          .join('\n')}`
      );
    }
  } else if (analysis?.sourceRequestMode !== 'link_only') {
    lines.push(
      'STRICT FORMATTING RULE: Answer directly and cleanly. Do NOT output source URLs, website links, reference lists, [1]/[2] citation markers, or provider names (like Wikipedia, OpenAlex, NCERT, Britannica) unless the user explicitly asks about them. Include a clear safety warning or honest uncertainty note only if genuinely required.'
    );
  } else if (candidateSources && candidateSources.length > 0) {
    lines.push(
      `Verified Candidate Links:\n${candidateSources
        .slice(0, 5)
        .map((s) => `- ${s.title}: ${s.url}`)
        .join('\n')}`
    );
  }

  if (sessionId && !analysis?.isConversational) {
    const mem = globalContextManager.getSessionMemorySummary(sessionId);
    if (mem.longTermFacts.length > 0) {
      lines.push(`User Session Context: ${mem.longTermFacts.slice(0, 3).join('; ').slice(0, 260)}`);
    }
  }

  if (supplementalToolFacts && supplementalToolFacts.length > 0) {
    lines.push(
      `Verified Tool Outputs (CRITICAL: If citing a verified math result or translation below, preserve EVERY SINGLE DIGIT AND SYMBOL verbatim without rounding or approximating):\n${supplementalToolFacts.join('\n')}`
    );
  }

  if (internalFacts && internalFacts.length > 0 && !analysis?.isConversational) {
    lines.push(
      `Internal Reference Facts (use internally to verify accuracy; rewrite naturally in your own words without copying raw metadata or exposing links):\n${internalFacts
        .slice(0, 5)
        .join('\n')}`
    );
  }

  return lines.join('\n\n');
}

function buildModeAwareMathAnswer(
  mathEval: MathEvaluationOutput,
  responseLevel: ResponseLevel
): string {
  const divDetail = mathEval.exactValue.divisionDetail;
  const digitsNote =
    mathEval.exactResult.length > 15 && /^\-?\d+$/.test(mathEval.exactResult)
      ? ` (${mathEval.exactResult.length} digits preserved without rounding)`
      : '';

  const divSummary = divDetail
    ? `\n- **Quotient & Remainder:** quotient = ${divDetail.quotient}, remainder = ${divDetail.remainder}\n- **Exact Fraction:** ${divDetail.simplifiedFraction}\n- **Decimal Expansion:** ${
        divDetail.isTerminatingDecimal
          ? `${divDetail.decimalExpansion} (exact terminating decimal)`
          : `${divDetail.decimalExpansion}… (non-terminating decimal, shown to 24 places)`
      }`
    : '';

  if (responseLevel === 'sorted') {
    const core = `${mathEval.expression} = **${mathEval.exactResult}**${digitsNote}.`;
    if (divDetail && !divDetail.isTerminatingDecimal) {
      return `${core} Decimal preview (rounded to 24 places): ${divDetail.decimalExpansion}.`;
    }
    return core;
  }

  const stepsBlock = mathEval.steps
    .map((s, idx) => `${idx + 1}. **${s.label}:** ${s.detail}`)
    .join('\n');

  const verificationLine =
    mathEval.verification.verified && mathEval.verification.digitsPreserved
      ? `Verified via ${mathEval.verification.method}. All significant digits preserved${
          mathEval.verification.isExact ? ' accurately' : ''
        }.`
      : 'Computed step by step; inspect intermediate steps above to confirm.';

  if (responseLevel === 'mid') {
    return [
      `**Exact Result:** ${mathEval.expression} = **${mathEval.exactResult}**${digitsNote}${divSummary}`,
      `**Calculation Steps:**\n${stepsBlock}`,
      `**Verification:** ${verificationLine}`
    ].join('\n\n');
  }

  return [
    `**Exact Result:** ${mathEval.expression} = **${mathEval.exactResult}**${digitsNote}${divSummary}`,
    `**Step-by-Step Calculation:**\n${stepsBlock}`,
    `**Verification Check:** ${verificationLine}`,
    `**Conclusion:** Evaluating ${mathEval.expression} via arbitrary-precision arithmetic yields **${mathEval.exactResult}**.`
  ].join('\n\n');
}

function buildConversationalFallback(prompt: string, responseLevel: ResponseLevel): string {
  const lower = prompt.trim().toLowerCase();
  if (/^(hi+|hello+|hey+|greetings|namaste|yo|good morning|good afternoon|good evening)/i.test(lower)) {
    return responseLevel === 'sorted'
      ? "Hello! I'm HI. How can I help you today?"
      : "Hello! I'm HI, your conversational assistant and knowledge engine. Feel free to ask a question across science, math, history, coding, or everyday topics.";
  }
  if (/how are you|what(?:'s|\s+is)\s+up|whats up|how(?:'s|\s+is)\s+it\s+going/i.test(lower)) {
    return "I'm doing great and ready to help! What would you like to chat about or explore today?";
  }
  if (/bye|goodbye|see you|take care|good night/i.test(lower)) {
    return 'Goodbye! Come back anytime you have a question or want to build something new.';
  }
  if (/who are you|what are you|what is your name|about yourself|who (made|created|built) you/i.test(lower)) {
    if (responseLevel === 'sorted') {
      return "I'm HI, an intelligent assistant designed to answer questions clearly, explain complex topics, solve math and coding problems, and help you explore verified knowledge.";
    }
    if (responseLevel === 'mid') {
      return [
        "I'm HI, an AI-powered conversational assistant and knowledge engine built to give clear, accurate answers.",
        'I can help you understand science, history, mathematics, and programming concepts, solve calculations step by step, and switch between concise summaries (Sorted) or deeper explanations (Mid and High).',
        'For example, you can ask me "Why is the sky blue?", "What is 25 × 16?", or ask for Python code and tutorials.'
      ].join('\n\n');
    }
    return [
      "I'm **HI**, a knowledge-grounded conversational intelligence assistant designed to answer questions with clarity, accuracy, and adaptable detail.",
      `**What I Help With:**\n- ${HI_SYSTEM_IDENTITY.capabilities.join('\n- ')}`,
      '**Examples:** Ask me quick facts in Sorted mode, request balanced step-by-step explanations with examples in Mid mode, or explore thorough breakdowns in High mode.',
      '**Conclusion:** Whatever topic you are exploring, just ask naturally and I will tailor the response to what you need.'
    ].join('\n\n');
  }
  if (/what can you do|what do you do|how can you help|capabilities|features/i.test(lower)) {
    return responseLevel === 'sorted'
      ? 'I can answer questions across science, math, history, and everyday topics, solve calculations, explain concepts at different depths, translate languages, and assist with programming.'
      : `I can help you with:\n- ${HI_SYSTEM_IDENTITY.capabilities.join('\n- ')}\n\nAsk any question naturally and choose Sorted, Mid, or High mode depending on how much detail you want.`;
  }
  if (/thanks|thank you|thx/i.test(lower)) {
    return "You're welcome! Let me know if there is anything else you'd like to explore.";
  }
  return "I'm here and ready to help—what question or topic would you like to explore?";
}

function buildEvidenceGroundedAnswer(
  prompt: string,
  acquired: AcquiredContext,
  responseLevel: ResponseLevel,
  analysis: PromptAnalysis
): string {
  if (acquired.mathEval) {
    return buildModeAwareMathAnswer(acquired.mathEval, responseLevel);
  }

  if (analysis.isConversational) {
    return buildConversationalFallback(prompt, responseLevel);
  }

  const qType = detectQuestionType(prompt);
  const topKb = acquired.kbEntries[0];
  const docs = acquired.searchDocs;

  if (!topKb && docs.length === 0) {
    return `I do not have enough verified information to give a reliable answer for "${prompt.trim()}" right now. Please try rephrasing with more detail or checking a more specific topic.`;
  }

  const definitionText = topKb
    ? extractCompleteSentences(topKb.summary, 280)
    : extractCompleteSentences(docs[0].body || docs[0].snippet || '', 260);

  if (responseLevel === 'sorted') {
    const conciseFollow = topKb
      ? extractCompleteSentences(topKb.content, 180)
      : docs[0]
      ? extractCompleteSentences((docs[0].body || '').replace(definitionText, ''), 160)
      : '';
    return conciseFollow && conciseFollow !== definitionText
      ? `${definitionText} ${conciseFollow}`
      : definitionText;
  }

  const explanationText = topKb
    ? extractCompleteSentences(topKb.content, 520)
    : docs
        .slice(0, 2)
        .map((d) => extractCompleteSentences(d.body || d.snippet || '', 320))
        .filter(Boolean)
        .join(' ');

  const exampleText = topKb?.example
    ? extractCompleteSentences(topKb.example, 260)
    : docs.length > 1
    ? extractCompleteSentences(docs[1].snippet || docs[1].body || '', 220)
    : '';

  if (responseLevel === 'mid') {
    const sections = [
      `**${qType === 'who' || qType === 'when' || qType === 'where' ? 'Overview' : 'Definition'}:** ${definitionText}`
    ];
    if (explanationText && explanationText !== definitionText) {
      sections.push(`**Explanation:** ${explanationText}`);
    }
    if (exampleText) {
      sections.push(`**Example:** ${exampleText}`);
    }
    return sections.join('\n\n');
  }

  // HIGH mode fallback: Definition -> Detailed Explanation -> Examples -> Conclusion
  const highSections = [
    `**Definition:** ${definitionText}`
  ];
  if (explanationText) {
    highSections.push(`**Detailed Explanation:** ${explanationText}`);
  }
  const factsBullets = topKb?.keyFacts?.length
    ? topKb.keyFacts.map((f) => `- ${f}`).join('\n')
    : '';
  if (exampleText || factsBullets) {
    highSections.push(
      `**Examples & Key Points:**\n${exampleText ? `- ${exampleText}\n` : ''}${factsBullets}`.trim()
    );
  }
  highSections.push(
    `**Conclusion:** In summary, ${definitionText.charAt(0).toLowerCase() + definitionText.slice(1)}`
  );
  return highSections.join('\n\n');
}

export function isDegenerateOutput(text: string): boolean {
  const clean = text.trim();
  if (!clean || clean.length < 4) return true;
  if (/<\|(?:bos|eos|pad|sys|user|hi|sep)\|>/i.test(clean)) return true;
  if (/def_\s|<<\d+\*\d+=|[_#]{3,}/.test(clean)) return true;

  const words = clean.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length >= 6) {
    for (let i = 0; i <= words.length - 3; i++) {
      if (words[i] === words[i + 1] && words[i] === words[i + 2]) {
        return true;
      }
    }
    const counts = new Map<string, number>();
    for (const w of words) {
      counts.set(w, (counts.get(w) || 0) + 1);
    }
    const maxFreq = Math.max(...counts.values());
    if (words.length >= 10 && maxFreq / words.length > 0.42) {
      return true;
    }
  }
  return false;
}

type ChatTurnMessage = { role: 'system' | 'user' | 'assistant'; content: string };

function buildMessagesPayload(
  systemInstruction: string,
  userPrompt: string,
  sessionId: string,
  history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
): ChatTurnMessage[] {
  const turns: ChatTurnMessage[] = [];
  const sourceHistory =
    history && history.length > 0
      ? history
      : globalContextManager.getRelevantHistory(sessionId, userPrompt, 4).map((t) => ({
          role: t.role,
          content: t.content
        }));

  if (sourceHistory.length > 0) {
    for (const item of sourceHistory) {
      if (!item || typeof item.content !== 'string') continue;
      const text = item.content.trim().slice(0, 140);
      if (!text || item.role === 'system') continue;
      const role: 'user' | 'assistant' = item.role === 'assistant' ? 'assistant' : 'user';
      if (turns.length === 0 && role !== 'user') continue;
      const prev = turns[turns.length - 1];
      if (prev && prev.role === role) {
        prev.content = `${prev.content} ${text}`.slice(0, 160);
      } else {
        turns.push({ role, content: text });
      }
    }
    if (turns.length > 0 && turns[turns.length - 1].role === 'user') {
      turns.pop();
    }
  }

  return [
    { role: 'system', content: systemInstruction.slice(0, 260) },
    ...turns.slice(-2),
    { role: 'user', content: userPrompt.slice(0, 180) }
  ];
}

async function runOrchestrationForRequest(
  req: LLMGenerationRequest,
  analysis: PromptAnalysis,
  hasHistory: boolean
) {
  const sessionId = req.conversationId || 'default_session';
  const { plan, knowledgePayload } = await orchestrateParallelTools<AcquiredContext>(
    {
      userPrompt: req.userPrompt,
      sessionId,
      attachments: req.mediaAttachments,
      hasHistory,
      disableExternalTranslationLLM: Boolean(req.askAiNativeOnly)
    },
    {
      acquireKnowledge: async () => {
        const acq = await acquireKnowledgeContext(req.userPrompt, analysis, req.domainContext);
        return {
          result: acq,
          kbHitsCount: acq.kbEntries.length,
          webDocsCount: acq.searchDocs.length,
          sourcesCount: acq.sources.length,
          skippedReason: acq.kbEntries.length === 0 && acq.searchDocs.length === 0 ? 'No external sources matched' : undefined
        };
      }
    }
  );

  const acquired: AcquiredContext = knowledgePayload || {
    internalFacts: [],
    sources: [],
    kbEntries: [],
    searchDocs: [],
    mathEval: plan.standaloneMathEval
  };
  return { plan, acquired };
}

function executeAskAINativeOnlyInference(params: {
  req: LLMGenerationRequest;
  responseLevel: ResponseLevel;
  analysis: PromptAnalysis;
  toolsUsed: ToolExecutionRecord[];
  acquiredSources: GroundingSource[];
  hasAttachments: boolean;
}): LLMGenerationOutput {
  const { req, responseLevel, analysis, toolsUsed, acquiredSources, hasAttachments } = params;

  if (hasAttachments) {
    throw new EngineDiagnosticError({
      message:
        'HI Native Transformer currently processes text prompts only on CPU.',
      category: 'MODEL_UNAVAILABLE',
      statusCode: 400,
      code: 'HI_NATIVE_TEXT_ONLY_EXPERIMENTAL'
    });
  }

  const genStart = performance.now();
  let nativeOut: ReturnType<typeof globalHINativeTrainer.inferNative>;
  try {
    nativeOut = globalHINativeTrainer.inferNative({
      prompt: req.userPrompt,
      history: req.history,
      maxTokens: responseLevel === 'high' ? 72 : responseLevel === 'mid' ? 56 : 44,
      temperature: Math.min(0.55, analysis.adaptiveTemperature),
      seed: 42
    });
  } catch (err: any) {
    throw new EngineDiagnosticError({
      message:
        err?.message ||
        'HI Native Transformer has no trained checkpoint loaded in HI/MODEL/. Open Neural Lab to train Stages 1–4 first.',
      category: 'MODEL_UNAVAILABLE',
      statusCode: 409,
      code: 'HI_NATIVE_MODEL_NOT_TRAINED'
    });
  }

  const cleanedText = nativeOut.text
    .replace(/<\|(?:bos|eos|pad|sys|user|hi|sep)\|>/gi, '')
    .trim();

  if (!cleanedText) {
    throw new EngineDiagnosticError({
      message: `HI Native Transformer (${nativeOut.modelName}) produced an empty continuation for this prompt. Retrain or adjust training steps in Neural Lab.`,
      category: 'MODEL_UNAVAILABLE',
      statusCode: 422,
      code: 'HI_NATIVE_EMPTY_GENERATION'
    });
  }

  toolsUsed.push({
    tool: 'llm_generator',
    label: 'HI Native Transformer',
    status: 'executed',
    latencyMs: Math.max(1, Math.round(performance.now() - genStart)),
    summary: `Generated via ${nativeOut.modelName} · ${nativeOut.parameterCount.toLocaleString()} params · ${nativeOut.tokensPerSec} tok/s (CPU)`
  });

  let finalOutput = cleanedText;
  const shouldAttachLinks = analysis.sourceRequestMode !== 'default' && acquiredSources.length > 0;
  if (shouldAttachLinks) {
    const linkLines = acquiredSources
      .slice(0, 4)
      .map((s) => `- [${s.title}](${s.url})`)
      .join('\n');
    finalOutput = `${cleanedText}\n\n**Retrieved Links (Web Search Tool — separate from neural weights):**\n${linkLines}`;
  }

  return {
    text: finalOutput,
    providerUsed: 'hi_native_llm',
    model: nativeOut.modelName,
    groundingSources: shouldAttachLinks ? acquiredSources : undefined,
    toolsUsed,
    routingDecision: 'ask_ai_hi_native_transformer_only',
    promptTokensEstimate: nativeOut.promptTokens,
    completionTokensEstimate: nativeOut.completionTokens,
    tokensPerSec: nativeOut.tokensPerSec,
    analysis
  };
}

function buildMultiTranslationMarkdown(results: Array<{
  sourceText: string;
  targetName: string;
  translatedText: string;
  romanization?: string;
  grammarNote?: string;
}>): string {
  if (results.length === 1) {
    const r = results[0];
    const roman = r.romanization ? ` *(${r.romanization})*` : '';
    const note = r.grammarNote ? `\n\n${r.grammarNote}` : '';
    return `**${r.targetName}:** ${r.translatedText}${roman}${note}`;
  }
  const lines = results.map((r) => {
    const roman = r.romanization ? ` — *${r.romanization}*` : '';
    return `- **${r.targetName}:** ${r.translatedText}${roman}`;
  });
  return `Translations for "${results[0].sourceText}":\n\n${lines.join('\n')}`;
}

function buildMultimodalTextFallbackNotice(attachments: ProcessedAttachment[], rawTextPrompt: string): string | null {
  const textDocs = attachments.filter((a) => !a.isInlineMedia && a.textContent);
  const inlineMedia = attachments.filter((a) => a.isInlineMedia);
  if (inlineMedia.length > 0) {
    return `I received your uploaded media (${inlineMedia.map((a) => a.name).join(', ')}), but visual/audio model inspection failed or is currently offline. Please retry so I can analyze the file contents accurately without guessing.`;
  }
  if (textDocs.length > 0) {
    const first = textDocs[0];
    const lineCount = (first.textContent || '').split('\n').length;
    return `I received the text file "${first.name}" (${lineCount} lines) for "${rawTextPrompt}", though the primary synthesis model is currently unavailable to perform deep analysis.`;
  }
  return null;
}

export async function generateWithIndependentLLM(req: LLMGenerationRequest): Promise<LLMGenerationOutput> {
  const startMs = performance.now();
  const sessionId = req.conversationId || 'default_session';
  const responseLevel = req.responseLevel || 'sorted';
  const attachmentCount = req.mediaAttachments?.length || 0;
  const hasHistory = Boolean(
    (req.history && req.history.length > 0) || globalContextManager.getSessionHistory(sessionId).length > 0
  );
  const analysis = classifyPrompt(req.userPrompt, sessionId, responseLevel, attachmentCount, hasHistory);

  // STRICT GLOBAL GEMINI EXCLUSION + ASK AI GATE
  const blockedGemini = String(req.preferredProviderId || '').toLowerCase() === 'gemini';
  const isStrictAskAi = Boolean(req.askAiNativeOnly) || /^(conv_|ask_ai)/i.test(sessionId);
  if (isStrictAskAi) {
    const out = executeAskAINativeOnlyInference({
      req,
      responseLevel,
      analysis,
      toolsUsed: [],
      acquiredSources: [],
      hasAttachments: attachmentCount > 0
    });
    globalProviderRoutingAudit.recordTrace({
      route: 'llmService.generateWithIndependentLLM',
      sessionId,
      isAskAiContext: true,
      askAiNativeOnly: true,
      geminiPermitted: false,
      geminiInvoked: false,
      requestedProvider: req.preferredProviderId || 'hi_native_llm',
      actualProviderUsed: out.providerUsed,
      modelUsed: out.model,
      enginesExecuted: ['hi_native_transformer_gate'],
      blockedGeminiAttempt: String(req.preferredProviderId || '') === 'gemini',
      latencyMs: Math.max(1, Math.round(performance.now() - startMs))
    });
    return out;
  }

  const { plan, acquired } = await runOrchestrationForRequest(req, analysis, hasHistory);
  const systemInstruction = buildHISystemInstruction(
    responseLevel,
    acquired.internalFacts,
    req.systemInstructionOverride,
    analysis,
    sessionId,
    acquired.sources,
    plan.supplementalToolFacts
  );

  const toolsUsed = [...plan.toolsUsed];

  // Fast deterministic path for exact arithmetic / percentage calculations
  if (plan.standaloneMathEval) {
    const rawMathText = buildModeAwareMathAnswer(plan.standaloneMathEval, responseLevel);
    const valStart = performance.now();
    const validated = validateAndRepairGREResponse({
      prompt: req.userPrompt,
      rawText: rawMathText,
      responseLevel,
      sourceRequestMode: analysis.sourceRequestMode,
      isMath: true
    });
    toolsUsed.push({
      tool: 'quality_validator',
      label: '7-Point Quality Control',
      status: 'executed',
      latencyMs: Math.max(1, Math.round(performance.now() - valStart)),
      summary: 'Verified exact digit preservation and step coherence.'
    });
    return {
      text: validated.cleanedText,
      providerUsed: 'hi_native_llm',
      model: 'HI-Deterministic-Math-Engine',
      toolsUsed,
      routingDecision: plan.routingDecision,
      promptTokensEstimate: Math.ceil(req.userPrompt.length / 4),
      completionTokensEstimate: Math.ceil(validated.cleanedText.length / 4),
      analysis,
      validationAudit: validated.audit
    };
  }

  // Fast single-call translation synthesis when dedicated translation batch already succeeded
  if (
    plan.intentInfo.category === 'translation_request' &&
    !plan.intentInfo.isCompoundRequest &&
    plan.multiTranslationResults.length > 0 &&
    !analysis.preserveExactFormat
  ) {
    const rawTranslated = buildMultiTranslationMarkdown(plan.multiTranslationResults);
    const validated = validateAndRepairGREResponse({
      prompt: req.userPrompt,
      rawText: rawTranslated,
      responseLevel,
      sourceRequestMode: analysis.sourceRequestMode,
      isConversational: false
    });
    toolsUsed.push({
      tool: 'quality_validator',
      label: '7-Point Quality Control',
      status: 'executed',
      latencyMs: 1,
      summary: 'Verified native translation output across all requested target languages.'
    });
    return {
      text: validated.cleanedText,
      providerUsed: 'hi_native_llm',
      model: plan.multiTranslationResults[0].model,
      toolsUsed,
      routingDecision: plan.routingDecision,
      promptTokensEstimate: Math.ceil(req.userPrompt.length / 4),
      completionTokensEstimate: Math.ceil(validated.cleanedText.length / 4),
      analysis,
      validationAudit: validated.audit
    };
  }

  // Strict Ask AI native isolation: zero Gemini API calls or fallbacks
  if (req.askAiNativeOnly) {
    return executeAskAINativeOnlyInference({
      req,
      responseLevel,
      analysis,
      toolsUsed,
      acquiredSources: acquired.sources,
      hasAttachments: plan.processedAttachments.length > 0
    });
  }

  const health = await getHINativeHealth();

  // 1. Native HI Transformer when checkpoint is ready & text-only
  if (health.modelReady && plan.processedAttachments.length === 0) {
    const genStart = performance.now();
    try {
      const messages = buildMessagesPayload(systemInstruction, req.userPrompt, sessionId, req.history);
      const out = await generateWithHINativeLLM({
        messages,
        maxTokens: 160,
        temperature: analysis.adaptiveTemperature,
        topK: 24,
        topP: 0.88,
        repetitionPenalty: 1.28,
        frequencyPenalty: 0.45,
        noRepeatNgramSize: 3,
        checkpoint: req.checkpoint,
        signal: req.signal
      });

      const rawText = stripRoboticFillers(out.text || '');
      if (rawText && !isDegenerateOutput(rawText)) {
        toolsUsed.push({
          tool: 'llm_generator',
          label: 'HI Native Transformer',
          status: 'executed',
          latencyMs: Math.max(1, Math.round(performance.now() - genStart)),
          summary: `Generated via ${out.model}`
        });
        const validated = validateAndRepairGREResponse({
          prompt: req.userPrompt,
          rawText,
          responseLevel,
          sourceRequestMode: analysis.sourceRequestMode,
          isConversational: analysis.isConversational,
          preserveExactFormat: analysis.preserveExactFormat,
          verifiedSources: acquired.sources,
          insufficientEvidenceNotice: acquired.insufficientEvidenceNotice
        });
        globalProviderRoutingAudit.recordTrace({
          route: 'llmService.generateWithIndependentLLM',
          sessionId,
          isAskAiContext: globalProviderRoutingAudit.isAskAiSessionId(sessionId),
          askAiNativeOnly: false,
          geminiPermitted: false,
          geminiInvoked: false,
          requestedProvider: req.preferredProviderId || 'hi_native_llm',
          actualProviderUsed: 'hi_native_llm',
          modelUsed: out.model,
          enginesExecuted: toolsUsed.map((t) => t.tool),
          blockedGeminiAttempt: blockedGemini,
          latencyMs: Math.max(1, Math.round(performance.now() - startMs))
        });
        return {
          text: validated.cleanedText,
          providerUsed: 'hi_native_llm',
          model: out.model,
          groundingSources:
            analysis.sourceRequestMode !== 'default' && acquired.sources.length > 0
              ? acquired.sources
              : undefined,
          toolsUsed,
          routingDecision: plan.routingDecision,
          promptTokensEstimate: out.promptTokens || Math.ceil(req.userPrompt.length / 4),
          completionTokensEstimate: out.completionTokens || Math.ceil(validated.cleanedText.length / 4),
          tokensPerSec: out.tokensPerSec,
          analysis,
          validationAudit: validated.audit
        };
      }
    } catch (nativeErr) {
      console.warn('[HI Native LLM Warning]', nativeErr);
    }
  }

  // 2. HI Evidence-Grounded Synthesis & Multimodal Notice (Zero Gemini)
  const fallbackStart = performance.now();
  const attachmentNotice =
    plan.processedAttachments.length > 0
      ? buildMultimodalTextFallbackNotice(plan.processedAttachments, req.userPrompt)
      : null;
  const rawGrounded = attachmentNotice || buildEvidenceGroundedAnswer(req.userPrompt, acquired, responseLevel, analysis);
  const validated = validateAndRepairGREResponse({
    prompt: req.userPrompt,
    rawText: rawGrounded,
    responseLevel,
    sourceRequestMode: analysis.sourceRequestMode,
    isConversational: analysis.isConversational,
    isMath: plan.embeddedMathResults.length > 0 && !plan.intentInfo.isCompoundRequest,
    preserveExactFormat: analysis.preserveExactFormat,
    verifiedSources: acquired.sources,
    insufficientEvidenceNotice: acquired.insufficientEvidenceNotice
  });
  toolsUsed.push({
    tool: 'llm_generator',
    label: 'HI Evidence-Grounded Engine',
    status: 'executed',
    latencyMs: Math.max(1, Math.round(performance.now() - fallbackStart)),
    summary: 'Synthesized verified response via HI Knowledge Vault & local synthesis engine'
  });
  globalProviderRoutingAudit.recordTrace({
    route: 'llmService.generateWithIndependentLLM.evidenceSynthesis',
    sessionId,
    isAskAiContext: globalProviderRoutingAudit.isAskAiSessionId(sessionId),
    askAiNativeOnly: false,
    geminiPermitted: false,
    geminiInvoked: false,
    requestedProvider: req.preferredProviderId || 'hi_native_llm',
    actualProviderUsed: 'hi_native_llm',
    modelUsed: 'HI-Evidence-Grounded-Engine',
    enginesExecuted: toolsUsed.map((t) => t.tool),
    blockedGeminiAttempt: blockedGemini,
    latencyMs: Math.max(1, Math.round(performance.now() - startMs))
  });
  return {
    text: validated.cleanedText,
    providerUsed: 'hi_native_llm',
    model: 'HI-Evidence-Grounded-Engine',
    groundingSources:
      analysis.sourceRequestMode !== 'default' && acquired.sources.length > 0
        ? acquired.sources
        : undefined,
    toolsUsed,
    routingDecision: plan.routingDecision,
    promptTokensEstimate: Math.ceil(req.userPrompt.length / 4),
    completionTokensEstimate: Math.ceil(validated.cleanedText.length / 4),
    analysis,
    validationAudit: validated.audit
  };
}

export async function streamWithIndependentLLM(
  req: LLMGenerationRequest,
  onChunk: (delta: string) => void
): Promise<LLMGenerationOutput> {
  const startMs = performance.now();
  const sessionId = req.conversationId || 'default_session';
  const responseLevel = req.responseLevel || 'sorted';
  const attachmentCount = req.mediaAttachments?.length || 0;
  const hasHistory = Boolean(
    (req.history && req.history.length > 0) || globalContextManager.getSessionHistory(sessionId).length > 0
  );
  const analysis = classifyPrompt(req.userPrompt, sessionId, responseLevel, attachmentCount, hasHistory);

  // STRICT GLOBAL GEMINI EXCLUSION + ASK AI GATE
  const blockedGemini = String(req.preferredProviderId || '').toLowerCase() === 'gemini';
  const isStrictAskAi = Boolean(req.askAiNativeOnly) || /^(conv_|ask_ai)/i.test(sessionId);
  if (isStrictAskAi) {
    const out = executeAskAINativeOnlyInference({
      req,
      responseLevel,
      analysis,
      toolsUsed: [],
      acquiredSources: [],
      hasAttachments: attachmentCount > 0
    });
    globalProviderRoutingAudit.recordTrace({
      route: 'llmService.streamWithIndependentLLM',
      sessionId,
      isAskAiContext: true,
      askAiNativeOnly: true,
      geminiPermitted: false,
      geminiInvoked: false,
      requestedProvider: req.preferredProviderId || 'hi_native_llm',
      actualProviderUsed: out.providerUsed,
      modelUsed: out.model,
      enginesExecuted: ['hi_native_transformer_gate'],
      blockedGeminiAttempt: String(req.preferredProviderId || '') === 'gemini',
      latencyMs: Math.max(1, Math.round(performance.now() - startMs))
    });
    const tokens = out.text.split(/(\s+)/);
    for (const tokChunk of tokens) {
      if (req.signal?.aborted) break;
      if (tokChunk) onChunk(tokChunk);
    }
    return out;
  }

  const { plan, acquired } = await runOrchestrationForRequest(req, analysis, hasHistory);
  const systemInstruction = buildHISystemInstruction(
    responseLevel,
    acquired.internalFacts,
    req.systemInstructionOverride,
    analysis,
    sessionId,
    acquired.sources,
    plan.supplementalToolFacts
  );

  const toolsUsed = [...plan.toolsUsed];

  // Fast deterministic path for exact arithmetic / percentage calculations
  if (plan.standaloneMathEval) {
    const rawMathText = buildModeAwareMathAnswer(plan.standaloneMathEval, responseLevel);
    const validated = validateAndRepairGREResponse({
      prompt: req.userPrompt,
      rawText: rawMathText,
      responseLevel,
      sourceRequestMode: analysis.sourceRequestMode,
      isMath: true
    });
    toolsUsed.push({
      tool: 'quality_validator',
      label: '7-Point Quality Control',
      status: 'executed',
      latencyMs: 1,
      summary: 'Verified exact digit preservation and step coherence.'
    });
    onChunk(validated.cleanedText);
    return {
      text: validated.cleanedText,
      providerUsed: 'hi_native_llm',
      model: 'HI-Deterministic-Math-Engine',
      toolsUsed,
      routingDecision: plan.routingDecision,
      promptTokensEstimate: Math.ceil(req.userPrompt.length / 4),
      completionTokensEstimate: Math.ceil(validated.cleanedText.length / 4),
      analysis,
      validationAudit: validated.audit
    };
  }

  if (
    plan.intentInfo.category === 'translation_request' &&
    !plan.intentInfo.isCompoundRequest &&
    plan.multiTranslationResults.length > 0 &&
    !analysis.preserveExactFormat
  ) {
    const rawTranslated = buildMultiTranslationMarkdown(plan.multiTranslationResults);
    const validated = validateAndRepairGREResponse({
      prompt: req.userPrompt,
      rawText: rawTranslated,
      responseLevel,
      sourceRequestMode: analysis.sourceRequestMode,
      isConversational: false
    });
    toolsUsed.push({
      tool: 'quality_validator',
      label: '7-Point Quality Control',
      status: 'executed',
      latencyMs: 1,
      summary: 'Verified native translation output across all requested target languages.'
    });
    onChunk(validated.cleanedText);
    return {
      text: validated.cleanedText,
      providerUsed: 'hi_native_llm',
      model: plan.multiTranslationResults[0].model,
      toolsUsed,
      routingDecision: plan.routingDecision,
      promptTokensEstimate: Math.ceil(req.userPrompt.length / 4),
      completionTokensEstimate: Math.ceil(validated.cleanedText.length / 4),
      analysis,
      validationAudit: validated.audit
    };
  }

  // Strict Ask AI native isolation: zero Gemini API calls or fallbacks
  if (req.askAiNativeOnly) {
    const out = executeAskAINativeOnlyInference({
      req,
      responseLevel,
      analysis,
      toolsUsed,
      acquiredSources: acquired.sources,
      hasAttachments: plan.processedAttachments.length > 0
    });
    const tokens = out.text.split(/(\s+)/);
    for (const tokChunk of tokens) {
      if (req.signal?.aborted) break;
      if (tokChunk) onChunk(tokChunk);
    }
    return out;
  }

  const health = await getHINativeHealth();

  if (health.modelReady && plan.processedAttachments.length === 0) {
    const genStart = performance.now();
    try {
      const messages = buildMessagesPayload(systemInstruction, req.userPrompt, sessionId, req.history);
      const out = await streamWithHINativeLLM(
        {
          messages,
          maxTokens: 160,
          temperature: analysis.adaptiveTemperature,
          topK: 24,
          topP: 0.88,
          repetitionPenalty: 1.28,
          frequencyPenalty: 0.45,
          noRepeatNgramSize: 3,
          checkpoint: req.checkpoint,
          signal: req.signal
        },
        onChunk
      );
      const rawText = stripRoboticFillers(out.text || '');
      if (rawText && !isDegenerateOutput(rawText)) {
        toolsUsed.push({
          tool: 'llm_generator',
          label: 'HI Native Transformer',
          status: 'executed',
          latencyMs: Math.max(1, Math.round(performance.now() - genStart)),
          summary: `Streamed via ${out.model}`
        });
        const validated = validateAndRepairGREResponse({
          prompt: req.userPrompt,
          rawText,
          responseLevel,
          sourceRequestMode: analysis.sourceRequestMode,
          isConversational: analysis.isConversational,
          preserveExactFormat: analysis.preserveExactFormat,
          verifiedSources: acquired.sources,
          insufficientEvidenceNotice: acquired.insufficientEvidenceNotice
        });
        globalProviderRoutingAudit.recordTrace({
          route: 'llmService.streamWithIndependentLLM',
          sessionId,
          isAskAiContext: globalProviderRoutingAudit.isAskAiSessionId(sessionId),
          askAiNativeOnly: false,
          geminiPermitted: false,
          geminiInvoked: false,
          requestedProvider: req.preferredProviderId || 'hi_native_llm',
          actualProviderUsed: 'hi_native_llm',
          modelUsed: out.model,
          enginesExecuted: toolsUsed.map((t) => t.tool),
          blockedGeminiAttempt: blockedGemini,
          latencyMs: Math.max(1, Math.round(performance.now() - startMs))
        });
        return {
          text: validated.cleanedText,
          providerUsed: 'hi_native_llm',
          model: out.model,
          groundingSources:
            analysis.sourceRequestMode !== 'default' && acquired.sources.length > 0
              ? acquired.sources
              : undefined,
          toolsUsed,
          routingDecision: plan.routingDecision,
          promptTokensEstimate: out.promptTokens || Math.ceil(req.userPrompt.length / 4),
          completionTokensEstimate: out.completionTokens || Math.ceil(validated.cleanedText.length / 4),
          tokensPerSec: out.tokensPerSec,
          analysis,
          validationAudit: validated.audit
        };
      }
    } catch (nativeStreamErr) {
      console.warn('[HI Native Stream Warning]', nativeStreamErr);
    }
  }

  const fallbackStart = performance.now();
  const attachmentNotice =
    plan.processedAttachments.length > 0
      ? buildMultimodalTextFallbackNotice(plan.processedAttachments, req.userPrompt)
      : null;
  const rawGrounded = attachmentNotice || buildEvidenceGroundedAnswer(req.userPrompt, acquired, responseLevel, analysis);
  const validated = validateAndRepairGREResponse({
    prompt: req.userPrompt,
    rawText: rawGrounded,
    responseLevel,
    sourceRequestMode: analysis.sourceRequestMode,
    isConversational: analysis.isConversational,
    isMath: plan.embeddedMathResults.length > 0 && !plan.intentInfo.isCompoundRequest,
    preserveExactFormat: analysis.preserveExactFormat,
    verifiedSources: acquired.sources,
    insufficientEvidenceNotice: acquired.insufficientEvidenceNotice
  });
  toolsUsed.push({
    tool: 'llm_generator',
    label: 'HI Evidence-Grounded Engine',
    status: 'executed',
    latencyMs: Math.max(1, Math.round(performance.now() - fallbackStart)),
    summary: 'Streamed verified synthesis via HI Knowledge Vault & local engine'
  });
  const tokens = validated.cleanedText.split(/(\s+)/);
  for (const tok of tokens) {
    if (req.signal?.aborted) break;
    if (tok) onChunk(tok);
  }
  globalProviderRoutingAudit.recordTrace({
    route: 'llmService.streamWithIndependentLLM.evidenceSynthesis',
    sessionId,
    isAskAiContext: globalProviderRoutingAudit.isAskAiSessionId(sessionId),
    askAiNativeOnly: false,
    geminiPermitted: false,
    geminiInvoked: false,
    requestedProvider: req.preferredProviderId || 'hi_native_llm',
    actualProviderUsed: 'hi_native_llm',
    modelUsed: 'HI-Evidence-Grounded-Engine',
    enginesExecuted: toolsUsed.map((t) => t.tool),
    blockedGeminiAttempt: blockedGemini,
    latencyMs: Math.max(1, Math.round(performance.now() - startMs))
  });
  return {
    text: validated.cleanedText,
    providerUsed: 'hi_native_llm',
    model: 'HI-Evidence-Grounded-Engine',
    groundingSources:
      analysis.sourceRequestMode !== 'default' && acquired.sources.length > 0
        ? acquired.sources
        : undefined,
    toolsUsed,
    routingDecision: plan.routingDecision,
    promptTokensEstimate: Math.ceil(req.userPrompt.length / 4),
    completionTokensEstimate: Math.ceil(validated.cleanedText.length / 4),
    analysis,
    validationAudit: validated.audit
  };
}

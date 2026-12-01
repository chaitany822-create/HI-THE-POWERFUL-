/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Search-Grounded Generative AI Pipeline
 * The 13-stage end-to-end integration architecture:
 * USER QUERY -> QUERY UNDERSTANDING -> SEARCH INTENT CLASSIFICATION -> HI OPEN SEARCH
 * -> DOCUMENT DISCOVERY -> CONTENT RETRIEVAL -> RELEVANCE FILTERING -> SOURCE EVALUATION
 * -> EVIDENCE EXTRACTION -> CROSS-SOURCE COMPARISON -> HI PARDA VERIFICATION
 * -> HI GRE ANSWER GENERATION -> CLAIM-LEVEL CITATIONS -> FINAL RESPONSE
 */

import { SearchMode, globalSearchConnector } from './searchConnector';
import { globalEvidenceIntegration, IntegratedEvidenceBundle } from './evidenceIntegration';
import { globalCitationEngine, CitationItem } from './citationEngine';
import { globalGRE } from './greCore';
import { globalContextManager } from './contextManager';
import { classifyGREIntent } from './intentClassifier';
import { LLMProviderId } from '../aie/types';
import { globalVaultKnowledgeGraph } from '../server/knowledgeVault/knowledgeGraphEngine';
import { globalVaultStorage } from '../server/knowledgeVault/vaultStorage';
import { globalProviderRoutingAudit } from '../server/providerRoutingAudit';

export interface GroundedPipelineTiming {
  stage: string;
  durationMs: number;
  details?: string;
}

export interface GroundedAnswerResult {
  id: string;
  originalQuery: string;
  resolvedQuery: string;
  searchMode: SearchMode;
  groundedAnswer: string;
  citations: CitationItem[];
  evidenceBundle: IntegratedEvidenceBundle;
  providerUsed: LLMProviderId;
  modelUsed: string;
  pardaConfidence: number;
  timings: GroundedPipelineTiming[];
  totalLatencyMs: number;
}

export class SearchGroundedPipeline {
  /**
   * Execute the 13-stage search-grounded generation pipeline
   */
  public async executeGroundedGeneration(
    query: string,
    options: {
      mode?: SearchMode;
      sessionId?: string;
      preferredProviderId?: LLMProviderId;
      offlineOnly?: boolean;
    } = {}
  ): Promise<GroundedAnswerResult> {
    const pipelineStartTime = performance.now();
    const timings: GroundedPipelineTiming[] = [];
    const sessionId = options.sessionId || 'session_' + Math.random().toString(36).slice(2, 8);

    const recordStage = (stage: string, startMs: number, details?: string) => {
      timings.push({
        stage,
        durationMs: Math.round(performance.now() - startMs),
        details
      });
    };

    // STAGE 1: USER QUERY
    const stage1Start = performance.now();
    const originalQuery = query;
    const isAskAiSession = /^(conv_|ask_ai|session_default)/i.test(sessionId);
    const blockedGemini = String(options.preferredProviderId || '').toLowerCase() === 'gemini';
    const effectiveProviderId: LLMProviderId =
      blockedGemini || isAskAiSession || !options.preferredProviderId
        ? 'hi_native_llm'
        : options.preferredProviderId;
    recordStage('1. User Query Ingestion', stage1Start, `Query: "${originalQuery}"`);

    // PRE-RETRIEVAL STAGE: Conversational Intent Classifier
    const intentStart = performance.now();
    const preIntent = classifyGREIntent(originalQuery.trim());
    recordStage('1B. Conversational Intent Classifier', intentStart, `Category: ${preIntent.category}`);

    if (!preIntent.requiresKnowledgeRetrieval && preIntent.isConversationalDirect) {
      const genStart = performance.now();
      const greRes = await globalGRE.generateResponse(
        {
          conversationId: sessionId,
          userPrompt: originalQuery.trim(),
          responseLevel: 'sorted',
          askAiNativeOnly: isAskAiSession
        },
        effectiveProviderId
      );
      globalProviderRoutingAudit.recordTrace({
        route: 'searchGroundedPipeline.conversationalDirect',
        sessionId,
        isAskAiContext: isAskAiSession,
        askAiNativeOnly: isAskAiSession,
        geminiPermitted: false,
        geminiInvoked: false,
        requestedProvider: options.preferredProviderId || 'auto',
        actualProviderUsed: greRes.providerUsed,
        modelUsed: greRes.modelUsed,
        enginesExecuted: ['search_grounded_pipeline'],
        blockedGeminiAttempt: blockedGemini,
        latencyMs: Math.max(1, Math.round(performance.now() - pipelineStartTime))
      });
      recordStage('2. Direct HI GRE Conversational Response', genStart, `Handled ${preIntent.category} directly`);
      const emptyBundle: IntegratedEvidenceBundle = {
        query: originalQuery,
        relevantDocuments: [],
        filteredOutNoiseCount: 0,
        atomicClaims: [],
        contradictions: [],
        insufficientEvidence: { isInsufficient: false },
        overallReliabilityScore: 95
      };
      return {
        id: `grounded_${Date.now().toString(36)}`,
        originalQuery,
        resolvedQuery: originalQuery.trim(),
        searchMode: 'web',
        groundedAnswer: greRes.generatedText,
        citations: [],
        evidenceBundle: emptyBundle,
        providerUsed: greRes.providerUsed,
        modelUsed: greRes.modelUsed,
        pardaConfidence: 95,
        timings,
        totalLatencyMs: Math.round(performance.now() - pipelineStartTime)
      };
    }

    // STAGE 2: QUERY UNDERSTANDING & DYNAMIC COREFERENCE RESOLUTION
    const stage2Start = performance.now();
    const resolution = globalContextManager.resolveFollowUpQuery(sessionId, originalQuery.trim());
    const resolvedQuery = resolution.resolvedQuery;
    recordStage(
      '2. Query Understanding & Context Resolution',
      stage2Start,
      resolution.wasResolved && resolution.referencedTopic
        ? `Resolved against topic "${resolution.referencedTopic}" -> "${resolvedQuery}"`
        : `Resolved Query: "${resolvedQuery}"`
    );

    // STAGE 3: SEARCH INTENT CLASSIFICATION
    const stage3Start = performance.now();
    let determinedMode: SearchMode = options.mode || 'web';
    const lowerResolved = resolvedQuery.toLowerCase();

    if (!options.mode) {
      if (/\b(image|photos|picture|visual|mirror image)\b/i.test(lowerResolved)) {
        determinedMode = 'image';
      } else if (/\b(doi|peer-reviewed|journal|academic|citations|perovskite|quantum error correction)\b/i.test(lowerResolved)) {
        determinedMode = 'academic';
      } else if (/\b(arxiv|preprint|scientific research|experiment|hypothesis)\b/i.test(lowerResolved)) {
        determinedMode = 'research';
      } else if (/\b(news|latest|breaking|recent events|2024|2025|2026)\b/i.test(lowerResolved)) {
        determinedMode = 'news';
      } else if (/\b(code|pytorch|jax|python|algorithm|function|tensor|implementation)\b/i.test(lowerResolved)) {
        determinedMode = 'technical';
      } else if (/\b(explain|why|how does|causes|tutorial|overview)\b/i.test(lowerResolved)) {
        determinedMode = 'educational';
      }
    }
    recordStage('3. Search Intent Classification', stage3Start, `Classified Mode: ${determinedMode}`);

    // STAGE 4A: LOCAL PERSISTENT KNOWLEDGE VAULT FIRST (Full-Text BM25 + TF-IDF Cosine Vector Chunks)
    const stage4to6Start = performance.now();
    const localSearch = globalVaultStorage.searchLocalIndex(resolvedQuery, { topK: 6 });
    const vaultGraphRes = globalVaultKnowledgeGraph.queryKnowledgeVaultPathA(resolvedQuery);

    let retrievedDocs: any[] = localSearch.hits.map((hit, idx) => ({
      id: `vault_local_${hit.chunkId}`,
      title: `${hit.title} [${hit.subjectDir}]`,
      url: hit.url,
      snippet: hit.excerpt,
      body: `${hit.excerpt} (Author: ${hit.author || hit.sourceName}; Published: ${hit.publicationDate || 'N/A'}; Licence: ${hit.licence}; Local File: ${hit.extractedTextPath})`,
      source: `${hit.sourceName} · Local Vault`,
      author: hit.author || hit.sourceName,
      publishedAt: hit.publicationDate,
      type: 'web',
      authorityScore: 0.94,
      qualityScore: Math.min(0.99, 0.72 + idx * -0.02 + hit.vectorCosineScore),
      spamScore: 0.0
    }));

    let usedLocalFirst = retrievedDocs.length > 0;
    const localStrongEnough =
      localSearch.hits.length >= 2 && (localSearch.hits[0]?.combinedScore || 0) >= 2.2;

    // STAGE 4B: HI OPEN WEB / EXTERNAL SEARCH ONLY IF NOT OFFLINE AND NEEDED
    if (!options.offlineOnly) {
      try {
        const searchResponse = await globalSearchConnector.querySearchEngine(resolvedQuery, {
          mode: determinedMode
        });
        const externalDocs = searchResponse.pipelineResult.results || [];
        for (const r of externalDocs) {
          if (!retrievedDocs.some((d) => d.url && d.url === r.document?.url)) {
            retrievedDocs.push(r.document || r);
          }
        }
        recordStage(
          '4-6. Local-First Vault + Open Search Retrieval',
          stage4to6Start,
          `Local Vault chunks: ${localSearch.hits.length} · External candidates: ${externalDocs.length}${localStrongEnough ? ' (Local-first sufficient)' : ''}`
        );
      } catch (netErr: any) {
        recordStage(
          '4-6. Offline Local Vault Retrieval Fallback',
          stage4to6Start,
          `External network unavailable (${netErr?.message || 'offline'}); answered using ${localSearch.hits.length} persisted local chunks.`
        );
      }
    } else {
      recordStage(
        '4-6. Offline Local Vault Retrieval Only',
        stage4to6Start,
        `Offline mode: ${localSearch.hits.length} local chunks retrieved from HI/KNOWLEDGE_VAULT.`
      );
    }

    // STAGE 7: RELEVANCE FILTERING
    // STAGE 8: SOURCE EVALUATION
    // STAGE 9: EVIDENCE EXTRACTION
    // STAGE 10: CROSS-SOURCE COMPARISON & CONTRADICTION DETECTION
    // STAGE 11: HI PARDA VERIFICATION
    const stage7to11Start = performance.now();
    const evidenceBundle = globalEvidenceIntegration.integrateEvidence(resolvedQuery, retrievedDocs);
    recordStage('7-11. Relevance Filtering, Source Eval, Contradictions & PARDA', stage7to11Start, 
      `${evidenceBundle.relevantDocuments.length} approved docs, ${evidenceBundle.filteredOutNoiseCount} noise filtered, ${evidenceBundle.contradictions.length} disputes detected`);

    // Build formal citations list
    const citations: CitationItem[] = globalCitationEngine.buildCitations(
      evidenceBundle.relevantDocuments.map(d => ({
        id: d.id,
        title: d.title,
        url: d.url,
        source: d.source,
        author: d.author,
        doi: d.doi,
        publishedAt: d.publishedAt,
        snippet: d.snippet
      }))
    );

    // STAGE 12: HI GRE ANSWER GENERATION (Knowledge Acquisition + Reasoning + Original Synthesis)
    const stage12Start = performance.now();
    let groundedAnswer = '';
    let providerUsed: LLMProviderId = effectiveProviderId;
    let modelUsed = isAskAiSession ? 'HI-AskAI-Isolated-Pipeline' : 'unconfigured';

    const docSnippets = evidenceBundle.relevantDocuments
      .slice(0, 4)
      .map((d, i) => {
        const content = (d.body || d.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 420);
        return `[${i + 1}] ${d.title} (${d.source}, ${d.url}): ${content}`;
      });

    for (const vp of vaultGraphRes.matchedPassages.slice(0, 2)) {
      docSnippets.push(`[Vault · ${vp.sourceName}] ${vp.title} (${vp.url}): ${vp.excerpt.slice(0, 340)}`);
    }

    const greContext = {
      conversationId: sessionId,
      userPrompt: resolvedQuery,
      domainContext: docSnippets.length > 0 ? docSnippets : undefined,
      responseLevel: 'mid' as const,
      askAiNativeOnly: isAskAiSession
    };

    try {
      const greResult = await globalGRE.generateResponse(greContext, effectiveProviderId);
      groundedAnswer = greResult.generatedText;
      if ((options.offlineOnly || localSearch.hits.length === 0) && localSearch.missingTerms.length > 0) {
        groundedAnswer += `\n\n[Local Repository Coverage Note: Missing terms in local HI/KNOWLEDGE_VAULT index: ${localSearch.missingTerms.slice(0, 8).join(', ')}. Acquire additional sources if fuller coverage is needed.]`;
      }
      providerUsed = greResult.providerUsed;
      modelUsed = greResult.modelUsed;
      globalProviderRoutingAudit.recordTrace({
        route: 'searchGroundedPipeline.executeGroundedGeneration',
        sessionId,
        isAskAiContext: isAskAiSession,
        askAiNativeOnly: isAskAiSession,
        geminiPermitted: false,
        geminiInvoked: false,
        requestedProvider: options.preferredProviderId || 'auto',
        actualProviderUsed: providerUsed,
        modelUsed,
        enginesExecuted: ['search_grounded_pipeline', 'parda_verification'],
        blockedGeminiAttempt: blockedGemini,
        latencyMs: Math.max(1, Math.round(performance.now() - pipelineStartTime))
      });
    } catch (err: any) {
      if (err?.code === 'LLM_NOT_CONFIGURED') {
        throw err;
      }
      if (evidenceBundle.insufficientEvidence.isInsufficient) {
        groundedAnswer = `Insufficient verified evidence is available for "${evidenceBundle.insufficientEvidence.missingAspect}". ${evidenceBundle.insufficientEvidence.limitationNotice}`;
        providerUsed = effectiveProviderId;
        globalProviderRoutingAudit.recordTrace({
          route: 'searchGroundedPipeline.insufficientEvidenceFallback',
          sessionId,
          isAskAiContext: isAskAiSession,
          askAiNativeOnly: isAskAiSession,
          geminiPermitted: false,
          geminiInvoked: false,
          requestedProvider: options.preferredProviderId || 'auto',
          actualProviderUsed: providerUsed,
          modelUsed,
          enginesExecuted: ['search_grounded_pipeline', 'parda_verification'],
          blockedGeminiAttempt: blockedGemini,
          latencyMs: Math.max(1, Math.round(performance.now() - pipelineStartTime))
        });
      } else {
        throw err;
      }
    }

    recordStage('12. HI GRE Answer Generation', stage12Start, `Synthesized via ${providerUsed} (${modelUsed})`);

    // STAGE 13: CLAIM-LEVEL CITATION VERIFICATION & FINAL RESPONSE
    const stage13Start = performance.now();
    const attributionAudit = globalCitationEngine.verifyAttribution(groundedAnswer, citations);
    recordStage('13. Citation Verification & Final Delivery', stage13Start, `Verified ${attributionAudit.claimMappings.length} cited claims`);

    // Save turn to conversation context
    globalContextManager.addTurn(sessionId, 'user', originalQuery);
    globalContextManager.addTurn(sessionId, 'assistant', groundedAnswer);

    const totalLatencyMs = Math.round(performance.now() - pipelineStartTime);

    return {
      id: `grounded_${Date.now().toString(36)}`,
      originalQuery,
      resolvedQuery,
      searchMode: determinedMode,
      groundedAnswer,
      citations,
      evidenceBundle,
      providerUsed,
      modelUsed,
      pardaConfidence: evidenceBundle.overallReliabilityScore,
      timings,
      totalLatencyMs
    };
  }
}

export const globalSearchGroundedPipeline = new SearchGroundedPipeline();

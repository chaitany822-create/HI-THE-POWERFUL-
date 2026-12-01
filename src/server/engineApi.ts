/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Search Engine Backend API Router & Server Middleware
 */

import express, { Request, Response, NextFunction } from 'express';
import { globalSearchPipeline } from '../engine/pipeline/searchPipeline';
import { globalIndex } from '../engine/indexer/invertedIndex';
import { globalCrawler } from '../engine/crawler/crawler';
import { globalKnowledgeGraph } from '../engine/knowledge/knowledgeGraph';
import { globalKnowledgeBase } from '../engine/knowledge/knowledgeBase';
import { globalQualityEvaluator, ACCEPTANCE_BENCHMARKS } from '../engine/evaluation/qualityEvaluator';
import { globalSuggestions } from '../engine/suggestions/suggestionsEngine';
import { initializeCorpus } from '../engine/indexer/seedData';
import { globalRetriever } from '../engine/ir/hybridRetriever';
import { globalSourceConnectors } from '../engine/connectors/sourceConnectors';
import { globalDeepResearchEngine } from '../engine/research/deepResearchEngine';
import { DocumentType, SearchFilter } from '../engine/types';
import {
  duckDuckGoInstantProvider,
  executeGoogleCustomSearch,
  getSearchIntegrationsStatus
} from './searchIntegrations';
import { globalAlertsStore } from './alertsStore';
import {
  generateWithIndependentLLM,
  streamWithIndependentLLM,
  getIndependentLLMStatus,
  reloadHIModelCheckpoint,
  IndependentLLMNotConfiguredError,
  ResponseLevel
} from './llmService';
import { EngineDiagnosticError } from './unifiedModelClient';
import {
  translateText,
  TranslationServiceError,
  evaluateLearnerWriting,
  localizeLessonStrings,
  translateSearchQueryForWiki,
  TRANSLATION_LANGUAGES
} from './translationService';
import {
  executeCodeInSandbox,
  getCodeRuntimeCapabilities
} from './codeSandbox';
import { runHICodeAssist } from './codeAssistantService';
import {
  createBenchmarkRun,
  deleteBenchmarkRun,
  getBenchmarkRun,
  getCatalog as getBenchmarkCatalog,
  listBenchmarkRuns,
  runBenchmarkNextBatch
} from './benchmarkService';
import {
  searchDiscoveryImages,
  getDiscoveryProvidersStatus,
  analyzeImageWithVision,
  compareImagesWithVision
} from './discoveryService';
import {
  getVisualProvidersStatus,
  planVisualSceneWithVisionCore,
  generateVisualAsset,
  editVisualAsset,
  evaluateGeneratedImageWithVision,
  queryVisualEvaluationDataset,
  runFull560ConditioningRegression,
  runLiveVisualRegressionBatch,
  getLastLiveRegressionReport
} from './visualEngineService';
import { globalHINativeMicroDiff } from './hiNativeMicroDiff';
import { globalHINativeTrainer } from './hiNativeTrainingService';
import {
  AskAIServiceError,
  generateAskAIResponse,
  getAskAIStatus,
  runAskAIQueryRelevance100Suite,
  streamAskAIResponse
} from './askAiService';
import { globalProviderRoutingAudit } from './providerRoutingAudit';
import {
  getVisualModelRegistry,
  runVisualDatasetGovernanceAudit,
  runVisualDiversity10Benchmark
} from './hiVisualGovernance';
import {
  get180BArchitectureSpecification,
  buildCompleteEcosystemLedger,
  runCpuScalingExperiment
} from './hiFoundation180B';
import {
  ingestIndiaVaultKnowledge,
  evaluateIndiaKnowledgeVaultQA,
  ALL_INDIA_STATES,
  ALL_INDIA_UNION_TERRITORIES
} from './knowledgeVault/indiaKnowledgeVault';
import {
  analyzeUniversalVisualRequest,
  getImageFactoryStatus,
  runImageFactoryBenchmarkSuite,
  runImageFactoryGenerateAsync,
  runImageFactoryTransform
} from './hiImageFactory';
import {
  analyzeImageOpticalMetrics,
  decodeDataUrlPng
} from './hiImageCodecAndOps';
import {
  UNIVERSAL_ENGINE_REGISTRY,
  UNIVERSAL_UNKNOWNS_RESEARCH_REGISTRY,
  lookupOpenProblemResearchObject,
  resolveEngineDependencies,
  runArchitectureSelfAudit,
  runUnifiedSimulationEngine
} from '../ecosystem/hiUniversalEngineRegistry';
import {
  assessOnlineResearchNeed,
  globalOnlineResearchEngine
} from './hiOnlineResearchEngine';
import {
  runMaster500EvaluationSuite,
  getLastMaster500Report
} from './hiMasterEvaluation500';
import {
  runPhase12ReliabilitySuite,
  getLastPhase12Report
} from './hiPhase12Reliability';
import { runUnifiedCognitiveLifecycle } from './hiCognitiveHub';
import { runUnifiedComparativeBenchmark } from './hiComparativeBenchmark';
import {
  buildGPTClassComparativeReport,
  getUnifiedMasterArchitectureManifest,
  runControlledSelfImprovementCycle,
  runUniversalPatternTrainingSuite
} from './hiMasterArchitecture';
import { globalVaultStorage } from './knowledgeVault/vaultStorage';
import {
  discoverResourcesLive,
  initializeVaultResourceCatalogue
} from './knowledgeVault/sourceRegistry';
import { globalVaultAcquisition } from './knowledgeVault/acquisitionManager';
import { globalVaultKnowledgeGraph } from './knowledgeVault/knowledgeGraphEngine';
import { hiHigherRepository } from './hiHigherRepository';
import { extractAndRegisterProject } from './sourceExtractionEngine';
import { detectImplementationRequest, runHIImplementationAgent } from './hiImplementationAgent';
import {
  GeminiZipAgentError,
  getZipArchiveForDownload,
  isExactZipCommand,
  runGeminiZipAgent
} from './geminiZipAgent';

// AI Ecosystem imports
import { globalMLEngine } from '../aie/mlEngine';
import { globalAIAgentEngine } from '../aie/agentEngine';
import { globalCVEngine } from '../aie/cvEngine';
import { globalSpeechEngine } from '../aie/speechEngine';
import { globalMultimodalEngine } from '../aie/multimodalEngine';
import { globalModelEngine } from '../aie/modelEngine';
import { globalAIResearchEngine } from '../aie/researchEngine';
import { globalAIEvaluationEngine } from '../aie/evaluationEngine';
import { globalGRE } from '../gre/greCore';
import { registerServerLLMExecutor } from '../gre/providers/serverExecutor';
import { globalContextManager } from '../gre/contextManager';
import { globalSearchGroundedPipeline } from '../gre/searchGroundedPipeline';
import { globalParda } from '../parda/pardaCore';
import { globalHypothesisForge } from '../innovations_ai/hypothesisForge';
import { globalKnowledgeEvolution } from '../innovations_ai/knowledgeEvolution';
import { globalCrossDomainDiscovery } from '../innovations_ai/crossDomainDiscovery';
import { globalSelfAuditing } from '../innovations_ai/selfAuditing';
import { globalComputationalInvention } from '../innovations_ai/computationalInvention';
import { globalAIDevelopment } from '../aidev/devStudio';
import {
  globalOfflineMode,
  HIOperationMode,
  OfflineModeBlockedError
} from '../ecosystem/offlineModeManager';
import { globalHINeuralCore } from '../ecosystem/hiNeuralCore';
import { globalHIUniversalRouter } from '../ecosystem/hiUniversalRouter';
import {
  HI_SPECIALIST_SYSTEMS,
  querySingleSpecialist,
  SpecialistId
} from '../ecosystem/hiSpecialists';
import * as hiMathEngine from '../ecosystem/hiMathEngine';
import * as hiScienceEngine from '../ecosystem/hiScienceEngine';
import * as hiHumanModelEngine from '../ecosystem/hiHumanModelEngine';
import * as hiCivicEngine from '../ecosystem/hiCivicEngine';
import {
  generateAllEcosystemManifests,
  runComprehensiveEcosystemTests
} from './ecosystemManifests';
import { HINativeTokenizer, HINativeTransformerLM } from './hiNativeTransformer';
import { runPartABenchmarkSuite } from './hiTransformerAdvanced';
import { globalHINeuralMoE } from './hiNeuralMoE';
import {
  generateScientificDiagramSVG,
  globalHIMultimodalFoundation,
  ScientificDiagramType
} from './hiMultimodalFoundation';
import { globalHIContinuousTrainer } from './hiContinuousTrainer';
import {
  generateArchitectureInspectionReport,
  hiInteropLayer,
  hiUeoRepo,
  hiUkaRepo,
  initializeUniversalKnowledgeArchitecture
} from './knowledgeUniverse/universeBootstrap';
import { globalTrillionFederation } from './knowledgeFederation/trillionScaleFederation';
import type { FederationRegionId, HybridRetrievalMode } from './knowledgeFederation/federationTypes';
import { buildMasterTaxonomySummary } from './uicfDomainTaxonomy120';
import { runFullFailureRegressionSuite } from './hiFailureRegistry';
import { globalNeuralPatternMaster } from './hiNeuralPatternMaster';
import fs from 'node:fs';
import path from 'node:path';

let initializationError: string | null = null;
let engineInitialized = false;

function ensureEngineInitialized(): void {
  if (engineInitialized) return;
  try {
    initializeCorpus(globalIndex);

    // Register Google Programmable Search cleanly inside HybridRetriever so all sources
    // (Local Index/KB, Wikipedia, Open Web, OpenAlex, GDELT, arXiv, Google) unify in one pipeline.
    globalRetriever.registerExternalWebHook({
      id: 'google_custom_search',
      async search(query, opts) {
        const gRes = await executeGoogleCustomSearch(query, {
          type: opts.type,
          start: opts.start,
          domain: opts.domain,
          enableGoogleSearch: true
        });
        return {
          documents: gRes.documents,
          diagnostic: gRes.diagnostic,
          configured: gRes.configured,
          attempted: gRes.attempted,
          used: gRes.used,
          error: gRes.error,
          httpStatus: gRes.httpStatus,
          nextPageStart: gRes.nextPageStart,
          totalResultsEstimate: gRes.totalResultsEstimate
        };
      }
    });

    // Register persistent Local Knowledge Vault full-text + vector index hook BEFORE external sites
    globalRetriever.registerLocalVaultHook({
      id: 'hi_local_knowledge_vault',
      search(query, opts) {
        const t0 = performance.now();
        const res = globalVaultStorage.searchLocalIndex(query, { topK: opts.topK });
        const nowTs = Date.now();
        const documents = res.hits.map((h) => ({
          id: `vault_${h.chunkId}`,
          title: `${h.title} [${h.subjectDir}]`,
          url: h.url,
          snippet: h.excerpt,
          body: `${h.excerpt} (Author: ${h.author || h.sourceName}; Published: ${h.publicationDate || 'N/A'}; Licence: ${h.licence}; Local Path: ${h.extractedTextPath})`,
          type: 'web' as const,
          source: `${h.sourceName} · Local Vault`,
          author: h.author || h.sourceName,
          publishedAt: h.publicationDate || '2026',
          crawlTimestamp: nowTs,
          entities: [h.subjectDir],
          keywords: [],
          authorityScore: 0.94,
          contentQualityScore: Math.min(0.99, 0.72 + h.vectorCosineScore),
          spamScore: 0,
          contentHash: h.chunkId
        }));
        return {
          documents,
          diagnostic: {
            id: 'hi_local_knowledge_vault',
            name: 'HI Permanent Knowledge Vault (Local Vector + BM25)',
            category: 'internal',
            configured: true,
            status: documents.length > 0 ? 'ok' : 'empty',
            resultCount: documents.length,
            latencyMs: Math.round(performance.now() - t0)
          }
        };
      }
    });

    // Bind HI-NEURAL CORE -> Native Transformer inference bridge + HI-UNIVERSAL ROUTER -> Local Knowledge Vault adapter
    globalHINeuralCore.bindNativeInferenceHook({
      isReady: () => globalHINativeTrainer.getStatusReport().modelReady,
      getModelSummary: () => {
        const st = globalHINativeTrainer.getStatusReport();
        return {
          modelName: st.architecture?.modelName || null,
          parameterCount: st.parameterCount || 0,
          vocabSize: st.tokenizer?.vocabSize || 0,
          contextLength: st.architecture?.maxSeqLen || 0
        };
      },
      infer: (promptText: string, maxTokens = 48) => {
        const st = globalHINativeTrainer.getStatusReport();
        if (!st.modelReady) return null;
        try {
          const out = globalHINativeTrainer.inferNative({ prompt: promptText, maxTokens });
          return {
            text: out.text,
            modelName: st.architecture?.modelName || 'HI-Micro-Native',
            parameterCount: st.parameterCount || 0,
            tokensPerSec: out.tokensPerSec
          };
        } catch {
          return null;
        }
      }
    });

    globalHIUniversalRouter.bindLocalVaultAdapter({
      searchLocal: (qText: string, topK = 8) => {
        const res = globalVaultStorage.searchLocalIndex(qText, { topK });
        return res.hits.map((h) => ({
          title: h.title,
          excerpt: h.excerpt,
          url: h.url,
          sourceName: h.sourceName,
          subjectDir: h.subjectDir,
          publicationDate: h.publicationDate || undefined,
          sha256: h.chunkId
        }));
      }
    });

    engineInitialized = true;
    initializationError = null;
  } catch (err: any) {
    initializationError = err?.message || 'Backend corpus/search initialization failed';
    console.error('[HI Engine Init Error]', err);
  }
}

ensureEngineInitialized();

async function runUnifiedSearchHandler(
  query: string,
  filter?: SearchFilter,
  requestedType: DocumentType | 'all' = 'all'
) {
  globalSuggestions.recordQuery(query);
  return globalSearchPipeline.execute(query, filter, requestedType);
}

export function createSearchApiRouter(): express.Router {
  const router = express.Router();

  const resolveNonGeminiRequestedProvider = (body: unknown, fallback?: unknown): unknown => {
    if (body && typeof body === 'object') {
      for (const [key, val] of Object.entries(body as Record<string, unknown>)) {
        if (/gemini/i.test(key) && val && val !== false && val !== 'false') {
          return 'gemini';
        }
      }
    }
    return fallback;
  };

  // Strictly enforce application/json Content-Type on ALL API endpoints by default.
  // (/gre/stream switches to text/event-stream only after request validation passes.)
  router.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    next();
  });

  router.use(express.json({ limit: '50mb' }));

  // Ensure malformed JSON request bodies return clean JSON 400 rather than Express HTML
  router.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (err && err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body', code: 'INVALID_JSON' });
    }
    if (err) {
      return res.status(err?.status || 400).json({
        error: err?.message || 'Malformed request payload',
        code: err?.code || 'REQUEST_PARSE_ERROR'
      });
    }
    return next();
  });

  // Guard endpoints if engine initialization failed critically
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (initializationError && req.path !== '/search/config-status') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.status(503).json({
        error: `HI Backend Service initialization failed: ${initializationError}`,
        code: 'BACKEND_INIT_FAILED'
      });
    }
    return next();
  });

  // Register independent server-side LLM executor for HI GRE (wrapping safely so init failures never emit non-JSON)
  try {
  registerServerLLMExecutor({
    async generate(context, signal, preferredProviderId) {
      const output = await generateWithIndependentLLM({
        userPrompt: context.userPrompt,
        conversationId: context.conversationId,
        history: context.dialogueHistory,
        responseLevel: context.responseLevel,
        domainContext: context.domainContext,
        mediaAttachments: context.mediaAttachments,
        systemInstructionOverride: context.systemInstruction,
        preferredProviderId,
        askAiNativeOnly: context.askAiNativeOnly,
        signal
      });
      return {
        text: output.text,
        providerUsed: output.providerUsed,
        model: output.model,
        toolsUsed: output.toolsUsed,
        routingDecision: output.routingDecision,
        groundingSources: output.groundingSources,
        usage: {
          promptTokens: output.promptTokensEstimate,
          completionTokens: output.completionTokensEstimate,
          totalTokens: output.promptTokensEstimate + output.completionTokensEstimate
        }
      };
    },
    async generateStream(context, onToken, signal, preferredProviderId) {
      const output = await streamWithIndependentLLM(
        {
          userPrompt: context.userPrompt,
          conversationId: context.conversationId,
          history: context.dialogueHistory,
          responseLevel: context.responseLevel,
          domainContext: context.domainContext,
          mediaAttachments: context.mediaAttachments,
          systemInstructionOverride: context.systemInstruction,
          preferredProviderId,
          askAiNativeOnly: context.askAiNativeOnly,
          signal
        },
        onToken
      );
      return {
        text: output.text,
        providerUsed: output.providerUsed,
        model: output.model,
        toolsUsed: output.toolsUsed,
        routingDecision: output.routingDecision,
        groundingSources: output.groundingSources,
        usage: {
          promptTokens: output.promptTokensEstimate,
          completionTokens: output.completionTokensEstimate,
          totalTokens: output.promptTokensEstimate + output.completionTokensEstimate
        }
      };
    }
  });
  } catch (execRegErr: any) {
    initializationError = initializationError || execRegErr?.message || 'LLM executor registration failed';
    console.error('[HI Executor Registration Error]', execRegErr);
  }

  // 1. Unified Multi-Source Search Query Endpoint (POST & GET)
  router.post('/search', async (req: Request, res: Response) => {
    try {
      const { query, filter, type } = req.body || {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'Query parameter is required', code: 'MISSING_QUERY' });
      }
      const result = await runUnifiedSearchHandler(query, filter, type || 'all');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Search execution failed', code: 'SEARCH_ERROR' });
    }
  });

  router.get('/search', async (req: Request, res: Response) => {
    try {
      const q = ((req.query.q as string) || (req.query.query as string) || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Query parameter q is required', code: 'MISSING_QUERY' });
      }
      const type = ((req.query.type as string) || 'all') as DocumentType | 'all';
      const page = Math.max(1, Number(req.query.page || 1) || 1);
      const lang = (req.query.lang as string) || 'en';
      const domain = (req.query.domain as string) || undefined;

      const result = await runUnifiedSearchHandler(q, { page, lang, domain }, type);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Search execution failed', code: 'SEARCH_ERROR' });
    }
  });

  // 1B. Search Provider Configuration & Credential Diagnostics (never exposes secrets)
  router.get('/search/config-status', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(getSearchIntegrationsStatus());
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Unable to inspect search config', code: 'CONFIG_ERROR' });
    }
  });

  // 1C. Official Wikipedia Search Endpoint (MediaWiki Action API)
  const handleWikiSearch = async (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || req.query.q || req.query.query || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Wikipedia search query is required', code: 'MISSING_QUERY' });
      }
      const lang = String(req.body?.lang || req.query.lang || 'en');
      const offset = Math.max(0, Number(req.body?.offset ?? req.query.offset ?? 0) || 0);
      const limit = Math.min(20, Math.max(1, Number(req.body?.limit ?? req.query.limit ?? 8) || 8));

      const wikiRes = await globalSourceConnectors.searchWikipediaDetailed(q, { lang, offset, limit });
      const status = wikiRes.diagnostic.status === 'error' ? wikiRes.diagnostic.httpStatus || 502 : 200;
      return res.status(status).json(wikiRes);
    } catch (err: any) {
      if (err instanceof OfflineModeBlockedError || err?.code === 'OFFLINE_MODE_NETWORK_BLOCKED') {
        return res.status(423).json({
          error: err.message,
          code: 'OFFLINE_MODE_NETWORK_BLOCKED',
          mode: globalOfflineMode.getMode()
        });
      }
      return res.status(500).json({ error: err.message || 'Wikipedia search failed', code: 'WIKIPEDIA_ERROR' });
    }
  };
  router.get('/search/wikipedia', handleWikiSearch);
  router.post('/search/wikipedia', handleWikiSearch);

  // 1D. Wikipedia Full Article Reader Endpoint
  router.get('/search/wikipedia/article', async (req: Request, res: Response) => {
    try {
      const title = (req.query.title as string) || undefined;
      const pageId = req.query.pageId ? Number(req.query.pageId) : undefined;
      const lang = (req.query.lang as string) || 'en';

      const out = await globalSourceConnectors.getWikipediaArticle({ title, pageId, lang });
      if (!out.ok || !out.article) {
        return res.status(out.status || 404).json({ error: out.error || 'Wikipedia article not found', code: 'WIKIPEDIA_ARTICLE_ERROR' });
      }
      return res.status(200).json(out.article);
    } catch (err: any) {
      if (err instanceof OfflineModeBlockedError || err?.code === 'OFFLINE_MODE_NETWORK_BLOCKED') {
        return res.status(423).json({
          error: err.message,
          code: 'OFFLINE_MODE_NETWORK_BLOCKED',
          mode: globalOfflineMode.getMode()
        });
      }
      return res.status(500).json({ error: err.message || 'Wikipedia article fetch failed', code: 'WIKIPEDIA_ARTICLE_ERROR' });
    }
  });

  // 1E. Official Google Programmable Search Endpoint (Server-Side Credential Protected)
  const handleGoogleSearch = async (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || req.query.q || req.query.query || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Google search query is required', code: 'MISSING_QUERY' });
      }
      const start = Math.max(1, Number(req.body?.start ?? req.query.start ?? 1) || 1);
      const domain = (req.body?.domain || req.query.domain || undefined) as string | undefined;
      const type = ((req.body?.type || req.query.type || 'web') as DocumentType | 'all');
      const dateRestrict = (req.body?.dateRestrict || req.query.dateRestrict || undefined) as string | undefined;

      const gRes = await executeGoogleCustomSearch(q, { start, domain, type, dateRestrict, enableGoogleSearch: true });
      if (!gRes.configured) {
        return res.status(503).json({
          ...gRes,
          code: 'GOOGLE_SEARCH_NOT_CONFIGURED'
        });
      }
      if (gRes.diagnostic.status === 'error') {
        return res.status(gRes.httpStatus && gRes.httpStatus >= 400 ? gRes.httpStatus : 502).json({
          ...gRes,
          code: 'GOOGLE_SEARCH_API_ERROR'
        });
      }
      return res.status(200).json(gRes);
    } catch (err: any) {
      if (err instanceof OfflineModeBlockedError || err?.code === 'OFFLINE_MODE_NETWORK_BLOCKED') {
        return res.status(423).json({
          error: err.message,
          code: 'OFFLINE_MODE_NETWORK_BLOCKED',
          mode: globalOfflineMode.getMode()
        });
      }
      return res.status(500).json({ error: err.message || 'Google search execution failed', code: 'GOOGLE_SEARCH_ERROR' });
    }
  };
  router.get('/search/google', handleGoogleSearch);
  router.post('/search/google', handleGoogleSearch);

  // 1F. 9-Step Deep Research Engine Endpoint (POST & GET)
  const handleDeepResearch = async (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || req.query.q || req.query.query || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Deep Research query is required', code: 'MISSING_QUERY' });
      }
      const lang = String(req.body?.lang || req.query.lang || 'en');
      const domain = (req.body?.domain || req.query.domain || undefined) as string | undefined;
      const dateRange = (req.body?.dateRange || req.query.dateRange || undefined) as SearchFilter['dateRange'];

      const ddgRes = globalOfflineMode.isOffline()
        ? {
            documents: [],
            diagnostic: {
              id: 'duckduckgo_instant',
              name: 'Open Web Instant Directory',
              category: 'web' as const,
              configured: true,
              status: 'skipped' as const,
              resultCount: 0,
              latencyMs: 0,
              error: 'Skipped in OFFLINE_INTELLIGENCE mode.'
            }
          }
        : await duckDuckGoInstantProvider.search(q, { domain, num: 5 });
      const report = await globalDeepResearchEngine.execute(q, {
        lang,
        domain,
        dateRange,
        extraWebDocs: ddgRes.documents,
        extraDiagnostics: [ddgRes.diagnostic]
      });
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Deep Research failed', code: 'DEEP_RESEARCH_ERROR' });
    }
  };
  router.post('/search/deep-research', handleDeepResearch);
  router.get('/search/deep-research', handleDeepResearch);

  // 1G. Persistent Search Alerts Endpoints
  router.get('/search/alerts', (_req: Request, res: Response) => {
    try {
      return res.status(200).json({ alerts: globalAlertsStore.listAlerts() });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Unable to list search alerts' });
    }
  });

  router.post('/search/alerts', async (req: Request, res: Response) => {
    try {
      const { query, category, frequency } = req.body || {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'query is required', code: 'MISSING_QUERY' });
      }
      const cat = (category || 'all') as DocumentType | 'all';
      const initialSearch = await runUnifiedSearchHandler(query.trim(), { page: 1 }, cat);
      const topItem = initialSearch.results[0];
      const alert = globalAlertsStore.createAlert({
        query: query.trim(),
        category: cat,
        frequency: frequency === 'hourly' || frequency === 'weekly' ? frequency : 'daily',
        lastHitCount: initialSearch.totalFound,
        latestTopTitle: topItem?.document.title,
        latestTopUrl: topItem?.document.url
      });
      return res.status(201).json({ alert });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Failed to create alert' });
    }
  });

  router.post('/search/alerts/:id/check', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      const existing = globalAlertsStore.listAlerts().find((a) => a.id === id);
      if (!existing) {
        return res.status(404).json({ error: 'Search alert not found', code: 'ALERT_NOT_FOUND' });
      }
      const previousHitCount = existing.lastHitCount;
      const latest = await runUnifiedSearchHandler(existing.query, { page: 1 }, existing.category);
      const topItem = latest.results[0];
      const updated = globalAlertsStore.updateAlertCheck(id, {
        lastHitCount: latest.totalFound,
        latestTopTitle: topItem?.document.title,
        latestTopUrl: topItem?.document.url
      });
      return res.status(200).json({
        alert: updated,
        previousHitCount,
        currentHitCount: latest.totalFound,
        delta: latest.totalFound - previousHitCount
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Failed to check search alert' });
    }
  });

  router.delete('/search/alerts/:id', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      const deleted = globalAlertsStore.deleteAlert(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Search alert not found', code: 'ALERT_NOT_FOUND' });
      }
      return res.status(200).json({ success: true, id });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Failed to delete alert' });
    }
  });

  // 2. Real-Time Autocomplete, Live Wiki OpenSearch & Trending Suggestions Endpoint
  router.get('/suggestions', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 140) : '';
      const mode = req.query.mode === 'trending' ? 'trending' : 'all';
      const limit = Math.min(10, Math.max(3, Number(req.query.limit || 6) || 6));
      const ac = new AbortController();
      req.on('close', () => ac.abort());

      const suggestions = await globalSuggestions.getSuggestionsAsync(q, {
        allowLiveFetch: !globalOfflineMode.isOffline(),
        mode,
        limit,
        signal: ac.signal
      });
      return res.status(200).json(suggestions);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Suggestions failed' });
    }
  });

  // 3. Crawler Control & Statistics Endpoints
  router.get('/crawler/stats', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalCrawler.getStats());
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/crawler/seed', (req: Request, res: Response) => {
    try {
      const { urls, priority } = req.body || {};
      if (Array.isArray(urls)) {
        globalCrawler.addSeedUrls(urls, priority || 10);
        return res.status(200).json({ success: true, stats: globalCrawler.getStats() });
      }
      return res.status(400).json({ error: 'urls array is required' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/crawler/start', async (req: Request, res: Response) => {
    try {
      const maxPages = req.body?.maxPages || 20;
      globalCrawler.startCrawl(maxPages).catch(console.error);
      return res.status(200).json({ success: true, message: `Crawler started for max ${maxPages} pages` });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/crawler/stop', (_req: Request, res: Response) => {
    try {
      globalCrawler.stopCrawl();
      return res.status(200).json({ success: true, message: 'Crawler stopped' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // 4. Inverted Index Statistics & Management Endpoints
  router.get('/index/stats', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalIndex.getStatistics());
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.get('/index/documents', (_req: Request, res: Response) => {
    try {
      const docs = globalIndex.getAllDocuments();
      return res.status(200).json({ total: docs.length, documents: docs.slice(0, 50) });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // 5. Knowledge Graph Endpoints
  router.get('/knowledge-graph/stats', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalKnowledgeGraph.statistics);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.get('/knowledge-graph/nodes', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalKnowledgeGraph.getAllNodes());
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.get('/knowledge-graph/path', (req: Request, res: Response) => {
    try {
      const from = req.query.from as string;
      const to = req.query.to as string;
      if (!from || !to) {
        return res.status(400).json({ error: 'from and to query parameters required' });
      }
      const path = globalKnowledgeGraph.findConnectionPath(from, to);
      return res.status(200).json(path || { notFound: true });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // 5B. Centralized Knowledge Base Endpoints (Wikipedia, Britannica, NCERT Classes 1-12, Science, Math, etc.)
  router.get('/knowledge/base/stats', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalKnowledgeBase.getStats());
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.get('/knowledge/base/entries', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalKnowledgeBase.getAllEntries());
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/knowledge/base/query', (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'query is required', code: 'MISSING_QUERY' });
      }
      const result = globalKnowledgeBase.queryKnowledge(q);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message, code: 'KNOWLEDGE_QUERY_ERROR' });
    }
  });

  // 6. Quality Evaluation & Regression Suite Endpoint
  router.get('/evaluation/run', async (_req: Request, res: Response) => {
    try {
      const evaluations = [];
      for (const benchmark of ACCEPTANCE_BENCHMARKS) {
        const start = performance.now();
        const searchResult = await globalSearchPipeline.execute(benchmark.query);
        const latency = performance.now() - start;
        const metric = globalQualityEvaluator.evaluateQuery(benchmark, searchResult.results, latency);
        evaluations.push(metric);
      }
      const report = globalQualityEvaluator.generateReport(evaluations, globalIndex);
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // 7. HI AIE (Artificial Intelligence Engine) Endpoints
  // ==========================================
  router.post('/aie/ml/fit', (req: Request, res: Response) => {
    try {
      const { algorithm, X, y, params } = req.body || {};
      const dataX = X || [
        [1.2, 3.4], [2.1, 4.2], [3.3, 5.1], [4.5, 6.2], [5.1, 7.3], [6.2, 8.4]
      ];
      const dataY = y || [2.4, 4.1, 5.2, 6.3, 7.1, 8.5];

      if (algorithm === 'logistic') {
        const binY = y || [0, 0, 0, 1, 1, 1];
        const model = globalMLEngine.fitLogisticRegression(dataX, binY);
        return res.status(200).json(model);
      } else if (algorithm === 'kmeans') {
        const model = globalMLEngine.fitKMeans(dataX, params?.k || 2);
        return res.status(200).json(model);
      } else if (algorithm === 'pca') {
        const model = globalMLEngine.fitPCA(dataX, params?.components || 2);
        return res.status(200).json(model);
      }

      const model = globalMLEngine.fitLinearRegression(dataX, dataY);
      return res.status(200).json(model);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aie/agent/train', (req: Request, res: Response) => {
    try {
      const { goal, config } = req.body || {};
      const wf = globalAIAgentEngine.planWorkflow(goal || 'Train Deep Neural Network on synthetic dataset');
      const result = globalAIAgentEngine.executeTrainingExperiment(wf.workflowId, config);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aie/cv/features', (req: Request, res: Response) => {
    try {
      const result = globalCVEngine.extractImageFeatures(req.body?.matrix);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aie/speech/analyze', (req: Request, res: Response) => {
    try {
      const result = globalSpeechEngine.analyzeSpeech(req.body?.text || 'Artificial Intelligence Ecosystem');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aie/multimodal/align', (req: Request, res: Response) => {
    try {
      const { textQuery, visualConcept } = req.body || {};
      const result = globalMultimodalEngine.alignVisionLanguage(
        textQuery || 'quantum computing architecture',
        visualConcept || 'superconducting qubits'
      );
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aie/model/profile', (req: Request, res: Response) => {
    try {
      const { name, architectureType, parameterCountMillions } = req.body || {};
      const result = globalModelEngine.profileModel(name, architectureType, parameterCountMillions);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aie/research/analyze', (req: Request, res: Response) => {
    try {
      const { paperTitle, abstract } = req.body || {};
      const result = globalAIResearchEngine.analyzeResearchPaper(
        paperTitle || 'Attention Is All You Need',
        abstract
      );
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aie/eval/scorecard', (req: Request, res: Response) => {
    try {
      const { modelName, predictions } = req.body || {};
      const preds = predictions || [
        { pred: 1, truth: 1, textOutput: 'Quantum state coherence maintained', targetText: 'Quantum state coherence verified' },
        { pred: 1, truth: 1, textOutput: 'Neural network converged successfully', targetText: 'Neural network converged successfully' },
        { pred: 0, truth: 0 },
        { pred: 1, truth: 0 },
        { pred: 0, truth: 0 }
      ];
      const result = globalAIEvaluationEngine.evaluateModelScorecard(modelName || 'HI-Core-Evaluated-v1', preds);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // 8. HI GRE (From-Scratch HI Transformer LLM) Endpoints
  // ==========================================
  router.get('/gre/status', async (_req: Request, res: Response) => {
    try {
      const status = await getIndependentLLMStatus();
      const nativeReport = globalHINativeTrainer.getStatusReport();
      return res.status(200).json({
        ...status,
        askAiProvider: 'hi_native_llm',
        askAiUsesGemini: false,
        askAiModelReady: nativeReport.modelReady,
        askAiActiveModel: nativeReport.architecture
          ? `${nativeReport.architecture.modelName} (${nativeReport.activeCheckpointId || 'native'})`
          : null,
        nativeTrainerStatus: nativeReport
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.get('/gre/hi-model/report', async (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalHINativeTrainer.getStatusReport());
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/gre/hi-model/reload', async (req: Request, res: Response) => {
    try {
      const result = await reloadHIModelCheckpoint(req.body?.checkpoint);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(503).json({ error: err.message || 'Checkpoint reload failed', code: 'LLM_RELOAD_FAILED' });
    }
  });

  router.get('/gre/providers', async (_req: Request, res: Response) => {
    try {
      const status = await getIndependentLLMStatus();
      const baseProviders = globalGRE.getProviders().map((p) => {
        if (p.id === 'hi_native_llm') {
          return {
            ...p,
            available: status.configured,
            modelIdentifier: status.activeModel || 'HI-Core-6M',
            contextWindowTokens: Number(status.hiNativeHealth?.architecture?.contextLength || 192),
            apiKeyPresent: true
          };
        }
        return p;
      });
      return res.status(200).json(baseProviders);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/gre/generate', async (req: Request, res: Response) => {
    try {
      const {
        prompt,
        conversationId,
        providerId,
        domainContext,
        history,
        responseLevel,
        attachments,
        mediaAttachments
      } = req.body || {};

      const resolvedAttachments = Array.isArray(mediaAttachments)
        ? mediaAttachments
        : Array.isArray(attachments)
        ? attachments
        : undefined;

      const cleanPrompt = typeof prompt === 'string' && prompt.trim()
        ? prompt.trim()
        : resolvedAttachments && resolvedAttachments.length > 0
        ? 'Analyze the attached file(s) clearly.'
        : '';

      if (!cleanPrompt) {
        return res.status(400).json({ error: 'prompt is required' });
      }

      const validLevel: ResponseLevel =
        responseLevel === 'mid' || responseLevel === 'high' ? responseLevel : 'sorted';

      const resolvedConvId = String(conversationId || 'session_default');
      if (isExactZipCommand(cleanPrompt)) {
        const zipResult = await runGeminiZipAgent({
          prompt: cleanPrompt,
          conversationId: resolvedConvId,
          projectId: typeof req.body?.projectId === 'string' ? req.body.projectId : undefined
        });
        return res.status(200).json(zipResult);
      }

      globalProviderRoutingAudit.assertNoGeminiProvider(
        resolveNonGeminiRequestedProvider(req.body, providerId),
        'POST /api/gre/generate',
        resolvedConvId
      );

      const isExplicitNonAskAiSession = /^(code_studio_|lang_)/i.test(resolvedConvId);
      const isExplicitAskAiSession = /^(conv_|ask_ai)/i.test(resolvedConvId);
      const askAiNativeOnly = isExplicitAskAiSession
        ? true
        : req.body?.askAiNativeOnly !== undefined
        ? Boolean(req.body.askAiNativeOnly)
        : !isExplicitNonAskAiSession;

      if (askAiNativeOnly) {
        const implIntent = detectImplementationRequest(cleanPrompt, resolvedConvId);
        if (implIntent.isImplementation) {
          const implRes = await runHIImplementationAgent({
            prompt: cleanPrompt,
            conversationId: resolvedConvId,
            preferredStack: implIntent.targetStack,
            isIncrementalUpdate: implIntent.isIncrementalUpdate
          });
          return res.status(200).json(implRes);
        }

        const askRes = await generateAskAIResponse({
          prompt: cleanPrompt,
          conversationId: resolvedConvId,
          history: Array.isArray(history) ? history : undefined,
          domainContext: Array.isArray(domainContext) ? domainContext : undefined,
          responseLevel: validLevel,
          attachments: resolvedAttachments
        });
        return res.status(200).json(askRes);
      }

      const result = await globalGRE.generateResponse(
        {
          conversationId: resolvedConvId,
          userPrompt: cleanPrompt,
          dialogueHistory: Array.isArray(history) ? history : undefined,
          domainContext: Array.isArray(domainContext) ? domainContext : undefined,
          mediaAttachments: resolvedAttachments,
          responseLevel: validLevel,
          askAiNativeOnly
        },
        providerId
      );

      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof GeminiZipAgentError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      if (err instanceof AskAIServiceError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category,
          details: err.details
        });
      }
      const statusCode =
        err instanceof IndependentLLMNotConfiguredError || err?.code === 'LLM_NOT_CONFIGURED' ? 503 : 502;
      return res.status(statusCode).json({
        error: err.message || 'Generative model request failed.',
        code: err?.code || 'GENERATION_FAILED'
      });
    }
  });

  router.post('/gre/stream', async (req: Request, res: Response) => {
    const {
      prompt,
      conversationId,
      providerId,
      domainContext,
      history,
      responseLevel,
      attachments,
      mediaAttachments
    } = req.body || {};

    const resolvedAttachments = Array.isArray(mediaAttachments)
      ? mediaAttachments
      : Array.isArray(attachments)
      ? attachments
      : undefined;

    const cleanPrompt = typeof prompt === 'string' && prompt.trim()
      ? prompt.trim()
      : resolvedAttachments && resolvedAttachments.length > 0
      ? 'Analyze the attached file(s) clearly.'
      : '';

    if (!cleanPrompt) {
      return res.status(400).json({ error: 'prompt is required' });
    }

    const sessionId = conversationId || 'session_default';
    const isZipCmd = isExactZipCommand(cleanPrompt);
    if (!isZipCmd) {
      try {
        globalProviderRoutingAudit.assertNoGeminiProvider(
          resolveNonGeminiRequestedProvider(req.body, providerId),
          'POST /api/gre/stream',
          sessionId
        );
      } catch (guardErr: any) {
        return res.status(guardErr?.statusCode || 403).json({
          error: guardErr?.message || 'Gemini is permanently excluded across all of HI.',
          code: guardErr?.code || 'GEMINI_PERMANENTLY_EXCLUDED'
        });
      }
    }

    const validLevel: ResponseLevel =
      responseLevel === 'mid' || responseLevel === 'high' ? responseLevel : 'sorted';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    let streamFinished = false;
    res.on('close', () => {
      if (!streamFinished && !res.writableEnded) {
        abortController.abort();
      }
    });

    const writeEvent = (event: string, payload: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      if (isZipCmd) {
        writeEvent('start', { conversationId: sessionId, provider: 'gemini_zip_agent_only' });
        const zipResult = await runGeminiZipAgent({
          prompt: cleanPrompt,
          conversationId: sessionId,
          projectId: typeof req.body?.projectId === 'string' ? req.body.projectId : undefined
        });
        writeEvent('delta', { text: zipResult.generatedText });
        streamFinished = true;
        writeEvent('done', { result: zipResult });
        res.end();
        return;
      }

      const isNonAskAiSession = /^(code_studio_|lang_)/i.test(sessionId);
      const isExplicitAskAi = /^(conv_|ask_ai)/i.test(sessionId);
      const askAiNativeOnly = isExplicitAskAi
        ? true
        : req.body?.askAiNativeOnly !== undefined
        ? Boolean(req.body.askAiNativeOnly)
        : !isNonAskAiSession;

      writeEvent('start', { conversationId: sessionId, askAiNativeOnly });

      let result;
      if (askAiNativeOnly) {
        const implIntent = detectImplementationRequest(cleanPrompt, sessionId);
        if (implIntent.isImplementation) {
          result = await runHIImplementationAgent({
            prompt: cleanPrompt,
            conversationId: sessionId,
            preferredStack: implIntent.targetStack,
            isIncrementalUpdate: implIntent.isIncrementalUpdate
          });
          writeEvent('delta', { text: result.generatedText });
        } else {
          result = await streamAskAIResponse(
            {
              prompt: cleanPrompt,
              conversationId: sessionId,
              history: Array.isArray(history) ? history : undefined,
              domainContext: Array.isArray(domainContext) ? domainContext : undefined,
              responseLevel: validLevel,
              attachments: resolvedAttachments,
              signal: abortController.signal
            },
            (chunk: string) => {
              writeEvent('delta', { text: chunk });
            }
          );
        }
      } else {
        result = await globalGRE.generateStream(
          {
            conversationId: sessionId,
            userPrompt: cleanPrompt,
            dialogueHistory: Array.isArray(history) ? history : undefined,
            domainContext: Array.isArray(domainContext) ? domainContext : undefined,
            mediaAttachments: resolvedAttachments,
            responseLevel: validLevel,
            askAiNativeOnly: false
          },
          (chunk: string) => {
            writeEvent('delta', { text: chunk });
          },
          providerId,
          abortController.signal
        );
      }

      streamFinished = true;
      writeEvent('done', { result });
      res.end();
    } catch (err: any) {
      streamFinished = true;
      if (!abortController.signal.aborted) {
        writeEvent('error', {
          error: err?.message || 'Streaming generation failed.',
          code: err?.code || 'STREAM_GENERATION_FAILED',
          category:
            err instanceof AskAIServiceError || err instanceof EngineDiagnosticError || err instanceof GeminiZipAgentError
              ? err.category
              : undefined
        });
      }
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Dedicated Gemini-Free Ask AI Endpoints (HI Independent Model + Local Vault Hybrid Pipeline)
  router.get('/ask-ai/status', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(getAskAIStatus());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to check Ask AI model status' });
    }
  });

  router.post('/ask-ai/generate', async (req: Request, res: Response) => {
    try {
      const { prompt, message, conversationId, history, domainContext, responseLevel, attachments, mediaAttachments, providerId } =
        req.body || {};
      const resolvedConv = typeof conversationId === 'string' ? conversationId : 'ask_ai_session';
      const cleanTextPrompt = String(prompt ?? message ?? '').trim();

      if (isExactZipCommand(cleanTextPrompt)) {
        const zipResult = await runGeminiZipAgent({
          prompt: cleanTextPrompt,
          conversationId: resolvedConv,
          projectId: typeof req.body?.projectId === 'string' ? req.body.projectId : undefined
        });
        return res.status(200).json(zipResult);
      }

      globalProviderRoutingAudit.assertNoGeminiProvider(
        resolveNonGeminiRequestedProvider(req.body, providerId),
        'POST /api/ask-ai/generate',
        resolvedConv
      );

      const implIntent = detectImplementationRequest(cleanTextPrompt, resolvedConv);
      if (implIntent.isImplementation) {
        const implRes = await runHIImplementationAgent({
          prompt: cleanTextPrompt,
          conversationId: resolvedConv,
          preferredStack: implIntent.targetStack,
          isIncrementalUpdate: implIntent.isIncrementalUpdate
        });
        return res.status(200).json(implRes);
      }

      const resolvedAttachments = Array.isArray(mediaAttachments)
        ? mediaAttachments
        : Array.isArray(attachments)
        ? attachments
        : undefined;
      const validLevel: ResponseLevel =
        responseLevel === 'mid' || responseLevel === 'high' ? responseLevel : 'sorted';

      const result = await generateAskAIResponse({
        prompt: cleanTextPrompt,
        conversationId: resolvedConv,
        history: Array.isArray(history) ? history : undefined,
        domainContext: Array.isArray(domainContext) ? domainContext : undefined,
        responseLevel: validLevel,
        attachments: resolvedAttachments
      });
      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof GeminiZipAgentError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      if (err instanceof AskAIServiceError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      return res.status(500).json({
        error: err?.message || 'Ask AI generation failed.',
        code: err?.code || 'ASK_AI_FAILED'
      });
    }
  });

  router.post('/ask-ai/stream', async (req: Request, res: Response) => {
    const { prompt, conversationId, history, domainContext, responseLevel, attachments, mediaAttachments } =
      req.body || {};
    const resolvedAttachments = Array.isArray(mediaAttachments)
      ? mediaAttachments
      : Array.isArray(attachments)
      ? attachments
      : undefined;
    const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';

    if (!cleanPrompt && (!resolvedAttachments || resolvedAttachments.length === 0)) {
      return res.status(400).json({ error: 'prompt is required', code: 'EMPTY_PROMPT' });
    }

    const sessionId = typeof conversationId === 'string' && conversationId.trim()
      ? conversationId.trim()
      : 'ask_ai_session';
    const isZipCmd = isExactZipCommand(cleanPrompt);

    if (!isZipCmd) {
      try {
        globalProviderRoutingAudit.assertNoGeminiProvider(
          resolveNonGeminiRequestedProvider(req.body, req.body?.providerId),
          'POST /api/ask-ai/stream',
          sessionId
        );
      } catch (guardErr: any) {
        return res.status(guardErr?.statusCode || 403).json({
          error: guardErr?.message || 'Gemini is permanently excluded across all of HI.',
          code: guardErr?.code || 'GEMINI_PERMANENTLY_EXCLUDED'
        });
      }
    }
    const validLevel: ResponseLevel =
      responseLevel === 'mid' || responseLevel === 'high' ? responseLevel : 'sorted';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    let streamFinished = false;
    res.on('close', () => {
      if (!streamFinished && !res.writableEnded) {
        abortController.abort();
      }
    });

    const writeEvent = (event: string, payload: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      if (isZipCmd) {
        writeEvent('start', { conversationId: sessionId, provider: 'gemini_zip_agent_only' });
        const zipResult = await runGeminiZipAgent({
          prompt: cleanPrompt,
          conversationId: sessionId,
          projectId: typeof req.body?.projectId === 'string' ? req.body.projectId : undefined
        });
        writeEvent('delta', { text: zipResult.generatedText });
        streamFinished = true;
        writeEvent('done', { result: zipResult });
        res.end();
        return;
      }

      const implIntent = detectImplementationRequest(cleanPrompt, sessionId);
      if (implIntent.isImplementation) {
        writeEvent('start', { conversationId: sessionId, provider: 'hi_implementation_agent' });
        const implRes = await runHIImplementationAgent({
          prompt: cleanPrompt,
          conversationId: sessionId,
          preferredStack: implIntent.targetStack,
          isIncrementalUpdate: implIntent.isIncrementalUpdate
        });
        writeEvent('delta', { text: implRes.generatedText });
        streamFinished = true;
        writeEvent('done', { result: implRes });
        res.end();
        return;
      }

      writeEvent('start', { conversationId: sessionId, provider: 'hi_native_llm' });
      const result = await streamAskAIResponse(
        {
          prompt: cleanPrompt,
          conversationId: sessionId,
          history: Array.isArray(history) ? history : undefined,
          domainContext: Array.isArray(domainContext) ? domainContext : undefined,
          responseLevel: validLevel,
          attachments: resolvedAttachments,
          signal: abortController.signal
        },
        (chunk: string) => {
          writeEvent('delta', { text: chunk });
        }
      );
      streamFinished = true;
      writeEvent('done', { result });
      res.end();
    } catch (streamErr: any) {
      if (!res.writableEnded) {
        writeEvent('error', {
          error: streamErr?.message || 'Streaming failed',
          code: streamErr?.code || 'STREAM_FAILED',
          category: streamErr instanceof GeminiZipAgentError ? streamErr.category : undefined
        });
        res.end();
      }
    }
  });

  router.post('/ask-ai/relevance-100', async (_req: Request, res: Response) => {
    try {
      const report = await runAskAIQueryRelevance100Suite();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Relevance-100 suite failed' });
    }
  });

  router.post('/gre/grounded-generate', async (req: Request, res: Response) => {
    try {
      const { query, mode, sessionId, providerId, offlineOnly, askAiNativeOnly } = req.body || {};
      if (!query) return res.status(400).json({ error: 'query is required' });

      const resolvedSessId = String(sessionId || 'session_default');
      globalProviderRoutingAudit.assertNoGeminiProvider(
        resolveNonGeminiRequestedProvider(req.body, providerId),
        'POST /api/gre/grounded-generate',
        resolvedSessId
      );
      const isAskAiContext =
        Boolean(askAiNativeOnly) || /^(conv_|ask_ai|session_default)/i.test(resolvedSessId);

      // Permanent Ask AI Gemini Isolation: /api/gre/grounded-generate must NEVER call Gemini for Ask AI sessions
      if (isAskAiContext) {
        const askRes = await generateAskAIResponse({
          prompt: String(query),
          conversationId: resolvedSessId,
          responseLevel: 'mid'
        });
        globalProviderRoutingAudit.recordTrace({
          route: 'POST /api/gre/grounded-generate [Ask AI Isolated]',
          sessionId: resolvedSessId,
          isAskAiContext: true,
          askAiNativeOnly: true,
          geminiPermitted: false,
          geminiInvoked: false,
          requestedProvider: String(providerId || 'auto'),
          actualProviderUsed: askRes.providerUsed,
          modelUsed: askRes.modelUsed,
          enginesExecuted: (askRes.toolsUsed || []).map((t) => t.tool),
          blockedGeminiAttempt: false,
          latencyMs: askRes.generationLatencyMs || 1
        });
        return res.status(200).json({
          id: askRes.id,
          originalQuery: query,
          resolvedQuery: query,
          searchMode: mode || 'web',
          groundedAnswer: askRes.generatedText,
          citations: [],
          evidenceBundle: {
            query,
            relevantDocuments: [],
            filteredOutNoiseCount: 0,
            atomicClaims: [],
            contradictions: [],
            insufficientEvidence: { isInsufficient: false },
            overallReliabilityScore: askRes.qualityScore?.overall || 90
          },
          providerUsed: askRes.providerUsed,
          modelUsed: askRes.modelUsed,
          pardaConfidence: askRes.qualityScore?.overall || 90,
          timings: [],
          totalLatencyMs: askRes.generationLatencyMs || 1
        });
      }

      const result = await globalSearchGroundedPipeline.executeGroundedGeneration(query, {
        mode,
        sessionId: resolvedSessId,
        preferredProviderId: providerId,
        offlineOnly: Boolean(offlineOnly)
      });

      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      const statusCode =
        err instanceof IndependentLLMNotConfiguredError || err?.code === 'LLM_NOT_CONFIGURED' ? 503 : 500;
      return res.status(statusCode).json({ error: err.message, code: err?.code });
    }
  });

  // ==========================================
  // 9. HI PARDA & FIVE HI INNOVATIONS Endpoints
  // ==========================================
  router.post('/parda/verify', (req: Request, res: Response) => {
    try {
      const { claim } = req.body || {};
      const result = globalParda.verifyClaim(claim || 'Shor algorithm achieves polynomial time prime factorization.');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/innovations/hypothesis', (req: Request, res: Response) => {
    try {
      const { problem } = req.body || {};
      const result = globalHypothesisForge.generateHypotheses(problem || 'What causes physical qubit environmental decoherence?');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/innovations/evolution', (req: Request, res: Response) => {
    try {
      const { concept } = req.body || {};
      const result = globalKnowledgeEvolution.traceEvolution(concept || 'quantum');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/innovations/crossdomain', (req: Request, res: Response) => {
    try {
      const { domainA, domainB } = req.body || {};
      const result = globalCrossDomainDiscovery.discoverBridge(domainA || 'Quantum Physics', domainB || 'Biology');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/innovations/selfaudit', (req: Request, res: Response) => {
    try {
      const { text } = req.body || {};
      const result = globalSelfAuditing.auditReasoning(text || 'This neural network configuration guarantees 100% infallible accuracy under all conditions.');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/innovations/invention', (req: Request, res: Response) => {
    try {
      const { challenge } = req.body || {};
      const result = globalComputationalInvention.inventSolution(challenge || 'Scalable low-loss microwave interconnect for cryogenic dilution refrigerators');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // 10. HI AI Development Ecosystem Endpoints
  // ==========================================
  router.post('/aidev/codegen', (req: Request, res: Response) => {
    try {
      const { framework, taskType } = req.body || {};
      const result = globalAIDevelopment.generateAICode(framework || 'pytorch', taskType || 'transformer');
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.post('/aidev/profile', (req: Request, res: Response) => {
    try {
      const { name, data, featureNames } = req.body || {};
      const dataMatrix = data || [
        [1.5, 2.3, 0.4, 1.2],
        [2.1, 3.1, 0.8, 1.9],
        [3.4, 4.2, 1.2, 2.5],
        [4.2, 5.0, 1.5, 3.1],
        [5.0, 5.8, 1.9, 3.8]
      ];
      const names = featureNames || ['Feature_A', 'Feature_B', 'Feature_C', 'Feature_D'];
      const result = globalAIDevelopment.profileDataset(name || 'Synthetic-Tabular-V1', dataMatrix, names);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // 11. HI LANGUAGES Dedicated API Endpoints
  //     (Strictly separated from HI GRE & Search)
  // ==========================================
  router.get('/languages/supported', (_req: Request, res: Response) => {
    return res.status(200).json({ languages: TRANSLATION_LANGUAGES });
  });

  router.post('/languages/translate', async (req: Request, res: Response) => {
    try {
      const { text, sourceLang, targetLang } = req.body || {};
      const result = await translateText({
        text: String(text || ''),
        sourceLang: sourceLang ? String(sourceLang) : 'auto',
        targetLang: String(targetLang || 'hi')
      });
      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof TranslationServiceError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({
        error: err?.message || 'Translation failed.',
        code: 'TRANSLATION_ERROR'
      });
    }
  });

  const handleLanguageWikiSearch = async (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || req.query.q || req.query.query || '').trim();
      const lang = String(req.body?.lang || req.query.lang || 'en').toLowerCase().trim();
      const limit = Math.min(20, Math.max(1, Number(req.body?.limit ?? req.query.limit ?? 8) || 8));
      const offset = Math.max(0, Number(req.body?.offset ?? req.query.offset ?? 0) || 0);

      if (!q) {
        return res.status(400).json({ error: 'query is required', code: 'MISSING_QUERY' });
      }

      let resolvedTitle: string | null = null;
      if (lang !== 'en' && offset === 0) {
        resolvedTitle = await globalSourceConnectors.resolveCrossLingualWikiTitle(q, lang);
        if (!resolvedTitle) {
          resolvedTitle = await translateSearchQueryForWiki(q, lang);
        }
      }

      const wikiRes = await globalSourceConnectors.searchWikipediaDetailed(q, {
        lang,
        limit,
        offset,
        translatedHint: resolvedTitle || undefined
      });

      const status = wikiRes.diagnostic.status === 'error' ? wikiRes.diagnostic.httpStatus || 502 : 200;
      return res.status(status).json({
        ...wikiRes,
        resolvedQuery: resolvedTitle || q,
        originalQuery: q
      });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Cross-lingual Wikipedia search failed.',
        code: 'LANGUAGE_SEARCH_ERROR'
      });
    }
  };
  router.get('/languages/search', handleLanguageWikiSearch);
  router.post('/languages/search', handleLanguageWikiSearch);

  router.post('/languages/evaluate', async (req: Request, res: Response) => {
    try {
      const { prompt, expectedAnswer, userText, targetLang, learnerLang } = req.body || {};
      const result = await evaluateLearnerWriting({
        prompt: String(prompt || ''),
        expectedAnswer: String(expectedAnswer || ''),
        userText: String(userText || ''),
        targetLang: String(targetLang || 'es'),
        learnerLang: String(learnerLang || 'en')
      });
      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof TranslationServiceError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({
        error: err?.message || 'Unable to evaluate answer.',
        code: 'LANGUAGE_EVAL_ERROR'
      });
    }
  });

  router.post('/languages/localize-unit', async (req: Request, res: Response) => {
    try {
      const { cacheKey, learnerLang, strings } = req.body || {};
      if (!strings || typeof strings !== 'object') {
        return res.status(400).json({ error: 'strings object is required', code: 'MISSING_STRINGS' });
      }
      const localized = await localizeLessonStrings({
        cacheKey: String(cacheKey || 'unit'),
        learnerLang: String(learnerLang || 'en'),
        strings: strings as Record<string, string>
      });
      return res.status(200).json({ strings: localized });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Unit localization failed.',
        code: 'LOCALIZE_UNIT_ERROR'
      });
    }
  });

  // ==========================================
  // 12. HI CODE Independent Workbench Endpoints
  // ==========================================
  router.get('/code/runtimes', (_req: Request, res: Response) => {
    try {
      return res.status(200).json({ runtimes: getCodeRuntimeCapabilities() });
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Unable to inspect code runtimes.',
        code: 'CODE_RUNTIMES_ERROR'
      });
    }
  });

  router.post('/code/execute', async (req: Request, res: Response) => {
    try {
      const { language, files, entryFile, stdin } = req.body || {};
      const result = await executeCodeInSandbox({
        language: String(language || 'python'),
        files: Array.isArray(files) ? files : [],
        entryFile: entryFile ? String(entryFile) : undefined,
        stdin: stdin ? String(stdin) : undefined
      });
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Sandbox execution failed.',
        code: 'CODE_EXEC_ERROR'
      });
    }
  });

  router.post('/code/assist', async (req: Request, res: Response) => {
    try {
      const { sessionId, prompt, taskMode, targetLanguage, activeFilePath, files, lastErrorOutput, history } =
        req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'prompt is required', code: 'MISSING_PROMPT' });
      }
      const cleanSessionId = String(sessionId || 'hi_code_default');
      const result = await runHICodeAssist({
        sessionId: cleanSessionId,
        prompt,
        taskMode,
        targetLanguage,
        activeFilePath,
        files: Array.isArray(files) ? files : [],
        lastErrorOutput: lastErrorOutput ? String(lastErrorOutput) : undefined,
        history: Array.isArray(history) ? history : undefined
      });

      const upsertFiles = (result.fileOperations || [])
        .filter((op) => op.action === 'upsert' && op.path && op.content)
        .map((op) => ({ path: op.path, content: op.content, language: op.language }));

      let repoRegistration: Record<string, any> | undefined;
      if (upsertFiles.length > 0) {
        const regRes = extractAndRegisterProject({
          projectName: `HI Code — ${prompt.trim().slice(0, 40)}`,
          description: `Generated via HI Code Workspace: ${prompt.trim().slice(0, 120)}`,
          conversationId: cleanSessionId,
          sourceOrigin: 'hi_code',
          structuredFiles: upsertFiles,
          explicitProjectIntent: true,
          summary: `HI Code (${taskMode || 'generate'}) updated ${upsertFiles.length} file(s)`
        });
        if (regRes.registered && regRes.upsertResult) {
          repoRegistration = {
            projectId: regRes.upsertResult.project.projectId,
            version: regRes.upsertResult.version,
            fileCount: regRes.upsertResult.project.fileCount,
            addedPaths: regRes.upsertResult.addedPaths,
            updatedPaths: regRes.upsertResult.updatedPaths
          };
        }
      }

      return res.status(200).json({
        ...result,
        repoRegistration
      });
    } catch (err: any) {
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      return res.status(500).json({
        error: err?.message || 'HI Code assistant request failed.',
        code: err?.code || 'CODE_ASSIST_ERROR'
      });
    }
  });

  // ==========================================
  // 13. HI 699-QUESTION 20-DOMAIN INTELLIGENCE BENCHMARK Endpoints
  // ==========================================
  router.get('/benchmark/catalog', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(getBenchmarkCatalog());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to load benchmark catalog' });
    }
  });

  router.get('/benchmark/runs', (_req: Request, res: Response) => {
    try {
      return res.status(200).json({ runs: listBenchmarkRuns() });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to list benchmark runs' });
    }
  });

  router.post('/benchmark/runs', (req: Request, res: Response) => {
    try {
      const { mode, batchSize, label, focusDomains, unseenCount } = req.body || {};
      const run = createBenchmarkRun({
        mode: mode === 'unseen_retest' ? 'unseen_retest' : 'full_699',
        batchSize: batchSize !== undefined ? Number(batchSize) : 25,
        label: typeof label === 'string' ? label : undefined,
        focusDomains: Array.isArray(focusDomains) ? focusDomains : undefined,
        unseenCount: unseenCount !== undefined ? Number(unseenCount) : undefined
      });
      return res.status(201).json({ run });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to create benchmark run' });
    }
  });

  router.get('/benchmark/runs/:id', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      const run = getBenchmarkRun(id);
      if (!run) {
        return res.status(404).json({ error: 'Benchmark run not found', code: 'BENCHMARK_RUN_NOT_FOUND' });
      }
      return res.status(200).json({ run });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to read benchmark run' });
    }
  });

  router.post('/benchmark/runs/:id/next-batch', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      const overrideBatchSize = req.body?.batchSize !== undefined ? Number(req.body.batchSize) : undefined;
      const outcome = await runBenchmarkNextBatch(id, overrideBatchSize);
      return res.status(200).json(outcome);
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Benchmark batch execution failed',
        code: 'BENCHMARK_BATCH_ERROR'
      });
    }
  });

  router.delete('/benchmark/runs/:id', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      const ok = deleteBenchmarkRun(id);
      if (!ok) {
        return res.status(404).json({ error: 'Benchmark run not found', code: 'BENCHMARK_RUN_NOT_FOUND' });
      }
      return res.status(200).json({ success: true, id });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to delete benchmark run' });
    }
  });

  // ==========================================
  // 14. HI DISCOVERY — Multi-Source Visual Exploration & Vision AI
  // ==========================================
  router.get('/discovery/status', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(getDiscoveryProvidersStatus());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to inspect discovery status' });
    }
  });

  const handleDiscoverySearch = async (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || req.query.q || req.query.query || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Search query is required', code: 'MISSING_QUERY' });
      }
      const source = String(req.body?.source || req.query.source || 'all');
      const orientation = String(req.body?.orientation || req.query.orientation || 'all') as
        | 'all'
        | 'landscape'
        | 'portrait'
        | 'square';
      const license = String(req.body?.license || req.query.license || 'all') as 'all' | 'public_domain' | 'cc';
      const limit = Math.min(48, Math.max(6, Number(req.body?.limit ?? req.query.limit ?? 32) || 32));

      const data = await searchDiscoveryImages(q, { source, orientation, license, limit });
      return res.status(200).json(data);
    } catch (err: any) {
      return res.status(500).json({
        error: err?.message || 'Discovery image search failed',
        code: 'DISCOVERY_SEARCH_ERROR'
      });
    }
  };
  router.get('/discovery/search', handleDiscoverySearch);
  router.post('/discovery/search', handleDiscoverySearch);

  router.post('/discovery/vision/analyze', async (req: Request, res: Response) => {
    try {
      const { imageUrl, imageDataUrl, title, question } = req.body || {};
      const result = await analyzeImageWithVision({
        imageUrl: typeof imageUrl === 'string' ? imageUrl : undefined,
        imageDataUrl: typeof imageDataUrl === 'string' ? imageDataUrl : undefined,
        title: typeof title === 'string' ? title : undefined,
        question: typeof question === 'string' ? question : undefined
      });
      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      return res.status(500).json({
        error: err?.message || 'Visual analysis failed',
        code: err?.code || 'VISION_ANALYZE_ERROR'
      });
    }
  });

  router.post('/discovery/vision/compare', async (req: Request, res: Response) => {
    try {
      const { imageA, imageB } = req.body || {};
      if (!imageA || !imageB) {
        return res.status(400).json({ error: 'Both imageA and imageB are required', code: 'MISSING_IMAGES' });
      }
      const result = await compareImagesWithVision({ imageA, imageB });
      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      return res.status(500).json({
        error: err?.message || 'Visual comparison failed',
        code: err?.code || 'VISION_COMPARE_ERROR'
      });
    }
  });

  // ==========================================
  // 15. HI VISUAL IMAGINATION — Text-to-Image, Image-Editing, Vision Core & Native MicroDiff
  // ==========================================
  router.get('/visual/providers', (_req: Request, res: Response) => {
    try {
      return res.status(200).json({
        ...getVisualProvidersStatus(),
        nativeModel: globalHINativeMicroDiff.getReport()
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to inspect visual providers' });
    }
  });

  router.post('/visual/plan', async (req: Request, res: Response) => {
    try {
      const { prompt, styleMode, styleTreatment, useLlmEnhancer } = req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'prompt is required', code: 'MISSING_PROMPT' });
      }
      const plan = await planVisualSceneWithVisionCore(
        prompt,
        styleMode || 'photorealistic',
        useLlmEnhancer !== false,
        styleTreatment || 'none'
      );
      return res.status(200).json(plan);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Scene planning failed' });
    }
  });

  router.post('/visual/generate', async (req: Request, res: Response) => {
    try {
      const result = await generateVisualAsset(req.body || {});
      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      return res.status(500).json({
        error: err?.message || 'Visual generation failed.',
        code: err?.code || 'VISUAL_GENERATE_ERROR'
      });
    }
  });

  router.post('/visual/edit', async (req: Request, res: Response) => {
    try {
      const result = await editVisualAsset(req.body || {});
      return res.status(200).json(result);
    } catch (err: any) {
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      return res.status(500).json({
        error: err?.message || 'Visual editing failed.',
        code: err?.code || 'VISUAL_EDIT_ERROR'
      });
    }
  });

  router.post('/visual/evaluate', async (req: Request, res: Response) => {
    try {
      const critique = await evaluateGeneratedImageWithVision(req.body || {});
      return res.status(200).json(critique);
    } catch (err: any) {
      if (err instanceof EngineDiagnosticError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          category: err.category
        });
      }
      return res.status(500).json({
        error: err?.message || 'Visual evaluation failed.',
        code: err?.code || 'VISUAL_EVAL_ERROR'
      });
    }
  });

  router.get('/visual/dataset', (req: Request, res: Response) => {
    try {
      const category = (req.query.category as any) || 'all';
      const limit = Number(req.query.limit || 24);
      const offset = Number(req.query.offset || 0);
      return res.status(200).json(queryVisualEvaluationDataset({ category, limit, offset }));
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to load evaluation dataset' });
    }
  });

  router.get('/visual/regression/last', (_req: Request, res: Response) => {
    return res.status(200).json({ report: getLastLiveRegressionReport() });
  });

  router.post('/visual/evaluate-batch', async (req: Request, res: Response) => {
    try {
      const { mode, sampleCount, category, provider, offset, autoOptimizeFailures, includePreviews } = req.body || {};
      if (mode === 'conditioning_560') {
        return res.status(200).json(runFull560ConditioningRegression());
      }
      const report = await runLiveVisualRegressionBatch({
        sampleCount: Number(sampleCount || 8),
        category: category || 'all',
        provider: provider || 'hi_image_factory_auto',
        offset: Number(offset || 0),
        autoOptimizeFailures: autoOptimizeFailures !== false,
        includePreviews: Boolean(includePreviews)
      });
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Regression batch failed' });
    }
  });

  router.get('/visual/native/status', (_req: Request, res: Response) => {
    return res.status(200).json(globalHINativeMicroDiff.getReport());
  });

  router.post('/visual/native/train', (req: Request, res: Response) => {
    try {
      const epochs = Math.min(40, Math.max(1, Number(req.body?.epochs || 12)));
      const learningRate = Math.min(0.02, Math.max(0.0001, Number(req.body?.learningRate || 0.0028)));
      const report = globalHINativeMicroDiff.train(epochs, learningRate);
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Native model training failed' });
    }
  });

  router.get('/visual/registry', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(getVisualModelRegistry());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to load visual model registry' });
    }
  });

  router.get('/visual/governance-audit', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(runVisualDatasetGovernanceAudit());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to audit visual datasets' });
    }
  });

  router.post('/visual/diversity-10', async (_req: Request, res: Response) => {
    try {
      const report = await runVisualDiversity10Benchmark();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || '10-prompt visual diversity benchmark failed' });
    }
  });

  // ==========================================
  // 16. HI NATIVE TRANSFORMER LLM — Tokenizer, 4-Stage CPU Trainer, 12-Area Eval & Direct Inference
  // ==========================================
  router.get('/hi-model/status', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalHINativeTrainer.getStatusReport());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to load HI native model status' });
    }
  });

  router.get('/hi-model/datasets', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalHINativeTrainer.getStatusReport().datasetsSummary);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to load curated datasets' });
    }
  });

  router.get('/hi-model/dataset-1000', (_req: Request, res: Response) => {
    try {
      const bundle = globalHINativeTrainer.get1000Dataset();
      return res.status(200).json({
        qualityAudit: bundle.qualityAudit,
        categoryReport: bundle.categoryReport,
        sampleTrain: bundle.train800.slice(0, 5),
        sampleVal: bundle.val100.slice(0, 5),
        sampleTest: bundle.test100.slice(0, 5)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to verify HI-1000 dataset' });
    }
  });

  router.post('/hi-model/prepare-corpus', (_req: Request, res: Response) => {
    try {
      const report = globalHINativeTrainer.prepareCorpus();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Corpus preparation failed' });
    }
  });

  router.get('/hi-model/prepare-corpus', (_req: Request, res: Response) => {
    try {
      const report = globalHINativeTrainer.prepareCorpus();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Corpus preparation failed' });
    }
  });

  router.post('/hi-model/tokenizer/train', (req: Request, res: Response) => {
    try {
      const vocabSize = Number(req.body?.vocabSize || 1536);
      const result = globalHINativeTrainer.trainCustomTokenizer(vocabSize);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Tokenizer training failed' });
    }
  });

  router.post('/hi-model/train', async (req: Request, res: Response) => {
    try {
      const { stage, presetId, stepsPerStage, learningRate, resetWeights, async: runAsync } = req.body || {};
      const opts = {
        stage: stage || 'all',
        presetId: presetId || 'micro',
        stepsPerStage: stepsPerStage ? Number(stepsPerStage) : undefined,
        learningRate: learningRate ? Number(learningRate) : undefined,
        resetWeights: Boolean(resetWeights)
      };

      if (runAsync) {
        const statusBefore = globalHINativeTrainer.getStatusReport();
        if (statusBefore.progress.status === 'training') {
          return res.status(409).json({ error: 'Training job is already running.' });
        }
        void globalHINativeTrainer.runTrainingPipeline(opts).catch((err) => {
          console.error('[HI Native Async Training Error]', err);
        });
        return res.status(202).json({
          started: true,
          status: globalHINativeTrainer.getStatusReport()
        });
      }

      const report = await globalHINativeTrainer.runTrainingPipeline(opts);
      return res.status(200).json(report);
    } catch (err: any) {
      const msg = err?.message || 'Native LLM training failed';
      const code = msg.includes('already running') ? 409 : 500;
      return res.status(code).json({ error: msg });
    }
  });

  router.post('/hi-model/evaluate', async (_req: Request, res: Response) => {
    try {
      const report = await globalHINativeTrainer.evaluateAllTwelveAreas();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Evaluation failed' });
    }
  });

  router.post('/hi-model/evaluate-100', async (_req: Request, res: Response) => {
    try {
      const report = await globalHINativeTrainer.evaluateOnTest100();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || '100-question held-out evaluation failed' });
    }
  });

  router.post('/hi-model/infer', (req: Request, res: Response) => {
    try {
      const { prompt, history, maxTokens, temperature, seed } = req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'prompt is required' });
      }
      const result = globalHINativeTrainer.inferNative({
        prompt: prompt.trim(),
        history: Array.isArray(history) ? history : undefined,
        maxTokens: maxTokens ? Number(maxTokens) : undefined,
        temperature: temperature !== undefined ? Number(temperature) : undefined,
        seed: seed !== undefined ? Number(seed) : undefined
      });
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(409).json({ error: err?.message || 'Native inference unavailable' });
    }
  });

  router.post('/hi-model/checkpoint', (req: Request, res: Response) => {
    try {
      const checkpointId = String(req.body?.checkpointId || '').trim();
      if (!checkpointId) {
        return res.status(400).json({ error: 'checkpointId is required' });
      }
      const loaded = globalHINativeTrainer.setActiveCheckpoint(checkpointId);
      return res.status(200).json(loaded);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to switch checkpoint' });
    }
  });

  // ==========================================
  // 17. HI UNIVERSAL KNOWLEDGE VAULT — Discovery, Acquisition, Graph, Verification & Path B Pretraining
  // ==========================================
  router.get('/vault/status', (_req: Request, res: Response) => {
    try {
      initializeVaultResourceCatalogue();
      const manifest = globalVaultStorage.getManifest();
      const graph = globalVaultStorage.loadKnowledgeGraph();
      const hasPyTorch = false; // Host lacks torch/GPU; pure-TS HINativeTransformerLM is active
      return res.status(200).json({
        manifest: {
          ...manifest,
          documents: Object.values(manifest.documents)
        },
        resources: Object.values(manifest.resources),
        queueJob: globalVaultAcquisition.getJobState(),
        queuePreview: globalVaultAcquisition.getQueuePreview(30),
        knowledgeGraphSummary: graph
          ? {
              updatedAt: graph.updatedAt,
              totalConcepts: Object.keys(graph.concepts).length,
              totalEdges: graph.edges.length,
              crossSourceConceptCount: graph.crossSourceConceptCount
            }
          : { updatedAt: null, totalConcepts: 0, totalEdges: 0, crossSourceConceptCount: 0 },
        lastVaultPretraining: globalHINativeTrainer.getStatusReport().lastVaultPretraining,
        localSearchStats: globalVaultStorage.getLocalSearchStats(),
        runtimeCapabilities: {
          ocrAvailable: manifest.ocrAvailable,
          ocrNote: manifest.ocrNote,
          pytorchAvailable: hasPyTorch,
          neuralEngineLabel: 'HI Native Pure-TypeScript Decoder-Only Transformer (CPU)'
        }
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to inspect Knowledge Vault status' });
    }
  });

  router.post('/vault/discover', async (req: Request, res: Response) => {
    try {
      const { sourceIds, topicQuery, allSubjects } = req.body || {};
      const out = await discoverResourcesLive({
        sourceIds: Array.isArray(sourceIds) ? sourceIds : undefined,
        topicQuery: typeof topicQuery === 'string' ? topicQuery : undefined,
        allSubjects: allSubjects !== undefined ? Boolean(allSubjects) : true
      });
      const report = globalVaultAcquisition.writeAcquisitionAuditReport();
      const totalCatalogItems = out.resources.reduce((acc, r) => acc + (r.discoveredItemsCount || 0), 0);
      return res.status(200).json({
        ...out,
        discoveredSources: out.resources.length,
        totalCatalogItems,
        reportSummary: report
      });
    } catch (err: any) {
      if (err instanceof OfflineModeBlockedError || err?.code === 'OFFLINE_MODE_NETWORK_BLOCKED') {
        return res.status(423).json({
          error: err.message,
          code: 'OFFLINE_MODE_NETWORK_BLOCKED',
          mode: globalOfflineMode.getMode()
        });
      }
      return res.status(500).json({ error: err?.message || 'Resource discovery failed' });
    }
  });

  router.post('/vault/acquire', async (req: Request, res: Response) => {
    try {
      const { sourceIds, topicQuery, maxDocs, concurrency, async: runAsync, includeRestrictedCatalogCheck, allSubjects } =
        req.body || {};
      const opts = {
        sourceIds: Array.isArray(sourceIds) ? sourceIds : undefined,
        topicQuery: typeof topicQuery === 'string' ? topicQuery : undefined,
        maxDocs: maxDocs !== undefined ? Number(maxDocs) : undefined,
        concurrency: concurrency !== undefined ? Number(concurrency) : undefined,
        includeRestrictedCatalogCheck: Boolean(includeRestrictedCatalogCheck),
        allSubjects: allSubjects !== undefined ? Boolean(allSubjects) : true
      };
      if (runAsync) {
        globalOfflineMode.assertOnlineAllowed('vault_start_acquisition');
        void globalVaultAcquisition
          .startAcquisition(opts)
          .catch((err) => console.error('[Vault Async Acquire Error]', err));
        return res.status(202).json({
          started: true,
          queueJob: globalVaultAcquisition.getJobState()
        });
      }
      const job = await globalVaultAcquisition.startAcquisition(opts);
      return res.status(200).json({
        queueJob: job,
        storageStats: globalVaultStorage.getManifest().storageStats
      });
    } catch (err: any) {
      if (err instanceof OfflineModeBlockedError || err?.code === 'OFFLINE_MODE_NETWORK_BLOCKED') {
        return res.status(423).json({
          error: err.message,
          code: 'OFFLINE_MODE_NETWORK_BLOCKED',
          mode: globalOfflineMode.getMode()
        });
      }
      return res.status(500).json({ error: err?.message || 'Vault acquisition failed' });
    }
  });

  router.get('/vault/report', (_req: Request, res: Response) => {
    try {
      const report = globalVaultAcquisition.writeAcquisitionAuditReport();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to generate acquisition report' });
    }
  });

  router.post('/vault/acquire/stop', (_req: Request, res: Response) => {
    globalVaultAcquisition.stopAcquisition();
    return res.status(200).json({ stopped: true, queueJob: globalVaultAcquisition.getJobState() });
  });

  router.get('/vault/documents', (req: Request, res: Response) => {
    try {
      const category = (req.query.category as string) || 'all';
      const sourceId = (req.query.sourceId as string) || undefined;
      const docs = Object.values(globalVaultStorage.getManifest().documents).filter((d) => {
        if (category !== 'all' && d.category !== category) return false;
        if (sourceId && d.sourceId !== sourceId) return false;
        return true;
      });
      return res.status(200).json({
        total: docs.length,
        documents: docs
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to list vault documents' });
    }
  });

  router.get('/vault/documents/:docId', (req: Request, res: Response) => {
    try {
      const docId = String(req.params.docId || '');
      const doc = globalVaultStorage.readDocumentById(docId);
      if (!doc) {
        return res.status(404).json({ error: 'Extracted document not found', code: 'VAULT_DOC_NOT_FOUND' });
      }
      return res.status(200).json({ document: doc });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to read extracted document' });
    }
  });

  router.post('/vault/graph/build', (_req: Request, res: Response) => {
    try {
      const graph = globalVaultKnowledgeGraph.buildVaultKnowledgeGraph();
      globalVaultAcquisition.writeAcquisitionAuditReport();
      return res.status(200).json({
        updatedAt: graph.updatedAt,
        totalConcepts: Object.keys(graph.concepts).length,
        totalEdges: graph.edges.length,
        crossSourceConceptCount: graph.crossSourceConceptCount,
        topConcepts: Object.values(graph.concepts)
          .sort((a, b) => b.sourceDocIds.length - a.sourceDocIds.length || b.mentionCount - a.mentionCount)
          .slice(0, 30),
        sampleEdges: graph.edges.slice(0, 30)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Knowledge Graph extraction failed' });
    }
  });

  router.get('/vault/graph', (_req: Request, res: Response) => {
    try {
      const graph = globalVaultKnowledgeGraph.getGraph();
      return res.status(200).json({
        updatedAt: graph.updatedAt,
        totalConcepts: Object.keys(graph.concepts).length,
        totalEdges: graph.edges.length,
        crossSourceConceptCount: graph.crossSourceConceptCount,
        concepts: Object.values(graph.concepts)
          .sort((a, b) => b.sourceDocIds.length - a.sourceDocIds.length || b.mentionCount - a.mentionCount)
          .slice(0, 60),
        edges: graph.edges.slice(0, 80)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to load Vault Knowledge Graph' });
    }
  });

  router.post('/vault/query', (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'query is required', code: 'MISSING_QUERY' });
      }
      const result = globalVaultKnowledgeGraph.queryKnowledgeVaultPathA(q);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Vault Path A query failed' });
    }
  });

  router.post('/vault/local-search', (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || '').trim();
      const subjectDir = typeof req.body?.subjectDir === 'string' ? req.body.subjectDir : undefined;
      const topK = req.body?.topK !== undefined ? Number(req.body.topK) : 10;
      if (!q) {
        return res.status(400).json({ error: 'query is required', code: 'MISSING_QUERY' });
      }
      const out = globalVaultStorage.searchLocalIndex(q, { topK, subjectDir });
      return res.status(200).json({
        query: q,
        offlineReady: true,
        ...out,
        incompleteNotice:
          out.hits.length === 0
            ? `No locally stored documents in HI/KNOWLEDGE_VAULT match "${q}". Missing terms: ${out.missingTerms.join(', ') || q}.`
            : out.missingTerms.length > 0
            ? `Partial local match: terms not yet present in local vault: ${out.missingTerms.join(', ')}.`
            : null
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Local vault search failed' });
    }
  });

  router.get('/vault/coverage', (_req: Request, res: Response) => {
    try {
      const coverage = globalVaultAcquisition.buildAndSaveCoverageRegistry();
      return res.status(200).json(coverage);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to inspect Knowledge Vault coverage registry' });
    }
  });

  router.post('/vault/train', async (req: Request, res: Response) => {
    try {
      const { steps, learningRate, maxDocs, resumeCheckpointId, resetToRandomBaseline } = req.body || {};
      const report = await globalHINativeTrainer.runVaultPretraining({
        steps: steps !== undefined ? Number(steps) : undefined,
        learningRate: learningRate !== undefined ? Number(learningRate) : undefined,
        maxDocs: maxDocs !== undefined ? Number(maxDocs) : undefined,
        resumeCheckpointId: typeof resumeCheckpointId === 'string' ? resumeCheckpointId : undefined,
        resetToRandomBaseline: Boolean(resetToRandomBaseline)
      });
      globalVaultAcquisition.writeAcquisitionAuditReport({ lastVaultPretraining: report });
      return res.status(200).json(report);
    } catch (err: any) {
      const msg = err?.message || 'Vault neural pretraining failed';
      return res.status(msg.includes('already running') ? 409 : 400).json({ error: msg });
    }
  });

  // ==========================================
  // 18. HI UNIVERSAL NEURAL ECOSYSTEM — 20 Specialists, Offline Mode, 4 Deep Engines, Router & Verification
  // ==========================================
  router.get('/ecosystem/status', (_req: Request, res: Response) => {
    try {
      initializeVaultResourceCatalogue();
      const vaultStats = globalVaultStorage.getLocalSearchStats();
      const manifest = globalVaultStorage.getManifest();
      return res.status(200).json({
        offlineState: globalOfflineMode.getState(),
        neuralCore: globalHINeuralCore.getDiagnostics(),
        specialistsCount: HI_SPECIALIST_SYSTEMS.length,
        specialistsSummary: HI_SPECIALIST_SYSTEMS.map((s) => ({
          id: s.id,
          codeName: s.codeName,
          title: s.title,
          offlineReady: s.offlineReady,
          vaultSubjectDirs: s.vaultSubjectDirs,
          reasoningToolName: s.reasoningToolName
        })),
        vaultSummary: {
          totalDocuments: Object.keys(manifest.documents || {}).length,
          totalIndexedChunks: vaultStats.totalChunks || 0,
          totalMB: manifest.storageStats.totalMB
        },
        mathEnginesCount: 14,
        scienceEpistemicTiers: 8,
        computationalDisclosure: globalHINeuralCore.computationalDisclosure
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to inspect HI Ecosystem status' });
    }
  });

  router.post('/ecosystem/offline-mode', (req: Request, res: Response) => {
    try {
      const mode = String(req.body?.mode || '').trim() as HIOperationMode;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;
      if (mode !== 'ONLINE_ACQUISITION' && mode !== 'OFFLINE_INTELLIGENCE') {
        return res.status(400).json({
          error: 'mode must be ONLINE_ACQUISITION or OFFLINE_INTELLIGENCE',
          code: 'INVALID_OPERATION_MODE'
        });
      }
      const state = globalOfflineMode.setMode(mode, reason || 'Updated via HI Ecosystem Control API');
      return res.status(200).json(state);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to update operation mode' });
    }
  });

  router.post('/ecosystem/route', async (req: Request, res: Response) => {
    try {
      const { query: rawQ, sessionId, maxSpecialists } = req.body || {};
      const q = String(rawQ || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'query is required', code: 'MISSING_QUERY' });
      }
      const result = await globalHIUniversalRouter.routeQuery({
        query: q,
        sessionId: typeof sessionId === 'string' ? sessionId : 'ecosystem_api',
        maxSpecialists: maxSpecialists !== undefined ? Number(maxSpecialists) : 4
      });
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Universal routing failed' });
    }
  });

  router.get('/ecosystem/specialists', (_req: Request, res: Response) => {
    return res.status(200).json({
      total: HI_SPECIALIST_SYSTEMS.length,
      specialists: HI_SPECIALIST_SYSTEMS.map((s) => ({
        id: s.id,
        codeName: s.codeName,
        title: s.title,
        description: s.description,
        vaultSubjectDirs: s.vaultSubjectDirs,
        reasoningToolName: s.reasoningToolName,
        verificationRules: s.verificationRules,
        collaboratesWellWith: s.collaboratesWellWith,
        offlineReady: s.offlineReady,
        coreCollectionCount: s.coreCollection.length
      }))
    });
  });

  router.post('/ecosystem/specialists/:id/query', (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '').toUpperCase() as SpecialistId;
      const q = String(req.body?.query || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'query is required', code: 'MISSING_QUERY' });
      }
      const localVault = globalVaultStorage.searchLocalIndex(q, { topK: 6 });
      const hits = localVault.hits.map((h) => ({
        title: h.title,
        excerpt: h.excerpt,
        sourceName: h.sourceName,
        subjectDir: h.subjectDir
      }));
      const out = querySingleSpecialist(id, q, hits);
      return res.status(200).json(out);
    } catch (err: any) {
      const status = String(err?.message || '').includes('Unknown specialist') ? 404 : 400;
      return res.status(status).json({ error: err?.message || 'Specialist query failed' });
    }
  });

  router.post('/ecosystem/math/solve', (req: Request, res: Response) => {
    try {
      const { prompt, tool, args } = req.body || {};
      if (tool) {
        const p = args || {};
        switch (tool) {
          case 'arithmetic':
            return res.status(200).json(hiMathEngine.computeArithmetic(String(p.expression || '2^10')));
          case 'quadratic':
            return res.status(200).json(hiMathEngine.solveQuadratic(Number(p.a ?? 1), Number(p.b ?? -5), Number(p.c ?? 6)));
          case 'linear_system':
            return res.status(200).json(hiMathEngine.solveLinearSystemGaussian(p.A || [[2, 1], [1, -1]], p.b || [5, 1]));
          case 'triangle':
            return res.status(200).json(hiMathEngine.computeGeometryTriangleSSS(Number(p.a ?? 3), Number(p.b ?? 4), Number(p.c ?? 5)));
          case 'derivative':
            return res.status(200).json(hiMathEngine.differentiatePolynomialOrElementary(String(p.expr || 'x^3 + 2*x'), String(p.variable || 'x')));
          case 'integral':
            return res.status(200).json(hiMathEngine.integrateNumericalSimpson(String(p.expr || 'x^2'), Number(p.a ?? 0), Number(p.b ?? 3), Number(p.intervals ?? 500)));
          case 'binomial':
            return res.status(200).json(hiMathEngine.binomialProbability(Number(p.n ?? 10), Number(p.k ?? 5), Number(p.p ?? 0.5)));
          case 'bayes':
            return res.status(200).json(hiMathEngine.bayesTheorem(Number(p.priorA ?? 0.01), Number(p.likelihoodBGivenA ?? 0.99), p.marginalB, p.likelihoodBGivenNotA ?? 0.05));
          case 'statistics':
            return res.status(200).json(hiMathEngine.computeDescriptiveStatistics(p.xs || [1, 2, 3, 4], p.ys));
          case 'number_theory':
            return res.status(200).json(hiMathEngine.analyzeNumberTheory(p.n ?? 360));
          case 'matrix':
            return res.status(200).json(hiMathEngine.computeMatrixProperties(p.A || [[4, 7], [2, 6]]));
          case 'dijkstra':
            return res.status(200).json(hiMathEngine.dijkstraShortestPath(p.edges || [], String(p.start || 'A'), String(p.target || 'C')));
          case 'root':
            return res.status(200).json(hiMathEngine.newtonBisectionRoot(String(p.expr || 'x^2 - 2'), Number(p.low ?? 1), Number(p.high ?? 2)));
          case 'proof':
            return res.status(200).json(hiMathEngine.verifyArithmeticSeriesIdentityOrConjecture(p.kind || 'sum_first_n', Number(p.param ?? 100)));
          case 'optimize':
            return res.status(200).json(hiMathEngine.optimizeGoldenSection1D(String(p.expr || '(x-3)^2 + 4'), Number(p.low ?? 0), Number(p.high ?? 10), p.goal || 'minimize'));
          default:
            return res.status(400).json({ error: `Unsupported math tool: ${tool}` });
        }
      }
      const q = String(prompt || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'Either prompt or tool+args is required' });
      }
      const dispatched = hiMathEngine.dispatchMathQuery(q);
      if (!dispatched) {
        return res.status(422).json({ error: `Could not parse math expression or equation from prompt: "${q}"` });
      }
      return res.status(200).json(dispatched);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Math calculation failed' });
    }
  });

  router.post('/ecosystem/science/analyze', (req: Request, res: Response) => {
    try {
      const { mode, topic, text, formula, inputs, seriesA, seriesB, peerReviewed, citations } = req.body || {};
      if (mode === 'formula' && formula) {
        return res.status(200).json(hiScienceEngine.computePhysicalFormula(formula, inputs || {}));
      }
      if (mode === 'compare' && Array.isArray(seriesA) && Array.isArray(seriesB)) {
        return res.status(200).json(hiScienceEngine.compareResearchDatasets(seriesA, seriesB, topic || 'Dataset Comparison'));
      }
      const cleanText = String(text || topic || '').trim();
      if (!cleanText) {
        return res.status(400).json({ error: 'text or topic is required' });
      }
      return res.status(200).json(
        hiScienceEngine.analyzeScientificText(String(topic || 'Scientific Inquiry'), cleanText, {
          peerReviewed: typeof peerReviewed === 'boolean' ? peerReviewed : undefined,
          citations: typeof citations === 'number' ? citations : undefined
        })
      );
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Scientific analysis failed' });
    }
  });

  router.post('/ecosystem/human/simulate', (req: Request, res: Response) => {
    try {
      const { scenarioType, agentLabel, realPersonTarget, params } = req.body || {};
      const out = hiHumanModelEngine.runHumanModelSimulation({
        scenarioType: scenarioType || 'memory_retention',
        agentLabel,
        realPersonTarget: Boolean(realPersonTarget),
        params: params || {}
      });
      return res.status(200).json(out);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Human simulation failed' });
    }
  });

  router.post('/ecosystem/civic/analyze', (req: Request, res: Response) => {
    try {
      const { mode, prompt, jurisdiction, asOfDate, parties, totalSeats, method, revenue, expenditures } = req.body || {};
      if (mode === 'electoral') {
        return res.status(200).json(
          hiCivicEngine.computeElectoralSeats(
            Array.isArray(parties)
              ? parties
              : [
                  { party: 'Party A', votes: 100000 },
                  { party: 'Party B', votes: 80000 },
                  { party: 'Party C', votes: 30000 }
                ],
            Number(totalSeats || 10),
            method || 'dhondt'
          )
        );
      }
      if (mode === 'budget') {
        return res.status(200).json(
          hiCivicEngine.analyzePublicBudget(
            Number(revenue ?? 1000),
            Array.isArray(expenditures)
              ? expenditures
              : [
                  { sector: 'Education', amount: 300 },
                  { sector: 'Healthcare', amount: 400 },
                  { sector: 'Infrastructure', amount: 250 }
                ]
          )
        );
      }
      const q = String(prompt || '').trim();
      if (!q) {
        return res.status(400).json({ error: 'prompt is required for civic analysis' });
      }
      return res.status(200).json(hiCivicEngine.analyzeCivicQuestion(q, jurisdiction, asOfDate));
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Civic analysis failed' });
    }
  });

  router.post('/ecosystem/test-all', async (_req: Request, res: Response) => {
    try {
      const report = await runComprehensiveEcosystemTests();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Comprehensive ecosystem tests failed' });
    }
  });

  router.post('/ecosystem/manifests/refresh', (_req: Request, res: Response) => {
    try {
      const result = generateAllEcosystemManifests();
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to generate ecosystem manifests' });
    }
  });

  // ==========================================
  // 19. HI ADVANCED NEURAL INTELLIGENCE FOUNDATION (Parts A, B, C, D)
  // ==========================================
  router.get('/foundation/status', (_req: Request, res: Response) => {
    try {
      const modelStatus = globalHINativeTrainer.getStatusReport();
      return res.status(200).json({
        transformer: {
          modelReady: modelStatus.modelReady,
          activeCheckpointId: modelStatus.activeCheckpointId,
          parameterCount: modelStatus.parameterCount,
          architecture: modelStatus.architecture,
          kvCacheEnabled: true,
          attentionSinksEnabled: true,
          encoderAvailable: true
        },
        moe: {
          modelName: 'HI-SparseMoE-8x48H',
          expertsCount: 8,
          totalParameters: globalHINeuralMoE.totalParameters,
          trained: globalHINeuralMoE.trained,
          lastReport: globalHINeuralMoE.lastReport
        },
        multimodal: {
          modelName: 'HI-Multimodal-CLIP48',
          trained: globalHIMultimodalFoundation.trained,
          lastReport: globalHIMultimodalFoundation.lastReport
        },
        continuousPretraining: globalHIContinuousTrainer.getState(),
        hardware: modelStatus.resources
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to inspect HI Neural Foundation status' });
    }
  });

  router.post('/foundation/transformer/benchmark', (_req: Request, res: Response) => {
    try {
      const st = globalHINativeTrainer.getStatusReport();
      const tokA = path.resolve(process.cwd(), 'HI', 'MODEL', 'TOKENIZER', 'tokenizer.json');
      const tokB = path.resolve(process.cwd(), 'models', 'hi-llm', 'native-ts', 'tokenizer.json');
      const tokPath = fs.existsSync(tokA) ? tokA : fs.existsSync(tokB) ? tokB : null;
      if (!tokPath) {
        return res.status(400).json({ error: 'Tokenizer not found on disk. Train tokenizer first.' });
      }
      const tok = HINativeTokenizer.load(tokPath);
      const ckptId = st.activeCheckpointId || 'stage-vault-pretrain';
      const candDirs = [
        path.resolve(process.cwd(), 'HI', 'MODEL', 'CHECKPOINTS', ckptId),
        path.resolve(process.cwd(), 'models', 'hi-llm', 'native-ts', ckptId),
        path.resolve(process.cwd(), 'HI', 'MODEL', 'WEIGHTS')
      ];
      const ckDir = candDirs.find((d) => fs.existsSync(path.join(d, 'weights.f32')) && fs.existsSync(path.join(d, 'checkpoint.json')));
      if (!ckDir) {
        return res.status(400).json({ error: 'No trained Transformer checkpoint found on disk.' });
      }
      const { model } = HINativeTransformerLM.loadCheckpoint(ckDir);
      const report = runPartABenchmarkSuite(model, tok);
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Transformer benchmark failed' });
    }
  });

  router.post('/foundation/moe/train', (req: Request, res: Response) => {
    try {
      const { epochs, lr, reset } = req.body || {};
      const report = globalHINeuralMoE.trainAndEvaluate({
        epochs: epochs !== undefined ? Number(epochs) : undefined,
        lr: lr !== undefined ? Number(lr) : undefined,
        reset: Boolean(reset)
      });
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Sparse MoE training failed' });
    }
  });

  router.post('/foundation/moe/infer', (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || '').trim();
      if (!q) return res.status(400).json({ error: 'query is required' });
      return res.status(200).json(globalHINeuralMoE.inferQuery(q));
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Sparse MoE routing failed' });
    }
  });

  router.post('/foundation/multimodal/train', (req: Request, res: Response) => {
    try {
      const epochs = req.body?.epochs !== undefined ? Number(req.body.epochs) : 40;
      const report = globalHIMultimodalFoundation.trainAndVerifyAll(epochs);
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Multimodal foundation training failed' });
    }
  });

  router.post('/foundation/multimodal/diagram', (req: Request, res: Response) => {
    try {
      const diagramType = String(req.body?.diagramType || 'transformer_moe_architecture') as ScientificDiagramType;
      const result = generateScientificDiagramSVG(diagramType, req.body?.params);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Scientific diagram generation failed' });
    }
  });

  router.post('/foundation/multimodal/query-memory', (req: Request, res: Response) => {
    try {
      const q = String(req.body?.query || '').trim();
      if (!q) return res.status(400).json({ error: 'query is required' });
      const hits = globalHIMultimodalFoundation.queryCrossModalMemory(q, Number(req.body?.topK || 3));
      return res.status(200).json({ query: q, hits });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Cross-modal memory query failed' });
    }
  });

  router.post('/foundation/continuous/run', async (req: Request, res: Response) => {
    try {
      const result = await globalHIContinuousTrainer.runContinuousCycles(req.body || {});
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(409).json({ error: err?.message || 'Continuous pretraining run failed' });
    }
  });

  router.post('/foundation/continuous/rollback', (req: Request, res: Response) => {
    try {
      const result = globalHIContinuousTrainer.rollbackToVerifiedCheckpoint(req.body?.checkpointId);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Rollback failed' });
    }
  });

  router.post('/foundation/projects/run', (_req: Request, res: Response) => {
    try {
      const report = globalHIContinuousTrainer.runFiveResearchProjects();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Research project benchmarks failed' });
    }
  });

  // ==========================================
  // 20. HI UNIVERSAL KNOWLEDGE ARCHITECTURE (HI-UEO, HI-UKA, HI-INTEROP)
  // ==========================================
  router.get('/universe/architecture-report', (_req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      const report = generateArchitectureInspectionReport();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Architecture report generation failed' });
    }
  });

  router.post('/universe/bootstrap', (req: Request, res: Response) => {
    try {
      const stats = initializeUniversalKnowledgeArchitecture(Boolean(req.body?.force));
      const report = generateArchitectureInspectionReport();
      return res.status(200).json({ bootstrapStats: stats, report });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Universal Knowledge Architecture bootstrap failed' });
    }
  });

  router.get('/universe/ueo/audit', (_req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      return res.status(200).json(hiUeoRepo.runInventoryAndQualityAudit());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UEO audit failed' });
    }
  });

  router.get('/universe/ueo/taxonomy', (_req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      return res.status(200).json({
        repositoryId: 'HI-UEO',
        nodes: hiUeoRepo.getTaxonomyTree()
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UEO taxonomy retrieval failed' });
    }
  });

  router.get('/universe/ueo/search', (req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      const q = String(req.query.q || req.query.query || '').trim();
      if (!q) return res.status(400).json({ error: 'Query parameter q is required' });
      const topK = Math.min(50, Math.max(1, Number(req.query.topK || 10) || 10));
      return res.status(200).json({
        repositoryId: 'HI-UEO',
        query: q,
        hits: hiUeoRepo.search(q, topK)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UEO search failed' });
    }
  });

  router.post('/universe/ueo/expand', (req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      const { parentNodeId, newSubcategoryName, description, expansionAxes } = req.body || {};
      const out = hiUeoRepo.expandTaxonomyNode({
        parentNodeId: String(parentNodeId || ''),
        newSubcategoryName: String(newSubcategoryName || ''),
        description: String(description || ''),
        expansionAxes: Array.isArray(expansionAxes) ? expansionAxes : undefined
      });
      return res.status(out.expanded ? 200 : 400).json(out);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UEO expansion failed' });
    }
  });

  router.get('/universe/uka/audit', (_req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      return res.status(200).json(hiUkaRepo.runInventoryAndQualityAudit());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UKA audit failed' });
    }
  });

  router.get('/universe/uka/taxonomy', (_req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      return res.status(200).json({
        repositoryId: 'HI-UKA',
        nodes: hiUkaRepo.getTaxonomyTree()
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UKA taxonomy retrieval failed' });
    }
  });

  router.get('/universe/uka/search', (req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      const q = String(req.query.q || req.query.query || '').trim();
      if (!q) return res.status(400).json({ error: 'Query parameter q is required' });
      const topK = Math.min(50, Math.max(1, Number(req.query.topK || 10) || 10));
      return res.status(200).json({
        repositoryId: 'HI-UKA',
        query: q,
        hits: hiUkaRepo.search(q, topK)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UKA search failed' });
    }
  });

  router.post('/universe/uka/expand', (req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      const { parentNodeId, newSubcategoryName, description, expansionAxes } = req.body || {};
      const out = hiUkaRepo.expandTaxonomyNode({
        parentNodeId: String(parentNodeId || ''),
        newSubcategoryName: String(newSubcategoryName || ''),
        description: String(description || ''),
        expansionAxes: Array.isArray(expansionAxes) ? expansionAxes : undefined
      });
      return res.status(out.expanded ? 200 : 400).json(out);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-UKA expansion failed' });
    }
  });

  router.get('/universe/interop/bridges', (_req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      return res.status(200).json({
        summary: hiInteropLayer.auditInteropIntegrity(hiUeoRepo, hiUkaRepo),
        sharedFoundations: hiInteropLayer.getSharedFoundations(),
        bridges: hiInteropLayer.getAllBridges()
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-INTEROP bridge listing failed' });
    }
  });

  router.get('/universe/interop/discover/:recordId', (req: Request, res: Response) => {
    try {
      initializeUniversalKnowledgeArchitecture();
      const recordId = String(req.params.recordId || '').trim();
      const discovery = hiInteropLayer.discoverCrossDomainConnections({
        recordId,
        ueoRepo: hiUeoRepo,
        ukaRepo: hiUkaRepo
      });
      if (!discovery.sourceRecord) {
        return res.status(404).json({ error: `Record '${recordId}' not found in HI-UEO or HI-UKA` });
      }
      return res.status(200).json(discovery);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'HI-INTEROP cross-domain discovery failed' });
    }
  });

  // ==========================================
  // 21. HI TRILLION-SCALE KNOWLEDGE VAULT FEDERATION (27+ REGIONS)
  // ==========================================
  router.get('/federation/architecture-report', (_req: Request, res: Response) => {
    try {
      globalTrillionFederation.initializeFederation(false);
      const report = globalTrillionFederation.generateTrillionScaleArchitectureReport();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Federation architecture report failed' });
    }
  });

  router.post('/federation/bootstrap', (req: Request, res: Response) => {
    try {
      const initStats = globalTrillionFederation.initializeFederation(Boolean(req.body?.force));
      const report = globalTrillionFederation.generateTrillionScaleArchitectureReport();
      return res.status(200).json({ initStats, report });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Federation bootstrap failed' });
    }
  });

  router.get('/federation/regions', (_req: Request, res: Response) => {
    try {
      globalTrillionFederation.initializeFederation(false);
      const regions = globalTrillionFederation.listRegions().map((r) => ({
        ...r.metadata,
        recordsCount: r.getCatalogRows().length,
        entitiesCount: r.getEntities().length,
        relationshipsCount: r.getRelationships().length,
        taxonomyNodesCount: r.getTaxonomy().length
      }));
      return res.status(200).json({ totalRegions: regions.length, regions });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Federation region listing failed' });
    }
  });

  router.get('/federation/regions/:regionId/audit', (req: Request, res: Response) => {
    try {
      globalTrillionFederation.initializeFederation(false);
      const reg = globalTrillionFederation.getRegion(String(req.params.regionId || '') as FederationRegionId);
      if (!reg) return res.status(404).json({ error: 'Federation region not found' });
      return res.status(200).json(reg.runDashboardAudit());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Region dashboard audit failed' });
    }
  });

  router.get('/federation/regions/:regionId/taxonomy', (req: Request, res: Response) => {
    try {
      globalTrillionFederation.initializeFederation(false);
      const reg = globalTrillionFederation.getRegion(String(req.params.regionId || '') as FederationRegionId);
      if (!reg) return res.status(404).json({ error: 'Federation region not found' });
      return res.status(200).json({ region: reg.metadata, nodes: reg.getTaxonomy() });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Region taxonomy lookup failed' });
    }
  });

  router.post('/federation/regions/discover', (req: Request, res: Response) => {
    try {
      globalTrillionFederation.initializeFederation(false);
      const { codeName, title, scopeDescription, epistemicGuardrailNote, seedBranches } = req.body || {};
      if (!codeName || !title || !scopeDescription) {
        return res.status(400).json({ error: 'codeName, title, and scopeDescription are required' });
      }
      const created = globalTrillionFederation.registerDiscoveredRegion({
        codeName: String(codeName),
        title: String(title),
        scopeDescription: String(scopeDescription),
        epistemicGuardrailNote: String(epistemicGuardrailNote || 'Verify sources rigorously and isolate speculative hypotheses.'),
        seedBranches: Array.isArray(seedBranches) && seedBranches.length > 0
          ? seedBranches
          : [{ code: '1.1', name: `${String(title)} Foundations`, description: String(scopeDescription) }]
      });
      return res.status(created.created ? 201 : 200).json(created);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Discovered region registration failed' });
    }
  });

  router.get('/federation/search', (req: Request, res: Response) => {
    try {
      globalTrillionFederation.initializeFederation(false);
      const q = String(req.query.q || req.query.query || '').trim();
      const regionId = req.query.regionId ? ([String(req.query.regionId)] as FederationRegionId[]) : undefined;
      const modes = req.query.mode ? ([String(req.query.mode)] as HybridRetrievalMode[]) : undefined;
      const results = globalTrillionFederation.searchFederation({
        query: q || 'SVD',
        regionIds: regionId,
        modes,
        country: req.query.country ? String(req.query.country) : undefined,
        era: req.query.era ? String(req.query.era) : undefined,
        language: req.query.language ? String(req.query.language) : undefined,
        infoType: req.query.infoType ? String(req.query.infoType) : undefined,
        topK: Math.min(40, Math.max(1, Number(req.query.topK || 12) || 12))
      });
      return res.status(200).json(results);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Federation hybrid search failed' });
    }
  });

  // ==========================================
  // 28. Deliverable 1 — Master AI Taxonomy (126 Domains), Failure Regression & Neural Pattern State
  // ==========================================
  router.get('/uicf/taxonomy', (_req: Request, res: Response) => {
    try {
      const taxonomy = buildMasterTaxonomySummary(true);
      return res.status(200).json(taxonomy);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Taxonomy generation failed' });
    }
  });

  router.post('/uicf/regression-run', async (_req: Request, res: Response) => {
    try {
      const report = await runFullFailureRegressionSuite();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Regression suite run failed' });
    }
  });

  router.get('/uicf/neural-pattern-state', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(globalNeuralPatternMaster.getDiagnosticsSnapshot());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Neural pattern snapshot failed' });
    }
  });

  // ==========================================
  // 29. Ask AI Provider-Routing Audit, Universal Engine Registry, Open-Problem Research Objects, Simulation & Meta-Audit
  // ==========================================
  router.get('/ask-ai/routing-trace', (req: Request, res: Response) => {
    try {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50) || 50));
      return res.status(200).json(globalProviderRoutingAudit.getTraceSummary(limit));
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Provider routing trace lookup failed' });
    }
  });

  router.get('/uicf/engine-registry', (req: Request, res: Response) => {
    try {
      const engineId = typeof req.query.engineId === 'string' ? req.query.engineId : '';
      if (engineId) {
        const depPlan = resolveEngineDependencies(engineId);
        if (!depPlan.targetEngine) return res.status(404).json({ error: `Engine ${engineId} not found` });
        return res.status(200).json(depPlan);
      }
      return res.status(200).json({
        generatedAt: new Date().toISOString(),
        totalEngines: UNIVERSAL_ENGINE_REGISTRY.length,
        engines: UNIVERSAL_ENGINE_REGISTRY
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Universal engine registry lookup failed' });
    }
  });

  router.get('/uicf/unknowns', (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      if (q) {
        const match = lookupOpenProblemResearchObject(q);
        return res.status(200).json({ query: q, matched: Boolean(match), researchObject: match });
      }
      return res.status(200).json({
        generatedAt: new Date().toISOString(),
        totalObjects: UNIVERSAL_UNKNOWNS_RESEARCH_REGISTRY.length,
        researchObjects: UNIVERSAL_UNKNOWNS_RESEARCH_REGISTRY
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unknowns registry lookup failed' });
    }
  });

  router.post('/uicf/simulate', (req: Request, res: Response) => {
    try {
      const { simulationType, params } = req.body || {};
      if (!simulationType || typeof simulationType !== 'string') {
        return res.status(400).json({ error: 'simulationType is required' });
      }
      const out = runUnifiedSimulationEngine({ simulationType: simulationType as any, params });
      return res.status(200).json(out);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Simulation execution failed' });
    }
  });

  router.get('/uicf/meta-audit', (_req: Request, res: Response) => {
    try {
      return res.status(200).json({
        architectureAudit: runArchitectureSelfAudit(),
        routingIsolationAudit: globalProviderRoutingAudit.getTraceSummary(20)
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Meta audit failed' });
    }
  });

  // ==========================================
  // 30. HI Universal Image Intelligence & Image Factory Routes (Gemini-Free Offline Architecture)
  // ==========================================
  router.get('/image-factory/status', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(getImageFactoryStatus());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to inspect Image Factory status' });
    }
  });

  router.post('/image-factory/understand', (req: Request, res: Response) => {
    try {
      const { prompt, isAskAiContext, forceGenerate, hasSourceImage } = req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'prompt is required', code: 'MISSING_PROMPT' });
      }
      const analysis = analyzeUniversalVisualRequest({
        prompt,
        isAskAiContext: Boolean(isAskAiContext),
        forceGenerate: Boolean(forceGenerate),
        hasSourceImage: Boolean(hasSourceImage)
      });
      return res.status(200).json(analysis);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Visual request understanding failed' });
    }
  });

  router.post('/image-factory/generate', async (req: Request, res: Response) => {
    try {
      const { prompt, isAskAiContext, forceEngine, aspectRatio, styleTreatment, seed, supersample, targetResolution } =
        req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'prompt is required', code: 'MISSING_PROMPT' });
      }
      const result = await runImageFactoryGenerateAsync({
        prompt,
        isAskAiContext: isAskAiContext !== false,
        forceEngine,
        aspectRatio,
        styleTreatment,
        seed,
        supersample,
        targetResolution
      });
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Image Factory generation failed' });
    }
  });

  router.post('/image-factory/transform', (req: Request, res: Response) => {
    try {
      const { sourceImageDataUrl, operation, maskImageDataUrl, styleTreatment, exposureEv, aspectRatio, instruction } =
        req.body || {};
      if (!sourceImageDataUrl || typeof sourceImageDataUrl !== 'string') {
        return res.status(400).json({ error: 'sourceImageDataUrl (PNG data URL) is required', code: 'MISSING_SOURCE' });
      }
      const validOp =
        operation === 'upscale_4x' ||
        operation === 'inpaint' ||
        operation === 'outpaint' ||
        operation === 'color_grade'
          ? operation
          : 'upscale_2x';
      const result = runImageFactoryTransform({
        sourceImageDataUrl,
        operation: validOp,
        maskImageDataUrl,
        styleTreatment,
        exposureEv,
        aspectRatio,
        instruction
      });
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Pixel transformation failed' });
    }
  });

  router.post('/image-factory/evaluate', (req: Request, res: Response) => {
    try {
      const { imageDataUrl } = req.body || {};
      if (!imageDataUrl || typeof imageDataUrl !== 'string') {
        return res.status(400).json({ error: 'imageDataUrl (PNG data URL) is required' });
      }
      const decoded = decodeDataUrlPng(imageDataUrl);
      const metrics = analyzeImageOpticalMetrics(decoded);
      return res.status(200).json(metrics);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Optical metrics evaluation failed' });
    }
  });

  router.post('/image-factory/benchmark-run', (_req: Request, res: Response) => {
    try {
      const report = runImageFactoryBenchmarkSuite();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Image Factory benchmark suite failed' });
    }
  });

  // ==========================================
  // 31. HI Multidimensional Cognitive Hub, Gemini-Free Online Research & LLM Scaling Blueprint
  // ==========================================
  router.get('/hub/status', (_req: Request, res: Response) => {
    try {
      const audit = globalProviderRoutingAudit.getTraceSummary(50);
      const nativeStatus = globalHINativeTrainer.getStatusReport();
      return res.status(200).json({
        generatedAt: new Date().toISOString(),
        operationMode: globalOfflineMode.getMode(),
        geminiAskAiIsolationVerified: audit.isolationVerified,
        askAiGeminiInvocations: audit.askAiGeminiInvocations,
        nativeTransformer: {
          modelReady: nativeStatus.modelReady,
          modelName: nativeStatus.architecture?.modelName || null,
          checkpointId: nativeStatus.activeCheckpointId,
          parameterCount: nativeStatus.parameterCount,
          deviceLabel: nativeStatus.resources?.deviceLabel || 'CPU'
        },
        onlineConnectorsSupported: [
          'wikipedia',
          'duckduckgo_instant',
          'arxiv',
          'openalex',
          'crossref',
          'pubmed',
          'news_gdelt_hn'
        ],
        cognitivePathways: [
          'exact_constraint',
          'conversation_memory',
          'pattern_inducer',
          'deterministic_math_physics',
          'formal_logic_causal',
          'federated_local_vault',
          'online_live_acquisition',
          'native_transformer_kv',
          'offline_image_factory'
        ]
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to read Cognitive Hub status' });
    }
  });

  router.post('/hub/online-research', async (req: Request, res: Response) => {
    try {
      const { query, domainRoute, needsFreshness, maxSources, bypassCache } = req.body || {};
      if (!query || typeof query !== 'string' || !query.trim() || query.length > 500) {
        return res.status(400).json({ error: 'Valid non-empty query string (<=500 chars) is required' });
      }
      const assessed = assessOnlineResearchNeed({
        query: query.trim(),
        localCandidatesCount: 0,
        topLocalScore: 0
      });
      const validRoute =
        domainRoute === 'general_web' ||
        domainRoute === 'scientific_academic' ||
        domainRoute === 'biomedical' ||
        domainRoute === 'current_news'
          ? domainRoute
          : assessed.domainRoute;
      const report = await globalOnlineResearchEngine.acquireAndVerifyOnline({
        query: query.trim(),
        domainRoute: validRoute,
        needsFreshness: typeof needsFreshness === 'boolean' ? needsFreshness : assessed.needsFreshness,
        maxSources: typeof maxSources === 'number' ? Math.min(10, Math.max(1, maxSources)) : 6,
        bypassCache: Boolean(bypassCache)
      });
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Gemini-free online research failed' });
    }
  });

  router.post('/hub/benchmark', async (_req: Request, res: Response) => {
    try {
      const report = await runUnifiedComparativeBenchmark();
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unified Cognitive Hub benchmark failed' });
    }
  });

  router.get('/native-llm/scaling-blueprint', (_req: Request, res: Response) => {
    try {
      const bp = globalHINativeTrainer.exportLLMScalingAndTrainingBlueprint();
      return res.status(200).json(bp);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Scaling blueprint export failed' });
    }
  });

  // ==========================================
  // 32. HI WWUIA Phases 1-7 Master Architecture, 5-Domain Pattern Training & Comparative Audit
  // ==========================================
  router.get('/hub/architecture', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(getUnifiedMasterArchitectureManifest());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Architecture manifest inspection failed' });
    }
  });

  router.post('/hub/pattern-train', (req: Request, res: Response) => {
    try {
      const includeSelfImprove = req.body?.selfImprove !== false;
      const suite = runUniversalPatternTrainingSuite();
      const improvement = includeSelfImprove ? runControlledSelfImprovementCycle() : null;
      return res.status(200).json({ suite, improvement });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || '5-domain pattern training execution failed' });
    }
  });

  router.get('/hub/phase7-report', (_req: Request, res: Response) => {
    try {
      return res.status(200).json(buildGPTClassComparativeReport());
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Phase 7 master report generation failed' });
    }
  });

  router.get('/hub/foundation-180b', (_req: Request, res: Response) => {
    try {
      const spec = get180BArchitectureSpecification();
      const ledger = buildCompleteEcosystemLedger();
      return res.status(200).json({
        specification: spec,
        ledgerSummary: ledger.summary,
        hostBlocker: spec.localHostStatus
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || '180B architecture specification failed' });
    }
  });

  router.post('/hub/foundation-180b/run-experiment', (req: Request, res: Response) => {
    try {
      const steps = Math.min(50, Math.max(1, Number(req.body?.steps || 10)));
      const experiment = runCpuScalingExperiment(steps);
      return res.status(200).json(experiment);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'CPU scaling experiment failed' });
    }
  });

  router.get('/vault/india-audit', (_req: Request, res: Response) => {
    try {
      const report = evaluateIndiaKnowledgeVaultQA();
      return res.status(200).json({
        ...report,
        statesCount: ALL_INDIA_STATES.length,
        utsCount: ALL_INDIA_UNION_TERRITORIES.length
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'India knowledge vault evaluation failed' });
    }
  });

  router.post('/vault/india-ingest', (_req: Request, res: Response) => {
    try {
      const result = ingestIndiaVaultKnowledge();
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'India knowledge ingestion failed' });
    }
  });

  // Phase 0 Verification Endpoint: Permanent Gemini Exclusion Static + Runtime Audit
  router.get('/system/gemini-exclusion-audit', (_req: Request, res: Response) => {
    try {
      const staticAudit = globalProviderRoutingAudit.auditRepositoryGeminiExclusion();
      const runtimeSummary = globalProviderRoutingAudit.getTraceSummary(50);
      return res.status(200).json({
        ...staticAudit,
        runtimeSummary
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Gemini exclusion audit failed' });
    }
  });

  // Master 500+, Phase 12 Reliability, 10-Phase Lifecycle & Checkpoint Rollback Endpoints
  router.get('/evaluation/master-status', (_req: Request, res: Response) => {
    try {
      return res.status(200).json({
        master500: getLastMaster500Report(),
        phase12: getLastPhase12Report(),
        nativeTraining: {
          activeCheckpointId: globalHINativeTrainer.getStatusReport().activeCheckpointId,
          checkpoints: globalHINativeTrainer.getStatusReport().availableCheckpoints,
          resources: globalHINativeTrainer.getStatusReport().resources
        },
        geminiExclusion: globalProviderRoutingAudit.auditRepositoryGeminiExclusion()
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Master status inspection failed' });
    }
  });

  router.post('/evaluation/master-500', async (req: Request, res: Response) => {
    try {
      const stage = req.body?.stage === 'baseline' ? 'baseline' : 'final';
      const report = await runMaster500EvaluationSuite(stage);
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Master500 benchmark execution failed' });
    }
  });

  router.post('/evaluation/phase12', async (req: Request, res: Response) => {
    try {
      const stage = req.body?.stage === 'baseline' ? 'baseline' : 'final';
      const report = await runPhase12ReliabilitySuite(stage);
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Phase 12 reliability benchmark failed' });
    }
  });

  router.get('/hub/lifecycle', (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : '2, 6, 12, 20, ?';
      const report = runUnifiedCognitiveLifecycle(q);
      return res.status(200).json(report);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Cognitive lifecycle execution failed' });
    }
  });

  router.post('/native-llm/checkpoint-verify-rollback', (req: Request, res: Response) => {
    try {
      const checkpointId = typeof req.body?.checkpointId === 'string' && req.body.checkpointId.trim()
        ? req.body.checkpointId.trim()
        : 'pre-sft-foundation-v1';
      const result = globalHINativeTrainer.verifyCheckpointAndRollbackTest(checkpointId);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Checkpoint verification & rollback test failed' });
    }
  });

  router.post('/native-llm/awarpworm-sft', async (req: Request, res: Response) => {
    try {
      const steps = typeof req.body?.steps === 'number' ? req.body.steps : 16;
      const result = await globalHINativeTrainer.runAWARPWORMStage2SFT({ steps });
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'AWARPWORM Stage 2 SFT failed' });
    }
  });

  router.get('/native-llm/audit', (req: Request, res: Response) => {
    try {
      const checkpointId = typeof req.query?.checkpointId === 'string' ? req.query.checkpointId.trim() : undefined;
      const audit = globalHINativeTrainer.auditModelArchitecture(checkpointId);
      return res.status(200).json(audit);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Architecture parameter audit failed' });
    }
  });

  router.post('/native-llm/audit', (req: Request, res: Response) => {
    try {
      const checkpointId = typeof req.body?.checkpointId === 'string' ? req.body.checkpointId.trim() : undefined;
      const audit = globalHINativeTrainer.auditModelArchitecture(checkpointId);
      return res.status(200).json(audit);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Architecture parameter audit failed' });
    }
  });

  router.post('/native-llm/expand-train-17m', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const opts = {
        sourceCheckpointId: typeof body.sourceCheckpointId === 'string' ? body.sourceCheckpointId.trim() : undefined,
        fptSteps: body.fptSteps !== undefined ? Number(body.fptSteps) : undefined,
        sftSteps: body.sftSteps !== undefined ? Number(body.sftSteps) : undefined,
        fptLearningRate: body.fptLearningRate !== undefined ? Number(body.fptLearningRate) : undefined,
        sftLearningRate: body.sftLearningRate !== undefined ? Number(body.sftLearningRate) : undefined,
        saveStageCheckpoints: body.saveStageCheckpoints !== undefined ? Boolean(body.saveStageCheckpoints) : true
      };
      if (body.async) {
        const statusBefore = globalHINativeTrainer.getStatusReport();
        if (statusBefore.progress.status === 'training') {
          return res.status(409).json({ error: 'Training job is already running.' });
        }
        void globalHINativeTrainer.runExpanded17MFoundationalPipeline(opts).catch((err) => {
          console.error('[HI 17M Expansion + FPT Error]', err);
        });
        return res.status(202).json({ started: true, status: globalHINativeTrainer.getStatusReport() });
      }
      const report = await globalHINativeTrainer.runExpanded17MFoundationalPipeline(opts);
      return res.status(200).json(report);
    } catch (err: any) {
      const msg = err?.message || '17M expansion + FPT pipeline failed';
      return res.status(msg.includes('already running') ? 409 : 500).json({ error: msg });
    }
  });

  // ==========================================
  // 20. HI HIGHER-LEVEL REPOSITORY, PYTHON-LIKE SOURCE RETRIEVAL & GEMINI ZIP ARCHIVES
  // ==========================================
  router.get('/hi-repo/projects', (req: Request, res: Response) => {
    try {
      const conversationId =
        typeof req.query?.conversationId === 'string' ? req.query.conversationId.trim() : undefined;
      return res.status(200).json({
        activeProjectId: hiHigherRepository.getActiveProjectId(conversationId),
        projects: hiHigherRepository.listProjects()
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to list HI Higher Repository projects' });
    }
  });

  router.get('/hi-repo/projects/:projectId', (req: Request, res: Response) => {
    try {
      const project = hiHigherRepository.retrieveProject(String(req.params.projectId || ''));
      const tree = hiHigherRepository.retrieveDirectoryRecursive(project.manifest.projectId);
      return res.status(200).json({
        manifest: project.manifest,
        directoryTree: tree.tree,
        totalFilesRegistered: project.totalFilesRegistered,
        totalFilesOnDisk: project.totalFilesOnDisk,
        allVerified: project.allVerified,
        missingFiles: project.missingFiles,
        corruptedFiles: project.corruptedFiles
      });
    } catch (err: any) {
      return res.status(404).json({ error: err?.message || 'Project not found' });
    }
  });

  router.get('/hi-repo/projects/:projectId/source', (req: Request, res: Response) => {
    try {
      const projectId = String(req.params.projectId || '');
      const filePath = typeof req.query?.file === 'string' ? req.query.file.trim() : undefined;
      const subDir = typeof req.query?.dir === 'string' ? req.query.dir.trim() : undefined;
      const format = typeof req.query?.format === 'string' ? req.query.format.trim().toLowerCase() : 'json';

      if (subDir) {
        const rec = hiHigherRepository.retrieveDirectoryRecursive(projectId, subDir);
        if (format === 'text') {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          const out = rec.files.map((f) => `=== FILE: ${f.path} ===\n${f.content}`).join('\n\n');
          return res.status(200).send(out);
        }
        return res.status(200).json(rec);
      }

      const printed = hiHigherRepository.printActualSourceCode(projectId, filePath);
      if (format === 'text') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.status(200).send(printed.printedOutput);
      }
      return res.status(200).json(printed);
    } catch (err: any) {
      return res.status(404).json({ error: err?.message || 'Source retrieval failed' });
    }
  });

  router.get('/hi-repo/projects/:projectId/verify', (req: Request, res: Response) => {
    try {
      const projectId = String(req.params.projectId || '');
      const counts = hiHigherRepository.getFileCount(projectId);
      const audit = hiHigherRepository.detectMissingFiles(projectId);
      return res.status(200).json({ ...counts, ...audit });
    } catch (err: any) {
      return res.status(404).json({ error: err?.message || 'Project verification failed' });
    }
  });

  router.post('/hi-repo/projects/:projectId/select', (req: Request, res: Response) => {
    try {
      const projectId = String(req.params.projectId || '');
      const conversationId =
        typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : undefined;
      hiHigherRepository.setActiveProject(projectId, conversationId);
      return res.status(200).json({
        selectedProjectId: hiHigherRepository.getActiveProjectId(conversationId),
        conversationId: conversationId || null
      });
    } catch (err: any) {
      return res.status(404).json({ error: err?.message || 'Unable to select project' });
    }
  });

  router.post('/hi-repo/extract', (req: Request, res: Response) => {
    try {
      const { projectId, projectName, description, conversationId, markdownText, structuredFiles, explicitProjectIntent, summary } =
        req.body || {};
      const out = extractAndRegisterProject({
        projectId: typeof projectId === 'string' ? projectId : undefined,
        projectName: String(projectName || 'Extracted HI Project'),
        description: typeof description === 'string' ? description : undefined,
        conversationId: typeof conversationId === 'string' ? conversationId : undefined,
        sourceOrigin: 'api',
        markdownText: typeof markdownText === 'string' ? markdownText : undefined,
        structuredFiles: Array.isArray(structuredFiles) ? structuredFiles : undefined,
        explicitProjectIntent: Boolean(explicitProjectIntent),
        summary: typeof summary === 'string' ? summary : undefined
      });
      return res.status(200).json(out);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Source extraction failed' });
    }
  });

  router.get('/hi-repo/archives/:archiveId/download', (req: Request, res: Response) => {
    try {
      const record = getZipArchiveForDownload(String(req.params.archiveId || ''));
      if (!record) {
        return res.status(404).json({ error: 'ZIP archive not found', code: 'ARCHIVE_NOT_FOUND' });
      }
      const stat = fs.statSync(record.zipPath);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${record.filename}"`);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('X-Archive-SHA256', record.meta.archiveSha256);
      res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(record.zipPath).pipe(res);
      return;
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({
        error: err?.message || 'Unable to download ZIP archive',
        code: err?.code || 'ARCHIVE_DOWNLOAD_FAILED'
      });
    }
  });

  // Unified Online Application Status & 989-File Repository Manifest Integration
  router.get('/hi-repo/989-manifest', (_req: Request, res: Response) => {
    try {
      const manifestPath = path.resolve(process.cwd(), 'HI_COMPLETE_SOURCE_989_MANIFEST.json');
      if (!fs.existsSync(manifestPath)) {
        return res.status(404).json({ error: '989-file repository manifest not found', code: 'MANIFEST_NOT_FOUND' });
      }
      const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const driveUploadStatePath = path.resolve(process.cwd(), 'HI', 'HIGHER_REPO', '_drive_989_upload_manifest.json');
      const driveVerifiedPath = path.resolve(process.cwd(), 'HI', 'HIGHER_REPO', '_drive_989_verified_manifest.json');
      const uploadState = fs.existsSync(driveUploadStatePath)
        ? JSON.parse(fs.readFileSync(driveUploadStatePath, 'utf8'))
        : null;
      const verifiedReport = fs.existsSync(driveVerifiedPath)
        ? JSON.parse(fs.readFileSync(driveVerifiedPath, 'utf8'))
        : null;

      return res.status(200).json({
        archive: raw.archive,
        archiveSizeBytes: raw.archiveSizeBytes,
        archiveSha256: raw.archiveSha256,
        totalFiles: raw.totalFiles,
        previewFiles: Array.isArray(raw.files) ? raw.files.slice(0, 50) : [],
        driveSync: {
          uploadedCount: uploadState
            ? (uploadState.entries || []).filter((e: any) => e.status === 'uploaded' && e.driveFileId).length
            : 0,
          failedCount: uploadState
            ? (uploadState.entries || []).filter((e: any) => e.status === 'failed').length
            : 0,
          verifiedComplete989: Boolean(verifiedReport?.complete989Verified),
          verifiedAt: verifiedReport?.verifiedAt || null
        }
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to read 989-file repository manifest' });
    }
  });

  router.get('/hi/unified-status', (_req: Request, res: Response) => {
    try {
      const vaultStats = globalVaultStorage.getLocalSearchStats();
      const manifest = globalVaultStorage.getManifest();
      const repoProjects = hiHigherRepository.listProjects();
      const driveConnPath = path.resolve(process.cwd(), 'HI', 'HIGHER_REPO', '_drive_connection.json');
      const driveConn = fs.existsSync(driveConnPath)
        ? JSON.parse(fs.readFileSync(driveConnPath, 'utf8'))
        : null;
      const manifest989Path = path.resolve(process.cwd(), 'HI_COMPLETE_SOURCE_989_MANIFEST.json');
      const manifest989 = fs.existsSync(manifest989Path)
        ? JSON.parse(fs.readFileSync(manifest989Path, 'utf8'))
        : null;

      return res.status(200).json({
        unifiedArchitecture: 'HI_3.0_ONLINE_UNIFIED',
        operationMode: globalOfflineMode.getMode(),
        onlineAcquisitionEnabled: !globalOfflineMode.isOffline(),
        subsystems: {
          coreIntelligence: { active: true, neuralCore: globalHINeuralCore.getDiagnostics().neuralWeightsReady },
          specialistsAndEngines: { specialistsCount: HI_SPECIALIST_SYSTEMS.length, mathModules: 14, scienceTiers: 8 },
          searchAndRetrieval: { liveConnectorsEnabled: !globalOfflineMode.isOffline(), indexDocuments: globalIndex.getAllDocuments().length },
          knowledgeVault: { totalDocuments: Object.keys(manifest.documents || {}).length, totalChunks: vaultStats.totalChunks || 0 },
          higherRepository: { projectsCount: repoProjects.length, sourceFiles989Count: manifest989?.totalFiles || 0 },
          generationFactory: { active: true },
          googleDrive: {
            targetFolderName: 'HI THE POWERFUL',
            folderConnected: Boolean(driveConn?.folderId),
            folderId: driveConn?.folderId || null,
            selectionMethod: driveConn?.selectionMethod || null
          }
        }
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Unable to build unified HI status' });
    }
  });

  // Unmatched /api/* routes MUST return structured JSON 404 (never Vite/SPA HTML fallback!)
  router.use((req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'API_ROUTE_NOT_FOUND'
    });
  });

  // Central Router Error Handling Middleware
  router.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[HI API Error]', err);
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.status(err?.status || 500).json({
        error: err?.message || 'Internal API Router Error',
        code: err?.code || 'INTERNAL_API_ERROR'
      });
    }
  });

  return router;
}

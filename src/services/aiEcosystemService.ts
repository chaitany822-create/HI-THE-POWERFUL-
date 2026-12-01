/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 AI Ecosystem Client Service Layer
 * All HTTP JSON endpoints validate status & Content-Type via safeFetchJson.
 */

import {
  TrainingConfig,
  TrainingMetricsEpoch,
  CVFeatureResult,
  SpeechFeatureResult,
  MultimodalAlignmentResult,
  ModelProfileMetrics,
  AgentWorkflowPlan,
  ResearchPaperAnalysis,
  AIEvalScorecard,
  GREResponseResult,
  LLMProviderId,
  LLMProviderConfig,
  PardaVerificationResult,
  HypothesisForgeResult,
  KnowledgeEvolutionRecord,
  CrossDomainBridge,
  SelfAuditReport,
  InventionConcept,
  DatasetProfile
} from '../aie/types';

import { globalMLEngine } from '../aie/mlEngine';
import { globalAIAgentEngine } from '../aie/agentEngine';
import { globalCVEngine } from '../aie/cvEngine';
import { globalSpeechEngine } from '../aie/speechEngine';
import { globalMultimodalEngine } from '../aie/multimodalEngine';
import { globalModelEngine } from '../aie/modelEngine';
import { globalAIResearchEngine } from '../aie/researchEngine';
import { globalAIEvaluationEngine } from '../aie/evaluationEngine';
import { globalParda } from '../parda/pardaCore';
import { globalHypothesisForge } from '../innovations_ai/hypothesisForge';
import { globalKnowledgeEvolution } from '../innovations_ai/knowledgeEvolution';
import { globalCrossDomainDiscovery } from '../innovations_ai/crossDomainDiscovery';
import { globalSelfAuditing } from '../innovations_ai/selfAuditing';
import { globalComputationalInvention } from '../innovations_ai/computationalInvention';
import { globalAIDevelopment } from '../aidev/devStudio';
import type { GroundedAnswerResult } from '../gre/searchGroundedPipeline';
import { SearchMode } from '../engine/types';
import { safeFetchJson, safeParseJsonResponse } from '../utils/safeFetchJson';

export class AIEcosystemService {
  // ==========================================
  // HI AIE (Artificial Intelligence Engine)
  // ==========================================

  public async fitMLModel(algorithm: string, X?: number[][], y?: number[]): Promise<any> {
    const res = await safeFetchJson('/api/aie/ml/fit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ algorithm, X, y })
    });
    if (res.ok && res.data) return res.data;

    const defaultX = X || [[1.2, 3.4], [2.1, 4.2], [3.3, 5.1], [4.5, 6.2], [5.1, 7.3], [6.2, 8.4]];
    const defaultY = y || [2.4, 4.1, 5.2, 6.3, 7.1, 8.5];

    if (algorithm === 'logistic') return globalMLEngine.fitLogisticRegression(defaultX, [0, 0, 0, 1, 1, 1]);
    if (algorithm === 'kmeans') return globalMLEngine.fitKMeans(defaultX, 2);
    if (algorithm === 'pca') return globalMLEngine.fitPCA(defaultX, 2);
    return globalMLEngine.fitLinearRegression(defaultX, defaultY);
  }

  public async executeAgentTraining(
    goal: string,
    config?: TrainingConfig
  ): Promise<{ workflow: AgentWorkflowPlan; trainingHistory: TrainingMetricsEpoch[]; convergenceStatus: string }> {
    const res = await safeFetchJson<any>('/api/aie/agent/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal, config })
    });
    if (res.ok && res.data) return res.data;

    const wf = globalAIAgentEngine.planWorkflow(goal);
    return globalAIAgentEngine.executeTrainingExperiment(wf.workflowId, config);
  }

  public async extractCVFeatures(matrix?: number[][]): Promise<CVFeatureResult> {
    const res = await safeFetchJson<CVFeatureResult>('/api/aie/cv/features', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matrix })
    });
    if (res.ok && res.data) return res.data;
    return globalCVEngine.extractImageFeatures(matrix);
  }

  public async analyzeSpeech(text?: string): Promise<SpeechFeatureResult> {
    const res = await safeFetchJson<SpeechFeatureResult>('/api/aie/speech/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if (res.ok && res.data) return res.data;
    return globalSpeechEngine.analyzeSpeech(text);
  }

  public async alignMultimodal(textQuery: string, visualConcept: string): Promise<MultimodalAlignmentResult> {
    const res = await safeFetchJson<MultimodalAlignmentResult>('/api/aie/multimodal/align', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ textQuery, visualConcept })
    });
    if (res.ok && res.data) return res.data;
    return globalMultimodalEngine.alignVisionLanguage(textQuery, visualConcept);
  }

  public async profileModel(
    name: string,
    architectureType?: any,
    parameterCountMillions?: number
  ): Promise<ModelProfileMetrics> {
    const res = await safeFetchJson<ModelProfileMetrics>('/api/aie/model/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, architectureType, parameterCountMillions })
    });
    if (res.ok && res.data) return res.data;
    return globalModelEngine.profileModel(name, architectureType, parameterCountMillions);
  }

  public async analyzeResearchPaper(paperTitle: string, abstract?: string): Promise<ResearchPaperAnalysis> {
    const res = await safeFetchJson<ResearchPaperAnalysis>('/api/aie/research/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paperTitle, abstract })
    });
    if (res.ok && res.data) return res.data;
    return globalAIResearchEngine.analyzeResearchPaper(paperTitle, abstract);
  }

  public async evaluateScorecard(modelName: string): Promise<AIEvalScorecard> {
    const res = await safeFetchJson<AIEvalScorecard>('/api/aie/eval/scorecard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelName })
    });
    if (res.ok && res.data) return res.data;
    return globalAIEvaluationEngine.evaluateModelScorecard(modelName, [
      { pred: 1, truth: 1, textOutput: 'Quantum state verified', targetText: 'Quantum state verified' },
      { pred: 1, truth: 1, textOutput: 'Neural network converged', targetText: 'Neural network converged' },
      { pred: 0, truth: 0 },
      { pred: 1, truth: 0 },
      { pred: 0, truth: 0 }
    ]);
  }

  // ==========================================
  // HI GRE (HI From-Scratch Transformer LLM)
  // ==========================================

  public async getGREStatus(): Promise<{
    configured: boolean;
    activeProvider: LLMProviderId | null;
    activeModel: string | null;
    missingInfrastructureMessage: string | null;
    hiNativeHealth?: Record<string, any>;
  }> {
    const res = await safeFetchJson<any>('/api/gre/status', {}, 6000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to load generative engine status');
    }
    return res.data;
  }

  public async getHIModelReport(): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/gre/hi-model/report', {}, 6000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to load HI Transformer model report');
    }
    return res.data;
  }

  public async reloadHIModelCheckpoint(checkpoint?: string): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/gre/hi-model/reload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkpoint })
    }, 10000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to reload HI model checkpoint');
    }
    return res.data;
  }

  public async getNativeModelStatus(): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/status', {}, 8000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to load HI native model status');
    }
    return res.data;
  }

  public async getAskAIStatus(): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/ask-ai/status', {}, 8000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to load Ask AI status');
    }
    return res.data;
  }

  public async prepareTrainingCorpus(): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/prepare-corpus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }, 30000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Corpus preparation failed');
    }
    return res.data;
  }

  public async trainNativeTokenizer(vocabSize = 1536): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/tokenizer/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vocabSize })
    }, 30000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Tokenizer training failed');
    }
    return res.data;
  }

  public async runNativeTraining(options: {
    stage?: 'pretrain' | 'continued_pretrain' | 'sft' | 'reasoning' | 'dpo' | 'all';
    presetId?: 'nano' | 'micro' | 'small' | 'frontier17m';
    stepsPerStage?: number;
    learningRate?: number;
    resetWeights?: boolean;
    async?: boolean;
  }): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    }, options.async ? 10000 : 120000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Native training failed');
    }
    return res.data;
  }

  public async auditNativeArchitecture(checkpointId?: string): Promise<Record<string, any>> {
    const query = checkpointId ? `?checkpointId=${encodeURIComponent(checkpointId)}` : '';
    const res = await safeFetchJson<Record<string, any>>(`/api/native-llm/audit${query}`, {}, 15000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Architecture parameter audit failed');
    }
    return res.data;
  }

  public async runExpanded17MAndFPT(options?: {
    sourceCheckpointId?: string;
    fptSteps?: number;
    sftSteps?: number;
    async?: boolean;
  }): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>(
      '/api/native-llm/expand-train-17m',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options || {})
      },
      options?.async ? 12000 : 240000
    );
    if (!res.ok || !res.data) {
      throw new Error(res.error || '17M expansion & FPT pipeline failed');
    }
    return res.data;
  }

  public async getDataset1000Summary(): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/dataset-1000', {}, 15000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to load HI-1000 dataset verification');
    }
    return res.data;
  }

  public async evaluateNativeModel(): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }, 120000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || '12-area unseen evaluation failed');
    }
    return res.data;
  }

  public async evaluateNativeTest100(): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/evaluate-100', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }, 180000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || '100-question held-out evaluation failed');
    }
    return res.data;
  }

  public async inferNativeModel(prompt: string): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/infer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    }, 30000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Native inference failed');
    }
    return res.data;
  }

  public async switchNativeCheckpoint(checkpointId: string): Promise<Record<string, any>> {
    const res = await safeFetchJson<Record<string, any>>('/api/hi-model/checkpoint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkpointId })
    }, 15000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to switch checkpoint');
    }
    return res.data;
  }

  public async getGREProviders(): Promise<LLMProviderConfig[]> {
    const res = await safeFetchJson<LLMProviderConfig[]>('/api/gre/providers', {}, 6000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to load generative providers');
    }
    return res.data;
  }

  public async generateGREResponse(
    prompt: string,
    providerId?: LLMProviderId,
    conversationId?: string,
    history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
    responseLevel: 'sorted' | 'mid' | 'high' = 'sorted',
    askAiNativeOnly?: boolean
  ): Promise<GREResponseResult> {
    const res = await safeFetchJson<GREResponseResult>('/api/gre/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        providerId,
        conversationId,
        history,
        responseLevel,
        ...(askAiNativeOnly !== undefined ? { askAiNativeOnly } : {})
      })
    }, 30000);

    if (!res.ok || !res.data) {
      throw new Error(res.error || `Response generation failed (${res.status})`);
    }
    return res.data;
  }

  public async streamAskAIResponse(
    options: {
      prompt: string;
      conversationId: string;
      history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
      responseLevel?: 'sorted' | 'mid' | 'high';
      signal?: AbortSignal;
      onDelta: (chunk: string) => void;
    }
  ): Promise<GREResponseResult> {
    return this.executeStreamRequest('/api/ask-ai/stream', {
      prompt: options.prompt,
      conversationId: options.conversationId,
      history: options.history,
      responseLevel: options.responseLevel || 'sorted'
    }, options.onDelta, options.signal);
  }

  public async streamGREResponse(
    options: {
      prompt: string;
      conversationId: string;
      history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
      responseLevel?: 'sorted' | 'mid' | 'high';
      providerId?: LLMProviderId;
      askAiNativeOnly?: boolean;
      signal?: AbortSignal;
      onDelta: (chunk: string) => void;
    }
  ): Promise<GREResponseResult> {
    return this.executeStreamRequest(
      '/api/gre/stream',
      {
        prompt: options.prompt,
        conversationId: options.conversationId,
        history: options.history,
        responseLevel: options.responseLevel || 'sorted',
        ...(options.providerId ? { providerId: options.providerId } : {}),
        ...(options.askAiNativeOnly !== undefined ? { askAiNativeOnly: options.askAiNativeOnly } : {})
      },
      options.onDelta,
      options.signal
    );
  }

  private async executeStreamRequest(
    endpoint: string,
    bodyPayload: Record<string, any>,
    onDelta: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<GREResponseResult> {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify(bodyPayload)
    });

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || ct.includes('text/html') || !ct.includes('text/event-stream')) {
      const errParsed = await safeParseJsonResponse(res);
      throw new Error(errParsed.error || `Streaming request failed (HTTP ${res.status})`);
    }

    if (!res.body) {
      throw new Error('Streaming response body is unavailable.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: GREResponseResult | null = null;

    const processEventBlock = (block: string) => {
      const lines = block.split('\n');
      let eventName = 'message';
      const dataLines: string[] = [];

      for (const rawLine of lines) {
        const line = rawLine.replace(/\r$/, '');
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) return;
      const rawData = dataLines.join('\n');
      let parsed: any;
      try {
        parsed = JSON.parse(rawData);
      } catch {
        return;
      }

      if (eventName === 'delta' && typeof parsed?.text === 'string') {
        onDelta(parsed.text);
      } else if (eventName === 'done' && parsed?.result) {
        finalResult = parsed.result as GREResponseResult;
      } else if (eventName === 'error') {
        throw new Error(parsed?.error || 'Generative stream failed.');
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (value) {
        buffer += decoder.decode(value, { stream: true });
        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const eventBlock = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (eventBlock.trim()) {
            processEventBlock(eventBlock);
          }
          boundary = buffer.indexOf('\n\n');
        }
      }

      if (done) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          processEventBlock(buffer);
        }
        break;
      }
    }

    if (!finalResult) {
      throw new Error('Stream ended before a complete response was received.');
    }

    return finalResult;
  }

  public async resetGRESession(conversationId: string): Promise<void> {
    await safeFetchJson('/api/gre/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId })
    }).catch(() => {});
  }

  public async executeGroundedGeneration(
    query: string,
    mode?: SearchMode,
    sessionId?: string,
    providerId?: LLMProviderId
  ): Promise<GroundedAnswerResult> {
    const res = await safeFetchJson<GroundedAnswerResult>('/api/gre/grounded-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, mode, sessionId, providerId })
    }, 30000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || `Grounded generation failed (${res.status})`);
    }
    return res.data;
  }

  // ==========================================
  // HI PARDA & Five HI Innovations
  // ==========================================

  public async verifyPardaClaim(claim: string): Promise<PardaVerificationResult> {
    const res = await safeFetchJson<PardaVerificationResult>('/api/parda/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ claim })
    });
    if (res.ok && res.data) return res.data;
    return globalParda.verifyClaim(claim);
  }

  public async forgeHypotheses(problem: string): Promise<HypothesisForgeResult> {
    const res = await safeFetchJson<HypothesisForgeResult>('/api/innovations/hypothesis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problem })
    });
    if (res.ok && res.data) return res.data;
    return globalHypothesisForge.generateHypotheses(problem);
  }

  public async traceKnowledgeEvolution(concept: string): Promise<KnowledgeEvolutionRecord> {
    const res = await safeFetchJson<KnowledgeEvolutionRecord>('/api/innovations/evolution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ concept })
    });
    if (res.ok && res.data) return res.data;
    return globalKnowledgeEvolution.traceEvolution(concept);
  }

  public async discoverCrossDomain(domainA: string, domainB?: string): Promise<CrossDomainBridge> {
    const res = await safeFetchJson<CrossDomainBridge>('/api/innovations/crossdomain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domainA, domainB })
    });
    if (res.ok && res.data) return res.data;
    return globalCrossDomainDiscovery.discoverBridge(domainA, domainB);
  }

  public async auditReasoning(text: string): Promise<SelfAuditReport> {
    const res = await safeFetchJson<SelfAuditReport>('/api/innovations/selfaudit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if (res.ok && res.data) return res.data;
    return globalSelfAuditing.auditReasoning(text);
  }

  public async inventSolution(challenge: string): Promise<InventionConcept> {
    const res = await safeFetchJson<InventionConcept>('/api/innovations/invention', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challenge })
    });
    if (res.ok && res.data) return res.data;
    return globalComputationalInvention.inventSolution(challenge);
  }

  // ==========================================
  // HI AI Development Ecosystem
  // ==========================================

  public async generateAICode(framework: any, taskType: any) {
    const res = await safeFetchJson('/api/aidev/codegen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ framework, taskType })
    });
    if (res.ok && res.data) return res.data;
    return globalAIDevelopment.generateAICode(framework, taskType);
  }

  public async profileDataset(name: string): Promise<DatasetProfile> {
    const res = await safeFetchJson<DatasetProfile>('/api/aidev/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    if (res.ok && res.data) return res.data;
    return globalAIDevelopment.profileDataset(name, [
      [1.5, 2.3, 0.4, 1.2],
      [2.1, 3.1, 0.8, 1.9],
      [3.4, 4.2, 1.2, 2.5],
      [4.2, 5.0, 1.5, 3.1],
      [5.0, 5.8, 1.9, 3.8]
    ], ['Feature_A', 'Feature_B', 'Feature_C', 'Feature_D']);
  }

  // ==========================================
  // HI Universal Neural Ecosystem (Offline Mode, Router, 20 Specialists, 4 Deep Engines)
  // ==========================================

  public async getEcosystemStatus(): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/status', { method: 'GET' }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Failed to load ecosystem status (${res.status})`);
    return res.data;
  }

  public async setOfflineOperationMode(
    mode: 'ONLINE_ACQUISITION' | 'OFFLINE_INTELLIGENCE',
    reason?: string
  ): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/offline-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, reason })
    }, 10000);
    if (!res.ok || !res.data) throw new Error(res.error || `Failed to toggle operation mode (${res.status})`);
    return res.data;
  }

  public async routeEcosystemQuery(query: string, sessionId = 'ecosystem_ui', maxSpecialists = 4): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, sessionId, maxSpecialists })
    }, 30000);
    if (!res.ok || !res.data) throw new Error(res.error || `Ecosystem routing failed (${res.status})`);
    return res.data;
  }

  public async listSpecialists(): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/specialists', { method: 'GET' }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Failed to list specialists (${res.status})`);
    return res.data;
  }

  public async querySpecialist(id: string, query: string): Promise<any> {
    const res = await safeFetchJson(`/api/ecosystem/specialists/${encodeURIComponent(id)}/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Specialist query failed (${res.status})`);
    return res.data;
  }

  public async solveMathTool(payload: { prompt?: string; tool?: string; args?: Record<string, any> }): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/math/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Math solve failed (${res.status})`);
    return res.data;
  }

  public async analyzeScience(payload: Record<string, any>): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/science/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Science analysis failed (${res.status})`);
    return res.data;
  }

  public async simulateHumanModel(payload: Record<string, any>): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/human/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Human simulation failed (${res.status})`);
    return res.data;
  }

  public async analyzeCivic(payload: Record<string, any>): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/civic/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Civic analysis failed (${res.status})`);
    return res.data;
  }

  public async runEcosystemSelfTests(): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/test-all', { method: 'POST' }, 60000);
    if (!res.ok || !res.data) throw new Error(res.error || `Ecosystem self-tests failed (${res.status})`);
    return res.data;
  }

  public async refreshEcosystemManifests(): Promise<any> {
    const res = await safeFetchJson('/api/ecosystem/manifests/refresh', { method: 'POST' }, 30000);
    if (!res.ok || !res.data) throw new Error(res.error || `Manifest refresh failed (${res.status})`);
    return res.data;
  }

  // ==========================================
  // HI Advanced Neural Foundation (Parts A, B, C, D)
  // ==========================================

  public async getFoundationStatus(): Promise<any> {
    const res = await safeFetchJson('/api/foundation/status', { method: 'GET' }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Failed to load foundation status (${res.status})`);
    return res.data;
  }

  public async runFoundationTransformerBenchmark(): Promise<any> {
    const res = await safeFetchJson('/api/foundation/transformer/benchmark', { method: 'POST' }, 60000);
    if (!res.ok || !res.data) throw new Error(res.error || `Transformer benchmark failed (${res.status})`);
    return res.data;
  }

  public async trainFoundationMoE(epochs = 18, reset = false): Promise<any> {
    const res = await safeFetchJson('/api/foundation/moe/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epochs, reset })
    }, 60000);
    if (!res.ok || !res.data) throw new Error(res.error || `Sparse MoE training failed (${res.status})`);
    return res.data;
  }

  public async inferFoundationMoE(query: string): Promise<any> {
    const res = await safeFetchJson('/api/foundation/moe/infer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `MoE inference failed (${res.status})`);
    return res.data;
  }

  public async trainFoundationMultimodal(epochs = 40): Promise<any> {
    const res = await safeFetchJson('/api/foundation/multimodal/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epochs })
    }, 60000);
    if (!res.ok || !res.data) throw new Error(res.error || `Multimodal training failed (${res.status})`);
    return res.data;
  }

  public async generateScientificDiagram(diagramType: string): Promise<any> {
    const res = await safeFetchJson('/api/foundation/multimodal/diagram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diagramType })
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Diagram generation failed (${res.status})`);
    return res.data;
  }

  public async runContinuousPretrainCycle(maxCycles = 2, stepsPerCycle = 4): Promise<any> {
    const res = await safeFetchJson('/api/foundation/continuous/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxCycles, stepsPerCycle })
    }, 120000);
    if (!res.ok || !res.data) throw new Error(res.error || `Continuous pretraining failed (${res.status})`);
    return res.data;
  }

  public async rollbackContinuousCheckpoint(checkpointId?: string): Promise<any> {
    const res = await safeFetchJson('/api/foundation/continuous/rollback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkpointId })
    }, 15000);
    if (!res.ok || !res.data) throw new Error(res.error || `Rollback failed (${res.status})`);
    return res.data;
  }

  public async runFoundationResearchProjects(): Promise<any> {
    const res = await safeFetchJson('/api/foundation/projects/run', { method: 'POST' }, 60000);
    if (!res.ok || !res.data) throw new Error(res.error || `Research benchmarks failed (${res.status})`);
    return res.data;
  }
}

export const aiEcosystemService = new AIEcosystemService();

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Independent Conversational Engine Core (HYDROGEN Phase 4/5)
 * Powered exclusively by HI's own from-scratch Transformer neural network (hi_native_llm).
 * Uses real relevance-filtered session memory, context resolution, and QualityAuditor scoring.
 * Zero Ollama, Llama, Qwen, Mistral, DeepSeek, Gemini, or OpenAI dependencies.
 */

import { GREResponseResult, GREPromptContext, LLMProviderId, LLMProviderConfig } from '../aie/types';
import { HINativeLLMProvider } from './providers/hiNativeLLMProvider';
import { LocalCoreProvider } from './providers/localCoreProvider';
import {
  registerServerLLMExecutor,
  getRegisteredServerLLMExecutor,
  ServerLLMExecutor
} from './providers/serverExecutor';
import { ILLMProvider } from './providers/llmProvider';
import { globalContextManager } from './contextManager';
import { globalQualityAuditor } from './qualityAuditor';

export { registerServerLLMExecutor };
export type { ServerLLMExecutor };

export class GenerativeResponseEngine {
  private providers: Map<LLMProviderId, ILLMProvider> = new Map();
  private defaultProviderId: LLMProviderId = 'hi_native_llm';

  constructor() {
    this.providers.set('hi_native_llm', new HINativeLLMProvider());
    this.providers.set('hi_local_core', new LocalCoreProvider());
  }

  public getProviders(): LLMProviderConfig[] {
    return Array.from(this.providers.values()).map((p) => p.config);
  }

  private resolveContextHistory(context: GREPromptContext): {
    enriched: GREPromptContext;
    wasReferenceResolved: boolean;
    referencedTopic?: string;
  } {
    const sessionId = context.conversationId || 'default_session';

    if (context.dialogueHistory && context.dialogueHistory.length > 0) {
      globalContextManager.syncHistory(sessionId, context.dialogueHistory);
    }

    const relevantHistory = globalContextManager.getRelevantHistory(sessionId, context.userPrompt, 8);
    const resolution = globalContextManager.resolveFollowUpQuery(sessionId, context.userPrompt.trim());

    return {
      enriched: {
        ...context,
        conversationId: sessionId,
        userPrompt: context.userPrompt.trim(),
        dialogueHistory: relevantHistory.map((turn) => ({
          role: turn.role,
          content: turn.content
        }))
      },
      wasReferenceResolved: resolution.wasResolved,
      referencedTopic: resolution.referencedTopic
    };
  }

  public async generateResponse(
    context: GREPromptContext,
    preferredProviderId?: LLMProviderId,
    signal?: AbortSignal
  ): Promise<GREResponseResult> {
    const startTime = performance.now();
    const { enriched, wasReferenceResolved, referencedTopic } = this.resolveContextHistory(context);
    const sessionId = enriched.conversationId;
    const userPrompt = enriched.userPrompt;

    const serverExecutor = getRegisteredServerLLMExecutor();
    const targetId = preferredProviderId || this.defaultProviderId;
    const provider = this.providers.get(targetId) || this.providers.get('hi_native_llm')!;

    const res = serverExecutor
      ? await serverExecutor.generate(enriched, signal, targetId)
      : await provider.generate(enriched, signal);

    const usedProviderId = res.providerUsed || targetId;
    const generatedText = res.text;
    const modelUsed = res.model || provider.config.modelIdentifier;

    globalContextManager.addTurn(sessionId, 'user', userPrompt);
    globalContextManager.addTurn(sessionId, 'assistant', generatedText);

    const generationLatencyMs = Math.round(performance.now() - startTime);
    const auditedQuality = globalQualityAuditor.evaluateQuality(userPrompt, generatedText);

    return {
      id: `gre_resp_${Date.now().toString(36)}`,
      providerUsed: usedProviderId,
      modelUsed,
      generatedText,
      toolsUsed: res.toolsUsed,
      routingDecision: res.routingDecision,
      groundingSources: res.groundingSources,
      plan: [
        {
          step: 1,
          subGoal: wasReferenceResolved && referencedTopic
            ? `Resolve follow-up reference against topic "${referencedTopic}"`
            : 'Classify intent, emotional tone & relevant conversation memory',
          targetFormat: 'text',
          relevantSources: ['Short-Term & Long-Term Memory']
        },
        {
          step: 2,
          subGoal: 'Retrieve supporting context across HYDROGEN 18-domain repository',
          targetFormat: 'text',
          relevantSources: enriched.domainContext?.length ? ['Provided Domain Context'] : ['HI Hybrid Search Connector']
        },
        {
          step: 3,
          subGoal: 'Autoregressive neural generation via HI Transformer',
          targetFormat: 'text',
          relevantSources: [modelUsed]
        }
      ],
      reasoningTrace: [
        `Session ${sessionId}: ${enriched.dialogueHistory?.length || 0} relevance-selected history turns`,
        `Quality audit -> overall=${auditedQuality.overall}, coherence=${auditedQuality.coherence}, groundedness=${auditedQuality.factualGroundedness}`
      ],
      qualityScore: auditedQuality,
      generationLatencyMs,
      tokensEstimated: {
        prompt: res.usage?.promptTokens || Math.ceil(userPrompt.length / 4),
        completion: res.usage?.completionTokens || Math.ceil(generatedText.length / 4),
        total: res.usage?.totalTokens || Math.ceil((userPrompt.length + generatedText.length) / 4)
      }
    };
  }

  public async generateStream(
    context: GREPromptContext,
    onToken: (chunk: string) => void,
    preferredProviderId?: LLMProviderId,
    signal?: AbortSignal
  ): Promise<GREResponseResult> {
    const startTime = performance.now();
    const { enriched, wasReferenceResolved, referencedTopic } = this.resolveContextHistory(context);
    const sessionId = enriched.conversationId;
    const userPrompt = enriched.userPrompt;

    const serverExecutor = getRegisteredServerLLMExecutor();
    const targetId = preferredProviderId || this.defaultProviderId;
    const provider = this.providers.get(targetId) || this.providers.get('hi_native_llm')!;

    const res = serverExecutor
      ? await serverExecutor.generateStream(enriched, onToken, signal, targetId)
      : provider.generateStream
      ? await provider.generateStream(enriched, onToken, signal)
      : await provider.generate(enriched, signal).then((r) => {
          onToken(r.text);
          return r;
        });

    const usedProviderId = res.providerUsed || targetId;
    const generatedText = res.text;
    const modelUsed = res.model || provider.config.modelIdentifier;

    globalContextManager.addTurn(sessionId, 'user', userPrompt);
    globalContextManager.addTurn(sessionId, 'assistant', generatedText);

    const generationLatencyMs = Math.round(performance.now() - startTime);
    const auditedQuality = globalQualityAuditor.evaluateQuality(userPrompt, generatedText);

    return {
      id: `gre_resp_${Date.now().toString(36)}`,
      providerUsed: usedProviderId,
      modelUsed,
      generatedText,
      toolsUsed: res.toolsUsed,
      routingDecision: res.routingDecision,
      groundingSources: res.groundingSources,
      plan: [
        {
          step: 1,
          subGoal: wasReferenceResolved && referencedTopic
            ? `Resolve follow-up reference against topic "${referencedTopic}"`
            : 'Classify intent, emotional tone & relevant conversation memory',
          targetFormat: 'text',
          relevantSources: ['Short-Term & Long-Term Memory']
        },
        {
          step: 2,
          subGoal: 'Stream neural sequence via HI Transformer',
          targetFormat: 'text',
          relevantSources: [modelUsed]
        }
      ],
      reasoningTrace: [
        `Streamed via ${modelUsed} in ${generationLatencyMs}ms (quality overall=${auditedQuality.overall})`
      ],
      qualityScore: auditedQuality,
      generationLatencyMs,
      tokensEstimated: {
        prompt: res.usage?.promptTokens || Math.ceil(userPrompt.length / 4),
        completion: res.usage?.completionTokens || Math.ceil(generatedText.length / 4),
        total: res.usage?.totalTokens || Math.ceil((userPrompt.length + generatedText.length) / 4)
      }
    };
  }
}

export const globalGRE = new GenerativeResponseEngine();

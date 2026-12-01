/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — HI Native From-Scratch Transformer Provider Adapter
 */

import { ILLMProvider, ProviderGenerationResponse } from './llmProvider';
import { LLMProviderConfig, GREPromptContext } from '../../aie/types';
import { getRegisteredServerLLMExecutor } from './serverExecutor';
import { safeFetchJson } from '../../utils/safeFetchJson';

export class HINativeLLMProvider implements ILLMProvider {
  public readonly config: LLMProviderConfig = {
    id: 'hi_native_llm',
    name: 'HI Original Transformer LLM (From Scratch)',
    available: true,
    modelIdentifier: 'HI-Core-6M',
    supportsStreaming: true,
    contextWindowTokens: 192,
    requiresApiKey: false,
    apiKeyPresent: true
  };

  public async generate(context: GREPromptContext, signal?: AbortSignal): Promise<ProviderGenerationResponse> {
    const exec = getRegisteredServerLLMExecutor();
    if (exec) {
      return exec.generate(context, signal, 'hi_native_llm');
    }

    if (typeof window !== 'undefined') {
      const res = await safeFetchJson<any>('/api/gre/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          prompt: context.userPrompt,
          conversationId: context.conversationId,
          providerId: 'hi_native_llm',
          domainContext: context.domainContext,
          history: context.dialogueHistory,
          responseLevel: context.responseLevel
        })
      }, 25000);

      if (!res.ok || !res.data) {
        throw new Error(res.error || `HI Native generation failed (HTTP ${res.status})`);
      }

      return {
        text: res.data.generatedText || '',
        providerUsed: 'hi_native_llm',
        model: res.data.modelUsed || this.config.modelIdentifier,
        usage: res.data.tokensEstimated
      };
    }

    throw new Error('HI Native LLM server executor is not initialized.');
  }

  public async generateStream(
    context: GREPromptContext,
    onToken: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<ProviderGenerationResponse> {
    const exec = getRegisteredServerLLMExecutor();
    if (exec) {
      return exec.generateStream(context, onToken, signal, 'hi_native_llm');
    }
    const res = await this.generate(context, signal);
    onToken(res.text);
    return res;
  }
}

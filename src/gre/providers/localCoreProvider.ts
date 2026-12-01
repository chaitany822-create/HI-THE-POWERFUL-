/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Offline Fallback Provider Adapter
 * Used only if explicitly selected when offline. Contains no hardcoded Q&A templates.
 */

import { ILLMProvider, ProviderGenerationResponse } from './llmProvider';
import { LLMProviderConfig, GREPromptContext } from '../../aie/types';

export class LocalCoreProvider implements ILLMProvider {
  public readonly config: LLMProviderConfig = {
    id: 'hi_local_core',
    name: 'HI Offline Core',
    available: true,
    modelIdentifier: 'hi-offline-core',
    supportsStreaming: true,
    contextWindowTokens: 32768,
    requiresApiKey: false,
    apiKeyPresent: true
  };

  public async generate(_context: GREPromptContext): Promise<ProviderGenerationResponse> {
    throw new Error('Offline core cannot generate live AI responses. Please use the primary generative engine.');
  }

  public async generateStream(
    context: GREPromptContext,
    onToken: (chunk: string) => void
  ): Promise<ProviderGenerationResponse> {
    return this.generate(context);
  }
}

export const globalLocalCoreProvider = new LocalCoreProvider();

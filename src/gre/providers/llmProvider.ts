/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Generative Response Engine — Unified Provider Interface
 */

import { LLMProviderConfig, GREPromptContext, LLMProviderId, ToolExecutionRecord } from '../../aie/types';

export interface ProviderGenerationResponse {
  text: string;
  model: string;
  providerUsed?: LLMProviderId;
  toolsUsed?: ToolExecutionRecord[];
  routingDecision?: string;
  groundingSources?: { title: string; url: string; snippet?: string }[];
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  rawResponse?: any;
}

export interface ILLMProvider {
  readonly config: LLMProviderConfig;
  generate(context: GREPromptContext, signal?: AbortSignal): Promise<ProviderGenerationResponse>;
  generateStream?(
    context: GREPromptContext,
    onToken: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<ProviderGenerationResponse>;
}

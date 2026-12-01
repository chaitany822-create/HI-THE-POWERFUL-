/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Server-Side LLM Execution Registry
 */

import { ProviderGenerationResponse } from './llmProvider';
import { GREPromptContext, LLMProviderId } from '../../aie/types';

export interface ServerLLMExecutor {
  generate(
    context: GREPromptContext,
    signal?: AbortSignal,
    preferredProviderId?: LLMProviderId
  ): Promise<ProviderGenerationResponse>;
  generateStream(
    context: GREPromptContext,
    onToken: (chunk: string) => void,
    signal?: AbortSignal,
    preferredProviderId?: LLMProviderId
  ): Promise<ProviderGenerationResponse>;
}

let registeredServerExecutor: ServerLLMExecutor | null = null;

export function registerServerLLMExecutor(executor: ServerLLMExecutor): void {
  registeredServerExecutor = executor;
}

export function getRegisteredServerLLMExecutor(): ServerLLMExecutor | null {
  return registeredServerExecutor;
}

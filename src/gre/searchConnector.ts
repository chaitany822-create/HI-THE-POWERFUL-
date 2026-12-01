/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Generative Response Engine — Search Connector
 * High-performance connector interfacing HI Open Search Engine with HI GRE.
 */

import { globalSearchPipeline } from '../engine/pipeline/searchPipeline';
import { UnifiedPipelineResult, DocumentType, SearchFilter, SearchMode } from '../engine/types';

export type { SearchMode };

export interface SearchConnectorQueryOptions {
  mode?: SearchMode;
  maxResults?: number;
  filter?: SearchFilter;
  conversationContext?: string[];
}

export interface SearchConnectorResult {
  pipelineResult: UnifiedPipelineResult;
  searchMode: SearchMode;
  executionTimeMs: number;
}

export class SearchConnector {
  /**
   * Query the HI Open Search Engine on behalf of GRE
   */
  public async querySearchEngine(
    query: string,
    options: SearchConnectorQueryOptions = {}
  ): Promise<SearchConnectorResult> {
    const startTime = performance.now();
    const mode = options.mode || 'web';

    let requestedType: DocumentType | 'all' = 'all';
    if (mode === 'image') requestedType = 'image';
    else if (mode === 'academic') requestedType = 'academic';
    else if (mode === 'research') requestedType = 'research';
    else if (mode === 'news' || mode === 'realtime') requestedType = 'news';
    else if (mode === 'wikipedia') requestedType = 'wikipedia';
    else if (mode === 'google') requestedType = 'google';
    else if (mode === 'web') requestedType = 'all';

    const pipelineResult = await globalSearchPipeline.execute(query, options.filter, requestedType);
    const executionTimeMs = Math.round(performance.now() - startTime);

    return {
      pipelineResult,
      searchMode: mode,
      executionTimeMs
    };
  }
}

export const globalSearchConnector = new SearchConnector();

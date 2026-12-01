/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Client service for HI Discovery — Multi-Source Image Discovery & Vision Understanding
 */

import { safeFetchJson } from '../utils/safeFetchJson';
import type {
  DiscoverySearchResponse,
  DiscoverySearchOptions,
  VisionAnalysisResult,
  VisionComparisonResult
} from '../server/discoveryService';

export type {
  DiscoveryImageItem,
  DiscoveryProviderStatus,
  DiscoverySearchResponse,
  DiscoverySearchOptions,
  VisionAnalysisResult,
  VisionComparisonResult
} from '../server/discoveryService';

export const discoveryClient = {
  async searchImages(query: string, options: DiscoverySearchOptions = {}): Promise<DiscoverySearchResponse> {
    const res = await safeFetchJson<DiscoverySearchResponse>(
      '/api/discovery/search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, ...options })
      },
      16000
    );
    if (!res.ok || !res.data) {
      throw new Error(res.error || `Discovery image search failed (HTTP ${res.status})`);
    }
    return res.data;
  },

  async getStatus(): Promise<{
    visionModelAvailable: boolean;
    providers: Array<{ id: string; name: string; configured: boolean; keyless: boolean }>;
  }> {
    const res = await safeFetchJson<any>('/api/discovery/status', {}, 6000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Unable to inspect Discovery provider status');
    }
    return res.data;
  },

  async analyzeImage(params: {
    imageUrl?: string;
    imageDataUrl?: string;
    title?: string;
    question?: string;
  }): Promise<VisionAnalysisResult> {
    const res = await safeFetchJson<VisionAnalysisResult>(
      '/api/discovery/vision/analyze',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      },
      26000
    );
    if (!res.ok || !res.data) {
      throw new Error(res.error || `Visual analysis failed (HTTP ${res.status})`);
    }
    return res.data;
  },

  async compareImages(params: {
    imageA: { imageUrl?: string; imageDataUrl?: string; title?: string };
    imageB: { imageUrl?: string; imageDataUrl?: string; title?: string };
  }): Promise<VisionComparisonResult> {
    const res = await safeFetchJson<VisionComparisonResult>(
      '/api/discovery/vision/compare',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      },
      28000
    );
    if (!res.ok || !res.data) {
      throw new Error(res.error || `Visual comparison failed (HTTP ${res.status})`);
    }
    return res.data;
  }
};

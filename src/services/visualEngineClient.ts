/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Visual Imagination — Frontend Unified Client Adapter (Zero Gemini)
 * Shared across HI Chat, HI Code, HI Discovery, Education/Studio, and Visual Imagination Studio.
 */

import { safeFetchJson } from '../utils/safeFetchJson';
import type {
  ReferenceConditionMode,
  VisualAspectRatio,
  VisualEditOperation,
  VisualEvaluationCritique,
  VisualGenerationResult,
  VisualImageSize,
  VisualProviderId,
  VisualProviderInfo,
  VisualScenePlan,
  VisualStyleTreatment
} from '../server/visualEngineService';
import type { NativeModelReport } from '../server/hiNativeMicroDiff';
import type { VisualCategory, VisualEvaluationSample, VisualStyleMode } from '../server/visualEvaluationDataset';

export type {
  VisualProviderId,
  VisualProviderInfo,
  VisualAspectRatio,
  VisualImageSize,
  VisualStyleMode,
  VisualStyleTreatment,
  VisualScenePlan,
  VisualEvaluationCritique,
  VisualGenerationResult,
  VisualEditOperation,
  ReferenceConditionMode,
  NativeModelReport,
  VisualCategory,
  VisualEvaluationSample
};

export interface VisualProvidersPayload {
  providers: VisualProviderInfo[];
  defaultProvider: VisualProviderId;
  hfConfigured: boolean;
  sdWebUiConfigured: boolean;
  geminiIsolatedInVisualStudio: boolean;
  nativeModel: NativeModelReport;
}

class VisualEngineClient {
  public async getProvidersStatus(): Promise<VisualProvidersPayload> {
    const res = await safeFetchJson<VisualProvidersPayload>('/api/visual/providers', {}, 8000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Failed to inspect Visual Imagination models.');
    }
    return res.data;
  }

  public async planScene(
    prompt: string,
    styleMode: VisualStyleMode = 'photorealistic',
    useLlmEnhancer = false,
    styleTreatment?: string
  ): Promise<VisualScenePlan> {
    const res = await safeFetchJson<VisualScenePlan>('/api/visual/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, styleMode, useLlmEnhancer, styleTreatment })
    }, 15000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Scene composition planning failed.');
    }
    return res.data;
  }

  public async generate(params: {
    prompt: string;
    provider?: VisualProviderId;
    styleMode?: VisualStyleMode;
    styleTreatment?: string;
    aspectRatio?: VisualAspectRatio;
    imageSize?: VisualImageSize;
    sessionId?: string;
    referenceImageDataUrl?: string;
    referenceImageUrl?: string;
    referenceMode?: ReferenceConditionMode;
    seed?: number;
    useVisionCorePlanner?: boolean;
    useSearchGrounding?: boolean;
    autoEvaluate?: boolean;
    autoOptimizeOnFailure?: boolean;
    moduleOrigin?: string;
  }): Promise<VisualGenerationResult> {
    const res = await safeFetchJson<VisualGenerationResult>('/api/visual/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    }, 60000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Image generation failed.');
    }
    return res.data;
  }

  public async edit(params: {
    instruction: string;
    operation?: VisualEditOperation;
    sourceImageDataUrl?: string;
    sourceImageUrl?: string;
    maskImageDataUrl?: string;
    sessionId?: string;
    provider?: VisualProviderId;
    styleMode?: VisualStyleMode;
    styleTreatment?: string;
    aspectRatio?: VisualAspectRatio;
    imageSize?: VisualImageSize;
    moduleOrigin?: string;
  }): Promise<VisualGenerationResult> {
    const res = await safeFetchJson<VisualGenerationResult>('/api/visual/edit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    }, 60000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Image editing failed.');
    }
    return res.data;
  }

  public async evaluateImage(params: {
    imageDataUrl: string;
    originalPrompt: string;
    styleMode?: VisualStyleMode;
    expectedObjects?: string[];
  }): Promise<VisualEvaluationCritique> {
    const res = await safeFetchJson<VisualEvaluationCritique>('/api/visual/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    }, 30000);
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Visual quality evaluation failed.');
    }
    return res.data;
  }

  public async getDataset(category: VisualCategory | 'all' = 'all', limit = 16, offset = 0) {
    const params = new URLSearchParams({
      category,
      limit: String(limit),
      offset: String(offset)
    });
    const res = await safeFetchJson<any>(`/api/visual/dataset?${params.toString()}`, {}, 8000);
    if (!res.ok || !res.data) throw new Error(res.error || 'Dataset load failed.');
    return res.data;
  }

  public async runConditioning560Audit() {
    const res = await safeFetchJson<any>('/api/visual/evaluate-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'conditioning_560' })
    }, 20000);
    if (!res.ok || !res.data) throw new Error(res.error || 'Conditioning audit failed.');
    return res.data;
  }

  public async runLiveRegressionSample(params: {
    sampleCount?: number;
    category?: VisualCategory | 'all';
    provider?: VisualProviderId;
    autoOptimizeFailures?: boolean;
  }) {
    const res = await safeFetchJson<any>('/api/visual/evaluate-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'live_image_eval',
        includePreviews: true,
        ...params
      })
    }, 180000);
    if (!res.ok || !res.data) throw new Error(res.error || 'Live visual regression failed.');
    return res.data;
  }

  public async trainNativeMicroDiff(epochs = 12) {
    const res = await safeFetchJson<NativeModelReport>('/api/visual/native/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epochs })
    }, 30000);
    if (!res.ok || !res.data) throw new Error(res.error || 'Native MicroDiff training failed.');
    return res.data;
  }

  public async getModelRegistry() {
    const res = await safeFetchJson<any>('/api/visual/registry', {}, 10000);
    if (!res.ok || !res.data) throw new Error(res.error || 'Failed to load visual model registry.');
    return res.data;
  }

  public async getGovernanceAudit() {
    const res = await safeFetchJson<any>('/api/visual/governance-audit', {}, 10000);
    if (!res.ok || !res.data) throw new Error(res.error || 'Failed to run dataset governance audit.');
    return res.data;
  }

  public async runDiversity10Benchmark() {
    const res = await safeFetchJson<any>('/api/visual/diversity-10', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, 180000);
    if (!res.ok || !res.data) throw new Error(res.error || '10-prompt visual diversity benchmark failed.');
    return res.data;
  }
}

export const visualEngineClient = new VisualEngineClient();

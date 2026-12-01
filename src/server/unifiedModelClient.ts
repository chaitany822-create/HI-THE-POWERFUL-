/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 — Unified Independent Model Diagnostics & Typed Error Layer
 *
 * Strictly zero external Gemini / @google/genai / OpenAI dependencies.
 * All diagnostics report exclusively on HI's independent CPU Transformer,
 * sparse MoE, symbolic solvers, and visual engines.
 */

import { globalHINativeTrainer } from './hiNativeTrainingService';

export type EngineErrorCategory =
  | 'AUTH_FAILURE'
  | 'RATE_LIMITED'
  | 'MODEL_UNAVAILABLE'
  | 'TIMEOUT'
  | 'SEARCH_FAILURE'
  | 'RETRIEVAL_FAILURE'
  | 'UNSUPPORTED_OPERATION'
  | 'INVALID_INPUT'
  | 'INTERNAL_ERROR';

export class EngineDiagnosticError extends Error {
  public readonly category: EngineErrorCategory;
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, any>;

  constructor(params: {
    message: string;
    category: EngineErrorCategory;
    statusCode?: number;
    code?: string;
    details?: Record<string, any>;
  }) {
    super(params.message);
    this.name = 'EngineDiagnosticError';
    this.category = params.category;
    this.statusCode = params.statusCode ?? 502;
    this.code = params.code ?? params.category;
    this.details = params.details;
  }
}

export async function getUnifiedModelDiagnostics(): Promise<{
  configured: boolean;
  geminiExcluded: boolean;
  activeModel: string;
  candidateModels: string[];
  healthyModels: string[];
  cooldownModels: Array<{ model: string; category: EngineErrorCategory; reason: string; retryInSec: number }>;
  discoveredModels: string[];
}> {
  const status = globalHINativeTrainer.getStatusReport();
  const modelName = status.architecture?.modelName || 'HI-Micro-Native';
  const checkpoint = status.activeCheckpointId || 'native';
  const activeLabel = status.modelReady ? `${modelName} (${checkpoint})` : `${modelName} (Neuro-Symbolic Fallback)`;

  return {
    configured: true,
    geminiExcluded: true,
    activeModel: activeLabel,
    candidateModels: [modelName, 'HI-Neuro-Symbolic-Orchestrator', 'HI-Deterministic-Math-Physics'],
    healthyModels: [activeLabel],
    cooldownModels: [],
    discoveredModels: [modelName]
  };
}

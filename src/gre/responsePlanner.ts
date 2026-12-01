/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Response Planning & Reasoning Coordinator
 */

import { ResponsePlanStep } from '../aie/types';

export class ResponsePlanner {
  /**
   * Decompose user prompt into structured sequential response plan
   */
  public planResponse(userPrompt: string): {
    plan: ResponsePlanStep[];
    reasoningTrace: string[];
    primaryGoal: string;
    detectedModality: 'text' | 'code' | 'multimodal' | 'structured_data';
  } {
    const lower = userPrompt.toLowerCase();
    const plan: ResponsePlanStep[] = [];
    const reasoningTrace: string[] = [];

    reasoningTrace.push(`[Step 0: Context Ingestion] Parsing semantic intent for prompt: "${userPrompt.slice(0, 60)}..."`);

    let detectedModality: 'text' | 'code' | 'multimodal' | 'structured_data' = 'text';
    if (lower.includes('code') || lower.includes('function') || lower.includes('implement') || lower.includes('script')) {
      detectedModality = 'code';
    } else if (lower.includes('table') || lower.includes('json') || lower.includes('schema') || lower.includes('benchmark')) {
      detectedModality = 'structured_data';
    } else if (lower.includes('image') || lower.includes('vision') || lower.includes('audio') || lower.includes('multimodal')) {
      detectedModality = 'multimodal';
    }

    reasoningTrace.push(`[Step 1: Modality Determination] Selected primary target format: ${detectedModality}`);

    // Build plan steps
    plan.push({
      step: 1,
      subGoal: 'Establish theoretical context and core definitions',
      targetFormat: 'text',
      relevantSources: ['Foundational Scientific Literature', 'Domain Invariants']
    });

    if (lower.includes('compare') || lower.includes('vs') || lower.includes('contrast')) {
      plan.push({
        step: 2,
        subGoal: 'Construct comparative metric matrix between paradigms',
        targetFormat: 'table',
        relevantSources: ['Empirical Benchmark Repositories']
      });
      reasoningTrace.push('[Step 2: Comparative Branching] Query contains comparative intent; injected tabular comparison stage.');
    } else if (detectedModality === 'code') {
      plan.push({
        step: 2,
        subGoal: 'Design and synthesize executable implementation code',
        targetFormat: 'code',
        relevantSources: ['Language Specifications', 'Algorithmic Primitives']
      });
      reasoningTrace.push('[Step 2: Code Synthesis Branch] Injected code generation and syntax validation stage.');
    } else {
      plan.push({
        step: 2,
        subGoal: 'Elaborate mechanism details, architecture, and operational principles',
        targetFormat: 'text',
        relevantSources: ['Technical Specifications', 'Peer-Reviewed Articles']
      });
    }

    plan.push({
      step: plan.length + 1,
      subGoal: 'Summarize implications, trade-offs, and verification considerations',
      targetFormat: 'text',
      relevantSources: ['HI PARDA Verification Protocol']
    });

    reasoningTrace.push(`[Step 3: Plan Finalization] Compiled ${plan.length}-stage coordinated execution plan.`);

    return {
      plan,
      reasoningTrace,
      primaryGoal: `Generate comprehensive ${detectedModality} response addressing user inquiry`,
      detectedModality
    };
  }
}

export const globalResponsePlanner = new ResponsePlanner();

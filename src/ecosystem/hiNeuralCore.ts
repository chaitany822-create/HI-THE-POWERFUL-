/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI-NEURAL CORE — Shared Computational Neural & Memory Foundation (Part 5)
 *
 * Unifies:
 *   1. MoE-style Specialist Gating Network (selects 1..4 relevant specialists among HI-01..HI-20)
 *   2. Working Memory Buffer & Conversation Memory Bridge (ContextManager)
 *   3. Sparse Semantic Cosine Reranker for Local Passages
 *   4. Task Planner & Sub-Goal Decomposition
 *   5. Bridge to HI Native Transformer Weights (`HINativeTransformerLM` when registered on server)
 *   6. Self-Evaluation & Honest Non-Conscious Computational Disclosure
 */

import { globalContextManager } from '../gre/contextManager';
import {
  HI_SPECIALIST_SYSTEMS,
  scoreSpecialistDomainMatch,
  SpecialistId
} from './hiSpecialists';

export interface NeuralGateDecision {
  selectedSpecialists: Array<{ specialistId: SpecialistId; codeName: string; gateWeight: number }>;
  allScoresCount: number;
  gateEntropy: number;
  routingRationale: string;
}

export interface NeuralInferenceHook {
  isReady: () => boolean;
  getModelSummary: () => { modelName: string | null; parameterCount: number; vocabSize: number; contextLength: number };
  infer: (prompt: string, maxTokens?: number) => { text: string; modelName: string; parameterCount: number; tokensPerSec: number } | null;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'are', 'was', 'what', 'how', 'why', 'when', 'where', 'who'
]);

function termFreqMap(text: string): Map<string, number> {
  const m = new Map<string, number>();
  const words = (text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  for (const w of words) m.set(w, (m.get(w) || 0) + 1);
  return m;
}

function cosineSimilarityTF(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of a.entries()) {
    normA += v * v;
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  for (const v of b.values()) normB += v * v;
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export class HINeuralCoreEngine {
  private workingMemoryRing: Array<{ timestamp: string; query: string; specialists: SpecialistId[] }> = [];
  private inferenceHook: NeuralInferenceHook | null = null;

  public readonly computationalDisclosure =
    'HI Neural Core is a computational neural-and-symbolic software engine executing statistical Transformer inference alongside deterministic tools; it is not conscious, has no biological mind, and strictly relies on verified local retrieval for encyclopedic facts.';

  public bindNativeInferenceHook(hook: NeuralInferenceHook): void {
    this.inferenceHook = hook;
  }

  /**
   * MoE-style top-K gating: selects ONLY domain-relevant specialists (typically 1–4, max 4)
   * rather than broadcasting blindly to all 20 systems.
   */
  public gateSpecialists(query: string, maxActive = 4): NeuralGateDecision {
    const scored = HI_SPECIALIST_SYSTEMS.map((spec) => ({
      spec,
      rawScore: scoreSpecialistDomainMatch(spec, query)
    })).sort((a, b) => b.rawScore - a.rawScore);

    // Always select primary match; add secondary matches exceeding meaningful threshold
    const topRaw = scored[0]?.rawScore || 0;
    const picked = scored.filter((item, idx) => {
      if (idx === 0) return true;
      if (idx >= maxActive) return false;
      if (item.rawScore >= 1.2) return true;
      return topRaw > 0 && item.rawScore >= Math.max(0.8, topRaw * 0.42);
    });

    // Softmax normalization over picked specialists
    const maxVal = picked[0]?.rawScore || 0;
    const exps = picked.map((p) => Math.exp(Math.min(10, p.rawScore - maxVal)));
    const sumExp = exps.reduce((s, v) => s + v, 0) || 1;
    const probs = exps.map((e) => e / sumExp);
    const gateEntropy = -probs.reduce((s, p) => s + (p > 0 ? p * Math.log2(p) : 0), 0);

    const selectedSpecialists = picked.map((p, idx) => ({
      specialistId: p.spec.id,
      codeName: p.spec.codeName,
      gateWeight: Number(probs[idx].toFixed(3))
    }));

    // Check explicit cross-disciplinary affinity boost (e.g., Quantum Computing -> HI-03 + HI-02 + HI-07 + HI-08)
    const lowerQ = query.toLowerCase();
    if (/quantum computing/i.test(lowerQ)) {
      const qcTuple: SpecialistId[] = ['HI-03', 'HI-07', 'HI-02', 'HI-08'];
      const present = new Set(selectedSpecialists.map((s) => s.specialistId));
      for (const sid of qcTuple) {
        if (!present.has(sid) && selectedSpecialists.length < 4) {
          const def = HI_SPECIALIST_SYSTEMS.find((s) => s.id === sid)!;
          selectedSpecialists.push({ specialistId: def.id, codeName: def.codeName, gateWeight: 0.18 });
        }
      }
    }

    this.workingMemoryRing.unshift({
      timestamp: new Date().toISOString(),
      query: query.slice(0, 120),
      specialists: selectedSpecialists.map((s) => s.specialistId)
    });
    if (this.workingMemoryRing.length > 24) this.workingMemoryRing.pop();

    return {
      selectedSpecialists,
      allScoresCount: HI_SPECIALIST_SYSTEMS.length,
      gateEntropy: Number(gateEntropy.toFixed(3)),
      routingRationale:
        selectedSpecialists.length === 1 && topRaw === 0
          ? `Defaulted to primary generalist specialist ${selectedSpecialists[0].codeName} (low domain-specific signal).`
          : `Sparse MoE gating activated ${selectedSpecialists.length}/${HI_SPECIALIST_SYSTEMS.length} specialists (${selectedSpecialists.map((s) => `${s.codeName}:${s.gateWeight}`).join(', ')}).`
    };
  }

  public decomposeTask(query: string, selectedIds: SpecialistId[]): string[] {
    return [
      `1. Context & Memory Resolution: Resolve pronouns/follow-ups from session memory.`,
      `2. Sparse Specialist Routing: Dispatch exclusively to [${selectedIds.join(', ')}].`,
      `3. Computational & Vault Execution: Run exact domain engines + isolated local Vault passages.`,
      `4. Neural Core Synthesis & Verification Audit: Cross-check outputs against checksums, math bounds & citations.`
    ];
  }

  public rerankPassages<T extends { title: string; excerpt: string }>(query: string, passages: T[]): Array<T & { semanticRerankScore: number }> {
    const qVec = termFreqMap(query);
    return passages
      .map((p) => {
        const sim = cosineSimilarityTF(qVec, termFreqMap(`${p.title} ${p.excerpt}`));
        return { ...p, semanticRerankScore: Number(sim.toFixed(4)) };
      })
      .sort((a, b) => b.semanticRerankScore - a.semanticRerankScore);
  }

  public runOptionalTransformerPass(prompt: string, maxTokens = 44): {
    executed: boolean;
    modelName: string | null;
    parameterCount: number;
    generatedSnippet: string;
    tokensPerSec: number;
  } {
    if (!this.inferenceHook || !this.inferenceHook.isReady()) {
      return {
        executed: false,
        modelName: null,
        parameterCount: 0,
        generatedSnippet: '',
        tokensPerSec: 0
      };
    }
    const out = this.inferenceHook.infer(prompt, maxTokens);
    if (!out) {
      return {
        executed: false,
        modelName: null,
        parameterCount: 0,
        generatedSnippet: '',
        tokensPerSec: 0
      };
    }
    const cleaned = out.text.replace(/<\|(?:bos|eos|pad|sys|user|hi|sep)\|>/gi, ' ').replace(/\s+/g, ' ').trim();
    return {
      executed: true,
      modelName: out.modelName,
      parameterCount: out.parameterCount,
      generatedSnippet: cleaned,
      tokensPerSec: out.tokensPerSec
    };
  }

  public getDiagnostics() {
    const hookSummary = this.inferenceHook?.getModelSummary() || {
      modelName: null,
      parameterCount: 0,
      vocabSize: 0,
      contextLength: 0
    };
    return {
      neuralWeightsReady: Boolean(this.inferenceHook?.isReady()),
      ...hookSummary,
      workingMemoryDepth: this.workingMemoryRing.length,
      recentWorkingMemory: this.workingMemoryRing.slice(0, 6),
      computationalDisclosure: this.computationalDisclosure
    };
  }

  public resolveConversationQuery(sessionId: string, prompt: string) {
    return globalContextManager.resolveFollowUpQuery(sessionId, prompt);
  }
}

export const globalHINeuralCore = new HINeuralCoreEngine();

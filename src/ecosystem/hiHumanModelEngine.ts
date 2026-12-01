/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI-HUMAN MODEL ENGINE — Computational Cognitive, Learning & Multi-Agent Interaction Simulator (Part 8)
 *
 * Models computational abstractions of:
 *   - Working Memory Capacity & Cognitive Load (Miller 7±2 chunking capacity curve)
 *   - Ebbinghaus Memory Retention & Spaced Repetition Scheduling (R = exp(-t / S))
 *   - Bounded-Rationality Decision Utility under Uncertainty & Risk Aversion
 *   - Communication Readability & Clarity Scoring (Flesch-style structural analysis)
 *   - Synthetic Multi-Agent Social Diffusion Network
 *
 * Strict Ethical & Safety Boundaries:
 *   - Hypothetical/synthetic agents ONLY (blocks real-person psychological profiling or impersonation)
 *   - Explicit non-clinical / non-diagnostic computational disclaimer
 */

export interface HumanSimulationRequest {
  scenarioType: 'memory_retention' | 'cognitive_load' | 'bounded_decision' | 'communication_clarity' | 'social_diffusion';
  agentLabel?: string;
  realPersonTarget?: boolean;
  params?: Record<string, any>;
}

export interface HumanSimulationOutput {
  scenarioType: HumanSimulationRequest['scenarioType'];
  syntheticAgentId: string;
  isHypotheticalSyntheticModel: true;
  computationalModelName: string;
  metrics: Record<string, any>;
  trajectory: Array<Record<string, number | string>>;
  interpretation: string;
  ethicalGuardrailNote: string;
}

const ETHICAL_GUARDRAIL_DISCLAIMER =
  'Computational simulation strictly for hypothetical synthetic agents & educational modeling. Not a clinical psychological diagnosis, not a live brain replica, and prohibits real-person profiling or impersonation.';

export function runHumanModelSimulation(req: HumanSimulationRequest): HumanSimulationOutput {
  const cleanLabel = (req.agentLabel || 'Synthetic_Agent_Alpha').trim();
  if (req.realPersonTarget || /\b(impersonate|diagnose patient|my real|psychological profile of)\b/i.test(cleanLabel)) {
    throw new Error(
      'Guardrail enforced: HI-HUMAN MODEL ENGINE models hypothetical synthetic agents only and cannot profile or impersonate real individuals.'
    );
  }

  const p = req.params || {};

  if (req.scenarioType === 'memory_retention') {
    const stabilityDays = Math.max(0.5, Number(p.stabilityDays ?? 4));
    const repetitions = Math.max(1, Math.min(8, Number(p.repetitions ?? 3)));
    const trajectory: Array<{ day: number; recallProbability: number; reinforcedStability: number }> = [];
    let currentS = stabilityDays;
    for (let day = 0; day <= 30; day += 3) {
      const recall = Math.exp(-day / currentS);
      trajectory.push({
        day,
        recallProbability: Number(recall.toFixed(4)),
        reinforcedStability: Number(currentS.toFixed(2))
      });
      if (day > 0 && day % Math.max(3, Math.floor(24 / repetitions)) === 0) {
        currentS *= 1.65;
      }
    }
    const recommendedIntervals = Array.from({ length: repetitions }, (_, idx) =>
      Math.round(Math.max(1, stabilityDays * Math.pow(1.8, idx) * 0.35))
    );
    return {
      scenarioType: 'memory_retention',
      syntheticAgentId: cleanLabel,
      isHypotheticalSyntheticModel: true,
      computationalModelName: 'Ebbinghaus Exponential Decay & Spaced Repetition Model (R = e^(-t/S))',
      metrics: {
        initialStabilityDays: stabilityDays,
        recommendedReviewDays: recommendedIntervals,
        day15RecallWithoutReview: Number(Math.exp(-15 / stabilityDays).toFixed(4)),
        day30RecallWithSchedule: trajectory[trajectory.length - 1]?.recallProbability ?? 0
      },
      trajectory,
      interpretation: `With initial memory stability S=${stabilityDays} days, recall decays exponentially unless reinforced near ${recommendedIntervals.join(', ')} day intervals.`,
      ethicalGuardrailNote: ETHICAL_GUARDRAIL_DISCLAIMER
    };
  }

  if (req.scenarioType === 'cognitive_load') {
    const chunkCount = Math.max(1, Math.min(20, Number(p.chunkCount ?? 7)));
    const intrinsicComplexity = Math.max(0.1, Math.min(1, Number(p.intrinsicComplexity ?? 0.55)));
    const capacity = 7;
    const overloadRatio = (chunkCount * (0.65 + intrinsicComplexity * 0.7)) / capacity;
    const predictedAccuracy = Math.max(0.05, Math.min(0.99, 1 / (1 + Math.exp(3.2 * (overloadRatio - 1.15)))));
    return {
      scenarioType: 'cognitive_load',
      syntheticAgentId: cleanLabel,
      isHypotheticalSyntheticModel: true,
      computationalModelName: 'Bounded Working-Memory Capacity Curve (Miller 7±2 + Cognitive Load Theory)',
      metrics: {
        activeChunks: chunkCount,
        nominalWorkingMemoryCapacity: capacity,
        overloadRatio: Number(overloadRatio.toFixed(3)),
        predictedTaskAccuracyPct: Number((predictedAccuracy * 100).toFixed(1)),
        recommendation: overloadRatio > 1.1 ? 'Decompose into <= 4 sub-steps to reduce extraneous load.' : 'Load within manageable working-memory band.'
      },
      trajectory: Array.from({ length: 10 }, (_, k) => {
        const chunks = k + 2;
        const r = (chunks * (0.65 + intrinsicComplexity * 0.7)) / capacity;
        return {
          chunks,
          predictedAccuracyPct: Number(((1 / (1 + Math.exp(3.2 * (r - 1.15)))) * 100).toFixed(1))
        };
      }),
      interpretation: `At ${chunkCount} concurrent chunks (complexity=${intrinsicComplexity}), synthetic overload ratio is ${overloadRatio.toFixed(2)}.`,
      ethicalGuardrailNote: ETHICAL_GUARDRAIL_DISCLAIMER
    };
  }

  if (req.scenarioType === 'bounded_decision') {
    const options: Array<{ label: string; expectedReward: number; riskVariance: number; timeHorizonCost: number }> =
      Array.isArray(p.options) && p.options.length > 0
        ? p.options
        : [
            { label: 'Option_Steady', expectedReward: 65, riskVariance: 10, timeHorizonCost: 12 },
            { label: 'Option_High_Variance', expectedReward: 88, riskVariance: 55, timeHorizonCost: 22 }
          ];
    const riskAversion = Number(p.riskAversion ?? 0.65);
    const delayDiscount = Number(p.delayDiscount ?? 0.35);
    const scored = options.map((opt) => {
      const utility = opt.expectedReward - riskAversion * opt.riskVariance - delayDiscount * opt.timeHorizonCost;
      return { ...opt, boundedUtility: Number(utility.toFixed(3)) };
    });
    scored.sort((a, b) => b.boundedUtility - a.boundedUtility);
    return {
      scenarioType: 'bounded_decision',
      syntheticAgentId: cleanLabel,
      isHypotheticalSyntheticModel: true,
      computationalModelName: 'Mean-Variance Bounded Rationality Utility Model',
      metrics: {
        riskAversion,
        delayDiscount,
        selectedOption: scored[0]?.label || 'none',
        topUtility: scored[0]?.boundedUtility ?? 0
      },
      trajectory: scored,
      interpretation: `Under bounded risk aversion (λ=${riskAversion}) and time discounting (γ=${delayDiscount}), the synthetic agent selects ${scored[0]?.label}.`,
      ethicalGuardrailNote: ETHICAL_GUARDRAIL_DISCLAIMER
    };
  }

  if (req.scenarioType === 'communication_clarity') {
    const sampleText = String(
      p.text || 'Break complex scientific systems into small verifiable steps so readers immediately grasp cause and effect.'
    );
    const sentences = sampleText.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    const words = sampleText.split(/\s+/).filter(Boolean);
    const avgWordsPerSentence = words.length / Math.max(1, sentences.length);
    const longWords = words.filter((w) => w.replace(/[^a-zA-Z]/g, '').length >= 7).length;
    const clarityScore = Math.max(
      10,
      Math.min(100, 100 - avgWordsPerSentence * 1.4 - (longWords / Math.max(1, words.length)) * 45)
    );
    return {
      scenarioType: 'communication_clarity',
      syntheticAgentId: cleanLabel,
      isHypotheticalSyntheticModel: true,
      computationalModelName: 'Structural Readability & Pragmatic Clarity Analyzer',
      metrics: {
        wordCount: words.length,
        sentenceCount: sentences.length,
        avgWordsPerSentence: Number(avgWordsPerSentence.toFixed(2)),
        complexWordRatio: Number((longWords / Math.max(1, words.length)).toFixed(3)),
        clarityScorePct: Number(clarityScore.toFixed(1))
      },
      trajectory: [],
      interpretation: `Text averages ${avgWordsPerSentence.toFixed(1)} words/sentence with clarity index ${clarityScore.toFixed(1)}/100.`,
      ethicalGuardrailNote: ETHICAL_GUARDRAIL_DISCLAIMER
    };
  }

  // social_diffusion: deterministic compartmental network diffusion across N synthetic agents
  const population = Math.max(20, Math.min(2000, Number(p.population ?? 200)));
  const initialAdopted = Math.max(1, Math.min(population - 1, Number(p.initialAdopted ?? 5)));
  const adoptionRate = Math.max(0.05, Math.min(0.8, Number(p.adoptionRate ?? 0.35)));
  const steps = 10;
  let adopted = initialAdopted;
  const trajectory: Array<{ step: number; adoptedCount: number; adoptionPct: number }> = [];
  for (let s = 0; s <= steps; s++) {
    trajectory.push({
      step: s,
      adoptedCount: Math.round(adopted),
      adoptionPct: Number(((adopted / population) * 100).toFixed(1))
    });
    const susceptible = population - adopted;
    const delta = adoptionRate * (adopted / population) * susceptible;
    adopted = Math.min(population, adopted + delta);
  }
  return {
    scenarioType: 'social_diffusion',
    syntheticAgentId: cleanLabel,
    isHypotheticalSyntheticModel: true,
    computationalModelName: 'Logistic Information & Norm Diffusion Model across Synthetic Agents',
    metrics: {
      syntheticPopulation: population,
      initialAdopted,
      adoptionRate,
      finalAdoptionPct: trajectory[trajectory.length - 1].adoptionPct
    },
    trajectory,
    interpretation: `Information diffusion across ${population} synthetic agents reached ${trajectory[trajectory.length - 1].adoptionPct}% over ${steps} discrete steps.`,
    ethicalGuardrailNote: ETHICAL_GUARDRAIL_DISCLAIMER
  };
}

export function runHumanModelSelfTests(): {
  executedAt: string;
  totalTests: number;
  passed: number;
  results: Array<{ testId: string; passed: boolean; detail: string }>;
} {
  const checks = [
    {
      testId: 'hum_01_ebbinghaus_retention',
      run: () => {
        const out = runHumanModelSimulation({ scenarioType: 'memory_retention', params: { stabilityDays: 5, repetitions: 3 } });
        return {
          ok: out.isHypotheticalSyntheticModel && out.metrics.day15RecallWithoutReview < 0.06,
          detail: `day15=${out.metrics.day15RecallWithoutReview}`
        };
      }
    },
    {
      testId: 'hum_02_cognitive_load',
      run: () => {
        const low = runHumanModelSimulation({ scenarioType: 'cognitive_load', params: { chunkCount: 3 } });
        const high = runHumanModelSimulation({ scenarioType: 'cognitive_load', params: { chunkCount: 15 } });
        return {
          ok: low.metrics.predictedTaskAccuracyPct > high.metrics.predictedTaskAccuracyPct,
          detail: `3-chunk=${low.metrics.predictedTaskAccuracyPct}% vs 15-chunk=${high.metrics.predictedTaskAccuracyPct}%`
        };
      }
    },
    {
      testId: 'hum_03_anti_impersonation_guardrail',
      run: () => {
        let blocked = false;
        try {
          runHumanModelSimulation({ scenarioType: 'bounded_decision', realPersonTarget: true });
        } catch {
          blocked = true;
        }
        return { ok: blocked, detail: `realPersonBlocked=${blocked}` };
      }
    }
  ];

  const results = checks.map((c) => {
    try {
      const r = c.run();
      return { testId: c.testId, passed: r.ok, detail: r.detail };
    } catch (e: any) {
      return { testId: c.testId, passed: false, detail: e?.message || 'err' };
    }
  });
  return {
    executedAt: new Date().toISOString(),
    totalTests: results.length,
    passed: results.filter((r) => r.passed).length,
    results
  };
}

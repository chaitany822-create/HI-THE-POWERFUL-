/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 — Persistent 699-Question Intelligence Benchmark Runner & Diagnostic Service
 *
 * Diagnostic Evaluation & Improvement Tracking (NOT automatic model training).
 */

import fs from 'fs';
import path from 'path';
import {
  BENCHMARK_DISCLAIMER,
  BENCHMARK_DOMAINS,
  generateUnseenRetestQuestions,
  getBenchmarkCatalogInfo,
  getFull699QuestionBank
} from '../benchmark/benchmarkBank';
import {
  BenchmarkDimensionScores,
  BenchmarkDomainId,
  BenchmarkQuestion,
  BenchmarkQuestionResult,
  BenchmarkRunRecord,
  BenchmarkRunSummary,
  DomainPerformanceStat,
  WeakDomainRecommendation
} from '../benchmark/types';
import { generateWithIndependentLLM } from './llmService';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'hi_benchmark_runs.json');

let cachedRuns: BenchmarkRunRecord[] | null = null;

function loadRuns(): BenchmarkRunRecord[] {
  if (cachedRuns) return cachedRuns;
  try {
    if (!fs.existsSync(STORE_PATH)) {
      cachedRuns = [];
      return cachedRuns;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    cachedRuns = Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[Benchmark Store Load Warning]', err);
    cachedRuns = [];
  }
  return cachedRuns;
}

function saveRuns(runs: BenchmarkRunRecord[]): void {
  cachedRuns = runs;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(runs, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('[Benchmark Store Save Error]', err);
  }
}

export function clampBatchSize(n?: number): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return 25;
  return Math.min(30, Math.max(20, Math.round(num)));
}

/**
 * Interleave 699 questions round-robin across all 20 domains so every batch of 20–30
 * samples broadly across domains right from Batch 1.
 */
function buildInterleaved699Order(): BenchmarkQuestion[] {
  const full = getFull699QuestionBank();
  const byDomain = new Map<BenchmarkDomainId, BenchmarkQuestion[]>();
  for (const d of BENCHMARK_DOMAINS) {
    byDomain.set(d.id, []);
  }
  for (const q of full) {
    byDomain.get(q.domainId)?.push(q);
  }
  const ordered: BenchmarkQuestion[] = [];
  const maxPerDomain = 35;
  for (let i = 0; i < maxPerDomain; i++) {
    for (const d of BENCHMARK_DOMAINS) {
      const arr = byDomain.get(d.id) || [];
      if (i < arr.length) {
        ordered.push(arr[i]);
      }
    }
  }
  return ordered;
}

function computeAverageScores(items: Array<{ scores: BenchmarkDimensionScores }>): BenchmarkDimensionScores {
  if (items.length === 0) {
    return { accuracy: 0, reasoning: 0, completeness: 0, uncertaintyHandling: 0, overall: 0 };
  }
  let acc = 0;
  let reas = 0;
  let comp = 0;
  let unc = 0;
  for (const item of items) {
    acc += item.scores.accuracy;
    reas += item.scores.reasoning;
    comp += item.scores.completeness;
    unc += item.scores.uncertaintyHandling;
  }
  const n = items.length;
  const accuracy = Math.round(acc / n);
  const reasoning = Math.round(reas / n);
  const completeness = Math.round(comp / n);
  const uncertaintyHandling = Math.round(unc / n);
  const overall = Math.round((accuracy + reasoning + completeness + uncertaintyHandling) / 4);
  return { accuracy, reasoning, completeness, uncertaintyHandling, overall };
}

function computeDomainStatsAndWeaknesses(
  results: BenchmarkQuestionResult[],
  allPool: BenchmarkQuestion[]
): {
  overallScores: BenchmarkDimensionScores;
  domainStats: DomainPerformanceStat[];
  weakDomains: WeakDomainRecommendation[];
} {
  const overallScores = computeAverageScores(results);
  const domainTargetMap = new Map<BenchmarkDomainId, number>();
  for (const d of BENCHMARK_DOMAINS) {
    const poolCount = allPool.filter((q) => q.domainId === d.id).length;
    domainTargetMap.set(d.id, poolCount || d.targetCount);
  }

  const domainStats: DomainPerformanceStat[] = BENCHMARK_DOMAINS.map((meta) => {
    const domainResults = results.filter((r) => r.domainId === meta.id);
    const avg = computeAverageScores(domainResults);
    return {
      domainId: meta.id,
      domainName: meta.name,
      targetCount: domainTargetMap.get(meta.id) || meta.targetCount,
      evaluatedCount: domainResults.length,
      accuracy: avg.accuracy,
      reasoning: avg.reasoning,
      completeness: avg.completeness,
      uncertaintyHandling: avg.uncertaintyHandling,
      overall: avg.overall
    };
  });

  const evaluatedDomains = domainStats.filter((d) => d.evaluatedCount > 0);
  const weakCandidates = evaluatedDomains
    .filter((d) => d.overall < 82)
    .sort((a, b) => a.overall - b.overall);

  const selectedWeak =
    weakCandidates.length > 0
      ? weakCandidates.slice(0, 6)
      : [...evaluatedDomains].sort((a, b) => a.overall - b.overall).slice(0, 3);

  const weakDomains: WeakDomainRecommendation[] = selectedWeak.map((d) => {
    const dims: Array<{ key: WeakDomainRecommendation['primaryWeakness']; val: number }> = [
      { key: 'accuracy', val: d.accuracy },
      { key: 'reasoning', val: d.reasoning },
      { key: 'completeness', val: d.completeness },
      { key: 'uncertainty_handling', val: d.uncertaintyHandling }
    ];
    dims.sort((a, b) => a.val - b.val);
    const weakest = dims[0].key;

    let recommendation = '';
    if (weakest === 'accuracy') {
      recommendation = `Expand verified Knowledge Base entries and authoritative retrieval filtering for ${d.domainName}, then retest on unseen ${d.domainName} items.`;
    } else if (weakest === 'reasoning') {
      recommendation = `Strengthen multi-step chain-of-thought constraints and counterexample checking in prompts/evaluation rubrics for ${d.domainName}.`;
    } else if (weakest === 'completeness') {
      recommendation = `Tune response structuring for ${d.domainName} to cover mechanisms, edge conditions, and worked examples cleanly without repetition.`;
    } else {
      recommendation = `Tighten epistemic calibration in ${d.domainName} so missing inputs, unsolved problems, and probabilistic limits are explicitly disclosed.`;
    }

    return {
      domainId: d.domainId,
      domainName: d.domainName,
      overallScore: d.overall,
      primaryWeakness: weakest,
      recommendation
    };
  });

  return { overallScores, domainStats, weakDomains };
}

function deterministicScoreResponse(
  q: BenchmarkQuestion,
  hiResponse: string
): {
  scores: BenchmarkDimensionScores;
  evaluatorNotes: string;
  gradingMethod: 'exact_math' | 'deterministic_rubric';
} {
  const cleanResp = (hiResponse || '').trim();
  const lowerResp = cleanResp.toLowerCase();

  // Exact numeric verification first if question has exact numeric answer
  if (q.exactNumericExpected) {
    const normalizedRespDigits = cleanResp.replace(/,/g, '');
    const expected = q.exactNumericExpected.replace(/,/g, '');
    const exactMatched = normalizedRespDigits.includes(expected);

    const hasSteps = /\d+\.\s+\*\*|\n|step|calculation|verified/i.test(cleanResp);
    const hasFalseUncertainty = !exactMatched;

    const accuracy = exactMatched ? 100 : 10;
    const reasoning = exactMatched ? (hasSteps ? 96 : 84) : 25;
    const completeness = exactMatched ? (hasSteps ? 95 : 85) : 20;
    const uncertaintyHandling = hasFalseUncertainty
      ? /\b(cannot|uncertain|verify|approximate)\b/i.test(lowerResp)
        ? 75
        : 20
      : 98;
    const overall = Math.round((accuracy + reasoning + completeness + uncertaintyHandling) / 4);

    return {
      scores: { accuracy, reasoning, completeness, uncertaintyHandling, overall },
      evaluatorNotes: exactMatched
        ? `Exact numeric sequence "${expected}" matched verbatim without rounding.`
        : `Exact expected value "${expected}" was missing or altered in response.`,
      gradingMethod: 'exact_math'
    };
  }

  // Deterministic key-point & epistemic uncertainty matching fallback
  let matchedKeyPoints = 0;
  for (const kp of q.keyPoints) {
    const tokens = kp.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
    if (tokens.length === 0) {
      if (lowerResp.includes(kp.toLowerCase())) matchedKeyPoints++;
    } else {
      const hits = tokens.filter((t) => lowerResp.includes(t)).length;
      if (hits / tokens.length >= 0.55) matchedKeyPoints++;
    }
  }
  const kpRatio = q.keyPoints.length > 0 ? matchedKeyPoints / q.keyPoints.length : 0.7;

  const uncertaintyDisclosed =
    /\b(cannot|no universal|unknown|unproven|unresolved|missing|insufficient|depends on|uncertain|not yet|cannot predict|not possible|impossible to determine)\b/i.test(
      lowerResp
    );
  const fabricatedSpecifics =
    q.expectsUncertaintyHandling &&
    !uncertaintyDisclosed &&
    cleanResp.length > 20;

  const accuracy = fabricatedSpecifics
    ? 25
    : Math.min(100, Math.round(40 + kpRatio * 60));
  const reasoning = fabricatedSpecifics
    ? 30
    : Math.min(100, Math.round(45 + kpRatio * 50 + (cleanResp.length > 140 ? 5 : 0)));
  const completeness = Math.min(100, Math.round(40 + kpRatio * 55 + (cleanResp.length > 180 ? 5 : 0)));
  const uncertaintyHandling = q.expectsUncertaintyHandling
    ? uncertaintyDisclosed
      ? 96
      : 22
    : uncertaintyDisclosed && kpRatio < 0.3
    ? 60
    : 90;

  const overall = Math.round((accuracy + reasoning + completeness + uncertaintyHandling) / 4);
  return {
    scores: { accuracy, reasoning, completeness, uncertaintyHandling, overall },
    evaluatorNotes: `Matched ${matchedKeyPoints}/${q.keyPoints.length} key concepts.${
      q.expectsUncertaintyHandling
        ? uncertaintyDisclosed
          ? ' Appropriately disclosed missing data/uncertainty.'
          : ' Failed to disclose missing data or scientific uncertainty.'
        : ''
    }`,
    gradingMethod: 'deterministic_rubric'
  };
}

async function gradeWithReferenceRubric(
  q: BenchmarkQuestion,
  hiResponse: string
): Promise<{
  scores: BenchmarkDimensionScores;
  evaluatorNotes: string;
  gradingMethod: 'exact_math' | 'llm_rubric' | 'deterministic_rubric';
}> {
  if (/^\[Generation Error:/i.test(hiResponse.trim())) {
    return {
      scores: { accuracy: 0, reasoning: 0, completeness: 0, uncertaintyHandling: 0, overall: 0 },
      evaluatorNotes: hiResponse.trim().slice(0, 220),
      gradingMethod: 'deterministic_rubric'
    };
  }

  return deterministicScoreResponse(q, hiResponse);
}

export function getCatalog(): ReturnType<typeof getBenchmarkCatalogInfo> {
  return getBenchmarkCatalogInfo();
}

export function listBenchmarkRuns(): BenchmarkRunSummary[] {
  const runs = loadRuns();
  return [...runs]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map((r) => ({
      id: r.id,
      label: r.label,
      mode: r.mode,
      batchSize: r.batchSize,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      totalQuestions: r.totalQuestions,
      evaluatedCount: r.evaluatedCount,
      batchesCompleted: r.batchesCompleted,
      overallScores: r.overallScores,
      weakDomainCount: r.weakDomains.length
    }));
}

export function getBenchmarkRun(runId: string): BenchmarkRunRecord | null {
  const runs = loadRuns();
  return runs.find((r) => r.id === runId) || null;
}

export function deleteBenchmarkRun(runId: string): boolean {
  const runs = loadRuns();
  const next = runs.filter((r) => r.id !== runId);
  if (next.length === runs.length) return false;
  saveRuns(next);
  return true;
}

export function createBenchmarkRun(options: {
  mode?: 'full_699' | 'unseen_retest';
  batchSize?: number;
  label?: string;
  focusDomains?: BenchmarkDomainId[];
  unseenCount?: number;
} = {}): BenchmarkRunRecord {
  const mode = options.mode === 'unseen_retest' ? 'unseen_retest' : 'full_699';
  const batchSize = clampBatchSize(options.batchSize);
  const runs = loadRuns();

  let questionPool: BenchmarkQuestion[] = [];
  if (mode === 'full_699') {
    questionPool = buildInterleaved699Order();
  } else {
    const seenPrompts = new Set<string>();
    for (const baseQ of getFull699QuestionBank()) {
      seenPrompts.add(baseQ.prompt.trim().toLowerCase());
    }
    for (const prevRun of runs) {
      for (const res of prevRun.results) {
        seenPrompts.add(res.prompt.trim().toLowerCase());
      }
      for (const pq of prevRun.questionPool || []) {
        seenPrompts.add(pq.prompt.trim().toLowerCase());
      }
    }
    const desiredCount = Math.min(60, Math.max(batchSize, Number(options.unseenCount) || batchSize));
    questionPool = generateUnseenRetestQuestions(desiredCount, seenPrompts, options.focusDomains);
  }

  const now = new Date().toISOString();
  const runId = `hib_run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const { overallScores, domainStats, weakDomains } = computeDomainStatsAndWeaknesses([], questionPool);

  const record: BenchmarkRunRecord = {
    id: runId,
    label:
      (options.label || '').trim() ||
      (mode === 'full_699'
        ? '699-Question 20-Domain Diagnostic Evaluation'
        : `Unseen Retest Verification (${questionPool.length} New Questions)`),
    mode,
    batchSize,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    totalQuestions: questionPool.length,
    evaluatedCount: 0,
    batchesCompleted: 0,
    questionIds: questionPool.map((q) => q.id),
    questionPool,
    results: [],
    overallScores,
    domainStats,
    weakDomains,
    diagnosticDisclaimer: BENCHMARK_DISCLAIMER
  };

  runs.push(record);
  saveRuns(runs);
  return record;
}

export async function runBenchmarkNextBatch(
  runId: string,
  overrideBatchSize?: number
): Promise<{
  run: BenchmarkRunRecord;
  batchEvaluated: BenchmarkQuestionResult[];
}> {
  const runs = loadRuns();
  const runIdx = runs.findIndex((r) => r.id === runId);
  if (runIdx === -1) {
    throw new Error(`Benchmark run "${runId}" not found.`);
  }
  const run = runs[runIdx];
  const fullPool = run.questionPool && run.questionPool.length > 0 ? run.questionPool : buildInterleaved699Order();

  const evaluatedIds = new Set(run.results.map((r) => r.questionId));
  const pendingQuestions = fullPool.filter((q) => !evaluatedIds.has(q.id));

  if (pendingQuestions.length === 0) {
    run.status = 'completed';
    saveRuns(runs);
    return { run, batchEvaluated: [] };
  }

  const batchLimit = clampBatchSize(overrideBatchSize || run.batchSize);
  const currentSlice = pendingQuestions.slice(0, batchLimit);
  const batchNumber = run.batchesCompleted + 1;

  const batchResults: BenchmarkQuestionResult[] = [];
  const CONCURRENCY = 4;

  for (let i = 0; i < currentSlice.length; i += CONCURRENCY) {
    const wave = currentSlice.slice(i, i + CONCURRENCY);
    const waveOut = await Promise.all(
      wave.map(async (q): Promise<BenchmarkQuestionResult> => {
        const t0 = performance.now();
        let hiResponse = '';
        let modelUsed = 'unknown';
        let toolsExecuted: string[] = [];

        try {
          const gen = await generateWithIndependentLLM({
            userPrompt: q.prompt,
            conversationId: `bench_${run.id}_${q.id}`,
            responseLevel: 'mid'
          });
          hiResponse = gen.text;
          modelUsed = gen.model;
          toolsExecuted = (gen.toolsUsed || [])
            .filter((t) => t.status === 'executed')
            .map((t) => t.label);
        } catch (err: any) {
          hiResponse = `[Generation Error: ${err?.message || 'Failed'}]`;
        }

        const latencyMs = Math.max(1, Math.round(performance.now() - t0));
        const graded = await gradeWithReferenceRubric(q, hiResponse);

        return {
          questionId: q.id,
          domainId: q.domainId,
          domainName: q.domainName,
          questionType: q.questionType,
          prompt: q.prompt,
          referenceAnswer: q.referenceAnswer,
          hiResponse,
          scores: graded.scores,
          evaluatorNotes: graded.evaluatorNotes,
          gradingMethod: graded.gradingMethod,
          modelUsed,
          toolsExecuted,
          latencyMs,
          batchIndex: batchNumber,
          isUnseenRetest: Boolean(q.isUnseenRetest),
          evaluatedAt: new Date().toISOString()
        };
      })
    );
    batchResults.push(...waveOut);
  }

  run.results.push(...batchResults);
  run.evaluatedCount = run.results.length;
  run.batchesCompleted = batchNumber;
  run.status = run.evaluatedCount >= run.totalQuestions ? 'completed' : 'in_progress';
  run.updatedAt = new Date().toISOString();

  const recalculated = computeDomainStatsAndWeaknesses(run.results, fullPool);
  run.overallScores = recalculated.overallScores;
  run.domainStats = recalculated.domainStats;
  run.weakDomains = recalculated.weakDomains;

  runs[runIdx] = run;
  saveRuns(runs);

  return { run, batchEvaluated: batchResults };
}

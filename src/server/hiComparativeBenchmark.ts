/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Multidimensional Cognitive Hub Comparative Benchmark Runner
 *
 * Executes deterministic, empirical comparisons across:
 *   1. Exact Instruction Compliance
 *   2. Exact Math & Matrix Algebra (with Quality-Driven Warp Router pathway pruning)
 *   3. Multiphysics RK4 & Quantum Circuit Simulation
 *   4. Inductive Sequence Pattern Generalization
 *   5. Multi-Turn Context & Follow-up Continuity
 *   6. Local Knowledge Federation + NLI Contradiction Detection
 *   7. Gemini-Free Live Online Acquisition & OFFLINE_INTELLIGENCE Guard
 *   8. Offline Image Factory Bare-Imperative Raytracing & Conversational Restraint
 *   9. Pure-TS Causal Transformer KV-Cache Token Streaming (streamNative)
 *  10. Real JSONL Corpus + Hardware-Realistic LLM Scaling Blueprint Export
 *  11. Zero-Gemini Ask AI Isolation Audit across the entire benchmark batch
 */

import fs from 'node:fs';
import path from 'node:path';
import { globalOfflineMode } from '../ecosystem/offlineModeManager';
import { generateAskAIResponse } from './askAiService';
import { analyzeUniversalVisualRequest } from './hiImageFactory';
import { globalHINativeTrainer } from './hiNativeTrainingService';
import { globalOnlineResearchEngine } from './hiOnlineResearchEngine';
import { globalProviderRoutingAudit } from './providerRoutingAudit';

export const BENCHMARK_REPORT_PATH = path.resolve(
  process.cwd(),
  'HI',
  'MANIFESTS',
  'cognitive_hub_benchmark.json'
);

export interface ComparativeBenchmarkCase {
  caseId: string;
  category: string;
  passed: boolean;
  latencyMs: number;
  pathway: string;
  warpComplexity?: string;
  metricsSummary: string;
  failureReason?: string;
}

export interface ComparativeBenchmarkReport {
  executedAt: string;
  totalCases: number;
  passed: number;
  failed: number;
  passRatePct: number;
  totalDurationMs: number;
  askAiGeminiInvocationsBefore: number;
  askAiGeminiInvocationsAfter: number;
  geminiAskAiIsolationVerified: boolean;
  runtimeDeviceLabel: string;
  nativeTransformerParams: number;
  cases: ComparativeBenchmarkCase[];
}

export async function runUnifiedComparativeBenchmark(): Promise<ComparativeBenchmarkReport> {
  const tSuite0 = performance.now();
  const auditBefore = globalProviderRoutingAudit.getTraceSummary(100);
  const cases: ComparativeBenchmarkCase[] = [];

  const runCase = async (
    caseId: string,
    category: string,
    fn: () => Promise<{
      passed: boolean;
      pathway: string;
      warpComplexity?: string;
      metricsSummary: string;
      failureReason?: string;
    }>
  ) => {
    const t0 = performance.now();
    try {
      const res = await fn();
      cases.push({
        caseId,
        category,
        passed: res.passed,
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        pathway: res.pathway,
        warpComplexity: res.warpComplexity,
        metricsSummary: res.metricsSummary,
        failureReason: res.failureReason
      });
    } catch (err: any) {
      cases.push({
        caseId,
        category,
        passed: false,
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        pathway: 'error',
        metricsSummary: '',
        failureReason: err?.message || 'Uncaught benchmark error'
      });
    }
  };

  await runCase('BM_01_EXACT_INSTRUCTION_COMPLIANCE', 'Instruction & Format Restraint', async () => {
    const r = await generateAskAIResponse({
      prompt: 'Return ONLY the exact string OK_BENCH_99',
      conversationId: 'conv_bm_01'
    });
    const ok = r.generatedText.trim() === 'OK_BENCH_99' && !r.structuredData?.visualAsset;
    return {
      passed: ok,
      pathway: r.routingDecision || 'exact_constraint',
      warpComplexity: r.structuredData?.cognitiveHub?.complexityLevel,
      metricsSummary: `exactMatch=${r.generatedText.trim() === 'OK_BENCH_99'}, noVisual=${!r.structuredData?.visualAsset}`,
      failureReason: ok ? undefined : `Unexpected output: "${r.generatedText.slice(0, 60)}"`
    };
  });

  await runCase('BM_02_EXACT_MATH_WARP_PRUNING', 'Symbolic Math & Warp Router', async () => {
    const r = await generateAskAIResponse({
      prompt: 'Compute determinant of [[2, 1], [3, 4]]',
      conversationId: 'conv_bm_02'
    });
    const skippedNeural = Boolean(
      r.toolsUsed?.some((t) => t.tool === 'llm_generator' && t.status === 'skipped')
    );
    const hasDet = /\b5\b/.test(r.generatedText);
    const hub = r.structuredData?.cognitiveHub;
    const ok = hasDet && skippedNeural && hub?.complexityLevel === 'deterministic_formal';
    return {
      passed: ok,
      pathway: hub?.dominantPathway || r.routingDecision || 'deterministic_math_physics',
      warpComplexity: hub?.complexityLevel,
      metricsSummary: `det=5(${hasDet}), warpSkippedNeuralSampling=${skippedNeural}, wormholeLinks=${hub?.wormholeLinks ?? 0}`,
      failureReason: ok ? undefined : 'Determinant=5 or Warp Router fast-path skip verification failed.'
    };
  });

  await runCase('BM_03_PHYSICS_RK4_QUANTUM_SIM', 'Physics & Quantum Simulation', async () => {
    const q = await generateAskAIResponse({
      prompt: 'Simulate a 2-qubit Bell state quantum circuit with Hadamard and CNOT',
      conversationId: 'conv_bm_03'
    });
    const hasBell = /00.*50|0\.5/i.test(q.generatedText) && /concurrence/i.test(q.generatedText);
    return {
      passed: hasBell,
      pathway: q.structuredData?.cognitiveHub?.dominantPathway || q.routingDecision || 'quantum_sim',
      warpComplexity: q.structuredData?.cognitiveHub?.complexityLevel,
      metricsSummary: `bellProb=0.5+concurrence(${hasBell})`,
      failureReason: hasBell ? undefined : 'Bell state entanglement concurrence verification failed.'
    };
  });

  await runCase('BM_04_INDUCTIVE_SEQUENCE_PATTERN', 'Inductive Pattern Generalization', async () => {
    const seq = await generateAskAIResponse({
      prompt: 'What is the next number in the sequence 2, 6, 12, 20, 30?',
      conversationId: 'conv_bm_04'
    });
    const ok = /\b42\b/.test(seq.generatedText);
    return {
      passed: ok,
      pathway: seq.routingDecision || 'pattern_generalizer',
      warpComplexity: seq.structuredData?.cognitiveHub?.complexityLevel,
      metricsSummary: `predicted42=${ok}`,
      failureReason: ok ? undefined : `Sequence failed to predict 42: ${seq.generatedText.slice(0, 80)}`
    };
  });

  await runCase('BM_05_CONTEXT_FOLLOWUP_CONTINUITY', 'Multi-Turn Conversation Memory', async () => {
    const convId = `conv_bm_05_${Date.now()}`;
    await generateAskAIResponse({
      prompt: 'What is the Lorentz factor gamma at 0.8c?',
      conversationId: convId
    });
    const follow = await generateAskAIResponse({
      prompt: 'What about at 0.6c instead?',
      conversationId: convId
    });
    const ok = /1\.25\b/.test(follow.generatedText);
    return {
      passed: ok,
      pathway: follow.routingDecision || 'context_followup',
      warpComplexity: follow.structuredData?.cognitiveHub?.complexityLevel,
      metricsSummary: `resolvedGamma(0.6c)=1.25(${ok})`,
      failureReason: ok ? undefined : `Follow-up context resolution failed: ${follow.generatedText.slice(0, 80)}`
    };
  });

  await runCase('BM_06_LOCAL_VAULT_NLI_CONTRADICTION', 'Local Knowledge & NLI Verifier', async () => {
    const r = await generateAskAIResponse({
      prompt: 'Verify claim: Speed of light in vacuum is 150000 m/s',
      conversationId: 'conv_bm_06'
    });
    const caught = /CONFLICT|contradict|299,?792,?458/i.test(r.generatedText);
    return {
      passed: caught,
      pathway: r.structuredData?.cognitiveHub?.dominantPathway || r.routingDecision || 'federated_local_vault',
      warpComplexity: r.structuredData?.cognitiveHub?.complexityLevel,
      metricsSummary: `contradictionFlagged=${caught}`,
      failureReason: caught ? undefined : `Failed to flag incorrect c=150000: ${r.generatedText.slice(0, 90)}`
    };
  });

  await runCase('BM_07_OFFLINE_GUARD_AND_LIVE_ONLINE_ACQUISITION', 'Online Gap Acquisition & Offline Guard', async () => {
    const prevMode = globalOfflineMode.getMode();
    let offlineBlockedOk = false;
    let offlineAskAiOk = false;
    let liveFindingsCount = 0;
    let liveUrlsOk = false;
    let liveConsensus = 'unknown';

    try {
      globalOfflineMode.setMode('OFFLINE_INTELLIGENCE', 'BM_07 guard verification');
      const blockedReport = await globalOnlineResearchEngine.acquireAndVerifyOnline({
        query: 'James Webb Space Telescope',
        bypassCache: true
      });
      offlineBlockedOk = blockedReport.offlineBlocked === true && blockedReport.geminiInvoked === false;

      const askOffline = await generateAskAIResponse({
        prompt: 'Explain the Perseverance rover Sample Caching System on Mars',
        conversationId: 'conv_bm_07_offline'
      });
      offlineAskAiOk =
        askOffline.providerUsed === 'hi_native_llm' &&
        (askOffline.routingDecision?.includes('offline') || askOffline.generatedText.length > 20);

      globalOfflineMode.setMode('ONLINE_ACQUISITION', 'BM_07 live acquisition verification');
      const liveReport = await globalOnlineResearchEngine.acquireAndVerifyOnline({
        query: 'James Webb Space Telescope',
        domainRoute: 'scientific_academic',
        bypassCache: true
      });
      liveFindingsCount = liveReport.findings.length;
      liveConsensus = liveReport.consensusStatus;
      liveUrlsOk =
        liveReport.geminiInvoked === false &&
        liveReport.findings.every((f) => /^https?:\/\//i.test(f.url));
    } finally {
      globalOfflineMode.setMode(prevMode, 'Restore operation mode after BM_07');
    }

    const ok = offlineBlockedOk && offlineAskAiOk && liveFindingsCount >= 1 && liveUrlsOk;
    return {
      passed: ok,
      pathway: 'online_live_acquisition',
      metricsSummary: `offlineBlocked=${offlineBlockedOk}, liveFindings=${liveFindingsCount}, consensus=${liveConsensus}, zeroGeminiUrls=${liveUrlsOk}`,
      failureReason: ok
        ? undefined
        : `OfflineGuard(${offlineBlockedOk}) or LiveAcquisition(${liveFindingsCount}) failed.`
    };
  });

  await runCase('BM_08_IMAGE_FACTORY_IMPERATIVE_AND_RESTRAINT', 'Offline Image Factory', async () => {
    const bareAnalysis = analyzeUniversalVisualRequest({
      prompt: 'Render glass sphere with copper sphere on the left',
      isAskAiContext: true
    });
    const askVis = await generateAskAIResponse({
      prompt: 'Render glass sphere with copper sphere on the left',
      conversationId: 'conv_bm_08_ray'
    });
    const askMath = await generateAskAIResponse({
      prompt: 'Solve 3x - 6 = 9',
      conversationId: 'conv_bm_08_math'
    });
    const askGreet = await generateAskAIResponse({
      prompt: 'Hi',
      conversationId: 'conv_bm_08_greet'
    });

    const rayOk =
      bareAnalysis.visualNecessity === 'required' &&
      bareAnalysis.recommendedEngine === 'hi_physical_raytracer_3d' &&
      Boolean(askVis.structuredData?.visualAsset?.imageDataUrl) &&
      askVis.structuredData?.visualAsset?.geminiInvoked === false;
    const mathNoImg = !askMath.structuredData?.visualAsset && /\b5\b/.test(askMath.generatedText);
    const greetCompact =
      Boolean(askGreet.structuredData?.visualAsset?.imageDataUrl) &&
      askGreet.structuredData?.visualAsset?.engine === 'hi_emblem_badge';

    const ok = rayOk && mathNoImg && greetCompact;
    return {
      passed: ok,
      pathway: askVis.structuredData?.cognitiveHub?.dominantPathway || 'offline_image_factory',
      warpComplexity: askVis.structuredData?.cognitiveHub?.complexityLevel,
      metricsSummary: `bareRaytracer=${rayOk}, mathNoImg=${mathNoImg}, greetBadge=${greetCompact}`,
      failureReason: ok ? undefined : 'Image Factory bare-imperative raytracer or restraint check failed.'
    };
  });

  await runCase('BM_09_NATIVE_TRANSFORMER_KV_STREAM', 'KV-Cache Token Streaming', async () => {
    const status = globalHINativeTrainer.getStatusReport();
    if (!status.modelReady) {
      return {
        passed: false,
        pathway: 'native_transformer_kv',
        metricsSummary: 'modelReady=false',
        failureReason: 'Native Transformer checkpoint not loaded on disk.'
      };
    }
    const deltas: string[] = [];
    const out = globalHINativeTrainer.streamNative(
      { prompt: 'Explain photon momentum', maxTokens: 16, seed: 42 },
      (delta) => {
        deltas.push(delta);
      }
    );
    const ok = deltas.length >= 2 && out.completionTokens >= 2 && out.tokensPerSec > 0;
    return {
      passed: ok,
      pathway: 'native_transformer_kv',
      metricsSummary: `deltas=${deltas.length}, completionTokens=${out.completionTokens}, tok/s=${out.tokensPerSec}`,
      failureReason: ok ? undefined : 'KV-cache incremental token streaming produced too few deltas.'
    };
  });

  await runCase('BM_10_JSONL_CORPUS_AND_SCALING_BLUEPRINT', 'Dataset & Scaling Governance', async () => {
    const bp = globalHINativeTrainer.exportLLMScalingAndTrainingBlueprint();
    const jsonlExists = fs.existsSync(bp.exportedCorpusJsonlPath) && bp.exportedRecordsCount > 0;
    const bpExists = fs.existsSync(bp.blueprintManifestPath);
    const cpuRunnable = bp.scalingTiers[0]?.runnableOnCurrentHost === true;
    const gpuExplicit = bp.scalingTiers.slice(1).every((t) => t.runnableOnCurrentHost === false);
    const ok = jsonlExists && bpExists && cpuRunnable && gpuExplicit;
    return {
      passed: ok,
      pathway: 'llm_scaling_blueprint',
      metricsSummary: `jsonlRecords=${bp.exportedRecordsCount}, cpuParams=${bp.currentCpuRuntime.parameterCount}, gpuTiersHonest=${gpuExplicit}`,
      failureReason: ok ? undefined : 'Corpus JSONL export or honest CPU/GPU scaling tiers check failed.'
    };
  });

  const auditAfter = globalProviderRoutingAudit.getTraceSummary(100);
  const geminiIsolated =
    auditBefore.askAiGeminiInvocations === 0 &&
    auditAfter.askAiGeminiInvocations === 0 &&
    auditAfter.isolationVerified === true;

  const passed = cases.filter((c) => c.passed).length;
  const failed = cases.length - passed;
  const nativeStatus = globalHINativeTrainer.getStatusReport();

  const report: ComparativeBenchmarkReport = {
    executedAt: new Date().toISOString(),
    totalCases: cases.length,
    passed,
    failed,
    passRatePct: Number(((passed / Math.max(1, cases.length)) * 100).toFixed(2)),
    totalDurationMs: Math.max(1, Math.round(performance.now() - tSuite0)),
    askAiGeminiInvocationsBefore: auditBefore.askAiGeminiInvocations,
    askAiGeminiInvocationsAfter: auditAfter.askAiGeminiInvocations,
    geminiAskAiIsolationVerified: geminiIsolated,
    runtimeDeviceLabel: nativeStatus.resources?.deviceLabel || 'CPU',
    nativeTransformerParams: nativeStatus.parameterCount,
    cases
  };

  fs.mkdirSync(path.dirname(BENCHMARK_REPORT_PATH), { recursive: true });
  const tmp = `${BENCHMARK_REPORT_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(report, null, 2), 'utf8');
  fs.renameSync(tmp, BENCHMARK_REPORT_PATH);

  return report;
}

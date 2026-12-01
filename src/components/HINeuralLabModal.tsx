/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Neural Lab Modal — From-Scratch Decoder-Only Transformer Console
 * 4 Interactive Tabs:
 *   1. Overview & Checkpoints
 *   2. 12 Datasets & Byte-Level BPE Tokenizer
 *   3. 4-Stage CPU Trainer & Live Loss Curves
 *   4. 12-Area Unseen Eval & Direct Neural Prompt Tester
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  X,
  Cpu,
  RefreshCw,
  CheckCircle2,
  Clock,
  Play,
  Database,
  BarChart3,
  Terminal,
  Loader2,
  Layers
} from 'lucide-react';
import { AIEcosystemService } from '../services/aiEcosystemService';

interface HINeuralLabModalProps {
  isOpen: boolean;
  onClose: () => void;
  aiService: AIEcosystemService;
}

type LabTabId = 'overview' | 'datasets' | 'trainer' | 'eval' | 'foundation';

export const HINeuralLabModal: React.FC<HINeuralLabModalProps> = ({
  isOpen,
  onClose,
  aiService
}) => {
  const [activeTab, setActiveTab] = useState<LabTabId>('overview');
  const [status, setStatus] = useState<Record<string, any> | null>(null);
  const [foundationStatus, setFoundationStatus] = useState<Record<string, any> | null>(null);
  const [partABenchmark, setPartABenchmark] = useState<Record<string, any> | null>(null);
  const [researchProjects, setResearchProjects] = useState<Record<string, any> | null>(null);
  const [moeQuery, setMoeQuery] = useState('Solve quadratic equation x^2 - 5x + 6 = 0');
  const [moeInference, setMoeInference] = useState<Record<string, any> | null>(null);
  const [diagramResult, setDiagramResult] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Trainer controls
  const [presetId, setPresetId] = useState<'nano' | 'micro' | 'small' | 'frontier17m'>('frontier17m');
  const [stepsPerStage, setStepsPerStage] = useState<number>(16);
  const [resetWeights, setResetWeights] = useState<boolean>(false);
  const [archAudit, setArchAudit] = useState<Record<string, any> | null>(null);

  // Direct Neural Tester
  const [testPrompt, setTestPrompt] = useState('Who are you?');
  const [testResult, setTestResult] = useState<Record<string, any> | null>(null);
  const [testBusy, setTestBusy] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const [data, fData] = await Promise.all([
        aiService.getNativeModelStatus(),
        aiService.getFoundationStatus().catch(() => null)
      ]);
      setStatus(data);
      if (fData) setFoundationStatus(fData);
    } catch (err: any) {
      setError(err?.message || 'Unable to load HI Native Transformer telemetry');
    }
  }, [aiService]);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    fetchStatus().finally(() => setLoading(false));
    const intervalMs = status?.progress?.status === 'training' ? 1200 : 4000;
    const timer = setInterval(fetchStatus, intervalMs);
    return () => clearInterval(timer);
  }, [isOpen, fetchStatus, status?.progress?.status]);

  const handleTrainTokenizer = async () => {
    setActionBusy('tokenizer');
    setError(null);
    setActionMessage(null);
    try {
      const res = await aiService.trainNativeTokenizer(1536);
      setActionMessage(`Trained custom Byte-Level BPE tokenizer (${res.vocabSize} tokens, ${res.mergesCount} merges).`);
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || 'Tokenizer training failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleRunTraining = async (stage: 'all' | 'pretrain' | 'continued_pretrain' | 'sft' | 'reasoning' | 'dpo') => {
    setActionBusy(`train_${stage}`);
    setError(null);
    setActionMessage(null);
    try {
      await aiService.runNativeTraining({
        stage,
        presetId,
        stepsPerStage,
        resetWeights: stage === 'all' ? resetWeights : false,
        async: true
      });
      setActionMessage(`Started CPU ${stage === 'all' ? 'full pipeline' : stage} training (${presetId}). Polling progress live.`);
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || 'Unable to start training');
    } finally {
      setActionBusy(null);
    }
  };

  const handleAuditArchitecture = async () => {
    setActionBusy('audit_arch');
    setError(null);
    try {
      const audit = await aiService.auditNativeArchitecture();
      setArchAudit(audit);
      setActionMessage(
        `Programmatic Audit (${audit.checkpointId}): ${Number(audit.parameterInventory?.trainableParameters || 0).toLocaleString()} unique trainable params, ${Number(audit.parameterInventory?.nonTrainableBuffers || 0).toLocaleString()} non-trainable RoPE buffers, ${audit.parameterInventory?.duplicateParameterCount || 0} duplicates.`
      );
    } catch (err: any) {
      setError(err?.message || 'Architecture audit failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleRun17MExpansionFPT = async () => {
    setActionBusy('expand_17m');
    setError(null);
    try {
      await aiService.runExpanded17MAndFPT({
        sourceCheckpointId: 'pre-sft-foundation-v1',
        fptSteps: 8,
        sftSteps: 5,
        async: true
      });
      setActionMessage('Started 858K -> 17.07M weight transfer + Global Deduplicated FPT -> SFT pipeline on CPU.');
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || '17M expansion pipeline failed to start');
    } finally {
      setActionBusy(null);
    }
  };

  const handleEvaluate12 = async () => {
    setActionBusy('eval');
    setError(null);
    setActionMessage(null);
    try {
      const rep = await aiService.evaluateNativeModel();
      setActionMessage(
        `Evaluated ${rep.totalQuestions} unseen prompts across 12 areas: Before ${rep.beforeAvgScorePct}% → After ${rep.afterAvgScorePct}% (+${rep.improvementDeltaPct}%).`
      );
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || 'Evaluation failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleEvaluate100 = async () => {
    setActionBusy('eval100');
    setError(null);
    setActionMessage(null);
    try {
      const rep = await aiService.evaluateNativeTest100();
      setActionMessage(
        `Evaluated ${rep.totalTestQuestions} held-out test questions across 11 categories: Before ${rep.beforePassRatePct}% pass → After ${rep.afterPassRatePct}% pass (Val Loss ${rep.overallValLoss100}, PPL ${rep.overallPerplexity100}).`
      );
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || '100-question held-out evaluation failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleSwitchCheckpoint = async (checkpointId: string) => {
    setActionBusy(`ckpt_${checkpointId}`);
    setError(null);
    try {
      await aiService.switchNativeCheckpoint(checkpointId);
      setActionMessage(`Loaded checkpoint "${checkpointId}" into active Ask AI inference memory.`);
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || 'Checkpoint load failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleTestInfer = async () => {
    if (!testPrompt.trim()) return;
    setTestBusy(true);
    setError(null);
    try {
      const out = await aiService.inferNativeModel(testPrompt.trim());
      setTestResult(out);
    } catch (err: any) {
      setError(err?.message || 'Direct neural inference failed');
    } finally {
      setTestBusy(false);
    }
  };

  const handleRunPartABench = async () => {
    setActionBusy('part_a');
    setError(null);
    try {
      const rep = await aiService.runFoundationTransformerBenchmark();
      setPartABenchmark(rep);
      setActionMessage(`Part A KV-Cache Speedup: ${rep.kvCacheBenchmark.speedupFactor}x, Max Logit Diff: ${rep.kvCacheBenchmark.kvMaxLogitDiffVsFullForward}, Int8 Compression: ${rep.int8Quantization.compressionRatio}x.`);
    } catch (err: any) {
      setError(err?.message || 'Part A benchmark failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleTrainMoE = async () => {
    setActionBusy('moe_train');
    setError(null);
    try {
      const rep = await aiService.trainFoundationMoE(18, true);
      setActionMessage(`Trained 8-Expert Hierarchical Sparse MoE: Held-out Accuracy ${rep.beforeEval.accuracyPct}% -> ${rep.afterEval.accuracyPct}% (Compute saved vs dense: ${rep.afterEval.computeSavedVsDensePct}%).`);
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || 'MoE training failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleInferMoE = async () => {
    if (!moeQuery.trim()) return;
    setActionBusy('moe_infer');
    setError(null);
    try {
      const res = await aiService.inferFoundationMoE(moeQuery.trim());
      setMoeInference(res);
    } catch (err: any) {
      setError(err?.message || 'MoE routing failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleTrainMultimodal = async () => {
    setActionBusy('mm_train');
    setError(null);
    try {
      const rep = await aiService.trainFoundationMultimodal(40);
      setActionMessage(`Trained HI-Multimodal-CLIP48: Contrastive Top-1 Recall ${rep.beforeAlignment.top1RetrievalPct}% -> ${rep.afterAlignment.top1RetrievalPct}%, Spatial ${rep.spatialReasoning.accuracyPct}%.`);
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || 'Multimodal training failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleGenerateDiagram = async (dt: string) => {
    setActionBusy(`diag_${dt}`);
    try {
      const res = await aiService.generateScientificDiagram(dt);
      setDiagramResult(res);
    } catch (err: any) {
      setError(err?.message || 'Diagram generation failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleRunContinuous = async () => {
    setActionBusy('continuous_run');
    setError(null);
    try {
      const res = await aiService.runContinuousPretrainCycle(2, 4);
      setActionMessage(`Executed ${res.cyclesExecutedThisRun} resumable pretraining cycles (stopReason: ${res.stopReason}, verified checkpoint: ${res.state.lastVerifiedCheckpointId}).`);
      await fetchStatus();
    } catch (err: any) {
      setError(err?.message || 'Continuous cycle failed');
    } finally {
      setActionBusy(null);
    }
  };

  const handleRunResearchProjects = async () => {
    setActionBusy('research_projects');
    setError(null);
    try {
      const rep = await aiService.runFoundationResearchProjects();
      setResearchProjects(rep);
      setActionMessage(`Benchmarked all 5 Neural Research Projects (Neuro-Symbolic Gain: +${rep.neuroSymbolicIntegration.hybridGainPct}%, Grounding: ${rep.knowledgeGroundedNeural.groundingQueryHitRatePct}%).`);
    } catch (err: any) {
      setError(err?.message || 'Research benchmarks failed');
    } finally {
      setActionBusy(null);
    }
  };

  // Loss curve SVG geometry
  const lossPoints: any[] = Array.isArray(status?.lossHistory) ? status!.lossHistory : [];
  const lossChartSvg = useMemo(() => {
    if (lossPoints.length < 2) return null;
    const width = 640;
    const height = 160;
    const padX = 34;
    const padY = 16;
    const maxStep = Math.max(...lossPoints.map((p) => Number(p.step || 1)), 1);
    const allVals = lossPoints.flatMap((p) =>
      typeof p.valLoss === 'number' ? [p.trainLoss, p.valLoss] : [p.trainLoss]
    );
    const minY = Math.max(0, Math.min(...allVals) - 0.3);
    const maxY = Math.max(minY + 0.5, Math.max(...allVals) + 0.3);
    const mapX = (s: number) => padX + ((s - 1) / Math.max(1, maxStep - 1)) * (width - padX * 2);
    const mapY = (v: number) => height - padY - ((v - minY) / (maxY - minY)) * (height - padY * 2);

    const trainPath = lossPoints
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(p.step).toFixed(1)} ${mapY(p.trainLoss).toFixed(1)}`)
      .join(' ');
    const valPts = lossPoints.filter((p) => typeof p.valLoss === 'number');
    const valPath = valPts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(p.step).toFixed(1)} ${mapY(p.valLoss).toFixed(1)}`)
      .join(' ');

    return { width, height, minY, maxY, trainPath, valPath, valPts, mapX, mapY };
  }, [lossPoints]);

  if (!isOpen) return null;

  const progress = status?.progress;
  const isTrainingRunning = progress?.status === 'training';
  const arch = status?.architecture;
  const tokenizer = status?.tokenizer;
  const resources = status?.resources;
  const gradCheck = status?.gradientVerification;
  const checkpoints: any[] = Array.isArray(status?.availableCheckpoints) ? status!.availableCheckpoints : [];
  const stageReports: any[] = Array.isArray(status?.stageReports) ? status!.stageReports : [];
  const datasets: any[] = Array.isArray(status?.datasetsSummary?.datasets) ? status!.datasetsSummary.datasets : [];
  const totals = status?.datasetsSummary?.totals;
  const ds1000Audit = status?.dataset1000Summary?.qualityAudit;
  const ds1000Cats: any[] = Array.isArray(status?.dataset1000Summary?.categoryReport)
    ? status!.dataset1000Summary.categoryReport
    : [];
  const lastEval = status?.lastEvaluation;
  const last100Eval = status?.last100Evaluation;

  const tabs: Array<{ id: LabTabId; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Checkpoints', icon: Layers },
    { id: 'datasets', label: '12 Datasets & Tokenizer', icon: Database },
    { id: 'trainer', label: '4-Stage CPU Trainer', icon: Play },
    { id: 'eval', label: '12-Area Eval & Tester', icon: BarChart3 },
    { id: 'foundation', label: 'Neural Foundation (A–D)', icon: Cpu }
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#0b0f19] border border-slate-800 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Cpu className="w-5 h-5 text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white tracking-tight truncate">
                HI Neural Lab · Native Decoder-Only Transformer
              </h2>
              <p className="text-xs text-slate-400 truncate">
                From-Scratch Weights · Byte-Level BPE · Pretrain → SFT → Reasoning → DPO (Zero External LLMs)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchStatus()}
              disabled={loading}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Refresh telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close Neural Lab"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 border-b border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0 bg-slate-950/40">
          {tabs.map((t) => {
            const Icon = t.icon;
            const selected = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selected
                    ? 'border-cyan-400 text-cyan-300 bg-slate-900/60'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Viewport */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {(error || progress?.error) && (
            <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-800/70 text-rose-200 text-xs">
              {error || progress?.error}
            </div>
          )}

          {actionMessage && (
            <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-700/60 text-cyan-200 text-xs">
              {actionMessage}
            </div>
          )}

          {/* TAB 1: OVERVIEW & CHECKPOINTS */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono tabular-nums">
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Ask AI Native Engine</div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-white">
                    {status?.modelReady ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Active</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>{isTrainingRunning ? 'Training' : 'Untrained'}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Active Checkpoint</div>
                  <div className="mt-1.5 text-sm font-semibold text-cyan-300 truncate">
                    {status?.activeCheckpointId || 'None loaded'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Parameters & Layers</div>
                  <div className="mt-1.5 text-sm font-semibold text-white">
                    {status?.parameterCount ? `${Number(status.parameterCount).toLocaleString()} (${arch?.nLayers || 0}L)` : '—'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="text-[11px] text-slate-400">Compute Device</div>
                  <div className="mt-1.5 text-xs font-semibold text-slate-200 truncate">
                    {resources ? `${resources.cpuCores} CPU · ${resources.gpuCount} GPU · ${resources.processRssMB} MB` : 'CPU'}
                  </div>
                </div>
              </div>

              {/* Honest Experimental Disclosure */}
              {status?.experimentalNotice && (
                <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-300 leading-relaxed">
                  <div className="font-semibold text-slate-100 mb-1">Experimental Status & Independence Guarantee</div>
                  <p>{status.experimentalNotice}</p>
                </div>
              )}

              {/* Architecture & Analytical Backprop Verification */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2 text-xs">
                  <div className="font-semibold text-slate-200">Decoder-Only Transformer Architecture</div>
                  {arch ? (
                    <div className="grid grid-cols-2 gap-y-1.5 font-mono tabular-nums text-slate-300">
                      <span className="text-slate-400">Model Name:</span>
                      <span>{arch.modelName}</span>
                      <span className="text-slate-400">d_model / n_heads:</span>
                      <span>{arch.dModel} / {arch.nHeads}</span>
                      <span className="text-slate-400">Layers / d_ff:</span>
                      <span>{arch.nLayers} / {arch.dFf}</span>
                      <span className="text-slate-400">Positional Enc:</span>
                      <span>{arch.posEncoding}</span>
                      <span className="text-slate-400">Context Window:</span>
                      <span>{arch.maxSeqLen} tokens</span>
                      <span className="text-slate-400">Vocab Size:</span>
                      <span>{arch.vocabSize} tokens</span>
                    </div>
                  ) : (
                    <div className="text-slate-400">No checkpoint initialized yet. Run Trainer tab to initialize random weights and train.</div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">Analytical Backprop &amp; Parameter Inventory</span>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={handleAuditArchitecture}
                      className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-cyan-300 font-mono text-[11px] cursor-pointer"
                    >
                      {actionBusy === 'audit_arch' ? 'Auditing...' : 'Programmatic Audit'}
                    </button>
                  </div>
                  {gradCheck ? (
                    <div className="space-y-1.5 font-mono tabular-nums text-slate-300">
                      <div>
                        Status:{' '}
                        <span className={gradCheck.passed ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                          {gradCheck.passed ? 'PASSED' : 'FAILED'}
                        </span>
                        {' · '}Max Rel Err: {gradCheck.maxRelativeError}
                      </div>
                      {(archAudit?.parameterInventory || status?.parameterInventory) && (
                        <>
                          <div>
                            Trainable:{' '}
                            <span className="text-cyan-300 font-semibold">
                              {Number((archAudit?.parameterInventory || status?.parameterInventory).trainableParameters).toLocaleString()}
                            </span>
                            {' · '}Non-trainable RoPE:{' '}
                            {Number((archAudit?.parameterInventory || status?.parameterInventory).nonTrainableBuffers).toLocaleString()}
                          </div>
                          <div>
                            Duplicates: {(archAudit?.parameterInventory || status?.parameterInventory).duplicateParameterCount} · Tensor Arrays:{' '}
                            {(archAudit?.parameterInventory || status?.parameterInventory).uniqueTensorCount} · Tied LM Head: True
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="text-slate-400">Awaiting check.</div>
                  )}
                </div>
              </div>

              {/* 17M Expansion + FPT Report Summary */}
              {status?.last17MExpansionReport && (
                <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2 text-xs">
                  <div className="font-semibold text-slate-200">
                    HI-17M-Foundation Verified Expansion &amp; FPT → SFT Summary
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Param Expansion</div>
                      <div className="text-cyan-300 font-bold">
                        {Number(status.last17MExpansionReport.sourceInventory?.trainableParameters || 0).toLocaleString()} →{' '}
                        {Number(status.last17MExpansionReport.targetInventory?.trainableParameters || 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">FPT Loss (→)</div>
                      <div className="text-emerald-400 font-bold">
                        {status.last17MExpansionReport.fptStage?.initialValLoss} → {status.last17MExpansionReport.fptStage?.finalValLoss}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">SFT Loss (→)</div>
                      <div className="text-emerald-400 font-bold">
                        {status.last17MExpansionReport.sftStage?.initialValLoss} → {status.last17MExpansionReport.sftStage?.finalValLoss}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Grad Proof</div>
                      <div className="text-white font-bold">
                        {status.last17MExpansionReport.gradientConnectivityProof?.passed ? '100% Connected' : 'Check'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Saved Disk Checkpoints */}
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-slate-200">Saved Model Checkpoints on Disk</div>
                {checkpoints.length === 0 ? (
                  <div className="text-xs text-slate-400">
                    No saved checkpoints found yet. Switch to the 4-Stage CPU Trainer tab to initialize & train Stage 1–4.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {checkpoints.map((c) => {
                      const isCurrent = c.id === status?.activeCheckpointId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={actionBusy !== null}
                          onClick={() => handleSwitchCheckpoint(c.id)}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-cyan-950/35 border-cyan-500/60 text-white'
                              : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-mono font-semibold">
                            <span>{c.id}</span>
                            {isCurrent && <span className="text-[11px] text-cyan-300">Active</span>}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                            {Number(c.parameterCount || 0).toLocaleString()} params
                            {typeof c.valLoss === 'number' ? ` · Val Loss ${c.valLoss.toFixed(3)}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: 12 DATASETS & TOKENIZER */}
          {activeTab === 'datasets' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-slate-200">Custom Byte-Level BPE Tokenizer</div>
                  <div className="text-slate-400 font-mono tabular-nums">
                    {tokenizer?.ready
                      ? `Vocab: ${tokenizer.vocabSize} tokens · Merges: ${tokenizer.mergesCount} · Corpus tokens: ${Number(tokenizer.corpusTokensTrained || 0).toLocaleString()}`
                      : 'Tokenizer not trained on corpus yet.'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={actionBusy !== null || isTrainingRunning}
                  onClick={handleTrainTokenizer}
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {actionBusy === 'tokenizer' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                  <span>Train BPE Tokenizer (1536 vocab)</span>
                </button>
              </div>

              {totals && (
                <div className="text-xs text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-4 gap-y-1">
                  <span>Areas: {totals.datasets}</span>
                  <span>Pretrain Train/Val: {totals.pretrainTrain}/{totals.pretrainVal}</span>
                  <span>SFT Train/Val: {totals.sftTrain}/{totals.sftVal}</span>
                  <span>Reasoning Train/Val: {totals.reasoningTrain}/{totals.reasoningVal}</span>
                  <span>DPO Train/Val: {totals.dpoTrain}/{totals.dpoVal}</span>
                  <span>Held-Out Unseen Eval: {totals.unseenEval}</span>
                  <span>Deduplicated: {totals.duplicatesRemoved}</span>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-slate-300">
                      <th className="px-3.5 py-2.5">Area</th>
                      <th className="px-3.5 py-2.5">Source &amp; License</th>
                      <th className="px-3.5 py-2.5 text-right font-mono">Clean</th>
                      <th className="px-3.5 py-2.5 text-right font-mono">Train</th>
                      <th className="px-3.5 py-2.5 text-right font-mono">Val</th>
                      <th className="px-3.5 py-2.5 text-right font-mono">Unseen Eval</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-slate-300">
                    {datasets.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-900/40">
                        <td className="px-3.5 py-2.5 font-medium text-white">
                          {d.areaIndex}. {d.areaName}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-400">
                          {d.source} · <span className="font-mono text-slate-300">{d.license}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">{d.deduplicatedCount}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-cyan-300">{d.trainCount}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">{d.valCount}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-400">{d.unseenEvalCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Exact 1,000-Example Instruction & Multi-Turn Dataset Breakdown */}
              {ds1000Audit && (
                <div className="space-y-3 pt-2">
                  <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        HI-1000 Verified Instruction &amp; Conversational Dataset
                      </div>
                      <div className="text-slate-400 font-mono tabular-nums mt-0.5">
                        Total: {ds1000Audit.exactTotal} · Train: {ds1000Audit.trainCount} · Val: {ds1000Audit.valCount} · Test: {ds1000Audit.testCount} · Cross-Split Leakage: {ds1000Audit.crossSplitLeakage}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold ${
                        ds1000Audit.allPassed
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/60'
                          : 'bg-rose-950/60 text-rose-300 border border-rose-700/60'
                      }`}
                    >
                      {ds1000Audit.allPassed ? 'AUDIT PASS (1000 EXACT)' : 'AUDIT CHECK NEEDED'}
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-800 text-slate-300">
                          <th className="px-3.5 py-2">Category (11 Domains)</th>
                          <th className="px-3.5 py-2 text-right font-mono">Total</th>
                          <th className="px-3.5 py-2 text-right font-mono">Train (80%)</th>
                          <th className="px-3.5 py-2 text-right font-mono">Val (10%)</th>
                          <th className="px-3.5 py-2 text-right font-mono">Test (10%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-slate-300">
                        {ds1000Cats.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-900/40">
                            <td className="px-3.5 py-2 font-medium text-white">{c.label}</td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums">{c.total}</td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-cyan-300">{c.train}</td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums">{c.val}</td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-emerald-400">{c.test}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: 4-STAGE CPU TRAINER & LOSS CURVES */}
          {activeTab === 'trainer' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="space-y-1">
                    <span className="block text-slate-400">Model Preset</span>
                    <select
                      value={presetId}
                      onChange={(e) => setPresetId(e.target.value as any)}
                      disabled={isTrainingRunning}
                      className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 font-mono"
                    >
                      <option value="nano">HI-Nano-Native (484K · Fast CPU)</option>
                      <option value="micro">HI-Micro-Native (858K · Pre-SFT Baseline)</option>
                      <option value="small">HI-Small-Native (2.7M · Deep CPU)</option>
                      <option value="frontier17m">HI-17M-Foundation (17.07M · Transfer+FPT)</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Steps / Stage</span>
                    <select
                      value={stepsPerStage}
                      onChange={(e) => setStepsPerStage(Number(e.target.value))}
                      disabled={isTrainingRunning}
                      className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 font-mono"
                    >
                      <option value={12}>12 steps (Quick)</option>
                      <option value={20}>20 steps (Standard)</option>
                      <option value={24}>24 steps (Thorough)</option>
                      <option value={36}>36 steps (Extended)</option>
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-2 pt-4 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={resetWeights}
                      onChange={(e) => setResetWeights(e.target.checked)}
                      disabled={isTrainingRunning}
                      className="rounded border-slate-700 bg-slate-950"
                    />
                    <span>Re-initialize fresh random weights</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isTrainingRunning || actionBusy !== null}
                    onClick={handleRun17MExpansionFPT}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {isTrainingRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>Expand 858K → 17.07M + FPT → SFT</span>
                  </button>

                  <button
                    type="button"
                    disabled={isTrainingRunning || actionBusy !== null}
                    onClick={() => handleRunTraining('all')}
                    className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {isTrainingRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>Run Full Pipeline (Stages 1–4)</span>
                  </button>

                  {(['pretrain', 'continued_pretrain', 'sft', 'reasoning', 'dpo'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isTrainingRunning || actionBusy !== null}
                      onClick={() => handleRunTraining(st)}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-700 text-slate-200 text-xs font-mono cursor-pointer whitespace-nowrap"
                    >
                      Run {st === 'continued_pretrain' ? 'CONT-PT' : st.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Progress */}
              {progress && (
                <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="text-slate-200 font-semibold">
                      Stage: {progress.currentStage} · Status: {progress.status}
                    </span>
                    <span className="text-cyan-300">
                      Step {progress.step || 0} / {progress.totalSteps || 0} ({progress.elapsedSec || 0}s)
                    </span>
                  </div>
                  {Number(progress.totalSteps) > 0 && (
                    <div className="w-full h-2 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-cyan-500 transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((Number(progress.step || 0) / Number(progress.totalSteps)) * 100))}%`
                        }}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-4 font-mono tabular-nums text-slate-400">
                    <span>Train Loss: {progress.latestTrainLoss ?? '—'}</span>
                    <span>Val Loss: {progress.latestValLoss ?? '—'}</span>
                  </div>
                </div>
              )}

              {/* SVG Train/Val Loss Curve */}
              {lossChartSvg && (
                <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Training vs Validation Cross-Entropy Loss</span>
                    <span className="text-slate-400 font-mono">
                      Cyan: Train Loss · Amber: Val Loss ({lossPoints.length} steps)
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${lossChartSvg.width} ${lossChartSvg.height}`}
                    className="w-full h-44 bg-slate-950/80 rounded-lg border border-slate-800/80"
                  >
                    <path d={lossChartSvg.trainPath} fill="none" stroke="#22d3ee" strokeWidth="2" />
                    {lossChartSvg.valPath && (
                      <path d={lossChartSvg.valPath} fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 3" />
                    )}
                    {lossChartSvg.valPts.map((p, i) => (
                      <circle
                        key={i}
                        cx={lossChartSvg.mapX(p.step)}
                        cy={lossChartSvg.mapY(p.valLoss)}
                        r="3"
                        fill="#f59e0b"
                      />
                    ))}
                    <text x="6" y="16" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                      {lossChartSvg.maxY.toFixed(1)}
                    </text>
                    <text x="6" y={lossChartSvg.height - 6} fill="#94a3b8" fontSize="10" fontFamily="monospace">
                      {lossChartSvg.minY.toFixed(1)}
                    </text>
                  </svg>
                </div>
              )}

              {/* Stage Reports Table */}
              {stageReports.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="bg-slate-900 border-b border-slate-800 text-slate-300">
                        <th className="px-3.5 py-2.5">Stage</th>
                        <th className="px-3.5 py-2.5 text-right">Steps</th>
                        <th className="px-3.5 py-2.5 text-right">Train Loss (Init → Final)</th>
                        <th className="px-3.5 py-2.5 text-right">Val Loss (Init → Final)</th>
                        <th className="px-3.5 py-2.5 text-right">PPL</th>
                        <th className="px-3.5 py-2.5 text-right">Top-1 Acc</th>
                        <th className="px-3.5 py-2.5 text-right">Extra</th>
                        <th className="px-3.5 py-2.5 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-slate-300">
                      {stageReports.map((st, idx) => (
                        <tr key={idx}>
                          <td className="px-3.5 py-2.5 font-semibold text-white">{st.stage}</td>
                          <td className="px-3.5 py-2.5 text-right">{st.stepsCompleted}</td>
                          <td className="px-3.5 py-2.5 text-right">
                            {st.initialTrainLoss} → {st.finalTrainLoss}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-amber-300">
                            {st.initialValLoss} → {st.finalValLoss}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-cyan-300">{st.perplexity}</td>
                          <td className="px-3.5 py-2.5 text-right text-emerald-400">{st.top1AccuracyPct}%</td>
                          <td className="px-3.5 py-2.5 text-right">
                            {st.extraMetricLabel ? `${st.extraMetricLabel}: ${st.extraMetricValue}%` : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">{st.durationSec}s</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: 12-AREA UNSEEN EVAL & DIRECT PROMPT TESTER */}
          {activeTab === 'eval' && (
            <div className="space-y-5">
              {/* Direct Zero-Tool Neural Prompt Tester */}
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Terminal className="w-4 h-4 text-cyan-400" />
                  <span>Direct Zero-Tool Native Transformer Prompt Tester</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={testPrompt}
                    onChange={(e) => setTestPrompt(e.target.value)}
                    placeholder="Test prompt directly against HI Transformer weights..."
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={testBusy || !testPrompt.trim()}
                    onClick={handleTestInfer}
                    className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {testBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Terminal className="w-3.5 h-3.5" />}
                    <span>Run Native Inference</span>
                  </button>
                </div>
                {testResult && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
                    <div className="text-slate-100 whitespace-pre-wrap">{testResult.text}</div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Model: {testResult.modelName} · {Number(testResult.parameterCount || 0).toLocaleString()} params ·{' '}
                      {testResult.tokensPerSec} tok/s · {testResult.promptTokens}p / {testResult.completionTokens}c tokens
                    </div>
                  </div>
                )}
              </div>

              {/* 12-Area Before vs After Evaluation */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    12-Area Unseen Evaluation (Random Baseline vs Trained Checkpoint)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Evaluates strictly held-out unseen prompts across all 12 capability areas; deterministic math calculator is audited separately.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!status?.modelReady || actionBusy !== null || isTrainingRunning}
                  onClick={handleEvaluate12}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {actionBusy === 'eval' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BarChart3 className="w-3.5 h-3.5" />}
                  <span>Evaluate All 12 Areas</span>
                </button>
              </div>

              {lastEval ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
                    <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                      <div className="text-slate-400">Before (Random)</div>
                      <div className="mt-1 text-base font-bold text-slate-200">
                        {lastEval.beforeAvgScorePct}% ({lastEval.beforePassedCount}/{lastEval.totalQuestions})
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                      <div className="text-slate-400">After ({lastEval.checkpointId})</div>
                      <div className="mt-1 text-base font-bold text-emerald-400">
                        {lastEval.afterAvgScorePct}% ({lastEval.afterPassedCount}/{lastEval.totalQuestions})
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                      <div className="text-slate-400">Net Gain</div>
                      <div className="mt-1 text-base font-bold text-cyan-300">
                        +{lastEval.improvementDeltaPct}%
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                      <div className="text-slate-400">Backprop Grad Check</div>
                      <div className="mt-1 text-base font-bold text-emerald-400">
                        {lastEval.gradientCheckPassed ? `PASS (${lastEval.gradientMaxRelError})` : 'FAIL'}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-800 text-slate-300">
                          <th className="px-3.5 py-2.5">Area</th>
                          <th className="px-3.5 py-2.5">Unseen Prompt</th>
                          <th className="px-3.5 py-2.5 font-mono text-right">Before</th>
                          <th className="px-3.5 py-2.5 font-mono text-right">After</th>
                          <th className="px-3.5 py-2.5">Trained Output / Separate Tool</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-slate-300">
                        {(lastEval.results || []).map((row: any) => (
                          <tr key={row.sampleId} className="align-top">
                            <td className="px-3.5 py-2.5 font-medium text-white whitespace-nowrap">
                              {row.areaIndex}. {row.areaName}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-300 max-w-xs">{row.prompt}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-400">
                              {row.beforeKeywordScore}%
                            </td>
                            <td
                              className={`px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold ${
                                row.afterPassed ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {row.afterKeywordScore}%
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-200 max-w-sm break-words">
                              <div>{row.afterOutput}</div>
                              {row.exactToolResult && (
                                <div className="mt-1 text-[11px] font-mono text-cyan-300">
                                  Math Tool (separate): {row.exactToolResult}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {lastEval.honestLimitationNote && (
                    <p className="text-xs text-slate-400 leading-relaxed">{lastEval.honestLimitationNote}</p>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800 text-xs text-slate-400">
                  Train a checkpoint first, then run Evaluate All 12 Areas to inspect Before vs After unseen test results.
                </div>
              )}

              {/* 100-Question Held-Out Per-Category Evaluation */}
              <div className="pt-4 border-t border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-200">
                      100-Question Held-Out Test Split (11 Categories · Zero Leakage)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Benchmarks baseline-random vs trained weights across all 100 test items from HI-1000, computing loss, perplexity, and per-category pass rates.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!status?.modelReady || actionBusy !== null || isTrainingRunning}
                    onClick={handleEvaluate100}
                    className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {actionBusy === 'eval100' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BarChart3 className="w-3.5 h-3.5" />}
                    <span>Run 100-Test Category Benchmark</span>
                  </button>
                </div>

                {last100Eval && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
                      <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                        <div className="text-slate-400">Before Pass / Recall</div>
                        <div className="mt-1 text-base font-bold text-slate-200">
                          {last100Eval.beforePassedCount}/{last100Eval.totalTestQuestions} ({last100Eval.beforeAvgScorePct}%)
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                        <div className="text-slate-400">After Pass / Recall</div>
                        <div className="mt-1 text-base font-bold text-emerald-400">
                          {last100Eval.afterPassedCount}/{last100Eval.totalTestQuestions} ({last100Eval.afterAvgScorePct}%)
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                        <div className="text-slate-400">Held-Out Loss / PPL</div>
                        <div className="mt-1 text-base font-bold text-cyan-300">
                          {last100Eval.overallValLoss100} / {last100Eval.overallPerplexity100}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                        <div className="text-slate-400">Top-1 Token Acc</div>
                        <div className="mt-1 text-base font-bold text-white">
                          {last100Eval.overallTop1TokenAccPct}%
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-800">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead>
                          <tr className="bg-slate-900 border-b border-slate-800 text-slate-300">
                            <th className="px-3 py-2 font-sans">Category</th>
                            <th className="px-3 py-2 text-right">N</th>
                            <th className="px-3 py-2 text-right">Before Pass</th>
                            <th className="px-3 py-2 text-right">After Pass</th>
                            <th className="px-3 py-2 text-right">Loss</th>
                            <th className="px-3 py-2 text-right">PPL</th>
                            <th className="px-3 py-2 text-right">Top-1</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 text-slate-300">
                          {(last100Eval.categorySummaries || []).map((c: any) => (
                            <tr key={c.category} className="hover:bg-slate-900/40">
                              <td className="px-3 py-2 font-sans font-medium text-white">{c.categoryLabel}</td>
                              <td className="px-3 py-2 text-right">{c.testCount}</td>
                              <td className="px-3 py-2 text-right text-slate-400">
                                {c.beforePassCount}/{c.testCount} ({c.beforePassRatePct}%)
                              </td>
                              <td className="px-3 py-2 text-right text-emerald-400">
                                {c.afterPassCount}/{c.testCount} ({c.afterPassRatePct}%)
                              </td>
                              <td className="px-3 py-2 text-right">{c.avgLoss}</td>
                              <td className="px-3 py-2 text-right text-cyan-300">{c.perplexity}</td>
                              <td className="px-3 py-2 text-right">{c.top1TokenAccPct}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {last100Eval.honestHardwareAssessment && (
                      <p className="text-xs text-slate-400 leading-relaxed">{last100Eval.honestHardwareAssessment}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: HI ADVANCED NEURAL INTELLIGENCE FOUNDATION (PARTS A-D) */}
          {activeTab === 'foundation' && (
            <div className="space-y-5">
              {/* Part A: Transformer KV-Cache + Encoder + Quantization */}
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Part A · Transformer Engine (KV-Cache, Encoder, Early-Exit, Int8)</h3>
                    <p className="text-xs text-slate-400">
                      Incremental KV-cache O(T·D) decode, Streaming Attention Sinks, Bidirectional Encoder &amp; Weight Quantization.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!status?.modelReady || actionBusy !== null}
                    onClick={handleRunPartABench}
                    className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    {actionBusy === 'part_a' ? 'Benchmarking...' : 'Run Part A Benchmark'}
                  </button>
                </div>
                {partABenchmark && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">KV Speedup</div>
                      <div className="text-emerald-400 font-bold mt-0.5">{partABenchmark.kvCacheBenchmark.speedupFactor}x ({partABenchmark.kvCacheBenchmark.latencyReductionPct}% faster)</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">KV Exact Equivalence</div>
                      <div className="text-cyan-300 font-bold mt-0.5">{partABenchmark.kvCacheBenchmark.kvMaxLogitDiffVsFullForward} diff</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Int8 Quant SNR</div>
                      <div className="text-white font-bold mt-0.5">{partABenchmark.int8Quantization.compressionRatio}x ({partABenchmark.int8Quantization.reconstructionSnrDb} dB)</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Early-Exit Saved</div>
                      <div className="text-purple-300 font-bold mt-0.5">{partABenchmark.adaptiveEarlyExit.simpleComputeSavedPct}% simple</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Part B: 8-Expert Hierarchical Sparse MoE */}
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Part B · 8-Expert Hierarchical Sparse MoE</h3>
                    <p className="text-xs text-slate-400">
                      Independently trainable experts (Language, Math, Physics, Chemistry, Biology, Programming, Logic, Scientific) + Top-1/Top-2 Dynamic Gate + Load-Balance Loss.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={handleTrainMoE}
                    className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-45 text-white font-semibold text-xs cursor-pointer"
                  >
                    {actionBusy === 'moe_train' ? 'Training 8 Experts...' : 'Train 8-Expert MoE'}
                  </button>
                </div>
                {foundationStatus?.moe?.lastReport && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Held-Out Acc</div>
                      <div className="text-emerald-400 font-bold mt-0.5">
                        {foundationStatus.moe.lastReport.beforeEval.accuracyPct}% → {foundationStatus.moe.lastReport.afterEval.accuracyPct}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Avg Active Experts</div>
                      <div className="text-cyan-300 font-bold mt-0.5">{foundationStatus.moe.lastReport.afterEval.avgActiveExperts} / 8</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Compute Saved</div>
                      <div className="text-white font-bold mt-0.5">{foundationStatus.moe.lastReport.afterEval.computeSavedVsDensePct}%</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Load Balance Entropy</div>
                      <div className="text-purple-300 font-bold mt-0.5">{foundationStatus.moe.lastReport.afterEval.loadBalanceEntropyPct}%</div>
                    </div>
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={moeQuery}
                    onChange={(e) => setMoeQuery(e.target.value)}
                    placeholder="Test hierarchical MoE routing..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleInferMoE}
                    disabled={actionBusy !== null}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 font-medium cursor-pointer"
                  >
                    Route Query
                  </button>
                </div>
                {moeInference && (
                  <div className="text-xs font-mono text-slate-300 bg-slate-950/80 border border-slate-800 rounded-lg p-3">
                    Domain: <span className="text-emerald-400 font-bold">{moeInference.predictedDomain}</span> | Active: {moeInference.activeExpertsCount}/8 | {moeInference.allocationReason}
                  </div>
                )}
              </div>

              {/* Part C: Multimodal Contrastive + Scientific Diagrams */}
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Part C · Multimodal Foundation &amp; Scientific Diagrams</h3>
                    <p className="text-xs text-slate-400">
                      ViT-patch Image, STFT Audio/Formant WAV, Directional Video, Spatial Boxes, Contrastive CLIP Alignment &amp; Structured SVG Diagrams.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={handleTrainMultimodal}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      {actionBusy === 'mm_train' ? 'Training Contrastive...' : 'Train & Verify Multimodal'}
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => handleGenerateDiagram('transformer_moe_architecture')}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                    >
                      Render Architecture SVG
                    </button>
                  </div>
                </div>
                {foundationStatus?.multimodal?.lastReport && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">CLIP Top-1 Recall</div>
                      <div className="text-emerald-400 font-bold mt-0.5">
                        {foundationStatus.multimodal.lastReport.beforeAlignment.top1RetrievalPct}% → {foundationStatus.multimodal.lastReport.afterAlignment.top1RetrievalPct}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Temporal Video Δ</div>
                      <div className="text-cyan-300 font-bold mt-0.5">{foundationStatus.multimodal.lastReport.temporalUnderstanding.temporalOrderDelta}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Spatial Reasoning</div>
                      <div className="text-white font-bold mt-0.5">{foundationStatus.multimodal.lastReport.spatialReasoning.accuracyPct}%</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Verified Diagrams</div>
                      <div className="text-purple-300 font-bold mt-0.5">{foundationStatus.multimodal.lastReport.diagramGeneration.diagramsVerified}/5</div>
                    </div>
                  </div>
                )}
                {diagramResult?.svg && (
                  <div
                    className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 flex justify-center p-2"
                    dangerouslySetInnerHTML={{ __html: diagramResult.svg }}
                  />
                )}
              </div>

              {/* Part D: Continuous Resumable Pretraining + Rollback + 5 Research Projects */}
              <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Part D · Continuous Resumable Cycles &amp; 5 Research Projects</h3>
                    <p className="text-xs text-slate-400">
                      DATA PREP → PRETRAIN → CANDIDATE → VALIDATE → FORGETTING PROBE → PROMOTE / ROLLBACK.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!status?.modelReady || actionBusy !== null}
                      onClick={handleRunContinuous}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      {actionBusy === 'continuous_run' ? 'Running Cycles...' : 'Run Continuous Cycles'}
                    </button>
                    <button
                      type="button"
                      disabled={!status?.modelReady || actionBusy !== null}
                      onClick={handleRunResearchProjects}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 cursor-pointer"
                    >
                      Benchmark 5 Research Projects
                    </button>
                  </div>
                </div>
                {foundationStatus?.continuousPretraining && (
                  <div className="text-xs font-mono text-slate-300 bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1">
                    <div>
                      Cycles: <span className="text-white font-bold">{foundationStatus.continuousPretraining.totalCyclesCompleted}</span> | Approved:{' '}
                      <span className="text-emerald-400">{foundationStatus.continuousPretraining.approvedCyclesCount}</span> | Rollbacks:{' '}
                      <span className="text-amber-300">{foundationStatus.continuousPretraining.rolledBackCyclesCount}</span> | Last Verified:{' '}
                      <span className="text-cyan-300">{foundationStatus.continuousPretraining.lastVerifiedCheckpointId || 'none'}</span>
                    </div>
                  </div>
                )}
                {researchProjects && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs font-mono">
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">1. Neuro-Symbolic Gain</div>
                      <div className="text-emerald-400 font-bold">
                        {researchProjects.neuroSymbolicIntegration.pureNeuralExactPct}% → {researchProjects.neuroSymbolicIntegration.neuroSymbolicExactPct}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">2. Hierarchical MoE</div>
                      <div className="text-cyan-300 font-bold">{researchProjects.hierarchicalReasoning.sparseMoETestAccPct}% acc</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">3. Adaptive Compute Saved</div>
                      <div className="text-white font-bold">{researchProjects.adaptiveComputation.moeComputeSavedVsDensePct}% MoE MACs</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">4. Continual Forgetting Δ</div>
                      <div className="text-amber-300 font-bold">{researchProjects.continualLearningForgetting.lastForgettingDelta}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">5. Knowledge Grounding</div>
                      <div className="text-emerald-300 font-bold">
                        {researchProjects.knowledgeGroundedNeural.groundingQueryHitRatePct}% ({researchProjects.knowledgeGroundedNeural.indexedChunksCount} chunks)
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

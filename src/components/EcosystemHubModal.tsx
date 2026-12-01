/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Neural Intelligence Ecosystem Hub Modal
 * Provides clean interactive controls for:
 *   - Online Acquisition vs Offline Intelligence Mode Toggle
 *   - HI-UNIVERSAL ROUTER (Sparse Top 1..4 MoE Specialist Gating + Vault + Verification)
 *   - 20 Isolated Specialised Intelligence Systems (HI-01 .. HI-20)
 *   - 4 Deep Engines (Math 14 modules, Science 8 tiers, Human Model synthetic agent, Civic electoral/budget)
 *   - Live Comprehensive Self-Tests & 6 Machine-Readable Manifests Refresh
 */

import React, { useEffect, useState } from 'react';
import {
  X,
  Cpu,
  ShieldCheck,
  Wifi,
  WifiOff,
  Play,
  Layers,
  Calculator,
  Microscope,
  Brain,
  Scale,
  RefreshCw,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { AIEcosystemService } from '../services/aiEcosystemService';

interface EcosystemHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  aiService: AIEcosystemService;
}

type HubTab = 'router' | 'specialists' | 'engines' | 'tests';
type EngineKind = 'math' | 'science' | 'human' | 'civic';

export const EcosystemHubModal: React.FC<EcosystemHubModalProps> = ({
  isOpen,
  onClose,
  aiService
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('router');
  const [statusData, setStatusData] = useState<any>(null);
  const [specialistsList, setSpecialistsList] = useState<any[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [modeBusy, setModeBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Router tab
  const [routeQuery, setRouteQuery] = useState('Explain quantum computing superposition and solve 2x^2 - 5x + 2 = 0');
  const [routeResult, setRouteResult] = useState<any>(null);
  const [routeBusy, setRouteBusy] = useState(false);

  // Specialists tab
  const [selectedSpecialistId, setSelectedSpecialistId] = useState<string>('HI-02');
  const [specialistPrompt, setSpecialistPrompt] = useState('Factorize 360 and check Euler totient');
  const [specialistResult, setSpecialistResult] = useState<any>(null);
  const [specialistBusy, setSpecialistBusy] = useState(false);

  // 4 Deep Engines tab
  const [activeEngine, setActiveEngine] = useState<EngineKind>('math');
  const [mathTool, setMathTool] = useState<'expression' | 'quadratic' | 'integral' | 'number_theory' | 'proof'>('expression');
  const [mathExpr, setMathExpr] = useState('2^100 + 17 * 43');
  const [sciText, setSciText] = useState('Randomized controlled trial (n=140, p<0.001) tested 500 g catalyst at 300 K with KE = 0.5*m*v^2.');
  const [humanScenario, setHumanScenario] = useState<'memory_retention' | 'cognitive_load' | 'bounded_decision'>('memory_retention');
  const [civicMode, setCivicMode] = useState<'electoral' | 'budget' | 'policy'>('electoral');
  const [civicPrompt, setCivicPrompt] = useState('Compare proportional representation vs single-member district accountability');
  const [engineOutput, setEngineOutput] = useState<any>(null);
  const [engineBusy, setEngineBusy] = useState(false);

  // Tests & manifests tab
  const [testReport, setTestReport] = useState<any>(null);
  const [testBusy, setTestBusy] = useState(false);
  const [manifestReport, setManifestReport] = useState<any>(null);
  const [manifestBusy, setManifestBusy] = useState(false);

  const loadEcosystemState = async () => {
    setLoadingStatus(true);
    setErrorMsg(null);
    try {
      const [st, sp] = await Promise.all([
        aiService.getEcosystemStatus(),
        aiService.listSpecialists()
      ]);
      setStatusData(st);
      setSpecialistsList(sp?.specialists || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load HI Ecosystem status.');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadEcosystemState();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentMode = statusData?.offlineState?.mode || 'ONLINE_ACQUISITION';
  const isOffline = currentMode === 'OFFLINE_INTELLIGENCE';

  const handleToggleOfflineMode = async () => {
    setModeBusy(true);
    setErrorMsg(null);
    try {
      const nextMode = isOffline ? 'ONLINE_ACQUISITION' : 'OFFLINE_INTELLIGENCE';
      await aiService.setOfflineOperationMode(
        nextMode,
        nextMode === 'OFFLINE_INTELLIGENCE'
          ? 'Operator activated strict local Offline Intelligence Isolation'
          : 'Operator restored Online Acquisition mode'
      );
      await loadEcosystemState();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Mode switch failed.');
    } finally {
      setModeBusy(false);
    }
  };

  const handleRunRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeQuery.trim()) return;
    setRouteBusy(true);
    setErrorMsg(null);
    try {
      const out = await aiService.routeEcosystemQuery(routeQuery.trim(), 'ecosystem_modal_session', 4);
      setRouteResult(out);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Router execution failed.');
    } finally {
      setRouteBusy(false);
    }
  };

  const handleQuerySpecialist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!specialistPrompt.trim()) return;
    setSpecialistBusy(true);
    setErrorMsg(null);
    try {
      const out = await aiService.querySpecialist(selectedSpecialistId, specialistPrompt.trim());
      setSpecialistResult(out);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Specialist query failed.');
    } finally {
      setSpecialistBusy(false);
    }
  };

  const handleRunDeepEngine = async () => {
    setEngineBusy(true);
    setErrorMsg(null);
    try {
      if (activeEngine === 'math') {
        if (mathTool === 'expression') {
          setEngineOutput(await aiService.solveMathTool({ prompt: mathExpr }));
        } else if (mathTool === 'quadratic') {
          setEngineOutput(await aiService.solveMathTool({ tool: 'quadratic', args: { a: 2, b: -5, c: 2 } }));
        } else if (mathTool === 'integral') {
          setEngineOutput(await aiService.solveMathTool({ tool: 'integral', args: { expr: 'x^2', a: 0, b: 3, intervals: 400 } }));
        } else if (mathTool === 'number_theory') {
          setEngineOutput(await aiService.solveMathTool({ tool: 'number_theory', args: { n: 360 } }));
        } else {
          setEngineOutput(await aiService.solveMathTool({ tool: 'proof', args: { kind: 'sum_first_n', param: 100 } }));
        }
      } else if (activeEngine === 'science') {
        setEngineOutput(await aiService.analyzeScience({ topic: 'Empirical Experiment', text: sciText, peerReviewed: true }));
      } else if (activeEngine === 'human') {
        setEngineOutput(
          await aiService.simulateHumanModel({
            scenarioType: humanScenario,
            agentLabel: 'Synthetic_Learner_01',
            params: { stabilityDays: 5, repetitions: 4, chunkCount: 8 }
          })
        );
      } else {
        if (civicMode === 'electoral') {
          setEngineOutput(
            await aiService.analyzeCivic({
              mode: 'electoral',
              method: 'dhondt',
              totalSeats: 10,
              parties: [
                { party: 'List Alpha', votes: 120000 },
                { party: 'List Beta', votes: 85000 },
                { party: 'List Gamma', votes: 35000 }
              ]
            })
          );
        } else if (civicMode === 'budget') {
          setEngineOutput(
            await aiService.analyzeCivic({
              mode: 'budget',
              revenue: 1200,
              expenditures: [
                { sector: 'Education', amount: 400 },
                { sector: 'Healthcare', amount: 450 },
                { sector: 'Infrastructure', amount: 400 }
              ]
            })
          );
        } else {
          setEngineOutput(
            await aiService.analyzeCivic({
              mode: 'policy',
              prompt: civicPrompt,
              jurisdiction: 'Comparative Constitutional Democracy',
              asOfDate: '2026'
            })
          );
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Engine execution failed.');
    } finally {
      setEngineBusy(false);
    }
  };

  const handleRunTests = async () => {
    setTestBusy(true);
    setErrorMsg(null);
    try {
      const report = await aiService.runEcosystemSelfTests();
      setTestReport(report);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ecosystem self-tests failed.');
    } finally {
      setTestBusy(false);
    }
  };

  const handleRefreshManifests = async () => {
    setManifestBusy(true);
    setErrorMsg(null);
    try {
      const out = await aiService.refreshEcosystemManifests();
      setManifestReport(out);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Manifest refresh failed.');
    } finally {
      setManifestBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="HI Universal Neural Intelligence Ecosystem Hub"
    >
      <div className="w-full max-w-6xl max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-[#090d16] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1320]">
          <div className="flex items-center gap-3">
            <Cpu className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                HI Universal Neural Intelligence Ecosystem
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                20 Specialists · 14 Math Modules · 8 Epistemic Tiers · Local Vault ({statusData?.vaultSummary?.totalDocuments ?? 0} docs)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleOfflineMode}
              disabled={modeBusy || loadingStatus}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border cursor-pointer transition-colors ${
                isOffline
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title="Toggle strict OFFLINE_INTELLIGENCE isolation vs ONLINE_ACQUISITION"
            >
              {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{currentMode}</span>
            </button>

            <button
              type="button"
              onClick={handleRefreshManifests}
              disabled={manifestBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${manifestBusy ? 'animate-spin' : ''}`} />
              <span>Sync 6 Manifests</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              aria-label="Close Ecosystem Hub"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 bg-white dark:bg-[#090d16] overflow-x-auto">
          {[
            { id: 'router' as const, label: 'Universal Router (MoE)' },
            { id: 'specialists' as const, label: '20 Specialist Systems' },
            { id: 'engines' as const, label: '4 Deep Domain Engines' },
            { id: 'tests' as const, label: 'Offline & Self-Tests' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === t.id
                  ? 'border-cyan-500 text-cyan-700 dark:text-cyan-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {manifestReport && (
            <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-mono text-emerald-800 dark:text-emerald-300">
              Manifests refreshed ({manifestReport.filesWritten?.length || 6} files written at {manifestReport.generatedAt}): Sources={manifestReport.summary?.totalSources}, VaultDocs={manifestReport.summary?.totalVaultDocs}, Specialists={manifestReport.summary?.totalSpecialists}, ModelReady={String(manifestReport.summary?.modelReady)}.
            </div>
          )}

          {/* TAB 1: UNIVERSAL ROUTER */}
          {activeTab === 'router' && (
            <div className="space-y-4">
              <form onSubmit={handleRunRoute} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={routeQuery}
                  onChange={(e) => setRouteQuery(e.target.value)}
                  placeholder="Enter a multi-domain, mathematical, scientific, or policy query..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={routeBusy}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{routeBusy ? 'Routing...' : 'Route Query (Top 1–4)'}</span>
                </button>
              </form>

              {routeResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                      <div className="text-[11px] font-mono text-slate-500">OPERATION MODE</div>
                      <div className="text-xs font-semibold mt-1 font-mono">{routeResult.operationMode}</div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                      <div className="text-[11px] font-mono text-slate-500">ACTIVE SPECIALISTS</div>
                      <div className="text-xs font-semibold mt-1 font-mono tabular-nums">
                        {routeResult.routingDecision?.selectedSpecialists?.length} / 20 (sparse)
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                      <div className="text-[11px] font-mono text-slate-500">LOCAL VAULT HITS</div>
                      <div className="text-xs font-semibold mt-1 font-mono tabular-nums">
                        {routeResult.localVaultPassagesUsed} passages
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                      <div className="text-[11px] font-mono text-slate-500">VERIFICATION AUDIT</div>
                      <div className="text-xs font-semibold mt-1 font-mono">
                        {routeResult.verification?.status} ({routeResult.latencyMs} ms)
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-mono uppercase text-slate-500">Selected Specialist Gating Weights</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 font-mono">
                            <th className="py-1.5 pr-3">ID</th>
                            <th className="py-1.5 pr-3">Specialist</th>
                            <th className="py-1.5 pr-3">Gate Weight</th>
                            <th className="py-1.5">Tool Executed</th>
                          </tr>
                        </thead>
                        <tbody>
                          {routeResult.specialistResponses?.map((sp: any, idx: number) => {
                            const gate = routeResult.routingDecision?.selectedSpecialists?.[idx];
                            return (
                              <tr key={sp.specialistId} className="border-b border-slate-100 dark:border-slate-800/60">
                                <td className="py-2 pr-3 font-mono">{sp.specialistId}</td>
                                <td className="py-2 pr-3 font-medium">{sp.codeName}</td>
                                <td className="py-2 pr-3 font-mono tabular-nums">{gate?.gateWeight ?? '-'}</td>
                                <td className="py-2 text-slate-600 dark:text-slate-300">{sp.toolExecuted?.name || 'Local Index'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-mono uppercase text-slate-500">Synthesized Multi-Engine Output</div>
                    <pre className="whitespace-pre-wrap text-xs leading-relaxed font-sans text-slate-800 dark:text-slate-200">
                      {routeResult.synthesizedAnswer}
                    </pre>
                    {routeResult.neuralCorePass?.executed && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500">
                        HI Native Transformer ({routeResult.neuralCorePass.modelName}, {routeResult.neuralCorePass.parameterCount.toLocaleString()} params, {routeResult.neuralCorePass.tokensPerSec} tok/s): {routeResult.neuralCorePass.generatedSnippet}
                      </div>
                    )}
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                      {routeResult.computationalDisclosure}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: 20 SPECIALIST SYSTEMS */}
          {activeTab === 'specialists' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 max-h-[55vh] overflow-y-auto">
                {specialistsList.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSpecialistId(s.id)}
                    className={`w-full text-left px-3 py-2.5 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                      selectedSpecialistId === s.id
                        ? 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-900 dark:text-cyan-200'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div>
                      <span className="font-mono font-semibold mr-2">{s.id}</span>
                      <span className="font-medium">{s.codeName}</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{s.title}</div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">{s.offlineReady ? 'OFFLINE' : 'ONLINE'}</span>
                  </button>
                ))}
              </div>

              <div className="lg:col-span-7 space-y-4">
                <form onSubmit={handleQuerySpecialist} className="space-y-2">
                  <div className="text-xs font-mono text-slate-500">
                    Query Isolated Specialist: <strong className="text-slate-800 dark:text-slate-200">{selectedSpecialistId}</strong>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={specialistPrompt}
                      onChange={(e) => setSpecialistPrompt(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={specialistBusy}
                      className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      {specialistBusy ? 'Running...' : 'Query'}
                    </button>
                  </div>
                </form>

                {specialistResult && (
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {specialistResult.specialistId} · {specialistResult.codeName}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        Score: {specialistResult.relevanceScore}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{specialistResult.findingsSummary}</p>
                    {specialistResult.toolExecuted && (
                      <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 font-mono text-[11px]">
                        Tool: {specialistResult.toolExecuted.name} — {specialistResult.toolExecuted.summary}
                      </div>
                    )}
                    {specialistResult.uncertaintyOrSafetyNote && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        Boundary Note: {specialistResult.uncertaintyOrSafetyNote}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: 4 DEEP DOMAIN ENGINES */}
          {activeTab === 'engines' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'math' as const, label: 'HI-MATH ENGINE (14)', Icon: Calculator },
                  { id: 'science' as const, label: 'HI-SCIENCE ENGINE (8)', Icon: Microscope },
                  { id: 'human' as const, label: 'HI-HUMAN MODEL (5)', Icon: Brain },
                  { id: 'civic' as const, label: 'HI-CIVIC ENGINE', Icon: Scale }
                ].map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveEngine(id);
                      setEngineOutput(null);
                    }}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      activeEngine === id
                        ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/30 text-cyan-800 dark:text-cyan-200'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                {activeEngine === 'math' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {(['expression', 'quadratic', 'integral', 'number_theory', 'proof'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setMathTool(t)}
                          className={`px-2.5 py-1 rounded border text-xs font-mono cursor-pointer ${
                            mathTool === t
                              ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    {mathTool === 'expression' && (
                      <input
                        type="text"
                        value={mathExpr}
                        onChange={(e) => setMathExpr(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                    )}
                  </div>
                )}

                {activeEngine === 'science' && (
                  <textarea
                    rows={3}
                    value={sciText}
                    onChange={(e) => setSciText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                )}

                {activeEngine === 'human' && (
                  <div className="flex flex-wrap gap-2">
                    {(['memory_retention', 'cognitive_load', 'bounded_decision'] as const).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setHumanScenario(sc)}
                        className={`px-3 py-1.5 rounded border text-xs font-mono cursor-pointer ${
                          humanScenario === sc
                            ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {sc}
                      </button>
                    ))}
                  </div>
                )}

                {activeEngine === 'civic' && (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      {(['electoral', 'budget', 'policy'] as const).map((cm) => (
                        <button
                          key={cm}
                          type="button"
                          onClick={() => setCivicMode(cm)}
                          className={`px-3 py-1.5 rounded border text-xs font-mono cursor-pointer ${
                            civicMode === cm
                              ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {cm}
                        </button>
                      ))}
                    </div>
                    {civicMode === 'policy' && (
                      <input
                        type="text"
                        value={civicPrompt}
                        onChange={(e) => setCivicPrompt(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleRunDeepEngine}
                  disabled={engineBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{engineBusy ? 'Computing...' : `Execute ${activeEngine.toUpperCase()} Engine`}</span>
                </button>

                {engineOutput && (
                  <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono overflow-x-auto max-h-64">
                    {JSON.stringify(engineOutput, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: OFFLINE ISOLATION & COMPREHENSIVE SELF-TESTS */}
          {activeTab === 'tests' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                <div>
                  <div className="text-xs font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <span>Comprehensive Live Verification &amp; Offline Isolation Suite</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Executes 15 Math tests, 4 Science tests, 3 Human Model tests, 3 Civic tests, 20 Specialist checks, Selective Router test, and live HTTP network block check in OFFLINE_INTELLIGENCE mode.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunTests}
                  disabled={testBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{testBusy ? 'Running All Tests...' : 'Run Ecosystem Test Suite'}</span>
                </button>
              </div>

              {testReport && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 font-mono text-[11px]">SUITE VERDICT</div>
                      <div className="font-semibold mt-1 flex items-center gap-1.5">
                        <CheckCircle2 className={`w-4 h-4 ${testReport.allPassed ? 'text-emerald-500' : 'text-amber-500'}`} />
                        <span>{testReport.allPassed ? 'ALL PASSED' : 'PARTIAL'}</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 font-mono text-[11px]">MATH / SCI / HUM / CIV</div>
                      <div className="font-mono font-semibold mt-1 tabular-nums">
                        {testReport.mathEngine?.passed}/{testReport.mathEngine?.totalTests} · {testReport.scienceEngine?.passed}/{testReport.scienceEngine?.totalTests} · {testReport.humanModelEngine?.passed}/{testReport.humanModelEngine?.totalTests} · {testReport.civicEngine?.passed}/{testReport.civicEngine?.totalTests}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 font-mono text-[11px]">20 SPECIALISTS</div>
                      <div className="font-mono font-semibold mt-1 tabular-nums">
                        {testReport.specialists20?.passed} / {testReport.specialists20?.totalSpecialists} ({testReport.specialists20?.passRatePct}%)
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="text-slate-500 font-mono text-[11px]">OFFLINE ISOLATION</div>
                      <div className="font-mono font-semibold mt-1">
                        {testReport.offlineIsolationTest?.passed ? 'VERIFIED' : 'FAILED'}
                      </div>
                    </div>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-left font-mono text-[11px] text-slate-500">
                          <th className="py-2 px-3">Subsystem</th>
                          <th className="py-2 px-3">Result</th>
                          <th className="py-2 px-3">Measured Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        <tr>
                          <td className="py-2 px-3 font-mono">Universal Router (Quantum)</td>
                          <td className="py-2 px-3 font-mono">{testReport.universalRouterCheck?.passed ? 'PASS' : 'FAIL'}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            Selected: {testReport.universalRouterCheck?.quantumRoutingSelected?.join(', ')} (Verification: {testReport.universalRouterCheck?.verificationStatus})
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-mono">Offline Isolation Test</td>
                          <td className="py-2 px-3 font-mono">{testReport.offlineIsolationTest?.passed ? 'PASS' : 'FAIL'}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            Network blocked: {String(testReport.offlineIsolationTest?.networkBlockedInOfflineMode)}, Local router OK: {String(testReport.offlineIsolationTest?.localRouterSucceededOffline)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

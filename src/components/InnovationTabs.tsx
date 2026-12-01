/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Innovation Suite: 5 HI Search Innovations Display
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  Scale,
  Clock,
  GitFork,
  Share2,
  CheckCircle2,
  HelpCircle,
  ExternalLink,
  ArrowRight
} from 'lucide-react';
import { UnifiedPipelineResult } from '../engine/types';

interface InnovationTabsProps {
  innovations: UnifiedPipelineResult['innovations'];
  onRunSuggestedQuery?: (q: string) => void;
}

export const InnovationTabs: React.FC<InnovationTabsProps> = ({
  innovations,
  onRunSuggestedQuery
}) => {
  const [activeTab, setActiveTab] = useState<'truth' | 'gaps' | 'temporal' | 'decomposer' | 'connections'>('truth');

  const {
    knowledgeGaps,
    truthReconstruction,
    temporalIntelligence,
    questionDecomposition,
    connectionDiscovery
  } = innovations;

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl mb-6 overflow-hidden">
      {/* Tab Selectors */}
      <div className="flex items-center gap-1 p-1.5 bg-slate-950/60 border-b border-slate-800/80 overflow-x-auto text-xs font-medium">
        <button
          onClick={() => setActiveTab('truth')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'truth'
              ? 'bg-slate-800 text-cyan-300 font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <Scale className="w-3.5 h-3.5 text-cyan-400" />
          <span>Truth Reconstruction</span>
          {truthReconstruction && (
            <span className="ml-1 px-1.5 py-0.2 bg-cyan-950 text-cyan-300 rounded text-[10px] font-mono">
              {truthReconstruction.consensusScore}% Consensus
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('gaps')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'gaps'
              ? 'bg-slate-800 text-amber-300 font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          <span>Knowledge Gaps</span>
          {knowledgeGaps && knowledgeGaps.length > 0 && (
            <span className="ml-1 px-1.5 py-0.2 bg-amber-950 text-amber-300 rounded text-[10px] font-mono">
              {knowledgeGaps.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('temporal')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'temporal'
              ? 'bg-slate-800 text-sky-300 font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-sky-400" />
          <span>Temporal Intelligence</span>
        </button>

        <button
          onClick={() => setActiveTab('decomposer')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'decomposer'
              ? 'bg-slate-800 text-purple-300 font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <GitFork className="w-3.5 h-3.5 text-purple-400" />
          <span>Question Decomposer</span>
          {questionDecomposition?.isComplex && (
            <span className="ml-1 px-1.5 py-0.2 bg-purple-950 text-purple-300 rounded text-[10px] font-mono">
              {questionDecomposition.subQueries.length} parts
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('connections')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'connections'
              ? 'bg-slate-800 text-emerald-300 font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <Share2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Connection Discovery</span>
        </button>
      </div>

      {/* Tab Panels */}
      <div className="p-4">
        {/* 1. Truth Reconstruction Tab */}
        {activeTab === 'truth' && (
          <div className="space-y-4">
            {truthReconstruction ? (
              <>
                <div className="flex items-center justify-between gap-4 p-3 bg-slate-950/40 rounded-lg border border-slate-800">
                  <div>
                    <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Multi-Source Truth Synthesis
                    </div>
                    <div className="text-sm font-medium text-slate-200 mt-0.5">
                      {truthReconstruction.synthesis}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-slate-400">Consensus Metric</div>
                    <div className="text-xl font-bold font-mono text-cyan-400">
                      {truthReconstruction.consensusScore}%
                    </div>
                  </div>
                </div>

                {/* Established Facts */}
                <div>
                  <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Established Facts Across Independent Sources</span>
                  </h4>
                  <div className="space-y-2">
                    {truthReconstruction.establishedFacts.map((fact, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-900/80 rounded-lg border border-slate-800/80 text-sm">
                        <div className="text-slate-200">{fact.statement}</div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                          <span>Corroborated by:</span>
                          <span className="text-slate-400">{fact.sources.join(' · ')}</span>
                          <span>·</span>
                          <span className="font-mono text-emerald-400">
                            Confidence {Math.round(fact.confidence * 100)}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Disputed Claims */}
                {truthReconstruction.disputedClaims.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-amber-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Disputed Claims & Competing Perspectives</span>
                    </h4>
                    <div className="space-y-2">
                      {truthReconstruction.disputedClaims.map((claim, idx) => (
                        <div key={idx} className="p-2.5 bg-slate-900/80 rounded-lg border border-slate-800/80 text-sm">
                          <div className="font-medium text-slate-200">{claim.claim}</div>
                          <div className="mt-2 space-y-1.5 pl-2 border-l border-amber-500/30">
                            {claim.perspectives.map((p, pIdx) => (
                              <div key={pIdx} className="text-xs">
                                <span className="text-slate-300">{p.viewpoint}</span>
                                <span className="text-slate-500 ml-1">({p.sources.join(', ')})</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-slate-400 py-3 text-center">
                Multi-source agreement analysis ready.
              </div>
            )}
          </div>
        )}

        {/* 2. Knowledge Gaps Tab */}
        {activeTab === 'gaps' && (
          <div className="space-y-3">
            {knowledgeGaps && knowledgeGaps.length > 0 ? (
              knowledgeGaps.map((gap, idx) => (
                <div key={idx} className="p-3 bg-slate-900/80 rounded-lg border border-slate-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm text-slate-200">{gap.topic}</span>
                    <span className={`text-[11px] font-mono uppercase px-2 py-0.5 rounded ${
                      gap.severity === 'high' ? 'bg-rose-950 text-rose-300' :
                      gap.severity === 'medium' ? 'bg-amber-950 text-amber-300' :
                      'bg-slate-800 text-slate-400'
                    }`}>
                      {gap.severity} priority gap
                    </span>
                  </div>
                  <div className="text-xs text-amber-200/90 mt-1 font-medium">
                    Missing Facet: {gap.missingFacet}
                  </div>
                  <div className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {gap.explanation}
                  </div>

                  {gap.recommendedQueries.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-slate-500">Recommended follow-up:</span>
                      {gap.recommendedQueries.map((rq, rqIdx) => (
                        <button
                          key={rqIdx}
                          onClick={() => onRunSuggestedQuery && onRunSuggestedQuery(rq)}
                          className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded text-xs transition-colors cursor-pointer"
                        >
                          {rq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="text-sm text-slate-400 py-3 text-center">
                No significant knowledge gaps identified for this retrieval.
              </div>
            )}
          </div>
        )}

        {/* 3. Temporal Intelligence Tab */}
        {activeTab === 'temporal' && (
          <div className="space-y-3">
            <div className="text-xs text-slate-400 mb-2">
              Chronological fact evolution tracking historical milestones against present state (2026):
            </div>
            {temporalIntelligence && temporalIntelligence.length > 0 ? (
              <div className="relative pl-4 border-l border-slate-800 space-y-3">
                {temporalIntelligence.map((item, idx) => (
                  <div key={idx} className="relative">
                    <div className={`absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full ${
                      item.isCurrent ? 'bg-cyan-400 ring-4 ring-cyan-950' : 'bg-slate-600'
                    }`} />
                    <div className="p-2.5 bg-slate-900/80 rounded-lg border border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-medium text-cyan-300">
                          {item.temporalScope}
                        </span>
                        <span className={`text-[10px] font-mono uppercase px-1.5 py-0.2 rounded ${
                          item.isCurrent ? 'bg-emerald-950 text-emerald-300' : 'bg-slate-800 text-slate-400'
                        }`}>
                          {item.isCurrent ? 'Current Fact' : 'Historical Milestone'}
                        </span>
                      </div>
                      <div className="text-sm text-slate-200 mt-1">{item.fact}</div>
                      {item.supersededBy && (
                        <div className="text-xs text-amber-300/80 mt-1 font-mono">
                          ↳ Superseded: {item.supersededBy}
                        </div>
                      )}
                      <div className="text-xs text-slate-500 mt-1">
                        Sources: {item.sources.join(', ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-slate-400 py-3 text-center">
                Temporal records synchronized.
              </div>
            )}
          </div>
        )}

        {/* 4. Question Decomposer Tab */}
        {activeTab === 'decomposer' && (
          <div className="space-y-3">
            {questionDecomposition ? (
              <>
                <div className="text-xs text-slate-400 mb-2">
                  Query structure: {questionDecomposition.isComplex ? 'Multi-Part Complex Intent' : 'Atomic Query'}
                </div>
                {questionDecomposition.subQueries.map((sq, idx) => (
                  <div key={sq.id} className="p-3 bg-slate-900/80 rounded-lg border border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-300 flex items-center justify-center text-xs font-mono font-bold">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-medium text-slate-100">{sq.subQuestion}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 pl-7">
                      Purpose: {sq.purpose}
                    </div>
                    {sq.retrievedEvidence.length > 0 && (
                      <div className="mt-2 pl-7 space-y-1">
                        {sq.retrievedEvidence.map((ev, evIdx) => (
                          <div key={evIdx} className="text-xs text-slate-300 flex items-start gap-1.5">
                            <span className="text-purple-400 font-bold">•</span>
                            <span>{ev}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </>
            ) : (
              <div className="text-sm text-slate-400 py-3 text-center">
                Decomposition engine ready.
              </div>
            )}
          </div>
        )}

        {/* 5. Connection Discovery Tab */}
        {activeTab === 'connections' && (
          <div className="space-y-3">
            {connectionDiscovery ? (
              <div className="p-4 bg-slate-900/80 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-emerald-300">
                    {connectionDiscovery.connectingTheme}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    Strength: {Math.round(connectionDiscovery.relationshipStrength * 100)}%
                  </span>
                </div>

                {/* Graph Path Ribbon */}
                <div className="mt-3 flex items-center gap-1.5 overflow-x-auto py-2">
                  {connectionDiscovery.shortestPath.map((nodeName, nIdx) => (
                    <React.Fragment key={nIdx}>
                      <span className="px-2.5 py-1 bg-emerald-950/60 border border-emerald-800/60 text-emerald-200 rounded-md text-xs font-medium whitespace-nowrap">
                        {nodeName}
                      </span>
                      {nIdx < connectionDiscovery.shortestPath.length - 1 && (
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      )}
                    </React.Fragment>
                  ))}
                </div>

                {/* Evidence List */}
                <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Connecting Evidence & Discovery Mechanism:
                  </div>
                  {connectionDiscovery.evidence.map((ev, evIdx) => (
                    <div key={evIdx} className="text-xs text-slate-300 pl-2 border-l border-emerald-500/40 leading-relaxed">
                      {ev}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-900/60 rounded-lg border border-slate-800 text-center">
                <div className="text-sm text-slate-300 font-medium">Cross-Disciplinary Connection Discovery</div>
                <div className="text-xs text-slate-400 mt-1">
                  Try queries like: "What discoveries connect physics and biology?" or "Quantum computing and photosynthesis" to reveal latent multi-hop bridges.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

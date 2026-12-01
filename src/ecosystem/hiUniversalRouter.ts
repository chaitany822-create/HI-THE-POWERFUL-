/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI-UNIVERSAL ROUTER — Integrated Multi-Specialist & Offline-Capable Query Orchestrator (Part 10)
 *
 * Flow:
 *   1. Mode Check (ONLINE_ACQUISITION vs OFFLINE_INTELLIGENCE)
 *   2. Context & Memory Resolution + MoE Gate Selection via HI-NEURAL CORE (1..4 specialists)
 *   3. Isolated Specialist Knowledge + Local Vault Retrieval
 *   4. Deterministic Tool Execution (HI-MATH / HI-SCIENCE / HI-HUMAN / HI-CIVIC)
 *   5. Optional Neural Transformer Pass (HI/MODEL weights)
 *   6. Verification & Integrity Audit (HI-VERIFICATION CORE)
 */

import { globalOfflineMode, HIOperationMode } from './offlineModeManager';
import { globalHINeuralCore, NeuralGateDecision } from './hiNeuralCore';
import { querySingleSpecialist, SpecialistQueryResponse } from './hiSpecialists';
import { auditEcosystemOutput, VerificationAuditResult, VerificationEvidenceItem } from './hiVerificationCore';
import { globalContextManager } from '../gre/contextManager';
import { runUnifiedCognitiveLifecycle, UnifiedCognitiveLifecycleReport } from '../server/hiCognitiveHub';

export interface LocalVaultPassageAdapter {
  searchLocal: (query: string, topK?: number) => Array<{
    title: string;
    excerpt: string;
    url: string;
    sourceName: string;
    subjectDir: string;
    publicationDate?: string;
    sha256?: string;
  }>;
}

export interface UniversalRouteResult {
  query: string;
  resolvedQuery: string;
  operationMode: HIOperationMode;
  offlineCapableExecution: true;
  routingDecision: NeuralGateDecision;
  planSteps: string[];
  specialistResponses: SpecialistQueryResponse[];
  localVaultPassagesUsed: number;
  neuralCorePass: {
    executed: boolean;
    modelName: string | null;
    parameterCount: number;
    generatedSnippet: string;
    tokensPerSec: number;
  };
  synthesizedAnswer: string;
  verification: VerificationAuditResult;
  cognitiveLifecycle: UnifiedCognitiveLifecycleReport;
  computationalDisclosure: string;
  latencyMs: number;
}

class HIUniversalRouter {
  private vaultAdapter: LocalVaultPassageAdapter | null = null;

  public bindLocalVaultAdapter(adapter: LocalVaultPassageAdapter): void {
    this.vaultAdapter = adapter;
  }

  public async routeQuery(params: {
    query: string;
    sessionId?: string;
    maxSpecialists?: number;
  }): Promise<UniversalRouteResult> {
    const t0 = performance.now();
    const rawQuery = (params.query || '').trim();
    if (!rawQuery) {
      throw new Error('Query cannot be empty.');
    }

    const sessionId = params.sessionId || 'ecosystem_session';
    const resolved = globalHINeuralCore.resolveConversationQuery(sessionId, rawQuery);
    const resolvedQuery = resolved.resolvedQuery || rawQuery;

    // 1. Sparse MoE Specialist Gating (selects 1..4 relevant specialists)
    const maxSpecs = Math.max(1, Math.min(4, params.maxSpecialists ?? 4));
    const gate = globalHINeuralCore.gateSpecialists(resolvedQuery, maxSpecs);
    const selectedIds = gate.selectedSpecialists.map((s) => s.specialistId);
    const planSteps = globalHINeuralCore.decomposeTask(resolvedQuery, selectedIds);

    // 2. Strictly local Knowledge Vault lookup (works identically in OFFLINE_INTELLIGENCE mode!)
    const rawVaultHits = this.vaultAdapter ? this.vaultAdapter.searchLocal(resolvedQuery, 8) : [];
    const rerankedVaultHits = globalHINeuralCore.rerankPassages(resolvedQuery, rawVaultHits);

    // 3. Query ONLY gated specialists cleanly
    const specialistResponses = selectedIds.map((sid) =>
      querySingleSpecialist(sid, resolvedQuery, rerankedVaultHits)
    );

    // 4. Optional local Transformer weight continuation
    const neuralPass = globalHINeuralCore.runOptionalTransformerPass(resolvedQuery, 42);

    // 5. Synthesize attributed multi-specialist response
    const primary = specialistResponses[0];
    const sections: string[] = [];

    if (primary?.toolExecuted?.output && primary.specialistId === 'HI-02' && primary.toolExecuted.output.formattedAnswer) {
      sections.push(`**Exact Mathematical Result (${primary.codeName}):** ${primary.toolExecuted.output.formattedAnswer} [${primary.toolExecuted.output.certaintyTag}]`);
    }

    for (const sp of specialistResponses) {
      const toolTag = sp.toolExecuted ? ` *(Tool: ${sp.toolExecuted.name})*` : '';
      sections.push(`**${sp.specialistId} (${sp.codeName}):** ${sp.findingsSummary}${toolTag}`);
    }

    if (rerankedVaultHits.length > 0) {
      sections.push(
        `**Local Vault Grounding (${rerankedVaultHits.length} chunks, offline-ready):** ${rerankedVaultHits[0].title} — ${rerankedVaultHits[0].excerpt.slice(0, 320)}`
      );
    }

    const synthesizedAnswer = sections.join('\n\n');

    // 6. Verify with HI-VERIFICATION CORE
    const evidenceItems: VerificationEvidenceItem[] = [
      ...rerankedVaultHits.slice(0, 4).map((h) => ({
        title: h.title,
        url: h.url,
        sourceName: `${h.sourceName} [${h.subjectDir}]`,
        publicationDate: h.publicationDate,
        sha256: h.sha256,
        excerpt: h.excerpt
      })),
      ...specialistResponses.flatMap((sp) =>
        sp.isolatedIndexMatches.slice(0, 1).map((m) => ({
          title: m.title,
          sourceName: `${sp.codeName} (${m.sourceName})`,
          excerpt: m.summary
        }))
      )
    ];

    const toolCount = specialistResponses.filter((s) => Boolean(s.toolExecuted?.output || s.toolExecuted)).length;
    const verification = auditEcosystemOutput({
      query: resolvedQuery,
      answerText: synthesizedAnswer,
      evidenceItems,
      toolOutputsCount: toolCount
    });

    const cognitiveLifecycle = runUnifiedCognitiveLifecycle(resolvedQuery, {
      draftOutput: synthesizedAnswer,
      sessionId
    });

    globalContextManager.addTurn(sessionId, 'user', rawQuery);
    globalContextManager.addTurn(sessionId, 'assistant', synthesizedAnswer);

    return {
      query: rawQuery,
      resolvedQuery,
      operationMode: globalOfflineMode.getMode(),
      offlineCapableExecution: true,
      routingDecision: gate,
      planSteps,
      specialistResponses,
      localVaultPassagesUsed: rerankedVaultHits.length,
      neuralCorePass: neuralPass,
      synthesizedAnswer,
      verification,
      cognitiveLifecycle,
      computationalDisclosure: globalHINeuralCore.computationalDisclosure,
      latencyMs: Math.max(1, Math.round(performance.now() - t0))
    };
  }
}

export const globalHIUniversalRouter = new HIUniversalRouter();

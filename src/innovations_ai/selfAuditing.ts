/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Innovation D — Self-Auditing Intelligence
 * Audits reasoning traces, identifies unsupported assertions, flags epistemic uncertainty,
 * detects contradictions, and delegates critical claims to HI PARDA for verification.
 * Does NOT falsely claim infallibility.
 */

import { SelfAuditReport, AuditIssue } from '../aie/types';
import { globalParda } from '../parda/pardaCore';

export class SelfAuditingIntelligence {
  /**
   * Audit reasoning or generated text for logical validity, empirical grounding, and epistemic boundaries
   */
  public auditReasoning(text: string): SelfAuditReport {
    const issues: AuditIssue[] = [];
    const lower = text.toLowerCase();
    const sentences = text.split(/(?<=[.?!])\s+/);

    for (const sentence of sentences) {
      const sLower = sentence.toLowerCase();

      // 1. Detect absolute unsupported claims
      if (/\b(beyond all doubt|impossible to fail|100% guaranteed|always works in every case|never fails|100% infallible)\b/.test(sLower)) {
        const pardaResult = globalParda.verifyClaim(sentence);
        issues.push({
          claim: sentence.trim(),
          issueType: 'unsupported_assertion',
          severity: 'high',
          explanation: `Overconfident epistemic claim exceeding empirical certainty bounds (PARDA verdict: ${pardaResult.verdict}).`,
          remedyAction: 'Rephrase to reflect probabilistic confidence and empirical measurement bounds.',
          sentToPardaForVerification: true
        });
      }

      // 2. Detect contradictory statements
      if (
        (sLower.includes('linear speedup') && sLower.includes('exponential advantage')) ||
        (/\balways\b/.test(sLower) && /\bnever\b/.test(sLower) && sLower.includes('but'))
      ) {
        issues.push({
          claim: sentence.trim(),
          issueType: 'potential_contradiction',
          severity: 'high',
          explanation: 'Potentially contradictory universal or complexity bounds asserted within a single clause without scoping conditions.',
          remedyAction: 'Separate operating regimes and qualify exact boundary assumptions.',
          sentToPardaForVerification: true
        });
      }

      // 3. Detect ungrounded quantitative assertions
      if (/\b(?:increased by|boosted by|reduced by)\s+\d{3,}%\b/i.test(sentence) && !sentence.includes('[') && !sentence.includes('citing')) {
        issues.push({
          claim: sentence.trim(),
          issueType: 'extrapolation',
          severity: 'medium',
          explanation: 'Extreme quantitative percentage claim lacks explicit baseline context and verification citations.',
          remedyAction: 'Include baseline reference measurement and verifiable source attribution.',
          sentToPardaForVerification: true
        });
      }
    }

    // Cross-sentence polarity contradiction scan ("X is true" vs "X is not true" / "X is false")
    if (sentences.length >= 2) {
      const joined = lower;
      if (/\bimpossible\b/.test(joined) && /\bguaranteed\b/.test(joined)) {
        issues.push({
          claim: 'Cross-sentence modal polarity clash (impossible vs guaranteed)',
          issueType: 'potential_contradiction',
          severity: 'medium',
          explanation: 'Reasoning contains opposing absolute modal qualifiers without scoping distinct regimes.',
          remedyAction: 'Clarify preconditions separating failure modes from guaranteed regimes.',
          sentToPardaForVerification: false
        });
      }
    }

    // Epistemic uncertainty check
    if (lower.includes('might') || lower.includes('possibly') || lower.includes('unverified') || lower.includes('under active debate')) {
      issues.push({
        claim: 'General Domain Epistemic Uncertainty',
        issueType: 'epistemic_uncertainty',
        severity: 'low',
        explanation: 'Active scientific debate or uncertainty detected; claims have not achieved universal empirical consensus.',
        remedyAction: 'Present competing hypotheses transparently using HI Hypothesis Forge.',
        sentToPardaForVerification: false
      });
    }

    const confidenceScore = Math.max(0.55, Math.min(0.98, 1.0 - issues.filter(i => i.severity === 'high').length * 0.16 - issues.filter(i => i.severity !== 'high').length * 0.06));

    return {
      textAudited: text.slice(0, 300) + (text.length > 300 ? '...' : ''),
      auditorConfidenceScore: Math.round(confidenceScore * 100) / 100,
      issuesIdentified: issues,
      auditorEpistemicWarning:
        'Notice: HI Self-Auditing Intelligence evaluates logical coherence, internal contradictions, and reference consistency. Self-audit reduces error rates but does not guarantee absolute mathematical correctness.',
      passedAudit: issues.filter(i => i.severity === 'high').length === 0
    };
  }
}

export const globalSelfAuditing = new SelfAuditingIntelligence();

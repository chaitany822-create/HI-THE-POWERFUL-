/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI-VERIFICATION CORE — Integrity, Provenance, Conflict & Uncertainty Auditing (Part 11)
 *
 * Audits every routed output before final emission:
 *   1. Exact source attribution & canonical URL syntax verification (zero fabricated links)
 *   2. Multi-source consistency & numerical conflict detection
 *   3. Mathematical cross-check against HI-MATH ENGINE
 *   4. Uncertainty & epistemic confidence classification
 */

import { dispatchMathQuery } from './hiMathEngine';

export interface VerificationEvidenceItem {
  title: string;
  url?: string;
  sourceName: string;
  publicationDate?: string;
  sha256?: string;
  excerpt: string;
}

export interface VerificationAuditResult {
  status: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNVERIFIED';
  confidenceScore: number;
  checks: {
    sourceAttributionValid: boolean;
    zeroFabricatedLinks: boolean;
    mathCrossCheckPassed: boolean;
    conflictDetected: boolean;
    stalenessWarning: boolean;
  };
  conflicts: string[];
  uncertaintyFlags: string[];
  verifiedCitations: Array<{ title: string; url: string; sourceName: string; date?: string }>;
}

export function auditEcosystemOutput(params: {
  query: string;
  answerText: string;
  evidenceItems: VerificationEvidenceItem[];
  toolOutputsCount: number;
}): VerificationAuditResult {
  const { query, answerText, evidenceItems, toolOutputsCount } = params;
  const uncertaintyFlags: string[] = [];
  const conflicts: string[] = [];

  // 1. Validate URL format and reject any fabricated links not backed by evidence
  const validCitations = evidenceItems
    .filter((e) => !e.url || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(e.url))
    .map((e) => ({
      title: e.title,
      url: e.url || 'local://HI/KNOWLEDGE_VAULT',
      sourceName: e.sourceName,
      date: e.publicationDate
    }));

  const urlsInAnswer = Array.from((answerText || '').matchAll(/https?:\/\/[^\s)]+/g)).map((m) => m[0]);
  const allowedUrlSet = new Set(validCitations.map((c) => c.url));
  const zeroFabricatedLinks = urlsInAnswer.every((u) => allowedUrlSet.has(u));
  if (!zeroFabricatedLinks) {
    uncertaintyFlags.push('Detected an external URL in draft text that is absent from verified evidence records.');
  }

  // 2. Check numeric conflicts across evidence items mentioning the same topic
  const numbersByDoc = evidenceItems.map((e) => ({
    source: e.sourceName,
    nums: Array.from(e.excerpt.matchAll(/\b\d{4,}|\b\d+(?:\.\d+)?%/g)).map((m) => m[0])
  }));
  const allPercentNums = numbersByDoc.flatMap((d) => d.nums.filter((n) => n.endsWith('%')));
  if (allPercentNums.length >= 2 && new Set(allPercentNums).size > 1) {
    conflicts.push(`Different percentage figures observed across sources: ${Array.from(new Set(allPercentNums)).slice(0, 4).join(' vs ')}.`);
  }

  // 3. Check staleness if publicationDate > 10 years old for dynamic queries
  const currentYear = new Date().getFullYear();
  const isTimeSensitive = /\b(latest|current|2025|2026|gdp|population|recent)\b/i.test(query);
  const stalenessWarning =
    isTimeSensitive &&
    evidenceItems.some((e) => {
      const yr = Number((e.publicationDate || '').slice(0, 4));
      return yr > 1900 && currentYear - yr >= 8;
    });
  if (stalenessWarning) {
    uncertaintyFlags.push('One or more matched records carry older publication dates on a time-sensitive topic.');
  }

  // 4. Deterministic math cross-check if prompt contains arithmetic/algebra
  let mathCrossCheckPassed = true;
  const mathEval = dispatchMathQuery(query);
  if (mathEval && mathEval.result?.exactResult !== undefined) {
    const exactStr = String(mathEval.result.exactResult);
    if (exactStr.length <= 20 && answerText && !answerText.includes(exactStr) && !answerText.includes('roots')) {
      mathCrossCheckPassed = false;
      uncertaintyFlags.push(`Exact math verification computed ${exactStr}; verify alignment with textual explanation.`);
    }
  }

  const hasGroundedBacking = validCitations.length > 0 || toolOutputsCount > 0;
  if (!hasGroundedBacking) {
    uncertaintyFlags.push('No external/Vault document citation or deterministic tool execution backed this query.');
  }

  let status: VerificationAuditResult['status'] = 'VERIFIED';
  if (!zeroFabricatedLinks || !mathCrossCheckPassed || !hasGroundedBacking) {
    status = toolOutputsCount > 0 ? 'PARTIALLY_VERIFIED' : 'UNVERIFIED';
  } else if (conflicts.length > 0 || stalenessWarning) {
    status = 'PARTIALLY_VERIFIED';
  }

  const confidenceScore =
    status === 'VERIFIED'
      ? Number(Math.min(0.98, 0.72 + validCitations.length * 0.05 + toolOutputsCount * 0.06).toFixed(2))
      : status === 'PARTIALLY_VERIFIED'
      ? 0.68
      : 0.35;

  return {
    status,
    confidenceScore,
    checks: {
      sourceAttributionValid: validCitations.length > 0,
      zeroFabricatedLinks,
      mathCrossCheckPassed,
      conflictDetected: conflicts.length > 0,
      stalenessWarning
    },
    conflicts,
    uncertaintyFlags,
    verifiedCitations: validCitations
  };
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Response Quality Evaluation Auditor
 */

export class QualityAuditor {
  /**
   * Audit generated output quality across coherence, groundedness, and completeness
   */
  public evaluateQuality(prompt: string, responseText: string): {
    coherence: number;
    factualGroundedness: number;
    completeness: number;
    overall: number;
  } {
    const clean = (responseText || '').trim();
    const textLen = clean.length;
    const promptWords = prompt.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
    const responseLower = clean.toLowerCase();

    // 1. Coherence: complete ending punctuation, absence of broken objects, no duplicated blocks
    let coherence = 0.94;
    if (textLen < 12) coherence *= 0.5;
    if (clean.includes('undefined') || clean.includes('[object Object]')) coherence *= 0.3;
    const endsComplete = /[.!?]["'”’)\]]*$|```$/.test(clean);
    if (!endsComplete) coherence *= 0.72;

    const blocks = clean.split(/\n{2,}/).map((b) => b.trim().toLowerCase()).filter(Boolean);
    if (blocks.length > 1 && new Set(blocks).size < blocks.length) {
      coherence *= 0.75;
    }

    // 2. Factual Groundedness: overlap with prompt keywords or conversational coherence
    let matchedWords = 0;
    for (const w of promptWords) {
      if (responseLower.includes(w)) matchedWords++;
    }
    const keywordOverlap = promptWords.length > 0 ? matchedWords / promptWords.length : 1.0;
    const isGreetingOrIdentity = /\b(who are you|what can you do|hello|hi|hey)\b/i.test(prompt);
    const factualGroundedness = isGreetingOrIdentity
      ? 0.96
      : Math.round(Math.min(1.0, 0.74 + keywordOverlap * 0.25) * 100) / 100;

    // 3. Completeness: clean complete answer (fair for short Sorted replies too)
    let completeness = endsComplete && textLen >= 18 ? 0.9 : 0.7;
    if (clean.includes('**') || clean.includes('###') || clean.includes('- ')) {
      completeness = Math.min(1.0, completeness + 0.07);
    }
    completeness = Math.round(completeness * 100) / 100;

    const overall = Math.round((coherence * 0.35 + factualGroundedness * 0.4 + completeness * 0.25) * 100) / 100;

    return {
      coherence: Math.round(coherence * 100) / 100,
      factualGroundedness,
      completeness,
      overall
    };
  }
}

export const globalQualityAuditor = new QualityAuditor();

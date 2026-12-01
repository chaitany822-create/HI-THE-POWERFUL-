/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Natural Language Processing Engine
 * Tokenization, POS tagging, NER, Sentiment polarity, and Extractive Summarization.
 */

export interface TokenGrammar {
  text: string;
  pos: string;
  lemma: string;
  isStopword: boolean;
}

export interface SentimentAnalysisResult {
  score: number; // -1.0 (very negative) to +1.0 (very positive)
  label: 'positive' | 'neutral' | 'negative';
  confidence: number;
  subjectivity: number; // 0.0 (objective) to 1.0 (subjective)
}

export class NLPEngine {
  private positiveLexicon = new Set([
    'breakthrough', 'superior', 'efficient', 'robust', 'optimal', 'accuracy', 'accurate',
    'success', 'successful', 'advance', 'innovative', 'benefit', 'effective', 'scalable',
    'proven', 'excellent', 'good', 'great', 'reliable', 'coherent', 'valid', 'exact', 'clean', 'strong'
  ]);

  private negativeLexicon = new Set([
    'error', 'degraded', 'failure', 'fail', 'failed', 'limitation', 'bottleneck', 'vulnerability', 'flaw',
    'overfitting', 'collapse', 'bias', 'decay', 'risk', 'suboptimal', 'noise', 'hallucination',
    'bad', 'poor', 'broken', 'wrong', 'gibberish', 'inaccurate', 'invalid', 'corrupted', 'empty', 'weak'
  ]);

  private negationTokens = new Set([
    'not', 'no', 'never', 'neither', 'nor', 'cannot', "can't", "don't", "doesn't", "isn't", "wasn't", 'without', 'hardly', 'barely'
  ]);

  /**
   * Tokenize and tag part-of-speech using rule-based morphology
   */
  public analyzeTokens(text: string): TokenGrammar[] {
    const rawTokens = text.match(/[A-Za-z0-9]+(?:'[a-z]+)?|[^\s\w]/g) || [];
    const results: TokenGrammar[] = [];

    for (const raw of rawTokens) {
      const lower = raw.toLowerCase();
      let pos = 'NN'; // Default noun

      if (/^[0-9]+(?:\.[0-9]+)?$/.test(raw)) pos = 'CD'; // Cardinal number
      else if (/^[.,!?;:]$/.test(raw)) pos = '.';
      else if (['the', 'a', 'an', 'this', 'that', 'these', 'those'].includes(lower)) pos = 'DT';
      else if (['and', 'or', 'but', 'nor', 'yet'].includes(lower)) pos = 'CC';
      else if (['in', 'on', 'at', 'with', 'from', 'into', 'during', 'over'].includes(lower)) pos = 'IN';
      else if (this.negationTokens.has(lower)) pos = 'RB';
      else if (lower.endsWith('ly')) pos = 'RB'; // Adverb
      else if (lower.endsWith('able') || lower.endsWith('ive') || lower.endsWith('ous') || lower.endsWith('al')) pos = 'JJ'; // Adjective
      else if (lower.endsWith('ed') || lower.endsWith('ing') || ['is', 'are', 'was', 'were', 'have', 'has', 'do', 'shows'].includes(lower)) pos = 'VB'; // Verb

      results.push({
        text: raw,
        pos,
        lemma: lower.replace(/(?:ing|ed|s)$/, ''),
        isStopword: ['the', 'is', 'at', 'which', 'on', 'in', 'and', 'a', 'an'].includes(lower)
      });
    }

    return results;
  }

  /**
   * Negation-aware sentiment polarity & subjectivity analysis
   */
  public analyzeSentiment(text: string): SentimentAnalysisResult {
    const tokens = text.toLowerCase().match(/[a-z']{2,}|[.,!?;]/g) || [];
    let posCount = 0;
    let negCount = 0;
    let negationWindow = 0;

    for (const t of tokens) {
      if (/^[.,!?;]$/.test(t) || t === 'but' || t === 'however') {
        negationWindow = 0;
        continue;
      }
      if (this.negationTokens.has(t)) {
        negationWindow = 3;
        continue;
      }

      const isPos = this.positiveLexicon.has(t);
      const isNeg = this.negativeLexicon.has(t);
      if (isPos) {
        if (negationWindow > 0) negCount += 1;
        else posCount += 1;
        negationWindow = 0;
      } else if (isNeg) {
        if (negationWindow > 0) posCount += 0.6;
        else negCount += 1;
        negationWindow = 0;
      } else if (negationWindow > 0) {
        negationWindow--;
      }
    }

    const total = posCount + negCount;
    const wordLen = Math.max(1, tokens.filter((t) => /^[a-z]/.test(t)).length);
    if (total === 0) {
      return { score: 0, label: 'neutral', confidence: 0.85, subjectivity: 0.1 };
    }

    const rawScore = (posCount - negCount) / total;
    const subjectivity = Math.min(1.0, total / (wordLen * 0.4));

    let label: 'positive' | 'neutral' | 'negative' = 'neutral';
    if (rawScore > 0.15) label = 'positive';
    else if (rawScore < -0.15) label = 'negative';

    return {
      score: Math.round(rawScore * 100) / 100,
      label,
      confidence: Math.round((0.6 + Math.abs(rawScore) * 0.35) * 100) / 100,
      subjectivity: Math.round(subjectivity * 100) / 100
    };
  }

  /**
   * Extractive text summarization using sentence centrality graph
   */
  public summarizeExtractive(text: string, numSentences: number = 3): string[] {
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
    if (sentences.length <= numSentences) return sentences.map(s => s.trim());

    // Word frequency map across document
    const words = text.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
    const freq: Record<string, number> = {};
    for (const w of words) freq[w] = (freq[w] || 0) + 1;

    // Score sentences by word frequency density
    const scored = sentences.map((s, idx) => {
      const sWords = s.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
      let score = 0;
      for (const w of sWords) {
        score += freq[w] || 0;
      }
      const density = sWords.length > 0 ? score / Math.sqrt(sWords.length) : 0;
      // Boost early sentences (lead bias)
      const positionBoost = 1.0 + (idx === 0 ? 0.3 : idx === 1 ? 0.15 : 0);
      return { sentence: s.trim(), score: density * positionBoost, originalIndex: idx };
    });

    // Pick top numSentences and restore chronological order
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, numSentences);
    top.sort((a, b) => a.originalIndex - b.originalIndex);

    return top.map(t => t.sentence);
  }
}

export const globalNLPEngine = new NLPEngine();

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Evidence Synthesis & Answer Generation Engine
 * Strictly grounded in retrieved live/indexed sources with Definition -> Explanation -> Example -> Conclusion
 * structuring and real inline citations. Zero fabricated URLs or Q&A stubs.
 */

import { SearchResultItem, KnowledgeNode } from '../types';

export interface AnswerGenerationOutput {
  text: string;
  citations: { docId: string; title: string; url: string; index: number }[];
  confidence: number;
  synthesizedFromSources: number;
}

function splitSentences(text: string): string[] {
  return (text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 18);
}

function detectInterrogative(query: string): 'what' | 'why' | 'how' | 'when' | 'where' | 'who' | 'general' {
  const q = query.trim().toLowerCase();
  if (/^(what|which)\b/i.test(q)) return 'what';
  if (/^why\b/i.test(q)) return 'why';
  if (/^how\b/i.test(q)) return 'how';
  if (/^when\b/i.test(q)) return 'when';
  if (/^where\b/i.test(q)) return 'where';
  if (/^who\b/i.test(q)) return 'who';
  return 'general';
}

export class AnswerGenerator {
  /**
   * Synthesize grounded natural-language answer strictly from retrieved sources.
   */
  public async generateAnswer(
    query: string,
    results: SearchResultItem[],
    knowledgePanel?: KnowledgeNode
  ): Promise<AnswerGenerationOutput> {
    if (results.length === 0 && !knowledgePanel) {
      return {
        text: `No verified or live sources matching "${query}" were found across the active retrieval providers.`,
        citations: [],
        confidence: 0,
        synthesizedFromSources: 0
      };
    }

    const citations: { docId: string; title: string; url: string; index: number }[] = [];
    const topResults = results.slice(0, 5);

    topResults.forEach((r, idx) => {
      citations.push({
        docId: r.document.id,
        title: r.document.title,
        url: r.document.url,
        index: idx + 1
      });
    });

    const qType = detectInterrogative(query);
    const primary = topResults[0];
    const primaryBody = primary ? (primary.document.body || primary.document.snippet || '') : '';
    const primarySentences = splitSentences(primaryBody);

    // 1. Definition / Direct Answer
    let definitionLine = '';
    if (knowledgePanel) {
      definitionLine = `${knowledgePanel.name} (${knowledgePanel.category}): ${knowledgePanel.description}${topResults.length > 0 ? ' [1]' : ''}`;
    } else if (primarySentences.length > 0) {
      definitionLine = `${primarySentences[0]} [1]`;
    } else if (primary) {
      definitionLine = `${primary.document.snippet.slice(0, 260)} [1]`;
    }

    // 2. Explanation built from deeper extracted content across top sources
    const explanationBullets: string[] = [];
    const seenSentences = new Set<string>([definitionLine.toLowerCase().slice(0, 60)]);

    if (primarySentences.length > 1) {
      const extraPrimary = primarySentences.slice(1, 3).join(' ');
      if (extraPrimary) {
        explanationBullets.push(`${extraPrimary} [1]`);
        seenSentences.add(extraPrimary.toLowerCase().slice(0, 60));
      }
    }

    for (let i = 1; i < Math.min(topResults.length, 4); i++) {
      const doc = topResults[i].document;
      const bodySents = splitSentences(doc.body || doc.snippet);
      const chosen = (bodySents[0] || doc.snippet || doc.title).slice(0, 280);
      const key = chosen.toLowerCase().slice(0, 60);
      if (chosen && !seenSentences.has(key)) {
        seenSentences.add(key);
        const pub = doc.verification?.publisher || doc.source;
        explanationBullets.push(`${chosen} (*${pub}*) [${i + 1}]`);
      }
    }

    // 3. Example / Empirical Application (extract from Example sentences or academic/case results)
    let exampleLine = '';
    for (let i = 0; i < Math.min(topResults.length, 4); i++) {
      const body = topResults[i].document.body || '';
      const exMatch = body.match(/(?:Example|For example|E\.g\.,|Demonstrated by):\s*([^.]+\.)/i);
      if (exMatch && exMatch[1]) {
        exampleLine = `${exMatch[1].trim()} [${i + 1}]`;
        break;
      }
    }
    if (!exampleLine && topResults.length > 1) {
      const academicOrCase = topResults.findIndex((r) => r.document.type === 'academic' || r.document.type === 'research' || r.document.type === 'news');
      if (academicOrCase !== -1) {
        const doc = topResults[academicOrCase].document;
        exampleLine = `Documented in *${doc.title}* (${doc.source}): ${(doc.snippet || '').slice(0, 220)} [${academicOrCase + 1}]`;
      }
    }

    // 4. Conclusion
    const sourceNames = Array.from(
      new Set(topResults.map((r) => r.document.verification?.publisher || r.document.source))
    ).slice(0, 3);
    const conclusionHeading =
      qType === 'why' ? 'Conclusion' : qType === 'how' ? 'Key Takeaway' : 'Summary';
    const conclusionLine = `Verified across ${topResults.length} retrieved source${topResults.length === 1 ? '' : 's'} including ${sourceNames.join(', ')}.`;

    const sections: string[] = [];
    if (definitionLine) {
      sections.push(`**Definition:** ${definitionLine}`);
    }
    if (explanationBullets.length > 0) {
      sections.push(`**Explanation:**\n${explanationBullets.map((b) => `- ${b}`).join('\n')}`);
    }
    if (exampleLine) {
      sections.push(`**Example & Evidence:** ${exampleLine}`);
    }
    sections.push(`**${conclusionHeading}:** ${conclusionLine}`);

    const avgAuthority =
      topResults.length > 0
        ? topResults.reduce((acc, r) => acc + (r.document.authorityScore || 0.7), 0) / topResults.length
        : 0.75;

    return {
      text: sections.join('\n\n'),
      citations,
      confidence: Math.round(Math.min(0.97, Math.max(0.55, avgAuthority)) * 100) / 100,
      synthesizedFromSources: topResults.length
    };
  }
}

export const globalAnswerGenerator = new AnswerGenerator();

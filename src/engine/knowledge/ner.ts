/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Named Entity Recognition (NER) and Classification Engine
 */

import { KnowledgeGraph, globalKnowledgeGraph } from './knowledgeGraph';
import { KnowledgeNode, EntityCategory } from '../types';

export interface RecognizedEntityMatch {
  node: KnowledgeNode;
  matchedText: string;
  startIndex: number;
  endIndex: number;
  confidence: number;
  category: EntityCategory;
}

export class NamedEntityRecognizer {
  private kg: KnowledgeGraph;

  constructor(kg: KnowledgeGraph = globalKnowledgeGraph) {
    this.kg = kg;
  }

  /**
   * Extract named entities from a query or text string
   */
  public extractEntities(text: string): RecognizedEntityMatch[] {
    const matches: RecognizedEntityMatch[] = [];
    if (!text || text.trim().length === 0) return matches;

    const lower = text.toLowerCase();
    const allNodes = this.kg.getAllNodes();

    // Check each node and its aliases against the text
    for (const node of allNodes) {
      // 1. Direct name check
      const nameLower = node.name.toLowerCase();
      let pos = lower.indexOf(nameLower);
      if (pos !== -1) {
        matches.push({
          node,
          matchedText: text.substring(pos, pos + nameLower.length),
          startIndex: pos,
          endIndex: pos + nameLower.length,
          confidence: 0.98,
          category: node.category
        });
        continue;
      }

      // 2. Aliases check
      for (const alias of node.aliases) {
        const aliasLower = alias.toLowerCase();
        pos = lower.indexOf(aliasLower);
        if (pos !== -1) {
          matches.push({
            node,
            matchedText: text.substring(pos, pos + aliasLower.length),
            startIndex: pos,
            endIndex: pos + aliasLower.length,
            confidence: 0.92,
            category: node.category
          });
          break;
        }
      }
    }

    // Heuristic & pattern-based entity detectors across Person, Organization, ScientificConcept, Event, Place
    const heuristics: { pattern: RegExp; category: EntityCategory; confidence: number }[] = [
      { pattern: /\b(India|China|France|United States|Germany|Japan|United Kingdom|Switzerland|Bangladesh|Nepal|Pakistan)\b/gi, category: 'Place', confidence: 0.93 },
      { pattern: /\b(NASA|ESA|CERN|MIT|NOAA|WHO|ISRO|Stanford|UNESCO)\b/g, category: 'Organization', confidence: 0.94 },
      { pattern: /\b(French Revolution|World War (?:I|II)|Industrial Revolution)\b/gi, category: 'Event', confidence: 0.92 },
      { pattern: /\b(General Relativity|Special Relativity|Quantum Computing|Quantum Mechanics|Transition State Theory|Singular Value Decomposition|Photosynthesis|Artificial Intelligence|Biophysics|Renewable Energy|Thermodynamics)\b/gi, category: 'ScientificConcept', confidence: 0.91 },
      { pattern: /\b(Tyrannosaurus rex|T-Rex|Velociraptor|Triceratops)\b/gi, category: 'Taxon', confidence: 0.92 },
      // Multi-word capitalized Person / Named Entities (2–3 Title Case words excluding sentence starters/stopwords)
      { pattern: /\b([A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\b/g, category: 'Person', confidence: 0.82 }
    ];

    for (const h of heuristics) {
      for (const match of text.matchAll(h.pattern)) {
        if (match.index === undefined) continue;
        const matchedStr = match[0].trim();
        if (/^(The |All |Some |Can |What |Why |How |When |Where |Who )/i.test(matchedStr)) continue;
        const alreadyCovered = matches.some(
          (m) => (match.index! >= m.startIndex && match.index! < m.endIndex) || Math.abs(m.startIndex - match.index!) < 2
        );
        if (alreadyCovered) continue;

        const existing = this.kg.findNodeByName(matchedStr);
        const node: KnowledgeNode = existing || {
          id: `ent_${h.category.toLowerCase()}_${matchedStr.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          name: matchedStr,
          aliases: [],
          category: h.category,
          description: `${h.category} entity extracted from text`,
          attributes: {},
          relatedEntities: []
        };
        matches.push({
          node,
          matchedText: matchedStr,
          startIndex: match.index,
          endIndex: match.index + matchedStr.length,
          confidence: existing ? 0.95 : h.confidence,
          category: node.category
        });
      }
    }

    // Sort by longest match then confidence
    return matches.sort((a, b) => (b.matchedText.length - a.matchedText.length) || (b.confidence - a.confidence));
  }
}

export const globalNER = new NamedEntityRecognizer();

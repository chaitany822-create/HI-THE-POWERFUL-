/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Universal Knowledge Vault — Knowledge Graph, Multi-Source Verification & Path A Synthesis (Modules 4, 7, 8)
 *
 * Extracts structured concepts, definitions, processes, formulas, examples, and causal relationships
 * directly from complete acquired documents (zero Q&A pair dependency).
 * Syncs discovered concepts/edges into HI's live globalKnowledgeGraph and globalKnowledgeBase,
 * ranks multi-source claims with authority weights & dates, flags conflicts/uncertainty,
 * and powers Path A unseen-question retrieval & citation-grounded synthesis.
 */

import {
  ExtractedDocument,
  KnowledgeConceptNode,
  KnowledgeRelationEdge,
  MultiSourceClaimEntry,
  MultiSourceVerificationReport,
  VaultKnowledgeGraph,
  VaultPathAQueryResult,
  VaultResourceCategory
} from './vaultTypes';
import { globalVaultStorage, slugifySafe } from './vaultStorage';
import { globalKnowledgeGraph } from '../../engine/knowledge/knowledgeGraph';
import { globalKnowledgeBase } from '../../engine/knowledge/knowledgeBase';

const STOP_CONCEPTS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'where',
  'which', 'while', 'about', 'under', 'over', 'after', 'before', 'between',
  'chapter', 'section', 'introduction', 'overview', 'abstract', 'references',
  'summary', 'conclusion', 'figure', 'table', 'example', 'examples', 'note',
  'however', 'therefore', 'because', 'although', 'these', 'those', 'their'
]);

const SOURCE_AUTHORITY_WEIGHTS: Record<VaultResourceCategory, number> = {
  gov_intl_data: 0.96,
  scientific_research: 0.94,
  open_books: 0.9,
  programming_tech: 0.89,
  ai_ml_quantum: 0.89,
  encyclopedic: 0.86,
  ncert_education: 0.92
};

function tokenizeWords(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_CONCEPTS.has(w));
}

function normalizeConceptKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractDocumentConcepts(doc: ExtractedDocument): Array<{
  name: string;
  key: string;
  definition?: string;
}> {
  const results = new Map<string, { name: string; key: string; definition?: string }>();

  const register = (rawName: string, definition?: string) => {
    const clean = rawName
      .replace(/^(what is|introduction to|overview of|understanding|chapter \d+[:.\s-]*)/i, '')
      .replace(/\s*\([^)]{1,40}\)\s*$/g, '')
      .trim();
    if (clean.length < 3 || clean.length > 52) return;
    const key = normalizeConceptKey(clean);
    if (!key || STOP_CONCEPTS.has(key) || key.split(' ').length > 5) return;
    const existing = results.get(key);
    if (!existing) {
      results.set(key, { name: clean, key, definition });
    } else if (definition && !existing.definition) {
      existing.definition = definition;
    }
  };

  // 1. Primary document title & key structural headings
  register(doc.title.split(/[—:–|]/)[0]);
  for (const h of doc.headings.slice(0, 14)) {
    if (!/^(see also|references|external links|contents|bibliography)/i.test(h)) {
      register(h.split(/[—:–]/)[0]);
    }
  }

  // 2. Definition subject extraction ("X is a...", "X refers to...", "X is defined as...")
  for (const def of doc.definitions) {
    const m = def.match(/^([A-Z][A-Za-z0-9\s-]{2,42}?)\s+(?:is defined as|refers to|is a|is the process|is the study|consists of)/);
    if (m?.[1]) {
      register(m[1], def);
    }
  }

  // 3. Domain terms & noun phrases occurring >= 2 times in fullText
  const freq = new Map<string, number>();
  for (const w of tokenizeWords(doc.fullText.slice(0, 35000))) {
    if (w.length >= 5) freq.set(w, (freq.get(w) || 0) + 1);
  }
  const topTerms = Array.from(freq.entries())
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  for (const [term] of topTerms) {
    register(term.charAt(0).toUpperCase() + term.slice(1));
  }

  return Array.from(results.values()).slice(0, 24);
}

const RELATION_PATTERNS: Array<{ regex: RegExp; relation: string }> = [
  { regex: /\b(converts?|transforms?)\b/i, relation: 'converts_into' },
  { regex: /\b(produces?|generates?|synthesizes?|releases?)\b/i, relation: 'produces' },
  { regex: /\b(requires?|depends on|uses?|utilizes?|needs?)\b/i, relation: 'requires_or_uses' },
  { regex: /\b(causes?|drives?|triggers?|enables?)\b/i, relation: 'enables_or_causes' },
  { regex: /\b(prevents?|blocks?|inhibits?)\b/i, relation: 'prevents_or_inhibits' },
  { regex: /\b(occurs in|located in|part of|belongs to|stored in)\b/i, relation: 'part_of' },
  { regex: /\b(implements?|defines?|enforces?|verifies?)\b/i, relation: 'implements' }
];

export class VaultKnowledgeGraphEngine {
  private graph: VaultKnowledgeGraph | null = null;

  public getGraph(): VaultKnowledgeGraph {
    if (this.graph) return this.graph;
    const loaded = globalVaultStorage.loadKnowledgeGraph();
    if (loaded) {
      this.graph = loaded;
      return loaded;
    }
    return this.buildVaultKnowledgeGraph();
  }

  public buildVaultKnowledgeGraph(): VaultKnowledgeGraph {
    const docs = globalVaultStorage.readAllExtractedDocuments();
    const concepts: Record<string, KnowledgeConceptNode> = {};
    const edges: KnowledgeRelationEdge[] = [];
    const seenEdges = new Set<string>();

    for (const doc of docs) {
      if (doc.completeness === 'blocked_by_licence') continue;
      const docConcepts = extractDocumentConcepts(doc);

      for (const c of docConcepts) {
        const cid = `vc_${slugifySafe(c.key, 40)}`;
        if (!concepts[cid]) {
          concepts[cid] = {
            conceptId: cid,
            name: c.name,
            normalizedKey: c.key,
            category: doc.category,
            definitions: [],
            formulas: [],
            examples: [],
            sourceDocIds: [],
            sourceNames: [],
            mentionCount: 0
          };
        }
        const node = concepts[cid];
        node.mentionCount++;
        if (!node.sourceDocIds.includes(doc.docId)) node.sourceDocIds.push(doc.docId);
        if (!node.sourceNames.includes(doc.sourceName)) node.sourceNames.push(doc.sourceName);
        if (c.definition && !node.definitions.some((d) => d.text === c.definition)) {
          node.definitions.push({
            text: c.definition,
            docId: doc.docId,
            sourceName: doc.sourceName,
            url: doc.url
          });
        }
        for (const eq of doc.equations.slice(0, 4)) {
          if (node.formulas.length < 8 && !node.formulas.includes(eq)) {
            node.formulas.push(eq);
          }
        }
        for (const ex of doc.examples.slice(0, 3)) {
          if (node.examples.length < 6 && !node.examples.includes(ex)) {
            node.examples.push(ex);
          }
        }
      }

      // Extract relational edges across co-occurring concepts inside sentences
      const docConceptNodes = docConcepts.map((c) => ({
        cid: `vc_${slugifySafe(c.key, 40)}`,
        key: c.key,
        name: c.name
      }));
      const sentences = doc.fullText
        .slice(0, 45000)
        .split(/(?<=[.!?])\s+/)
        .filter((s) => s.length >= 30 && s.length <= 360)
        .slice(0, 220);

      for (const sent of sentences) {
        const lower = sent.toLowerCase();
        const present = docConceptNodes.filter((c) => lower.includes(c.key));
        if (present.length < 2) continue;

        let relLabel = 'related_to';
        for (const rp of RELATION_PATTERNS) {
          if (rp.regex.test(sent)) {
            relLabel = rp.relation;
            break;
          }
        }

        const src = present[0];
        for (const tgt of present.slice(1, 3)) {
          if (src.cid === tgt.cid) continue;
          const edgeKey = `${src.cid}|${relLabel}|${tgt.cid}`;
          if (seenEdges.has(edgeKey)) continue;
          seenEdges.add(edgeKey);
          edges.push({
            edgeId: `ve_${edges.length + 1}`,
            sourceConceptId: src.cid,
            sourceName: src.name,
            relation: relLabel,
            targetConceptId: tgt.cid,
            targetName: tgt.name,
            evidenceSentence: sent.trim(),
            docId: doc.docId,
            sourceNameOrigin: doc.sourceName,
            url: doc.url,
            confidence: relLabel === 'related_to' ? 0.72 : 0.86
          });
          if (edges.length >= 1200) break;
        }
        if (edges.length >= 1200) break;
      }
    }

    const crossSourceConceptCount = Object.values(concepts).filter((c) => c.sourceDocIds.length >= 2).length;
    const graph: VaultKnowledgeGraph = {
      updatedAt: new Date().toISOString(),
      concepts,
      edges,
      crossSourceConceptCount
    };

    this.graph = graph;
    globalVaultStorage.saveKnowledgeGraph(graph);
    this.syncToCoreEngine(graph, docs);

    // Update manifest processingStatus cleanly
    const manifest = globalVaultStorage.getManifest();
    for (const d of docs) {
      if (manifest.documents[d.docId]) {
        manifest.documents[d.docId].completeness = d.completeness;
      }
      if (manifest.resources[d.sourceId] && manifest.resources[d.sourceId].processingStatus === 'extracted') {
        manifest.resources[d.sourceId].processingStatus = 'graphed';
      }
    }
    globalVaultStorage.persistManifest();

    return graph;
  }

  private syncToCoreEngine(graph: VaultKnowledgeGraph, docs: ExtractedDocument[]): void {
    // Sync top multi-document concepts into HI's core KnowledgeGraph without erasing existing seeded nodes
    const topNodes = Object.values(graph.concepts)
      .sort((a, b) => b.sourceDocIds.length - a.sourceDocIds.length || b.mentionCount - a.mentionCount)
      .slice(0, 40);

    for (const cn of topNodes) {
      if (!globalKnowledgeGraph.getNode(cn.conceptId)) {
        globalKnowledgeGraph.addNode({
          id: cn.conceptId,
          name: cn.name,
          category: 'ScientificConcept',
          description:
            cn.definitions[0]?.text ||
            `Extracted concept verified across ${cn.sourceDocIds.length} Knowledge Vault document(s) (${cn.sourceNames.join(', ')}).`,
          attributes: {
            Sources: cn.sourceNames.join(', '),
            Formulas: cn.formulas.slice(0, 3),
            VaultDocCount: String(cn.sourceDocIds.length)
          },
          aliases: [cn.normalizedKey],
          wikiUrl: cn.definitions[0]?.url || '',
          relatedEntities: []
        });
      }
    }

    for (const edge of graph.edges.slice(0, 80)) {
      if (globalKnowledgeGraph.getNode(edge.sourceConceptId) && globalKnowledgeGraph.getNode(edge.targetConceptId)) {
        globalKnowledgeGraph.addEdge({
          sourceId: edge.sourceConceptId,
          targetId: edge.targetConceptId,
          relation: edge.relation,
          weight: edge.confidence,
          evidenceSnippet: edge.evidenceSentence
        });
      }
    }

    // Add openly licensed extracted documents into globalKnowledgeBase for unified search enrichment
    for (const doc of docs.filter((d) => d.trainingPermitted && d.wordCount >= 60).slice(0, 25)) {
      globalKnowledgeBase.ingestEntry({
        id: `vault_kb_${doc.docId}`,
        title: doc.title,
        category:
          doc.category === 'programming_tech' || doc.category === 'ai_ml_quantum'
            ? 'Computer Science'
            : doc.category === 'scientific_research' || doc.category === 'open_books'
            ? 'Science'
            : 'General Knowledge',
        subCategory: doc.subject,
        summary: (doc.definitions[0] || doc.paragraphs[0] || doc.fullText.slice(0, 260)).slice(0, 300),
        content: doc.fullText.slice(0, 1400),
        example: doc.examples[0],
        questionTypesSupported: ['what', 'how', 'why'],
        keyFacts: [
          ...(doc.definitions.slice(0, 2)),
          ...(doc.equations.slice(0, 2).map((eq) => `Formula: ${eq}`))
        ],
        crossReferences: [],
        keywords: tokenizeWords(`${doc.title} ${doc.headings.slice(0, 6).join(' ')}`).slice(0, 12),
        sourceAuthority: `${doc.sourceName} (${doc.licence})`,
        lastUpdated: doc.publicationDate || doc.extractedAt.slice(0, 10)
      });
    }
  }

  private scoreDocumentPassage(doc: ExtractedDocument, queryTerms: string[]): { score: number; excerpt: string } {
    if (queryTerms.length === 0) return { score: 0, excerpt: '' };
    const titleLower = doc.title.toLowerCase();
    let docHits = 0;
    for (const t of queryTerms) {
      if (titleLower.includes(t)) docHits += 3;
    }

    const candidates = [
      ...doc.definitions,
      ...doc.paragraphs.slice(0, 160),
      ...doc.examples
    ];
    let bestScore = 0;
    let bestExcerpt = '';

    for (const p of candidates) {
      const lower = p.toLowerCase();
      let hits = 0;
      for (const t of queryTerms) {
        if (lower.includes(t)) hits++;
      }
      if (hits === 0) continue;
      const ratio = hits / queryTerms.length;
      const total = ratio * 10 + docHits * 0.8 + (p.length > 90 ? 0.5 : 0);
      if (total > bestScore) {
        bestScore = total;
        bestExcerpt = p.slice(0, 520);
      }
    }

    if (!bestExcerpt && docHits > 0 && doc.fullText) {
      bestScore = docHits;
      bestExcerpt = doc.fullText.slice(0, 480);
    }

    return { score: Number(bestScore.toFixed(2)), excerpt: bestExcerpt };
  }

  public verifyMultiSourceClaims(query: string): MultiSourceVerificationReport {
    const queryTerms = tokenizeWords(query);
    const docs = globalVaultStorage.readAllExtractedDocuments();
    const graph = this.getGraph();

    const matchedConcepts = Object.values(graph.concepts)
      .filter((c) => queryTerms.some((t) => c.normalizedKey.includes(t) || t.includes(c.normalizedKey)))
      .slice(0, 6)
      .map((c) => c.name);

    const claims: MultiSourceClaimEntry[] = [];
    for (const doc of docs) {
      if (doc.completeness === 'blocked_by_licence') continue;
      const scored = this.scoreDocumentPassage(doc, queryTerms);
      if (scored.score <= 1.2 || !scored.excerpt) continue;

      const authorityWeight = SOURCE_AUTHORITY_WEIGHTS[doc.category] ?? 0.85;
      const nums = Array.from(new Set(scored.excerpt.match(/\b\d+(?:\.\d+)?%?\b/g) || [])).slice(0, 8);
      claims.push({
        docId: doc.docId,
        sourceName: doc.sourceName,
        category: doc.category,
        url: doc.url,
        publicationDate: doc.publicationDate || doc.extractedAt.slice(0, 10),
        authorityWeight,
        licence: doc.licence,
        completeness: doc.completeness,
        excerpt: scored.excerpt,
        relevantNumbers: nums,
        score: Number((scored.score * authorityWeight).toFixed(2))
      });
    }

    claims.sort((a, b) => b.score - a.score);
    const topClaims = claims.slice(0, 6);
    const uniqueSources = new Set(topClaims.map((c) => c.sourceName));

    const agreementNotes: string[] = [];
    const contradictionFlags: string[] = [];
    const uncertaintyFlags: string[] = [];

    if (topClaims.length === 0) {
      uncertaintyFlags.push('No acquired documents in HI/KNOWLEDGE_VAULT matched this query directly.');
    } else if (uniqueSources.size === 1) {
      uncertaintyFlags.push(`Evidence currently comes from a single source (${topClaims[0].sourceName}); acquire additional repositories for cross-verification.`);
    } else {
      agreementNotes.push(`Cross-checked across ${uniqueSources.size} independent source(s): ${Array.from(uniqueSources).join(', ')}.`);
      // Check quantitative divergence cleanly
      const numSets = topClaims.filter((c) => c.relevantNumbers.length > 0);
      if (numSets.length >= 2) {
        const setA = new Set(numSets[0].relevantNumbers);
        const setB = numSets[1].relevantNumbers;
        const overlap = setB.some((n) => setA.has(n));
        if (!overlap) {
          contradictionFlags.push(
            `Distinct numeric figures reported between "${numSets[0].sourceName}" (${numSets[0].relevantNumbers.slice(0, 3).join(', ')}) and "${numSets[1].sourceName}" (${numSets[1].relevantNumbers.slice(0, 3).join(', ')}) — verify context/units.`
          );
        } else {
          agreementNotes.push('Consistent quantitative figures corroborated across top independent sources.');
        }
      }
      if (topClaims.some((c) => c.completeness === 'abstract_only' || c.completeness === 'partial')) {
        uncertaintyFlags.push('One or more supporting items are abstract-only or partial text extracts.');
      }
    }

    const agreementLevel: MultiSourceVerificationReport['agreementLevel'] =
      topClaims.length === 0
        ? 'insufficient_data'
        : contradictionFlags.length > 0
        ? 'potential_conflict'
        : uniqueSources.size >= 3
        ? 'strong_agreement'
        : uniqueSources.size === 2
        ? 'partial_agreement'
        : 'single_source';

    return {
      query,
      topicConcepts: matchedConcepts,
      sourcesCompared: topClaims,
      agreementLevel,
      agreementNotes,
      contradictionFlags,
      uncertaintyFlags,
      prioritizedCitationOrder: topClaims.map((c, i) => ({
        rank: i + 1,
        sourceName: c.sourceName,
        url: c.url,
        authorityWeight: c.authorityWeight,
        publicationDate: c.publicationDate
      }))
    };
  }

  /**
   * Path A: Unseen question retrieval + Knowledge Graph traversal + Multi-Source Verification + Grounded Synthesis
   * Operates strictly on extracted complete documents and graph edges — never uses predefined Q&A pairs.
   */
  public queryKnowledgeVaultPathA(query: string): VaultPathAQueryResult {
    const graph = this.getGraph();
    const verification = this.verifyMultiSourceClaims(query);
    const queryTerms = tokenizeWords(query);

    const matchingNodes = Object.values(graph.concepts)
      .filter((c) => queryTerms.some((t) => c.normalizedKey.includes(t) || t.includes(c.normalizedKey)))
      .sort((a, b) => b.sourceDocIds.length - a.sourceDocIds.length)
      .slice(0, 6);

    const matchingIds = new Set(matchingNodes.map((n) => n.conceptId));
    const relatedGraphRelations = graph.edges
      .filter((e) => matchingIds.has(e.sourceConceptId) || matchingIds.has(e.targetConceptId))
      .slice(0, 8)
      .map((e) => ({
        source: e.sourceName,
        relation: e.relation,
        target: e.targetName,
        sourceOrigin: e.sourceNameOrigin
      }));

    const docsById = new Map(globalVaultStorage.readAllExtractedDocuments().map((d) => [d.docId, d]));
    const matchedPassages = verification.sourcesCompared.map((s) => {
      const doc = docsById.get(s.docId);
      return {
        docId: s.docId,
        title: doc?.title || s.sourceName,
        sourceName: s.sourceName,
        url: s.url,
        licence: s.licence,
        completeness: s.completeness,
        excerpt: s.excerpt,
        relevanceScore: s.score
      };
    });

    const citations = matchedPassages.map((p, idx) => {
      const doc = docsById.get(p.docId);
      return {
        index: idx + 1,
        title: p.title,
        sourceName: p.sourceName,
        url: p.url,
        licence: p.licence,
        publicationDate: doc?.publicationDate
      };
    });

    let synthesizedAnswer = '';
    if (matchedPassages.length === 0) {
      synthesizedAnswer =
        `No extracted full-text passages inside HI/KNOWLEDGE_VAULT currently cover "${query}". Run Resource Discovery & Acquisition for relevant repositories first so HI can synthesize a verified answer.`;
    } else {
      const parts: string[] = [];
      parts.push(
        `### Knowledge Vault Synthesis (Path A · Multi-Source Status: ${verification.agreementLevel.replace(/_/g, ' ')})`
      );
      matchedPassages.slice(0, 4).forEach((p, idx) => {
        parts.push(`**[${idx + 1}] ${p.title}** (${p.sourceName}, ${p.licence}, ${p.completeness}): ${p.excerpt}`);
      });

      const formulas = Array.from(
        new Set(matchingNodes.flatMap((n) => n.formulas).filter(Boolean))
      ).slice(0, 4);
      if (formulas.length > 0) {
        parts.push(`**Extracted Equations / Formalisms:** ${formulas.map((f) => `\`${f}\``).join(' · ')}`);
      }

      if (relatedGraphRelations.length > 0) {
        parts.push(
          `**Knowledge Graph Connections:** ${relatedGraphRelations
            .slice(0, 5)
            .map((r) => `${r.source} —[${r.relation}]→ ${r.target}`)
            .join('; ')}`
        );
      }

      if (verification.contradictionFlags.length > 0) {
        parts.push(`**Verification Caution:** ${verification.contradictionFlags.join(' ')}`);
      } else if (verification.uncertaintyFlags.length > 0) {
        parts.push(`**Coverage Note:** ${verification.uncertaintyFlags.join(' ')}`);
      }

      synthesizedAnswer = parts.join('\n\n');
    }

    return {
      query,
      identifiedConcepts: matchingNodes.map((n) => n.name),
      relatedGraphRelations,
      matchedPassages,
      verification,
      synthesizedAnswer,
      citations,
      usedPredefinedQA: false
    };
  }
}

export const globalVaultKnowledgeGraph = new VaultKnowledgeGraphEngine();

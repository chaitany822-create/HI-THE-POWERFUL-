/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 High-Performance Inverted Indexer & Document Store
 */

import { IndexedDocument, Posting } from '../types';
import { tokenize, computeSimHash, simHashDistance } from '../nlp/tokenizer';

export interface IndexStatistics {
  totalDocuments: number;
  totalTerms: number;
  totalPostings: number;
  avgDocLength: number;
  entitiesIndexed: number;
}

export class InvertedIndex {
  // Vocabulary: stemmed term -> array of postings
  private vocabulary: Map<string, Posting[]> = new Map();
  // Raw unstemmed exact tokens for phrase & exact matching
  private exactVocabulary: Map<string, Posting[]> = new Map();
  // Document store: docId -> document
  private documents: Map<string, IndexedDocument> = new Map();
  // Document lengths in tokens: docId -> count
  private docLengths: Map<string, number> = new Map();
  // Field-specific document lengths
  private fieldDocLengths: Map<string, { title: number; body: number; meta: number }> = new Map();
  // Entity to DocId index
  private entityIndex: Map<string, Set<string>> = new Map();
  // URL to DocId for duplicate URL detection
  private urlIndex: Map<string, string> = new Map();
  // Simhash index for near-duplicate content detection
  private simhashIndex: Map<string, string> = new Map(); // docId -> simhash
  
  private totalTokens: number = 0;

  constructor() {}

  /**
   * Index a new or updated document
   */
  public addDocument(doc: IndexedDocument): { isDuplicate: boolean; duplicateOf?: string } {
    // 1. URL exact duplicate check
    if (this.urlIndex.has(doc.url)) {
      const existingId = this.urlIndex.get(doc.url)!;
      if (existingId !== doc.id) {
        return { isDuplicate: true, duplicateOf: existingId };
      }
    }

    // 2. Near-duplicate content check via SimHash
    const docHash = doc.contentHash || computeSimHash(doc.title + ' ' + doc.body);
    doc.contentHash = docHash;

    for (const [existingId, existingHash] of this.simhashIndex.entries()) {
      if (existingId !== doc.id) {
        const dist = simHashDistance(docHash, existingHash);
        if (dist <= 3) { // Less than 3 bits distance out of 64 indicates near duplicate
          return { isDuplicate: true, duplicateOf: existingId };
        }
      }
    }

    // If updating existing doc, remove its old postings first
    if (this.documents.has(doc.id)) {
      this.removeDocument(doc.id);
    }

    // Tokenize fields
    const titleTokens = tokenize(doc.title, true);
    const bodyTokens = tokenize(doc.body, true);
    const snippetTokens = tokenize(doc.snippet || '', true);
    const urlTokens = tokenize(doc.url.replace(/[^a-zA-Z0-9]/g, ' '), true);

    const totalDocLen = titleTokens.length + bodyTokens.length;
    this.docLengths.set(doc.id, Math.max(1, totalDocLen));
    this.fieldDocLengths.set(doc.id, {
      title: titleTokens.length,
      body: bodyTokens.length,
      meta: snippetTokens.length
    });
    this.totalTokens += totalDocLen;

    // Index terms with field tagging and position recording
    const termMap = new Map<string, { count: number; positions: number[]; field: Posting['field'] }>();
    const exactTermMap = new Map<string, { count: number; positions: number[]; field: Posting['field'] }>();

    // Process title (weight booster)
    titleTokens.forEach((t) => {
      const sKey = t.stemmed;
      const cur = termMap.get(sKey) || { count: 0, positions: [], field: 'title' };
      cur.count++;
      cur.positions.push(t.position);
      termMap.set(sKey, cur);

      const eCur = exactTermMap.get(t.token) || { count: 0, positions: [], field: 'title' };
      eCur.count++;
      eCur.positions.push(t.position);
      exactTermMap.set(t.token, eCur);
    });

    // Process body
    const bodyOffset = titleTokens.length;
    bodyTokens.forEach((t) => {
      const sKey = t.stemmed;
      const cur = termMap.get(sKey) || { count: 0, positions: [], field: 'body' };
      cur.count++;
      cur.positions.push(bodyOffset + t.position);
      termMap.set(sKey, cur);

      const eCur = exactTermMap.get(t.token) || { count: 0, positions: [], field: 'body' };
      eCur.count++;
      eCur.positions.push(bodyOffset + t.position);
      exactTermMap.set(t.token, eCur);
    });

    // Process meta/snippet
    snippetTokens.forEach((t) => {
      const sKey = t.stemmed;
      if (!termMap.has(sKey)) {
        termMap.set(sKey, { count: 1, positions: [t.position], field: 'meta' });
      }
    });

    // Process URL tokens
    urlTokens.forEach((t) => {
      const sKey = t.stemmed;
      if (!termMap.has(sKey)) {
        termMap.set(sKey, { count: 1, positions: [t.position], field: 'url' });
      }
    });

    // Commit to stemmed vocabulary
    for (const [term, data] of termMap.entries()) {
      let postings = this.vocabulary.get(term);
      if (!postings) {
        postings = [];
        this.vocabulary.set(term, postings);
      }
      postings.push({
        docId: doc.id,
        termFrequency: data.count,
        positions: data.positions,
        field: data.field
      });
    }

    // Commit to exact vocabulary
    for (const [term, data] of exactTermMap.entries()) {
      let postings = this.exactVocabulary.get(term);
      if (!postings) {
        postings = [];
        this.exactVocabulary.set(term, postings);
      }
      postings.push({
        docId: doc.id,
        termFrequency: data.count,
        positions: data.positions,
        field: data.field
      });
    }

    // Entity Indexing
    if (doc.entities && doc.entities.length > 0) {
      for (const ent of doc.entities) {
        const entNorm = ent.toLowerCase().trim();
        let docSet = this.entityIndex.get(entNorm);
        if (!docSet) {
          docSet = new Set();
          this.entityIndex.set(entNorm, docSet);
        }
        docSet.add(doc.id);
      }
    }

    // Save document
    this.documents.set(doc.id, doc);
    this.urlIndex.set(doc.url, doc.id);
    this.simhashIndex.set(doc.id, docHash);

    return { isDuplicate: false };
  }

  /**
   * Remove a document from the inverted index
   */
  public removeDocument(docId: string): boolean {
    const doc = this.documents.get(docId);
    if (!doc) return false;

    const docLen = this.docLengths.get(docId) || 0;
    this.totalTokens -= docLen;
    this.docLengths.delete(docId);
    this.fieldDocLengths.delete(docId);
    this.urlIndex.delete(doc.url);
    this.simhashIndex.delete(docId);

    // Clean from entity index
    if (doc.entities) {
      for (const ent of doc.entities) {
        const entNorm = ent.toLowerCase().trim();
        const docSet = this.entityIndex.get(entNorm);
        if (docSet) {
          docSet.delete(docId);
          if (docSet.size === 0) this.entityIndex.delete(entNorm);
        }
      }
    }

    // Clean from vocabulary postings
    for (const [term, postings] of this.vocabulary.entries()) {
      const filtered = postings.filter(p => p.docId !== docId);
      if (filtered.length === 0) {
        this.vocabulary.delete(term);
      } else {
        this.vocabulary.set(term, filtered);
      }
    }

    for (const [term, postings] of this.exactVocabulary.entries()) {
      const filtered = postings.filter(p => p.docId !== docId);
      if (filtered.length === 0) {
        this.exactVocabulary.delete(term);
      } else {
        this.exactVocabulary.set(term, filtered);
      }
    }

    this.documents.delete(docId);
    return true;
  }

  /**
   * Retrieve document by ID
   */
  public getDocument(docId: string): IndexedDocument | undefined {
    return this.documents.get(docId);
  }

  /**
   * Get all indexed documents
   */
  public getAllDocuments(): IndexedDocument[] {
    return Array.from(this.documents.values());
  }

  /**
   * Retrieve postings for a stemmed term
   */
  public getPostings(stemmedTerm: string): Posting[] {
    return this.vocabulary.get(stemmedTerm) || [];
  }

  /**
   * Retrieve postings for exact unstemmed token
   */
  public getExactPostings(token: string): Posting[] {
    return this.exactVocabulary.get(token.toLowerCase()) || [];
  }

  /**
   * Retrieve documents containing an entity
   */
  public getDocumentsByEntity(entityName: string): IndexedDocument[] {
    const docIds = this.entityIndex.get(entityName.toLowerCase().trim());
    if (!docIds) return [];
    const results: IndexedDocument[] = [];
    for (const id of docIds) {
      const doc = this.documents.get(id);
      if (doc) results.push(doc);
    }
    return results;
  }

  /**
   * Document count
   */
  public get totalDocs(): number {
    return this.documents.size;
  }

  /**
   * Average document length across the entire index
   */
  public get avgDocLength(): number {
    if (this.documents.size === 0) return 0;
    return this.totalTokens / this.documents.size;
  }

  /**
   * Document length for a specific doc
   */
  public getDocLength(docId: string): number {
    return this.docLengths.get(docId) || 0;
  }

  /**
   * Document Frequency (DF) for a stemmed term
   */
  public getDocFrequency(stemmedTerm: string): number {
    const postings = this.vocabulary.get(stemmedTerm);
    return postings ? postings.length : 0;
  }

  /**
   * Retrieve vocabulary terms matching a prefix (for query auto-completion)
   */
  public getTermsByPrefix(prefix: string, limit: number = 10): string[] {
    const norm = prefix.toLowerCase();
    const matches: string[] = [];
    for (const term of this.exactVocabulary.keys()) {
      if (term.startsWith(norm)) {
        matches.push(term);
        if (matches.length >= limit) break;
      }
    }
    return matches;
  }

  /**
   * System index statistics
   */
  public getStatistics(): IndexStatistics {
    let totalPostings = 0;
    for (const p of this.vocabulary.values()) {
      totalPostings += p.length;
    }

    return {
      totalDocuments: this.documents.size,
      totalTerms: this.vocabulary.size,
      totalPostings,
      avgDocLength: Math.round(this.avgDocLength * 10) / 10,
      entitiesIndexed: this.entityIndex.size
    };
  }

  /**
   * Serialize index snapshot to JSON string
   */
  public exportSnapshot(): string {
    const docs = Array.from(this.documents.values());
    return JSON.stringify({
      version: '3.0.0',
      timestamp: Date.now(),
      documents: docs
    });
  }

  /**
   * Import index snapshot
   */
  public importSnapshot(jsonStr: string): number {
    try {
      const data = JSON.parse(jsonStr);
      if (Array.isArray(data.documents)) {
        let imported = 0;
        for (const doc of data.documents) {
          this.addDocument(doc);
          imported++;
        }
        return imported;
      }
      return 0;
    } catch {
      return 0;
    }
  }

  /**
   * Clear all indexed data
   */
  public clear(): void {
    this.vocabulary.clear();
    this.exactVocabulary.clear();
    this.documents.clear();
    this.docLengths.clear();
    this.fieldDocLengths.clear();
    this.entityIndex.clear();
    this.urlIndex.clear();
    this.simhashIndex.clear();
    this.totalTokens = 0;
  }
}

// Global singleton instance for the HI Search Engine
export const globalIndex = new InvertedIndex();

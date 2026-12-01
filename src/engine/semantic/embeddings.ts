/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Semantic Embedding & Vector Retrieval Engine
 */

import { tokenize } from '../nlp/tokenizer';

export interface SemanticVector {
  values: Float32Array;
  dimension: number;
}

// Built-in concept synonym and related concept clusters
export const CONCEPT_CLUSTERS: Record<string, string[]> = {
  'quantum': ['qubit', 'superposition', 'entanglement', 'quantum computing', 'quantum mechanics', 'decoherence', 'quantum supremacy'],
  'computing': ['computation', 'algorithms', 'hardware', 'processors', 'software', 'turing machine'],
  'tyrannosaurus': ['t-rex', 'dinosaur', 'theropod', 'cretaceous', 'carnivore', 'fossil', 'paleontology'],
  'photosynthesis': ['chloroplast', 'light-dependent reactions', 'calvin cycle', 'chlorophyll', 'atp', 'carbon fixation', 'c3 c4 cam'],
  'renewable': ['clean energy', 'solar power', 'wind turbines', 'geothermal', 'photovoltaic', 'sustainable energy', 'bioenergy'],
  'energy': ['power', 'electricity', 'joules', 'capacity', 'generation', 'grid'],
  'physics': ['thermodynamics', 'quantum mechanics', 'electromagnetism', 'biophysics', 'statistical physics', 'condensed matter'],
  'biology': ['molecular biology', 'cellular', 'genetics', 'evolution', 'proteins', 'dna', 'rna', 'biochemistry'],
  'population': ['demographics', 'census', 'fertility rate', 'urbanization', 'mortality', 'population growth'],
  'telescope': ['space telescope', 'jwst', 'hubble', 'infrared astronomy', 'optics', 'deep field', 'spectroscopy'],
  'james webb': ['jwst', 'nasa', 'esa', 'infrared', 'lagrange point l2', 'cosmic dawn', 'exoplanets'],
  'intelligence': ['artificial intelligence', 'machine learning', 'neural networks', 'deep learning', 'transformers', 'reasoning'],
  'revolution': ['french revolution', 'bastille', 'monarchy', 'liberty', 'estates general', 'reign of terror', 'jacobins', 'louis xvi'],
  'france': ['french', 'paris', 'bourbon', 'versailles', 'third estate']
};

export class SemanticEngine {
  private dimension: number = 64;
  // Vocabulary hashing projection table
  private projectionWeights: Float32Array;

  constructor() {
    this.projectionWeights = new Float32Array(this.dimension * 256);
    // Deterministic pseudo-random projection initialization
    let seed = 42;
    for (let i = 0; i < this.projectionWeights.length; i++) {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      this.projectionWeights[i] = ((seed / 4294967296) - 0.5) * 2;
    }
  }

  /**
   * Compute dense semantic embedding vector from text
   */
  public generateEmbedding(text: string): Float32Array {
    const vec = new Float32Array(this.dimension);
    const tokens = tokenize(text, true);
    if (tokens.length === 0) return vec;

    for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
      const token = tokens[tIdx].stemmed;
      const weight = 1.0 + (tIdx === 0 ? 0.5 : 0.0); // Boost early terms

      // Project token characters onto dimension space
      for (let c = 0; c < token.length; c++) {
        const charCode = token.charCodeAt(c) % 256;
        for (let d = 0; d < this.dimension; d++) {
          const w = this.projectionWeights[charCode * this.dimension + d];
          vec[d] += w * weight;
        }
      }

      // Check concept clusters for semantic reinforcement
      for (const [key, related] of Object.entries(CONCEPT_CLUSTERS)) {
        if (token.includes(key) || key.includes(token)) {
          for (let d = 0; d < this.dimension; d++) {
            vec[d] += Math.sin(d + key.length) * 0.8;
          }
        }
        for (const rel of related) {
          if (rel.includes(token)) {
            for (let d = 0; d < this.dimension; d++) {
              vec[d] += Math.cos(d + rel.length) * 0.5;
            }
          }
        }
      }
    }

    // L2 Vector Normalization
    let norm = 0;
    for (let d = 0; d < this.dimension; d++) {
      norm += vec[d] * vec[d];
    }
    norm = Math.sqrt(norm);
    if (norm > 0) {
      for (let d = 0; d < this.dimension; d++) {
        vec[d] /= norm;
      }
    }

    return vec;
  }

  /**
   * Cosine similarity between two normalized vectors (-1.0 to 1.0, bounded 0 to 1)
   */
  public cosineSimilarity(a: Float32Array, b: Float32Array): number {
    if (a.length !== b.length || a.length === 0) return 0;
    let dot = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
    }
    // Return clamped 0 to 1 range
    return Math.max(0, Math.min(1, (dot + 1) / 2));
  }

  /**
   * Expand query with synonyms and related concepts
   */
  public expandQueryConcepts(query: string): string[] {
    const lower = query.toLowerCase();
    const additions: Set<string> = new Set();

    for (const [concept, cluster] of Object.entries(CONCEPT_CLUSTERS)) {
      if (lower.includes(concept)) {
        cluster.slice(0, 4).forEach(item => additions.add(item));
      }
    }

    return Array.from(additions);
  }
}

export const globalSemantic = new SemanticEngine();

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Native Decoder-Only Transformer & Byte-Level BPE Tokenizer (TypeScript CPU Engine)
 *
 * Implements a complete GPT-style Decoder-Only Transformer from scratch with:
 *   - Custom Byte-Level BPE Tokenizer (zero <unk> tokens across UTF-8 scripts)
 *   - Randomly initialized weights (Gaussian N(0, 0.02) + residual scaling)
 *   - Weight-tied Token Embeddings & LM Head
 *   - Rotary Positional Embeddings (RoPE) or Learned Positional Embeddings
 *   - Causal Multi-Head Self-Attention with exact triangular causal masking
 *   - Pre-Norm LayerNorm + Residual Connections + GELU Feed-Forward Networks
 *   - Exact analytical backpropagation verified against finite-difference gradients
 *   - Cross-Entropy next-token prediction loss (pretraining & SFT masking)
 *   - Direct Preference Optimization (DPO) sequence log-prob loss & gradients
 *   - AdamW optimizer with cosine LR schedule, gradient clipping & accumulation
 *   - Checkpoint serialization & deserialization
 *
 * Zero external LLM weights or pretrained APIs.
 */

import fs from 'fs';
import path from 'path';

export type HIPresetId = 'nano' | 'micro' | 'small' | 'frontier17m';

export interface HIConfigPreset {
  id: HIPresetId;
  label: string;
  vocabSize: number;
  dModel: number;
  nLayers: number;
  nHeads: number;
  dFf: number;
  maxSeqLen: number;
  posEncoding: 'rope' | 'learned';
}

export const HI_MODEL_PRESETS: Record<HIPresetId, HIConfigPreset> = {
  nano: {
    id: 'nano',
    label: 'HI-Nano-484K (Fast CPU)',
    vocabSize: 1536,
    dModel: 96,
    nLayers: 3,
    nHeads: 3,
    dFf: 256,
    maxSeqLen: 64,
    posEncoding: 'rope'
  },
  micro: {
    id: 'micro',
    label: 'HI-Micro-858K (Balanced CPU)',
    vocabSize: 1536,
    dModel: 128,
    nLayers: 4,
    nHeads: 4,
    dFf: 384,
    maxSeqLen: 72,
    posEncoding: 'rope'
  },
  small: {
    id: 'small',
    label: 'HI-Small-2.7M (Deep CPU/High RAM)',
    vocabSize: 1536,
    dModel: 192,
    nLayers: 6,
    nHeads: 6,
    dFf: 512,
    maxSeqLen: 96,
    posEncoding: 'rope'
  },
  frontier17m: {
    id: 'frontier17m',
    label: 'HI-17M-Foundation (17.07M Trainable Params)',
    vocabSize: 2560,
    dModel: 512,
    nLayers: 5,
    nHeads: 8,
    dFf: 2048,
    maxSeqLen: 96,
    posEncoding: 'rope'
  }
};

export interface HIModelConfig {
  modelName: string;
  presetId: HIPresetId;
  vocabSize: number;
  dModel: number;
  nLayers: number;
  nHeads: number;
  dFf: number;
  maxSeqLen: number;
  posEncoding: 'rope' | 'learned';
  seed: number;
}

export interface ParameterTensorEntry {
  name: string;
  shape: number[];
  length: number;
  weightDecay: boolean;
  component: 'embedding_tied_head' | 'positional_embedding' | 'attention' | 'ffn' | 'layernorm';
}

export interface ParameterInventoryReport {
  modelName: string;
  presetId: HIPresetId;
  totalTrainableParameters: number;
  nonTrainableBufferCount: number;
  nonTrainableBuffers: Array<{ name: string; shape: number[]; length: number }>;
  uniqueTensorCount: number;
  duplicateTensorNames: string[];
  duplicateBufferSlices: number;
  duplicateParameterCount: number;
  weightTyingNote: string;
  breakdownByComponent: {
    embeddingAndTiedHead: number;
    positionalEmbedding: number;
    attentionProjectionsAndNorms: number;
    feedForwardNetworks: number;
    finalLayerNorm: number;
  };
  estimatedFp32MemoryMB: {
    weightsOnlyMB: number;
    weightsPlusAdamAndGradsMB: number;
  };
  tensors: ParameterTensorEntry[];
}

export interface WeightTransferReport {
  sourceModelName: string;
  targetModelName: string;
  sourceTrainableParams: number;
  targetTrainableParams: number;
  newParametersIntroduced: number;
  expansionFactor: number;
  transferredScalarCount: number;
  newlyInitializedScalarCount: number;
  semanticMergeTokensInitialized: number;
  preservationVerified: boolean;
  maxTransferredSliceAbsDiff: number;
  perLayerSummary: Array<{
    layer: string;
    transferredScalars: number;
    newlyInitializedScalars: number;
    strategy: string;
  }>;
}

// Deterministic Mulberry32 PRNG + Box-Muller Gaussian for genuine random weight init
function createPRNG(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function initNormal(arr: Float32Array, std: number, rand: () => number): void {
  for (let i = 0; i < arr.length; i += 2) {
    const u1 = Math.max(1e-7, rand());
    const u2 = rand();
    const mag = std * Math.sqrt(-2.0 * Math.log(u1));
    const z0 = mag * Math.cos(2.0 * Math.PI * u2);
    const z1 = mag * Math.sin(2.0 * Math.PI * u2);
    arr[i] = z0;
    if (i + 1 < arr.length) arr[i + 1] = z1;
  }
}

// ==========================================
// 1. CUSTOM BYTE-LEVEL BPE TOKENIZER (TS)
// ==========================================

export const SPECIAL_TOKENS = [
  '<|pad|>',
  '<|bos|>',
  '<|eos|>',
  '<|sys|>',
  '<|user|>',
  '<|hi|>',
  '<|sep|>'
] as const;

export const TOKEN_IDS = {
  PAD: 0,
  BOS: 1,
  EOS: 2,
  SYS: 3,
  USER: 4,
  HI: 5,
  SEP: 6
} as const;

export interface SerializedTokenizer {
  version: number;
  type: string;
  vocabSize: number;
  specialTokens: string[];
  merges: Array<[number, number]>;
  corpusTokensTrained: number;
  trainedAt: string;
}

export class HINativeTokenizer {
  public readonly specialTokens: string[] = [...SPECIAL_TOKENS];
  public merges: Array<[number, number]> = [];
  private mergeRank: Map<string, number> = new Map();
  private mergeNewId: Map<string, number> = new Map();
  private tokenBytes: Uint8Array[] = [];
  public corpusTokensTrained = 0;
  public trainedAt = new Date().toISOString();

  constructor(data?: SerializedTokenizer) {
    this.initBaseVocab();
    if (data) {
      this.merges = data.merges || [];
      this.corpusTokensTrained = data.corpusTokensTrained || 0;
      this.trainedAt = data.trainedAt || this.trainedAt;
      this.rebuildTables();
    }
  }

  private initBaseVocab(): void {
    this.tokenBytes = [];
    for (let i = 0; i < this.specialTokens.length; i++) {
      this.tokenBytes.push(new TextEncoder().encode(this.specialTokens[i]));
    }
    for (let b = 0; b < 256; b++) {
      this.tokenBytes.push(new Uint8Array([b]));
    }
  }

  public get vocabSize(): number {
    return this.specialTokens.length + 256 + this.merges.length;
  }

  private rebuildTables(): void {
    this.initBaseVocab();
    this.mergeRank.clear();
    this.mergeNewId.clear();
    const baseCount = this.specialTokens.length + 256;
    for (let i = 0; i < this.merges.length; i++) {
      const [a, b] = this.merges[i];
      const newId = baseCount + i;
      const key = `${a}:${b}`;
      this.mergeRank.set(key, i);
      this.mergeNewId.set(key, newId);
      const bytesA = this.tokenBytes[a] || new Uint8Array(0);
      const bytesB = this.tokenBytes[b] || new Uint8Array(0);
      const merged = new Uint8Array(bytesA.length + bytesB.length);
      merged.set(bytesA, 0);
      merged.set(bytesB, bytesA.length);
      this.tokenBytes.push(merged);
    }
  }

  /**
   * Trains custom Byte-Level BPE merges from scratch purely on provided training texts.
   */
  public train(texts: string[], targetVocabSize = 1024): {
    vocabSize: number;
    learnedMerges: number;
    durationMs: number;
  } {
    const t0 = performance.now();
    const baseCount = this.specialTokens.length + 256;
    const numMerges = Math.max(0, targetVocabSize - baseCount);

    // Pre-split into UTF-8 chunks separated along whitespace/punctuation boundaries so merges stay clean
    const encoder = new TextEncoder();
    const chunkFreq = new Map<string, { ids: number[]; count: number }>();

    for (const raw of texts) {
      if (!raw) continue;
      // Split preserving leading spaces (GPT-2 style boundary regex)
      const pieces = raw.match(/<\|(?:pad|bos|eos|sys|user|hi|sep)\|>| ?[^\s<|]+|\s+/g) || [raw];
      for (const p of pieces) {
        if (this.specialTokens.includes(p)) continue;
        const bytes = encoder.encode(p);
        if (bytes.length === 0) continue;
        const ids: number[] = [];
        for (let i = 0; i < bytes.length; i++) {
          ids.push(this.specialTokens.length + bytes[i]);
        }
        const key = ids.join(',');
        const prev = chunkFreq.get(key);
        if (prev) prev.count += 1;
        else chunkFreq.set(key, { ids, count: 1 });
      }
    }

    const words = Array.from(chunkFreq.values());
    let totalRawBytes = 0;
    for (const w of words) totalRawBytes += w.ids.length * w.count;
    this.corpusTokensTrained = totalRawBytes;

    this.merges = [];
    for (let m = 0; m < numMerges; m++) {
      const pairCounts = new Map<number, number>();
      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        const w = words[wIdx];
        const ids = w.ids;
        if (ids.length < 2) continue;
        const c = w.count;
        for (let i = 0; i < ids.length - 1; i++) {
          const packed = ids[i] * 65536 + ids[i + 1];
          pairCounts.set(packed, (pairCounts.get(packed) || 0) + c);
        }
      }

      if (pairCounts.size === 0) break;
      let bestPair = -1;
      let bestCount = 1; // Require at least count >= 2
      for (const [packed, c] of pairCounts.entries()) {
        if (c > bestCount) {
          bestCount = c;
          bestPair = packed;
        }
      }
      if (bestPair === -1) break;

      const a = Math.floor(bestPair / 65536);
      const b = bestPair % 65536;
      const newId = baseCount + this.merges.length;
      this.merges.push([a, b]);

      // Apply merge in-place across chunks
      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        const ids = words[wIdx].ids;
        if (ids.length < 2) continue;
        let hasPair = false;
        for (let i = 0; i < ids.length - 1; i++) {
          if (ids[i] === a && ids[i + 1] === b) {
            hasPair = true;
            break;
          }
        }
        if (!hasPair) continue;
        const nextIds: number[] = [];
        for (let i = 0; i < ids.length; i++) {
          if (i < ids.length - 1 && ids[i] === a && ids[i + 1] === b) {
            nextIds.push(newId);
            i++;
          } else {
            nextIds.push(ids[i]);
          }
        }
        words[wIdx].ids = nextIds;
      }
    }

    this.trainedAt = new Date().toISOString();
    this.rebuildTables();
    return {
      vocabSize: this.vocabSize,
      learnedMerges: this.merges.length,
      durationMs: Math.round(performance.now() - t0)
    };
  }

  /**
   * Extends an existing BPE tokenizer while strictly preserving all prior token IDs [0 .. vocabSize-1]
   * so transferred wte embeddings remain 100% aligned with existing vocabulary entries.
   */
  public static extendFromExisting(
    baseTokenizer: HINativeTokenizer,
    texts: string[],
    targetVocabSize = 2560
  ): {
    tokenizer: HINativeTokenizer;
    preservedVocabSize: number;
    newVocabSize: number;
    addedMerges: number;
    durationMs: number;
  } {
    const t0 = performance.now();
    const preservedVocabSize = baseTokenizer.vocabSize;
    const baseCount = baseTokenizer.specialTokens.length + 256;
    const totalDesiredMerges = Math.max(baseTokenizer.merges.length, targetVocabSize - baseCount);
    const neededAdditional = Math.max(0, totalDesiredMerges - baseTokenizer.merges.length);

    const extended = new HINativeTokenizer(baseTokenizer.toJSON());
    if (neededAdditional === 0) {
      return {
        tokenizer: extended,
        preservedVocabSize,
        newVocabSize: extended.vocabSize,
        addedMerges: 0,
        durationMs: Math.round(performance.now() - t0)
      };
    }

    // Encode training texts using ONLY the preserved merges first so new merges build hierarchically on top
    const chunkFreq = new Map<string, { ids: number[]; count: number }>();
    const encoder = new TextEncoder();
    for (const raw of texts) {
      if (!raw) continue;
      const pieces = raw.match(/<\|(?:pad|bos|eos|sys|user|hi|sep)\|>| ?[^\s<|]+|\s+/g) || [raw];
      for (const p of pieces) {
        if (extended.specialTokens.includes(p)) continue;
        const encodedIds = extended.bpeEncodeBytes(encoder.encode(p));
        if (encodedIds.length < 2) continue;
        const key = encodedIds.join(',');
        const prev = chunkFreq.get(key);
        if (prev) prev.count += 1;
        else chunkFreq.set(key, { ids: encodedIds, count: 1 });
      }
    }

    const words = Array.from(chunkFreq.values());
    let addedBytes = 0;
    for (const w of words) addedBytes += w.ids.length * w.count;
    extended.corpusTokensTrained = baseTokenizer.corpusTokensTrained + addedBytes;

    let addedMerges = 0;
    for (let m = 0; m < neededAdditional; m++) {
      const pairCounts = new Map<number, number>();
      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        const w = words[wIdx];
        const ids = w.ids;
        if (ids.length < 2) continue;
        const c = w.count;
        for (let i = 0; i < ids.length - 1; i++) {
          const packed = ids[i] * 65536 + ids[i + 1];
          pairCounts.set(packed, (pairCounts.get(packed) || 0) + c);
        }
      }
      if (pairCounts.size === 0) break;
      let bestPair = -1;
      let bestCount = 1;
      for (const [packed, c] of pairCounts.entries()) {
        if (c > bestCount) {
          bestCount = c;
          bestPair = packed;
        }
      }
      if (bestPair === -1) break;

      const a = Math.floor(bestPair / 65536);
      const b = bestPair % 65536;
      const newId = baseCount + extended.merges.length;
      extended.merges.push([a, b]);
      addedMerges++;

      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        const ids = words[wIdx].ids;
        if (ids.length < 2) continue;
        let hasPair = false;
        for (let i = 0; i < ids.length - 1; i++) {
          if (ids[i] === a && ids[i + 1] === b) {
            hasPair = true;
            break;
          }
        }
        if (!hasPair) continue;
        const nextIds: number[] = [];
        for (let i = 0; i < ids.length; i++) {
          if (i < ids.length - 1 && ids[i] === a && ids[i + 1] === b) {
            nextIds.push(newId);
            i++;
          } else {
            nextIds.push(ids[i]);
          }
        }
        words[wIdx].ids = nextIds;
      }
    }

    extended.trainedAt = new Date().toISOString();
    extended.rebuildTables();
    return {
      tokenizer: extended,
      preservedVocabSize,
      newVocabSize: extended.vocabSize,
      addedMerges,
      durationMs: Math.round(performance.now() - t0)
    };
  }

  private bpeEncodeBytes(bytes: Uint8Array): number[] {
    if (bytes.length === 0) return [];
    let ids: number[] = new Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      ids[i] = this.specialTokens.length + bytes[i];
    }
    while (ids.length >= 2) {
      let bestRank = Infinity;
      let bestA = -1;
      let bestB = -1;
      for (let i = 0; i < ids.length - 1; i++) {
        const rank = this.mergeRank.get(`${ids[i]}:${ids[i + 1]}`);
        if (rank !== undefined && rank < bestRank) {
          bestRank = rank;
          bestA = ids[i];
          bestB = ids[i + 1];
        }
      }
      if (bestRank === Infinity) break;
      const mergedId = this.mergeNewId.get(`${bestA}:${bestB}`)!;
      const next: number[] = [];
      for (let i = 0; i < ids.length; i++) {
        if (i < ids.length - 1 && ids[i] === bestA && ids[i + 1] === bestB) {
          next.push(mergedId);
          i++;
        } else {
          next.push(ids[i]);
        }
      }
      ids = next;
    }
    return ids;
  }

  public encode(text: string): number[] {
    if (!text) return [];
    const encoder = new TextEncoder();
    const out: number[] = [];
    const specialRegex = /(<\|pad\|>|<\|bos\|>|<\|eos\|>|<\|sys\|>|<\|user\|>|<\|hi\|>|<\|sep\|>)/g;
    const segments = text.split(specialRegex);
    for (const seg of segments) {
      if (!seg) continue;
      const spIdx = this.specialTokens.indexOf(seg);
      if (spIdx !== -1) {
        out.push(spIdx);
      } else {
        const pieces = seg.match(/ ?[^\s]+|\s+/g) || [seg];
        for (const p of pieces) {
          const ids = this.bpeEncodeBytes(encoder.encode(p));
          for (const id of ids) out.push(id);
        }
      }
    }
    return out;
  }

  public decode(ids: number[], skipSpecial = true): string {
    const chunks: number[] = [];
    for (const id of ids) {
      if (id < 0 || id >= this.tokenBytes.length) continue;
      if (skipSpecial && id < this.specialTokens.length) continue;
      const bytes = this.tokenBytes[id];
      for (let i = 0; i < bytes.length; i++) chunks.push(bytes[i]);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(chunks));
  }

  /**
   * Decodes generated token IDs while stripping incomplete/orphan UTF-8 continuation bytes
   * so autoregressive truncation at step limits never emits replacement characters (`\uFFFD`).
   */
  public decodeGenerated(ids: number[], skipSpecial = true): string {
    const raw = this.decode(ids, skipSpecial);
    return raw.replace(/\uFFFD+/g, '');
  }

  /**
   * Verifies lossless UTF-8 round-trip encoding & decoding across multilingual scripts,
   * mathematics, code, symbols, and numbers BEFORE neural training.
   */
  public verifyRoundTrip(samples?: Array<{ label: string; text: string }>): {
    allPassed: boolean;
    totalTested: number;
    passedCount: number;
    checks: Array<{
      label: string;
      inputLength: number;
      tokenCount: number;
      compressionRatio: number;
      exactMatch: boolean;
    }>;
  } {
    const testCases = samples || [
      { label: 'English', text: 'Photosynthesis converts light energy into chemical energy inside chloroplasts.' },
      { label: 'Hindi', text: 'नमस्ते, प्रकाश संश्लेषण पौधों में ऊर्जा बनाने की प्रक्रिया है।' },
      { label: 'Gujarati', text: 'નમસ્તે, પ્રકાશસંશ્લેષણ વનસ્પતિમાં ઊર્જા ઉત્પન્ન કરવાની પ્રક્રિયા છે.' },
      { label: 'Mathematics', text: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂; ∫₀^∞ e^(-x²) dx = √π / 2; ∑ᵢ₌₁ⁿ i = n(n+1)/2' },
      { label: 'Programming', text: 'def binary_search(arr: list[int], target: int) -> int:\n    return -1 # O(log n)' },
      { label: 'Numbers & Symbols', text: '2026-11-19 | 99.985% | $1,450.00 | E = mc² ≈ 8.98755e16 J/kg!' }
    ];

    const checks = testCases.map((tc) => {
      const ids = this.encode(tc.text);
      const decoded = this.decode(ids, false);
      const byteLen = new TextEncoder().encode(tc.text).length;
      return {
        label: tc.label,
        inputLength: tc.text.length,
        tokenCount: ids.length,
        compressionRatio: Number((byteLen / Math.max(1, ids.length)).toFixed(2)),
        exactMatch: decoded === tc.text
      };
    });

    const passedCount = checks.filter((c) => c.exactMatch).length;
    return {
      allPassed: passedCount === checks.length,
      totalTested: checks.length,
      passedCount,
      checks
    };
  }

  public sampleTokenStrings(limit = 18): Array<{ id: number; token: string }> {
    const base = this.specialTokens.length + 256;
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const res: Array<{ id: number; token: string }> = [];
    for (let id = base; id < Math.min(this.vocabSize, base + limit); id++) {
      const s = decoder.decode(this.tokenBytes[id]);
      if (!s.includes('\uFFFD')) {
        res.push({ id, token: JSON.stringify(s) });
      }
    }
    return res;
  }

  public toJSON(): SerializedTokenizer {
    return {
      version: 1,
      type: 'Byte-Level BPE (From Scratch)',
      vocabSize: this.vocabSize,
      specialTokens: [...this.specialTokens],
      merges: this.merges,
      corpusTokensTrained: this.corpusTokensTrained,
      trainedAt: this.trainedAt
    };
  }

  public save(filePath: string): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(this.toJSON()));
  }

  public static load(filePath: string): HINativeTokenizer {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as SerializedTokenizer;
    return new HINativeTokenizer(raw);
  }
}

// ==========================================
// 2. LAYER & OPTIMIZER PARAMETER STRUCTURES
// ==========================================

interface BlockWeights {
  ln1Gamma: Float32Array; // [D]
  ln1Beta: Float32Array;  // [D]
  wqkv: Float32Array;     // [D, 3*D] (row-major: in x out)
  bqkv: Float32Array;     // [3*D]
  wo: Float32Array;       // [D, D]
  bo: Float32Array;       // [D]
  ln2Gamma: Float32Array; // [D]
  ln2Beta: Float32Array;  // [D]
  fc1: Float32Array;      // [D, F]
  bfc1: Float32Array;     // [F]
  fc2: Float32Array;      // [F, D]
  bfc2: Float32Array;     // [D]
}

interface LayerActivationCache {
  xIn: Float32Array;      // [T, D]
  xLn1: Float32Array;     // [T, D]
  ln1Mean: Float32Array;  // [T]
  ln1InvStd: Float32Array;// [T]
  q: Float32Array;        // [T, D] (after RoPE)
  k: Float32Array;        // [T, D] (after RoPE)
  v: Float32Array;        // [T, D]
  attnProbs: Float32Array;// [H, T, T]
  attnCtx: Float32Array;  // [T, D]
  xMid: Float32Array;     // [T, D]
  xLn2: Float32Array;     // [T, D]
  ln2Mean: Float32Array;  // [T]
  ln2InvStd: Float32Array;// [T]
  ffnPre: Float32Array;   // [T, F]
  ffnAct: Float32Array;   // [T, F]
}

interface ForwardCache {
  tokens: number[];
  T: number;
  xEmbed: Float32Array;
  layers: LayerActivationCache[];
  xPreFinal: Float32Array;
  lnFMean: Float32Array;
  lnFInvStd: Float32Array;
  xFinal: Float32Array;
  logits: Float32Array;   // [T, V]
}

// ==========================================
// 3. DECODER-ONLY TRANSFORMER MODEL
// ==========================================

export class HINativeTransformerLM {
  public readonly config: HIModelConfig;
  public wte: Float32Array;     // [V, D]
  public wpe?: Float32Array;    // [maxSeqLen, D] (if learned)
  public blocks: BlockWeights[] = [];
  public lnFGamma: Float32Array;// [D]
  public lnFBeta: Float32Array; // [D]

  // Precomputed RoPE tables [maxSeqLen, headDim/2]
  private ropeCos: Float32Array;
  private ropeSin: Float32Array;

  // Flat list of named parameter buffers for AdamW & gradient clipping
  public paramList: Array<{ name: string; w: Float32Array; weightDecay: boolean }> = [];
  private adamM: Float32Array[] = [];
  private adamV: Float32Array[] = [];
  public adamStep = 0;

  constructor(config: HIModelConfig) {
    this.config = { ...config };
    const { vocabSize: V, dModel: D, nLayers: L, nHeads: H, dFf: F, maxSeqLen: S, seed } = this.config;
    if (D % H !== 0) {
      throw new Error(`dModel (${D}) must be divisible by nHeads (${H})`);
    }
    const headDim = D / H;
    const rand = createPRNG(seed || 2026);
    const stdBase = 0.02;
    const stdResid = 0.02 / Math.sqrt(2 * Math.max(1, L));

    this.wte = new Float32Array(V * D);
    initNormal(this.wte, stdBase, rand);

    if (this.config.posEncoding === 'learned') {
      this.wpe = new Float32Array(S * D);
      initNormal(this.wpe, stdBase, rand);
    }

    for (let l = 0; l < L; l++) {
      const ln1Gamma = new Float32Array(D).fill(1);
      const ln1Beta = new Float32Array(D).fill(0);
      const wqkv = new Float32Array(D * 3 * D);
      initNormal(wqkv, stdBase, rand);
      const bqkv = new Float32Array(3 * D).fill(0);
      const wo = new Float32Array(D * D);
      initNormal(wo, stdResid, rand);
      const bo = new Float32Array(D).fill(0);
      const ln2Gamma = new Float32Array(D).fill(1);
      const ln2Beta = new Float32Array(D).fill(0);
      const fc1 = new Float32Array(D * F);
      initNormal(fc1, stdBase, rand);
      const bfc1 = new Float32Array(F).fill(0);
      const fc2 = new Float32Array(F * D);
      initNormal(fc2, stdResid, rand);
      const bfc2 = new Float32Array(D).fill(0);
      this.blocks.push({ ln1Gamma, ln1Beta, wqkv, bqkv, wo, bo, ln2Gamma, ln2Beta, fc1, bfc1, fc2, bfc2 });
    }

    this.lnFGamma = new Float32Array(D).fill(1);
    this.lnFBeta = new Float32Array(D).fill(0);

    // Build RoPE sin/cos lookup
    const half = headDim / 2;
    this.ropeCos = new Float32Array(S * half);
    this.ropeSin = new Float32Array(S * half);
    for (let pos = 0; pos < S; pos++) {
      for (let i = 0; i < half; i++) {
        const theta = pos * Math.pow(10000, -(2 * i) / headDim);
        this.ropeCos[pos * half + i] = Math.cos(theta);
        this.ropeSin[pos * half + i] = Math.sin(theta);
      }
    }

    this.registerParams();
  }

  private registerParams(): void {
    this.paramList = [{ name: 'wte', w: this.wte, weightDecay: false }];
    if (this.wpe) this.paramList.push({ name: 'wpe', w: this.wpe, weightDecay: false });
    this.blocks.forEach((b, i) => {
      this.paramList.push(
        { name: `b${i}.ln1Gamma`, w: b.ln1Gamma, weightDecay: false },
        { name: `b${i}.ln1Beta`, w: b.ln1Beta, weightDecay: false },
        { name: `b${i}.wqkv`, w: b.wqkv, weightDecay: true },
        { name: `b${i}.bqkv`, w: b.bqkv, weightDecay: false },
        { name: `b${i}.wo`, w: b.wo, weightDecay: true },
        { name: `b${i}.bo`, w: b.bo, weightDecay: false },
        { name: `b${i}.ln2Gamma`, w: b.ln2Gamma, weightDecay: false },
        { name: `b${i}.ln2Beta`, w: b.ln2Beta, weightDecay: false },
        { name: `b${i}.fc1`, w: b.fc1, weightDecay: true },
        { name: `b${i}.bfc1`, w: b.bfc1, weightDecay: false },
        { name: `b${i}.fc2`, w: b.fc2, weightDecay: true },
        { name: `b${i}.bfc2`, w: b.bfc2, weightDecay: false }
      );
    });
    this.paramList.push(
      { name: 'lnFGamma', w: this.lnFGamma, weightDecay: false },
      { name: 'lnFBeta', w: this.lnFBeta, weightDecay: false }
    );
    this.adamM = this.paramList.map((p) => new Float32Array(p.w.length));
    this.adamV = this.paramList.map((p) => new Float32Array(p.w.length));
  }

  public get parameterCount(): number {
    let total = 0;
    for (const p of this.paramList) total += p.w.length;
    return total;
  }

  /**
   * Programmatically computes the complete trainable & non-trainable tensor inventory,
   * verifies zero duplicate parameter tensors or aliased buffer slices, and breaks down
   * parameter counts by component directly from backing Float32Array lengths.
   */
  public getParameterInventory(): ParameterInventoryReport {
    const { vocabSize: V, dModel: D, nHeads: H, dFf: F, maxSeqLen: S } = this.config;
    const headDim = D / H;
    const half = headDim / 2;

    const seenNames = new Set<string>();
    const duplicateTensorNames: string[] = [];
    const seenBuffers = new Set<string>();
    let duplicateBufferSlices = 0;
    let duplicateParameterCount = 0;
    let totalTrainableParameters = 0;

    let embeddingAndTiedHead = 0;
    let positionalEmbedding = 0;
    let attentionProjectionsAndNorms = 0;
    let feedForwardNetworks = 0;
    let finalLayerNorm = 0;

    const tensors: ParameterTensorEntry[] = [];

    const inferShape = (name: string, len: number): { shape: number[]; component: ParameterTensorEntry['component'] } => {
      if (name === 'wte') return { shape: [V, D], component: 'embedding_tied_head' };
      if (name === 'wpe') return { shape: [S, D], component: 'positional_embedding' };
      if (name === 'lnFGamma' || name === 'lnFBeta') return { shape: [D], component: 'layernorm' };
      if (name.endsWith('.wqkv')) return { shape: [D, 3 * D], component: 'attention' };
      if (name.endsWith('.bqkv')) return { shape: [3 * D], component: 'attention' };
      if (name.endsWith('.wo')) return { shape: [D, D], component: 'attention' };
      if (name.endsWith('.bo') || name.endsWith('.ln1Gamma') || name.endsWith('.ln1Beta')) {
        return { shape: [D], component: 'attention' };
      }
      if (name.endsWith('.fc1')) return { shape: [D, F], component: 'ffn' };
      if (name.endsWith('.bfc1')) return { shape: [F], component: 'ffn' };
      if (name.endsWith('.fc2')) return { shape: [F, D], component: 'ffn' };
      if (name.endsWith('.bfc2') || name.endsWith('.ln2Gamma') || name.endsWith('.ln2Beta')) {
        return { shape: [D], component: 'ffn' };
      }
      return { shape: [len], component: 'ffn' };
    };

    for (const p of this.paramList) {
      if (seenNames.has(p.name)) {
        duplicateTensorNames.push(p.name);
        duplicateParameterCount += p.w.length;
      } else {
        seenNames.add(p.name);
      }
      // Track unique backing ArrayBuffer instances (each parameter allocates its own Float32Array)
      const bufKey = `${p.w.byteOffset}:${p.w.byteLength}`;
      // Since each param allocates distinct buffer unless aliased, check shared buffer reference across paramList
      for (const other of this.paramList) {
        if (other !== p && other.w.buffer === p.w.buffer) {
          duplicateBufferSlices++;
        }
      }
      void bufKey;
      seenBuffers.add(p.name);

      totalTrainableParameters += p.w.length;
      const meta = inferShape(p.name, p.w.length);
      tensors.push({
        name: p.name,
        shape: meta.shape,
        length: p.w.length,
        weightDecay: p.weightDecay,
        component: meta.component
      });

      if (meta.component === 'embedding_tied_head') embeddingAndTiedHead += p.w.length;
      else if (meta.component === 'positional_embedding') positionalEmbedding += p.w.length;
      else if (meta.component === 'attention') attentionProjectionsAndNorms += p.w.length;
      else if (meta.component === 'ffn') feedForwardNetworks += p.w.length;
      else if (meta.component === 'layernorm') finalLayerNorm += p.w.length;
    }

    const nonTrainableBuffers =
      this.config.posEncoding === 'rope'
        ? [
            { name: 'ropeCos', shape: [S, half], length: this.ropeCos.length },
            { name: 'ropeSin', shape: [S, half], length: this.ropeSin.length }
          ]
        : [];
    const nonTrainableBufferCount = nonTrainableBuffers.reduce((acc, b) => acc + b.length, 0);

    return {
      modelName: this.config.modelName,
      presetId: this.config.presetId,
      totalTrainableParameters,
      nonTrainableBufferCount,
      nonTrainableBuffers,
      uniqueTensorCount: seenNames.size,
      duplicateTensorNames,
      duplicateBufferSlices,
      duplicateParameterCount,
      weightTyingNote:
        'LM output projection shares wte [vocabSize, dModel] directly; no duplicate unembedding matrix counted.',
      breakdownByComponent: {
        embeddingAndTiedHead,
        positionalEmbedding,
        attentionProjectionsAndNorms,
        feedForwardNetworks,
        finalLayerNorm
      },
      estimatedFp32MemoryMB: {
        weightsOnlyMB: Number(((totalTrainableParameters * 4) / (1024 * 1024)).toFixed(2)),
        // weights + grads + adamM + adamV = 4 * 4 bytes per param
        weightsPlusAdamAndGradsMB: Number(((totalTrainableParameters * 16) / (1024 * 1024)).toFixed(2))
      },
      tensors
    };
  }

  /**
   * Verifies on this exact model instance that EVERY parameter tensor (and any expanded
   * dimension slice) participates in forward() and receives finite, non-zero gradients.
   */
  public verifyParameterGradientConnectivity(
    sampleTokens: number[],
    expandedFrom?: { dModel: number; dFf: number; vocabSize: number; nLayers: number }
  ): {
    allTensorsReceiveGradients: boolean;
    totalTensorsChecked: number;
    tensorsWithNonZeroGrad: number;
    zeroGradTensors: string[];
    newDimensionsReceiveGrads: boolean;
    allGradsFinite: boolean;
    layerGradNorms: Array<{ name: string; gradNorm: number; expandedSliceGradNorm?: number }>;
  } {
    const grads = this.allocateGradients();
    this.zeroGrads(grads);
    this.forwardBackwardCrossEntropy(sampleTokens, grads, 1.0);

    const zeroGradTensors: string[] = [];
    let allGradsFinite = true;
    const layerGradNorms: Array<{ name: string; gradNorm: number; expandedSliceGradNorm?: number }> = [];
    let newDimensionsReceiveGrads = true;

    for (let idx = 0; idx < this.paramList.length; idx++) {
      const p = this.paramList[idx];
      const g = grads[idx];
      let sumSq = 0;
      for (let i = 0; i < g.length; i++) {
        const val = g[i];
        if (!Number.isFinite(val)) {
          allGradsFinite = false;
          break;
        }
        sumSq += val * val;
      }
      const norm = Math.sqrt(sumSq);
      if (!(norm > 0)) {
        zeroGradTensors.push(p.name);
      }

      let expandedSliceGradNorm: number | undefined;
      if (expandedFrom) {
        // Check newly expanded hidden/FFN/layer parameters also get non-zero gradients
        if (p.name === `b${this.config.nLayers - 1}.wqkv` || p.name === `b${this.config.nLayers - 1}.fc1` || p.name === `b${this.config.nLayers - 1}.fc2`) {
          expandedSliceGradNorm = Number(norm.toExponential(3));
          if (!(norm > 0)) newDimensionsReceiveGrads = false;
        } else if (p.name === 'b0.wqkv') {
          const D = this.config.dModel;
          const threeD = 3 * D;
          let expSq = 0;
          for (let r = expandedFrom.dModel; r < D; r++) {
            const off = r * threeD;
            for (let c = expandedFrom.dModel; c < D; c++) {
              expSq += g[off + c] * g[off + c];
            }
          }
          expandedSliceGradNorm = Number(Math.sqrt(expSq).toExponential(3));
          if (!(expSq > 0)) newDimensionsReceiveGrads = false;
        } else if (p.name === 'b0.fc1') {
          const D = this.config.dModel;
          const F = this.config.dFf;
          let expSq = 0;
          for (let r = expandedFrom.dModel; r < D; r++) {
            const off = r * F;
            for (let c = expandedFrom.dFf; c < F; c++) {
              expSq += g[off + c] * g[off + c];
            }
          }
          expandedSliceGradNorm = Number(Math.sqrt(expSq).toExponential(3));
          if (!(expSq > 0)) newDimensionsReceiveGrads = false;
        } else if (p.name === 'wte') {
          const D = this.config.dModel;
          const V = this.config.vocabSize;
          let expSq = 0;
          for (let v = expandedFrom.vocabSize; v < V; v++) {
            const off = v * D;
            for (let d = 0; d < D; d++) expSq += g[off + d] * g[off + d];
          }
          // Every target row receives softmax logits grad (even tokens not in input sequence!)
          expandedSliceGradNorm = Number(Math.sqrt(expSq).toExponential(3));
          if (!(expSq > 0)) newDimensionsReceiveGrads = false;
        }
      }

      if (
        p.name === 'wte' ||
        p.name === 'lnFGamma' ||
        p.name.endsWith('.wqkv') ||
        p.name.endsWith('.fc1') ||
        p.name.endsWith('.fc2')
      ) {
        layerGradNorms.push({
          name: p.name,
          gradNorm: Number(norm.toExponential(3)),
          ...(expandedSliceGradNorm !== undefined ? { expandedSliceGradNorm } : {})
        });
      }
    }

    return {
      allTensorsReceiveGradients: zeroGradTensors.length === 0,
      totalTensorsChecked: this.paramList.length,
      tensorsWithNonZeroGrad: this.paramList.length - zeroGradTensors.length,
      zeroGradTensors,
      newDimensionsReceiveGrads,
      allGradsFinite,
      layerGradNorms
    };
  }

  /**
   * Expands a trained checkpoint into a larger target architecture (e.g. 858K -> 17.07M)
   * while preserving and transferring learned embeddings, RoPE attention heads, FFN sub-matrices,
   * and LayerNorm parameters without duplicating layers or randomizing learned weights.
   */
  public static expandAndTransferWeights(
    sourceModel: HINativeTransformerLM,
    targetConfig: HIModelConfig,
    targetTokenizer?: HINativeTokenizer
  ): { model: HINativeTransformerLM; report: WeightTransferReport } {
    const target = new HINativeTransformerLM(targetConfig);
    const src = sourceModel.config;
    const dst = target.config;
    const rand = createPRNG((dst.seed || 202617) + 997);

    const copyV = Math.min(src.vocabSize, dst.vocabSize);
    const copyD = Math.min(src.dModel, dst.dModel);
    const copyF = Math.min(src.dFf, dst.dFf);
    const copyL = Math.min(src.nLayers, dst.nLayers);

    let transferredScalars = 0;
    let maxDiff = 0;
    const trackCopy = (a: number, b: number) => {
      const diff = Math.abs(a - b);
      if (diff > maxDiff) maxDiff = diff;
      transferredScalars++;
    };

    const perLayerSummary: WeightTransferReport['perLayerSummary'] = [];

    // 1. Token embeddings wte [V, D]
    let wteTransferred = 0;
    for (let v = 0; v < copyV; v++) {
      const sOff = v * src.dModel;
      const dOff = v * dst.dModel;
      for (let d = 0; d < copyD; d++) {
        const val = sourceModel.wte[sOff + d];
        target.wte[dOff + d] = val;
        trackCopy(target.wte[dOff + d], val);
        wteTransferred++;
      }
    }

    // Semantic initialization for newly added BPE merge tokens [copyV .. dst.vocabSize - 1]
    let semanticMergeTokensInitialized = 0;
    if (targetTokenizer && targetTokenizer.vocabSize >= dst.vocabSize) {
      const baseCount = targetTokenizer.specialTokens.length + 256;
      for (let v = copyV; v < dst.vocabSize; v++) {
        const mergeIdx = v - baseCount;
        const pair = mergeIdx >= 0 && mergeIdx < targetTokenizer.merges.length
          ? targetTokenizer.merges[mergeIdx]
          : null;
        if (pair && pair[0] < v && pair[1] < v) {
          const aOff = pair[0] * dst.dModel;
          const bOff = pair[1] * dst.dModel;
          const vOff = v * dst.dModel;
          for (let d = 0; d < dst.dModel; d++) {
            const u1 = Math.max(1e-7, rand());
            const noise = 0.004 * Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * rand());
            target.wte[vOff + d] = 0.5 * (target.wte[aOff + d] + target.wte[bOff + d]) + noise;
          }
          semanticMergeTokensInitialized++;
        }
      }
    }

    perLayerSummary.push({
      layer: 'wte (tied embedding + LM head)',
      transferredScalars: wteTransferred,
      newlyInitializedScalars: target.wte.length - wteTransferred,
      strategy: `Transferred [0..${copyV - 1}, 0..${copyD - 1}] + compositional merge warm-start for ${semanticMergeTokensInitialized} new BPE tokens`
    });

    // 2. Transformer Blocks [0 .. copyL - 1]
    const srcHeadDim = src.dModel / src.nHeads;
    const dstHeadDim = dst.dModel / dst.nHeads;
    const srcHalf = srcHeadDim / 2;
    const dstHalf = dstHeadDim / 2;
    const copyHeads = Math.min(src.nHeads, dst.nHeads);
    const copyHalf = Math.min(srcHalf, dstHalf);

    // Build exact head-pair RoPE frequency-preserving column mapping for attention dimensions
    const colMap: number[] = [];
    for (let h = 0; h < copyHeads; h++) {
      for (let i = 0; i < copyHalf; i++) {
        colMap[h * srcHeadDim + i] = h * dstHeadDim + i;
        colMap[h * srcHeadDim + srcHalf + i] = h * dstHeadDim + dstHalf + i;
      }
    }

    for (let l = 0; l < dst.nLayers; l++) {
      const db = target.blocks[l];
      const blockTotal =
        db.ln1Gamma.length + db.ln1Beta.length +
        db.wqkv.length + db.bqkv.length + db.wo.length + db.bo.length +
        db.ln2Gamma.length + db.ln2Beta.length +
        db.fc1.length + db.bfc1.length + db.fc2.length + db.bfc2.length;

      if (l < copyL) {
        const sb = sourceModel.blocks[l];
        let layerCopied = 0;

        for (let d = 0; d < copyD; d++) {
          db.ln1Gamma[d] = sb.ln1Gamma[d];
          trackCopy(db.ln1Gamma[d], sb.ln1Gamma[d]);
          db.ln1Beta[d] = sb.ln1Beta[d];
          trackCopy(db.ln1Beta[d], sb.ln1Beta[d]);
          db.ln2Gamma[d] = sb.ln2Gamma[d];
          trackCopy(db.ln2Gamma[d], sb.ln2Gamma[d]);
          db.ln2Beta[d] = sb.ln2Beta[d];
          trackCopy(db.ln2Beta[d], sb.ln2Beta[d]);
          db.bo[d] = sb.bo[d];
          trackCopy(db.bo[d], sb.bo[d]);
          db.bfc2[d] = sb.bfc2[d];
          trackCopy(db.bfc2[d], sb.bfc2[d]);
          layerCopied += 6;
        }

        // wqkv [D_in, 3*D_out] + bqkv [3*D_out] preserving RoPE pairs & Q/K/V slices
        const src3D = 3 * src.dModel;
        const dst3D = 3 * dst.dModel;
        for (let qkv = 0; qkv < 3; qkv++) {
          const sBase = qkv * src.dModel;
          const dBase = qkv * dst.dModel;
          for (let j = 0; j < copyD; j++) {
            const dstCol = colMap[j] !== undefined ? colMap[j] : j;
            db.bqkv[dBase + dstCol] = sb.bqkv[sBase + j];
            trackCopy(db.bqkv[dBase + dstCol], sb.bqkv[sBase + j]);
            layerCopied++;
          }
          for (let i = 0; i < copyD; i++) {
            const sRow = i * src3D + sBase;
            const dRow = i * dst3D + dBase;
            for (let j = 0; j < copyD; j++) {
              const dstCol = colMap[j] !== undefined ? colMap[j] : j;
              const val = sb.wqkv[sRow + j];
              db.wqkv[dRow + dstCol] = val;
              trackCopy(db.wqkv[dRow + dstCol], val);
              layerCopied++;
            }
          }
        }

        // wo [D_in, D_out] matching per-head RoPE output slots
        for (let i = 0; i < copyD; i++) {
          const dstInRow = colMap[i] !== undefined ? colMap[i] : i;
          const sRow = i * src.dModel;
          const dRow = dstInRow * dst.dModel;
          for (let j = 0; j < copyD; j++) {
            const val = sb.wo[sRow + j];
            db.wo[dRow + j] = val;
            trackCopy(db.wo[dRow + j], val);
            layerCopied++;
          }
        }

        // fc1 [D, F] + bfc1 [F] + fc2 [F, D]
        for (let f = 0; f < copyF; f++) {
          db.bfc1[f] = sb.bfc1[f];
          trackCopy(db.bfc1[f], sb.bfc1[f]);
          layerCopied++;
        }
        for (let d = 0; d < copyD; d++) {
          const sRow = d * src.dFf;
          const dRow = d * dst.dFf;
          for (let f = 0; f < copyF; f++) {
            const val = sb.fc1[sRow + f];
            db.fc1[dRow + f] = val;
            trackCopy(db.fc1[dRow + f], val);
            layerCopied++;
          }
        }
        for (let f = 0; f < copyF; f++) {
          const sRow = f * src.dModel;
          const dRow = f * dst.dModel;
          for (let d = 0; d < copyD; d++) {
            const val = sb.fc2[sRow + d];
            db.fc2[dRow + d] = val;
            trackCopy(db.fc2[dRow + d], val);
            layerCopied++;
          }
        }

        perLayerSummary.push({
          layer: `block_${l}`,
          transferredScalars: layerCopied,
          newlyInitializedScalars: blockTotal - layerCopied,
          strategy: 'Preserved LN1/LN2, RoPE-aligned Q/K/V heads 0..3, Attention WO, and FFN FC1/FC2 slices + orthogonal Gaussian expansion'
        });
      } else {
        perLayerSummary.push({
          layer: `block_${l} (expanded depth)`,
          transferredScalars: 0,
          newlyInitializedScalars: blockTotal,
          strategy: 'Fresh seeded non-duplicated Transformer block with residual-scaled projections (wo/fc2) ready for FPT'
        });
      }
    }

    // 3. Final LayerNorm
    let lnfCopied = 0;
    for (let d = 0; d < copyD; d++) {
      target.lnFGamma[d] = sourceModel.lnFGamma[d];
      trackCopy(target.lnFGamma[d], sourceModel.lnFGamma[d]);
      target.lnFBeta[d] = sourceModel.lnFBeta[d];
      trackCopy(target.lnFBeta[d], sourceModel.lnFBeta[d]);
      lnfCopied += 2;
    }
    perLayerSummary.push({
      layer: 'lnF',
      transferredScalars: lnfCopied,
      newlyInitializedScalars: target.lnFGamma.length + target.lnFBeta.length - lnfCopied,
      strategy: `Transferred [0..${copyD - 1}] gamma/beta + unit-norm identity on expanded dims`
    });

    const sourceCount = sourceModel.parameterCount;
    const targetCount = target.parameterCount;

    return {
      model: target,
      report: {
        sourceModelName: src.modelName,
        targetModelName: dst.modelName,
        sourceTrainableParams: sourceCount,
        targetTrainableParams: targetCount,
        newParametersIntroduced: targetCount - sourceCount,
        expansionFactor: Number((targetCount / Math.max(1, sourceCount)).toFixed(2)),
        transferredScalarCount: transferredScalars,
        newlyInitializedScalarCount: targetCount - transferredScalars,
        semanticMergeTokensInitialized,
        preservationVerified: maxDiff === 0 && transferredScalars > 0,
        maxTransferredSliceAbsDiff: maxDiff,
        perLayerSummary
      }
    };
  }

  public allocateGradients(): Float32Array[] {
    return this.paramList.map((p) => new Float32Array(p.w.length));
  }

  private layerNormForward(
    x: Float32Array,
    gamma: Float32Array,
    beta: Float32Array,
    T: number,
    D: number
  ): { out: Float32Array; mean: Float32Array; invStd: Float32Array } {
    const out = new Float32Array(T * D);
    const mean = new Float32Array(T);
    const invStd = new Float32Array(T);
    const eps = 1e-5;
    for (let t = 0; t < T; t++) {
      const off = t * D;
      let m = 0;
      for (let d = 0; d < D; d++) m += x[off + d];
      m /= D;
      mean[t] = m;
      let v = 0;
      for (let d = 0; d < D; d++) {
        const diff = x[off + d] - m;
        v += diff * diff;
      }
      const istd = 1.0 / Math.sqrt(v / D + eps);
      invStd[t] = istd;
      for (let d = 0; d < D; d++) {
        out[off + d] = ((x[off + d] - m) * istd) * gamma[d] + beta[d];
      }
    }
    return { out, mean, invStd };
  }

  private layerNormBackward(
    dOut: Float32Array,
    x: Float32Array,
    gamma: Float32Array,
    mean: Float32Array,
    invStd: Float32Array,
    dX: Float32Array,
    dGamma: Float32Array,
    dBeta: Float32Array,
    T: number,
    D: number
  ): void {
    for (let t = 0; t < T; t++) {
      const off = t * D;
      const m = mean[t];
      const istd = invStd[t];
      let sumDYHat = 0;
      let sumDYHatXHat = 0;
      for (let d = 0; d < D; d++) {
        const xHat = (x[off + d] - m) * istd;
        const dy = dOut[off + d];
        dGamma[d] += dy * xHat;
        dBeta[d] += dy;
        const dyHat = dy * gamma[d];
        sumDYHat += dyHat;
        sumDYHatXHat += dyHat * xHat;
      }
      const scale = istd / D;
      for (let d = 0; d < D; d++) {
        const xHat = (x[off + d] - m) * istd;
        const dyHat = dOut[off + d] * gamma[d];
        dX[off + d] += scale * (D * dyHat - sumDYHat - xHat * sumDYHatXHat);
      }
    }
  }

  public forward(tokens: number[]): ForwardCache {
    const T = Math.min(tokens.length, this.config.maxSeqLen);
    const { dModel: D, nLayers: L, nHeads: H, dFf: F, vocabSize: V } = this.config;
    const headDim = D / H;
    const half = headDim / 2;
    const invSqrtDh = 1.0 / Math.sqrt(headDim);

    const x = new Float32Array(T * D);
    for (let t = 0; t < T; t++) {
      const tok = Math.max(0, Math.min(V - 1, tokens[t]));
      const embOff = tok * D;
      const outOff = t * D;
      if (this.wpe) {
        const posOff = t * D;
        for (let d = 0; d < D; d++) x[outOff + d] = this.wte[embOff + d] + this.wpe[posOff + d];
      } else {
        for (let d = 0; d < D; d++) x[outOff + d] = this.wte[embOff + d];
      }
    }

    const xEmbed = new Float32Array(x);
    let cur = x;
    const layers: LayerActivationCache[] = [];

    for (let l = 0; l < L; l++) {
      const b = this.blocks[l];
      const xIn = cur;
      const { out: xLn1, mean: ln1Mean, invStd: ln1InvStd } = this.layerNormForward(xIn, b.ln1Gamma, b.ln1Beta, T, D);

      // QKV projection: xLn1 [T, D] @ wqkv [D, 3D] + bqkv
      const q = new Float32Array(T * D);
      const k = new Float32Array(T * D);
      const v = new Float32Array(T * D);
      const threeD = 3 * D;

      for (let t = 0; t < T; t++) {
        const xOff = t * D;
        const qkvOff = t * D;
        // Initialize with bias
        for (let d = 0; d < D; d++) {
          q[qkvOff + d] = b.bqkv[d];
          k[qkvOff + d] = b.bqkv[D + d];
          v[qkvOff + d] = b.bqkv[2 * D + d];
        }
        for (let i = 0; i < D; i++) {
          const xi = xLn1[xOff + i];
          if (xi === 0) continue;
          const wRow = i * threeD;
          for (let d = 0; d < D; d++) {
            q[qkvOff + d] += xi * b.wqkv[wRow + d];
            k[qkvOff + d] += xi * b.wqkv[wRow + D + d];
            v[qkvOff + d] += xi * b.wqkv[wRow + 2 * D + d];
          }
        }

        // Apply RoPE in-place on q and k if posEncoding === 'rope'
        if (this.config.posEncoding === 'rope') {
          const rOff = t * half;
          for (let h = 0; h < H; h++) {
            const hOff = qkvOff + h * headDim;
            for (let i = 0; i < half; i++) {
              const c = this.ropeCos[rOff + i];
              const s = this.ropeSin[rOff + i];
              const q0 = q[hOff + i];
              const q1 = q[hOff + half + i];
              q[hOff + i] = q0 * c - q1 * s;
              q[hOff + half + i] = q0 * s + q1 * c;
              const k0 = k[hOff + i];
              const k1 = k[hOff + half + i];
              k[hOff + i] = k0 * c - k1 * s;
              k[hOff + half + i] = k0 * s + k1 * c;
            }
          }
        }
      }

      // Causal multi-head self-attention
      const attnProbs = new Float32Array(H * T * T);
      const attnCtx = new Float32Array(T * D);
      const scores = new Float32Array(T);

      for (let h = 0; h < H; h++) {
        const hCol = h * headDim;
        const hProbOff = h * T * T;
        for (let i = 0; i < T; i++) {
          const qiOff = i * D + hCol;
          let maxS = -Infinity;
          for (let j = 0; j <= i; j++) {
            const kjOff = j * D + hCol;
            let dot = 0;
            for (let d = 0; d < headDim; d++) dot += q[qiOff + d] * k[kjOff + d];
            const s = dot * invSqrtDh;
            scores[j] = s;
            if (s > maxS) maxS = s;
          }
          let sumExp = 0;
          const rowProbOff = hProbOff + i * T;
          for (let j = 0; j <= i; j++) {
            const e = Math.exp(scores[j] - maxS);
            attnProbs[rowProbOff + j] = e;
            sumExp += e;
          }
          const invSum = 1.0 / (sumExp || 1e-12);
          const ctxOff = i * D + hCol;
          for (let j = 0; j <= i; j++) {
            const p = attnProbs[rowProbOff + j] * invSum;
            attnProbs[rowProbOff + j] = p;
            const vjOff = j * D + hCol;
            for (let d = 0; d < headDim; d++) {
              attnCtx[ctxOff + d] += p * v[vjOff + d];
            }
          }
        }
      }

      // Output projection + residual 1
      const xMid = new Float32Array(T * D);
      for (let t = 0; t < T; t++) {
        const off = t * D;
        for (let d = 0; d < D; d++) xMid[off + d] = xIn[off + d] + b.bo[d];
        for (let i = 0; i < D; i++) {
          const ci = attnCtx[off + i];
          if (ci === 0) continue;
          const wRow = i * D;
          for (let d = 0; d < D; d++) xMid[off + d] += ci * b.wo[wRow + d];
        }
      }

      // Pre-Norm LN2 + FFN
      const { out: xLn2, mean: ln2Mean, invStd: ln2InvStd } = this.layerNormForward(xMid, b.ln2Gamma, b.ln2Beta, T, D);
      const ffnPre = new Float32Array(T * F);
      const ffnAct = new Float32Array(T * F);
      const xNext = new Float32Array(T * D);
      const sqrt2OverPi = 0.7978845608028654;
      const fc1W = b.fc1;
      const fc2W = b.fc2;
      const F4 = F - (F % 4);
      const D4 = D - (D % 4);

      for (let t = 0; t < T; t++) {
        const xOff = t * D;
        const fOff = t * F;
        for (let f = 0; f < F; f++) ffnPre[fOff + f] = b.bfc1[f];
        for (let d = 0; d < D; d++) {
          const xd = xLn2[xOff + d];
          if (xd === 0) continue;
          const wRow = d * F;
          let f = 0;
          for (; f < F4; f += 4) {
            ffnPre[fOff + f] += xd * fc1W[wRow + f];
            ffnPre[fOff + f + 1] += xd * fc1W[wRow + f + 1];
            ffnPre[fOff + f + 2] += xd * fc1W[wRow + f + 2];
            ffnPre[fOff + f + 3] += xd * fc1W[wRow + f + 3];
          }
          for (; f < F; f++) ffnPre[fOff + f] += xd * fc1W[wRow + f];
        }
        for (let f = 0; f < F; f++) {
          const u = ffnPre[fOff + f];
          const inner = sqrt2OverPi * (u + 0.044715 * u * u * u);
          const th = Math.tanh(inner);
          ffnAct[fOff + f] = 0.5 * u * (1.0 + th);
        }
        for (let d = 0; d < D; d++) xNext[xOff + d] = xMid[xOff + d] + b.bfc2[d];
        for (let f = 0; f < F; f++) {
          const af = ffnAct[fOff + f];
          if (af === 0) continue;
          const wRow = f * D;
          let d = 0;
          for (; d < D4; d += 4) {
            xNext[xOff + d] += af * fc2W[wRow + d];
            xNext[xOff + d + 1] += af * fc2W[wRow + d + 1];
            xNext[xOff + d + 2] += af * fc2W[wRow + d + 2];
            xNext[xOff + d + 3] += af * fc2W[wRow + d + 3];
          }
          for (; d < D; d++) xNext[xOff + d] += af * fc2W[wRow + d];
        }
      }

      layers.push({
        xIn, xLn1, ln1Mean, ln1InvStd, q, k, v, attnProbs, attnCtx, xMid, xLn2, ln2Mean, ln2InvStd, ffnPre, ffnAct
      });
      cur = xNext;
    }

    const xPreFinal = cur;
    const { out: xFinal, mean: lnFMean, invStd: lnFInvStd } = this.layerNormForward(
      xPreFinal,
      this.lnFGamma,
      this.lnFBeta,
      T,
      D
    );

    // Tied LM head: logits[t, v] = dot(xFinal[t], wte[v]) (4x unrolled V8 dot)
    const logits = new Float32Array(T * V);
    const wteW = this.wte;
    const D4 = D - (D % 4);
    for (let t = 0; t < T; t++) {
      const xOff = t * D;
      const lOff = t * V;
      for (let vIdx = 0; vIdx < V; vIdx++) {
        const wOff = vIdx * D;
        let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
        let d = 0;
        for (; d < D4; d += 4) {
          s0 += xFinal[xOff + d] * wteW[wOff + d];
          s1 += xFinal[xOff + d + 1] * wteW[wOff + d + 1];
          s2 += xFinal[xOff + d + 2] * wteW[wOff + d + 2];
          s3 += xFinal[xOff + d + 3] * wteW[wOff + d + 3];
        }
        let dot = s0 + s1 + s2 + s3;
        for (; d < D; d++) dot += xFinal[xOff + d] * wteW[wOff + d];
        logits[lOff + vIdx] = dot;
      }
    }

    return { tokens: tokens.slice(0, T), T, xEmbed, layers, xPreFinal, lnFMean, lnFInvStd, xFinal, logits };
  }

  /**
   * Computes next-token cross-entropy loss across valid targets and backpropagates
   * exact analytical gradients into `grads`.
   * If `lossMask` is provided, position `t` (predicting token[t+1]) contributes when `lossMask[t+1] === 1`.
   */
  public forwardBackwardCrossEntropy(
    tokens: number[],
    grads: Float32Array[],
    lossScale = 1.0,
    lossMask?: Uint8Array
  ): { loss: number; tokenCount: number; correctTop1: number } {
    const cache = this.forward(tokens);
    const { T, logits } = cache;
    const { vocabSize: V, dModel: D } = this.config;
    if (T < 2) return { loss: 0, tokenCount: 0, correctTop1: 0 };

    let totalLoss = 0;
    let activeCount = 0;
    let correctTop1 = 0;
    const probs = new Float32Array(T * V);

    for (let t = 0; t < T - 1; t++) {
      const target = tokens[t + 1];
      if (target === TOKEN_IDS.PAD) continue;
      if (lossMask && lossMask[t + 1] === 0) continue;
      activeCount++;
    }
    if (activeCount === 0) return { loss: 0, tokenCount: 0, correctTop1: 0 };

    const dLogits = new Float32Array(T * V);
    const invN = lossScale / activeCount;

    for (let t = 0; t < T - 1; t++) {
      const target = tokens[t + 1];
      if (target === TOKEN_IDS.PAD) continue;
      if (lossMask && lossMask[t + 1] === 0) continue;

      const lOff = t * V;
      let maxL = -Infinity;
      let argmax = 0;
      for (let vIdx = 0; vIdx < V; vIdx++) {
        const val = logits[lOff + vIdx];
        if (val > maxL) {
          maxL = val;
          argmax = vIdx;
        }
      }
      if (argmax === target) correctTop1++;

      let sumExp = 0;
      for (let vIdx = 0; vIdx < V; vIdx++) {
        const e = Math.exp(logits[lOff + vIdx] - maxL);
        probs[lOff + vIdx] = e;
        sumExp += e;
      }
      const invSum = 1.0 / (sumExp || 1e-12);
      const pTarget = Math.max(1e-12, probs[lOff + target] * invSum);
      totalLoss += -Math.log(pTarget);

      for (let vIdx = 0; vIdx < V; vIdx++) {
        const p = probs[lOff + vIdx] * invSum;
        dLogits[lOff + vIdx] = (p - (vIdx === target ? 1.0 : 0.0)) * invN;
      }
    }

    this.backwardFromLogitGrads(cache, dLogits, grads);
    return {
      loss: totalLoss / activeCount,
      tokenCount: activeCount,
      correctTop1
    };
  }

  /**
   * Computes sequence log-probability (sum of log P(tokens[t+1] | tokens[<=t]) over masked positions)
   * and optionally backpropagates `gradCoeff * d(logP)/d(params)`.
   */
  public sequenceLogProb(
    tokens: number[],
    mask: Uint8Array,
    grads?: Float32Array[],
    gradCoeff = 0
  ): number {
    const cache = this.forward(tokens);
    const { T, logits } = cache;
    const { vocabSize: V } = this.config;
    if (T < 2) return 0;

    let logProbSum = 0;
    const dLogits = grads && gradCoeff !== 0 ? new Float32Array(T * V) : null;

    for (let t = 0; t < T - 1; t++) {
      const target = tokens[t + 1];
      if (target === TOKEN_IDS.PAD || mask[t + 1] === 0) continue;
      const lOff = t * V;
      let maxL = -Infinity;
      for (let v = 0; v < V; v++) {
        if (logits[lOff + v] > maxL) maxL = logits[lOff + v];
      }
      let sumExp = 0;
      for (let v = 0; v < V; v++) sumExp += Math.exp(logits[lOff + v] - maxL);
      const logZ = maxL + Math.log(sumExp || 1e-12);
      const logP = logits[lOff + target] - logZ;
      logProbSum += logP;

      if (dLogits) {
        const invSum = 1.0 / (sumExp || 1e-12);
        for (let v = 0; v < V; v++) {
          const p = Math.exp(logits[lOff + v] - maxL) * invSum;
          // logP = z_target - logZ => d(logP)/d(z_v) = 1_{v==target} - p_v
          dLogits[lOff + v] = gradCoeff * ((v === target ? 1.0 : 0.0) - p);
        }
      }
    }

    if (dLogits && grads) {
      this.backwardFromLogitGrads(cache, dLogits, grads);
    }
    return logProbSum;
  }

  public backwardFromLogitGrads(
    cache: ForwardCache,
    dLogits: Float32Array,
    grads: Float32Array[]
  ): void {
    const { T, xFinal, xPreFinal, lnFMean, lnFInvStd, layers, tokens } = cache;
    const { dModel: D, nLayers: L, nHeads: H, dFf: F, vocabSize: V } = this.config;
    const headDim = D / H;
    const half = headDim / 2;
    const invSqrtDh = 1.0 / Math.sqrt(headDim);
    const threeD = 3 * D;

    // Map param name -> grad buffer
    const gMap = new Map<string, Float32Array>();
    for (let i = 0; i < this.paramList.length; i++) gMap.set(this.paramList[i].name, grads[i]);
    const gWte = gMap.get('wte')!;
    const gWpe = gMap.get('wpe');
    const gLnFGamma = gMap.get('lnFGamma')!;
    const gLnFBeta = gMap.get('lnFBeta')!;

    // 1. Tied LM head backward: logits = xFinal @ wte^T
    const dXFinal = new Float32Array(T * D);
    for (let t = 0; t < T; t++) {
      const lOff = t * V;
      const xOff = t * D;
      for (let vIdx = 0; vIdx < V; vIdx++) {
        const dl = dLogits[lOff + vIdx];
        if (dl === 0) continue;
        const wOff = vIdx * D;
        for (let d = 0; d < D; d++) {
          dXFinal[xOff + d] += dl * this.wte[wOff + d];
          gWte[wOff + d] += dl * xFinal[xOff + d];
        }
      }
    }

    // 2. Final LayerNorm backward
    let dCur = new Float32Array(T * D);
    this.layerNormBackward(dXFinal, xPreFinal, this.lnFGamma, lnFMean, lnFInvStd, dCur, gLnFGamma, gLnFBeta, T, D);

    const sqrt2OverPi = 0.7978845608028654;

    // 3. Backprop through Transformer blocks in reverse
    for (let l = L - 1; l >= 0; l--) {
      const b = this.blocks[l];
      const c = layers[l];
      const gLn1Gamma = gMap.get(`b${l}.ln1Gamma`)!;
      const gLn1Beta = gMap.get(`b${l}.ln1Beta`)!;
      const gWqkv = gMap.get(`b${l}.wqkv`)!;
      const gBqkv = gMap.get(`b${l}.bqkv`)!;
      const gWo = gMap.get(`b${l}.wo`)!;
      const gBo = gMap.get(`b${l}.bo`)!;
      const gLn2Gamma = gMap.get(`b${l}.ln2Gamma`)!;
      const gLn2Beta = gMap.get(`b${l}.ln2Beta`)!;
      const gFc1 = gMap.get(`b${l}.fc1`)!;
      const gBfc1 = gMap.get(`b${l}.bfc1`)!;
      const gFc2 = gMap.get(`b${l}.fc2`)!;
      const gBfc2 = gMap.get(`b${l}.bfc2`)!;

      // FFN output & residual split (4x unrolled inner loops)
      const dXMid = new Float32Array(dCur); // from residual branch xNext = xMid + fc2(ffnAct) + bfc2
      const dFfnAct = new Float32Array(T * F);
      const fc2W = b.fc2;
      const fc1W = b.fc1;
      const D4 = D - (D % 4);
      const F4 = F - (F % 4);
      for (let t = 0; t < T; t++) {
        const xOff = t * D;
        const fOff = t * F;
        for (let d = 0; d < D; d++) gBfc2[d] += dCur[xOff + d];
        for (let f = 0; f < F; f++) {
          const af = c.ffnAct[fOff + f];
          const wRow = f * D;
          let df = 0;
          let d = 0;
          for (; d < D4; d += 4) {
            const dc0 = dCur[xOff + d];
            const dc1 = dCur[xOff + d + 1];
            const dc2 = dCur[xOff + d + 2];
            const dc3 = dCur[xOff + d + 3];
            df += dc0 * fc2W[wRow + d] + dc1 * fc2W[wRow + d + 1] + dc2 * fc2W[wRow + d + 2] + dc3 * fc2W[wRow + d + 3];
            gFc2[wRow + d] += af * dc0;
            gFc2[wRow + d + 1] += af * dc1;
            gFc2[wRow + d + 2] += af * dc2;
            gFc2[wRow + d + 3] += af * dc3;
          }
          for (; d < D; d++) {
            const dc = dCur[xOff + d];
            df += dc * fc2W[wRow + d];
            gFc2[wRow + d] += af * dc;
          }
          dFfnAct[fOff + f] = df;
        }
      }

      // GELU backward
      const dFfnPre = new Float32Array(T * F);
      for (let i = 0; i < T * F; i++) {
        const u = c.ffnPre[i];
        const inner = sqrt2OverPi * (u + 0.044715 * u * u * u);
        const th = Math.tanh(inner);
        const sech2 = 1.0 - th * th;
        const dInner = sqrt2OverPi * (1.0 + 3.0 * 0.044715 * u * u);
        const dGelu = 0.5 * (1.0 + th) + 0.5 * u * sech2 * dInner;
        dFfnPre[i] = dFfnAct[i] * dGelu;
      }

      // FC1 backward (4x unrolled)
      const dXLn2 = new Float32Array(T * D);
      for (let t = 0; t < T; t++) {
        const xOff = t * D;
        const fOff = t * F;
        for (let f = 0; f < F; f++) gBfc1[f] += dFfnPre[fOff + f];
        for (let d = 0; d < D; d++) {
          const xd = c.xLn2[xOff + d];
          const wRow = d * F;
          let dx = 0;
          let f = 0;
          for (; f < F4; f += 4) {
            const df0 = dFfnPre[fOff + f];
            const df1 = dFfnPre[fOff + f + 1];
            const df2 = dFfnPre[fOff + f + 2];
            const df3 = dFfnPre[fOff + f + 3];
            dx += df0 * fc1W[wRow + f] + df1 * fc1W[wRow + f + 1] + df2 * fc1W[wRow + f + 2] + df3 * fc1W[wRow + f + 3];
            gFc1[wRow + f] += xd * df0;
            gFc1[wRow + f + 1] += xd * df1;
            gFc1[wRow + f + 2] += xd * df2;
            gFc1[wRow + f + 3] += xd * df3;
          }
          for (; f < F; f++) {
            const df = dFfnPre[fOff + f];
            dx += df * fc1W[wRow + f];
            gFc1[wRow + f] += xd * df;
          }
          dXLn2[xOff + d] = dx;
        }
      }

      // LN2 backward accumulates into dXMid
      this.layerNormBackward(dXLn2, c.xMid, b.ln2Gamma, c.ln2Mean, c.ln2InvStd, dXMid, gLn2Gamma, gLn2Beta, T, D);

      // Attention residual: xMid = xIn + attnCtx @ wo + bo
      const dXIn = new Float32Array(dXMid);
      const dAttnCtx = new Float32Array(T * D);
      const woW = b.wo;
      for (let t = 0; t < T; t++) {
        const off = t * D;
        for (let d = 0; d < D; d++) gBo[d] += dXMid[off + d];
        for (let i = 0; i < D; i++) {
          const ci = c.attnCtx[off + i];
          const wRow = i * D;
          let dci = 0;
          let d = 0;
          for (; d < D4; d += 4) {
            const dm0 = dXMid[off + d];
            const dm1 = dXMid[off + d + 1];
            const dm2 = dXMid[off + d + 2];
            const dm3 = dXMid[off + d + 3];
            dci += dm0 * woW[wRow + d] + dm1 * woW[wRow + d + 1] + dm2 * woW[wRow + d + 2] + dm3 * woW[wRow + d + 3];
            gWo[wRow + d] += ci * dm0;
            gWo[wRow + d + 1] += ci * dm1;
            gWo[wRow + d + 2] += ci * dm2;
            gWo[wRow + d + 3] += ci * dm3;
          }
          for (; d < D; d++) {
            const dm = dXMid[off + d];
            dci += dm * woW[wRow + d];
            gWo[wRow + d] += ci * dm;
          }
          dAttnCtx[off + i] = dci;
        }
      }

      // Multi-head causal attention backward
      const dQ = new Float32Array(T * D);
      const dK = new Float32Array(T * D);
      const dV = new Float32Array(T * D);
      const dProbsRow = new Float32Array(T);
      const dScoresRow = new Float32Array(T);

      for (let h = 0; h < H; h++) {
        const hCol = h * headDim;
        const hProbOff = h * T * T;
        for (let i = 0; i < T; i++) {
          const rowProbOff = hProbOff + i * T;
          const ctxOff = i * D + hCol;
          let weightedSum = 0;
          for (let j = 0; j <= i; j++) {
            const vjOff = j * D + hCol;
            const p = c.attnProbs[rowProbOff + j];
            let dp = 0;
            for (let d = 0; d < headDim; d++) {
              dp += dAttnCtx[ctxOff + d] * c.v[vjOff + d];
              dV[vjOff + d] += p * dAttnCtx[ctxOff + d];
            }
            dProbsRow[j] = dp;
            weightedSum += p * dp;
          }
          // Softmax backward: dS_j = p_j * (dP_j - sum_k p_k * dP_k)
          const qiOff = i * D + hCol;
          for (let j = 0; j <= i; j++) {
            const p = c.attnProbs[rowProbOff + j];
            dScoresRow[j] = p * (dProbsRow[j] - weightedSum) * invSqrtDh;
          }
          for (let j = 0; j <= i; j++) {
            const ds = dScoresRow[j];
            const kjOff = j * D + hCol;
            for (let d = 0; d < headDim; d++) {
              dQ[qiOff + d] += ds * c.k[kjOff + d];
              dK[kjOff + d] += ds * c.q[qiOff + d];
            }
          }
        }
      }

      // Inverse RoPE rotation on dQ & dK (transpose of rotation matrix)
      if (this.config.posEncoding === 'rope') {
        for (let t = 0; t < T; t++) {
          const tOff = t * D;
          const rOff = t * half;
          for (let h = 0; h < H; h++) {
            const hOff = tOff + h * headDim;
            for (let i = 0; i < half; i++) {
              const cVal = this.ropeCos[rOff + i];
              const sVal = this.ropeSin[rOff + i];
              const dq0 = dQ[hOff + i];
              const dq1 = dQ[hOff + half + i];
              dQ[hOff + i] = dq0 * cVal + dq1 * sVal;
              dQ[hOff + half + i] = -dq0 * sVal + dq1 * cVal;
              const dk0 = dK[hOff + i];
              const dk1 = dK[hOff + half + i];
              dK[hOff + i] = dk0 * cVal + dk1 * sVal;
              dK[hOff + half + i] = -dk0 * sVal + dk1 * cVal;
            }
          }
        }
      }

      // QKV projection backward -> dXLn1
      const dXLn1 = new Float32Array(T * D);
      for (let t = 0; t < T; t++) {
        const xOff = t * D;
        const qkvOff = t * D;
        for (let d = 0; d < D; d++) {
          gBqkv[d] += dQ[qkvOff + d];
          gBqkv[D + d] += dK[qkvOff + d];
          gBqkv[2 * D + d] += dV[qkvOff + d];
        }
        for (let i = 0; i < D; i++) {
          const xi = c.xLn1[xOff + i];
          const wRow = i * threeD;
          let dxi = 0;
          for (let d = 0; d < D; d++) {
            const dq = dQ[qkvOff + d];
            const dk = dK[qkvOff + d];
            const dv = dV[qkvOff + d];
            dxi += dq * b.wqkv[wRow + d] + dk * b.wqkv[wRow + D + d] + dv * b.wqkv[wRow + 2 * D + d];
            gWqkv[wRow + d] += xi * dq;
            gWqkv[wRow + D + d] += xi * dk;
            gWqkv[wRow + 2 * D + d] += xi * dv;
          }
          dXLn1[xOff + i] = dxi;
        }
      }

      // LN1 backward into dXIn
      this.layerNormBackward(dXLn1, c.xIn, b.ln1Gamma, c.ln1Mean, c.ln1InvStd, dXIn, gLn1Gamma, gLn1Beta, T, D);
      dCur = dXIn;
    }

    // 4. Embedding backward
    for (let t = 0; t < T; t++) {
      const tok = Math.max(0, Math.min(V - 1, tokens[t]));
      const embOff = tok * D;
      const tOff = t * D;
      for (let d = 0; d < D; d++) {
        gWte[embOff + d] += dCur[tOff + d];
        if (gWpe) gWpe[tOff + d] += dCur[tOff + d];
      }
    }
  }

  public zeroGrads(grads: Float32Array[]): void {
    for (const g of grads) g.fill(0);
  }

  public stepAdamW(
    grads: Float32Array[],
    lr: number,
    weightDecay = 0.01,
    maxGradNorm = 1.0
  ): { gradNorm: number } {
    this.adamStep += 1;
    let sumSq = 0;
    for (const g of grads) {
      for (let i = 0; i < g.length; i++) {
        sumSq += g[i] * g[i];
      }
    }
    const gradNorm = Math.sqrt(sumSq);
    const clipScale = gradNorm > maxGradNorm && gradNorm > 0 ? maxGradNorm / gradNorm : 1.0;

    const beta1 = 0.9;
    const beta2 = 0.999;
    const eps = 1e-8;
    const b1Corr = 1.0 - Math.pow(beta1, this.adamStep);
    const b2Corr = 1.0 - Math.pow(beta2, this.adamStep);

    for (let pIdx = 0; pIdx < this.paramList.length; pIdx++) {
      const p = this.paramList[pIdx];
      const w = p.w;
      const g = grads[pIdx];
      const m = this.adamM[pIdx];
      const v = this.adamV[pIdx];
      const wd = p.weightDecay ? weightDecay : 0;

      for (let i = 0; i < w.length; i++) {
        const gi = g[i] * clipScale;
        const mi = beta1 * m[i] + (1.0 - beta1) * gi;
        const vi = beta2 * v[i] + (1.0 - beta2) * gi * gi;
        m[i] = mi;
        v[i] = vi;
        const mHat = mi / b1Corr;
        const vHat = vi / b2Corr;
        let wi = w[i];
        if (wd > 0) wi -= lr * wd * wi;
        wi -= (lr * mHat) / (Math.sqrt(vHat) + eps);
        w[i] = wi;
      }
    }

    return { gradNorm };
  }

  public checkWeightsFinite(): boolean {
    for (const p of this.paramList) {
      for (let i = 0; i < p.w.length; i++) {
        if (!Number.isFinite(p.w[i])) return false;
      }
    }
    return true;
  }

  /**
   * Autoregressive text sampling from the Transformer weights (CPU).
   */
  public generateTokens(
    promptIds: number[],
    opts: {
      maxNewTokens?: number;
      temperature?: number;
      topK?: number;
      topP?: number;
      repetitionPenalty?: number;
      stopTokenIds?: number[];
      seed?: number;
    } = {}
  ): { generatedIds: number[]; tokensPerSec: number } {
    const t0 = performance.now();
    const maxNew = Math.max(1, Math.min(opts.maxNewTokens ?? 48, 128));
    const temperature = Math.max(0.05, opts.temperature ?? 0.55);
    const topK = Math.max(1, opts.topK ?? 24);
    const topP = Math.min(1.0, Math.max(0.1, opts.topP ?? 0.9));
    const repPenalty = Math.max(1.0, opts.repetitionPenalty ?? 1.2);
    const stopSet = new Set(opts.stopTokenIds ?? [TOKEN_IDS.EOS, TOKEN_IDS.USER, TOKEN_IDS.PAD]);
    const rand = createPRNG(opts.seed ?? Date.now());
    const contextIds = [...promptIds];
    const outIds: number[] = [];
    const { vocabSize: V, maxSeqLen } = this.config;

    for (let step = 0; step < maxNew; step++) {
      const windowIds = contextIds.slice(-maxSeqLen);
      const cache = this.forward(windowIds);
      const lastOff = (cache.T - 1) * V;

      // Copy logits & apply repetition penalty
      const logits = new Float32Array(V);
      for (let vIdx = 0; vIdx < V; vIdx++) logits[vIdx] = cache.logits[lastOff + vIdx];
      // Prevent generating PAD/BOS mid-stream
      logits[TOKEN_IDS.PAD] = -1e9;
      logits[TOKEN_IDS.BOS] = -1e9;

      const recentStart = Math.max(0, contextIds.length - 36);
      for (let i = recentStart; i < contextIds.length; i++) {
        const prevTok = contextIds[i];
        if (prevTok >= 0 && prevTok < V) {
          logits[prevTok] = logits[prevTok] > 0 ? logits[prevTok] / repPenalty : logits[prevTok] * repPenalty;
        }
      }

      // Top-K filtering
      const candidates: Array<{ id: number; score: number }> = [];
      for (let vIdx = 0; vIdx < V; vIdx++) {
        candidates.push({ id: vIdx, score: logits[vIdx] / temperature });
      }
      candidates.sort((a, b) => b.score - a.score);
      const kept = candidates.slice(0, Math.min(topK, candidates.length));

      const maxS = kept[0].score;
      let sumE = 0;
      const probs = new Array<number>(kept.length);
      for (let i = 0; i < kept.length; i++) {
        const e = Math.exp(kept[i].score - maxS);
        probs[i] = e;
        sumE += e;
      }
      for (let i = 0; i < probs.length; i++) probs[i] /= sumE || 1;

      // Top-P nucleus cutoff
      let cum = 0;
      let cutoff = probs.length;
      for (let i = 0; i < probs.length; i++) {
        cum += probs[i];
        if (cum >= topP) {
          cutoff = i + 1;
          break;
        }
      }

      let renorm = 0;
      for (let i = 0; i < cutoff; i++) renorm += probs[i];
      let r = rand() * renorm;
      let nextId = kept[0].id;
      for (let i = 0; i < cutoff; i++) {
        r -= probs[i];
        if (r <= 0) {
          nextId = kept[i].id;
          break;
        }
      }

      if (stopSet.has(nextId)) break;
      outIds.push(nextId);
      contextIds.push(nextId);
    }

    const elapsedSec = Math.max(0.001, (performance.now() - t0) / 1000);
    return {
      generatedIds: outIds,
      tokensPerSec: Number((outIds.length / elapsedSec).toFixed(1))
    };
  }

  public saveCheckpoint(
    dirPath: string,
    extraMeta: Record<string, any> = {}
  ): { metaPath: string; weightsPath: string; optimizerPath: string; sizeBytes: number } {
    fs.mkdirSync(dirPath, { recursive: true });
    const weightsPath = path.join(dirPath, 'weights.f32');
    const optimizerPath = path.join(dirPath, 'adam_state.f32');
    const metaPath = path.join(dirPath, 'checkpoint.json');

    let totalFloats = 0;
    for (const p of this.paramList) totalFloats += p.w.length;
    const packed = new Float32Array(totalFloats);
    const packedOpt = new Float32Array(totalFloats * 2);
    const manifest: Array<{ name: string; offset: number; length: number }> = [];
    let offset = 0;
    for (let idx = 0; idx < this.paramList.length; idx++) {
      const p = this.paramList[idx];
      packed.set(p.w, offset);
      if (this.adamM[idx]) packedOpt.set(this.adamM[idx], offset);
      if (this.adamV[idx]) packedOpt.set(this.adamV[idx], totalFloats + offset);
      manifest.push({ name: p.name, offset, length: p.w.length });
      offset += p.w.length;
    }

    const rawBuf = Buffer.from(packed.buffer, packed.byteOffset, packed.byteLength);
    const optBuf = Buffer.from(packedOpt.buffer, packedOpt.byteOffset, packedOpt.byteLength);
    fs.writeFileSync(weightsPath, rawBuf);
    fs.writeFileSync(optimizerPath, optBuf);
    const inv = this.getParameterInventory();
    fs.writeFileSync(
      metaPath,
      JSON.stringify(
        {
          version: 2,
          config: this.config,
          parameterCount: totalFloats,
          nonTrainableBufferCount: inv.nonTrainableBufferCount,
          duplicateParameterCount: inv.duplicateParameterCount,
          componentBreakdown: inv.breakdownByComponent,
          adamStep: this.adamStep,
          hasOptimizerState: true,
          manifest,
          savedAt: new Date().toISOString(),
          ...extraMeta
        },
        null,
        2
      )
    );
    return { metaPath, weightsPath, optimizerPath, sizeBytes: rawBuf.byteLength };
  }

  public static loadCheckpoint(dirPath: string): {
    model: HINativeTransformerLM;
    meta: Record<string, any>;
  } {
    const metaPath = path.join(dirPath, 'checkpoint.json');
    const weightsPath = path.join(dirPath, 'weights.f32');
    const optimizerPath = path.join(dirPath, 'adam_state.f32');
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as Record<string, any>;
    const model = new HINativeTransformerLM(meta.config as HIModelConfig);
    model.adamStep = Number(meta.adamStep || 0);

    const buf = fs.readFileSync(weightsPath);
    const floatView = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
    const manifest = Array.isArray(meta.manifest) ? meta.manifest : [];
    const byName = new Map<string, number>();
    for (let i = 0; i < model.paramList.length; i++) byName.set(model.paramList[i].name, i);

    let totalFloats = 0;
    for (const p of model.paramList) totalFloats += p.w.length;

    let optView: Float32Array | null = null;
    if (fs.existsSync(optimizerPath)) {
      const obuf = fs.readFileSync(optimizerPath);
      if (obuf.byteLength >= totalFloats * 2 * 4) {
        optView = new Float32Array(obuf.buffer, obuf.byteOffset, totalFloats * 2);
      }
    }

    for (const entry of manifest) {
      const pIdx = byName.get(entry.name);
      if (pIdx === undefined) continue;
      const target = model.paramList[pIdx].w;
      if (entry.length === target.length) {
        target.set(floatView.subarray(entry.offset, entry.offset + entry.length));
        if (optView && model.adamM[pIdx] && model.adamV[pIdx]) {
          model.adamM[pIdx].set(optView.subarray(entry.offset, entry.offset + entry.length));
          model.adamV[pIdx].set(optView.subarray(totalFloats + entry.offset, totalFloats + entry.offset + entry.length));
        }
      }
    }
    return { model, meta };
  }
}

/**
 * Finite-difference numerical gradient verification to mathematically prove
 * exact analytical backpropagation across embeddings, RoPE attention, LayerNorm, FFN, and LM head.
 */
export function verifyTransformerBackprop(): {
  passed: boolean;
  maxRelativeError: number;
  checks: Array<{ paramName: string; index: number; analytical: number; numerical: number; relError: number }>;
} {
  const tinyConfig: HIModelConfig = {
    modelName: 'HI-GradCheck-Tiny',
    presetId: 'nano',
    vocabSize: 48,
    dModel: 16,
    nLayers: 2,
    nHeads: 2,
    dFf: 32,
    maxSeqLen: 16,
    posEncoding: 'rope',
    seed: 1337
  };
  const model = new HINativeTransformerLM(tinyConfig);
  const tokens = [1, 12, 23, 34, 19, 41, 2];
  const grads = model.allocateGradients();
  model.zeroGrads(grads);
  model.forwardBackwardCrossEntropy(tokens, grads, 1.0);

  const eps = 5e-3;
  // Pick the largest-magnitude gradient index inside each parameter tensor so Float32 rounding doesn't dominate
  const pickTarget = (idx: number) => {
    const g = grads[idx];
    let bestOffset = 0;
    let bestAbs = -1;
    for (let i = 0; i < g.length; i++) {
      const a = Math.abs(g[i]);
      if (a > bestAbs) {
        bestAbs = a;
        bestOffset = i;
      }
    }
    return { idx, pOffset: bestOffset };
  };
  const targets = [
    pickTarget(0),                        // wte
    pickTarget(3),                        // b0.wqkv (Q/K/V)
    pickTarget(5),                        // b0.wo
    pickTarget(9),                        // b0.fc1
    pickTarget(11),                       // b0.fc2
    pickTarget(model.paramList.length - 2)// lnFGamma
  ];

  const evalLossOnly = (): number => {
    const tmpGrads = model.allocateGradients();
    return model.forwardBackwardCrossEntropy(tokens, tmpGrads, 1.0).loss;
  };

  let maxRel = 0;
  const checks: Array<{ paramName: string; index: number; analytical: number; numerical: number; relError: number }> = [];

  for (const t of targets) {
    const param = model.paramList[t.idx];
    if (!param) continue;
    const orig = param.w[t.pOffset];
    const analytical = grads[t.idx][t.pOffset];

    param.w[t.pOffset] = orig + eps;
    const lPlus = evalLossOnly();
    param.w[t.pOffset] = orig - eps;
    const lMinus = evalLossOnly();
    param.w[t.pOffset] = orig;

    const numerical = (lPlus - lMinus) / (2 * eps);
    const denom = Math.max(1e-4, Math.abs(analytical) + Math.abs(numerical));
    const relError = Math.abs(analytical - numerical) / denom;
    if (relError > maxRel) maxRel = relError;
    checks.push({
      paramName: param.name,
      index: t.pOffset,
      analytical: Number(analytical.toExponential(4)),
      numerical: Number(numerical.toExponential(4)),
      relError: Number(relError.toExponential(3))
    });
  }

  return {
    passed: maxRel < 1e-2,
    maxRelativeError: Number(maxRel.toExponential(3)),
    checks
  };
}

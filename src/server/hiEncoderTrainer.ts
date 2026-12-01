/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Stage 6 — Contrastive Bidirectional Semantic Encoder Trainer & Retrieval Evaluator
 *
 * Trains HINativeTransformerEncoder (full analytical backprop + InfoNCE contrastive loss)
 * exclusively on Stage 5 `train` + `val` encoder_triplets.json (NEVER locked_test),
 * evaluates held-out retrieval (Recall@1/5/10, MRR, nDCG@10, semantic margin) Before vs After,
 * and exports fast semantic embedding & passage reranking helpers for HI Neural Core & Vault.
 */

import fs from 'node:fs';
import path from 'node:path';
import { HINativeTokenizer, type SerializedTokenizer } from './hiNativeTransformer';
import {
  ENCODER_CKPT_DIR,
  HINativeTransformerEncoder,
  type EncoderTrainingReport
} from './hiTransformerAdvanced';
import { loadCleanDataset, type EncoderTripletExample } from './hiDatasetFactory';

export interface RetrievalBenchmarkMetrics {
  queriesEvaluated: number;
  candidatePoolSize: number;
  recallAt1Pct: number;
  recallAt5Pct: number;
  recallAt10Pct: number;
  mrr: number;
  ndcgAt10: number;
  meanPositiveCosine: number;
  meanNegativeCosine: number;
  semanticSeparationMargin: number;
}

export interface Stage6EncoderReport {
  executedAt: string;
  tokenizerVocabSize: number;
  trainTripletsCount: number;
  valTripletsCount: number;
  durationMs: number;
  trainingReport: EncoderTrainingReport;
  beforeValRetrieval: RetrievalBenchmarkMetrics;
  afterValRetrieval: RetrievalBenchmarkMetrics;
}

let cachedTok: HINativeTokenizer | null = null;
let cachedEncoder: HINativeTransformerEncoder | null = null;

export function loadActiveNativeTokenizer(): HINativeTokenizer {
  if (cachedTok) return cachedTok;
  const candidates = [
    path.resolve(process.cwd(), 'HI', 'MODEL', 'TOKENIZER', 'tokenizer.json'),
    path.resolve(process.cwd(), 'models', 'hi-llm', 'native-ts', 'tokenizer.json'),
    path.resolve(process.cwd(), 'HI', 'TRAINING', 'TOKENIZER', 'tokenizer.json')
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8')) as SerializedTokenizer;
      cachedTok = new HINativeTokenizer(data);
      return cachedTok;
    }
  }
  cachedTok = new HINativeTokenizer();
  return cachedTok;
}

export function getTrainedSemanticEncoder(): HINativeTransformerEncoder {
  if (cachedEncoder) return cachedEncoder;
  const tok = loadActiveNativeTokenizer();
  cachedEncoder = new HINativeTransformerEncoder(new Float32Array(0), tok.vocabSize, 128, 2, 4, true);
  return cachedEncoder;
}

export function reloadTrainedSemanticEncoder(): HINativeTransformerEncoder {
  cachedEncoder = null;
  return getTrainedSemanticEncoder();
}

export function encodeTextToVector(text: string, maxLen = 48): Float32Array {
  const tok = loadActiveNativeTokenizer();
  const enc = getTrainedSemanticEncoder();
  const ids = tok.encode((text || '').slice(0, 600)).slice(0, maxLen);
  return enc.encodeSequence(ids.length > 0 ? ids : [2], maxLen);
}

export function cosineSimilarityVecs(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const d = Math.sqrt(na) * Math.sqrt(nb);
  return d > 0 ? dot / d : 0;
}

export function evaluateEncoderRetrieval(
  encoder: HINativeTransformerEncoder,
  tok: HINativeTokenizer,
  triplets: EncoderTripletExample[]
): RetrievalBenchmarkMetrics {
  if (triplets.length === 0) {
    return {
      queriesEvaluated: 0,
      candidatePoolSize: 0,
      recallAt1Pct: 0,
      recallAt5Pct: 0,
      recallAt10Pct: 0,
      mrr: 0,
      ndcgAt10: 0,
      meanPositiveCosine: 0,
      meanNegativeCosine: 0,
      semanticSeparationMargin: 0
    };
  }

  // Deduplicate unique passages by chunkId inside this split pool
  const poolMap = new Map<string, { chunkId: string; vec: Float32Array }>();
  for (const t of triplets) {
    if (!poolMap.has(t.chunkId)) {
      const ids = tok.encode(t.positivePassage).slice(0, 48);
      poolMap.set(t.chunkId, { chunkId: t.chunkId, vec: encoder.encodeSequence(ids, 48) });
    }
  }
  const pool = Array.from(poolMap.values());

  let r1 = 0;
  let r5 = 0;
  let r10 = 0;
  let mrrSum = 0;
  let ndcgSum = 0;
  let posCosSum = 0;
  let negCosSum = 0;
  let negCount = 0;

  for (const qItem of triplets) {
    const qVec = encoder.encodeSequence(tok.encode(qItem.query).slice(0, 40), 40);
    const scored = pool.map((p) => {
      const sim = cosineSimilarityVecs(qVec, p.vec);
      if (p.chunkId === qItem.chunkId) {
        posCosSum += sim;
      } else {
        negCosSum += sim;
        negCount++;
      }
      return { chunkId: p.chunkId, sim };
    });
    scored.sort((a, b) => b.sim - a.sim);
    const rankIdx = scored.findIndex((s) => s.chunkId === qItem.chunkId);
    const rank = rankIdx >= 0 ? rankIdx + 1 : pool.length;
    if (rank === 1) r1++;
    if (rank <= 5) r5++;
    if (rank <= 10) {
      r10++;
      ndcgSum += 1 / Math.log2(rank + 1);
    }
    mrrSum += 1 / rank;
  }

  const n = triplets.length;
  const meanPos = posCosSum / n;
  const meanNeg = negCount > 0 ? negCosSum / negCount : 0;

  return {
    queriesEvaluated: n,
    candidatePoolSize: pool.length,
    recallAt1Pct: Number(((r1 / n) * 100).toFixed(2)),
    recallAt5Pct: Number(((r5 / n) * 100).toFixed(2)),
    recallAt10Pct: Number(((r10 / n) * 100).toFixed(2)),
    mrr: Number((mrrSum / n).toFixed(4)),
    ndcgAt10: Number((ndcgSum / n).toFixed(4)),
    meanPositiveCosine: Number(meanPos.toFixed(4)),
    meanNegativeCosine: Number(meanNeg.toFixed(4)),
    semanticSeparationMargin: Number((meanPos - meanNeg).toFixed(4))
  };
}

export function trainAndEvaluateSemanticEncoder(options?: {
  epochs?: number;
  maxTrainPairs?: number;
  lr?: number;
  batchSize?: number;
}): Stage6EncoderReport {
  const t0 = performance.now();
  const tok = loadActiveNativeTokenizer();
  const allTriplets = loadCleanDataset<EncoderTripletExample>('encoder_triplets.json');

  // Strictly EXCLUDE locked_test here!
  const trainRaw = allTriplets.filter((x) => x.split === 'train');
  const valRaw = allTriplets.filter((x) => x.split === 'val');

  // Cap per-epoch pairs evenly if specified so CPU training stays responsive
  const maxTrain = options?.maxTrainPairs ?? trainRaw.length;
  const trainSubset = trainRaw.slice(0, maxTrain);

  const encodeTriplets = (list: EncoderTripletExample[]) =>
    list.map((t) => ({
      queryTokens: tok.encode(t.query).slice(0, 40),
      posTokens: tok.encode(t.positivePassage).slice(0, 48),
      hardNegTokens: t.hardNegatives.slice(0, 3).map((hn) => tok.encode(hn).slice(0, 48))
    }));

  const trainEncoded = encodeTriplets(trainSubset);
  const valEncoded = encodeTriplets(valRaw);

  // Measure honest BEFORE baseline (fresh untrained encoder)
  const untrainedEncoder = new HINativeTransformerEncoder(new Float32Array(0), tok.vocabSize, 128, 2, 4, false);
  const beforeValRetrieval = evaluateEncoderRetrieval(untrainedEncoder, tok, valRaw);

  // Train fresh encoder instance with InfoNCE + analytical backprop + AdamW + Val early stopping
  const encoder = new HINativeTransformerEncoder(new Float32Array(0), tok.vocabSize, 128, 2, 4, false);
  const trainingReport = encoder.trainContrastive(trainEncoded, valEncoded, {
    epochs: options?.epochs ?? 8,
    lr: options?.lr ?? 0.0028,
    temperature: 0.14,
    batchSize: options?.batchSize ?? 12
  });

  const afterValRetrieval = evaluateEncoderRetrieval(encoder, tok, valRaw);
  cachedEncoder = encoder;

  const report: Stage6EncoderReport = {
    executedAt: new Date().toISOString(),
    tokenizerVocabSize: tok.vocabSize,
    trainTripletsCount: trainSubset.length,
    valTripletsCount: valRaw.length,
    durationMs: Math.round(performance.now() - t0),
    trainingReport,
    beforeValRetrieval,
    afterValRetrieval
  };

  fs.mkdirSync(ENCODER_CKPT_DIR, { recursive: true });
  fs.writeFileSync(path.join(ENCODER_CKPT_DIR, 'encoder_retrieval_eval.json'), JSON.stringify(report, null, 2), 'utf8');
  return report;
}

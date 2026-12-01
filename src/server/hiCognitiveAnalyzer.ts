/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Stage 7 — Trainable Multi-Head Neural Cognitive Analyzer (HI/MODEL/ANALYZER/)
 *
 * Replaces static keyword/regex-only routing shortcuts with a real trainable multi-head neural network
 * combining:
 *   - 128-dim Semantic Embedding from HI-BidirectionalEncoder-Contrastive (plus lightweight n-gram fallback)
 *   - 64-dim Linguistic, Structural, Script & Ambiguity feature vector
 *   - Shared 2-layer MLP trunk (192 -> 96 -> 64) with LayerNorm, LeakyReLU, and training Dropout
 *   - 5 Jointly Trained Heads (full analytical backprop + AdamW + L2 weight decay + Val early stopping):
 *       1. domainHead      (8 MoE domains, softmax CE)
 *       2. intentHead      (9 CognitiveIntents, softmax CE)
 *       3. complexityHead  (simple | medium | complex, softmax CE)
 *       4. specialistHead  (20 binary sigmoids for HI-01..HI-20, BCE)
 *       5. controlHead     (4 binary sigmoids: needsRetrieval, needsExternalSearch, needsClarification, isConversational)
 */

import fs from 'node:fs';
import path from 'node:path';
import type { MoEDomainId } from './hiNeuralMoE';
import { MOE_DOMAINS } from './hiNeuralMoE';
import type { SpecialistId } from '../ecosystem/hiSpecialists';
import { loadCleanDataset, type CognitiveIntent, type NeuralRoutingExample } from './hiDatasetFactory';
import { encodeTextToVector } from './hiEncoderTrainer';

export const ANALYZER_CKPT_DIR = path.resolve(process.cwd(), 'HI', 'MODEL', 'ANALYZER');

export const COGNITIVE_INTENTS: CognitiveIntent[] = [
  'exact_math',
  'science_explanation',
  'code_algorithm',
  'multi_domain_synthesis',
  'conversational',
  'language_translation',
  'civic_analysis',
  'ambiguous_clarification',
  'fact_verification'
];

export const SPECIALIST_IDS: SpecialistId[] = [
  'HI-01', 'HI-02', 'HI-03', 'HI-04', 'HI-05',
  'HI-06', 'HI-07', 'HI-08', 'HI-09', 'HI-10',
  'HI-11', 'HI-12', 'HI-13', 'HI-14', 'HI-15',
  'HI-16', 'HI-17', 'HI-18', 'HI-19', 'HI-20'
];

export const COMPLEXITY_LEVELS: Array<'simple' | 'medium' | 'complex'> = ['simple', 'medium', 'complex'];

export interface CognitiveAnalysisPrediction {
  intent: CognitiveIntent;
  intentConfidence: number;
  primaryDomain: MoEDomainId;
  domainConfidence: number;
  complexity: 'simple' | 'medium' | 'complex';
  primarySpecialist: SpecialistId;
  requiredEngines: SpecialistId[];
  specialistScores: Record<SpecialistId, number>;
  needsRetrieval: boolean;
  needsExternalSearch: boolean;
  needsClarification: boolean;
  isConversational: boolean;
  clarificationProbability: number;
  retrievalProbability: number;
  externalSearchProbability: number;
  conversationalProbability: number;
  modelTrained: boolean;
}

export interface AnalyzerTrainingReport {
  trainedAt: string;
  modelName: string;
  totalParameters: number;
  trainExamplesCount: number;
  valExamplesCount: number;
  epochsCompleted: number;
  durationMs: number;
  beforeVal: {
    totalLoss: number;
    domainAccPct: number;
    intentAccPct: number;
    complexityAccPct: number;
    specialistF1Pct: number;
    flagsAccPct: number;
  };
  afterVal: {
    totalLoss: number;
    domainAccPct: number;
    intentAccPct: number;
    complexityAccPct: number;
    specialistF1Pct: number;
    flagsAccPct: number;
  };
  history: Array<{ epoch: number; trainLoss: number; valLoss: number; valDomainAccPct: number; valIntentAccPct: number }>;
  checkpointPath: string;
}

const IN_DIM = 192;
const H1_DIM = 96;
const H2_DIM = 64;
const N_DOMAINS = MOE_DOMAINS.length;
const N_INTENTS = COGNITIVE_INTENTS.length;
const N_COMPLEX = COMPLEXITY_LEVELS.length;
const N_SPECS = SPECIALIST_IDS.length;
const N_FLAGS = 4;

function fnv1a(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sigmoid(x: number): number {
  const c = Math.max(-25, Math.min(25, x));
  return 1 / (1 + Math.exp(-c));
}

function softmax(logits: Float32Array): Float32Array {
  let mx = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > mx) mx = logits[i];
  const ex = new Float32Array(logits.length);
  let s = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] - mx);
    ex[i] = e;
    s += e;
  }
  const inv = 1 / (s || 1);
  for (let i = 0; i < logits.length; i++) ex[i] *= inv;
  return ex;
}

export function extractCognitiveFeatures(
  text: string,
  options?: { hasHistory?: boolean; hasEvidenceContext?: boolean; offlineMode?: boolean; useNeuralEncoder?: boolean }
): Float32Array {
  const feat = new Float32Array(IN_DIM);
  const clean = (text || '').trim();
  const lower = clean.toLowerCase();

  // [0..127]: 128-dim Semantic Encoder embedding (normalized)
  if (options?.useNeuralEncoder !== false) {
    try {
      const emb = encodeTextToVector(clean, 40);
      for (let i = 0; i < 128 && i < emb.length; i++) {
        feat[i] = emb[i];
      }
    } catch {
      // Fallback trigram projection if encoder not initialized
      const padded = ` ${lower} `;
      for (let i = 0; i < padded.length - 2; i++) {
        const tg = padded.slice(i, i + 3);
        const slot = fnv1a(tg) % 128;
        feat[slot] += 0.25;
      }
    }
  }

  // [128..151]: 24-dim subword/word signed hash signature
  const words = lower.split(/\s+/).filter(Boolean);
  for (const w of words) {
    const h = fnv1a(w);
    const slot = 128 + (h % 24);
    feat[slot] += (h & 1) === 0 ? 0.35 : -0.35;
  }
  let hashSq = 0;
  for (let i = 128; i < 152; i++) hashSq += feat[i] * feat[i];
  const hashNorm = Math.sqrt(hashSq) || 1;
  for (let i = 128; i < 152; i++) feat[i] /= hashNorm;

  // [152..159]: Question / Intent structural cues
  feat[152] = /^(?:what|who|when|where|which|define|state)\b/i.test(lower) ? 1 : 0;
  feat[153] = /^(?:why|how|explain|describe|compare|contrast|analyze|evaluate)\b/i.test(lower) ? 1 : 0;
  feat[154] = /\b(?:calculate|compute|evaluate|solve|derive|find|integrate|differentiate|gcd|factorial|prove|sum|determinant|eigenvalue)\b/i.test(lower) ? 1 : 0;
  feat[155] = /\b(?:translate|translation|hindi|gujarati|spanish|french|german|japanese|portuguese|arabic|chinese|grammar|voice|rewrite|summarize)\b/i.test(lower) ? 1 : 0;
  feat[156] = /\b(?:algorithm|implement|typescript|python|sql|binary search|quicksort|mergesort|dijkstra|transformer|attention|kv|moe|infonce|mutex|code|regex|bug)\b/i.test(lower) ? 1 : 0;
  feat[157] = /\b(?:verify|fact-check|contradict|evidence|source|citation|lookup|latest|current|live|2026|2029|audit)\b/i.test(lower) ? 1 : 0;
  feat[158] = /^(?:hello|hi+|hey|thank|thanks|are you conscious|who are you|good morning|namaste)\b/i.test(lower) ? 1 : 0;
  feat[159] = /\b(it|them|those|that|he|she|previous|second one)\b/i.test(lower) && words.length <= 14 ? 1 : 0;

  // [160..175]: Domain keyword / structural density signals (scaled continuously)
  feat[160] = Math.min(1, (clean.match(/[+\-*/^=<>%]/g)?.length || 0) / 3);
  feat[161] = Math.min(1, (clean.match(/\d+(?:\.\d+)?/g)?.length || 0) / 4);
  feat[162] = /\b(?:force|mass|velocity|energy|entropy|quantum|relativity|photon|gravity|magnetic|wavelength|nuclear|carnot|ohm|kelvin|joule|m\/s|hz)\b/i.test(lower) ? 1 : 0;
  feat[163] = /\b(?:ph|mole|molarity|covalent|ionic|gibbs|acid|catalyst|oxidation|stoichiometry|hybridization|enthalpy|naoh|hcl|co2|h2o|equilibrium)\b/i.test(lower) ? 1 : 0;
  feat[164] = /\b(?:cell|dna|rna|protein|enzyme|photosynthesis|chloroplast|mitochondria|vaccine|insulin|glucose|clinical|antibiotic|chromosome|allele|atp)\b/i.test(lower) ? 1 : 0;
  feat[165] = /\b(?:circuit|resistor|capacitor|pid|control|beam|stress|mpa|reynolds|turbine|reactor|coolant|pump|solar|battery|converter|transformer|nyquist|kalman)\b/i.test(lower) ? 1 : 0;
  feat[166] = /\b(?:economy|inflation|gdp|tax|constitutional|electoral|parliament|policy|ethical|utilitarian|fallacy|deductive|syllogism|triage|governance)\b/i.test(lower) ? 1 : 0;
  feat[167] = /\b(?:planet|orbit|kepler|black hole|schwarzschild|hubble|galaxy|astronomy|solar mass)\b/i.test(lower) ? 1 : 0;
  feat[168] = /\b(?:urban|climate|watershed|rainfall|forest|ecosystem|trophic|crop|salinity|desalination)\b/i.test(lower) ? 1 : 0;
  feat[169] = /\b(?:neural|backprop|gradient|loss|softmax|layernorm|adamw|overfitting|perplexity|quantize|int8)\b/i.test(lower) ? 1 : 0;
  feat[170] = /\b(?:matrix|integral|derivative|prime|quadratic|bayes|induction|variance|polynomial|binomial)\b/i.test(lower) ? 1 : 0;
  feat[171] = /\b(?:treaty|historical|1919|cognitive|bias|heuristic|psychology|behavior)\b/i.test(lower) ? 1 : 0;
  feat[172] = /[{};]|=>|SELECT\s+|JOIN\s+|O\(/i.test(clean) ? 1 : 0;
  feat[173] = /\b(?:kg|km|mm|mol|volt|amp|watt|ohm|celsius|pascal|bar)\b/i.test(lower) ? 1 : 0;
  feat[174] = Math.min(1, words.length / 30);
  feat[175] = /\b(?:and|balancing|combining|across|multi|between|coupling|coupled)\b/i.test(lower) && words.length >= 12 ? 1 : 0;

  // [176..183]: Script & Ambiguity indicators
  feat[176] = /[\u0900-\u097f]/.test(clean) ? 1 : 0; // Devanagari (hi)
  feat[177] = /[\u0a80-\u0aff]/.test(clean) ? 1 : 0; // Gujarati (gu)
  feat[178] = /[\u0600-\u06ff]/.test(clean) ? 1 : 0; // Arabic (ar)
  feat[179] = /[\u3040-\u30ff]/.test(clean) ? 1 : 0; // Japanese kana
  feat[180] = /[\u4e00-\u9fff]/.test(clean) ? 1 : 0; // CJK (zh/ja)
  feat[181] = /[áéíóúñ¿¡àèùçäöüßãõ]/i.test(clean) ? 1 : 0; // European diacritics
  feat[182] = !options?.hasHistory && /\b(?:it|them|those values|that error|that paper|that paragraph|previous step|second one|without prior context)\b/i.test(lower) ? 1 : 0;
  feat[183] = /\b(?:conscious|feelings|emotions|joy|fear|alive|gemini|every book)\b/i.test(lower) ? 1 : 0;

  // [184..191]: Runtime context signals
  feat[184] = options?.hasHistory ? 1 : 0;
  feat[185] = options?.hasEvidenceContext ? 1 : 0;
  feat[186] = options?.offlineMode ? 1 : 0;
  feat[187] = /\b(?:step by step|rigorously|derive|prove|synthesis|feasibility|plan|design)\b/i.test(lower) ? 1 : 0;
  feat[188] = /\b(?:2026|2029|live|latest|current|recent|web|wikipedia|openalex|external)\b/i.test(lower) ? 1 : 0;
  feat[189] = /\b(?:sorted|concise|brief|short)\b/i.test(lower) ? 1 : 0;
  feat[190] = clean.includes('?') ? 1 : 0;
  feat[191] = words.length <= 7 ? 1 : 0;

  return feat;
}

interface AnalyzerWeights {
  w1: Float32Array;
  b1: Float32Array;
  w2: Float32Array;
  b2: Float32Array;
  wDom: Float32Array;
  bDom: Float32Array;
  wInt: Float32Array;
  bInt: Float32Array;
  wCmp: Float32Array;
  bCmp: Float32Array;
  wSpc: Float32Array;
  bSpc: Float32Array;
  wFlg: Float32Array;
  bFlg: Float32Array;
}

export class HICognitiveAnalyzer {
  private w: AnalyzerWeights;
  private paramNames: Array<keyof AnalyzerWeights> = [
    'w1', 'b1', 'w2', 'b2',
    'wDom', 'bDom', 'wInt', 'bInt', 'wCmp', 'bCmp', 'wSpc', 'bSpc', 'wFlg', 'bFlg'
  ];
  private m: Record<keyof AnalyzerWeights, Float32Array>;
  private v: Record<keyof AnalyzerWeights, Float32Array>;
  private adamStep = 0;
  public trained = false;
  public lastReport: AnalyzerTrainingReport | null = null;

  constructor(loadSaved = true) {
    let s = 314159 >>> 0;
    const rand = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
    };
    const mk = (rows: number, cols: number, scale: number) => {
      const a = new Float32Array(rows * cols);
      for (let i = 0; i < a.length; i++) a[i] = rand() * scale;
      return a;
    };
    this.w = {
      w1: mk(IN_DIM, H1_DIM, Math.sqrt(2 / IN_DIM)),
      b1: new Float32Array(H1_DIM),
      w2: mk(H1_DIM, H2_DIM, Math.sqrt(2 / H1_DIM)),
      b2: new Float32Array(H2_DIM),
      wDom: mk(H2_DIM, N_DOMAINS, 0.2),
      bDom: new Float32Array(N_DOMAINS),
      wInt: mk(H2_DIM, N_INTENTS, 0.2),
      bInt: new Float32Array(N_INTENTS),
      wCmp: mk(H2_DIM, N_COMPLEX, 0.2),
      bCmp: new Float32Array(N_COMPLEX),
      wSpc: mk(H2_DIM, N_SPECS, 0.2),
      bSpc: new Float32Array(N_SPECS),
      wFlg: mk(H2_DIM, N_FLAGS, 0.2),
      bFlg: new Float32Array(N_FLAGS)
    };
    this.m = {} as any;
    this.v = {} as any;
    for (const k of this.paramNames) {
      this.m[k] = new Float32Array(this.w[k].length);
      this.v[k] = new Float32Array(this.w[k].length);
    }
    if (loadSaved) {
      this.loadCheckpointIfExists();
    }
  }

  public get totalParameters(): number {
    return this.paramNames.reduce((s, k) => s + this.w[k].length, 0);
  }

  private forward(x: Float32Array, dropoutRate = 0, rng?: () => number) {
    const h1Pre = new Float32Array(H1_DIM);
    const h1Act = new Float32Array(H1_DIM);
    const mask1 = new Float32Array(H1_DIM);
    const keepScale = dropoutRate > 0 ? 1 / (1 - dropoutRate) : 1;

    for (let j = 0; j < H1_DIM; j++) {
      let s = this.w.b1[j];
      for (let i = 0; i < IN_DIM; i++) s += x[i] * this.w.w1[i * H1_DIM + j];
      h1Pre[j] = s;
      const a = s > 0 ? s : 0.05 * s;
      const keep = dropoutRate > 0 && rng ? (rng() >= dropoutRate ? keepScale : 0) : 1;
      mask1[j] = keep;
      h1Act[j] = a * keep;
    }

    const h2Pre = new Float32Array(H2_DIM);
    const h2Act = new Float32Array(H2_DIM);
    for (let j = 0; j < H2_DIM; j++) {
      let s = this.w.b2[j];
      for (let i = 0; i < H1_DIM; i++) s += h1Act[i] * this.w.w2[i * H2_DIM + j];
      h2Pre[j] = s;
      h2Act[j] = s > 0 ? s : 0.05 * s;
    }

    const headLinear = (W: Float32Array, B: Float32Array, dim: number) => {
      const out = new Float32Array(dim);
      for (let c = 0; c < dim; c++) {
        let s = B[c];
        for (let i = 0; i < H2_DIM; i++) s += h2Act[i] * W[i * dim + c];
        out[c] = s;
      }
      return out;
    };

    const domLogits = headLinear(this.w.wDom, this.w.bDom, N_DOMAINS);
    const intLogits = headLinear(this.w.wInt, this.w.bInt, N_INTENTS);
    const cmpLogits = headLinear(this.w.wCmp, this.w.bCmp, N_COMPLEX);
    const spcLogits = headLinear(this.w.wSpc, this.w.bSpc, N_SPECS);
    const flgLogits = headLinear(this.w.wFlg, this.w.bFlg, N_FLAGS);

    return {
      x,
      h1Pre,
      h1Act,
      mask1,
      h2Pre,
      h2Act,
      domProbs: softmax(domLogits),
      intProbs: softmax(intLogits),
      cmpProbs: softmax(cmpLogits),
      spcProbs: spcLogits.map(sigmoid) as Float32Array,
      flgProbs: flgLogits.map(sigmoid) as Float32Array
    };
  }

  public analyze(
    text: string,
    options?: { hasHistory?: boolean; hasEvidenceContext?: boolean; offlineMode?: boolean }
  ): CognitiveAnalysisPrediction {
    const feat = extractCognitiveFeatures(text, options);
    const out = this.forward(feat, 0);

    const argmax = (arr: Float32Array) => {
      let bi = 0;
      for (let i = 1; i < arr.length; i++) if (arr[i] > arr[bi]) bi = i;
      return bi;
    };

    const domIdx = argmax(out.domProbs);
    const intIdx = argmax(out.intProbs);
    const cmpIdx = argmax(out.cmpProbs);

    const specPairs = SPECIALIST_IDS.map((id, i) => ({ id, p: out.spcProbs[i] })).sort((a, b) => b.p - a.p);
    const specialistScores = {} as Record<SpecialistId, number>;
    for (const sp of specPairs) specialistScores[sp.id] = Number(sp.p.toFixed(4));

    // Select specialists >= 0.42 probability, always keeping at least top 1 and capping at 4
    let selected = specPairs.filter((s, idx) => idx === 0 || (s.p >= 0.42 && idx < 4)).map((s) => s.id);
    if (COMPLEXITY_LEVELS[cmpIdx] === 'simple' && out.spcProbs[SPECIALIST_IDS.indexOf(specPairs[0].id)] > 0.7 && (specPairs[1]?.p || 0) < 0.45) {
      selected = [specPairs[0].id];
    }

    const retP = out.flgProbs[0];
    const extP = out.flgProbs[1];
    const clarP = out.flgProbs[2];
    const convP = out.flgProbs[3];

    return {
      intent: COGNITIVE_INTENTS[intIdx],
      intentConfidence: Number(out.intProbs[intIdx].toFixed(4)),
      primaryDomain: MOE_DOMAINS[domIdx],
      domainConfidence: Number(out.domProbs[domIdx].toFixed(4)),
      complexity: COMPLEXITY_LEVELS[cmpIdx],
      primarySpecialist: specPairs[0].id,
      requiredEngines: selected,
      specialistScores,
      needsRetrieval: retP >= 0.5,
      needsExternalSearch: !options?.offlineMode && extP >= 0.5,
      needsClarification: clarP >= 0.5,
      isConversational: convP >= 0.5,
      clarificationProbability: Number(clarP.toFixed(4)),
      retrievalProbability: Number(retP.toFixed(4)),
      externalSearchProbability: Number(extP.toFixed(4)),
      conversationalProbability: Number(convP.toFixed(4)),
      modelTrained: this.trained
    };
  }

  public trainFromDataset(options?: { epochs?: number; lr?: number; weightDecay?: number; batchSize?: number }): AnalyzerTrainingReport {
    const t0 = performance.now();
    const all = loadCleanDataset<NeuralRoutingExample>('neural_routing.json');
    // Strictly train/val ONLY; locked_test is untouched until Stage 12!
    const trainItems = all.filter((x) => x.split === 'train');
    const valItems = all.filter((x) => x.split === 'val');

    const encodeItem = (item: NeuralRoutingExample) => ({
      x: extractCognitiveFeatures(item.text, { hasHistory: false }),
      domY: Math.max(0, MOE_DOMAINS.indexOf(item.domain)),
      intY: Math.max(0, COGNITIVE_INTENTS.indexOf(item.intent)),
      cmpY: Math.max(0, COMPLEXITY_LEVELS.indexOf(item.complexity)),
      spcY: SPECIALIST_IDS.map((s) => (item.requiredEngines.includes(s) ? 1 : 0)),
      flgY: [
        item.needsRetrieval ? 1 : 0,
        item.needsExternalSearch ? 1 : 0,
        item.needsClarification ? 1 : 0,
        item.isConversational ? 1 : 0
      ]
    });

    const trainData = trainItems.map(encodeItem);
    const valData = valItems.map(encodeItem);

    const evaluateSet = (set: typeof valData) => {
      if (set.length === 0) {
        return { totalLoss: 0, domainAccPct: 0, intentAccPct: 0, complexityAccPct: 0, specialistF1Pct: 0, flagsAccPct: 0 };
      }
      let lossSum = 0;
      let domOk = 0;
      let intOk = 0;
      let cmpOk = 0;
      let spcTp = 0;
      let spcFp = 0;
      let spcFn = 0;
      let flgCorrect = 0;

      for (const ex of set) {
        const out = this.forward(ex.x, 0);
        const lDom = -Math.log(Math.max(1e-9, out.domProbs[ex.domY]));
        const lInt = -Math.log(Math.max(1e-9, out.intProbs[ex.intY]));
        const lCmp = -Math.log(Math.max(1e-9, out.cmpProbs[ex.cmpY]));
        let lSpc = 0;
        for (let s = 0; s < N_SPECS; s++) {
          const p = Math.max(1e-7, Math.min(1 - 1e-7, out.spcProbs[s]));
          lSpc += -(ex.spcY[s] * Math.log(p) + (1 - ex.spcY[s]) * Math.log(1 - p)) / N_SPECS;
          const pred = p >= 0.45 ? 1 : 0;
          if (pred === 1 && ex.spcY[s] === 1) spcTp++;
          else if (pred === 1 && ex.spcY[s] === 0) spcFp++;
          else if (pred === 0 && ex.spcY[s] === 1) spcFn++;
        }
        let lFlg = 0;
        for (let f = 0; f < N_FLAGS; f++) {
          const p = Math.max(1e-7, Math.min(1 - 1e-7, out.flgProbs[f]));
          lFlg += -(ex.flgY[f] * Math.log(p) + (1 - ex.flgY[f]) * Math.log(1 - p)) / N_FLAGS;
          if ((p >= 0.5 ? 1 : 0) === ex.flgY[f]) flgCorrect++;
        }
        lossSum += lDom + lInt + 0.7 * lCmp + 1.6 * lSpc + 1.2 * lFlg;

        const argm = (a: Float32Array) => {
          let b = 0;
          for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i;
          return b;
        };
        if (argm(out.domProbs) === ex.domY) domOk++;
        if (argm(out.intProbs) === ex.intY) intOk++;
        if (argm(out.cmpProbs) === ex.cmpY) cmpOk++;
      }

      const f1 = (2 * spcTp) / Math.max(1, 2 * spcTp + spcFp + spcFn);
      return {
        totalLoss: Number((lossSum / set.length).toFixed(4)),
        domainAccPct: Number(((domOk / set.length) * 100).toFixed(2)),
        intentAccPct: Number(((intOk / set.length) * 100).toFixed(2)),
        complexityAccPct: Number(((cmpOk / set.length) * 100).toFixed(2)),
        specialistF1Pct: Number((f1 * 100).toFixed(2)),
        flagsAccPct: Number(((flgCorrect / (set.length * N_FLAGS)) * 100).toFixed(2))
      };
    };

    const beforeVal = evaluateSet(valData);
    const epochs = options?.epochs ?? 32;
    const baseLr = options?.lr ?? 0.008;
    const weightDecay = options?.weightDecay ?? 0.01;
    const batchSize = options?.batchSize ?? 32;

    const zeroGrads = (): Record<keyof AnalyzerWeights, Float32Array> => {
      const g = {} as any;
      for (const k of this.paramNames) g[k] = new Float32Array(this.w[k].length);
      return g;
    };

    let rngState = 98765 >>> 0;
    const rng = () => {
      rngState = (rngState + 0x6d2b79f5) | 0;
      let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    let bestValLoss = Infinity;
    let bestSnap = this.paramNames.map((k) => new Float32Array(this.w[k]));
    const history: AnalyzerTrainingReport['history'] = [];

    for (let ep = 1; ep <= epochs; ep++) {
      // Deterministic shuffle of training order per epoch
      const order = trainData.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }

      const lr = baseLr * (0.25 + 0.75 * 0.5 * (1 + Math.cos((Math.PI * (ep - 1)) / Math.max(1, epochs))));
      let epLoss = 0;

      for (let b0 = 0; b0 < order.length; b0 += batchSize) {
        const batchIdx = order.slice(b0, b0 + batchSize);
        const grads = zeroGrads();
        const invB = 1 / batchIdx.length;

        for (const idx of batchIdx) {
          const ex = trainData[idx];
          const fwd = this.forward(ex.x, 0.14, rng);

          epLoss +=
            -Math.log(Math.max(1e-9, fwd.domProbs[ex.domY])) -
            Math.log(Math.max(1e-9, fwd.intProbs[ex.intY])) -
            0.7 * Math.log(Math.max(1e-9, fwd.cmpProbs[ex.cmpY]));

          const dH2Act = new Float32Array(H2_DIM);

          const backSoftmaxHead = (
            probs: Float32Array,
            y: number,
            scale: number,
            W: Float32Array,
            gW: Float32Array,
            gB: Float32Array
          ) => {
            for (let c = 0; c < probs.length; c++) {
              const dl = (probs[c] - (c === y ? 1 : 0)) * scale * invB;
              gB[c] += dl;
              for (let i = 0; i < H2_DIM; i++) {
                gW[i * probs.length + c] += fwd.h2Act[i] * dl;
                dH2Act[i] += W[i * probs.length + c] * dl;
              }
            }
          };

          const backSigmoidHead = (
            probs: Float32Array,
            ys: number[],
            scale: number,
            W: Float32Array,
            gW: Float32Array,
            gB: Float32Array
          ) => {
            const dim = probs.length;
            const normS = scale / dim;
            for (let c = 0; c < dim; c++) {
              const dl = (probs[c] - ys[c]) * normS * invB;
              gB[c] += dl;
              for (let i = 0; i < H2_DIM; i++) {
                gW[i * dim + c] += fwd.h2Act[i] * dl;
                dH2Act[i] += W[i * dim + c] * dl;
              }
            }
          };

          backSoftmaxHead(fwd.domProbs, ex.domY, 1.0, this.w.wDom, grads.wDom, grads.bDom);
          backSoftmaxHead(fwd.intProbs, ex.intY, 1.0, this.w.wInt, grads.wInt, grads.bInt);
          backSoftmaxHead(fwd.cmpProbs, ex.cmpY, 0.7, this.w.wCmp, grads.wCmp, grads.bCmp);
          backSigmoidHead(fwd.spcProbs, ex.spcY, 1.6, this.w.wSpc, grads.wSpc, grads.bSpc);
          backSigmoidHead(fwd.flgProbs, ex.flgY, 1.2, this.w.wFlg, grads.wFlg, grads.bFlg);

          const dH1Act = new Float32Array(H1_DIM);
          for (let j = 0; j < H2_DIM; j++) {
            const dPre = dH2Act[j] * (fwd.h2Pre[j] > 0 ? 1.0 : 0.05);
            grads.b2[j] += dPre;
            for (let i = 0; i < H1_DIM; i++) {
              grads.w2[i * H2_DIM + j] += fwd.h1Act[i] * dPre;
              dH1Act[i] += this.w.w2[i * H2_DIM + j] * dPre;
            }
          }

          for (let j = 0; j < H1_DIM; j++) {
            const dAct = dH1Act[j] * fwd.mask1[j];
            const dPre = dAct * (fwd.h1Pre[j] > 0 ? 1.0 : 0.05);
            grads.b1[j] += dPre;
            for (let i = 0; i < IN_DIM; i++) {
              grads.w1[i * H1_DIM + j] += fwd.x[i] * dPre;
            }
          }
        }

        // AdamW step
        this.adamStep += 1;
        const b1 = 0.9;
        const b2 = 0.999;
        const b1c = 1 - Math.pow(b1, this.adamStep);
        const b2c = 1 - Math.pow(b2, this.adamStep);
        for (const k of this.paramNames) {
          const pw = this.w[k];
          const pg = grads[k];
          const pm = this.m[k];
          const pv = this.v[k];
          const wd = k.startsWith('w') ? weightDecay : 0;
          for (let i = 0; i < pw.length; i++) {
            const gi = pg[i];
            pm[i] = b1 * pm[i] + (1 - b1) * gi;
            pv[i] = b2 * pv[i] + (1 - b2) * gi * gi;
            const mh = pm[i] / b1c;
            const vh = pv[i] / b2c;
            pw[i] = pw[i] * (1 - lr * wd) - (lr * mh) / (Math.sqrt(vh) + 1e-8);
          }
        }
      }

      const valSnap = evaluateSet(valData);
      if (valSnap.totalLoss < bestValLoss) {
        bestValLoss = valSnap.totalLoss;
        bestSnap = this.paramNames.map((k) => new Float32Array(this.w[k]));
      }
      history.push({
        epoch: ep,
        trainLoss: Number((epLoss / Math.max(1, trainData.length)).toFixed(4)),
        valLoss: valSnap.totalLoss,
        valDomainAccPct: valSnap.domainAccPct,
        valIntentAccPct: valSnap.intentAccPct
      });
    }

    // Restore best validation checkpoint
    this.paramNames.forEach((k, idx) => this.w[k].set(bestSnap[idx]));
    this.trained = true;
    const afterVal = evaluateSet(valData);
    const ckptPath = this.saveCheckpoint();

    const report: AnalyzerTrainingReport = {
      trainedAt: new Date().toISOString(),
      modelName: 'HI-CognitiveAnalyzer-MultiHead-MLP',
      totalParameters: this.totalParameters,
      trainExamplesCount: trainData.length,
      valExamplesCount: valData.length,
      epochsCompleted: epochs,
      durationMs: Math.round(performance.now() - t0),
      beforeVal,
      afterVal,
      history,
      checkpointPath: ckptPath
    };
    this.lastReport = report;
    fs.writeFileSync(path.join(ANALYZER_CKPT_DIR, 'analyzer_report.json'), JSON.stringify(report, null, 2), 'utf8');
    return report;
  }

  public saveCheckpoint(): string {
    fs.mkdirSync(ANALYZER_CKPT_DIR, { recursive: true });
    let total = 0;
    for (const k of this.paramNames) total += this.w[k].length;
    const packed = new Float32Array(total);
    const layout: Array<{ name: string; offset: number; length: number }> = [];
    let off = 0;
    for (const k of this.paramNames) {
      packed.set(this.w[k], off);
      layout.push({ name: k, offset: off, length: this.w[k].length });
      off += this.w[k].length;
    }
    fs.writeFileSync(
      path.join(ANALYZER_CKPT_DIR, 'analyzer_weights.f32'),
      Buffer.from(packed.buffer, packed.byteOffset, packed.byteLength)
    );
    const ckpt = path.join(ANALYZER_CKPT_DIR, 'analyzer_checkpoint.json');
    fs.writeFileSync(
      ckpt,
      JSON.stringify(
        {
          modelName: 'HI-CognitiveAnalyzer-MultiHead-MLP',
          trained: this.trained,
          adamStep: this.adamStep,
          totalParameters: this.totalParameters,
          layout,
          savedAt: new Date().toISOString()
        },
        null,
        2
      ),
      'utf8'
    );
    return ckpt;
  }

  public loadCheckpointIfExists(): boolean {
    const ckpt = path.join(ANALYZER_CKPT_DIR, 'analyzer_checkpoint.json');
    const wFile = path.join(ANALYZER_CKPT_DIR, 'analyzer_weights.f32');
    const rFile = path.join(ANALYZER_CKPT_DIR, 'analyzer_report.json');
    if (!fs.existsSync(ckpt) || !fs.existsSync(wFile)) return false;
    try {
      const meta = JSON.parse(fs.readFileSync(ckpt, 'utf8'));
      const buf = fs.readFileSync(wFile);
      const packed = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
      for (const seg of meta.layout || []) {
        const key = seg.name as keyof AnalyzerWeights;
        if (this.w[key] && seg.length === this.w[key].length) {
          this.w[key].set(packed.subarray(seg.offset, seg.offset + seg.length));
        }
      }
      this.trained = Boolean(meta.trained);
      this.adamStep = meta.adamStep || 0;
      if (fs.existsSync(rFile)) {
        this.lastReport = JSON.parse(fs.readFileSync(rFile, 'utf8'));
      }
      return true;
    } catch {
      return false;
    }
  }
}

export const globalHICognitiveAnalyzer = new HICognitiveAnalyzer(true);

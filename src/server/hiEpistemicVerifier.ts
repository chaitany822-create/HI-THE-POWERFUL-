/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Stage 9 — Trainable Epistemic & Contradiction Intelligence Verifier (HI/MODEL/EPISTEMIC/)
 *
 * Replaces static topic-branch lookups and canned "verified" fallbacks with:
 *   1. Deterministic Numeric, Scientific Unit & Polarity Consistency Auditor.
 *   2. Trainable Neural NLI Classifier (144 -> 64 -> 3: entailed | contradicted | unsupported)
 *      trained via analytical backprop + AdamW + Val early stopping on Stage 5 `hallucination_nli.json`.
 *   3. Mandatory 6-Label Epistemic Tagger:
 *        - VERIFIED FACT
 *        - COMPUTATIONAL RESULT
 *        - WORKING ASSUMPTION
 *        - TESTABLE HYPOTHESIS
 *        - UNCERTAIN INFORMATION
 *        - INSUFFICIENT EVIDENCE
 */

import fs from 'node:fs';
import path from 'node:path';
import { HI_MODEL_ROOT } from './hiTrainingCorpusPipeline';
import { loadCleanDataset, type HallucinationNLIExample, type NLILabel } from './hiDatasetFactory';

export const EPISTEMIC_CKPT_DIR = path.join(HI_MODEL_ROOT, 'EPISTEMIC');

export type EpistemicCertaintyLabel =
  | 'VERIFIED FACT'
  | 'COMPUTATIONAL RESULT'
  | 'WORKING ASSUMPTION'
  | 'TESTABLE HYPOTHESIS'
  | 'UNCERTAIN INFORMATION'
  | 'INSUFFICIENT EVIDENCE';

export const NLI_LABELS: NLILabel[] = ['entailed', 'contradicted', 'unsupported'];

export interface NumericUnitAudit {
  claimNumbers: number[];
  evidenceNumbers: number[];
  matchedNumbersCount: number;
  conflictingNumbersCount: number;
  ungroundedNumbersCount: number;
  unitConflictDetected: boolean;
  polarityMismatchDetected: boolean;
  details: string[];
}

export interface EpistemicNLIPrediction {
  label: NLILabel;
  probabilities: Record<NLILabel, number>;
  confidence: number;
  epistemicTag: EpistemicCertaintyLabel;
  numericUnitAudit: NumericUnitAudit;
  modelTrained: boolean;
}

export interface EpistemicTrainingReport {
  trainedAt: string;
  modelName: string;
  totalParameters: number;
  trainExamplesCount: number;
  valExamplesCount: number;
  epochsCompleted: number;
  durationMs: number;
  beforeVal: { loss: number; accuracyPct: number };
  afterVal: { loss: number; accuracyPct: number; perClassAccuracyPct: Record<NLILabel, number> };
  history: Array<{ epoch: number; trainLoss: number; valLoss: number; valAccPct: number }>;
  checkpointPath: string;
}

const IN_DIM = 144;
const HID_DIM = 64;
const OUT_DIM = 3;

const NEGATION_RX = /\b(?:not|never|no|cannot|can't|without|impossible|fails?|eliminates?|blocks?|prevents?|unrelated)\b/gi;
const UNIT_GROUPS: Record<string, string[]> = {
  speed: ['m/s', 'km/h', 'mph', 'km/s'],
  accel: ['m/s^2', 'm/s2'],
  mass: ['kg', 'g/mol', 'grams', 'mg', 'micrograms'],
  temp: ['celsius', 'kelvin', 'fahrenheit'],
  elec: ['volt', 'volts', 'ohm', 'ohms', 'amp', 'amps', 'watt', 'watts'],
  energy: ['joule', 'joules', 'kwh', 'mwh', 'ev'],
  conc: ['mol/l', 'molar', 'ppm', 'mg/l', 'ph']
};

function fnv1a(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function extractNumbers(text: string): number[] {
  const cleaned = text.replace(/(\d),(\d{3})\b/g, '$1$2');
  const matches = cleaned.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) || [];
  const nums: number[] = [];
  for (const m of matches) {
    const v = Number(m);
    if (Number.isFinite(v)) nums.push(v);
  }
  return nums;
}

function extractUnitTokens(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const group of Object.values(UNIT_GROUPS)) {
    for (const u of group) {
      const escaped = u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?:^|[^a-z])${escaped}(?:$|[^a-z])`, 'i').test(lower)) {
        found.push(u);
      }
    }
  }
  return found;
}

export function auditNumericAndUnitConsistency(claim: string, evidence: string): NumericUnitAudit {
  const claimNumbers = extractNumbers(claim);
  const evidenceNumbers = extractNumbers(evidence);
  const details: string[] = [];

  let matched = 0;
  let conflicting = 0;
  let ungrounded = 0;

  for (const cn of claimNumbers) {
    if (evidenceNumbers.length === 0) {
      ungrounded++;
      continue;
    }
    const exactHit = evidenceNumbers.some((en) => Math.abs(en - cn) <= Math.max(1e-4, Math.abs(en) * 0.015));
    if (exactHit) {
      matched++;
    } else {
      // Check if evidence has a nearby magnitude order or same-role number (potential numeric contradiction)
      const nearScale = evidenceNumbers.some(
        (en) => Math.abs(en) > 0 && (Math.abs(cn / en) === 10 || Math.abs(en / cn) === 10 || Math.abs(cn - en) / Math.max(1, Math.abs(en)) < 2.5)
      );
      if (nearScale || evidenceNumbers.length > 0) {
        conflicting++;
        details.push(`Claim number ${cn} differs from evidence values [${evidenceNumbers.slice(0, 4).join(', ')}]`);
      } else {
        ungrounded++;
      }
    }
  }

  const claimUnits = extractUnitTokens(claim);
  const evUnits = extractUnitTokens(evidence);
  let unitConflictDetected = false;
  for (const cu of claimUnits) {
    for (const [grpName, grp] of Object.entries(UNIT_GROUPS)) {
      if (grp.includes(cu)) {
        const evInGrp = evUnits.filter((eu) => grp.includes(eu));
        if (evInGrp.length > 0 && !evInGrp.includes(cu)) {
          unitConflictDetected = true;
          details.push(`Unit mismatch in ${grpName}: claim uses '${cu}' vs evidence '${evInGrp.join(',')}'`);
        }
      }
    }
  }
  // Also catch cross-dimension substitution (e.g. m/s velocity vs m/s^2 acceleration)
  if ((claimUnits.includes('m/s') && evUnits.includes('m/s^2')) || (claimUnits.includes('volt') && evUnits.includes('ohm'))) {
    unitConflictDetected = true;
    details.push(`Dimensional mismatch between claim units [${claimUnits.join(',')}] and evidence [${evUnits.join(',')}]`);
  }

  const cNeg = (claim.match(NEGATION_RX) || []).length;
  const eNeg = (evidence.match(NEGATION_RX) || []).length;
  const antonymPairs: Array<[RegExp, RegExp]> = [
    [/\bincreas(?:e|es|ing)\b/i, /\bdecreas(?:e|es|ing)\b/i],
    [/\blower(?:s|ed|ing)?\b/i, /\brais(?:e|es|ing)\b/i],
    [/\bshortages?\b/i, /\bsurplus(?:es)?\b/i],
    [/\bacid(?:ic)?\b/i, /\bneutral|alkaline|basic\b/i],
    [/\bcloser\b/i, /\bfarther|longer\b/i]
  ];
  let antonymHit = false;
  for (const [rxA, rxB] of antonymPairs) {
    if ((rxA.test(claim) && rxB.test(evidence)) || (rxB.test(claim) && rxA.test(evidence))) {
      antonymHit = true;
      break;
    }
  }
  const polarityMismatchDetected = cNeg % 2 !== eNeg % 2 || antonymHit;
  if (polarityMismatchDetected) {
    details.push('Polarity / negation opposition detected between claim and evidence.');
  }

  return {
    claimNumbers,
    evidenceNumbers,
    matchedNumbersCount: matched,
    conflictingNumbersCount: conflicting,
    ungroundedNumbersCount: ungrounded,
    unitConflictDetected,
    polarityMismatchDetected,
    details
  };
}

function tokenizeContent(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s^/-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

export function extractNLIFeatures(claim: string, evidence: string): Float32Array {
  const x = new Float32Array(IN_DIM);
  const cToks = tokenizeContent(claim);
  const eToks = tokenizeContent(evidence);
  const cSet = new Set(cToks);
  const eSet = new Set(eToks);

  // [0..39] Claim hashed BOW (40), [40..79] Evidence hashed BOW (40)
  for (const t of cToks) {
    const h = fnv1a(t);
    x[h % 40] += (h & 1) === 0 ? 1 : -1;
  }
  for (const t of eToks) {
    const h = fnv1a(t);
    x[40 + (h % 40)] += (h & 1) === 0 ? 1 : -1;
  }
  const normSlice = (s: number, len: number) => {
    let sq = 0;
    for (let i = 0; i < len; i++) sq += x[s + i] * x[s + i];
    const d = Math.sqrt(sq) || 1;
    for (let i = 0; i < len; i++) x[s + i] /= d;
  };
  normSlice(0, 40);
  normSlice(40, 40);

  // [80..119] Elementwise semantic alignment: claim * evidence (40)
  for (let i = 0; i < 40; i++) {
    x[80 + i] = x[i] * x[40 + i];
  }

  // [120..143] Lexical overlap, numeric/unit consistency, negation & fabrication signals (24)
  let shared = 0;
  for (const t of cSet) if (eSet.has(t)) shared++;
  const union = cSet.size + eSet.size - shared;
  const jaccard = union > 0 ? shared / union : 0;
  const claimCov = cSet.size > 0 ? shared / cSet.size : 0;
  const evCov = eSet.size > 0 ? shared / eSet.size : 0;
  const novelClaimFrac = 1 - claimCov;

  // Bigram overlap
  const cBi = new Set<string>();
  const eBi = new Set<string>();
  for (let i = 0; i < cToks.length - 1; i++) cBi.add(`${cToks[i]}_${cToks[i + 1]}`);
  for (let i = 0; i < eToks.length - 1; i++) eBi.add(`${eToks[i]}_${eToks[i + 1]}`);
  let biShared = 0;
  for (const b of cBi) if (eBi.has(b)) biShared++;
  const biCov = cBi.size > 0 ? biShared / cBi.size : 0;

  const audit = auditNumericAndUnitConsistency(claim, evidence);

  x[120] = jaccard;
  x[121] = claimCov;
  x[122] = evCov;
  x[123] = novelClaimFrac;
  x[124] = biCov;
  x[125] = eToks.length === 0 ? 1 : 0;
  x[126] = Math.min(1, audit.matchedNumbersCount / 3);
  x[127] = Math.min(1, audit.conflictingNumbersCount / 2);
  x[128] = Math.min(1, audit.ungroundedNumbersCount / 2);
  x[129] = audit.unitConflictDetected ? 1 : 0;
  x[130] = audit.polarityMismatchDetected ? 1 : 0;
  x[131] = audit.claimNumbers.length > 0 && audit.evidenceNumbers.length === 0 ? 1 : 0;
  x[132] = /\b(?:19\d\d|20[0-3]\d)\b/.test(claim) && !/\b(?:19\d\d|20[0-3]\d)\b/.test(evidence) ? 1 : 0;
  x[133] = /\b(?:report|summit|charter|study|experiment|article|section|within \d+ hours)\b/i.test(claim) && claimCov < 0.35 ? 1 : 0;
  x[134] = /\b(?:consistent with|according to)\b/i.test(claim) ? 1 : 0;
  x[135] = Math.min(1, cToks.length / 30);
  x[136] = Math.min(1, eToks.length / 30);
  x[137] = cToks.length > 0 && eToks.length > 0 ? Math.min(2, cToks.length / eToks.length) : 0;
  x[138] = (claim.match(/\d+%/) ? 1 : 0) && !(evidence.match(/\d+%/) ? 1 : 0) ? 1 : 0;
  x[139] = audit.matchedNumbersCount > 0 && audit.conflictingNumbersCount === 0 && !audit.unitConflictDetected ? 1 : 0;
  x[140] = audit.conflictingNumbersCount > 0 || audit.unitConflictDetected ? 1 : 0;
  x[141] = !audit.polarityMismatchDetected && claimCov >= 0.45 ? 1 : 0;
  x[142] = novelClaimFrac > 0.68 && audit.conflictingNumbersCount === 0 && !audit.polarityMismatchDetected ? 1 : 0;
  x[143] = 1; // bias-stabilizer cue

  return x;
}

function softmaxVec(logits: Float32Array): Float32Array {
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

export class HIEpistemicNLIVerifier {
  private w1: Float32Array;
  private b1: Float32Array;
  private w2: Float32Array;
  private b2: Float32Array;
  private mW1 = new Float32Array(IN_DIM * HID_DIM);
  private vW1 = new Float32Array(IN_DIM * HID_DIM);
  private mB1 = new Float32Array(HID_DIM);
  private vB1 = new Float32Array(HID_DIM);
  private mW2 = new Float32Array(HID_DIM * OUT_DIM);
  private vW2 = new Float32Array(HID_DIM * OUT_DIM);
  private mB2 = new Float32Array(OUT_DIM);
  private vB2 = new Float32Array(OUT_DIM);
  private adamStep = 0;
  public trained = false;
  public lastReport: EpistemicTrainingReport | null = null;

  constructor(loadSaved = true) {
    let s = 271828 >>> 0;
    const rand = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
    };
    this.w1 = new Float32Array(IN_DIM * HID_DIM);
    for (let i = 0; i < this.w1.length; i++) this.w1[i] = rand() * Math.sqrt(2 / IN_DIM);
    this.b1 = new Float32Array(HID_DIM);
    this.w2 = new Float32Array(HID_DIM * OUT_DIM);
    for (let i = 0; i < this.w2.length; i++) this.w2[i] = rand() * Math.sqrt(2 / HID_DIM);
    this.b2 = new Float32Array(OUT_DIM);

    if (loadSaved) {
      this.loadCheckpointIfExists();
    }
  }

  public get totalParameters(): number {
    return this.w1.length + this.b1.length + this.w2.length + this.b2.length;
  }

  private forward(x: Float32Array, dropout = 0, rng?: () => number) {
    const hPre = new Float32Array(HID_DIM);
    const hAct = new Float32Array(HID_DIM);
    const mask = new Float32Array(HID_DIM);
    const keepScale = dropout > 0 ? 1 / (1 - dropout) : 1;

    for (let j = 0; j < HID_DIM; j++) {
      let s = this.b1[j];
      for (let i = 0; i < IN_DIM; i++) s += x[i] * this.w1[i * HID_DIM + j];
      hPre[j] = s;
      const a = s > 0 ? s : 0.05 * s;
      const m = dropout > 0 && rng ? (rng() >= dropout ? keepScale : 0) : 1;
      mask[j] = m;
      hAct[j] = a * m;
    }

    const logits = new Float32Array(OUT_DIM);
    for (let c = 0; c < OUT_DIM; c++) {
      let s = this.b2[c];
      for (let j = 0; j < HID_DIM; j++) s += hAct[j] * this.w2[j * OUT_DIM + c];
      logits[c] = s;
    }
    return { x, hPre, hAct, mask, probs: softmaxVec(logits) };
  }

  public verifyPair(
    claim: string,
    evidence: string,
    options?: { isComputationalResult?: boolean; isAssumption?: boolean; isHypothesis?: boolean }
  ): EpistemicNLIPrediction {
    const cleanEv = (evidence || '').trim();
    const audit = auditNumericAndUnitConsistency(claim, cleanEv);
    const feat = extractNLIFeatures(claim, cleanEv);
    const fwd = this.forward(feat, 0);

    let bestIdx = 0;
    for (let i = 1; i < OUT_DIM; i++) if (fwd.probs[i] > fwd.probs[bestIdx]) bestIdx = i;
    let label = NLI_LABELS[bestIdx];

    // Deterministic safety guard: clear numeric/unit contradictions against non-empty evidence must flag contradicted
    if (cleanEv.length === 0 && !options?.isComputationalResult) {
      label = 'unsupported';
    } else if (audit.conflictingNumbersCount > 0 || audit.unitConflictDetected) {
      label = 'contradicted';
    } else if (audit.polarityMismatchDetected && label === 'entailed') {
      label = 'contradicted';
    }

    let epistemicTag: EpistemicCertaintyLabel = 'INSUFFICIENT EVIDENCE';
    if (options?.isComputationalResult && label !== 'contradicted') {
      epistemicTag = 'COMPUTATIONAL RESULT';
    } else if (options?.isAssumption) {
      epistemicTag = 'WORKING ASSUMPTION';
    } else if (options?.isHypothesis) {
      epistemicTag = 'TESTABLE HYPOTHESIS';
    } else if (label === 'entailed' && cleanEv.length >= 20) {
      epistemicTag = 'VERIFIED FACT';
    } else if (label === 'contradicted') {
      epistemicTag = 'UNCERTAIN INFORMATION';
    } else {
      epistemicTag = 'INSUFFICIENT EVIDENCE';
    }

    return {
      label,
      probabilities: {
        entailed: Number(fwd.probs[0].toFixed(4)),
        contradicted: Number(fwd.probs[1].toFixed(4)),
        unsupported: Number(fwd.probs[2].toFixed(4))
      },
      confidence: Number(fwd.probs[NLI_LABELS.indexOf(label)].toFixed(4)),
      epistemicTag,
      numericUnitAudit: audit,
      modelTrained: this.trained
    };
  }

  public trainFromDataset(options?: { epochs?: number; lr?: number; weightDecay?: number; batchSize?: number }): EpistemicTrainingReport {
    const t0 = performance.now();
    const all = loadCleanDataset<HallucinationNLIExample>('hallucination_nli.json');
    // Strictly train + val ONLY (NEVER locked_test!)
    const trainItems = all.filter((x) => x.split === 'train');
    const valItems = all.filter((x) => x.split === 'val');

    const trainData = trainItems.map((x) => ({
      x: extractNLIFeatures(x.claim, x.evidence),
      y: NLI_LABELS.indexOf(x.label)
    }));
    const valData = valItems.map((x) => ({
      x: extractNLIFeatures(x.claim, x.evidence),
      y: NLI_LABELS.indexOf(x.label)
    }));

    const evalSet = (list: typeof valData) => {
      if (list.length === 0) {
        return {
          loss: 0,
          accuracyPct: 0,
          perClassAccuracyPct: { entailed: 0, contradicted: 0, unsupported: 0 }
        };
      }
      let lSum = 0;
      let ok = 0;
      const cTot = [0, 0, 0];
      const cOk = [0, 0, 0];
      for (const ex of list) {
        const out = this.forward(ex.x, 0);
        lSum += -Math.log(Math.max(1e-9, out.probs[ex.y]));
        let pred = 0;
        for (let c = 1; c < OUT_DIM; c++) if (out.probs[c] > out.probs[pred]) pred = c;
        cTot[ex.y]++;
        if (pred === ex.y) {
          ok++;
          cOk[ex.y]++;
        }
      }
      return {
        loss: Number((lSum / list.length).toFixed(4)),
        accuracyPct: Number(((ok / list.length) * 100).toFixed(2)),
        perClassAccuracyPct: {
          entailed: Number(((cOk[0] / Math.max(1, cTot[0])) * 100).toFixed(2)),
          contradicted: Number(((cOk[1] / Math.max(1, cTot[1])) * 100).toFixed(2)),
          unsupported: Number(((cOk[2] / Math.max(1, cTot[2])) * 100).toFixed(2))
        }
      };
    };

    const beforeVal = evalSet(valData);
    const epochs = options?.epochs ?? 36;
    const baseLr = options?.lr ?? 0.01;
    const wd = options?.weightDecay ?? 0.012;
    const batchSize = options?.batchSize ?? 24;

    let rngState = 551122 >>> 0;
    const rng = () => {
      rngState = (rngState + 0x6d2b79f5) | 0;
      let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    let bestValLoss = Infinity;
    let bestSnap = {
      w1: new Float32Array(this.w1),
      b1: new Float32Array(this.b1),
      w2: new Float32Array(this.w2),
      b2: new Float32Array(this.b2)
    };
    const history: EpistemicTrainingReport['history'] = [];

    for (let ep = 1; ep <= epochs; ep++) {
      const order = trainData.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      const lr = baseLr * (0.2 + 0.8 * 0.5 * (1 + Math.cos((Math.PI * (ep - 1)) / Math.max(1, epochs))));
      let epLoss = 0;

      for (let b0 = 0; b0 < order.length; b0 += batchSize) {
        const batch = order.slice(b0, b0 + batchSize);
        const gW1 = new Float32Array(this.w1.length);
        const gB1 = new Float32Array(this.b1.length);
        const gW2 = new Float32Array(this.w2.length);
        const gB2 = new Float32Array(this.b2.length);
        const invB = 1 / batch.length;

        for (const idx of batch) {
          const ex = trainData[idx];
          const fwd = this.forward(ex.x, 0.15, rng);
          epLoss += -Math.log(Math.max(1e-9, fwd.probs[ex.y]));

          const dHAct = new Float32Array(HID_DIM);
          for (let c = 0; c < OUT_DIM; c++) {
            const dl = (fwd.probs[c] - (c === ex.y ? 1 : 0)) * invB;
            gB2[c] += dl;
            for (let j = 0; j < HID_DIM; j++) {
              gW2[j * OUT_DIM + c] += fwd.hAct[j] * dl;
              dHAct[j] += this.w2[j * OUT_DIM + c] * dl;
            }
          }
          for (let j = 0; j < HID_DIM; j++) {
            const dPre = dHAct[j] * fwd.mask[j] * (fwd.hPre[j] > 0 ? 1.0 : 0.05);
            gB1[j] += dPre;
            for (let i = 0; i < IN_DIM; i++) {
              gW1[i * HID_DIM + j] += fwd.x[i] * dPre;
            }
          }
        }

        this.adamStep += 1;
        const b1 = 0.9;
        const b2 = 0.999;
        const b1c = 1 - Math.pow(b1, this.adamStep);
        const b2c = 1 - Math.pow(b2, this.adamStep);
        const stepArr = (w: Float32Array, g: Float32Array, m: Float32Array, v: Float32Array, decay: number) => {
          for (let i = 0; i < w.length; i++) {
            m[i] = b1 * m[i] + (1 - b1) * g[i];
            v[i] = b2 * v[i] + (1 - b2) * g[i] * g[i];
            const mh = m[i] / b1c;
            const vh = v[i] / b2c;
            w[i] = w[i] * (1 - lr * decay) - (lr * mh) / (Math.sqrt(vh) + 1e-8);
          }
        };
        stepArr(this.w1, gW1, this.mW1, this.vW1, wd);
        stepArr(this.b1, gB1, this.mB1, this.vB1, 0);
        stepArr(this.w2, gW2, this.mW2, this.vW2, wd);
        stepArr(this.b2, gB2, this.mB2, this.vB2, 0);
      }

      const valSnap = evalSet(valData);
      if (valSnap.loss < bestValLoss) {
        bestValLoss = valSnap.loss;
        bestSnap = {
          w1: new Float32Array(this.w1),
          b1: new Float32Array(this.b1),
          w2: new Float32Array(this.w2),
          b2: new Float32Array(this.b2)
        };
      }
      history.push({
        epoch: ep,
        trainLoss: Number((epLoss / Math.max(1, trainData.length)).toFixed(4)),
        valLoss: valSnap.loss,
        valAccPct: valSnap.accuracyPct
      });
    }

    this.w1.set(bestSnap.w1);
    this.b1.set(bestSnap.b1);
    this.w2.set(bestSnap.w2);
    this.b2.set(bestSnap.b2);
    this.trained = true;

    const afterVal = evalSet(valData);
    const ckptPath = this.saveCheckpoint();
    const report: EpistemicTrainingReport = {
      trainedAt: new Date().toISOString(),
      modelName: 'HI-Epistemic-NLI-Classifier',
      totalParameters: this.totalParameters,
      trainExamplesCount: trainData.length,
      valExamplesCount: valData.length,
      epochsCompleted: epochs,
      durationMs: Math.round(performance.now() - t0),
      beforeVal: { loss: beforeVal.loss, accuracyPct: beforeVal.accuracyPct },
      afterVal,
      history,
      checkpointPath: ckptPath
    };
    this.lastReport = report;
    fs.writeFileSync(path.join(EPISTEMIC_CKPT_DIR, 'epistemic_report.json'), JSON.stringify(report, null, 2), 'utf8');
    return report;
  }

  public saveCheckpoint(): string {
    fs.mkdirSync(EPISTEMIC_CKPT_DIR, { recursive: true });
    const total = this.totalParameters;
    const packed = new Float32Array(total);
    let off = 0;
    const segs: Array<{ name: string; offset: number; length: number }> = [];
    for (const [name, arr] of [
      ['w1', this.w1],
      ['b1', this.b1],
      ['w2', this.w2],
      ['b2', this.b2]
    ] as const) {
      packed.set(arr, off);
      segs.push({ name, offset: off, length: arr.length });
      off += arr.length;
    }
    fs.writeFileSync(
      path.join(EPISTEMIC_CKPT_DIR, 'epistemic_nli_weights.f32'),
      Buffer.from(packed.buffer, packed.byteOffset, packed.byteLength)
    );
    const ckpt = path.join(EPISTEMIC_CKPT_DIR, 'epistemic_nli_checkpoint.json');
    fs.writeFileSync(
      ckpt,
      JSON.stringify({ modelName: 'HI-Epistemic-NLI-Classifier', trained: this.trained, adamStep: this.adamStep, layout: segs }, null, 2),
      'utf8'
    );
    return ckpt;
  }

  public loadCheckpointIfExists(): boolean {
    const ckpt = path.join(EPISTEMIC_CKPT_DIR, 'epistemic_nli_checkpoint.json');
    const wFile = path.join(EPISTEMIC_CKPT_DIR, 'epistemic_nli_weights.f32');
    if (!fs.existsSync(ckpt) || !fs.existsSync(wFile)) return false;
    try {
      const meta = JSON.parse(fs.readFileSync(ckpt, 'utf8'));
      const buf = fs.readFileSync(wFile);
      const packed = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
      const map: Record<string, Float32Array> = { w1: this.w1, b1: this.b1, w2: this.w2, b2: this.b2 };
      for (const seg of meta.layout || []) {
        const target = map[seg.name];
        if (target && seg.length === target.length) {
          target.set(packed.subarray(seg.offset, seg.offset + seg.length));
        }
      }
      this.trained = Boolean(meta.trained);
      this.adamStep = meta.adamStep || 0;
      const rFile = path.join(EPISTEMIC_CKPT_DIR, 'epistemic_report.json');
      if (fs.existsSync(rFile)) this.lastReport = JSON.parse(fs.readFileSync(rFile, 'utf8'));
      return true;
    } catch {
      return false;
    }
  }
}

export const globalHIEpistemicVerifier = new HIEpistemicNLIVerifier(true);

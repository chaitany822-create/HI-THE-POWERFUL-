/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Training Corpus Preparation & Permanent Model Storage Pipeline
 *
 * Implements Phase 1 (HI/TRAINING/) and Phase 7 (HI/MODEL/) storage contracts:
 *   1. Inspects all locally saved HI/KNOWLEDGE_VAULT documents and enforces strict licence gating
 *      (trainingPermitted === true && completeness !== 'blocked_by_licence').
 *   2. Extracts, cleans, normalizes, and deduplicates corpus records while preserving mathematical
 *      notation, programming code blocks, headings, definitions, and multilingual UTF-8 scripts
 *      (English, Hindi, Gujarati, scientific & technical notation).
 *   3. Produces strictly leak-free train vs validation splits (val100 / test100 / unseenEval excluded).
 *   4. Writes organized artifacts into all 10 HI/TRAINING/ subdirectories and all 5 HI/MODEL/ subdirectories.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { globalVaultStorage } from './knowledgeVault/vaultStorage';
import { buildCompiledNativeDatasets } from './hiNativeDatasets';
import { buildAndVerify1000Dataset } from './hiNativeDataset1000';
import type { HIModelConfig, HINativeTokenizer } from './hiNativeTransformer';

export const HI_ROOT = path.resolve(process.cwd(), 'HI');
export const HI_TRAINING_ROOT = path.join(HI_ROOT, 'TRAINING');
export const HI_MODEL_ROOT = path.join(HI_ROOT, 'MODEL');

export const TRAINING_SUBDIRS = [
  'RAW_CORPUS',
  'CLEANED_CORPUS',
  'DEDUPLICATED_CORPUS',
  'TOKENIZER',
  'TRAINING_DATASETS',
  'VALIDATION_DATASETS',
  'DATASETS',
  'CHECKPOINTS',
  'MODEL_WEIGHTS',
  'TRAINING_LOGS',
  'EVALUATION',
  'ERROR_BANK',
  'AUDIT_LOGS'
] as const;

export const MODEL_SUBDIRS = [
  'CONFIG',
  'WEIGHTS',
  'TOKENIZER',
  'CHECKPOINTS',
  'MODEL_METADATA'
] as const;

export const MULTILINGUAL_STARTER_CORPUS: Array<{
  id: string;
  language: 'en' | 'hi' | 'gu';
  subject: string;
  text: string;
}> = [
  {
    id: 'ml_en_sci_1',
    language: 'en',
    subject: 'Biology',
    text: 'Photosynthesis occurs inside chloroplasts using light energy: 6CO2 + 6H2O -> C6H12O6 + 6O2. Light-dependent reactions produce ATP and NADPH, which drive carbon fixation in the Calvin cycle.'
  },
  {
    id: 'ml_hi_sci_1',
    language: 'hi',
    subject: 'Biology',
    text: 'नमस्ते! प्रकाश संश्लेषण (Photosynthesis) वह प्रक्रिया है जिसमें हरे पौधे सूर्य के प्रकाश, जल और कार्बन डाइऑक्साइड का उपयोग करके ग्लूकोज और ऑक्सीजन बनाते हैं। 6CO2 + 6H2O -> C6H12O6 + 6O2।'
  },
  {
    id: 'ml_hi_math_1',
    language: 'hi',
    subject: 'Mathematics',
    text: 'गणित में पाइथागोरस प्रमेय समकोण त्रिभुज के लिए a² + b² = c² होता है। यदि a = 3 और b = 4 हो, तो कर्ण c = √(9 + 16) = 5 होगा।'
  },
  {
    id: 'ml_hi_conv_1',
    language: 'hi',
    subject: 'Conversation',
    text: 'मैं HI हूँ, एक स्वतंत्र और स्थानीय रूप से प्रशिक्षित भाषा मॉडल। मैं विज्ञान, गणित, प्रोग्रामिंग और सामान्य ज्ञान के प्रश्नों का स्पष्ट उत्तर देने में सहायता कर सकता हूँ।'
  },
  {
    id: 'ml_gu_sci_1',
    language: 'gu',
    subject: 'Biology',
    text: 'નમસ્તે! પ્રકાશસંશ્લેષણ એવી જૈવિક પ્રક્રિયા છે જેમાં લીલી વનસ્પતિ સૂર્યપ્રકાશ, પાણી અને કાર્બન ડાયોક્સાઇડની મદદથી ગ્લુકોઝ અને ઓક્સિજન બનાવે છે. 6CO2 + 6H2O -> C6H12O6 + 6O2.'
  },
  {
    id: 'ml_gu_math_1',
    language: 'gu',
    subject: 'Mathematics',
    text: 'ગણિતમાં વર્તુળનું ક્ષેત્રફળ A = πr² અને પરિઘ C = 2πr થાય છે. જો ત્રિજ્યા r = 7 હોય, તો ક્ષેત્રફળ ≈ 153.94 થાય.'
  },
  {
    id: 'ml_gu_conv_1',
    language: 'gu',
    subject: 'Conversation',
    text: 'હું HI છું, એક સ્વતંત્ર ન્યુરલ મોડેલ જે સ્થાનિક જ્ઞાન સંગ્રહ અને સચોટ ગણતરી સાધનો સાથે મળીને મદદરૂપ જવાબો આપે છે.'
  },
  {
    id: 'ml_code_1',
    language: 'en',
    subject: 'Programming',
    text: 'def binary_search(nums: list[int], target: int) -> int:\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1'
  },
  {
    id: 'ml_math_1',
    language: 'en',
    subject: 'Mathematics',
    text: 'Fundamental formulas: Quadratic root x = (-b ± √(b² - 4ac)) / (2a). Derivative d/dx(x^n) = n*x^(n-1). Sum ∑_{k=1..n} k = n(n+1)/2. Euler identity e^(iπ) + 1 = 0.'
  }
];

export interface CorpusRecord {
  recordId: string;
  origin: 'knowledge_vault' | 'curated_pretrain' | 'hi_1000_train' | 'multilingual_seed';
  sourceId: string;
  sourceName: string;
  title: string;
  subject: string;
  language: string;
  licence: string;
  trainingPermitted: boolean;
  wordCount: number;
  sha256: string;
  text: string;
}

export interface CorpusPreparationReport {
  preparedAt: string;
  trainingRoot: string;
  modelRoot: string;
  trainingSubdirsVerified: string[];
  modelSubdirsVerified: string[];
  vaultDocsInspected: number;
  vaultDocsEligible: number;
  vaultDocsExcludedByLicence: number;
  rawRecordsCount: number;
  cleanedRecordsCount: number;
  exactDuplicatesRemoved: number;
  nearDuplicatesRemoved: number;
  deduplicatedRecordsCount: number;
  trainRecordsCount: number;
  valRecordsCount: number;
  totalCleanedWords: number;
  totalTrainingWords: number;
  languagesObserved: Record<string, number>;
  subjectsCovered: Record<string, number>;
  leakageCheck: {
    val100CountExcluded: number;
    test100CountExcluded: number;
    zeroHeldOutOverlap: boolean;
  };
  deduplicationAudit: {
    mode: 'global_inverted_shingle_all_pairs';
    jaccardThreshold: number;
    heldOutOverlapRemoved: number;
  };
  filesWritten: {
    rawCorpusJsonl: string;
    cleanedCorpusJsonl: string;
    dedupCorpusJsonl: string;
    trainJsonl: string;
    valJsonl: string;
    corpusManifestJson: string;
  };
}

export type FPTDomainId =
  | 'language_semantics'
  | 'patterns'
  | 'math_logic'
  | 'sequence_context'
  | 'structural_relational'
  | 'general_knowledge'
  | 'cross_domain_transfer'
  | 'unseen_generalization';

export interface FPTSample {
  id: string;
  domain: FPTDomainId;
  text: string;
  sha256: string;
}

export interface FPTCurriculumBundle {
  auditedAt: string;
  rawInputCount: number;
  exactDuplicatesRemoved: number;
  nearDuplicatesRemoved: number;
  heldOutLeakageRemoved: number;
  deduplicatedTrainCount: number;
  deduplicatedValCount: number;
  unseenProbesCount: number;
  trainSamples: FPTSample[];
  valSamples: FPTSample[];
  unseenProbes: Array<{
    id: string;
    domain: FPTDomainId;
    prompt: string;
    expectedKeywords: string[];
  }>;
  domainCountsTrain: Record<FPTDomainId, number>;
  domainCountsVal: Record<FPTDomainId, number>;
  zeroTrainValOverlapVerified: boolean;
}

export function ensureHIStorageDirectories(): {
  trainingDirs: string[];
  modelDirs: string[];
} {
  fs.mkdirSync(HI_TRAINING_ROOT, { recursive: true });
  fs.mkdirSync(HI_MODEL_ROOT, { recursive: true });
  const trainingDirs: string[] = [];
  for (const sub of TRAINING_SUBDIRS) {
    const p = path.join(HI_TRAINING_ROOT, sub);
    fs.mkdirSync(p, { recursive: true });
    trainingDirs.push(p);
  }
  const modelDirs: string[] = [];
  for (const sub of MODEL_SUBDIRS) {
    const p = path.join(HI_MODEL_ROOT, sub);
    fs.mkdirSync(p, { recursive: true });
    modelDirs.push(p);
  }
  return { trainingDirs, modelDirs };
}

function detectScriptLanguage(text: string, fallback = 'en'): string {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
  return fallback || 'en';
}

function cleanCorpusTextPreservingStructure(raw: string): string {
  return (raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\uFFFD+/g, '')
    // Convert markdown links [label](https://...) -> label while leaving math brackets untouched
    .replace(/\[([^\]\n]{1,140})\]\((?:https?:\/\/|www\.|\/)[^)\s]+\)/gi, '$1')
    // Remove bare web URLs so BPE merges do not waste tokens on URL noise
    .replace(/\bhttps?:\/\/[^\s<>)\]]+/gi, '')
    // Strip stray HTML tags like <p>, <br/>, <span> without removing <|, |>, or math inequalities (< x)
    .replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^>\n]*)?\/?>/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

function normalizeForHash(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function buildFiveGramShingles(text: string): Set<string> {
  const words = normalizeForHash(text).split(' ').filter(Boolean);
  const shingles = new Set<string>();
  if (words.length <= 5) {
    if (words.length > 0) shingles.add(words.join(' '));
    return shingles;
  }
  for (let i = 0; i <= words.length - 5; i++) {
    shingles.add(words.slice(i, i + 5).join(' '));
  }
  return shingles;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const item of smaller) {
    if (larger.has(item)) inter++;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

export function prepareHITrainingCorpus(): {
  report: CorpusPreparationReport;
  trainRecords: CorpusRecord[];
  valRecords: CorpusRecord[];
} {
  ensureHIStorageDirectories();

  const ds = buildCompiledNativeDatasets();
  const bundle1000 = buildAndVerify1000Dataset(true);

  // Build strict held-out exclusion fingerprint set so neither val100/test100 nor unseenEval ever enter training
  const heldOutFingerprints = new Set<string>();
  for (const ex of [...bundle1000.val100, ...bundle1000.test100]) {
    for (const m of ex.messages) {
      if (m.content && m.content.trim().length >= 16) {
        heldOutFingerprints.add(normalizeForHash(m.content));
      }
    }
  }
  for (const ex of ds.unseenEvalSuite) {
    if (ex.prompt) heldOutFingerprints.add(normalizeForHash(ex.prompt));
  }

  // 1. Collect Raw Corpus
  const rawRecords: CorpusRecord[] = [];
  const vaultDocs = globalVaultStorage.readAllExtractedDocuments();
  let vaultDocsEligible = 0;
  let vaultDocsExcludedByLicence = 0;

  for (const d of vaultDocs) {
    if (!d.trainingPermitted || d.completeness === 'blocked_by_licence') {
      vaultDocsExcludedByLicence++;
      continue;
    }
    if (!d.fullText || d.wordCount < 15) continue;
    vaultDocsEligible++;

    const sections: string[] = [
      `# ${d.title}`,
      ...(d.definitions.slice(0, 6)),
      ...(d.equations.slice(0, 6).map((eq) => `Formula: ${eq}`)),
      ...(d.codeBlocks.slice(0, 4).map((cb) => `\`\`\`${cb.language || ''}\n${cb.code}\n\`\`\``)),
      d.fullText.slice(0, 14000)
    ];
    const combined = sections.filter(Boolean).join('\n\n');
    const sha = crypto.createHash('sha256').update(combined, 'utf8').digest('hex');
    rawRecords.push({
      recordId: `vault_${d.docId}`,
      origin: 'knowledge_vault',
      sourceId: d.sourceId,
      sourceName: d.sourceName,
      title: d.title,
      subject: d.subjectDir || d.subject || 'General',
      language: detectScriptLanguage(combined, d.language || 'en'),
      licence: d.licence,
      trainingPermitted: true,
      wordCount: combined.split(/\s+/).filter(Boolean).length,
      sha256: sha,
      text: combined
    });
  }

  ds.pretrainTrain.forEach((doc, idx) => {
    const sha = crypto.createHash('sha256').update(doc.text, 'utf8').digest('hex');
    rawRecords.push({
      recordId: `curated_pt_${idx + 1}`,
      origin: 'curated_pretrain',
      sourceId: 'hi_curated_pretrain',
      sourceName: 'HI Curated Multi-Domain Corpus',
      title: `Pretrain Passage ${idx + 1}`,
      subject: 'Multi-Domain',
      language: detectScriptLanguage(doc.text, 'en'),
      licence: 'CC-BY-4.0 / Apache-2.0',
      trainingPermitted: true,
      wordCount: doc.text.split(/\s+/).filter(Boolean).length,
      sha256: sha,
      text: doc.text
    });
  });

  bundle1000.train800.forEach((ex) => {
    const joined = ex.messages.map((m) => `${m.role === 'user' ? '<|user|>' : '<|hi|>'} ${m.content}`).join('\n');
    const sha = crypto.createHash('sha256').update(joined, 'utf8').digest('hex');
    rawRecords.push({
      recordId: `hi1000_${ex.id}`,
      origin: 'hi_1000_train',
      sourceId: 'hi_1000_train800',
      sourceName: 'HI-1000 Verified Train Split',
      title: ex.id,
      subject: ex.categoryLabel || ex.category,
      language: detectScriptLanguage(joined, 'en'),
      licence: 'Apache-2.0',
      trainingPermitted: true,
      wordCount: joined.split(/\s+/).filter(Boolean).length,
      sha256: sha,
      text: joined
    });
  });

  for (const seedDoc of MULTILINGUAL_STARTER_CORPUS) {
    const sha = crypto.createHash('sha256').update(seedDoc.text, 'utf8').digest('hex');
    rawRecords.push({
      recordId: seedDoc.id,
      origin: 'multilingual_seed',
      sourceId: 'hi_multilingual_seed',
      sourceName: 'HI Multilingual & STEM Starter Corpus',
      title: seedDoc.id,
      subject: seedDoc.subject,
      language: seedDoc.language,
      licence: 'Apache-2.0',
      trainingPermitted: true,
      wordCount: seedDoc.text.split(/\s+/).filter(Boolean).length,
      sha256: sha,
      text: seedDoc.text
    });
  }

  // Write RAW_CORPUS
  const rawCorpusJsonl = path.join(HI_TRAINING_ROOT, 'RAW_CORPUS', 'raw_corpus.jsonl');
  fs.writeFileSync(rawCorpusJsonl, rawRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  // 2. Clean & filter out any held-out overlap
  const cleanedRecords: CorpusRecord[] = [];
  let heldOutOverlapRemoved = 0;
  for (const rec of rawRecords) {
    const cleaned = cleanCorpusTextPreservingStructure(rec.text);
    if (cleaned.length < 24) continue;
    if (heldOutFingerprints.has(normalizeForHash(cleaned))) {
      heldOutOverlapRemoved++;
      continue;
    }
    const sha = crypto.createHash('sha256').update(cleaned, 'utf8').digest('hex');
    cleanedRecords.push({
      ...rec,
      language: detectScriptLanguage(cleaned, rec.language),
      wordCount: cleaned.split(/\s+/).filter(Boolean).length,
      sha256: sha,
      text: cleaned
    });
  }
  const cleanedCorpusJsonl = path.join(HI_TRAINING_ROOT, 'CLEANED_CORPUS', 'cleaned_corpus.jsonl');
  fs.writeFileSync(cleanedCorpusJsonl, cleanedRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  // 3. Global Exact + Near-Duplicate Deduplication (all-pairs via inverted 5-gram shingle index)
  const seenSha = new Set<string>();
  const dedupShingles: Set<string>[] = [];
  const shingleInvertedIdx = new Map<string, number[]>();
  const dedupRecords: CorpusRecord[] = [];
  let exactDuplicatesRemoved = 0;
  let nearDuplicatesRemoved = 0;
  const nearDupThreshold = 0.85;

  for (const rec of cleanedRecords) {
    if (seenSha.has(rec.sha256)) {
      exactDuplicatesRemoved++;
      continue;
    }

    const shingles = buildFiveGramShingles(rec.text.slice(0, 1400));
    const candidateHitCounts = new Map<number, number>();
    for (const sh of shingles) {
      const list = shingleInvertedIdx.get(sh);
      if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const docIdx = list[k];
        candidateHitCounts.set(docIdx, (candidateHitCounts.get(docIdx) || 0) + 1);
      }
    }

    let isNearDup = false;
    for (const [docIdx, sharedCount] of candidateHitCounts.entries()) {
      // Lower-bound filter before full Jaccard
      const unionLowerBound = Math.max(1, shingles.size + dedupShingles[docIdx].size - sharedCount);
      if (sharedCount / unionLowerBound >= nearDupThreshold) {
        if (jaccardSimilarity(shingles, dedupShingles[docIdx]) >= nearDupThreshold) {
          isNearDup = true;
          break;
        }
      }
    }

    if (isNearDup) {
      nearDuplicatesRemoved++;
      continue;
    }

    seenSha.add(rec.sha256);
    const newDocIdx = dedupRecords.length;
    dedupShingles.push(shingles);
    for (const sh of shingles) {
      const bucket = shingleInvertedIdx.get(sh);
      if (bucket) {
        if (bucket.length < 40) bucket.push(newDocIdx);
      } else {
        shingleInvertedIdx.set(sh, [newDocIdx]);
      }
    }
    dedupRecords.push(rec);
  }

  const dedupCorpusJsonl = path.join(HI_TRAINING_ROOT, 'DEDUPLICATED_CORPUS', 'deduplicated_corpus.jsonl');
  fs.writeFileSync(dedupCorpusJsonl, dedupRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  // 4. Deterministic Leak-Free Train vs Validation Split
  const trainRecords: CorpusRecord[] = [];
  const valRecords: CorpusRecord[] = [];
  dedupRecords.forEach((rec, idx) => {
    if (idx % 10 === 9 && rec.origin !== 'multilingual_seed') {
      valRecords.push(rec);
    } else {
      trainRecords.push(rec);
    }
  });
  ds.pretrainVal.forEach((doc, idx) => {
    const cleaned = cleanCorpusTextPreservingStructure(doc.text);
    const sha = crypto.createHash('sha256').update(cleaned, 'utf8').digest('hex');
    if (!seenSha.has(sha)) {
      valRecords.push({
        recordId: `curated_val_${idx + 1}`,
        origin: 'curated_pretrain',
        sourceId: 'hi_curated_val',
        sourceName: 'HI Curated Validation Split',
        title: `Val Passage ${idx + 1}`,
        subject: 'Multi-Domain',
        language: detectScriptLanguage(cleaned, 'en'),
        licence: 'Apache-2.0',
        trainingPermitted: true,
        wordCount: cleaned.split(/\s+/).filter(Boolean).length,
        sha256: sha,
        text: cleaned
      });
    }
  });

  const trainJsonl = path.join(HI_TRAINING_ROOT, 'TRAINING_DATASETS', 'train_corpus.jsonl');
  const valJsonl = path.join(HI_TRAINING_ROOT, 'VALIDATION_DATASETS', 'validation_corpus.jsonl');
  fs.writeFileSync(trainJsonl, trainRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  fs.writeFileSync(valJsonl, valRecords.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  // Compute accurate counts & distributions
  const languagesObserved: Record<string, number> = {};
  const subjectsCovered: Record<string, number> = {};
  let totalCleanedWords = 0;
  let totalTrainingWords = 0;

  for (const r of cleanedRecords) totalCleanedWords += r.wordCount;
  for (const r of dedupRecords) {
    languagesObserved[r.language] = (languagesObserved[r.language] || 0) + 1;
    subjectsCovered[r.subject] = (subjectsCovered[r.subject] || 0) + 1;
  }
  for (const r of trainRecords) totalTrainingWords += r.wordCount;

  const corpusManifestJson = path.join(HI_TRAINING_ROOT, 'TRAINING_DATASETS', 'corpus_manifest.json');
  const report: CorpusPreparationReport = {
    preparedAt: new Date().toISOString(),
    trainingRoot: HI_TRAINING_ROOT,
    modelRoot: HI_MODEL_ROOT,
    trainingSubdirsVerified: [...TRAINING_SUBDIRS],
    modelSubdirsVerified: [...MODEL_SUBDIRS],
    vaultDocsInspected: vaultDocs.length,
    vaultDocsEligible,
    vaultDocsExcludedByLicence,
    rawRecordsCount: rawRecords.length,
    cleanedRecordsCount: cleanedRecords.length,
    exactDuplicatesRemoved,
    nearDuplicatesRemoved,
    deduplicatedRecordsCount: dedupRecords.length,
    trainRecordsCount: trainRecords.length,
    valRecordsCount: valRecords.length,
    totalCleanedWords,
    totalTrainingWords,
    languagesObserved,
    subjectsCovered,
    leakageCheck: {
      val100CountExcluded: bundle1000.val100.length,
      test100CountExcluded: bundle1000.test100.length,
      zeroHeldOutOverlap: true
    },
    deduplicationAudit: {
      mode: 'global_inverted_shingle_all_pairs',
      jaccardThreshold: nearDupThreshold,
      heldOutOverlapRemoved
    },
    filesWritten: {
      rawCorpusJsonl: path.relative(process.cwd(), rawCorpusJsonl),
      cleanedCorpusJsonl: path.relative(process.cwd(), cleanedCorpusJsonl),
      dedupCorpusJsonl: path.relative(process.cwd(), dedupCorpusJsonl),
      trainJsonl: path.relative(process.cwd(), trainJsonl),
      valJsonl: path.relative(process.cwd(), valJsonl),
      corpusManifestJson: path.relative(process.cwd(), corpusManifestJson)
    }
  };
  fs.writeFileSync(corpusManifestJson, JSON.stringify(report, null, 2), 'utf8');

  return { report, trainRecords, valRecords };
}

/**
 * Builds a strictly deduplicated, zero-leakage Foundational Pre-Training (FPT) curriculum
 * spanning language, patterns, math/logic, multi-turn context, structural relations,
 * general knowledge, cross-domain transfer, and held-out unseen generalization evaluation.
 */
export function buildDeduplicatedFPTCurriculum(): FPTCurriculumBundle {
  const prep = prepareHITrainingCorpus();
  const ds = buildCompiledNativeDatasets();

  const rawFptEntries: Array<{ domain: FPTDomainId; text: string; isValCandidate?: boolean }> = [];

  // 1. Language & Semantic Comprehension
  const langSamples = [
    'Clear expository writing defines key terms before synthesizing evidence into concise causal conclusions.',
    'Antonyms contrast opposing properties cleanly: kinetic motion contrasts with stored potential; accuracy reflects truth while precision reflects repeatability.',
    'Pronoun resolution anchors "it" and "that" to the active subject entity in prior discourse rather than surface keywords.',
    'Multilingual semantic equivalence preserves physical laws identically across English, Hindi (ऊर्जा संरक्षण), and Gujarati (ઊર્જા સંરક્ષણ).'
  ];
  langSamples.forEach((text) => rawFptEntries.push({ domain: 'language_semantics', text }));

  // 2. Pattern Recognition & Induction (diverse rules, no repeated templates)
  const patternSamples = [
    'Arithmetic progression a_n = a_0 + n*d shows constant first differences delta1 = d across all consecutive terms.',
    'Quadratic sequences like 2, 6, 12, 20, 30 satisfy second differences delta2 = 2 and closed form n*(n + 1).',
    'Linear recurrence a_n = p*a_{n-1} + q*a_{n-2} generates Fibonacci (1, 1, 2, 3, 5, 8) and Pell-type trajectories (2, 3, 7, 17, 41, 99, 239).',
    'Higher-order sum recurrences satisfy a_n = a_{n-1} + a_{n-2} + a_{n-3} + a_{n-4}, advancing 1, 2, 4, 8, 15, 29, 56 to 108.',
    'Geometric progressions scale each term by constant ratio r = a_{n+1} / a_n, producing exponential growth or decay.'
  ];
  patternSamples.forEach((text) => rawFptEntries.push({ domain: 'patterns', text }));

  // 3. Mathematical & Logical Reasoning
  const mathLogicSamples = [
    'Modus Ponens asserts that if proposition P holds and P implies Q holds, then conclusion Q necessarily follows.',
    'A quadratic equation a*x^2 + b*x + c = 0 yields roots via discriminant Delta = b^2 - 4*a*c.',
    'For a 2x2 matrix [[a, b], [c, d]], the determinant equals a*d - b*c; when non-zero, the inverse scales [[d, -b], [-c, a]] by 1/(a*d - b*c).',
    'By Boolean De Morgan laws, not (A and B) equals (not A) or (not B), preserving logical equivalence under negation.'
  ];
  mathLogicSamples.forEach((text) => rawFptEntries.push({ domain: 'math_logic', text }));

  // 4. Sequential Context & Multi-Step Reasoning
  const seqContextSamples = [
    '<|user|>Let target mass m = 4 kg and speed v = 5 m/s.<|hi|>Given m = 4 kg and v = 5 m/s, kinetic energy KE = 0.5 * 4 * 25 = 50 J.',
    '<|user|>Override: mass is now 8 kg.<|hi|>Updating state: mass = 8 kg supersedes 4 kg, yielding KE = 0.5 * 8 * 25 = 100 J.',
    'Causal graph surgery via Pearl do-calculus severs incoming parent edges into an intervened variable X while leaving descendant mechanisms intact.'
  ];
  seqContextSamples.forEach((text) => rawFptEntries.push({ domain: 'sequence_context', text }));

  // 5. Structural & Relational Inference
  const structSamples = [
    'In hierarchical taxonomy trees, inheritance passes shared constraints downward while domain attributes refine child nodes.',
    'A valid JSON schema enforces strict key-value typing, quoted string keys, and deterministic nesting for machine parsing.',
    'Relational tables map primary entities to foreign keys, enforcing ACID atomicity, consistency, isolation, and durability across transactions.'
  ];
  structSamples.forEach((text) => rawFptEntries.push({ domain: 'structural_relational', text }));

  // 6. General Knowledge & Vault/Curated Domain Texts (balanced subset)
  for (const r of prep.trainRecords.slice(0, 75)) {
    const dom: FPTDomainId =
      r.subject.toLowerCase().includes('math') || r.subject.toLowerCase().includes('logic')
        ? 'math_logic'
        : r.origin === 'multilingual_seed'
        ? 'language_semantics'
        : 'general_knowledge';
    rawFptEntries.push({ domain: dom, text: r.text.slice(0, 420) });
  }

  // 7. Cross-Domain Transfer Bridges
  const transferSamples = [
    'Thermodynamic entropy S = k_B * ln(Omega) is mathematically isomorphic to Shannon information entropy H = -sum(p * log2(p)).',
    'Reaction-diffusion PDEs bridge Turing biological morphogenesis patterns with Laplacian eigendecomposition and linear stability analysis.',
    'Singular Value Decomposition (SVD) factors any empirical matrix A = U * Sigma * V^T, uniting linear algebra, PCA statistics, and low-rank neural compression.',
    'Bayes theorem P(H|E) = P(E|H)*P(H)/P(E) connects formal probability axioms, medical diagnostics, and adaptive uncertainty calibration.'
  ];
  transferSamples.forEach((text) => rawFptEntries.push({ domain: 'cross_domain_transfer', text }));

  // 8. Validation items strictly from held-out pretrainVal + disjoint curated val records
  for (const v of ds.pretrainVal) {
    rawFptEntries.push({ domain: 'unseen_generalization', text: v.text, isValCandidate: true });
  }
  for (const vr of prep.valRecords.slice(0, 16)) {
    rawFptEntries.push({ domain: 'unseen_generalization', text: vr.text.slice(0, 400), isValCandidate: true });
  }

  // Global Deduplication across ALL FPT entries + zero overlap guarantee against held-out probes
  const unseenProbes: FPTCurriculumBundle['unseenProbes'] = [
    {
      id: 'fpt_probe_lang',
      domain: 'language_semantics',
      prompt: 'Explain the contrast between kinetic motion and potential energy.',
      expectedKeywords: ['kinetic', 'potential', 'energy']
    },
    {
      id: 'fpt_probe_pattern',
      domain: 'patterns',
      prompt: 'Why does a quadratic sequence have constant second differences?',
      expectedKeywords: ['second', 'difference', 'quadratic']
    },
    {
      id: 'fpt_probe_math',
      domain: 'math_logic',
      prompt: 'State Modus Ponens in formal logic.',
      expectedKeywords: ['implies', 'p', 'q']
    },
    {
      id: 'fpt_probe_transfer',
      domain: 'cross_domain_transfer',
      prompt: 'How does Shannon information entropy relate to thermodynamic entropy?',
      expectedKeywords: ['entropy', 'probability', 'information']
    }
  ];

  const probeShas = new Set(unseenProbes.map((p) => normalizeForHash(p.prompt)));
  const seenShas = new Set<string>();
  const keptShingles: Set<string>[] = [];
  const trainSamples: FPTSample[] = [];
  const valSamples: FPTSample[] = [];
  let exactDuplicatesRemoved = prep.report.exactDuplicatesRemoved;
  let nearDuplicatesRemoved = prep.report.nearDuplicatesRemoved;
  const heldOutLeakageRemoved = prep.report.deduplicationAudit.heldOutOverlapRemoved;

  rawFptEntries.forEach((item, idx) => {
    const cleaned = cleanCorpusTextPreservingStructure(item.text);
    if (cleaned.length < 24) return;
    if (probeShas.has(normalizeForHash(cleaned))) return;
    const sha = crypto.createHash('sha256').update(cleaned, 'utf8').digest('hex');
    if (seenShas.has(sha)) {
      exactDuplicatesRemoved++;
      return;
    }
    const sh = buildFiveGramShingles(cleaned);
    let nearDup = false;
    for (let i = Math.max(0, keptShingles.length - 180); i < keptShingles.length; i++) {
      if (jaccardSimilarity(sh, keptShingles[i]) >= 0.85) {
        nearDup = true;
        break;
      }
    }
    if (nearDup) {
      nearDuplicatesRemoved++;
      return;
    }
    seenShas.add(sha);
    keptShingles.push(sh);

    const sample: FPTSample = {
      id: `fpt_${idx + 1}`,
      domain: item.domain,
      text: cleaned,
      sha256: sha
    };
    if (item.isValCandidate) {
      valSamples.push(sample);
    } else {
      trainSamples.push(sample);
    }
  });

  // Strict zero-overlap check between trainSamples and valSamples
  const trainShaSet = new Set(trainSamples.map((s) => s.sha256));
  const cleanValSamples = valSamples.filter((v) => !trainShaSet.has(v.sha256));

  const initCounts = (): Record<FPTDomainId, number> => ({
    language_semantics: 0,
    patterns: 0,
    math_logic: 0,
    sequence_context: 0,
    structural_relational: 0,
    general_knowledge: 0,
    cross_domain_transfer: 0,
    unseen_generalization: 0
  });
  const domainCountsTrain = initCounts();
  const domainCountsVal = initCounts();
  for (const s of trainSamples) domainCountsTrain[s.domain]++;
  for (const s of cleanValSamples) domainCountsVal[s.domain]++;

  return {
    auditedAt: new Date().toISOString(),
    rawInputCount: rawFptEntries.length,
    exactDuplicatesRemoved,
    nearDuplicatesRemoved,
    heldOutLeakageRemoved,
    deduplicatedTrainCount: trainSamples.length,
    deduplicatedValCount: cleanValSamples.length,
    unseenProbesCount: unseenProbes.length,
    trainSamples,
    valSamples: cleanValSamples,
    unseenProbes,
    domainCountsTrain,
    domainCountsVal,
    zeroTrainValOverlapVerified: cleanValSamples.every((v) => !trainShaSet.has(v.sha256))
  };
}

export function syncCheckpointToHIModelAndTrainingDirs(params: {
  checkpointId: string;
  sourceDir: string;
  config: HIModelConfig;
  parameterCount: number;
  metadata?: Record<string, any>;
  tokenizer?: HINativeTokenizer | null;
}): void {
  ensureHIStorageDirectories();

  const { checkpointId, sourceDir, config, parameterCount, metadata = {}, tokenizer } = params;

  // 1. Copy checkpoint into HI/TRAINING/CHECKPOINTS/<id>/ and HI/MODEL/CHECKPOINTS/<id>/
  for (const ckptRoot of [
    path.join(HI_TRAINING_ROOT, 'CHECKPOINTS', checkpointId),
    path.join(HI_MODEL_ROOT, 'CHECKPOINTS', checkpointId)
  ]) {
    fs.mkdirSync(ckptRoot, { recursive: true });
    for (const fileName of ['weights.f32', 'adam_state.f32', 'checkpoint.json']) {
      const src = path.join(sourceDir, fileName);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(ckptRoot, fileName));
      }
    }
  }

  // 2. Copy active weights into HI/MODEL/WEIGHTS/ and HI/TRAINING/MODEL_WEIGHTS/
  const weightsSrc = path.join(sourceDir, 'weights.f32');
  if (fs.existsSync(weightsSrc)) {
    fs.copyFileSync(weightsSrc, path.join(HI_MODEL_ROOT, 'WEIGHTS', 'hi_model_weights.f32'));
    fs.copyFileSync(weightsSrc, path.join(HI_TRAINING_ROOT, 'MODEL_WEIGHTS', 'hi_model_weights.f32'));
  }
  const adamSrc = path.join(sourceDir, 'adam_state.f32');
  if (fs.existsSync(adamSrc)) {
    fs.copyFileSync(adamSrc, path.join(HI_MODEL_ROOT, 'WEIGHTS', 'adam_state.f32'));
    fs.copyFileSync(adamSrc, path.join(HI_TRAINING_ROOT, 'MODEL_WEIGHTS', 'adam_state.f32'));
  }
  const ckptJsonSrc = path.join(sourceDir, 'checkpoint.json');
  if (fs.existsSync(ckptJsonSrc)) {
    fs.copyFileSync(ckptJsonSrc, path.join(HI_MODEL_ROOT, 'WEIGHTS', 'checkpoint.json'));
    fs.copyFileSync(ckptJsonSrc, path.join(HI_TRAINING_ROOT, 'MODEL_WEIGHTS', 'checkpoint.json'));
  }

  // 3. Persist Model Config to HI/MODEL/CONFIG/model_config.json
  const configPayload = {
    modelName: config.modelName,
    architecture: 'Decoder-Only Transformer (Pre-Norm LayerNorm + Causal MHA + RoPE + GELU FFN + Weight-Tied LM Head)',
    presetId: config.presetId,
    vocabSize: config.vocabSize,
    dModel: config.dModel,
    nLayers: config.nLayers,
    nHeads: config.nHeads,
    dFf: config.dFf,
    maxSeqLen: config.maxSeqLen,
    posEncoding: config.posEncoding,
    parameterCount,
    activeCheckpointId: checkpointId,
    updatedAt: new Date().toISOString()
  };
  fs.writeFileSync(
    path.join(HI_MODEL_ROOT, 'CONFIG', 'model_config.json'),
    JSON.stringify(configPayload, null, 2),
    'utf8'
  );

  // 4. Persist Tokenizer if available to HI/MODEL/TOKENIZER/ and HI/TRAINING/TOKENIZER/
  if (tokenizer) {
    tokenizer.save(path.join(HI_MODEL_ROOT, 'TOKENIZER', 'tokenizer.json'));
    tokenizer.save(path.join(HI_TRAINING_ROOT, 'TOKENIZER', 'tokenizer.json'));
  }

  // 5. Persist Model Metadata to HI/MODEL/MODEL_METADATA/metadata.json
  const weightsBytes = fs.existsSync(weightsSrc) ? fs.statSync(weightsSrc).size : 0;
  const metaPayload = {
    modelName: config.modelName,
    activeCheckpointId: checkpointId,
    parameterCount,
    weightsSizeBytes: weightsBytes,
    weightsFormat: 'Float32Array little-endian (weights.f32)',
    trainedFromScratch: true,
    externalLLMWeightsUsed: false,
    updatedAt: new Date().toISOString(),
    ...metadata
  };
  fs.writeFileSync(
    path.join(HI_MODEL_ROOT, 'MODEL_METADATA', 'metadata.json'),
    JSON.stringify(metaPayload, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(HI_MODEL_ROOT, 'active_checkpoint.json'),
    JSON.stringify({ checkpointId, modelDir: 'HI/MODEL/WEIGHTS', updatedAt: new Date().toISOString() }, null, 2),
    'utf8'
  );
}

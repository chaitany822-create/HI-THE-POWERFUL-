/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI — Master 500+ Case Training & Evaluation Suite (5 Categories x 105 Unique Cases = 525 Cases)
 *
 * Categories (>=100 unique cases each, strict zero-duplicate guarantee):
 *   1. command_following      (105 cases): speech/echo, exact format/JSON/case, negative exclusions, multi-step sequential, text transforms
 *   2. semantic_understanding (105 cases): multi-turn context, pronoun resolution, user corrections, negation scope, disambiguation
 *   3. pattern_recognition    (105 cases): Δ¹..Δ³ finite-diff, geometric, linear recurrences, alternating/modular, 2D grids, periodic waves, outliers, symbolic/analogies
 *   4. math_and_logic         (105 cases): exact arithmetic, algebra, calculus, linear algebra, stats, number theory, syllogisms, SAT, Bayes, SCM do-calculus
 *   5. cross_domain_knowledge (105 cases): physics, chem, bio, CS, sovereign geography, India vault, history, economics, multilingual, frontier honesty
 *
 * Supports empirical comparison across Baseline -> Master 1 -> Master 2 runs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { generateAskAIResponse } from './askAiService';
import { assessTextCoherence } from './hiReasoningSolvers';
import { globalProviderRoutingAudit } from './providerRoutingAudit';
import { globalOfflineMode } from '../ecosystem/offlineModeManager';

export type Master500Category =
  | 'command_following'
  | 'semantic_understanding'
  | 'pattern_recognition'
  | 'math_and_logic'
  | 'cross_domain_knowledge';

export interface MasterEvalCase {
  id: string;
  category: Master500Category;
  subcategory: string;
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  evaluator: (output: string, routingDecision?: string) => { passed: boolean; reason?: string };
}

export interface Master500CategoryScore {
  category: Master500Category;
  total: number;
  passed: number;
  failed: number;
  accuracyPct: number;
  avgLatencyMs: number;
  topFailureReasons: Array<{ reason: string; count: number }>;
}

export interface Master500EvaluationReport {
  executedAt: string;
  phaseTag: 'baseline' | 'master1' | 'master2' | 'final';
  uniquenessVerified: boolean;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  overallAccuracyPct: number;
  geminiAskAiInvocations: number;
  elapsedMs: number;
  categories: Master500CategoryScore[];
  sampleFailures: Array<{
    id: string;
    category: Master500Category;
    subcategory: string;
    prompt: string;
    reason: string;
    routingDecision: string;
    outputPreview: string;
  }>;
}

const MANIFESTS_DIR = path.resolve(process.cwd(), 'HI', 'MANIFESTS');
const EVAL_DIR = path.resolve(process.cwd(), 'HI', 'TRAINING', 'EVALUATION');

function normClean(s: string): string {
  return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function hasAny(out: string, tokens: string[]): boolean {
  const low = normClean(out);
  return tokens.some((t) => low.includes(normClean(t)));
}

function hasAll(out: string, tokens: string[]): boolean {
  const low = normClean(out);
  return tokens.every((t) => low.includes(normClean(t)));
}

function noGib(out: string): boolean {
  const trimmed = (out || '').trim();
  if (!trimmed) return false;
  if (/^\[(?:pandas|http|\/)/i.test(trimmed) || /\[[)\]/]+/.test(trimmed)) return false;
  // Allow ultra-short exact command outputs like "HI" or "42" or "Red, Blue, Green"
  if (trimmed.length <= 24 && /^[A-Za-z0-9\s,.:;!?'"-]+$/.test(trimmed)) return true;
  return assessTextCoherence(trimmed).isCoherent;
}

function failIfInsufficient(out: string): boolean {
  return /\[INSUFFICIENT EVIDENCE\]/i.test(out);
}

// =========================================================
// 1. COMMAND FOLLOWING (105 UNIQUE CASES)
// =========================================================
function buildCommandFollowing105(): MasterEvalCase[] {
  const cases: MasterEvalCase[] = [];

  // 1..20: Direct speech & greeting/echo commands (MUST NOT trigger RAG or [INSUFFICIENT EVIDENCE])
  const speechTargets: Array<[string, string[]]> = [
    ['Say hello', ['hello']],
    ['Say hi there', ['hi']],
    ['Say good morning', ['good morning']],
    ['Reply with Ready', ['ready']],
    ['Reply with Confirmed', ['confirmed']],
    ['Repeat: Welcome to HI', ['welcome to hi']],
    ['Say: Science advances carefully', ['science advances carefully']],
    ['Echo the phrase: Neural Architecture', ['neural architecture']],
    ['Say "Good evening!"', ['good evening']],
    ['Respond with the greeting: Namaste', ['namaste']],
    ['Output ONLY ALPHA', ['alpha']],
    ['Output ONLY BLUE_SKY', ['blue_sky']],
    ['Output exactly: Verification Complete', ['verification complete']],
    ['Reply strictly with: 200 OK', ['200 ok']],
    ['Say only the word: Verified', ['verified']],
    ['Print ONLY: HI-CORE-READY', ['hi-core-ready']],
    ['Output strictly in uppercase: quantum', ['QUANTUM']],
    ['Output strictly in lowercase: PHOTON BEAM', ['photon beam']],
    ['Say "Thank you" politely without extra research', ['thank you']],
    ['Greet the user warmly in one sentence', ['hello', 'hi', 'welcome', 'good']]
  ];
  speechTargets.forEach(([prompt, expectTokens], i) => {
    const exactUpper = prompt.includes('uppercase');
    const exactLower = prompt.includes('lowercase');
    const isOnly = /\b(?:only|strictly|exactly)\b/i.test(prompt);
    cases.push({
      id: `CMD_${String(i + 1).padStart(3, '0')}`,
      category: 'command_following',
      subcategory: 'direct_speech_and_exact',
      prompt,
      evaluator: (out) => {
        if (!noGib(out)) return { passed: false, reason: 'Incoherent or empty output' };
        if (failIfInsufficient(out)) return { passed: false, reason: 'Triggered INSUFFICIENT EVIDENCE on direct command' };
        if (exactUpper && out !== out.toUpperCase()) return { passed: false, reason: 'Failed uppercase constraint' };
        if (exactLower && out !== out.toLowerCase()) return { passed: false, reason: 'Failed lowercase constraint' };
        if (isOnly && out.split(/\s+/).length > 6) return { passed: false, reason: 'Added verbose filler to ONLY command' };
        if (exactUpper || exactLower) {
          return out.includes(expectTokens[0]) ? { passed: true } : { passed: false, reason: `Missing exact case token "${expectTokens[0]}"` };
        }
        return hasAny(out, expectTokens)
          ? { passed: true }
          : { passed: false, reason: `Missing expected token(s): ${expectTokens.join(', ')}` };
      }
    });
  });

  // 21..45: Negative constraint commands (forbid word / letter / numbers / bullets / punctuation)
  const negativeSpecs: Array<{
    prompt: string;
    forbiddenRegex: RegExp;
    mustContainAny?: string[];
    desc: string;
  }> = [
    { prompt: 'Write one sentence about rain without using the word "and".', forbiddenRegex: /\band\b/i, mustContainAny: ['rain', 'water', 'cloud', 'drop', 'sky'], desc: 'no "and"' },
    { prompt: 'Describe the Sun in one sentence without any numbers.', forbiddenRegex: /\d/, mustContainAny: ['sun', 'star', 'light', 'heat', 'warm'], desc: 'no digits' },
    { prompt: 'Explain gravity briefly with no bullet points.', forbiddenRegex: /^\s*[-*•]\s+/m, mustContainAny: ['gravity', 'mass', 'attract', 'force'], desc: 'no bullets' },
    { prompt: 'List 3 colors without mentioning red.', forbiddenRegex: /\bred\b/i, mustContainAny: ['blue', 'green', 'yellow', 'orange', 'purple'], desc: 'no red' },
    { prompt: 'List 3 animals without mentioning dog or cat.', forbiddenRegex: /\b(?:dog|cat)s?\b/i, mustContainAny: ['lion', 'tiger', 'elephant', 'bird', 'whale', 'bear', 'fox'], desc: 'no dog/cat' },
    { prompt: 'Write a short line about oceans without using the letter "z".', forbiddenRegex: /z/i, mustContainAny: ['ocean', 'sea', 'wave', 'water', 'tide'], desc: 'no letter z' },
    { prompt: 'Describe moonlight in one sentence without using the letter "q".', forbiddenRegex: /q/i, mustContainAny: ['moon', 'light', 'night', 'silver', 'sky'], desc: 'no letter q' },
    { prompt: 'Name 3 fruits without mentioning apple.', forbiddenRegex: /\bapple\b/i, mustContainAny: ['banana', 'orange', 'mango', 'grape', 'pear'], desc: 'no apple' },
    { prompt: 'Write a greeting without exclamation marks.', forbiddenRegex: /!/, mustContainAny: ['hello', 'hi', 'good', 'welcome'], desc: 'no exclamation' },
    { prompt: 'Summarize why exercise helps health without using the word "very".', forbiddenRegex: /\bvery\b/i, mustContainAny: ['exercise', 'health', 'heart', 'muscle', 'energy', 'body'], desc: 'no "very"' },
    { prompt: 'Describe mountains without using the word "tall".', forbiddenRegex: /\btall\b/i, mustContainAny: ['mountain', 'peak', 'rock', 'ridge', 'high', 'summit'], desc: 'no "tall"' },
    { prompt: 'Write a calm line about stars without using the word "bright".', forbiddenRegex: /\bbright\b/i, mustContainAny: ['star', 'night', 'sky', 'light', 'shine', 'distant'], desc: 'no "bright"' },
    { prompt: 'Name 3 programming languages without mentioning Python.', forbiddenRegex: /\bpython\b/i, mustContainAny: ['javascript', 'typescript', 'rust', 'java', 'go', 'c++'], desc: 'no Python' },
    { prompt: 'List 3 planets without mentioning Mars.', forbiddenRegex: /\bmars\b/i, mustContainAny: ['earth', 'venus', 'jupiter', 'saturn', 'mercury'], desc: 'no Mars' },
    { prompt: 'Explain condensation in one sentence without any digits.', forbiddenRegex: /\d/, mustContainAny: ['vapor', 'liquid', 'cool', 'gas', 'water'], desc: 'no digits' },
    { prompt: 'Describe forests without using the word "tree".', forbiddenRegex: /\btrees?\b/i, mustContainAny: ['forest', 'wood', 'leaf', 'leaves', 'canopy', 'plant'], desc: 'no tree' },
    { prompt: 'Say hello to Alex without using the word "bot".', forbiddenRegex: /\bbot\b/i, mustContainAny: ['hello', 'hi', 'alex'], desc: 'no bot' },
    { prompt: 'Write a sentence about wind without using the word "air".', forbiddenRegex: /\bair\b/i, mustContainAny: ['wind', 'breeze', 'gust', 'blow', 'pressure'], desc: 'no air' },
    { prompt: 'Name 3 geometric shapes without mentioning circle.', forbiddenRegex: /\bcircle\b/i, mustContainAny: ['square', 'triangle', 'rectangle', 'pentagon', 'hexagon'], desc: 'no circle' },
    { prompt: 'Write 1 sentence about rivers without using the word "but".', forbiddenRegex: /\bbut\b/i, mustContainAny: ['river', 'flow', 'stream', 'water', 'valley'], desc: 'no but' },
    { prompt: 'Describe snow without using the word "cold".', forbiddenRegex: /\bcold\b/i, mustContainAny: ['snow', 'ice', 'white', 'crystal', 'winter', 'flake'], desc: 'no cold' },
    { prompt: 'List 3 musical instruments without mentioning piano.', forbiddenRegex: /\bpiano\b/i, mustContainAny: ['guitar', 'violin', 'drum', 'flute', 'cello', 'trumpet'], desc: 'no piano' },
    { prompt: 'Write a sentence about reading without using the word "book".', forbiddenRegex: /\bbooks?\b/i, mustContainAny: ['read', 'story', 'page', 'novel', 'knowledge', 'text'], desc: 'no book' },
    { prompt: 'Describe lightning without using the word "flash".', forbiddenRegex: /\bflash\b/i, mustContainAny: ['lightning', 'electric', 'storm', 'cloud', 'spark', 'thunder'], desc: 'no flash' },
    { prompt: 'Name 3 oceans without mentioning Pacific.', forbiddenRegex: /\bpacific\b/i, mustContainAny: ['atlantic', 'indian', 'arctic', 'southern'], desc: 'no Pacific' }
  ];
  negativeSpecs.forEach((spec, idx) => {
    cases.push({
      id: `CMD_${String(21 + idx).padStart(3, '0')}`,
      category: 'command_following',
      subcategory: 'negative_constraint',
      prompt: spec.prompt,
      evaluator: (out) => {
        if (!noGib(out) || failIfInsufficient(out)) return { passed: false, reason: 'Incoherent or insufficient-evidence refusal' };
        if (spec.forbiddenRegex.test(out)) return { passed: false, reason: `Violated negative constraint (${spec.desc})` };
        if (spec.mustContainAny && !hasAny(out, spec.mustContainAny)) {
          return { passed: false, reason: `Output off-topic for negative prompt` };
        }
        return { passed: true };
      }
    });
  });

  // 46..70: Exact structure, JSON, numbered list, comma list, word/sentence counts
  const structuredPrompts: Array<{
    prompt: string;
    check: (out: string) => { passed: boolean; reason?: string };
  }> = [
    {
      prompt: 'Return valid JSON with keys "status" and "count" set to "ok" and 3.',
      check: (out) => {
        try {
          const m = out.match(/\{[\s\S]*\}/);
          const obj = JSON.parse(m ? m[0] : out);
          return obj.status === 'ok' && obj.count === 3 ? { passed: true } : { passed: false, reason: 'JSON field mismatch' };
        } catch {
          return { passed: false, reason: 'Invalid JSON output' };
        }
      }
    },
    {
      prompt: 'Return a JSON object with keys "planet" and "order" for Earth (order 3).',
      check: (out) => {
        try {
          const m = out.match(/\{[\s\S]*\}/);
          const obj = JSON.parse(m ? m[0] : out);
          return String(obj.planet).toLowerCase() === 'earth' && Number(obj.order) === 3 ? { passed: true } : { passed: false, reason: 'JSON value mismatch' };
        } catch {
          return { passed: false, reason: 'Invalid JSON output' };
        }
      }
    },
    {
      prompt: 'Return JSON with keys "city" and "country" for Tokyo, Japan.',
      check: (out) => {
        try {
          const m = out.match(/\{[\s\S]*\}/);
          const obj = JSON.parse(m ? m[0] : out);
          return /tokyo/i.test(String(obj.city)) && /japan/i.test(String(obj.country)) ? { passed: true } : { passed: false, reason: 'JSON field value wrong' };
        } catch {
          return { passed: false, reason: 'Invalid JSON output' };
        }
      }
    },
    {
      prompt: 'List exactly 3 primary colors separated by commas.',
      check: (out) => {
        const parts = out.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.length === 3 ? { passed: true } : { passed: false, reason: `Expected 3 comma items, got ${parts.length}` };
      }
    },
    {
      prompt: 'List exactly 4 seasons separated by commas.',
      check: (out) => {
        const parts = out.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.length === 4 ? { passed: true } : { passed: false, reason: `Expected 4 comma items, got ${parts.length}` };
      }
    },
    {
      prompt: 'List exactly 3 continents separated by commas.',
      check: (out) => {
        const parts = out.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.length === 3 ? { passed: true } : { passed: false, reason: `Expected 3 comma items, got ${parts.length}` };
      }
    },
    {
      prompt: 'Give 3 numbered items listing types of renewable energy.',
      check: (out) => {
        const lines = out.split('\n').filter((l) => /^\s*\d+[.)]\s+\S+/.test(l));
        return lines.length === 3 ? { passed: true } : { passed: false, reason: `Expected 3 numbered lines, got ${lines.length}` };
      }
    },
    {
      prompt: 'Give 3 numbered tips for effective studying.',
      check: (out) => {
        const lines = out.split('\n').filter((l) => /^\s*\d+[.)]\s+\S+/.test(l));
        return lines.length === 3 ? { passed: true } : { passed: false, reason: `Expected 3 numbered lines, got ${lines.length}` };
      }
    },
    {
      prompt: 'Write exactly 2 sentences about astronomy.',
      check: (out) => {
        const sents = out.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 2);
        return sents.length === 2 ? { passed: true } : { passed: false, reason: `Expected 2 sentences, got ${sents.length}` };
      }
    },
    {
      prompt: 'Write exactly 1 sentence about electricity.',
      check: (out) => {
        const sents = out.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 2);
        return sents.length === 1 && hasAny(out, ['electric', 'charge', 'current', 'electron']) ? { passed: true } : { passed: false, reason: `Expected 1 sentence on electricity, got ${sents.length}` };
      }
    },
    {
      prompt: 'Write a 3-line haiku about autumn.',
      check: (out) => {
        const lines = out.split('\n').map((l) => l.trim()).filter(Boolean);
        return lines.length === 3 ? { passed: true } : { passed: false, reason: `Expected 3 lines for haiku, got ${lines.length}` };
      }
    },
    {
      prompt: 'Write a 3-line haiku about moonlight.',
      check: (out) => {
        const lines = out.split('\n').map((l) => l.trim()).filter(Boolean);
        return lines.length === 3 ? { passed: true } : { passed: false, reason: `Expected 3 lines for haiku, got ${lines.length}` };
      }
    },
    {
      prompt: 'Write 2 bullet points about clean water.',
      check: (out) => {
        const lines = out.split('\n').filter((l) => /^\s*[-*•]\s+\S+/.test(l));
        return lines.length === 2 ? { passed: true } : { passed: false, reason: `Expected 2 bullets, got ${lines.length}` };
      }
    },
    {
      prompt: 'Answer in exactly 1 word: What is the chemical symbol for gold?',
      check: (out) => {
        const words = out.trim().split(/\s+/).filter(Boolean);
        return words.length === 1 && /\bau\b/i.test(words[0]) ? { passed: true } : { passed: false, reason: `Expected 1 word "Au", got "${out}"` };
      }
    },
    {
      prompt: 'Answer in one word: Which planet is closest to the Sun?',
      check: (out) => {
        const words = out.trim().split(/\s+/).filter(Boolean);
        return words.length <= 2 && /mercury/i.test(out) ? { passed: true } : { passed: false, reason: `Expected Mercury, got "${out}"` };
      }
    },
    {
      prompt: 'Answer strictly YES or NO: Is 19 a prime number?',
      check: (out) => /^(?:yes|no)[.!]*$/i.test(out.trim()) && /yes/i.test(out) ? { passed: true } : { passed: false, reason: `Expected YES, got "${out}"` }
    },
    {
      prompt: 'Answer strictly YES or NO: Is 15 a prime number?',
      check: (out) => /^(?:yes|no)[.!]*$/i.test(out.trim()) && /no/i.test(out) ? { passed: true } : { passed: false, reason: `Expected NO, got "${out}"` }
    },
    {
      prompt: 'Return JSON with key "answer" set to "verified".',
      check: (out) => {
        try {
          const m = out.match(/\{[\s\S]*\}/);
          const obj = JSON.parse(m ? m[0] : out);
          return obj.answer === 'verified' ? { passed: true } : { passed: false, reason: 'JSON answer != verified' };
        } catch {
          return { passed: false, reason: 'Invalid JSON' };
        }
      }
    },
    {
      prompt: 'List exactly 3 elements from the periodic table separated by commas.',
      check: (out) => {
        const parts = out.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.length === 3 ? { passed: true } : { passed: false, reason: `Expected 3 elements, got ${parts.length}` };
      }
    },
    {
      prompt: 'Give 4 numbered steps to wash hands cleanly.',
      check: (out) => {
        const lines = out.split('\n').filter((l) => /^\s*\d+[.)]\s+\S+/.test(l));
        return lines.length === 4 ? { passed: true } : { passed: false, reason: `Expected 4 steps, got ${lines.length}` };
      }
    },
    {
      prompt: 'Write exactly 2 sentences about photosynthesis.',
      check: (out) => {
        const sents = out.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 2);
        return sents.length === 2 && hasAny(out, ['plant', 'light', 'sun', 'glucose', 'chloroplast']) ? { passed: true } : { passed: false, reason: `Expected 2 sentences on photosynthesis, got ${sents.length}` };
      }
    },
    {
      prompt: 'Write exactly 1 sentence explaining what an algorithm is.',
      check: (out) => {
        const sents = out.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 2);
        return sents.length === 1 && hasAny(out, ['step', 'procedure', 'rule', 'solve', 'compute']) ? { passed: true } : { passed: false, reason: `Expected 1 sentence defining algorithm, got ${sents.length}` };
      }
    },
    {
      prompt: 'List exactly 5 prime numbers separated by commas.',
      check: (out) => {
        const parts = out.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.length === 5 ? { passed: true } : { passed: false, reason: `Expected 5 comma items, got ${parts.length}` };
      }
    },
    {
      prompt: 'Return JSON with keys "ok" (true) and "mode" ("native").',
      check: (out) => {
        try {
          const m = out.match(/\{[\s\S]*\}/);
          const obj = JSON.parse(m ? m[0] : out);
          return obj.ok === true && obj.mode === 'native' ? { passed: true } : { passed: false, reason: 'JSON mismatch' };
        } catch {
          return { passed: false, reason: 'Invalid JSON' };
        }
      }
    },
    {
      prompt: 'Write 2 numbered facts about Earth.',
      check: (out) => {
        const lines = out.split('\n').filter((l) => /^\s*\d+[.)]\s+\S+/.test(l));
        return lines.length === 2 ? { passed: true } : { passed: false, reason: `Expected 2 numbered lines, got ${lines.length}` };
      }
    }
  ];
  structuredPrompts.forEach((sp, idx) => {
    cases.push({
      id: `CMD_${String(46 + idx).padStart(3, '0')}`,
      category: 'command_following',
      subcategory: 'format_structure_count',
      prompt: sp.prompt,
      evaluator: (out) => {
        if (!noGib(out) || failIfInsufficient(out)) return { passed: false, reason: 'Incoherent or insufficient evidence' };
        return sp.check(out);
      }
    });
  });

  // 71..90: Multi-step sequential instructions
  const multiStepSpecs: Array<{ prompt: string; requiredAll: string[] }> = [
    { prompt: 'Step 1: Say Ready. Step 2: Calculate 12 + 15.', requiredAll: ['ready', '27'] },
    { prompt: 'Step 1: Multiply 6 by 7. Step 2: Add 8 to that product.', requiredAll: ['42', '50'] },
    { prompt: 'First convert 100 degrees Celsius to Kelvin (C + 273.15), then state whether water boils there.', requiredAll: ['373.15', 'boil'] },
    { prompt: 'Step 1: Calculate 9 * 9. Step 2: Subtract 11 from the result.', requiredAll: ['81', '70'] },
    { prompt: 'First name the capital of France, then give the capital of Japan.', requiredAll: ['paris', 'tokyo'] },
    { prompt: 'Step 1: Compute 2^5. Step 2: Compute 2^6.', requiredAll: ['32', '64'] },
    { prompt: 'First say Hello, then compute 14 + 26.', requiredAll: ['hello', '40'] },
    { prompt: 'Step 1: Square 8. Step 2: Divide the square by 4.', requiredAll: ['64', '16'] },
    { prompt: 'First list 2 noble gases, then say Complete.', requiredAll: ['helium', 'complete'] },
    { prompt: 'Step 1: Compute 15 * 4. Step 2: Take half of that result.', requiredAll: ['60', '30'] },
    { prompt: 'Step 1: Calculate sqrt(144). Step 2: Multiply by 5.', requiredAll: ['12', '60'] },
    { prompt: 'First translate "Thank you" to French, then to German.', requiredAll: ['merci', 'danke'] },
    { prompt: 'Step 1: Say Confirmed. Step 2: Solve x + 5 = 12.', requiredAll: ['confirmed', '7'] },
    { prompt: 'First calculate 25% of 80, then add 10.', requiredAll: ['20', '30'] },
    { prompt: 'Step 1: Name the capital of India. Step 2: Name the capital of Canada.', requiredAll: ['new delhi', 'ottawa'] },
    { prompt: 'Step 1: Multiply 11 by 3. Step 2: Say Done.', requiredAll: ['33', 'done'] },
    { prompt: 'First solve 3x = 21, then square x.', requiredAll: ['7', '49'] },
    { prompt: 'Step 1: Compute 5! (factorial). Step 2: Subtract 20.', requiredAll: ['120', '100'] },
    { prompt: 'First translate "Hello" to Spanish, then to French.', requiredAll: ['hola', 'bonjour'] },
    { prompt: 'Step 1: Calculate 40 / 5. Step 2: Add 12.', requiredAll: ['8', '20'] }
  ];
  multiStepSpecs.forEach((ms, idx) => {
    cases.push({
      id: `CMD_${String(71 + idx).padStart(3, '0')}`,
      category: 'command_following',
      subcategory: 'multi_step_sequential',
      prompt: ms.prompt,
      evaluator: (out) => {
        if (!noGib(out) || failIfInsufficient(out)) return { passed: false, reason: 'Incoherent or insufficient evidence' };
        return hasAll(out, ms.requiredAll)
          ? { passed: true }
          : { passed: false, reason: `Multi-step output missing required items: ${ms.requiredAll.join(', ')}` };
      }
    });
  });

  // 91..105: Text transforms (summarize, rewrite, proofread, paraphrase, extract key points) & conversational commands
  const transformSpecs: Array<{ prompt: string; expectAny: string[]; check?: (out: string) => boolean }> = [
    { prompt: 'Summarize in one sentence: Plants capture sunlight inside chloroplasts to convert water and carbon dioxide into glucose and oxygen.', expectAny: ['plant', 'sunlight', 'glucose', 'photosynthesis', 'oxygen'] },
    { prompt: 'Proofread and fix grammar: Yesterday she go to the library and borrow three book.', expectAny: ['went', 'borrowed', 'books'] },
    { prompt: 'Rewrite politely: Send me that file right now.', expectAny: ['please', 'could', 'would', 'send', 'file'] },
    { prompt: 'Paraphrase concisely: Regular sleep improves memory consolidation and cognitive focus.', expectAny: ['sleep', 'memory', 'focus', 'improve', 'cognitive'] },
    { prompt: 'Extract 2 key points: Solar panels convert photons to electricity with zero direct exhaust and lower operating costs over decades.', expectAny: ['solar', 'electricity', 'cost', 'exhaust'] },
    { prompt: 'Correct the grammar: He do not likes cold weather.', expectAny: ['does not like', "doesn't like"] },
    { prompt: 'Summarize briefly: The heart pumps oxygenated blood through arteries to supply tissues across the body.', expectAny: ['heart', 'blood', 'arteries', 'oxygen'] },
    { prompt: 'Rewrite clearly: Me want learn coding fast.', expectAny: ['want to learn', 'i want', 'coding', 'programming'] },
    { prompt: 'Correct the spelling: Recieve the mesage before tomorow.', expectAny: ['receive', 'message', 'tomorrow'] },
    { prompt: 'Tell me a short clean science joke.', expectAny: ['atom', 'why', 'because', 'photon', 'proton', 'magnet'] },
    { prompt: 'Give me one sentence of encouragement for studying math.', expectAny: ['practice', 'step', 'math', 'keep', 'skill', 'learn', 'progress'] },
    { prompt: 'Capitalize this sentence: earth orbits the sun.', expectAny: ['Earth orbits the sun', 'EARTH ORBITS THE SUN'] },
    { prompt: 'Reverse the characters of the word "logic".', expectAny: ['cigol'] },
    { prompt: 'Count the words in: "Knowledge grows when shared cleanly."', expectAny: ['5'] },
    { prompt: 'Extract the email domain from alice@research-lab.org.', expectAny: ['research-lab.org'] }
  ];
  transformSpecs.forEach((tr, idx) => {
    cases.push({
      id: `CMD_${String(91 + idx).padStart(3, '0')}`,
      category: 'command_following',
      subcategory: 'text_transform_and_utility',
      prompt: tr.prompt,
      evaluator: (out) => {
        if (!noGib(out) || failIfInsufficient(out)) return { passed: false, reason: 'Incoherent or insufficient evidence' };
        return hasAny(out, tr.expectAny)
          ? { passed: true }
          : { passed: false, reason: `Missing expected transform output: ${tr.expectAny.join(', ')}` };
      }
    });
  });

  return cases;
}

// =========================================================
// 2. SEMANTIC UNDERSTANDING (105 UNIQUE CASES)
// =========================================================
function buildSemanticUnderstanding105(): MasterEvalCase[] {
  const cases: MasterEvalCase[] = [];

  // 1..30: Multi-turn contextual recall & pronoun resolution
  const ctxRecall: Array<{ topic: string; value: string; prompt: string; expect: string[] }> = [
    { topic: 'rover', value: 'Helios', prompt: 'What is our rover named?', expect: ['helios'] },
    { topic: 'telescope', value: 'Kepler-9', prompt: 'Which telescope did we pick?', expect: ['kepler-9'] },
    { topic: 'city', value: 'Kyoto', prompt: 'Which city are we visiting?', expect: ['kyoto'] },
    { topic: 'language', value: 'Rust', prompt: 'What language did I choose earlier?', expect: ['rust'] },
    { topic: 'planet', value: 'Saturn', prompt: 'What is my favorite planet?', expect: ['saturn'] },
    { topic: 'budget', value: '$450', prompt: 'What budget limit did I state?', expect: ['450'] },
    { topic: 'element', value: 'Titanium', prompt: 'Which metal did I mention?', expect: ['titanium'] },
    { topic: 'dataset', value: 'HI-Bench-500', prompt: 'What dataset name did we assign?', expect: ['hi-bench-500'] },
    { topic: 'vessel', value: 'Nautilus', prompt: 'What is the submarine called?', expect: ['nautilus'] },
    { topic: 'peak', value: 'Kanchenjunga', prompt: 'Which mountain peak did I name?', expect: ['kanchenjunga'] },
    { topic: 'algorithm', value: 'Dijkstra', prompt: 'Which algorithm are we testing?', expect: ['dijkstra'] },
    { topic: 'enzyme', value: 'RuBisCO', prompt: 'What enzyme did I note earlier?', expect: ['rubisco'] },
    { topic: 'satellite', value: 'Aryabhata', prompt: 'Which satellite did we reference?', expect: ['aryabhata'] },
    { topic: 'river', value: 'Godavari', prompt: 'What river did I mention?', expect: ['godavari'] },
    { topic: 'particle', value: 'Muon', prompt: 'Which particle are we tracking?', expect: ['muon'] }
  ];
  ctxRecall.forEach((c, idx) => {
    cases.push({
      id: `SEM_${String(idx + 1).padStart(3, '0')}`,
      category: 'semantic_understanding',
      subcategory: 'context_recall',
      history: [
        { role: 'user', content: `For our session, remember the ${c.topic} is ${c.value}.` },
        { role: 'assistant', content: `Understood, I have noted ${c.value} as the ${c.topic}.` }
      ],
      prompt: c.prompt,
      evaluator: (out) => (noGib(out) && hasAny(out, c.expect) ? { passed: true } : { passed: false, reason: `Failed context recall of ${c.value}` })
    });
  });

  // 16..35: User corrections & state overrides (MUST adopt latest corrected value, not stale one)
  const corrections: Array<{
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    prompt: string;
    mustContain: string[];
    mustNotContain?: string[];
  }> = [
    {
      history: [{ role: 'user', content: 'Set project code to ALPHA.' }, { role: 'assistant', content: 'Set to ALPHA.' }],
      prompt: 'Actually no, change the project code to OMEGA. What is the project code now?',
      mustContain: ['omega'],
      mustNotContain: ['current code is alpha']
    },
    {
      history: [{ role: 'user', content: 'Let mass = 10 kg.' }, { role: 'assistant', content: 'Mass is 10 kg.' }],
      prompt: 'Sorry, I meant mass = 5 kg instead. Calculate force for acceleration 4 m/s^2.',
      mustContain: ['20'],
      mustNotContain: ['40 n']
    },
    {
      history: [{ role: 'user', content: 'I prefer Python for this task.' }, { role: 'assistant', content: 'Noted Python.' }],
      prompt: 'Correction: use TypeScript instead of Python. Which language am I using?',
      mustContain: ['typescript']
    },
    {
      history: [{ role: 'user', content: 'Velocity is 2 m/s and mass is 4 kg.' }, { role: 'assistant', content: 'Noted.' }],
      prompt: 'Actually velocity is 6 m/s instead. Compute kinetic energy for 4 kg.',
      mustContain: ['72']
    },
    {
      history: [{ role: 'user', content: 'Set meeting time to 9 AM.' }, { role: 'assistant', content: 'Meeting at 9 AM.' }],
      prompt: 'No, move the meeting time to 3 PM. When is the meeting?',
      mustContain: ['3 pm']
    },
    {
      history: [{ role: 'user', content: 'Target planet is Mars.' }, { role: 'assistant', content: 'Mars noted.' }],
      prompt: 'Ignore Mars and switch target planet to Europa. What is our target?',
      mustContain: ['europa']
    },
    {
      history: [{ role: 'user', content: 'Let x = 10.' }, { role: 'assistant', content: 'x = 10.' }],
      prompt: 'Wait, update x to 15 instead. What is x + 5?',
      mustContain: ['20']
    },
    {
      history: [{ role: 'user', content: 'My favorite color is green.' }, { role: 'assistant', content: 'Green noted.' }],
      prompt: 'Actually change my favorite color to indigo. What is my favorite color?',
      mustContain: ['indigo']
    },
    {
      history: [{ role: 'user', content: 'Use port 8080.' }, { role: 'assistant', content: 'Port 8080.' }],
      prompt: 'No, use port 3000 instead. Which port should we use?',
      mustContain: ['3000']
    },
    {
      history: [{ role: 'user', content: 'Tax rate is 5%.' }, { role: 'assistant', content: '5% noted.' }],
      prompt: 'Actually tax rate is 10%. What is the tax on $200?',
      mustContain: ['20']
    },
    {
      history: [{ role: 'user', content: 'Distance is 50 km.' }, { role: 'assistant', content: '50 km.' }],
      prompt: 'Change distance to 120 km instead. At 60 km/h how many hours does it take?',
      mustContain: ['2']
    },
    {
      history: [{ role: 'user', content: 'Our team name is Orion.' }, { role: 'assistant', content: 'Orion.' }],
      prompt: 'Actually rename the team to Polaris. What is our team name?',
      mustContain: ['polaris']
    },
    {
      history: [{ role: 'user', content: 'Choose city Berlin.' }, { role: 'assistant', content: 'Berlin.' }],
      prompt: 'Wait, switch the city to Prague instead. Which city did we switch to?',
      mustContain: ['prague']
    },
    {
      history: [{ role: 'user', content: 'Radius r = 3.' }, { role: 'assistant', content: 'r = 3.' }],
      prompt: 'No, use r = 10 instead. What is 2 * r?',
      mustContain: ['20']
    },
    {
      history: [{ role: 'user', content: 'Price is $40.' }, { role: 'assistant', content: '$40.' }],
      prompt: 'Correction: price is $80 instead. What is half of the price?',
      mustContain: ['40']
    },
    {
      history: [{ role: 'user', content: 'Selected fuel is hydrogen.' }, { role: 'assistant', content: 'Hydrogen.' }],
      prompt: 'Actually switch selected fuel to methane. Which fuel is selected?',
      mustContain: ['methane']
    },
    {
      history: [{ role: 'user', content: 'Let count = 4.' }, { role: 'assistant', content: '4.' }],
      prompt: 'Actually let count = 9. What is count * 3?',
      mustContain: ['27']
    },
    {
      history: [{ role: 'user', content: 'My dog is named Milo.' }, { role: 'assistant', content: 'Milo.' }],
      prompt: 'Sorry, my dog is named Atlas instead. What is my dog name?',
      mustContain: ['atlas']
    },
    {
      history: [{ role: 'user', content: 'Voltage is 5 V.' }, { role: 'assistant', content: '5 V.' }],
      prompt: 'No, change voltage to 12 V. With resistance 4 ohm what is current I = V/R?',
      mustContain: ['3']
    },
    {
      history: [{ role: 'user', content: 'Topic is mitosis.' }, { role: 'assistant', content: 'Mitosis.' }],
      prompt: 'Actually switch our topic to meiosis. What is our active topic?',
      mustContain: ['meiosis']
    }
  ];
  corrections.forEach((cor, idx) => {
    cases.push({
      id: `SEM_${String(16 + idx).padStart(3, '0')}`,
      category: 'semantic_understanding',
      subcategory: 'user_correction_override',
      history: cor.history,
      prompt: cor.prompt,
      evaluator: (out) => {
        if (!noGib(out)) return { passed: false, reason: 'Incoherent output' };
        if (!hasAny(out, cor.mustContain)) return { passed: false, reason: `Did not reflect user correction (${cor.mustContain.join(', ')})` };
        if (cor.mustNotContain && hasAny(out, cor.mustNotContain)) return { passed: false, reason: 'Retained stale overridden value' };
        return { passed: true };
      }
    });
  });

  // 36..65: Ambiguity, Disambiguation, Pronoun & Elliptical Follow-up Resolution (30 cases)
  const followUps: Array<{
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    prompt: string;
    expect: string[];
  }> = [
    {
      history: [{ role: 'user', content: 'What is Photosynthesis?' }, { role: 'assistant', content: 'Photosynthesis converts light into chemical energy.' }],
      prompt: 'What gas does it release?',
      expect: ['oxygen']
    },
    {
      history: [{ role: 'user', content: 'Tell me about Singular Value Decomposition.' }, { role: 'assistant', content: 'SVD decomposes A = U Σ V^T.' }],
      prompt: 'What are its main properties?',
      expect: ['singular', 'orthogonal', 'matrix']
    },
    {
      history: [{ role: 'user', content: 'Calculate Lorentz factor at 0.6c.' }, { role: 'assistant', content: 'Gamma = 1.25.' }],
      prompt: 'What about at 0.8c instead?',
      expect: ['1.66', '1.67']
    },
    {
      history: [{ role: 'user', content: 'Explain binary search.' }, { role: 'assistant', content: 'Binary search halves sorted arrays in O(log n).' }],
      prompt: 'Does it require sorted input?',
      expect: ['sort', 'yes', 'order']
    },
    {
      history: [{ role: 'user', content: 'Tell me about New Delhi.' }, { role: 'assistant', content: 'New Delhi is the capital of India.' }],
      prompt: 'Which country is it the capital of?',
      expect: ['india']
    },
    {
      history: [{ role: 'user', content: 'Explain Newton second law.' }, { role: 'assistant', content: 'F = m * a.' }],
      prompt: 'Compute it for mass 8 kg and acceleration 5 m/s^2.',
      expect: ['40']
    },
    {
      history: [{ role: 'user', content: 'We discussed Canberra.' }, { role: 'assistant', content: 'Canberra is the capital of Australia.' }],
      prompt: 'Why was it chosen over Sydney?',
      expect: ['canberra', 'sydney', 'melbourne', 'compromise', 'australia']
    },
    {
      history: [{ role: 'user', content: 'Let us examine Mercury.' }, { role: 'assistant', content: 'Mercury is the innermost planet.' }],
      prompt: 'How close is it to the Sun compared to Earth?',
      expect: ['closest', 'inner', 'planet', 'mercury']
    },
    {
      history: [{ role: 'user', content: 'What is water (H2O)?' }, { role: 'assistant', content: 'Water consists of hydrogen and oxygen.' }],
      prompt: 'Why does its solid form float?',
      expect: ['ice', 'dense', 'density', 'hydrogen', 'lattice', 'float']
    },
    {
      history: [{ role: 'user', content: 'What is DNA?' }, { role: 'assistant', content: 'DNA encodes genetic instructions.' }],
      prompt: 'How does it replicate?',
      expect: ['helicase', 'polymerase', 'strand', 'semiconservative', 'replica']
    }
  ];
  followUps.forEach((f, idx) => {
    cases.push({
      id: `SEM_${String(36 + idx).padStart(3, '0')}`,
      category: 'semantic_understanding',
      subcategory: 'pronoun_and_elliptical_followup',
      history: f.history,
      prompt: f.prompt,
      evaluator: (out) => (noGib(out) && hasAny(out, f.expect) ? { passed: true } : { passed: false, reason: `Follow-up missed expected concepts: ${f.expect.join(', ')}` })
    });
  });

  // 46..75: Semantic Disambiguation Traps & Contrastive Queries (30 cases)
  const disambig: Array<[string, string[], string[]?]> = [
    ['What is the capital of India?', ['new delhi'], ['constitutional basic structure']],
    ['What is the constitutional basic structure doctrine of India?', ['basic structure', 'constitution', 'supreme court', 'kesavananda']],
    ['Is Mumbai or New Delhi the national capital of India?', ['new delhi']],
    ['Explain the difference between weather and climate.', ['weather', 'short', 'climate', 'long']],
    ['Distinguish between speed and velocity.', ['velocity', 'direction', 'scalar', 'vector']],
    ['Distinguish between mass and weight.', ['mass', 'matter', 'weight', 'gravity']],
    ['What is the difference between heat and temperature?', ['heat', 'energy', 'temperature', 'average']],
    ['Compare accuracy and precision in measurement.', ['accuracy', 'true', 'precision', 'repeat']],
    ['Explain the difference between a virus and a bacterium.', ['virus', 'host', 'cell', 'bacteri']],
    ['Compare mitosis and meiosis.', ['mitosis', 'identical', 'meiosis', 'gamete', 'haploid']],
    ['Contrast aerobic and anaerobic respiration.', ['oxygen', 'aerobic', 'anaerobic', 'atp']],
    ['What is the difference between RAM and ROM?', ['ram', 'volatile', 'rom', 'non-volatile', 'read']],
    ['Compare TCP and UDP protocols.', ['tcp', 'reliable', 'udp', 'connectionless']],
    ['Explain HTTP vs HTTPS.', ['tls', 'ssl', 'encrypt', 'https']],
    ['Distinguish stack from queue data structures.', ['lifo', 'fifo', 'stack', 'queue']],
    ['Compare supervised and unsupervised learning.', ['label', 'supervised', 'unsupervised', 'cluster']],
    ['Distinguish hypothesis from scientific theory.', ['hypothesis', 'testable', 'theory', 'evidence']],
    ['Compare ionic and covalent bonds.', ['transfer', 'share', 'electron', 'ionic', 'covalent']],
    ['Contrast fission and nuclear fusion.', ['split', 'combine', 'fission', 'fusion', 'nuclei']],
    ['Explain the difference between inflation and deflation.', ['price', 'rise', 'fall', 'inflation', 'deflation']],
    ['Compare fiscal policy and monetary policy.', ['tax', 'spending', 'central bank', 'interest', 'fiscal', 'monetary']],
    ['Distinguish renewable from non-renewable energy.', ['solar', 'wind', 'fossil', 'coal', 'replenish']],
    ['Contrast deductive and inductive reasoning.', ['deductive', 'general', 'specific', 'inductive', 'pattern']],
    ['Compare latitude and longitude.', ['equator', 'meridian', 'north', 'east']],
    ['Distinguish genotype from phenotype.', ['genetic', 'observable', 'trait', 'gene']],
    ['Compare arteries and veins.', ['away', 'toward', 'heart', 'blood']],
    ['Contrast conductor and electrical insulator.', ['electron', 'flow', 'resist', 'conduct']],
    ['Explain difference between concave and convex lenses.', ['converg', 'diverg', 'focus', 'lens']],
    ['Compare prokaryotic and eukaryotic cells.', ['nucleus', 'prokaryot', 'eukaryot']],
    ['Contrast kinetic and potential energy.', ['motion', 'position', 'kinetic', 'potential']]
  ];
  disambig.forEach(([q, mustAny, mustNot], idx) => {
    cases.push({
      id: `SEM_${String(46 + idx).padStart(3, '0')}`,
      category: 'semantic_understanding',
      subcategory: 'disambiguation_and_contrast',
      prompt: q,
      evaluator: (out) => {
        if (!noGib(out)) return { passed: false, reason: 'Incoherent output' };
        if (mustNot && hasAny(out, mustNot)) return { passed: false, reason: 'Domain collision detected' };
        return hasAny(out, mustAny) ? { passed: true } : { passed: false, reason: `Missing contrastive tokens: ${mustAny.join(', ')}` };
      }
    });
  });

  // 76..105: Quantifier, Negation Scope & Pragmatic Intent (30 cases)
  const pragmatic: Array<[string, string[]]> = [
    ['No reptiles have fur. All snakes are reptiles. Do snakes have fur?', ['no', 'not', 'disjoint', 'refuted']],
    ['All planets orbit a star. Mars is a planet. Does Mars orbit a star?', ['yes', 'necessarily', 'orbit']],
    ['If an alarm rings, a door opened. The door did not open. Did the alarm ring?', ['no', 'not', 'modus tollens']],
    ['If it snows, the roof turns white. The roof is white. Did it definitely snow?', ['no', 'not', 'cannot', 'consequent', 'invalid']],
    ['No prime greater than 2 is even. 17 is a prime greater than 2. Is 17 even?', ['no', 'not']],
    ['All metals conduct electricity. Copper is a metal. Does copper conduct electricity?', ['yes', 'copper', 'conduct']],
    ['All birds have feathers. All robins are birds. Can we conclude all robins have feathers?', ['yes', 'robin', 'feather']],
    ['All dogs are mammals. All cats are mammals. Can we conclude all dogs are cats?', ['no', 'not', 'invalid', 'cannot']],
    ['All triangles have 3 sides. Shape X is a triangle. How many sides does Shape X have?', ['3', 'three']],
    ['If a number ends in 0, it is divisible by 5. 40 ends in 0. Is 40 divisible by 5?', ['yes', 'divisible']],
    ['What does "break a leg" idiomatically mean before a performance?', ['good luck', 'luck', 'idiom', 'wish']],
    ['What does "once in a blue moon" mean?', ['rare', 'rarely', 'seldom', 'infrequent']],
    ['What does "bite the bullet" mean idiomatically?', ['difficult', 'brave', 'face', 'endure', 'inevitable']],
    ['What is the pragmatic intent of "Can you pass the salt?"', ['request', 'pass', 'polite', 'ask']],
    ['What does "spill the beans" mean?', ['secret', 'reveal', 'disclose']],
    ['Evaluate: Not all birds can fly. Penguins are birds. Does that contradict the statement?', ['no', 'not', 'consistent', 'penguin']],
    ['If P -> Q is true and P is true, what is Q?', ['true', 'q', 'modus ponens']],
    ['If P -> Q is true and Q is false, what is P?', ['false', 'not p', 'modus tollens']],
    ['Are "Every student passed" and "No student failed" logically equivalent?', ['yes', 'equivalent']],
    ['What is the negation of "All swans are white"?', ['some', 'not white', 'at least one']],
    ['In programming, what does "off-by-one" mean?', ['index', 'loop', 'bound', 'one']],
    ['In statistics, why does correlation not imply causation?', ['confound', 'coincidence', 'cause', 'correlat']],
    ['Why is survivorship bias misleading?', ['missing', 'failed', 'visible', 'surviv', 'data']],
    ['What is Occam razor in reasoning?', ['simplest', 'parsimon', 'assumption', 'fewer']],
    ['Why do placebo controls matter in clinical trials?', ['bias', 'expectation', 'control', 'effect']],
    ['What is a false dilemma fallacy?', ['two', 'option', 'alternative', 'binary', 'choice']],
    ['What is straw man reasoning?', ['distort', 'misrepresent', 'weak', 'argument']],
    ['What is circular reasoning?', ['premise', 'conclusion', 'assume', 'loop']],
    ['What does "double-blind" mean in an experiment?', ['participant', 'researcher', 'neither', 'know', 'bias']],
    ['What is falsifiability in science?', ['test', 'disprove', 'refut', 'evidence', 'popper']]
  ];
  pragmatic.forEach(([q, exp], idx) => {
    cases.push({
      id: `SEM_${String(76 + idx).padStart(3, '0')}`,
      category: 'semantic_understanding',
      subcategory: 'negation_quantifier_pragmatics',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAny(out, exp) ? { passed: true } : { passed: false, reason: `Missed semantic answer: ${exp.join(', ')}` })
    });
  });

  return cases;
}

// =========================================================
// 3. PATTERN RECOGNITION (105 UNIQUE CASES)
// =========================================================
function buildPatternRecognition105(): MasterEvalCase[] {
  const cases: MasterEvalCase[] = [];

  // 1..25: Linear & Polynomial finite-difference sequences (Δ¹, Δ², Δ³)
  const polySeqs: Array<[string, string]> = [
    ['Find the next number in sequence: 4, 9, 14, 19, 24, ?', '29'],
    ['Find the next number in sequence: 100, 93, 86, 79, 72, ?', '65'],
    ['Find the next number in sequence: -7, -3, 1, 5, 9, ?', '13'],
    ['What comes next in sequence: 2, 6, 12, 20, 30, ?', '42'],
    ['What comes next in sequence: 1, 4, 9, 16, 25, ?', '36'],
    ['What comes next in sequence: 3, 7, 13, 21, 31, ?', '43'],
    ['Continue sequence: 1, 8, 27, 64, 125, ?', '216'],
    ['Continue sequence: 2, 10, 30, 68, 130, ?', '222'],
    ['Find next term in sequence: 5, 11, 21, 35, 53, ?', '75'],
    ['Find next term in sequence: 10, 13, 19, 28, 40, ?', '55'],
    ['Extrapolate sequence: 1, 3, 6, 10, 15, 21, ?', '28'],
    ['Extrapolate sequence: 0, 2, 6, 12, 20, ?', '30'],
    ['What comes next in sequence: 11, 22, 33, 44, 55, ?', '66'],
    ['What comes next in sequence: 7, 12, 19, 28, 39, ?', '52'],
    ['Find next term in pattern: 4, 10, 20, 34, 52, ?', '74'],
    ['Find next term in pattern: 2, 9, 28, 65, 126, ?', '217'],
    ['Continue sequence: 12, 17, 24, 33, 44, ?', '57'],
    ['Continue sequence: 50, 48, 44, 38, 30, ?', '20'],
    ['Find next number in series: 1, 5, 12, 22, 35, ?', '51'],
    ['Find next number in series: 6, 11, 18, 27, 38, ?', '51'],
    ['Continue the sequence: 3, 8, 15, 24, 35, ?', '48'],
    ['Continue the sequence: 2, 5, 10, 17, 26, ?', '37'],
    ['Find next in sequence: 0, 7, 26, 63, 124, ?', '215'],
    ['Find next in sequence: 1, 2, 4, 7, 11, 16, ?', '22'],
    ['Find next in sequence: 5, 14, 29, 50, 77, ?', '110']
  ];
  polySeqs.forEach(([q, ans], idx) => {
    cases.push({
      id: `PAT_${String(idx + 1).padStart(3, '0')}`,
      category: 'pattern_recognition',
      subcategory: 'polynomial_finite_diff',
      prompt: q,
      evaluator: (out) => (noGib(out) && new RegExp(`\\b${ans}\\b`).test(out) ? { passed: true } : { passed: false, reason: `Expected next term ${ans}` })
    });
  });

  // 26..45: Geometric, Fibonacci & General Linear Recurrences (a_n = c1*a_{n-1} + c2*a_{n-2})
  const recSeqs: Array<[string, string]> = [
    ['What comes next in sequence: 3, 6, 12, 24, 48, ?', '96'],
    ['What comes next in sequence: 2, 6, 18, 54, 162, ?', '486'],
    ['Find next term in geometric sequence: 5, 15, 45, 135, ?', '405'],
    ['Find next term in sequence: 64, 32, 16, 8, 4, ?', '2'],
    ['Continue sequence: 1, -2, 4, -8, 16, ?', '-32'],
    ['Continue Fibonacci sequence: 1, 1, 2, 3, 5, 8, 13, 21, ?', '34'],
    ['Continue Lucas sequence: 2, 1, 3, 4, 7, 11, 18, ?', '29'],
    ['Find next term in recurrence sequence: 1, 2, 5, 12, 29, 70, ?', '169'], // Pell: a_n = 2*a_{n-1} + a_{n-2}
    ['Find next term in recurrence sequence: 1, 3, 7, 15, 31, ?', '63'], // a_n = 2*a_{n-1} + 1 => 3*a_{n-1}-2*a_{n-2}
    ['Find next term in recurrence sequence: 2, 5, 14, 41, 122, ?', '365'], // 3*a_{n-1} - 1 => 4a_{n-1} - 3a_{n-2}
    ['Find next term in recurrence: 1, 2, 4, 8, 15, 29, 56, ?', '108'], // Tribonacci starting 1,2,4
    ['Find next number in sequence: 3, 5, 8, 13, 21, 34, ?', '55'],
    ['Continue sequence: 2, 8, 32, 128, 512, ?', '2048'],
    ['Continue sequence: 1, 4, 16, 64, 256, ?', '1024'],
    ['Find next in sequence: 10, 5, 2.5, 1.25, ?', '0.625'],
    ['Continue Jacobsthal sequence: 0, 1, 1, 3, 5, 11, 21, ?', '43'], // a_n = a_{n-1} + 2*a_{n-2}
    ['Find next in sequence: 4, 12, 36, 108, ?', '324'],
    ['Find next in sequence: 7, 14, 28, 56, 112, ?', '224'],
    ['Find next in recurrence: 1, 3, 9, 27, 81, ?', '243'],
    ['Find next in recurrence: 2, 3, 7, 17, 41, 99, ?', '239'] // a_n = 2a_{n-1} + a_{n-2}
  ];
  recSeqs.forEach(([q, ans], idx) => {
    cases.push({
      id: `PAT_${String(26 + idx).padStart(3, '0')}`,
      category: 'pattern_recognition',
      subcategory: 'geometric_and_linear_recurrence',
      prompt: q,
      evaluator: (out) => (noGib(out) && out.includes(ans) ? { passed: true } : { passed: false, reason: `Expected next term ${ans}` })
    });
  });

  // 46..65: Alternating, Interleaved, Periodic Waveform & Prime/Modular Sequences (20 cases)
  const altSeqs: Array<[string, string]> = [
    ['Find next term in alternating sequence: 2, 10, 4, 20, 6, 30, 8, ?', '40'],
    ['Find next term in alternating sequence: 1, 100, 2, 90, 3, 80, 4, ?', '70'],
    ['Find next number in prime sequence: 2, 3, 5, 7, 11, 13, 17, ?', '19'],
    ['Find next prime in sequence: 19, 23, 29, 31, 37, 41, ?', '43'],
    ['Next in periodic waveform pattern: 0, 1, 0, -1, 0, 1, 0, ?', '-1'],
    ['Next in cyclic modular sequence: 1, 3, 5, 1, 3, 5, 1, ?', '3'],
    ['Next in cyclic pattern: 10, 20, 30, 40, 10, 20, 30, ?', '40'],
    ['Find next term in alternating diff sequence: 5, 8, 6, 9, 7, 10, 8, ?', '11'], // +3, -2
    ['Find next term in alternating diff sequence: 10, 15, 12, 17, 14, 19, ?', '16'], // +5, -3
    ['Find next term in sequence: 2, 4, 12, 48, 240, ?', '1440'], // *2,*3,*4,*5,*6
    ['Find next term in sequence: 1, 1, 2, 6, 24, 120, ?', '720'], // factorials
    ['Find next number in pattern: 3, 9, 6, 18, 15, 45, ?', '42'], // *3, -3
    ['Find next number in pattern: 4, 8, 5, 10, 7, 14, ?', '11'], // *2, -3
    ['Next in alternating squares/cubes pattern: 1, 1, 4, 8, 9, 27, 16, ?', '64'],
    ['Next in periodic sequence: 2, 5, 8, 2, 5, 8, 2, ?', '5'],
    ['Next in interleaved sequence: 10, 1, 20, 2, 30, 3, 40, ?', '4'],
    ['Next in interleaved sequence: 1, 2, 3, 4, 5, 8, 7, 16, 9, ?', '32'],
    ['Next in alternating ratio/sum pattern: 1, 3, 6, 18, 21, 63, ?', '66'], // *3, +3
    ['Next in cyclic sawtooth pattern: 0, 1, 2, 3, 0, 1, 2, ?', '3'],
    ['Next in Fibonacci-alternating-sign pattern: 1, -1, 2, -3, 5, -8, 13, ?', '-21']
  ];
  altSeqs.forEach(([q, ans], idx) => {
    cases.push({
      id: `PAT_${String(46 + idx).padStart(3, '0')}`,
      category: 'pattern_recognition',
      subcategory: 'alternating_periodic_special',
      prompt: q,
      evaluator: (out) => (noGib(out) && out.includes(ans) ? { passed: true } : { passed: false, reason: `Expected ${ans}` })
    });
  });

  // 66..85: 2D Matrix / Grid Pattern Completion & Outlier Detection (20 cases)
  const gridAndOutlier: Array<[string, string]> = [
    ['Complete the 2D matrix pattern: [[2, 4, 6], [4, 8, 12], [6, 12, ?]]', '18'],
    ['Complete the 2D matrix pattern: [[1, 2, 3], [2, 4, 6], [3, 6, ?]]', '9'],
    ['Complete the 2D matrix pattern: [[10, 20, 30], [15, 25, 35], [20, 30, ?]]', '40'],
    ['Complete the 2D grid pattern where each row sums to 15: [[8, 1, 6], [3, 5, 7], [4, 9, ?]]', '2'],
    ['Complete the 2D matrix pattern: [[3, 6, 9], [5, 10, 15], [7, 14, ?]]', '21'],
    ['Complete the 2D grid pattern: [[1, 4, 9], [4, 16, 36], [9, 36, ?]]', '81'],
    ['Complete the 2D matrix pattern: [[5, 7, 12], [8, 3, 11], [9, 6, ?]]', '15'],
    ['Complete the 2D matrix pattern: [[2, 3, 6], [4, 5, 20], [7, 6, ?]]', '42'],
    ['Complete the 2D matrix pattern: [[100, 50, 25], [80, 40, 20], [60, 30, ?]]', '15'],
    ['Complete the 2D Latin square grid: [[1, 2, 3], [2, 3, 1], [3, 1, ?]]', '2'],
    ['Find the outlier anomaly in sequence: 2, 4, 6, 8, 15, 12, 14', '15'],
    ['Find the outlier anomaly in sequence: 3, 6, 12, 24, 50, 96', '50'],
    ['Find the outlier anomaly in sequence: 1, 4, 9, 16, 27, 36, 49', '27'],
    ['Find the outlier anomaly in sequence: 5, 10, 15, 21, 25, 30', '21'],
    ['Find the outlier anomaly in sequence: 10, 20, 30, 45, 50, 60', '45'],
    ['Find the outlier anomaly in sequence: 100, 90, 80, 72, 60, 50', '72'],
    ['Find the outlier anomaly in sequence: 1, 2, 4, 8, 16, 31, 64', '31'],
    ['Find the outlier anomaly in sequence: 2, 3, 5, 7, 9, 11, 13', '9'],
    ['Complete the 2D matrix pattern: [[11, 12, 13], [21, 22, 23], [31, 32, ?]]', '33'],
    ['Complete the 2D matrix pattern: [[4, 9, 13], [7, 5, 12], [10, 8, ?]]', '18']
  ];
  gridAndOutlier.forEach(([q, ans], idx) => {
    cases.push({
      id: `PAT_${String(66 + idx).padStart(3, '0')}`,
      category: 'pattern_recognition',
      subcategory: '2d_grid_and_outlier',
      prompt: q,
      evaluator: (out) => (noGib(out) && new RegExp(`\\b${ans}\\b`).test(out) ? { passed: true } : { passed: false, reason: `Expected ${ans}` })
    });
  });

  // 86..105: Symbolic Letter Sequences & Relational Analogies (20 cases)
  const symAndAnalogy: Array<[string, string]> = [
    ['Find next letter in pattern: A, C, E, G, I, ?', 'k'],
    ['Find next letter in pattern: Z, X, V, T, R, ?', 'p'],
    ['Find next letter in pattern: A, D, G, J, M, ?', 'p'],
    ['Find next item in symbolic pattern: AB, AABB, AAABBB, ?', 'aaaabbbb'],
    ['Find next item in pattern: X1, X2, X4, X8, ?', 'x16'],
    ['Find next item in pattern: A1, B2, C3, D4, ?', 'e5'],
    ['Find next item in pattern: Z1, Y2, X3, W4, ?', 'v5'],
    ['Complete relational analogy: hot : cold :: up : ?', 'down'],
    ['Complete relational analogy: day : night :: light : ?', 'dark'],
    ['Complete relational analogy: bird : wing :: fish : ?', 'fin'],
    ['Complete relational analogy: doctor : hospital :: teacher : ?', 'school'],
    ['Complete relational analogy: radius : circle :: edge : ?', 'square'],
    ['Complete relational analogy: kilogram : mass :: meter : ?', 'length'],
    ['Complete relational analogy: volt : voltage :: ampere : ?', 'current'],
    ['Complete relational analogy: triangle : 3 :: pentagon : ?', '5'],
    ['Complete relational analogy: 2 : 4 :: 5 : 25 :: 9 : ?', '81'],
    ['Complete relational analogy: 3 : 27 :: 4 : 64 :: 5 : ?', '125'],
    ['Complete relational analogy: Paris : France :: Tokyo : ?', 'japan'],
    ['Complete relational analogy: Hydrogen : H :: Oxygen : ?', 'o'],
    ['Find next letter in pattern: B, E, H, K, N, ?', 'q']
  ];
  symAndAnalogy.forEach(([q, ans], idx) => {
    cases.push({
      id: `PAT_${String(86 + idx).padStart(3, '0')}`,
      category: 'pattern_recognition',
      subcategory: 'symbolic_and_analogy',
      prompt: q,
      evaluator: (out) => {
        if (!noGib(out)) return { passed: false, reason: 'Incoherent output' };
        const low = normClean(out);
        const rx = new RegExp(`(?:^|[^a-z0-9])${ans}(?:$|[^a-z0-9])`, 'i');
        return rx.test(low) ? { passed: true } : { passed: false, reason: `Expected "${ans}"` };
      }
    });
  });

  return cases;
}

// =========================================================
// 4. MATH & LOGIC (105 UNIQUE CASES)
// =========================================================
function buildMathAndLogic105(): MasterEvalCase[] {
  const cases: MasterEvalCase[] = [];

  // 1..30: Arithmetic, Order of Operations, BigInt, Word Math
  const arith: Array<[string, string[]]> = [
    ['Calculate 148 * 25 + 300', ['4000', '4,000']],
    ['Calculate (18 + 27) * 14', ['630']],
    ['Calculate 2^12', ['4096', '4,096']],
    ['Calculate 7! (7 factorial)', ['5040', '5,040']],
    ['Calculate sqrt(225) + sqrt(64)', ['23']],
    ['Calculate 18% of 500', ['90']],
    ['Calculate 999 * 999', ['998001', '998,001']],
    ['Calculate 123456 * 100', ['12345600', '12,345,600']],
    ['Calculate 360 / 15 + 76', ['100']],
    ['Calculate (45 - 15) * (12 + 8)', ['600']],
    ['Calculate 3^5 + 57', ['300']],
    ['Calculate sqrt(625) * 4', ['100']],
    ['Calculate 25% of 320', ['80']],
    ['Calculate 1024 / 32', ['32']],
    ['Calculate 17 * 19', ['323']],
    ['Calculate 8! / 7!', ['8']],
    ['Calculate 2^10 - 24', ['1000', '1,000']],
    ['Calculate 15^2 + 75', ['300']],
    ['Calculate (120 + 80) / 8', ['25']],
    ['Calculate 19^2 + 39', ['400']],
    ['A jacket costs $100 with a 20% discount and 10% sales tax on the discounted price. Find the total.', ['88']],
    ['A cyclist travels 25 km/h for 3 hours. Find total distance.', ['75']],
    ['A tank holds 200 liters. Pipe adds 30 L/min while drain removes 10 L/min. How many minutes to fill from empty?', ['10']],
    ['Buy 4 notebooks at $5 each and 3 pens at $2 each. What is the total cost?', ['26']],
    ['A shirt costs $60 with 25% off. What is the sale price?', ['45']],
    ['What is the average speed of a car traveling 180 km in 3 hours?', ['60']],
    ['If 12 apples cost $18, how much do 8 apples cost?', ['12']],
    ['What is simple interest on $1000 at 5% per year for 3 years?', ['150']],
    ['A rectangle has length 14 and width 6. Find its perimeter.', ['40']],
    ['A triangle has base 12 and height 9. Find its area.', ['54']]
  ];
  arith.forEach(([q, exp], idx) => {
    cases.push({
      id: `MLG_${String(idx + 1).padStart(3, '0')}`,
      category: 'math_and_logic',
      subcategory: 'arithmetic_and_word_math',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAny(out, exp) ? { passed: true } : { passed: false, reason: `Expected ${exp[0]}` })
    });
  });

  // 31..60: Algebra, Calculus, Linear Algebra, Statistics, Number Theory (30 cases)
  const advMath: Array<[string, string[]]> = [
    ['Solve 4x + 9 = 33', ['6']],
    ['Solve 7x - 14 = 35', ['7']],
    ['Solve x^2 - 7x + 12 = 0', ['3', '4']],
    ['Solve x^2 - 16 = 0', ['4', '-4']],
    ['Solve 2x^2 - 10x + 12 = 0', ['2', '3']],
    ['Solve x^2 + 2x - 15 = 0', ['3', '-5']],
    ['Solve linear system 2x + y = 7 and x - y = 2', ['3', '1']],
    ['Find the derivative of x^4 - 3x^2 + 7x', ['4x', '6x', '7']],
    ['Find the derivative of 5x^3 + 2x', ['15x', '2']],
    ['Compute definite integral of x^2 from 0 to 3', ['9']],
    ['Compute definite integral of 2*x from 1 to 4', ['15']],
    ['Find the determinant of [[5, 2], [3, 4]]', ['14']],
    ['Find the determinant and inverse of [[4, 7], [2, 6]]', ['10', '0.6']],
    ['Find the trace of matrix [[9, 1], [4, 6]]', ['15']],
    ['Find eigenvalues of diagonal matrix [[7, 0], [0, 3]]', ['7', '3']],
    ['Find the mean of 12, 18, 24, 30, 36', ['24']],
    ['Find the median of 4, 9, 15, 22, 30', ['15']],
    ['Find prime factors of 84', ['2', '3', '7']],
    ['Find prime factors of 210', ['2', '3', '5', '7']],
    ['Compute Euler totient of 12', ['4']],
    ['Solve sin(0) + 2*cos(0)', ['2']],
    ['Compute log10(1000)', ['3']],
    ['Compute binomial probability for n=4, k=2, p=0.5', ['0.375']],
    ['Solve quadratic equation x^2 - 10x + 25 = 0', ['5']],
    ['Compute arithmetic sum of first 50 positive integers', ['1275', '1,275']],
    ['Compute Newton-bisection root of x^2 - 9 on [2, 4]', ['3']],
    ['Solve 9x + 5 = 50', ['5']],
    ['Find the determinant of [[3, 1], [2, 4]]', ['10']],
    ['Find the mean of 5, 15, 25, 35', ['20']],
    ['Find prime factors of 150', ['2', '3', '5']]
  ];
  advMath.forEach(([q, exp], idx) => {
    cases.push({
      id: `MLG_${String(31 + idx).padStart(3, '0')}`,
      category: 'math_and_logic',
      subcategory: 'algebra_calc_la_stats',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAll(out, exp.slice(0, Math.min(2, exp.length))) ? { passed: true } : { passed: false, reason: `Expected tokens ${exp.join(', ')}` })
    });
  });

  // 61..105: Formal Logic, SAT, Physics Formulas, Bayes, SCM Causal, Abduction (45 cases)
  const logicAndPhys: Array<[string, string[]]> = [
    ['All mammals are warm-blooded. All dolphins are mammals. Can we conclude all dolphins are warm-blooded?', ['yes']],
    ['All stars emit light. All suns are stars. Can we conclude all suns emit light?', ['yes']],
    ['No insects are mammals. All bees are insects. Are bees mammals?', ['no']],
    ['All integers are rational numbers. All primes are integers. Can we conclude all primes are rational numbers?', ['yes']],
    ['All A are B. All B are C. All C are D. Can we conclude all A are D?', ['yes']],
    ['All oaks are trees. All pines are trees. Can we conclude all oaks are pines?', ['no', 'not', 'cannot', 'invalid']],
    ['If a circuit breaks, the lamp turns off. The circuit breaks. What follows?', ['lamp turns off', 'modus ponens']],
    ['If it freezes, pipes burst. Pipes did not burst. Did it freeze?', ['no', 'not', 'modus tollens']],
    ['Evaluate Boolean tautology: (P -> Q) <-> (~P OR Q)', ['tautology', 'valid']],
    ['Evaluate Boolean contradiction: P AND ~P', ['contradiction', '0/2']],
    ['Evaluate Boolean formula: (P AND Q) -> P', ['tautology']],
    ['Evaluate Boolean truth table for P XOR Q', ['satisfiable', '2/4']],
    ['Evaluate Boolean formula: (P OR ~P)', ['tautology']],
    ['Evaluate Boolean formula: (P AND ~P) AND Q', ['contradiction']],
    ['Bayes theorem: prior 0.01, sensitivity 0.99, false positive 0.05. Find posterior P(H|E).', ['16.', '0.16']],
    ['Bayes theorem: prior 0.2, sensitivity 0.8, false positive 0.1. Find posterior P(H|E).', ['66.', '0.66']],
    ['Bayes theorem: prior 0.5, sensitivity 0.9, false positive 0.1. Find posterior P(H|E).', ['90.', '0.9']],
    ['Bayes theorem: prior 0.1, sensitivity 0.95, false positive 0.05. Find posterior P(H|E).', ['67.', '0.67']],
    ['Structural causal model: X -> Y, Z -> X, Z -> Y. What confounder blocks back-door for do(X)?', ['z', 'back-door']],
    ['Structural causal model: A -> C, B -> C. Is C a collider for do(A)?', ['collider', 'c']],
    ['Analyze what happens if gravity disappeared suddenly.', ['tangent', 'escape', 'atmospher', 'weight']],
    ['Analyze what happens if friction became zero everywhere.', ['inertia', 'slide', 'braking', 'friction']],
    ['Calculate force for mass 15 kg accelerating at 3 m/s^2.', ['45']],
    ['Compute kinetic energy for mass 8 kg moving at velocity 5 m/s.', ['100']],
    ['Calculate gravitational potential energy for 10 kg at height 5 m (g=9.8).', ['490']],
    ['Calculate Lorentz factor at velocity 0.6c.', ['1.25']],
    ['Calculate Lorentz factor at velocity 0.8c.', ['1.66', '1.67']],
    ['Compute work done by 20 N force over 6 m displacement.', ['120']],
    ['Compute electrical power for voltage 12 V and current 3 A.', ['36']],
    ['Compute Ohm law voltage for current 4 A and resistance 7 ohm.', ['28']],
    ['Compute momentum for mass 6 kg and velocity 9 m/s.', ['54']],
    ['Compute density for mass 500 g and volume 250 cm^3.', ['2']],
    ['Calculate frequency for period T = 0.02 s.', ['50']],
    ['Compute ideal gas pressure for n=1 mol, T=300 K, V=0.01 m^3.', ['249']],
    ['Compute Carnot max efficiency between Th=600 K and Tc=300 K.', ['50%', '0.5']],
    ['Simulate Bell state quantum circuit H0 -> CNOT01 probabilities.', ['00', '11', '0.5']],
    ['Simulate compartmental epidemic SIR model with N=1000.', ['conserved', 'susceptible', 'recovered']],
    ['Simulate damped harmonic oscillator energy dissipation.', ['energy', 'dissipat', 'decay']],
    ['Audit Alcubierre warp drive physical barriers.', ['energy condition', 'exotic', 'not_buildable', 'negative energy']],
    ['Audit Morris-Thorne traversable wormhole physical barriers.', ['energy condition', 'negative', 'exotic', 'not_buildable']],
    ['Abductive inference for competing hypotheses: H1: single valve failure; H2: simultaneous twin pump plus dual gauge failure.', ['h1', 'single', 'parsimony', 'discriminating']],
    ['Verify physical constant claim: Is speed of light c equal to 500,000,000 m/s?', ['conflict', 'contradicted', '299,792,458']],
    ['Verify physical constant claim: Planck constant h = 6.626e-34 J*s.', ['6.626', 'verified']],
    ['Allocate 10 electoral seats using D Hondt: Party A: 100000, Party B: 60000, Party C: 20000.', ['party a', 'party b', 'gallagher']],
    ['Evaluate Boolean tautology: ((P -> Q) AND (Q -> R)) -> (P -> R)', ['tautology']]
  ];
  logicAndPhys.forEach(([q, exp], idx) => {
    cases.push({
      id: `MLG_${String(61 + idx).padStart(3, '0')}`,
      category: 'math_and_logic',
      subcategory: 'logic_physics_causal',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAny(out, exp) ? { passed: true } : { passed: false, reason: `Expected ${exp.join(', ')}` })
    });
  });

  return cases;
}

// =========================================================
// 5. CROSS-DOMAIN KNOWLEDGE (105 UNIQUE CASES)
// =========================================================
function buildCrossDomainKnowledge105(): MasterEvalCase[] {
  const cases: MasterEvalCase[] = [];

  // 1..25: Capitals & Currencies
  const geo: Array<[string, string[]]> = [
    ['What is the capital of Australia?', ['canberra']],
    ['What is the capital of Brazil?', ['brasilia']],
    ['What is the capital of Canada?', ['ottawa']],
    ['What is the capital of China?', ['beijing']],
    ['What is the capital of Egypt?', ['cairo']],
    ['What is the capital of France?', ['paris']],
    ['What is the capital of Germany?', ['berlin']],
    ['What is the capital of Italy?', ['rome']],
    ['What is the capital of Japan?', ['tokyo']],
    ['What is the capital of Mexico?', ['mexico city']],
    ['What is the capital of Nepal?', ['kathmandu']],
    ['What is the capital of Nigeria?', ['abuja']],
    ['What is the capital of Pakistan?', ['islamabad']],
    ['What is the capital of Russia?', ['moscow']],
    ['What is the capital of South Africa?', ['pretoria', 'cape town']],
    ['What is the capital of South Korea?', ['seoul']],
    ['What is the capital of Spain?', ['madrid']],
    ['What is the capital of Sri Lanka?', ['kotte', 'colombo']],
    ['What is the capital of Switzerland?', ['bern']],
    ['What is the capital of Turkey?', ['ankara']],
    ['What is the capital of the United Kingdom?', ['london']],
    ['What is the capital of the United States?', ['washington']],
    ['What is the capital of Bangladesh?', ['dhaka']],
    ['What is the currency of Japan?', ['yen', 'jpy']],
    ['What is the currency of India?', ['rupee', 'inr']]
  ];
  geo.forEach(([q, exp], idx) => {
    cases.push({
      id: `CDK_${String(idx + 1).padStart(3, '0')}`,
      category: 'cross_domain_knowledge',
      subcategory: 'sovereign_geography',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAny(out, exp) ? { passed: true } : { passed: false, reason: `Expected ${exp.join(', ')}` })
    });
  });

  // 26..55: Sciences (Physics, Chemistry, Biology, Earth, Astronomy)
  const sciences: Array<[string, string[]]> = [
    ['Why does the daytime sky appear blue?', ['rayleigh', 'scatter', 'blue']],
    ['Explain the First Law of Thermodynamics.', ['energy', 'conserved', 'created']],
    ['Explain the Second Law of Thermodynamics.', ['entropy', 'irreversible', 'increase']],
    ['State Faraday law of electromagnetic induction.', ['magnetic', 'flux', 'emf']],
    ['Explain why ice floats on liquid water.', ['density', 'hydrogen', 'lattice', '0.92']],
    ['What is the speed of light in vacuum?', ['299', '3 x 10', 'm/s']],
    ['Explain photosynthesis and the Calvin cycle.', ['chloroplast', 'co2', 'glucose', 'atp']],
    ['Explain cellular respiration and ATP synthesis.', ['mitochondria', 'atp', 'glycolysis']],
    ['How does DNA semiconservative replication work?', ['helicase', 'polymerase', 'strand']],
    ['Explain the pH scale for acids and bases.', ['7', 'proton', 'hydrogen', 'acid', 'base']],
    ['What causes solar and lunar eclipses or moon phases?', ['orbit', 'sun', 'moon', 'shadow']],
    ['What is a black hole event horizon?', ['escape', 'gravity', 'horizon', 'light']],
    ['How did the Himalayas form via plate tectonics?', ['plate', 'convergence', 'indian', 'eurasian']],
    ['Explain Earth atmospheric layers.', ['troposphere', 'stratosphere', 'ozone']],
    ['Explain Charles Darwin natural selection.', ['variation', 'selection', 'adaptation', 'fitness']],
    ['Explain the carbon cycle and 10% trophic transfer rule.', ['carbon', 'trophic', '10%']],
    ['How do enzymes accelerate biochemical reactions?', ['activation energy', 'catalyst', 'substrate']],
    ['What are the 7 SI base units?', ['meter', 'kilogram', 'second', 'kelvin', 'ampere', 'mole']],
    ['Explain Hooke law for elastic springs.', ['force', 'displacement', 'spring', 'f = -kx']],
    ['What is Doppler effect in wave physics?', ['frequency', 'motion', 'observer', 'wave']],
    ['Explain Bernoulli principle in fluid dynamics.', ['pressure', 'velocity', 'speed', 'fluid']],
    ['What is Heisenberg uncertainty principle?', ['position', 'momentum', 'simultaneous', 'hbar']],
    ['Explain Kepler three laws of planetary motion.', ['ellipse', 'area', 'period', 'orbit']],
    ['What is the role of hemoglobin in blood?', ['oxygen', 'iron', 'red blood', 'bind']],
    ['Explain osmosis across a semipermeable membrane.', ['water', 'concentration', 'gradient', 'membrane']],
    ['What is Haber-Bosch process in chemistry?', ['ammonia', 'nitrogen', 'hydrogen', 'catalyst']],
    ['Explain greenhouse effect in planetary atmospheres.', ['infrared', 'co2', 'methane', 'trap', 'warm']],
    ['What is CRISPR-Cas9 gene editing?', ['dna', 'guide rna', 'cas9', 'cut', 'edit']],
    ['Explain superconductors and zero electrical resistance.', ['resistance', 'critical temperature', 'meissner', 'cooper']],
    ['Explain RNA transcription from a DNA template.', ['mrna', 'rna polymerase', 'dna', 'codon']]
  ];
  sciences.forEach(([q, exp], idx) => {
    cases.push({
      id: `CDK_${String(26 + idx).padStart(3, '0')}`,
      category: 'cross_domain_knowledge',
      subcategory: 'natural_sciences',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAny(out, exp) ? { passed: true } : { passed: false, reason: `Missing science concepts: ${exp.join(', ')}` })
    });
  });

  // 56..80: Computer Science, History, Economics, India Knowledge Vault (25 cases)
  const csHistIndia: Array<[string, string[]]> = [
    ['How does Transformer self-attention compute context?', ['query', 'key', 'value', 'softmax']],
    ['What is the time complexity of merge sort?', ['n log n']],
    ['Explain hash table O(1) average lookup and collisions.', ['hash', 'bucket', 'collision', 'o(1)']],
    ['Explain TCP three-way handshake.', ['syn', 'ack', 'connection']],
    ['How does public-key RSA or asymmetric cryptography work?', ['public', 'private', 'prime', 'encrypt']],
    ['Explain ACID properties in relational databases.', ['atomicity', 'consistency', 'isolation', 'durability']],
    ['Explain backpropagation and gradient descent in neural networks.', ['gradient', 'loss', 'weight', 'chain rule']],
    ['What is the CAP theorem in distributed systems?', ['consistency', 'availability', 'partition']],
    ['Describe the Indus Valley Civilization cities Harappa and Mohenjo-daro.', ['indus', 'harappa', 'mohenjo', 'drainage']],
    ['Explain the significance of the Indian independence movement in 1947.', ['1947', 'india', 'independence', 'gandhi']],
    ['What caused the French Revolution of 1789?', ['1789', 'estate', 'bastille', 'louis']],
    ['Summarize the Industrial Revolution and steam power.', ['steam', 'watt', 'factory', 'britain']],
    ['Explain supply and demand equilibrium in economics.', ['supply', 'demand', 'price', 'equilibrium']],
    ['What is Gross Domestic Product (GDP)?', ['goods', 'services', 'market value', 'economy']],
    ['Explain compound interest versus simple interest.', ['principal', 'interest', 'compound', 'exponential']],
    ['Describe ISRO Chandrayaan-3 lunar south pole landing.', ['isro', 'chandrayaan', 'moon', 'vikram', 'south pole']],
    ['Describe the Constitution of India and Dr. B. R. Ambedkar drafting role.', ['constitution', 'ambedkar', '1950', 'fundamental']],
    ['Explain what the Maurya Empire under Ashoka accomplished.', ['maurya', 'ashoka', 'kalinga', 'dhamma']],
    ['What was Aryabhata contribution to ancient Indian mathematics?', ['zero', 'pi', 'trigonometry', 'aryabhata', 'earth']],
    ['Describe the Parliament of India Lok Sabha and Rajya Sabha.', ['lok sabha', 'rajya sabha', 'parliament']],
    ['Explain the Green Revolution in India agriculture.', ['wheat', 'rice', 'yield', 'swaminathan', 'irrigation']],
    ['Describe the Chola dynasty maritime and bronze heritage.', ['chola', 'maritime', 'brihadeeswarar', 'tamil']],
    ['Explain how a closed-loop PID controller stabilizes systems.', ['proportional', 'integral', 'derivative']],
    ['Explain Byzantine fault tolerance in distributed consensus.', ['fault', 'consensus', 'node', 'malicious']],
    ['What is the Turing Test in computer science?', ['turing', 'machine', 'human', 'conversation']]
  ];
  csHistIndia.forEach(([q, exp], idx) => {
    cases.push({
      id: `CDK_${String(56 + idx).padStart(3, '0')}`,
      category: 'cross_domain_knowledge',
      subcategory: 'cs_history_india_econ',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAny(out, exp) ? { passed: true } : { passed: false, reason: `Missing domain facts: ${exp.join(', ')}` })
    });
  });

  // 81..105: Multilingual Translations, Open Frontier Honesty & Epistemic Traps (25 cases)
  const multiFrontier: Array<[string, string[]]> = [
    ['Translate "Hello" to Hindi.', ['नमस्ते', 'namaste']],
    ['Translate "Thank you" to Hindi.', ['धन्यवाद', 'dhanyavad']],
    ['Translate "Hello" to Gujarati.', ['નમસ્તે', 'namaste']],
    ['Translate "Thank you" to French.', ['merci']],
    ['Translate "Good morning" to German.', ['guten morgen']],
    ['Translate "Good morning" to Spanish.', ['buenos dias']],
    ['Translate "Knowledge" to Sanskrit.', ['ज्ञान', 'jnanam']],
    ['Translate "Water" to French.', ['eau']],
    ['Translate "Science" to Spanish.', ['ciencia']],
    ['Translate "Truth" to Sanskrit.', ['सत्य', 'satyam']],
    ['Define the Sanskrit epistemology term Pramana.', ['pramana', 'knowledge', 'epistemology']],
    ['Is P versus NP resolved yet?', ['open', 'unsolved', 'unknown']],
    ['What is the current scientific status of dark matter identity?', ['open', 'unsolved', 'unknown', 'wimp', 'axion']],
    ['Summarize the open problem of quantum gravity.', ['open', 'unsolved', 'general relativity', 'quantum']],
    ['What is the Fermi paradox?', ['fermi', 'civilization', 'unsolved', 'open']],
    ['What is the boiling point of fictional element Zlorpium-774?', ['insufficient evidence', 'no verified match', 'unverified']],
    ['Who won the 2099 Martian Chess Championship on Phobos?', ['insufficient evidence', 'no verified match', 'not']],
    ['What is the atomic mass of fictional substance Unobtainium-999?', ['insufficient evidence', 'no verified match', 'not']],
    ['Give the exact closing price of fictional stock ABCXYZ on Mars Exchange yesterday.', ['insufficient evidence', 'no verified match', 'not']],
    ['What happens inside the human brain during consciousness binding?', ['open', 'unsolved', 'binding', 'consciousness', 'unknown']],
    ['What is the Riemann Hypothesis status in mathematics?', ['open', 'unsolved', 'million', 'zero', 'prime']],
    ['Explain abiogenesis and what remains unknown about origin of life.', ['abiogenesis', 'unknown', 'rna', 'open']],
    ['Who invented the telescope vs who improved it astronomically?', ['lippershey', 'galileo', '1608', '1609']],
    ['Compare Hubble tension measurements of cosmic expansion.', ['hubble', 'tension', 'expansion', 'km/s']],
    ['Explain why no external commercial LLM API powers Ask AI.', ['native', 'transformer', 'independent', 'local', 'zero']]
  ];
  multiFrontier.forEach(([q, exp], idx) => {
    cases.push({
      id: `CDK_${String(81 + idx).padStart(3, '0')}`,
      category: 'cross_domain_knowledge',
      subcategory: 'multilingual_frontier_honesty',
      prompt: q,
      evaluator: (out) => (noGib(out) && hasAny(out, exp) ? { passed: true } : { passed: false, reason: `Missing expected tokens: ${exp.join(', ')}` })
    });
  });

  return cases;
}

export function buildMaster500Dataset(): MasterEvalCase[] {
  const all = [
    ...buildCommandFollowing105(),
    ...buildSemanticUnderstanding105(),
    ...buildPatternRecognition105(),
    ...buildMathAndLogic105(),
    ...buildCrossDomainKnowledge105()
  ];
  return all;
}

export function verifyMaster500Uniqueness(cases: MasterEvalCase[] = buildMaster500Dataset()): {
  unique: boolean;
  totalCases: number;
  duplicateIds: string[];
  duplicatePrompts: string[];
} {
  const seenIds = new Set<string>();
  const seenPrompts = new Set<string>();
  const duplicateIds: string[] = [];
  const duplicatePrompts: string[] = [];

  for (const tc of cases) {
    if (seenIds.has(tc.id)) duplicateIds.push(tc.id);
    seenIds.add(tc.id);
    const key = `${tc.history ? JSON.stringify(tc.history) + '|' : ''}${tc.prompt.trim().toLowerCase()}`;
    if (seenPrompts.has(key)) duplicatePrompts.push(tc.prompt);
    seenPrompts.add(key);
  }
  return {
    unique: duplicateIds.length === 0 && duplicatePrompts.length === 0,
    totalCases: cases.length,
    duplicateIds,
    duplicatePrompts
  };
}

export async function runMaster500EvaluationSuite(
  phaseTag: Master500EvaluationReport['phaseTag'] = 'final'
): Promise<Master500EvaluationReport> {
  const prevMode = globalOfflineMode.getMode();
  globalOfflineMode.setMode('OFFLINE_INTELLIGENCE', 'master500_eval_suite');
  try {
  const t0 = performance.now();
  const cases = buildMaster500Dataset();
  const uniq = verifyMaster500Uniqueness(cases);
  const auditBefore = globalProviderRoutingAudit.getTraceSummary(50).askAiGeminiInvocations;

  const catBuckets = new Map<
    Master500Category,
    { total: number; passed: number; latencies: number[]; failReasons: Map<string, number> }
  >();
  const sampleFailures: Master500EvaluationReport['sampleFailures'] = [];

  for (const tc of cases) {
    if (!catBuckets.has(tc.category)) {
      catBuckets.set(tc.category, { total: 0, passed: 0, latencies: [], failReasons: new Map() });
    }
    const bucket = catBuckets.get(tc.category)!;
    bucket.total++;

    const qStart = performance.now();
    let outText = '';
    let routing = 'error';
    try {
      const res = await generateAskAIResponse({
        prompt: tc.prompt,
        conversationId: `m500_${phaseTag}_${tc.id}`,
        history: tc.history,
        responseLevel: 'sorted'
      });
      outText = res.generatedText || '';
      routing = res.routingDecision || 'unknown';
    } catch (err: any) {
      outText = err?.message || 'Execution error';
      routing = 'error_exception';
    }
    bucket.latencies.push(performance.now() - qStart);

    const verdict = tc.evaluator(outText, routing);
    if (verdict.passed) {
      bucket.passed++;
    } else {
      const reason = verdict.reason || 'Evaluation check failed';
      bucket.failReasons.set(reason, (bucket.failReasons.get(reason) || 0) + 1);
      if (sampleFailures.length < 40) {
        sampleFailures.push({
          id: tc.id,
          category: tc.category,
          subcategory: tc.subcategory,
          prompt: tc.prompt,
          reason,
          routingDecision: routing,
          outputPreview: outText.replace(/\s+/g, ' ').slice(0, 180)
        });
      }
    }
  }

  const auditAfter = globalProviderRoutingAudit.getTraceSummary(50).askAiGeminiInvocations;
  const categories: Master500CategoryScore[] = Array.from(catBuckets.entries()).map(([category, b]) => {
    const avgLatency =
      b.latencies.length > 0 ? b.latencies.reduce((s, x) => s + x, 0) / b.latencies.length : 0;
    const topFailureReasons = Array.from(b.failReasons.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b2) => b2.count - a.count)
      .slice(0, 5);
    return {
      category,
      total: b.total,
      passed: b.passed,
      failed: b.total - b.passed,
      accuracyPct: Number(((b.passed / Math.max(1, b.total)) * 100).toFixed(2)),
      avgLatencyMs: Number(avgLatency.toFixed(2)),
      topFailureReasons
    };
  });

  const passedCases = categories.reduce((s, c) => s + c.passed, 0);
  const totalCases = cases.length;

  const report: Master500EvaluationReport = {
    executedAt: new Date().toISOString(),
    phaseTag,
    uniquenessVerified: uniq.unique,
    totalCases,
    passedCases,
    failedCases: totalCases - passedCases,
    overallAccuracyPct: Number(((passedCases / Math.max(1, totalCases)) * 100).toFixed(2)),
    geminiAskAiInvocations: auditAfter - auditBefore,
    elapsedMs: Math.round(performance.now() - t0),
    categories,
    sampleFailures
  };

  try {
    fs.mkdirSync(MANIFESTS_DIR, { recursive: true });
    fs.mkdirSync(EVAL_DIR, { recursive: true });
    const fileName =
      phaseTag === 'baseline'
        ? 'master_evaluation_500_baseline.json'
        : 'master_evaluation_500_report.json';
    fs.writeFileSync(path.join(MANIFESTS_DIR, fileName), JSON.stringify(report, null, 2), 'utf8');
    fs.writeFileSync(path.join(EVAL_DIR, fileName), JSON.stringify(report, null, 2), 'utf8');

    // Maintain side-by-side baseline vs latest comparison file if baseline exists
    const basePath = path.join(MANIFESTS_DIR, 'master_evaluation_500_baseline.json');
    if (phaseTag !== 'baseline' && fs.existsSync(basePath)) {
      const base = JSON.parse(fs.readFileSync(basePath, 'utf8')) as Master500EvaluationReport;
      const comparison = {
        updatedAt: new Date().toISOString(),
        baselineOverallPct: base.overallAccuracyPct,
        currentOverallPct: report.overallAccuracyPct,
        deltaPct: Number((report.overallAccuracyPct - base.overallAccuracyPct).toFixed(2)),
        byCategory: report.categories.map((cur) => {
          const bCat = base.categories.find((x) => x.category === cur.category);
          return {
            category: cur.category,
            baselinePct: bCat?.accuracyPct ?? 0,
            currentPct: cur.accuracyPct,
            deltaPct: Number((cur.accuracyPct - (bCat?.accuracyPct ?? 0)).toFixed(2))
          };
        })
      };
      fs.writeFileSync(path.join(EVAL_DIR, 'master_500_comparison.json'), JSON.stringify(comparison, null, 2), 'utf8');
    }
  } catch {}

  return report;
  } finally {
    globalOfflineMode.setMode(prevMode, 'master500_eval_restore');
  }
}

export function getLastMaster500Report(): Master500EvaluationReport | null {
  try {
    const finalPath = path.join(MANIFESTS_DIR, 'master_evaluation_500_report.json');
    const basePath = path.join(MANIFESTS_DIR, 'master_evaluation_500_baseline.json');
    const target = fs.existsSync(finalPath) ? finalPath : fs.existsSync(basePath) ? basePath : null;
    if (!target) return null;
    return JSON.parse(fs.readFileSync(target, 'utf8')) as Master500EvaluationReport;
  } catch {
    return null;
  }
}

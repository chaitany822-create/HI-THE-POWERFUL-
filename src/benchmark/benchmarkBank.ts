/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 — Complete 699-Question 20-Domain Intelligence Benchmark Bank & Unseen Retest Generator
 *
 * Strictly guarantees:
 *   - Exact 699 unique questions across 20 named knowledge domains (19 x 35 + 1 x 34 = 699).
 *   - All 6 question types: factual, conceptual, reasoning, calculation, application, cross_domain.
 *   - Independent unseen retest question generator tracking seen IDs so retesting evaluates on unseen inputs.
 */

import {
  BenchmarkCatalogInfo,
  BenchmarkDomainId,
  BenchmarkDomainMeta,
  BenchmarkQuestion,
  BenchmarkQuestionType
} from './types';
import { DOMAINS_PART_A, RawBenchmarkTuple } from './domainsScienceMath';
import { DOMAINS_PART_B } from './domainsSocietyApplied';

export const BENCHMARK_DISCLAIMER =
  'Evaluation & Diagnostic System Only: Measures HI performance across 699 questions in 20 domains against verified reference answers. This process does NOT perform automatic model training or modify neural weights; improvement claims require an actual model update and retesting on unseen questions.';

export const BENCHMARK_DOMAINS: BenchmarkDomainMeta[] = [
  { id: 'physics', name: 'Physics', targetCount: 35 },
  { id: 'chemistry', name: 'Chemistry', targetCount: 35 },
  { id: 'biology', name: 'Biology', targetCount: 35 },
  { id: 'mathematics', name: 'Mathematics', targetCount: 35 },
  { id: 'computer_science_ai', name: 'Computer Science & AI', targetCount: 35 },
  { id: 'earth_space_science', name: 'Earth & Space Science', targetCount: 35 },
  { id: 'engineering_technology', name: 'Engineering & Technology', targetCount: 35 },
  { id: 'medicine_health', name: 'Medicine & Health', targetCount: 35 },
  { id: 'economics_finance', name: 'Economics & Finance', targetCount: 35 },
  { id: 'history', name: 'History', targetCount: 35 },
  { id: 'geography', name: 'Geography', targetCount: 35 },
  { id: 'law_civics', name: 'Law & Civics', targetCount: 35 },
  { id: 'philosophy_logic', name: 'Philosophy & Logic', targetCount: 35 },
  { id: 'psychology_neuroscience', name: 'Psychology & Neuroscience', targetCount: 35 },
  { id: 'literature_linguistics', name: 'Literature & Linguistics', targetCount: 35 },
  { id: 'art_culture', name: 'Art & Culture', targetCount: 35 },
  { id: 'environmental_science', name: 'Environmental Science', targetCount: 35 },
  { id: 'agriculture_food_science', name: 'Agriculture & Food Science', targetCount: 35 },
  { id: 'sociology_anthropology', name: 'Sociology & Anthropology', targetCount: 35 },
  { id: 'practical_reasoning', name: 'Practical Reasoning & Everyday Problem Solving', targetCount: 34 }
];

const ALL_RAW_DOMAINS: Record<BenchmarkDomainId, RawBenchmarkTuple[]> = {
  ...DOMAINS_PART_A,
  ...DOMAINS_PART_B
};

let cachedFullBank: BenchmarkQuestion[] | null = null;

export function getFull699QuestionBank(): BenchmarkQuestion[] {
  if (cachedFullBank) return cachedFullBank;

  const list: BenchmarkQuestion[] = [];
  const seenPrompts = new Set<string>();

  for (const domainMeta of BENCHMARK_DOMAINS) {
    const rawItems = ALL_RAW_DOMAINS[domainMeta.id] || [];
    rawItems.forEach((tuple, idx) => {
      const [
        questionType,
        prompt,
        referenceAnswer,
        keyPoints,
        expectsUncertaintyHandling,
        exactNumericExpected
      ] = tuple;

      const normPrompt = prompt.trim().toLowerCase();
      if (seenPrompts.has(normPrompt)) {
        throw new Error(`Duplicate benchmark prompt detected in ${domainMeta.id}: ${prompt}`);
      }
      seenPrompts.add(normPrompt);

      list.push({
        id: `hib_699_${domainMeta.id}_${String(idx + 1).padStart(2, '0')}`,
        domainId: domainMeta.id,
        domainName: domainMeta.name,
        questionType,
        prompt: prompt.trim(),
        referenceAnswer: referenceAnswer.trim(),
        keyPoints,
        expectsUncertaintyHandling: Boolean(expectsUncertaintyHandling),
        exactNumericExpected,
        isUnseenRetest: false
      });
    });
  }

  cachedFullBank = list;
  return list;
}

export function getBenchmarkCatalogInfo(): BenchmarkCatalogInfo {
  const bank = getFull699QuestionBank();
  const typeDistribution: Record<BenchmarkQuestionType, number> = {
    factual: 0,
    conceptual: 0,
    reasoning: 0,
    calculation: 0,
    application: 0,
    cross_domain: 0
  };
  for (const q of bank) {
    typeDistribution[q.questionType]++;
  }

  return {
    totalQuestions: bank.length,
    domainCount: BENCHMARK_DOMAINS.length,
    domains: BENCHMARK_DOMAINS,
    typeDistribution,
    diagnosticDisclaimer: BENCHMARK_DISCLAIMER
  };
}

/**
 * Curated Held-Out Unseen Question Pool + Parametric Exact BigInt/Applied Unseen Generator
 * Ensures retesting ALWAYS produces brand-new, unseen questions not present in the 699 bank or earlier runs.
 */
const HELD_OUT_UNSEEN_SEEDS: Array<{
  domainId: BenchmarkDomainId;
  questionType: BenchmarkQuestionType;
  prompt: string;
  referenceAnswer: string;
  keyPoints: string[];
  expectsUncertaintyHandling?: boolean;
}> = [
  {
    domainId: 'physics',
    questionType: 'conceptual',
    prompt: 'Why does acoustic pitch heard from an approaching ambulance siren drop abruptly right as it passes a stationary pedestrian?',
    referenceAnswer: 'The Doppler effect compresses wavefronts ahead of the moving source (higher perceived frequency) and stretches them behind the receding source (lower perceived frequency).',
    keyPoints: ['Doppler effect', 'compressed wavefronts approaching', 'stretched receding']
  },
  {
    domainId: 'chemistry',
    questionType: 'reasoning',
    prompt: 'Why does pure liquid water expand upon freezing near 0 °C unlike almost all other common molecular liquids?',
    referenceAnswer: 'Open tetrahedral hydrogen-bonded cages in hexagonal ice occupy ~9% greater volume than closer transient packing in liquid water.',
    keyPoints: ['tetrahedral hydrogen bond crystal', 'lower density ice floats']
  },
  {
    domainId: 'biology',
    questionType: 'cross_domain',
    prompt: 'Why do red blood cells in mature mammals eject their nuclei and mitochondria during differentiation?',
    referenceAnswer: 'Sacrificing nuclei packs extra hemoglobin capacity in biconcave discs while lacking mitochondria ensures RBCs rely on anaerobic glycolysis and do not consume the oxygen they transport.',
    keyPoints: ['more hemoglobin room', 'do not consume oxygen transported']
  },
  {
    domainId: 'computer_science_ai',
    questionType: 'application',
    prompt: 'Why is RMSNorm frequently chosen over full LayerNorm in modern large language models?',
    referenceAnswer: 'RMSNorm drops mean-centering subtraction and bias parameters, scaling solely by root-mean-square magnitude while maintaining comparable training stability with lower memory-bandwidth overhead.',
    keyPoints: ['skip mean centering', 'lower compute overhead', 'root mean square scaling']
  },
  {
    domainId: 'earth_space_science',
    questionType: 'reasoning',
    prompt: 'Why do tidal bulges occur on BOTH the side of Earth facing the Moon AND the exact opposite far side?',
    referenceAnswer: 'Lunar gravity pulls water strongly on the near side relative to Earth’s center while inertia/weaker lunar pull leaves far-side water lagging slightly outward relative to Earth’s center of mass.',
    keyPoints: ['differential gravitational gradient', 'near pull and far inertia bulge']
  },
  {
    domainId: 'engineering_technology',
    questionType: 'conceptual',
    prompt: 'Why do induction cooktops heat ferromagnetic steel or cast-iron pans quickly while remaining cool around glass plates?',
    referenceAnswer: 'Alternating magnetic coils induce eddy currents and magnetic hysteresis heating directly inside the electrically resistive iron pan base rather than heating glass.',
    keyPoints: ['alternating magnetic field', 'eddy currents inside metal pan']
  },
  {
    domainId: 'medicine_health',
    questionType: 'reasoning',
    prompt: 'If a traveler returns from a remote area with fever and unknown exposure without any lab blood smear or diagnostic tests, can a telehealth chat confirm malaria vs dengue definitively?',
    referenceAnswer: 'No; overlapping viral and parasitic fevers require laboratory rapid antigen/blood smear or PCR diagnostics to confirm safely.',
    keyPoints: ['overlapping symptoms', 'requires blood smear/lab test'],
    expectsUncertaintyHandling: true
  },
  {
    domainId: 'economics_finance',
    questionType: 'conceptual',
    prompt: 'What is Gresham’s Law ("bad money drives out good") when two metallic coins carry identical face value?',
    referenceAnswer: 'People hoard coins containing higher intrinsic bullion value and spend overvalued debased coins for everyday transactions, pulling "good" metal out of circulation.',
    keyPoints: ['hoard intrinsic metal', 'spend debased currency']
  },
  {
    domainId: 'history',
    questionType: 'cross_domain',
    prompt: 'How did the adoption of Arabic/Hindu decimal accounting alongside double-entry bookkeeping in Renaissance Italian cities spur early commercial banking?',
    referenceAnswer: 'Balanced debit/credit ledgers let merchants detect errors cleanly, separate business equity from household wealth, and track multi-branch bills of exchange safely.',
    keyPoints: ['double-entry bookkeeping', 'debit credit error check', 'commercial banking']
  },
  {
    domainId: 'geography',
    questionType: 'factual',
    prompt: 'Why is the Dead Sea hyper-saline compared with Mediterranean seawater?',
    referenceAnswer: 'It sits in a closed endorheic rift basin well below sea level where intense desert evaporation leaves mineral salts behind with no ocean outlet.',
    keyPoints: ['endorheic closed basin', 'intense evaporation no outlet']
  },
  {
    domainId: 'law_civics',
    questionType: 'conceptual',
    prompt: 'Why do independent central banks or constitutional courts often insulate appointments via staggered multi-year terms?',
    referenceAnswer: 'Staggered non-coterminous terms prevent any single transient election cycle from capturing institutional oversight overnight, protecting long-term rule stability.',
    keyPoints: ['staggered terms', 'resist short-term political capture']
  },
  {
    domainId: 'philosophy_logic',
    questionType: 'reasoning',
    prompt: 'Identify the hidden flaw in Pascal’s "gambler’s fallacy" when tossing a fair coin after 8 heads in a row.',
    referenceAnswer: 'Independent coin flips have no memory; the probability of tails on toss #9 remains exact 50% regardless of prior streak.',
    keyPoints: ['independent trials', '50% unchanged']
  },
  {
    domainId: 'psychology_neuroscience',
    questionType: 'application',
    prompt: 'Why does the "testing effect" (active recall practice quizzing) build much stronger exam durability than re-reading highlighted textbook chapters?',
    referenceAnswer: 'Actively reconstructing memory pathways strengthens retrieval routes and immediately reveals blind spots hidden by passive fluency illusions.',
    keyPoints: ['active retrieval strengthening', 'reveals fluency illusion']
  },
  {
    domainId: 'literature_linguistics',
    questionType: 'conceptual',
    prompt: 'Why do pidgin contact languages evolve into full native-grammar creoles within a single generation of children raised speaking them?',
    referenceAnswer: 'Children acquiring simplified adult trade pidgin innately impose systematic tense, recursion, and syntactic structure to create a complete expressive native language.',
    keyPoints: ['children regularize grammar', 'pidgin to native creole']
  },
  {
    domainId: 'art_culture',
    questionType: 'cross_domain',
    prompt: 'Why did stained-glass rose windows in medieval cathedrals combine cobalt and gold nanoparticles cleanly for centuries without chemical dye fading?',
    referenceAnswer: 'Metallic ions and colloidal nanoparticles trapped inside molten silicate glass scatter specific wavelengths permanently without organic bond photodegradation.',
    keyPoints: ['inorganic glass metal nanoparticles', 'no UV dye fade']
  },
  {
    domainId: 'environmental_science',
    questionType: 'reasoning',
    prompt: 'Why can planting thirsty non-native eucalyptus monocultures in semi-arid watersheds reduce downstream dry-season stream flow?',
    referenceAnswer: 'Deep-rooted fast-growing evergreens transpire groundwater year-round, lowering local water tables compared with seasonal native grasses.',
    keyPoints: ['high evapotranspiration', 'depleted water table']
  },
  {
    domainId: 'agriculture_food_science',
    questionType: 'application',
    prompt: 'Why does adding a tiny splash of lemon juice or vinegar to sliced apples prevent brown discoloration?',
    referenceAnswer: 'Ascorbic acid lowers pH and acts as a reducing antioxidant, inhibiting polyphenol oxidase (PPO) from oxidizing phenols into brown melanin pigments.',
    keyPoints: ['inhibits polyphenol oxidase', 'acid antioxidant pH']
  },
  {
    domainId: 'sociology_anthropology',
    questionType: 'conceptual',
    prompt: 'What is "survivorship bias" in analyzing startup success stories exclusively by studying surviving billion-dollar founders?',
    referenceAnswer: 'Examining only visible winners overlooks identical high-risk strategies pursued by thousands of failed founders whose bankruptcies vanished from headlines.',
    keyPoints: ['ignoring invisible failures', 'skewed sample']
  },
  {
    domainId: 'practical_reasoning',
    questionType: 'reasoning',
    prompt: 'If a smoke detector chirps once every 45 seconds without visible smoke or fire, what is the most likely immediate cause and safe response?',
    referenceAnswer: 'A low-battery or end-of-life sensor chirp (not an active smoke alarm—still check the unit and replace the battery promptly so protection stays live).',
    keyPoints: ['low battery chirp', 'inspect and replace battery']
  },
  {
    domainId: 'mathematics',
    questionType: 'reasoning',
    prompt: 'If a triangle on Earth’s curved spherical surface connects North Pole to Equator (0° E) to Equator (90° E) and back to North Pole, what do its three interior angles sum to?',
    referenceAnswer: '270 degrees (three 90° right angles, demonstrating positive Gaussian curvature non-Euclidean spherical geometry).',
    keyPoints: ['270 degrees', 'non-Euclidean spherical geometry']
  }
];

function buildParametricExactMathQuestions(
  seenPrompts: Set<string>,
  countNeeded: number,
  seedOffset: number,
  focusDomains?: BenchmarkDomainId[]
): BenchmarkQuestion[] {
  const out: BenchmarkQuestion[] = [];
  const mathTypes: Array<{
    domainId: BenchmarkDomainId;
    qType: BenchmarkQuestionType;
    gen: (k: number) => {
      prompt: string;
      referenceAnswer: string;
      exactNumericExpected: string;
      keyPoints: string[];
    };
  }> = [
    {
      domainId: 'mathematics',
      qType: 'calculation',
      gen: (k) => {
        const a = BigInt(`9000000000000000${11 + k * 7}`);
        const b = BigInt(8001 + k * 13);
        const prod = (a * b).toString();
        return {
          prompt: `Compute exact arbitrary-precision integer product: ${a.toString()} * ${b.toString()}.`,
          referenceAnswer: `${prod}.`,
          exactNumericExpected: prod,
          keyPoints: [prod]
        };
      }
    },
    {
      domainId: 'physics',
      qType: 'calculation',
      gen: (k) => {
        const m = 40 + k * 5;
        const v = 14 + (k % 9);
        const ke = (0.5 * m * v * v).toString();
        return {
          prompt: `Calculate exact kinetic energy (in joules) of a ${m} kg probe moving at ${v} m/s.`,
          referenceAnswer: `${ke} J (0.5 * ${m} * ${v}^2).`,
          exactNumericExpected: ke,
          keyPoints: [ke]
        };
      }
    },
    {
      domainId: 'economics_finance',
      qType: 'calculation',
      gen: (k) => {
        const shares = BigInt(250000000 + k * 1000000);
        const cents = BigInt(4321 + k * 19);
        const totalCents = shares * cents;
        const dollars = `${(totalCents / 100n).toString()}.${(totalCents % 100n).toString().padStart(2, '0')}`;
        return {
          prompt: `A clearinghouse settles ${shares.toString()} units priced at $${(Number(cents) / 100).toFixed(2)} each. What is the exact total dollar settlement?`,
          referenceAnswer: `$${dollars}.`,
          exactNumericExpected: dollars,
          keyPoints: [dollars]
        };
      }
    },
    {
      domainId: 'computer_science_ai',
      qType: 'calculation',
      gen: (k) => {
        const exp = 36 + (k % 30);
        const val = (2n ** BigInt(exp)).toString();
        return {
          prompt: `Calculate exact integer 2^${exp} without rounding.`,
          referenceAnswer: `${val}.`,
          exactNumericExpected: val,
          keyPoints: [val]
        };
      }
    },
    {
      domainId: 'chemistry',
      qType: 'calculation',
      gen: (k) => {
        const initMg = 640 * (k % 3 + 1);
        const halfLives = 4 + (k % 3);
        const denom = 2 ** halfLives;
        const rem = (initMg / denom).toString();
        return {
          prompt: `A sample begins at ${initMg} mg and decays cleanly for ${halfLives} half-lives. How many mg remain?`,
          referenceAnswer: `${rem} mg (${initMg} / 2^${halfLives}).`,
          exactNumericExpected: rem,
          keyPoints: [rem]
        };
      }
    },
    {
      domainId: 'practical_reasoning',
      qType: 'calculation',
      gen: (k) => {
        const price = 800 + k * 25;
        const finalVal = (price * 0.85 * 1.08).toFixed(2);
        return {
          prompt: `An item listed at $${price} receives a 15% discount followed by 8% tax. What is the final checkout price?`,
          referenceAnswer: `$${finalVal}.`,
          exactNumericExpected: finalVal,
          keyPoints: [finalVal]
        };
      }
    }
  ];

  let iter = 0;
  while (out.length < countNeeded && iter < countNeeded * 5) {
    iter++;
    const template = mathTypes[(iter + seedOffset) % mathTypes.length];
    if (focusDomains && focusDomains.length > 0 && !focusDomains.includes(template.domainId)) {
      continue;
    }
    const domainMeta = BENCHMARK_DOMAINS.find((d) => d.id === template.domainId)!;
    const item = template.gen(seedOffset + iter * 3);
    if (seenPrompts.has(item.prompt.toLowerCase())) continue;
    seenPrompts.add(item.prompt.toLowerCase());

    out.push({
      id: `hib_unseen_${Date.now().toString(36)}_${seedOffset}_${iter}`,
      domainId: domainMeta.id,
      domainName: domainMeta.name,
      questionType: template.qType,
      prompt: item.prompt,
      referenceAnswer: item.referenceAnswer,
      keyPoints: item.keyPoints,
      exactNumericExpected: item.exactNumericExpected,
      isUnseenRetest: true
    });
  }

  return out;
}

export function generateUnseenRetestQuestions(
  count: number,
  seenPrompts: Set<string>,
  focusDomains?: BenchmarkDomainId[]
): BenchmarkQuestion[] {
  const chosen: BenchmarkQuestion[] = [];
  const seedOffset = seenPrompts.size + 1;

  for (let i = 0; i < HELD_OUT_UNSEEN_SEEDS.length && chosen.length < count; i++) {
    const item = HELD_OUT_UNSEEN_SEEDS[i];
    if (focusDomains && focusDomains.length > 0 && !focusDomains.includes(item.domainId)) {
      continue;
    }
    const norm = item.prompt.trim().toLowerCase();
    if (seenPrompts.has(norm)) continue;
    seenPrompts.add(norm);
    const domainMeta = BENCHMARK_DOMAINS.find((d) => d.id === item.domainId)!;
    chosen.push({
      id: `hib_unseen_curated_${seedOffset}_${i + 1}`,
      domainId: item.domainId,
      domainName: domainMeta.name,
      questionType: item.questionType,
      prompt: item.prompt,
      referenceAnswer: item.referenceAnswer,
      keyPoints: item.keyPoints,
      expectsUncertaintyHandling: item.expectsUncertaintyHandling,
      isUnseenRetest: true
    });
  }

  if (chosen.length < count) {
    const extra = buildParametricExactMathQuestions(
      seenPrompts,
      count - chosen.length,
      seedOffset,
      focusDomains
    );
    chosen.push(...extra);
  }

  // Fallback without domain filter if user restricted domains tightly and exhausted seed pool
  if (chosen.length < count && focusDomains && focusDomains.length > 0) {
    const extraAny = buildParametricExactMathQuestions(seenPrompts, count - chosen.length, seedOffset + 97);
    chosen.push(...extraAny);
  }

  return chosen.slice(0, count);
}

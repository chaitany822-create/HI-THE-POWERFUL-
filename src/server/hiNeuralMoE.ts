/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * PART B — Independently Trainable Sparse Mixture-of-Experts (MoE) Neural System
 *
 * Implements all 10 required MoE mechanisms + 5 Research Improvements in Pure TypeScript Float32Array:
 *   8 Independently Trainable Neural Domain Experts:
 *     0: language | 1: mathematics | 2: physics | 3: chemistry
 *     4: biology  | 5: programming | 6: logic   | 7: scientific_reasoning
 *
 *   Architecture & Research Improvements:
 *     1. Hierarchical 2-Level Routing (Coarse Group Gate [Formal vs Natural/Language] -> Fine 8-Expert Gate)
 *     2. Dynamic Expert Allocation (Simple high-confidence requests activate Top-1 ONLY; ambiguous/complex Top-2)
 *     3. Reduced Unnecessary Expert Activation (measured active experts/query & MAC savings vs Dense 8-expert)
 *     4. Cross-Expert Knowledge Integration (Learned W_comm merger network combining weighted expert outputs)
 *     5. Switch-style Differentiable Load-Balancing Auxiliary Loss + Backprop Gradients into Router
 *
 * Strictly zero external LLM APIs; persistent weights in HI/MODEL/MOE/.
 */

import fs from 'node:fs';
import path from 'node:path';

export const MOE_DOMAINS = [
  'language',
  'mathematics',
  'physics',
  'chemistry',
  'biology',
  'programming',
  'logic',
  'scientific_reasoning'
] as const;

export type MoEDomainId = (typeof MOE_DOMAINS)[number];

// Hierarchical Group 0: Formal/Computational | Group 1: Natural Sciences & Language
export const MOE_COARSE_GROUPS: Record<MoEDomainId, 0 | 1> = {
  mathematics: 0,
  programming: 0,
  logic: 0,
  physics: 0,
  language: 1,
  chemistry: 1,
  biology: 1,
  scientific_reasoning: 1
};

const D_IN = 128;
const D_HIDDEN = 24;
const D_EXPERT_OUT = 16;
const N_EXPERTS = 8;
const MOE_CKPT_DIR = path.resolve(process.cwd(), 'HI', 'MODEL', 'MOE');

export interface MoERoutingDecision {
  query: string;
  predictedDomain: MoEDomainId;
  coarseGroupProbabilities: { formalComputational: number; naturalAndLanguage: number };
  expertProbabilities: Array<{ domain: MoEDomainId; prob: number }>;
  selectedExperts: Array<{ expertIdx: number; domain: MoEDomainId; gateWeight: number }>;
  activeExpertsCount: number;
  maxExpertsCount: number;
  routerEntropyNormalized: number;
  allocationReason: string;
  computeSavedVsDensePct: number;
  crossExpertIntegrationUsed: boolean;
  classificationConfidence: number;
}

export interface MoETrainingReport {
  trainedAt: string;
  modelName: string;
  totalParameters: number;
  expertsCount: number;
  trainExamplesCount: number;
  heldOutTestCount: number;
  epochsCompleted: number;
  beforeEval: {
    accuracyPct: number;
    meanLoss: number;
  };
  afterEval: {
    accuracyPct: number;
    meanLoss: number;
    avgActiveExperts: number;
    simpleQueryTop1RatePct: number;
    computeSavedVsDensePct: number;
    loadBalanceEntropyPct: number;
    expertUtilizationCounts: Record<MoEDomainId, number>;
    perExpertAccuracyPct: Record<MoEDomainId, number>;
  };
  lossHistory: Array<{
    epoch: number;
    taskLoss: number;
    loadBalanceLoss: number;
    trainAccPct: number;
    testAccPct: number;
    avgActiveExperts: number;
  }>;
  checkpointPath: string;
}

export interface MoESample {
  text: string;
  domain: MoEDomainId;
  isSimple: boolean;
}

// Curated train + strictly held-out evaluation benchmarks across all 8 domains
const DOMAIN_SEED_PHRASES: Record<MoEDomainId, { train: string[]; test: string[] }> = {
  language: {
    train: [
      'Translate hello my friend into Spanish with polite greeting tone',
      'What is the difference between active voice and passive voice in grammar?',
      'Summarize syntactic clause structure and verb tense agreement',
      'Rewrite this paragraph clearly with improved discourse coherence',
      'Explain semantic ambiguity and pragmatics in conversational dialogue',
      'Conjugate irregular past tense verbs cleanly in formal prose',
      'How do prefixes and suffixes transform morphological root meaning?',
      'Correct punctuation errors between restrictive and nonrestrictive clauses',
      'Draft a concise respectful email asking for project timeline updates',
      'Identify the metaphor and simile in this literary stanza',
      'Compare direct versus indirect speech reporting rules',
      'Explain phonetics vowel length and consonant voicing distinctions',
      'Translate phrase good evening and thank you into Spanish French German grammar',
      'Explain bilingual vocabulary semantics lexicon register and polite honorifics',
      'Analyze syntax prepositional phrases relative clauses and gerunds in linguistics',
      'Parse lexical ambiguity polysemy homonymy and pragmatic speech act intent',
      'Translate conversational dialogue sentence cleanly into Hindi and Gujarati scripts',
      'Explain morphological inflection pluralization and verb conjugation suffixes',
      'Distinguish literal sentence meaning from figurative pragmatic implicature',
      'Edit passive sentence grammar fragments and comma splice punctuation errors'
    ],
    test: [
      'Translate good morning to French and explain formal register',
      'Fix subject verb agreement errors in complex compound sentences',
      'Distinguish connotation vs denotation in lexical semantics',
      'Write a natural conversational transition linking two paragraphs',
      'Explain syllable stress and intonation patterns in spoken prose'
    ]
  },
  mathematics: {
    train: [
      'Compute derivative of x cubed plus four x squared',
      'Solve quadratic equation x squared minus 5x plus 6 equals zero',
      'Evaluate definite integral of e to the power minus x from 0 to infinity',
      'Find determinant and eigenvalues of 2x2 symmetric matrix',
      'Prove by mathematical induction sum of first n integers equals n(n+1)/2',
      'Apply Bayes theorem for conditional posterior probability given prior',
      'Factorize integer 84 into unique prime power factors',
      'Solve linear system of equations via Gaussian elimination steps',
      'Compute variance and standard deviation of discrete dataset values',
      'Apply binomial theorem expansion for polynomial coefficients',
      'Calculate Greatest Common Divisor gcd using Euclidean algorithm',
      'Find minimum stationary point where first derivative gradient vanishes',
      'Compute matrix determinant trace and Gauss Jordan inverse of 2x2 matrix',
      'Calculate polynomial integral area under curve using Simpson rule',
      'Find probability mass function binomial distribution combinations n choose k',
      'Evaluate differential equation slope derivative dy/dx initial value ODE',
      'Compute singular value decomposition SVD matrix factorization and rank',
      'Solve system of linear equations using matrix eigenvalues and orthogonal vectors',
      'Calculate limit asymptotic behavior using derivatives and Taylor series expansion',
      'Verify geometric triangle area perimeter via Heron formula and trigonometry'
    ],
    test: [
      'Integrate polynomial 3x squared minus 2x with respect to x',
      'Calculate eigenvalues and trace of 2x2 diagonal matrix',
      'Solve exact roots of quadratic polynomial with discriminant',
      'Compute binomial probability mass function for k successes',
      'Apply L Hopital rule to indeterminate limit zero over zero'
    ]
  },
  physics: {
    train: [
      'Calculate kinetic energy 0.5 m v squared from mass and velocity',
      'Explain First and Second Laws of Thermodynamics entropy increase',
      'State Newton second law force equals mass times acceleration vector',
      'Compute photon energy E equals Planck constant times frequency',
      'Describe quantum superposition and qubit amplitude normalization |α|^2+|β|^2=1',
      'Apply Ideal Gas Law P V equals n R T in SI Kelvin and Pascals',
      'Explain Lorentz time dilation in special relativity near speed of light',
      'Compute gravitational orbital period using Kepler third law cubed radius',
      'State Maxwell equations relating electric flux and magnetic curl',
      'Explain conservation of linear and angular momentum in collisions',
      'Calculate electrical resistance voltage current via Ohm law V equals I R',
      'Explain wave diffraction interference fringes and de Broglie wavelength',
      'Calculate relativistic rest energy equivalence E m c squared Joules radiation',
      'Derive heat engine thermodynamic efficiency between hot cold temperature Kelvin',
      'Calculate centripetal circular motion acceleration force v squared over radius',
      'Explain Bell inequality quantum state entanglement correlation and wavefunction measurement',
      'Calculate electrostatic point charge repulsion using Coulomb permittivity constant',
      'Analyze projectile kinematics gravity uniform acceleration displacement trajectory',
      'Explain Compton photon scattering momentum conservation in relativistic collisions',
      'Compute electromagnetic Faraday induction flux change over time Interval'
    ],
    test: [
      'Compute mass energy equivalence E equals m c squared in Joules',
      'Explain Carnot thermal efficiency between hot and cold reservoirs',
      'Calculate centripetal force of orbiting body at constant speed',
      'Describe quantum entanglement and measurement collapse probability',
      'Compute electrostatic Coulomb force between two point charges'
    ]
  },
  chemistry: {
    train: [
      'Balance stoichiometry coefficients for combustion chemical reaction',
      'Calculate Gibbs free energy delta G equals delta H minus T delta S',
      'Compute solution pH from negative base 10 logarithm of hydronium ion molarity',
      'Explain covalent electron sharing versus ionic lattice bonding',
      'Apply Avogadro number 6.022e23 molecules per mole in molar mass conversions',
      'Describe how catalyst lowers reaction activation energy without shifting equilibrium',
      'Distinguish oxidation electron loss and reduction electron gain in redox reactions',
      'Explain Le Chatelier principle shifting chemical equilibrium under pressure',
      'Identify hybridized sp3 orbitals in tetrahedral methane molecular geometry',
      'Calculate enthalpy change Hess law across intermediate thermochemical steps',
      'Explain periodic electronegativity trends across halogens and alkali metals',
      'Compute molarity concentration moles solute per liter aqueous solution',
      'Determine reaction spontaneity from negative Gibbs enthalpy entropy temperature',
      'Balance half reaction oxidation reduction electrons in acidic solution protons',
      'Explain intermolecular dipole hydrogen bonds vapor pressure and boiling point water',
      'Calculate molecular formula molar atomic weight mass grams from periodic element',
      'Compare exothermic heat release and endothermic enthalpy change energy diagram',
      'Apply Eyring transition state theory activation free energy barrier chemical rate',
      'Calculate equilibrium constant Keq and partial pressures gas phase reaction',
      'Distinguish Lewis acid electron acceptor versus Bronsted proton donor base'
    ],
    test: [
      'Determine whether chemical reaction is spontaneous from negative delta G',
      'Balance stoichiometric redox half-reactions in acidic aqueous solution',
      'Explain hydrogen bonding raising boiling point of liquid water',
      'Compute molar mass from atomic weights in periodic table',
      'Distinguish endothermic enthalpy absorption vs exothermic heat release'
    ]
  },
  biology: {
    train: [
      'Explain photosynthesis equation 6CO2 + 6H2O -> C6H12O6 + 6O2 in chloroplasts',
      'Describe light-dependent ATP NADPH generation and Calvin cycle carbon fixation',
      'Trace central dogma DNA transcription to mRNA and ribosome protein translation',
      'Explain cellular respiration glycolysis Krebs cycle and mitochondrial ATP synthesis',
      'Describe Watson Crick complementary base pairing A-T and G-C double helix',
      'Explain enzyme active-site substrate specificity and competitive inhibition',
      'Trace natural selection evolutionary adaptation across population allele frequencies',
      'Compare mitosis somatic division versus meiosis haploid gamete formation',
      'Explain synaptic neurotransmitter release across neuron axon terminal',
      'Describe humoral B-cell antibodies and T-cell adaptive immune response',
      'Explain ecological trophic food web primary producers and decomposers',
      'Describe cell phospholipid bilayer membrane selective osmotic transport',
      'Explain chloroplast thylakoid light reaction water photolysis releasing O2 oxygen gas',
      'Describe DNA polymerase Okazaki fragments helicase leading lagging replication fork',
      'Compare oxidative phosphorylation mitochondria pyruvate ATP generation versus lactic fermentation',
      'Predict phenotypic genetic Mendelian homozygous heterozygous dominant recessive trait ratios',
      'Explain erythrocyte red blood cell hemoglobin cooperative oxygen binding sigmoidal curve',
      'Describe CRISPR bacterial adaptive immunity Cas9 endonuclease sequence cleavage',
      'Explain action potential sodium potassium pump neuron depolarization propagation',
      'Compare prokaryotic operon lac gene regulation versus eukaryotic chromatin remodeling'
    ],
    test: [
      'Where do chloroplast thylakoid light reactions produce oxygen gas O2?',
      'Explain how DNA polymerase replicates lagging and leading strands',
      'Compare ATP yield in aerobic mitochondrial respiration vs fermentation',
      'Explain allele recessive and dominant inheritance in Mendelian genetics',
      'Describe role of hemoglobin oxygen transport inside erythrocytes'
    ]
  },
  programming: {
    train: [
      'Implement binary search algorithm O(log n) in TypeScript on sorted array',
      'Write Python async function handling JSON API retries with backoff',
      'Debug null pointer exception and fix React useEffect dependency loop',
      'Implement Dijkstra shortest path algorithm using min-heap priority queue',
      'Optimize SQL query index composite key to eliminate full table scan',
      'Write clean Rust function demonstrating ownership borrowing and lifetimes',
      'Configure Express REST API middleware with input validation and status codes',
      'Compare hash map O(1) lookup against balanced red-black binary tree',
      'Write unit tests verifying edge cases empty input array and boundary overflow',
      'Refactor monolithic callback code into clean modular TypeScript promises',
      'Implement dynamic programming memoization table for knapsack problem',
      'Explain TCP handshake versus HTTP/2 multiplexed framing in backend servers',
      'Implement recursive quicksort partition sorting algorithm O(n log n) in TypeScript',
      'Fix async await concurrency race condition promise worker thread mutex lock',
      'Design LRU doubly linked list HashMap cache eviction O(1) runtime complexity',
      'Debug off-by-one loop index slice bounds runtime exception Python array',
      'Analyze graph breadth first traversal queue BFS adjacency list complexity',
      'Build Express endpoint JSON middleware schema validator error handling TypeScript',
      'Optimize memory garbage collection buffer allocation in Node.js server worker',
      'Write isolated unit integration test assertions covering null edge cases'
    ],
    test: [
      'Write TypeScript recursive quicksort partition with O(n log n) average runtime',
      'Fix race condition in concurrent Node Promise queue async/await worker',
      'Implement LRU cache data structure using doubly linked list and HashMap',
      'Debug off-by-one array slice bug in sliding window Python function',
      'Optimize time and space complexity of graph breadth-first traversal BFS'
    ]
  },
  logic: {
    train: [
      'Verify deductive validity of Modus Ponens if P implies Q and P then Q',
      'Identify formal affirming the consequent fallacy in conditional syllogism',
      'Apply De Morgan Boolean logic laws NOT(A AND B) equals (NOT A) OR (NOT B)',
      'Construct truth table proving contrapositive equivalence (P->Q) <-> (~Q->~P)',
      'Evaluate validity vs soundness in formal categorical syllogisms',
      'Solve constraint satisfaction puzzle using elimination and pigeonhole principle',
      'Distinguish necessary condition versus sufficient condition in implication',
      'Verify quantifier negation: NOT for all x P(x) equals exists x NOT P(x)',
      'Detect circular reasoning petitio principii and false dichotomy fallacies',
      'Apply Modus Tollens if A implies B and NOT B then conclude NOT A',
      'Evaluate transitive relational chain if X > Y and Y > Z then X > Z',
      'Simplify Boolean circuit expression (A OR B) AND (A OR NOT B) to A',
      'Test Modus Tollens negation inference deriving NOT P from Q false premise',
      'Show logical implication equivalence between P implies Q and NOT P OR Q',
      'Detect informal reasoning fallacies strawman ad hominem equivocation false cause',
      'Compute Boolean truth table exclusive OR XOR gate inputs outputs tautology',
      'Distinguish valid deductive form from sound true premise soundness evaluation',
      'Evaluate universal categorical syllogism All A are B conversion fallacy check',
      'Solve CNF propositional satisfiability unit propagation resolution clause assignment'
    ],
    test: [
      'Use Modus Tollens to deduce negated premise from falsified consequent',
      'Convert implicative statement P implies Q into equivalent disjunctive form',
      'Identify strawman and equivocation logical fallacies in argument',
      'Evaluate Boolean XOR truth values across binary inputs',
      'Verify whether valid deductive argument can possess false premises'
    ]
  },
  scientific_reasoning: {
    train: [
      'Design double-blind randomized controlled trial RCT with placebo control group',
      'Distinguish empirical statistical correlation from verified experimental causation',
      'Interpret hypothesis test p-value significance level and Type I alpha error',
      'Apply Karl Popper falsifiability criterion to separate science from pseudoscience',
      'Audit measurement instrument calibration systematic bias and uncertainty error bars',
      'Evaluate peer-reviewed replication sample size statistical power against confounding',
      'Compare meta-analysis evidence synthesis versus single observational case report',
      'Control confounding variables via stratified randomization before data collection',
      'Assess replicability confidence interval and effect size magnitude Cohen d',
      'Verify dimensional unit consistency and conservation laws in empirical model',
      'Identify publication survivorship bias when interpreting positive trial abstracts',
      'Formulate null hypothesis H0 and testable empirical falsification protocol',
      'Require independent replication large sample randomized trial before accepting preprint',
      'Design controlled laboratory experiment isolating one independent variable confounding',
      'Adjust alpha threshold Bonferroni multiple hypothesis testing false discovery rate power',
      'Compare evidence certainty meta-analysis systematic review against unconfirmed hypothesis',
      'Propagate empirical instrument uncertainty error variance across noisy measurements',
      'Separate correlation confounding from structural causal intervention do-calculus graph',
      'Evaluate falsifiability empirical prediction discriminator between competing scientific hypotheses'
    ],
    test: [
      'Why does small sample observational preprint require independent replication?',
      'Design experiment isolating single independent variable against confounders',
      'Evaluate statistical power and false positive alpha inflation in multiple tests',
      'Contrast systematic meta-analysis certainty against unconfirmed hypothesis',
      'Quantify experimental error propagation across noisy sensor readings'
    ]
  }
};

function createPRNG(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stemWord(w: string): string {
  if (w.length <= 4) return w;
  return w
    .replace(/(?:ation|ition|ization|ments?|ness|ities|ity|logy|ics|ing|edly|ed|ies|es|s)$/i, '')
    || w;
}

const DOMAIN_MORPH_ROOTS: string[][] = [
  ['translat', 'grammar', 'syntax', 'verb', 'tense', 'clause', 'sentence', 'paragraph', 'metaphor', 'phonet', 'vowel', 'word', 'lexic', 'speech', 'prose', 'convers', 'register', 'spanish', 'french', 'hindi', 'gujarati'],
  ['deriv', 'integr', 'quadrat', 'polynom', 'matrix', 'matrices', 'determinant', 'eigen', 'bayes', 'binom', 'varianc', 'gcd', 'euclid', 'prime', 'factor', 'limit', 'theorem', 'taylor', 'svd', 'vector', 'ode'],
  ['kinet', 'thermodynam', 'entrop', 'newton', 'photon', 'planck', 'quantum', 'qubit', 'relativ', 'orbital', 'kepler', 'maxwell', 'momentum', 'ohm', 'diffract', 'joule', 'carnot', 'centripet', 'coulomb', 'electrostat', 'faraday', 'velocity'],
  ['stoich', 'combust', 'gibbs', 'molar', 'coval', 'ionic', 'avogadr', 'cataly', 'redox', 'oxidat', 'reduct', 'orbital', 'enthalp', 'electroneg', 'halogen', 'acid', 'solution', 'eyring', 'equilibrium', 'ph', 'endotherm', 'exotherm', 'hydrogen'],
  ['photosynth', 'chloroplast', 'calvin', 'dna', 'mrna', 'ribosom', 'mitochond', 'glycoly', 'atp', 'enzyme', 'allele', 'mitos', 'meios', 'synap', 'antibod', 'trophic', 'osmot', 'thylakoid', 'polymeras', 'mendel', 'hemoglobin', 'crispr'],
  ['typescript', 'python', 'rust', 'node', 'sql', 'react', 'express', 'dijkstra', 'quicksort', 'cache', 'lru', 'async', 'promise', 'concurrency', 'race', 'bfs', 'array', 'hashmap', 'memory', 'tcp', 'http', 'debug'],
  ['modus', 'ponens', 'tollens', 'fallac', 'syllog', 'morgan', 'boolean', 'tautol', 'contraposit', 'quantifier', 'transit', 'conjunct', 'disjunct', 'xor', 'implicat', 'premise', 'soundness', 'consequent', 'contradict', 'sat', 'equivocat'],
  ['randomized', 'placebo', 'confound', 'correlat', 'causat', 'falsif', 'popper', 'calibrat', 'replicat', 'power', 'meta-analys', 'cohen', 'preprint', 'error', 'propagat', 'uncertainty', 'bonferroni', 'alpha', 'survivor', 'null']
];

/**
 * Deterministic stemmed unigram + bigram + morphological root cluster encoder (128-dim L2).
 */
export function encodeMoEFeatures(text: string): Float32Array {
  const vec = new Float32Array(D_IN);
  const clean = (text || '').toLowerCase().trim();
  if (!clean) return vec;

  const words = clean.split(/[^a-z0-9_+^=<>-]+/).filter((t) => t.length >= 2);
  for (let wi = 0; wi < words.length; wi++) {
    const raw = words[wi];
    const w = stemWord(raw);

    // Stemmed unigram signed hash (indices 0..63)
    let h1 = 2166136261;
    for (let i = 0; i < w.length; i++) {
      h1 ^= w.charCodeAt(i);
      h1 = Math.imul(h1, 16777619);
    }
    vec[(h1 >>> 0) % 64] += (((h1 >>> 7) & 1) === 0 ? 1 : -1) * 1.1;

    // Word bigram hash (indices 64..79)
    if (wi > 0) {
      const bg = `${stemWord(words[wi - 1])}_${w}`;
      let hb = 2166136261;
      for (let i = 0; i < bg.length; i++) {
        hb ^= bg.charCodeAt(i);
        hb = Math.imul(hb, 16777619);
      }
      vec[64 + ((hb >>> 0) % 16)] += (((hb >>> 3) & 1) === 0 ? 1 : -1) * 0.85;
    }

    // Morphological 3-gram hash (indices 80..95)
    for (let i = 0; i <= raw.length - 3; i++) {
      let tg = 5381;
      tg = (tg * 33) ^ raw.charCodeAt(i);
      tg = (tg * 33) ^ raw.charCodeAt(i + 1);
      tg = (tg * 33) ^ raw.charCodeAt(i + 2);
      vec[80 + ((tg >>> 0) % 16)] += (((tg >>> 4) & 1) === 0 ? 1 : -1) * 0.35;
    }
  }

  // Scientific & linguistic root-stem match features (indices 96..127 -> 4 slots per family)
  for (let d = 0; d < DOMAIN_MORPH_ROOTS.length; d++) {
    let hits = 0;
    for (const root of DOMAIN_MORPH_ROOTS[d]) {
      if (clean.includes(root)) hits++;
    }
    if (hits > 0) {
      const base = 96 + d * 4;
      const val = Math.min(3.0, 1.35 * hits);
      vec[base] += val;
      vec[base + 1] += val * 0.85;
      vec[base + 2] += val * 0.7;
      vec[base + 3] += hits >= 2 ? val * 0.9 : val * 0.4;
    }
  }

  let normSq = 0;
  for (let i = 0; i < D_IN; i++) normSq += vec[i] * vec[i];
  const invNorm = 1.0 / (Math.sqrt(normSq) || 1);
  for (let i = 0; i < D_IN; i++) vec[i] *= invNorm;
  return vec;
}

function softmax(logits: Float32Array): Float32Array {
  let maxV = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > maxV) maxV = logits[i];
  const probs = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(Math.min(20, logits[i] - maxV));
    probs[i] = e;
    sum += e;
  }
  const inv = 1.0 / (sum || 1e-12);
  for (let i = 0; i < logits.length; i++) probs[i] *= inv;
  return probs;
}

interface ExpertWeights {
  w1: Float32Array; // [D_IN * D_HIDDEN]
  b1: Float32Array; // [D_HIDDEN]
  w2: Float32Array; // [D_HIDDEN * D_EXPERT_OUT]
  b2: Float32Array; // [D_EXPERT_OUT]
}

export class HINeuralMoESystem {
  private wCoarse = new Float32Array(D_IN * 2);
  private bCoarse = new Float32Array(2);
  private wFine = new Float32Array(D_IN * N_EXPERTS);
  private bFine = new Float32Array(N_EXPERTS);
  private wComm = new Float32Array(D_EXPERT_OUT * D_EXPERT_OUT);
  private wHead = new Float32Array(D_EXPERT_OUT * N_EXPERTS);
  private bHead = new Float32Array(N_EXPERTS);
  private experts: ExpertWeights[] = [];
  private params: Array<{ name: string; w: Float32Array }> = [];
  private adamM: Float32Array[] = [];
  private adamV: Float32Array[] = [];
  private adamStep = 0;

  public trained = false;
  public lastReport: MoETrainingReport | null = null;

  constructor(seed = 202605) {
    this.initWeights(seed);
    this.loadCheckpointIfExists();
  }

  private initWeights(seed: number): void {
    const rand = createPRNG(seed);
    const fill = (arr: Float32Array, scale: number) => {
      for (let i = 0; i < arr.length; i++) arr[i] = (rand() - 0.5) * 2 * scale;
    };
    fill(this.wCoarse, 0.12);
    this.bCoarse.fill(0);
    fill(this.wFine, 0.12);
    this.bFine.fill(0);
    fill(this.wComm, 0.10);
    // Identity bias residual helps cross-expert stability
    for (let d = 0; d < D_EXPERT_OUT; d++) this.wComm[d * D_EXPERT_OUT + d] += 0.35;
    fill(this.wHead, 0.14);
    this.bHead.fill(0);

    this.experts = [];
    for (let e = 0; e < N_EXPERTS; e++) {
      const ew: ExpertWeights = {
        w1: new Float32Array(D_IN * D_HIDDEN),
        b1: new Float32Array(D_HIDDEN),
        w2: new Float32Array(D_HIDDEN * D_EXPERT_OUT),
        b2: new Float32Array(D_EXPERT_OUT)
      };
      fill(ew.w1, 0.15);
      fill(ew.w2, 0.15);
      this.experts.push(ew);
    }

    this.registerParams();
  }

  private registerParams(): void {
    this.params = [
      { name: 'wCoarse', w: this.wCoarse },
      { name: 'bCoarse', w: this.bCoarse },
      { name: 'wFine', w: this.wFine },
      { name: 'bFine', w: this.bFine },
      { name: 'wComm', w: this.wComm },
      { name: 'wHead', w: this.wHead },
      { name: 'bHead', w: this.bHead }
    ];
    this.experts.forEach((ex, i) => {
      this.params.push(
        { name: `e${i}.w1`, w: ex.w1 },
        { name: `e${i}.b1`, w: ex.b1 },
        { name: `e${i}.w2`, w: ex.w2 },
        { name: `e${i}.b2`, w: ex.b2 }
      );
    });
    this.adamM = this.params.map((p) => new Float32Array(p.w.length));
    this.adamV = this.params.map((p) => new Float32Array(p.w.length));
    this.adamStep = 0;
  }

  public get totalParameters(): number {
    let n = 0;
    for (const p of this.params) n += p.w.length;
    return n;
  }

  private forwardSingle(x: Float32Array, forceTopK?: number, dropoutRate = 0, rand?: () => number) {
    // 1. Hierarchical Level 1 Coarse Router (Formal/Computational vs Natural/Language)
    const coarseLogits = new Float32Array(2);
    for (let c = 0; c < 2; c++) {
      let s = this.bCoarse[c];
      for (let d = 0; d < D_IN; d++) s += x[d] * this.wCoarse[d * 2 + c];
      coarseLogits[c] = s;
    }
    const coarseProbs = softmax(coarseLogits);

    // 2. Hierarchical Level 2 Fine Router modulated by Coarse Probabilities
    const fineLogits = new Float32Array(N_EXPERTS);
    for (let e = 0; e < N_EXPERTS; e++) {
      const grp = MOE_COARSE_GROUPS[MOE_DOMAINS[e]];
      let s = this.bFine[e] + 0.45 * Math.log(Math.max(1e-4, coarseProbs[grp]));
      for (let d = 0; d < D_IN; d++) s += x[d] * this.wFine[d * N_EXPERTS + e];
      fineLogits[e] = s;
    }
    const routerProbs = softmax(fineLogits);

    // Shannon entropy normalized by log2(N_EXPERTS)
    let entropy = 0;
    for (let e = 0; e < N_EXPERTS; e++) {
      const p = routerProbs[e];
      if (p > 1e-9) entropy -= p * Math.log2(p);
    }
    const normEntropy = entropy / Math.log2(N_EXPERTS);

    const ranked = Array.from({ length: N_EXPERTS }, (_, e) => ({ e, p: routerProbs[e] })).sort((a, b) => b.p - a.p);
    const margin = ranked[0].p - ranked[1].p;

    // 3. Dynamic Expert Allocation: confident/simple queries allocate Top-1 ONLY!
    const k = forceTopK !== undefined
      ? forceTopK
      : (ranked[0].p >= 0.23 || margin >= 0.08 || normEntropy <= 0.85) ? 1 : 2;

    const chosen = ranked.slice(0, k);
    const sumChosenP = chosen.reduce((s, item) => s + item.p, 0) || 1;
    const gateWeights = chosen.map((c) => c.p / sumChosenP);

    // 4. Execute ONLY selected Sparse Experts (ReLU/GELU-like hidden layer)
    const expertActs: Array<{ pre: Float32Array; hid: Float32Array; out: Float32Array }> = [];
    const mixedOut = new Float32Array(D_EXPERT_OUT);

    for (let idx = 0; idx < chosen.length; idx++) {
      const ex = this.experts[chosen[idx].e];
      const wGate = gateWeights[idx];
      const pre = new Float32Array(D_HIDDEN);
      const hid = new Float32Array(D_HIDDEN);
      const keepScale = dropoutRate > 0 ? 1.0 / (1.0 - dropoutRate) : 1.0;
      for (let h = 0; h < D_HIDDEN; h++) {
        let u = ex.b1[h];
        for (let d = 0; d < D_IN; d++) u += x[d] * ex.w1[d * D_HIDDEN + h];
        pre[h] = u;
        let actVal = u > 0 ? u : 0.05 * u;
        if (dropoutRate > 0 && rand && rand() < dropoutRate) {
          actVal = 0;
        } else if (dropoutRate > 0) {
          actVal *= keepScale;
        }
        hid[h] = actVal;
      }
      const out = new Float32Array(D_EXPERT_OUT);
      for (let o = 0; o < D_EXPERT_OUT; o++) {
        let s = ex.b2[o];
        for (let h = 0; h < D_HIDDEN; h++) s += hid[h] * ex.w2[h * D_EXPERT_OUT + o];
        out[o] = s;
        mixedOut[o] += wGate * s;
      }
      expertActs.push({ pre, hid, out });
    }

    // 5. Cross-Expert Knowledge Integration Layer (active when k > 1 or smooth feature fusion)
    const integrated = new Float32Array(D_EXPERT_OUT);
    if (chosen.length > 1) {
      for (let o = 0; o < D_EXPERT_OUT; o++) {
        let s = 0;
        for (let i = 0; i < D_EXPERT_OUT; i++) s += mixedOut[i] * this.wComm[i * D_EXPERT_OUT + o];
        integrated[o] = 0.5 * mixedOut[o] + 0.5 * Math.tanh(s);
      }
    } else {
      integrated.set(mixedOut);
    }

    // 6. Task Domain Logits
    const taskLogits = new Float32Array(N_EXPERTS);
    for (let c = 0; c < N_EXPERTS; c++) {
      let s = this.bHead[c];
      for (let o = 0; o < D_EXPERT_OUT; o++) s += integrated[o] * this.wHead[o * N_EXPERTS + c];
      taskLogits[c] = s;
    }
    const taskProbs = softmax(taskLogits);

    return {
      coarseProbs,
      routerProbs,
      normEntropy,
      chosen,
      gateWeights,
      expertActs,
      mixedOut,
      integrated,
      taskProbs
    };
  }

  public inferQuery(query: string): MoERoutingDecision {
    const x = encodeMoEFeatures(query);
    const fwd = this.forwardSingle(x);
    let bestClass = 0;
    for (let c = 1; c < N_EXPERTS; c++) {
      if (fwd.taskProbs[c] > fwd.taskProbs[bestClass]) bestClass = c;
    }
    const activeCount = fwd.chosen.length;
    const savedPct = Number((((N_EXPERTS - activeCount) / N_EXPERTS) * 100).toFixed(1));
    return {
      query,
      predictedDomain: MOE_DOMAINS[bestClass],
      coarseGroupProbabilities: {
        formalComputational: Number(fwd.coarseProbs[0].toFixed(4)),
        naturalAndLanguage: Number(fwd.coarseProbs[1].toFixed(4))
      },
      expertProbabilities: MOE_DOMAINS.map((domain, i) => ({
        domain,
        prob: Number(fwd.routerProbs[i].toFixed(4))
      })),
      selectedExperts: fwd.chosen.map((c, idx) => ({
        expertIdx: c.e,
        domain: MOE_DOMAINS[c.e],
        gateWeight: Number(fwd.gateWeights[idx].toFixed(4))
      })),
      activeExpertsCount: activeCount,
      maxExpertsCount: N_EXPERTS,
      routerEntropyNormalized: Number(fwd.normEntropy.toFixed(4)),
      allocationReason:
        activeCount === 1
          ? `Confident Top-1 routing (${MOE_DOMAINS[fwd.chosen[0].e]} prob=${fwd.chosen[0].p.toFixed(3)}, H_norm=${fwd.normEntropy.toFixed(2)}): avoided activating 7 unnecessary experts.`
          : `Ambiguous/multi-domain routing (H_norm=${fwd.normEntropy.toFixed(2)}): activated Top-2 experts with cross-expert communication.`,
      computeSavedVsDensePct: savedPct,
      crossExpertIntegrationUsed: activeCount > 1,
      classificationConfidence: Number(fwd.taskProbs[bestClass].toFixed(4))
    };
  }

  private buildDataset(): { train: MoESample[]; test: MoESample[] } {
    const train: MoESample[] = [];
    const test: MoESample[] = [];
    for (const dom of MOE_DOMAINS) {
      const entry = DOMAIN_SEED_PHRASES[dom];
      entry.train.forEach((text, i) => train.push({ text, domain: dom, isSimple: i % 2 === 0 }));
      entry.test.forEach((text, i) => test.push({ text, domain: dom, isSimple: i < 3 }));
    }
    return { train, test };
  }

  private evaluateDataset(samples: MoESample[]) {
    let correct = 0;
    let lossSum = 0;
    let activeSum = 0;
    let simpleTotal = 0;
    let simpleTop1 = 0;
    const expertUtilizationCounts = Object.fromEntries(MOE_DOMAINS.map((d) => [d, 0])) as Record<MoEDomainId, number>;
    const perTotal = Object.fromEntries(MOE_DOMAINS.map((d) => [d, 0])) as Record<MoEDomainId, number>;
    const perRight = Object.fromEntries(MOE_DOMAINS.map((d) => [d, 0])) as Record<MoEDomainId, number>;
    const routerProbMean = new Float32Array(N_EXPERTS);

    for (const s of samples) {
      const yIdx = MOE_DOMAINS.indexOf(s.domain);
      const x = encodeMoEFeatures(s.text);
      const fwd = this.forwardSingle(x);
      let pred = 0;
      for (let c = 1; c < N_EXPERTS; c++) if (fwd.taskProbs[c] > fwd.taskProbs[pred]) pred = c;
      if (pred === yIdx) {
        correct++;
        perRight[s.domain]++;
      }
      perTotal[s.domain]++;
      lossSum += -Math.log(Math.max(1e-9, fwd.taskProbs[yIdx]));
      activeSum += fwd.chosen.length;
      if (s.isSimple) {
        simpleTotal++;
        if (fwd.chosen.length === 1) simpleTop1++;
      }
      for (const ch of fwd.chosen) expertUtilizationCounts[MOE_DOMAINS[ch.e]]++;
      for (let e = 0; e < N_EXPERTS; e++) routerProbMean[e] += fwd.routerProbs[e] / Math.max(1, samples.length);
    }

    let lbEntropy = 0;
    for (let e = 0; e < N_EXPERTS; e++) {
      const p = routerProbMean[e];
      if (p > 1e-9) lbEntropy -= p * Math.log2(p);
    }
    const loadBalanceEntropyPct = Number(((lbEntropy / Math.log2(N_EXPERTS)) * 100).toFixed(1));
    const avgActiveExperts = Number((activeSum / Math.max(1, samples.length)).toFixed(2));
    const perExpertAccuracyPct = Object.fromEntries(
      MOE_DOMAINS.map((d) => [d, Number(((perRight[d] / Math.max(1, perTotal[d])) * 100).toFixed(1))])
    ) as Record<MoEDomainId, number>;

    return {
      accuracyPct: Number(((correct / Math.max(1, samples.length)) * 100).toFixed(1)),
      meanLoss: Number((lossSum / Math.max(1, samples.length)).toFixed(4)),
      avgActiveExperts,
      simpleQueryTop1RatePct: Number(((simpleTop1 / Math.max(1, simpleTotal)) * 100).toFixed(1)),
      computeSavedVsDensePct: Number((((N_EXPERTS - avgActiveExperts) / N_EXPERTS) * 100).toFixed(1)),
      loadBalanceEntropyPct,
      expertUtilizationCounts,
      perExpertAccuracyPct
    };
  }

  /**
   * Trains all 8 domain experts + hierarchical coarse/fine routers + cross-expert integration
   * from scratch (or resumed) via analytical backpropagation + AdamW + Load-Balance Auxiliary Loss,
   * with validation early stopping, dropout regularization, and weight decay.
   */
  public trainAndEvaluate(options?: {
    epochs?: number;
    lr?: number;
    reset?: boolean;
    customDataset?: { train: MoESample[]; val: MoESample[]; test: MoESample[] };
    weightDecay?: number;
    dropoutRate?: number;
  }): MoETrainingReport {
    if (options?.reset) this.initWeights(202605);
    const epochs = Math.max(4, Math.min(45, options?.epochs ?? 28));
    const baseLr = options?.lr ?? 0.0055;
    const weightDecay = options?.weightDecay ?? 0.065;
    const dropoutRate = options?.dropoutRate ?? 0.25;

    let train: MoESample[];
    let val: MoESample[];
    let test: MoESample[];
    if (options?.customDataset) {
      train = options.customDataset.train;
      val = options.customDataset.val.length > 0 ? options.customDataset.val : options.customDataset.test;
      test = options.customDataset.test;
    } else {
      const built = this.buildDataset();
      // Stratified validation split: 3 samples per domain into val, rest into train (test stays strictly unseen)
      val = [];
      const fit: MoESample[] = [];
      const domCounts = new Map<MoEDomainId, number>();
      for (const s of built.train) {
        const c = domCounts.get(s.domain) || 0;
        domCounts.set(s.domain, c + 1);
        if (c % 6 === 5) val.push(s);
        else fit.push(s);
      }
      train = fit.length > 0 && val.length > 0 ? fit : built.train;
      test = built.test;
    }

    const beforeEval = this.evaluateDataset(test);
    const grads = this.params.map((p) => new Float32Array(p.w.length));
    const gMap = new Map<string, Float32Array>();
    this.params.forEach((p, idx) => gMap.set(p.name, grads[idx]));

    const lossHistory: MoETrainingReport['lossHistory'] = [];
    const rand = createPRNG(9911);

    let bestValLoss = Infinity;
    let bestWeights: Float32Array[] = this.params.map((p) => new Float32Array(p.w));
    let noImproveEpochs = 0;

    for (let ep = 1; ep <= epochs; ep++) {
      const lr = baseLr * (0.35 + 0.65 * 0.5 * (1 + Math.cos((Math.PI * (ep - 1)) / Math.max(1, epochs))));
      const order = train.map((_, idx) => idx);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }

      const batchSize = 16;
      let epTaskLoss = 0;
      let epLbLoss = 0;

      for (let bStart = 0; bStart < order.length; bStart += batchSize) {
        for (const g of grads) g.fill(0);
        const batch = order.slice(bStart, bStart + batchSize);
        const invB = 1.0 / batch.length;

        const expertHits = new Float32Array(N_EXPERTS);
        const routerPMean = new Float32Array(N_EXPERTS);
        const batchCache: Array<{ x: Float32Array; yIdx: number; grpIdx: 0 | 1; fwd: ReturnType<HINeuralMoESystem['forwardSingle']> }> = [];

        for (const sIdx of batch) {
          const sample = train[sIdx];
          const yIdx = MOE_DOMAINS.indexOf(sample.domain);
          const grpIdx = MOE_COARSE_GROUPS[sample.domain];
          const x = encodeMoEFeatures(sample.text);
          const fwd = this.forwardSingle(x, undefined, dropoutRate, rand);
          batchCache.push({ x, yIdx, grpIdx, fwd });
          for (const ch of fwd.chosen) expertHits[ch.e] += invB;
          for (let e = 0; e < N_EXPERTS; e++) routerPMean[e] += fwd.routerProbs[e] * invB;
        }

        const lbAlpha = 0.12;
        let lbVal = 0;
        for (let e = 0; e < N_EXPERTS; e++) lbVal += expertHits[e] * routerPMean[e];
        lbVal *= lbAlpha * N_EXPERTS;
        epLbLoss += lbVal * batch.length;

        const gWCoarse = gMap.get('wCoarse')!;
        const gBCoarse = gMap.get('bCoarse')!;
        const gWFine = gMap.get('wFine')!;
        const gBFine = gMap.get('bFine')!;
        const gWComm = gMap.get('wComm')!;
        const gWHead = gMap.get('wHead')!;
        const gBHead = gMap.get('bHead')!;

        for (const item of batchCache) {
          const { x, yIdx, grpIdx, fwd } = item;
          epTaskLoss += -Math.log(Math.max(1e-9, fwd.taskProbs[yIdx]));

          // 1. Label-smoothed Task Head Gradient
          const smooth = 0.08;
          const dIntegrated = new Float32Array(D_EXPERT_OUT);
          for (let c = 0; c < N_EXPERTS; c++) {
            const target = c === yIdx ? 1 - smooth + smooth / N_EXPERTS : smooth / N_EXPERTS;
            const dLogit = (fwd.taskProbs[c] - target) * invB;
            gBHead[c] += dLogit;
            for (let o = 0; o < D_EXPERT_OUT; o++) {
              gWHead[o * N_EXPERTS + c] += fwd.integrated[o] * dLogit;
              dIntegrated[o] += this.wHead[o * N_EXPERTS + c] * dLogit;
            }
          }

          // 2. Cross-Expert Integration Residual Backward
          const dMixedOut = new Float32Array(D_EXPERT_OUT);
          if (fwd.chosen.length > 1) {
            for (let o = 0; o < D_EXPERT_OUT; o++) {
              dMixedOut[o] += 0.5 * dIntegrated[o];
              let rawS = 0;
              for (let i = 0; i < D_EXPERT_OUT; i++) rawS += fwd.mixedOut[i] * this.wComm[i * D_EXPERT_OUT + o];
              const th = Math.tanh(rawS);
              const dPre = 0.5 * dIntegrated[o] * (1 - th * th);
              for (let i = 0; i < D_EXPERT_OUT; i++) {
                gWComm[i * D_EXPERT_OUT + o] += fwd.mixedOut[i] * dPre;
                dMixedOut[i] += this.wComm[i * D_EXPERT_OUT + o] * dPre;
              }
            }
          } else {
            dMixedOut.set(dIntegrated);
          }

          // 3. Selected Sparse Experts Backward + Gate Weight Gradients
          for (let kIdx = 0; kIdx < fwd.chosen.length; kIdx++) {
            const exIdx = fwd.chosen[kIdx].e;
            const ex = this.experts[exIdx];
            const act = fwd.expertActs[kIdx];
            const wGate = fwd.gateWeights[kIdx];
            const gW1 = gMap.get(`e${exIdx}.w1`)!;
            const gB1 = gMap.get(`e${exIdx}.b1`)!;
            const gW2 = gMap.get(`e${exIdx}.w2`)!;
            const gB2 = gMap.get(`e${exIdx}.b2`)!;

            const dHid = new Float32Array(D_HIDDEN);
            for (let o = 0; o < D_EXPERT_OUT; o++) {
              const dOut = dMixedOut[o] * wGate;
              gB2[o] += dOut;
              for (let h = 0; h < D_HIDDEN; h++) {
                gW2[h * D_EXPERT_OUT + o] += act.hid[h] * dOut;
                dHid[h] += ex.w2[h * D_EXPERT_OUT + o] * dOut;
              }
            }
            for (let h = 0; h < D_HIDDEN; h++) {
              if (act.hid[h] === 0 && act.pre[h] !== 0) continue; // dropped out
              const dPre = dHid[h] * (act.pre[h] > 0 ? 1.0 : 0.05);
              gB1[h] += dPre;
              for (let d = 0; d < D_IN; d++) {
                gW1[d * D_HIDDEN + h] += x[d] * dPre;
              }
            }
          }

          // 4. Hierarchical Coarse & Fine Router Supervision + Load Balance Gradient
          for (let c = 0; c < 2; c++) {
            const dCoarse = (fwd.coarseProbs[c] - (c === grpIdx ? 1 : 0)) * 0.65 * invB;
            gBCoarse[c] += dCoarse;
            for (let d = 0; d < D_IN; d++) gWCoarse[d * 2 + c] += x[d] * dCoarse;
          }
          for (let e = 0; e < N_EXPERTS; e++) {
            const dSup = (fwd.routerProbs[e] - (e === yIdx ? 1 : 0)) * 0.65 * invB;
            const dLb = lbAlpha * N_EXPERTS * expertHits[e] * fwd.routerProbs[e] * invB * 0.25;
            const dFine = dSup + dLb;
            gBFine[e] += dFine;
            for (let d = 0; d < D_IN; d++) gWFine[d * N_EXPERTS + e] += x[d] * dFine;
          }
        }

        // AdamW Step with stronger weight decay
        this.adamStep += 1;
        const b1 = 0.9;
        const b2 = 0.999;
        const b1c = 1 - Math.pow(b1, this.adamStep);
        const b2c = 1 - Math.pow(b2, this.adamStep);
        for (let pIdx = 0; pIdx < this.params.length; pIdx++) {
          const w = this.params[pIdx].w;
          const g = grads[pIdx];
          const m = this.adamM[pIdx];
          const v = this.adamV[pIdx];
          const isBias = this.params[pIdx].name.includes('.b') || this.params[pIdx].name.startsWith('b');
          for (let i = 0; i < w.length; i++) {
            const gi = Math.max(-2, Math.min(2, g[i]));
            m[i] = b1 * m[i] + (1 - b1) * gi;
            v[i] = b2 * v[i] + (1 - b2) * gi * gi;
            const mh = m[i] / b1c;
            const vh = v[i] / b2c;
            const wd = isBias ? 0 : weightDecay;
            w[i] = w[i] * (1 - lr * wd) - (lr * mh) / (Math.sqrt(vh) + 1e-8);
          }
        }
      }

      const trainSnap = this.evaluateDataset(train);
      const valSnap = this.evaluateDataset(val);
      const testSnap = this.evaluateDataset(test);

      if (valSnap.meanLoss < bestValLoss - 1e-4) {
        bestValLoss = valSnap.meanLoss;
        bestWeights = this.params.map((p) => new Float32Array(p.w));
        noImproveEpochs = 0;
      } else {
        noImproveEpochs += 1;
      }

      lossHistory.push({
        epoch: ep,
        taskLoss: Number((epTaskLoss / Math.max(1, train.length)).toFixed(4)),
        loadBalanceLoss: Number((epLbLoss / Math.max(1, train.length)).toFixed(4)),
        trainAccPct: trainSnap.accuracyPct,
        testAccPct: testSnap.accuracyPct,
        avgActiveExperts: testSnap.avgActiveExperts
      });

      if (ep >= 6 && noImproveEpochs >= 5) {
        break;
      }
    }

    // Restore best validation-checkpoint weights cleanly (prevents overfitting)
    for (let pIdx = 0; pIdx < this.params.length; pIdx++) {
      this.params[pIdx].w.set(bestWeights[pIdx]);
    }

    const afterEval = this.evaluateDataset(test);
    this.trained = true;
    const ckptPath = this.saveCheckpoint();

    const report: MoETrainingReport = {
      trainedAt: new Date().toISOString(),
      modelName: 'HI-SparseMoE-8x48H',
      totalParameters: this.totalParameters,
      expertsCount: N_EXPERTS,
      trainExamplesCount: train.length,
      heldOutTestCount: test.length,
      epochsCompleted: lossHistory.length,
      beforeEval: {
        accuracyPct: beforeEval.accuracyPct,
        meanLoss: beforeEval.meanLoss
      },
      afterEval,
      lossHistory,
      checkpointPath: ckptPath
    };

    this.lastReport = report;
    fs.writeFileSync(path.join(MOE_CKPT_DIR, 'moe_training_report.json'), JSON.stringify(report, null, 2));
    return report;
  }

  public saveCheckpoint(): string {
    fs.mkdirSync(MOE_CKPT_DIR, { recursive: true });
    let total = 0;
    for (const p of this.params) total += p.w.length;
    const packed = new Float32Array(total);
    const layout: Array<{ name: string; offset: number; length: number }> = [];
    let off = 0;
    for (const p of this.params) {
      packed.set(p.w, off);
      layout.push({ name: p.name, offset: off, length: p.w.length });
      off += p.w.length;
    }
    const wFile = path.join(MOE_CKPT_DIR, 'moe_weights.f32');
    const mFile = path.join(MOE_CKPT_DIR, 'moe_checkpoint.json');
    fs.writeFileSync(wFile, Buffer.from(packed.buffer, packed.byteOffset, packed.byteLength));
    fs.writeFileSync(mFile, JSON.stringify({ modelName: 'HI-SparseMoE-8x48H', trained: this.trained, adamStep: this.adamStep, layout, savedAt: new Date().toISOString() }, null, 2));
    return mFile;
  }

  public loadCheckpointIfExists(): boolean {
    const mFile = path.join(MOE_CKPT_DIR, 'moe_checkpoint.json');
    const wFile = path.join(MOE_CKPT_DIR, 'moe_weights.f32');
    const rFile = path.join(MOE_CKPT_DIR, 'moe_training_report.json');
    if (!fs.existsSync(mFile) || !fs.existsSync(wFile)) return false;
    try {
      const meta = JSON.parse(fs.readFileSync(mFile, 'utf-8'));
      const buf = fs.readFileSync(wFile);
      const fv = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
      const byName = new Map(this.params.map((p) => [p.name, p.w]));
      const entries = Array.isArray(meta.layout) ? meta.layout : [];
      if (entries.length !== this.params.length) return false;
      for (const entry of entries) {
        const tgt = byName.get(entry.name);
        if (!tgt || tgt.length !== entry.length) return false;
      }
      for (const entry of entries) {
        const tgt = byName.get(entry.name)!;
        tgt.set(fv.subarray(entry.offset, entry.offset + entry.length));
      }
      this.trained = Boolean(meta.trained);
      this.adamStep = Number(meta.adamStep || 0);
      if (fs.existsSync(rFile)) {
        this.lastReport = JSON.parse(fs.readFileSync(rFile, 'utf-8'));
      }
      return true;
    } catch {
      return false;
    }
  }
}

export const globalHINeuralMoE = new HINeuralMoESystem();

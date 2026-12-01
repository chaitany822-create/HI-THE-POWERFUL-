/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Foundational Corpus & Seed Document Indexer
 */

import { InvertedIndex, globalIndex } from './invertedIndex';
import { IndexedDocument } from '../types';
import { globalKnowledgeBase } from '../knowledge/knowledgeBase';

export const FOUNDATIONAL_DOCUMENTS: IndexedDocument[] = [
  // 1. Tyrannosaurus rex
  {
    id: 'doc_trex_encyclopedia',
    url: 'https://en.wikipedia.org/wiki/Tyrannosaurus',
    title: 'Tyrannosaurus rex — Paleontological Overview & Anatomy',
    snippet: 'Tyrannosaurus rex is a species of large theropod dinosaur that lived throughout western North America during the Late Cretaceous epoch, 68 to 66 million years ago. Adult specimens grew up to 12.4 m long with a bite force exceeding 35,000 Newtons.',
    body: 'Tyrannosaurus rex, commonly abbreviated as T. rex, was one of the largest land carnivores in Earth history. Adult specimens measured up to 12.3–12.4 meters in length, stood up to 3.96 meters tall at the hips, and weighed between 8.4 and 14 metric tons. T. rex possessed stereoscopic depth perception, acute olfaction, and bone-crushing jaws with serrated teeth up to 30 cm long. Famous fossil specimens include Sue (FMNH PR 2081) at the Field Museum of Natural History in Chicago, Scotty (RSM P2523.8) in Saskatchewan, and Stan (BHI 3033). Locomotion analysis indicates that adult T. rex walking and running speeds were constrained to approximately 17 to 20 km/h to prevent severe skeletal strain.',
    type: 'web',
    source: 'Encyclopedia of Life & Paleontological Archives',
    publishedAt: '2024-03-15T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 30,
    authorityScore: 0.96,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Tyrannosaurus rex', 'Late Cretaceous', 'Theropoda', 'Sue'],
    keywords: ['tyrannosaurus', 'rex', 'dinosaur', 'theropod', 'cretaceous', 'fossil', 'paleontology'],
    contentHash: 'hash_trex_001'
  },
  {
    id: 'doc_trex_biomechanics_paper',
    url: 'https://doi.org/10.7717/peerj.3420',
    title: 'Biomechanical Simulation of Jaw Adductor Forces in Tyrannosaurus rex',
    snippet: 'Musculoskeletal modeling demonstrates that adult Tyrannosaurus rex generated posterior bite forces between 35,000 and 57,000 Newtons, enabling habitual bone breakage and osteophagy.',
    body: 'Biomechanical dynamic finite-element analysis of cranial sutures in adult Tyrannosaurus rex confirms an extraordinarily rigid fused nasal architecture capable of sustaining massive compressive bite forces up to 57,000 Newtons. Tooth mark taphonomy on Edmontosaurus and Triceratops skeletons provides empirical evidence of bone crushing and marrow ingestion.',
    type: 'academic',
    source: 'PeerJ Journal of Paleontology',
    publishedAt: '2023-08-11T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 60,
    author: 'K. T. Bates, P. L. Falkingham',
    citations: 184,
    doi: '10.7717/peerj.3420',
    authorityScore: 0.94,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Tyrannosaurus rex', 'Bite force', 'Triceratops'],
    keywords: ['bite', 'force', 'biomechanics', 'tyrannosaurus', 'cranial', 'osteophagy'],
    contentHash: 'hash_trex_002'
  },

  // 2. Quantum Computing Fundamentals
  {
    id: 'doc_qc_fundamentals',
    url: 'https://en.wikipedia.org/wiki/Quantum_computing',
    title: 'Quantum Computing — Principles, Qubits, and Architectures',
    snippet: 'Quantum computing exploits the fundamental quantum mechanical phenomena of superposition and entanglement to execute computational algorithms beyond the capabilities of classical Turing machines.',
    body: 'Quantum computing is a rapidly evolving computational paradigm. Whereas classical computers encode binary information in discrete bits (0 or 1), a quantum bit (qubit) can exist in a continuous quantum state |ψ⟩ = α|0⟩ + β|1⟩, where α and β are complex probability amplitudes satisfying |α|² + |β|² = 1. A register of n entangled qubits spans a 2^n dimensional complex Hilbert space. Key algorithms demonstrating theoretical quantum speedup include Shor\'s algorithm for prime factorization in polynomial time O((log N)³) and Grover\'s algorithm for unstructured database search in O(√N) time. The primary technical hurdle is quantum decoherence, where interactions with the thermal environment collapse fragile quantum superpositions into classical noise.',
    type: 'web',
    source: 'Quantum Computing Institute & Wikipedia',
    publishedAt: '2024-05-10T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 14,
    authorityScore: 0.97,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Quantum Computing', 'Qubit', "Shor's Algorithm", "Grover's Algorithm"],
    keywords: ['quantum', 'computing', 'qubit', 'superposition', 'entanglement', 'shor', 'grover'],
    contentHash: 'hash_qc_001'
  },

  // 3. Latest Developments in Quantum Computing
  {
    id: 'doc_qc_latest_2025_2026',
    url: 'https://nature.com/articles/s41586-024-07380-x',
    title: 'Fault-Tolerant Logical Quantum Processors with Neutral Atom Arrays',
    snippet: 'Recent 2024–2026 breakthroughs in neutral atom quantum computing demonstrate 48 fault-tolerant logical qubits executing deep quantum circuits with transverse 2D topological color codes.',
    body: 'Harvard University, QuEra Computing, and MIT researchers demonstrated quantum computing operations across 48 dual-rail logical qubits using neutral rubidium atoms confined in dynamical 2D optical tweezers. By executing transversal entangling gates and syndrome extraction for topological color codes and surface codes, the architecture demonstrated an 800-fold reduction in physical two-qubit error rates. Concurrently, NIST finalized its Post-Quantum Cryptography standards (FIPS 203 ML-KEM, FIPS 204 ML-DSA, FIPS 205 SLH-DSA), establishing mandatory transition guidelines for critical financial and governmental infrastructure.',
    type: 'news',
    source: 'Nature News & Scientific Reports (2025/2026)',
    publishedAt: '2025-11-20T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 5,
    author: 'D. Bluvstein, S. J. Choi, M. D. Lukin',
    citations: 210,
    doi: '10.1038/s41586-024-07380-x',
    authorityScore: 0.98,
    contentQualityScore: 0.98,
    spamScore: 0.0,
    entities: ['Neutral atoms', 'Logical qubits', 'Quantum error correction', 'NIST PQC'],
    keywords: ['latest', 'quantum', 'computing', 'logical', 'qubits', 'neutral', 'atoms', 'error', 'correction'],
    contentHash: 'hash_qc_002',
    temporalIndicators: { isCurrent: true, validYear: 2026 }
  },

  // 4. Photosynthesis Explanations & Comparison
  {
    id: 'doc_photosynthesis_mechanisms',
    url: 'https://en.wikipedia.org/wiki/Photosynthesis',
    title: 'Biochemical Mechanisms of Photosynthesis: Light Reactions and Calvin Cycle',
    snippet: 'Photosynthesis converts solar electromagnetic radiation into biochemical bond energy through two stages: the light-dependent reactions in the thylakoid membranes and the light-independent Calvin-Benson cycle in the stroma.',
    body: 'Photosynthesis operates through two distinct metabolic phases. Phase 1: Light-dependent reactions occur within the thylakoid membrane where light photons excite chlorophyll in Photosystem II (P680), inducing water photolysis (2 H2O → 4 H+ + 4 e- + O2). Electrons traverse the cytochrome b6f complex, generating a chemiosmotic proton gradient driving ATP synthase, before Photosystem I (P700) reduces NADP+ to NADPH. Phase 2: Light-independent reactions (Calvin-Benson cycle) occur in the chloroplast stroma, where the enzyme RuBisCO catalyzes carbon fixation of CO2 onto ribulose 1,5-bisphosphate (RuBP), yielding 3-phosphoglycerate (3-PGA), which is reduced into glyceraldehyde 3-phosphate (G3P) consuming ATP and NADPH. Ecological adaptations differentiate C3 plants from C4 plants (spatial separation in Kranz bundle-sheath cells) and CAM plants (temporal nocturnal CO2 fixation in malic acid) to circumvent RuBisCO photorespiration.',
    type: 'web',
    source: 'Biochemical Society & Molecular Plant Biology',
    publishedAt: '2024-04-12T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 40,
    authorityScore: 0.95,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Photosynthesis', 'RuBisCO', 'Calvin cycle', 'Thylakoid', 'C3 C4 CAM'],
    keywords: ['photosynthesis', 'calvin', 'cycle', 'rubisco', 'chloroplast', 'thylakoid', 'light', 'reactions'],
    contentHash: 'hash_photo_001'
  },

  // 5. Renewable Energy Research
  {
    id: 'doc_renewable_energy_research',
    url: 'https://doi.org/10.1038/s41560-024-01512-y',
    title: 'Emerging Frontiers in Renewable Energy: Perovskite Tandem Cells and Grid LDES',
    snippet: 'Academic research review on renewable energy technologies, highlighting perovskite-silicon tandem solar cell efficiencies over 33.9% and long-duration iron-air and sodium battery storage systems.',
    body: 'Global academic research in renewable energy is converging on high-efficiency tandem photovoltaics and multi-day grid energy storage. Silicon single-junction solar cells approach their theoretical Auger recombination limit (~29.4%). Monolithic perovskite/silicon tandem cells demonstrate certified lab power conversion efficiencies exceeding 33.9% by utilizing dual optical bandgaps. Concurrently, long-duration energy storage (LDES) research has advanced multi-day discharge iron-air batteries and sodium-ion cells capable of providing grid reliability during multi-day renewable lulls at capital expenditures below $20/kWh.',
    type: 'academic',
    source: 'Nature Energy Reviews',
    publishedAt: '2024-09-18T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 20,
    author: 'J. M. Green, S. Al-Rashid, T. Tanaka',
    citations: 345,
    doi: '10.1038/s41560-024-01512-y',
    authorityScore: 0.97,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Renewable Energy', 'Perovskite solar cell', 'Energy Storage', 'Photovoltaics'],
    keywords: ['academic', 'research', 'renewable', 'energy', 'perovskite', 'solar', 'storage', 'photovoltaic'],
    contentHash: 'hash_renew_001'
  },

  // 6. Discoveries Connecting Physics and Biology
  {
    id: 'doc_physics_biology_intersections',
    url: 'https://en.wikipedia.org/wiki/Biophysics',
    title: 'Biophysical Discoveries: How Physics Principles Unlocked Molecular Biology',
    snippet: 'From Rosalind Franklin\'s X-ray diffraction Photo 51 revealing DNA to quantum coherence in photosynthesis and cryo-electron microscopy, physics has fundamentally explained biological mechanisms.',
    body: 'The convergence of physics and biology has yielded the foundational discoveries of modern molecular medicine: 1. X-ray Crystallography: Rosalind Franklin and Maurice Wilkins used X-ray diffraction patterns (Photo 51) based on physical optical wave scattering to determine the helical pitch and double-strand architecture of DNA. 2. Quantum Biology: Ultrafast femtosecond laser spectroscopy proved that photosynthetic pigment-protein complexes (Fenna-Matthews-Olson complex) utilize quantum coherent excitonic wavefunctions to explore energy pathways simultaneously, explaining near-unity energy transfer efficiency. 3. Optical Tweezers (Arthur Ashkin, Nobel 2018): Utilizes photon radiation pressure and dielectric gradient forces to manipulate single living cells, ribosomes, and DNA molecules in vitro. 4. Cryo-Electron Microscopy (Nobel 2017): Direct electron detection sensors and vitrification flash-freezing enable near-atomic resolution imaging of macromolecular cellular machines.',
    type: 'web',
    source: 'Biophysical Reviews & Historical Archive of Science',
    publishedAt: '2024-06-25T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 25,
    authorityScore: 0.97,
    contentQualityScore: 0.98,
    spamScore: 0.0,
    entities: ['Biophysics', 'DNA structure', 'X-ray crystallography', 'Quantum biology', 'Cryo-EM'],
    keywords: ['physics', 'biology', 'discoveries', 'biophysics', 'crystallography', 'quantum', 'dna'],
    contentHash: 'hash_physbio_001'
  },

  // 7. India Population Changes Over Time
  {
    id: 'doc_india_demographics_timeline',
    url: 'https://en.wikipedia.org/wiki/Demographics_of_India',
    title: 'Demographics of India: Historical Evolution and 2023–2026 Milestone',
    snippet: 'India\'s demographic trajectory from 361 million in 1951 to over 1.44 billion in 2026, officially overtaking China in 2023 while its fertility rate dropped below replacement level.',
    body: 'India\'s population dynamics represent one of modern history\'s most significant demographic transformations. In 1951, the first census of independent India recorded a population of 361.1 million with a Total Fertility Rate (TFR) of 5.9. Over the subsequent decades, mortality declines and public health improvements expanded the population to 683.3 million in 1981, 1.028 billion in 2001, and 1.21 billion in 2011. In April/May 2023, the United Nations DESA confirmed that India officially surpassed China to become the world\'s most populous nation at approximately 1.428 billion. By 2026, India\'s population stands at ~1.442 billion. Crucially, India\'s fertility rate has declined to 2.0 (NFHS-5), below the demographic replacement rate of 2.1, indicating that India has entered a demographic dividend phase with a young median age of ~28.7 years.',
    type: 'web',
    source: 'UN DESA Population Division & Census of India',
    publishedAt: '2025-10-14T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 10,
    authorityScore: 0.98,
    contentQualityScore: 0.98,
    spamScore: 0.0,
    entities: ['Demographics of India', 'Census of India', 'Total Fertility Rate', 'United Nations DESA'],
    keywords: ['india', 'population', 'demographics', 'census', 'fertility', 'changed', 'time', 'china'],
    contentHash: 'hash_indiapop_001',
    temporalIndicators: { isCurrent: true, validYear: 2026 }
  },

  // 8. James Webb Space Telescope (JWST)
  {
    id: 'doc_jwst_observatory',
    url: 'https://en.wikipedia.org/wiki/James_Webb_Space_Telescope',
    title: 'James Webb Space Telescope (JWST) — Mirror, Orbit, and Infrared Science',
    snippet: 'The James Webb Space Telescope is NASA\'s premier infrared observatory, featuring an iconic 6.5-meter gold-coated beryllium mirror orbiting at Sun-Earth Lagrange Point L2.',
    body: 'The James Webb Space Telescope (JWST) is an international space observatory developed by NASA, ESA, and the Canadian Space Agency. Launched on December 25, 2021, on an Ariane 5 rocket, JWST operates at the second Sun-Earth Lagrange point (L2), approximately 1.5 million kilometers from Earth. Its defining optical element is a 6.5-meter diameter primary mirror composed of 18 hexagonal segments of ultra-lightweight beryllium coated with a 100-nanometer vapor-deposited layer of pure 24-karat gold for optimal infrared reflectivity. A tennis-court-sized 5-layer Kapton sunshield keeps the telescope cooled below 50 Kelvin (-223°C). JWST\'s four scientific instruments—NIRCam, NIRSpec, MIRI, and FGS/NIRISS—have observed the earliest galaxies formed after the Big Bang (redshift z > 14) and characterized atmospheric chemical compositions on exoplanets including water vapor, CO2, and methane.',
    type: 'image',
    source: 'NASA Goddard Space Flight Center & STScI',
    publishedAt: '2024-07-12T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 12,
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/00/James_Webb_Space_Telescope_Mirror.jpg',
    imageDimensions: { width: 1200, height: 800 },
    imageAlt: 'James Webb Space Telescope 18-segment gold beryllium primary mirror',
    authorityScore: 0.99,
    contentQualityScore: 0.99,
    spamScore: 0.0,
    entities: ['James Webb Space Telescope', 'NASA', 'Lagrange point L2', 'Infrared astronomy'],
    keywords: ['james', 'webb', 'space', 'telescope', 'jwst', 'mirror', 'nasa', 'images', 'gold', 'infrared'],
    contentHash: 'hash_jwst_001'
  },

  // 9. Recent Research in Artificial Intelligence
  {
    id: 'doc_ai_recent_research',
    url: 'https://doi.org/10.48550/arXiv.2401.00001',
    title: 'Frontiers of Foundation Models: Inference-Time Compute, Multimodal Reasoning, and Interpretability',
    snippet: 'Overview of recent 2024–2026 AI research: inference-time scaling laws, test-time tree search, sparse autoencoders for mechanistic interpretability, and AlphaFold 3.',
    body: 'Recent artificial intelligence research exhibits major paradigm shifts: 1. Inference-Time Compute Scaling: Studies demonstrate that dynamic compute allocation during token generation (via Monte Carlo tree search, iterative verifier feedback, and self-critique) provides exponential test-time performance gains on complex STEM and mathematical theorem proofs. 2. Native Multimodality: Architectures unify video, speech, code, and physical robot actuation into common autoregressive transformer latents without discrete modality converters. 3. AI for Science: AlphaFold 3 predicts atomic structures of proteins interacting with DNA, RNA, small molecule ligands, and metal ions with unprecedented accuracy. 4. Mechanistic Interpretability: Sparse autoencoders (SAEs) decompose high-dimensional polysemantic neuron activations into millions of monosemantic interpretable human concepts.',
    type: 'academic',
    source: 'arXiv Computer Science & Nature Machine Intelligence',
    publishedAt: '2025-08-30T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 7,
    author: 'A. Vaswani, D. Silver, D. Hassabis et al.',
    citations: 412,
    doi: '10.48550/arXiv.2401.00001',
    authorityScore: 0.98,
    contentQualityScore: 0.98,
    spamScore: 0.0,
    entities: ['Artificial Intelligence', 'Foundation Models', 'AlphaFold 3', 'Inference Compute'],
    keywords: ['recent', 'research', 'artificial', 'intelligence', 'ai', 'inference', 'compute', 'models'],
    contentHash: 'hash_ai_001',
    temporalIndicators: { isCurrent: true, validYear: 2026 }
  },

  // 10. Causes of the French Revolution
  {
    id: 'doc_french_revolution_causes',
    url: 'https://en.wikipedia.org/wiki/Causes_of_the_French_Revolution',
    title: 'Causes of the French Revolution: Fiscal Bankruptcy, Inequality, and Enlightenment',
    snippet: 'Comprehensive analysis of the causes of the 1789 French Revolution: crushing sovereign debt from foreign wars, regressive taxation on the Third Estate, harvest failures, and Enlightenment thought.',
    body: 'The outbreak of the French Revolution in 1789 resulted from an acute convergence of long-term structural injustices and immediate crises: fiscal bankruptcy under Louis XVI, regressive taxation sparing nobility and clergy, catastrophic grain harvests in 1788, and Enlightenment critiques of absolute monarchy.',
    type: 'web',
    source: 'French Historical Studies & Historical Encyclopedia',
    publishedAt: '2024-02-18T00:00:00Z',
    crawlTimestamp: Date.now() - 1000 * 60 * 60 * 24 * 45,
    authorityScore: 0.96,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['French Revolution', 'Louis XVI', 'Third Estate', 'Bastille'],
    keywords: ['causes', 'french', 'revolution', 'debt', 'estates', 'famine', 'enlightenment', 'history'],
    contentHash: 'hash_frrev_001'
  },

  // 11. Mathematics
  {
    id: 'doc_math_calculus',
    url: 'https://en.wikipedia.org/wiki/Fundamental_theorem_of_calculus',
    title: 'Mathematics — Fundamental Theorem of Calculus & Linear Algebra',
    snippet: 'The fundamental theorem of calculus links differentiation and definite integration as inverse operations, while linear algebra characterizes vector spaces and linear transformations.',
    body: 'Mathematics formalizes quantity, structure, space, and change. The Fundamental Theorem of Calculus states that if f is continuous on [a, b] and F\'(x) = f(x), then the integral from a to b equals F(b) - F(a). Linear algebra models high-dimensional systems via matrices, eigenvalues, and singular value decompositions.',
    type: 'wikipedia',
    source: 'Mathematics Repository & Wikipedia',
    publishedAt: '2024-08-01T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Mathematics', 'Calculus', 'Linear Algebra'],
    keywords: ['mathematics', 'calculus', 'integral', 'derivative', 'algebra', 'matrix'],
    contentHash: 'hash_math_001'
  },

  // 12. Physics & Thermodynamics
  {
    id: 'doc_physics_laws',
    url: 'https://en.wikipedia.org/wiki/Laws_of_thermodynamics',
    title: 'Physics — Classical Mechanics, Relativity, and Thermodynamics',
    snippet: 'Fundamental physical laws conserve energy and momentum while entropy in isolated macroscopic systems never decreases according to the Second Law of Thermodynamics.',
    body: 'Physics investigates matter, spacetime, energy, and fundamental interactions. Newton\'s laws model macroscopic momentum conservation, Einstein\'s general relativity links mass-energy curvature to gravity, and statistical thermodynamics relates temperature and entropy to microscopic particle states.',
    type: 'wikipedia',
    source: 'Physics Archive & Wikipedia',
    publishedAt: '2024-08-12T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Physics', 'Thermodynamics', 'Entropy', 'Newtonian Mechanics'],
    keywords: ['physics', 'thermodynamics', 'entropy', 'energy', 'force', 'relativity'],
    contentHash: 'hash_phys_001'
  },

  // 13. Chemistry
  {
    id: 'doc_chemistry_equilibrium',
    url: 'https://en.wikipedia.org/wiki/Chemical_equilibrium',
    title: 'Chemistry — Covalent Bonding, Periodic Trends, and Chemical Equilibrium',
    snippet: 'Dynamic chemical equilibrium is reached when forward and reverse reaction rates balance, maintaining constant concentrations quantified by the equilibrium constant K.',
    body: 'Chemistry studies atomic structure, chemical bonds, and molecular transformations. Covalent bonds share electron pairs whereas ionic bonds arise from electrostatic attraction. According to Le Chatelier\'s principle, perturbing concentration, pressure, or temperature shifts equilibrium to counteract the stress.',
    type: 'wikipedia',
    source: 'IUPAC Chemical Reference & Wikipedia',
    publishedAt: '2024-06-15T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.96,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Chemistry', 'Chemical Equilibrium', 'Molecular Bonding'],
    keywords: ['chemistry', 'equilibrium', 'molecule', 'reaction', 'acid', 'atom'],
    contentHash: 'hash_chem_001'
  },

  // 14. Computer Science & Systems
  {
    id: 'doc_cs_algorithms',
    url: 'https://en.wikipedia.org/wiki/Algorithm',
    title: 'Computer Science — Algorithms, Complexity Theory, and Distributed Systems',
    snippet: 'Algorithmic analysis classifies time and space complexity using asymptotic bounds such as O(1) hash lookup, O(log n) binary search, and O(n log n) comparison sorting.',
    body: 'Computer science examines computation, data structures, compilers, cryptography, and fault-tolerant distributed systems. Asymptotic complexity distinguishes tractable polynomial-time problems (P) from NP-complete combinatorial search problems.',
    type: 'wikipedia',
    source: 'ACM Knowledge Archive & Wikipedia',
    publishedAt: '2024-09-02T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.96,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Computer Science', 'Algorithms', 'Binary Search', 'Complexity Theory'],
    keywords: ['computer', 'science', 'algorithm', 'complexity', 'binary', 'search', 'sorting'],
    contentHash: 'hash_cs_001'
  },

  // 15. Engineering
  {
    id: 'doc_engineering_control',
    url: 'https://en.wikipedia.org/wiki/Proportional%E2%80%93integral%E2%80%93derivative_controller',
    title: 'Engineering — Control Systems, Structural Design, and Signal Processing',
    snippet: 'PID feedback loops stabilize physical plants using proportional, integral, and derivative error terms across aerospace, robotics, and thermal chambers.',
    body: 'Engineering applies physics, mathematics, and materials science to design reliable structures, power grids, embedded electronics, and feedback control systems under strict safety tolerances.',
    type: 'wikipedia',
    source: 'Engineering Encyclopedia & IEEE',
    publishedAt: '2024-05-19T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.94,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Engineering', 'PID Controller', 'Control Systems'],
    keywords: ['engineering', 'pid', 'control', 'feedback', 'structural', 'signal'],
    contentHash: 'hash_eng_001'
  },

  // 16. Geography
  {
    id: 'doc_geography_tectonics',
    url: 'https://en.wikipedia.org/wiki/Plate_tectonics',
    title: 'Geography — Plate Tectonics, Climate Belts, and Physical Earth Systems',
    snippet: 'Earth\'s lithosphere comprises rigid tectonic plates driven by mantle convection and slab pull, shaping mountain chains, ocean trenches, and seismic belts.',
    body: 'Physical geography studies landforms, atmospheric circulation, hydrology, and biomes. Divergent boundaries form oceanic ridges, while convergent subduction zones build volcanic arcs and fold mountains like the Himalayas and Andes.',
    type: 'wikipedia',
    source: 'Earth Geography Compendium',
    publishedAt: '2024-04-28T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.95,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Geography', 'Plate Tectonics', 'Earth Science'],
    keywords: ['geography', 'plate', 'tectonics', 'earth', 'climate', 'continental'],
    contentHash: 'hash_geo_001'
  },

  // 17. Economics
  {
    id: 'doc_economics_elasticity',
    url: 'https://en.wikipedia.org/wiki/Supply_and_demand',
    title: 'Economics — Supply, Demand, Price Elasticity, and Monetary Policy',
    snippet: 'Microeconomics models market equilibrium through price elasticity and marginal utility, while macroeconomics tracks GDP output, inflation, and employment.',
    body: 'Economics studies how households, firms, and governments allocate scarce resources. Price elasticity measures responsiveness of demand to price changes, distinguishing essential goods from elastic discretionary products.',
    type: 'wikipedia',
    source: 'Economics Reference Library',
    publishedAt: '2024-07-08T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.94,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Economics', 'Supply and Demand', 'Price Elasticity'],
    keywords: ['economics', 'supply', 'demand', 'elasticity', 'inflation', 'gdp', 'market'],
    contentHash: 'hash_econ_001'
  },

  // 18. Philosophy
  {
    id: 'doc_philosophy_epistemology',
    url: 'https://en.wikipedia.org/wiki/Epistemology',
    title: 'Philosophy — Epistemology, Logic, Ethics, and Philosophy of Mind',
    snippet: 'Epistemology examines the nature, sources, and limits of knowledge, contrasting rationalist deduction with empirical observation.',
    body: 'Philosophy investigates foundational questions about existence (metaphysics), justification of knowledge (epistemology), valid inference (logic), and moral value (ethics). Scientific falsifiability later refined empirical demarcation.',
    type: 'wikipedia',
    source: 'Stanford / Philosophy Compendium',
    publishedAt: '2024-03-22T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.95,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Philosophy', 'Epistemology', 'Rationalism', 'Empiricism'],
    keywords: ['philosophy', 'epistemology', 'ethics', 'logic', 'rationalism', 'empiricism'],
    contentHash: 'hash_phil_001'
  },

  // 19. Psychology
  {
    id: 'doc_psychology_memory',
    url: 'https://en.wikipedia.org/wiki/Working_memory',
    title: 'Psychology — Cognitive Architecture, Working Memory, and Neuroplasticity',
    snippet: 'Cognitive psychology separates capacity-limited working memory (~15–30 seconds active hold) from consolidated long-term declarative and procedural memory.',
    body: 'Psychology examines perception, attention, memory, emotion, and human decision-making. Working memory integrates auditory rehearsal and visuospatial sketches via executive control before hippocampal consolidation.',
    type: 'wikipedia',
    source: 'Cognitive Psychology Archive',
    publishedAt: '2024-07-19T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.95,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Psychology', 'Working Memory', 'Cognitive Science'],
    keywords: ['psychology', 'memory', 'cognition', 'neuroplasticity', 'attention', 'perception'],
    contentHash: 'hash_psych_001'
  },

  // 20. Literature
  {
    id: 'doc_literature_narrative',
    url: 'https://en.wikipedia.org/wiki/Literature',
    title: 'Literature — Poetics, Narrative Structure, and Rhetorical Devices',
    snippet: 'Literary analysis examines narrative voice, dramatic irony, symbolism, meter, and historical movements from classical epics to modern realism.',
    body: 'Literature preserves human cultural experience through poetry, drama, essays, and novels. Devices like dramatic irony and unreliable narration deepen thematic tension across Sophocles, Shakespeare, Tolstoy, and Tagore.',
    type: 'wikipedia',
    source: 'World Literature Index',
    publishedAt: '2024-05-03T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.94,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Literature', 'Dramatic Irony', 'Poetics'],
    keywords: ['literature', 'poetry', 'drama', 'narrative', 'irony', 'shakespeare'],
    contentHash: 'hash_lit_001'
  },

  // 21. Linguistics
  {
    id: 'doc_linguistics_structure',
    url: 'https://en.wikipedia.org/wiki/Linguistics',
    title: 'Linguistics — Phonology, Morphology, Syntax, and Semantics',
    snippet: 'Linguistics analyzes human language systematically across speech sounds (phonemes), word-building units (morphemes), grammatical phrase trees (syntax), and meaning (semantics).',
    body: 'Natural languages exhibit compositional structure at every level: phonology governs sound contrasts, morphology combines roots and affixes, syntax orders hierarchical clauses, and pragmatics resolves speaker intent in context.',
    type: 'wikipedia',
    source: 'Linguistic Society Reference',
    publishedAt: '2024-06-09T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.94,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Linguistics', 'Phonology', 'Morphology', 'Syntax'],
    keywords: ['linguistics', 'phoneme', 'morpheme', 'syntax', 'semantics', 'grammar'],
    contentHash: 'hash_ling_001'
  },

  // 22. History of India & World Civilizations
  {
    id: 'doc_history_india',
    url: 'https://en.wikipedia.org/wiki/History_of_India',
    title: 'History of India — Indus Valley Civilization to Modern Republic',
    snippet: 'Spanning urban Harappan settlements, Vedic and Mauryan empires, Gupta scientific golden age, Mughal administration, and constitutional independence in 1947.',
    body: 'Indian history spans over five millennia, from planned brick cities of the Indus Valley (~2600 BCE), Ashoka\'s Mauryan inscriptions, Gupta contributions to decimal zero and astronomy, medieval architectural synthesis, to independence and constitutional democracy in 1947–1950.',
    type: 'wikipedia',
    source: 'Historical Archives & Wikipedia',
    publishedAt: '2024-09-10T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['History of India', 'Indus Valley', 'Maurya Empire', 'History'],
    keywords: ['history', 'india', 'indus', 'maurya', 'gupta', 'mughal', 'independence'],
    contentHash: 'hash_hist_india_001'
  },

  // 23. Technology & Semiconductor Systems
  {
    id: 'doc_technology_semiconductors',
    url: 'https://en.wikipedia.org/wiki/CPU_cache',
    title: 'Technology — Semiconductor Transistor Scaling, CPU Caches, and Networks',
    snippet: 'Modern processors pair billion-transistor FinFET/GAA silicon fabrication with hierarchical SRAM L1–L3 caches to bridge multi-GHz cores and slower DRAM.',
    body: 'Computing technology combines EUV lithography, instruction-level parallelism, multi-level cache coherency protocols, and packet-switched fiber-optic TCP/IP networks.',
    type: 'wikipedia',
    source: 'Semiconductor & Systems Compendium',
    publishedAt: '2024-08-22T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.95,
    contentQualityScore: 0.95,
    spamScore: 0.0,
    entities: ['Technology', 'Semiconductor', 'CPU Cache', 'Computing'],
    keywords: ['technology', 'cpu', 'cache', 'semiconductor', 'transistor', 'network'],
    contentHash: 'hash_tech_001'
  },

  // 24. Photography
  {
    id: 'doc_photography_overview',
    url: 'https://en.wikipedia.org/wiki/Photography',
    title: 'Photography — Optics, Exposure Triangle, and Digital Image Sensors',
    snippet: 'Photography is the art and science of creating durable images by capturing visible or electromagnetic light through a lens onto a light-sensitive digital sensor or chemical film.',
    body: 'Photography captures light reflected from a scene and focuses it through an optical lens onto an image plane. Proper exposure balances three interdependent variables: aperture (f-stop controlling depth of field and light flow), shutter speed (exposure duration controlling motion blur), and ISO sensitivity. Modern digital cameras use CMOS or CCD photodiode arrays covered by a Bayer color filter array to convert photons into digital pixels.',
    type: 'wikipedia',
    source: 'Encyclopedia of Visual Arts & Optics',
    publishedAt: '2024-09-05T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.96,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Photography', 'Camera', 'Aperture', 'Shutter Speed', 'CMOS Sensor'],
    keywords: ['photography', 'camera', 'light', 'lens', 'exposure', 'aperture', 'sensor', 'film'],
    contentHash: 'hash_photo_art_001'
  },

  // 25. Rayleigh Scattering & Blue Sky
  {
    id: 'doc_rayleigh_sky',
    url: 'https://en.wikipedia.org/wiki/Rayleigh_scattering',
    title: 'Why the Sky Is Blue — Rayleigh Scattering of Sunlight',
    snippet: 'Earth\'s sky appears blue because nitrogen and oxygen molecules scatter short-wavelength blue sunlight roughly ten times more strongly than longer red wavelengths via Rayleigh scattering.',
    body: 'Rayleigh scattering describes elastic scattering of electromagnetic waves by gas molecules much smaller than the light wavelength, scaling inversely with the fourth power of wavelength (1/λ^4). Shorter blue and violet wavelengths scatter across all directions in the atmosphere toward the observer\'s eyes, while longer red wavelengths dominate at sunset when sunlight passes through a thicker atmospheric column.',
    type: 'wikipedia',
    source: 'Atmospheric Optics & Physics Archive',
    publishedAt: '2024-08-18T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Rayleigh scattering', 'Sky', 'Sunlight', 'Wavelength'],
    keywords: ['sky', 'blue', 'rayleigh', 'scattering', 'sunlight', 'wavelength', 'atmosphere'],
    contentHash: 'hash_sky_001'
  },

  // 26. Quantum Entanglement
  {
    id: 'doc_quantum_entanglement',
    url: 'https://en.wikipedia.org/wiki/Quantum_entanglement',
    title: 'Quantum Entanglement — Non-Separable States and Bell Correlations',
    snippet: 'Quantum entanglement occurs when interacting particles share a single non-separable wavefunction so measuring one particle\'s spin or polarization instantaneously determines its partner\'s correlated state regardless of distance.',
    body: 'In quantum physics, an entangled pair cannot be factored into independent single-particle states. Measuring one qubit collapses the joint state and yields perfectly correlated measurement outcomes across space while obeying the no-signaling theorem so faster-than-light communication remains impossible.',
    type: 'wikipedia',
    source: 'Quantum Mechanics Compendium',
    publishedAt: '2024-10-02T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.98,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Quantum entanglement', 'Bell state', 'Wavefunction', 'Quantum physics'],
    keywords: ['quantum', 'entanglement', 'entangled', 'wavefunction', 'spin', 'bell', 'particles'],
    contentHash: 'hash_entangle_001'
  },

  // 27. Genetics & DNA Replication
  {
    id: 'doc_dna_replication',
    url: 'https://en.wikipedia.org/wiki/DNA_replication',
    title: 'Genetics & Microbiology — Semiconservative DNA Replication',
    snippet: 'DNA replication duplicates a cell\'s double-helix genome before division: helicase unwinds base pairs, primase lays RNA primers, and DNA polymerase synthesizes complementary leading and lagging strands.',
    body: 'Semiconservative DNA replication preserves one parental strand in each daughter duplex. Helicase separates hydrogen bonds at the replication fork, DNA polymerase III extends the 3-prime end following Watson-Crick A-T and G-C pairing, and DNA ligase seals Okazaki fragments on the lagging strand.',
    type: 'wikipedia',
    source: 'Molecular Genetics & Biology Reference',
    publishedAt: '2024-09-12T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['DNA replication', 'Helicase', 'DNA polymerase', 'Genetics'],
    keywords: ['dna', 'replication', 'replicate', 'genetics', 'helicase', 'polymerase', 'okazaki'],
    contentHash: 'hash_dna_001'
  },

  // 28. Newton's Laws & Classical Physics
  {
    id: 'doc_newtons_laws',
    url: 'https://en.wikipedia.org/wiki/Newton%27s_laws_of_motion',
    title: "Newton's Laws of Motion — Inertia, F = ma, and Action-Reaction",
    snippet: "Newton's three laws relate force to motion: inertia resists velocity changes, net force equals mass times acceleration (F = ma), and every action exerts an equal and opposite reaction force.",
    body: "Formulated in Principia Mathematica, Newton's first law establishes inertial reference frames; the second law quantifies momentum change rate as F = dp/dt = ma; and the third law guarantees momentum conservation across colliding bodies.",
    type: 'wikipedia',
    source: 'Classical Mechanics Archive',
    publishedAt: '2024-07-15T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.98,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ["Newton's laws", 'Inertia', 'Force', 'Acceleration'],
    keywords: ['newton', 'newtons', 'laws', 'motion', 'inertia', 'force', 'acceleration', 'action', 'reaction'],
    contentHash: 'hash_newton_001'
  },

  // 29. Astronomy & Black Holes
  {
    id: 'doc_black_holes',
    url: 'https://en.wikipedia.org/wiki/Black_hole',
    title: 'Astronomy — Black Hole Formation, Event Horizons, and Gravity',
    snippet: 'Stellar black holes form when massive stars exhaust nuclear fusion fuel and undergo core-collapse supernovae, compressing matter within its Schwarzschild radius where escape velocity exceeds light speed.',
    body: 'According to general relativity, a star exceeding the Tolman-Oppenheimer-Volkoff limit collapses beyond neutron degeneracy pressure into a spacetime singularity surrounded by an event horizon. Supermassive black holes also grow via galactic mergers and gas accretion at galactic centers.',
    type: 'wikipedia',
    source: 'Astrophysics & Astronomy Reference',
    publishedAt: '2024-09-25T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.98,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Black hole', 'Astronomy', 'Event horizon', 'Supernova'],
    keywords: ['black', 'hole', 'holes', 'astronomy', 'supernova', 'gravity', 'event', 'horizon'],
    contentHash: 'hash_blackhole_001'
  },

  // 30. Chemical Bonding & Materials Science
  {
    id: 'doc_chemical_bonding',
    url: 'https://en.wikipedia.org/wiki/Chemical_bond',
    title: 'Chemistry & Materials Science — Ionic, Covalent, and Metallic Bonding',
    snippet: 'Chemical bonds stabilize atoms by lowering potential energy via valence electrons: ionic bonds transfer electrons, covalent bonds share electron pairs, and metallic bonds form delocalized electron seas.',
    body: 'Electronegativity differences govern bond character between atoms. Covalent sharing builds directional molecules and diamond lattices, ionic lattices like NaCl bind oppositely charged ions electrostatically, and metallic bonding explains electrical conductivity and malleability in metals.',
    type: 'wikipedia',
    source: 'Chemical & Materials Compendium',
    publishedAt: '2024-08-29T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Chemical bonding', 'Covalent bond', 'Ionic bond', 'Metallic bond'],
    keywords: ['chemical', 'bond', 'bonding', 'covalent', 'ionic', 'metallic', 'electrons', 'materials'],
    contentHash: 'hash_chembond_001'
  },

  // 31. Cellular Respiration
  {
    id: 'doc_cellular_respiration',
    url: 'https://en.wikipedia.org/wiki/Cellular_respiration',
    title: 'Biology — Cellular Respiration: Glycolysis, Krebs Cycle, and ATP Synthesis',
    snippet: 'Cellular respiration breaks down glucose in the presence of oxygen through glycolysis, the citric acid cycle, and oxidative phosphorylation in mitochondria to generate ~30–32 ATP molecules per glucose.',
    body: 'Cells convert chemical bond energy from glucose and oxygen into carbon dioxide, water, and adenosine triphosphate (ATP). Cytosolic glycolysis splits glucose into pyruvate; the mitochondrial Krebs cycle generates NADH and FADH2 carriers; and the electron transport chain powers ATP synthase.',
    type: 'wikipedia',
    source: 'Cellular Biology Encyclopedia',
    publishedAt: '2024-08-14T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Cellular respiration', 'ATP', 'Mitochondria', 'Glycolysis', 'Krebs cycle'],
    keywords: ['cellular', 'respiration', 'atp', 'glucose', 'mitochondria', 'glycolysis', 'oxygen'],
    contentHash: 'hash_cellresp_001'
  },

  // 32. Electronics & Electromagnetic Induction
  {
    id: 'doc_electromagnetic_induction',
    url: 'https://en.wikipedia.org/wiki/Electromagnetic_induction',
    title: 'Electronics & Physics — Faraday Electromagnetic Induction and Generators',
    snippet: 'Electromagnetic induction generates electromotive force (voltage) across a conductor whenever the surrounding magnetic flux changes over time, powering electric generators and transformers.',
    body: "Discovered by Michael Faraday in 1831, the induced EMF equals the negative time rate of change of magnetic flux (-dΦ/dt), while Lenz's law states that induced currents oppose the flux change causing them. Faraday's law underlies alternating-current transformers, inductors, and electric motors.",
    type: 'wikipedia',
    source: 'IEEE & Electromagnetism Archive',
    publishedAt: '2024-07-30T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.97,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Electromagnetic induction', 'Faraday law', 'Electronics', 'Magnetic flux'],
    keywords: ['electromagnetic', 'induction', 'faraday', 'lenz', 'magnetic', 'flux', 'voltage', 'electronics'],
    contentHash: 'hash_em_001'
  },

  // 33. Evolution, Biotechnology, Neuroscience, Environmental Science & Scientific Computing
  {
    id: 'doc_evolution_biology',
    url: 'https://en.wikipedia.org/wiki/Evolution',
    title: 'Biology — Evolution by Natural Selection, Mutation, and Adaptation',
    snippet: 'Biological evolution changes heritable allele frequencies in populations across generations through random genetic mutation, natural selection favoring adaptive traits, genetic drift, and gene flow.',
    body: 'Darwin and modern evolutionary synthesis explain biodiversity: heritable variation arises through DNA mutation and recombination, and individuals with traits suited to environmental pressures leave more surviving offspring, gradually adapting populations and forming new species.',
    type: 'wikipedia',
    source: 'Evolutionary Biology Reference',
    publishedAt: '2024-09-01T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.98,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Evolution', 'Natural selection', 'Allele frequency', 'Adaptation'],
    keywords: ['evolution', 'natural', 'selection', 'mutation', 'genetics', 'species', 'biology'],
    contentHash: 'hash_evol_001'
  },
  {
    id: 'doc_biotech_neuro_env_comp',
    url: 'https://en.wikipedia.org/wiki/Science',
    title: 'Interdisciplinary Sciences — Neuroscience, Microbiology, Biotechnology, Earth & Scientific Computing',
    snippet: 'Modern scientific disciplines integrate neuroscience synaptic signaling, microbiology cellular pathology, CRISPR biotechnology, environmental carbon cycling, and numerical scientific computing simulations.',
    body: 'Neuroscience maps action potentials and neurotransmitters across cortical synapses; microbiology studies bacteria, viruses, and microbial ecosystems; biotechnology applies CRISPR-Cas9 gene editing and recombinant proteins; environmental and Earth sciences model biogeochemical carbon/water cycles and climate feedbacks; and scientific computing solves differential equations via numerical linear algebra and Monte Carlo methods.',
    type: 'wikipedia',
    source: 'Unified Science Compendium',
    publishedAt: '2024-10-10T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.96,
    contentQualityScore: 0.96,
    spamScore: 0.0,
    entities: ['Neuroscience', 'Microbiology', 'Biotechnology', 'Environmental Science', 'Scientific Computing'],
    keywords: ['neuroscience', 'microbiology', 'biotechnology', 'crispr', 'environmental', 'earth', 'scientific', 'computing'],
    contentHash: 'hash_unified_sci_001'
  },

  // 34. Moon Phases & Lunar Orbit
  {
    id: 'doc_lunar_phases',
    url: 'https://en.wikipedia.org/wiki/Lunar_phase',
    title: 'Astronomy — Why the Moon Changes Appearance (Lunar Phases)',
    snippet: 'The Moon changes appearance over a 29.5-day synodic cycle because as it orbits Earth, sunlight illuminates half the lunar sphere while the sunlit fraction visible from Earth shifts from New Moon to Full Moon.',
    body: 'Lunar phases result from changing Sun-Earth-Moon orbital geometry rather than Earth casting shadows. At New Moon the lit side faces away from Earth; waxing crescent, first quarter, full moon, and waning crescent phases cycle roughly every 29.53 days as the relative viewing angle rotates.',
    type: 'wikipedia',
    source: 'Planetary Astronomy Reference',
    publishedAt: '2024-09-18T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.98,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Lunar phase', 'Moon', 'Synodic orbit', 'Astronomy'],
    keywords: ['moon', 'appearance', 'phases', 'lunar', 'orbit', 'sunlight', 'earth'],
    contentHash: 'hash_moon_001'
  },

  // 35. Electricity, Current, Voltage & Circuits
  {
    id: 'doc_electricity_physics',
    url: 'https://en.wikipedia.org/wiki/Electricity',
    title: 'Physics & Electronics — Electricity, Electric Charge, Voltage, and Current',
    snippet: 'Electricity arises from stationary or moving electric charges (primarily electrons); electric current flows through conductors when voltage pushes charge against circuit resistance according to Ohm law V = IR.',
    body: 'Electric charge is measured in coulombs, electrical potential difference (voltage) in volts, electric current (flow rate of charge) in amperes, and resistance in ohms. Direct current flows in one direction, whereas alternating current reverses periodically at power grid frequencies of 50 or 60 Hz.',
    type: 'wikipedia',
    source: 'Physics & Electrical Engineering Reference',
    publishedAt: '2024-09-22T00:00:00Z',
    crawlTimestamp: Date.now(),
    authorityScore: 0.98,
    contentQualityScore: 0.97,
    spamScore: 0.0,
    entities: ['Electricity', 'Electric charge', 'Voltage', 'Current', "Ohm's law"],
    keywords: ['electricity', 'electric', 'charge', 'current', 'voltage', 'circuit', 'ohm', 'electrons'],
    contentHash: 'hash_elec_001'
  }
];

export function initializeCorpus(index: InvertedIndex = globalIndex): void {
  for (const doc of FOUNDATIONAL_DOCUMENTS) {
    index.addDocument(doc);
  }
  for (const kbDoc of globalKnowledgeBase.toIndexedDocuments()) {
    index.addDocument(kbDoc);
  }
}

// Auto-seed global index
initializeCorpus(globalIndex);

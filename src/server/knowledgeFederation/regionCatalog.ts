/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Knowledge Vault — Federation Catalog of 27 Independent Regions (+ Extensible Region 28+)
 *
 * Preserves existing HI-UEO (900k initial target) and HI-UKA (600k initial target) as
 * strictly independent federated collections without collapsing them into one database.
 */

import type { RegionMetadataDefinition, RegionTaxonomyNode } from './federationTypes';

const MATH_ATOMIZATION_AXES = [
  'Formal Definitions',
  'Mathematical Properties',
  'Operations',
  'Theorems',
  'Proofs',
  'Algorithms',
  'Applications',
  'Numerical Stability',
  'Limitations',
  'Open Problems'
];

const SCIENCE_ATOMIZATION_AXES = [
  'Core Concepts & Phenomena',
  'Governing Equations & Models',
  'Experimental & Observational Evidence',
  'Measurements & Units',
  'Competing Explanations',
  'Limitations & Unresolved Questions'
];

export const CORE_FEDERATION_REGIONS: RegionMetadataDefinition[] = [
  {
    regionId: 'HI-REG-01',
    regionNumber: 1,
    codeName: 'MATHEMATICAL_UNIVERSE',
    title: 'REGION 01 — Mathematical Universe',
    idPrefix: 'REG01-',
    storageDirName: 'REGION_01_MATHEMATICAL_UNIVERSE',
    scopeDescription:
      'Pure & applied mathematics: arithmetic, number theory, linear & abstract algebra, geometry, differential geometry, topology, real/complex/functional analysis, probability, statistics, combinatorics, optimization, logic, category theory & mathematical physics.',
    epistemicGuardrailNote: 'Require formal axioms, hypotheses, proofs, or counterexamples; never blur conjectures with proven theorems.',
    coupledLegacySystem: null,
    isDiscoveredRegion: false,
    seedBranches: [
      {
        code: '1.1',
        name: 'Linear Algebra, Matrix Theory & Multilinear Structures',
        description: 'Scalars, vectors, matrices, tensors, operators, subspaces, eigenvalues, SVD and stability.',
        atomizationAxes: MATH_ATOMIZATION_AXES,
        children: [
          { code: '1.1.1', name: 'Matrix Decompositions (SVD, QR, LU, Cholesky)', description: 'Factorizations, proofs, numerical conditioning & applications.' }
        ]
      },
      { code: '1.2', name: 'Abstract Algebra, Rings, Fields, Lattices & Category Theory', description: 'Groups, Galois fields, modules, Hopf algebras, functors, natural transformations.' },
      { code: '1.3', name: 'Differential Geometry, Manifolds & Topology', description: 'Topological invariants, Riemannian curvature, Lie groups, homology and algebraic geometry.' },
      { code: '1.4', name: 'Calculus, Real/Complex/Functional Analysis & PDEs', description: 'Measure theory, Banach & Hilbert spaces, Sobolev spaces, spectral theory.' },
      { code: '1.5', name: 'Probability, Statistics, Combinatorics, Hypergraphs & Logic', description: 'Measure-theoretic probability, stochastic calculus, Ramsey/hypergraph theory, Goedel/model theory.' },
      { code: '1.6', name: 'Optimization, Numerical Mathematics & Mathematical Physics', description: 'Convex duality, KKT, variational calculus, integrable systems & emerging math.' }
    ]
  },
  {
    regionId: 'HI-REG-02',
    regionNumber: 2,
    codeName: 'PHYSICAL_UNIVERSE',
    title: 'REGION 02 — Physical Universe',
    idPrefix: 'REG02-',
    storageDirName: 'REGION_02_PHYSICAL_UNIVERSE',
    scopeDescription:
      'Classical mechanics, quantum mechanics, relativity, thermodynamics, electromagnetism, optics, acoustics, statistical mechanics, condensed matter, particle, nuclear, plasma, astrophysics, cosmology & theoretical physics.',
    epistemicGuardrailNote: 'Separate experimentally tested laws from theoretical proposals and unverified beyond-Standard-Model hypotheses.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '2.1', name: 'Classical, Analytical & Continuum Mechanics', description: 'Newtonian, Lagrangian, Hamiltonian systems, fluid mechanics & chaos.', atomizationAxes: SCIENCE_ATOMIZATION_AXES },
      { code: '2.2', name: 'Quantum Mechanics, QFT, Particle & Nuclear Physics', description: 'Wavefunctions, gauge symmetries, QED/QCD, scattering amplitudes & Standard Model.' },
      { code: '2.3', name: 'Special & General Relativity & Cosmology', description: 'Lorentzian spacetime curvature, gravitational waves, black holes & relativistic cosmology.' },
      { code: '2.4', name: 'Thermodynamics, Statistical Mechanics & Condensed Matter', description: 'Entropy, partition functions, phase transitions, superconductivity & topological phases.' },
      { code: '2.5', name: 'Electromagnetism, Optics, Acoustics & Plasma Physics', description: 'Maxwell fields, wave propagation, coherence, magnetohydrodynamics.' }
    ]
  },
  {
    regionId: 'HI-REG-03',
    regionNumber: 3,
    codeName: 'CHEMICAL_UNIVERSE',
    title: 'REGION 03 — Chemical Universe',
    idPrefix: 'REG03-',
    storageDirName: 'REGION_03_CHEMICAL_UNIVERSE',
    scopeDescription:
      'Organic, inorganic, physical, analytical chemistry, biochemistry, electrochemistry, computational chemistry, kinetics, thermodynamics, spectroscopy, catalysis & materials chemistry.',
    epistemicGuardrailNote: 'Anchor reactions, stoichiometry & thermodynamic constants to experimental conditions (T, P, solvent) and primary data.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '3.1', name: 'Molecular Structure, Bonding & Quantum/Computational Chemistry', description: 'Molecular orbitals, stereochemistry, DFT & transition-state surfaces.' },
      { code: '3.2', name: 'Reaction Mechanisms, Kinetics & Catalysis', description: 'Elementary steps, Arrhenius/Eyring barriers, homogeneous/heterogeneous catalysis.' },
      { code: '3.3', name: 'Chemical Thermodynamics, Electrochemistry & Spectroscopy', description: 'Gibbs free energy, Nernst potentials, NMR/IR/Mass spectrometry.' },
      { code: '3.4', name: 'Organic, Inorganic, Biochemistry & Materials Chemistry', description: 'Synthesis pathways, coordination complexes, enzyme chemistry, MOFs & polymers.' }
    ]
  },
  {
    regionId: 'HI-REG-04',
    regionNumber: 4,
    codeName: 'BIOLOGICAL_UNIVERSE',
    title: 'REGION 04 — Biological Universe',
    idPrefix: 'REG04-',
    storageDirName: 'REGION_04_BIOLOGICAL_UNIVERSE',
    scopeDescription:
      'Molecular biology, cell biology, genetics, genomics, proteomics, evolution, microbiology, botany, zoology, ecology, neuroscience, developmental biology, bioinformatics, systems & synthetic biology.',
    epistemicGuardrailNote: 'Record taxonomic lineage, organism model constraints, and observational vs perturbation evidence.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '4.1', name: 'Molecular Biology, Genetics, Genomics & Proteomics', description: 'Central dogma, transcription regulation, epigenetics, CRISPR, protein folding.' },
      { code: '4.2', name: 'Cellular Bioenergetics, Physiology & Developmental Biology', description: 'Organelles, photosynthesis, signaling cascades, morphogenesis.' },
      { code: '4.3', name: 'Evolutionary Biology, Microbiology, Botany & Zoology', description: 'Phylogenetics, natural selection, horizontal gene transfer, organismal diversity.' },
      { code: '4.4', name: 'Systems Biology, Bioinformatics & Synthetic Biology', description: 'Metabolic flux networks, sequence alignment, engineered genetic circuits.' }
    ]
  },
  {
    regionId: 'HI-REG-05',
    regionNumber: 5,
    codeName: 'MEDICAL_HEALTH_SCIENCES',
    title: 'REGION 05 — Medical and Health Sciences',
    idPrefix: 'REG05-',
    storageDirName: 'REGION_05_MEDICAL_HEALTH',
    scopeDescription:
      'Anatomy, physiology, pathology, immunology, epidemiology, pharmacology, medical microbiology, diagnostics, medical imaging, public health, biomedical research & health technologies.',
    epistemicGuardrailNote: 'STRICT: Separate meta-analytic/RCT established clinical evidence from preliminary preclinical studies and unsupported medical claims.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '5.1', name: 'Human Anatomy, Physiology & Homeostasis', description: 'Organ system mechanisms, cardiovascular, endocrine & respiratory balance.' },
      { code: '5.2', name: 'Pathology, Immunology & Medical Microbiology', description: 'Innate/adaptive immunity, infectious disease agents, oncogenesis.' },
      { code: '5.3', name: 'Pharmacology, Clinical Trials & Epidemiology', description: 'Pharmacokinetics, randomized controlled evidence, biostatistics & outbreak modeling.' },
      { code: '5.4', name: 'Diagnostics, Medical Imaging & Public Health', description: 'MRI/CT reconstruction physics, PCR assays, preventive epidemiology.' }
    ]
  },
  {
    regionId: 'HI-REG-06',
    regionNumber: 6,
    codeName: 'EARTH_AND_ENVIRONMENT',
    title: 'REGION 06 — Earth and Environment',
    idPrefix: 'REG06-',
    storageDirName: 'REGION_06_EARTH_ENVIRONMENT',
    scopeDescription:
      'Geology, geophysics, geography, climatology, meteorology, oceanography, hydrology, soil science, environmental science, ecology, biodiversity, conservation & natural hazards.',
    epistemicGuardrailNote: 'Preserve geological epoch, instrumental uncertainty, and spatial resolution of environmental datasets.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '6.1', name: 'Geology, Geophysics & Natural Hazards', description: 'Plate tectonics, seismology, mineralogy, stratigraphy, volcanology.' },
      { code: '6.2', name: 'Climatology, Meteorology & Atmospheric Processes', description: 'Radiative balance, ENSO/monsoon circulation, severe weather thermodynamics.' },
      { code: '6.3', name: 'Oceanography, Hydrology & Cryosphere', description: 'Thermohaline overturning, watershed aquifers, sea-level budgets.' },
      { code: '6.4', name: 'Ecology, Biodiversity Conservation & Soil Science', description: 'Biogeochemical cycles, trophic networks, restoration ecology.' }
    ]
  },
  {
    regionId: 'HI-REG-07',
    regionNumber: 7,
    codeName: 'SPACE_ASTRONOMICAL_SCIENCES',
    title: 'REGION 07 — Space and Astronomical Sciences',
    idPrefix: 'REG07-',
    storageDirName: 'REGION_07_SPACE_ASTRONOMY',
    scopeDescription:
      'Astronomy, astrophysics, planetary science, cosmology, stellar evolution, galactic astronomy, orbital mechanics, space exploration & observational astronomy.',
    epistemicGuardrailNote: 'Store telescope/mission instrument identifiers, wavelength bands, epoch coordinates, and error bars.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '7.1', name: 'Stellar Evolution, Exoplanets & Planetary Science', description: 'HR diagram nucleosynthesis, transit photometry, radial velocity, planetary atmospheres.' },
      { code: '7.2', name: 'Galactic Astronomy & Observational Cosmology', description: 'CMB anisotropy, baryon acoustic oscillations, supermassive black holes, JWST/ALMA surveys.' },
      { code: '7.3', name: 'Orbital Mechanics & Space Exploration Missions', description: 'Keplerian/Lagrange trajectories, deep-space telemetry, rovers & observatories.' }
    ]
  },
  {
    regionId: 'HI-REG-08',
    regionNumber: 8,
    codeName: 'UNIVERSAL_ENGINEERING_ONTOLOGY',
    title: 'REGION 08 — Universal Engineering Ontology (Preserves & Expands HI-UEO)',
    idPrefix: 'REG08-',
    storageDirName: 'REGION_08_ENGINEERING_ONTOLOGY',
    scopeDescription:
      'Mechanical, electrical, electronics, civil, structural, aerospace, chemical, materials, biomedical, industrial, manufacturing, agricultural & software engineering; robotics, control, systems, energy, quantum engineering.',
    epistemicGuardrailNote: 'Links tightly with independent HI-UEO (900,000+ target); record operating bounds, standards & failure modes.',
    coupledLegacySystem: 'HI-UEO',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '8.1', name: 'Mechanical, Structural, Civil & Aerospace Systems', description: 'Continuum stress, CFD, truss resilience, propulsion & aerodynamics.' },
      { code: '8.2', name: 'Electrical, Control, Robotics & Energy Engineering', description: 'VLSI, PID/LQR/MPC feedback, SLAM kinematics, power grids & fusion thermal loops.' },
      { code: '8.3', name: 'Chemical, Materials, Biomedical, Manufacturing & Software Systems', description: 'Reactors, metallurgy, imaging hardware, CNC/metrology, formal systems engineering.' }
    ]
  },
  {
    regionId: 'HI-REG-09',
    regionNumber: 9,
    codeName: 'COMPUTER_SCIENCE_COMPUTATION',
    title: 'REGION 09 — Computer Science and Computational Universe',
    idPrefix: 'REG09-',
    storageDirName: 'REGION_09_COMPUTER_SCIENCE',
    scopeDescription:
      'Algorithms, data structures, programming languages, operating systems, databases, computer architecture, distributed computing, networking, cybersecurity, formal methods, compilers, cloud, parallel & HPC theory.',
    epistemicGuardrailNote: 'Include asymptotic complexity, memory/IO hierarchy assumptions, and formal correctness proofs.',
    coupledLegacySystem: 'HI-UEO',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '9.1', name: 'Algorithms, Complexity Classes & Data Structures', description: 'Graph, string, randomized, streaming & distributed data structures.' },
      { code: '9.2', name: 'Distributed Systems, Databases, Networking & Security', description: 'PBFT/Raft consensus, B-Trees/LSM-Trees, TCP/QUIC, cryptography & formal verification.' },
      { code: '9.3', name: 'Compilers, Programming Languages, OS & Parallel HPC Architecture', description: 'SSA optimization, type systems, virtual memory, SIMD/GPU & memory consistency.' }
    ]
  },
  {
    regionId: 'HI-REG-10',
    regionNumber: 10,
    codeName: 'ARTIFICIAL_INTELLIGENCE_SCIENCE',
    title: 'REGION 10 — Artificial Intelligence and Intelligence Science',
    idPrefix: 'REG10-',
    storageDirName: 'REGION_10_AI_INTELLIGENCE_SCIENCE',
    scopeDescription:
      'Classical/symbolic AI, machine learning, deep learning, transformers, RNNs, state-space models, RL, evolutionary/swarm computation, cognitive architectures, multimodal AI, robotics, agent systems, neuro-symbolic & AI safety.',
    epistemicGuardrailNote: 'Separate reproducible benchmark evidence from architectural conjectures and scale claims.',
    coupledLegacySystem: 'HI-UEO',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '10.1', name: 'Sequence Architectures: Transformers, SSMs & Sparse MoE', description: 'Attention kernels, RoPE, Mamba/state-space, conditional expert routing.' },
      { code: '10.2', name: 'Learning Theory, Optimization, RL & Self-Supervised Objectives', description: 'InfoNCE contrastive learning, policy gradient/DPO, AdamW, generalization bounds.' },
      { code: '10.3', name: 'Neuro-Symbolic Reasoning, Interpretability, Agents & AI Safety', description: 'Formal verifiers, mechanistic interpretability, automated scientific discovery.' }
    ]
  },
  {
    regionId: 'HI-REG-11',
    regionNumber: 11,
    codeName: 'HUMAN_BRAIN_COGNITIVE_SCIENCES',
    title: 'REGION 11 — Human Brain and Cognitive Sciences',
    idPrefix: 'REG11-',
    storageDirName: 'REGION_11_BRAIN_COGNITIVE',
    scopeDescription:
      'Neuroscience, neurobiology, cognitive psychology, perception, memory, learning, language processing, attention, decision-making, motor control, developmental & computational neuroscience.',
    epistemicGuardrailNote: 'MANDATORY: Clearly distinguish established biological neuroanatomy/electrophysiology from theoretical cognitive models.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '11.1', name: 'Cellular & Systems Neurobiology', description: 'Synaptic LTP/LTD plasticity, ion channels, cortical microcircuits.' },
      { code: '11.2', name: 'Perception, Memory, Attention & Decision Cognitive Models', description: 'Working memory limits, cognitive load, predictive coding hypotheses.' },
      { code: '11.3', name: 'Language Processing, Motor Control & Computational Neuroscience', description: 'Hodgkin-Huxley biophysics, motor internal models, developmental trajectories.' }
    ]
  },
  {
    regionId: 'HI-REG-12',
    regionNumber: 12,
    codeName: 'HUMAN_HISTORY_CIVILIZATION',
    title: 'REGION 12 — Human History and Civilization',
    idPrefix: 'REG12-',
    storageDirName: 'REGION_12_HUMAN_HISTORY',
    scopeDescription:
      'Ancient, medieval, early modern & contemporary world history; civilizations; archaeology; historical geography; political, economic, technological, cultural & social history; migration; primary sources.',
    epistemicGuardrailNote: 'Separate primary archaeological/textual evidence from historiographical interpretations and competing reconstructions.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '12.1', name: 'Prehistory, Bronze Age & Ancient Civilizations', description: 'Indus Valley, Mesopotamia, Egypt, Shang/Zhou, Mediterranean antiquity.' },
      { code: '12.2', name: 'Medieval, Early Modern & Silk Road Interactions', description: 'Trade networks, scientific transmission, imperial & agrarian institutions.' },
      { code: '12.3', name: 'Modern Global, Economic, Technological & Migration History', description: 'Industrialization, decolonization, demographic shifts, documented primary treaties.' }
    ]
  },
  {
    regionId: 'HI-REG-13',
    regionNumber: 13,
    codeName: 'GEOGRAPHY_GLOBAL_REGIONS',
    title: 'REGION 13 — Geography and Global Regions',
    idPrefix: 'REG13-',
    storageDirName: 'REGION_13_GEOGRAPHY_GLOBAL',
    scopeDescription:
      'Independent spatial atlas: continents, oceans, countries, states/provinces, territories, mountain systems, river basins, deserts, forests, islands, cities, settlements, ecological/climate/cultural/economic zones.',
    epistemicGuardrailNote: 'MANDATORY: Every geographic entry must attach dated sources & boundaryValidityDate; never assume political borders remain static.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '13.1', name: 'Continents, Oceans, Mountain Systems & River Basins', description: 'Physical landforms, drainage basins, abyssal trenches & ecological zones.' },
      { code: '13.2', name: 'Sovereign Polities, States, Provinces, Cities & Territories (Dated)', description: 'Jurisdiction boundaries tied to explicit validFrom/validTo dates & census sources.' },
      { code: '13.3', name: 'Deserts, Forests, Islands & Cultural/Economic Regions', description: 'Biome distributions, urban agglomerations & regional trade corridors.' }
    ]
  },
  {
    regionId: 'HI-REG-14',
    regionNumber: 14,
    codeName: 'HUMAN_CULTURES_SOCIETIES',
    title: 'REGION 14 — Human Cultures and Societies',
    idPrefix: 'REG14-',
    storageDirName: 'REGION_14_CULTURES_SOCIETIES',
    scopeDescription:
      'Anthropology, sociology, ethnography, social structures, cultural traditions, demographic research, human development, communities, migration & collective behavior.',
    epistemicGuardrailNote: 'MANDATORY: Respect individual privacy and never treat cultural generalizations or localized ethnographies as universal human laws.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '14.1', name: 'Cultural & Social Anthropology, Heritage & Traditions', description: 'Comparative kinship, intangible heritage, material traditions with context.' },
      { code: '14.2', name: 'Sociology, Demography & Collective Social Dynamics', description: 'Institutional stratification, urbanization, demographic transition data.' }
    ]
  },
  {
    regionId: 'HI-REG-15',
    regionNumber: 15,
    codeName: 'LANGUAGES_COMMUNICATION',
    title: 'REGION 15 — Languages and Communication',
    idPrefix: 'REG15-',
    storageDirName: 'REGION_15_LANGUAGES_COMMUNICATION',
    scopeDescription:
      'Linguistics, phonetics, phonology, morphology, syntax, semantics, pragmatics, translation, multilingual processing, sign languages, language evolution, writing systems & communication theory.',
    epistemicGuardrailNote: 'Always preserve original script/terminology alongside translations and document regional variations & nuance loss.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '15.1', name: 'Phonetics, Morphology, Syntax, Semantics & Pragmatics', description: 'Universal & family-specific grammatical structures and typology.' },
      { code: '15.2', name: 'Indic, Classical & Global Language Families (en, hi, gu, sa, ...)', description: 'Indo-Aryan, Dravidian, Sino-Tibetan, Indo-European writing systems & dialects.' },
      { code: '15.3', name: 'Sign Languages, Multilingual Terminology & Translation Studies', description: 'Visual-manual grammars, orthography history & cross-lingual alignment.' }
    ]
  },
  {
    regionId: 'HI-REG-16',
    regionNumber: 16,
    codeName: 'PHILOSOPHY_LOGIC_EPISTEMOLOGY',
    title: 'REGION 16 — Philosophy, Logic and Epistemology',
    idPrefix: 'REG16-',
    storageDirName: 'REGION_16_PHILOSOPHY_LOGIC',
    scopeDescription:
      'Metaphysics, epistemology, ethics, formal & informal logic, philosophy of science, philosophy of mathematics, philosophy of mind, political philosophy, aesthetics & argumentation theory.',
    epistemicGuardrailNote: 'Preserve exact philosophical positions, counterarguments, and logical validity distinctions without flattening debate.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '16.1', name: 'Formal Logic, Modal Systems & Argumentation', description: 'First-order, intuitionistic, modal logics, fallacy taxonomy & proof theory.' },
      { code: '16.2', name: 'Epistemology & Philosophy of Science/Mathematics', description: 'Falsifiability, Bayesian confirmation, scientific realism, foundations.' },
      { code: '16.3', name: 'Ethics, Metaphysics, Mind & Global Traditions', description: 'Normative frameworks, consciousness arguments, Nyaya/Vedanta/Greek/Enlightenment thought.' }
    ]
  },
  {
    regionId: 'HI-REG-17',
    regionNumber: 17,
    codeName: 'ECONOMICS_BUSINESS_FINANCE',
    title: 'REGION 17 — Economics, Business and Finance',
    idPrefix: 'REG17-',
    storageDirName: 'REGION_17_ECONOMICS_FINANCE',
    scopeDescription:
      'Microeconomics, macroeconomics, international & development economics, finance, accounting, markets, entrepreneurship, management, organizational behavior, operations research & economic history.',
    epistemicGuardrailNote: 'Separate accounting identities and empirical econometrics from contested macroeconomic policy prescriptions.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '17.1', name: 'Microeconomics, Game Theory & Market Equilibrium', description: 'Welfare economics, mechanism design, Nash equilibria, deadweight loss.' },
      { code: '17.2', name: 'Macroeconomics, Monetary Policy, Development & Economic History', description: 'Inflation dynamics, central banking, growth models, sovereign debt crises.' },
      { code: '17.3', name: 'Corporate Finance, Risk Management & Operations Research', description: 'Capital asset pricing, accounting standards, supply-chain optimization.' }
    ]
  },
  {
    regionId: 'HI-REG-18',
    regionNumber: 18,
    codeName: 'LAW_GOVERNANCE_POLITICAL_SCIENCE',
    title: 'REGION 18 — Law, Governance and Political Science',
    idPrefix: 'REG18-',
    storageDirName: 'REGION_18_LAW_GOVERNANCE',
    scopeDescription:
      'Constitutional systems, jurisprudence, legal history, international law, civil & criminal law, public administration, political theory, international relations & institutional structures.',
    epistemicGuardrailNote: 'MANDATORY: Preserve explicit jurisdiction, enactment/ruling date, and current legal-status (in force, amended, repealed).',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '18.1', name: 'Constitutional Frameworks & Jurisprudence', description: 'Separation of powers, judicial review, statutory interpretation by jurisdiction.' },
      { code: '18.2', name: 'International Law, Treaties & Public Administration', description: 'UN treaties, humanitarian law, trade dispute panels, regulatory governance.' }
    ]
  },
  {
    regionId: 'HI-REG-19',
    regionNumber: 19,
    codeName: 'ARTS_LITERATURE_CREATIVE',
    title: 'REGION 19 — Arts, Literature and Creative Knowledge',
    idPrefix: 'REG19-',
    storageDirName: 'REGION_19_ARTS_LITERATURE',
    scopeDescription:
      'World literature, visual arts, music & musicology, performing arts, architecture, design, film studies, art history, aesthetics, creative techniques & cultural archives.',
    epistemicGuardrailNote: 'Preserve copyright status, museum/archive provenance, period dating & attribution uncertainty.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '19.1', name: 'World Literature, Poetics & Textual Criticism', description: 'Classical epics, modernist movements, narratology, philology.' },
      { code: '19.2', name: 'Visual Arts, Musicology, Architecture & Design', description: 'Pigment conservation, counterpoint harmony, structural aesthetics, cinema history.' }
    ]
  },
  {
    regionId: 'HI-REG-20',
    regionNumber: 20,
    codeName: 'EDUCATION_HUMAN_LEARNING',
    title: 'REGION 20 — Education and Human Learning',
    idPrefix: 'REG20-',
    storageDirName: 'REGION_20_EDUCATION_LEARNING',
    scopeDescription:
      'Pedagogy, learning sciences, curriculum design, educational psychology, assessment, instructional systems, knowledge transmission, EdTech & learning research.',
    epistemicGuardrailNote: 'Anchor pedagogical recommendations to empirical randomized or quasi-experimental educational effect-size studies.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '20.1', name: 'Learning Sciences, Memory Retention & Mastery Pedagogy', description: 'Spaced repetition, retrieval practice, scaffolding, cognitive load balancing.' },
      { code: '20.2', name: 'Curriculum Architecture & Psychometric Assessment', description: 'Item response theory, foundational K-12 STEM & multilingual literacy.' }
    ]
  },
  {
    regionId: 'HI-REG-21',
    regionNumber: 21,
    codeName: 'AGRICULTURE_FOOD_NATURAL_RESOURCES',
    title: 'REGION 21 — Agriculture, Food and Natural Resources',
    idPrefix: 'REG21-',
    storageDirName: 'REGION_21_AGRICULTURE_RESOURCES',
    scopeDescription:
      'Agronomy, horticulture, soil science, plant science, animal science, food science & engineering, forestry, fisheries & sustainable natural resource management.',
    epistemicGuardrailNote: 'Include agro-climatic zone applicability, yield trial sample sizes & ecological sustainability trade-offs.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '21.1', name: 'Agronomy, Crop Genetics, Soil Health & Irrigation', description: 'Nitrogen fixation, drought tolerance, precision irrigation & soil carbon.' },
      { code: '21.2', name: 'Food Science, Forestry & Fisheries Management', description: 'Post-harvest preservation, sustainable timber yields, marine stock recovery.' }
    ]
  },
  {
    regionId: 'HI-REG-22',
    regionNumber: 22,
    codeName: 'TECHNOLOGY_INVENTION_HISTORY',
    title: 'REGION 22 — Technology and Invention History',
    idPrefix: 'REG22-',
    storageDirName: 'REGION_22_TECHNOLOGY_HISTORY',
    scopeDescription:
      'Human inventions, industrial revolutions, technological developments, manufacturing history, historical machines, modern & emerging technologies, and documented technological failures.',
    epistemicGuardrailNote: 'Verify primary patents/artifacts and document both successful innovations and root-cause failure postmortems.',
    coupledLegacySystem: 'HI-UEO',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '22.1', name: 'Industrial Revolutions, Historical Machines & Metrology', description: 'Steam thermodynamics, printing, precision machine tools, semiconductors.' },
      { code: '22.2', name: 'Documented Technological Failures & Root-Cause Archives', description: 'Tacoma Narrows aeroelasticity, Ariane 5 overflow, thermal runaway studies.' }
    ]
  },
  {
    regionId: 'HI-REG-23',
    regionNumber: 23,
    codeName: 'OBSERVATIONS_EMPIRICAL_DATA',
    title: 'REGION 23 — Observations and Empirical Data',
    idPrefix: 'REG23-',
    storageDirName: 'REGION_23_EMPIRICAL_OBSERVATIONS',
    scopeDescription:
      'Scientific measurements, astronomical surveys, experimental/environmental/geological/biological/sensor datasets & public research datasets.',
    epistemicGuardrailNote: 'MANDATORY: Preserve original SI units, instrument calibration, timestamps, conditions & uncertainty; directObservationByHI is ALWAYS false.',
    coupledLegacySystem: null,
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '23.1', name: 'Astrophysical, Geophysical & Climate Sensor Archives', description: 'Calibrated time-series records with instrument & error metadata.' },
      { code: '23.2', name: 'Laboratory Constants, Spectra & Biological Benchmark Datasets', description: 'NIST physical constants, PDB coordinates, calibrated public reference corpora.' }
    ]
  },
  {
    regionId: 'HI-REG-24',
    regionNumber: 24,
    codeName: 'SCIENTIFIC_KNOWLEDGE_EVIDENCE',
    title: 'REGION 24 — Scientific Knowledge and Research Evidence',
    idPrefix: 'REG24-',
    storageDirName: 'REGION_24_RESEARCH_EVIDENCE',
    scopeDescription:
      'Research papers, experimental designs, peer-reviewed findings, replication studies, systematic reviews, meta-analyses, conflicting evidence & methodological limitations.',
    epistemicGuardrailNote: 'Separate sample-size/statistical-power & replication status from headline citation counts.',
    coupledLegacySystem: null,
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '24.1', name: 'Reproducibility Studies, Meta-Analyses & Conflicting Evidence', description: 'Cross-lab replication indices, statistical power, heterogeneity diagnostics.' },
      { code: '24.2', name: 'Experimental Methodologies & Falsification Records', description: 'Randomized designs, double-blind controls, pre-registered null results.' }
    ]
  },
  {
    regionId: 'HI-REG-25',
    regionNumber: 25,
    codeName: 'PROCEDURAL_PRACTICAL_KNOWLEDGE',
    title: 'REGION 25 — Procedural and Practical Knowledge',
    idPrefix: 'REG25-',
    storageDirName: 'REGION_25_PROCEDURAL_PRACTICAL',
    scopeDescription:
      'Documented system construction, machine operation, safe lab protocols, maintenance procedures, engineering workflows, robotics interaction data & craft/manufacturing methods.',
    epistemicGuardrailNote: 'MANDATORY: Enforce safety restrictions, explicit human consent for expert demonstrations, and distinguish textual guides from demonstrated skill competence.',
    coupledLegacySystem: 'HI-UEO',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '25.1', name: 'Scientific Laboratory & Cleanroom Standard Protocols', description: 'Reproducible wet-lab, metrology, optical alignment & calibration checklists.' },
      { code: '25.2', name: 'Engineering Maintenance, Diagnostics & Manufacturing Workflows', description: 'Preventive diagnostics, CNC tolerances, fault isolation procedures.' }
    ]
  },
  {
    regionId: 'HI-REG-26',
    regionNumber: 26,
    codeName: 'INTERDISCIPLINARY_KNOWLEDGE',
    title: 'REGION 26 — Interdisciplinary Knowledge',
    idPrefix: 'REG26-',
    storageDirName: 'REGION_26_INTERDISCIPLINARY',
    scopeDescription:
      'Mathematical biology, computational physics, biophysics, geochemistry, neuroeconomics, computational linguistics, quantum information, environmental economics, cognitive robotics, computational social science.',
    epistemicGuardrailNote: 'Tag multi-axis subjects on one canonical record rather than duplicating entries across constituent regions.',
    coupledLegacySystem: null,
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '26.1', name: 'Quantitative Physical-Biological Bridges (Biophysics, Math Bio, Quantum Info)', description: 'Reaction-diffusion morphogenesis, molecular biophysics, quantum Shannon bounds.' },
      { code: '26.2', name: 'Socio-Technical Bridges (Neuroeconomics, Comp Linguistics, Climate-Economy)', description: 'Integrated assessment models, distributional semantics, behavioral game theory.' }
    ]
  },
  {
    regionId: 'HI-REG-27',
    regionNumber: 27,
    codeName: 'UNKNOWN_FRONTIER_RESEARCH',
    title: 'REGION 27 — Unknown and Frontier Research',
    idPrefix: 'REG27-',
    storageDirName: 'REGION_27_UNKNOWN_FRONTIER',
    scopeDescription:
      'Unsolved mathematical problems, unexplained physical phenomena, unresolved engineering bottlenecks, research gaps, competing hypotheses, emerging disciplines & HI-identified frontier questions.',
    epistemicGuardrailNote: 'ZERO-FABRICATION RULE: Never invent answers to genuinely open questions; keep status explicitly unresolved or hypothetical.',
    coupledLegacySystem: 'HI-UKA',
    isDiscoveredRegion: false,
    seedBranches: [
      { code: '27.1', name: 'Unsolved Mathematical & Computational Problems', description: 'P vs NP, Riemann Hypothesis, Navier-Stokes global smoothness, Hodge/Birch-Swinnerton-Dyer.' },
      { code: '27.2', name: 'Open Physical, Biological & Emerging Scientific Frontiers', description: 'Quantum gravity, dark matter/energy nature, abiogenesis pathway, origin of consciousness.' },
      { code: '27.3', name: 'HI-Detected Research Gaps & Emerging Knowledge Territories', description: 'Structured missing-evidence & newly registered interdisciplinary inquiries.' }
    ]
  }
];

export function buildSeedTaxonomyForRegion(region: RegionMetadataDefinition): Map<string, RegionTaxonomyNode> {
  const map = new Map<string, RegionTaxonomyNode>();
  const now = new Date().toISOString();

  const walk = (
    branch: {
      code: string;
      name: string;
      description: string;
      atomizationAxes?: string[];
      children?: Array<{ code: string; name: string; description: string }>;
    },
    parentId: string | null,
    depth: number
  ) => {
    const cleanSlug = branch.code.replace(/[^a-z0-9]/gi, '_');
    const nodeId = `${region.idPrefix.toLowerCase().replace(/-/g, '')}_n_${cleanSlug}`;
    const childIds: string[] = [];

    if (branch.children) {
      for (const ch of branch.children) {
        childIds.push(`${region.idPrefix.toLowerCase().replace(/-/g, '')}_n_${ch.code.replace(/[^a-z0-9]/gi, '_')}`);
      }
    }

    map.set(nodeId, {
      nodeId,
      regionId: region.regionId,
      code: branch.code,
      name: branch.name,
      parentId,
      depth,
      description: branch.description,
      atomizationAxes: branch.atomizationAxes || SCIENCE_ATOMIZATION_AXES,
      childNodeIds: childIds,
      isDiscoveredExpansion: false,
      createdAt: now
    });

    if (branch.children) {
      for (const ch of branch.children) {
        walk(ch, nodeId, depth + 1);
      }
    }
  };

  for (const root of region.seedBranches) {
    walk(root, null, 0);
  }
  return map;
}

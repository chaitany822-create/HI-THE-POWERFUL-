/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * System B: HI Universal Knowledge Atlas (HI-UKA)
 * Independent Root Taxonomy (Territories A..BC + Multi-Level Subtrees)
 *
 * Initial Inventory Target: 600,000+ distinct entries & entities covering the breadth and depth
 * of human knowledge (natural sciences, humanities, social sciences, law, medicine, arts, history,
 * interdisciplinary & open research). Zero shared storage or taxonomy with HI-UEO.
 */

import type { TaxonomyNode } from './universalTypes';
import type { SeedTaxonomySpec } from './ueoTaxonomy';

const DEFAULT_ATLAS_AXES = [
  'Core Concepts & Definitions',
  'Established Facts & Empirical Laws',
  'Theories & Competing Frameworks',
  'Historical Developments & Sources',
  'Empirical Evidence & Observations',
  'Open Questions & Frontiers'
];

export const UKA_SEED_TAXONOMY: SeedTaxonomySpec[] = [
  {
    nodeId: 'uka_A_pure_applied_math',
    territoryCode: 'A',
    name: 'Pure and Applied Mathematics',
    parentId: null,
    description: 'Number theory, analysis, geometry, probability, combinatorics, mathematical physics & foundations.',
    expansionAxes: DEFAULT_ATLAS_AXES,
    children: [
      { nodeId: 'uka_A_number_theory_logic', territoryCode: 'A.1', name: 'Number Theory & Foundations', parentId: 'uka_A_pure_applied_math', description: 'Primes, Diophantine equations, incompleteness theorems, set theory.', expansionAxes: DEFAULT_ATLAS_AXES },
      { nodeId: 'uka_A_analysis_probability', territoryCode: 'A.2', name: 'Analysis, Differential Equations & Probability', parentId: 'uka_A_pure_applied_math', description: 'Real/complex analysis, measure theory, PDEs, Bayes theorem & stochastic processes.', expansionAxes: DEFAULT_ATLAS_AXES }
    ]
  },
  {
    nodeId: 'uka_B_physics',
    territoryCode: 'B',
    name: 'Physics',
    parentId: null,
    description: 'Classical mechanics, thermodynamics, electromagnetism, relativity, quantum mechanics & condensed matter.',
    expansionAxes: DEFAULT_ATLAS_AXES,
    children: [
      { nodeId: 'uka_B_classical_thermo', territoryCode: 'B.1', name: 'Classical Mechanics & Thermodynamics', parentId: 'uka_B_physics', description: 'Newtonian laws, Lagrangian/Hamiltonian dynamics, entropy & statistical mechanics.', expansionAxes: DEFAULT_ATLAS_AXES },
      { nodeId: 'uka_B_quantum_relativity', territoryCode: 'B.2', name: 'Quantum Physics & Relativity', parentId: 'uka_B_physics', description: 'Wavefunctions, QED, special and general relativity spacetime curvature.', expansionAxes: DEFAULT_ATLAS_AXES }
    ]
  },
  { nodeId: 'uka_C_chemistry', territoryCode: 'C', name: 'Chemistry', parentId: null, description: 'Atomic structure, chemical bonding, thermodynamics, kinetics, organic/inorganic & analytical chemistry.', expansionAxes: DEFAULT_ATLAS_AXES },
  {
    nodeId: 'uka_D_biology',
    territoryCode: 'D',
    name: 'Biology',
    parentId: null,
    description: 'Cell biology, evolutionary biology, metabolism, botany, zoology, microbiology & systems biology.',
    expansionAxes: DEFAULT_ATLAS_AXES,
    children: [
      { nodeId: 'uka_D_cellular_metabolism', territoryCode: 'D.1', name: 'Cellular Bioenergetics & Photosynthesis', parentId: 'uka_D_biology', description: 'Photosynthetic carbon fixation, glycolysis, oxidative phosphorylation & organelles.', expansionAxes: DEFAULT_ATLAS_AXES }
    ]
  },
  { nodeId: 'uka_E_medicine_health', territoryCode: 'E', name: 'Medicine and Health Sciences', parentId: null, description: 'Clinical pathology, epidemiology, pharmacology, immunology, public health & evidence-based trials.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_F_anatomy_physiology', territoryCode: 'F', name: 'Anatomy and Physiology', parentId: null, description: 'Organ systems, neurophysiology, cardiovascular & endocrine homeostasis.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_G_genetics_molecular', territoryCode: 'G', name: 'Genetics and Molecular Biology', parentId: null, description: 'DNA replication, gene regulation, epigenetics, Mendelian genetics & CRISPR editing.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_H_earth_sciences', territoryCode: 'H', name: 'Earth Sciences', parentId: null, description: 'Geophysics, planetary cycles, biogeochemistry & paleoclimatology.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_I_geology', territoryCode: 'I', name: 'Geology', parentId: null, description: 'Plate tectonics, mineralogy, stratigraphy, volcanology & petrology.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_J_geography', territoryCode: 'J', name: 'Geography', parentId: null, description: 'Physical geomorphology, human spatial patterns, cartography & hydrology.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_K_meteorology', territoryCode: 'K', name: 'Meteorology and Atmospheric Sciences', parentId: null, description: 'Atmospheric thermodynamics, synoptic circulation, radiative forcing & climate science.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_L_oceanography', territoryCode: 'L', name: 'Oceanography', parentId: null, description: 'Thermohaline circulation, marine chemistry, tidal dynamics & deep-sea ecosystems.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_M_astronomy_astrophysics', territoryCode: 'M', name: 'Astronomy and Astrophysics', parentId: null, description: 'Stellar nucleosynthesis, exoplanets, orbital dynamics, black holes & observational spectra.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_N_cosmology', territoryCode: 'N', name: 'Cosmology', parentId: null, description: 'Lambda-CDM expansion, cosmic microwave background, nucleosynthesis & dark energy hypotheses.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_O_environmental_science', territoryCode: 'O', name: 'Environmental Science', parentId: null, description: 'Pollutant fate, watershed remediation, energy-environment trade-offs & sustainability.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_P_ecology_biodiversity', territoryCode: 'P', name: 'Ecology and Biodiversity', parentId: null, description: 'Trophic cascades, biomes, conservation biology & population dynamics.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_Q_computer_science', territoryCode: 'Q', name: 'Computer Science', parentId: null, description: 'Theory of computation, complexity classes, programming language semantics & scientific impact.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_R_ai_machine_learning', territoryCode: 'R', name: 'Artificial Intelligence and Machine Learning', parentId: null, description: 'Statistical learning theory, representation spaces, cognition benchmarks & AI societal studies.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_S_history', territoryCode: 'S', name: 'History and Historical Research', parentId: null, description: 'Ancient, medieval, early modern & contemporary world history grounded in primary historiography.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_T_archaeology', territoryCode: 'T', name: 'Archaeology', parentId: null, description: 'Material culture, radiometric stratigraphy, Bronze Age civilizations & ancient urbanism.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_U_anthropology', territoryCode: 'U', name: 'Anthropology', parentId: null, description: 'Cultural, biological, linguistic & paleoanthropological human evolution and kinship.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_V_sociology', territoryCode: 'V', name: 'Sociology', parentId: null, description: 'Social stratification, institutions, collective action & demographic social structure.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_W_psychology', territoryCode: 'W', name: 'Psychology', parentId: null, description: 'Developmental, behavioral, perceptual, clinical & experimental empirical psychology.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_X_cognitive_science', territoryCode: 'X', name: 'Cognitive Science', parentId: null, description: 'Working memory, cognitive load, reasoning biases, attention & computational mind models.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_Y_philosophy', territoryCode: 'Y', name: 'Philosophy', parentId: null, description: 'Metaphysics, ethics, philosophy of science, aesthetics & comparative philosophical traditions.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_Z_logic_epistemology', territoryCode: 'Z', name: 'Logic and Epistemology', parentId: null, description: 'Formal deductive/inductive logic, modal logic, falsifiability & justification theory.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AA_linguistics', territoryCode: 'AA', name: 'Linguistics and Language Sciences', parentId: null, description: 'Phonetics, morphology, syntax, semantics, pragmatics & comparative language families.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AB_literature', territoryCode: 'AB', name: 'Literature and Literary Studies', parentId: null, description: 'World literary traditions, poetics, narrative theory & textual criticism.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AC_arts_visual', territoryCode: 'AC', name: 'Arts and Visual Culture', parentId: null, description: 'Art history, painting, sculpture, visual semiotics & conservation.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AD_music', territoryCode: 'AD', name: 'Music and Musicology', parentId: null, description: 'Harmonic acoustics, counterpoint, ethnomusicology & historical notation.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AE_architecture_design', territoryCode: 'AE', name: 'Architecture and Design', parentId: null, description: 'Vernacular/classical architecture, urban morphology, ergonomics & sustainable design.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AF_economics', territoryCode: 'AF', name: 'Economics', parentId: null, description: 'Microeconomic equilibrium, welfare deadweight loss, macroeconomics, game theory & development.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AG_finance', territoryCode: 'AG', name: 'Finance', parentId: null, description: 'Asset pricing, monetary policy transmission, banking stability & risk diversification.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AH_business_mgmt', territoryCode: 'AH', name: 'Business and Management', parentId: null, description: 'Organizational theory, operations strategy, corporate governance & accounting standards.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AI_political_science', territoryCode: 'AI', name: 'Political Science', parentId: null, description: 'Comparative institutions, voting systems, constitutional separation of powers & federalism.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AJ_law_jurisprudence', territoryCode: 'AJ', name: 'Law and Jurisprudence', parentId: null, description: 'Constitutional law, statutory interpretation, international treaties & legal epistemology.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AK_international_relations', territoryCode: 'AK', name: 'International Relations', parentId: null, description: 'Diplomatic history, trade regimes, security treaties & global multilateral institutions.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AL_education', territoryCode: 'AL', name: 'Education and Learning Sciences', parentId: null, description: 'Pedagogy, curriculum standards (including NCERT foundations), mastery assessment & cognitive scaffolding.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AM_agriculture_food', territoryCode: 'AM', name: 'Agriculture and Food Sciences', parentId: null, description: 'Agronomy, soil chemistry, crop breeding, post-harvest science & irrigation sustainability.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AN_veterinary', territoryCode: 'AN', name: 'Veterinary Sciences', parentId: null, description: 'Comparative animal pathology, zoonotic epidemiology & livestock health.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AO_nutrition', territoryCode: 'AO', name: 'Nutrition and Food Technology', parentId: null, description: 'Macronutrient metabolism, micronutrient deficiencies, food preservation & safety toxicology.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AP_religion', territoryCode: 'AP', name: 'Religion and Religious Studies', parentId: null, description: 'Comparative historical religions, textual philology, ethics & ritual traditions.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AQ_mythology_folklore', territoryCode: 'AQ', name: 'Mythology and Folklore', parentId: null, description: 'Comparative motif taxonomies, oral epics, cultural symbolism & folkloristics.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AR_communication', territoryCode: 'AR', name: 'Communication and Journalism', parentId: null, description: 'Rhetoric, investigative verification standards, mass communication models & press ethics.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AS_media_studies', territoryCode: 'AS', name: 'Media Studies', parentId: null, description: 'Digital public spheres, archival preservation, cinema theory & information ecosystems.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AT_sports_science', territoryCode: 'AT', name: 'Sports and Sports Science', parentId: null, description: 'Exercise physiology, VO2 max biomechanics, injury prevention & performance nutrition.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AU_cultural_studies', territoryCode: 'AU', name: 'Cultural Studies', parentId: null, description: 'Material & intangible heritage, comparative cultural anthropology & global diasporas.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AV_demography', territoryCode: 'AV', name: 'Demography and Population Studies', parentId: null, description: 'Demographic transitions, age-structure pyramids, fertility, mortality & migration models.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AW_urban_regional', territoryCode: 'AW', name: 'Urban and Regional Studies', parentId: null, description: 'Urban morphology, heat islands, transit land use & municipal resilience.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AX_public_admin', territoryCode: 'AX', name: 'Public Administration', parentId: null, description: 'Fiscal policy execution, public service delivery, regulatory auditing & crisis triage.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AY_transportation', territoryCode: 'AY', name: 'Transportation Studies', parentId: null, description: 'Multimodal logistics, rail/maritime corridors, traffic flow theory & decarbonization.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_AZ_interdisciplinary', territoryCode: 'AZ', name: 'Interdisciplinary Research', parentId: null, description: 'Climate-health-economy coupling, history of science & socio-technical transitions.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_BA_scientific_discoveries', territoryCode: 'BA', name: 'Scientific Discoveries and Historical Developments', parentId: null, description: 'Primary chronicle of empirical breakthroughs, paradigm shifts & instrumentation milestones.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_BB_unsolved_problems', territoryCode: 'BB', name: 'Unsolved Problems and Emerging Research', parentId: null, description: 'Open Millennium problems, quantum gravity, origin of life, consciousness & long-term unknowns.', expansionAxes: DEFAULT_ATLAS_AXES },
  { nodeId: 'uka_BC_discovered_knowledge', territoryCode: 'BC', name: 'Discovered Knowledge Territories', parentId: null, description: 'Open frontier root holding newly discovered universal knowledge disciplines via recursive expansion.', expansionAxes: DEFAULT_ATLAS_AXES }
];

export function flattenUKATaxonomy(): Map<string, TaxonomyNode> {
  const map = new Map<string, TaxonomyNode>();
  const now = new Date().toISOString();

  const walk = (spec: SeedTaxonomySpec, depth: number) => {
    const childIds = (spec.children || []).map((c) => c.nodeId);
    map.set(spec.nodeId, {
      nodeId: spec.nodeId,
      repositoryId: 'HI-UKA',
      territoryCode: spec.territoryCode,
      name: spec.name,
      parentId: spec.parentId,
      depth,
      description: spec.description,
      expansionAxes: spec.expansionAxes,
      childNodeIds: childIds,
      isDiscoveredExpansion: false,
      createdAt: now
    });
    for (const child of spec.children || []) {
      walk(child, depth + 1);
    }
  };

  for (const root of UKA_SEED_TAXONOMY) {
    walk(root, 0);
  }
  return map;
}

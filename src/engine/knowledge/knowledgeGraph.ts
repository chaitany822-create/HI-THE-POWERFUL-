/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Entity-Based Knowledge Graph Engine
 */

import { KnowledgeNode, KnowledgeEdge, EntityCategory } from '../types';

export class KnowledgeGraph {
  private nodes: Map<string, KnowledgeNode> = new Map();
  private edges: KnowledgeEdge[] = [];
  private adjacencyList: Map<string, { targetId: string; relation: string; weight: number }[]> = new Map();

  constructor() {
    this.seedFoundationalKnowledge();
  }

  public addNode(node: KnowledgeNode): void {
    this.nodes.set(node.id, node);
    if (!this.adjacencyList.has(node.id)) {
      this.adjacencyList.set(node.id, []);
    }
  }

  public addEdge(edge: KnowledgeEdge): void {
    this.edges.push(edge);
    
    // Add forward adjacency
    let list = this.adjacencyList.get(edge.sourceId);
    if (!list) {
      list = [];
      this.adjacencyList.set(edge.sourceId, list);
    }
    list.push({ targetId: edge.targetId, relation: edge.relation, weight: edge.weight });

    // Ensure reciprocal adjacency exists
    let reverseList = this.adjacencyList.get(edge.targetId);
    if (!reverseList) {
      reverseList = [];
      this.adjacencyList.set(edge.targetId, reverseList);
    }
    reverseList.push({ targetId: edge.sourceId, relation: `related_to (${edge.relation})`, weight: edge.weight });
  }

  public getNode(id: string): KnowledgeNode | undefined {
    return this.nodes.get(id);
  }

  public findNodeByName(name: string): KnowledgeNode | undefined {
    const norm = name.toLowerCase().trim();
    for (const node of this.nodes.values()) {
      if (node.name.toLowerCase() === norm || node.id.toLowerCase() === norm) {
        return node;
      }
      if (node.aliases.some(a => a.toLowerCase() === norm)) {
        return node;
      }
    }
    // Partial substring match if exact match fails
    for (const node of this.nodes.values()) {
      if (node.name.toLowerCase().includes(norm) || norm.includes(node.name.toLowerCase())) {
        return node;
      }
    }
    return undefined;
  }

  public getAdjacentNodes(nodeId: string): { node: KnowledgeNode; relation: string; weight: number }[] {
    const list = this.adjacencyList.get(nodeId) || [];
    const results: { node: KnowledgeNode; relation: string; weight: number }[] = [];
    for (const item of list) {
      const n = this.nodes.get(item.targetId);
      if (n) {
        results.push({ node: n, relation: item.relation, weight: item.weight });
      }
    }
    return results;
  }

  /**
   * Find shortest path / connection bridge between two arbitrary entities (Dijkstra / BFS)
   */
  public findConnectionPath(sourceQuery: string, targetQuery: string): {
    path: KnowledgeNode[];
    relations: string[];
    connectingTheme: string;
  } | null {
    const start = this.findNodeByName(sourceQuery);
    const end = this.findNodeByName(targetQuery);
    if (!start || !end) return null;
    if (start.id === end.id) return { path: [start], relations: [], connectingTheme: 'Identity' };

    const queue: { id: string; path: string[]; relations: string[] }[] = [
      { id: start.id, path: [start.id], relations: [] }
    ];
    const visited = new Set<string>([start.id]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.id === end.id) {
        const fullPath = current.path.map(id => this.nodes.get(id)!);
        return {
          path: fullPath,
          relations: current.relations,
          connectingTheme: `${start.name} ↔ ${end.name} Interface`
        };
      }

      const neighbors = this.adjacencyList.get(current.id) || [];
      for (const n of neighbors) {
        if (!visited.has(n.targetId)) {
          visited.add(n.targetId);
          queue.push({
            id: n.targetId,
            path: [...current.path, n.targetId],
            relations: [...current.relations, n.relation]
          });
        }
      }
    }

    return null;
  }

  public getAllNodes(): KnowledgeNode[] {
    return Array.from(this.nodes.values());
  }

  public get statistics(): { totalNodes: number; totalEdges: number; categories: Record<string, number> } {
    const categories: Record<string, number> = {};
    for (const n of this.nodes.values()) {
      categories[n.category] = (categories[n.category] || 0) + 1;
    }
    return {
      totalNodes: this.nodes.size,
      totalEdges: this.edges.length,
      categories
    };
  }

  /**
   * Seed foundational entities across science, history, technology, and geography
   */
  private seedFoundationalKnowledge(): void {
    // 1. Tyrannosaurus rex
    this.addNode({
      id: 'entity_tyrannosaurus_rex',
      name: 'Tyrannosaurus rex',
      category: 'Taxon',
      description: 'Tyrannosaurus rex is a species of large theropod dinosaur that lived throughout what is now western North America during the Late Cretaceous epoch, 68 to 66 million years ago.',
      attributes: {
        'Kingdom': 'Animalia',
        'Clade': 'Theropoda',
        'Family': 'Tyrannosauridae',
        'Geological Period': 'Late Cretaceous (Maastrichtian)',
        'Estimated Length': '12.3–12.4 meters (40–41 ft)',
        'Estimated Weight': '8.4–14 metric tons',
        'Bite Force': 'Estimated up to 35,000–57,000 Newtons',
        'Key Specimen': 'FMNH PR 2081 ("Sue"), Stan, Scotty'
      },
      aliases: ['T. rex', 'T-Rex', 'Tyrannosaurus', 'Tyrant Lizard King'],
      wikiUrl: 'https://en.wikipedia.org/wiki/Tyrannosaurus',
      relatedEntities: []
    });

    // 2. Quantum Computing
    this.addNode({
      id: 'entity_quantum_computing',
      name: 'Quantum Computing',
      category: 'ScientificConcept',
      description: 'Quantum computing is a rapidly-emerging technology that harnesses the laws of quantum mechanics (superposition and entanglement) to solve problems too complex for classical computers.',
      attributes: {
        'Core Principles': ['Superposition', 'Quantum Entanglement', 'Quantum Interference'],
        'Fundamental Unit': 'Qubit (Quantum bit)',
        'Major Architectures': ['Superconducting circuits', 'Trapped ions', 'Photonic quantum computing', 'Neutral atoms'],
        'Key Algorithms': ["Shor's algorithm (factoring)", "Grover's algorithm (search)", "VQE"],
        'Primary Challenges': ['Quantum decoherence', 'Fault-tolerant quantum error correction (QEC)']
      },
      aliases: ['Quantum Computation', 'Quantum Information Processing', 'QC'],
      wikiUrl: 'https://en.wikipedia.org/wiki/Quantum_computing',
      relatedEntities: []
    });

    // 3. Photosynthesis
    this.addNode({
      id: 'entity_photosynthesis',
      name: 'Photosynthesis',
      category: 'ScientificConcept',
      description: 'Photosynthesis is a biological process used by plants, algae, and cyanobacteria to convert light energy into chemical energy stored in carbohydrates like glucose, releasing oxygen as a byproduct.',
      attributes: {
        'Overall Equation': '6 CO2 + 6 H2O + light energy → C6H12O6 + 6 O2',
        'Organelle': 'Chloroplast (Thylakoids & Stroma)',
        'Two Stages': ['Light-dependent reactions (Z-scheme, ATP & NADPH synthesis)', 'Light-independent reactions (Calvin-Benson-Bassham cycle)'],
        'Key Enzyme': 'RuBisCO (Ribulose-1,5-bisphosphate carboxylase-oxygenase)',
        'Pathways': ['C3 photosynthesis', 'C4 photosynthesis (Kranz anatomy)', 'CAM (Crassulacean Acid Metabolism)']
      },
      aliases: ['Plant photosynthesis', 'Carbon fixation', 'Oxygenic photosynthesis'],
      wikiUrl: 'https://en.wikipedia.org/wiki/Photosynthesis',
      relatedEntities: []
    });

    // 4. Renewable Energy
    this.addNode({
      id: 'entity_renewable_energy',
      name: 'Renewable Energy',
      category: 'ScientificConcept',
      description: 'Renewable energy is energy derived from natural resources that replenish themselves in less time than human consumption scales, such as sunlight, wind, rain, tides, waves, and geothermal heat.',
      attributes: {
        'Primary Sources': ['Solar Photovoltaic (PV) & CSP', 'Wind Energy (Onshore/Offshore)', 'Hydroelectricity', 'Geothermal', 'Bioenergy'],
        'Grid Integration Needs': ['Battery Energy Storage Systems (BESS)', 'Smart grids', 'Pumped hydro storage'],
        'Efficiency Trend': 'Solar Levelized Cost of Electricity (LCOE) declined ~88% between 2010 and 2024'
      },
      aliases: ['Clean Energy', 'Green Energy', 'Sustainable Energy'],
      wikiUrl: 'https://en.wikipedia.org/wiki/Renewable_energy',
      relatedEntities: []
    });

    // 5. Biophysics (Connection between Physics and Biology)
    this.addNode({
      id: 'entity_biophysics',
      name: 'Biophysics',
      category: 'ScientificConcept',
      description: 'Biophysics is an interdisciplinary science that applies approaches and methods traditionally used in physics to study biological phenomena, bridging physical mechanics with life sciences.',
      attributes: {
        'Key Discoveries': [
          'DNA Double Helix diffraction (Rosalind Franklin, Watson & Crick via X-ray crystallography)',
          'Ion channels and action potentials (Hodgkin-Huxley model)',
          'Cryo-electron microscopy of protein structures',
          'Quantum biology in avian magnetoreception and photosynthetic light-harvesting efficiency',
          'Single-molecule optical tweezers (Arthur Ashkin)'
        ],
        'Interdisciplinary Fields': ['Statistical Mechanics of macromolecules', 'Thermodynamics of living cells', 'Biomechanics', 'Neurophysics']
      },
      aliases: ['Physical Biology', 'Biological Physics'],
      wikiUrl: 'https://en.wikipedia.org/wiki/Biophysics',
      relatedEntities: []
    });

    // 6. India Population
    this.addNode({
      id: 'entity_india_demographics',
      name: "Demographics of India",
      category: 'Topic',
      description: "India is the world's most populous country, having officially surpassed China in mid-2023. India's population grew from ~361 million in 1951 to over 1.44 billion by 2026.",
      attributes: {
        'Population (1951)': '361 million',
        'Population (2001)': '1.028 billion',
        'Population (2023)': '1.428 billion (surpassed China)',
        'Current Population (2026)': 'Estimated ~1.442 billion',
        'Total Fertility Rate (TFR)': 'Fell below replacement level (2.0 in NFHS-5, down from 5.9 in 1950)',
        'Median Age': 'Approx. 28.7 years (demographic dividend)',
        'Urbanization': 'Approx. 36% urbanized and accelerating'
      },
      aliases: ["India's population", "Indian census", "Population of India", "Indian demographics"],
      wikiUrl: 'https://en.wikipedia.org/wiki/Demographics_of_India',
      relatedEntities: []
    });

    // 7. James Webb Space Telescope (JWST)
    this.addNode({
      id: 'entity_jwst',
      name: 'James Webb Space Telescope',
      category: 'ScientificConcept',
      description: 'The James Webb Space Telescope (JWST) is a space telescope developed by NASA, ESA, and CSA, designed to conduct infrared astronomy with unprecedented sensitivity and high angular resolution.',
      attributes: {
        'Launch Date': 'December 25, 2021',
        'Orbital Location': "Sun-Earth Lagrange point L2 (1.5 million km from Earth)",
        'Primary Mirror': '6.5-meter diameter gold-coated beryllium segmented mirror (18 hexagonal segments)',
        'Primary Instruments': ['NIRCam', 'NIRSpec', 'MIRI (Mid-Infrared Instrument)', 'FGS/NIRISS'],
        'Key Discoveries': ['Observation of earliest galaxies (JADES-GS-z14-0)', 'Atmospheric spectra of exoplanets (carbon dioxide on WASP-39b)', 'Detailed stellar nurseries in Carina Nebula and Pillars of Creation']
      },
      aliases: ['JWST', 'Webb Telescope', 'Next Generation Space Telescope'],
      wikiUrl: 'https://en.wikipedia.org/wiki/James_Webb_Space_Telescope',
      relatedEntities: []
    });

    // 8. Artificial Intelligence
    this.addNode({
      id: 'entity_artificial_intelligence',
      name: 'Artificial Intelligence',
      category: 'ScientificConcept',
      description: 'Artificial intelligence (AI) is the intelligence of machines or software, as opposed to the intelligence of humans or other living beings. Modern AI is dominated by deep neural networks and foundation models.',
      attributes: {
        'Foundational Paradigms': ['Deep Learning', 'Transformer Architecture (Vaswani et al., 2017)', 'Reinforcement Learning from Human Feedback (RLHF)'],
        'Recent Breakthroughs (2024-2026)': ['Test-time compute scaling', 'Multimodal native reasoning models', 'AlphaFold 3 molecular modeling', 'Autonomous scientific agent pipelines'],
        'Key Subfields': ['Natural Language Processing', 'Computer Vision', 'Robotics', 'Generative Modeling']
      },
      aliases: ['AI', 'Machine Intelligence', 'Deep Learning'],
      wikiUrl: 'https://en.wikipedia.org/wiki/Artificial_intelligence',
      relatedEntities: []
    });

    // 9. French Revolution
    this.addNode({
      id: 'entity_french_revolution',
      name: 'French Revolution',
      category: 'Event',
      description: 'The French Revolution was a period of radical political and societal change in France that began with the Estates General of 1789 and ended with the formation of the French Consulate in November 1799.',
      attributes: {
        'Duration': '1789 – 1799',
        'Primary Causes': [
          'Financial crisis and crown debt from the Seven Years\' War and American Revolutionary War support',
          'Regressive taxation burden disproportionately falling on the Third Estate (commoners)',
          'Severe agricultural failures and famine (bad harvests of 1788–1789 causing bread price spikes)',
          'Enlightenment philosophy (Rousseau, Voltaire, Montesquieu challenging absolute monarchy)',
          'Social resentment against noble and clerical tax exemptions'
        ],
        'Major Milestones': [
          'Convening of the Estates-General (May 1789)',
          'Storming of the Bastille (July 14, 1789)',
          'Declaration of the Rights of Man and of the Citizen (August 1789)',
          'Execution of King Louis XVI (January 1793)',
          'Reign of Terror (1793–1794 led by Robespierre)',
          'Coup of 18 Brumaire by Napoleon Bonaparte (November 1799)'
        ]
      },
      aliases: ['Révolution française', 'Causes of the French Revolution', 'France 1789'],
      wikiUrl: 'https://en.wikipedia.org/wiki/French_Revolution',
      relatedEntities: []
    });

    // 10. NASA
    this.addNode({
      id: 'entity_nasa',
      name: 'NASA',
      category: 'Organization',
      description: 'The National Aeronautics and Space Administration is an independent agency of the US federal government responsible for the civil space program, aeronautics research, and space research.',
      attributes: {
        'Formed': 'July 29, 1958',
        'Headquarters': 'Washington, D.C.',
        'Flagship Programs': ['Apollo', 'Space Shuttle', 'Hubble', 'JWST', 'Artemis']
      },
      aliases: ['National Aeronautics and Space Administration'],
      wikiUrl: 'https://en.wikipedia.org/wiki/NASA',
      relatedEntities: []
    });

    // Seed Cross-Domain Edges
    this.addEdge({
      sourceId: 'entity_jwst',
      targetId: 'entity_nasa',
      relation: 'developed_and_operated_by',
      weight: 1.0,
      evidenceSnippet: 'NASA is the lead agency in developing the James Webb Space Telescope with international partners ESA and CSA.'
    });

    this.addEdge({
      sourceId: 'entity_biophysics',
      targetId: 'entity_photosynthesis',
      relation: 'explains_quantum_coherence_in',
      weight: 0.95,
      evidenceSnippet: 'Biophysics uncovered that light-harvesting photosynthetic complexes exploit quantum coherence for near 100% excitation energy transfer efficiency.'
    });

    this.addEdge({
      sourceId: 'entity_quantum_computing',
      targetId: 'entity_biophysics',
      relation: 'accelerates_molecular_simulation_for',
      weight: 0.9,
      evidenceSnippet: 'Quantum algorithms enable exact quantum chemical simulation of complex biological enzymes like nitrogenase and RuBisCO.'
    });

    this.addEdge({
      sourceId: 'entity_artificial_intelligence',
      targetId: 'entity_renewable_energy',
      relation: 'optimizes_grid_distribution_and_forecasting_for',
      weight: 0.88,
      evidenceSnippet: 'Machine learning algorithms provide real-time solar and wind generation forecasting and smart inverter grid stability.'
    });

    const extraDisciplines: Array<[string, string, string, string[]]> = [
      ['entity_mathematics', 'Mathematics', 'Formal science studying quantity, structure, calculus, linear algebra, and deductive proof.', ['Math', 'Calculus', 'Linear Algebra']],
      ['entity_physics', 'Physics', 'Natural science governing mechanics, electromagnetism, thermodynamics, relativity, and quantum theory.', ['Classical Mechanics', 'Thermodynamics']],
      ['entity_chemistry', 'Chemistry', 'Science investigating atomic structure, chemical bonding, stoichiometry, and equilibrium reactions.', ['Molecular Chemistry', 'Biochemistry']],
      ['entity_computer_science', 'Computer Science', 'Study of algorithms, data structures, computability, compilers, and distributed software systems.', ['CS', 'Algorithms']],
      ['entity_engineering', 'Engineering', 'Applied design of mechanical, electrical, structural, and feedback control systems under real constraints.', ['Control Engineering', 'Systems Engineering']],
      ['entity_geography', 'Geography', 'Study of Earth\'s physical landforms, plate tectonics, climate zones, and human spatial settlements.', ['Earth Science', 'Cartography']],
      ['entity_economics', 'Economics', 'Analysis of production, resource allocation, market elasticity, trade, and macroeconomic policy.', ['Microeconomics', 'Macroeconomics']],
      ['entity_philosophy', 'Philosophy', 'Systematic inquiry into epistemology, logic, ethics, metaphysics, and human reasoning.', ['Epistemology', 'Ethics']],
      ['entity_psychology', 'Psychology', 'Scientific study of human cognition, working memory, perception, behavior, and emotion.', ['Cognitive Psychology', 'Neuropsychology']],
      ['entity_literature', 'Literature', 'Written and oral artistic works exploring narrative form, poetics, drama, and human culture.', ['World Literature', 'Poetics']],
      ['entity_linguistics', 'Linguistics', 'Scientific analysis of phonology, morphology, syntax, semantics, and pragmatics in human languages.', ['Phonology', 'Syntax']],
      ['entity_technology', 'Technology', 'Practical application of scientific knowledge in semiconductors, networks, energy, and digital infrastructure.', ['Semiconductors', 'Computing Hardware']]
    ];

    for (const [id, name, description, aliases] of extraDisciplines) {
      this.addNode({
        id,
        name,
        category: 'ScientificConcept',
        description,
        attributes: { Domain: name, Status: 'Verified Repository Node' },
        aliases,
        wikiUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(name.replace(/ /g, '_'))}`,
        relatedEntities: []
      });
    }

    this.addEdge({ sourceId: 'entity_mathematics', targetId: 'entity_physics', relation: 'provides_formal_equations_for', weight: 0.97 });
    this.addEdge({ sourceId: 'entity_mathematics', targetId: 'entity_computer_science', relation: 'underpins_complexity_and_cryptography_in', weight: 0.96 });
    this.addEdge({ sourceId: 'entity_physics', targetId: 'entity_chemistry', relation: 'explains_atomic_orbitals_and_bonds_in', weight: 0.95 });
    this.addEdge({ sourceId: 'entity_computer_science', targetId: 'entity_artificial_intelligence', relation: 'hosts_neural_architectures_in', weight: 0.98 });
    this.addEdge({ sourceId: 'entity_linguistics', targetId: 'entity_artificial_intelligence', relation: 'informs_syntax_and_tokenization_in', weight: 0.89 });
    this.addEdge({ sourceId: 'entity_psychology', targetId: 'entity_linguistics', relation: 'studies_language_acquisition_with', weight: 0.86 });
    this.addEdge({ sourceId: 'entity_engineering', targetId: 'entity_technology', relation: 'implements_hardware_and_grids_for', weight: 0.94 });
  }
}

export const globalKnowledgeGraph = new KnowledgeGraph();

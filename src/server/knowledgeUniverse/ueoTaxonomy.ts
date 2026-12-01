/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * System A: HI Universal Engineering & Intelligence Ontology (HI-UEO)
 * Independent Root Taxonomy (Territories A..Z + Multi-Level Recursive Subtrees)
 *
 * Initial Inventory Target: 900,000+ distinct entries & entities (supports open-ended recursive expansion).
 * Zero sharing with HI-UKA taxonomy files or record identifiers.
 */

import type { TaxonomyNode } from './universalTypes';

export interface SeedTaxonomySpec {
  nodeId: string;
  territoryCode: string;
  name: string;
  parentId: string | null;
  description: string;
  expansionAxes: string[];
  children?: SeedTaxonomySpec[];
}

const DEFAULT_ENG_AXES = [
  'Structures & Formal Objects',
  'Governing Principles & Proofs',
  'Algorithms & Computational Methods',
  'Engineering Implementations',
  'Failure Modes & Limitations',
  'Open Research Problems'
];

export const UEO_SEED_TAXONOMY: SeedTaxonomySpec[] = [
  {
    nodeId: 'ueo_A_mathematical_structures',
    territoryCode: 'A',
    name: 'Mathematical Structures',
    parentId: null,
    description: 'Algebraic, topological, geometric, differential, and relational objects forming formal structural foundations.',
    expansionAxes: DEFAULT_ENG_AXES,
    children: [
      {
        nodeId: 'ueo_A_linear_multilinear',
        territoryCode: 'A.1',
        name: 'Linear & Multilinear Objects',
        parentId: 'ueo_A_mathematical_structures',
        description: 'Scalars, vectors, matrices, tensors, multivectors, quaternions, and octonions.',
        expansionAxes: ['Matrices', 'Tensors', 'Vectors', 'Scalars', 'Multivectors', 'Quaternions', 'Octonions']
      },
      {
        nodeId: 'ueo_A_algebraic_structures',
        territoryCode: 'A.2',
        name: 'Abstract Algebraic Structures',
        parentId: 'ueo_A_mathematical_structures',
        description: 'Groups, rings, fields, modules, algebras, lattices, and category-theoretic structures.',
        expansionAxes: ['Groups', 'Rings', 'Fields', 'Modules', 'Algebras', 'Lattices', 'Categories']
      },
      {
        nodeId: 'ueo_A_manifolds_spaces',
        territoryCode: 'A.3',
        name: 'Manifolds, Topological & Metric Spaces',
        parentId: 'ueo_A_mathematical_structures',
        description: 'Topological spaces, metric spaces, smooth/Riemannian manifolds, differential & geometric structures.',
        expansionAxes: ['Manifolds', 'Topological Spaces', 'Metric Spaces', 'Differential Structures', 'Geometric Structures']
      },
      {
        nodeId: 'ueo_A_relational_graphs',
        territoryCode: 'A.4',
        name: 'Graphs, Hypergraphs & Combinatorial Structures',
        parentId: 'ueo_A_mathematical_structures',
        description: 'Directed/undirected graphs, weighted multigraphs, hypergraphs, simplicial complexes.',
        expansionAxes: ['Graphs', 'Hypergraphs', 'Simplicial Complexes', 'Spectral Graph Properties']
      }
    ]
  },
  {
    nodeId: 'ueo_B_spatial_structural_systems',
    territoryCode: 'B',
    name: 'Spatial and Structural Systems',
    parentId: null,
    description: 'Discretizations, coordinate frames, meshes, partitions, and geometric decompositions.',
    expansionAxes: ['Grids', 'Meshes', 'Voronoi & Delaunay', 'Spatial Partitions', 'Graph Embeddings'],
    children: [
      {
        nodeId: 'ueo_B_grids_meshes',
        territoryCode: 'B.1',
        name: 'Grids, Coordinate Systems & Meshes',
        parentId: 'ueo_B_spatial_structural_systems',
        description: 'Cartesian, polar, spherical, adaptive, hierarchical grids, structured/unstructured meshes, and lattices.',
        expansionAxes: ['Cartesian Grids', 'Polar Grids', 'Spherical Grids', 'Adaptive Grids', 'Hierarchical Grids', 'Meshes']
      },
      {
        nodeId: 'ueo_B_geometric_partitions',
        territoryCode: 'B.2',
        name: 'Spatial Partitions & Geometric Decompositions',
        parentId: 'ueo_B_spatial_structural_systems',
        description: 'Voronoi tessellations, Delaunay triangulations, KD-trees, octrees, BVH, graph embeddings.',
        expansionAxes: ['Voronoi Structures', 'Delaunay Structures', 'Spatial Partitions', 'Trees & Networks', 'Graph Embeddings']
      }
    ]
  },
  {
    nodeId: 'ueo_C_computational_structures',
    territoryCode: 'C',
    name: 'Computational Structures',
    parentId: null,
    description: 'Data representations, execution/dependency graphs, distributed structures, memory & VM architectures.',
    expansionAxes: ['Sequential Structures', 'Hierarchical & Indexed Structures', 'Execution & Dependency Graphs', 'Memory & ISA'],
    children: [
      {
        nodeId: 'ueo_C_core_data_structures',
        territoryCode: 'C.1',
        name: 'Core Memory & Indexed Data Structures',
        parentId: 'ueo_C_computational_structures',
        description: 'Arrays, multidimensional arrays, linked lists, stacks, queues, heaps, hash tables, trees, graphs.',
        expansionAxes: ['Arrays & Tensors in RAM', 'Stacks/Queues/Heaps', 'Hash Tables', 'Balanced & Prefix Trees']
      },
      {
        nodeId: 'ueo_C_execution_vm_arch',
        territoryCode: 'C.2',
        name: 'Computational Graphs, Memory & Execution Architectures',
        parentId: 'ueo_C_computational_structures',
        description: 'Computational graphs, execution DAGs, dependency graphs, distributed CRDTs, memory hierarchies, ISAs, virtual machines.',
        expansionAxes: ['Computational & Dependency Graphs', 'Distributed Data Structures', 'Memory Architectures', 'Instruction Sets & VMs']
      }
    ]
  },
  {
    nodeId: 'ueo_D_math_operations_transforms',
    territoryCode: 'D',
    name: 'Mathematical Operations and Transformations',
    parentId: null,
    description: 'Decompositions, spectral transforms, differential/integral operators, coordinate transforms & numerical methods.',
    expansionAxes: DEFAULT_ENG_AXES,
    children: [
      {
        nodeId: 'ueo_D_decompositions',
        territoryCode: 'D.1',
        name: 'Matrix & Tensor Decompositions',
        parentId: 'ueo_D_math_operations_transforms',
        description: 'SVD, QR, LU, Cholesky, Eigendecomposition, CP/Tucker/Tensor-Train decompositions.',
        expansionAxes: ['Singular Value Decomposition', 'QR & Cholesky', 'Eigendecomposition', 'Tucker & CP Tensor Decompositions'],
        children: [
          {
            nodeId: 'ueo_D_svd_branch',
            territoryCode: 'D.1.1',
            name: 'Singular Value Decomposition (SVD)',
            parentId: 'ueo_D_decompositions',
            description: 'Factorization A = U * Sigma * V^T into orthogonal subspaces and singular values.',
            expansionAxes: ['Algorithms', 'Numerical Stability', 'Applications', 'Research Problems']
          }
        ]
      },
      {
        nodeId: 'ueo_D_spectral_operators',
        territoryCode: 'D.2',
        name: 'Spectral Transforms & Differential/Integral Operators',
        parentId: 'ueo_D_math_operations_transforms',
        description: 'Fourier transforms (FFT/DFT), Wavelet transforms, Laplace transforms, PDE differential/integral operators.',
        expansionAxes: ['Fourier Transforms', 'Wavelet Transforms', 'Laplace Transforms', 'Differential & Integral Operators']
      }
    ]
  },
  { nodeId: 'ueo_E_computer_science_engineering', territoryCode: 'E', name: 'Computer Science & Computing Engineering', parentId: null, description: 'Algorithms, compilers, OS, distributed consensus, databases, formal verification, computer architecture.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_F_electrical_electronics', territoryCode: 'F', name: 'Electrical & Electronics Engineering', parentId: null, description: 'Circuits, power electronics, VLSI semiconductor devices, electromagnetics, RF & signal processing hardware.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_G_mechanical_engineering', territoryCode: 'G', name: 'Mechanical Engineering', parentId: null, description: 'Kinematics, solid mechanics, thermodynamics, fluid dynamics, heat transfer, tribology, machine design.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_H_civil_structural', territoryCode: 'H', name: 'Civil & Structural Engineering', parentId: null, description: 'Structural analysis, finite-element trusses/frames, geotechnics, hydraulics, bridge & seismic resilience.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_I_aerospace_engineering', territoryCode: 'I', name: 'Aerospace Engineering', parentId: null, description: 'Aerodynamics, compressible flow, orbital astrodynamics, propulsion, flight stability & avionics.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_J_chemical_engineering', territoryCode: 'J', name: 'Chemical Engineering', parentId: null, description: 'Reaction kinetics, transport phenomena, separation processes, catalysis, process control & reactor design.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_K_materials_science', territoryCode: 'K', name: 'Materials Science & Engineering', parentId: null, description: 'Crystallography, phase diagrams, composites, superconductors, polymers, failure fatigue & nanomaterials.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_L_robotics_automation', territoryCode: 'L', name: 'Robotics & Automation', parentId: null, description: 'Forward/inverse kinematics, SLAM, motion planning, compliant actuators, industrial & autonomous robotics.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_M_control_cybernetics', territoryCode: 'M', name: 'Control Engineering & Cybernetics', parentId: null, description: 'Feedback loops, PID/LQR/MPC, Lyapunov stability, Kalman state estimation, adaptive & nonlinear control.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_N_information_communication', territoryCode: 'N', name: 'Information & Communication Engineering', parentId: null, description: 'Shannon information theory, error-correcting codes, modulation, networking protocols, optical & wireless systems.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_O_neural_computational_arch', territoryCode: 'O', name: 'Neural & Computational Architectures', parentId: null, description: 'Transformers, attention kernels, state-space models, sparse MoE routing, KV caching, quantization, neuromorphic hardware.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_P_ai_engineering', territoryCode: 'P', name: 'Artificial Intelligence Engineering', parentId: null, description: 'Training pipelines, optimization (AdamW/SGD), contrastive representation learning, neuro-symbolic verification, alignment.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_Q_quantum_engineering', territoryCode: 'Q', name: 'Quantum Computing & Quantum Engineering', parentId: null, description: 'Qubit Hamiltonians, quantum gates, QFT, Shor/Grover algorithms, surface-code QEC, cryogenic microwave control.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_R_scientific_computing', territoryCode: 'R', name: 'Scientific Computing & Simulation', parentId: null, description: 'FEM/FVM/CFD solvers, ODE/PDE integrators, Monte Carlo methods, molecular dynamics, uncertainty quantification.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_S_systems_engineering', territoryCode: 'S', name: 'Systems Engineering', parentId: null, description: 'Requirements decomposition, fault-tree/FMEA reliability, formal specification, MBSE, lifecycle verification.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_T_energy_power_engineering', territoryCode: 'T', name: 'Energy & Power Engineering', parentId: null, description: 'AC/DC grids, synchronous generators, nuclear thermal loops, photovoltaics, grid-scale storage & microgrids.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_U_biomedical_engineering', territoryCode: 'U', name: 'Biomedical Engineering', parentId: null, description: 'Medical imaging reconstruction, biomechanics, physiological control modeling, biosensors, microfluidic diagnostics.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_V_manufacturing_industrial', territoryCode: 'V', name: 'Manufacturing & Industrial Engineering', parentId: null, description: 'CNC/additive fabrication, statistical process control, supply chain scheduling, digital twins, cleanroom metrology.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_W_optimization_operations', territoryCode: 'W', name: 'Optimization & Operations Research', parentId: null, description: 'Linear/convex/integer programming, interior-point & simplex methods, duality, queueing & stochastic optimization.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_X_complex_systems', territoryCode: 'X', name: 'Complex Systems & Nonlinear Dynamics', parentId: null, description: 'Dynamical bifurcations, chaos attractors, self-organizing criticality, multi-agent systems & network resilience.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_Y_emerging_theoretical_eng', territoryCode: 'Y', name: 'Emerging & Theoretical Engineering', parentId: null, description: 'DNA/molecular computing, metamaterials, programmable matter, topological photonics & bio-hybrid transducers.', expansionAxes: DEFAULT_ENG_AXES },
  { nodeId: 'ueo_Z_discovered_eng_territories', territoryCode: 'Z', name: 'Discovered Engineering & Computational Territories', parentId: null, description: 'Open frontier root holding newly discovered engineering subdisciplines generated via verified recursive expansion.', expansionAxes: DEFAULT_ENG_AXES }
];

export function flattenUEOTaxonomy(): Map<string, TaxonomyNode> {
  const map = new Map<string, TaxonomyNode>();
  const now = new Date().toISOString();

  const walk = (spec: SeedTaxonomySpec, depth: number) => {
    const childIds = (spec.children || []).map((c) => c.nodeId);
    map.set(spec.nodeId, {
      nodeId: spec.nodeId,
      repositoryId: 'HI-UEO',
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

  for (const root of UEO_SEED_TAXONOMY) {
    walk(root, 0);
  }
  return map;
}

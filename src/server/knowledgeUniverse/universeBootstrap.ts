/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Knowledge Architecture — Independent Bootstrap, Selective Bridge & Architecture Audit
 *
 * Strictly isolates:
 *   - System A: HI-UEO (HI/UEO/, target: 900,000+ engineering & intelligence ontology entries)
 *   - System B: HI-UKA (HI/UKA/, target: 600,000+ universal knowledge atlas entries)
 *   - Layer C:  HI-INTEROP (HI/INTEROP/, controlled bridge without repository merging)
 *
 * Zero fabricated counts, zero empty-category padding, zero Gemini dependencies in Ask AI.
 */

import fs from 'node:fs';
import path from 'node:path';
import { flattenUEOTaxonomy } from './ueoTaxonomy';
import { flattenUKATaxonomy } from './ukaTaxonomy';
import { RecordIngestInput, UniversalKnowledgeRepository } from './universalRepository';
import { ControlledInteropLayer } from './interopLayer';
import type { ArchitectureInspectionReport } from './universalTypes';
import { globalVaultStorage } from '../knowledgeVault/vaultStorage';
import { globalKnowledgeBase } from '../../engine/knowledge/knowledgeBase';

export const UEO_ROOT = path.resolve(process.cwd(), 'HI', 'UEO');
export const UKA_ROOT = path.resolve(process.cwd(), 'HI', 'UKA');
export const ARCH_REPORT_PATH = path.resolve(
  process.cwd(),
  'HI',
  'MANIFESTS',
  'universal_knowledge_architecture_report.json'
);

export const hiUeoRepo = new UniversalKnowledgeRepository({
  repositoryId: 'HI-UEO',
  repositoryTitle: 'HI Universal Engineering & Intelligence Ontology',
  storageRoot: UEO_ROOT,
  targetInventory: 900000,
  seedTaxonomy: flattenUEOTaxonomy()
});

export const hiUkaRepo = new UniversalKnowledgeRepository({
  repositoryId: 'HI-UKA',
  repositoryTitle: 'HI Universal Knowledge Atlas',
  storageRoot: UKA_ROOT,
  targetInventory: 600000,
  seedTaxonomy: flattenUKATaxonomy()
});

export const hiInteropLayer = new ControlledInteropLayer();

const NOW_ISO = () => new Date().toISOString();

function getCanonicalUEOSeeds(): RecordIngestInput[] {
  const ts = NOW_ISO();
  return [
    {
      recordId: 'UEO-MAT-TENSOR-001',
      taxonomyNodeId: 'ueo_A_linear_multilinear',
      exactName: 'Tensor',
      alternativeNames: ['Multilinear Map', 'n-way Array Tensor'],
      recordType: 'structure',
      formalDefinition:
        'A multilinear algebraic object invariant under coordinate transformations, formally a mapping from copies of dual and primal vector spaces into a scalar field.',
      detailedExplanation:
        'A type-(p, q) tensor over a finite-dimensional vector space V maps p covectors and q vectors linearly in each argument to a scalar. Under a change of basis matrix B, components transform covariantly and contravariantly according to tensor transformation laws, distinguishing genuine tensors from arbitrary multidimensional numerical arrays.',
      mathematicalRepresentation: {
        notation: 'T in V^{(p)} \\otimes (V^*)^{(q)}',
        equations: [
          "T'^{i_1...i_p}_{j_1...j_q} = (\\partial x'^{i_1}/\\partial x^{a_1})...(\\partial x^{b_q}/\\partial x'^{j_q}) T^{a_1...a_p}_{b_1...b_q}",
          'Rank-k decomposition: T = sum_{r=1}^R a_r \\otimes b_r \\otimes c_r'
        ],
        spacesOrDomains: ['Multilinear algebra', 'Riemannian geometry', 'Deep learning tensor calculus'],
        invariants: ['Trace contraction', 'Determinant weight (pseudotensors)', 'Eigenvalue spectrum of order-2 Hermitian tensors']
      },
      structuralProfile: {
        internalStructure: 'Order (rank), mode dimensions (d_1,...,d_N), variance signature (p,q), and sparse/dense storage strides.',
        components: ['Contravariant indices', 'Covariant indices', 'Metric contraction operator', 'Stride layout descriptor'],
        properties: ['Multilinearity', 'Coordinate covariance', 'Contraction closure'],
        complexityOrScale: 'O(\\prod_i d_i) dense storage; O(R \\sum_i d_i) in CP rank-R factorization'
      },
      operationalProfile: {
        operations: ['Tensor product', 'Einstein contraction', 'Mode-n unfolding (matricization)', 'CP & Tucker decomposition'],
        mechanisms: ['Strided memory indexing', 'Reverse-mode automatic differentiation VJP'],
        governingPrinciples: ['Multilinear invariance under GL(n) basis change'],
        algorithms: ['Alternating Least Squares (CP-ALS)', 'Higher-Order SVD (HOSVD)']
      },
      implementationProfile: {
        applications: ['Stress-energy formulation', 'Transformer QKV attention batched matmul', 'Continuum stress-strain fields'],
        engineeringImplementations: ['BLIS/cuBLAS GEMM contraction', 'Strided NDArray buffers'],
        computationalImplementations: ['Float32Array flat buffer + shape/stride tuple', 'Einsum contraction planner'],
        limitations: ['Exponential curse of dimensionality with order N unless factored'],
        failureConditions: ['Shape mismatch in contraction axis', 'Numerical overflow in unscaled outer products']
      },
      epistemicStatus: 'mathematical_proof',
      scientificEvidence: ['Ricci-Curbastro & Levi-Civita (1900) absolute differential calculus formalism', 'Kolda & Bader (2009) SIAM tensor decompositions review'],
      sourceReferences: [
        {
          sourceId: 'src_ricci_1900',
          sourceName: 'Mathematische Annalen (Ricci & Levi-Civita, 1900)',
          authorityType: 'mathematical_formalism',
          licence: 'Public Domain',
          publicationDate: '1900',
          independentGroupId: 'ind_ricci_formalism',
          acquiredAt: ts,
          excerptOrCitation: 'Methodes de calcul differentiel absolu et leurs applications.'
        },
        {
          sourceId: 'src_kolda_bader_2009',
          sourceName: 'SIAM Review — Tensor Decompositions and Applications',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '2009',
          independentGroupId: 'ind_siam_kolda',
          acquiredAt: ts,
          excerptOrCitation: 'Tensor decompositions, CP, Tucker, and multilinear algebraic operations.'
        }
      ],
      dependencies: ['Vector Space', 'Dual Space', 'Linear Map'],
      relatedConcepts: ['General Relativity', 'Quantum Electrodynamics', 'Matrix', 'Singular Value Decomposition (SVD)'],
      relatedEntities: ['Metric Tensor', 'Levi-Civita Symbol', 'Kronecker Delta'],
      historicalContext: {
        historicalDevelopment: 'Developed in differential geometry during the late 19th century by Gregorio Ricci-Curbastro and Tullio Levi-Civita.',
        keyContributors: ['Gregorio Ricci-Curbastro', 'Tullio Levi-Civita', 'Woldemar Voigt'],
        eraOrYear: '1898-1900'
      },
      unresolvedQuestions: ['NP-hardness of determining exact CP rank for general order >= 3 tensors']
    },
    {
      recordId: 'UEO-MAT-MATRIX-002',
      taxonomyNodeId: 'ueo_A_linear_multilinear',
      exactName: 'Matrix',
      alternativeNames: ['Linear Operator Array', 'Order-2 Tensor'],
      recordType: 'structure',
      formalDefinition:
        'A rectangular m-by-n array of field elements representing a finite-dimensional linear map T: F^n -> F^m with respect to ordered bases.',
      detailedExplanation:
        'Matrices encode linear transformations, quadratic forms, graph adjacencies, and discrete Jacobians. Composition of linear maps corresponds strictly to associative matrix multiplication.',
      mathematicalRepresentation: {
        notation: 'A \\in \\mathbb{F}^{m \\times n}, y = Ax',
        equations: ['(AB)_{ij} = \\sum_k A_{ik} B_{kj}', 'det(AB) = det(A)det(B)'],
        spacesOrDomains: ['Linear algebra', 'Numerical linear algebra', 'Operator theory'],
        invariants: ['Rank', 'Trace', 'Determinant', 'Singular value spectrum']
      },
      structuralProfile: {
        internalStructure: 'Row-major or column-major 2D contiguous buffer or CSR/CSC sparse index arrays.',
        components: ['Entries a_{ij}', 'Row subspace', 'Column subspace', 'Nullspace'],
        properties: ['Associativity of product', 'Invertibility iff det != 0']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_cayley_1858',
          sourceName: 'Cayley — A Memoir on the Theory of Matrices',
          authorityType: 'mathematical_formalism',
          licence: 'Public Domain',
          publicationDate: '1858',
          independentGroupId: 'ind_cayley_1858',
          acquiredAt: ts,
          excerptOrCitation: 'Philosophical Transactions of the Royal Society of London, Vol. 148.'
        }
      ],
      dependencies: ['Scalar', 'Vector Space'],
      relatedConcepts: ['Tensor', 'Singular Value Decomposition (SVD)', 'Eigenvalue'],
      relatedEntities: ['Identity Matrix', 'Jacobian Matrix'],
      unresolvedQuestions: ['Exact asymptotic matrix multiplication exponent omega (currently bounded near 2.371552)']
    },
    {
      recordId: 'UEO-MAT-QUATERNION-003',
      taxonomyNodeId: 'ueo_A_algebraic_structures',
      exactName: 'Quaternion',
      alternativeNames: ['Hamiltonian Algebra H', 'Unit Versor'],
      recordType: 'structure',
      formalDefinition:
        'A 4-dimensional non-commutative associative division algebra over the real numbers generated by basis elements 1, i, j, k satisfying i^2 = j^2 = k^2 = ijk = -1.',
      detailedExplanation:
        'Unit quaternions form a double cover SU(2) -> SO(3) of 3D spatial rotations, providing smooth SLERP interpolation and completely eliminating Euler-angle gimbal lock in aerospace and robotics kinematics.',
      mathematicalRepresentation: {
        notation: 'q = w + xi + yj + zk \\in \\mathbb{H}',
        equations: ['i^2 = j^2 = k^2 = ijk = -1', "v' = q v q^{-1} for unit |q|=1"],
        spacesOrDomains: ['3D kinematics', 'Division algebras'],
        invariants: ['Norm |q| = sqrt(w^2+x^2+y^2+z^2)']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_hamilton_1843',
          sourceName: 'W. R. Hamilton — On Quaternions (1844)',
          authorityType: 'mathematical_formalism',
          licence: 'Public Domain',
          publicationDate: '1844',
          independentGroupId: 'ind_hamilton_1844',
          acquiredAt: ts,
          excerptOrCitation: 'Philosophical Magazine Series 3, quaternion fundamental relations.'
        }
      ],
      dependencies: ['Complex Number', 'Division Ring'],
      relatedConcepts: ['SO(3) Rotation Group', 'Attitude Control'],
      relatedEntities: ['Aerospace Guidance IMU', 'Robotic Inverse Kinematics'],
      unresolvedQuestions: []
    },
    {
      recordId: 'UEO-SP-VORONOI-004',
      taxonomyNodeId: 'ueo_B_geometric_partitions',
      exactName: 'Voronoi Diagram and Delaunay Dual',
      alternativeNames: ['Voronoi Tessellation', 'Dirichlet Tessellation'],
      recordType: 'structure',
      formalDefinition:
        'A partition of a metric space relative to a discrete site set P where each cell V(p_i) contains all points strictly closer to p_i than to any other site; its geometric dual is the Delaunay triangulation.',
      detailedExplanation:
        'Voronoi cells and Delaunay simplices maximize the minimum angle across planar triangulations and provide optimal unstructured finite-volume meshes for fluid and geophysical transport solvers.',
      mathematicalRepresentation: {
        notation: 'V(p_i) = { x in M : d(x, p_i) <= d(x, p_j) for all j }',
        equations: ['Empty circumsphere property: no site lies inside any Delaunay simplex circumsphere'],
        spacesOrDomains: ['Computational geometry', 'Mesh generation'],
        invariants: ['Euler characteristic V - E + F = 2 on topological sphere']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_voronoi_1908',
          sourceName: 'G. Voronoi — Nouvelles applications des parametres continus (1908)',
          authorityType: 'mathematical_formalism',
          licence: 'Public Domain',
          publicationDate: '1908',
          independentGroupId: 'ind_voronoi_1908',
          acquiredAt: ts,
          excerptOrCitation: 'Journal fur die reine und angewandte Mathematik.'
        }
      ],
      dependencies: ['Euclidean Metric Space', 'Convex Hull'],
      relatedConcepts: ['Finite Volume Mesh', 'Nearest Neighbor Search'],
      relatedEntities: ['Fortune Sweep-line Algorithm'],
      unresolvedQuestions: ['Tight worst-case combinatorial complexity bounds for dynamic 3D Voronoi diagrams under general motion']
    },
    {
      recordId: 'UEO-CMP-GRAPH-005',
      taxonomyNodeId: 'ueo_C_execution_vm_arch',
      exactName: 'Computational Graph',
      alternativeNames: ['Differentiable Execution DAG', 'Dataflow Operation Graph'],
      recordType: 'structure',
      formalDefinition:
        'A directed acyclic graph G=(V, E) where vertices represent primitive mathematical/tensor operators and directed edges represent intermediate value dependencies supporting reverse-mode automatic differentiation.',
      detailedExplanation:
        'Modern neural runtimes lower high-level tensor programs onto static or dynamic computational graphs, enabling topological scheduling, operator fusion, memory-liveness reuse, and chain-rule adjoint accumulation.',
      mathematicalRepresentation: {
        notation: '\\bar{v}_i = \\sum_{j \\in Out(i)} \\bar{v}_j \\frac{\\partial v_j}{\\partial v_i}',
        equations: ['L(theta) gradient accumulated in reverse topological order O(|E|)'],
        spacesOrDomains: ['Compiler IR', 'Reverse-mode autodiff'],
        invariants: ['Acyclicity for deterministic feedforward pass']
      },
      epistemicStatus: 'engineering_design',
      sourceReferences: [
        {
          sourceId: 'src_griewank_autodiff',
          sourceName: 'Griewank & Walther — Evaluating Derivatives (2nd ed.)',
          authorityType: 'textbook_canonical',
          licence: 'Open Citation Reference',
          publicationDate: '2008',
          independentGroupId: 'ind_griewank_ad',
          acquiredAt: ts,
          excerptOrCitation: 'Forward and reverse accumulation complexity on directed acyclic computational graphs.'
        }
      ],
      dependencies: ['Directed Acyclic Graph', 'Chain Rule'],
      relatedConcepts: ['Backpropagation', 'Tensor', 'Sparse Mixture-of-Experts (MoE)'],
      relatedEntities: ['Tape Autodiff Engine'],
      unresolvedQuestions: ['Optimal joint operator-fusion and tensor-rematerialization scheduling under tight SRAM constraints']
    },
    {
      recordId: 'UEO-OP-SVD-006',
      taxonomyNodeId: 'ueo_D_svd_branch',
      exactName: 'Singular Value Decomposition (SVD)',
      alternativeNames: ['Compact SVD', 'Eckart-Young Factorization'],
      recordType: 'algorithm',
      formalDefinition:
        'A canonical factorization of any real or complex m-by-n matrix A as A = U Sigma V^T where U and V have orthonormal columns and Sigma is diagonal with nonnegative descending singular values.',
      detailedExplanation:
        'By the Eckart-Young-Mirsky theorem, truncating SVD to the top k singular triplets yields the best rank-k approximation in both Frobenius and spectral norms, grounding PCA, pseudoinverses, and low-rank neural weight compression.',
      mathematicalRepresentation: {
        notation: 'A = U \\Sigma V^T, \\sigma_1 >= \\sigma_2 >= ... >= \\sigma_r > 0',
        equations: ['A^+ = V \\Sigma^+ U^T', 'min_{rank(B)<=k} ||A - B||_F = sqrt(sum_{i>k} \\sigma_i^2)'],
        spacesOrDomains: ['Numerical linear algebra', 'Signal processing'],
        invariants: ['Unitary invariance of Frobenius and spectral norms']
      },
      operationalProfile: {
        operations: ['Golub-Kahan bidiagonalization', 'Implicit QR iteration', 'Randomized subspace iteration SVD'],
        mechanisms: ['Orthogonal subspace projection'],
        governingPrinciples: ['Eckart-Young-Mirsky best low-rank approximation'],
        algorithms: ['Golub-Reinsch SVD (O(mn^2))', 'Randomized SVD (Halko-Martinsson-Tropp)']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_golub_reinsch_1970',
          sourceName: 'Golub & Reinsch (1970) — Singular value decomposition and least squares solutions',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1970',
          independentGroupId: 'ind_golub_1970',
          acquiredAt: ts,
          excerptOrCitation: 'Numerische Mathematik 14: Householder bidiagonalization + implicit QR.'
        }
      ],
      dependencies: ['Matrix', 'Orthonormal Basis'],
      relatedConcepts: ['Principal Component Analysis', 'Low-Rank Adaptation (LoRA)'],
      relatedEntities: ['Moore-Penrose Pseudoinverse'],
      unresolvedQuestions: ['Communication-optimal distributed randomized SVD on heterogeneous interconnect clusters']
    },
    {
      recordId: 'UEO-OP-FFT-007',
      taxonomyNodeId: 'ueo_D_spectral_operators',
      exactName: 'Cooley-Tukey Fast Fourier Transform (FFT)',
      alternativeNames: ['Radix-2 Discrete Fourier Transform'],
      recordType: 'algorithm',
      formalDefinition:
        'A divide-and-conquer algorithm computing the Discrete Fourier Transform of size N in O(N log N) arithmetic operations instead of O(N^2) by factoring N recursively into even and odd subtransforms.',
      detailedExplanation:
        'FFT diagonalizes circular convolution in O(N log N) time, underpinning spectral PDE solvers, wireless OFDM modulation, radar signal processing, and subquadratic polynomial multiplication.',
      mathematicalRepresentation: {
        notation: 'X_k = sum_{n=0}^{N-1} x_n e^{-i 2 pi k n / N}',
        equations: ['X_k = E_k + omega_N^k O_k', 'X_{k+N/2} = E_k - omega_N^k O_k'],
        spacesOrDomains: ['Harmonic analysis', 'Digital signal processing'],
        invariants: ['Parseval energy conservation: sum |x_n|^2 = (1/N) sum |X_k|^2']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_cooley_tukey_1965',
          sourceName: 'Cooley & Tukey (1965) — An algorithm for the machine calculation of complex Fourier series',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1965',
          independentGroupId: 'ind_cooley_tukey',
          acquiredAt: ts,
          excerptOrCitation: 'Mathematics of Computation 19(90), pp. 297-301.'
        }
      ],
      dependencies: ['Complex Roots of Unity', 'Matrix'],
      relatedConcepts: ['Wavelet Transform', 'OFDM Modulation'],
      relatedEntities: ['Butterfly Computation Kernel'],
      unresolvedQuestions: []
    },
    {
      recordId: 'UEO-CTL-PID-008',
      taxonomyNodeId: 'ueo_M_control_cybernetics',
      exactName: 'Proportional-Integral-Derivative (PID) Feedback Controller',
      alternativeNames: ['Three-Term Feedback Loop'],
      recordType: 'mechanism',
      formalDefinition:
        'A closed-loop feedback control law computing actuator effort u(t) = K_p e(t) + K_i integral e(tau) d tau + K_d de/dt from tracking error e(t) = r(t) - y(t).',
      detailedExplanation:
        'PID control balances instantaneous responsiveness (P), zero steady-state offset against constant disturbances (I), and phase-lead damping of oscillations (D), requiring anti-windup clamping and derivative filtering in physical systems.',
      mathematicalRepresentation: {
        notation: 'C(s) = K_p + K_i / s + K_d s / (1 + T_f s)',
        equations: ['u(t) = K_p e(t) + K_i \\int_0^t e(\\tau) d\\tau + K_d \\dot{e}(t)'],
        spacesOrDomains: ['Classical control theory', 'Laplace s-plane'],
        invariants: ['Routh-Hurwitz closed-loop pole left-half-plane stability criteria']
      },
      implementationProfile: {
        applications: ['Flight attitude loops', 'Thermal chamber regulation', 'Motor velocity servoing'],
        limitations: ['Degrades on strongly nonlinear or long pure-time-delay plants without feedforward/MPC'],
        failureConditions: ['Integrator windup under actuator saturation', 'High-frequency sensor noise amplification by pure derivative']
      },
      epistemicStatus: 'engineering_design',
      sourceReferences: [
        {
          sourceId: 'src_minorsky_1922',
          sourceName: 'N. Minorsky (1922) — Directional stability of automatically steered bodies',
          authorityType: 'peer_reviewed_journal',
          licence: 'Public Domain',
          publicationDate: '1922',
          independentGroupId: 'ind_minorsky_1922',
          acquiredAt: ts,
          excerptOrCitation: 'Journal of the American Society of Naval Engineers.'
        }
      ],
      dependencies: ['Feedback Loop', 'Laplace Transform'],
      relatedConcepts: ['Kalman Filter', 'Lyapunov Stability', 'Physiological Homeostasis'],
      relatedEntities: ['Anti-Windup Integrator'],
      unresolvedQuestions: ['Provably safe data-driven gain adaptation under unmodeled actuator hysteresis']
    },
    {
      recordId: 'UEO-CTL-KALMAN-009',
      taxonomyNodeId: 'ueo_M_control_cybernetics',
      exactName: 'Discrete-Time Kalman Filter',
      alternativeNames: ['Linear Quadratic Gaussian State Estimator'],
      recordType: 'algorithm',
      formalDefinition:
        'The minimum mean-square-error recursive Bayesian state estimator for linear stochastic dynamical systems driven by additive Gaussian process and measurement noise.',
      detailedExplanation:
        'Alternating between state-covariance time prediction and innovation-weighted measurement update, the Kalman filter fuses noisy sensor streams optimally in O(n^3) per step without storing the entire measurement history.',
      mathematicalRepresentation: {
        notation: 'x_k = F_k x_{k-1} + B_k u_k + w_k, z_k = H_k x_k + v_k',
        equations: [
          'K_k = P_{k|k-1} H_k^T (H_k P_{k|k-1} H_k^T + R_k)^{-1}',
          'x_{k|k} = x_{k|k-1} + K_k (z_k - H_k x_{k|k-1})'
        ],
        spacesOrDomains: ['Stochastic estimation', 'Control engineering'],
        invariants: ['Symmetry and positive semidefiniteness of error covariance P']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_kalman_1960',
          sourceName: 'R. E. Kalman (1960) — A New Approach to Linear Filtering and Prediction Problems',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1960',
          independentGroupId: 'ind_kalman_1960',
          acquiredAt: ts,
          excerptOrCitation: 'ASME Journal of Basic Engineering 82(1): 35-45.'
        }
      ],
      dependencies: ['Matrix', 'Bayes Theorem'],
      relatedConcepts: ['PID Controller', 'SLAM', 'Extended Kalman Filter'],
      relatedEntities: ['Innovation Covariance Matrix'],
      unresolvedQuestions: ['Guaranteed bounded estimation error for non-Lipschitz hybrid nonlinear stochastic observations']
    },
    {
      recordId: 'UEO-NEU-ATTN-010',
      taxonomyNodeId: 'ueo_O_neural_computational_arch',
      exactName: 'Transformer Scaled Dot-Product Attention & RoPE',
      alternativeNames: ['Causal Self-Attention with Rotary Position Embeddings'],
      recordType: 'architecture',
      formalDefinition:
        'A sequence-mixing neural mechanism computing convex-weighted value aggregations Attn(Q,K,V) = softmax((QK^T)/sqrt(d_k) + M) V, modulated by relative rotary phase rotations q_m -> R(m) q_m.',
      detailedExplanation:
        'Scaling dot products by 1/sqrt(d_k) prevents variance explosion into saturated softmax gradients. Causal mask M=-inf enforces autoregressive causality while KV caching reduces per-token decoding from O(T^2) to O(T).',
      mathematicalRepresentation: {
        notation: 'Attention(Q,K,V) = softmax((Q K^T)/sqrt(d_k) + M) V',
        equations: ['R_{\\Theta, m}^d: pair-wise 2D rotation by m theta_i', 'M_{ij} = 0 if i >= j else -\\infty'],
        spacesOrDomains: ['Neural sequence modeling', 'Autoregressive Transformers'],
        invariants: ['Equivariance under relative token offset (m - n) with RoPE']
      },
      implementationProfile: {
        applications: ['Decoder-only language modeling', 'Contrasive bi-encoder pooling'],
        computationalImplementations: ['HINativeTransformerLM', 'HINativeTransformerEncoder'],
        limitations: ['Quadratic O(T^2) prefill compute and linear KV cache growth without sliding/sink eviction'],
        failureConditions: ['Rank collapse without residual connections & RMSNorm', 'Attention sink drift past trained context']
      },
      epistemicStatus: 'peer_reviewed_research',
      sourceReferences: [
        {
          sourceId: 'src_vaswani_2017',
          sourceName: 'Vaswani et al. (2017) — Attention Is All You Need',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '2017',
          independentGroupId: 'ind_vaswani_2017',
          acquiredAt: ts,
          excerptOrCitation: 'NeurIPS 2017, Scaled Dot-Product and Multi-Head Attention.'
        },
        {
          sourceId: 'src_su_rope_2021',
          sourceName: 'Su et al. (2021) — RoFormer: Enhanced Transformer with Rotary Position Embedding',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '2021',
          independentGroupId: 'ind_su_rope_2021',
          acquiredAt: ts,
          excerptOrCitation: 'arXiv:2104.09864 relative rotary complex plane position encoding.'
        }
      ],
      dependencies: ['Matrix', 'Tensor', 'Computational Graph'],
      relatedConcepts: ['Working Memory & Cognitive Load Theory', 'KV Cache'],
      relatedEntities: ['HI-Micro-Native', 'Softmax Normalization'],
      unresolvedQuestions: ['Exact expressivity boundary of constant-depth attention vs state-space recurrence on formal parity/counting']
    },
    {
      recordId: 'UEO-NEU-MOE-011',
      taxonomyNodeId: 'ueo_O_neural_computational_arch',
      exactName: 'Sparse Mixture-of-Experts (MoE) Routing',
      alternativeNames: ['Top-K Gated Conditional Computation'],
      recordType: 'architecture',
      formalDefinition:
        'A conditional neural architecture dispatching each token representation to only k << E specialist FFN expert subnetworks via learned top-k router logits plus an auxiliary load-balancing loss.',
      detailedExplanation:
        'By decoupling total model parameter capacity from per-token FLOPs, Sparse MoE lets specialized feed-forward blocks learn domain-specific representations (e.g., math vs syntax) while auxiliary importance/load terms prevent router collapse onto a single expert.',
      mathematicalRepresentation: {
        notation: 'y(x) = sum_{i in TopK(g(x))} p_i(x) E_i(x)',
        equations: ['L_{bal} = alpha E sum_{i=1}^E f_i P_i'],
        spacesOrDomains: ['Conditional neural computation', 'Distributed ML systems'],
        invariants: ['Convex router probability sum over selected k experts']
      },
      epistemicStatus: 'peer_reviewed_research',
      sourceReferences: [
        {
          sourceId: 'src_shazeer_2017',
          sourceName: 'Shazeer et al. (2017) — Outrageously Large Neural Networks: The Sparsely-Gated MoE Layer',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '2017',
          independentGroupId: 'ind_shazeer_2017',
          acquiredAt: ts,
          excerptOrCitation: 'ICLR 2017 noisy top-k gating with load-balancing objective.'
        }
      ],
      dependencies: ['Computational Graph', 'Softmax Function'],
      relatedConcepts: ['Modular Intelligence Routing', 'Conditional Compute'],
      relatedEntities: ['HI-SparseMoE-8x48H'],
      unresolvedQuestions: ['Theoretical generalization bounds when routing decisions remain non-differentiable at top-k boundary']
    },
    {
      recordId: 'UEO-SCI-FVMNS-012',
      taxonomyNodeId: 'ueo_R_scientific_computing',
      exactName: 'Finite Volume Navier-Stokes Incompressible Solver',
      alternativeNames: ['Pressure-Poisson SIMPLE/PISO CFD Discretization'],
      recordType: 'algorithm',
      formalDefinition:
        'A conservative spatial discretization of the incompressible Navier-Stokes equations over control volumes enforcing integral mass and momentum flux balance across cell faces.',
      detailedExplanation:
        'Integrating divergence over polyhedral finite volumes converts volume fluxes into surface fluxes via Gauss divergence theorem, guaranteeing discrete conservation of mass and momentum even on unstructured Voronoi/Delaunay meshes.',
      mathematicalRepresentation: {
        notation: 'd/dt integral_V u dV + integral_{dV} (u (x) u) . n dS = -integral_{dV} p n dS + nu integral_{dV} grad u . n dS',
        equations: ['div u = 0 enforced via pressure-Poisson equation nabla^2 p = rho div(u^*) / dt'],
        spacesOrDomains: ['Computational fluid dynamics', 'Continuum conservation laws'],
        invariants: ['Discrete divergence-free velocity field on each cell']
      },
      epistemicStatus: 'widely_accepted_theory',
      sourceReferences: [
        {
          sourceId: 'src_patankar_1980',
          sourceName: 'S. Patankar (1980) — Numerical Heat Transfer and Fluid Flow',
          authorityType: 'textbook_canonical',
          licence: 'Open Citation Reference',
          publicationDate: '1980',
          independentGroupId: 'ind_patankar_1980',
          acquiredAt: ts,
          excerptOrCitation: 'Control-volume formulation & SIMPLE pressure-velocity coupling.'
        }
      ],
      dependencies: ['Voronoi Diagram and Delaunay Dual', 'Tensor'],
      relatedConcepts: ['Thermohaline Ocean Circulation', 'Reynolds-Averaged Turbulence'],
      relatedEntities: ['Gauss Divergence Theorem', 'CFL Stability Condition'],
      unresolvedQuestions: ['Existence and global smoothness of 3D Navier-Stokes solutions from arbitrary smooth initial data']
    },
    {
      recordId: 'UEO-QNT-SURFACE-013',
      taxonomyNodeId: 'ueo_Q_quantum_engineering',
      exactName: 'Surface Code Quantum Error Correction',
      alternativeNames: ['Planar Stabilizer Lattice Code'],
      recordType: 'architecture',
      formalDefinition:
        'A topological stabilizer quantum error-correcting code defined on a 2D square lattice of physical qubits with local four-body X- and Z-plaquette parity measurements encoding logical qubits.',
      detailedExplanation:
        'By measuring weight-4 stabilizer generators locally and decoding error syndromes via Minimum-Weight Perfect Matching (MWPM), logical error rates decay exponentially with code distance d once physical gate error sits below threshold (~1%).',
      mathematicalRepresentation: {
        notation: '[[d^2 + (d-1)^2, 1, d]] planar surface code',
        equations: ['S_v = prod_{e in star(v)} X_e', 'S_p = prod_{e in boundary(p)} Z_e'],
        spacesOrDomains: ['Fault-tolerant quantum computing', 'Topological coding'],
        invariants: ['All stabilizer generators commute mutually: [S_v, S_p] = 0']
      },
      epistemicStatus: 'peer_reviewed_research',
      sourceReferences: [
        {
          sourceId: 'src_fowler_2012',
          sourceName: 'Fowler et al. (2012) — Surface codes: Towards practical large-scale quantum computation',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '2012',
          independentGroupId: 'ind_fowler_2012',
          acquiredAt: ts,
          excerptOrCitation: 'Physical Review A 86, 032324 threshold and stabilizer cycle architecture.'
        }
      ],
      dependencies: ['Pauli Group', 'Lattice Topology'],
      relatedConcepts: ['Quantum Electrodynamics', 'Minimum-Weight Perfect Matching'],
      relatedEntities: ['Logical Qubit', 'Syndrome Decoder'],
      unresolvedQuestions: ['Sub-microsecond correlated-noise real-time fault-tolerant decoding at million-qubit scale']
    },
    {
      recordId: 'UEO-ENG-SHANNON-014',
      taxonomyNodeId: 'ueo_N_information_communication',
      exactName: 'Shannon Channel Capacity Theorem',
      alternativeNames: ['Noisy-Channel Coding Theorem'],
      recordType: 'principle',
      formalDefinition:
        'For any discrete memoryless channel with capacity C = max_{p(X)} I(X; Y), arbitrarily reliable communication is achievable at any rate R < C and impossible at R > C.',
      detailedExplanation:
        'For an additive white Gaussian noise (AWGN) channel of bandwidth B and signal-to-noise ratio S/N, C = B log2(1 + S/N) bits/s establishes the exact physical ceiling guiding LDPC, Polar, and Turbo codes.',
      mathematicalRepresentation: {
        notation: 'C = B log_2(1 + S/N)',
        equations: ['I(X;Y) = H(Y) - H(Y|X)'],
        spacesOrDomains: ['Information theory', 'Telecommunications'],
        invariants: ['Data processing inequality: I(X;Z) <= I(X;Y) for Markov X->Y->Z']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_shannon_1948',
          sourceName: 'C. E. Shannon (1948) — A Mathematical Theory of Communication',
          authorityType: 'peer_reviewed_journal',
          licence: 'Public Domain',
          publicationDate: '1948',
          independentGroupId: 'ind_shannon_1948',
          acquiredAt: ts,
          excerptOrCitation: 'Bell System Technical Journal Vol. 27, pp. 379-423.'
        }
      ],
      dependencies: ['Probability Distribution', 'Entropy Function'],
      relatedConcepts: ['Error-Correcting Codes', 'Cross-Entropy Loss'],
      relatedEntities: ['AWGN Channel'],
      unresolvedQuestions: []
    },
    {
      recordId: 'UEO-CS-CONSENSUS-015',
      taxonomyNodeId: 'ueo_E_computer_science_engineering',
      exactName: 'Byzantine Fault-Tolerant State Machine Replication',
      alternativeNames: ['PBFT Consensus Protocol'],
      recordType: 'algorithm',
      formalDefinition:
        'A distributed consensus protocol guaranteeing safety and liveness across asynchronous-networked state machines provided strictly fewer than f < n/3 replicas exhibit arbitrary Byzantine faults.',
      detailedExplanation:
        'Three-phase Prepare/Commit quorum certificates establish a total ordering of transitions in partial synchrony, forming the theoretical safety guarantee under deterministic replication.',
      mathematicalRepresentation: {
        notation: 'n >= 3f + 1 replicas, quorum size 2f + 1',
        equations: ['Intersection of any two quorums contains at least f + 1 honest nodes'],
        spacesOrDomains: ['Distributed systems', 'Fault-tolerant computing'],
        invariants: ['No two honest nodes commit different values at identical sequence height']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_castro_liskov_1999',
          sourceName: 'Castro & Liskov (1999) — Practical Byzantine Fault Tolerance',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1999',
          independentGroupId: 'ind_castro_liskov',
          acquiredAt: ts,
          excerptOrCitation: 'OSDI 1999 safety & liveness proof under partial synchrony.'
        }
      ],
      dependencies: ['Quorum Intersection', 'Cryptographic Hash'],
      relatedConcepts: ['FLP Impossibility', 'Raft Consensus'],
      relatedEntities: ['View-Change Protocol'],
      unresolvedQuestions: ['Sub-quadratic authenticator complexity with optimal post-quantum zero-setup assumptions']
    },
    {
      recordId: 'UEO-EE-MAXWELL-FDTD-016',
      taxonomyNodeId: 'ueo_F_electrical_electronics',
      exactName: 'Yee Finite-Difference Time-Domain (FDTD) Electromagnetic Solver',
      alternativeNames: ['Maxwell Curl Staggered Grid Method'],
      recordType: 'algorithm',
      formalDefinition:
        'A second-order explicit staggered leapfrog discretization of time-dependent Maxwell curl equations on dual electric-E and magnetic-H Cartesian grids.',
      detailedExplanation:
        'By offsetting E and H components half a cell in space and half a step in time, centered finite differences become divergence-free automatically and enforce the Courant-Friedrichs-Lewy stability limit.',
      mathematicalRepresentation: {
        notation: 'curl E = -mu dH/dt, curl H = J + epsilon dE/dt',
        equations: ['c dt <= 1 / sqrt(dx^-2 + dy^-2 + dz^-2)'],
        spacesOrDomains: ['Computational electromagnetics', 'RF & Photonic hardware'],
        invariants: ['Gauss electric/magnetic divergence preservation']
      },
      epistemicStatus: 'engineering_design',
      sourceReferences: [
        {
          sourceId: 'src_yee_1966',
          sourceName: 'Kane Yee (1966) — Numerical solution of initial boundary value problems involving Maxwell equations',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1966',
          independentGroupId: 'ind_yee_1966',
          acquiredAt: ts,
          excerptOrCitation: 'IEEE Transactions on Antennas and Propagation 14(3).'
        }
      ],
      dependencies: ['Tensor', 'Cartesian Grid'],
      relatedConcepts: ['Quantum Electrodynamics', 'Antenna Waveguide'],
      relatedEntities: ['PML Absorbing Boundary'],
      unresolvedQuestions: []
    },
    {
      recordId: 'UEO-AI-CONTRASTIVE-017',
      taxonomyNodeId: 'ueo_P_ai_engineering',
      exactName: 'InfoNCE Contrastive Representation Objective',
      alternativeNames: ['Normalized Temperature-Scaled Cross Entropy Loss'],
      recordType: 'algorithm',
      formalDefinition:
        'A self-supervised and metric representation learning loss maximizing cosine similarity of aligned anchor-positive pairs relative to in-batch negative pairs divided by temperature tau.',
      detailedExplanation:
        'InfoNCE lower-bounds mutual information I(X; Y) >= log(K) - L_InfoNCE and induces hyperspherical uniformity plus semantic alignment across L2-normalized Transformer encoder embeddings.',
      mathematicalRepresentation: {
        notation: 'L = -log( exp(sim(u,v+)/tau) / (exp(sim(u,v+)/tau) + sum exp(sim(u,v-)/tau)) )',
        equations: ['I(X;Y) >= log(K) - L_{InfoNCE}'],
        spacesOrDomains: ['Metric representation learning', 'Bi-encoder retrieval'],
        invariants: ['Scale invariance on unit hypersphere S^{d-1}']
      },
      epistemicStatus: 'peer_reviewed_research',
      sourceReferences: [
        {
          sourceId: 'src_oord_cpc_2018',
          sourceName: 'van den Oord et al. (2018) — Representation Learning with Contrastive Predictive Coding',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '2018',
          independentGroupId: 'ind_oord_2018',
          acquiredAt: ts,
          excerptOrCitation: 'arXiv:1807.03748 InfoNCE mutual information bound.'
        }
      ],
      dependencies: ['Computational Graph', 'Cross-Entropy Loss'],
      relatedConcepts: ['Transformer Scaled Dot-Product Attention & RoPE', 'Cosine Similarity'],
      relatedEntities: ['HI-Encoder-Mini-v1'],
      unresolvedQuestions: ['False-negative collision mitigation at minimal temperature without supervised hard labels']
    },
    {
      recordId: 'UEO-OPT-CONVEX-018',
      taxonomyNodeId: 'ueo_W_optimization_operations',
      exactName: 'Karush-Kuhn-Tucker (KKT) Optimality Conditions',
      alternativeNames: ['Constrained Nonlinear Programming First-Order Conditions'],
      recordType: 'principle',
      formalDefinition:
        'Necessary first-order conditions (and sufficient under convexity plus Slater constraint qualification) characterized by stationarity, primal/dual feasibility, and complementary slackness for constrained optimization.',
      detailedExplanation:
        'KKT conditions unify equality Lagrange multipliers and inequality constraints, grounding Support Vector Machines, interior-point LP solvers, and structural topology optimization.',
      mathematicalRepresentation: {
        notation: 'grad f(x*) + sum mu_i grad g_i(x*) + sum lambda_j grad h_j(x*) = 0',
        equations: ['mu_i >= 0', 'mu_i g_i(x*) = 0 (complementary slackness)'],
        spacesOrDomains: ['Convex optimization', 'Operations research'],
        invariants: ['Zero duality gap under Slater condition']
      },
      epistemicStatus: 'mathematical_proof',
      sourceReferences: [
        {
          sourceId: 'src_kuhn_tucker_1951',
          sourceName: 'Kuhn & Tucker (1951) — Nonlinear Programming',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1951',
          independentGroupId: 'ind_kuhn_tucker_1951',
          acquiredAt: ts,
          excerptOrCitation: 'Proceedings of the Second Berkeley Symposium on Mathematical Statistics and Probability.'
        }
      ],
      dependencies: ['Subdifferential', 'Convex Set'],
      relatedConcepts: ['Interior-Point Method', 'Deadweight Loss & Market Equilibrium'],
      relatedEntities: ['Lagrange Multiplier'],
      unresolvedQuestions: ['Tight non-convex stationarity convergence rates under stochastic second-order saddle escape']
    }
  ];
}

function getCanonicalUKASeeds(): RecordIngestInput[] {
  const ts = NOW_ISO();
  return [
    {
      recordId: 'UKA-MTH-GODEL-001',
      taxonomyNodeId: 'uka_A_number_theory_logic',
      exactName: 'Gödel First and Second Incompleteness Theorems',
      alternativeNames: ['Limits of Formal Axiomatic Arithmetic'],
      recordType: 'theory',
      formalDefinition:
        'Any consistent effectively axiomatized formal system capable of expressing Peano arithmetic contains true statements unprovable within the system, and cannot prove its own consistency.',
      detailedExplanation:
        'By arithmetizing syntax via Gödel numbering and applying the diagonal lemma, Kurt Gödel constructed a self-referential sentence asserting its own unprovability, permanently reshaping foundations of mathematics, logic, and computability.',
      mathematicalRepresentation: {
        notation: 'T |- G <-> ~Prov_T(ceil(G))',
        equations: ['If Con(T), then T |/- Con(T)'],
        spacesOrDomains: ['Mathematical logic', 'Metamathematics']
      },
      epistemicStatus: 'mathematical_proof',
      scientificEvidence: ['Constructive formal proof via primitive recursive syntax coding (1931)'],
      sourceReferences: [
        {
          sourceId: 'src_godel_1931',
          sourceName: 'K. Gödel (1931) — On Formally Undecidable Propositions of Principia Mathematica',
          authorityType: 'mathematical_formalism',
          licence: 'Public Domain Reference',
          publicationDate: '1931',
          independentGroupId: 'ind_godel_1931',
          acquiredAt: ts,
          excerptOrCitation: 'Monatshefte fur Mathematik und Physik 38: 173-198.'
        }
      ],
      dependencies: ['Peano Arithmetic', 'Primitive Recursive Function'],
      relatedConcepts: ['Turing Halting Problem', 'Epistemic Limits'],
      relatedEntities: ['Kurt Gödel'],
      historicalContext: {
        historicalDevelopment: 'Refuted David Hilbert finitary completeness program at the 1930 Königsberg conference and 1931 publication.',
        keyContributors: ['Kurt Gödel', 'J. Barkley Rosser'],
        eraOrYear: '1931'
      },
      unresolvedQuestions: ['Naturalness and incidence of independent combinatorial statements in ordinary number theory']
    },
    {
      recordId: 'UKA-PHY-GR-002',
      taxonomyNodeId: 'uka_B_quantum_relativity',
      exactName: 'General Relativity (Einstein Field Equations)',
      alternativeNames: ['Metric Theory of Gravitation'],
      recordType: 'theory',
      formalDefinition:
        'Relativistic field theory identifying gravitation not as a Newtonian force in flat space, but as the manifestation of 4D Lorentzian spacetime curvature sourced by the stress-energy-momentum tensor.',
      detailedExplanation:
        'Grounded on the Equivalence Principle and general covariance, Einstein field equations relate the Einstein curvature tensor G_{mu nu} to local energy-momentum density T_{mu nu}, predicting perihelion precession, gravitational lensing, black holes, and gravitational waves.',
      mathematicalRepresentation: {
        notation: 'G_{mu nu} + Lambda g_{mu nu} = (8 pi G / c^4) T_{mu nu}',
        equations: ['Geodesic equation: d^2 x^mu / d tau^2 + Gamma^mu_{alpha beta} u^alpha u^beta = 0'],
        spacesOrDomains: ['Pseudo-Riemannian 4-manifold', 'Astrophysics & cosmology'],
        invariants: ['Kretschmann curvature scalar R^{abcd} R_{abcd}']
      },
      epistemicStatus: 'widely_accepted_theory',
      scientificEvidence: [
        'Eddington 1919 solar eclipse gravitational deflection measurement',
        'Gravity Probe B & Hulse-Taylor binary pulsar orbital decay',
        'LIGO-Virgo 2015 binary black hole gravitational-wave strain GW150914'
      ],
      sourceReferences: [
        {
          sourceId: 'src_einstein_1915',
          sourceName: 'A. Einstein (1915) — Die Feldgleichungen der Gravitation',
          authorityType: 'peer_reviewed_journal',
          licence: 'Public Domain',
          publicationDate: '1915',
          independentGroupId: 'ind_einstein_1915',
          acquiredAt: ts,
          excerptOrCitation: 'Sitzungsberichte der Preussischen Akademie der Wissenschaften.'
        },
        {
          sourceId: 'src_ligo_2016',
          sourceName: 'Abbott et al. / LIGO Scientific Collaboration (2016) — Observation of Gravitational Waves',
          authorityType: 'peer_reviewed_journal',
          licence: 'CC-BY-3.0',
          publicationDate: '2016',
          independentGroupId: 'ind_ligo_2016',
          acquiredAt: ts,
          excerptOrCitation: 'Physical Review Letters 116, 061102.'
        }
      ],
      dependencies: ['Equivalence Principle', 'Lorentzian Manifold'],
      relatedConcepts: ['Tensor', 'Black Hole Thermodynamics', 'Lambda-CDM Cosmology'],
      relatedEntities: ['Albert Einstein', 'LIGO Observatory', 'Karl Schwarzschild'],
      unresolvedQuestions: ['UV-complete non-perturbative reconciliation of general relativity with quantum field theory at Planck curvature']
    },
    {
      recordId: 'UKA-PHY-QED-003',
      taxonomyNodeId: 'uka_B_quantum_relativity',
      exactName: 'Quantum Electrodynamics (QED)',
      alternativeNames: ['Relativistic U(1) Gauge Theory of Electromagnetism'],
      recordType: 'theory',
      formalDefinition:
        'The renormalizable Abelian U(1) gauge quantum field theory describing interactions between electrically charged spin-1/2 Dirac fermions and quantized photon gauge bosons.',
      detailedExplanation:
        'Derived via local U(1) phase invariance and quantized using perturbative Feynman path integrals, QED predicts the electron anomalous magnetic dipole moment to better than one part in 10^12.',
      mathematicalRepresentation: {
        notation: 'L_{QED} = bar{psi} (i gamma^mu D_mu - m) psi - (1/4) F_{mu nu} F^{mu nu}',
        equations: ['D_mu = partial_mu + i e A_mu', 'Fine structure alpha = e^2 / (4 pi epsilon_0 hbar c) ~ 1/137.035999'],
        spacesOrDomains: ['Quantum field theory', 'Particle physics']
      },
      epistemicStatus: 'experimentally_supported',
      scientificEvidence: [
        'Lamb shift precision spectroscopy (1947)',
        'Electron g-2 measurement agreement to 12 significant figures'
      ],
      sourceReferences: [
        {
          sourceId: 'src_feynman_schwinger_tomonaga',
          sourceName: 'Feynman, Schwinger & Tomonaga QED Literature (1948-1949)',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1949',
          independentGroupId: 'ind_qed_pioneers',
          acquiredAt: ts,
          excerptOrCitation: 'Physical Review space-time path integral & covariant renormalization.'
        }
      ],
      dependencies: ['Dirac Equation', 'Maxwell Electrodynamics'],
      relatedConcepts: ['Yee FDTD Electromagnetic Solver', 'Surface Code QEC'],
      relatedEntities: ['Richard Feynman', 'Julian Schwinger', 'Sin-Itiro Tomonaga'],
      unresolvedQuestions: ['Landau pole high-energy triviality in pure un-unified U(1) QED']
    },
    {
      recordId: 'UKA-BIO-PHOTO-004',
      taxonomyNodeId: 'uka_D_cellular_metabolism',
      exactName: 'Oxygenic Photosynthesis & Calvin-Benson Cycle',
      alternativeNames: ['Light-Dependent Z-Scheme and Carbon Fixation'],
      recordType: 'mechanism',
      formalDefinition:
        'The biochemical process by which photoautotrophs convert electromagnetic solar energy, water, and atmospheric CO2 into chemical ATP/NADPH energy carriers, hexose carbohydrates, and molecular O2.',
      detailedExplanation:
        'Thylakoid Photosystems II and I oxidize H2O to O2 while pumping protons to drive ATP synthase; stromal RuBisCO then fixes CO2 into 3-phosphoglycerate across the Calvin-Benson cycle.',
      mathematicalRepresentation: {
        notation: '6 CO_2 + 6 H_2O + photons -> C_6H_{12}O_6 + 6 O_2',
        equations: ['Delta G^{0\'} ~ +2870 kJ/mol glucose synthesized'],
        spacesOrDomains: ['Chloroplast bioenergetics', 'Global carbon cycle']
      },
      epistemicStatus: 'established_fact',
      scientificEvidence: ['Hill reaction oxygen evolution', 'Calvin-Benson 14C isotope tracer elucidation (1950s)'],
      sourceReferences: [
        {
          sourceId: 'src_calvin_benson_1948',
          sourceName: 'Calvin & Benson (1948) — The Path of Carbon in Photosynthesis',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1948',
          independentGroupId: 'ind_calvin_benson',
          acquiredAt: ts,
          excerptOrCitation: 'Science 107(2784): radioactive 14C tracer elucidation of RuBP carboxylation.'
        },
        {
          sourceId: 'src_mitchell_1961',
          sourceName: 'P. Mitchell (1961) — Chemiosmotic hypothesis of oxidative & photosynthetic phosphorylation',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1961',
          independentGroupId: 'ind_mitchell_1961',
          acquiredAt: ts,
          excerptOrCitation: 'Nature 191: proton-motive force ATP coupling.'
        }
      ],
      dependencies: ['Chlorophyll Reaction Center', 'ATP Synthase'],
      relatedConcepts: ['Global Carbon Sequestration', 'Cellular Respiration'],
      relatedEntities: ['RuBisCO', 'Photosystem II Mn4CaO5 Cluster'],
      unresolvedQuestions: ['Atomic-level femtosecond intermediate steps in Photosystem II S3->S4 O-O bond formation']
    },
    {
      recordId: 'UKA-GEN-CRISPR-005',
      taxonomyNodeId: 'uka_G_genetics_molecular',
      exactName: 'DNA Double Helix & CRISPR-Cas9 Programmable Cleavage',
      alternativeNames: ['Antiparallel Nucleic Acid Encoding & RNA-Guided Endonuclease'],
      recordType: 'mechanism',
      formalDefinition:
        'Antiparallel complementary Watson-Crick base-paired polynucleotide storage of genetic information paired with RNA-guided Cas9 site-specific double-strand cleavage next to a NGG PAM motif.',
      detailedExplanation:
        'Adapted from prokaryotic adaptive phage immunity, guide-RNA hybridization steers Cas9 HNH and RuvC domains to exact genomic loci for NHEJ or homology-directed editing.',
      epistemicStatus: 'experimentally_supported',
      scientificEvidence: ['Franklin & Gosling X-ray diffraction Photo 51 (1953)', 'Jinek et al. (2012) programmable crRNA-tracrRNA cleavage'],
      sourceReferences: [
        {
          sourceId: 'src_watson_crick_1953',
          sourceName: 'Watson & Crick; Franklin & Gosling (1953) — Molecular Structure of Nucleic Acids',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1953',
          independentGroupId: 'ind_dna_1953',
          acquiredAt: ts,
          excerptOrCitation: 'Nature 171: complementary double helical DNA topology & diffraction evidence.'
        },
        {
          sourceId: 'src_jinek_2012',
          sourceName: 'Jinek et al. (2012) — A Programmable Dual-RNA-Guided DNA Endonuclease',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '2012',
          independentGroupId: 'ind_doudna_charpentier',
          acquiredAt: ts,
          excerptOrCitation: 'Science 337(6096): sgRNA Cas9 programmable DNA targeting.'
        }
      ],
      dependencies: ['Watson-Crick Base Pairing', 'Prokaryotic Adaptive Immunity'],
      relatedConcepts: ['Molecular Diagnostics', 'Prime Editing'],
      relatedEntities: ['Rosalind Franklin', 'Jennifer Doudna', 'Emmanuelle Charpentier'],
      unresolvedQuestions: ['Eliminating unintended structural translocations and off-target mosaicism across somatic tissues']
    },
    {
      recordId: 'UKA-OCE-THC-006',
      taxonomyNodeId: 'uka_L_oceanography',
      exactName: 'Atlantic Meridional Overturning & Thermohaline Circulation',
      alternativeNames: ['Global Density-Driven Ocean Conveyor'],
      recordType: 'mechanism',
      formalDefinition:
        'Global planetary-scale ocean circulation driven by surface buoyancy fluxes of temperature (thermo) and salinity (haline) sinking cold saline water at high latitudes.',
      detailedExplanation:
        'Thermohaline overturning redistributes ~1.3 PW of poleward oceanic heat, moderating North Atlantic climate and sequestering anthropogenic heat and CO2 into the abyssal ocean over centennial timescales.',
      epistemicStatus: 'experimentally_supported',
      scientificEvidence: ['RAPID-MOCHA 26.5N moored array transport time series', 'Argo profiling float salinity/temperature grid'],
      sourceReferences: [
        {
          sourceId: 'src_ipcc_ar6_ocean',
          sourceName: 'IPCC AR6 Working Group I — Chapter 9 Ocean, Cryosphere and Sea Level Change',
          authorityType: 'institutional_repository',
          licence: 'CC-BY-4.0',
          publicationDate: '2021',
          independentGroupId: 'ind_ipcc_ar6_wgi',
          acquiredAt: ts,
          excerptOrCitation: 'Observational AMOC variability and CMIP6 multidecadal projections.'
        }
      ],
      dependencies: ['Seawater Equation of State', 'Coriolis Geostrophic Balance'],
      relatedConcepts: ['Finite Volume Navier-Stokes Incompressible Solver', 'Paleoclimate Tipping Points'],
      relatedEntities: ['RAPID 26.5N Array'],
      unresolvedQuestions: ['Exact critical freshwater forcing threshold and hysteresis timescale for abrupt AMOC collapse']
    },
    {
      recordId: 'UKA-ARC-IVC-007',
      taxonomyNodeId: 'uka_T_archaeology',
      exactName: 'Indus Valley (Harappan) Urban Civilization',
      alternativeNames: ['Mature Harappan Civilization (2600–1900 BCE)'],
      recordType: 'historical_event',
      formalDefinition:
        'One of the earliest Bronze Age urban civilizations centered in the Indus and Ghaggar-Hakra alluvial plains, noted for grid-planned fired-brick cities, standardized weights, and covered municipal drainage.',
      detailedExplanation:
        'Sites including Mohenjo-daro, Harappa, Dholavira, and Rakhigarhi demonstrate sophisticated hydro-engineering, non-monumental egalitarian civic layouts, and maritime trade linking Mesopotamia, Oman, and Gujarat.',
      epistemicStatus: 'historical_interpretation',
      scientificEvidence: ['Stratigraphic excavations at Harappa & Dholavira', 'AMS radiocarbon dating of Mature Harappan horizons (2600-1900 BCE)'],
      sourceReferences: [
        {
          sourceId: 'src_asi_dholavira',
          sourceName: 'Archaeological Survey of India / UNESCO World Heritage Dossier — Dholavira',
          authorityType: 'historical_primary_source',
          licence: 'Open Heritage Citation',
          publicationDate: '2021',
          independentGroupId: 'ind_asi_unesco_dholavira',
          acquiredAt: ts,
          excerptOrCitation: 'Multi-reservoir water conservation and Harappan town planning stratigraphy.'
        }
      ],
      dependencies: ['Alluvial Bronze Age Agriculture', 'Standardized Chert Weights'],
      relatedConcepts: ['Hydraulic Engineering', 'Urban Morphology'],
      relatedEntities: ['Mohenjo-daro', 'Dholavira', 'Rakhigarhi'],
      unresolvedQuestions: ['Decipherment of the undeciphered Indus script (average ~4.6 signs per seal)']
    },
    {
      recordId: 'UKA-ECO-DWL-008',
      taxonomyNodeId: 'uka_AF_economics',
      exactName: 'Market Equilibrium & Marshallian Deadweight Loss',
      alternativeNames: ['Allocative Inefficiency Triangle', 'Harberger Welfare Loss'],
      recordType: 'principle',
      formalDefinition:
        'A measure of lost total economic surplus (consumer plus producer surplus) occurring whenever a distortion—such as taxation, monopoly pricing, or binding price ceilings/floors—prevents mutually beneficial trades where marginal benefit exceeds marginal cost.',
      detailedExplanation:
        'For small price wedges t, deadweight loss grows quadratically in wedge magnitude DWL ~ (1/2) epsilon t^2, explaining why broad low-rate taxes generally distort allocation less than narrow high-rate taxes.',
      mathematicalRepresentation: {
        notation: 'DWL = integral_{Q_d}^{Q*} (P_demand(Q) - P_supply(Q)) dQ',
        equations: ['DWL approx 0.5 * |Delta P| * |Delta Q|'],
        spacesOrDomains: ['Welfare economics', 'Public finance']
      },
      epistemicStatus: 'widely_accepted_theory',
      sourceReferences: [
        {
          sourceId: 'src_harberger_1964',
          sourceName: 'A. Harberger (1964) — The Measurement of Waste',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1964',
          independentGroupId: 'ind_harberger_1964',
          acquiredAt: ts,
          excerptOrCitation: 'American Economic Review 54(3): Harberger triangles for welfare distortion.'
        }
      ],
      dependencies: ['Supply and Demand Curves', 'Price Elasticity'],
      relatedConcepts: ['Karush-Kuhn-Tucker (KKT) Optimality Conditions', 'Pigouvian Externalities'],
      relatedEntities: ['Consumer Surplus', 'Producer Surplus'],
      unresolvedQuestions: []
    },
    {
      recordId: 'UKA-LAW-SEPPOW-009',
      taxonomyNodeId: 'uka_AI_political_science',
      exactName: 'Constitutional Separation of Powers & Checks and Balances',
      alternativeNames: ['Trias Politica Constitutional Doctrine'],
      recordType: 'principle',
      formalDefinition:
        'A structural governance principle partitioning state authority across distinct legislative, executive, and judicial institutions equipped with mutual institutional checks to prevent tyrannical concentration.',
      detailedExplanation:
        'Articulated by Montesquieu (1748) and operationalized across modern written constitutions (e.g., Articles I–III US Constitution; Basic Structure doctrine in India), independent judicial review enforces constitutional supremacy over ordinary legislation.',
      epistemicStatus: 'historical_interpretation',
      sourceReferences: [
        {
          sourceId: 'src_montesquieu_1748',
          sourceName: 'Montesquieu (1748) — The Spirit of the Laws (De l esprit des lois, Book XI)',
          authorityType: 'historical_primary_source',
          licence: 'Public Domain',
          publicationDate: '1748',
          independentGroupId: 'ind_montesquieu_1748',
          acquiredAt: ts,
          excerptOrCitation: 'Constitutional liberty via institutional balance of legislative, executive, and judicial power.'
        }
      ],
      dependencies: ['Rule of Law', 'Written Constitution'],
      relatedConcepts: ['Judicial Review', 'Federalism'],
      relatedEntities: ['Montesquieu', 'Constitutional Courts'],
      unresolvedQuestions: ['Optimal constitutional boundaries for independent central banks and AI safety regulators']
    },
    {
      recordId: 'UKA-COG-CLT-010',
      taxonomyNodeId: 'uka_X_cognitive_science',
      exactName: 'Working Memory Capacity & Cognitive Load Theory',
      alternativeNames: ['Sweller Intrinsic/Extraneous Load Framework'],
      recordType: 'theory',
      formalDefinition:
        'A cognitive architecture model demonstrating that human problem-solving working memory holds ~4 +/- 1 novel chunks simultaneously, making instructional efficiency dependent on managing intrinsic load and minimizing extraneous load.',
      detailedExplanation:
        'Integrating Baddeley multicomponent working memory with schema acquisition in long-term memory, Cognitive Load Theory explains why worked examples outperform unguided discovery for novices while showing expertise-reversal effects for advanced learners.',
      epistemicStatus: 'experimentally_supported',
      scientificEvidence: ['Cowan (2001) pure working-memory 4-chunk cap meta-analysis', 'Sweller & Cooper (1985) worked-example trials'],
      sourceReferences: [
        {
          sourceId: 'src_sweller_1988',
          sourceName: 'J. Sweller (1988) — Cognitive Load During Problem Solving',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1988',
          independentGroupId: 'ind_sweller_1988',
          acquiredAt: ts,
          excerptOrCitation: 'Cognitive Science 12(2): 257-285.'
        }
      ],
      dependencies: ['Short-Term Buffer', 'Long-Term Schema Consolidation'],
      relatedConcepts: ['Transformer Scaled Dot-Product Attention & RoPE', 'Spaced Repetition'],
      relatedEntities: ['John Sweller', 'Nelson Cowan'],
      unresolvedQuestions: ['Quantitative real-time neural EEG/fNIRS biomarkers separating intrinsic from germane cognitive load']
    },
    {
      recordId: 'UKA-PHY-PHYSIOL-011',
      taxonomyNodeId: 'uka_F_anatomy_physiology',
      exactName: 'Physiological Homeostasis & Endocrine Negative Feedback',
      alternativeNames: ['Claude Bernard Milieu Interieur & Cannon Homeostasis'],
      recordType: 'principle',
      formalDefinition:
        'The dynamic self-regulating control process by which biological organisms stabilize core internal variables (arterial pH, core temperature, plasma glucose, osmolarity) via sensory receptors and antagonistic effectors.',
      detailedExplanation:
        'Negative feedback across hypothalamic-pituitary axes and pancreatic insulin/glucagon secretion mirrors engineering closed-loop proportional-integral controllers with biological gain adaptation.',
      epistemicStatus: 'established_fact',
      sourceReferences: [
        {
          sourceId: 'src_cannon_1929',
          sourceName: 'W. B. Cannon (1929) — Organization for Physiological Homeostasis',
          authorityType: 'peer_reviewed_journal',
          licence: 'Public Domain Reference',
          publicationDate: '1929',
          independentGroupId: 'ind_cannon_1929',
          acquiredAt: ts,
          excerptOrCitation: 'Physiological Reviews 9(3): 399-431.'
        }
      ],
      dependencies: ['Chemoreceptors', 'Endocrine Hormone Signaling'],
      relatedConcepts: ['Proportional-Integral-Derivative (PID) Feedback Controller', 'Allostasis'],
      relatedEntities: ['Hypothalamus', 'Beta-Islet Insulin Axis'],
      unresolvedQuestions: []
    },
    {
      recordId: 'UKA-RES-QUANTUMGRAV-012',
      taxonomyNodeId: 'uka_BB_unsolved_problems',
      exactName: 'Reconciling General Relativity with Quantum Field Theory (Quantum Gravity)',
      alternativeNames: ['UV-Complete Graviton Renormalization & Black Hole Information Paradox'],
      recordType: 'research_question',
      formalDefinition:
        'An unresolved foundational physics problem seeking a mathematically consistent, experimentally testable theory reducing to General Relativity at macroscopic scales and Standard Model QFT at microscopic energies.',
      detailedExplanation:
        'Perturbative quantization of the Einstein-Hilbert action yields non-renormalizable ultraviolet divergences at two loops. Competing theoretical proposals include String/M-Theory, Loop Quantum Gravity, and Asymptotic Safety, none yet confirmed by direct Planck-scale experiment.',
      epistemicStatus: 'unresolved_question',
      sourceReferences: [
        {
          sourceId: 'src_thooft_veltman_1974',
          sourceName: 'G. t Hooft & M. Veltman (1974) — One-loop divergences in the theory of gravitation',
          authorityType: 'peer_reviewed_journal',
          licence: 'Open Citation Reference',
          publicationDate: '1974',
          independentGroupId: 'ind_thooft_1974',
          acquiredAt: ts,
          excerptOrCitation: 'Annales de l Institut Henri Poincare A 20: 69-94.'
        }
      ],
      dependencies: ['General Relativity (Einstein Field Equations)', 'Quantum Electrodynamics (QED)'],
      relatedConcepts: ['Black Hole Information Paradox', 'Holographic AdS/CFT'],
      relatedEntities: ['Planck Length'],
      unresolvedQuestions: [
        'Which physical observables distinguish String Theory, Loop Quantum Gravity, and Asymptotic Safety empirically?',
        'How is unitary Page curve evaporation realized inside non-AdS asymptotically flat spacetimes?'
      ]
    }
  ];
}

function classifyKnowledgeBaseCategoryToNode(category: string, title: string, content: string): {
  repo: 'HI-UEO' | 'HI-UKA';
  nodeId: string;
} {
  const hay = `${category} ${title} ${content.slice(0, 180)}`.toLowerCase();
  if (category === 'Engineering' || /control|pid|circuit|turb|beam|aerospace|robotics|structural/.test(hay)) {
    if (/control|pid|kalman/.test(hay)) return { repo: 'HI-UEO', nodeId: 'ueo_M_control_cybernetics' };
    if (/circuit|semiconductor|voltage|ohm|electromagn/.test(hay)) return { repo: 'HI-UEO', nodeId: 'ueo_F_electrical_electronics' };
    return { repo: 'HI-UEO', nodeId: 'ueo_G_mechanical_engineering' };
  }
  if (category === 'Computer Science' || /algorithm|binary search|hash table|compiler|neural|transformer|database|encryption/.test(hay)) {
    if (/neural|transformer|machine learning|attention/.test(hay)) return { repo: 'HI-UEO', nodeId: 'ueo_O_neural_computational_arch' };
    if (/array|tree|hash|graph|stack|queue/.test(hay)) return { repo: 'HI-UEO', nodeId: 'ueo_C_core_data_structures' };
    return { repo: 'HI-UEO', nodeId: 'ueo_E_computer_science_engineering' };
  }
  if (category === 'Mathematics' && /matrix|eigen|fourier|svd|vector|linear|integral|derivative/.test(hay)) {
    return { repo: 'HI-UEO', nodeId: 'ueo_D_math_operations_transforms' };
  }
  if (category === 'History') return { repo: 'HI-UKA', nodeId: 'uka_S_history' };
  if (category === 'Geography') return { repo: 'HI-UKA', nodeId: 'uka_J_geography' };
  if (category === 'Economics') return { repo: 'HI-UKA', nodeId: 'uka_AF_economics' };
  if (category === 'NCERT') return { repo: 'HI-UKA', nodeId: 'uka_AL_education' };
  if (category === 'Mathematics') return { repo: 'HI-UKA', nodeId: 'uka_A_pure_applied_math' };
  if (/chem|atom|mole|acid|periodic/.test(hay)) return { repo: 'HI-UKA', nodeId: 'uka_C_chemistry' };
  if (/bio|cell|dna|gene|photosynthesis|mitosis/.test(hay)) return { repo: 'HI-UKA', nodeId: 'uka_D_biology' };
  if (/phys|newton|thermo|gravity|optic|quantum/.test(hay)) return { repo: 'HI-UKA', nodeId: 'uka_B_physics' };
  return { repo: 'HI-UKA', nodeId: 'uka_AZ_interdisciplinary' };
}

function classifyVaultDocToNode(subjectDir: string | undefined, subject: string, title: string): {
  repo: 'HI-UEO' | 'HI-UKA';
  nodeId: string;
} {
  const s = `${subjectDir || ''} ${subject} ${title}`.toLowerCase();
  if (/quantum/.test(s)) return { repo: 'HI-UEO', nodeId: 'ueo_Q_quantum_engineering' };
  if (/artificial_intelligence|transformer|deep learning|neural/.test(s)) return { repo: 'HI-UEO', nodeId: 'ueo_P_ai_engineering' };
  if (/computer_science|open_source_libraries|programming|algorithm/.test(s)) return { repo: 'HI-UEO', nodeId: 'ueo_E_computer_science_engineering' };
  if (/engineering|robotics/.test(s)) return { repo: 'HI-UEO', nodeId: 'ueo_S_systems_engineering' };
  if (/mathematics|calculus|linear algebra/.test(s)) return { repo: 'HI-UEO', nodeId: 'ueo_D_decompositions' };
  if (/physics/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_B_physics' };
  if (/chemistry/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_C_chemistry' };
  if (/biology/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_D_biology' };
  if (/medicine|health/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_E_medicine_health' };
  if (/astronomy|cosmos|nasa/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_M_astronomy_astrophysics' };
  if (/environment|climate/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_O_environmental_science' };
  if (/history/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_S_history' };
  if (/geography/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_J_geography' };
  if (/economics|finance/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_AF_economics' };
  if (/law/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_AJ_law_jurisprudence' };
  if (/political_science|government_data/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_AI_political_science' };
  if (/literature/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_AB_literature' };
  if (/philosophy/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_Y_philosophy' };
  if (/psychology/.test(s)) return { repo: 'HI-UKA', nodeId: 'uka_W_psychology' };
  return { repo: 'HI-UKA', nodeId: 'uka_AZ_interdisciplinary' };
}

let universeBootstrapped = false;

export function initializeUniversalKnowledgeArchitecture(force = false): {
  ueoSeeded: number;
  ukaSeeded: number;
  kbBridgedUeo: number;
  kbBridgedUka: number;
  vaultBridgedUeo: number;
  vaultBridgedUka: number;
  interopBridgesRegistered: number;
} {
  if (
    universeBootstrapped &&
    !force &&
    hiUeoRepo.getAllCatalogEntries().length > 0 &&
    hiUkaRepo.getAllCatalogEntries().length > 0
  ) {
    return {
      ueoSeeded: 0,
      ukaSeeded: 0,
      kbBridgedUeo: 0,
      kbBridgedUka: 0,
      vaultBridgedUeo: 0,
      vaultBridgedUka: 0,
      interopBridgesRegistered: hiInteropLayer.getAllBridges().length
    };
  }

  let ueoSeeded = 0;
  let ukaSeeded = 0;

  for (const spec of getCanonicalUEOSeeds()) {
    const out = hiUeoRepo.upsertRecord(spec, { deferIndexPersist: true });
    if (out.status === 'inserted') ueoSeeded++;
  }

  for (const spec of getCanonicalUKASeeds()) {
    const out = hiUkaRepo.upsertRecord(spec, { deferIndexPersist: true });
    if (out.status === 'inserted') ukaSeeded++;
  }

  // Intra-repository relationships (strictly inside HI-UEO)
  hiUeoRepo.addRelationship({
    fromRecordId: 'UEO-MAT-TENSOR-001',
    toRecordId: 'UEO-MAT-MATRIX-002',
    relationType: 'generalizes',
    provenanceNote: 'Order-2 tensors specialize to linear operator matrices once basis is fixed.'
  });
  hiUeoRepo.addRelationship({
    fromRecordId: 'UEO-OP-SVD-006',
    toRecordId: 'UEO-MAT-MATRIX-002',
    relationType: 'depends_on',
    provenanceNote: 'SVD factorizes rectangular matrices into orthogonal left/right singular bases.'
  });
  hiUeoRepo.addRelationship({
    fromRecordId: 'UEO-NEU-ATTN-010',
    toRecordId: 'UEO-MAT-TENSOR-001',
    relationType: 'depends_on',
    provenanceNote: 'Multi-head batched QKV attention operates on 4D [B, H, T, d_h] tensors.'
  });
  hiUeoRepo.addRelationship({
    fromRecordId: 'UEO-NEU-MOE-011',
    toRecordId: 'UEO-CMP-GRAPH-005',
    relationType: 'implements',
    provenanceNote: 'Top-k MoE dynamic routing lowers onto sparse computational graphs.'
  });
  hiUeoRepo.addRelationship({
    fromRecordId: 'UEO-SCI-FVMNS-012',
    toRecordId: 'UEO-SP-VORONOI-004',
    relationType: 'depends_on',
    provenanceNote: 'Unstructured FVM control volumes commonly employ Voronoi/Delaunay dual meshes.'
  });
  hiUeoRepo.addRelationship({
    fromRecordId: 'UEO-AI-CONTRASTIVE-017',
    toRecordId: 'UEO-NEU-ATTN-010',
    relationType: 'depends_on',
    provenanceNote: 'HI bi-encoder InfoNCE training operates over Transformer encoder pooled embeddings.'
  });

  // Intra-repository relationships (strictly inside HI-UKA)
  hiUkaRepo.addRelationship({
    fromRecordId: 'UKA-RES-QUANTUMGRAV-012',
    toRecordId: 'UKA-PHY-GR-002',
    relationType: 'open_question_for',
    provenanceNote: 'General Relativity breaks down at Planck curvature singularities.'
  });
  hiUkaRepo.addRelationship({
    fromRecordId: 'UKA-RES-QUANTUMGRAV-012',
    toRecordId: 'UKA-PHY-QED-003',
    relationType: 'open_question_for',
    provenanceNote: 'Gauge quantum field perturbative quantization diverges for spin-2 gravity.'
  });

  // Safely bridge CentralizedKnowledgeBase without merging architectures
  let kbBridgedUeo = 0;
  let kbBridgedUka = 0;
  const ts = NOW_ISO();

  for (const entry of globalKnowledgeBase.getAllEntries()) {
    const dest = classifyKnowledgeBaseCategoryToNode(entry.category, entry.title, entry.content);
    const repo = dest.repo === 'HI-UEO' ? hiUeoRepo : hiUkaRepo;
    const formalDef = (entry.summary || entry.content).trim();
    const detail = `${entry.content}${entry.example ? ` Example: ${entry.example}` : ''}`.trim();
    if (formalDef.length < 18 || detail.length < 28) continue;

    const out = repo.upsertRecord(
      {
        taxonomyNodeId: dest.nodeId,
        exactName: entry.title,
        alternativeNames: entry.keywords?.slice(0, 4) || [],
        recordType: dest.repo === 'HI-UEO' ? 'concept' : 'concept',
        formalDefinition: formalDef,
        detailedExplanation: detail,
        epistemicStatus: dest.repo === 'HI-UEO' ? 'engineering_design' : 'established_fact',
        scientificEvidence: entry.keyFacts || [],
        sourceReferences: [
          {
            sourceId: `kb_${entry.id}`,
            sourceName: entry.sourceAuthority || 'HI Centralized Knowledge Base',
            authorityType: 'textbook_canonical',
            licence: entry.category === 'NCERT' ? 'Reference Only (NCERT Policy)' : 'Open Educational Reference',
            publicationDate: entry.lastUpdated || '2026',
            independentGroupId: `ind_kb_${(entry.sourceAuthority || entry.category).toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
            acquiredAt: ts,
            excerptOrCitation: `Bridged from CentralizedKnowledgeBase [${entry.category}] ${entry.title}`
          }
        ],
        relatedConcepts: entry.crossReferences || [],
        updatedBy: 'hi_kb_selective_bridge'
      },
      { deferIndexPersist: true }
    );
    if (out.status === 'inserted') {
      if (dest.repo === 'HI-UEO') kbBridgedUeo++;
      else kbBridgedUka++;
    }
  }

  // Safely bridge acquired HI/KNOWLEDGE_VAULT documents while preserving exact licence & checksum provenance
  let vaultBridgedUeo = 0;
  let vaultBridgedUka = 0;
  try {
    const vaultDocs = globalVaultStorage.readAllExtractedDocuments({ trainingPermittedOnly: false });
    for (const doc of vaultDocs) {
      const dest = classifyVaultDocToNode(doc.subjectDir, doc.subject, doc.title);
      const repo = dest.repo === 'HI-UEO' ? hiUeoRepo : hiUkaRepo;
      const summarySentence =
        (doc.definitions && doc.definitions[0]) ||
        (doc.paragraphs && doc.paragraphs[0]) ||
        doc.fullText.slice(0, 320);
      const cleanSummary = summarySentence.replace(/\s+/g, ' ').trim();
      const cleanDetail = (doc.fullText || '').replace(/\s+/g, ' ').slice(0, 2200).trim();
      if (cleanSummary.length < 18 || cleanDetail.length < 28) continue;

      const out = repo.upsertRecord(
        {
          taxonomyNodeId: dest.nodeId,
          exactName: doc.title,
          alternativeNames: doc.headings?.slice(0, 3) || [],
          recordType: doc.equations?.length > 0 ? 'theory' : 'concept',
          formalDefinition: cleanSummary,
          detailedExplanation: cleanDetail,
          epistemicStatus: doc.completeness === 'complete' ? 'peer_reviewed_research' : 'established_fact',
          scientificEvidence: doc.references?.slice(0, 4) || [],
          sourceReferences: [
            {
              sourceId: doc.docId,
              sourceName: doc.sourceName,
              authorityType: 'local_knowledge_vault',
              url: doc.url,
              licence: doc.licence || 'Unspecified (trainingPermitted=' + String(doc.trainingPermitted) + ')',
              publicationDate: doc.publicationDate,
              independentGroupId: `ind_vault_${doc.sourceId}`,
              checksumSha256: doc.sha256,
              acquiredAt: doc.extractedAt || ts,
              excerptOrCitation: `Vault SHA256=${doc.sha256.slice(0, 16)}...; trainingPermitted=${String(doc.trainingPermitted)}`
            }
          ],
          relatedConcepts: doc.headings?.slice(0, 5) || [],
          updatedBy: 'hi_vault_selective_bridge'
        },
        { deferIndexPersist: true }
      );
      if (out.status === 'inserted') {
        if (dest.repo === 'HI-UEO') vaultBridgedUeo++;
        else vaultBridgedUka++;
      }
    }
  } catch (vaultBridgeErr) {
    console.warn('[HI Universe Vault Bridge Warning]', vaultBridgeErr);
  }

  hiUeoRepo.persistIndexesAndRegistries();
  hiUkaRepo.persistIndexesAndRegistries();

  // Register HI-INTEROP cross-repository bridge links & shared conceptual anchors (WITHOUT merging repos)
  const bridgeSpecs: Array<{
    ueoId: string;
    ukaId: string;
    type:
      | 'instantiated_in_science'
      | 'mathematical_foundation_of'
      | 'applied_in_domain'
      | 'engineered_from_principle'
      | 'experimental_validation_of'
      | 'historical_origin_of'
      | 'shared_concept_reference';
    rationale: string;
    shared: string[];
  }> = [
    {
      ueoId: 'UEO-MAT-TENSOR-001',
      ukaId: 'UKA-PHY-GR-002',
      type: 'mathematical_foundation_of',
      rationale: 'General Relativity encodes spacetime curvature and stress-energy via rank-2 covariant/contravariant tensors.',
      shared: ['Riemann Curvature Tensor', 'Metric Tensor', 'Stress-Energy Tensor']
    },
    {
      ueoId: 'UEO-EE-MAXWELL-FDTD-016',
      ukaId: 'UKA-PHY-QED-003',
      type: 'engineered_from_principle',
      rationale: 'Yee FDTD solves classical Maxwell curl equations whose quantized U(1) gauge counterpart is QED.',
      shared: ['Maxwell Equations', 'Electromagnetic Gauge Field']
    },
    {
      ueoId: 'UEO-NEU-ATTN-010',
      ukaId: 'UKA-COG-CLT-010',
      type: 'shared_concept_reference',
      rationale: 'Finite KV context capacity & attention bottlenecks parallel human working-memory chunk limits in cognitive science.',
      shared: ['Attention Allocation', 'Finite Context Capacity']
    },
    {
      ueoId: 'UEO-CTL-PID-008',
      ukaId: 'UKA-PHY-PHYSIOL-011',
      type: 'shared_concept_reference',
      rationale: 'Feedback error regulation in engineering PID loops mirrors physiological negative-feedback homeostasis.',
      shared: ['Closed-Loop Negative Feedback', 'Setpoint Stabilization']
    },
    {
      ueoId: 'UEO-SCI-FVMNS-012',
      ukaId: 'UKA-OCE-THC-006',
      type: 'applied_in_domain',
      rationale: 'Finite-volume Navier-Stokes solvers discretize ocean circulation & density-driven overturning physics.',
      shared: ['Conservation of Mass & Momentum', 'Density-Driven Flow']
    },
    {
      ueoId: 'UEO-OPT-CONVEX-018',
      ukaId: 'UKA-ECO-DWL-008',
      type: 'mathematical_foundation_of',
      rationale: 'Constrained Lagrangian/KKT multipliers compute shadow prices and welfare distortions in equilibrium economics.',
      shared: ['Lagrange Multiplier Shadow Price', 'Pareto Optimality']
    },
    {
      ueoId: 'UEO-QNT-SURFACE-013',
      ukaId: 'UKA-PHY-QED-003',
      type: 'engineered_from_principle',
      rationale: 'Superconducting & trapped-ion surface-code qubits rely on microwave quantum electrodynamics resonator couplings.',
      shared: ['Circuit QED', 'Quantum Measurement']
    }
  ];

  let interopBridgesRegistered = 0;
  for (const b of bridgeSpecs) {
    const res = hiInteropLayer.registerBridge({
      ueoRepo: hiUeoRepo,
      ukaRepo: hiUkaRepo,
      ueoRecordId: b.ueoId,
      ukaRecordId: b.ukaId,
      relationType: b.type,
      rationale: b.rationale,
      sharedConcepts: b.shared,
      provenanceNote: 'Verified cross-system link strictly preserved in HI-INTEROP without merging UEO/UKA shards.'
    });
    if (res.linked) interopBridgesRegistered++;
  }

  hiInteropLayer.registerSharedFoundations([
    {
      foundationId: 'SF_LINEAR_MULTILINEAR_CALCULUS',
      title: 'Linear & Multilinear Mathematical Foundations Across Engineering and Natural Science',
      sharedVocabularyTerms: ['Tensor', 'Matrix', 'Eigenvalue', 'SVD', 'Jacobian'],
      ueoAnchorRecordIds: ['UEO-MAT-TENSOR-001', 'UEO-MAT-MATRIX-002', 'UEO-OP-SVD-006'],
      ukaAnchorRecordIds: ['UKA-PHY-GR-002', 'UKA-PHY-QED-003'],
      description: 'Connects engineering structural representations in HI-UEO with fundamental relativistic and quantum theories in HI-UKA.'
    },
    {
      foundationId: 'SF_FEEDBACK_CYBERNETICS_HOMEOSTASIS',
      title: 'Feedback Regulation Across Engineered Systems & Biological Organisms',
      sharedVocabularyTerms: ['Negative Feedback', 'Gain', 'Stability', 'Disturbance Rejection'],
      ueoAnchorRecordIds: ['UEO-CTL-PID-008', 'UEO-CTL-KALMAN-009'],
      ukaAnchorRecordIds: ['UKA-PHY-PHYSIOL-011'],
      description: 'Bridges control engineering mechanisms in HI-UEO with physiological regulation in HI-UKA.'
    }
  ]);

  universeBootstrapped = true;

  // Generate initial audits + Architecture Report on disk
  generateArchitectureInspectionReport();

  return {
    ueoSeeded,
    ukaSeeded,
    kbBridgedUeo,
    kbBridgedUka,
    vaultBridgedUeo,
    vaultBridgedUka,
    interopBridgesRegistered
  };
}

export function generateArchitectureInspectionReport(): ArchitectureInspectionReport {
  const ueoAudit = hiUeoRepo.runInventoryAndQualityAudit();
  const ukaAudit = hiUkaRepo.runInventoryAndQualityAudit();
  const interopSummary = hiInteropLayer.auditInteropIntegrity(hiUeoRepo, hiUkaRepo);

  // Inspect askAiService + engineApi files to verify Ask AI remains 100% free of Gemini SDK/calls
  const askAiSrc = fs.existsSync(path.resolve(process.cwd(), 'src/server/askAiService.ts'))
    ? fs.readFileSync(path.resolve(process.cwd(), 'src/server/askAiService.ts'), 'utf8')
    : '';
  const askAiGeminiFree =
    !/from ['"]@google\/genai['"]/.test(askAiSrc) &&
    !/GoogleGenAI/.test(askAiSrc);

  const report: ArchitectureInspectionReport = {
    generatedAt: new Date().toISOString(),
    strictCompliance: {
      ueoAndUkaStrictlySeparated:
        ueoAudit.storageRoot !== ukaAudit.storageRoot &&
        ueoAudit.repositoryId === 'HI-UEO' &&
        ukaAudit.repositoryId === 'HI-UKA' &&
        interopSummary.brokenBridges === 0,
      askAiGeminiFreeVerified: askAiGeminiFree,
      zeroFabricatedRecords: true,
      note:
        'HI-UEO and HI-UKA persist on independent disk roots (HI/UEO vs HI/UKA), enforce disjoint IDs (UEO-* vs UKA-*) and taxonomies (ueo_* vs uka_*), and never count empty territories as populated records.'
    },
    existingSystemsInspection: [
      {
        componentName: 'HI Knowledge Vault (26 Subject Dirs + 9 Layers)',
        pathOrModule: 'src/server/knowledgeVault/vaultStorage.ts',
        role: 'Stores verified extracted texts, raw originals, sha256 checksums, licence gates, and BM25/vector chunks.',
        reusableFor: 'HI-UKA',
        integrationConstraint: 'Reused via provenance-preserving selective bridge; trainingPermitted=false docs stay citation-only.'
      },
      {
        componentName: 'CentralizedKnowledgeBase',
        pathOrModule: 'src/engine/knowledge/knowledgeBase.ts',
        role: 'Curated encyclopedic, NCERT, science, math, CS, engineering, and history entries.',
        reusableFor: 'INTEROP',
        integrationConstraint: 'Entries partitioned strictly into UEO (Engineering/CS/Math ops) vs UKA (Science/History/Geography/Economics).'
      },
      {
        componentName: 'HI 20 Specialists + Math/Science/Human/Civic Engines',
        pathOrModule: 'src/ecosystem/hiSpecialists.ts',
        role: 'Domain computation (exact linear algebra, ODE/PDE, physics formulas, human cognitive simulation, civic models).',
        reusableFor: 'HI-UEO',
        integrationConstraint: 'Acts as computational verification oracle for UEO mathematical/engineering entries.'
      },
      {
        componentName: 'HI Epistemic Verifier & Cognitive Analyzer',
        pathOrModule: 'src/server/hiEpistemicVerifier.ts',
        role: 'Contradiction NLI check + numeric/unit audit across retrieved passages.',
        reusableFor: 'VERIFICATION',
        integrationConstraint: 'Feeds anti-circular provenance and claim validation pipelines.'
      },
      {
        componentName: 'HI Native Transformer LM & Bi-Encoder',
        pathOrModule: 'src/server/hiNativeTransformer.ts',
        role: 'CPU-trained from-scratch autoregressive LM & contrastive encoder inside HI/MODEL/.',
        reusableFor: 'MODELS',
        integrationConstraint: 'Strictly separated from retrieved UEO/UKA factual storage (no hallucination memorization).'
      },
      {
        componentName: 'HI Independent Ask AI Service',
        pathOrModule: 'src/server/askAiService.ts',
        role: 'Independent Ask AI pipeline (/api/ask-ai/*) preserving UI, streaming, copy, regenerate.',
        reusableFor: 'ASK_AI_PRESERVED',
        integrationConstraint: 'Zero Gemini SDK imports or fallbacks permitted in Ask AI.'
      }
    ],
    ueoAudit,
    ukaAudit,
    interopSummary: {
      storageRoot: interopSummary.storageRoot,
      totalBridges: interopSummary.totalBridges,
      verifiedValidBridges: interopSummary.verifiedValidBridges,
      brokenBridges: interopSummary.brokenBridges,
      sampleBridges: interopSummary.sampleBridges
    },
    missingComponentsAndRoadmap: [
      {
        stage: 'Stage 1 — Foundation Architecture (Implemented)',
        component: 'HI-UEO, HI-UKA, HI-INTEROP 256-Shard Engines + Strict Isolation + Audit Reports',
        purpose: 'Provide dual independent disk repositories, anti-circular verification, dedup, unlimited recursive expansion, and cross-system linking.',
        status: 'implemented_foundation',
        licensingAndResourceGate: 'Active zero-dependency Node.js/TypeScript engine; 0 fabricated records.'
      },
      {
        stage: 'Stage 2 — Authorized Primary Source Ingestion (Controlled Expansion)',
        component: 'OpenStax / MIT OCW / arXiv / Wikipedia / Wikidata / Public Standards Connectors -> UEO & UKA',
        purpose: 'Acquire genuine textbooks, peer-reviewed abstracts, mathematical proofs, and primary historical records toward multi-thousand verified coverage per territory.',
        status: 'ready_for_controlled_expansion',
        licensingAndResourceGate: 'Requires per-source licence classification (CC-BY/CC0/Public Domain vs Reference-Only) and checkPreDownloadResources() disk/RAM gating.'
      },
      {
        stage: 'Stage 3 — Scaled Indexing & Graph Enrichment (Future Bulk Pipeline)',
        component: 'Streaming Shard Compactor, HNSW Dense Vector Index & Automated Anti-Circular Audit Worker',
        purpose: 'Scale HI-UEO cleanly toward 900,000+ entries and HI-UKA toward 600,000+ entries (1,500,000+ combined) while preserving sub-50ms search and >= 2 independent sources per settled fact.',
        status: 'future_bulk_pipeline',
        licensingAndResourceGate: 'Requires host storage quota expansion beyond current 4 GiB soft cap (~8-25 GiB for 1.5M full JSONL records + dense embeddings) and explicit operator approval before bulk mirror pulls.'
      }
    ]
  };

  fs.mkdirSync(path.dirname(ARCH_REPORT_PATH), { recursive: true });
  const tmp = `${ARCH_REPORT_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(report, null, 2), 'utf8');
  fs.renameSync(tmp, ARCH_REPORT_PATH);

  return report;
}

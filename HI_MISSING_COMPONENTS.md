# HI Missing Components (`HI_MISSING_COMPONENTS.md`)

**Audit Date:** 2026-11-20

Measured gaps between existing HI codebase and the **HI Universal Neural Intelligence Ecosystem Specification**:

## 1. Unified Knowledge Vault Layers (Part 3 & Part 13)
- Missing standardized top-level Vault layers under `HI/KNOWLEDGE_VAULT/`: `ORIGINAL/`, `EXTRACTED/`, `STRUCTURED/`, `EMBEDDINGS/`, `KNOWLEDGE_GRAPH/`, `SOURCE_REGISTRY/`, `INDEX/`, `BACKUPS/`, `REPORTS/`.
- Missing pre-download resource quota & free-disk/memory estimator gate (`statfs` / memory check before large fetches).
- Zero actual downloaded/extracted Vault documents stored on disk right now.

## 2. Offline-First Enforced Mode & Verification Test (Part 12)
- Missing explicit operational mode switch (`ONLINE_ACQUISITION` vs `OFFLINE_INTELLIGENCE`) that blocks external HTTP requests in offline mode while proving local neural weights, math, Vault search, specialist systems, and router remain 100% functional without internet.

## 3. HI-20 Specialist Intelligence Systems (Part 4: `HI-01` .. `HI-20`)
- Currently absent: independently identifiable `HI-01` (`HI-SCIENCE`) through `HI-20` (`HI-DECISION`), each with dedicated knowledge collections, isolated indexes, domain classification signals, reasoning tools, automated evaluation suites, verification rules, and controlled cross-specialist collaboration.

## 4. Shared Neural Foundation (`HI-NEURAL CORE`, Part 5)
- Missing unified runtime wrapper integrating shared local weights, tokenization, working memory buffer, conversation memory, semantic embeddings, reranking, MoE-style specialist gating, decomposition/planning, self-evaluation, and non-anthropomorphic computational disclosure.

## 5. Comprehensive Mathematical Intelligence Engine (`HI-MATH ENGINE`, Part 6)
- Current `mathEngine.ts` covers basic arithmetic only. Missing: Algebra solver, Geometry & Trigonometry solver, Calculus (symbolic derivative + numerical Simpson/Riemann integral), Probability & Combinatorics, Statistics & Regression, Number Theory, Linear Algebra (matrices/determinant/inverse/eigenvalues), Discrete Math & Graph/Logic verifier, Symbolic Simplification, Equation Solver, Mathematical Proof Verifier (with epistemic tags: exact / approximate / numerical_estimate / conjecture / verified_proof), and Numerical Optimization (gradient descent & bounded 1D/LP grid search).

## 6. Scientific, Human-Model & Civic Engines (Parts 7, 8, 9)
- Missing `HI-SCIENCE ENGINE` (epistemic hierarchy from established laws to disputed findings, scientific equation/unit parsing, statistical data analysis, uncertainty reporting).
- Missing `HI-HUMAN MODEL ENGINE` (Miller cognitive load, Ebbinghaus retention, bounded-rationality decision utility, multi-agent synthetic social diffusion simulations with anti-impersonation safeguards).
- Missing `HI-CIVIC ENGINE` (electoral allocation math — D'Hondt/Sainte-Laguë/IRV/FPTP, constitutional & public finance modeling, jurisdictional/date scoping, strict multi-viewpoint neutrality).

## 7. Universal Router, Verification Core, Manifests & Spec Docs (Parts 10, 11, 14, 15)
- Missing `HI-UNIVERSAL ROUTER` (selective activation of relevant specialists among `HI-01`..`HI-20`, never firing all 20 unnecessarily).
- Missing `HI-VERIFICATION CORE` (checksum & staleness audit, duplicate & conflict detection, math/citation verification gate).
- Missing 14 architectural/engine documentation specs and 6 machine-readable manifests (`source_registry.json`, `collection_status.json`, `dataset_manifest.json`, `model_manifest.json`, `specialist_registry.json`, `training_permissions.json`).
- Missing Neural Lab / Workspace UI panel for inspecting and executing the 20 specialist systems, Universal Router, Math/Science/Human/Civic engines, Verification Core, and Offline Mode toggle.

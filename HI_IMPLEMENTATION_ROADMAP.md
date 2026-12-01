# HI Implementation Roadmap (`HI_IMPLEMENTATION_ROADMAP.md`)

**Created:** 2026-11-20

## Incremental Execution Plan (Phases 1–12)

1. **Phase 1 — Codebase Audit & Baseline Verification (Completed):**
   - Document verified hardware (`2 vCPU`, `4.0 GiB RAM`, `0 GPU`, `756 GiB free`), existing modules, and missing components in `HI_PROJECT_AUDIT.md`, `HI_EXISTING_CAPABILITIES.md`, `HI_MISSING_COMPONENTS.md`, `HI_IMPLEMENTATION_ROADMAP.md`.
2. **Phase 2 & 3 — HI-UDA Resource Gates & Standardized `HI/KNOWLEDGE_VAULT/` Layers:**
   - Extend `vaultStorage.ts` and `acquisitionManager.ts` to maintain all 9 canonical Vault subdirectories (`ORIGINAL`, `EXTRACTED`, `STRUCTURED`, `EMBEDDINGS`, `KNOWLEDGE_GRAPH`, `SOURCE_REGISTRY`, `INDEX`, `BACKUPS`, `REPORTS`), enforce pre-download disk/memory/licence checks, default unknown licences to `trainingPermitted=false`, and generate machine-readable manifests.
3. **Phase 4 — Live Vault Acquisition, Extraction & Local Indexing:**
   - Run controlled test acquisition & extraction across permitted open repositories, build local BM25 + vector embedding indexes and `KnowledgeGraph`, and verify SHA-256 integrity.
4. **Phase 5 — `HI-NEURAL CORE` & Genuine Model Pretraining into `HI/MODEL/`:**
   - Implement `src/ecosystem/hiNeuralCore.ts` unifying the Pure-TS Transformer (`HINativeTransformerLM`), BPE tokenization (`1536`), embeddings/reranking, working memory, planning, MoE specialist gating, and self-evaluation. Execute corpus prep, tokenizer training, Stage 1–4 + Vault pretraining, and checkpoint resume verification into `HI/MODEL/` & `HI/TRAINING/`.
5. **Phase 6 — 20 Specialist Intelligence Systems (`HI-01` .. `HI-20`):**
   - Build `src/ecosystem/hiSpecialists.ts` defining all 20 independent specialist systems with domain knowledge stores, isolated per-specialist lexical+semantic indexes, domain classifiers, specialist reasoning tools, verification rules, self-tests, and inter-specialist collaboration protocol.
6. **Phase 7 — `HI-MATH ENGINE` & `HI-SCIENCE ENGINE`:**
   - Build `src/ecosystem/hiMathEngine.ts` (all 14 computational engines with exact/approx/estimate/conjecture/proof epistemic labels + automated unit test runner) and `src/ecosystem/hiScienceEngine.ts` (8-tier scientific evidence classification, equation/unit parser, statistical experiment analysis, hypothesis comparison).
7. **Phase 8 — `HI-HUMAN MODEL ENGINE` & `HI-CIVIC ENGINE`:**
   - Build `src/ecosystem/hiHumanModelEngine.ts` and `src/ecosystem/hiCivicEngine.ts` with rigorous guardrails, electoral/fiscal calculators, cognitive/social simulations, and multi-viewpoint neutrality.
8. **Phase 9 — `HI-UNIVERSAL ROUTER` & `HI-VERIFICATION CORE`:**
   - Build `src/ecosystem/hiUniversalRouter.ts` & `src/ecosystem/hiVerificationCore.ts`, exposing clean REST endpoints under `/api/ecosystem/*` and wiring selective specialist routing cleanly into HI.
9. **Phase 10 — `OFFLINE INTELLIGENCE MODE` & Isolation Proof:**
   - Build `src/ecosystem/offlineModeManager.ts` guarding external network fetches when offline mode is enabled, and verify core intelligence continues working offline via automated offline harness tests.
10. **Phase 11 & 12 — Full Verification, Live Evaluation, Machine Manifests & 14 Spec Deliverables:**
    - Execute automated end-to-end tests across all engines, UI tabs (in a non-disruptive Ecosystem Inspector integrated into HI), server restart persistence, update all 6 manifests (`source_registry.json`, `collection_status.json`, `dataset_manifest.json`, `model_manifest.json`, `specialist_registry.json`, `training_permissions.json`), and write all 14 deliverable specs + verified `HI_TESTING_REPORT.md`.

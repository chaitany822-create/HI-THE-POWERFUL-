# HI Universal Neural Intelligence Ecosystem — Master Architecture (`HI_MASTER_ARCHITECTURE.md`)

**Date:** 2026-11-20  
**Workspace Root:** `/app/applet`

---

## 1. System Philosophy & Architectural Boundaries

HI (Heuristic Intelligence) is a modular, locally operable, multi-engine computational intelligence platform designed so neural language modeling, isolated domain specialists, exact deterministic tools, offline knowledge retrieval, and output verification cooperate transparently without single-point fabrication.

### Core Architectural Guarantees
1. **Strict Separation of Memory vs. Computation:**
   - **Statistical Transformer Weights (`HI/MODEL/`):** Built from scratch in Pure TypeScript (`HINativeTransformerLM`, `Float32Array`, Causal RoPE Multi-Head Attention + Byte-Level BPE `1536` tokens). Never used as a substitute for exact math or encyclopedia lookup.
   - **Persistent Local Knowledge Vault (`HI/KNOWLEDGE_VAULT/`):** Stores authorized local documents, chunked TF-IDF + vector projections, and the cross-source Knowledge Graph on disk.
   - **Deterministic Engines (`src/ecosystem/`):** Mathematical exact & numerical computation (`HI-MATH ENGINE`), epistemic science evaluation (`HI-SCIENCE ENGINE`), synthetic cognitive/behavioral simulation (`HI-HUMAN MODEL ENGINE`), and civic/electoral/fiscal analysis (`HI-CIVIC ENGINE`).
2. **Gemini-Free Independent Ask AI:** All `/api/ask-ai/*` and `/api/gre/*` routes operate strictly on HI's native Transformer, deterministic calculator, and local Vault without external LLM fallback.
3. **Offline-First Operation Toggle (`ONLINE_ACQUISITION` vs `OFFLINE_INTELLIGENCE`):** Physically blocks outbound external HTTP calls via `OfflineModeBlockedError` (`HTTP 423`) when `OFFLINE_INTELLIGENCE` is active while keeping routing, search, specialists, and Transformer inference functional against local disk state.
4. **Honest Computational Disclosure:** HI Neural Core explicitly declares itself a computational neural-and-symbolic system without biological consciousness.

---

## 2. High-Level Topology

```
                        User / Client UI & REST API (/api/*)
                                         │
          ┌──────────────────────────────┼──────────────────────────────┐
          ▼                              ▼                              ▼
   HI Search 3.0                 HI Ask AI (Native)         HI Universal Router
  (HybridRetriever)             (askAiService.ts)         (hiUniversalRouter.ts)
          │                              │                              │
          └──────────┬───────────────────┴──────────────┬───────────────┘
                     ▼                                  ▼
         Offline Mode Guard                     HI-NEURAL CORE
   (ONLINE_ACQUISITION / OFFLINE)        (MoE Gate Top 1..4 + Working Memory)
          │                                             │
   [Blocked in Offline]                 ┌───────────────┴───────────────┐
          ▼                             ▼                               ▼
  External Web Connectors     20 Isolated Specialists      Optional Transformer Pass
  (Wiki, arXiv, OpenAlex,     (HI-01 .. HI-20 + local     (HI/MODEL Weights via
   Europe PMC, GitHub,         domain collections)         HINativeTransformerLM)
   World Bank, etc.)                    │
          │                             ▼
          │                  4 Deep Domain Engines
          │           (HI-MATH 14 | HI-SCIENCE | HI-HUMAN | HI-CIVIC)
          ▼                             │
   HI Knowledge Vault ◄─────────────────┤
  (9 Layers + Subjects)                 ▼
                              HI-VERIFICATION CORE
                      (Links, Conflicts, Staleness, Math Audit)
```

---

## 3. Codebase Module Map

| Layer | Module Path(s) | Responsibility |
| :--- | :--- | :--- |
| **Offline Guard** | `src/ecosystem/offlineModeManager.ts` | Isomorphic `ONLINE_ACQUISITION` / `OFFLINE_INTELLIGENCE` state guard + `HI/SYSTEM/offline_mode.json` adapter |
| **Universal Router** | `src/ecosystem/hiUniversalRouter.ts` | Sparse gating -> local Vault -> isolated specialists -> Transformer pass -> Verification audit |
| **Neural Core** | `src/ecosystem/hiNeuralCore.ts` | Top-`1..4` MoE softmax gating, entropy metric, task decomposition, TF cosine reranker, working memory |
| **20 Specialists** | `src/ecosystem/hiSpecialists.ts` | `HI-01 HI-SCIENCE` through `HI-20 HI-DECISION`, isolated collections, bound domain tools, 20 self-tests |
| **Deep Engines** | `src/ecosystem/hiMathEngine.ts`, `hiScienceEngine.ts`, `hiHumanModelEngine.ts`, `hiCivicEngine.ts` | 14 Math engines, 8 Scientific epistemic tiers, 5 Synthetic cognitive models, Electoral/Fiscal Civic tools |
| **Verification** | `src/ecosystem/hiVerificationCore.ts` | Canonical URL check, zero fabricated links check, numeric conflict detection, math cross-verification |
| **Knowledge Vault** | `src/server/knowledgeVault/*` | Resource registry, pre-download disk/RAM/quota & licence gates, acquisition, extractor, 9-layer disk sync, local BM25/vector index, Knowledge Graph |
| **Native Transformer** | `src/server/hiNativeTransformer.ts`, `hiNativeTrainingService.ts`, `hiTrainingCorpusPipeline.ts`, `hiNativeDataset1000.ts` | `1536`-vocab Byte-Level BPE, RoPE decoder Transformer, 4-stage CPU trainer + Vault neural pretraining |
| **Manifests & Tests** | `src/server/ecosystemManifests.ts` | Writes 6 live JSON manifests (`HI/MANIFESTS/*` + root) and runs `runComprehensiveEcosystemTests()` |
| **Backend Router & UI** | `src/server/engineApi.ts`, `src/components/EcosystemHubModal.tsx`, `src/services/aiEcosystemService.ts` | Express `/api/ecosystem/*` endpoints + interactive Ecosystem Hub modal UI |

---

## 4. Hardware & Runtime Profile

- **OS:** Linux x86_64
- **Compute:** `2 vCPU`, `4.0 GiB RAM`, `0 GPU` (CPU-only execution)
- **Storage:** Workspace local disk under `HI/` (`KNOWLEDGE_VAULT`, `MODEL`, `TRAINING`, `MANIFESTS`, `SYSTEM`)
- **Runtime:** Node.js `v22+` Pure TypeScript (`Float32Array`, `BigInt`, `decimal.js`); external Python libraries (`sympy`, `numpy`, `scipy`, `z3`, `torch`) are absent on host and replaced by zero-dependency Pure-TS implementations.

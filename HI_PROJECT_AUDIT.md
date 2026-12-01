# HI Project Audit (`HI_PROJECT_AUDIT.md`)

**Audit Date:** 2026-11-20  
**Workspace Root:** `/app/applet`

## 1. Runtime & Hardware Environment (Verified Live)
- **OS & Kernel:** `Linux localhost 4.19.0-gvisor #1 SMP x86_64 GNU/Linux`
- **CPU:** `2 vCPU` (`AMD`, AVX2/AVX-512 instruction flags available, no GPU accelerator)
- **GPUs:** `0` (`CUDA` / `MPS` unavailable)
- **Memory:** `4.0 GiB` total RAM, `~2.7 GiB` available/free, `0 B` swap
- **Disk:** `756 GiB` total capacity, `~756 GiB` free (`1%` used)
- **Node.js & Build Stack:** `Node v22.23.2`, `TypeScript 7.0.2`, `Vite 8.3.0`, `React 19.0.1`, `Express 4.21.2`, `tsx 4.21.0`
- **Core NPM Packages Installed:** `@google/genai 3.2.0` (isolated to optional external tools — NOT used in Ask AI), `decimal.js 10.6.0`, `cheerio 1.2.0`, `pdf-parse 2.4.5`, `jszip 3.10.2`, `codemirror 6.x`, `lucide-react`, `motion`.
- **Python Environment:** `python3 3.11.2` is installed, **but** `sympy`, `numpy`, `scipy`, `z3`, and `torch` are all **MISSING** (`ModuleNotFoundError`). Therefore all active production neural training, mathematical computation, scientific modeling, and Knowledge Vault pipelines run natively inside Pure TypeScript / Node.js (`Float32Array`, `BigInt`, `ExactDecimal`) without requiring absent external Python libraries.

## 2. Frontend & Backend Architecture Inspection
- **Frontend (`src/App.tsx`, `src/components/*`):**
  - Screens: `HomeWorkspace`, `TalkView` (Ask AI), Search & `DeepResearchView`, `HIDiscoveryWorkspace`, `HICodeView`, `LanguagesView`, `BenchmarkView`.
  - Modals/Studios: `HINeuralLabModal`, `KnowledgeVaultModal`, `KnowledgeGraphModal`, `MindMapModal`, `CrawlerModal`, `EvaluationModal`, `ChessModal`, `AlertsModal`, `VisualImaginationStudio`.
- **Backend (`server.ts`, `src/server/engineApi.ts`):**
  - Single Express server mounting Vite dev middleware on port `3000`.
  - Ask AI endpoints (`/api/ask-ai/*` and `/api/gre/*` when `askAiNativeOnly=true`) route strictly through `src/server/askAiService.ts` with zero Gemini API calls or fallbacks.

## 3. Stored Models, Weights, Datasets & Knowledge Repositories on Disk
- **`models/hi-llm/datasets/`:**
  - `train_800.json`, `val_100.json`, `test_100.json`, `hi_1000_manifest.json` (1,000 structured multi-turn examples across 11 categories).
- **`models/hi-llm/native-ts/` (Legacy 1024-vocab run from 2026-11-16):**
  - Checkpoints present on disk: `baseline-random`, `stage1-pretrain`, `stage1b-continued-pretrain`, `stage2-sft`, `stage3-reasoning` (`3,171,328` bytes each `weights.f32`), plus `tokenizer.json` (7.6 KB), `training_report.json`, `evaluation_12_areas.json`. Notice `stage4-dpo` and `evaluation_100_test.json` are missing in legacy folder.
- **`models/hi-llm/stage1-micro/hi_model.pt`:**
  - `15,986,477` bytes PyTorch artifact stored on disk (unusable in runtime right now because `torch` is not installed).
- **`HI/MODEL/` & `HI/TRAINING/`:**
  - Directories exist (`CHECKPOINTS/`, `CONFIG/`, `WEIGHTS/`, `TOKENIZER/`, `MODEL_METADATA/`, and 10 `HI/TRAINING/` folders) — currently **EMPTY** until rebuilt corpus & 1536-vocab Transformer training pipeline execute.
- **`HI/KNOWLEDGE_VAULT/`:**
  - Only `HI/KNOWLEDGE_VAULT/manifest.json` (`29,872` bytes, pre-populated source catalog metadata) exists; `raw/` and `extracted/` are currently **EMPTY** (`0` downloaded documents, `0` extracted chunks, `0` knowledge graph nodes on disk).

## 4. Identified Bugs & Structural Gaps
1. **Empty Knowledge Vault Storage:** Catalogue exists in `manifest.json`, but actual document acquisition & extraction have not run in the current workspace container; additionally `HI/KNOWLEDGE_VAULT/` lacks dedicated `ORIGINAL/`, `EXTRACTED/`, `STRUCTURED/`, `EMBEDDINGS/`, `KNOWLEDGE_GRAPH/`, `SOURCE_REGISTRY/`, `INDEX/`, `BACKUPS/`, `REPORTS/` layers.
2. **Ask AI Legacy Health Bug (`src/server/hiLLMClient.ts`):** Still checks PyTorch `hi_model.pt` / localhost `8765`, though `llmService.ts` & `askAiService.ts` now inspect `globalHINativeTrainer`.
3. **Unpopulated `HI/MODEL/` and `HI/TRAINING/`:** Legacy checkpoints sit only in `models/hi-llm/native-ts/` with `1024` vocab; updated `1536`-vocab multilingual model with Stage 1–4 + Vault pretraining has not yet been populated into `HI/MODEL/`.
4. **Missing 20 Specialist Systems (`HI-01` .. `HI-20`):** No isolated specialist engines, indexes, verification rules, or selective multi-specialist router exist yet.
5. **Incomplete Mathematical, Scientific, Human, Civic & Verification Engines:** Only basic BigInt arithmetic (`+,-,*,/,%,^,!`) exists in `src/gre/mathEngine.ts`; symbolic algebra, calculus, linear algebra, geometry, probability/statistics, number theory, logic, optimization, scientific tiering, human cognitive simulation, civic/electoral neutrality, and formal verification/offline test harnesses are absent.

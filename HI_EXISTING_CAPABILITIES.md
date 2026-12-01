# HI Existing Capabilities (`HI_EXISTING_CAPABILITIES.md`)

**Audit Date:** 2026-11-20

## 1. Search, Retrieval & Indexing Infrastructure
- **Inverted Index & BM25 (`src/engine/indexer/invertedIndex.ts`, `src/engine/ranking/bm25.ts`):** Stemmed tokenization, TF-IDF / BM25 scoring, seeded local corpus (`23` core docs), plus `CentralizedKnowledgeBase` (`src/engine/knowledge/knowledgeBase.ts`).
- **Hybrid Retriever (`src/engine/ir/hybridRetriever.ts`):** Merges keyword BM25 ranking with local vector similarity (`src/engine/semantic/embeddings.ts`) and external source connectors.
- **External Source Connectors (`src/engine/connectors/sourceConnectors.ts`, `src/server/searchIntegrations.ts`):** Live Wikipedia API, DuckDuckGo Instant Answer, OpenAlex, arXiv, GDELT News, and optional Google Custom Search.
- **Deep Research & Search Innovations (`src/engine/research/deepResearchEngine.ts`, `src/engine/innovations/*`):** Multi-step decomposition, connection discovery, temporal intelligence, truth reconstruction, and knowledge gap detection.

## 2. Independent Neural Language Model & Training Pipeline
- **Pure-TS Decoder-Only Transformer (`src/server/hiNativeTransformer.ts`):**
  - Pre-Norm LayerNorm, Rotary Positional Embeddings (RoPE), Causal Multi-Head Self-Attention, GELU Feed-Forward Networks, Residual Connections, Weight-Tied LM Head.
  - Custom Byte-Level BPE Tokenizer (`1536` target vocab, UTF-8 round-trip verification `verifyRoundTrip()`, orphan-byte decoding guard `decodeGenerated()`).
  - Resumable AdamW optimizer state persistence (`weights.f32`, `adam_state.f32`, `checkpoint.json`).
  - Analytical backpropagation verified against finite-difference numerical gradients (`verifyTransformerBackprop()`).
- **Training & Dataset Suite (`src/server/hiNativeDataset1000.ts`, `src/server/hiNativeDatasets.ts`, `src/server/hiNativeTrainingService.ts`, `src/server/hiTrainingCorpusPipeline.ts`):**
  - 1,000-example multi-turn verified corpus (`800 train / 100 val / 100 test` across 11 categories).
  - Multi-stage trainer (`pretrain`, `continued_pretrain`, `sft`, `reasoning`, `dpo`, `vault_pretrain`).

## 3. Existing Mathematical & Validation Primitives
- **Arbitrary-Precision Arithmetic (`src/gre/mathEngine.ts`):** `BigInt` integer ops (`+`, `-`, `*`, `/`, `%`, `^`, `!`), `decimal.js` (`256`-digit precision), scaled-BigInt percentages, and Euclidean division decomposition with inverse algebraic verification checks.
- **Pre-Display Response Validation & Auditing (`src/gre/responseValidator.ts`, `src/gre/qualityAuditor.ts`, `src/parda/pardaCore.ts`):** 7-point response repair, source-link enforcement, hallucinated-URL stripping, quality scoring, and claim verification (PARDA).

## 4. Knowledge Vault Code Infrastructure (Unpopulated at Audit Time)
- `src/server/knowledgeVault/sourceRegistry.ts`, `acquisitionManager.ts`, `documentExtractor.ts`, `vaultStorage.ts`, `knowledgeGraphEngine.ts`: Complete source catalogue metadata, licence-gating (`trainingPermitted`), SHA-256 deduplication, PDF/EPUB/HTML/XML/TXT/DOCX text extraction, 27 subject directories, and BM25 + vector chunk search index (awaiting live acquisition run in the current container).

## 5. Preserved Specialized Features
- **Ask AI Isolation (`src/server/askAiService.ts`):** Gemini-free pipeline in `TalkView` & `HomeWorkspace` combining session memory, exact math, Local Vault search, and `HINativeTransformerLM`.
- **HI Studio Tools (`HICodeView`, `LanguagesView`, `HIDiscoveryWorkspace`, `VisualImaginationStudio`, `hiNativeMicroDiff.ts`, `BenchmarkView`).**

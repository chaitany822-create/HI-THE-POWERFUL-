# HI Neural Foundation (`HI-NEURAL CORE` & `HINativeTransformerLM`)

## 1. Dual-Layer Neural Architecture
HI's neural foundation operates without any commercial LLM APIs, Gemini dependencies, or externally downloaded weights. It integrates two tightly coupled subsystems:
1. **`HI-NEURAL CORE` (`src/ecosystem/hiNeuralCore.ts`):** The shared cognitive orchestration layer providing sparse MoE gating across the 20 specialist systems (`HI-01`..`HI-20`), working-memory tracking, task decomposition, sparse TF-cosine passage reranking, conversational follow-up resolution (`ContextManager`), and a typed `NeuralInferenceHook` connecting directly to local Transformer weights.
2. **Pure-TypeScript Causal Decoder-Only Transformer (`src/server/hiNativeTransformer.ts`):** An independently implemented GPT-style Transformer (`HINativeTransformerLM`) with a custom Byte-Level BPE tokenizer (`HINativeTokenizer`), RoPE / learned positional encodings, Pre-Norm LayerNorm, Causal Multi-Head Self-Attention, GELU MLP, analytical backpropagation (verified against finite-difference gradients), AdamW optimizer, cosine LR scheduler, and binary `Float32Array` checkpoint serialization.

---

## 2. Custom Byte-Level BPE Tokenizer (`HINativeTokenizer`)
- **Base Alphabet:** 7 special control tokens (`<|pad|>`, `<|bos|>`, `<|eos|>`, `<|sys|>`, `<|user|>`, `<|hi|>`, `<|sep|>`) + all 256 byte values (`0..255`), guaranteeing **0 `<unk>` tokens** across arbitrary UTF-8 scripts (English, Hindi/Devanagari, Gujarati, mathematical Unicode, code symbols).
- **Vocabulary & Merges:** Trained from scratch strictly on the leak-free training corpus (`vocabSize = 1536`, `1273` learned BPE merges).
- **Round-Trip Verification:** `tok.verifyRoundTrip()` tests lossless encode/decode across 6 multi-script probes (Latin, Devanagari, Gujarati, LaTeX/math equations, JSON, and TypeScript/Python code) and blocks training if `allPassed !== true`.

---

## 3. Model Scale Presets & Exact Weight Layout
All weights initialize from deterministic Mulberry32 PRNG + Box-Muller Gaussian `N(0, 0.02)` with residual scaling and weight-tied token embeddings + LM head:

| Preset ID | Label | `vocabSize` | `dModel` | `nLayers` | `nHeads` | `dFf` | `maxSeqLen` | Pos Enc | Target Host Profile |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| `nano` | `HI-Nano-484K` | 1536 | 96 | 3 | 3 | 256 | 64 | RoPE | Rapid smoke-tests / low RAM |
| `micro` | `HI-Micro-858K` | 1536 | 128 | 4 | 4 | 384 | 72 | RoPE | Default balanced 2-vCPU runtime |
| `small` | `HI-Small-2.7M` | 1536 | 192 | 6 | 6 | 512 | 96 | RoPE | Deeper CPU / higher RAM budgets |

---

## 4. `HI-NEURAL CORE` Routing & Reranking Mechanics
- **MoE Sparse Gating (`gateSpecialists(query, maxActive = 4)`):** Scores all 20 specialist definitions via `scoreSpecialistDomainMatch(spec, query)`, filters to the primary match plus at most 3 high-signal secondary matches (`rawScore >= 1.2` or `>= max(0.8, 0.42 * topRaw)`), normalizes weights via softmax, computes routing gate entropy `H = -Σ p log₂(p)`, and logs selected IDs into a 24-entry `workingMemoryRing`.
- **Cross-Disciplinary Tuple Constraints:** Explicitly activates coherent interdisciplinary tuples (e.g., `"quantum computing"` routes across `HI-03 HI-PHYSICS`, `HI-07 HI-COMPUTER`, `HI-02 HI-MATHEMATICS`, and `HI-08 HI-AI`).
- **Passage Reranker (`rerankPassages`):** Computes stopword-filtered TF cosine similarity between the user query and each local Knowledge Vault snippet before synthesis.
- **Persistent Model Storage Layout (`HI/MODEL/`):**
  - `CONFIG/` — JSON hyperparameter config
  - `WEIGHTS/` & `CHECKPOINTS/` — `weights.f32`, `adam_state.f32`, `checkpoint.json`
  - `TOKENIZER/` — `tokenizer.json`
  - `MODEL_METADATA/` — `model_manifest.json` & training lineage

---

## 5. Non-Conscious Computational Disclosure & Hardware Limits
Every diagnostic payload from `HI-NEURAL CORE` embeds an explicit `computationalDisclosure`:
> *HI Neural Core is a computational neural-and-symbolic software engine executing statistical Transformer inference alongside deterministic tools; it is not conscious, has no biological mind, and strictly relies on verified local retrieval for encyclopedic facts.*

Additionally, `HI-Micro-Native` executes in pure Node.js CPU `Float32Array` loops (~858K parameters, 72-token context) without GPU/CUDA kernels; deterministic exact arithmetic, SI physics calculations, and factual encyclopedia lookup are therefore delegated to specialized symbolic engines and verified local Vault storage rather than relying solely on sub-million-parameter CPU weights.

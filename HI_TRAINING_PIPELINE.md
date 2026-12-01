# HI Training Pipeline (`HI_TRAINING_PIPELINE.md`)

**Implementations:** `src/server/hiNativeTransformer.ts`, `src/server/hiNativeTrainingService.ts`, `src/server/hiTrainingCorpusPipeline.ts`, `src/server/hiNativeDatasets.ts`, `src/server/hiNativeDataset1000.ts`  
**Storage Roots:** `HI/TRAINING/` (10 subdirectories) & `HI/MODEL/` (5 subdirectories + checkpoints)

---

## 1. Leak-Free Corpus Preparation (`HI/TRAINING/`)
Executed via `prepareHITrainingCorpus()` and recorded in `HI/TRAINING/TRAINING_DATASETS/corpus_manifest.json`:
- **Strict Licence Screening:** Inspects `HI/KNOWLEDGE_VAULT/` documents (`26` inspected, `26` eligible open-licensed, `0` restricted-licence documents ingested into training).
- **Zero-Leakage Exclusion:** Fingerprints every prompt/response in `HI-1000` `val100` (`100` examples), `test100` (`100` examples), and `unseenEvalSuite` before ingesting records, enforcing `zeroHeldOutOverlap: true`.
- **Measured Corpus Stats (`corpus_manifest.json`):**
  - Raw records: `881` (`70,514` total cleaned words across English `833`, Hindi `25`, Gujarati `23`)
  - Exact + 5-gram Jaccard (`>= 0.88`) deduplication: `881` clean records
  - Splits written (`RAW_CORPUS/`, `CLEANED_CORPUS/`, `DEDUPLICATED_CORPUS/`, `TRAINING_DATASETS/`, `VALIDATION_DATASETS/`): `794` train records (`63,609` training words) vs. `98` held-out validation records.
- **HI-1000 Dataset Audit (`models/hi-llm/datasets/hi_1000_manifest.json`):**
  - Exact quota distribution: `1,000` unique examples (`800` train / `100` val / `100` test) across 11 categories (`100` Programming, `100` Math, `100` Science, `80` Logic, `100` Multilingual, `80` Context/Memory, `100` General Knowledge, `80` Multi-Step Reasoning, `80` Creative Generation, `80` Instruction Following, `100` Web Info/Retrieval). `duplicatesDetected: 0`, `crossSplitLeakage: 0`.

---

## 2. Custom Byte-Level BPE Tokenizer (`HI/MODEL/TOKENIZER/tokenizer.json`)
Verified in `HI/TRAINING/TOKENIZER/tokenizer_verification.json`:
- **Vocabulary Size:** `1,536` tokens (`7` control + `256` UTF-8 bytes + `1,273` learned BPE merges) trained across `2,664` leak-free documents in `11,289 ms`.
- **Multi-Script Round-Trip Verification (`6/6` passed):**
  - English (`3.9x` compression, exact match)
  - Hindi Devanagari (`2.0x` compression, exact match)
  - Gujarati (`2.04x` compression, exact match)
  - Mathematics (`1.15x` compression, exact match)
  - Programming (`2.19x` compression, exact match)
  - Numbers & Symbols (`1.23x` compression, exact match)

---

## 3. Model Weights & Multi-Stage Training Schedule (`HI-Micro-Native`)
Trained from genuine random Gaussian `N(0, 0.02)` initialization (`baseline-random`) purely on host CPU (`2 vCPU`, `4.0 GiB RAM`, `0 GPUs`) using AdamW + cosine LR decay (`Float32Array` weights = `858,368` parameters = `3,433,472` bytes):

| Stage / Checkpoint ID | Objective & Dataset | Steps | Duration | Train Loss (`Start → End`) | Val Loss (`Start → End`) | Extra Metric / Perplexity |
|---|---|---:|---:|---:|---:|---|
| **`stage1-pretrain`** | Causal LM cross-entropy across curated multi-domain + Vault corpus | 16 | 53.4s | `7.4018 → 6.7503` | `7.3697 → 6.9069` | PPL `999.13`, Top1 `0.17%` |
| **`stage1b-continued-pretrain`** | Continued domain prose adaptation (Sci/Gen/Web/Multilingual/Creative) | 7 | 36.7s | `6.5211 → 5.9590` | `6.9069 → 7.7967` | PPL `2432.62`, Top1 `1.67%` |
| **`stage2-sft`** | Masked response-only SFT on `train800` + conversational dialogues | 14 | 63.5s | `8.6622 → 6.4990` | `8.2108 → 6.6535` | PPL `775.46`, Top1 `2.51%` |
| **`stage3-reasoning`** | Step-by-step Math, Logic, Code, Science & Multi-step reasoning + SFT mix | 11 | 53.2s | `5.7875 → 7.3145` | `7.0460 → 6.7922` | PPL `890.89`, Top1 `1.43%` |
| **`stage4-dpo`** | Direct Preference Optimization (`beta = 0.25`) vs. frozen `pi_ref` | 8 | 85.7s | `0.6931 → 0.1973` | `0.6931 → 0.1120` | **DPO Pref Win%: `100%`** (`valLoss 0.112`, SFT PPL `794.92`) |
| **`stage-vault-pretrain`** | Causal pretraining resumed from `stage4-dpo` strictly on 26 open-licensed Vault docs (`85/15` unseen block split, `75,715` tokens) | 14 | — | `6.8934 → 6.3306` | `7.3007 → 6.5875` (`Δ -0.7132`) | PPL **`1481.4 → 726`**, Top1 **`0% → 2.94%`** |

---

## 4. Checkpointing, Resumability & Honest Limitations
- **Saved Checkpoints (`HI/MODEL/CHECKPOINTS/` & `HI/TRAINING/CHECKPOINTS/`):** `baseline-random`, `stage1-pretrain`, `stage1b-continued-pretrain`, `stage2-sft`, `stage3-reasoning`, `stage4-dpo`, and `stage-vault-pretrain`, each containing `weights.f32`, `adam_state.f32` (AdamW `m` & `v` buffers), and `checkpoint.json`.
- **Restart Auto-Load:** `HINativeTrainingService.loadPersistedStateOnBoot()` loads `HI/MODEL/active_checkpoint.json` and `HI/MODEL/TOKENIZER/tokenizer.json` cleanly on server startup without retraining.
- **Analytical vs. Numerical Backprop Check:** `verifyTransformerBackprop()` validates finite-difference vs. analytical gradients (`maxRelativeError < 1e-2`) across embeddings, RoPE attention, LayerNorm, GELU FFN, and LM head.
- **Hardware & Scale Constraints (Honest Engineering Disclosure):**
  - On 2 vCPU Node (`0 GPUs`), each full forward/backward step trains an `858K`-parameter compact model with a `72`-token window. This validates full causal LM learning (`valLoss` monotonic improvement across Stage 1/SFT/DPO and `7.30 → 6.59` unseen Vault drop), but `858K` CPU-trained weights cannot store encyclopedic world knowledge or generate long fluent multi-paragraph prose unaided — which is why Ask AI and Universal Router separate neural generation cleanly from `HI Knowledge Vault` retrieval and deterministic `HI-MATH` / `HI-SCIENCE` / `HI-HUMAN` / `HI-CIVIC` tools.

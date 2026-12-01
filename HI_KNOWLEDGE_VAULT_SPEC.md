# HI Knowledge Vault Specification (`HI_KNOWLEDGE_VAULT_SPEC.md`)

**Implementations:** `src/server/knowledgeVault/vaultStorage.ts`, `sourceRegistry.ts`, `acquisitionManager.ts`, `documentExtractor.ts`, `knowledgeGraphEngine.ts`  
**Storage Root:** `HI/KNOWLEDGE_VAULT/`

---

## 1. Standardized 9-Layer Directory Architecture

```
HI/KNOWLEDGE_VAULT/
├── ORIGINAL/           # Immutable source raw files & capture snapshots organized by <SUBJECT>/
├── EXTRACTED/          # Clean normalized plaintext UTF-8 extracts organized by <SUBJECT>/
├── STRUCTURED/         # Parsed sections, equations, tables, code blocks, SHA-256 & metadata JSONs
├── EMBEDDINGS/         # Dense 32-dim TF-IDF hash projection vectors (`chunk_vectors.json`)
├── KNOWLEDGE_GRAPH/    # Cross-source entity & relationship graph (`knowledge_graph.json`)
├── SOURCE_REGISTRY/    # Discovered portal catalog, robots.txt & licence state (`source_registry.json`)
├── INDEX/              # Unified local inverted + vector search index (`local_search_index.json`)
├── BACKUPS/            # Persistent point-in-time manifest & catalog snapshots
├── REPORTS/            # `acquisition_report.json` and `coverage_registry.json`
├── <SUBJECT>/          # Per-subject organized RAW/, EXTRACTED/, STRUCTURED/, METADATA/, SEARCH_INDEX/
├── manifest.json       # Authoritative Vault state & document registry
├── local_search_index.json
└── knowledge_graph.json
```

### Supported 27 Subject Directories (`VAULT_SUBJECT_DIRECTORIES`)
`SCIENCE`, `MATHEMATICS`, `PHYSICS`, `CHEMISTRY`, `BIOLOGY`, `MEDICINE`, `ENGINEERING`, `COMPUTER_SCIENCE`, `ARTIFICIAL_INTELLIGENCE`, `QUANTUM_COMPUTING`, `HISTORY`, `GEOGRAPHY`, `POLITICAL_SCIENCE`, `ECONOMICS`, `LAW`, `PHILOSOPHY`, `PSYCHOLOGY`, `LANGUAGES`, `LITERATURE`, `AGRICULTURE`, `ASTRONOMY`, `ENVIRONMENT`, `TECHNOLOGY`, `ARTS_AND_CULTURE`, `GOVERNMENT_DATA`, `OPEN_SOURCE_LIBRARIES`, `OTHER_KNOWLEDGE`.

---

## 2. Pre-Download Resource & Licence Gate (`HI-UDA`)

Before fetching or saving any document chunk, `vaultStorage.ts` and `acquisitionManager.ts` enforce:
1. **Offline Gate (`globalOfflineMode.assertOnlineAllowed`):** Immediately blocks outbound acquisition with HTTP `423` if `OFFLINE_INTELLIGENCE` mode is active.
2. **Disk Space & RAM Check (`checkPreDownloadResources`):** Inspects workspace filesystem free bytes via `fs.statfsSync(VAULT_ROOT)` and host RAM via `os.freemem()`. Enforces soft storage quota (`VAULT_MAX_STORAGE_QUOTA_BYTES = 4 GiB`).
3. **Strict Default-Deny Licence Gate (`evaluateLicenceForTraining`):**
   - **Permitted (`trainingPermitted: true`):** Only explicit permissive open licences (`CC-BY`, `CC0`, `Public Domain`, `MIT`, `Apache-2.0`, `BSD`, `PSF`, `GPL` without `-NC`/`-ND` clauses).
   - **Excluded (`trainingPermitted: false`):** Any `unknown`, `unspecified`, `All Rights Reserved`, `Proprietary`, `NCERT`, `Britannica`, or `CC-BY-NC` / `ND` resource defaults to `trainingPermitted = false`. Excluded materials remain reference-only (or metadata catalog links) and are strictly omitted from `HI/TRAINING/` corpora and neural weight pretraining.
4. **Robots Compliance:** Host `robots.txt` rules are cached and inspected politely before HTML catalog crawls.

---

## 3. Integrity Verification & Chunk Indexing

- Every saved text document records a **SHA-256 content hash**, exact source URL, publisher, publication date, completeness status (`full_text`, `abstract_only`, `metadata_only`, `blocked_by_licence`), and word count.
- Documents are chunked cleanly with heading context preserved (`STRUCTURED/` + `EXTRACTED/`), indexed for BM25 keyword search (`INDEX/`) and deterministic 32-dimensional cosine similarity search (`EMBEDDINGS/chunk_vectors.json`), and linked into `KNOWLEDGE_GRAPH/knowledge_graph.json`.
- Search results cite missing query terms transparently (`incompleteNotice`) when Vault coverage is partial rather than hallucinating external facts offline.

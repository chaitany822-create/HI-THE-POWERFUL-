# HI Data Acquisition Guide (HI-UDA Compliance Specification)

## 1. Purpose & Legal-First Acquisition Doctrine
The HI Universal Data Acquisition (HI-UDA) subsystem governs all external web, API, textbook, scholarly, and governmental data ingestion into `HI/KNOWLEDGE_VAULT/`. It is engineered on three non-negotiable invariants:
1. **Default-Deny Licence Gate:** No document enters neural weight pre-training (`trainingPermitted: true`) unless an explicit, machine-verifiable permissive licence is present. Unknown, ambiguous, `CC-BY-NC`, `ND`, proprietary, NCERT copyright, and Britannica portals default strictly to `trainingPermitted: false`.
2. **Pre-Download Resource Guardrails:** Every fetch executes `checkPreDownloadResources()` before opening an HTTP body stream, preventing host exhaustion or partial disk corruption.
3. **Physical Offline Isolation:** Every acquisition connector (`fetchContentForCatalogItem()`, `discoverResourcesLive()`, `sourceConnectors.ts`, `searchIntegrations.ts`) invokes `globalOfflineMode.assertOnlineAllowed(...)` and fails closed with HTTP `423 Locked` (`OFFLINE_MODE_NETWORK_BLOCKED`) whenever `OFFLINE_INTELLIGENCE` mode is active.

---

## 2. Pre-Download Resource & Licence Gate (`src/server/knowledgeVault/vaultStorage.ts`)

Before downloading any catalog item, `checkPreDownloadResources()` checks:
| Gate Check | Threshold / Rule | Failure Action |
|---|---|---|
| **Free Disk Space** | `freeDiskBytes >= max(128 MiB, 2 × estimatedBytes)` | Aborts download cleanly (`permittedToDownload = false`) |
| **Vault Soft Quota** | `currentVaultBytes + estimatedBytes <= 4 GiB` (`VAULT_MAX_STORAGE_QUOTA_BYTES = 4,294,967,296 B`) | Prevents workspace bloat; logs warning |
| **Free Host RAM** | `os.freemem() >= 96 MiB` | Defers acquisition to avoid host OOM |
| **Licence Whitelist** | Matches `/cc[- ]by/i` (without `nc`/`nd`), `/cc0/i`, `Public Domain`, `MIT`, `Apache-2`, `BSD`, `PSF`, `GPL` | All others (including empty/unknown/NCERT/NC/ND) set `trainingPermitted = false` |
| **Explicit Override** | `explicitFlag === false` overrides any pattern match | Excludes item from neural training (`Path B`) |

---

## 3. Polite Fetching, Robots Compliance & Offline Guard (`src/server/knowledgeVault/acquisitionManager.ts`)

1. **Identity Header:** Every outbound request declares `User-Agent: HI-Universal-Knowledge-Vault/3.0 (+https://hi-engine.internal; Educational Research & Verification)`.
2. **Host Politeness Throttle:** Per-host timestamp map enforces at least **350 ms** between requests to the same hostname.
3. **Robots Exclusion Check:** Direct HTML, PDF, EPUB, and DOCX downloads verify `checkHostRobotsAllowed(url)` against the remote origin's `robots.txt` prior to retrieval.
4. **Concurrency & Retry Policy:** Managed async worker pool (3 workers default) with 12s `AbortSignal.timeout` and up to 2 attempts with 500ms backoff (failing immediately on non-429 4xx HTTP responses).
5. **SHA-256 Deduplication:** Content hashes are checked against the Vault manifest before disk persistence so identical articles or mirrors are not duplicated.

---

## 4. Multi-Format Extraction & Honest OCR Telemetry (`src/server/knowledgeVault/documentExtractor.ts`)

Supported native digital formats:
- **HTML / XHTML:** Parsed cleanly with `cheerio`, preserving titles, hierarchical headings, paragraphs, code blocks, lists, definitions, and tables while stripping navigation/script boilerplate.
- **Born-Digital PDF / EPUB / DOCX:** Parsed structurally for text streams, headings, and metadata.
- **APIs & Structured Data (JSON / XML / Europe PMC / arXiv / MediaWiki / World Bank / GitHub RAW / Markdown):** Normalized directly into clean Markdown/text plus structured JSON metadata.
- **Scanned Image-Only PDF Limitation:** `ocrAvailable: false` is explicitly reported in `acquisition_report.json` because Tesseract is not installed in the host runtime. Scanned/image-only PDFs are flagged `completeness: "needs_ocr"` rather than silently dropped or falsely marked complete.

---

## 5. Dual Canonical & Subject-Partitioned Disk Layout

Every ingested item is persisted across:
1. **9 Canonical Pipeline Layers (`HI/KNOWLEDGE_VAULT/`):**
   `ORIGINAL/`, `EXTRACTED/`, `STRUCTURED/`, `EMBEDDINGS/`, `KNOWLEDGE_GRAPH/`, `SOURCE_REGISTRY/`, `INDEX/`, `BACKUPS/`, `REPORTS/`.
2. **27 Subject Directories (`HI/KNOWLEDGE_VAULT/<SUBJECT>/`):**
   Separate folders per discipline (`SCIENCE`, `MATHEMATICS`, `PHYSICS`, `CHEMISTRY`, `BIOLOGY`, `MEDICINE`, `ENGINEERING`, `COMPUTER_SCIENCE`, `ARTIFICIAL_INTELLIGENCE`, `QUANTUM_COMPUTING`, `HISTORY`, `GEOGRAPHY`, `POLITICAL_SCIENCE`, `ECONOMICS`, `LAW`, `PHILOSOPHY`, `PSYCHOLOGY`, `LANGUAGES`, `LITERATURE`, `AGRICULTURE`, `ASTRONOMY`, `ENVIRONMENT`, `TECHNOLOGY`, `ARTS_AND_CULTURE`, `GOVERNMENT_DATA`, `OPEN_SOURCE_LIBRARIES`, `OTHER_KNOWLEDGE`) prevent mixing unrelated domains into monolithic files.

---

## 6. Live Measured Acquisition Telemetry (Current Run)

From `HI/KNOWLEDGE_VAULT/REPORTS/acquisition_report.json` and `coverage_registry.json`:
- **Known Registered Repositories:** 35 across 7 knowledge domains (`encyclopedic`, `open_books`, `scientific_research`, `programming_tech`, `ai_ml_quantum`, `gov_intl_data`, `ncert_education`)
- **Live-Discovered Accessible Repositories:** 30
- **Restricted / Non-Trainable Collections Tracked:** 10 (e.g., NCERT copyrighted textbooks, Encyclopaedia Britannica)
- **Catalog Items Identified:** 84 (78 open-licensed accessible, 6 failed/restricted)
- **Documents Acquired, Extracted & Saved:** **26** across **26/27 subject directories**
- **Verified Complete Extractions:** **25 / 26** (`MEDICINE` stub had 41 words and was honestly flagged `incomplete: 1`)
- **Total Extracted Words:** **143,713 words**
- **Total Raw + Extracted Disk Usage:** **2,963,922 bytes (2.827 MB)**
- **Indexed Search Chunks (`HI/KNOWLEDGE_VAULT/INDEX/`):** **663 chunks** (TF-IDF + BM25 + dense hashed bigram vectors)
- **Knowledge Graph Built:** **253 concepts**, **801 evidence-backed edges**, **32 cross-source concepts**

---

## 7. API Endpoints for Operators
- `POST /api/vault/discover` — Discover catalog items across all subjects (`{ allSubjects: true }`)
- `POST /api/vault/acquire` — Enqueue & download open-licensed documents (`{ allSubjects: true, maxDocs: 24 }`)
- `POST /api/vault/graph/build` — Rebuild cross-source concept graph
- `POST /api/vault/local-search` — Execute strictly offline BM25 + semantic vector retrieval over the local Vault index
- `GET /api/vault/status` — Inspect live Vault coverage, subject breakdown, and licence compliance audit

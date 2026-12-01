# HI Offline-First Operation Specification (`HI_OFFLINE_OPERATION.md`)

**Implementation:** `src/ecosystem/offlineModeManager.ts`, `src/server/knowledgeVault/vaultStorage.ts`, `src/server/engineApi.ts`  
**Persisted State Path:** `HI/SYSTEM/offline_mode.json`

---

## 1. Dual Operation Modes

HI operates in one of two explicit, operator-controllable execution modes persisted to `HI/SYSTEM/offline_mode.json`:

1. **`ONLINE_ACQUISITION` (Acquisition & Live Federation Permitted):**
   - Permits authorized Knowledge Vault discovery (`/api/vault/discover`) and acquisition (`/api/vault/acquire`).
   - Permits live web/scholarly search connectors (`Wikipedia`, `arXiv`, `OpenAlex`, `Crossref`, `PubMed`, `Semantic Scholar`, `GDELT`, `Wikimedia`, `DuckDuckGo`, optional `Google Custom Search`).
2. **`OFFLINE_INTELLIGENCE` (Strict Air-Gapped Local Execution):**
   - Physically intercepts and blocks outbound HTTP requests at the guard layer via `globalOfflineMode.assertOnlineAllowed(operation, target)`, throwing `OfflineModeBlockedError` (`code: 'OFFLINE_MODE_NETWORK_BLOCKED'`, `HTTP 423 Locked`).
   - Logs every blocked attempt (`timestamp`, `operation`, `target`) inside `HI/SYSTEM/offline_mode.json`.
   - Continues operating all core intelligence pipelines purely from local disk storage.

---

## 2. Outbound Network Points Guarded

- `src/server/knowledgeVault/sourceRegistry.ts`: `checkHostRobotsAllowed()`, `discoverResourcesLive()`
- `src/server/knowledgeVault/acquisitionManager.ts`: `startAcquisition()`, per-item `fetchContent()`
- `src/engine/connectors/sourceConnectors.ts`:
  - `searchWikipediaDetailed()`
  - `getWikipediaArticle()`
  - `searchImagesDetailed()`
  - `searchCrossrefDetailed()`
  - `searchOpenAlexDetailed()`
  - `searchArXivDetailed()`
  - `searchNewsDetailed()`
  - `searchSemanticScholarDetailed()`
  - `searchPubMedDetailed()`
  - `searchVideosDetailed()`
  - `searchOpenWebDetailed()`
- `src/server/searchIntegrations.ts`:
  - `GoogleCustomSearchProvider.search()`
  - `GeminiGoogleSearchGroundingProvider.search()`

---

## 3. Subsystems Verified Functional in `OFFLINE_INTELLIGENCE` Mode

| Subsystem | Data Source When Offline | Endpoint / Module |
| :--- | :--- | :--- |
| **Ask AI (`HI` Native)** | Local `HI/MODEL/` weights + Exact Math + Local Vault BM25/Vector + KG | `POST /api/ask-ai/generate`, `/api/ask-ai/stream` |
| **HI Universal Router** | Local Vault passages + Sparse MoE Gate (`1..4` specialists) + Transformer pass + Verification Core | `POST /api/ecosystem/route` |
| **All 20 Specialists** | Isolated domain collections + scoped local Vault documents + deterministic tools | `POST /api/ecosystem/specialists/:id/query` |
| **Hybrid Search (`/api/search`)** | Automatically skips external connectors (`offline_mode_isolation` diagnostic) and ranks `HI Local Index` + `HI Knowledge Vault` | `POST /api/search`, `POST /api/vault/local-search` |
| **Deep Domain Engines** | Pure-TypeScript local compute (`14` Math, `8` Science tiers, `5` Human simulations, `Civic` electoral/budget) | `POST /api/ecosystem/{math,science,human,civic}/*` |
| **Deep Research (`/api/search/deep-research`)** | Automatically skips DuckDuckGo online fetch when `isOffline()` and synthesizes from Local Vault & Index | `POST /api/search/deep-research` |

---

## 4. Operator Mode Switching API

- **Inspect current mode & blocked counter:** `GET /api/ecosystem/status`
- **Switch mode:**
  ```json
  POST /api/ecosystem/offline-mode
  {
    "mode": "OFFLINE_INTELLIGENCE",
    "reason": "Strict local offline verification"
  }
  ```
- **Restore online acquisition:** Switch `"mode": "ONLINE_ACQUISITION"`.
- Verified live by the automated `offlineIsolationTest` inside `POST /api/ecosystem/test-all` (switches to `OFFLINE_INTELLIGENCE`, proves `acquisitionManager` throws `OfflineModeBlockedError`, proves local router solves math + science queries offline, then restores the previous mode cleanly).

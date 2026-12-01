# HI 20 Specialised Intelligence Systems (`HI_20_SPECIALIST_SYSTEMS.md`)

**Source Implementation:** `src/ecosystem/hiSpecialists.ts`  
**Machine Manifest:** `HI/MANIFESTS/specialist_registry.json` (`specialist_registry.json`)

---

## 1. Architectural Design Per Specialist

Every specialist (`HI-01` through `HI-20`) operates as an independent modular domain agent rather than an ungrounded prompt template:
1. **Domain Classifier & Triggers:** Keyword list + compiled regex trigger scored by `scoreSpecialistDomainMatch(spec, query)`.
2. **Isolated Knowledge Collection & Scoped Vault Indexing:** Combines curated verified canonical items with strictly scoped documents matching `spec.vaultSubjectDirs` from `HI/KNOWLEDGE_VAULT/`, ranked locally via BM25-style overlap + title boost.
3. **Bound Reasoning Tools:** Routes execution to `HI-MATH ENGINE`, `HI-SCIENCE ENGINE`, `HI-HUMAN MODEL ENGINE`, `HI-CIVIC ENGINE`, or technical verifiers.
4. **Epistemic & Safety Verification Rules:** Explicitly enforced domain rules and boundary disclaimers (e.g., biomedical non-clinical caution on `HI-10`, anti-impersonation/synthetic guardrail on `HI-11`/`HI-16`, anti-persuasion neutrality on `HI-12`/`HI-15`).
5. **Offline Operability:** All 20 systems carry `offlineReady: true` and execute fully offline.
6. **Sparse MoE Collaboration:** `HI-NEURAL CORE` selects only `1..4` domain-relevant specialists per query (`maxActive <= 4`), avoiding wasteful blind broadcasting to all 20 systems.

---

## 2. Directory of All 20 Specialist Systems

| ID | Code Name | Domain Focus | Vault Subject Scopes | Bound Deterministic Tool |
| :--- | :--- | :--- | :--- | :--- |
| `HI-01` | `HI-SCIENCE` | Empirical scientific method & verification | `SCIENCE`, `ENVIRONMENT`, `AGRICULTURE` | `hiScienceEngine.analyzeScientificText` |
| `HI-02` | `HI-MATHEMATICS` | Pure & applied mathematics, proofs, exact algebra | `MATHEMATICS`, `OPEN_SOURCE_LIBRARIES` | `hiMathEngine.dispatchMathQuery` (14 engines) |
| `HI-03` | `HI-PHYSICS` | Classical mechanics, quantum, thermo, astrophysics | `PHYSICS`, `QUANTUM_COMPUTING` | `hiScienceEngine.computePhysicalFormula` |
| `HI-04` | `HI-CHEMISTRY` | Thermodynamics, kinetics, bonding, stoichiometry | `CHEMISTRY` | `hiScienceEngine.computePhysicalFormula(ideal_gas_p)` |
| `HI-05` | `HI-BIOLOGY` | Cell biology, genetics, evolution, ecology | `BIOLOGY`, `ENVIRONMENT`, `AGRICULTURE` | `hiScienceEngine.analyzeScientificText` |
| `HI-06` | `HI-ASTRONOMY` | Cosmology, astrophysics, planetary science | `ASTRONOMY`, `PHYSICS` | `hiScienceEngine.analyzeScientificText` |
| `HI-07` | `HI-COMPUTER` | Algorithms, data structures, compilers, systems | `COMPUTER_SCIENCE`, `TECHNOLOGY`, `OPEN_SOURCE_LIBRARIES` | `hiMathEngine.dijkstraShortestPath` |
| `HI-08` | `HI-AI` | Neural architectures, tokenizers, BPE, alignment | `ARTIFICIAL_INTELLIGENCE`, `QUANTUM_COMPUTING` | `hiMathEngine.computeDescriptiveStatistics` |
| `HI-09` | `HI-ENGINEERING` | Control theory, circuits, structures, tolerances | `ENGINEERING`, `TECHNOLOGY` | `hiMathEngine.optimizeGoldenSection1D` |
| `HI-10` | `HI-MEDICAL` | Biomedical knowledge, clinical trials, public health | `MEDICINE`, `BIOLOGY` | `hiScienceEngine.extractExperimentalMetadata` |
| `HI-11` | `HI-HUMAN` | Cognitive modeling, spaced repetition, human factors | `PSYCHOLOGY`, `OTHER_KNOWLEDGE` | `hiHumanModelEngine.runHumanModelSimulation` |
| `HI-12` | `HI-CIVIC` | Constitutional governance, electoral math, public policy | `POLITICAL_SCIENCE`, `LAW`, `GOVERNMENT_DATA` | `hiCivicEngine.analyzeCivicQuestion` |
| `HI-13` | `HI-HISTORY` | Historical chronology, historiography, primary sources | `HISTORY`, `LITERATURE` | `hiScienceEngine.analyzeScientificText` |
| `HI-14` | `HI-GEOGRAPHY` | Earth systems, plate tectonics, climate zones | `GEOGRAPHY`, `ENVIRONMENT` | `hiScienceEngine.extractUnitsAndEquations` |
| `HI-15` | `HI-ECONOMICS` | Macroeconomics, budgets, fiscal balance, incentives | `ECONOMICS`, `GOVERNMENT_DATA` | `hiCivicEngine.analyzePublicBudget` |
| `HI-16` | `HI-PSYCHOLOGY` | Working memory, perception, behavioral methods | `PSYCHOLOGY` | `hiHumanModelEngine.runHumanModelSimulation(cognitive_load)` |
| `HI-17` | `HI-PHILOSOPHY` | Epistemology, formal logic, normative ethics | `PHILOSOPHY` | `hiMathEngine.dispatchMathQuery` + validity check |
| `HI-18` | `HI-LINGUISTICS` | Syntax, morphology, pragmatics, translation | `LANGUAGES`, `LITERATURE` | `hiHumanModelEngine.runHumanModelSimulation(communication_clarity)` |
| `HI-19` | `HI-CREATIVE` | Creative writing, narrative craft, explanatory analogies | `LITERATURE`, `ARTS_AND_CULTURE` | `hiHumanModelEngine.runHumanModelSimulation(communication_clarity)` |
| `HI-20` | `HI-DECISION` | Decision theory, risk-adjusted utility, trade-offs | `ECONOMICS`, `GOVERNMENT_DATA`, `OTHER_KNOWLEDGE` | `hiHumanModelEngine.runHumanModelSimulation(bounded_decision)` |

---

## 3. Cross-Disciplinary Collaboration Protocol

Multi-domain queries activate structured tuples via `collaboratesWellWith` and cross-domain affinities in `HINeuralCoreEngine.gateSpecialists`:
- Example (`Quantum Computing`): Activates `HI-03 (Physics)` + `HI-07 (Computer Science)` + `HI-02 (Mathematics)` + `HI-08 (AI)` in a single sparse pass (`<= 4` specialists).
- REST Inspection & Direct Querying:
  - `GET /api/ecosystem/specialists` — lists all 20 specialist specifications.
  - `POST /api/ecosystem/specialists/:id/query` — runs isolated retrieval and tool reasoning for a single specialist ID.

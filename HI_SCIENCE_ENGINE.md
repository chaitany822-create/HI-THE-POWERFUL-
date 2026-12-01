# HI Science Engine Specification (`HI_SCIENCE_ENGINE.md`)

**Implementation:** `src/ecosystem/hiScienceEngine.ts`  
**Bound Specialists:** `HI-01 HI-SCIENCE`, `HI-03 HI-PHYSICS`, `HI-04 HI-CHEMISTRY`, `HI-05 HI-BIOLOGY`, `HI-06 HI-ASTRONOMY`, `HI-10 HI-MEDICAL`, `HI-14 HI-GEOGRAPHY`

---

## 1. Eight-Tier Scientific Epistemic Hierarchy

`classifyScientificEvidence(text, meta?)` assigns one of 8 structured epistemic confidence levels (`ScientificEpistemicTier`):
1. `established_law` — Fundamental conservation laws, thermodynamic laws, Newton/Maxwell/Planck relations.
2. `scientific_consensus` — Broad multi-institution consensus (standard atomic weights, evolutionary synthesis, plate tectonics).
3. `peer_reviewed_evidence` — Peer-reviewed clinical or experimental studies (`meta.peerReviewed === true` or verified journal criteria).
4. `empirical_measurement` — Direct empirical observations & spectroscopy/diffraction/calorimetry datasets (`citations >= 10` or lab instrumentation).
5. `theoretical_model` — Mathematical models, Hamiltonians, or theoretical derivations awaiting broader empirical replication.
6. `emerging_research` — Preprints (arXiv), pilot trials, or early small-sample studies (`peerReviewed === false`).
7. `hypothesis_unconfirmed` — Unverified hypotheses requiring experimental falsification.
8. `refuted_or_nonscientific` — Disproven hypotheses (e.g., phlogiston, luminiferous aether, perpetual motion).

---

## 2. Capabilities & Physical Constants

- **Equation & SI Unit Normalizer (`extractUnitsAndEquations`):** Parses algebraic physics/chemistry formulas and converts values in `km`, `cm`, `mm`, `g`, `mg`, `kJ`, `Hz`, `kHz`, `MHz`, `MW`, etc. into canonical SI units (`m`, `kg`, `J`, `Hz`, `W`, `mol`, `K`, `V`).
- **Experimental Design & Significance Extraction (`extractExperimentalMetadata`):** Parses sample size (`n=...`), `p`-values (`p < 0.05` check), and methodology type (RCT, Laboratory Empirical Measurement, Cohort).
- **Physical Formula Calculator (`computePhysicalFormula`):**
  - `ideal_gas_p`: `PV = nRT` (`R = 8.31446261815324 J/(mol·K)`)
  - `kinetic_energy`: `KE = 0.5 · m · v²`
  - `mass_energy`: `E = m · c²` (`c = 299,792,458 m/s`)
  - `photon_energy`: `E = h · ν` (`h = 6.62607015e-34 J·s`) + eV conversion
  - `half_life_decay`: `N(t) = N₀ · (1/2)^(t / t_{1/2})`
- **Dataset Comparison (`compareResearchDatasets`):** Computes group means, standard deviations, mean difference, and Cohen's `d` effect magnitude via `HI-MATH ENGINE`.
- **REST API:** `POST /api/ecosystem/science/analyze` (`mode: 'text' | 'formula' | 'compare'`).

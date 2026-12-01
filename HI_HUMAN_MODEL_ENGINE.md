# HI Human Model Engine Specification (`HI_HUMAN_MODEL_ENGINE.md`)

**Implementation:** `src/ecosystem/hiHumanModelEngine.ts`  
**Bound Specialists:** `HI-11 HI-HUMAN`, `HI-16 HI-PSYCHOLOGY`, `HI-18 HI-LINGUISTICS`, `HI-19 HI-CREATIVE`, `HI-20 HI-DECISION`

---

## 1. Synthetic Modeling Scenarios (5 Mathematical Simulators)

`runHumanModelSimulation(req)` executes purely mathematical abstractions for synthetic/hypothetical agents:
1. **`memory_retention`:** Ebbinghaus exponential forgetting curve `R(t) = e^(-t/S)` with spaced-repetition stability reinforcement (`1.65x` per scheduled interval) over a 30-day window.
2. **`cognitive_load`:** Bounded working-memory capacity curve anchored on Miller `7±2` chunking limits, computing overload ratio and logistic predicted task accuracy (`predictedTaskAccuracyPct`).
3. **`bounded_decision`:** Prospect/utility evaluator scoring candidate strategies with expected reward, variance penalty (`λ · riskVariance`), and time-horizon discounting across multi-criteria trade-offs.
4. **`communication_clarity`:** Structural readability and clarity scorer evaluating word count, sentence length, average lexical complexity, and jargon simplification opportunities.
5. **`social_diffusion`:** Discrete-time logistic idea-adoption cascade across a synthetic network (`N` agents over discrete epochs `t`), reporting peak adoption step and cumulative reach without profiling real users.

---

## 2. Strict Ethical & Safety Boundaries

- **Hypothetical / Synthetic Agents Only:** Every response carries `isHypotheticalSyntheticModel: true` and an explicit non-clinical disclaimer: HI is **not** a clinical psychological diagnostic tool and **not** a biological brain replica.
- **Anti-Impersonation & Real-Person Guardrail:** Setting `realPersonTarget: true` or supplying prompts targeting real individuals (`impersonate`, `diagnose patient`, `psychological profile of`) raises an explicit guardrail block error.
- **REST API:** `POST /api/ecosystem/human/simulate`.

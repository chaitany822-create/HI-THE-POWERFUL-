# HI Civic & Institutional Intelligence Engine Specification (`HI_CIVIC_ENGINE.md`)

**Implementation:** `src/ecosystem/hiCivicEngine.ts`  
**Bound Specialists:** `HI-12 HI-CIVIC`, `HI-15 HI-ECONOMICS`

---

## 1. Core Analytical Capabilities

1. **Electoral Seat Allocation Calculator (`computeElectoralSeats`):**
   - Computes exact seat distributions across 4 voting systems:
     - `dhondt`: D'Hondt highest-averages divisors (`1, 2, 3, ...`)
     - `sainte_lague`: Sainte-Laguë odd divisors (`1, 3, 5, ...`)
     - `hare_quota`: Largest Remainder (Hare quota `TotalVotes / TotalSeats`)
     - `fptp`: Plurality winner-take-all
   - Computes vote share %, seat share %, and exact **Gallagher Disproportionality Index**: `√(0.5 · ∑(v_i - s_i)²)`.
2. **Public Fiscal Budget Analyzer (`analyzePublicBudget`):**
   - Computes total revenue, total expenditure, fiscal balance, status (`surplus` / `balanced` / `deficit`), and sector allocation percentages cleanly via exact sums.
3. **Jurisdiction-Scoped Policy & Institutional Analysis (`analyzeCivicQuestion`):**
   - Requires explicit `jurisdiction` and `asOfDate` scoping so constitutional or statutory claims never over-generalize across countries or decades.
   - Strictly separates `verifiedFactualClaims` from balanced `normativeOrDebatedArguments` (presenting multiple institutional viewpoints and explicit trade-offs).

---

## 2. Anti-Persuasion & Anti-Manipulation Guardrails

- Explicitly blocks persuasion campaigns, voter microtargeting, and election manipulation requests (`convince voters to`, `microtarget`, `generate propaganda`, `manipulate election`, `swing voter ad`) with a structured guardrail exception.
- Every civic output embeds `ANTI_PERSUASION_NOTICE`: `"HI-CIVIC ENGINE provides neutral, jurisdiction-scoped analysis separating empirical facts from pluralistic viewpoints. Automated voter persuasion or political microtargeting is disabled."`
- **REST API:** `POST /api/ecosystem/civic/analyze` (`mode: 'electoral' | 'budget' | 'policy'`).

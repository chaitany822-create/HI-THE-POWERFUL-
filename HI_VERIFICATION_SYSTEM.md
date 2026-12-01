# HI Verification System Specification (`HI_VERIFICATION_SYSTEM.md`)

**Implementation:** `src/ecosystem/hiVerificationCore.ts`, `src/gre/qualityAuditor.ts`, `src/gre/responseValidator.ts`

---

## 1. Two-Layer Integrity & Verification Architecture

Every response emitted through either `HI-UNIVERSAL ROUTER` (`/api/ecosystem/route`) or Ask AI (`/api/ask-ai/*`) passes through explicit programmatic verification before reaching the user.

### Layer A: `HI-VERIFICATION CORE` (`src/ecosystem/hiVerificationCore.ts`)
Runs 4 programmatic audit checks via `auditEcosystemOutput(params)`:
1. **Canonical URL Syntax & Attribution Verification (`sourceAttributionValid`, `zeroFabricatedLinks`):**
   - Validates every URL cited by an evidence item (`/^https?:\/\/[^\s/$.?#].[^\s]*$/i` or `local://HI/KNOWLEDGE_VAULT`).
   - Scans draft response text for inline URLs and flags any link absent from the verified evidence pool (`uncertaintyFlags`).
2. **Multi-Source Percentage / Quantitative Conflict Detection (`conflictDetected`):**
   - Extracts large numeric values (`\b\d{4,}`) and percentage figures (`\b\d+(?:\.\d+)?%`) across retrieved passages.
   - Surfaces explicit conflict warnings if independent sources diverge (e.g., `"Different percentage figures observed across sources: X% vs Y%"`).
3. **Temporal Staleness Detection (`stalenessWarning`):**
   - Detects time-sensitive cues (`latest`, `current`, `2025`, `2026`, `gdp`, `population`, `recent`) and flags records whose `publicationDate` is `>= 8` years old.
4. **Deterministic Math Cross-Verification (`mathCrossCheckPassed`):**
   - Invokes `dispatchMathQuery(query)` from `HI-MATH ENGINE`. If an exact result string (`<= 20` chars) is computed deterministically and missing or contradictory in draft text, flags discrepancy before emission.

### Epistemic Verification Verdicts
- `VERIFIED`: Backed by citations or deterministic tool execution, `zeroFabricatedLinks = true`, `mathCrossCheckPassed = true`, no detected conflict or staleness warning.
- `PARTIALLY_VERIFIED`: Deterministic tool output or partial grounding present, or conflict / staleness warning detected.
- `UNVERIFIED`: No local Vault citation or deterministic tool execution backed the query.

---

## 2. Layer B: GRE Quality & Hallucination Auditor (`src/gre/qualityAuditor.ts` + `responseValidator.ts`)
Used by `/api/ask-ai/*` and `/api/gre/*`:
- Validates zero external commercial LLM branding (Gemini / Google AI / Palm references rejected).
- Repairs truncated sentence endings and filters directory/index/disambiguation noise pages (`isNonEvidenceCategoryOrIndexPage`).
- Scores mathematical consistency, citation alignment, response completeness, and safety compliance.

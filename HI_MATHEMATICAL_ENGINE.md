# HI Mathematical Engine Specification (`HI_MATHEMATICAL_ENGINE.md`)

**Implementation:** `src/ecosystem/hiMathEngine.ts`, `src/gre/mathEngine.ts`  
**Libraries Used:** Native Node.js `BigInt` + `decimal.js` (`256`-digit precision, `Pure TypeScript` — host lacks external Python `sympy`/`numpy`/`scipy`/`z3`).

---

## 1. Epistemic Certainty Tagging Contract

Every mathematical response explicitly attaches one of five certainty tags (`MathCertaintyTag`):
- `exact` — Arbitrary-precision integer (`BigInt`), rational, or closed-form symbolic derivative/identity without rounding error.
- `approximate` — Closed-form irrational solution (e.g., quadratic irrational discriminant `√Δ`) evaluated to `16–32` significant digits.
- `numerical_estimate` — Numerical iterative convergence (Simpson quadrature, bisection root finding, Golden Section 1D minimization, floating Gauss-Jordan).
- `unverified_conjecture` — Finite witness verification on an unproven mathematical conjecture (e.g., Strong Goldbach partition `p + q = 2n`), never mislabeled as universal proof.
- `verified_proof` — Complete algebraic/inductive derivation verified explicitly across base case and inductive step (`∀n ∈ ℕ⁺`).

---

## 2. All 14 Mathematical Computation Engines

| # | Engine Module (`MathEngineModuleId`) | Primary Function(s) | Verification Method |
| :-: | :--- | :--- | :--- |
| 1 | `arithmetic` | `computeArithmetic(expr)` | BigInt + 256-digit Decimal AST evaluator |
| 2 | `algebra` | `solveQuadratic(a, b, c)` | Discriminant Δ + Vieta sum/product relations |
| 3 | `geometry` | `computeGeometryTriangleSSS(a, b, c)` | Heron's formula + Law of Cosines + `A+B+C=180°` |
| 4 | `calculus` | `integrateNumericalSimpson(expr, a, b, intervals)` | Composite Simpson's `1/3` rule `O(h^4)` |
| 5 | `probability` | `binomialProbability(n, k, p)`, `bayesTheorem(...)` | BigInt exact `C(n,k)` + Bayes normalization check |
| 6 | `statistics` | `computeDescriptiveStatistics(xs, ys?)` | Mean, median, population/sample SD, OLS & Pearson `r` |
| 7 | `number_theory` | `analyzeNumberTheory(n)`, `isPrimeBigInt(n)` | Deterministic 64-bit Miller-Rabin + prime factorization + Euler `φ(n)` |
| 8 | `linear_algebra` | `computeMatrixProperties(A)` | Partial-pivoting Gauss-Jordan determinant, trace & inverse |
| 9 | `discrete_math` | `dijkstraShortestPath(edges, start, target)` | Shortest-path relaxation across weighted directed graphs |
| 10 | `symbolic_math` | `differentiatePolynomialOrElementary(expr, var)` | Analytical term-by-term power, trig (`sin`/`cos`), `exp`, `ln` rules |
| 11 | `numerical_computation` | `newtonBisectionRoot(expr, low, high)` | Bracketed sign-change convergence checking residual `|f(root)|` |
| 12 | `equation_solving` | `solveLinearSystemGaussian(A, b)` | High-precision `Decimal` Gauss-Jordan + `||Ax - b||∞` residual |
| 13 | `mathematical_proof` | `verifyArithmeticSeriesIdentityOrConjecture(kind, param)` | Inductive proof verification vs finite conjecture witness tagging |
| 14 | `optimisation` | `optimizeGoldenSection1D(expr, low, high, goal)` | Derivative-free Golden Section `1D` unimodal search |

---

## 3. Natural-Language Dispatcher & API Access

- `dispatchMathQuery(prompt)` automatically detects quadratic equations (`ax^2 + bx + c = 0`), symbolic derivatives (`derivative of ...`), number theory (`is N prime`, `factorize N`, `totient of N`), and arbitrary expressions.
- REST endpoint: `POST /api/ecosystem/math/solve` (supports both natural language `{ prompt }` and explicit `{ tool, args }`).

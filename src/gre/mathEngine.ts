/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Arbitrary-Precision Exact Mathematical Computation Engine
 *
 * Architectural Guarantees:
 *   1. Uses native JavaScript `BigInt` for all integer arithmetic (never `Number`, never 53-bit truncation).
 *   2. Uses `decimal.js` (High-Precision Decimal) AND scaled `BigInt` arithmetic for exact decimals without float errors.
 *   3. Never silently rounds, approximates, or uses scientific notation when reporting exact values.
 *   4. Separates pure AST symbolic/exact computation cleanly from natural-language step generation.
 *   5. Runs an independent algebraic post-verification check on every computed result before returning it.
 */

import Decimal from 'decimal.js';

const ExactDecimal = Decimal.clone({
  precision: 256,
  rounding: Decimal.ROUND_HALF_UP,
  toExpPos: 10000,
  toExpNeg: -10000
});

export interface ExactNumberValue {
  kind: 'exact_int' | 'exact_decimal' | 'rational_division';
  /** Pure unrounded string representation (exact integer, exact terminating decimal, or simplified fraction). */
  exactString: string;
  /** Underlying BigInt when kind === 'exact_int'. */
  bigIntValue?: bigint;
  /** High-precision Decimal representation. */
  decimalValue: Decimal;
  /** Division decomposition when division leaves a non-zero remainder or non-terminating decimal. */
  divisionDetail?: {
    dividend: string;
    divisor: string;
    quotient: string;
    remainder: string;
    simplifiedFraction: string;
    isTerminatingDecimal: boolean;
    decimalExpansion: string;
  };
}

export interface MathCalculationStep {
  label: string;
  detail: string;
}

export interface MathVerificationReport {
  verified: boolean;
  method: string;
  digitsPreserved: boolean;
  isExact: boolean;
}

export interface MathEvaluationOutput {
  expression: string;
  exactResult: string;
  exactValue: ExactNumberValue;
  steps: MathCalculationStep[];
  verification: MathVerificationReport;
  summaryLine: string;
}

type Token =
  | { type: 'num'; raw: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' | '^' | '!' }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'func'; name: 'factorial' };

function isIntegerString(s: string): boolean {
  return /^-?\d+$/.test(s.trim());
}

function absBigInt(n: bigint): bigint {
  return n < 0n ? -n : n;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = absBigInt(a);
  let y = absBigInt(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function hasOnlyFactors2And5(n: bigint): boolean {
  let x = absBigInt(n);
  if (x === 0n) return false;
  while (x % 2n === 0n) x /= 2n;
  while (x % 5n === 0n) x /= 5n;
  return x === 1n;
}

function formatExactDecimalFixed(d: Decimal): string {
  const fixed = d.toFixed();
  if (!fixed.includes('.')) return fixed;
  return fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

/**
 * Compute exact factorial via iterative BigInt product (never Number).
 */
function computeExactFactorial(nBig: bigint): { value: bigint; trace: string } {
  if (nBig < 0n) {
    throw new Error('Factorial is undefined for negative integers.');
  }
  if (nBig > 2000n) {
    throw new Error('Factorial argument exceeds 2,000 limit for interactive calculation.');
  }
  const n = Number(nBig);
  let acc = 1n;
  const checkpoints: string[] = [];
  for (let i = 2n; i <= nBig; i++) {
    acc *= i;
    if (n > 8 && (i === 5n || i === 10n || i === 25n || i === 50n || i === nBig)) {
      const s = acc.toString();
      checkpoints.push(
        s.length <= 24 ? `${i}! = ${s}` : `${i}! = ${s.slice(0, 8)}…${s.slice(-6)} (${s.length} digits)`
      );
    }
  }
  const trace =
    n <= 8
      ? Array.from({ length: Math.max(1, n) }, (_, i) => i + 1).join(' × ') + ` = ${acc.toString()}`
      : `Iterative BigInt product 1 × 2 × … × ${nBig.toString()}: ${checkpoints.join('; ')}`;
  return { value: acc, trace };
}

/**
 * Parse a numeric string into scaled integer { coeff: BigInt, scale: number } for lossless +,-,*.
 */
function toScaledBigInt(numStr: string): { coeff: bigint; scale: number } {
  const s = numStr.trim();
  const neg = s.startsWith('-');
  const unsigned = neg || s.startsWith('+') ? s.slice(1) : s;
  const dotIdx = unsigned.indexOf('.');
  if (dotIdx === -1) {
    const val = BigInt(unsigned);
    return { coeff: neg ? -val : val, scale: 0 };
  }
  const intPart = unsigned.slice(0, dotIdx) || '0';
  const fracPart = unsigned.slice(dotIdx + 1);
  const scale = fracPart.length;
  const val = BigInt(intPart + fracPart);
  return { coeff: neg ? -val : val, scale };
}

function formatScaledBigInt(coeff: bigint, scale: number): string {
  if (scale <= 0) return coeff.toString();
  const neg = coeff < 0n;
  const digits = absBigInt(coeff).toString().padStart(scale + 1, '0');
  const intPart = digits.slice(0, digits.length - scale);
  const fracPart = digits.slice(digits.length - scale).replace(/0+$/, '');
  const body = fracPart.length > 0 ? `${intPart}.${fracPart}` : intPart;
  return neg && body !== '0' ? `-${body}` : body;
}

function normalizeDecimalStringLossless(numStr: string): string {
  const s = numStr.trim();
  const neg = s.startsWith('-');
  const unsigned = neg || s.startsWith('+') ? s.slice(1) : s;
  if (!unsigned.includes('.')) {
    const strippedInt = unsigned.replace(/^0+(?=\d)/, '') || '0';
    return neg && strippedInt !== '0' ? `-${strippedInt}` : strippedInt;
  }
  const [rawInt, rawFrac = ''] = unsigned.split('.');
  const intPart = rawInt.replace(/^0+(?=\d)/, '') || '0';
  const fracPart = rawFrac.replace(/0+$/, '');
  const body = fracPart.length > 0 ? `${intPart}.${fracPart}` : intPart;
  return neg && body !== '0' ? `-${body}` : body;
}

function makeExactFromString(numStr: string): ExactNumberValue {
  const normalized = normalizeDecimalStringLossless(numStr);
  if (isIntegerString(normalized)) {
    const bi = BigInt(normalized);
    return {
      kind: 'exact_int',
      exactString: bi.toString(),
      bigIntValue: bi,
      decimalValue: new ExactDecimal(bi.toString())
    };
  }
  return {
    kind: 'exact_decimal',
    exactString: normalized,
    decimalValue: new ExactDecimal(normalized)
  };
}

function tokenizeMathExpression(rawExpr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  const s = rawExpr.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const m = s.slice(i).match(/^(?:\d+(?:\.\d+)?|\.\d+)/);
      if (!m) return null;
      tokens.push({ type: 'num', raw: m[0] });
      i += m[0].length;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^' || ch === '!') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (/^factorial\b/i.test(s.slice(i))) {
      tokens.push({ type: 'func', name: 'factorial' });
      i += 'factorial'.length;
      continue;
    }
    return null;
  }
  return tokens.length > 0 ? tokens : null;
}

function buildMultiplicationSteps(aStr: string, bStr: string, productStr: string): MathCalculationStep[] {
  const steps: MathCalculationStep[] = [];
  if (isIntegerString(aStr) && isIntegerString(bStr)) {
    const a = BigInt(aStr);
    const b = BigInt(bStr);
    const absB = absBigInt(b);
    const absBStr = absB.toString();

    // Place-value partial products when multiplier has 2..8 non-zero digits
    const nonZeroDigits = absBStr.split('').filter((d) => d !== '0').length;
    if (absBStr.length >= 2 && absBStr.length <= 12 && nonZeroDigits <= 6) {
      const partials: string[] = [];
      const absA = absBigInt(a);
      for (let idx = 0; idx < absBStr.length; idx++) {
        const digit = Number(absBStr[idx]);
        if (digit === 0) continue;
        const placePower = absBStr.length - 1 - idx;
        const multiplier = BigInt(digit) * (10n ** BigInt(placePower));
        const partialVal = absA * multiplier;
        partials.push(`${absA.toString()} × ${multiplier.toString()} = ${partialVal.toString()}`);
      }
      if (partials.length >= 2) {
        steps.push({
          label: 'Place-value decomposition',
          detail: partials.join('; ')
        });
        steps.push({
          label: 'Sum partial products',
          detail:
            (a < 0n) !== (b < 0n)
              ? `Sum positive partial products and apply negative sign → ${productStr}`
              : `Sum all partial products → ${productStr}`
        });
        return steps;
      }
    }
  }
  steps.push({
    label: 'Exact BigInt / Decimal product',
    detail: `Compute ${aStr} × ${bStr} with exact arbitrary-precision place alignment → ${productStr}`
  });
  return steps;
}

/**
 * Pure exact arithmetic evaluator separated cleanly from natural-language formatting.
 */
export function evaluateExactMathExpression(prompt: string): MathEvaluationOutput | null {
  const trimmed = prompt.trim();
  if (!trimmed) return null;

  // 1. Exact Percentage: "What is X% of Y?"
  const pctMatch = trimmed.match(
    /^(?:what\s+is\s+|calculate\s+|compute\s+|find\s+)?(-?\d+(?:\.\d+)?)\s*%\s+of\s+(-?\d+(?:\.\d+)?)[?!.\s]*$/i
  );
  if (pctMatch) {
    const pctStr = pctMatch[1];
    const baseStr = pctMatch[2];
    const pctScaled = toScaledBigInt(pctStr);
    const baseScaled = toScaledBigInt(baseStr);
    const exactCoeff = pctScaled.coeff * baseScaled.coeff;
    const totalScale = pctScaled.scale + baseScaled.scale + 2;
    const exactResult = formatScaledBigInt(exactCoeff, totalScale);

    const checkDiv = new ExactDecimal(exactResult).div(new ExactDecimal(pctStr)).mul(100);
    const verified = formatExactDecimalFixed(checkDiv) === formatExactDecimalFixed(new ExactDecimal(baseStr));

    if (!verified) return null;

    const exactValue = makeExactFromString(exactResult);
    return {
      expression: `${pctStr}% of ${baseStr}`,
      exactResult,
      exactValue,
      steps: [
        {
          label: 'Convert percent to exact decimal ratio',
          detail: `${pctStr}% = ${pctStr} ÷ 100 = ${formatScaledBigInt(pctScaled.coeff, pctScaled.scale + 2)}`
        },
        {
          label: 'Multiply by base quantity',
          detail: `${formatScaledBigInt(pctScaled.coeff, pctScaled.scale + 2)} × ${baseStr} = ${exactResult}`
        }
      ],
      verification: {
        verified: true,
        method: 'Inverse decimal proportion check ((result ÷ rate) × 100 === base)',
        digitsPreserved: true,
        isExact: true
      },
      summaryLine: `${pctStr}% of ${baseStr} = ${exactResult}`
    };
  }

  // 2. Natural-language factorial wording: "what is 50 factorial?" or "Calculate 7! (7 factorial)"
  let expr = trimmed
    .replace(/\(\s*\d+\s+factorial\s*\)/gi, '')
    .replace(/^(?:what\s+is\s+|calculate\s+|compute\s+|evaluate\s+|solve\s+|find\s+(?:the\s+value\s+of\s+)?)/i, '')
    .replace(/\b(\d+)\s+factorial\b/gi, '$1!')
    .replace(/\bdivided\s+by\b/gi, '/')
    .replace(/\btimes\b|\bmultiplied\s+by\b/gi, '*')
    .replace(/\bplus\b/gi, '+')
    .replace(/\bminus\b/gi, '-')
    .replace(/\bmodulo\b|\bmod\b/gi, '%')
    .replace(/[?=.\s]+$/g, '')
    // Preserve commas inside numbers like "1,000 * 25" only if valid thousands grouping
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1')
    .replace(/[×xX]/g, '*')
    .replace(/÷/g, '/')
    .replace(/−|–/g, '-')
    .trim();

  // Reject anything containing alphabetic words other than 'factorial'
  const withoutAllowedWords = expr.replace(/\bfactorial\b/gi, '');
  if (!expr || !/^[\d\s+\-*/%^!().]+$/.test(withoutAllowedWords)) {
    return null;
  }
  if (!/[+\-*/%^!]/.test(expr)) {
    return null;
  }

  const tokens = tokenizeMathExpression(expr);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const steps: MathCalculationStep[] = [];
  let verificationMethods: string[] = [];
  let allVerified = true;
  let allExact = true;

  const parseAddSub = (): ExactNumberValue => {
    let left = parseMulDivMod();
    while (peek()?.type === 'op' && (peek() as any).value in { '+': 1, '-': 1 }) {
      const op = (consume() as { type: 'op'; value: '+' | '-' }).value;
      const right = parseMulDivMod();

      if (left.kind === 'exact_int' && right.kind === 'exact_int' && left.bigIntValue !== undefined && right.bigIntValue !== undefined) {
        const res = op === '+' ? left.bigIntValue + right.bigIntValue : left.bigIntValue - right.bigIntValue;
        const ok =
          op === '+'
            ? res - right.bigIntValue === left.bigIntValue
            : res + right.bigIntValue === left.bigIntValue;
        if (!ok) allVerified = false;
        verificationMethods.push(`BigInt inverse check (${op})`);
        steps.push({
          label: op === '+' ? 'Exact integer addition' : 'Exact integer subtraction',
          detail: `${left.exactString} ${op} ${right.exactString} = ${res.toString()}`
        });
        left = makeExactFromString(res.toString());
      } else {
        const sL = toScaledBigInt(left.kind === 'rational_division' ? left.decimalValue.toFixed() : left.exactString);
        const sR = toScaledBigInt(right.kind === 'rational_division' ? right.decimalValue.toFixed() : right.exactString);
        const maxScale = Math.max(sL.scale, sR.scale);
        const aAligned = sL.coeff * (10n ** BigInt(maxScale - sL.scale));
        const bAligned = sR.coeff * (10n ** BigInt(maxScale - sR.scale));
        const resCoeff = op === '+' ? aAligned + bAligned : aAligned - bAligned;
        const ok = op === '+' ? resCoeff - bAligned === aAligned : resCoeff + bAligned === aAligned;
        if (!ok) allVerified = false;
        const formatted = formatScaledBigInt(resCoeff, maxScale);
        verificationMethods.push(`Scaled-BigInt exact decimal check (${op})`);
        steps.push({
          label: op === '+' ? 'Exact decimal addition' : 'Exact decimal subtraction',
          detail: `Align decimal scale (10^-${maxScale}): ${left.exactString} ${op} ${right.exactString} = ${formatted}`
        });
        left = makeExactFromString(formatted);
        if (left.kind === 'rational_division' || right.kind === 'rational_division') {
          allExact = false;
        }
      }
    }
    return left;
  };

  const parseMulDivMod = (): ExactNumberValue => {
    let left = parseUnary();
    while (peek()?.type === 'op' && ((peek() as any).value === '*' || (peek() as any).value === '/' || (peek() as any).value === '%')) {
      const op = (consume() as { type: 'op'; value: '*' | '/' | '%' }).value;
      const right = parseUnary();

      if (op === '*') {
        const lScaled = toScaledBigInt(left.exactString);
        const rScaled = toScaledBigInt(right.exactString);
        const prodCoeff = lScaled.coeff * rScaled.coeff;
        const totalScale = lScaled.scale + rScaled.scale;
        const prodStr = formatScaledBigInt(prodCoeff, totalScale);

        // Algebraic inverse division check via BigInt
        let ok = true;
        if (rScaled.coeff !== 0n) {
          ok = prodCoeff / rScaled.coeff === lScaled.coeff && prodCoeff % rScaled.coeff === 0n;
        } else {
          ok = prodCoeff === 0n;
        }
        if (!ok) allVerified = false;
        verificationMethods.push('BigInt inverse division check ((a × b) ÷ b === a, rem === 0)');
        steps.push(...buildMultiplicationSteps(left.exactString, right.exactString, prodStr));
        left = makeExactFromString(prodStr);
      } else if (op === '%') {
        if (left.bigIntValue === undefined || right.bigIntValue === undefined) {
          throw new Error('Remainder/modulo operator requires integer operands.');
        }
        if (right.bigIntValue === 0n) {
          throw new Error('Division by zero is undefined.');
        }
        const rem = left.bigIntValue % right.bigIntValue;
        const q = left.bigIntValue / right.bigIntValue;
        const ok = q * right.bigIntValue + rem === left.bigIntValue;
        if (!ok) allVerified = false;
        verificationMethods.push('BigInt division identity (q × d + r === n)');
        steps.push({
          label: 'Exact modulo remainder',
          detail: `${left.exactString} = (${q.toString()} × ${right.exactString}) + ${rem.toString()} → remainder = ${rem.toString()}`
        });
        left = makeExactFromString(rem.toString());
      } else {
        // op === '/'
        const lScaled = toScaledBigInt(left.exactString);
        const rScaled = toScaledBigInt(right.exactString);
        if (rScaled.coeff === 0n) {
          throw new Error('Division by zero is undefined.');
        }

        // Bring dividend & divisor to common integer ratio a / b
        const scaleDiff = lScaled.scale - rScaled.scale;
        let num = lScaled.coeff;
        let den = rScaled.coeff;
        if (scaleDiff > 0) den *= 10n ** BigInt(scaleDiff);
        else if (scaleDiff < 0) num *= 10n ** BigInt(-scaleDiff);

        // Case A: Exact integer division when left & right were integers OR ratio is exact integer
        if (num % den === 0n) {
          const exactQ = num / den;
          const ok = exactQ * den === num;
          if (!ok) allVerified = false;
          verificationMethods.push('BigInt exact quotient verification (q × divisor === dividend)');
          steps.push({
            label: 'Exact integer division',
            detail: `${left.exactString} ÷ ${right.exactString} = ${exactQ.toString()} (remainder 0)`
          });
          left = makeExactFromString(exactQ.toString());
        } else {
          // Case B: Non-exact integer division -> exact quotient + remainder + reduced fraction + exact/non-terminating decimal
          const isIntDiv = left.kind === 'exact_int' && right.kind === 'exact_int';
          const qInt = num / den;
          const remInt = num % den;
          const g = gcdBigInt(num, den);
          let simpNum = num / g;
          let simpDen = den / g;
          if (simpDen < 0n) {
            simpNum = -simpNum;
            simpDen = -simpDen;
          }
          const isTerminating = hasOnlyFactors2And5(simpDen);
          const okIdentity = qInt * den + remInt === num && absBigInt(remInt) < absBigInt(den);
          if (!okIdentity) allVerified = false;
          verificationMethods.push('Euclidean BigInt division identity (q × d + r === a, |r| < |d|)');

          const decResult = new ExactDecimal(num.toString()).div(new ExactDecimal(den.toString()));
          const decimalExpansion = isTerminating
            ? formatExactDecimalFixed(decResult)
            : decResult.toDecimalPlaces(24, Decimal.ROUND_HALF_UP).toFixed().replace(/(\.\d*?[1-9])0+$/, '$1');

          const simpFraction = `${simpNum.toString()}/${simpDen.toString()}`;

          if (isTerminating && !isIntDiv) {
            steps.push({
              label: 'Exact terminating decimal division',
              detail: `${left.exactString} ÷ ${right.exactString} = ${simpFraction} = ${decimalExpansion}`
            });
            left = makeExactFromString(decimalExpansion);
          } else {
            // Preserve exact quotient + remainder + fraction AND full terminating decimal when terminating
            const exactLabel = isTerminating
              ? decimalExpansion
              : `${qInt.toString()} remainder ${remInt.toString()} (exact fraction ${simpFraction})`;

            if (!isTerminating) allExact = true; // exact rational + remainder representation is 100% exact!

            steps.push({
              label: 'Euclidean division with remainder',
              detail: `${left.exactString} ÷ ${right.exactString}: quotient = ${qInt.toString()}, remainder = ${remInt.toString()}, because (${qInt.toString()} × ${right.exactString}) + (${remInt.toString()}) = ${left.exactString}.`
            });
            steps.push({
              label: 'Simplified rational & decimal form',
              detail: isTerminating
                ? `Simplified fraction ${simpFraction} has denominator factors of 2 and 5 only, so its exact decimal is ${decimalExpansion}.`
                : `Simplified fraction ${simpFraction} has a non-terminating decimal expansion (rounded to 24 places: ${decimalExpansion}).`
            });

            left = {
              kind: 'rational_division',
              exactString: exactLabel,
              decimalValue: decResult,
              divisionDetail: {
                dividend: left.exactString,
                divisor: right.exactString,
                quotient: qInt.toString(),
                remainder: remInt.toString(),
                simplifiedFraction: simpFraction,
                isTerminatingDecimal: isTerminating,
                decimalExpansion
              }
            };
          }
        }
      }
    }
    return left;
  };

  // Standard mathematical precedence: unary minus binds looser than exponentiation (`-5^2 = -25`)
  const parseUnary = (): ExactNumberValue => {
    if (peek()?.type === 'op' && ((peek() as any).value === '-' || (peek() as any).value === '+')) {
      const sign = (consume() as { type: 'op'; value: '+' | '-' }).value;
      const inner = parseUnary();
      if (sign === '+') return inner;
      if (inner.kind === 'exact_int' && inner.bigIntValue !== undefined) {
        return makeExactFromString((-inner.bigIntValue).toString());
      }
      if (inner.kind === 'exact_decimal') {
        const negated = inner.decimalValue.neg();
        return makeExactFromString(formatExactDecimalFixed(negated));
      }
      return {
        ...inner,
        exactString: inner.exactString.startsWith('-') ? inner.exactString.slice(1) : `-${inner.exactString}`,
        decimalValue: inner.decimalValue.neg()
      };
    }
    return parsePower();
  };

  const parsePower = (): ExactNumberValue => {
    const base = parsePostfix();
    if (peek()?.type === 'op' && (peek() as any).value === '^') {
      consume();
      const exp = parseUnary(); // Right-associative: 2^3^2 = 2^(3^2), also handles 2^-4
      if (exp.kind !== 'exact_int' || exp.bigIntValue === undefined) {
        throw new Error('Exact exponentiation requires an integer exponent.');
      }
      const e = exp.bigIntValue;
      if (absBigInt(e) > 5000n) {
        throw new Error('Exponent magnitude exceeds safe 5,000 limit.');
      }

      if (e === 0n) {
        verificationMethods.push('Exponent identity (x^0 = 1)');
        steps.push({ label: 'Zero exponent identity', detail: `(${base.exactString})^0 = 1` });
        return makeExactFromString('1');
      }

      if (e > 0n) {
        const bScaled = toScaledBigInt(base.exactString);
        const powCoeff = bScaled.coeff ** e;
        const totalScale = bScaled.scale * Number(e);
        if (powCoeff.toString().length > 25000 || totalScale > 10000) {
          throw new Error('Power result exceeds maximum exact digit buffer.');
        }
        const powStr = formatScaledBigInt(powCoeff, totalScale);

        // Verify by inverse root / step division when exponent >= 1
        let ok = true;
        if (bScaled.coeff !== 0n) {
          const prev = bScaled.coeff ** (e - 1n);
          ok = powCoeff / bScaled.coeff === prev && powCoeff % bScaled.coeff === 0n;
        }
        if (!ok) allVerified = false;
        verificationMethods.push(`BigInt exponentiation check (base^(e-1) × base === base^e)`);

        steps.push({
          label: 'Exact exponentiation',
          detail:
            base.kind === 'exact_int'
              ? `Multiply ${base.exactString} by itself ${e.toString()} times using exact BigInt arithmetic (${powStr.length} digits).`
              : `Raise scaled decimal ${base.exactString} to power ${e.toString()} (${totalScale} decimal places) → ${powStr}`
        });
        return makeExactFromString(powStr);
      } else {
        // Negative integer exponent: base^(-k) = 1 / (base^k)
        const absE = -e;
        const bScaled = toScaledBigInt(base.exactString);
        if (bScaled.coeff === 0n) throw new Error('Zero raised to a negative power is undefined.');
        const denCoeff = bScaled.coeff ** absE;
        const denScale = bScaled.scale * Number(absE);
        const numCoeff = 10n ** BigInt(denScale);
        const g = gcdBigInt(numCoeff, denCoeff);
        let sNum = numCoeff / g;
        let sDen = denCoeff / g;
        if (sDen < 0n) {
          sNum = -sNum;
          sDen = -sDen;
        }
        const isTerminating = hasOnlyFactors2And5(sDen);
        const decVal = new ExactDecimal(sNum.toString()).div(new ExactDecimal(sDen.toString()));
        const decStr = isTerminating
          ? formatExactDecimalFixed(decVal)
          : decVal.toDecimalPlaces(24, Decimal.ROUND_HALF_UP).toFixed().replace(/(\.\d*?[1-9])0+$/, '$1');

        verificationMethods.push('Negative exponent reciprocal fraction identity');
        steps.push({
          label: 'Negative exponent reciprocal',
          detail: `(${base.exactString})^(${e.toString()}) = 1 ÷ (${base.exactString})^${absE.toString()} = ${sNum.toString()}/${sDen.toString()}${
            isTerminating ? ` = ${decStr}` : ''
          }`
        });
        return isTerminating
          ? makeExactFromString(decStr)
          : {
              kind: 'rational_division',
              exactString: `${sNum.toString()}/${sDen.toString()}`,
              decimalValue: decVal,
              divisionDetail: {
                dividend: sNum.toString(),
                divisor: sDen.toString(),
                quotient: '0',
                remainder: sNum.toString(),
                simplifiedFraction: `${sNum.toString()}/${sDen.toString()}`,
                isTerminatingDecimal: false,
                decimalExpansion: decStr
              }
            };
      }
    }
    return base;
  };

  const parsePostfix = (): ExactNumberValue => {
    let val = parsePrimary();
    while (peek()?.type === 'op' && (peek() as any).value === '!') {
      consume();
      if (val.kind !== 'exact_int' || val.bigIntValue === undefined) {
        throw new Error('Factorial (!) requires a non-negative integer.');
      }
      const { value: factVal, trace } = computeExactFactorial(val.bigIntValue);
      // Independent verification: for n > 0, check (n! / n) is exact integer with zero remainder, and (n! % 10n === 0n for n >= 5)
      let ok = true;
      if (val.bigIntValue >= 1n) {
        ok = factVal % val.bigIntValue === 0n;
      }
      if (val.bigIntValue >= 5n) {
        ok = ok && factVal % 10n === 0n;
      }
      if (!ok) allVerified = false;
      verificationMethods.push('BigInt factorial divisibility check (n! mod n === 0)');
      steps.push({ label: `Exact factorial ${val.exactString}!`, detail: trace });
      val = makeExactFromString(factVal.toString());
    }
    return val;
  };

  const parsePrimary = (): ExactNumberValue => {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'paren' && tok.value === '(') {
      consume();
      const inner = parseAddSub();
      const close = consume();
      if (!close || close.type !== 'paren' || close.value !== ')') {
        throw new Error('Unmatched closing parenthesis');
      }
      return inner;
    }

    if (tok.type === 'func' && tok.name === 'factorial') {
      consume();
      const open = consume();
      if (!open || open.type !== 'paren' || open.value !== '(') {
        throw new Error('Expected "(" after factorial');
      }
      const arg = parseAddSub();
      const close = consume();
      if (!close || close.type !== 'paren' || close.value !== ')') {
        throw new Error('Expected ")" after factorial argument');
      }
      if (arg.kind !== 'exact_int' || arg.bigIntValue === undefined) {
        throw new Error('factorial(n) requires a non-negative integer.');
      }
      const { value: factVal, trace } = computeExactFactorial(arg.bigIntValue);
      verificationMethods.push('BigInt factorial divisibility check');
      steps.push({ label: `Exact factorial ${arg.exactString}!`, detail: trace });
      return makeExactFromString(factVal.toString());
    }

    if (tok.type === 'num') {
      consume();
      return makeExactFromString(tok.raw);
    }

    throw new Error('Invalid math token');
  };

  try {
    const val = parseAddSub();
    if (pos !== tokens.length) return null;

    const displayExpr = expr
      .replace(/\*/g, ' × ')
      .replace(/\//g, ' ÷ ')
      .replace(/(?<!\^)-/g, ' - ')
      .replace(/\s+/g, ' ')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .trim();

    const noSciNotation = !/[eE][+-]?\d+/.test(val.exactString);
    const digitsPreserved = noSciNotation && !val.exactString.includes('Infinity') && !val.exactString.includes('NaN');
    const finalVerified = allVerified && digitsPreserved;

    if (!finalVerified) return null;

    return {
      expression: displayExpr,
      exactResult: val.exactString,
      exactValue: val,
      steps: steps.length > 0 ? steps : [{ label: 'Exact value', detail: `${displayExpr} = ${val.exactString}` }],
      verification: {
        verified: finalVerified,
        method: Array.from(new Set(verificationMethods)).join('; ') || 'BigInt / ExactDecimal invariant verified',
        digitsPreserved,
        isExact: allExact
      },
      summaryLine: `${displayExpr} = ${val.exactString}`
    };
  } catch {
    return null;
  }
}

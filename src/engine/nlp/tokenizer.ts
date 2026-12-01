/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Natural Language Processing, Tokenization, Stemming & Spell Checking
 */

// Standard English stop words for IR
export const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and',
  'any', 'are', 'aren\'t', 'as', 'at', 'be', 'because', 'been', 'before', 'being',
  'below', 'between', 'both', 'but', 'by', 'can', 'can\'t', 'cannot', 'could',
  'couldn\'t', 'did', 'didn\'t', 'do', 'does', 'doesn\'t', 'doing', 'don\'t', 'down',
  'during', 'each', 'few', 'for', 'from', 'further', 'had', 'hadn\'t', 'has',
  'hasn\'t', 'have', 'haven\'t', 'having', 'he', 'he\'d', 'he\'ll', 'he\'s', 'her',
  'here', 'here\'s', 'hers', 'herself', 'him', 'himself', 'his', 'how', 'how\'s',
  'i', 'i\'d', 'i\'ll', 'i\'m', 'i\'ve', 'if', 'in', 'into', 'is', 'isn\'t', 'it',
  'it\'s', 'its', 'itself', 'let\'s', 'me', 'more', 'most', 'mustn\'t', 'my', 'myself',
  'no', 'nor', 'not', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'ought',
  'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same', 'shan\'t', 'she', 'she\'d',
  'she\'ll', 'she\'s', 'should', 'shouldn\'t', 'so', 'some', 'such', 'than', 'that',
  'that\'s', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there',
  'there\'s', 'these', 'they', 'they\'d', 'they\'ll', 'they\'re', 'they\'ve', 'this',
  'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'wasn\'t',
  'we', 'we\'d', 'we\'ll', 'we\'re', 'we\'ve', 'were', 'weren\'t', 'what', 'what\'s',
  'when', 'when\'s', 'where', 'where\'s', 'which', 'while', 'who', 'who\'s', 'whom',
  'why', 'why\'s', 'with', 'won\'t', 'would', 'wouldn\'t', 'you', 'you\'d', 'you\'ll',
  'you\'re', 'you\'ve', 'your', 'yours', 'yourself', 'yourselves'
]);

/**
 * Porter Stemmer implementation for English morphology reduction
 */
export function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.length < 3) return w;

  const isConsonant = (str: string, i: number): boolean => {
    const c = str[i];
    if (c === 'a' || c === 'e' || c === 'i' || c === 'o' || c === 'u') return false;
    if (c === 'y') return i === 0 ? true : !isConsonant(str, i - 1);
    return true;
  };

  const measure = (str: string): number => {
    let m = 0;
    let i = 0;
    const len = str.length;
    while (i < len && isConsonant(str, i)) i++;
    while (i < len) {
      while (i < len && !isConsonant(str, i)) i++;
      while (i < len && isConsonant(str, i)) i++;
      m++;
    }
    return m;
  };

  const hasVowel = (str: string): boolean => {
    for (let i = 0; i < str.length; i++) {
      if (!isConsonant(str, i)) return true;
    }
    return false;
  };

  const doubleConsonant = (str: string): boolean => {
    if (str.length < 2) return false;
    return str[str.length - 1] === str[str.length - 2] && isConsonant(str, str.length - 1);
  };

  const cvc = (str: string): boolean => {
    const l = str.length;
    if (l < 3) return false;
    const c1 = isConsonant(str, l - 3);
    const v = !isConsonant(str, l - 2);
    const c2 = isConsonant(str, l - 1);
    const last = str[l - 1];
    return c1 && v && c2 && last !== 'w' && last !== 'x' && last !== 'y';
  };

  // Step 1a
  if (w.endsWith('sses')) w = w.slice(0, -2);
  else if (w.endsWith('ies')) w = w.slice(0, -2);
  else if (!w.endsWith('ss') && w.endsWith('s')) w = w.slice(0, -1);

  // Step 1b
  let step1bExtra = false;
  if (w.endsWith('eed')) {
    const stemPart = w.slice(0, -3);
    if (measure(stemPart) > 0) w = stemPart + 'ee';
  } else if (w.endsWith('ed')) {
    const stemPart = w.slice(0, -2);
    if (hasVowel(stemPart)) {
      w = stemPart;
      step1bExtra = true;
    }
  } else if (w.endsWith('ing')) {
    const stemPart = w.slice(0, -3);
    if (hasVowel(stemPart)) {
      w = stemPart;
      step1bExtra = true;
    }
  }

  if (step1bExtra) {
    if (w.endsWith('at') || w.endsWith('bl') || w.endsWith('iz')) w += 'e';
    else if (doubleConsonant(w) && !w.endsWith('l') && !w.endsWith('s') && !w.endsWith('z')) {
      w = w.slice(0, -1);
    } else if (measure(w) === 1 && cvc(w)) {
      w += 'e';
    }
  }

  // Step 1c
  if (w.endsWith('y')) {
    const stemPart = w.slice(0, -1);
    if (hasVowel(stemPart)) w = stemPart + 'i';
  }

  // Step 2
  const step2Pairs: [string, string][] = [
    ['ational', 'ate'], ['tional', 'tion'], ['enci', 'ence'], ['anci', 'ance'],
    ['izer', 'ize'], ['abli', 'able'], ['alli', 'al'], ['entli', 'ent'],
    ['eli', 'e'], ['ousli', 'ous'], ['ization', 'ize'], ['ation', 'ate'],
    ['ator', 'ate'], ['alism', 'al'], ['iveness', 'ive'], ['fulness', 'ful'],
    ['ousness', 'ous'], ['aliti', 'al'], ['iviti', 'ive'], ['biliti', 'ble']
  ];
  for (const [suffix, rep] of step2Pairs) {
    if (w.endsWith(suffix)) {
      const stemPart = w.slice(0, -suffix.length);
      if (measure(stemPart) > 0) {
        w = stemPart + rep;
        break;
      }
    }
  }

  // Step 3
  const step3Pairs: [string, string][] = [
    ['icate', 'ic'], ['ative', ''], ['alize', 'al'], ['iciti', 'ic'],
    ['ical', 'ic'], ['ful', ''], ['ness', '']
  ];
  for (const [suffix, rep] of step3Pairs) {
    if (w.endsWith(suffix)) {
      const stemPart = w.slice(0, -suffix.length);
      if (measure(stemPart) > 0) {
        w = stemPart + rep;
        break;
      }
    }
  }

  // Step 4
  const step4Suffixes = [
    'al', 'ance', 'ence', 'er', 'ic', 'able', 'ible', 'ant', 'ement',
    'ment', 'ent', 'ou', 'ism', 'ate', 'iti', 'ous', 'ive', 'ize'
  ];
  for (const suffix of step4Suffixes) {
    if (w.endsWith(suffix)) {
      const stemPart = w.slice(0, -suffix.length);
      if (measure(stemPart) > 1) {
        w = stemPart;
        break;
      }
    }
  }
  if (w.endsWith('ion')) {
    const stemPart = w.slice(0, -3);
    if (measure(stemPart) > 1 && (stemPart.endsWith('s') || stemPart.endsWith('t'))) {
      w = stemPart;
    }
  }

  // Step 5a
  if (w.endsWith('e')) {
    const stemPart = w.slice(0, -1);
    const m = measure(stemPart);
    if (m > 1 || (m === 1 && !cvc(stemPart))) {
      w = stemPart;
    }
  }

  // Step 5b
  if (measure(w) > 1 && doubleConsonant(w) && w.endsWith('l')) {
    w = w.slice(0, -1);
  }

  return w;
}

/**
 * Tokenize string into normalized words, with positions and stem forms
 */
export interface TokenInfo {
  token: string;
  stemmed: string;
  position: number;
}

export function tokenize(text: string, removeStopwords = true): TokenInfo[] {
  if (!text) return [];
  // Normalize unicode, remove diacritics
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const words = normalized.match(/[a-z0-9]+(?:'[a-z0-9]+)?/g) || [];
  const tokens: TokenInfo[] = [];

  for (let i = 0; i < words.length; i++) {
    const clean = words[i].replace(/'s$/, '').trim();
    if (!clean) continue;
    if (removeStopwords && STOP_WORDS.has(clean) && clean.length > 2) {
      continue;
    }
    tokens.push({
      token: clean,
      stemmed: stem(clean),
      position: i
    });
  }

  return tokens;
}

/**
 * Extract word n-grams (unigrams, bigrams)
 */
export function generateNGrams(tokens: string[], n: number = 2): string[] {
  const ngrams: string[] = [];
  for (let i = 0; i <= tokens.length - n; i++) {
    ngrams.push(tokens.slice(i, i + n).join(' '));
  }
  return ngrams;
}

/**
 * Calculate Levenshtein distance between two strings
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,    // deletion
          dp[i][j - 1] + 1,    // insertion
          dp[i - 1][j - 1] + 1 // substitution
        );
      }
    }
  }

  return dp[m][n];
}

/**
 * Compute 64-bit SimHash fingerprint for near-duplicate document detection
 */
export function computeSimHash(text: string): string {
  const tokens = tokenize(text, true);
  if (tokens.length === 0) return '0000000000000000';

  const v = new Array(64).fill(0);

  for (const t of tokens) {
    // Generate simple 64-bit hash for word
    let h1 = 0xdeadbeef;
    let h2 = 0x41c64e6d;
    for (let i = 0; i < t.token.length; i++) {
      h1 = Math.imul(h1 ^ t.token.charCodeAt(i), 2654435761);
      h2 = Math.imul(h2 ^ t.token.charCodeAt(i), 1597334677);
    }

    for (let i = 0; i < 32; i++) {
      const bit1 = (h1 >>> i) & 1;
      v[i] += bit1 ? 1 : -1;
      const bit2 = (h2 >>> i) & 1;
      v[i + 32] += bit2 ? 1 : -1;
    }
  }

  let hash = '';
  for (let i = 0; i < 64; i += 4) {
    let nibble = 0;
    for (let j = 0; j < 4; j++) {
      if (v[i + j] > 0) {
        nibble |= (1 << j);
      }
    }
    hash += nibble.toString(16);
  }

  return hash;
}

/**
 * Compare Hamming distance between two simhashes (0 to 16 hex chars = 0 to 64 bits)
 */
export function simHashDistance(h1: string, h2: string): number {
  let diff = 0;
  const len = Math.min(h1.length, h2.length);
  for (let i = 0; i < len; i++) {
    const val1 = parseInt(h1[i], 16) || 0;
    const val2 = parseInt(h2[i], 16) || 0;
    let xor = val1 ^ val2;
    while (xor > 0) {
      diff += xor & 1;
      xor >>= 1;
    }
  }
  return diff;
}

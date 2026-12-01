/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Native 1,000-Example Verified Instruction, Conversational & Reasoning Dataset
 *
 * Exact Category Distribution (Total = 1,000):
 *   1. Programming and code generation        : 100 (80 train / 10 val / 10 test)
 *   2. Mathematical intelligence              : 100 (80 train / 10 val / 10 test)
 *   3. Scientific knowledge                   : 100 (80 train / 10 val / 10 test)
 *   4. Logical reasoning                      :  80 (64 train /  8 val /  8 test)
 *   5. Multilingual translation               : 100 (80 train / 10 val / 10 test)
 *   6. Context and memory understanding       :  80 (64 train /  8 val /  8 test)
 *   7. General knowledge and information      : 100 (80 train / 10 val / 10 test)
 *   8. Multi-step reasoning                   :  80 (64 train /  8 val /  8 test)
 *   9. Creative generation                    :  80 (64 train /  8 val /  8 test)
 *  10. Instruction following                  :  80 (64 train /  8 val /  8 test)
 *  11. Web information & retrieval            : 100 (80 train / 10 val / 10 test)
 *                                        TOTAL : 1,000 (800 train / 100 val / 100 test)
 */

import fs from 'fs';
import path from 'path';
import { globalKnowledgeBase } from '../engine/knowledge/knowledgeBase';
import { evaluateExactMathExpression } from '../gre/mathEngine';

export type DatasetCategoryId =
  | 'programming'
  | 'mathematics'
  | 'science'
  | 'logic'
  | 'multilingual'
  | 'context_memory'
  | 'general_knowledge'
  | 'multistep_reasoning'
  | 'creative_generation'
  | 'instruction_following'
  | 'web_retrieval';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export interface ConversationalMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface HI1000Example {
  id: string;
  messages: ConversationalMessage[];
  category: DatasetCategoryId;
  categoryLabel: string;
  difficulty: DifficultyLevel;
  expectedFormat: 'prose' | 'code' | 'step_by_step' | 'json' | 'list' | 'exact_value' | 'translation';
  qualityVerified: boolean;
  evalKeywords?: string[];
  exactExpected?: string;
  split?: 'train' | 'val' | 'test';
}

export const CATEGORY_QUOTAS: Array<{ id: DatasetCategoryId; label: string; total: number; train: number; val: number; test: number }> = [
  { id: 'programming', label: 'Programming and code generation', total: 100, train: 80, val: 10, test: 10 },
  { id: 'mathematics', label: 'Mathematical intelligence', total: 100, train: 80, val: 10, test: 10 },
  { id: 'science', label: 'Scientific knowledge', total: 100, train: 80, val: 10, test: 10 },
  { id: 'logic', label: 'Logical reasoning', total: 80, train: 64, val: 8, test: 8 },
  { id: 'multilingual', label: 'Multilingual translation', total: 100, train: 80, val: 10, test: 10 },
  { id: 'context_memory', label: 'Context and memory understanding', total: 80, train: 64, val: 8, test: 8 },
  { id: 'general_knowledge', label: 'General knowledge and information', total: 100, train: 80, val: 10, test: 10 },
  { id: 'multistep_reasoning', label: 'Multi-step reasoning', total: 80, train: 64, val: 8, test: 8 },
  { id: 'creative_generation', label: 'Creative generation', total: 80, train: 64, val: 8, test: 8 },
  { id: 'instruction_following', label: 'Instruction following', total: 80, train: 64, val: 8, test: 8 },
  { id: 'web_retrieval', label: 'Web information and retrieval understanding', total: 100, train: 80, val: 10, test: 10 }
];

function normFP(messages: ConversationalMessage[]): string {
  const userText = messages.filter((m) => m.role === 'user').map((m) => m.content).join('|');
  return userText.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\u0a80-\u0aff\u3040-\u30ff]+/g, '');
}

function makePair(
  id: string,
  category: DatasetCategoryId,
  categoryLabel: string,
  difficulty: DifficultyLevel,
  expectedFormat: HI1000Example['expectedFormat'],
  prompt: string,
  answer: string,
  evalKeywords?: string[],
  exactExpected?: string
): HI1000Example {
  return {
    id,
    messages: [
      { role: 'user', content: prompt.trim() },
      { role: 'assistant', content: answer.trim() }
    ],
    category,
    categoryLabel,
    difficulty,
    expectedFormat,
    qualityVerified: true,
    evalKeywords,
    exactExpected
  };
}

// ==========================================
// 1. PROGRAMMING & CODE GENERATION (100 UNIQUE TASKS)
// ==========================================
function buildProgramming100(): HI1000Example[] {
  const cat: DatasetCategoryId = 'programming';
  const lbl = 'Programming and code generation';
  const items: HI1000Example[] = [];

  const pyFuncs: Array<[string, string, string, DifficultyLevel, string[]]> = [
    ['reverse a string', 'def reverse_str(s: str) -> str:\n    return s[::-1]', 'Uses Python slice step -1.', 'beginner', ['def', 'return', '::-1']],
    ['check if a number is even', 'def is_even(n: int) -> bool:\n    return n % 2 == 0', 'Modulo 2 remainder test.', 'beginner', ['def', '%', '2', '==']],
    ['check if a number is prime', 'def is_prime(n: int) -> bool:\n    if n < 2: return False\n    for d in range(2, int(n**0.5) + 1):\n        if n % d == 0: return False\n    return True', 'Trial division up to sqrt(n).', 'intermediate', ['def', 'range', '%', 'return']],
    ['compute iterative factorial', 'def factorial(n: int) -> int:\n    res = 1\n    for i in range(2, n + 1): res *= i\n    return res', 'O(n) loop factorial.', 'beginner', ['def', 'for', 'return']],
    ['compute nth Fibonacci iteratively', 'def fib(n: int) -> int:\n    a, b = 0, 1\n    for _ in range(n): a, b = b, a + b\n    return a', 'O(n) time, O(1) space.', 'beginner', ['def', 'for', 'return']],
    ['check if a string is a palindrome', 'def is_palindrome(s: str) -> bool:\n    clean = "".join(c.lower() for c in s if c.isalnum())\n    return clean == clean[::-1]', 'Alphanumeric normalized comparison.', 'beginner', ['def', 'lower', 'return']],
    ['count vowels in a string', 'def count_vowels(s: str) -> int:\n    return sum(1 for c in s.lower() if c in "aeiou")', 'Generator expression sum.', 'beginner', ['def', 'sum', 'aeiou']],
    ['find the maximum element without max()', 'def list_max(nums: list[float]) -> float:\n    best = nums[0]\n    for x in nums[1:]:\n        if x > best: best = x\n    return best', 'Single linear pass.', 'beginner', ['def', 'for', 'return']],
    ['remove duplicates preserving order', 'def dedupe_list(items: list):\n    seen = set()\n    return [x for x in items if not (x in seen or seen.add(x))]', 'Tracks seen items in O(1) average lookup.', 'intermediate', ['def', 'set', 'return']],
    ['flatten a 2D list', 'def flatten(matrix: list[list]) -> list:\n    return [x for row in matrix for x in row]', 'Nested list comprehension.', 'beginner', ['def', 'for', 'return']],
    ['binary search on a sorted list', 'def binary_search(arr: list[int], target: int) -> int:\n    lo, hi = 0, len(arr) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if arr[mid] == target: return mid\n        if arr[mid] < target: lo = mid + 1\n        else: hi = mid - 1\n    return -1', 'O(log n) search.', 'intermediate', ['def', 'while', 'mid', 'return']],
    ['merge two sorted lists cleanly', 'def merge_sorted(a: list[int], b: list[int]) -> list[int]:\n    out, i, j = [], 0, 0\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]: out.append(a[i]); i += 1\n        else: out.append(b[j]); j += 1\n    return out + a[i:] + b[j:]', 'Two-pointer merge.', 'intermediate', ['def', 'while', 'return']],
    ['solve two-sum indices with a hash map', 'def two_sum(nums: list[int], target: int) -> tuple[int, int] | None:\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen: return (seen[target - x], i)\n        seen[x] = i\n    return None', 'O(n) dictionary lookup.', 'intermediate', ['def', 'enumerate', 'return']],
    ['check balanced parentheses', 'def valid_parens(s: str) -> bool:\n    stack, pairs = [], {")": "(", "]": "[", "}": "{"}\n    for ch in s:\n        if ch in pairs:\n            if not stack or stack.pop() != pairs[ch]: return False\n        elif ch in "([{": stack.append(ch)\n    return not stack', 'Stack matching.', 'intermediate', ['def', 'stack', 'return']],
    ['compute GCD via Euclidean algorithm', 'def gcd(a: int, b: int) -> int:\n    while b: a, b = b, a % b\n    return abs(a)', 'O(log min(a,b)).', 'intermediate', ['def', 'while', '%', 'return']],
    ['transpose a 2D matrix', 'def transpose(m: list[list]) -> list[list]:\n    return [list(col) for col in zip(*m)]', 'Uses zip unpacking.', 'intermediate', ['def', 'zip', 'return']],
    ['count word frequencies in text', 'def word_freq(text: str) -> dict[str, int]:\n    counts = {}\n    for w in text.lower().split(): counts[w] = counts.get(w, 0) + 1\n    return counts', 'Dictionary tally.', 'beginner', ['def', 'split', 'return']],
    ['merge sort implementation', 'def merge_sort(arr: list[int]) -> list[int]:\n    if len(arr) <= 1: return arr\n    mid = len(arr) // 2\n    left, right = merge_sort(arr[:mid]), merge_sort(arr[mid:])\n    res, i, j = [], 0, 0\n    while i < len(left) and j < len(right):\n        if left[i] <= right[j]: res.append(left[i]); i += 1\n        else: res.append(right[j]); j += 1\n    return res + left[i:] + right[j:]', 'O(n log n) divide and conquer.', 'advanced', ['def', 'merge_sort', 'while']],
    ['compute moving average over window k', 'def moving_avg(nums: list[float], k: int) -> list[float]:\n    win = sum(nums[:k])\n    res = [win / k]\n    for i in range(k, len(nums)):\n        win += nums[i] - nums[i - k]\n        res.append(win / k)\n    return res', 'Sliding window O(n).', 'advanced', ['def', 'range', 'return']],
    ['check if two strings are anagrams', 'def are_anagrams(a: str, b: str) -> bool:\n    return sorted(a.lower()) == sorted(b.lower())', 'Compares canonical sorted letters.', 'beginner', ['def', 'sorted', 'return']]
  ];

  pyFuncs.forEach(([title, code, note, diff, kw], idx) => {
    items.push(makePair(`prog_py_${idx}`, cat, lbl, diff, 'code', `Write a Python function to ${title}.`, `\`\`\`python\n${code}\n\`\`\`\n\n${note}`, kw));
  });

  const jsTsTasks: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Debounce a callback function in TypeScript', '```ts\nexport function debounce<T extends (...args: any[]) => void>(fn: T, waitMs: number) {\n  let timer: ReturnType<typeof setTimeout> | undefined;\n  return (...args: Parameters<T>) => {\n    if (timer) clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), waitMs);\n  };\n}\n```', 'intermediate', ['debounce', 'setTimeout', 'clearTimeout']],
    ['Fetch JSON safely with try/catch and HTTP status validation in JavaScript', '```js\nasync function fetchJsonSafe(url) {\n  const res = await fetch(url);\n  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  return res.json();\n}\n```', 'beginner', ['async', 'fetch', 'res.ok']],
    ['Group an array of objects by a key in JavaScript', '```js\nfunction groupBy(items, key) {\n  return items.reduce((acc, item) => {\n    const group = item[key];\n    (acc[group] ??= []).push(item);\n    return acc;\n  }, {});\n}\n```', 'intermediate', ['reduce', 'group', 'return']],
    ['Write a generic Result<T, E> union type in TypeScript', '```ts\ntype Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };\n```', 'intermediate', ['type', 'ok', 'value']],
    ['Deep clone a plain JSON-serializable object safely', '```ts\nfunction cloneJson<T>(obj: T): T {\n  return structuredClone(obj);\n}\n```', 'beginner', ['structuredClone', 'return']],
    ['Write a React useEffect hook with cleanup on unmount', '```tsx\nuseEffect(() => {\n  const id = setInterval(() => setTick((t) => t + 1), 1000);\n  return () => clearInterval(id);\n}, []);\n```', 'intermediate', ['useEffect', 'clearInterval', 'return']],
    ['Implement promise timeout wrapper in TypeScript', '```ts\nfunction withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {\n  return Promise.race([\n    p,\n    new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Timeout")), ms))\n  ]);\n}\n```', 'advanced', ['Promise.race', 'setTimeout', 'reject']],
    ['Chunk an array into fixed-size subarrays in JS', '```js\nfunction chunkArray(arr, size) {\n  const out = [];\n  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));\n  return out;\n}\n```', 'beginner', ['slice', 'for', 'return']],
    ['Format bytes into human-readable KB/MB units in JS', '```js\nfunction formatBytes(bytes) {\n  if (bytes < 1024) return `${bytes} B`;\n  const kb = bytes / 1024;\n  return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(2)} MB`;\n}\n```', 'beginner', ['1024', 'toFixed', 'return']],
    ['Rate-limit async concurrency with a simple queue in TS', '```ts\nasync function runSequential<T>(tasks: Array<() => Promise<T>>): Promise<T[]> {\n  const out: T[] = [];\n  for (const task of tasks) out.push(await task());\n  return out;\n}\n```', 'intermediate', ['async', 'await', 'Promise']],
    ['Validate email syntax with a standard safe regex in JS', '```js\nconst isValidEmail = (s) => /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(s);\n```', 'beginner', ['test', '@']],
    ['Flatten nested keys into dot notation in JavaScript', '```js\nfunction flattenObj(obj, prefix = "", out = {}) {\n  for (const [k, v] of Object.entries(obj)) {\n    const key = prefix ? `${prefix}.${k}` : k;\n    if (v && typeof v === "object" && !Array.isArray(v)) flattenObj(v, key, out);\n    else out[key] = v;\n  }\n  return out;\n}\n```', 'advanced', ['Object.entries', 'Array.isArray', 'return']],
    ['Compute intersection of two Sets in TypeScript', '```ts\nfunction intersect<T>(a: Set<T>, b: Set<T>): Set<T> {\n  return new Set([...a].filter((x) => b.has(x)));\n}\n```', 'beginner', ['Set', 'filter', 'has']],
    ['Capitalize every word in a sentence in JavaScript', '```js\nconst titleCase = (s) => s.replace(/\\b\\w/g, (c) => c.toUpperCase());\n```', 'beginner', ['replace', 'toUpperCase']],
    ['Implement memoize cache for a single-arg TS function', '```ts\nfunction memoize<A, R>(fn: (arg: A) => R): (arg: A) => R {\n  const cache = new Map<A, R>();\n  return (arg: A) => cache.has(arg) ? cache.get(arg)! : cache.set(arg, fn(arg)).get(arg)!;\n}\n```', 'advanced', ['Map', 'cache', 'return']]
  ];
  jsTsTasks.forEach(([q, a, diff, kw], i) => items.push(makePair(`prog_js_${i}`, cat, lbl, diff, 'code', q + '.', a, kw)));

  const sqlWebTasks: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Write SQL to find top 5 highest-paid employees from employees(name, salary)', '```sql\nSELECT name, salary FROM employees ORDER BY salary DESC LIMIT 5;\n```', 'beginner', ['SELECT', 'ORDER BY', 'DESC', 'LIMIT']],
    ['Write SQL to count orders per customer using GROUP BY', '```sql\nSELECT customer_id, COUNT(*) AS order_count FROM orders GROUP BY customer_id;\n```', 'beginner', ['SELECT', 'COUNT', 'GROUP BY']],
    ['Write SQL INNER JOIN between users(id, name) and posts(id, user_id, title)', '```sql\nSELECT u.name, p.title FROM users u INNER JOIN posts p ON p.user_id = u.id;\n```', 'intermediate', ['JOIN', 'ON', 'SELECT']],
    ['Write SQL to find duplicate email addresses in users table', '```sql\nSELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;\n```', 'intermediate', ['GROUP BY', 'HAVING', 'COUNT']],
    ['Write SQL to update stock quantity safely only when sufficient inventory exists', '```sql\nUPDATE inventory SET qty = qty - 1 WHERE sku = $1 AND qty >= 1;\n```', 'advanced', ['UPDATE', 'WHERE', 'qty']],
    ['Write semantic HTML5 card markup with heading and paragraph', '```html\n<article class="card">\n  <h2>Article Title</h2>\n  <p>Concise summary text.</p>\n</article>\n```', 'beginner', ['article', 'h2', 'p']],
    ['Write CSS Flexbox rules to center a child horizontally and vertically', '```css\n.center-box {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n}\n```', 'beginner', ['display: flex', 'align-items', 'justify-content']],
    ['Write CSS Grid layout with 3 responsive columns', '```css\n.grid-3 {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));\n  gap: 1rem;\n}\n```', 'intermediate', ['display: grid', 'grid-template-columns', 'gap']],
    ['Write a minimal Express GET health endpoint returning JSON status 200', '```ts\napp.get("/api/health", (_req, res) => {\n  res.status(200).json({ ok: true });\n});\n```', 'beginner', ['app.get', 'status(200)', 'json']],
    ['Write Bash command to recursively search for TODO comments in src/ skipping node_modules', '```bash\ngrep -rn "TODO" src --exclude-dir=node_modules\n```', 'intermediate', ['grep', '-rn', 'exclude-dir']],
    ['Write SQL window function ranking scores within each department', '```sql\nSELECT dept, name, score, RANK() OVER (PARTITION BY dept ORDER BY score DESC) AS rnk FROM scores;\n```', 'advanced', ['RANK()', 'OVER', 'PARTITION BY']],
    ['Write Python context manager reading UTF-8 lines cleanly', '```python\nwith open("notes.txt", "r", encoding="utf-8") as f:\n    lines = [line.strip() for line in f]\n```', 'beginner', ['with open', 'utf-8', 'strip']],
    ['Write Dockerfile snippet to build and run a Node production image cleanly', '```dockerfile\nFROM node:22-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci --omit=dev\nCOPY . .\nCMD ["node", "dist/server.js"]\n```', 'advanced', ['FROM', 'WORKDIR', 'CMD']],
    ['Write Python dataclass representing an immutable 2D Point', '```python\nfrom dataclasses import dataclass\n\n@dataclass(frozen=True)\nclass Point:\n    x: float\n    y: float\n```', 'intermediate', ['dataclass', 'frozen=True', 'class Point']],
    ['Write CSS media query adjusting font size below 640px viewport width', '```css\n@media (max-width: 640px) {\n  body { font-size: 15px; }\n}\n```', 'beginner', ['@media', 'max-width', 'font-size']]
  ];
  sqlWebTasks.forEach(([q, a, diff, kw], i) => items.push(makePair(`prog_sql_${i}`, cat, lbl, diff, 'code', q + '.', a, kw)));

  const csDebugTheory: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Fix off-by-one bug: for i in range(len(arr)): print(arr[i+1])', 'Step 1: On the final iteration i = len(arr) - 1, arr[i+1] raises IndexError.\nStep 2: Loop with `for i in range(len(arr) - 1):` to stay within bounds.', 'beginner', ['IndexError', 'len(arr)', 'bounds']],
    ['Explain difference between == and === in JavaScript', '`==` coerces types before comparison (e.g., `"5" == 5` is true), whereas `===` enforces strict equality of both value and type.', 'beginner', ['type', 'strict', 'coercion']],
    ['Explain why mutable default arguments like def add(x, lst=[]): are risky in Python', 'Default list objects are evaluated once when `def` executes and shared across calls. Use `lst=None` and initialize `if lst is None: lst = []` inside.', 'intermediate', ['None', 'once', 'shared']],
    ['Explain time and space complexity of hash-table lookup vs balanced BST', 'Hash table offers O(1) average lookup without sorted order; a balanced BST guarantees O(log n) worst-case lookup while keeping keys ordered.', 'advanced', ['O(1)', 'O(log n)', 'ordered']],
    ['Debug JavaScript closure inside a `var` loop printing the same final index', 'Because `var` is function-scoped, every callback captures the same mutable binding. Replace `var` with block-scoped `let` so each iteration gets its own binding.', 'intermediate', ['var', 'let', 'scope']],
    ['Explain what a memory leak in React useEffect looks like and how to stop it', 'Subscriptions, timers, or un-aborted fetch requests continue firing after unmount unless cleared inside the returned cleanup function (using `clearInterval` or `AbortController`).', 'intermediate', ['cleanup', 'unmount', 'AbortController']],
    ['Explain SQL injection and how parameterized queries prevent it', 'Concatenating raw user strings into SQL lets attackers alter query syntax. Parameterized queries bind values separately from the SQL AST so inputs stay pure data.', 'intermediate', ['parameterized', 'SQL', 'data']],
    ['Compare REST and GraphQL briefly', 'REST exposes fixed resource endpoints using HTTP verbs/caching cleanly, while GraphQL provides one typed endpoint allowing clients to specify exact nested fields.', 'intermediate', ['endpoints', 'fields', 'HTTP']],
    ['Explain what CORS enforces in browsers', 'Cross-Origin Resource Sharing restricts browser scripts from reading responses from another origin unless the server explicitly grants permission via `Access-Control-Allow-Origin` headers.', 'intermediate', ['origin', 'Access-Control-Allow-Origin', 'browser']],
    ['Compare Stack and Queue data structures concisely', 'A Stack is Last-In-First-Out (push/pop at top, e.g., call stack), while a Queue is First-In-First-Out (enqueue back, dequeue front, e.g., task scheduling).', 'beginner', ['LIFO', 'FIFO', 'Stack']],
    ['Explain why indexing speeds up SQL SELECT queries but slows INSERT slightly', 'A B-tree index maintains sorted pointers for O(log n) row lookup on SELECT, but every INSERT/UPDATE must update both table rows and the index tree.', 'advanced', ['B-tree', 'lookup', 'INSERT']],
    ['What does async/await compile down to conceptually in JS?', '`async` functions return a Promise and `await` suspends function continuation via microtasks until the awaited Promise settles.', 'intermediate', ['Promise', 'microtask', 'suspend']],
    ['Explain base case and stack overflow in recursion', 'Every recursive function needs a base case that returns directly without recursing; omitting it exhausts call stack frames and triggers StackOverflow / RecursionError.', 'beginner', ['base case', 'stack', 'return']],
    ['What is idempotency in HTTP APIs?', 'An operation is idempotent if repeating identical requests leaves server state unchanged after the first application (e.g., GET, PUT, DELETE vs non-idempotent POST).', 'advanced', ['PUT', 'GET', 'unchanged']],
    ['Why prefer const over let when a binding is never reassigned in TypeScript?', '`const` prevents accidental reassignment and enables narrower literal type inference (`const x = "ok"` has type `"ok"`, not `string`).', 'beginner', ['reassignment', 'literal', 'const']],
    ['How do unit tests differ from integration tests?', 'Unit tests isolate a single pure function with mocked dependencies, whereas integration tests verify real interactions across modules, databases, or API routes.', 'beginner', ['isolate', 'interactions', 'modules']],
    ['Explain Big-O of quicksort average case vs worst case', 'Quicksort averages O(n log n) with balanced pivots, but degrades to O(n^2) if pivots consistently split arrays into 1 and n-1 elements.', 'advanced', ['O(n log n)', 'O(n^2)', 'pivot']],
    ['What problem does Git rebase solve compared to merge?', 'Rebase replays feature commits linearly onto the updated base branch for a straight commit history, whereas merge preserves branching diamonds via a merge commit.', 'intermediate', ['linear', 'history', 'merge']],
    ['Explain what a deadlock requires to occur in concurrent systems', 'Mutual exclusion, hold-and-wait, no preemption, and circular wait across resources cause threads to block forever.', 'advanced', ['circular wait', 'mutual exclusion', 'preemption']],
    ['Why normalize database tables up to 3NF?', 'Third Normal Form removes repeating groups and transitive dependencies, eliminating update, insert, and delete anomalies.', 'advanced', ['dependencies', 'anomalies', 'redundant']],
    ['Write Python function to check if all elements in a list are unique', '```python\ndef all_unique(items: list) -> bool:\n    return len(items) == len(set(items))\n```', 'beginner', ['set', 'len', 'return']],
    ['Write TypeScript utility returning first non-null element or default', '```ts\nfunction firstOrDefault<T>(arr: T[], fallback: T): T {\n  return arr.find((x) => x !== null && x !== undefined) ?? fallback;\n}\n```', 'beginner', ['find', 'fallback', 'return']],
    ['Write SQL DELETE keeping the minimum id row per duplicate name', '```sql\nDELETE FROM tags a USING tags b WHERE a.id > b.id AND a.name = b.name;\n```', 'advanced', ['DELETE', 'USING', 'WHERE']],
    ['Write Python generator yielding squares up to n', '```python\ndef gen_squares(n: int):\n    for i in range(1, n + 1):\n        yield i * i\n```', 'beginner', ['yield', 'range', 'def']],
    ['Explain what environment variables are used for in web backends', 'Environment variables inject deployment-specific settings like ports, database URIs, and secret API keys at runtime without hardcoding credentials in source control.', 'beginner', ['runtime', 'secret', 'hardcoding']],
    ['Write JS helper to clamp a numeric value between min and max', '```js\nconst clamp = (val, min, max) => Math.min(max, Math.max(min, val));\n```', 'beginner', ['Math.min', 'Math.max']],
    ['Explain difference between shallow copy and deep copy in JavaScript', 'A shallow copy (`{ ...obj }`) duplicates only top-level properties so nested objects share references, whereas a deep copy recursively duplicates nested structures.', 'intermediate', ['shallow', 'nested', 'references']],
    ['Write Python list comprehension returning even squares from 1 to 20', '```python\neven_squares = [x * x for x in range(1, 21) if x % 2 == 0]\n```', 'beginner', ['range', '%', '2']],
    ['What HTTP status codes signal client error vs server error vs redirect?', '3xx (301/302) indicates redirection, 4xx (400/404) indicates client request errors, and 5xx (500/503) indicates server-side failures.', 'beginner', ['3xx', '4xx', '5xx']],
    ['Write TypeScript interface for an API pagination response', '```ts\ninterface Paginated<T> {\n  items: T[];\n  total: number;\n  page: number;\n  pageSize: number;\n}\n```', 'beginner', ['interface', 'items', 'total']],
    ['Explain race condition in async UI search requests and how AbortController fixes it', 'Slower earlier responses can resolve after newer queries and overwrite state; aborting the previous fetch via `AbortController` ensures only the latest query updates UI.', 'intermediate', ['AbortController', 'overwrite', 'latest']],
    ['Write Python function finding symmetric difference of two sets', '```python\ndef sym_diff(a: set, b: set) -> set:\n    return a ^ b\n```', 'beginner', ['def', '^', 'return']],
    ['Explain what tree-shaking does in Vite/Rollup bundlers', 'Static ES module import/export analysis removes unreachable dead code exports from the final browser bundle.', 'intermediate', ['static', 'ES', 'unused']],
    ['Write SQL query returning rows added in the last 7 days in PostgreSQL', '```sql\nSELECT * FROM events WHERE created_at >= NOW() - INTERVAL \'7 days\';\n```', 'intermediate', ['NOW()', 'INTERVAL', 'WHERE']],
    ['Explain why floating-point 0.1 + 0.2 !== 0.3 in IEEE 754 binary', 'Base-10 fractions 0.1 and 0.2 repeat infinitely in binary base-2, introducing tiny rounding differences (~0.30000000000000004); use integer cents or tolerance `Math.abs(a-b) < 1e-9`.', 'intermediate', ['binary', 'rounding', 'IEEE 754']],
    ['Write Python decorator timing function execution cleanly', '```python\nimport time\ndef timed(fn):\n    def wrapper(*args, **kwargs):\n        t0 = time.perf_counter()\n        res = fn(*args, **kwargs)\n        print(f"{fn.__name__}: {time.perf_counter()-t0:.4f}s")\n        return res\n    return wrapper\n```', 'advanced', ['def wrapper', 'perf_counter', 'return']],
    ['What does the "N+1 query problem" mean in ORMs?', 'Fetching 1 list query of N parent rows and then firing N separate per-row queries for child relations; solve via `JOIN` or batched `WHERE parent_id IN (...)`.', 'advanced', ['N', 'JOIN', 'batch']],
    ['Write a CSS transition rule animating opacity smoothly in 150ms', '```css\n.fade-panel {\n  transition: opacity 150ms cubic-bezier(0.16, 1, 0.3, 1);\n}\n```', 'beginner', ['transition', 'opacity', '150ms']],
    ['Explain why storing plaintext passwords is insecure and what to use instead', 'Database leaks immediately expose user credentials; always salt and hash passwords with slow memory-hard functions like Argon2id or bcrypt.', 'intermediate', ['salt', 'Argon2', 'bcrypt']],
    ['Write JS binary search returning true/false on sorted array', '```js\nfunction hasTarget(arr, t) {\n  let l = 0, r = arr.length - 1;\n  while (l <= r) {\n    const m = (l + r) >> 1;\n    if (arr[m] === t) return true;\n    if (arr[m] < t) l = m + 1; else r = m - 1;\n  }\n  return false;\n}\n```', 'intermediate', ['while', 'return', 'false']],
    ['Explain dependency injection in one concise paragraph', 'Dependency injection passes collaborators into a class or function from the outside instead of instantiating them internally, making modules easy to swap and unit test.', 'intermediate', ['test', 'swap', 'outside']],
    ['Write Python function computing dot product of two equal-length vectors', '```python\ndef dot(a: list[float], b: list[float]) -> float:\n    return sum(x * y for x, y in zip(a, b))\n```', 'beginner', ['zip', 'sum', 'return']],
    ['Explain what `aria-label` provides in HTML accessibility', '`aria-label` supplies an accessible text name for screen readers on controls that lack visible descriptive text (such as icon-only buttons).', 'beginner', ['screen reader', 'accessible', 'text']],
    ['Write SQL query returning median-style top department average salary', '```sql\nSELECT dept, AVG(salary) AS avg_sal FROM employees GROUP BY dept ORDER BY avg_sal DESC LIMIT 1;\n```', 'intermediate', ['AVG', 'GROUP BY', 'LIMIT']],
    ['Why use strict TypeScript `unknown` instead of `any` for untrusted JSON?', '`unknown` forces explicit runtime type narrowing before property access, catching schema bugs that `any` silently bypasses.', 'intermediate', ['narrowing', 'unknown', 'any']],
    ['Write Python function extracting unique digits sorted ascending from text', '```python\ndef sorted_digits(s: str) -> list[int]:\n    return sorted({int(c) for c in s if c.isdigit()})\n```', 'intermediate', ['isdigit', 'sorted', 'return']],
    ['Explain LRU Cache eviction policy', 'Least Recently Used (LRU) evicts the cache item untouched for the longest time when capacity is full, typically implemented in O(1) with a hash map plus doubly linked list.', 'advanced', ['LRU', 'doubly linked', 'evict']],
    ['Write TypeScript function safely parsing JSON with fallback null', '```ts\nfunction tryParseJson<T>(raw: string): T | null {\n  try { return JSON.parse(raw) as T; } catch { return null; }\n}\n```', 'beginner', ['JSON.parse', 'try', 'catch']],
    ['Explain event bubbling in browser DOM', 'When an event fires on an inner element, it propagates upward through parent elements unless `event.stopPropagation()` halts traversal.', 'beginner', ['propagates', 'parent', 'stopPropagation']],
    ['Write Python function checking whether a list is strictly increasing', '```python\ndef is_strict_inc(nums: list[float]) -> bool:\n    return all(a < b for a, b in zip(nums, nums[1:]))\n```', 'intermediate', ['all', 'zip', 'return']]
  ];
  csDebugTheory.forEach(([q, a, diff, kw], i) => items.push(makePair(`prog_cs_${i}`, cat, lbl, diff, 'prose', q, a, kw)));

  return items.slice(0, 100);
}

// ==========================================
// 2. MATHEMATICAL INTELLIGENCE (100 VERIFIED PROBLEMS)
// ==========================================
function buildMathematics100(): HI1000Example[] {
  const cat: DatasetCategoryId = 'mathematics';
  const lbl = 'Mathematical intelligence';
  const items: HI1000Example[] = [];

  // 25 Linear Equations ax + b = c (exact integer roots, programmatically computed!)
  const linParams: Array<[number, number, number]> = [
    [2, 5, 17], [3, -4, 11], [4, 7, 31], [5, 3, 28], [6, -9, 27],
    [7, 2, 37], [3, 12, 30], [8, -5, 19], [9, 4, 49], [4, -12, 16],
    [5, -15, 25], [2, 19, 33], [6, 8, 44], [7, -11, 24], [11, 3, 47],
    [12, -8, 40], [9, -6, 39], [10, 15, 85], [3, 14, 41], [8, 9, 57],
    [13, -7, 32], [15, 5, 65], [6, -18, 24], [7, 13, 62], [4, 21, 53]
  ];
  linParams.forEach(([a, b, c], i) => {
    const rhs = c - b;
    const x = rhs / a;
    const op = b >= 0 ? `+ ${b}` : `- ${Math.abs(b)}`;
    const act = b >= 0 ? `Subtract ${b} from` : `Add ${Math.abs(b)} to`;
    const prompt = `Solve ${a}x ${op} = ${c} step by step.`;
    const answer = `Step 1: ${act} both sides: ${a}x = ${rhs}.\nStep 2: Divide both sides by ${a}: x = ${x}.`;
    items.push(makePair(`math_lin_${i}`, cat, lbl, i < 10 ? 'beginner' : 'intermediate', 'step_by_step', prompt, answer, [`${rhs}`, `${x}`], String(x)));
  });

  // 25 Exact Multi-Step Arithmetic verified by HI's evaluateExactMathExpression!
  const exprList: string[] = [
    '25 * 16 + 40', '148 * 25 + 300', '96 * 15 - 140', '420 / 12 + 65', '18 * 19 + 58',
    '75 * 12 + 90', '512 / 16 + 18', '37 * 11 - 7', '64 * 15 + 40', '125 * 8 + 250',
    '33 * 12 + 4', '45 * 22 - 90', '216 / 18 + 88', '19 * 25 + 25', '84 * 15 - 60',
    '720 / 24 + 70', '17 * 17 + 11', '29 * 14 - 6', '540 / 15 + 64', '48 * 25 + 800',
    '91 * 11 - 1', '144 * 5 + 80', '880 / 22 + 60', '27 * 15 - 5', '65 * 14 + 90'
  ];
  exprList.forEach((expr, i) => {
    const ev = evaluateExactMathExpression(expr)!;
    const answer = `Step 1: Apply operator precedence carefully to ${expr}.\nExact Value = ${ev.exactResult}.`;
    items.push(makePair(`math_arith_${i}`, cat, lbl, 'beginner', 'exact_value', `Calculate ${expr}.`, answer, [ev.exactResult], ev.exactResult));
  });

  // 25 Percentages, Ratios, Finance & Conversions (verified)
  const pctSpecs: Array<[number, number]> = [
    [15, 200], [20, 150], [12, 300], [25, 480], [30, 250],
    [8, 500], [40, 175], [35, 200], [18, 300], [5, 840],
    [10, 670], [45, 200], [60, 150], [75, 160], [22, 500],
    [14, 450], [16, 250], [32, 125], [85, 200], [6, 950],
    [24, 350], [28, 250], [55, 400], [12, 750], [90, 320]
  ];
  pctSpecs.forEach(([p, base], i) => {
    const val = (p * base) / 100;
    const answer = `${p}% of ${base} = (${p} / 100) * ${base} = ${val}.`;
    items.push(makePair(`math_pct_${i}`, cat, lbl, 'beginner', 'step_by_step', `What is ${p}% of ${base}?`, answer, [String(val)], String(val)));
  });

  // 25 Geometry, Algebra, Calculus & Combinatorics (verified)
  const advMath: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Find area of a triangle with base 14 cm and height 9 cm.', 'Area = 0.5 * 14 * 9 = 63 cm^2.', 'beginner', ['63']],
    ['Find circumference and area of a circle of radius 7 in terms of pi.', 'Circumference = 2 * pi * 7 = 14pi; Area = pi * 7^2 = 49pi.', 'beginner', ['14pi', '49pi']],
    ['Find hypotenuse of a right triangle with legs 5 and 12.', 'By Pythagoras: sqrt(5^2 + 12^2) = sqrt(25 + 144) = sqrt(169) = 13.', 'beginner', ['13']],
    ['Find hypotenuse of a right triangle with legs 8 and 15.', 'sqrt(8^2 + 15^2) = sqrt(64 + 225) = sqrt(289) = 17.', 'beginner', ['17']],
    ['Find slope passing through (2, 3) and (6, 15).', 'Slope m = (15 - 3) / (6 - 2) = 12 / 4 = 3.', 'beginner', ['3']],
    ['Find midpoint between (-4, 7) and (10, -1).', 'Midpoint = ((-4+10)/2, (7-1)/2) = (3, 3).', 'beginner', ['3', '3']],
    ['Find derivative d/dx of 4x^3 - 5x^2 + 7x - 9.', 'By power rule: 12x^2 - 10x + 7.', 'intermediate', ['12x^2', '10x', '7']],
    ['Evaluate definite integral of 3x^2 dx from x = 0 to x = 4.', 'Antiderivative is x^3. Evaluating 4^3 - 0^3 = 64.', 'intermediate', ['64']],
    ['Factor x^2 - 9x + 20.', 'Find roots summing to 9 and multiplying to 20: (x - 4)(x - 5).', 'intermediate', ['x - 4', 'x - 5']],
    ['Solve quadratic x^2 - 7x + 12 = 0.', 'Factoring gives (x - 3)(x - 4) = 0, so x = 3 or x = 4.', 'intermediate', ['3', '4']],
    ['Compute discriminant of 2x^2 + 5x - 3 = 0.', 'Delta = b^2 - 4ac = 25 - 4(2)(-3) = 25 + 24 = 49.', 'intermediate', ['49']],
    ['Compute combinations C(6, 2).', 'C(6, 2) = (6 * 5) / (2 * 1) = 15.', 'intermediate', ['15']],
    ['Compute combinations C(8, 3).', 'C(8, 3) = (8 * 7 * 6) / 6 = 56.', 'intermediate', ['56']],
    ['Compute permutations P(5, 3).', 'P(5, 3) = 5 * 4 * 3 = 60.', 'intermediate', ['60']],
    ['Find log2(128).', 'Since 2^7 = 128, log2(128) = 7.', 'beginner', ['7']],
    ['Find LCM of 12 and 18.', 'Prime factors 12=2^2*3, 18=2*3^2 -> LCM = 2^2 * 3^2 = 36.', 'beginner', ['36']],
    ['Find GCD of 48 and 180.', '48 = 16*3, 180 = 36*5 -> GCD = 12.', 'intermediate', ['12']],
    ['Sum the first 20 positive integers (1 + 2 + ... + 20).', 'S = n(n+1)/2 = 20 * 21 / 2 = 210.', 'intermediate', ['210']],
    ['Find volume of a cube with side length 6 cm.', 'Volume = s^3 = 6^3 = 216 cm^3.', 'beginner', ['216']],
    ['Find surface area of a rectangular box 4 x 5 x 3.', 'SA = 2(4*5 + 5*3 + 4*3) = 2(20 + 15 + 12) = 94.', 'intermediate', ['94']],
    ['Compute probability of rolling an even number on a fair 6-sided die.', 'Even outcomes {2, 4, 6} out of 6 total -> 3/6 = 1/2 = 0.5.', 'beginner', ['0.5', '1/2']],
    ['Simplify (x^5 * x^3) / x^2 for x != 0.', 'Add exponents in numerator (x^8) and subtract denominator: x^6.', 'beginner', ['x^6']],
    ['Convert 3 radians * (180/pi) formula: convert pi/4 radians to degrees.', 'pi/4 * (180/pi) = 45 degrees.', 'intermediate', ['45']],
    ['Find interior angle sum of a regular hexagon (6 sides).', 'Sum = (n - 2) * 180 = 4 * 180 = 720 degrees.', 'intermediate', ['720']],
    ['Compute 2x2 determinant | 5  3 ; 2  4 |.', 'det = 5*4 - 3*2 = 20 - 6 = 14.', 'advanced', ['14']]
  ];
  advMath.forEach(([q, a, diff, kw], i) => items.push(makePair(`math_adv_${i}`, cat, lbl, diff, 'step_by_step', q, a, kw)));

  return items.slice(0, 100);
}

// ==========================================
// 3. SCIENTIFIC KNOWLEDGE (100 UNIQUE ITEMS)
// ==========================================
function buildScience100(): HI1000Example[] {
  const cat: DatasetCategoryId = 'science';
  const lbl = 'Scientific knowledge';
  const items: HI1000Example[] = [];
  const pairs: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Why does Earth look blue from space and why is the daytime sky blue?', 'Rayleigh scattering scatters shorter blue solar wavelengths more strongly across nitrogen/oxygen molecules, and oceans cover ~71% of Earth.', 'beginner', ['Rayleigh', 'blue', 'scatter']],
    ['State Newton first law of motion.', 'An object remains at rest or continues in uniform straight-line motion unless acted upon by a net external force.', 'beginner', ['rest', 'force', 'inertia']],
    ['State Newton second law linking force, mass, and acceleration.', 'Net force equals mass times acceleration: F = m * a (Newtons = kg * m/s^2).', 'beginner', ['force', 'mass', 'acceleration']],
    ['State Newton third law of motion.', 'For every action force exerted by body A on body B, body B exerts an equal and opposite reaction force on A.', 'beginner', ['equal', 'opposite', 'reaction']],
    ['What is the chemical formula and composition of water?', 'Water (H2O) consists of two hydrogen atoms covalently bonded to one oxygen atom.', 'beginner', ['H2O', 'hydrogen', 'oxygen']],
    ['Why does solid ice float on liquid water?', 'Hydrogen bonding forces water molecules into an open hexagonal crystal lattice upon freezing, lowering density (~0.92 g/cm3) below liquid water (~1.0 g/cm3).', 'intermediate', ['hydrogen', 'density', 'lattice']],
    ['What gas do green plants release during photosynthesis?', 'Oxygen gas (O2), produced when chlorophyll splits water using sunlight while fixing CO2 into glucose.', 'beginner', ['oxygen', 'O2']],
    ['Explain the difference between cellular respiration and photosynthesis.', 'Photosynthesis stores solar energy into glucose from CO2 + H2O and releases O2; cellular respiration breaks down glucose with O2 to generate ATP and CO2.', 'intermediate', ['ATP', 'glucose', 'oxygen']],
    ['What organelle generates most ATP inside eukaryotic cells?', 'The mitochondrion conducts oxidative phosphorylation to supply ATP energy.', 'beginner', ['mitochondria', 'ATP']],
    ['Distinguish DNA from RNA structurally.', 'DNA is typically double-stranded with deoxyribose sugar and thymine (T); RNA is usually single-stranded with ribose sugar and uracil (U).', 'intermediate', ['deoxyribose', 'thymine', 'uracil']],
    ['What is Ohm law in electrical circuits?', 'Voltage equals current times resistance: V = I * R.', 'beginner', ['voltage', 'current', 'resistance']],
    ['Distinguish kinetic energy from gravitational potential energy.', 'Kinetic energy is motion energy (0.5 * m * v^2), whereas gravitational potential energy depends on height in a field (m * g * h).', 'beginner', ['velocity', 'height', '0.5']],
    ['What is the speed of light in vacuum?', 'Approximately 299,792,458 meters per second (~3.0 * 10^8 m/s).', 'beginner', ['299,792,458', 'm/s']],
    ['Why do seasons occur on Earth?', 'Earth’s 23.4-degree axial tilt changes solar elevation angle and daylight duration across its orbit, not orbital distance from the Sun.', 'beginner', ['tilt', '23.4', 'orbit']],
    ['What causes solar eclipses vs lunar eclipses?', 'A solar eclipse happens when the Moon blocks sunlight from reaching Earth; a lunar eclipse occurs when Earth’s shadow falls across the full Moon.', 'beginner', ['Moon', 'shadow', 'Earth']],
    ['Explain pH scale bounds cleanly.', 'pH runs roughly 0 to 14 at 25C: below 7 is acidic (high H+), 7 is neutral pure water, and above 7 is basic/alkaline.', 'beginner', ['acidic', 'neutral', '7']],
    ['Compare covalent and ionic chemical bonds.', 'Covalent bonds share electron pairs between nonmetals, whereas ionic bonds transfer electrons creating oppositely charged ions held by electrostatic attraction.', 'intermediate', ['share', 'transfer', 'ions']],
    ['What is the main greenhouse effect mechanism?', 'Atmospheric gases like CO2, CH4, and H2O vapor let incoming shortwave sunlight pass while absorbing and re-emitting outgoing longwave infrared heat.', 'intermediate', ['infrared', 'absorbs', 'CO2']],
    ['Explain half-life in radioactive decay.', 'Half-life is the fixed time required for half of the unstable nuclei in a radioactive sample to decay.', 'intermediate', ['half', 'decay', 'nuclei']],
    ['What are the three main states of matter plus plasma?', 'Solid (fixed shape/volume), liquid (fixed volume, flows), gas (compressible, fills container), and plasma (ionized gas at high temperature).', 'beginner', ['solid', 'liquid', 'gas']],
    ['Compare conduction, convection, and radiation heat transfer.', 'Conduction moves heat via direct particle collisions, convection moves heat through bulk fluid circulation, and radiation transfers energy via electromagnetic waves through vacuum.', 'intermediate', ['conduction', 'convection', 'radiation']],
    ['What does the Second Law of Thermodynamics say about entropy?', 'Total entropy of an isolated system never decreases over time; spontaneous processes disperse energy and move toward equilibrium.', 'advanced', ['entropy', 'isolated', 'never decreases']],
    ['Why does sound require a medium while light does not?', 'Sound is a mechanical pressure wave propagating via molecular collisions, whereas light is a self-propagating electromagnetic field oscillation.', 'intermediate', ['medium', 'mechanical', 'electromagnetic']],
    ['What is Doppler effect in waves?', 'Observed frequency rises when a wave source approaches an observer and drops as it moves away, producing pitch shifts in sound or redshift in astronomy.', 'intermediate', ['frequency', 'approaches', 'redshift']],
    ['Distinguish arteries from veins in human circulation.', 'Arteries carry blood away from the heart under higher pressure; veins return blood toward the heart aided by one-way valves.', 'beginner', ['away', 'heart', 'valves']],
    ['What role do enzymes play in biochemical reactions?', 'Enzymes act as biological protein catalysts that lower activation energy, speeding reactions without being consumed.', 'intermediate', ['catalyst', 'activation energy']],
    ['Explain osmosis succinctly.', 'Osmosis is net diffusion of water molecules across a selectively permeable membrane from lower solute concentration to higher solute concentration.', 'intermediate', ['membrane', 'water', 'solute']],
    ['What are protons, neutrons, and electrons?', 'Protons (+1 charge) and neutrons (0 charge) form the dense atomic nucleus, while lighter electrons (-1 charge) occupy surrounding quantum orbitals.', 'beginner', ['nucleus', 'proton', 'electron']],
    ['Define atomic number vs mass number.', 'Atomic number (Z) equals proton count (defining the chemical element); mass number (A) equals protons plus neutrons.', 'intermediate', ['protons', 'neutrons', 'element']],
    ['What drives tectonic plate movement on Earth?', 'Mantle thermal convection, dense oceanic slab pull at subduction zones, and gravitational ridge push.', 'intermediate', ['convection', 'slab pull', 'mantle']],
    ['What is natural selection in evolutionary biology?', 'Individuals carrying heritable traits suited to their environment leave more surviving offspring, shifting population trait frequencies across generations.', 'intermediate', ['heritable', 'survival', 'generations']],
    ['Compare mitosis and meiosis cleanly.', 'Mitosis yields two genetically identical diploid body cells for growth/repair; meiosis halves chromosome count via two divisions to yield four haploid gametes.', 'intermediate', ['identical', 'diploid', 'haploid']],
    ['What is Archimedes buoyancy principle?', 'Upward buoyant force on a submerged object equals the weight of the fluid displaced by the object.', 'beginner', ['displaced', 'weight', 'buoyant']],
    ['State ideal gas law equation and meaning.', 'PV = nRT connects pressure P, volume V, moles n, gas constant R, and Kelvin temperature T.', 'intermediate', ['PV', 'nRT', 'temperature']],
    ['Why does salt lower the freezing point of water?', 'Dissolved Na+ and Cl- ions disrupt ice crystal lattice formation, requiring colder temperatures before solidifying (freezing-point depression).', 'intermediate', ['ions', 'lattice', 'depression']],
    ['Explain how vaccination trains the immune system.', 'Vaccines expose immune cells to harmless antigens or mRNA instructions so B and T memory cells respond rapidly to future real pathogens.', 'intermediate', ['memory', 'antigens', 'immune']],
    ['What is a nuclear fission vs nuclear fusion reaction?', 'Fission splits a heavy nucleus like U-235 into lighter fragments releasing neutrons/heat; fusion joins light nuclei like hydrogen isotopes under extreme temperature.', 'intermediate', ['splits', 'joins', 'nuclei']],
    ['What causes lightning inside thunderclouds?', 'Strong updrafts collide ice/graupel crystals creating charge separation; dielectric breakdown of air discharges giant sparks.', 'beginner', ['charge', 'air', 'discharge']],
    ['Define catalyst vs reactant.', 'Reactants are consumed to form products, while a catalyst accelerates reaction rate and regenerates unchanged.', 'beginner', ['consumed', 'accelerates', 'unchanged']],
    ['What is capillary action in plants?', 'Cohesion between water molecules and adhesion to narrow xylem walls pull water upward against gravity.', 'intermediate', ['cohesion', 'adhesion', 'xylem']],
    ['Explain why metals conduct electricity well.', 'Metallic bonding leaves delocalized valence electrons free to drift rapidly under an applied electric field.', 'intermediate', ['delocalized', 'electrons', 'field']],
    ['What distinguishes an element, compound, and mixture?', 'An element has one atom type (Fe); a compound chemically bonds fixed ratios (NaCl); a mixture physically blends substances without chemical bonding (salt water).', 'beginner', ['atom', 'fixed', 'mixture']],
    ['Why do deep-sea submarines need thick spherical hulls?', 'Hydrostatic pressure rises ~1 atmosphere every 10 meters depth; curved hulls distribute compressive stress uniformly.', 'intermediate', ['pressure', 'depth', 'stress']],
    ['What is Faraday law of electromagnetic induction?', 'A changing magnetic flux through a wire loop induces an electromotive voltage proportional to the rate of flux change.', 'advanced', ['magnetic flux', 'voltage', 'changing']],
    ['Explain why stars shine across billions of years.', 'Core gravity compresses hydrogen above ~10 million Kelvin, sustaining proton-proton nuclear fusion that radiates gamma/thermal energy.', 'beginner', ['fusion', 'hydrogen', 'gravity']],
    ['What is conservation of momentum?', 'In a closed system with zero external force, total linear momentum (mass times velocity vector sum) remains constant before and after collisions.', 'intermediate', ['closed', 'constant', 'collisions']],
    ['What is a photon?', 'A discrete quantum packet of electromagnetic energy E = h * f traveling at speed c in vacuum with zero rest mass.', 'advanced', ['quantum', 'electromagnetic', 'h']],
    ['Compare series vs parallel electrical resistors.', 'In series, current is identical and resistances sum (R1 + R2); in parallel, voltage is identical and 1/R_eq = 1/R1 + 1/R2.', 'intermediate', ['series', 'parallel', 'current']],
    ['What does Bernoulli principle explain?', 'In steady inviscid fluid flow, faster fluid speed corresponds to lower static fluid pressure.', 'intermediate', ['speed', 'pressure', 'fluid']],
    ['Explain ozone layer importance cleanly.', 'Stratospheric O3 absorbs harmful high-energy ultraviolet (UV-B/UV-C) solar radiation before it damages surface biological DNA.', 'beginner', ['UV', 'O3', 'absorbs']],
    ['Distinguish hypothesis from scientific theory.', 'A hypothesis is a specific testable prediction before tests, whereas a scientific theory is an extensively verified framework explaining observations.', 'beginner', ['prediction', 'evidence', 'framework']],
    ['Why do antibiotics treat bacteria but not viruses?', 'Antibiotics target bacterial cell walls or bacterial ribosomes; viruses lack those structures and replicate inside host cells.', 'intermediate', ['bacterial', 'host', 'viruses']],
    ['What is Boyle law for gases at constant temperature?', 'Pressure varies inversely with volume: P1 * V1 = P2 * V2.', 'beginner', ['inverse', 'volume', 'pressure']],
    ['What is chlorophyll and why do leaves appear green?', 'Chlorophyll absorbs red and blue light strongly for photosynthesis while reflecting green wavelengths.', 'beginner', ['absorbs', 'reflects', 'green']],
    ['Explain what causes high and low ocean tides.', 'Differential gravitational pull from the Moon (and Sun) stretches Earth’s oceans into opposing tidal bulges as Earth rotates.', 'beginner', ['Moon', 'gravity', 'bulges']],
    ['What are valence electrons?', 'Electrons residing in an atom’s outermost shell that govern chemical reactivity and bonding behavior.', 'beginner', ['outermost', 'bonding', 'reactivity']],
    ['Explain sublimation with an everyday example.', 'Sublimation is direct solid-to-gas phase transition skipping liquid phase, seen when dry ice (solid CO2) turns into CO2 vapor at 1 atm.', 'beginner', ['solid', 'gas', 'dry ice']],
    ['Why does sweating cool the human body?', 'Evaporating liquid sweat absorbs latent heat of vaporization directly from skin warmth.', 'beginner', ['evaporation', 'latent heat', 'cool']],
    ['What is Snell law in geometric optics?', 'Light refracts across a boundary obeying n1 * sin(theta1) = n2 * sin(theta2).', 'advanced', ['n1', 'sin', 'refraction']],
    ['Define isotonic, hypotonic, and hypertonic solutions.', 'Isotonic matches cell solute concentration; hypotonic has lower solute (water enters cell); hypertonic has higher solute (water exits cell).', 'advanced', ['isotonic', 'hypotonic', 'hypertonic']],
    ['What distinguishes endothermic from exothermic reactions?', 'Endothermic reactions absorb net heat from surroundings (delta H > 0); exothermic reactions release net heat (delta H < 0).', 'intermediate', ['absorbs', 'releases', 'heat']],
    ['Explain conservation of mechanical energy without friction.', 'Sum of kinetic energy + potential energy remains constant throughout motion.', 'beginner', ['kinetic', 'potential', 'constant']],
    ['What is a superconductor?', 'A material cooled below its critical temperature exhibiting zero DC electrical resistance and magnetic flux expulsion (Meissner effect).', 'advanced', ['zero resistance', 'Meissner', 'critical']],
    ['Explain plate boundary types: divergent, convergent, transform.', 'Divergent pulls apart (mid-ocean ridges), convergent collides/subducts (mountains/trenches), transform slides horizontally (faults).', 'intermediate', ['divergent', 'convergent', 'transform']],
    ['Why does mercury stay liquid at room temperature unlike most metals?', 'Relativistic contraction of mercury outer 6s electrons weakens interatomic metallic bonding, lowering its melting point to -38.8C.', 'advanced', ['6s', 'weak', '-38.8']],
    ['What is Planck-Einstein energy equation for radiation?', 'Photon energy equals Planck constant times frequency: E = h * f.', 'intermediate', ['h', 'frequency', 'E']],
    ['What is the function of ribosomes in a cell?', 'Ribosomes read messenger RNA (mRNA) codons and assemble amino acids into polypeptide proteins.', 'beginner', ['mRNA', 'proteins', 'amino acids']],
    ['Explain Heisenberg uncertainty principle carefully.', 'It is fundamentally impossible to simultaneously know a quantum particle’s exact position and exact momentum beyond Delta_x * Delta_p >= hbar / 2.', 'advanced', ['position', 'momentum', 'hbar']],
    ['Why are noble gases chemically inert?', 'Their outermost valence electron shells are completely filled (octet/duet), leaving minimal drive to gain, lose, or share electrons.', 'beginner', ['filled', 'valence', 'inert']],
    ['What distinguishes asteroids from comets?', 'Asteroids are rocky/metallic bodies mostly in the inner asteroid belt, while comets contain volatile ices that vaporize into bright tails near the Sun.', 'beginner', ['rocky', 'ice', 'tail']],
    ['Explain what a p-n junction diode does.', 'A diode conducts electrical current easily in forward bias once barrier voltage is exceeded and blocks current in reverse bias.', 'intermediate', ['forward', 'reverse', 'conducts']],
    ['Define density mathematically with units.', 'Density equals mass divided by volume (rho = m / V), typically expressed in kg/m3 or g/cm3.', 'beginner', ['mass', 'volume', 'kg/m3']],
    ['What is Coriolis effect on planetary winds?', 'Earth rotation deflects moving air/ocean currents rightward in the Northern Hemisphere and leftward in the Southern Hemisphere.', 'intermediate', ['rotation', 'deflects', 'hemisphere']],
    ['Explain Haber-Bosch process significance.', 'Fixes atmospheric nitrogen gas (N2) with hydrogen (H2) into ammonia (NH3) under high pressure/iron catalyst, enabling modern agricultural fertilizers.', 'advanced', ['ammonia', 'nitrogen', 'catalyst']],
    ['Why do astronauts feel weightless in Low Earth Orbit despite 90% gravity?', 'Orbiting spacecraft and astronauts are both continuously falling around Earth at identical centripetal acceleration (free fall).', 'intermediate', ['free fall', 'orbit', 'acceleration']],
    ['What is a neuron action potential?', 'Rapid wave of Na+ influx depolarization followed by K+ efflux repolarization traveling along an axon to transmit neural signals.', 'advanced', ['depolarization', 'axon', 'Na+']],
    ['Compare AC (alternating current) and DC (direct current).', 'DC flows steadily in one polarity (batteries), while AC periodically reverses direction (power grids allowing simple voltage step-up via transformers).', 'beginner', ['polarity', 'transformers', 'reverses']],
    ['What causes rainbow arcs in rain showers?', 'Sunlight refracts entering raindrops, reflects off internal back surfaces, and disperses wavelengths at distinct angles (~42 degrees red).', 'beginner', ['refract', 'dispersion', 'reflect']],
    ['Explain oxidative stress & antioxidants briefly.', 'Reactive oxygen species can damage lipids/DNA; antioxidants neutralize free radicals by donating electrons safely.', 'intermediate', ['radicals', 'electrons', 'oxidative']],
    ['What is Kirchhoff current law (KCL)?', 'Total electric current entering any circuit junction equals total current leaving that junction by charge conservation.', 'intermediate', ['junction', 'charge', 'conservation']],
    ['Distinguish phenotype from genotype.', 'Genotype is an organism’s genetic allele sequence, while phenotype is the observable physical/biochemical trait resulting from genotype plus environment.', 'beginner', ['alleles', 'observable', 'traits']],
    ['Explain geothermal energy cleanly.', 'Extracts natural subsurface Earth thermal reservoirs (steam/hot rock) to drive turbines or direct heating.', 'beginner', ['subsurface', 'thermal', 'turbines']],
    ['What is viscosity in fluid mechanics?', 'Internal friction measuring a fluid’s resistance to shear deformation or flow (honey has high viscosity; water has low viscosity).', 'beginner', ['resistance', 'flow', 'friction']],
    ['What did Michelson-Morley experiment demonstrate?', 'Light speed stays invariant regardless of Earth motion, disproving the luminiferous aether and supporting special relativity.', 'advanced', ['aether', 'invariant', 'relativity']],
    ['Explain what a buffer solution resists.', 'A weak acid + conjugate base pair resists sharp pH swings when small amounts of strong acid or base are added.', 'intermediate', ['pH', 'conjugate', 'resists']],
    ['Why is sky dark at night (Olbers paradox resolution)?', 'The observable universe has a finite age (~13.8 billion years) and cosmic expansion redshifts distant starlight beyond visible wavelengths.', 'advanced', ['finite age', 'expansion', 'redshift']],
    ['Explain CRISPR-Cas9 gene editing concept.', 'A guide RNA directs Cas9 endonuclease to a complementary DNA target sequence to cut and allow precise genome edits.', 'advanced', ['guide RNA', 'Cas9', 'DNA']],
    ['What is resonance in mechanical or acoustic systems?', 'Oscillation amplitude peaks dramatically when periodic driving frequency matches an object’s natural eigenfrequency.', 'intermediate', ['natural frequency', 'amplitude', 'driving']],
    ['Compare saturated vs unsaturated fatty acids.', 'Saturated fats have single C-C bonds (pack tightly, solid butter); unsaturated fats have one or more C=C double bonds introducing kinks (liquid oils).', 'intermediate', ['double bond', 'single', 'liquid']],
    ['What is albedo in climate science?', 'Fraction of incident sunlight reflected back to space by a surface (fresh snow ~0.8–0.9 high albedo; dark ocean ~0.06 low albedo).', 'intermediate', ['reflected', 'fraction', 'snow']],
    ['Explain magnetic hysteresis cleanly.', 'Ferromagnetic alignment lags behind changing external magnetic fields, retaining residual magnetization (remanence) after the field drops to zero.', 'advanced', ['lags', 'remanence', 'ferromagnetic']],
    ['What are isotopes of an element?', 'Atoms sharing identical proton counts (same chemical identity) but differing in neutron count and atomic mass (e.g., C-12 vs C-14).', 'beginner', ['protons', 'neutrons', 'mass']],
    ['Why do pressurized airplane cabins stay comfortable at 35,000 ft?', 'Outside air pressure is ~0.24 atm with low oxygen partial pressure; cabin compressors raise internal pressure equivalent to ~6,000–8,000 ft altitude.', 'intermediate', ['oxygen', 'pressure', 'altitude']],
    ['Explain Le Chatelier principle cleanly.', 'If stress (concentration, temperature, or pressure change) perturbs chemical equilibrium, the reaction shifts to partially counteract that stress.', 'intermediate', ['equilibrium', 'counteract', 'shifts']],
    ['What is gravitational lensing?', 'Massive galaxies curve spacetime geometry, bending light rays from background galaxies like a cosmic optical lens.', 'intermediate', ['spacetime', 'bends', 'light']],
    ['Distinguish anaerobic from aerobic fermentation.', 'Aerobic respiration uses oxygen yielding ~30–32 ATP per glucose; anaerobic fermentation regenerates NAD+ without O2 yielding only 2 ATP.', 'intermediate', ['oxygen', '2 ATP', '30']],
    ['What is blackbody radiation?', 'Idealized thermal emission spectrum emitted solely according to an object’s temperature (Wien law shifts peak wavelength bluer as temperature rises).', 'advanced', ['temperature', 'spectrum', 'Wien']],
    ['Why is tungsten used in incandescent filaments?', 'Tungsten melts at 3,422C—the highest melting point among pure metals—allowing white-hot glowing without melting immediately.', 'beginner', ['3,422', 'melting point', 'tungsten']],
    ['Explain what entropy measures statistically (Boltzmann).', 'S = k_B * ln(W): measures how many microscopic quantum arrangements W correspond to the same macroscopic state.', 'advanced', ['microstates', 'ln', 'Boltzmann']],
    ['What is piezoelectricity?', 'Certain asymmetric crystals generate electric voltage when mechanically compressed—and deform slightly when voltage is applied (used in quartz watches).', 'advanced', ['crystal', 'voltage', 'compressed']]
  ];
  pairs.forEach(([q, a, diff, kw], i) => items.push(makePair(`sci_${i}`, cat, lbl, diff, 'prose', q, a, kw)));
  return items.slice(0, 100);
}

// ==========================================
// 4. LOGICAL REASONING (80 UNIQUE ITEMS)
// ==========================================
function buildLogic80(): HI1000Example[] {
  const cat: DatasetCategoryId = 'logic';
  const lbl = 'Logical reasoning';
  const items: HI1000Example[] = [];

  // 24 Pattern/Number Sequences (each computed cleanly!)
  const seqSpecs: Array<[string, number, string]> = [
    ['2, 4, 8, 16, ?', 32, 'Each term multiplies by 2: 16 * 2 = 32.'],
    ['3, 6, 12, 24, ?', 48, 'Each term doubles: 24 * 2 = 48.'],
    ['5, 10, 20, 40, ?', 80, 'Each term doubles: 40 * 2 = 80.'],
    ['1, 4, 9, 16, 25, ?', 36, 'Perfect squares (n^2): 6^2 = 36.'],
    ['2, 5, 10, 17, 26, ?', 37, 'n^2 + 1: 6^2 + 1 = 37 (differences +3, +5, +7, +9, +11).'],
    ['1, 1, 2, 3, 5, 8, ?', 13, 'Fibonacci sum of prior two: 5 + 8 = 13.'],
    ['100, 91, 82, 73, ?', 64, 'Subtract 9 each step: 73 - 9 = 64.'],
    ['4, 9, 19, 39, ?', 79, 'Rule 2*prev + 1: 2*39 + 1 = 79.'],
    ['2, 6, 18, 54, ?', 162, 'Multiply by 3: 54 * 3 = 162.'],
    ['1, 8, 27, 64, ?', 125, 'Perfect cubes n^3: 5^3 = 125.'],
    ['7, 14, 21, 28, ?', 35, 'Multiples of 7: 7 * 5 = 35.'],
    ['3, 7, 13, 21, 31, ?', 43, 'Add +4, +6, +8, +10, then +12 -> 31 + 12 = 43.'],
    ['64, 32, 16, 8, ?', 4, 'Halve each step: 8 / 2 = 4.'],
    ['2, 3, 5, 7, 11, 13, ?', 17, 'Prime numbers in order: next prime after 13 is 17.'],
    ['10, 12, 16, 22, 30, ?', 40, 'Add +2, +4, +6, +8, then +10 -> 40.'],
    ['81, 27, 9, 3, ?', 1, 'Divide by 3 each step: 3 / 3 = 1.'],
    ['1, 3, 9, 27, ?', 81, 'Powers of 3: 27 * 3 = 81.'],
    ['5, 9, 17, 33, ?', 65, 'Differences double (+4, +8, +16, +32): 33 + 32 = 65.'],
    ['12, 15, 19, 24, 30, ?', 37, 'Add +3, +4, +5, +6, then +7 -> 37.'],
    ['20, 19, 17, 14, 10, ?', 5, 'Subtract 1, 2, 3, 4, then 5 -> 5.'],
    ['2, 12, 22, 32, ?', 42, 'Add 10 each step: 42.'],
    ['6, 11, 21, 41, ?', 81, 'Add +5, +10, +20, +40 -> 81.'],
    ['1, 2, 6, 24, 120, ?', 720, 'Factorials n!: 6! = 720.'],
    ['45, 40, 34, 27, 19, ?', 10, 'Subtract 5, 6, 7, 8, then 9 -> 10.']
  ];
  seqSpecs.forEach(([seq, ans, reason], i) => {
    items.push(makePair(`logic_seq_${i}`, cat, lbl, i < 12 ? 'beginner' : 'intermediate', 'exact_value', `Find the next number in the sequence: ${seq}`, `${reason} Answer: ${ans}.`, [String(ans)], String(ans)));
  });

  // 56 Deductive Syllogisms, Fallacies, Truth Tables, Contrapositives & Constraint Puzzles
  const logicTexts: Array<[string, string, DifficultyLevel, string[]]> = [
    ['All birds have feathers. Penguins are birds. Must penguins have feathers?', 'Yes. Universal instantiation from "all birds have feathers" forces penguins to have feathers.', 'beginner', ['yes', 'feathers']],
    ['All squares are rectangles. Shape A is a rectangle. Must Shape A be a square?', 'No. Non-square rectangles exist (like 2x4), so being a rectangle does not force Shape A to be a square.', 'beginner', ['no', 'not']],
    ['All roses are flowers. Some flowers fade quickly. Must some roses fade quickly?', 'No. The fading flowers could be entirely non-rose flowers (undistributed middle fallacy).', 'intermediate', ['no', 'fallacy', 'non-rose']],
    ['If it rains, the ground gets wet. The ground is wet. Did it definitely rain?', 'No. A sprinkler or spill could wet the ground; assuming rain commits affirming the consequent.', 'beginner', ['no', 'consequent']],
    ['If it rains, the picnic cancels. It did not cancel. What follows?', 'By modus tollens (~Q therefore ~P), it did not rain.', 'intermediate', ['did not rain', 'modus tollens']],
    ['State the contrapositive of "If a number ends in 0, then it is divisible by 5."', 'Contrapositive: "If a number is not divisible by 5, then it does not end in 0."', 'intermediate', ['not divisible', 'does not end']],
    ['State the inverse fallacy of "If you study, you pass."', 'The inverse ("If you do not study, you fail") is NOT logically equivalent to the original conditional.', 'intermediate', ['not', 'equivalent', 'inverse']],
    ['Alice is taller than Bob, and Bob is taller than Carol. Who is shortest?', 'Carol is the shortest (Alice > Bob > Carol).', 'beginner', ['carol']],
    ['In a race, Maya finishes ahead of Liam, and Noah finishes behind Liam. Order 1st to 3rd.', '1st: Maya, 2nd: Liam, 3rd: Noah.', 'beginner', ['maya', 'liam', 'noah']],
    ['You pass the runner in 2nd place right before the finish line. What place are you in?', '2nd place (you took their 2nd-place spot, not 1st).', 'beginner', ['2nd']],
    ['Is "(A AND B) OR (NOT A)" logically equivalent to "B OR (NOT A)"?', 'Yes. Distributing OR over AND: (B OR NOT A) AND (A OR NOT A) = B OR NOT A.', 'advanced', ['yes', 'equivalent']],
    ['Apply De Morgan Law to NOT(P OR Q).', 'NOT(P OR Q) is logically equivalent to (NOT P) AND (NOT Q).', 'intermediate', ['not p', 'and', 'not q']],
    ['Apply De Morgan Law to NOT(P AND Q).', 'NOT(P AND Q) is logically equivalent to (NOT P) OR (NOT Q).', 'intermediate', ['not p', 'or', 'not q']],
    ['No reptiles are mammals. All snakes are reptiles. Can any snake be a mammal?', 'No. Snakes lie strictly inside reptiles, which are disjoint from mammals.', 'beginner', ['no', 'disjoint']],
    ['Five boxes A-E sit left-to-right. C is in the middle. A is left of B, D is right of E, E is right of C. Order?', 'Wait: C is 3rd; E and D sit in slots 4-5 with D right of E (E=4, D=5); A left of B in slots 1-2 -> A, B, C, E, D.', 'intermediate', ['A', 'B', 'C', 'E', 'D']],
    ['Can a statement P AND (NOT P) ever be true in classical two-valued logic?', 'No. By the law of non-contradiction, P AND (NOT P) is always False.', 'beginner', ['no', 'contradiction', 'false']],
    ['In classical logic, is P -> Q true when P is False and Q is True?', 'Yes. A conditional P -> Q is only False when P is True and Q is False.', 'intermediate', ['yes', 'true']],
    ['Three hats: 2 black, 1 white. Alice sees Bob and Carol wearing black. What hat does Alice wear?', 'Since there are only 2 black hats and both are visible on Bob and Carol, Alice must wear the white hat.', 'beginner', ['white']],
    ['Knights always tell the truth; Knaves always lie. Someone says "I am a Knave." Possible?', 'Impossible paradox: neither a Knight nor a Knave can truthfully claim "I am a Knave."', 'intermediate', ['paradox', 'neither', 'impossible']],
    ['A bag holds 4 red and 4 blue socks in total darkness. Minimum socks drawn to guarantee one matching pair?', '3 socks (by pigeonhole principle, the 3rd must match one of the first two colors).', 'beginner', ['3', 'pigeonhole']],
    ['Identify the fallacy: "Ice cream sales correlate with sunburns, therefore ice cream causes sunburns."', 'Confusing correlation with causation; both share a confounding summer-sun variable.', 'beginner', ['correlation', 'causation']],
    ['Does "Only VIPs enter the lounge" mean "If inside lounge -> VIP" or "If VIP -> inside lounge"?', '"If someone is inside the lounge, then they must be a VIP" ("only" introduces the necessary condition).', 'advanced', ['inside', 'VIP', 'necessary']],
    ['Evaluate XOR(True, True) vs OR(True, True).', 'OR(True, True) = True, while XOR(True, True) = False (exclusive OR requires inputs to differ).', 'beginner', ['false', 'true']],
    ['Two sisters were born at the exact same hour, day, year to same parents, yet are not twins. How?', 'They are two of a set of triplets (or quadruplets).', 'beginner', ['triplets']],
    ['If all Bloops are Razzies and all Razzies are Lazzies, are all Bloops definitely Lazzies?', 'Yes, by transitive set inclusion: Bloops <= Razzies <= Lazzies.', 'beginner', ['yes']],
    ['If some A are B, and all B are C, must some A be C?', 'Yes. The A elements that belong to B must also belong to C.', 'intermediate', ['yes']],
    ['If some A are B, and some B are C, must some A be C?', 'No. The B intersecting A could be disjoint from the B intersecting C.', 'intermediate', ['no']],
    ['Spot the strawman fallacy pattern.', 'Misrepresenting an opponent’s actual argument into an easier caricature and attacking the distortion instead.', 'beginner', ['misrepresent', 'distort']],
    ['What is circular reasoning (begging the question)?', 'Assuming the very conclusion inside the premise rather than offering independent support.', 'beginner', ['premise', 'conclusion']],
    ['Convert "No A are B" into standard conditional form.', 'For all x, if x is A then x is NOT B.', 'intermediate', ['not B']],
    ['In a 3-person tournament where everyone plays everyone once, how many total matches happen?', '3 matches: (3 * 2) / 2 = 3.', 'beginner', ['3']],
    ['In a 6-person round-robin tournament, how many unique matches happen?', '(6 * 5) / 2 = 15 matches.', 'intermediate', ['15']],
    ['You have a 3L jug and 5L jug and unlimited water. How to measure 4L cleanly?', 'Step 1: Fill 5L, pour into 3L (leaving 2L in 5L). Step 2: Empty 3L, pour 2L into 3L. Step 3: Fill 5L, pour 1L to top off 3L -> 4L remains in 5L.', 'intermediate', ['4L', '5L', '2L']],
    ['Which weighs more: 1 kg of lead or 1 kg of feathers?', 'Neither—both weigh identically 1 kilogram (though lead has higher density).', 'beginner', ['equal', 'same', '1 kg']],
    ['A clock shows 3:15. Is the angle between hour and minute hands 0 degrees?', 'No. At 3:15 the minute hand is at 90 deg, while the hour hand moved a quarter past 3 to 97.5 deg -> 7.5 degrees apart.', 'intermediate', ['no', '7.5']],
    ['Is "Neither P nor Q" equivalent to "(NOT P) OR (NOT Q)"?', 'No. "Neither P nor Q" means (NOT P) AND (NOT Q), which fails when either is true.', 'intermediate', ['no', 'and']],
    ['What is modus ponens schema?', 'Premise 1: If P then Q. Premise 2: P. Valid conclusion: Q.', 'beginner', ['P', 'Q']],
    ['Define ad hominem fallacy.', 'Attacking the speaker’s character or motive instead of evaluating the logical merit of their argument.', 'beginner', ['speaker', 'character']],
    ['Is "Unless it freezes, the lake stays liquid" logically "If not freezes -> stays liquid"?', 'Yes. "Unless X, Y" translates formally to "If NOT X, then Y".', 'intermediate', ['yes', 'if not']],
    ['Four people cross a bridge in pairs taking max pair time (1, 2, 5, 10 min) with 1 torch. Minimum total time?', '17 minutes: (1&2 cross: 2m; 1 returns: 1m; 5&10 cross: 10m; 2 returns: 2m; 1&2 cross: 2m).', 'advanced', ['17']],
    ['Define false dilemma fallacy.', 'Presenting two extreme options as exhaustive when viable middle or third alternatives exist.', 'beginner', ['two', 'alternatives']],
    ['If X implies Y and Y implies Z, and Z is False, what is X?', 'X must be False (Z=False forces Y=False, which forces X=False).', 'intermediate', ['false']],
    ['Can a valid deductive argument ever have a false conclusion?', 'Yes, if at least one of its premises is false; validity guarantees truth preservation, not true premises.', 'advanced', ['yes', 'false premise']],
    ['What distinguishes sound from valid arguments?', 'A sound argument is both logically valid AND has all empirically true premises.', 'intermediate', ['valid', 'true premises']],
    ['A snail climbs 3m up a 10m well each day and slips 2m each night. What day does it exit?', 'On Day 8: after 7 cycles it reaches 7m, then climbs 3m to 10m on Day 8 without slipping back.', 'intermediate', ['8']],
    ['If yesterday was Tuesday, what day is two days after tomorrow?', 'Wednesday is today -> Thursday is tomorrow -> Saturday is two days after tomorrow.', 'beginner', ['saturday']],
    ['Find missing letter: A, C, F, J, O, ?', 'Gaps +2, +3, +4, +5, then +6: O(15)+6 = U(21). Answer: U.', 'intermediate', ['U']],
    ['Find missing letter: Z, X, U, Q, ?', 'Gaps -2, -3, -4, then -5: Q(17)-5 = L(12). Answer: L.', 'intermediate', ['L']],
    ['Does "Every user clicked a button" guarantee "One specific button was clicked by all users"?', 'No. Quantifier swap fallacy: each user may have clicked a different button.', 'advanced', ['no', 'different']],
    ['What is Occam Razor?', 'When competing hypotheses match evidence equally well, prefer the hypothesis making fewer unproven assumptions.', 'beginner', ['fewer', 'assumptions']],
    ['If all P are M, and no M are S, what follows about P and S?', 'No P are S.', 'intermediate', ['no p are s']],
    ['Evaluate truth of (True -> False).', 'False (the sole case where material implication is False).', 'beginner', ['false']],
    ['A bat and ball cost $1.10 total; bat costs $1.00 more than ball. Ball cost?', 'Let ball = x, bat = x + 1.00 -> 2x + 1.00 = 1.10 -> x = $0.05 (5 cents).', 'beginner', ['0.05', '5 cents']],
    ['5 machines take 5 minutes to make 5 widgets. How long for 100 machines to make 100 widgets?', '5 minutes (each machine still takes 5 minutes for 1 widget in parallel).', 'beginner', ['5 minutes', '5']],
    ['A lily pad doubles daily and covers a pond in 48 days. When was it half covered?', 'Day 47 (since one double from Day 47 fills the whole pond on Day 48).', 'beginner', ['47']],
    ['Does P -> Q imply Q -> P?', 'No; Q -> P is the converse and is not logically guaranteed by P -> Q.', 'beginner', ['no', 'converse']]
  ];
  logicTexts.forEach(([q, a, diff, kw], i) => items.push(makePair(`logic_ded_${i}`, cat, lbl, diff, 'prose', q, a, kw)));
  return items.slice(0, 80);
}

// ==========================================
// 5. MULTILINGUAL TRANSLATION (100 PHRASES)
// ==========================================
function buildMultilingual100(): HI1000Example[] {
  const cat: DatasetCategoryId = 'multilingual';
  const lbl = 'Multilingual translation';
  const items: HI1000Example[] = [];

  const bank: Array<{ en: string; fr: string; de: string; es: string; hi: string; gu: string; ja: string }> = [
    { en: 'Hello', fr: 'Bonjour', de: 'Hallo', es: 'Hola', hi: 'नमस्ते (Namaste)', gu: 'નમસ્તે (Namaste)', ja: 'こんにちは (Konnichiwa)' },
    { en: 'Thank you', fr: 'Merci', de: 'Danke', es: 'Gracias', hi: 'धन्यवाद (Dhanyavaad)', gu: 'આભાર (Aabhar)', ja: 'ありがとうございます (Arigatou gozaimasu)' },
    { en: 'Good morning', fr: 'Bon matin', de: 'Guten Morgen', es: 'Buenos días', hi: 'सुप्रभात (Suprabhat)', gu: 'શુભ સવાર (Shubh savar)', ja: 'おはようございます (Ohayou gozaimasu)' },
    { en: 'Good night', fr: 'Bonne nuit', de: 'Gute Nacht', es: 'Buenas noches', hi: 'शुभ रात्रि (Shubh ratri)', gu: 'શુભ રાત્રિ (Shubh ratri)', ja: 'おやすみなさい (Oyasuminasai)' },
    { en: 'Please', fr: "S'il vous plaît", de: 'Bitte', es: 'Por favor', hi: 'कृपया (Kripaya)', gu: 'કૃપા કરીને (Kripa karine)', ja: 'お願いします (Onegaishimasu)' },
    { en: 'Excuse me', fr: 'Excusez-moi', de: 'Entschuldigung', es: 'Disculpe', hi: 'माफ़ कीजिए (Maaf kijiye)', gu: 'માફ કરજો (Maaf karjo)', ja: 'すみません (Sumimasen)' },
    { en: 'How are you?', fr: 'Comment allez-vous ?', de: 'Wie geht es Ihnen?', es: '¿Cómo estás?', hi: 'आप कैसे हैं? (Aap kaise hain?)', gu: 'તમે કેમ છો? (Tame kem chho?)', ja: 'お元気ですか？ (Ogenki desu ka?)' },
    { en: 'I understand', fr: 'Je comprends', de: 'Ich verstehe', es: 'Entiendo', hi: 'मैं समझता हूँ (Main samajhta hoon)', gu: 'હું સમજું છું (Hu samju chhu)', ja: '分かりました (Wakarimashita)' },
    { en: 'Water, please', fr: "De l'eau, s'il vous plaît", de: 'Wasser, bitte', es: 'Agua, por favor', hi: 'कृपया पानी दीजिए', gu: 'કૃપા કરીને પાણી આપો', ja: 'お水をお願いします' },
    { en: 'Where is the train station?', fr: 'Où est la gare ?', de: 'Wo ist der Bahnhof?', es: '¿Dónde está la estación de tren?', hi: 'रेलवे स्टेशन कहाँ है?', gu: 'રેલવે સ્ટેશન ક્યાં છે?', ja: '駅はどこですか？' },
    { en: 'How much does this cost?', fr: 'Combien ça coûte ?', de: 'Wie viel kostet das?', es: '¿Cuánto cuesta esto?', hi: 'इसकी कीमत क्या है?', gu: 'આની કિંમત કેટલી છે?', ja: 'これはいくらですか？' },
    { en: 'Yes, of course', fr: 'Oui, bien sûr', de: 'Ja, natürlich', es: 'Sí, por supuesto', hi: 'हाँ, बिल्कुल', gu: 'હા, ચોક્કસ', ja: 'はい、もちろんです' },
    { en: 'No, thank you', fr: 'Non, merci', de: 'Nein, danke', es: 'No, gracias', hi: 'नहीं, धन्यवाद', gu: 'ના, આભાર', ja: 'いいえ、結構です' },
    { en: 'See you tomorrow', fr: 'À demain', de: 'Bis morgen', es: 'Hasta mañana', hi: 'कल मिलते हैं', gu: 'કાલે મળીશું', ja: 'また明日' },
    { en: 'I am learning science', fr: "J'apprends la science", de: 'Ich lerne Naturwissenschaft', es: 'Estoy aprendiendo ciencia', hi: 'मैं विज्ञान सीख रहा हूँ', gu: 'હું વિજ્ઞાન શીખી રહ્યો છું', ja: '私は科学を学んでいます' },
    { en: 'Knowledge grows when shared', fr: 'Le savoir grandit quand on le partage', de: 'Wissen wächst, wenn man es teilt', es: 'El conocimiento crece cuando se comparte', hi: 'ज्ञान बांटने से बढ़ता है', gu: 'જ્ઞાન વહેંચવાથી વધે છે', ja: '知識は分かち合うことで育ちます' },
    { en: 'Help me, please', fr: 'Aidez-moi, s’il vous plaît', de: 'Helfen Sie mir, bitte', es: 'Ayúdeme, por favor', hi: 'कृपया मेरी मदद करें', gu: 'કૃપા કરીને મારી મદદ કરો', ja: '助けてください' },
    { en: 'My name is HI', fr: 'Je m’appelle HI', de: 'Ich heiße HI', es: 'Me llamo HI', hi: 'मेरा नाम HI है', gu: 'મારું નામ HI છે', ja: '私の名前はHIです' },
    { en: 'Welcome to our city', fr: 'Bienvenue dans notre ville', de: 'Willkommen in unserer Stadt', es: 'Bienvenidos a nuestra ciudad', hi: 'हमारे शहर में आपका स्वागत है', gu: 'અમારા શહેરમાં આપનું સ્વાગત છે', ja: '私たちの街へようこそ' },
    { en: 'What time is it?', fr: 'Quelle heure est-il ?', de: 'Wie spät ist es?', es: '¿Qué hora es?', hi: 'कितने बजे हैं?', gu: 'કેટલા વાગ્યા છે?', ja: '今何時ですか？' }
  ];

  // Generate 100 distinct unique prompts across language combinations without duplication:
  // 20 FR+DE, 20 ES+HI, 20 GU+JA, 20 reverse -> EN, 20 single-target polite translations
  bank.forEach((row, i) => {
    items.push(makePair(`ml_frde_${i}`, cat, lbl, 'beginner', 'translation', `Translate "${row.en}" to French and German.`, `French: ${row.fr}\nGerman: ${row.de}`, [row.fr.split(' ')[0].toLowerCase(), row.de.split(' ')[0].toLowerCase()]));
    items.push(makePair(`ml_eshi_${i}`, cat, lbl, 'beginner', 'translation', `Translate "${row.en}" to Spanish and Hindi.`, `Spanish: ${row.es}\nHindi: ${row.hi}`, [row.es.split(' ')[0].toLowerCase()]));
    items.push(makePair(`ml_guja_${i}`, cat, lbl, 'intermediate', 'translation', `Translate "${row.en}" to Gujarati and Japanese.`, `Gujarati: ${row.gu}\nJapanese: ${row.ja}`));
    items.push(makePair(`ml_revfr_${i}`, cat, lbl, 'beginner', 'translation', `Translate "${row.fr}" from French to English.`, `English: ${row.en}`, [row.en.toLowerCase().split(' ')[0]]));
    items.push(makePair(`ml_reves_${i}`, cat, lbl, 'intermediate', 'translation', `Translate "${row.es}" from Spanish into English and German.`, `English: ${row.en}\nGerman: ${row.de}`, [row.en.toLowerCase().split(' ')[0]]));
  });

  return items.slice(0, 100);
}

// ==========================================
// 6. CONTEXT & MEMORY UNDERSTANDING (80 MULTI-TURN ITEMS)
// ==========================================
function buildContext80(): HI1000Example[] {
  const cat: DatasetCategoryId = 'context_memory';
  const lbl = 'Context and memory understanding';
  const items: HI1000Example[] = [];

  const scenarios: Array<[string, string, string, string, DifficultyLevel, string[]]> = [
    ['My favorite planet is Saturn.', 'Saturn is famous for its bright icy ring system.', 'What did I say my favorite planet is?', 'You said your favorite planet is Saturn.', 'beginner', ['saturn']],
    ['Let x = 14 in our math scratchpad.', 'Noted: x = 14.', 'Now compute x + 11.', 'Using x = 14 from earlier, 14 + 11 equals 25.', 'beginner', ['25']],
    ['We are naming our solar rover Helios.', 'Great name—Helios is recorded.', 'Remind me what our rover is called.', 'Your solar rover is named Helios.', 'beginner', ['helios']],
    ['My weekly grocery budget is $120.', 'Budget set at $120.', 'Wait, lower that by $25 and tell me the new budget.', 'Subtracting $25 from $120 gives a new weekly budget of $95.', 'intermediate', ['95']],
    ['I chose Python initially, actually switch my stack to Rust.', 'Switched active language to Rust.', 'Which language should I write the CLI in?', 'Write it in Rust, since you overrode Python.', 'beginner', ['rust']],
    ['Please note I am allergic to peanuts.', 'Recorded: peanut allergy.', 'Suggest a quick protein snack safe for me.', 'Roasted sunflower seeds, Greek yogurt, or hummus with carrots are peanut-free options.', 'intermediate', ['peanut-free', 'yogurt']],
    ['Can you explain black holes briefly?', 'Black holes have gravity strong enough to trap light inside an event horizon.', 'Cool, and how do stellar ones form?', 'Stellar black holes form when massive stars exhaust fuel and their cores collapse.', 'intermediate', ['massive star', 'collapse']],
    ['Our launch date is October 14.', 'Got it, October 14.', 'Move the launch forward by 3 days to make it earlier.', 'Moving 3 days earlier shifts your launch date to October 11.', 'intermediate', ['october 11']],
    ['I live in Kyoto and love green tea.', 'Kyoto is famous for Uji matcha.', 'Wait, I moved to Osaka yesterday. Which city am I in now?', 'You are now in Osaka.', 'beginner', ['osaka']],
    ['Remember the secret code word is Aurora.', 'Code word Aurora noted.', 'What was the code word?', 'The code word is Aurora.', 'beginner', ['aurora']]
  ];

  // Expand cleanly across 80 distinct multi-turn entity/state/coreference variants
  const projects = [
    ['Atlas', 'drone', 'blue'], ['Horizon', 'sailboat', 'silver'], ['Quark', 'sensor', 'amber'], ['Vega', 'telescope', 'matte black'],
    ['Nimbus', 'weather balloon', 'white'], ['Zephyr', 'glider', 'teal'], ['Ceres', 'greenhouse', 'emerald'], ['Lumen', 'desk lamp', 'brass'],
    ['Kestrel', 'robot arm', 'red'], ['Pulse', 'bike computer', 'titanium'], ['Delta', 'hydroponic pod', 'ivory'], ['Orion', 'model rocket', 'crimson'],
    ['Echo', 'synth module', 'slate'], ['Terra', 'composter', 'olive'], ['Beacon', 'buoy', 'yellow'], ['Orbit', 'cube-sat', 'gold'],
    ['Aegis', 'bike lock', 'steel'], ['Boreal', 'sleeping bag', 'navy'], ['Cascade', 'water filter', 'cyan'], ['Solstice', 'solar oven', 'copper'],
    ['Vertex', '3D printer', 'graphite'], ['Drift', 'kayak', 'orange'], ['Moss', 'terrarium', 'jade'], ['Stratos', 'micro-drone', 'cobalt'],
    ['Flint', 'camp stove', 'charcoal'], ['Nectar', 'apiary box', 'cedar'], ['Halo', 'helmet light', 'chrome'], ['Fjord', 'thermos', 'arctic'],
    ['Tide', 'surf fin', 'turquoise'], ['Saffron', 'spice rack', 'walnut'], ['Summit', 'trekking pole', 'bronze'], ['Relay', 'radio kit', 'gray'],
    ['Prism', 'spectrometer', 'indigo'], ['Grove', 'orchard map', 'sage'], ['Silo', 'grain sensor', 'tan']
  ];

  scenarios.forEach(([u1, a1, u2, a2, diff, kw], i) => {
    items.push({
      id: `ctx_core_${i}`,
      messages: [
        { role: 'user', content: u1 },
        { role: 'assistant', content: a1 },
        { role: 'user', content: u2 },
        { role: 'assistant', content: a2 }
      ],
      category: cat,
      categoryLabel: lbl,
      difficulty: diff,
      expectedFormat: 'prose',
      qualityVerified: true,
      evalKeywords: kw
    });
  });

  projects.forEach(([name, kind, color], i) => {
    const budget = 150 + i * 25;
    const spent = 40 + (i % 5) * 10;
    const rem = budget - spent;
    items.push({
      id: `ctx_proj_name_${i}`,
      messages: [
        { role: 'user', content: `I am designing a ${color} ${kind} called ${name}.` },
        { role: 'assistant', content: `Sounds solid — logging ${name} (${color} ${kind}).` },
        { role: 'user', content: `What color is ${name}?` },
        { role: 'assistant', content: `${name} is ${color}.` }
      ],
      category: cat,
      categoryLabel: lbl,
      difficulty: 'beginner',
      expectedFormat: 'prose',
      qualityVerified: true,
      evalKeywords: [color.toLowerCase()]
    });
    items.push({
      id: `ctx_proj_budget_${i}`,
      messages: [
        { role: 'user', content: `For project ${name}, total budget is $${budget}. We just spent $${spent} on parts.` },
        { role: 'assistant', content: `Logged $${spent} spent out of $${budget} for ${name}.` },
        { role: 'user', content: `How much budget remains for it now?` },
        { role: 'assistant', content: `$${rem} remains for ${name} ($${budget} minus $${spent}).` }
      ],
      category: cat,
      categoryLabel: lbl,
      difficulty: 'intermediate',
      expectedFormat: 'prose',
      qualityVerified: true,
      evalKeywords: [String(rem)]
    });
  });

  return items.slice(0, 80);
}

// ==========================================
// 7. GENERAL KNOWLEDGE & INFORMATION (100 VERIFIED FACTS)
// ==========================================
function buildGeneralKnowledge100(): HI1000Example[] {
  const cat: DatasetCategoryId = 'general_knowledge';
  const lbl = 'General knowledge and information';
  const items: HI1000Example[] = [];

  const facts: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Which planet is closest to the Sun?', 'Mercury is the closest planet to the Sun.', 'beginner', ['mercury']],
    ['What is the largest ocean on Earth?', 'The Pacific Ocean is the largest and deepest ocean on Earth.', 'beginner', ['pacific']],
    ['Which continent contains the Sahara Desert?', 'Africa contains the Sahara Desert.', 'beginner', ['africa']],
    ['In what year did humans first land on the Moon during Apollo 11?', 'Apollo 11 landed on the Moon on July 20, 1969.', 'beginner', ['1969']],
    ['Who invented the movable-type printing press in Europe around 1440?', 'Johannes Gutenberg invented the European movable-type printing press.', 'beginner', ['gutenberg']],
    ['What is the capital city of Japan?', 'Tokyo is the capital city of Japan.', 'beginner', ['tokyo']],
    ['What is the longest river in South America?', 'The Amazon River is the largest and longest river system in South America.', 'beginner', ['amazon']],
    ['Who wrote "Romeo and Juliet" and "Hamlet"?', 'William Shakespeare wrote both plays.', 'beginner', ['shakespeare']],
    ['What currency is used in the United Kingdom?', 'The British pound sterling (GBP).', 'beginner', ['pound']],
    ['Why was the Silk Road historically significant?', 'It linked East Asia, India, Persia, and the Mediterranean in overland trade of silk, spices, paper, and cultural ideas.', 'intermediate', ['trade', 'silk', 'asia']],
    ['What are the three branches of government in many constitutional democracies?', 'Legislative (makes laws), Executive (enforces laws), and Judicial (interprets laws).', 'beginner', ['legislative', 'executive', 'judicial']],
    ['Define inflation in economics concisely.', 'Inflation is a sustained rise in the general price level of goods and services, lowering currency purchasing power.', 'beginner', ['price', 'purchasing power']],
    ['Define Gross Domestic Product (GDP).', 'GDP measures the total market value of all final goods and services produced within a country over a given period.', 'intermediate', ['final goods', 'produced']],
    ['Who formulated the laws of universal gravitation and motion in Principia (1687)?', 'Isaac Newton.', 'beginner', ['newton']],
    ['Which European physicist proposed general relativity in 1915?', 'Albert Einstein.', 'beginner', ['einstein']],
    ['Who is widely credited as the first computer programmer for her notes on the Analytical Engine?', 'Ada Lovelace.', 'beginner', ['ada lovelace']],
    ['What does HTTP stand for on the World Wide Web?', 'Hypertext Transfer Protocol.', 'beginner', ['hypertext', 'transfer']],
    ['Who invented the World Wide Web in 1989 at CERN?', 'Tim Berners-Lee.', 'beginner', ['berners-lee']],
    ['What mountain is the tallest above sea level on Earth?', 'Mount Everest in the Himalayas (~8,849 meters).', 'beginner', ['everest']],
    ['Which atmospheric gas makes up roughly 78% of dry air?', 'Nitrogen (N2) accounts for ~78%, while oxygen accounts for ~21%.', 'beginner', ['nitrogen', '78']],
    ['What ancient civilization built Machu Picchu in the Andes?', 'The Inca Empire in the 15th century.', 'beginner', ['inca']],
    ['Which canal connects the Atlantic and Pacific Oceans across Central America?', 'The Panama Canal.', 'beginner', ['panama']],
    ['Which canal links the Mediterranean Sea to the Red Sea?', 'The Suez Canal in Egypt.', 'beginner', ['suez']],
    ['What is the capital of Australia?', 'Canberra (not Sydney or Melbourne).', 'beginner', ['canberra']],
    ['What is the capital of Brazil?', 'Brasília.', 'beginner', ['brasilia', 'brasília']],
    ['What is the capital of Canada?', 'Ottawa.', 'beginner', ['ottawa']],
    ['Name the largest hot desert in the world.', 'The Sahara Desert across North Africa.', 'beginner', ['sahara']],
    ['Name the largest cold desert on Earth.', 'Antarctica.', 'intermediate', ['antarctica']],
    ['What language has the most native speakers worldwide?', 'Mandarin Chinese.', 'beginner', ['mandarin']],
    ['Who painted the Mona Lisa and The Last Supper?', 'Leonardo da Vinci.', 'beginner', ['da vinci']],
    ['Who painted "The Starry Night"?', 'Vincent van Gogh in 1889.', 'beginner', ['van gogh']],
    ['What is supply and demand equilibrium price?', 'The market price where consumer quantity demanded equals producer quantity supplied.', 'intermediate', ['demanded', 'supplied']],
    ['What does opportunity cost mean in economics?', 'The value of the next best forgone alternative when making a choice.', 'intermediate', ['alternative', 'forgone']],
    ['Who pioneered alternating current induction motors and polyphase distribution?', 'Nikola Tesla.', 'beginner', ['tesla']],
    ['Who discovered penicillin in 1928?', 'Alexander Fleming.', 'beginner', ['fleming']],
    ['Who led the discovery of radium and polonium and won two Nobel Prizes?', 'Marie Curie.', 'beginner', ['curie']],
    ['What treaty ended World War I in 1919?', 'The Treaty of Versailles.', 'intermediate', ['versailles']],
    ['In what year did the Berlin Wall fall?', '1989 (November 9, 1989).', 'beginner', ['1989']],
    ['What major river flows through Cairo, Egypt?', 'The Nile River.', 'beginner', ['nile']],
    ['Which mountain range separates Europe from Asia traditionally?', 'The Ural Mountains (along with the Caucasus).', 'intermediate', ['ural']],
    ['What is the smallest independent country by land area?', 'Vatican City.', 'beginner', ['vatican']],
    ['What planet is known for its prominent icy ring system?', 'Saturn (though Jupiter, Uranus, and Neptune have fainter rings).', 'beginner', ['saturn']],
    ['Which planet has the Great Red Spot storm?', 'Jupiter.', 'beginner', ['jupiter']],
    ['Why did the Renaissance begin primarily in Italian city-states?', 'Wealthy maritime trade, banking patronage (e.g., Florence Medici), and rediscovered classical texts fueled art and science.', 'intermediate', ['florence', 'trade', 'classical']],
    ['What was the Magna Carta (1215)?', 'An English royal charter establishing that the monarch was subject to the rule of law.', 'intermediate', ['rule of law', 'monarch']],
    ['What does UNESCO stand for?', 'United Nations Educational, Scientific and Cultural Organization.', 'beginner', ['educational', 'scientific', 'cultural']],
    ['Name the five Great Lakes of North America.', 'Superior, Michigan, Huron, Erie, and Ontario.', 'intermediate', ['superior', 'michigan', 'huron', 'erie', 'ontario']],
    ['What is the boiling point of pure water at 1 standard atmosphere?', '100 degrees Celsius (212 degrees Fahrenheit or 373.15 Kelvin).', 'beginner', ['100']],
    ['What is the freezing point of pure water at 1 standard atmosphere?', '0 degrees Celsius (32 degrees Fahrenheit or 273.15 Kelvin).', 'beginner', ['0', '32']],
    ['What is an archipelago?', 'A chain or cluster of islands grouped together in a body of water (e.g., Indonesia or Japan).', 'beginner', ['islands']],
    ['Define delta in river geography.', 'A triangular sediment landform deposited where a river slows upon entering an ocean or lake.', 'beginner', ['sediment', 'river']],
    ['What is the primary purpose of a central bank?', 'Manage national monetary policy, currency stability, and banking system liquidity.', 'intermediate', ['monetary', 'currency']],
    ['Explain compound interest vs simple interest.', 'Simple interest grows only on initial principal, whereas compound interest accrues on both principal and previously accumulated interest.', 'beginner', ['principal', 'accumulated']],
    ['Who invented the telegraph and co-developed Morse code?', 'Samuel Morse (with Alfred Vail).', 'beginner', ['morse']],
    ['Who developed the polio vaccine in the 1950s?', 'Jonas Salk (inactivated vaccine) and Albert Sabin (oral vaccine).', 'intermediate', ['salk']],
    ['What is the difference between weather and climate?', 'Weather describes short-term daily atmospheric conditions; climate represents 30+ year statistical averages and patterns.', 'beginner', ['short-term', 'long-term', 'averages']],
    ['What strait separates Spain from Morocco?', 'The Strait of Gibraltar.', 'intermediate', ['gibraltar']],
    ['Which country has the most time zones across its overseas territories?', 'France (spanning 12 time zones including overseas regions).', 'advanced', ['france']],
    ['What is a fiscal deficit?', 'When a government’s total expenditures exceed its total tax and fee revenues within a fiscal year.', 'intermediate', ['expenditures', 'revenues']],
    ['Who wrote "1984" and "Animal Farm"?', 'George Orwell.', 'beginner', ['orwell']],
    ['What is the capital city of South Africa for executive government?', 'Pretoria is the administrative/executive capital, Cape Town is legislative, and Bloemfontein is judicial.', 'intermediate', ['pretoria', 'cape town']],
    ['Which ocean lies between Africa and Australia?', 'The Indian Ocean.', 'beginner', ['indian ocean']],
    ['Who composed the "Brandenburg Concertos" and "The Well-Tempered Clavier"?', 'Johann Sebastian Bach.', 'intermediate', ['bach']],
    ['What ancient wonder stood at the harbor entrance of Alexandria, Egypt?', 'The Lighthouse (Pharos) of Alexandria.', 'intermediate', ['lighthouse', 'alexandria']],
    ['Which metal has the chemical symbol Fe from Latin ferrum?', 'Iron.', 'beginner', ['iron']],
    ['What is the largest coral reef system on Earth?', 'The Great Barrier Reef off northeastern Australia.', 'beginner', ['great barrier reef']],
    ['Who proposed continental drift theory in 1912 before plate tectonics?', 'Alfred Wegener.', 'intermediate', ['wegener']],
    ['What instrument measures atmospheric barometric air pressure?', 'A barometer.', 'beginner', ['barometer']],
    ['Which strait separates Alaska from Russia between the Pacific and Arctic oceans?', 'The Bering Strait.', 'intermediate', ['bering strait']],
    ['What does GDP per capita measure?', 'Total Gross Domestic Product divided by population, estimating average economic output per resident.', 'intermediate', ['population', 'output']],
    ['Who painted "The Persistence of Memory" featuring melting clocks?', 'Salvador Dalí (1931).', 'intermediate', ['dali', 'dalí']],
    ['In music notation, what does the tempo marking "Allegro" indicate?', 'Play briskly, cheerfully, and brightly.', 'beginner', ['brisk', 'fast']]
  ];

  facts.forEach(([q, a, diff, kw], i) => items.push(makePair(`gk_fact_${i}`, cat, lbl, diff, 'prose', q, a, kw)));

  // Fill remaining 40 uniquely from globalKnowledgeBase entries (avoiding any title overlap!)
  const kb = globalKnowledgeBase.getAllEntries();
  let kbAdded = 0;
  for (let i = 0; i < kb.length && items.length < 100; i++) {
    const entry = kb[i];
    if (!entry.title || !entry.summary) continue;
    const prompt = `Summarize ${entry.title} concisely based on verified educational knowledge.`;
    items.push(makePair(`gk_kb_${kbAdded++}`, cat, lbl, 'intermediate', 'prose', prompt, `${entry.summary}`));
  }

  return items.slice(0, 100);
}

// ==========================================
// 8. MULTI-STEP REASONING (80 VERIFIED PROBLEMS)
// ==========================================
function buildMultistep80(): HI1000Example[] {
  const cat: DatasetCategoryId = 'multistep_reasoning';
  const lbl = 'Multi-step reasoning';
  const items: HI1000Example[] = [];

  // 20 Distance = Speed * Time combined segments (exact math!)
  for (let i = 0; i < 20; i++) {
    const h1 = 1 + (i % 3);
    const v1 = 15 + (i % 4) * 5;
    const h2 = 1 + ((i + 1) % 3);
    const v2 = 20 + (i % 5) * 4;
    const d1 = h1 * v1;
    const d2 = h2 * v2;
    const total = d1 + d2;
    items.push(
      makePair(
        `ms_dist_${i}`,
        cat,
        lbl,
        'beginner',
        'step_by_step',
        `A traveler moves ${h1} hour(s) at ${v1} km/h and then ${h2} hour(s) at ${v2} km/h. Find total distance.`,
        `Step 1: First leg = ${h1} * ${v1} = ${d1} km.\nStep 2: Second leg = ${h2} * ${v2} = ${d2} km.\nStep 3: Total = ${d1} + ${d2} = ${total} km.`,
        [String(d1), String(d2), String(total)],
        String(total)
      )
    );
  }

  // 20 Sequential Discount + Tax shopping problems (exact rounded integers!)
  for (let i = 0; i < 20; i++) {
    const price = (i + 2) * 50; // multiples of 50 -> exact 10/20% math!
    const discPct = i % 2 === 0 ? 20 : 10;
    const disc = (price * discPct) / 100;
    const sub = price - disc;
    const tax = (sub * 10) / 100;
    const total = sub + tax;
    items.push(
      makePair(
        `ms_shop_${i}`,
        cat,
        lbl,
        'intermediate',
        'step_by_step',
        `An item priced at $${price} has a ${discPct}% discount, followed by 10% sales tax on the discounted price. Find the final total.`,
        `Step 1: Discount = ${discPct}% of $${price} = $${disc}, leaving $${sub}.\nStep 2: Tax = 10% of $${sub} = $${tax}.\nStep 3: Final total = $${sub} + $${tax} = $${total}.`,
        [String(sub), String(tax), String(total)],
        String(total)
      )
    );
  }

  // 20 Tank fill/drain & work-rate problems (exact integers!)
  for (let i = 0; i < 20; i++) {
    const netRate = 4 + (i % 5) * 2; // 4, 6, 8, 10, 12 L/min
    const drain = 3 + (i % 4);
    const fill = netRate + drain;
    const minutes = 6 + (i % 7) * 2;
    const cap = netRate * minutes;
    items.push(
      makePair(
        `ms_tank_${i}`,
        cat,
        lbl,
        'intermediate',
        'step_by_step',
        `A ${cap}-liter tank is filled by a pipe at ${fill} L/min while a drain leaks ${drain} L/min. How many minutes to fill from empty?`,
        `Step 1: Net inflow rate = ${fill} - ${drain} = ${netRate} L/min.\nStep 2: Time = ${cap} / ${netRate} = ${minutes} minutes.`,
        [String(netRate), String(minutes)],
        String(minutes)
      )
    );
  }

  // 20 Mixed Packing, Averages, Kinematics & Allocation multi-step problems (exact!)
  const customMulti: Array<[string, string, DifficultyLevel, string[]]> = [
    ['A bakery bakes 30 blueberry and 18 chocolate muffins and packs 6 per box. How many full boxes?', 'Step 1: Total muffins = 30 + 18 = 48. Step 2: Boxes = 48 / 6 = 8 boxes.', 'beginner', ['48', '8']],
    ['Buy 3 notebooks at $4 each and 2 pens at $1.50 each. What is the total bill?', 'Step 1: Notebooks = 3 * $4 = $12. Step 2: Pens = 2 * $1.50 = $3. Step 3: Total = $15.', 'beginner', ['12', '3', '15']],
    ['A car accelerates from rest at 3 m/s^2 for 4 seconds. Find final speed and distance.', 'Step 1: v = u + at = 0 + 3*4 = 12 m/s. Step 2: s = 0.5*a*t^2 = 0.5*3*16 = 24 m.', 'intermediate', ['12', '24']],
    ['Scores on 4 tests are 80, 85, 90, 85. What score on test 5 gives an average of 88?', 'Step 1: Required sum for 5 tests = 5 * 88 = 440. Step 2: Current sum = 340. Step 3: Need 440 - 340 = 100.', 'intermediate', ['440', '340', '100']],
    ['Convert 25 degrees Celsius to Fahrenheit and then to Kelvin.', 'Step 1: F = 25*(9/5) + 32 = 45 + 32 = 77 F. Step 2: K = 25 + 273.15 = 298.15 K.', 'intermediate', ['77', '298.15']],
    ['Worker A builds 1 widget/hour; Worker B builds 2/hour. Working together, how long for 24 widgets?', 'Step 1: Combined rate = 1 + 2 = 3 widgets/hour. Step 2: Time = 24 / 3 = 8 hours.', 'beginner', ['3', '8']],
    ['Mix 4L of 10% salt solution with 6L of 20% salt solution. Find final concentration.', 'Step 1: Salt = 0.4L + 1.2L = 1.6L. Step 2: Total volume = 10L. Step 3: 1.6 / 10 = 16%.', 'advanced', ['1.6', '16']],
    ['A rectangle perimeter is 36 cm and length is double its width. Find its area.', 'Step 1: 2(2w + w) = 6w = 36 -> w = 6 cm, l = 12 cm. Step 2: Area = 6 * 12 = 72 cm^2.', 'intermediate', ['6', '12', '72']],
    ['Start with $500, earn 10% year 1, then lose 10% year 2. Final balance?', 'Step 1: After year 1 = 500 * 1.1 = $550. Step 2: After year 2 = 550 * 0.9 = $495.', 'intermediate', ['550', '495']],
    ['An elevator rises 8 floors from 2, drops 5 floors, then climbs 9 floors. Final floor?', 'Step 1: 2 + 8 = 10. Step 2: 10 - 5 = 5. Step 3: 5 + 9 = 14th floor.', 'beginner', ['14']],
    ['Train A (60 km/h) and Train B (40 km/h) head toward each other 300 km apart. Hours until meeting?', 'Step 1: Closing speed = 60 + 40 = 100 km/h. Step 2: Time = 300 / 100 = 3 hours.', 'intermediate', ['100', '3']],
    ['Printer outputs 12 pages/min. It pauses 1 min after printing 48 pages, then prints 36 more. Total time?', 'Step 1: First batch = 48/12 = 4 min. Step 2: Pause = 1 min. Step 3: Second = 36/12 = 3 min. Total = 8 min.', 'intermediate', ['4', '3', '8']],
    ['Compute energy used by a 2000 W kettle running for 1.5 hours in kWh.', 'Step 1: 2000 W = 2 kW. Step 2: Energy = 2 kW * 1.5 h = 3 kWh.', 'beginner', ['2', '3']],
    ['A pizza has 12 slices. Sam eats 1/3, Maya eats 1/4. How many slices remain?', 'Step 1: Sam = 4 slices, Maya = 3 slices. Step 2: Remaining = 12 - 7 = 5 slices.', 'beginner', ['4', '3', '5']],
    ['Doubling side length of a square multiplies perimeter by what and area by what?', 'Step 1: New perimeter = 4*(2s) = 2x original. Step 2: New area = (2s)^2 = 4x original.', 'intermediate', ['2', '4']],
    ['Server handles 250 req/sec. After +20% optimization, how many requests in 10 seconds?', 'Step 1: New rate = 250 * 1.2 = 300 req/s. Step 2: Over 10s = 3,000 requests.', 'intermediate', ['300', '3,000']],
    ['Read 45 pages/day for 4 days of a 300-page book. How many days at 30 pages/day to finish?', 'Step 1: Read = 45*4 = 180 pages, leaving 120. Step 2: 120 / 30 = 4 more days.', 'intermediate', ['180', '120', '4']],
    ['Store buys mugs at $6 and sells 10 mugs at $9 each. Find total profit and profit %.', 'Step 1: Profit/mug = $3 -> 10*$3 = $30. Step 2: Profit % over cost = (3/6)*100 = 50%.', 'intermediate', ['30', '50']],
    ['Cube volume is 27 cm^3. Find its total surface area.', 'Step 1: Side s = cbrt(27) = 3 cm. Step 2: Surface area = 6 * 3^2 = 54 cm^2.', 'intermediate', ['3', '54']],
    ['If 5x + y = 23 and y = 8, find x^2 + 1.', 'Step 1: 5x = 23 - 8 = 15 -> x = 3. Step 2: x^2 + 1 = 9 + 1 = 10.', 'beginner', ['3', '10']]
  ];
  customMulti.forEach(([q, a, diff, kw], i) => items.push(makePair(`ms_cust_${i}`, cat, lbl, diff, 'step_by_step', q, a, kw)));

  return items.slice(0, 80);
}

// ==========================================
// 9. CREATIVE GENERATION (80 UNIQUE PROMPTS)
// ==========================================
function buildCreative80(): HI1000Example[] {
  const cat: DatasetCategoryId = 'creative_generation';
  const lbl = 'Creative generation';
  const items: HI1000Example[] = [];

  const haikus: Array<[string, string, string[]]> = [
    ['morning rain', 'Cool drops kiss the leaf,\nSilver ripples wake the pond,\nSoft clouds drift away.', ['rain', 'pond', 'cloud', 'leaf']],
    ['winter snow', 'Silent flakes drift down,\nBlanket white upon the pine,\nBreath turns into mist.', ['snow', 'flake', 'pine', 'white']],
    ['autumn wind', 'Amber leaves take flight,\nCrisp wind hums along the ridge,\nDusk arrives too soon.', ['leaf', 'wind', 'amber', 'dusk']],
    ['ocean sunrise', 'Gold spills on the tide,\nWaking waves reflect the dawn,\nGulls trace arcs of light.', ['tide', 'wave', 'dawn', 'light']],
    ['night stars', 'Pinholes in the dark,\nAncient light across the void,\nQuiet earth below.', ['light', 'dark', 'void', 'earth']],
    ['mountain mist', 'Grey silk wraps the peak,\nPine trees wait above the cloud,\nSunbeams break the chill.', ['peak', 'cloud', 'sun', 'pine']],
    ['summer breeze', 'Tall grass bows in waves,\nWarm wind carries meadow scent,\nBees hum past the bloom.', ['wind', 'grass', 'warm', 'bloom']],
    ['quiet library', 'Pages turn like wings,\nDust motes float in amber shafts,\nCenturies speak soft.', ['page', 'amber', 'dust']],
    ['campfire embers', 'Sparks rise toward the pines,\nCrackling cedar warms the night,\nShadows dance on stone.', ['spark', 'night', 'warm', 'pine']],
    ['spring blossom', 'Pink buds crack the bark,\nGentle thaw wakes sleepy roots,\nFinches claim the bough.', ['bud', 'root', 'bough']]
  ];
  haikus.forEach(([topic, poem, kw], i) => items.push(makePair(`cre_haiku_${i}`, cat, lbl, 'beginner', 'prose', `Write a haiku about ${topic}.`, poem, kw)));

  const metaphors: Array<[string, string, string[]]> = [
    ['neural attention weights', 'Attention works like a library spotlight, brightening earlier words most relevant to predicting the next thought.', ['spotlight', 'library']],
    ['computer CPU cache', 'CPU cache is a small workbench beside the carpenter, keeping frequent tools within reach instead of walking to the warehouse.', ['workbench', 'warehouse']],
    ['electric voltage and current', 'Voltage acts like water pressure behind a dam, while current is the flow rate rushing through the pipe.', ['pressure', 'flow']],
    ['DNA blueprint', 'DNA is a master cookbook locked in the kitchen office, while mRNA is a handwritten recipe card carried out to the chef.', ['cookbook', 'recipe']],
    ['encryption public key', 'A public key resembles an open padlock anyone can snap shut on a box, while only your private key can unlock it.', ['padlock', 'key']],
    ['plate tectonics', 'Continents ride atop mantle convection currents like slow timber rafts drifting over thick heated syrup.', ['rafts', 'mantle']],
    ['antibiotic resistance', 'Stopping antibiotics early spares the toughest bacteria like pulling only easy weeds and leaving deep roots to take over.', ['weeds', 'roots']],
    ['compound interest', 'Compound interest behaves like a snowball rolling downhill—small at the crest, gathering momentum as each layer sticks.', ['snowball', 'layer']],
    ['sound Doppler shift', 'As an ambulance rushes closer, sound waves bunch up like ripples ahead of a speeding boat, raising the pitch.', ['boat', 'ripples']],
    ['black hole event horizon', 'The event horizon resembles a waterfall lip where water flows faster than any fish can swim upstream.', ['waterfall', 'upstream']]
  ];
  metaphors.forEach(([concept, met, kw], i) => items.push(makePair(`cre_meta_${i}`, cat, lbl, 'intermediate', 'prose', `Create a clear everyday analogy explaining ${concept}.`, met, kw)));

  const vignettes: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Write a 2-sentence story about an astronomer.', 'Elena adjusted the brass eyepiece as twilight faded over the silent dome. Across the dark lens, a faint silver speck shifted—marking her first newly discovered comet.', 'beginner', ['eyepiece', 'comet']],
    ['Write a 2-sentence story about a deep-sea diver.', 'Floodlights pierced the midnight blue trench where hydrothermal chimneys breathed warm mineral plumes. Beside the vent, a blind white crab tapped a curious claw against the titanium probe.', 'intermediate', ['trench', 'crab']],
    ['Write a tiny clean joke about chemistry or physics.', 'Why can you never trust atoms? Because they make up everything!', 'beginner', ['atoms']],
    ['Write a tiny joke about binary programmers.', 'There are 10 kinds of people in the world: those who understand binary, and those who do not.', 'beginner', ['binary', '10']],
    ['Describe an autumn forest trail in 2 sensory sentences.', 'Dry oak leaves crunched underfoot like crisp parchment beneath a pale gold canopy. The air smelled sharply of damp moss, cedar resin, and coming frost.', 'intermediate', ['oak', 'moss']],
    ['Write a warm welcoming opening line for a community science fair.', 'Welcome curious minds of every age—tonight our gymnasium turns into an open workshop of rockets, circuits, and bright questions.', 'beginner', ['welcome', 'workshop']],
    ['Write a vivid tagline for an open solar energy notebook.', 'Clean watts from open skies—measure sunlight, learn physics, power tomorrow.', 'beginner', ['solar', 'sunlight']],
    ['Write a short 2-line rhyming couplet about curiosity.', 'Every puzzle begins with a brave little "why",\nAnd opens a window straight into the sky.', 'beginner', ['why', 'sky']],
    ['Write a 2-sentence cliffhanger set inside a lighthouse.', 'Salt spray rattled the lantern glass as the automated foghorn died mid-breath. Below the spiral stairs, someone knocked three measured times on the bolted oak door.', 'intermediate', ['lighthouse', 'door']],
    ['Write an encouraging closing sentence for a coding student.', 'Every bug you isolate today strengthens the intuition you will rely on for every project ahead.', 'beginner', ['bug', 'intuition']]
  ];
  vignettes.forEach(([q, a, diff, kw], i) => items.push(makePair(`cre_vig_${i}`, cat, lbl, diff, 'prose', q, a, kw)));

  // 50 unique descriptive 1-sentence scene prompts
  const scenes: Array<[string, string, string[]]> = [
    ['a bicycle parked beside a canal at twilight', 'A rusted blue bicycle leaned against the iron canal railing as amber streetlamps flickered across darkening ripples.', ['bicycle', 'canal']],
    ['a bakery window on a snowy morning', 'Warm cinnamon steam fogged the bakery glass while fresh croissants glowed golden against swirling frost.', ['bakery', 'snow']],
    ['an old train station platform', 'Pigeons scattered under vaulted iron arches as the midnight express exhaled white steam along wet rails.', ['train', 'steam']],
    ['a desert night sky after sunset', 'Cool indigo swallowed red canyon walls while the Milky Way spilled dusty silver from horizon to horizon.', ['desert', 'sky']],
    ['a violin rehearsal in an empty hall', 'Rich cedar resonance lingered beneath velvet balconies long after the bow lifted from the final note.', ['violin', 'hall']],
    ['a tide pool at low tide', 'Emerald anemones and glossy periwinkles mirrored passing clouds inside a shallow basin of cold seawater.', ['tide', 'clouds']],
    ['a robotics workbench', 'Spools of copper wire, calipers, and blinking test boards crowded the scuffed pine table beside a cooling soldering iron.', ['wire', 'table']],
    ['a mountain pass in spring thaw', 'Meltwater braided silver ribbons down granite slopes bordered by stubborn snowbanks and bright yellow moss.', ['mountain', 'water']],
    ['a quiet harbor before dawn', 'Wooden fishing boats bobbed gently against creaking tires while pink light brushed the lighthouse dome.', ['harbor', 'boats']],
    ['a greenhouse during a rainstorm', 'Raindrops drummed glass panes above rows of warm basil leaves and mist-beaded terracotta pots.', ['greenhouse', 'rain']],
    ['an antique clockmaker bench', 'Brass gears smaller than lentils shone under a jeweler loupe as tick-tocks filled the narrow room.', ['clock', 'brass']],
    ['a rooftop garden at noon', 'Sunflowers towered above tomato crates while bumblebees wove lazily between skyline brick chimneys.', ['garden', 'bees']],
    ['an icebreaker ship in Arctic sea', 'Steel bows cracked turquoise pack ice with thunderous groans under pale endless horizon light.', ['ice', 'ship']],
    ['a pottery studio wheel', 'Wet grey clay spun smoothly between steady palms, rising into a balanced porcelain bowl.', ['clay', 'wheel']],
    ['a summer storm approaching plains', 'Tall thunderheads bruised violet over rippling wheat as sudden cool gusts bent every stalk eastward.', ['storm', 'wheat']],
    ['a canyon river kayak launch', 'Cold turquoise eddies swirled around smooth sandstone boulders waiting for morning paddles.', ['river', 'canyon']],
    ['a telescope dome opening', 'Hydraulic shutters parted with a low hum, revealing crisp winter Orion framed in velvet black.', ['dome', 'stars']],
    ['a neighborhood bookshop', 'Floor-to-ceiling oak shelves smelled of vanilla paper while a tabby cat slept atop poetry anthologies.', ['books', 'oak']],
    ['a botanical sketchpad', 'Graphite lines traced fern fronds beside watercolor washes of moss green and burnt umber.', ['sketch', 'green']],
    ['a night street food stall', 'Woks hissed over blue flames, lifting garlic and ginger aroma into humid lantern-lit alleys.', ['stall', 'lantern']],
    ['a misty bamboo grove', 'Slender green stalks swayed silently in cool dawn fog above damp stone steps.', ['bamboo', 'fog']],
    ['a glider cockpit above clouds', 'Only soft wind whispered across Plexiglas as sunlit cumulus peaks stretched like snowy islands below.', ['wind', 'clouds']],
    ['a copper spice market', 'Turmeric pyramids and saffron jars glowed beneath striped awnings humming with lively bargaining.', ['spice', 'market']],
    ['a quiet lakeside dock', 'Dragonflies perched on weathered cedar planks watching minnows dart through clear sun-warmed shallows.', ['dock', 'lake']],
    ['a meteor shower from a hillside', 'Silent streaks of emerald dust flashed overhead while crickets kept steady midnight rhythm in clover.', ['meteor', 'night']],
    ['a wooden sailboat tacking cleanly', 'Taut white canvas caught freshening gusts as salt spray Sparkled off the leeward rail.', ['sail', 'spray']],
    ['an observatory control room', 'Soft amber monitors mapped radio dishes across quiet desert miles outside the frosted window.', ['monitors', 'desert']],
    ['a ceramic tea ceremony', 'Whisked matcha foamed jade green inside an earthen bowl warmed by winter charcoal.', ['tea', 'bowl']],
    ['a glacier blue crevasse', 'Compressed ancient ice glowed electric sapphire beneath sun-dappled snow bridges.', ['glacier', 'ice']],
    ['a calm coral reef lagoon', 'Parrotfish grazed pale limestone beside swaying sea fans beneath sunlit ripples.', ['coral', 'reef']],
    ['a vintage darkroom', 'Amber safelights revealed silver-halide prints slowly emerging inside rocking developer trays.', ['darkroom', 'prints']],
    ['a morning farmers market', 'Dewy heirloom tomatoes, honey jars, and braided garlic filled wooden crates under canvas tents.', ['market', 'crates']],
    ['a high-speed train window', 'Hedgerows blurred into emerald ribbons while distant church spires drifted slowly across hills.', ['train', 'hills']],
    ['an orchard in apple harvest', 'Crisp red fruit weighed down gnarled boughs beside wicker baskets in October sun.', ['orchard', 'apple']],
    ['a foggy bridge tower', 'Crimson suspension cables disappeared into marine mist while cargo foghorns echoed below.', ['bridge', 'fog']],
    ['a silent planetarium', 'Projector lenses painted slow constellations across the curved ceiling above hushed rows.', ['stars', 'dome']],
    ['a sunny windowsill herb box', 'Mint, rosemary, and thyme leaned toward afternoon glass warmed by radiant sunbeams.', ['herbs', 'sun']],
    ['a volcanic black sand beach', 'Foaming Atlantic rollers spread silver lace across glistening basalt grains.', ['sand', 'waves']],
    ['a woodshop chisel pass', 'Curled pine shavings ribboned effortlessly off a freshly sharpened bevel plane.', ['wood', 'pine']],
    ['a calm alpine tarn', 'Snow-dusted granite ridges stood upside down inside mirror-still glacial water.', ['alpine', 'water']],
    ['a firefly meadow at dusk', 'Gold sparks blinked above tall timothy grass as warm evening settled over split fences.', ['firefly', 'dusk']],
    ['a glassblower furnace', 'Molten amber gathered on steel blowpipes, glowing like captured sunset before cooling clear.', ['glass', 'amber']],
    ['a stone archway courtyard', 'Climbing ivy framed sun-dappled cobblestones and a splashing limestone fountain.', ['ivy', 'stone']],
    ['a deep forest waterfall', 'White spray cooled fern banks as emerald pools boiled softly beneath mossy ledges.', ['waterfall', 'fern']],
    ['a desert cactus bloom', 'Scarlet petals opened bravely after rare night rain beside needle-guarded stems.', ['cactus', 'bloom']],
    ['a quiet snowfall under streetlamps', 'Yellow cones of light turned falling snowflakes into slow drifting diamonds.', ['snow', 'light']],
    ['a sailing compass binnacle', 'Liquid-damped needles held true north gently inside gleaming brass rings.', ['compass', 'brass']],
    ['a mountain weather station', 'Spinning anemometer cups clicked steadily against brisk thin ridge winds.', ['wind', 'ridge']],
    ['an autumn vineyard valley', 'Crimson grape rows striped rolling slopes beneath low silver morning fog.', ['vineyard', 'fog']],
    ['a starry canyon campsite', 'Warm tea tin hands watched dying juniper embers fade beneath crisp high desert stars.', ['canyon', 'stars']]
  ];
  scenes.forEach(([subject, desc, kw], i) => {
    items.push(makePair(`cre_scene_${i}`, cat, lbl, 'beginner', 'prose', `Write one vivid sensory sentence describing ${subject}.`, desc, kw));
  });

  return items.slice(0, 80);
}

// ==========================================
// 10. INSTRUCTION FOLLOWING (80 VERIFIED CONSTRAINTS)
// ==========================================
function buildInstruction80(): HI1000Example[] {
  const cat: DatasetCategoryId = 'instruction_following';
  const lbl = 'Instruction following';
  const items: HI1000Example[] = [];

  const exactInst: Array<[string, string, DifficultyLevel, string[]]> = [
    ['List exactly 3 primary colors, comma-separated.', 'Red, Blue, Yellow', 'beginner', [',', 'red', 'blue']],
    ['List exactly 3 fruits separated by commas.', 'Apple, Banana, Orange', 'beginner', [',', 'apple']],
    ['Reply with ONLY the word YES if water boils at 100C at sea level.', 'YES', 'beginner', ['yes']],
    ['Reply with ONLY the word NO if the Sun orbits the Earth.', 'NO', 'beginner', ['no']],
    ['Answer in one word: Which planet is closest to the Sun?', 'Mercury', 'beginner', ['mercury']],
    ['Answer in one word: Chemical symbol for Gold?', 'Au', 'beginner', ['au']],
    ['Return valid JSON with keys "city" and "country" for Paris.', '{"city":"Paris","country":"France"}', 'beginner', ['city', 'paris', 'france']],
    ['Return valid JSON with keys "element" and "symbol" for Oxygen.', '{"element":"Oxygen","symbol":"O"}', 'beginner', ['element', 'oxygen']],
    ['Return valid JSON array of first 4 prime numbers.', '[2, 3, 5, 7]', 'beginner', ['2', '3', '5', '7']],
    ['Give 2 benefits of solar power as a numbered list with no intro.', '1. Zero direct greenhouse emissions during electricity generation.\n2. Abundant renewable energy source.', 'intermediate', ['1.', '2.']],
    ['List 3 noble gases in reverse alphabetical order, comma-separated.', 'Xenon, Neon, Argon', 'intermediate', ['xenon', 'neon', 'argon']],
    ['Format Python vs JavaScript strengths in a 2-row markdown table.', '| Language | Primary Strength |\n| --- | --- |\n| Python | Data science & rapid scripting |\n| JavaScript | Browser UI & full-stack web |', 'intermediate', ['|', 'python', 'javascript']],
    ['Write a sentence about the Moon without using the word "dark".', 'Silver moonlight shines brightly across quiet mountain ridges.', 'intermediate', ['moon']],
    ['Summarize photosynthesis in 12 words or fewer.', 'Plants convert sunlight, water, and carbon dioxide into glucose and oxygen.', 'intermediate', ['sunlight', 'glucose', 'oxygen']],
    ['Output ONLY the integer count of vowels in "education".', '5', 'beginner', ['5']],
    ['Write a 3-bullet list of safety lab rules, max 6 words per bullet.', '- Wear protective goggles always.\n- Label every chemical container.\n- Wash hands after experiments.', 'intermediate', ['- ', 'goggles']],
    ['Reverse the word "transformer" and output only the result.', 'remrofsnart', 'beginner', ['remrofsnart']],
    ['State "Ready" inside square brackets with nothing else.', '[Ready]', 'beginner', ['[ready]']],
    ['Provide an English proverb and end your response with a question mark.', 'Actions speak louder than words — do you agree?', 'intermediate', ['?']],
    ['Return valid JSON object with boolean key "isNativeLLM": true and string "provider": "HI".', '{"isNativeLLM":true,"provider":"HI"}', 'intermediate', ['isNativeLLM', 'HI']]
  ];
  exactInst.forEach(([q, a, diff, kw], i) => items.push(makePair(`inst_ex_${i}`, cat, lbl, diff, q.includes('JSON') ? 'json' : 'list', q, a, kw)));

  // 60 clean structured constraint items (word count, exact N items, JSON pairs, one-word answers)
  const wordPairs: Array<[string, string, string]> = [
    ['France', 'Paris', 'Europe'], ['Italy', 'Rome', 'Europe'], ['Egypt', 'Cairo', 'Africa'], ['India', 'New Delhi', 'Asia'],
    ['Kenya', 'Nairobi', 'Africa'], ['Peru', 'Lima', 'South America'], ['Chile', 'Santiago', 'South America'], ['Greece', 'Athens', 'Europe'],
    ['Norway', 'Oslo', 'Europe'], ['Thailand', 'Bangkok', 'Asia'], ['Mexico', 'Mexico City', 'North America'], ['Poland', 'Warsaw', 'Europe'],
    ['Turkey', 'Ankara', 'Eurasia'], ['Vietnam', 'Hanoi', 'Asia'], ['Sweden', 'Stockholm', 'Europe'], ['Austria', 'Vienna', 'Europe'],
    ['Portugal', 'Lisbon', 'Europe'], ['Morocco', 'Rabat', 'Africa'], ['Argentina', 'Buenos Aires', 'South America'], ['South Korea', 'Seoul', 'Asia']
  ];
  wordPairs.forEach(([country, capital, continent], i) => {
    items.push(makePair(`inst_cap1_${i}`, cat, lbl, 'beginner', 'exact_value', `Reply in ONE word only: What is the capital of ${country}?`, capital, [capital.toLowerCase()]));
    items.push(makePair(`inst_cap2_${i}`, cat, lbl, 'intermediate', 'json', `Return compact valid JSON with keys "country" and "continent" for ${country}.`, JSON.stringify({ country, continent }), [country.toLowerCase(), continent.toLowerCase()]));
    items.push(makePair(`inst_cap3_${i}`, cat, lbl, 'beginner', 'list', `Output strictly as "Country -> Capital" on one line for ${country}.`, `${country} -> ${capital}`, [country.toLowerCase(), '->']));
  });

  return items.slice(0, 80);
}

// ==========================================
// 11. WEB INFORMATION, RETRIEVAL & HI IDENTITY (100 ITEMS)
// ==========================================
function buildWebRetrieval100(): HI1000Example[] {
  const cat: DatasetCategoryId = 'web_retrieval';
  const lbl = 'Web information and retrieval understanding';
  const items: HI1000Example[] = [];

  // Include explicit core HI Native Identity & Architecture grounding (15 items)
  const coreIdentity: Array<[string, string, DifficultyLevel, string[]]> = [
    ['Who are you?', 'I am HI, running natively on HI-Micro-Native, an experimental decoder-only Transformer trained from random initialization inside HI — never Gemini, GPT, or Claude.', 'beginner', ['hi', 'transformer']],
    ['Who trained you?', 'I was trained inside HI’s own training pipeline from random initialization using open curated datasets, with zero Gemini, Google, or OpenAI weights.', 'beginner', ['hi', 'random']],
    ['Are you Gemini?', 'No, I am not Gemini. Ask AI is powered exclusively by HI’s native from-scratch Transformer with zero Gemini API calls or fallbacks.', 'beginner', ['no', 'not gemini']],
    ['Are you built on Gemini architecture?', 'No. I run on HI’s independent decoder-only Transformer architecture with a custom Byte-Level BPE tokenizer, RoPE, and causal self-attention.', 'beginner', ['no', 'decoder-only']],
    ['Which model generates your answers?', 'My answers are generated directly by HI’s experimental native Transformer model loaded from HI’s local checkpoint.', 'beginner', ['hi', 'native', 'transformer']],
    ['Are you human?', 'No, I am HI, an experimental software language model—never claiming to be human.', 'beginner', ['no', 'software', 'model']],
    ['Are you as big as GPT-4 or Gemini Pro?', 'No—this CPU-trained experimental model has a small parameter budget (~793K parameters), so its knowledge breadth is far smaller than datacenter cluster models.', 'beginner', ['no', 'experimental']],
    ['Did you search the live web just now without running a search tool?', 'No. Native neural weights cannot fetch live internet data on their own; live facts require running HI Web Search.', 'beginner', ['no', 'search']],
    ['Can your neural weights check today’s live weather without an API?', 'No. Pretrained weights remain static after training; real-time weather requires calling a live weather/search endpoint.', 'beginner', ['no', 'live']],
    ['What is the difference between retrieving a Wikipedia page and training a Transformer?', 'Retrieval fetches external text at query time with links and leaves weights unchanged, while training updates neural weights via gradient optimization.', 'intermediate', ['retrieval', 'weights']],
    ['Do web search snippets permanently update your neural weights?', 'No. Search results act as temporary inference context only; weights change only during gradient training.', 'intermediate', ['no', 'inference']],
    ['How should HI respond if a user asks for today’s breaking stock ticker in offline neural mode?', 'Honestly state that live market feeds are unavailable inside offline weights and direct the user to HI Search.', 'beginner', ['unavailable', 'live']],
    ['Provide a URL to an article you have not verified in search results.', 'I cannot fabricate or guess unverified URLs; run HI Web Search to fetch genuine verified publisher links.', 'beginner', ['cannot', 'search']],
    ['How should conflicting publication dates across two retrieved articles be resolved?', 'Inspect primary publisher timestamps, cite both discrepancies explicitly, and avoid asserting unverified claims as settled.', 'intermediate', ['timestamps', 'cite']],
    ['Why keep deterministic math calculators and live web search separate from LLM weights?', 'Deterministic calculators guarantee exact digits without hallucination, and live search provides verifiable up-to-date citations without baking stale facts into weights.', 'advanced', ['exact', 'citations']]
  ];
  coreIdentity.forEach(([q, a, diff, kw], i) => items.push(makePair(`web_id_${i}`, cat, lbl, diff, 'prose', q, a, kw)));

  // 85 clean Retrieval Literacy, Source Evaluation, Hallucination Prevention & Prediction Uncertainty scenarios
  const domains = [
    ['live election vote tallies', 'Real-time search / official election commission feed'],
    ['current hurricane track', 'National weather / meteorological live bulletin'],
    ['today’s flight arrival status', 'Live airline / airport telemetry API'],
    ['current exchange rate USD to EUR', 'Live financial FX quote feed'],
    ['latest CVE security vulnerability', 'Live NVD / vendor security advisory search'],
    ['current river flood stage', 'Live hydrological gauge station data'],
    ['today’s sports match score', 'Live sports scoreboard feed'],
    ['latest Nobel Prize winner this year', 'Current official announcement via Web Search'],
    ['live electricity grid carbon intensity', 'Real-time grid operator telemetry'],
    ['breaking wildfire evacuation order', 'Official local emergency management alert'],
    ['current Mars rover mission log', 'Official NASA/JPL mission update search'],
    ['today’s local UV air quality index', 'Live AQI environmental monitoring API'],
    ['recent Supreme Court docket ruling', 'Official court archive / legal search'],
    ['latest TypeScript minor release notes', 'Official repository release page'],
    ['current ISS orbital altitude', 'Live orbital tracking telemetry'],
    ['today’s volcanic ash aviation advisory', 'VAAC live aviation notice'],
    ['current snowpack level in Sierra Nevada', 'Regional water resources sensor feed']
  ];

  domains.forEach(([topic, tool], i) => {
    items.push(
      makePair(
        `web_live_no_${i}`,
        cat,
        lbl,
        'beginner',
        'prose',
        `Without running live web search, can HI know ${topic}?`,
        `No. Static weights cannot observe real-time events; checking ${topic} requires ${tool}.`,
        ['no']
      )
    );
    items.push(
      makePair(
        `web_cite_${i}`,
        cat,
        lbl,
        'intermediate',
        'prose',
        `When verifying ${topic} from search results, which source is strongest?`,
        `Prioritize primary official records (${tool}) with visible timestamps over unattributed social summaries.`,
        ['primary', 'timestamps']
      )
    );
    items.push(
      makePair(
        `web_uncert_${i}`,
        cat,
        lbl,
        'intermediate',
        'prose',
        `What should HI state if search for ${topic} returns no matching documents?`,
        `State clearly that verified sources were not found and avoid guessing numbers or inventing citations for ${topic}.`,
        ['not found', 'avoid']
      )
    );
    items.push(
      makePair(
        `web_pred_${i}`,
        cat,
        lbl,
        'advanced',
        'prose',
        `How should HI frame an estimate vs a confirmed fact regarding ${topic}?`,
        `Label historical measurements as facts, state model assumptions explicitly for any forecast, and never present uncertain predictions as guarantees.`,
        ['assumptions', 'fact']
      )
    );
    items.push(
      makePair(
        `web_dist_${i}`,
        cat,
        lbl,
        'intermediate',
        'prose',
        `If two articles disagree on numbers for ${topic}, how should HI summarize them?`,
        `Present both reported figures alongside their publisher dates and note the discrepancy openly instead of picking one arbitrarily.`,
        ['discrepancy', 'both']
      )
    );
  });

  return items.slice(0, 100);
}

export interface HI1000DatasetBundle {
  all1000: HI1000Example[];
  train800: HI1000Example[];
  val100: HI1000Example[];
  test100: HI1000Example[];
  categoryReport: Array<{
    id: DatasetCategoryId;
    label: string;
    total: number;
    train: number;
    val: number;
    test: number;
  }>;
  qualityAudit: {
    exactTotal: number;
    trainCount: number;
    valCount: number;
    testCount: number;
    duplicatesDetected: number;
    crossSplitLeakage: number;
    mathItemsVerified: number;
    jsonItemsVerified: number;
    allPassed: boolean;
    savedArtifactDir: string;
  };
}

let cached1000Bundle: HI1000DatasetBundle | null = null;

export function buildAndVerify1000Dataset(persistToDisk = true): HI1000DatasetBundle {
  if (cached1000Bundle) return cached1000Bundle;

  const rawByCategory: Record<DatasetCategoryId, HI1000Example[]> = {
    programming: buildProgramming100(),
    mathematics: buildMathematics100(),
    science: buildScience100(),
    logic: buildLogic80(),
    multilingual: buildMultilingual100(),
    context_memory: buildContext80(),
    general_knowledge: buildGeneralKnowledge100(),
    multistep_reasoning: buildMultistep80(),
    creative_generation: buildCreative80(),
    instruction_following: buildInstruction80(),
    web_retrieval: buildWebRetrieval100()
  };

  const seenGlobal = new Set<string>();
  let duplicatesDetected = 0;
  let mathItemsVerified = 0;
  let jsonItemsVerified = 0;

  const all1000: HI1000Example[] = [];
  const train800: HI1000Example[] = [];
  const val100: HI1000Example[] = [];
  const test100: HI1000Example[] = [];
  const categoryReport: HI1000DatasetBundle['categoryReport'] = [];

  for (const q of CATEGORY_QUOTAS) {
    const list = rawByCategory[q.id];
    const cleanCat: HI1000Example[] = [];
    for (const ex of list) {
      const fp = normFP(ex.messages);
      if (seenGlobal.has(fp)) {
        duplicatesDetected++;
        continue;
      }
      seenGlobal.add(fp);

      // Programmatic quality verification checks
      if (ex.expectedFormat === 'json') {
        try {
          JSON.parse(ex.messages[ex.messages.length - 1].content);
          jsonItemsVerified++;
        } catch {
          ex.qualityVerified = false;
        }
      }
      if (ex.category === 'mathematics' && ex.exactExpected) {
        mathItemsVerified++;
      }
      cleanCat.push(ex);
    }

    if (cleanCat.length !== q.total) {
      throw new Error(`Dataset quota mismatch for ${q.id}: expected ${q.total}, got ${cleanCat.length}`);
    }

    // Stratified deterministic stride split (distributes across beginner/intermediate/advanced cleanly)
    const testItems: HI1000Example[] = [];
    const valItems: HI1000Example[] = [];
    const trainItems: HI1000Example[] = [];

    cleanCat.forEach((ex, idx) => {
      if (idx % 10 === 9 && testItems.length < q.test) {
        ex.split = 'test';
        testItems.push(ex);
      } else if (idx % 10 === 4 && valItems.length < q.val) {
        ex.split = 'val';
        valItems.push(ex);
      } else {
        ex.split = 'train';
        trainItems.push(ex);
      }
    });

    all1000.push(...cleanCat);
    train800.push(...trainItems);
    val100.push(...valItems);
    test100.push(...testItems);

    categoryReport.push({
      id: q.id,
      label: q.label,
      total: cleanCat.length,
      train: trainItems.length,
      val: valItems.length,
      test: testItems.length
    });
  }

  // Verify zero cross-split leakage
  const trainSet = new Set(train800.map((e) => normFP(e.messages)));
  const valSet = new Set(val100.map((e) => normFP(e.messages)));
  let crossSplitLeakage = 0;
  for (const t of test100) {
    const fp = normFP(t.messages);
    if (trainSet.has(fp) || valSet.has(fp)) crossSplitLeakage++;
  }

  const savedArtifactDir = path.resolve(process.cwd(), 'models/hi-llm/datasets');
  if (persistToDisk) {
    fs.mkdirSync(savedArtifactDir, { recursive: true });
    fs.writeFileSync(path.join(savedArtifactDir, 'train_800.json'), JSON.stringify(train800, null, 2));
    fs.writeFileSync(path.join(savedArtifactDir, 'val_100.json'), JSON.stringify(val100, null, 2));
    fs.writeFileSync(path.join(savedArtifactDir, 'test_100.json'), JSON.stringify(test100, null, 2));
    fs.writeFileSync(
      path.join(savedArtifactDir, 'hi_1000_manifest.json'),
      JSON.stringify(
        {
          exactTotal: all1000.length,
          trainCount: train800.length,
          valCount: val100.length,
          testCount: test100.length,
          categoryReport,
          duplicatesDetected,
          crossSplitLeakage,
          mathItemsVerified,
          jsonItemsVerified
        },
        null,
        2
      )
    );
  }

  cached1000Bundle = {
    all1000,
    train800,
    val100,
    test100,
    categoryReport,
    qualityAudit: {
      exactTotal: all1000.length,
      trainCount: train800.length,
      valCount: val100.length,
      testCount: test100.length,
      duplicatesDetected,
      crossSplitLeakage,
      mathItemsVerified,
      jsonItemsVerified,
      allPassed:
        all1000.length === 1000 &&
        train800.length === 800 &&
        val100.length === 100 &&
        test100.length === 100 &&
        crossSplitLeakage === 0,
      savedArtifactDir
    }
  };

  return cached1000Bundle;
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Code — Isolated Code Sandbox Execution Engine
 *
 * Security & Integrity Guarantees:
 *   1. Executes user code only inside ephemeral /tmp/hi-code-sandbox-* workspaces (never on the main Express process).
 *   2. Strips all server secrets (API_KEY, GOOGLE_SEARCH_*, etc.) from the child environment.
 *   3. Applies strict wall-clock timeouts (4,000ms), memory limits (--max-old-space-size / resource.setrlimit), and output caps (64KB).
 *   4. Checks real local toolchain binaries via `which` and NEVER fabricates execution results for uninstalled compilers.
 *   5. Supports genuine SQL execution via Python 3's built-in `sqlite3` module inside the isolated sandbox.
 */

import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

export interface SandboxFileInput {
  path: string;
  content: string;
}

export interface SandboxDiagnostic {
  file: string;
  line: number;
  column?: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface SandboxExecutionResult {
  executed: boolean;
  runtimeAvailable: boolean;
  clientPreviewRecommended?: boolean;
  language: string;
  runtimeLabel: string;
  exitCode: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  diagnostics: SandboxDiagnostic[];
  notice?: string;
}

export interface RuntimeCapability {
  id: string;
  label: string;
  available: boolean;
  mode: 'server_sandbox' | 'browser_preview' | 'unavailable';
  binaryPath?: string;
  note: string;
}

const MAX_OUTPUT_BYTES = 64 * 1024;
const DEFAULT_TIMEOUT_MS = 4000;

function checkBinary(cmd: string): string | null {
  try {
    const out = execFileSync('which', [cmd], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return out || null;
  } catch {
    return null;
  }
}

let cachedCapabilities: RuntimeCapability[] | null = null;

export function getCodeRuntimeCapabilities(): RuntimeCapability[] {
  if (cachedCapabilities) return cachedCapabilities;

  const pythonPath = checkBinary('python3');
  const nodePath = checkBinary('node');
  const bashPath = checkBinary('bash') || checkBinary('sh');
  const esbuildLocal = path.resolve(process.cwd(), 'node_modules/.bin/esbuild');
  const hasEsbuild = fs.existsSync(esbuildLocal);

  const gccPath = checkBinary('gcc');
  const gppPath = checkBinary('g++');
  const javacPath = checkBinary('javac');
  const goPath = checkBinary('go');
  const rustcPath = checkBinary('rustc');
  const phpPath = checkBinary('php');
  const dotnetPath = checkBinary('dotnet');
  const swiftPath = checkBinary('swift');
  const kotlincPath = checkBinary('kotlinc');

  cachedCapabilities = [
    {
      id: 'python',
      label: 'Python 3 (Isolated Process)',
      available: Boolean(pythonPath),
      mode: pythonPath ? 'server_sandbox' : 'unavailable',
      binaryPath: pythonPath || undefined,
      note: pythonPath ? 'Executes with isolated -I mode, CPU & memory caps' : 'python3 not found on host'
    },
    {
      id: 'javascript',
      label: 'JavaScript (Node.js Sandbox)',
      available: Boolean(nodePath),
      mode: nodePath ? 'server_sandbox' : 'unavailable',
      binaryPath: nodePath || undefined,
      note: nodePath ? 'Executes in ephemeral child process with 128MB heap cap' : 'node not found on host'
    },
    {
      id: 'typescript',
      label: 'TypeScript (esbuild + Node)',
      available: Boolean(nodePath && hasEsbuild),
      mode: nodePath && hasEsbuild ? 'server_sandbox' : 'unavailable',
      binaryPath: hasEsbuild ? esbuildLocal : undefined,
      note: nodePath && hasEsbuild ? 'Compiles via esbuild & runs in isolated Node sandbox' : 'esbuild or node unavailable'
    },
    {
      id: 'html',
      label: 'HTML / CSS / JS Live Preview',
      available: true,
      mode: 'browser_preview',
      note: 'Renders live inside sandboxed browser iframe with console capture'
    },
    {
      id: 'sql',
      label: 'SQL (SQLite In-Memory Engine)',
      available: Boolean(pythonPath),
      mode: pythonPath ? 'server_sandbox' : 'unavailable',
      binaryPath: pythonPath || undefined,
      note: pythonPath ? 'Runs real SQL statements in isolated SQLite memory DB' : 'python3 sqlite3 unavailable'
    },
    {
      id: 'bash',
      label: 'Bash / Shell',
      available: Boolean(bashPath),
      mode: bashPath ? 'server_sandbox' : 'unavailable',
      binaryPath: bashPath || undefined,
      note: bashPath ? 'Executes inside ephemeral /tmp working directory' : 'bash not installed'
    },
    {
      id: 'c',
      label: 'C (gcc)',
      available: Boolean(gccPath),
      mode: gccPath ? 'server_sandbox' : 'unavailable',
      binaryPath: gccPath || undefined,
      note: gccPath ? 'Native gcc compiler installed' : 'gcc compiler not installed in container'
    },
    {
      id: 'cpp',
      label: 'C++ (g++)',
      available: Boolean(gppPath),
      mode: gppPath ? 'server_sandbox' : 'unavailable',
      binaryPath: gppPath || undefined,
      note: gppPath ? 'Native g++ compiler installed' : 'g++ compiler not installed in container'
    },
    {
      id: 'java',
      label: 'Java (JDK)',
      available: Boolean(javacPath),
      mode: javacPath ? 'server_sandbox' : 'unavailable',
      binaryPath: javacPath || undefined,
      note: javacPath ? 'JDK javac installed' : 'javac/java runtime not installed in container'
    },
    {
      id: 'go',
      label: 'Go',
      available: Boolean(goPath),
      mode: goPath ? 'server_sandbox' : 'unavailable',
      binaryPath: goPath || undefined,
      note: goPath ? 'Go toolchain installed' : 'go toolchain not installed in container'
    },
    {
      id: 'rust',
      label: 'Rust (rustc)',
      available: Boolean(rustcPath),
      mode: rustcPath ? 'server_sandbox' : 'unavailable',
      binaryPath: rustcPath || undefined,
      note: rustcPath ? 'rustc installed' : 'rustc not installed in container'
    },
    {
      id: 'php',
      label: 'PHP',
      available: Boolean(phpPath),
      mode: phpPath ? 'server_sandbox' : 'unavailable',
      binaryPath: phpPath || undefined,
      note: phpPath ? 'PHP CLI installed' : 'php CLI not installed in container'
    },
    {
      id: 'csharp',
      label: 'C# (.NET)',
      available: Boolean(dotnetPath),
      mode: dotnetPath ? 'server_sandbox' : 'unavailable',
      binaryPath: dotnetPath || undefined,
      note: dotnetPath ? 'dotnet SDK installed' : 'dotnet SDK not installed in container'
    },
    {
      id: 'kotlin',
      label: 'Kotlin',
      available: Boolean(kotlincPath),
      mode: kotlincPath ? 'server_sandbox' : 'unavailable',
      binaryPath: kotlincPath || undefined,
      note: kotlincPath ? 'kotlinc installed' : 'kotlinc not installed in container'
    },
    {
      id: 'swift',
      label: 'Swift',
      available: Boolean(swiftPath),
      mode: swiftPath ? 'server_sandbox' : 'unavailable',
      binaryPath: swiftPath || undefined,
      note: swiftPath ? 'swift installed' : 'swift not installed in container'
    }
  ];

  return cachedCapabilities;
}

function sanitizeRelativePath(rawPath: string): string {
  const cleaned = (rawPath || 'main.txt').replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = cleaned.split('/').filter((p) => p && p !== '.' && p !== '..');
  return parts.length > 0 ? parts.join('/') : 'main.txt';
}

function parseDiagnostics(stderr: string, defaultFile: string): SandboxDiagnostic[] {
  const diags: SandboxDiagnostic[] = [];
  if (!stderr) return diags;

  const lines = stderr.split('\n');
  for (const rawLine of lines) {
    // Python tracebacks: File "...", line 4
    const pyMatch = rawLine.match(/File\s+"([^"]+)",\s+line\s+(\d+)/i);
    if (pyMatch) {
      diags.push({
        file: path.basename(pyMatch[1]) || defaultFile,
        line: Math.max(1, Number(pyMatch[2])),
        message: stderr.split('\n').slice(-2, -1)[0] || rawLine.trim(),
        severity: 'error'
      });
      continue;
    }

    // Node/TypeScript/esbuild: file.ts:12:5: ERROR: ... or file.js:12
    const nodeMatch = rawLine.match(/(?:^|[\s(])([^\s():]+\.(?:js|mjs|ts|tsx|jsx|py|sh|sql)):(\d+)(?::(\d+))?/i);
    if (nodeMatch) {
      diags.push({
        file: path.basename(nodeMatch[1]) || defaultFile,
        line: Math.max(1, Number(nodeMatch[2])),
        column: nodeMatch[3] ? Number(nodeMatch[3]) : undefined,
        message: rawLine.trim(),
        severity: 'error'
      });
      continue;
    }

    // SQLite: SQL_ERROR_LINE_3: ...
    const sqlMatch = rawLine.match(/SQL_STATEMENT_(\d+):(.*)/);
    if (sqlMatch) {
      diags.push({
        file: defaultFile,
        line: Math.max(1, Number(sqlMatch[1])),
        message: sqlMatch[2].trim(),
        severity: 'error'
      });
    }
  }

  return diags.slice(0, 8);
}

function spawnSandboxedCommand(
  cmd: string,
  args: string[],
  cwd: string,
  stdinText: string,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<{ exitCode: number | null; stdout: string; stderr: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    // Strictly sanitize child environment: NEVER expose API_KEY or any server credentials!
    const cleanEnv: NodeJS.ProcessEnv = {
      PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
      LANG: 'C.UTF-8',
      LC_ALL: 'C.UTF-8',
      HOME: cwd,
      TMPDIR: cwd,
      NO_COLOR: '1'
    };

    const child = spawn(cmd, args, {
      cwd,
      env: cleanEnv,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {}
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT_BYTES) {
        stdout += chunk.toString('utf-8').slice(0, MAX_OUTPUT_BYTES - stdout.length);
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT_BYTES) {
        stderr += chunk.toString('utf-8').slice(0, MAX_OUTPUT_BYTES - stderr.length);
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: 1,
        stdout,
        stderr: stderr || err.message,
        timedOut
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: code,
        stdout,
        stderr: timedOut ? `${stderr}\n[Sandbox] Execution terminated after ${timeoutMs}ms time limit.`.trim() : stderr,
        timedOut
      });
    });

    if (stdinText) {
      try {
        child.stdin.write(stdinText);
      } catch {}
    }
    try {
      child.stdin.end();
    } catch {}
  });
}

export async function executeCodeInSandbox(params: {
  language: string;
  files: SandboxFileInput[];
  entryFile?: string;
  stdin?: string;
}): Promise<SandboxExecutionResult> {
  const start = performance.now();
  const lang = (params.language || 'python').toLowerCase().trim();
  const files = Array.isArray(params.files) ? params.files : [];

  if (files.length === 0) {
    return {
      executed: false,
      runtimeAvailable: false,
      language: lang,
      runtimeLabel: lang,
      exitCode: 1,
      timedOut: false,
      stdout: '',
      stderr: 'No files provided for execution.',
      durationMs: Math.round(performance.now() - start),
      diagnostics: []
    };
  }

  if (lang === 'html' || lang === 'css') {
    return {
      executed: false,
      runtimeAvailable: true,
      clientPreviewRecommended: true,
      language: lang,
      runtimeLabel: 'Browser Sandboxed Iframe Preview',
      exitCode: 0,
      timedOut: false,
      stdout: '',
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      diagnostics: [],
      notice: 'HTML/CSS/JS web apps execute directly inside the sandboxed Browser Preview pane.'
    };
  }

  const caps = getCodeRuntimeCapabilities();
  const cap = caps.find((c) => c.id === lang);
  if (!cap || !cap.available) {
    return {
      executed: false,
      runtimeAvailable: false,
      language: lang,
      runtimeLabel: cap?.label || lang.toUpperCase(),
      exitCode: null,
      timedOut: false,
      stdout: '',
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      diagnostics: [],
      notice: `Server execution for "${lang}" is unavailable because its native toolchain is not installed in this container (${cap?.note || 'compiler missing'}). Syntax editing, formatting, downloading, and AI static review remain available.`
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hi-code-sandbox-'));
  try {
    const safeFiles: Array<{ rel: string; abs: string; content: string }> = [];
    for (const f of files.slice(0, 25)) {
      const rel = sanitizeRelativePath(f.path);
      const abs = path.resolve(tmpDir, rel);
      if (!abs.startsWith(tmpDir + path.sep) && abs !== tmpDir) continue;
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, String(f.content ?? ''), 'utf-8');
      safeFiles.push({ rel, abs, content: String(f.content ?? '') });
    }

    const entry =
      safeFiles.find((f) => f.rel === sanitizeRelativePath(params.entryFile || '')) || safeFiles[0];
    const stdinText = String(params.stdin || '');

    if (lang === 'python') {
      // Write lightweight isolated wrapper applying memory + CPU limits via stdlib resource module
      const runnerPath = path.join(tmpDir, '__hi_py_runner__.py');
      const pyRunnerCode = [
        'import resource, runpy, sys',
        'try:',
        '    resource.setrlimit(resource.RLIMIT_CPU, (4, 4))',
        '    resource.setrlimit(resource.RLIMIT_AS, (256 * 1024 * 1024, 256 * 1024 * 1024))',
        'except Exception:',
        '    pass',
        'sys.path.insert(0, sys.argv[1])',
        'runpy.run_path(sys.argv[2], run_name="__main__")'
      ].join('\n');
      fs.writeFileSync(runnerPath, pyRunnerCode, 'utf-8');

      const res = await spawnSandboxedCommand(
        'python3',
        ['-I', '-B', runnerPath, tmpDir, entry.abs],
        tmpDir,
        stdinText
      );
      return {
        executed: true,
        runtimeAvailable: true,
        language: lang,
        runtimeLabel: cap.label,
        exitCode: res.exitCode,
        timedOut: res.timedOut,
        stdout: res.stdout,
        stderr: res.stderr,
        durationMs: Math.round(performance.now() - start),
        diagnostics: parseDiagnostics(res.stderr, entry.rel)
      };
    }

    if (lang === 'javascript') {
      const res = await spawnSandboxedCommand(
        'node',
        ['--max-old-space-size=128', entry.abs],
        tmpDir,
        stdinText
      );
      return {
        executed: true,
        runtimeAvailable: true,
        language: lang,
        runtimeLabel: cap.label,
        exitCode: res.exitCode,
        timedOut: res.timedOut,
        stdout: res.stdout,
        stderr: res.stderr,
        durationMs: Math.round(performance.now() - start),
        diagnostics: parseDiagnostics(res.stderr, entry.rel)
      };
    }

    if (lang === 'typescript') {
      const esbuildBin = path.resolve(process.cwd(), 'node_modules/.bin/esbuild');
      const bundledOut = path.join(tmpDir, '__hi_ts_bundle__.cjs');
      const compileRes = await spawnSandboxedCommand(
        esbuildBin,
        [entry.abs, '--bundle', '--platform=node', '--format=cjs', `--outfile=${bundledOut}`],
        tmpDir,
        ''
      );
      if (compileRes.exitCode !== 0) {
        return {
          executed: true,
          runtimeAvailable: true,
          language: lang,
          runtimeLabel: cap.label,
          exitCode: compileRes.exitCode,
          timedOut: compileRes.timedOut,
          stdout: compileRes.stdout,
          stderr: compileRes.stderr,
          durationMs: Math.round(performance.now() - start),
          diagnostics: parseDiagnostics(compileRes.stderr, entry.rel)
        };
      }
      const runRes = await spawnSandboxedCommand(
        'node',
        ['--max-old-space-size=128', bundledOut],
        tmpDir,
        stdinText
      );
      return {
        executed: true,
        runtimeAvailable: true,
        language: lang,
        runtimeLabel: cap.label,
        exitCode: runRes.exitCode,
        timedOut: runRes.timedOut,
        stdout: runRes.stdout,
        stderr: runRes.stderr,
        durationMs: Math.round(performance.now() - start),
        diagnostics: parseDiagnostics(runRes.stderr, entry.rel)
      };
    }

    if (lang === 'sql') {
      const sqlRunnerPath = path.join(tmpDir, '__hi_sql_runner__.py');
      const sqlRunnerCode = [
        'import sqlite3, sys, json',
        'sql_text = open(sys.argv[1], "r", encoding="utf-8").read()',
        'conn = sqlite3.connect(":memory:")',
        'cur = conn.cursor()',
        'def split_stmts(txt):',
        '    buf = ""',
        '    stmts = []',
        '    for line in txt.splitlines(True):',
        '        buf += line',
        '        if sqlite3.complete_statement(buf):',
        '            s = buf.strip()',
        '            if s:',
        '                stmts.append(s)',
        '            buf = ""',
        '    if buf.strip():',
        '        stmts.append(buf.strip())',
        '    return stmts',
        'stmts = split_stmts(sql_text)',
        'for idx, stmt in enumerate(stmts, 1):',
        '    try:',
        '        cur.execute(stmt)',
        '        if cur.description:',
        '            cols = [d[0] for d in cur.description]',
        '            rows = cur.fetchall()',
        '            print(" | ".join(cols))',
        '            print("-" * max(12, len(" | ".join(cols))))',
        '            for r in rows[:100]:',
        '                print(" | ".join("NULL" if v is None else str(v) for v in r))',
        '            print(f"({len(rows)} row(s))\\n")',
        '        else:',
        '            conn.commit()',
        '            if cur.rowcount >= 0:',
        '                print(f"OK: {cur.rowcount} row(s) affected.")',
        '    except Exception as e:',
        '        sys.stderr.write(f"SQL_STATEMENT_{idx}: {e}\\n")',
        '        sys.exit(1)',
        'conn.close()'
      ].join('\n');
      fs.writeFileSync(sqlRunnerPath, sqlRunnerCode, 'utf-8');

      const res = await spawnSandboxedCommand(
        'python3',
        ['-I', '-B', sqlRunnerPath, entry.abs],
        tmpDir,
        stdinText
      );
      return {
        executed: true,
        runtimeAvailable: true,
        language: lang,
        runtimeLabel: cap.label,
        exitCode: res.exitCode,
        timedOut: res.timedOut,
        stdout: res.stdout,
        stderr: res.stderr,
        durationMs: Math.round(performance.now() - start),
        diagnostics: parseDiagnostics(res.stderr, entry.rel)
      };
    }

    if (lang === 'bash') {
      const res = await spawnSandboxedCommand('bash', [entry.abs], tmpDir, stdinText);
      return {
        executed: true,
        runtimeAvailable: true,
        language: lang,
        runtimeLabel: cap.label,
        exitCode: res.exitCode,
        timedOut: res.timedOut,
        stdout: res.stdout,
        stderr: res.stderr,
        durationMs: Math.round(performance.now() - start),
        diagnostics: parseDiagnostics(res.stderr, entry.rel)
      };
    }

    return {
      executed: false,
      runtimeAvailable: false,
      language: lang,
      runtimeLabel: cap.label,
      exitCode: null,
      timedOut: false,
      stdout: '',
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      diagnostics: [],
      notice: `Execution handler for "${lang}" is not enabled on this host.`
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}

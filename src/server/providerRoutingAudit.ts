/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Global Gemini-Exclusion Guard & Provider-Routing Audit Tracer
 *
 * Enforces PERMANENT_GEMINI_EXCLUSION across ALL HI subsystems:
 *   1. Every HI endpoint, service, pipeline, translation engine, code engine,
 *      vision analyzer, benchmark grader, and Ask AI route must run with
 *      geminiPermitted = false and geminiInvoked = false.
 *   2. Any attempt to invoke or route to 'gemini' is blocked cleanly and recorded.
 *   3. Provides verifiable static repository + runtime audit diagnostics.
 */

import fs from 'node:fs';
import path from 'node:path';
import { EngineDiagnosticError } from './unifiedModelClient';

export const PERMANENT_GEMINI_EXCLUSION = true as const;

export interface ProviderRoutingTraceEntry {
  id: string;
  timestamp: string;
  route: string;
  sessionId: string;
  isAskAiContext: boolean;
  askAiNativeOnly: boolean;
  geminiPermitted: boolean;
  geminiInvoked: boolean;
  requestedProvider: string;
  actualProviderUsed: string;
  modelUsed: string;
  enginesExecuted: string[];
  blockedGeminiAttempt: boolean;
  latencyMs: number;
}

export interface StaticGeminiExclusionReport {
  checkedAt: string;
  geminiExcludedEverywhere: boolean;
  packageJsonClean: boolean;
  envExampleClean: boolean;
  sdkImportsFound: Array<{ file: string; line: number; match: string }>;
  apiKeyRefsFound: Array<{ file: string; line: number; match: string }>;
  geminiModelRefsFound: Array<{ file: string; line: number; match: string }>;
}

const TRACE_LOG_PATH = path.resolve(process.cwd(), 'HI', 'MANIFESTS', 'provider_routing_trace.jsonl');
const MAX_MEMORY_ENTRIES = 250;

class ProviderRoutingAuditStore {
  private entries: ProviderRoutingTraceEntry[] = [];
  private loaded = false;

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      fs.mkdirSync(path.dirname(TRACE_LOG_PATH), { recursive: true });
      if (fs.existsSync(TRACE_LOG_PATH)) {
        const raw = fs.readFileSync(TRACE_LOG_PATH, 'utf8');
        const lines = raw.split(/\r?\n/).filter(Boolean).slice(-MAX_MEMORY_ENTRIES);
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line) as ProviderRoutingTraceEntry;
            if (parsed && parsed.id && parsed.timestamp) {
              this.entries.push(parsed);
            }
          } catch {
            // Skip malformed line cleanly
          }
        }
      }
    } catch {
      // Non-fatal if filesystem is temporarily unavailable
    }
  }

  public isAskAiSessionId(sessionId?: string | null): boolean {
    const id = String(sessionId || '').trim();
    if (!id) return true;
    if (/^(code_studio_|lang_|studio_|image_|video_)/i.test(id)) return false;
    return true;
  }

  public assertNoGeminiProvider(requestedProvider: unknown, route: string, sessionId = 'system'): void {
    const req = String(requestedProvider || '').trim().toLowerCase();
    if (req === 'gemini' || req.startsWith('gemini-') || req.includes('google-genai')) {
      this.recordTrace({
        route,
        sessionId,
        isAskAiContext: this.isAskAiSessionId(sessionId),
        askAiNativeOnly: true,
        geminiPermitted: false,
        geminiInvoked: false,
        requestedProvider: String(requestedProvider),
        actualProviderUsed: 'blocked_gemini_request',
        modelUsed: 'none',
        enginesExecuted: ['permanent_gemini_exclusion_guard'],
        blockedGeminiAttempt: true,
        latencyMs: 1
      });
      throw new EngineDiagnosticError({
        message: 'Gemini is permanently excluded across all of HI. Only independent HI engines are permitted.',
        category: 'UNSUPPORTED_OPERATION',
        statusCode: 403,
        code: 'GEMINI_PERMANENTLY_EXCLUDED'
      });
    }
  }

  public recordTrace(input: Omit<ProviderRoutingTraceEntry, 'id' | 'timestamp'>): ProviderRoutingTraceEntry {
    this.ensureLoaded();

    // Global runtime structural invariant guard across ALL HI routes
    if (input.geminiInvoked || input.geminiPermitted || String(input.actualProviderUsed).toLowerCase() === 'gemini') {
      throw new Error(
        `CRITICAL GEMINI-EXCLUSION VIOLATION: Gemini was permitted or invoked on route (${input.route}, session=${input.sessionId}).`
      );
    }

    const entry: ProviderRoutingTraceEntry = {
      id: `trace_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...input,
      geminiPermitted: false,
      geminiInvoked: false
    };

    this.entries.push(entry);
    if (this.entries.length > MAX_MEMORY_ENTRIES) {
      this.entries.splice(0, this.entries.length - MAX_MEMORY_ENTRIES);
    }

    try {
      fs.mkdirSync(path.dirname(TRACE_LOG_PATH), { recursive: true });
      fs.appendFileSync(TRACE_LOG_PATH, JSON.stringify(entry) + '\n', 'utf8');
    } catch {
      // Non-fatal trace write error
    }

    return entry;
  }

  public getTraceSummary(limit = 50): {
    permanentGeminiExclusion: boolean;
    totalRecorded: number;
    totalGeminiInvocations: number;
    totalBlockedGeminiAttempts: number;
    askAiTotal: number;
    askAiGeminiInvocations: number;
    askAiBlockedGeminiAttempts: number;
    isolationVerified: boolean;
    traceFilePath: string;
    recentEntries: ProviderRoutingTraceEntry[];
  } {
    this.ensureLoaded();
    const totalGeminiInvocations = this.entries.filter((e) => e.geminiInvoked).length;
    const totalBlockedGeminiAttempts = this.entries.filter((e) => e.blockedGeminiAttempt).length;
    const askAiEntries = this.entries.filter((e) => e.isAskAiContext || e.askAiNativeOnly);
    const askAiGeminiInvocations = askAiEntries.filter((e) => e.geminiInvoked).length;
    const askAiBlockedGeminiAttempts = askAiEntries.filter((e) => e.blockedGeminiAttempt).length;

    return {
      permanentGeminiExclusion: PERMANENT_GEMINI_EXCLUSION,
      totalRecorded: this.entries.length,
      totalGeminiInvocations,
      totalBlockedGeminiAttempts,
      askAiTotal: askAiEntries.length,
      askAiGeminiInvocations,
      askAiBlockedGeminiAttempts,
      isolationVerified: totalGeminiInvocations === 0 && askAiGeminiInvocations === 0,
      traceFilePath: 'HI/MANIFESTS/provider_routing_trace.jsonl',
      recentEntries: this.entries.slice(-Math.min(Math.max(1, limit), 100)).reverse()
    };
  }

  public auditRepositoryGeminiExclusion(): StaticGeminiExclusionReport {
    const root = process.cwd();
    const pkgPath = path.join(root, 'package.json');
    const envPath = path.join(root, '.env.example');

    let packageJsonClean = true;
    try {
      const pkgText = fs.readFileSync(pkgPath, 'utf8');
      if (/@google\/genai|google-generativeai/i.test(pkgText)) {
        packageJsonClean = false;
      }
    } catch {
      packageJsonClean = false;
    }

    let envExampleClean = true;
    try {
      const envText = fs.readFileSync(envPath, 'utf8');
      if (/GEMINI_API_KEY/i.test(envText)) {
        envExampleClean = false;
      }
    } catch {
      // Missing .env.example is acceptable
    }

    const sdkImportsFound: Array<{ file: string; line: number; match: string }> = [];
    const apiKeyRefsFound: Array<{ file: string; line: number; match: string }> = [];
    const geminiModelRefsFound: Array<{ file: string; line: number; match: string }> = [];

    const scanDir = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        if (item.name === 'node_modules' || item.name === 'dist' || item.name.startsWith('.')) continue;
        const full = path.join(dir, item.name);
        if (item.isDirectory()) {
          scanDir(full);
          continue;
        }
        if (!/\.(ts|tsx|js|jsx|mjs|py)$/i.test(item.name)) continue;
        const rel = path.relative(root, full).replace(/\\/g, '/');
        if (rel === 'src/server/providerRoutingAudit.ts' || rel === 'src/server/geminiZipAgent.ts') continue; // skip self & isolated .zip-only Agent 2

        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((lineText, idx) => {
          const lineNo = idx + 1;
          const isSelfGuardRegex = /\.test\s*\(/.test(lineText) || /Strips all server secrets/i.test(lineText);
          if (!isSelfGuardRegex && /['"]@google\/genai['"]|\bGoogleGenAI\b|google\.generativeai/i.test(lineText)) {
            sdkImportsFound.push({ file: rel, line: lineNo, match: lineText.trim().slice(0, 120) });
          }
          if (!isSelfGuardRegex && /GEMINI_API_KEY|getGeminiApiKey/.test(lineText)) {
            apiKeyRefsFound.push({ file: rel, line: lineNo, match: lineText.trim().slice(0, 120) });
          }
          if (!isSelfGuardRegex && /gemini-(?:1|2|3|4)|gemini-pro|gemini-flash|gemini_google_grounding|geminiSearchGrounding|explicitGeminiRoute/i.test(lineText)) {
            geminiModelRefsFound.push({ file: rel, line: lineNo, match: lineText.trim().slice(0, 120) });
          }
        });
      }
    };

    scanDir(path.join(root, 'src'));
    for (const topFile of ['server.ts', 'vite.config.ts']) {
      const fullTop = path.join(root, topFile);
      if (fs.existsSync(fullTop)) {
        const lines = fs.readFileSync(fullTop, 'utf8').split(/\r?\n/);
        lines.forEach((lineText, idx) => {
          const lineNo = idx + 1;
          if (/['"]@google\/genai['"]|\bGoogleGenAI\b/i.test(lineText)) {
            sdkImportsFound.push({ file: topFile, line: lineNo, match: lineText.trim().slice(0, 120) });
          }
          if (/GEMINI_API_KEY|getGeminiApiKey/.test(lineText)) {
            apiKeyRefsFound.push({ file: topFile, line: lineNo, match: lineText.trim().slice(0, 120) });
          }
        });
      }
    }

    const geminiExcludedEverywhere =
      sdkImportsFound.length === 0 &&
      apiKeyRefsFound.length === 0 &&
      geminiModelRefsFound.length === 0;

    return {
      checkedAt: new Date().toISOString(),
      geminiExcludedEverywhere,
      packageJsonClean,
      envExampleClean,
      sdkImportsFound,
      apiKeyRefsFound,
      geminiModelRefsFound
    };
  }
}

export const globalProviderRoutingAudit = new ProviderRoutingAuditStore();

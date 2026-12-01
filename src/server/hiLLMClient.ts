/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Native Transformer LLM Runtime Bridge (hiLLMClient.ts)
 * Communicates directly with HI's independent from-scratch Transformer inference
 * server (src/ml/hi_inference_server.py on 127.0.0.1:8765).
 * Zero Ollama, Llama, Qwen, Mistral, DeepSeek, Gemini, or OpenAI dependencies.
 */

import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { safeParseJsonResponse } from '../utils/safeFetchJson';

const HI_ML_URL = process.env.HI_ML_URL || 'http://127.0.0.1:8765';
const PYTHON_BIN = fs.existsSync('/opt/hi-ml/venv/bin/python3')
  ? '/opt/hi-ml/venv/bin/python3'
  : 'python3';
const SERVER_SCRIPT = path.resolve(process.cwd(), 'src/ml/hi_inference_server.py');
const REPORT_FILE = path.resolve(process.cwd(), 'models/hi-llm/training_report.json');
const PROGRESS_FILE = path.resolve(process.cwd(), 'models/hi-llm/training_progress.json');
const ACTIVE_CKPT_FILE = path.resolve(process.cwd(), 'models/hi-llm/active/hi_model.pt');
const STAGE1_CKPT_FILE = path.resolve(process.cwd(), 'models/hi-llm/stage1-micro/hi_model.pt');
const TOKENIZER_FILE = path.resolve(process.cwd(), 'models/hi-llm/hi_tokenizer.json');

let serverProc: ChildProcess | null = null;
let startupPromise: Promise<boolean> | null = null;

export interface HINativeHealthStatus {
  serverOnline: boolean;
  modelReady: boolean;
  activeCheckpointReady: boolean;
  stage1CheckpointReady: boolean;
  tokenizerReady: boolean;
  vocabMatch?: boolean | null;
  weightsFinite?: boolean | null;
  lastError?: string | null;
  architecture: Record<string, any> | null;
  trainingProgress: Record<string, any> | null;
  trainingReport: Record<string, any> | null;
  memoryUsageMB: number;
}

export interface HINativeGenerateParams {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
  topK?: number;
  topP?: number;
  repetitionPenalty?: number;
  frequencyPenalty?: number;
  noRepeatNgramSize?: number;
  checkpoint?: string;
  signal?: AbortSignal;
}

export interface HINativeGenerateResult {
  text: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  tokensPerSec: number;
  memoryUsageMB: number;
}

function readJsonSafe(filePath: string): Record<string, any> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

async function probeServerHealth(timeoutMs = 1200): Promise<Record<string, any> | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${HI_ML_URL}/health`, { signal: ctrl.signal });
    const parsed = await safeParseJsonResponse<Record<string, any>>(res);
    return parsed.ok ? parsed.data || null : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function ensureHIInferenceServer(): Promise<boolean> {
  const live = await probeServerHealth(900);
  if (live) return true;

  if (startupPromise) {
    return startupPromise;
  }

  startupPromise = (async () => {
    try {
      if (!fs.existsSync(SERVER_SCRIPT)) return false;

      if (!serverProc || serverProc.killed || serverProc.exitCode !== null) {
        serverProc = spawn(PYTHON_BIN, [SERVER_SCRIPT], {
          cwd: process.cwd(),
          env: {
            ...process.env,
            HI_ML_PORT: new URL(HI_ML_URL).port || '8765',
            PYTHONUNBUFFERED: '1'
          },
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: false
        });
        serverProc.stdout?.on('data', (d) => {
          const line = String(d).trim();
          if (line) console.log(`[HI-LLM] ${line}`);
        });
        serverProc.stderr?.on('data', (d) => {
          const line = String(d).trim();
          if (line && !line.includes('INFO:')) console.error(`[HI-LLM] ${line}`);
        });
        serverProc.on('exit', () => {
          serverProc = null;
        });
      }

      for (let i = 0; i < 24; i++) {
        await new Promise((r) => setTimeout(r, 350));
        const h = await probeServerHealth(1000);
        if (h) return true;
      }
      return false;
    } finally {
      startupPromise = null;
    }
  })();

  return startupPromise;
}

export async function getHINativeHealth(): Promise<HINativeHealthStatus> {
  const activeReady = fs.existsSync(ACTIVE_CKPT_FILE);
  const stage1Ready = fs.existsSync(STAGE1_CKPT_FILE);
  const tokenizerReady = fs.existsSync(TOKENIZER_FILE);
  const report = readJsonSafe(REPORT_FILE);
  const progress = readJsonSafe(PROGRESS_FILE);

  const serverReady = activeReady ? await ensureHIInferenceServer() : false;
  const remoteHealth = serverReady ? await probeServerHealth(1500) : null;

  const fallbackArch =
    report?.stages && Array.isArray(report.stages) && report.stages.length > 0
      ? report.stages[report.stages.length - 1]?.architecture || null
      : null;

  return {
    serverOnline: Boolean(remoteHealth),
    modelReady: Boolean(remoteHealth?.modelReady ?? (activeReady && tokenizerReady)),
    activeCheckpointReady: activeReady,
    stage1CheckpointReady: stage1Ready,
    tokenizerReady,
    vocabMatch: remoteHealth?.vocabMatch ?? null,
    weightsFinite: remoteHealth?.weightsFinite ?? null,
    lastError: remoteHealth?.lastError ?? null,
    architecture: (remoteHealth?.architecture as Record<string, any>) || fallbackArch,
    trainingProgress: (remoteHealth?.trainingProgress as Record<string, any>) || progress,
    trainingReport: (remoteHealth?.trainingReport as Record<string, any>) || report,
    memoryUsageMB: Number(remoteHealth?.memoryUsageMB || progress?.rssMB || 0)
  };
}

export async function reloadHINativeCheckpoint(checkpoint?: string): Promise<Record<string, any>> {
  const ok = await ensureHIInferenceServer();
  if (!ok) {
    throw new Error('HI Native Inference Engine is not running.');
  }
  const res = await fetch(`${HI_ML_URL}/reload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ checkpoint })
  });
  const parsed = await safeParseJsonResponse<Record<string, any>>(res);
  if (!parsed.ok || !parsed.data) {
    throw new Error(parsed.error || `Checkpoint reload failed (${res.status})`);
  }
  return parsed.data;
}

export async function generateWithHINativeLLM(params: HINativeGenerateParams): Promise<HINativeGenerateResult> {
  const ok = await ensureHIInferenceServer();
  if (!ok) {
    throw new Error('HI Native Transformer Inference Engine could not be started.');
  }

  const res = await fetch(`${HI_ML_URL}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      max_tokens: params.maxTokens ?? 112,
      temperature: params.temperature ?? 0.42,
      top_k: params.topK ?? 24,
      top_p: params.topP ?? 0.88,
      repetition_penalty: params.repetitionPenalty ?? 1.28,
      frequency_penalty: params.frequencyPenalty ?? 0.45,
      no_repeat_ngram_size: params.noRepeatNgramSize ?? 3,
      checkpoint: params.checkpoint
    })
  });

  const parsed = await safeParseJsonResponse<HINativeGenerateResult>(res);
  if (!parsed.ok || !parsed.data) {
    throw new Error(parsed.error || `HI Native generation failed (${res.status})`);
  }

  return parsed.data;
}

export async function streamWithHINativeLLM(
  params: HINativeGenerateParams,
  onDelta: (chunk: string) => void
): Promise<HINativeGenerateResult> {
  const ok = await ensureHIInferenceServer();
  if (!ok) {
    throw new Error('HI Native Transformer Inference Engine could not be started.');
  }

  const res = await fetch(`${HI_ML_URL}/generate/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      max_tokens: params.maxTokens ?? 112,
      temperature: params.temperature ?? 0.42,
      top_k: params.topK ?? 24,
      top_p: params.topP ?? 0.88,
      repetition_penalty: params.repetitionPenalty ?? 1.28,
      frequency_penalty: params.frequencyPenalty ?? 0.45,
      no_repeat_ngram_size: params.noRepeatNgramSize ?? 3,
      checkpoint: params.checkpoint
    })
  });

  if (!res.ok) {
    const parsedErr = await safeParseJsonResponse(res);
    throw new Error(parsedErr.error || `HI Native streaming failed (${res.status})`);
  }
  if (!res.body) {
    throw new Error('HI Native inference server returned an empty stream.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalMeta: HINativeGenerateResult = {
    text: '',
    model: 'HI-Core-6M',
    promptTokens: 0,
    completionTokens: 0,
    tokensPerSec: 0,
    memoryUsageMB: 0
  };

  const handleLine = (rawLine: string) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    let parsed: any;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    if (parsed.type === 'error') {
      throw new Error(parsed.error || 'HI Native LLM generation error');
    }
    if (parsed.type === 'delta' && typeof parsed.text === 'string' && parsed.text.length > 0) {
      finalMeta.text += parsed.text;
      onDelta(parsed.text);
    } else if (parsed.type === 'done') {
      finalMeta = {
        text: typeof parsed.text === 'string' ? parsed.text : finalMeta.text.trim(),
        model: String(parsed.model || finalMeta.model),
        promptTokens: Number(parsed.promptTokens || 0),
        completionTokens: Number(parsed.completionTokens || 0),
        tokensPerSec: Number(parsed.tokensPerSec || 0),
        memoryUsageMB: Number(parsed.memoryUsageMB || 0)
      };
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        handleLine(line);
        nl = buffer.indexOf('\n');
      }
    }
    if (done) {
      buffer += decoder.decode();
      if (buffer.trim()) handleLine(buffer);
      break;
    }
  }

  return finalMeta;
}

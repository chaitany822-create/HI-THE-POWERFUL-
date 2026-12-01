/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Isomorphic Safe JSON Fetch & Response Inspector
 * Prevents "Unexpected token '<', '<!doctype '... is not valid JSON" by always
 * inspecting HTTP status, Content-Type, and raw response text prior to JSON.parse.
 */

export interface SafeFetchResult<T = any> {
  ok: boolean;
  status: number;
  contentType: string;
  data?: T;
  error?: string;
  isHtmlError?: boolean;
  isTimeout?: boolean;
  rawSnippet?: string;
  attempts?: number;
  retryAfterSec?: number;
}

export interface SafeFetchOptions {
  retries?: number;
  retryDelayMs?: number;
  providerName?: string;
  skipRetryOn429?: boolean;
  suppressFailureLog?: boolean;
  silentStatuses?: number[];
}

function parseRetryAfterHeader(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs >= 0 ? secs : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
    return diffSec > 0 ? diffSec : undefined;
  }
  return undefined;
}

function sanitizeUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const sensitiveParam of ['key', 'api_key', 'apikey', 'token', 'access_token', 'secret']) {
      if (parsed.searchParams.has(sensitiveParam)) {
        parsed.searchParams.set(sensitiveParam, '***');
      }
    }
    return parsed.toString().slice(0, 180);
  } catch {
    return rawUrl.replace(/([?&](?:key|api_key|apikey|token|secret)=)[^&]+/gi, '$1***').slice(0, 180);
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || (status >= 500 && status <= 599);
}

export async function safeParseJsonResponse<T = any>(res: Response): Promise<SafeFetchResult<T>> {
  const status = res.status;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const retryAfterSec = parseRetryAfterHeader(res.headers.get('retry-after'));

  let rawText = '';
  try {
    rawText = await res.text();
  } catch (err: any) {
    return {
      ok: false,
      status,
      contentType,
      retryAfterSec,
      error: err?.message || `Failed to read response body (HTTP ${status})`
    };
  }

  const trimmed = rawText.trim();
  const looksLikeHtml =
    contentType.includes('text/html') ||
    /^<!doctype\s+html/i.test(trimmed) ||
    /^<html[\s>]/i.test(trimmed);

  if (looksLikeHtml) {
    const titleMatch = trimmed.match(/<title>([^<]{1,120})<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].trim() : 'HTML Document';
    return {
      ok: false,
      status,
      contentType,
      retryAfterSec,
      isHtmlError: true,
      rawSnippet: trimmed.slice(0, 180),
      error: `Endpoint returned HTML ("${pageTitle}") instead of JSON (HTTP ${status}). Verify backend API routing or upstream service availability.`
    };
  }

  const isJsonContentType =
    contentType.includes('application/json') ||
    contentType.includes('+json') ||
    contentType.includes('application/x-javascript') ||
    contentType.includes('text/javascript') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');

  if (!isJsonContentType) {
    return {
      ok: false,
      status,
      contentType,
      retryAfterSec,
      rawSnippet: trimmed.slice(0, 180),
      error: trimmed
        ? `Unexpected non-JSON response (${contentType || 'unknown'}, HTTP ${status}): ${trimmed.slice(0, 140)}`
        : `Empty non-JSON response (HTTP ${status})`
    };
  }

  let parsed: any;
  try {
    parsed = trimmed ? JSON.parse(trimmed) : {};
  } catch (err: any) {
    return {
      ok: false,
      status,
      contentType,
      retryAfterSec,
      rawSnippet: trimmed.slice(0, 180),
      error: `Malformed JSON from server (HTTP ${status}): ${err?.message || 'parse failed'}`
    };
  }

  if (!res.ok) {
    const serverMsg =
      (parsed && (parsed.error?.message || parsed.error || parsed.detail || parsed.message)) ||
      `Request failed with HTTP ${status}`;
    return {
      ok: false,
      status,
      contentType,
      retryAfterSec,
      data: parsed as T,
      error: typeof serverMsg === 'string' ? serverMsg : JSON.stringify(serverMsg)
    };
  }

  return {
    ok: true,
    status,
    contentType,
    retryAfterSec,
    data: parsed as T
  };
}

export async function safeFetchJson<T = any>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12000,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult<T>> {
  const maxRetries = Math.max(0, Math.min(3, options.retries ?? 2));
  const baseDelayMs = Math.max(100, options.retryDelayMs ?? 300);
  const label = options.providerName || 'HTTP';
  const safeLogUrl = sanitizeUrlForLog(url);

  let lastResult: SafeFetchResult<T> = {
    ok: false,
    status: 0,
    contentType: '',
    error: 'Request did not execute'
  };

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const controller = new AbortController();
    const externalSignal = init.signal;
    let timedOut = false;

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        return { ok: false, status: 0, contentType: '', error: 'Request cancelled', attempts: attempt - 1 };
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      lastResult = await safeParseJsonResponse<T>(res);
      lastResult.attempts = attempt;
    } catch (err: any) {
      if (timedOut) {
        lastResult = {
          ok: false,
          status: 408,
          contentType: '',
          isTimeout: true,
          attempts: attempt,
          error: `Request to ${safeLogUrl} timed out after ${Math.round(timeoutMs / 1000)}s`
        };
      } else if (externalSignal?.aborted) {
        return { ok: false, status: 0, contentType: '', error: 'Request cancelled', attempts: attempt };
      } else {
        lastResult = {
          ok: false,
          status: 0,
          contentType: '',
          attempts: attempt,
          error: err?.message || `Network failure connecting to ${safeLogUrl}`
        };
      }
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    if (lastResult.ok) {
      return lastResult;
    }

    const canRetry =
      attempt <= maxRetries &&
      isRetryableStatus(lastResult.status) &&
      !(options.skipRetryOn429 && lastResult.status === 429);

    const shouldSilenceLog =
      Boolean(options.suppressFailureLog) ||
      Boolean(options.silentStatuses?.includes(lastResult.status));

    if (!shouldSilenceLog) {
      console.warn(
        `[Retrieval:${label}] Attempt ${attempt}/${maxRetries + 1} failed (${lastResult.status || 'NET'}) for ${safeLogUrl}: ${lastResult.error}`
      );
    }

    if (!canRetry) {
      return lastResult;
    }

    const jitter = Math.floor(Math.random() * 120);
    let delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
    if (lastResult.status === 429 && lastResult.retryAfterSec && lastResult.retryAfterSec <= 5) {
      delay = Math.max(delay, lastResult.retryAfterSec * 1000);
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  return lastResult;
}

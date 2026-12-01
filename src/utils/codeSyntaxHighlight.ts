/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Code — Syntax Highlighting, Un-minifying & Multiline Code Formatter
 */

export function highlightCodeSnippet(code: string, language: string): string {
  const safe = (code || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const lang = (language || '').toLowerCase();

  let formatted = safe
    .replace(/(#|\/\/).*$/gm, '<span class="text-slate-500 italic">$&</span>')
    .replace(/(&quot;|'|`)(?:(?!\1)[^\\]|\\.)*\1/g, '<span class="text-emerald-600 dark:text-emerald-400">$&</span>')
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="text-amber-600 dark:text-amber-400">$1</span>');

  const keywords =
    lang === 'python'
      ? /\b(def|class|import|from|return|if|elif|else|for|while|in|not|and|or|try|except|with|as|lambda|True|False|None|pass|break|continue|raise)\b/g
      : /\b(const|let|var|function|return|if|else|for|while|in|of|import|export|default|class|interface|type|async|await|try|catch|true|false|null|undefined|switch|case|break)\b/g;

  formatted = formatted.replace(keywords, '<span class="text-purple-600 dark:text-purple-400 font-semibold">$1</span>');
  return formatted;
}

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'meta', 'param', 'source', 'track', 'wbr'
]);

const INLINE_HTML_TAGS = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn',
  'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'i', 'ins', 'kbd', 'label',
  'mark', 'option', 'p', 'q', 's', 'samp', 'small', 'span', 'strong',
  'sub', 'sup', 'time', 'title', 'u', 'var', 'button', 'th', 'td', 'li', 'dt', 'dd'
]);

function unescapeIfCollapsedLiteralEscapes(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const realNewlines = (trimmed.match(/\n/g) || []).length;
  const escapedNewlines = (trimmed.match(/\\n/g) || []).length;
  if (realNewlines <= 1 && escapedNewlines >= 2) {
    return trimmed
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '    ');
  }
  return raw;
}

export function formatHtmlCode(raw: string, indentSize = 4): string {
  const unit = ' '.repeat(Math.max(2, Math.min(8, indentSize)));
  const source = unescapeIfCollapsedLiteralEscapes(raw).replace(/\r\n/g, '\n').trim();
  if (!source) return '';

  // Tokenize tags vs text nodes, keeping <script> and <style> blocks intact for sub-formatting
  const tokens: Array<{ type: 'tag' | 'text' | 'rawblock'; value: string }> = [];
  const blockRx = /(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2>)|(<[^>]+>)/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRx.exec(source)) !== null) {
    if (match.index > lastIdx) {
      const txt = source.slice(lastIdx, match.index);
      if (txt.trim()) tokens.push({ type: 'text', value: txt.replace(/\s+/g, ' ').trim() });
    }
    if (match[1]) {
      const openTag = match[1].trim();
      const tagKind = match[2].toLowerCase();
      const inner = match[3] || '';
      const closeTag = match[4].trim();
      tokens.push({ type: 'rawblock', value: `${openTag}:::${tagKind}:::${inner}:::${closeTag}` });
    } else if (match[5]) {
      tokens.push({ type: 'tag', value: match[5].trim() });
    }
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < source.length) {
    const tail = source.slice(lastIdx);
    if (tail.trim()) tokens.push({ type: 'text', value: tail.replace(/\s+/g, ' ').trim() });
  }

  const out: string[] = [];
  let depth = 0;
  let i = 0;

  while (i < tokens.length) {
    const tok = tokens[i];

    if (tok.type === 'rawblock') {
      const [openTag, tagKind, inner, closeTag] = tok.value.split(':::');
      const pad = unit.repeat(depth);
      const formattedInner =
        tagKind === 'style'
          ? formatCssCode(inner, indentSize)
          : formatBraceCode(inner, 'javascript', indentSize);
      const innerTrimmed = formattedInner.trim();
      if (!innerTrimmed) {
        out.push(`${pad}${openTag}${closeTag}`);
      } else {
        out.push(`${pad}${openTag}`);
        for (const l of innerTrimmed.split('\n')) {
          out.push(l ? `${pad}${unit}${l}` : '');
        }
        out.push(`${pad}${closeTag}`);
      }
      i++;
      continue;
    }

    if (tok.type === 'text') {
      out.push(`${unit.repeat(depth)}${tok.value}`);
      i++;
      continue;
    }

    const tag = tok.value;
    if (/^<!/i.test(tag) || /^<\?/.test(tag)) {
      out.push(`${unit.repeat(depth)}${tag}`);
      i++;
      continue;
    }

    const closeMatch = /^<\/([a-zA-Z0-9:-]+)\s*>$/.exec(tag);
    if (closeMatch) {
      const name = closeMatch[1].toLowerCase();
      depth = Math.max(0, depth - 1);
      // <html> / <head> / <body> children are clearer at base/standard indentation
      out.push(`${unit.repeat(depth)}${tag}`);
      void name;
      i++;
      continue;
    }

    const openMatch = /^<([a-zA-Z0-9:-]+)/.exec(tag);
    const tagName = openMatch ? openMatch[1].toLowerCase() : '';
    const isSelfClosing = /\/>$/.test(tag) || VOID_HTML_TAGS.has(tagName);

    // Keep simple inline tag + text + closing tag on a clean single line (e.g., <h1>Hello World</h1>)
    const next1 = tokens[i + 1];
    const next2 = tokens[i + 2];
    if (
      !isSelfClosing &&
      INLINE_HTML_TAGS.has(tagName) &&
      next1?.type === 'text' &&
      next2?.type === 'tag' &&
      next2.value.toLowerCase() === `</${tagName}>` &&
      next1.value.length < 110
    ) {
      out.push(`${unit.repeat(depth)}${tag}${next1.value}${next2.value}`);
      i += 3;
      continue;
    }

    // Empty element <div id="x"></div>
    if (
      !isSelfClosing &&
      next1?.type === 'tag' &&
      next1.value.toLowerCase() === `</${tagName}>`
    ) {
      out.push(`${unit.repeat(depth)}${tag}${next1.value}`);
      i += 2;
      continue;
    }

    out.push(`${unit.repeat(depth)}${tag}`);
    if (!isSelfClosing) {
      // Keep top-level <html> un-indented relative to <!DOCTYPE> if standard, or indent children cleanly
      depth += 1;
    }
    i++;
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function formatCssCode(raw: string, indentSize = 2): string {
  const unit = ' '.repeat(Math.max(2, Math.min(8, indentSize)));
  const normalized = unescapeIfCollapsedLiteralEscapes(raw).replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  // Expand single-line / compact rules safely outside strings
  let expanded = '';
  let inQuote: string | null = null;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const prev = i > 0 ? normalized[i - 1] : '';
    if (inQuote) {
      expanded += ch;
      if (ch === inQuote && prev !== '\\') inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      expanded += ch;
      continue;
    }
    if (ch === '{') {
      expanded += ' {\n';
    } else if (ch === '}') {
      expanded += '\n}\n';
    } else if (ch === ';') {
      expanded += ';\n';
    } else {
      expanded += ch;
    }
  }

  const lines = expanded.split('\n');
  let depth = 0;
  const result: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('}')) depth = Math.max(0, depth - 1);
    result.push(`${unit.repeat(depth)}${t}`);
    if (t.endsWith('{')) depth += 1;
  }
  return result.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function formatBraceCode(raw: string, language: string, indentSize = 2): string {
  const unit = ' '.repeat(Math.max(2, Math.min(8, indentSize)));
  let normalized = unescapeIfCollapsedLiteralEscapes(raw).replace(/\r\n/g, '\n');

  if (language === 'json') {
    try {
      return JSON.stringify(JSON.parse(normalized), null, indentSize) + '\n';
    } catch {
      // Fall through to general brace formatter
    }
  }

  // If code looks collapsed onto 1-2 lines despite containing multiple braces/semicolons, split statements safely
  const nonEmptyLines = normalized.split('\n').filter((l) => l.trim().length > 0);
  const punctuationHits = (normalized.match(/[{};]/g) || []).length;
  if (nonEmptyLines.length <= 2 && punctuationHits >= 3) {
    let rebuilt = '';
    let inQuote: string | null = null;
    let inParen = 0;
    for (let i = 0; i < normalized.length; i++) {
      const ch = normalized[i];
      const prev = i > 0 ? normalized[i - 1] : '';
      if (inQuote) {
        rebuilt += ch;
        if (ch === inQuote && prev !== '\\') inQuote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        inQuote = ch;
        rebuilt += ch;
        continue;
      }
      if (ch === '(') inParen++;
      if (ch === ')' && inParen > 0) inParen--;

      if (ch === '{') {
        rebuilt += ' {\n';
      } else if (ch === '}') {
        rebuilt += '\n}\n';
      } else if (ch === ';' && inParen === 0) {
        rebuilt += ';\n';
      } else {
        rebuilt += ch;
      }
    }
    normalized = rebuilt;
  }

  const lines = normalized.split('\n');
  let indent = 0;
  const formattedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    if (/^[}\])]/.test(trimmed)) {
      indent = Math.max(0, indent - 1);
    }
    const padded = unit.repeat(indent) + trimmed;
    const stripped = trimmed.replace(/(["'`])(?:(?!\1)[^\\]|\\.)*\1/g, '').replace(/\/\/.*$/, '');
    const opens = (stripped.match(/[{[(]/g) || []).length;
    const closes = (stripped.match(/[}\])]/g) || []).length;
    const startsWithClose = /^[}\])]/.test(trimmed) ? 1 : 0;
    const netDelta = opens - (closes - startsWithClose);
    if (netDelta > 0) indent += netDelta;
    else if (netDelta < 0 && !startsWithClose) indent = Math.max(0, indent + netDelta);
    return padded;
  });

  return formattedLines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function formatCodeSnippet(code: string, language: string, tabSize = 4): string {
  const normalized = unescapeIfCollapsedLiteralEscapes(code || '').replace(/\r\n/g, '\n');
  const lang = (language || '').toLowerCase().trim();

  if (lang === 'html' || lang === 'htm' || lang === 'xml' || /^\s*<!doctype\s+html/i.test(normalized)) {
    return formatHtmlCode(normalized, tabSize);
  }

  if (lang === 'css' || lang === 'scss') {
    return formatCssCode(normalized, Math.min(tabSize, 4));
  }

  if (lang === 'python' || lang === 'py' || lang === 'sql' || lang === 'markdown' || lang === 'bash' || lang === 'sh') {
    return (
      normalized
        .split('\n')
        .map((line) => line.replace(/\t/g, ' '.repeat(tabSize)).replace(/[ \t]+$/, ''))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trimEnd() + '\n'
    );
  }

  return formatBraceCode(normalized, lang, Math.min(tabSize, 4));
}

export function detectLanguageFromPath(filePath: string): string {
  const lower = (filePath || '').toLowerCase().trim();
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'bash';
  if (lower.endsWith('.c')) return 'c';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc')) return 'cpp';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.md')) return 'markdown';
  return 'text';
}

export function extensionForLanguage(language: string): string {
  const lang = (language || '').toLowerCase().trim();
  if (lang === 'python' || lang === 'py') return 'py';
  if (lang === 'typescript' || lang === 'ts') return 'ts';
  if (lang === 'javascript' || lang === 'js') return 'js';
  if (lang === 'html') return 'html';
  if (lang === 'css') return 'css';
  if (lang === 'sql') return 'sql';
  if (lang === 'json') return 'json';
  if (lang === 'bash' || lang === 'sh') return 'sh';
  if (lang === 'java') return 'java';
  if (lang === 'cpp' || lang === 'c++') return 'cpp';
  if (lang === 'c') return 'c';
  return 'txt';
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 HYDROGEN — Clean Streaming-Safe Markdown, Code & Math Renderer
 */

import React, { useState } from 'react';
import { Check, Copy, FilePlus2 } from 'lucide-react';
import { formatCodeSnippet } from '../utils/codeSyntaxHighlight';

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
  tone?: 'dark' | 'adaptive';
  onWriteCode?: (code: string, language: string, suggestedFilename?: string) => void;
}

const CodeBlock: React.FC<{
  language: string;
  code: string;
  suggestedFilename?: string;
  onWriteCode?: (code: string, language: string, suggestedFilename?: string) => void;
}> = ({ language, code, suggestedFilename, onWriteCode }) => {
  const [copied, setCopied] = useState(false);

  const nonEmpty = (code || '').split('\n').filter((l) => l.trim().length > 0).length;
  const shouldBeautify =
    nonEmpty <= 2 &&
    ((code || '').length > 85 ||
      ((code || '').match(/<[^>]+>/g) || []).length >= 3 ||
      ((code || '').match(/[{};]/g) || []).length >= 3);
  const displayCode = shouldBeautify ? formatCodeSnippet(code, language || 'text').trimEnd() : code;

  const handleCopy = async () => {
    let success = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(displayCode);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success) {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        success = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="my-3 rounded-xl border border-slate-800 bg-[#05070c] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-800/80 bg-slate-900/60 text-[11px] font-mono text-slate-400">
        <div className="flex items-center gap-2 min-w-0">
          <span className="uppercase tracking-wider text-slate-300">{language || 'code'}</span>
          {suggestedFilename && (
            <span className="text-cyan-400 truncate max-w-[200px]">· {suggestedFilename}</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onWriteCode && (
            <button
              type="button"
              onClick={() => onWriteCode(displayCode, language || 'text', suggestedFilename)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 hover:text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="Apply this snippet to the Code Editor"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Write to Editor</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Copy code"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono text-slate-200">
        <code>{displayCode}</code>
      </pre>
    </div>
  );
};

function renderInlineSegments(text: string, isAdaptive: boolean): React.ReactNode[] {
  const tokenRegex =
    /(`[^`\n]+`|\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `inl_${keyCounter++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className={
            isAdaptive
              ? 'px-1.5 py-0.5 mx-0.5 rounded bg-slate-200 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700/60 font-mono text-[13px] text-cyan-800 dark:text-cyan-200'
              : 'px-1.5 py-0.5 mx-0.5 rounded bg-slate-800/90 border border-slate-700/60 font-mono text-[13px] text-cyan-200'
          }
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('$$') && token.endsWith('$$')) {
      nodes.push(
        <span
          key={key}
          className={
            isAdaptive
              ? 'inline-block px-2 py-0.5 mx-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[13px] text-cyan-700 dark:text-cyan-200'
              : 'inline-block px-2 py-0.5 mx-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[13px] text-cyan-200'
          }
        >
          {token.slice(2, -2).trim()}
        </span>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(
        <span
          key={key}
          className={
            isAdaptive
              ? 'px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-900/70 font-mono text-[13px] text-cyan-700 dark:text-cyan-200'
              : 'px-1 py-0.2 rounded bg-slate-900/70 font-mono text-[13px] text-cyan-200'
          }
        >
          {token.slice(1, -1)}
        </span>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className={isAdaptive ? 'font-semibold text-slate-950 dark:text-white' : 'font-semibold text-white'}>
          {renderInlineSegments(token.slice(2, -2), isAdaptive)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="text-slate-400 line-through">
          {renderInlineSegments(token.slice(2, -2), isAdaptive)}
        </del>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className={isAdaptive ? 'italic text-slate-700 dark:text-slate-200' : 'italic text-slate-200'}>
          {renderInlineSegments(token.slice(1, -1), isAdaptive)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-600 dark:text-cyan-400 hover:underline underline-offset-2"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function extractFilenameHint(prevLine: string, firstCodeLine: string): string | undefined {
  const inlineMatch = prevLine.match(/`([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]{1,8})`/);
  if (inlineMatch?.[1]) return inlineMatch[1];
  const bareMatch = prevLine.match(/(?:file|path|create|update)\s*[:\-]?\s*([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]{1,8})/i);
  if (bareMatch?.[1]) return bareMatch[1];
  const commentMatch = firstCodeLine.match(/^(?:#|\/\/|--)\s*(?:file:\s*)?([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]{1,8})/i);
  if (commentMatch?.[1]) return commentMatch[1];
  return undefined;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  isStreaming,
  tone = 'dark',
  onWriteCode
}) => {
  const isAdaptive = tone === 'adaptive';
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 1. Fenced Code Block
    if (line.trimStart().startsWith('```')) {
      const prevNonEmpty = lines
        .slice(Math.max(0, i - 3), i)
        .reverse()
        .find((l) => l.trim().length > 0) || '';
      const rawLangSpec = line.trimStart().slice(3).trim();
      const [language, inlineFilename] = rawLangSpec.split(/[:\s]+/, 2);
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trimStart().startsWith('```')) {
        i++;
      }
      const suggestedFilename =
        (inlineFilename && inlineFilename.includes('.') ? inlineFilename : undefined) ||
        extractFilenameHint(prevNonEmpty, codeLines[0] || '');

      blocks.push(
        <CodeBlock
          key={`blk_${blockKey++}`}
          language={language}
          code={codeLines.join('\n')}
          suggestedFilename={suggestedFilename}
          onWriteCode={onWriteCode}
        />
      );
      continue;
    }

    // 2. Display Math Block $$ ... $$
    if (line.trimStart().startsWith('$$')) {
      const trimmed = line.trim();
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        blocks.push(
          <div
            key={`blk_${blockKey++}`}
            className="my-3 px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-800 font-mono text-sm text-cyan-200 overflow-x-auto text-center"
          >
            {trimmed.slice(2, -2).trim()}
          </div>
        );
        i++;
        continue;
      }

      const mathLines: string[] = [];
      const firstAfter = trimmed.slice(2).trim();
      if (firstAfter) mathLines.push(firstAfter);
      i++;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        const lastBefore = lines[i].trim().slice(0, -2).trim();
        if (lastBefore) mathLines.push(lastBefore);
        i++;
      }
      blocks.push(
        <div
          key={`blk_${blockKey++}`}
          className="my-3 px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-800 font-mono text-sm text-cyan-200 overflow-x-auto text-center"
        >
          {mathLines.join('\n')}
        </div>
      );
      continue;
    }

    // 3. Blank Line
    if (!line.trim()) {
      i++;
      continue;
    }

    // 4. Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const classes = isAdaptive
        ? level === 1
          ? 'text-lg font-bold text-slate-950 dark:text-white mt-3.5 mb-1.5'
          : level === 2
          ? 'text-base font-bold text-slate-950 dark:text-white mt-3.5 mb-1.5'
          : level === 3
          ? 'text-sm font-semibold text-slate-900 dark:text-slate-100 mt-2.5 mb-1'
          : 'text-xs font-semibold text-cyan-700 dark:text-cyan-300 mt-2 mb-1'
        : level === 1
        ? 'text-xl font-bold text-white mt-4 mb-2'
        : level === 2
        ? 'text-lg font-bold text-white mt-4 mb-2'
        : level === 3
        ? 'text-base font-semibold text-slate-100 mt-3 mb-1.5'
        : 'text-sm font-semibold text-cyan-300 mt-2.5 mb-1';
      blocks.push(
        <div key={`blk_${blockKey++}`} className={classes}>
          {renderInlineSegments(text, isAdaptive)}
        </div>
      );
      i++;
      continue;
    }

    // 5. Horizontal Rule
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      blocks.push(
        <hr
          key={`blk_${blockKey++}`}
          className={isAdaptive ? 'my-3 border-slate-200 dark:border-slate-800' : 'my-4 border-slate-800'}
        />
      );
      i++;
      continue;
    }

    // 6. Blockquote
    if (line.trimStart().startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('> ')) {
        quoteLines.push(lines[i].trimStart().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`blk_${blockKey++}`}
          className={
            isAdaptive
              ? 'my-2.5 pl-3.5 py-1 border-l-2 border-cyan-500/50 text-slate-600 dark:text-slate-300 italic'
              : 'my-2.5 pl-3.5 py-1 border-l-2 border-cyan-500/50 text-slate-300 italic'
          }
        >
          {renderInlineSegments(quoteLines.join(' '), isAdaptive)}
        </blockquote>
      );
      continue;
    }

    // 7. Markdown Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      blocks.push(
        <div key={`blk_${blockKey++}`} className="my-3 overflow-x-auto rounded-xl border border-slate-300 dark:border-slate-800">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-200 dark:bg-slate-900/90 border-b border-slate-300 dark:border-slate-800">
                {headers.map((h, idx) => (
                  <th key={idx} className="px-3.5 py-2 font-semibold text-slate-900 dark:text-slate-200">
                    {renderInlineSegments(h, isAdaptive)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="bg-white dark:bg-slate-950/40">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2 text-slate-700 dark:text-slate-300">
                      {renderInlineSegments(cell, isAdaptive)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // 8. Unordered List
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`blk_${blockKey++}`} className="my-2 space-y-1.5 pl-4 list-disc marker:text-cyan-500">
          {items.map((item, idx) => (
            <li key={idx} className={isAdaptive ? 'leading-relaxed text-slate-800 dark:text-slate-200 pl-1' : 'leading-relaxed text-slate-200 pl-1'}>
              {renderInlineSegments(item, isAdaptive)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // 9. Ordered List
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`blk_${blockKey++}`} className="my-2 space-y-1.5 pl-5 list-decimal marker:text-cyan-500 marker:font-mono marker:text-xs">
          {items.map((item, idx) => (
            <li key={idx} className={isAdaptive ? 'leading-relaxed text-slate-800 dark:text-slate-200 pl-1' : 'leading-relaxed text-slate-200 pl-1'}>
              {renderInlineSegments(item, isAdaptive)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // 10. Standard Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trimStart().startsWith('```') &&
      !lines[i].trimStart().startsWith('$$') &&
      !lines[i].trimStart().startsWith('> ') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    blocks.push(
      <p
        key={`blk_${blockKey++}`}
        className={isAdaptive ? 'my-2 leading-[1.7] text-slate-800 dark:text-slate-100' : 'my-2 leading-[1.7] text-slate-100'}
      >
        {renderInlineSegments(paraLines.join('\n'), isAdaptive)}
      </p>
    );
  }

  return (
    <div
      className={
        isAdaptive
          ? 'text-[14px] sm:text-[15px] leading-[1.7] text-slate-800 dark:text-slate-100 break-words'
          : 'text-[15px] sm:text-[15.5px] leading-[1.7] text-slate-100 break-words'
      }
    >
      {blocks}
      {isStreaming && (
        <span
          aria-hidden="true"
          className="inline-block w-2 h-4 ml-1 align-middle bg-cyan-400 rounded-xs hydrogen-cursor"
        />
      )}
    </div>
  );
};

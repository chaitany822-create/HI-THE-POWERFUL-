/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Code — Full-Screen Professional AI Coding Workspace
 *
 * Architecture:
 *   - Full-viewport 100dvh edge-to-edge workspace (no outer wrapper cards)
 *   - Compact Top Nav: Back · HI Code · AI Assistant · Editor · Preview · Files · Settings · Run
 *   - CodeMirror 6 Editor: Line numbers, AST syntax highlighting, auto-indent, autocomplete,
 *     Find & Replace, Undo/Redo, multi-file tabs, Save, Download, Copy & Paste
 *   - Seamless Chat-to-Code Workflow: AI generates multiline formatted code -> "Write to Editor"
 *     -> auto-snapshot + open in tab -> Run -> Live Preview (Desktop/Mobile) -> "Debug Error with AI"
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode,
  FolderTree,
  History,
  Loader2,
  MessageSquare,
  Monitor,
  Moon,
  Pencil,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  SplitSquareHorizontal,
  Sun,
  Terminal,
  Trash2,
  Undo2,
  Wand2,
  Wrench,
  X,
  Image as ImageIcon
} from 'lucide-react';
import { AIEcosystemService } from '../services/aiEcosystemService';
import { visualEngineClient } from '../services/visualEngineClient';
import { MarkdownRenderer } from './MarkdownRenderer';
import { CodeMirrorEditor, CodeMirrorHandle } from './CodeMirrorEditor';
import {
  formatCodeSnippet,
  detectLanguageFromPath,
  extensionForLanguage
} from '../utils/codeSyntaxHighlight';

export interface CodeFile {
  path: string;
  language: string;
  content: string;
  userEdited?: boolean;
}

export interface CodeChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  model?: string;
  fileOperations?: Array<{
    action: 'upsert' | 'delete';
    path: string;
    language: string;
    content: string;
  }>;
}

export interface CodeVersionSnapshot {
  id: string;
  label: string;
  timestamp: number;
  activeFilePath: string;
  files: CodeFile[];
}

export interface CodingSession {
  id: string;
  title: string;
  updatedAt: number;
  files: CodeFile[];
  activeFilePath: string;
  messages: CodeChatMessage[];
  versions: CodeVersionSnapshot[];
  stdinInput?: string;
}

interface PreviewLogEntry {
  id: string;
  level: 'log' | 'warn' | 'error';
  text: string;
}

interface EditorSettings {
  fontSize: number;
  tabSize: 2 | 4;
  wordWrap: boolean;
  autoRefreshPreview: boolean;
}

const STORAGE_KEY = 'hi_code_sessions_v1';
const SETTINGS_STORAGE_KEY = 'hi_code_editor_settings_v1';

const STARTER_PROJECTS: Array<{ name: string; files: CodeFile[] }> = [
  {
    name: 'HTML/CSS/JS App',
    files: [
      {
        path: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html>\n<html lang="en">\n<head>\n    <meta charset="UTF-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1.0">\n    <title>HI Code Live App</title>\n    <link rel="stylesheet" href="styles.css">\n</head>\n<body>\n    <main class="card">\n        <h1>HI Code Studio</h1>\n        <p id="status">Interactive HTML, CSS &amp; JavaScript workspace ready.</p>\n        <button id="counterBtn">Clicked 0 times</button>\n    </main>\n    <script src="app.js"></script>\n</body>\n</html>\n`
      },
      {
        path: 'styles.css',
        language: 'css',
        content: `body {\n    font-family: system-ui, -apple-system, sans-serif;\n    background: #070b14;\n    color: #f8fafc;\n    min-height: 100vh;\n    display: grid;\n    place-items: center;\n    margin: 0;\n    padding: 1.5rem;\n}\n.card {\n    background: #0f172a;\n    border: 1px solid #1e293b;\n    border-radius: 1rem;\n    padding: 2rem;\n    max-width: 420px;\n    text-align: center;\n}\nh1 {\n    color: #38bdf8;\n    margin-top: 0;\n}\nbutton {\n    margin-top: 1rem;\n    padding: 0.65rem 1.2rem;\n    border-radius: 0.65rem;\n    border: none;\n    background: #06b6d4;\n    color: #020617;\n    font-weight: 700;\n    cursor: pointer;\n}\n`
      },
      {
        path: 'app.js',
        language: 'javascript',
        content: `let count = 0;\nconst btn = document.getElementById('counterBtn');\n\nbtn?.addEventListener('click', () => {\n    count += 1;\n    btn.textContent = \`Clicked \${count} time\${count === 1 ? '' : 's'}\`;\n    console.log('Counter updated:', count);\n});\n`
      }
    ]
  },
  {
    name: 'Python Binary Search',
    files: [
      {
        path: 'search.py',
        language: 'python',
        content: `def binary_search(arr, target):\n    low = 0\n    high = len(arr) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n\nif __name__ == '__main__':\n    data = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]\n    target = 23\n    idx = binary_search(data, target)\n    print(f"Target {target} found at index {idx}")\n`
      }
    ]
  },
  {
    name: 'TypeScript Fibonacci',
    files: [
      {
        path: 'fib.ts',
        language: 'typescript',
        content: `function fibonacciMemo(n: number, memo: Record<number, number> = {}): number {\n    if (n <= 1) return n;\n    if (memo[n] !== undefined) return memo[n];\n    memo[n] = fibonacciMemo(n - 1, memo) + fibonacciMemo(n - 2, memo);\n    return memo[n];\n}\n\nconst n = 35;\nconsole.log(\`Fibonacci(\${n}) = \${fibonacciMemo(n)}\`);\n`
      }
    ]
  },
  {
    name: 'SQL Analytics',
    files: [
      {
        path: 'query.sql',
        language: 'sql',
        content: `CREATE TABLE employees (id INT PRIMARY KEY, name TEXT, department TEXT, salary DECIMAL);\nINSERT INTO employees VALUES (1, 'Alice Chen', 'Engineering', 125000);\nINSERT INTO employees VALUES (2, 'Bob Smith', 'Research', 132000);\nINSERT INTO employees VALUES (3, 'Carol Danvers', 'Engineering', 140000);\n\nSELECT department, COUNT(*) AS headcount, AVG(salary) AS avg_salary\nFROM employees\nGROUP BY department\nORDER BY avg_salary DESC;\n`
      }
    ]
  }
];

function createDefaultSession(starterIndex = 0, title = 'HI Web Studio'): CodingSession {
  const starter = STARTER_PROJECTS[starterIndex] || STARTER_PROJECTS[0];
  return {
    id: `code_sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    updatedAt: Date.now(),
    files: starter.files.map((f) => ({ ...f })),
    activeFilePath: starter.files[0].path,
    messages: [],
    versions: [],
    stdinInput: ''
  };
}

function loadSessions(): CodingSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [createDefaultSession(0, 'HTML/CSS/JS Live App')];
}

function loadEditorSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        fontSize: typeof p.fontSize === 'number' ? Math.min(20, Math.max(11, p.fontSize)) : 13,
        tabSize: p.tabSize === 2 ? 2 : 4,
        wordWrap: Boolean(p.wordWrap),
        autoRefreshPreview: p.autoRefreshPreview !== false
      };
    }
  } catch {}
  return { fontSize: 13, tabSize: 4, wordWrap: false, autoRefreshPreview: true };
}

function formatRelTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

function buildBundledPreviewDoc(files: CodeFile[]): {
  hasHtml: boolean;
  entryHtmlPath?: string;
  srcDoc: string;
} {
  const htmlEntry =
    files.find((f) => f.path.toLowerCase() === 'index.html') ||
    files.find((f) => f.path.toLowerCase().endsWith('/index.html')) ||
    files.find((f) => /\.html?$/i.test(f.path));

  if (!htmlEntry) {
    return { hasHtml: false, srcDoc: '' };
  }

  let html = htmlEntry.content || '';
  const normalizeRef = (ref: string) => ref.replace(/^\.?\//, '').split('?')[0].toLowerCase();

  html = html.replace(/<link[^>]+href=["']([^"']+)["'][^>]*>/gi, (tag, href) => {
    if (/^https?:\/\//i.test(href)) return tag;
    const clean = normalizeRef(href);
    const matchCss = files.find(
      (f) => f.path.toLowerCase() === clean || f.path.toLowerCase().endsWith(`/${clean}`)
    );
    return matchCss ? `<style data-hi-file="${matchCss.path}">\n${matchCss.content}\n</style>` : tag;
  });

  html = html.replace(/<script[^>]+src=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, src) => {
    if (/^https?:\/\//i.test(src)) return tag;
    const clean = normalizeRef(src);
    const matchJs = files.find(
      (f) => f.path.toLowerCase() === clean || f.path.toLowerCase().endsWith(`/${clean}`)
    );
    return matchJs ? `<script data-hi-file="${matchJs.path}">\n${matchJs.content}\n</script>` : tag;
  });

  const unlinkedCss = files.filter(
    (f) => f.path.toLowerCase().endsWith('.css') && !html.includes(`data-hi-file="${f.path}"`)
  );
  const unlinkedJs = files.filter(
    (f) =>
      /\.(js|mjs)$/i.test(f.path) &&
      !html.includes(`data-hi-file="${f.path}"`) &&
      files.some((h) => h.path === htmlEntry.path)
  );

  const errorBridgeScript = `
<script>
(function(){
  function send(level, args) {
    try {
      var msg = Array.prototype.map.call(args, function(a){
        if (typeof a === 'object') { try { return JSON.stringify(a); } catch(e) { return String(a); } }
        return String(a);
      }).join(' ');
      parent.postMessage({ source: 'hi_code_preview', level: level, text: msg }, '*');
    } catch(e) {}
  }
  var origLog = console.log, origWarn = console.warn, origErr = console.error;
  console.log = function(){ send('log', arguments); origLog && origLog.apply(console, arguments); };
  console.warn = function(){ send('warn', arguments); origWarn && origWarn.apply(console, arguments); };
  console.error = function(){ send('error', arguments); origErr && origErr.apply(console, arguments); };
  window.addEventListener('error', function(e){
    send('error', [(e.message || 'Script error') + (e.lineno ? ' (line ' + e.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function(e){
    send('error', ['Unhandled Promise Rejection: ' + (e.reason && e.reason.message ? e.reason.message : String(e.reason))]);
  });
})();
</script>`;

  const injectedStyles = unlinkedCss.map((f) => `<style>${f.content}</style>`).join('\n');
  const injectedScripts = unlinkedJs.map((f) => `<script>${f.content}</script>`).join('\n');

  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${errorBridgeScript}\n${injectedStyles}\n</head>`);
  } else {
    html = `${errorBridgeScript}\n${injectedStyles}\n${html}`;
  }

  if (injectedScripts) {
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${injectedScripts}\n</body>`);
    } else {
      html = `${html}\n${injectedScripts}`;
    }
  }

  return { hasHtml: true, entryHtmlPath: htmlEntry.path, srcDoc: html };
}

interface HICodeViewProps {
  aiService?: AIEcosystemService;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigateHome: () => void;
}

export const HICodeView: React.FC<HICodeViewProps> = ({
  theme,
  onToggleTheme,
  onNavigateHome
}) => {
  const [sessions, setSessions] = useState<CodingSession[]>(loadSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => loadSessions()[0].id);
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(loadEditorSettings);

  // Clean workspace navigation state
  const [mainMode, setMainMode] = useState<'editor' | 'preview' | 'split'>('editor');
  const [showFilesDrawer, setShowFilesDrawer] = useState<boolean>(false);
  const [showAssistantDrawer, setShowAssistantDrawer] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [mobileFocus, setMobileFocus] = useState<'editor' | 'assistant' | 'preview' | 'files'>('editor');

  // Preview viewport mode
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewLogs, setPreviewLogs] = useState<PreviewLogEntry[]>([]);
  const [previewKey, setPreviewKey] = useState(0);
  const [debouncedSrcDoc, setDebouncedSrcDoc] = useState<{ hasHtml: boolean; entryHtmlPath?: string; srcDoc: string }>({
    hasHtml: false,
    srcDoc: ''
  });

  // Assistant state
  const [assistPrompt, setAssistPrompt] = useState('');
  const [taskMode, setTaskMode] = useState<
    'chat' | 'generate' | 'project' | 'debug' | 'refactor' | 'optimize' | 'explain_lines' | 'tests'
  >('chat');
  const [assisting, setAssisting] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [showVisualAssetGen, setShowVisualAssetGen] = useState(false);
  const [assetPrompt, setAssetPrompt] = useState('Minimalist dark tech hero background for SaaS web app');
  const [assetGenerating, setAssetGenerating] = useState(false);
  const [generatedAssetUrl, setGeneratedAssetUrl] = useState<string | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);

  // Execution & Console state
  const [output, setOutput] = useState('');
  const [stderr, setStderr] = useState('');
  const [execMeta, setExecMeta] = useState<{ exitCode: number | null; durationMs: number; runtimeLabel?: string } | null>(null);
  const [executing, setExecuting] = useState(false);
  const [showConsole, setShowConsole] = useState(false);
  const [showStdin, setShowStdin] = useState(false);
  const [runtimes, setRuntimes] = useState<any[]>([]);

  // Inline File / Session renaming & creation (no window.prompt)
  const [sessionSearch, setSessionSearch] = useState('');
  const [isAddingFile, setIsAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameSessionText, setRenameSessionText] = useState('');
  const [renamingFilePath, setRenamingFilePath] = useState<string | null>(null);
  const [renameFileText, setRenameFileText] = useState('');

  // Status & Cursor state
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [copiedEditor, setCopiedEditor] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [savedIndicator, setSavedIndicator] = useState(false);

  const editorRef = useRef<CodeMirrorHandle | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  const files = activeSession.files;
  const activeFile =
    files.find((f) => f.path === activeSession.activeFilePath) ||
    files[0] || { path: 'main.py', language: 'python', content: '' };

  const previewBundle = useMemo(() => buildBundledPreviewDoc(files), [files]);

  // Debounce preview HTML bundling so editing doesn't flicker iframe
  useEffect(() => {
    if (!previewBundle.hasHtml) {
      setDebouncedSrcDoc(previewBundle);
      return;
    }
    if (!editorSettings.autoRefreshPreview && debouncedSrcDoc.srcDoc) return;
    const t = window.setTimeout(() => {
      setDebouncedSrcDoc(previewBundle);
    }, 320);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewBundle, editorSettings.autoRefreshPreview]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, 30)));
    } catch {}
  }, [sessions]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(editorSettings));
    } catch {}
  }, [editorSettings]);

  useEffect(() => {
    fetch('/api/code/runtimes')
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.runtimes)) setRuntimes(d.runtimes);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data && e.data.source === 'hi_code_preview') {
        setPreviewLogs((prev) => [
          ...prev.slice(-24),
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            level: e.data.level === 'error' ? 'error' : e.data.level === 'warn' ? 'warn' : 'log',
            text: String(e.data.text || '')
          }
        ]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeSession.messages.length, assisting]);

  const showTempBanner = useCallback((msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const updateActiveSession = useCallback(
    (updater: (sess: CodingSession) => CodingSession) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSession.id ? updater({ ...s, updatedAt: Date.now() }) : s))
      );
    },
    [activeSession.id]
  );

  const saveVersionSnapshot = useCallback(
    (label: string, targetFiles: CodeFile[] = files, targetActivePath = activeFile.path) => {
      const snap: CodeVersionSnapshot = {
        id: `ver_${Date.now().toString(36)}`,
        label,
        timestamp: Date.now(),
        activeFilePath: targetActivePath,
        files: targetFiles.map((f) => ({ ...f }))
      };
      updateActiveSession((s) => ({
        ...s,
        versions: [snap, ...(s.versions || [])].slice(0, 25)
      }));
    },
    [files, activeFile.path, updateActiveSession]
  );

  const handleSaveWorkspace = useCallback(() => {
    saveVersionSnapshot(`Saved ${activeFile.path}`);
    setSavedIndicator(true);
    showTempBanner(`Saved ${activeFile.path} to session storage & version history`);
    window.setTimeout(() => setSavedIndicator(false), 1800);
  }, [saveVersionSnapshot, activeFile.path, showTempBanner]);

  const handleRestoreVersion = (snap: CodeVersionSnapshot) => {
    saveVersionSnapshot(`Before restoring "${snap.label}"`);
    updateActiveSession((s) => ({
      ...s,
      files: snap.files.map((f) => ({ ...f })),
      activeFilePath: snap.activeFilePath
    }));
    showTempBanner(`Restored snapshot: ${snap.label}`);
    setShowSettingsModal(false);
    setMainMode('editor');
    setMobileFocus('editor');
  };

  const handleNewSession = (starterIdx = 0) => {
    const starter = STARTER_PROJECTS[starterIdx] || STARTER_PROJECTS[0];
    const fresh = createDefaultSession(starterIdx, `${starter.name}`);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setOutput('');
    setStderr('');
    setExecMeta(null);
    setChatError(null);
    setPreviewLogs([]);
    setPreviewKey((k) => k + 1);
    setShowConsole(false);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fallback = createDefaultSession(0);
        setActiveSessionId(fallback.id);
        return [fallback];
      }
      if (activeSessionId === id) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleRunCode = useCallback(async () => {
    const isWebFile =
      activeFile.language === 'html' ||
      activeFile.language === 'css' ||
      (activeFile.language === 'javascript' && previewBundle.hasHtml);

    if (isWebFile) {
      setPreviewLogs([]);
      setDebouncedSrcDoc(buildBundledPreviewDoc(files));
      setPreviewKey((k) => k + 1);
      if (mainMode === 'editor') setMainMode('split');
      setMobileFocus('preview');
      showTempBanner('Live Preview updated');
      return;
    }

    setExecuting(true);
    setShowConsole(true);
    setOutput('');
    setStderr('');
    setExecMeta(null);

    try {
      const res = await fetch('/api/code/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: activeFile.language,
          files: files.map((f) => ({ path: f.path, content: f.content })),
          entryFile: activeFile.path,
          stdin: activeSession.stdinInput || undefined
        })
      }).then((r) => r.json());

      if (res) {
        setOutput(
          res.stdout ||
            (res.notice ? `[Notice] ${res.notice}` : res.exitCode === 0 ? 'Executed with exit code 0 (no stdout).' : '')
        );
        setStderr(res.stderr || '');
        setExecMeta({
          exitCode: res.exitCode ?? null,
          durationMs: res.durationMs ?? 0,
          runtimeLabel: res.runtimeLabel
        });
        if (res.clientPreviewRecommended) {
          setDebouncedSrcDoc(buildBundledPreviewDoc(files));
          setMainMode('preview');
          setMobileFocus('preview');
        }
      }
    } catch (e: any) {
      setStderr(e?.message || 'Sandbox execution failed.');
    } finally {
      setExecuting(false);
    }
  }, [activeFile.language, activeFile.path, activeSession.stdinInput, files, mainMode, previewBundle.hasHtml, showTempBanner]);

  const handleWriteCodeToEditor = (code: string, language: string, suggestedFilename?: string) => {
    const lang = (language || activeFile.language || 'text').toLowerCase();
    const formattedCode = formatCodeSnippet(code, lang, editorSettings.tabSize);
    const ext = extensionForLanguage(lang);

    let targetPath = suggestedFilename?.trim();
    if (!targetPath) {
      const sameLangExisting =
        files.find((f) => f.path === activeFile.path && (f.language === lang || !lang)) ||
        files.find((f) => f.language === lang);
      targetPath = sameLangExisting ? sameLangExisting.path : `code_${files.length + 1}.${ext}`;
    }

    saveVersionSnapshot(`Before Write to Editor (${targetPath})`);
    updateActiveSession((s) => {
      const idx = s.files.findIndex((f) => f.path === targetPath);
      const nextFiles =
        idx >= 0
          ? s.files.map((f, i) =>
              i === idx ? { ...f, content: formattedCode, language: lang || f.language, userEdited: false } : f
            )
          : [
              ...s.files,
              { path: targetPath!, language: lang || detectLanguageFromPath(targetPath!), content: formattedCode, userEdited: false }
            ];
      return {
        ...s,
        files: nextFiles,
        activeFilePath: targetPath!
      };
    });

    if (targetPath.toLowerCase().endsWith('.html') || targetPath.toLowerCase().endsWith('.css')) {
      setPreviewKey((k) => k + 1);
    }
    showTempBanner(`Written formatted code to ${targetPath}`);
    setMobileFocus('editor');
  };

  const handleApplyFileOperations = (ops: NonNullable<CodeChatMessage['fileOperations']>) => {
    const upserts = ops.filter((op) => op.action === 'upsert');
    if (upserts.length === 0) return;

    saveVersionSnapshot(`Before AI Apply (${upserts.length} file${upserts.length > 1 ? 's' : ''})`);
    updateActiveSession((s) => {
      let next = [...s.files];
      for (const op of ops) {
        if (op.action === 'upsert') {
          const lang = op.language || detectLanguageFromPath(op.path);
          const cleanContent = formatCodeSnippet(op.content, lang, editorSettings.tabSize);
          const idx = next.findIndex((f) => f.path === op.path);
          if (idx >= 0) {
            next[idx] = { path: op.path, language: lang, content: cleanContent };
          } else {
            next.push({ path: op.path, language: lang, content: cleanContent });
          }
        } else if (op.action === 'delete' && next.length > 1) {
          next = next.filter((f) => f.path !== op.path);
        }
      }
      return {
        ...s,
        files: next,
        activeFilePath: upserts[0]?.path || s.activeFilePath
      };
    });
    setPreviewKey((k) => k + 1);
    showTempBanner(`Applied ${upserts.length} formatted file${upserts.length > 1 ? 's' : ''} to editor`);
    setMobileFocus('editor');
  };

  const latestPreviewErrors = useMemo(
    () => previewLogs.filter((l) => l.level === 'error').map((l) => l.text).join('\n'),
    [previewLogs]
  );

  const combinedLatestError = stderr || latestPreviewErrors;

  const handleSendChat = async (
    overridePrompt?: string,
    overrideMode?: typeof taskMode,
    regenerateIndex?: number
  ) => {
    const rawPrompt = (overridePrompt !== undefined ? overridePrompt : assistPrompt).trim();
    if (!rawPrompt || assisting) return;

    const effectiveMode = overrideMode || taskMode;
    setChatError(null);
    setShowAssistantDrawer(true);
    setMobileFocus('assistant');

    let historyForRequest = activeSession.messages;
    if (regenerateIndex !== undefined) {
      historyForRequest = activeSession.messages.slice(0, regenerateIndex);
      updateActiveSession((s) => ({ ...s, messages: historyForRequest }));
    } else {
      const userMsg: CodeChatMessage = {
        id: `cmsg_${Date.now().toString(36)}_u`,
        role: 'user',
        content: rawPrompt,
        timestamp: Date.now()
      };
      historyForRequest = [...activeSession.messages, userMsg];
      updateActiveSession((s) => {
        const shouldRename =
          s.messages.length === 0 || s.title === 'HTML/CSS/JS Live App' || s.title.endsWith('Session');
        return {
          ...s,
          title: shouldRename ? rawPrompt.slice(0, 42) + (rawPrompt.length > 42 ? '…' : '') : s.title,
          messages: historyForRequest
        };
      });
      setAssistPrompt('');
    }

    setAssisting(true);
    try {
      const res = await fetch('/api/code/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          prompt: rawPrompt,
          taskMode: effectiveMode,
          activeFilePath: activeFile.path,
          files: files.map((f) => ({ path: f.path, language: f.language, content: f.content })),
          lastErrorOutput: combinedLatestError || undefined,
          history: historyForRequest.slice(-10).map((m) => ({ role: m.role, content: m.content }))
        })
      }).then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data?.error || `HI Code returned HTTP ${r.status}`);
        return data;
      });

      const assistantMsg: CodeChatMessage = {
        id: `cmsg_${Date.now().toString(36)}_a`,
        role: 'assistant',
        content: res.replyMarkdown || 'Completed.',
        timestamp: Date.now(),
        model: res.model,
        fileOperations: Array.isArray(res.fileOperations) ? res.fileOperations : []
      };

      updateActiveSession((s) => ({
        ...s,
        messages: [...historyForRequest, assistantMsg]
      }));
    } catch (e: any) {
      setChatError(e?.message || 'Unable to contact HI Code assistant.');
    } finally {
      setAssisting(false);
    }
  };

  const handleConfirmAddFile = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = newFileName.trim().replace(/^\/+/, '');
    if (!clean) {
      setIsAddingFile(false);
      return;
    }
    if (files.some((f) => f.path === clean)) {
      showTempBanner(`File ${clean} already exists.`);
      return;
    }
    const lang = detectLanguageFromPath(clean);
    const starterContent =
      lang === 'html'
        ? STARTER_PROJECTS[0].files[0].content
        : lang === 'python'
        ? '# Python script\nprint("Hello from HI Code")\n'
        : `// ${clean}\n`;

    updateActiveSession((s) => ({
      ...s,
      files: [...s.files, { path: clean, language: lang, content: starterContent }],
      activeFilePath: clean
    }));
    setNewFileName('');
    setIsAddingFile(false);
    setMainMode('editor');
    setMobileFocus('editor');
  };

  const handleCreateStarterIndexHtml = () => {
    handleWriteCodeToEditor(STARTER_PROJECTS[0].files[0].content, 'html', 'index.html');
    setPreviewLogs([]);
    setPreviewKey((k) => k + 1);
    setMainMode('split');
    setMobileFocus('preview');
  };

  const handleCopyEditor = async () => {
    const textToCopy = editorRef.current?.getSelectionOrAll() || activeFile.content;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedEditor(true);
      window.setTimeout(() => setCopiedEditor(false), 1600);
    } catch {
      showTempBanner('Clipboard copy unavailable in this context');
    }
  };

  const handlePasteToEditor = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        editorRef.current?.insertText(clip);
      } else {
        showTempBanner('Clipboard is empty — use Ctrl/Cmd+V inside the editor');
      }
    } catch {
      showTempBanner('Press Ctrl/Cmd+V inside editor to paste');
      editorRef.current?.focus();
    }
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() || 'code.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFormat = () => {
    const formatted = formatCodeSnippet(
      activeFile.content,
      activeFile.language,
      editorSettings.tabSize
    );
    updateActiveSession((s) => ({
      ...s,
      files: s.files.map((f) =>
        f.path === activeFile.path ? { ...f, content: formatted, userEdited: true } : f
      )
    }));
    showTempBanner(`Formatted ${activeFile.path}`);
  };

  const filteredSessions = sessions.filter((s) => {
    if (!sessionSearch.trim()) return true;
    const q = sessionSearch.toLowerCase();
    return (
      s.title.toLowerCase().includes(q) ||
      s.files.some((f) => f.path.toLowerCase().includes(q))
    );
  });

  const renderPreviewPanel = () => (
    <div className="h-full w-full flex flex-col bg-slate-50 dark:bg-[#050811] min-h-0">
      {/* Preview Toolbar */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1120] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300 min-w-0">
          <Eye className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
          <span className="truncate">
            {debouncedSrcDoc.hasHtml ? `Live: ${debouncedSrcDoc.entryHtmlPath}` : 'Preview Workspace'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewViewport('desktop')}
            aria-label="Desktop preview"
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              previewViewport === 'desktop'
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Desktop</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewViewport('mobile')}
            aria-label="Mobile preview"
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              previewViewport === 'mobile'
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mobile</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPreviewLogs([]);
              setDebouncedSrcDoc(buildBundledPreviewDoc(files));
              setPreviewKey((k) => k + 1);
            }}
            className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Preview Canvas */}
      {debouncedSrcDoc.hasHtml ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex items-center justify-center bg-slate-200/70 dark:bg-[#04070f] p-2 sm:p-4 overflow-auto">
            <iframe
              key={previewKey}
              srcDoc={debouncedSrcDoc.srcDoc}
              sandbox="allow-scripts allow-forms allow-modals"
              title="HI Code Live Web Preview"
              className={`bg-white transition-all duration-200 ${
                previewViewport === 'mobile'
                  ? 'w-[375px] max-w-full h-full min-h-[480px] rounded-2xl border-4 border-slate-800 shadow-2xl'
                  : 'w-full h-full rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm'
              }`}
            />
          </div>

          {previewLogs.length > 0 && (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-[#050811] px-3 py-2 max-h-32 overflow-y-auto font-mono text-[11px] space-y-1 shrink-0">
              <div className="flex items-center justify-between text-slate-400 pb-1 border-b border-slate-800">
                <span>Preview Console ({previewLogs.length})</span>
                {latestPreviewErrors && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSendChat(
                        `Fix this runtime error from Live Preview in ${activeFile.path}:\n${latestPreviewErrors.slice(0, 600)}`,
                        'debug'
                      )
                    }
                    className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>Debug with AI</span>
                  </button>
                )}
              </div>
              {previewLogs.map((log) => (
                <div
                  key={log.id}
                  className={
                    log.level === 'error'
                      ? 'text-rose-400'
                      : log.level === 'warn'
                      ? 'text-amber-300'
                      : 'text-slate-300'
                  }
                >
                  [{log.level}] {log.text}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 flex items-center justify-center">
            <Eye className="w-6 h-6 text-cyan-500" />
          </div>
          <div className="space-y-1 max-w-sm">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              HTML Preview Ready When You Add index.html
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Your active file is <span className="font-mono">{activeFile.path}</span>. Use{' '}
              <strong>Run</strong> to execute Python, TypeScript, JS, or SQL in the console, or add an{' '}
              <code className="font-mono">index.html</code> for live webpage rendering.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={handleCreateStarterIndexHtml}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Create index.html Starter
            </button>
            <button
              type="button"
              onClick={() =>
                handleSendChat('Build a responsive HTML, CSS, and JavaScript web app with index.html, styles.css, and app.js', 'project')
              }
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Ask AI Assistant to Build a Webpage
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-white text-slate-900 dark:bg-[#070b14] dark:text-slate-100 overflow-hidden">
      {/* 1. COMPACT RESPONSIVE TOP NAVIGATION BAR */}
      <header className="h-12 sm:h-13 px-2 sm:px-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090e1a] flex items-center justify-between gap-1.5 sm:gap-3 shrink-0 z-30">
        {/* Left: Back + HI Code */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onNavigateHome}
            className="min-h-[36px] px-2 sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            aria-label="Back"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <Code2 className="w-4 h-4 text-cyan-500 shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              HI Code
            </span>
          </div>
        </div>

        {/* Center: Primary Navigation Controls (AI Assistant, Editor, Preview, Files, Settings) */}
        <nav
          aria-label="HI Code Navigation"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 text-xs font-medium"
        >
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) {
                setMobileFocus('assistant');
              } else {
                setShowAssistantDrawer((v) => !v);
              }
            }}
            className={`min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              (typeof window !== 'undefined' && window.innerWidth < 1024
                ? mobileFocus === 'assistant'
                : showAssistantDrawer)
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <span>AI Assistant</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMainMode('editor');
              setMobileFocus('editor');
            }}
            className={`min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              mainMode === 'editor' && mobileFocus === 'editor'
                ? 'bg-slate-900 text-white dark:bg-slate-800 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <FileCode className="w-3.5 h-3.5 shrink-0" />
            <span>Editor</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMainMode((prev) =>
                window.innerWidth >= 1024
                  ? prev === 'preview'
                    ? 'split'
                    : prev === 'split'
                    ? 'preview'
                    : 'preview'
                  : 'preview'
              );
              setMobileFocus('preview');
            }}
            className={`min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              mainMode === 'preview' || mainMode === 'split' || mobileFocus === 'preview'
                ? 'bg-slate-900 text-white dark:bg-slate-800 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) {
                setMobileFocus((f) => (f === 'files' ? 'editor' : 'files'));
              } else {
                setShowFilesDrawer((v) => !v);
              }
            }}
            className={`min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              showFilesDrawer || mobileFocus === 'files'
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <FolderTree className="w-3.5 h-3.5 shrink-0" />
            <span>Files</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="min-h-[36px] px-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">Settings</span>
          </button>
        </nav>

        {/* Right: Split toggle (desktop) + Primary Run button */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMainMode((m) => (m === 'split' ? 'editor' : 'split'))}
            className={`hidden lg:inline-flex min-h-[36px] px-2.5 rounded-lg border text-xs font-medium items-center gap-1 cursor-pointer whitespace-nowrap ${
              mainMode === 'split'
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-600 dark:text-cyan-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
            title="Split Editor and Live Preview side-by-side"
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Split</span>
          </button>

          <button
            type="button"
            onClick={handleRunCode}
            disabled={executing}
            className="min-h-[36px] px-3 sm:px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
          >
            {executing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>Run</span>
          </button>
        </div>
      </header>

      {/* Optional Slim Status Toast */}
      {statusBanner && (
        <div className="px-4 py-1.5 bg-emerald-500/15 border-b border-emerald-500/30 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between shrink-0">
          <span>{statusBanner}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. FULL-SCREEN EDGE-TO-EDGE WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT DRAWER: Files & Coding Sessions (Collapsible; off by default so Editor maximizes space!) */}
        {(showFilesDrawer || mobileFocus === 'files') && (
          <aside
            aria-label="Project Files and Coding Sessions"
            className={`${
              mobileFocus === 'files' ? 'flex w-full lg:w-64 xl:w-72' : 'hidden lg:flex lg:w-64 xl:w-72'
            } shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090e1a] flex-col min-h-0 overflow-hidden`}
          >
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
                Explorer &amp; Sessions
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleNewSession(0)}
                  className="px-2 py-1 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>New Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFilesDrawer(false);
                    setMobileFocus('editor');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Close files drawer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Project Files Section */}
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 flex-1 overflow-y-auto space-y-2 min-h-0">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Workspace Files
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingFile((v) => !v)}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-cyan-500 cursor-pointer"
                  aria-label="New file"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {isAddingFile && (
                <form onSubmit={handleConfirmAddFile} className="flex items-center gap-1">
                  <input
                    autoFocus
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="e.g. app.py or page.html"
                    className="flex-1 min-w-0 px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-cyan-500 text-xs font-mono focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded bg-cyan-500 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              )}

              <div className="space-y-1">
                {files.map((f) => {
                  const isActive = f.path === activeFile.path;
                  const isRenaming = renamingFilePath === f.path;
                  return (
                    <div
                      key={f.path}
                      className={`group rounded-lg px-2 py-1.5 text-xs font-mono flex items-center justify-between gap-1 border ${
                        isActive
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-800 dark:text-cyan-300 font-semibold'
                          : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/70 border-transparent text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isRenaming ? (
                        <form
                          className="flex-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const nextName = renameFileText.trim().replace(/^\/+/, '');
                            if (nextName && nextName !== f.path && !files.some((item) => item.path === nextName)) {
                              updateActiveSession((s) => ({
                                ...s,
                                files: s.files.map((item) =>
                                  item.path === f.path
                                    ? { ...item, path: nextName, language: detectLanguageFromPath(nextName) }
                                    : item
                                ),
                                activeFilePath: s.activeFilePath === f.path ? nextName : s.activeFilePath
                              }));
                            }
                            setRenamingFilePath(null);
                          }}
                        >
                          <input
                            autoFocus
                            value={renameFileText}
                            onChange={(e) => setRenameFileText(e.target.value)}
                            onBlur={() => setRenamingFilePath(null)}
                            className="w-full px-1.5 py-0.5 rounded bg-white dark:bg-slate-950 border border-cyan-500 text-xs focus:outline-none"
                          />
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              updateActiveSession((s) => ({ ...s, activeFilePath: f.path }));
                              setMobileFocus('editor');
                            }}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <FileCode className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                            <span className="truncate">{f.path}</span>
                          </button>
                          <div className="flex items-center gap-0.5 opacity-80 lg:opacity-0 group-hover:opacity-100 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingFilePath(f.path);
                                setRenameFileText(f.path);
                              }}
                              className="p-1 text-slate-400 hover:text-cyan-500 cursor-pointer"
                              aria-label={`Rename ${f.path}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            {files.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateActiveSession((s) => {
                                    const next = s.files.filter((item) => item.path !== f.path);
                                    return {
                                      ...s,
                                      files: next,
                                      activeFilePath: s.activeFilePath === f.path ? next[0].path : s.activeFilePath
                                    };
                                  });
                                }}
                                className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                aria-label={`Delete ${f.path}`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Starter Templates */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 px-1">
                  Quick Starters
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {STARTER_PROJECTS.map((proj, idx) => (
                    <button
                      key={proj.name}
                      type="button"
                      onClick={() => handleNewSession(idx)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/40 text-[11px] font-medium text-left truncate cursor-pointer"
                    >
                      {proj.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Saved Coding Sessions List */}
            <div className="p-2.5 max-h-[42%] flex flex-col gap-2 bg-white/60 dark:bg-slate-950/40 shrink-0">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <History className="w-3 h-3 text-cyan-500" />
                  <span>Sessions ({sessions.length})</span>
                </span>
              </div>
              <div className="relative">
                <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sessionSearch}
                  onChange={(e) => setSessionSearch(e.target.value)}
                  placeholder="Filter sessions..."
                  className="w-full pl-7 pr-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="space-y-1 overflow-y-auto flex-1 pr-0.5">
                {filteredSessions.map((sess) => {
                  const isSelected = sess.id === activeSession.id;
                  const isRenaming = renamingSessionId === sess.id;
                  return (
                    <div
                      key={sess.id}
                      className={`group rounded-lg px-2 py-1.5 text-xs border ${
                        isSelected
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-800 dark:text-cyan-200'
                          : 'hover:bg-slate-200/50 dark:hover:bg-slate-900 border-transparent text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (renameSessionText.trim()) {
                              setSessions((prev) =>
                                prev.map((s) => (s.id === sess.id ? { ...s, title: renameSessionText.trim() } : s))
                              );
                            }
                            setRenamingSessionId(null);
                          }}
                        >
                          <input
                            autoFocus
                            value={renameSessionText}
                            onChange={(e) => setRenameSessionText(e.target.value)}
                            onBlur={() => setRenamingSessionId(null)}
                            className="w-full px-1.5 py-0.5 rounded bg-white dark:bg-slate-950 border border-cyan-500 text-xs focus:outline-none"
                          />
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSessionId(sess.id);
                              setOutput('');
                              setStderr('');
                              setMobileFocus('editor');
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="font-semibold truncate">{sess.title}</div>
                            <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                              {sess.files.length} file{sess.files.length > 1 ? 's' : ''} · {formatRelTime(sess.updatedAt)}
                            </div>
                          </button>
                          <div className="flex items-center gap-0.5 opacity-80 lg:opacity-0 group-hover:opacity-100 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingSessionId(sess.id);
                                setRenameSessionText(sess.title);
                              }}
                              className="p-1 text-slate-400 hover:text-cyan-500 cursor-pointer"
                              aria-label="Rename session"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(sess.id)}
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                              aria-label="Delete session"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* CENTER WORKSPACE: FULL-SCREEN CODE EDITOR + OPTIONAL SPLIT/FULL LIVE PREVIEW */}
        <main
          aria-label="Code Editor and Live Preview Workspace"
          className={`${
            mobileFocus === 'editor' || mobileFocus === 'preview' ? 'flex' : 'hidden'
          } lg:flex flex-1 min-w-0 min-h-0 overflow-hidden`}
        >
          {/* EDITOR COLUMN */}
          {(mainMode === 'editor' || mainMode === 'split') && (
            <section
              aria-label="CodeMirror Editor"
              className={`${
                mobileFocus === 'preview' ? 'hidden lg:flex' : 'flex'
              } ${
                mainMode === 'split' ? 'lg:w-1/2 border-r border-slate-200 dark:border-slate-800' : 'w-full'
              } flex-1 flex-col min-w-0 min-h-0`}
            >
              {/* Multi-File Tabs Bar */}
              <div className="px-2 pt-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#090e1a] flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
                {files.map((f) => {
                  const isActive = f.path === activeFile.path;
                  return (
                    <div
                      key={f.path}
                      className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-xs font-mono border-t border-x transition-colors shrink-0 ${
                        isActive
                          ? 'bg-white dark:bg-[#070b14] border-slate-200 dark:border-slate-800 text-cyan-600 dark:text-cyan-300 font-semibold'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => updateActiveSession((s) => ({ ...s, activeFilePath: f.path }))}
                        className="truncate max-w-[160px] cursor-pointer"
                      >
                        {f.path}
                      </button>
                      {files.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            updateActiveSession((s) => {
                              const next = s.files.filter((item) => item.path !== f.path);
                              return {
                                ...s,
                                files: next,
                                activeFilePath: s.activeFilePath === f.path ? next[0].path : s.activeFilePath
                              };
                            });
                          }}
                          className="p-0.5 rounded opacity-60 hover:opacity-100 hover:text-rose-500 cursor-pointer"
                          aria-label={`Close tab ${f.path}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setShowFilesDrawer(true);
                    setIsAddingFile(true);
                    if (window.innerWidth < 1024) setMobileFocus('files');
                  }}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-cyan-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  aria-label="New file tab"
                  title="New File"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Compact Editor Action Toolbar */}
              <div className="px-2 sm:px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] flex flex-wrap items-center justify-between gap-1.5 shrink-0">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => editorRef.current?.undo()}
                    className="min-h-[32px] px-2 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Undo (Ctrl/Cmd+Z)"
                    aria-label="Undo"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => editorRef.current?.redo()}
                    className="min-h-[32px] px-2 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Redo (Ctrl/Cmd+Y)"
                    aria-label="Redo"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Redo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => editorRef.current?.openFindReplace()}
                    className="min-h-[32px] px-2 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Find & Replace (Ctrl/Cmd+F)"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Find</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFormat}
                    className="min-h-[32px] px-2 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Format Code"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-cyan-500" />
                    <span className="hidden sm:inline">Format</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyEditor}
                    className="min-h-[32px] px-2 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Copy"
                  >
                    {copiedEditor ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{copiedEditor ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePasteToEditor}
                    className="min-h-[32px] px-2 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Paste"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Paste</span>
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowStdin((v) => !v)}
                    className={`min-h-[32px] px-2 rounded-md text-xs font-mono cursor-pointer whitespace-nowrap ${
                      showStdin
                        ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                        : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    stdin
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowConsole((c) => !c)}
                    className={`min-h-[32px] px-2 rounded-md text-xs font-mono cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                      showConsole
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Console</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveWorkspace}
                    className="min-h-[32px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Save (Ctrl/Cmd+S)"
                  >
                    <Save className={`w-3.5 h-3.5 ${savedIndicator ? 'text-emerald-500' : 'text-cyan-500'}`} />
                    <span>{savedIndicator ? 'Saved' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadFile}
                    className="min-h-[32px] px-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    aria-label="Download active file"
                    title="Download File"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showStdin && (
                <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/70 space-y-1 shrink-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Program Input (stdin — one line per input() call)
                  </div>
                  <textarea
                    rows={2}
                    value={activeSession.stdinInput || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateActiveSession((s) => ({ ...s, stdinInput: val }));
                    }}
                    placeholder={'e.g.\n42\nAlice'}
                    className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-xs focus:outline-none focus:border-cyan-500"
                  />
                </div>
              )}

              {/* Full-Height CodeMirror 6 Editor Surface */}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <CodeMirrorEditor
                  ref={editorRef}
                  value={activeFile.content}
                  language={activeFile.language}
                  filePath={activeFile.path}
                  theme={theme}
                  fontSize={editorSettings.fontSize}
                  tabSize={editorSettings.tabSize}
                  wordWrap={editorSettings.wordWrap}
                  onChange={(val) => {
                    updateActiveSession((s) => ({
                      ...s,
                      files: s.files.map((f) =>
                        f.path === activeFile.path ? { ...f, content: val, userEdited: true } : f
                      )
                    }));
                  }}
                  onSaveShortcut={handleSaveWorkspace}
                  onRunShortcut={handleRunCode}
                  onCursorChange={setCursorPos}
                />
              </div>

              {/* Execution Console Drawer */}
              {(showConsole || output || stderr || executing) && (
                <div className="border-t border-slate-200 dark:border-slate-800 bg-[#050811] text-slate-200 p-3 max-h-48 overflow-y-auto space-y-2 font-mono text-xs shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400 pb-1.5 border-b border-slate-800">
                    <span className="flex items-center gap-1.5 text-cyan-400">
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Console Output</span>
                    </span>
                    <div className="flex items-center gap-2 text-[11px] tabular-nums">
                      {execMeta && (
                        <span className={execMeta.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          exit {execMeta.exitCode} · {execMeta.durationMs}ms
                        </span>
                      )}
                      {executing && <span className="text-amber-400">Running…</span>}
                      {stderr && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSendChat(
                              `Debug and fix the runtime error in ${activeFile.path}:\n${stderr.slice(0, 700)}`,
                              'debug'
                            )
                          }
                          className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" />
                          <span>Send Error to AI</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowConsole(false)}
                        className="p-0.5 text-slate-500 hover:text-white cursor-pointer"
                        aria-label="Hide console"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {output && <pre className="text-slate-200 whitespace-pre-wrap break-words">{output}</pre>}
                  {stderr && <pre className="text-rose-400 whitespace-pre-wrap break-words">{stderr}</pre>}
                  {!output && !stderr && !executing && (
                    <div className="text-slate-500">Ready. Click Run or press Ctrl/Cmd+Enter.</div>
                  )}
                </div>
              )}

              {/* Editor Status Footer */}
              <div className="h-7 px-3 border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#090e1a] flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                <span className="truncate">
                  {activeFile.path} · {activeFile.language.toUpperCase()}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <span>Ln {cursorPos.line}, Col {cursorPos.col}</span>
                  <span>Spaces: {editorSettings.tabSize}</span>
                </div>
              </div>
            </section>
          )}

          {/* LIVE PREVIEW PANE */}
          {(mainMode === 'preview' || mainMode === 'split' || mobileFocus === 'preview') && (
            <section
              aria-label="Live Preview Workspace"
              className={`${
                mobileFocus === 'preview' ? 'flex w-full' : mainMode === 'split' ? 'hidden lg:flex lg:w-1/2' : 'flex flex-1'
              } min-w-0 min-h-0 flex-col`}
            >
              {renderPreviewPanel()}
            </section>
          )}
        </main>

        {/* RIGHT DOCKABLE PANEL: INTEGRATED AI PROGRAMMING ASSISTANT */}
        {(showAssistantDrawer || mobileFocus === 'assistant') && (
          <aside
            aria-label="HI Code AI Assistant"
            className={`${
              mobileFocus === 'assistant'
                ? 'flex w-full'
                : 'hidden lg:flex lg:w-[370px] xl:w-[420px]'
            } shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090e1a] flex-col min-h-0 overflow-hidden`}
          >
            {/* Assistant Header */}
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-cyan-500 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block leading-none">
                    HI AI Assistant
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 truncate block mt-0.5">
                    Aware of {files.length} file{files.length > 1 ? 's' : ''} ({activeFile.path})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  value={taskMode}
                  onChange={(e) => setTaskMode(e.target.value as any)}
                  aria-label="Assistant task mode"
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium cursor-pointer focus:outline-none focus:border-cyan-500"
                >
                  <option value="chat">Auto / Assist</option>
                  <option value="generate">Generate Code</option>
                  <option value="project">Multi-File App</option>
                  <option value="debug">Debug Error</option>
                  <option value="explain_lines">Explain Code</option>
                  <option value="refactor">Improve / Refactor</option>
                  <option value="optimize">Optimize</option>
                  <option value="tests">Write Tests</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setShowAssistantDrawer(false);
                    setMobileFocus('editor');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Close AI Assistant"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Context Actions */}
            <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px] shrink-0">
              <button
                type="button"
                disabled={assisting}
                onClick={() => handleSendChat(`Explain how ${activeFile.path} works clearly.`, 'explain_lines')}
                className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/15 text-slate-700 dark:text-slate-300 whitespace-nowrap cursor-pointer"
              >
                Explain File
              </button>
              <button
                type="button"
                disabled={assisting}
                onClick={() => handleSendChat(`Improve and polish ${activeFile.path} cleanly.`, 'refactor')}
                className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/15 text-slate-700 dark:text-slate-300 whitespace-nowrap cursor-pointer"
              >
                Improve Code
              </button>
              <button
                type="button"
                disabled={assisting}
                onClick={() =>
                  handleSendChat(
                    combinedLatestError
                      ? `Debug and fix this error in ${activeFile.path}:\n${combinedLatestError.slice(0, 600)}`
                      : `Review ${activeFile.path} for any bugs or edge-case issues and fix them.`,
                    'debug'
                  )
                }
                className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/15 text-slate-700 dark:text-slate-300 whitespace-nowrap cursor-pointer"
              >
                Debug File
              </button>
              <button
                type="button"
                onClick={() => setShowVisualAssetGen((v) => !v)}
                className={`px-2.5 py-1 rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
                  showVisualAssetGen
                    ? 'bg-purple-500/20 text-purple-300'
                    : 'bg-slate-100 dark:bg-slate-900 hover:bg-purple-500/15 text-slate-700 dark:text-slate-300'
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                <span>UI Asset</span>
              </button>
            </div>

            {showVisualAssetGen && (
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-2 shrink-0 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-purple-400" />
                    <span>Generate Project Image Asset</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowVisualAssetGen(false)}
                    className="text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={assetPrompt}
                    onChange={(e) => setAssetPrompt(e.target.value)}
                    placeholder="Hero graphic, app icon, banner..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#070b14] border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    disabled={assetGenerating || !assetPrompt.trim()}
                    onClick={async () => {
                      setAssetGenerating(true);
                      setAssetError(null);
                      try {
                        const res = await visualEngineClient.generate({
                          prompt: assetPrompt,
                          styleMode: 'illustration',
                          aspectRatio: '16:9',
                          moduleOrigin: 'hi_code'
                        });
                        setGeneratedAssetUrl(res.imageDataUrl);
                      } catch (err: any) {
                        setAssetError(err?.message || 'Visual generation failed');
                      } finally {
                        setAssetGenerating(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                  >
                    {assetGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    <span>Create</span>
                  </button>
                </div>
                {assetError && <div className="text-[11px] text-rose-400">{assetError}</div>}
                {generatedAssetUrl && (
                  <div className="space-y-1.5">
                    <img
                      src={generatedAssetUrl}
                      alt={assetPrompt}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover rounded-lg border border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const tag = `<img src="${generatedAssetUrl}" alt="${assetPrompt.replace(/"/g, '')}" style="max-width:100%;border-radius:12px;" />`;
                        updateActiveSession((s) => ({
                          ...s,
                          files: s.files.map((f) =>
                            f.path === activeFile.path
                              ? {
                                  ...f,
                                  content: f.content.includes('</body>')
                                    ? f.content.replace('</body>', `    ${tag}\n</body>`)
                                    : `${f.content}\n${tag}\n`
                                }
                              : f
                          )
                        }));
                        showTempBanner(`Inserted visual asset into ${activeFile.path}`);
                      }}
                      className="w-full py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-semibold cursor-pointer"
                    >
                      Insert &lt;img&gt; into {activeFile.path}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Messages Stream */}
            <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {activeSession.messages.length === 0 ? (
                <div className="py-6 text-center space-y-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                    Request complete HTML/CSS/JS websites, Python programs, algorithms, or debugging help. Click{' '}
                    <strong className="text-cyan-600 dark:text-cyan-400">Write to Editor</strong> on any block to send formatted code directly into your open file.
                  </p>
                  <div className="space-y-1.5 text-left">
                    {[
                      'Create a responsive HTML, CSS, and JavaScript interactive stopwatch page',
                      'Write a Python calculator & unit converter with clear functions',
                      'Build a modern HTML & CSS portfolio landing page'
                    ].map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => handleSendChat(starter, 'generate')}
                        className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/10 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/40 text-xs text-slate-700 dark:text-slate-200 cursor-pointer text-left transition-colors"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeSession.messages.map((msg, idx) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[90%] rounded-2xl rounded-br-sm bg-cyan-600/15 dark:bg-slate-800 border border-cyan-500/30 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className="space-y-2 border-b border-slate-100 dark:border-slate-800/80 pb-3 last:border-b-0"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                        <span className="text-cyan-600 dark:text-cyan-400 font-bold">HI AI Assistant</span>
                        <span>{formatRelTime(msg.timestamp)}</span>
                      </div>

                      <MarkdownRenderer
                        content={msg.content}
                        tone="adaptive"
                        onWriteCode={(code, lang, hint) => handleWriteCodeToEditor(code, lang, hint)}
                      />

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                        {msg.fileOperations && msg.fileOperations.some((op) => op.action === 'upsert') && (
                          <button
                            type="button"
                            onClick={() => handleApplyFileOperations(msg.fileOperations!)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3 h-3" />
                            <span>
                              Write All to Editor ({msg.fileOperations.filter((o) => o.action === 'upsert').length})
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(msg.content);
                              setCopiedMsgId(msg.id);
                              window.setTimeout(() => setCopiedMsgId(null), 1500);
                            } catch {}
                          }}
                          className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        {idx > 0 && activeSession.messages[idx - 1]?.role === 'user' && (
                          <button
                            type="button"
                            disabled={assisting}
                            onClick={() => handleSendChat(activeSession.messages[idx - 1].content, taskMode, idx)}
                            className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {assisting && (
                <div className="flex items-center gap-2 text-xs text-cyan-600 dark:text-cyan-300 py-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating formatted code &amp; explanation…</span>
                </div>
              )}

              {chatError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                  {chatError}
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] space-y-2 shrink-0">
              {combinedLatestError && (
                <button
                  type="button"
                  disabled={assisting}
                  onClick={() =>
                    handleSendChat(
                      `Debug and fix this error in ${activeFile.path}:\n${combinedLatestError.slice(0, 600)}`,
                      'debug'
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Debug Latest Execution Error</span>
                </button>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={assistPrompt}
                  onChange={(e) => setAssistPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendChat();
                    }
                  }}
                  placeholder="Ask HI AI to build, edit, explain, or debug code..."
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#070b14] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500 resize-none"
                />
                <button
                  type="button"
                  onClick={() => handleSendChat()}
                  disabled={assisting || !assistPrompt.trim()}
                  className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Send to HI AI Assistant"
                >
                  {assisting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* 3. SETTINGS & VERSION HISTORY MODAL */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="HI Code Settings"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <Settings className="w-4 h-4 text-cyan-500" />
                <span>Editor &amp; Workspace Settings</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-mono uppercase text-[10px] text-slate-500 block">
                    Color Theme
                  </label>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-semibold">{theme === 'dark' ? 'Dark IDE' : 'Light Studio'}</span>
                    {theme === 'dark' ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="font-mono uppercase text-[10px] text-slate-500 block">
                    Font Size ({editorSettings.fontSize}px)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={11}
                      max={18}
                      value={editorSettings.fontSize}
                      onChange={(e) =>
                        setEditorSettings((s) => ({ ...s, fontSize: Number(e.target.value) }))
                      }
                      className="flex-1 accent-cyan-500 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-mono uppercase text-[10px] text-slate-500 block">
                    Indentation
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([2, 4] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setEditorSettings((s) => ({ ...s, tabSize: sz }))}
                        className={`min-h-[36px] rounded-lg border font-mono cursor-pointer ${
                          editorSettings.tabSize === sz
                            ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300 font-bold'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {sz} spaces
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-mono uppercase text-[10px] text-slate-500 block">
                    Word Wrap &amp; Preview
                  </label>
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editorSettings.wordWrap}
                        onChange={(e) =>
                          setEditorSettings((s) => ({ ...s, wordWrap: e.target.checked }))
                        }
                        className="accent-cyan-500"
                      />
                      <span>Wrap Long Lines</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editorSettings.autoRefreshPreview}
                        onChange={(e) =>
                          setEditorSettings((s) => ({ ...s, autoRefreshPreview: e.target.checked }))
                        }
                        className="accent-cyan-500"
                      />
                      <span>Auto-Refresh HTML Preview</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Runtime Capabilities */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-mono uppercase text-[10px] text-slate-500">
                  Available Execution Runtimes ({runtimes.filter((r) => r.available).length}/{runtimes.length || 5})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
                  {runtimes.map((rt) => (
                    <div
                      key={rt.id}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{rt.label}</span>
                      <span className={rt.available ? 'text-emerald-500' : 'text-slate-500'}>
                        {rt.available ? 'ready' : 'unavailable'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Saved Snapshots / Version History */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-mono uppercase text-[10px] text-slate-500">
                  Version History Snapshots ({activeSession.versions?.length || 0})
                </div>
                {!activeSession.versions || activeSession.versions.length === 0 ? (
                  <p className="text-slate-500">
                    No snapshots saved yet. Click Save or use Write to Editor to record snapshots automatically.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {activeSession.versions.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{snap.label}</div>
                          <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                            {snap.files.length} file{snap.files.length > 1 ? 's' : ''} · {formatRelTime(snap.timestamp)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(snap)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Code — Full-Featured CodeMirror 6 Editor
 * Supports line numbers, syntax highlighting, auto-indent, autocomplete,
 * Find & Replace, Undo/Redo, dark/light themes, word wrap, and custom tab sizes.
 */

import React, {
  useEffect,
  useImperativeHandle,
  useRef,
  forwardRef
} from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  undo,
  redo
} from '@codemirror/commands';
import {
  indentOnInput,
  indentUnit,
  bracketMatching,
  foldGutter,
  foldKeymap,
  defaultHighlightStyle,
  syntaxHighlighting
} from '@codemirror/language';
import {
  autocompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap
} from '@codemirror/autocomplete';
import {
  search,
  searchKeymap,
  openSearchPanel,
  closeSearchPanel
} from '@codemirror/search';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { sql } from '@codemirror/lang-sql';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';

export interface CodeMirrorHandle {
  undo: () => void;
  redo: () => void;
  openFindReplace: () => void;
  closeFindReplace: () => void;
  insertText: (text: string) => void;
  getSelectionOrAll: () => string;
  focus: () => void;
}

interface CodeMirrorEditorProps {
  value: string;
  language: string;
  filePath: string;
  theme: 'dark' | 'light';
  fontSize?: number;
  tabSize?: number;
  wordWrap?: boolean;
  onChange: (nextVal: string) => void;
  onSaveShortcut?: () => void;
  onRunShortcut?: () => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
}

function getLanguageExtension(language: string, filePath: string) {
  const lang = (language || '').toLowerCase();
  const pathLower = (filePath || '').toLowerCase();

  if (lang === 'html' || lang === 'htm' || pathLower.endsWith('.html') || pathLower.endsWith('.htm')) {
    return html({ autoCloseTags: true, matchClosingTags: true });
  }
  if (lang === 'css' || lang === 'scss' || pathLower.endsWith('.css')) {
    return css();
  }
  if (lang === 'python' || lang === 'py' || pathLower.endsWith('.py')) {
    return python();
  }
  if (lang === 'sql' || pathLower.endsWith('.sql')) {
    return sql();
  }
  if (lang === 'json' || pathLower.endsWith('.json')) {
    return json();
  }
  if (lang === 'typescript' || lang === 'ts' || pathLower.endsWith('.ts') || pathLower.endsWith('.tsx')) {
    return javascript({ typescript: true, jsx: pathLower.endsWith('.tsx') });
  }
  if (lang === 'javascript' || lang === 'js' || pathLower.endsWith('.js') || pathLower.endsWith('.jsx') || pathLower.endsWith('.mjs')) {
    return javascript({ jsx: pathLower.endsWith('.jsx') });
  }
  return javascript({ typescript: true, jsx: true });
}

function createStudioThemeExtension(theme: 'dark' | 'light', fontSize: number) {
  const baseStyle = EditorView.theme(
    {
      '&': {
        height: '100%',
        fontSize: `${fontSize}px`,
        backgroundColor: theme === 'dark' ? '#070b14' : '#ffffff',
        color: theme === 'dark' ? '#e2e8f0' : '#0f172a'
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
        lineHeight: '1.6'
      },
      '.cm-gutters': {
        backgroundColor: theme === 'dark' ? '#090e1a' : '#f8fafc',
        color: theme === 'dark' ? '#64748b' : '#94a3b8',
        borderRight: theme === 'dark' ? '1px solid #1e293b' : '1px solid #e2e8f0',
        userSelect: 'none'
      },
      '.cm-activeLineGutter': {
        backgroundColor: theme === 'dark' ? '#131d33' : '#e2e8f0',
        color: theme === 'dark' ? '#38bdf8' : '#0284c7'
      },
      '.cm-activeLine': {
        backgroundColor: theme === 'dark' ? 'rgba(56, 189, 248, 0.06)' : 'rgba(14, 165, 233, 0.07)'
      },
      '.cm-content': {
        padding: '12px 0'
      },
      '.cm-panels': {
        backgroundColor: theme === 'dark' ? '#0d1424' : '#f1f5f9',
        color: theme === 'dark' ? '#e2e8f0' : '#0f172a',
        borderBottom: theme === 'dark' ? '1px solid #1e293b' : '1px solid #cbd5e1'
      },
      '.cm-search': {
        padding: '6px 10px',
        fontSize: '12px'
      },
      '.cm-textfield': {
        backgroundColor: theme === 'dark' ? '#050811' : '#ffffff',
        color: theme === 'dark' ? '#f8fafc' : '#0f172a',
        border: theme === 'dark' ? '1px solid #334155' : '1px solid #cbd5e1',
        borderRadius: '6px',
        padding: '3px 7px'
      },
      '.cm-button': {
        backgroundImage: 'none',
        backgroundColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
        color: theme === 'dark' ? '#e2e8f0' : '#0f172a',
        border: 'none',
        borderRadius: '6px',
        padding: '3px 8px',
        cursor: 'pointer'
      }
    },
    { dark: theme === 'dark' }
  );

  return theme === 'dark'
    ? [oneDark, baseStyle]
    : [syntaxHighlighting(defaultHighlightStyle, { fallback: true }), baseStyle];
}

export const CodeMirrorEditor = forwardRef<CodeMirrorHandle, CodeMirrorEditorProps>(
  (
    {
      value,
      language,
      filePath,
      theme,
      fontSize = 13,
      tabSize = 4,
      wordWrap = false,
      onChange,
      onSaveShortcut,
      onRunShortcut,
      onCursorChange
    },
    ref
  ) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);

    const onChangeRef = useRef(onChange);
    const onSaveRef = useRef(onSaveShortcut);
    const onRunRef = useRef(onRunShortcut);
    const onCursorRef = useRef(onCursorChange);
    onChangeRef.current = onChange;
    onSaveRef.current = onSaveShortcut;
    onRunRef.current = onRunShortcut;
    onCursorRef.current = onCursorChange;

    const langCompartment = useRef(new Compartment()).current;
    const themeCompartment = useRef(new Compartment()).current;
    const indentCompartment = useRef(new Compartment()).current;
    const wrapCompartment = useRef(new Compartment()).current;

    const suppressExternalSyncRef = useRef(false);

    useImperativeHandle(ref, () => ({
      undo: () => {
        if (viewRef.current) {
          undo(viewRef.current);
          viewRef.current.focus();
        }
      },
      redo: () => {
        if (viewRef.current) {
          redo(viewRef.current);
          viewRef.current.focus();
        }
      },
      openFindReplace: () => {
        if (viewRef.current) {
          openSearchPanel(viewRef.current);
        }
      },
      closeFindReplace: () => {
        if (viewRef.current) {
          closeSearchPanel(viewRef.current);
        }
      },
      insertText: (text: string) => {
        const view = viewRef.current;
        if (!view || !text) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length }
        });
        view.focus();
      },
      getSelectionOrAll: () => {
        const view = viewRef.current;
        if (!view) return value;
        const { from, to } = view.state.selection.main;
        if (from !== to) return view.state.sliceDoc(from, to);
        return view.state.doc.toString();
      },
      focus: () => {
        viewRef.current?.focus();
      }
    }));

    // Mount EditorView once
    useEffect(() => {
      if (!hostRef.current) return;

      const customShortcuts = keymap.of([
        {
          key: 'Mod-s',
          preventDefault: true,
          run: () => {
            onSaveRef.current?.();
            return true;
          }
        },
        {
          key: 'Mod-Enter',
          preventDefault: true,
          run: () => {
            onRunRef.current?.();
            return true;
          }
        }
      ]);

      const state = EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          foldGutter(),
          drawSelection(),
          dropCursor(),
          EditorState.allowMultipleSelections.of(true),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion(),
          rectangularSelection(),
          crosshairCursor(),
          search({ top: true }),
          customShortcuts,
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...foldKeymap,
            ...completionKeymap,
            indentWithTab
          ]),
          langCompartment.of(getLanguageExtension(language, filePath)),
          themeCompartment.of(createStudioThemeExtension(theme, fontSize)),
          indentCompartment.of([
            EditorState.tabSize.of(tabSize),
            indentUnit.of(' '.repeat(tabSize))
          ]),
          wrapCompartment.of(wordWrap ? EditorView.lineWrapping : []),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              suppressExternalSyncRef.current = true;
              onChangeRef.current(update.state.doc.toString());
              queueMicrotask(() => {
                suppressExternalSyncRef.current = false;
              });
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const lineObj = update.state.doc.lineAt(head);
              onCursorRef.current?.({
                line: lineObj.number,
                col: head - lineObj.from + 1
              });
            }
          })
        ]
      });

      const view = new EditorView({
        state,
        parent: hostRef.current
      });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Dynamically update language extension when switching tabs/files
    useEffect(() => {
      if (!viewRef.current) return;
      viewRef.current.dispatch({
        effects: langCompartment.reconfigure(getLanguageExtension(language, filePath))
      });
    }, [language, filePath, langCompartment]);

    // Dynamically update theme & font size
    useEffect(() => {
      if (!viewRef.current) return;
      viewRef.current.dispatch({
        effects: themeCompartment.reconfigure(createStudioThemeExtension(theme, fontSize))
      });
    }, [theme, fontSize, themeCompartment]);

    // Dynamically update tabSize & wordWrap
    useEffect(() => {
      if (!viewRef.current) return;
      viewRef.current.dispatch({
        effects: [
          indentCompartment.reconfigure([
            EditorState.tabSize.of(tabSize),
            indentUnit.of(' '.repeat(tabSize))
          ]),
          wrapCompartment.reconfigure(wordWrap ? EditorView.lineWrapping : [])
        ]
      });
    }, [tabSize, wordWrap, indentCompartment, wrapCompartment]);

    // Sync external value updates (switching file tabs, AI "Write to Editor", Format)
    useEffect(() => {
      const view = viewRef.current;
      if (!view || suppressExternalSyncRef.current) return;
      const currentDoc = view.state.doc.toString();
      if (currentDoc !== value) {
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: value }
        });
      }
    }, [value]);

    return (
      <div
        ref={hostRef}
        className="w-full h-full min-h-0 flex-1 overflow-hidden"
        aria-label={`Code editor for ${filePath}`}
      />
    );
  }
);

CodeMirrorEditor.displayName = 'CodeMirrorEditor';

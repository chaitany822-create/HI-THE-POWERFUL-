/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Real, Backend-Connected Workspace Modals for HI Home Screen Navigation
 * Covers: Code Studio, HI Studio, Languages, Visual Imagination, Vision Image, Explore, New Facts.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Code2,
  Cpu,
  Globe,
  Sparkles,
  Image as ImageIcon,
  Compass,
  Zap,
  Play,
  Copy,
  Check,
  Download,
  ExternalLink,
  Search,
  Activity,
  Database,
  ShieldCheck,
  Loader2,
  BookOpen
} from 'lucide-react';
import { AIEcosystemService } from '../services/aiEcosystemService';
import { searchService } from '../services/searchService';
import { safeFetchJson } from '../utils/safeFetchJson';
import { MarkdownRenderer } from './MarkdownRenderer';
import { DocumentType, SearchFilter, SearchResultItem } from '../engine/types';
import { SemanticRelevanceScore } from './SemanticRelevanceScore';
import type { KnowledgeEntry } from '../engine/knowledge/knowledgeBase';
import { VisualImaginationStudio } from './VisualImaginationStudio';

interface BaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MODAL_SHELL_CLASS =
  'fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto';
const MODAL_CARD_CLASS =
  'w-full max-w-4xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]';

// ==========================================
// 1. CODE STUDIO MODAL (Left Nav: Code)
// ==========================================
interface CodeStudioModalProps extends BaseModalProps {
  aiService: AIEcosystemService;
}

export const CodeStudioModal: React.FC<CodeStudioModalProps> = ({ isOpen, onClose, aiService }) => {
  const [mode, setMode] = useState<'assistant' | 'scaffolder'>('assistant');
  const [language, setLanguage] = useState('TypeScript');
  const [prompt, setPrompt] = useState('Implement binary search with O(log n) complexity and unit tests');
  const [framework, setFramework] = useState<'pytorch' | 'jax' | 'numpy'>('pytorch');
  const [taskType, setTaskType] = useState<'transformer' | 'cnn' | 'mlp'>('transformer');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleRunCodeAssistant = async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await aiService.generateGREResponse(
        `Write clean, well-structured ${language} code for: ${prompt.trim()}. Include explanation of complexity and edge cases.`,
        undefined,
        `code_studio_${Date.now()}`,
        undefined,
        'mid'
      );
      setOutput(res.generatedText || '');
    } catch (e: any) {
      setError(e?.message || 'Unable to generate code response.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateArchitecture = async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await aiService.generateAICode(framework, taskType);
      setOutput(`\`\`\`python\n${res.code || JSON.stringify(res, null, 2)}\n\`\`\``);
    } catch (e: any) {
      setError(e?.message || 'Unable to generate AI architecture.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className={MODAL_SHELL_CLASS} role="dialog" aria-modal="true" aria-label="HI Code Studio">
      <div className={MODAL_CARD_CLASS}>
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              HI Code Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Close Code Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode('assistant')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                mode === 'assistant'
                  ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              Generative Code Assistant
            </button>
            <button
              type="button"
              onClick={() => setMode('scaffolder')}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                mode === 'scaffolder'
                  ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              AI Model Scaffolder
            </button>
          </div>

          {mode === 'assistant' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {['TypeScript', 'Python', 'JavaScript', 'Rust', 'C++', 'SQL'].map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-mono cursor-pointer ${
                      language === lang
                        ? 'bg-slate-900 dark:bg-slate-800 text-cyan-400 border-cyan-500/50'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe the algorithm, component, or function to implement..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={handleRunCodeAssistant}
                disabled={loading || !prompt.trim()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>{loading ? 'Generating Code...' : `Generate ${language} Code`}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                  Framework
                </label>
                <select
                  value={framework}
                  onChange={(e) => setFramework(e.target.value as any)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                >
                  <option value="pytorch">PyTorch</option>
                  <option value="jax">JAX / Flax</option>
                  <option value="numpy">NumPy Pure</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                  Architecture
                </label>
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value as any)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100"
                >
                  <option value="transformer">Decoder Transformer</option>
                  <option value="cnn">Vision CNN</option>
                  <option value="mlp">Tabular MLP</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleGenerateArchitecture}
                disabled={loading}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Code2 className="w-4 h-4" />
                <span>Scaffold Module</span>
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          {output && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <span className="text-xs font-mono text-slate-500">Generated Code Output</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-cyan-500 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <MarkdownRenderer content={output} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 2. HI STUDIO HUB MODAL (Left Nav: HI Studio)
// ==========================================
interface HIStudioModalProps extends BaseModalProps {
  aiService: AIEcosystemService;
  onOpenNeuralLab: () => void;
  onOpenCrawler: () => void;
  onOpenEvaluation: () => void;
  onOpenKnowledgeGraph: () => void;
  onOpenKnowledgeVault?: () => void;
}

export const HIStudioModal: React.FC<HIStudioModalProps> = ({
  isOpen,
  onClose,
  aiService,
  onOpenNeuralLab,
  onOpenCrawler,
  onOpenEvaluation,
  onOpenKnowledgeGraph,
  onOpenKnowledgeVault
}) => {
  const [mlResult, setMlResult] = useState<any>(null);
  const [algo, setAlgo] = useState('linear');
  const [running, setRunning] = useState(false);

  if (!isOpen) return null;

  const handleFit = async () => {
    setRunning(true);
    try {
      const res = await aiService.fitMLModel(algo);
      setMlResult(res);
    } catch {
      setMlResult(null);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className={MODAL_SHELL_CLASS} role="dialog" aria-modal="true" aria-label="HI Studio">
      <div className={MODAL_CARD_CLASS}>
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-purple-500" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              HI Studio — Model &amp; Search Engineering Suite
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Close HI Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNeuralLab();
              }}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 text-left space-y-1.5 transition-colors cursor-pointer bg-slate-50/70 dark:bg-slate-900/50"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Cpu className="w-4 h-4 text-purple-500" />
                <span>HI Neural Lab</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Inspect HI&apos;s from-scratch Transformer checkpoints, tokenizer stats, and training telemetry.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenKnowledgeGraph();
              }}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 text-left space-y-1.5 transition-colors cursor-pointer bg-slate-50/70 dark:bg-slate-900/50"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Compass className="w-4 h-4 text-sky-500" />
                <span>Knowledge Graph Explorer</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Traverse structured entity links and shortest conceptual connection paths.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEvaluation();
              }}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 text-left space-y-1.5 transition-colors cursor-pointer bg-slate-50/70 dark:bg-slate-900/50"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Activity className="w-4 h-4 text-emerald-500" />
                <span>Search Evaluation Lab</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Run multi-query acceptance benchmarks and source reliability audits.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCrawler();
              }}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 text-left space-y-1.5 transition-colors cursor-pointer bg-slate-50/70 dark:bg-slate-900/50"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Database className="w-4 h-4 text-cyan-500" />
                <span>Crawler Frontier &amp; Index</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Manage seed URLs, inverted index statistics, and live web indexing.
              </p>
            </button>
          </div>

          {onOpenKnowledgeVault && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenKnowledgeVault();
              }}
              className="w-full p-4 rounded-xl border border-cyan-500/35 hover:border-cyan-500 text-left space-y-1.5 transition-colors cursor-pointer bg-cyan-500/5"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Database className="w-4 h-4 text-emerald-500" />
                <span>HI Universal Knowledge Vault (Path A Verification &amp; Path B Pretraining)</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Discover &amp; acquire full multi-source documents into HI/KNOWLEDGE_VAULT/, build the cross-document Knowledge Graph, run multi-source claim verification, and pretrain HI on open-licensed corpora.
              </p>
            </button>
          )}

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Quick ML Engine Sandbox
                </div>
                <div className="text-[11px] text-slate-500">
                  Train regression, clustering, or PCA models directly on the HI backend
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={algo}
                  onChange={(e) => setAlgo(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                >
                  <option value="linear">Linear Regression</option>
                  <option value="logistic">Logistic Regression</option>
                  <option value="kmeans">K-Means Clustering</option>
                  <option value="pca">PCA Projection</option>
                </select>
                <button
                  type="button"
                  onClick={handleFit}
                  disabled={running}
                  className="min-h-[40px] px-4 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {running ? 'Fitting...' : 'Run Fit'}
                </button>
              </div>
            </div>
            {mlResult && (
              <pre className="p-3 rounded-lg bg-slate-950 text-cyan-300 font-mono text-[11px] overflow-x-auto max-h-44">
                {JSON.stringify(mlResult, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 3. LANGUAGES MODAL (Left Nav: Languages)
// ==========================================
const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'zh', name: 'Chinese', native: '中文' }
];

interface LanguagesModalProps extends BaseModalProps {
  activeLang: string;
  aiService: AIEcosystemService;
  onSelectLang: (code: string) => void;
  onSearchInLanguage: (query: string, lang: string) => void;
}

export const LanguagesModal: React.FC<LanguagesModalProps> = ({
  isOpen,
  onClose,
  activeLang,
  aiService,
  onSelectLang,
  onSearchInLanguage
}) => {
  const [sourceText, setSourceText] = useState('Knowledge is the foundation of scientific discovery.');
  const [targetLangName, setTargetLangName] = useState('Hindi');
  const [translation, setTranslation] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleTranslate = async () => {
    if (!sourceText.trim() || loading) return;
    setLoading(true);
    try {
      const res = await aiService.generateGREResponse(
        `Translate the following text accurately into ${targetLangName} and provide a brief pronunciation or usage note:\n\n"${sourceText.trim()}"`,
        undefined,
        `lang_studio_${Date.now()}`,
        undefined,
        'sorted'
      );
      setTranslation(res.generatedText || '');
    } catch {
      setTranslation('Translation service is currently unavailable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={MODAL_SHELL_CLASS} role="dialog" aria-modal="true" aria-label="HI Languages Workspace">
      <div className={MODAL_CARD_CLASS}>
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-sky-500" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Languages &amp; Multilingual Knowledge
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Close Languages"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-5">
          <div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Active Search &amp; Wikipedia Edition Language
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SUPPORTED_LANGUAGES.map((l) => {
                const selected = activeLang === l.code;
                return (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => {
                      onSelectLang(l.code);
                      setTargetLangName(l.name);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-colors ${
                      selected
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="text-xs truncate">{l.name} ({l.native})</span>
                    <span className="text-[10px] font-mono uppercase text-slate-500">{l.code}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                AI Translator &amp; Cross-Lingual Query
              </span>
              <select
                value={targetLangName}
                onChange={(e) => setTargetLangName(e.target.value)}
                className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              className="w-full p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleTranslate}
                disabled={loading || !sourceText.trim()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
              >
                {loading ? 'Translating...' : `Translate to ${targetLangName}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSearchInLanguage(sourceText.trim(), activeLang);
                }}
                disabled={!sourceText.trim()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Search Wikipedia ({activeLang.toUpperCase()})
              </button>
            </div>
            {translation && (
              <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm">
                <MarkdownRenderer content={translation} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 4. VISUAL IMAGINATION MODAL (Right Nav: Visual Imagination)
// ==========================================
interface VisualImaginationModalProps extends BaseModalProps {
  aiService: AIEcosystemService;
  initialPrompt?: string;
  initialReferenceUrl?: string;
}

export const VisualImaginationModal: React.FC<VisualImaginationModalProps> = ({
  isOpen,
  onClose,
  initialPrompt,
  initialReferenceUrl
}) => {
  return (
    <VisualImaginationStudio
      isOpen={isOpen}
      onClose={onClose}
      initialPrompt={initialPrompt}
      initialReferenceUrl={initialReferenceUrl}
    />
  );
};

// ==========================================
// 5. VISION IMAGE MODAL (Right Nav: Vision Image)
// ==========================================
interface VisionImageModalProps extends BaseModalProps {
  aiService: AIEcosystemService;
  filter: SearchFilter;
  onOpenFullImageSearch: (q: string) => void;
}

export const VisionImageModal: React.FC<VisionImageModalProps> = ({
  isOpen,
  onClose,
  aiService,
  filter,
  onOpenFullImageSearch
}) => {
  const [imageQuery, setImageQuery] = useState('Hubble deep field galaxies');
  const [images, setImages] = useState<SearchResultItem[]>([]);
  const [cvMetrics, setCvMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const runImageLookup = async (qToRun: string) => {
    setLoading(true);
    try {
      const [res, cv] = await Promise.all([
        searchService.search(qToRun, filter, 'image'),
        aiService.extractCVFeatures()
      ]);
      setImages((res.results || []).slice(0, 6));
      setCvMetrics(cv);
    } catch {
      setImages([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && images.length === 0) {
      runImageLookup(imageQuery);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className={MODAL_SHELL_CLASS} role="dialog" aria-modal="true" aria-label="Vision Image Intelligence">
      <div className={MODAL_CARD_CLASS}>
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <ImageIcon className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Vision Image Explorer &amp; Feature Inspector
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Close Vision Image"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={imageQuery}
              onChange={(e) => setImageQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runImageLookup(imageQuery)}
              placeholder="Search Wikimedia Commons & Open Vision images..."
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => runImageLookup(imageQuery)}
              disabled={loading || !imageQuery.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Find Images</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullImageSearch(imageQuery);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Open Full Gallery
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {images.map((item, idx) => {
              const doc = item.document;
              return (
                <a
                  key={doc.id || idx}
                  href={doc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-900/60 hover:border-cyan-500/50 transition-colors flex flex-col"
                >
                  {doc.imageUrl ? (
                    <img
                      src={doc.imageUrl}
                      alt={doc.title}
                      className="w-full h-36 object-cover bg-slate-900"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-36 bg-slate-900 flex items-center justify-center text-slate-500">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                  <div className="p-2.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {doc.title}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </div>
                    <SemanticRelevanceScore item={item} variant="compact" />
                  </div>
                </a>
              );
            })}
          </div>

          {cvMetrics && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs flex flex-wrap items-center justify-between gap-3 font-mono tabular-nums">
              <span className="text-slate-700 dark:text-slate-300">
                CV Matrix Kernel Active · Edge Density: {Number(cvMetrics.edgeDensity ?? 0).toFixed(3)}
              </span>
              <span className="text-cyan-600 dark:text-cyan-400">
                Resolution: {cvMetrics.width ?? 0}×{cvMetrics.height ?? 0} · Histogram Bins:{' '}
                {Array.isArray(cvMetrics.colorHistogram?.r) ? cvMetrics.colorHistogram.r.length : 8}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 6. EXPLORE KNOWLEDGE MODAL (Right Nav: Explore)
// ==========================================
interface ExploreModalProps extends BaseModalProps {
  onSelectTopicSearch: (q: string) => void;
  onOpenKnowledgeGraph: () => void;
}

export const ExploreModal: React.FC<ExploreModalProps> = ({
  isOpen,
  onClose,
  onSelectTopicSearch,
  onOpenKnowledgeGraph
}) => {
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || entries.length > 0) return;
    setLoading(true);
    safeFetchJson<KnowledgeEntry[]>('/api/knowledge/base/entries', {}, 6000)
      .then((res) => {
        if (res.ok && Array.isArray(res.data)) {
          setEntries(res.data);
        }
      })
      .finally(() => setLoading(false));
  }, [isOpen, entries.length]);

  if (!isOpen) return null;

  const categories = ['All', ...Array.from(new Set(entries.map((e) => e.category)))];
  const filtered = entries.filter((e) => {
    const catOk = selectedCategory === 'All' || e.category === selectedCategory;
    const textOk =
      !filterText.trim() ||
      e.title.toLowerCase().includes(filterText.toLowerCase()) ||
      e.summary.toLowerCase().includes(filterText.toLowerCase());
    return catOk && textOk;
  });

  return (
    <div className={MODAL_SHELL_CLASS} role="dialog" aria-modal="true" aria-label="Explore Knowledge">
      <div className={MODAL_CARD_CLASS}>
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-blue-500" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Explore Structured Knowledge (NCERT · Britannica · STEM)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Close Explore"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter topics across NCERT, Physics, Math, History, CS..."
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenKnowledgeGraph();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Knowledge Graph</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs whitespace-nowrap cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
              <span>Loading indexed knowledge base...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filtered.slice(0, 14).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectTopicSearch(entry.title);
                  }}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 bg-slate-50/70 dark:bg-slate-900/60 text-left space-y-1.5 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
                      {entry.category}
                      {entry.ncertGrade ? ` · ${entry.ncertGrade}` : ''}
                    </span>
                    <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{entry.title}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{entry.summary}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 7. NEW FACTS MODAL (Right Nav: New Facts)
// ==========================================
interface NewFactsModalProps extends BaseModalProps {
  aiService: AIEcosystemService;
  filter: SearchFilter;
  onSelectSearch: (q: string, cat?: DocumentType | 'all') => void;
}

export const NewFactsModal: React.FC<NewFactsModalProps> = ({
  isOpen,
  onClose,
  aiService,
  filter,
  onSelectSearch
}) => {
  const [facts, setFacts] = useState<SearchResultItem[]>([]);
  const [claimInput, setClaimInput] = useState('Quantum error correction reduces logical qubit error rates exponentially below threshold');
  const [verification, setVerification] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadLiveFacts = async () => {
    setLoading(true);
    try {
      const res = await searchService.search(
        'latest scientific discoveries breakthroughs',
        filter,
        'research'
      );
      setFacts((res.results || []).slice(0, 8));
    } catch {
      setFacts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && facts.length === 0) {
      loadLiveFacts();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleVerifyClaim = async () => {
    if (!claimInput.trim()) return;
    try {
      const res = await aiService.verifyPardaClaim(claimInput.trim());
      setVerification(res);
    } catch {}
  };

  return (
    <div className={MODAL_SHELL_CLASS} role="dialog" aria-modal="true" aria-label="New Facts and Discoveries">
      <div className={MODAL_CARD_CLASS}>
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <Zap className="w-5 h-5 text-amber-500" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              New Facts &amp; Live Verified Discoveries
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Close New Facts"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Verify a Scientific or Factual Claim (PARDA Engine)</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={claimInput}
                onChange={(e) => setClaimInput(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleVerifyClaim}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Verify Fact
              </button>
            </div>
            {verification && (
              <div className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <div className="font-mono text-emerald-600 dark:text-emerald-400">
                  Verdict: {verification.verdict} · Score: {verification.confidenceScore ?? verification.credibilityScore ?? 0}
                </div>
                {verification.reasoning && (
                  <p className="text-slate-600 dark:text-slate-300">{verification.reasoning}</p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Latest Indexed Research &amp; OpenAlex Discoveries
            </span>
            <button
              type="button"
              onClick={loadLiveFacts}
              disabled={loading}
              className="text-xs font-mono text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
            >
              {loading ? 'Refreshing...' : 'Refresh Feed'}
            </button>
          </div>

          <div className="space-y-2.5">
            {loading && facts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">Fetching live discoveries...</div>
            ) : (
              facts.map((item, idx) => {
                const doc = item.document;
                return (
                  <div
                    key={doc.id || idx}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-slate-900 dark:text-white hover:text-cyan-500 flex items-center gap-1.5"
                      >
                        <span>{doc.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      </a>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">{doc.source}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{doc.snippet}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectSearch(doc.title, 'research');
                        }}
                        className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                      >
                        Search deeper on this discovery →
                      </button>
                      <SemanticRelevanceScore item={item} variant="compact" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

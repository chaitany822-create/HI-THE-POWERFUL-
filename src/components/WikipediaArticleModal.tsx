/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Wikipedia Full Article Reader Modal
 * Renders full extracted MediaWiki article text, sections, thumbnail,
 * related Wikipedia articles, external citations, and attribution.
 */

import React from 'react';
import { X, ExternalLink, BookOpen, Link2, Sparkles } from 'lucide-react';
import type { WikipediaFullArticle } from '../engine/connectors/sourceConnectors';

interface WikipediaArticleModalProps {
  article: WikipediaFullArticle | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  onSelectRelated: (title: string) => void;
}

export const WikipediaArticleModal: React.FC<WikipediaArticleModalProps> = ({
  article,
  isLoading,
  error,
  onClose,
  onSelectRelated
}) => {
  if (!isLoading && !error && !article) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-cyan-400 shrink-0" />
            <h2 className="text-lg font-bold text-white truncate">
              {article ? article.title : isLoading ? 'Loading Wikipedia Article…' : 'Wikipedia Reader'}
            </h2>
            {article && (
              <span className="text-xs font-mono text-slate-400 shrink-0">
                {article.lang}.wikipedia.org
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close Wikipedia reader"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isLoading && (
            <div className="space-y-3 animate-pulse">
              <div className="h-5 bg-slate-800 rounded w-1/2" />
              <div className="h-4 bg-slate-800/80 rounded w-full" />
              <div className="h-4 bg-slate-800/80 rounded w-5/6" />
              <div className="h-4 bg-slate-800/80 rounded w-4/5" />
            </div>
          )}

          {error && !isLoading && (
            <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/70 text-sm text-rose-200">
              {error}
            </div>
          )}

          {article && !isLoading && (
            <>
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                {article.thumbnailUrl && (
                  <img
                    src={article.thumbnailUrl}
                    alt={article.title}
                    referrerPolicy="no-referrer"
                    className="w-full sm:w-48 h-40 object-cover rounded-xl border border-slate-800 shrink-0 bg-slate-950"
                  />
                )}
                <div className="space-y-2 flex-1">
                  <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2 font-mono">
                    <span>Publisher: {article.attribution}</span>
                    {article.lastEdited && (
                      <>
                        <span>·</span>
                        <span>Updated {new Date(article.lastEdited).toLocaleDateString()}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>Page ID {article.pageId}</span>
                  </div>
                  <p className="text-[15px] leading-relaxed text-slate-200">{article.summary}</p>
                  <div className="pt-1">
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                    >
                      <span>Open original article on Wikipedia</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              {article.sections.length > 0 && (
                <div className="space-y-4 pt-4 border-t border-slate-800">
                  {article.sections.map((sec, idx) => (
                    <section key={idx} className="space-y-1.5">
                      <h3 className="text-base font-semibold text-white">{sec.heading}</h3>
                      <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {sec.content}
                      </p>
                    </section>
                  ))}
                </div>
              )}

              {article.relatedArticles.length > 0 && (
                <div className="pt-4 border-t border-slate-800 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Related Wikipedia Articles</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {article.relatedArticles.map((rel) => (
                      <button
                        key={rel}
                        type="button"
                        onClick={() => onSelectRelated(rel)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 hover:border-cyan-500/50 text-xs text-slate-200 hover:text-cyan-300 transition-colors cursor-pointer"
                      >
                        {rel}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {article.externalReferences.length > 0 && (
                <div className="pt-4 border-t border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>External Citations & References ({article.externalReferences.length})</span>
                  </div>
                  <ul className="space-y-1 text-xs">
                    {article.externalReferences.map((refUrl, idx) => (
                      <li key={idx} className="truncate">
                        <a
                          href={refUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:text-sky-300 hover:underline font-mono"
                        >
                          {refUrl}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

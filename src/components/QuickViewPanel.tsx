/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Inline Source Quick View Preview Panel
 */

import React from 'react';
import {
  Eye,
  X,
  ExternalLink,
  BookOpen,
  Calendar,
  User,
  Quote,
  Tag
} from 'lucide-react';
import { IndexedDocument } from '../engine/types';

interface QuickViewPanelProps {
  document: IndexedDocument;
  onClose: () => void;
  onSearchTag?: (tagQuery: string) => void;
  onOpenWikipediaArticle?: (title: string, pageId?: number, lang?: string) => void;
}

const EPISTEMIC_LABELS: Record<string, string> = {
  factual_reference: 'Encyclopedic Reference',
  peer_reviewed: 'Peer-Reviewed Paper',
  preprint: 'Scientific Preprint',
  news_report: 'News Report',
  web_page: 'Web Result',
  media_asset: 'Visual Media',
  video_media: 'Video Media',
  repository: 'HI Knowledge Index'
};

export const QuickViewPanel: React.FC<QuickViewPanelProps> = ({
  document: doc,
  onClose,
  onSearchTag,
  onOpenWikipediaArticle
}) => {
  const publisher = doc.verification?.publisher || doc.source;
  const epistemicLabel = doc.verification?.epistemicType
    ? EPISTEMIC_LABELS[doc.verification.epistemicType] || doc.verification.epistemicType
    : null;
  const formattedDate = doc.publishedAt
    ? new Date(doc.publishedAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : null;

  const fullContent = (doc.body && doc.body.trim().length > (doc.snippet || '').trim().length
    ? doc.body
    : doc.snippet || 'No extended preview excerpt is available for this source.'
  ).trim();

  return (
    <section
      aria-label={`Quick View preview of ${doc.title}`}
      className="p-5 rounded-2xl bg-white dark:bg-[#0b1120]/95 border border-cyan-500/40 dark:border-cyan-500/45 shadow-md dark:shadow-[0_0_32px_-12px_rgba(6,182,212,0.35)] space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-[11px] font-bold text-cyan-600 dark:text-cyan-400">
              <Eye className="w-3.5 h-3.5" />
              <span>Quick View</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">{publisher}</span>
            {epistemicLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{epistemicLabel}</span>
              </>
            )}
            {doc.doi && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  DOI: {doc.doi}
                </span>
              </>
            )}
          </div>

          <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
            {doc.title}
          </h2>

          <div className="text-[11px] font-mono text-slate-500 truncate max-w-2xl">
            {doc.url}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={doc.url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Open Source</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick View"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Metadata Bar */}
      {(formattedDate || doc.author || (doc.citations !== undefined && doc.citations > 0)) && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 pb-2 border-b border-slate-200 dark:border-slate-800/80">
          {formattedDate && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{formattedDate}</span>
            </span>
          )}
          {doc.author && (
            <span className="inline-flex items-center gap-1.5 truncate max-w-xs">
              <User className="w-3.5 h-3.5 text-slate-400" />
              <span>{doc.author}</span>
            </span>
          )}
          {doc.citations !== undefined && doc.citations > 0 && (
            <span className="inline-flex items-center gap-1 font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
              <Quote className="w-3 h-3" />
              <span>{doc.citations} citations</span>
            </span>
          )}
        </div>
      )}

      {/* Content Reader */}
      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <div className="flex-1 min-w-0 max-h-72 overflow-y-auto pr-1 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
          {fullContent}
        </div>
        {doc.imageUrl && (
          <img
            src={doc.imageUrl}
            alt={doc.imageAlt || doc.title}
            referrerPolicy="no-referrer"
            className="w-full sm:w-40 h-32 object-cover rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 shrink-0"
          />
        )}
      </div>

      {/* Verification Note + Entity Pivots */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {doc.entities && doc.entities.length > 0 && onSearchTag && (
            <>
              <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 mr-1">
                <Tag className="w-3 h-3" />
                Topics:
              </span>
              {doc.entities.slice(0, 6).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSearchTag(tag)}
                  className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/15 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
                >
                  {tag}
                </button>
              ))}
            </>
          )}
        </div>

        {doc.type === 'wikipedia' && onOpenWikipediaArticle && (
          <button
            type="button"
            onClick={() =>
              onOpenWikipediaArticle(
                doc.title,
                doc.wikipediaMeta?.pageId,
                doc.wikipediaMeta?.lang || 'en'
              )
            }
            className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1.5 font-medium cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Open Full Wikipedia Reader</span>
          </button>
        )}
      </div>
    </section>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI SEARCH ENGINE 3.0 — Search Result Card with Bookmark, Share, Tag Pivot & Signal Verification
 */

import React, { useState } from 'react';
import {
  ExternalLink,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  BookOpen,
  Bookmark,
  Share2,
  Check,
  Search,
  Eye
} from 'lucide-react';
import { IndexedDocument, SearchResultItem } from '../engine/types';
import { getSemanticRelevanceConfidencePercent } from '../engine/ranking/ranker';
import { SemanticRelevanceScore } from './SemanticRelevanceScore';

interface ResultItemProps {
  item: SearchResultItem;
  rankIndex: number;
  isBookmarked?: boolean;
  isQuickViewed?: boolean;
  onQuickView?: (doc: IndexedDocument) => void;
  onToggleBookmark?: (item: SearchResultItem) => void;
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

export const ResultItem: React.FC<ResultItemProps> = ({
  item,
  rankIndex,
  isBookmarked = false,
  isQuickViewed = false,
  onQuickView,
  onToggleBookmark,
  onSearchTag,
  onOpenWikipediaArticle
}) => {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const doc = item.document;

  const formattedDate = doc.publishedAt
    ? new Date(doc.publishedAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : null;

  const publisher = doc.verification?.publisher || doc.source;
  const epistemicLabel = doc.verification?.epistemicType
    ? EPISTEMIC_LABELS[doc.verification.epistemicType] || doc.verification.epistemicType
    : null;

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: doc.title, url: doc.url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(doc.url);
      }
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      try {
        await navigator.clipboard.writeText(doc.url);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 1800);
      } catch {}
    }
  };

  return (
    <article
      style={{ animationDelay: `${Math.min(rankIndex * 40, 280)}ms` }}
      className="hydrogen-stagger py-4 border-b border-slate-200 dark:border-slate-800/80 last:border-b-0"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          {/* Source Category, Verification & Canonical URL */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-semibold text-slate-800 dark:text-slate-200">{publisher}</span>
              {epistemicLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{epistemicLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-md font-mono text-[11px] text-slate-500">{doc.url}</span>
              {doc.citations !== undefined && doc.citations > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-cyan-600 dark:text-cyan-400 font-mono text-[11px] tabular-nums">
                    {doc.citations} citations
                  </span>
                </>
              )}
            </div>
            <SemanticRelevanceScore item={item} />
          </div>

          {/* Title */}
          <h3 className="text-lg font-semibold text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 transition-colors">
            <a
              href={doc.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 group"
            >
              <span className="group-hover:underline underline-offset-2">{doc.title}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 shrink-0" />
            </a>
          </h3>

          {/* Highlights / Snippet */}
          <div className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {item.matchedHighlights && item.matchedHighlights.length > 0 ? (
              item.matchedHighlights.map((hl, i) => (
                <p key={i} className="mb-1">
                  {hl}
                </p>
              ))
            ) : (
              <p>{doc.snippet || doc.body.slice(0, 220)}</p>
            )}
          </div>

          {/* Clickable Entity / Related Tags */}
          {doc.entities && doc.entities.length > 0 && onSearchTag && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {doc.entities.slice(0, 4).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSearchTag(tag)}
                  className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 hover:bg-cyan-500/15 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
                >
                  {tag}
                </button>
              ))}
            </div>
          )}

          {/* Metadata & Card Actions Row */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            {formattedDate && (
              <>
                <span className="tabular-nums">{formattedDate}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {doc.author && (
              <>
                <span className="truncate max-w-[200px]">By {doc.author}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-mono text-[11px] tabular-nums">
              Rank <span className="text-cyan-600 dark:text-cyan-300 font-semibold">{item.score}</span>
            </span>

            {onQuickView && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onQuickView(doc)}
                  className={`inline-flex items-center gap-1 font-medium cursor-pointer transition-colors ${
                    isQuickViewed
                      ? 'text-cyan-600 dark:text-cyan-400 font-semibold'
                      : 'hover:text-cyan-600 dark:hover:text-cyan-300'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Quick View</span>
                </button>
              </>
            )}

            {doc.type === 'wikipedia' && onOpenWikipediaArticle && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    onOpenWikipediaArticle(
                      doc.title,
                      doc.wikipediaMeta?.pageId,
                      doc.wikipediaMeta?.lang || 'en'
                    )
                  }
                  className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 font-medium cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Full Article</span>
                </button>
              </>
            )}

            {onToggleBookmark && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onToggleBookmark(item)}
                  className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    isBookmarked
                      ? 'text-cyan-600 dark:text-cyan-400 font-semibold'
                      : 'hover:text-cyan-600 dark:hover:text-cyan-300'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                  <span>{isBookmarked ? 'Saved' : 'Save'}</span>
                </button>
              </>
            )}

            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1 hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">Link Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </>
              )}
            </button>

            {onSearchTag && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onSearchTag(doc.title)}
                  className="inline-flex items-center gap-1 hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  <span>Similar</span>
                </button>
              </>
            )}

            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setShowBreakdown(!showBreakdown)}
              className="hover:text-cyan-600 dark:hover:text-cyan-300 inline-flex items-center gap-1 transition-colors cursor-pointer text-[11px] font-mono"
            >
              <span>Signals</span>
              {showBreakdown ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {item.isOutdated && (
              <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1 text-[11px] font-mono">
                <AlertCircle className="w-3 h-3" /> Outdated
              </span>
            )}
          </div>
        </div>

        {/* Optional Thumbnail */}
        {doc.imageUrl && doc.type !== 'image' && (
          <img
            src={doc.imageUrl}
            alt={doc.imageAlt || doc.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="hidden sm:block w-24 h-20 object-cover rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 shrink-0 mt-1"
          />
        )}
      </div>

      {/* Expandable Multi-Signal Verification Breakdown */}
      {showBreakdown && (
        <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-2.5">
          {doc.verification?.factVsOpinionNote && (
            <div className="text-slate-700 dark:text-slate-300 text-[11px] pb-2 border-b border-slate-200 dark:border-slate-800/80">
              <span className="text-slate-500 font-semibold uppercase tracking-wider mr-1.5">Verification:</span>
              {doc.verification.factVsOpinionNote}
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-[11px] tabular-nums">
            <div className="p-1.5 bg-white dark:bg-slate-950/60 rounded border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-400 block text-[10px]">Semantic Relevance</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {getSemanticRelevanceConfidencePercent(item)}%
              </span>
            </div>
            <div className="p-1.5 bg-white dark:bg-slate-950/60 rounded border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-400 block text-[10px]">BM25 TF-IDF</span>
              <span className="text-cyan-600 dark:text-cyan-400 font-medium">{item.rankingBreakdown.bm25Score}</span>
            </div>
            <div className="p-1.5 bg-white dark:bg-slate-950/60 rounded border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-400 block text-[10px]">Vector Cosine</span>
              <span className="text-sky-600 dark:text-sky-400 font-medium">{item.rankingBreakdown.semanticScore}</span>
            </div>
            <div className="p-1.5 bg-white dark:bg-slate-950/60 rounded border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-400 block text-[10px]">Authority</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">{item.rankingBreakdown.authorityScore}</span>
            </div>
            <div className="p-1.5 bg-white dark:bg-slate-950/60 rounded border border-slate-200 dark:border-slate-800/60">
              <span className="text-slate-400 block text-[10px]">Freshness Decay</span>
              <span className="text-amber-600 dark:text-amber-400 font-medium">{item.rankingBreakdown.freshnessScore}</span>
            </div>
          </div>
        </div>
      )}
    </article>
  );
};

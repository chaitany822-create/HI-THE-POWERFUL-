/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Academic & Research Literature View
 */

import React, { useState } from 'react';
import { ExternalLink, Quote, ChevronDown, ChevronUp, Eye } from 'lucide-react';
import { IndexedDocument, SearchResultItem } from '../engine/types';
import { SemanticRelevanceScore } from './SemanticRelevanceScore';

interface AcademicResultsProps {
  items: SearchResultItem[];
  onQuickView?: (doc: IndexedDocument) => void;
  activePreviewId?: string | null;
}

export const AcademicResults: React.FC<AcademicResultsProps> = ({
  items,
  onQuickView,
  activePreviewId
}) => {
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="py-12 text-center text-slate-400">
        No peer-reviewed publications or academic preprints found.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((item, idx) => {
        const doc = item.document;
        const isExpanded = expandedDocId === doc.id;
        const pubYear = doc.publishedAt ? new Date(doc.publishedAt).getFullYear() : 2024;

        return (
          <article
            key={doc.id || idx}
            className="p-4 bg-slate-900/70 border border-slate-800 rounded-xl hover:border-slate-700 transition-colors"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="text-cyan-400 font-semibold">{doc.source}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{pubYear}</span>
                  {doc.citations !== undefined && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="font-mono text-emerald-400 flex items-center gap-1">
                        <Quote className="w-3 h-3" />
                        {doc.citations} citations
                      </span>
                    </>
                  )}
                </div>

                <h3 className="text-base font-semibold text-slate-100 hover:text-cyan-300 transition-colors">
                  <a href={doc.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5">
                    <span>{doc.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </a>
                </h3>

                {doc.author && (
                  <div className="text-xs text-slate-400">
                    Authors: <span className="text-slate-300">{doc.author}</span>
                  </div>
                )}
              </div>

              {doc.doi && (
                <a
                  href={`https://doi.org/${doc.doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-[11px] rounded border border-slate-700 transition-colors shrink-0"
                >
                  DOI: {doc.doi.slice(0, 16)}...
                </a>
              )}
            </div>

            {/* Abstract */}
            <div className="mt-3 text-sm text-slate-300 leading-relaxed">
              <p>
                {isExpanded ? doc.body : doc.snippet || doc.body.slice(0, 240) + '...'}
              </p>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-500 font-mono text-[11px]">
                <SemanticRelevanceScore item={item} />
                <span>Rank: {item.score}</span>
                <span>·</span>
                <span>Authority: {doc.authorityScore}</span>
              </div>

              <div className="flex items-center gap-3">
                {onQuickView && (
                  <button
                    type="button"
                    onClick={() => onQuickView(doc)}
                    className={`inline-flex items-center gap-1 cursor-pointer font-medium transition-colors ${
                      activePreviewId === doc.id
                        ? 'text-cyan-300 font-semibold'
                        : 'text-slate-300 hover:text-cyan-300'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Quick View</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                  className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer font-medium"
                >
                  <span>{isExpanded ? 'Collapse Abstract' : 'Read Full Overview'}</span>
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};

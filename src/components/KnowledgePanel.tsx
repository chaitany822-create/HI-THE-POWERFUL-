/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Entity Knowledge Panel Component
 */

import React from 'react';
import { ExternalLink, Compass } from 'lucide-react';
import { KnowledgeNode } from '../engine/types';

interface KnowledgePanelProps {
  entity: KnowledgeNode;
  onSelectEntity?: (name: string) => void;
}

export const KnowledgePanel: React.FC<KnowledgePanelProps> = ({
  entity,
  onSelectEntity
}) => {
  return (
    <aside className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 mb-6 shadow-sm">
      <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-800">
        <div>
          <div className="text-xs font-mono font-medium text-cyan-400 uppercase tracking-wider">
            {entity.category}
          </div>
          <h3 className="text-xl font-bold text-slate-100 tracking-tight mt-0.5">
            {entity.name}
          </h3>
        </div>

        {entity.wikiUrl && (
          <a
            href={entity.wikiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title="View on Wikipedia"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        )}
      </div>

      {/* Image if present */}
      {entity.imageUrl && (
        <div className="my-3 rounded-lg overflow-hidden border border-slate-800 aspect-video bg-slate-950">
          <img
            src={entity.imageUrl}
            alt={entity.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Description */}
      <p className="text-sm text-slate-300 leading-relaxed mt-3">
        {entity.description}
      </p>

      {/* Attributes Table */}
      {entity.attributes && Object.keys(entity.attributes).length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-800 space-y-2">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            Attributes & Specifications
          </div>
          <dl className="grid grid-cols-1 gap-2 text-xs">
            {Object.entries(entity.attributes).map(([key, val], idx) => (
              <div key={idx} className="flex flex-col sm:flex-row sm:items-baseline justify-between py-1 border-b border-slate-800/40 gap-1">
                <dt className="text-slate-400 font-medium shrink-0 pr-2">{key}</dt>
                <dd className="text-slate-200 text-right sm:text-right font-mono text-[11px] truncate">
                  {Array.isArray(val) ? val.join(', ') : String(val)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Aliases */}
      {entity.aliases && entity.aliases.length > 0 && (
        <div className="mt-3 pt-2 text-xs text-slate-500">
          <span className="font-medium text-slate-400">Also known as: </span>
          <span>{entity.aliases.join(', ')}</span>
        </div>
      )}
    </aside>
  );
};

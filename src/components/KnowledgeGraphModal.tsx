/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Entity-Based Knowledge Graph Visualizer Modal
 */

import React, { useState, useEffect } from 'react';
import { X, Compass, ArrowRight, Share2, Search, ExternalLink } from 'lucide-react';
import { searchService } from '../services/searchService';
import { KnowledgeNode, KnowledgeEdge } from '../engine/types';
import { globalKnowledgeGraph } from '../engine/knowledge/knowledgeGraph';

interface KnowledgeGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectEntityQuery?: (q: string) => void;
}

export const KnowledgeGraphModal: React.FC<KnowledgeGraphModalProps> = ({
  isOpen,
  onClose,
  onSelectEntityQuery
}) => {
  const [nodes, setNodes] = useState<KnowledgeNode[]>([]);
  const [selectedNode, setSelectedNode] = useState<KnowledgeNode | null>(null);
  const [fromQuery, setFromQuery] = useState('Physics');
  const [toQuery, setToQuery] = useState('Biology');
  const [discoveredPath, setDiscoveredPath] = useState<any>(null);

  useEffect(() => {
    if (isOpen) {
      const all = globalKnowledgeGraph.getAllNodes();
      setNodes(all);
      if (all.length > 0 && !selectedNode) {
        setSelectedNode(all[0]);
      }
      handleFindPath();
    }
  }, [isOpen]);

  const handleFindPath = () => {
    const res = globalKnowledgeGraph.findConnectionPath(fromQuery, toQuery);
    setDiscoveredPath(res);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 flex items-center justify-center text-sky-400">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                HI Entity Knowledge Graph
              </h2>
              <p className="text-xs text-slate-400">
                Cross-domain semantic entities, taxonomies, events, and relationship graph traversal
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          {/* Path Finding Explorer */}
          <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Multi-Hop Relationship Path Finder</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[140px]">
                <label className="text-[11px] text-slate-400 block mb-1">Entity A</label>
                <input
                  type="text"
                  value={fromQuery}
                  onChange={(e) => setFromQuery(e.target.value)}
                  placeholder="e.g. Physics"
                  className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="pt-4 text-slate-500">↔</div>

              <div className="flex-1 min-w-[140px]">
                <label className="text-[11px] text-slate-400 block mb-1">Entity B</label>
                <input
                  type="text"
                  value={toQuery}
                  onChange={(e) => setToQuery(e.target.value)}
                  placeholder="e.g. Biology"
                  className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="pt-4">
                <button
                  onClick={handleFindPath}
                  className="px-3.5 py-1.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs rounded transition-colors cursor-pointer"
                >
                  Traverse Graph
                </button>
              </div>
            </div>

            {discoveredPath && discoveredPath.path && (
              <div className="mt-3 p-3 bg-slate-900/90 rounded-lg border border-slate-800 text-xs">
                <div className="font-semibold text-emerald-400 mb-1.5">
                  Shortest Connection: {discoveredPath.connectingTheme}
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                  {discoveredPath.path.map((node: KnowledgeNode, idx: number) => (
                    <React.Fragment key={node.id}>
                      <span className="px-2 py-0.5 bg-slate-800 border border-slate-700 text-slate-200 rounded font-medium whitespace-nowrap">
                        {node.name}
                      </span>
                      {idx < discoveredPath.path.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Node Grid & Detail Split */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Entity List */}
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Knowledge Nodes ({nodes.length})
              </div>
              {nodes.map((node) => (
                <button
                  key={node.id}
                  onClick={() => setSelectedNode(node)}
                  className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                    selectedNode?.id === node.id
                      ? 'bg-sky-950/40 border-sky-500/50 text-sky-200'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="font-medium truncate">{node.name}</div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5 uppercase">
                    {node.category}
                  </div>
                </button>
              ))}
            </div>

            {/* Selected Node Details */}
            <div className="md:col-span-2 p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-3">
              {selectedNode ? (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-sky-400">
                        {selectedNode.category}
                      </span>
                      <h3 className="text-lg font-bold text-slate-100">{selectedNode.name}</h3>
                    </div>

                    <div className="flex items-center gap-2">
                      {onSelectEntityQuery && (
                        <button
                          onClick={() => {
                            onSelectEntityQuery(selectedNode.name);
                            onClose();
                          }}
                          className="px-2.5 py-1 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs rounded transition-colors cursor-pointer"
                        >
                          Search Entity
                        </button>
                      )}
                      {selectedNode.wikiUrl && (
                        <a
                          href={selectedNode.wikiUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 text-slate-400 hover:text-slate-200 rounded"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {selectedNode.description}
                  </p>

                  {/* Attributes */}
                  {selectedNode.attributes && (
                    <div className="pt-2 border-t border-slate-800">
                      <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                        Structured Attributes
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 text-xs font-mono">
                        {Object.entries(selectedNode.attributes).map(([k, v], idx) => (
                          <div key={idx} className="flex justify-between py-0.5 border-b border-slate-800/40 text-[11px]">
                            <span className="text-slate-400">{k}</span>
                            <span className="text-slate-200 text-right truncate max-w-[280px]">
                              {Array.isArray(v) ? v.join(', ') : String(v)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Adjacent Nodes */}
                  <div className="pt-2 border-t border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                      Connected Relationships
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {globalKnowledgeGraph.getAdjacentNodes(selectedNode.id).map((adj, idx) => (
                        <button
                          key={idx}
                          onClick={() => setSelectedNode(adj.node)}
                          className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-[11px] text-slate-300 transition-colors cursor-pointer"
                        >
                          <span className="text-sky-400 mr-1 font-mono">[{adj.relation}]</span>
                          <span>{adj.node.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center text-slate-500 py-8 text-xs">
                  Select an entity node to inspect its attributes and edges.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

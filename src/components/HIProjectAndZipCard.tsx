/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Shared Project Repository & Gemini ZIP Archive Attachment Card
 */

import React, { useState } from 'react';
import { Archive, CheckCircle2, Download, FileCode, FolderGit2, Loader2, Terminal } from 'lucide-react';

export interface ExtractedProjectMeta {
  projectId: string;
  name: string;
  version: number;
  fileCount: number;
  totalBytes: number;
  addedPaths?: string[];
  updatedPaths?: string[];
  unchangedPaths?: string[];
  files?: Array<{
    path: string;
    language: string;
    sizeBytes: number;
    sha256: string;
    version: number;
  }>;
}

export interface ZipArchiveAttachmentMeta {
  archiveId: string;
  filename: string;
  downloadUrl: string;
  projectId: string;
  projectName: string;
  version: number;
  sizeBytes: number;
  archiveSha256: string;
  fileCount: number;
  includedPaths: string[];
  integrityVerified: boolean;
  geminiModel: string;
  createdAt: string;
}

interface HIProjectAndZipCardProps {
  extractedProject?: ExtractedProjectMeta;
  zipArchiveAttachment?: ZipArchiveAttachmentMeta;
  onTriggerZip?: (projectId: string) => void;
  disableActions?: boolean;
}

export const HIProjectAndZipCard: React.FC<HIProjectAndZipCardProps> = ({
  extractedProject,
  zipArchiveAttachment,
  onTriggerZip,
  disableActions = false
}) => {
  const [sourcePreview, setSourcePreview] = useState<string | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);

  const handleInspectExactSource = async (projectId: string) => {
    if (sourcePreview !== null) {
      setSourcePreview(null);
      return;
    }
    setLoadingSource(true);
    setSourceError(null);
    try {
      const res = await fetch(`/api/hi-repo/projects/${encodeURIComponent(projectId)}/source`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Unable to retrieve stored source code');
      setSourcePreview(String(data.printedOutput || ''));
    } catch (err: any) {
      setSourceError(err?.message || 'Source retrieval failed');
    } finally {
      setLoadingSource(false);
    }
  };

  if (!extractedProject && !zipArchiveAttachment) return null;

  return (
    <div className="space-y-2.5 text-left">
      {extractedProject && (
        <div className="rounded-xl border border-cyan-500/30 bg-slate-950/90 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FolderGit2 className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {extractedProject.name} · v{extractedProject.version}
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {extractedProject.projectId} · {extractedProject.fileCount} files ·{' '}
                  {extractedProject.totalBytes.toLocaleString()} bytes
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleInspectExactSource(extractedProject.projectId)}
                disabled={loadingSource}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                {loadingSource ? (
                  <Loader2 className="w-3 h-3 animate-spin text-cyan-400" />
                ) : (
                  <Terminal className="w-3 h-3 text-cyan-400" />
                )}
                <span>{sourcePreview !== null ? 'Hide Source' : 'Inspect Stored Source'}</span>
              </button>

              {onTriggerZip && (
                <button
                  type="button"
                  disabled={disableActions}
                  onClick={() => onTriggerZip(extractedProject.projectId)}
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 disabled:opacity-40 text-cyan-200 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Archive className="w-3 h-3" />
                  <span>Package .zip</span>
                </button>
              )}
            </div>
          </div>

          {extractedProject.files && extractedProject.files.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {extractedProject.files.map((f) => (
                <span
                  key={f.path}
                  className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 inline-flex items-center gap-1"
                >
                  <FileCode className="w-3 h-3 text-sky-400" />
                  <span>{f.path}</span>
                </span>
              ))}
            </div>
          )}

          {sourceError && <p className="text-xs text-rose-300">{sourceError}</p>}

          {sourcePreview !== null && (
            <pre className="max-h-64 overflow-auto rounded-lg bg-black/80 border border-slate-800 p-3 text-[11px] font-mono text-slate-200 whitespace-pre-wrap break-words">
              {sourcePreview}
            </pre>
          )}
        </div>
      )}

      {zipArchiveAttachment && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Archive className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {zipArchiveAttachment.filename}
                </div>
                <div className="text-[11px] font-mono text-slate-300">
                  {zipArchiveAttachment.fileCount} files ·{' '}
                  {zipArchiveAttachment.sizeBytes.toLocaleString()} bytes · v{zipArchiveAttachment.version}
                </div>
                <div className="text-[10px] font-mono text-emerald-300/90 inline-flex items-center gap-1 mt-0.5">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>SHA-256: {zipArchiveAttachment.archiveSha256.slice(0, 24)}…</span>
                </div>
              </div>
            </div>

            <a
              href={zipArchiveAttachment.downloadUrl}
              download={zipArchiveAttachment.filename}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .zip</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
};

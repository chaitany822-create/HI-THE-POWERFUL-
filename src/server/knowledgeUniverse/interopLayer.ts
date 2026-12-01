/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Knowledge Architecture — Controlled Interoperability Layer (HI-INTEROP)
 *
 * Strictly connects System A (HI-UEO) and System B (HI-UKA) WITHOUT merging their
 * repositories, taxonomies, record IDs, or inverted indexes.
 *
 * Root directory on disk: HI/INTEROP/
 *   - bridges.jsonl
 *   - shared_foundations.json
 *   - interop_manifest.json
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  InteropBridgeLink,
  InteropRelationType,
  UniversalKnowledgeRecord
} from './universalTypes';
import type { UniversalKnowledgeRepository } from './universalRepository';

export const INTEROP_ROOT = path.resolve(process.cwd(), 'HI', 'INTEROP');

export interface InteropSummaryReport {
  generatedAt: string;
  storageRoot: string;
  totalBridges: number;
  verifiedValidBridges: number;
  brokenBridges: number;
  sharedFoundationsCount: number;
  relationTypeDistribution: Record<string, number>;
  sampleBridges: InteropBridgeLink[];
}

export interface SharedFoundationDefinition {
  foundationId: string;
  title: string;
  sharedVocabularyTerms: string[];
  ueoAnchorRecordIds: string[];
  ukaAnchorRecordIds: string[];
  description: string;
}

function sha256Short(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 12).toUpperCase();
}

export class ControlledInteropLayer {
  private readonly rootDir: string;
  private bridges: Map<string, InteropBridgeLink> = new Map();
  private sharedFoundations: SharedFoundationDefinition[] = [];

  constructor(rootDir = INTEROP_ROOT) {
    this.rootDir = rootDir;
    fs.mkdirSync(this.rootDir, { recursive: true });
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    const bridgesFile = path.join(this.rootDir, 'bridges.jsonl');
    if (fs.existsSync(bridgesFile)) {
      const lines = fs.readFileSync(bridgesFile, 'utf8').split('\n').filter((l) => l.trim());
      for (const l of lines) {
        try {
          const link = JSON.parse(l) as InteropBridgeLink;
          if (link.ueoRecordId?.startsWith('UEO-') && link.ukaRecordId?.startsWith('UKA-')) {
            this.bridges.set(link.bridgeId, link);
          }
        } catch {}
      }
    }

    const sfFile = path.join(this.rootDir, 'shared_foundations.json');
    if (fs.existsSync(sfFile)) {
      try {
        this.sharedFoundations = JSON.parse(fs.readFileSync(sfFile, 'utf8')) as SharedFoundationDefinition[];
      } catch {}
    }
  }

  private persistAll(): void {
    const tmpB = path.join(this.rootDir, 'bridges.jsonl.tmp');
    const finalB = path.join(this.rootDir, 'bridges.jsonl');
    const body =
      Array.from(this.bridges.values())
        .map((b) => JSON.stringify(b))
        .join('\n') + (this.bridges.size > 0 ? '\n' : '');
    fs.writeFileSync(tmpB, body, 'utf8');
    fs.renameSync(tmpB, finalB);

    const sfTmp = path.join(this.rootDir, 'shared_foundations.json.tmp');
    const sfFinal = path.join(this.rootDir, 'shared_foundations.json');
    fs.writeFileSync(sfTmp, JSON.stringify(this.sharedFoundations, null, 2), 'utf8');
    fs.renameSync(sfTmp, sfFinal);

    const manTmp = path.join(this.rootDir, 'interop_manifest.json.tmp');
    const manFinal = path.join(this.rootDir, 'interop_manifest.json');
    fs.writeFileSync(
      manTmp,
      JSON.stringify(
        {
          layer: 'HI-INTEROP',
          updatedAt: new Date().toISOString(),
          antiMergePolicy: 'Strictly forbidden to merge HI-UEO and HI-UKA shards, taxonomies, or IDs.',
          totalBridges: this.bridges.size,
          sharedFoundationsCount: this.sharedFoundations.length
        },
        null,
        2
      ),
      'utf8'
    );
    fs.renameSync(manTmp, manFinal);
  }

  /**
   * Registers a verified cross-system link strictly referencing an existing UEO-... record
   * and an existing UKA-... record. Refuses intra-repo links or fabricated references.
   */
  public registerBridge(params: {
    ueoRepo: UniversalKnowledgeRepository;
    ukaRepo: UniversalKnowledgeRepository;
    ueoRecordId: string;
    ukaRecordId: string;
    relationType: InteropRelationType['type'];
    semanticDirection?: InteropBridgeLink['semanticDirection'];
    rationale: string;
    sharedConcepts?: string[];
    provenanceNote: string;
    confidenceScore?: number;
  }): { linked: boolean; bridge?: InteropBridgeLink; reason?: string } {
    if (!params.ueoRecordId.startsWith('UEO-') || !params.ukaRecordId.startsWith('UKA-')) {
      return {
        linked: false,
        reason: 'Bridge rejected: ueoRecordId must start with UEO- and ukaRecordId must start with UKA-.'
      };
    }

    const ueoRec = params.ueoRepo.getRecordById(params.ueoRecordId);
    const ukaRec = params.ukaRepo.getRecordById(params.ukaRecordId);
    if (!ueoRec || !ukaRec) {
      return {
        linked: false,
        reason: `Bridge rejected: missing endpoint record (UEO exists=${Boolean(ueoRec)}, UKA exists=${Boolean(ukaRec)}).`
      };
    }

    const bridgeKey = `${ueoRec.recordId}::${params.relationType}::${ukaRec.recordId}`;
    const bridgeId = `HI-BRIDGE-${sha256Short(bridgeKey)}`;
    const link: InteropBridgeLink = {
      bridgeId,
      ueoRecordId: ueoRec.recordId,
      ueoRecordName: ueoRec.exactName,
      ukaRecordId: ukaRec.recordId,
      ukaRecordName: ukaRec.exactName,
      relationType: params.relationType,
      semanticDirection: params.semanticDirection || 'bidirectional',
      rationale: params.rationale.trim(),
      sharedConcepts: Array.from(new Set(params.sharedConcepts || [])),
      provenanceNote: params.provenanceNote.trim(),
      confidenceScore: Math.min(1, Math.max(0.1, Number((params.confidenceScore ?? 0.9).toFixed(3)))),
      createdAt: this.bridges.get(bridgeId)?.createdAt || new Date().toISOString()
    };

    this.bridges.set(bridgeId, link);
    this.persistAll();
    return { linked: true, bridge: link };
  }

  public registerSharedFoundations(list: SharedFoundationDefinition[]): void {
    const byId = new Map(this.sharedFoundations.map((s) => [s.foundationId, s]));
    for (const item of list) {
      byId.set(item.foundationId, item);
    }
    this.sharedFoundations = Array.from(byId.values());
    this.persistAll();
  }

  public getAllBridges(): InteropBridgeLink[] {
    return Array.from(this.bridges.values());
  }

  public getSharedFoundations(): SharedFoundationDefinition[] {
    return [...this.sharedFoundations];
  }

  /**
   * Cross-disciplinary discovery traversal starting from either a UEO-... or UKA-... recordId.
   */
  public discoverCrossDomainConnections(params: {
    recordId: string;
    ueoRepo: UniversalKnowledgeRepository;
    ukaRepo: UniversalKnowledgeRepository;
  }): {
    sourceRepository: 'HI-UEO' | 'HI-UKA' | 'UNKNOWN';
    sourceRecord: UniversalKnowledgeRecord | null;
    connectedBridges: Array<{
      bridge: InteropBridgeLink;
      counterpartRecord: UniversalKnowledgeRecord | null;
    }>;
  } {
    const isUeo = params.recordId.startsWith('UEO-');
    const isUka = params.recordId.startsWith('UKA-');
    if (!isUeo && !isUka) {
      return { sourceRepository: 'UNKNOWN', sourceRecord: null, connectedBridges: [] };
    }

    const sourceRecord = isUeo
      ? params.ueoRepo.getRecordById(params.recordId)
      : params.ukaRepo.getRecordById(params.recordId);

    const matching = Array.from(this.bridges.values()).filter((b) =>
      isUeo ? b.ueoRecordId === params.recordId : b.ukaRecordId === params.recordId
    );

    const connectedBridges = matching.map((bridge) => ({
      bridge,
      counterpartRecord: isUeo
        ? params.ukaRepo.getRecordById(bridge.ukaRecordId)
        : params.ueoRepo.getRecordById(bridge.ueoRecordId)
    }));

    return {
      sourceRepository: isUeo ? 'HI-UEO' : 'HI-UKA',
      sourceRecord,
      connectedBridges
    };
  }

  public auditInteropIntegrity(
    ueoRepo: UniversalKnowledgeRepository,
    ukaRepo: UniversalKnowledgeRepository
  ): InteropSummaryReport {
    const all = Array.from(this.bridges.values());
    let valid = 0;
    let broken = 0;
    const dist: Record<string, number> = {};

    for (const b of all) {
      dist[b.relationType] = (dist[b.relationType] || 0) + 1;
      const uOk = Boolean(ueoRepo.getRecordById(b.ueoRecordId));
      const kOk = Boolean(ukaRepo.getRecordById(b.ukaRecordId));
      if (uOk && kOk) valid++;
      else broken++;
    }

    return {
      generatedAt: new Date().toISOString(),
      storageRoot: path.relative(process.cwd(), this.rootDir),
      totalBridges: all.length,
      verifiedValidBridges: valid,
      brokenBridges: broken,
      sharedFoundationsCount: this.sharedFoundations.length,
      relationTypeDistribution: dist,
      sampleBridges: all.slice(0, 12)
    };
  }
}

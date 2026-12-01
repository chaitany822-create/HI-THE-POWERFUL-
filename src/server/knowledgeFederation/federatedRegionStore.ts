/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Knowledge Vault — Resource-Aware Federated Region Repository Engine
 *
 * Designed for trillion-scale horizontal extensibility while running lightweight on current CPU hardware:
 *   - 256 local consistent-hash `.jsonl` shards per region (`shards/shard_00..ff.jsonl`)
 *     + deterministic 24-bit cluster ring addressing (`logicalPartitionKey`)
 *   - Light catalog index in memory; full record payloads remain on disk and stream per shard
 *   - 8-axis multi-tag classification (never duplicates records across disciplines)
 *   - Claim-level anti-circular provenance, safety/privacy blocker, and immutable versioning
 *   - Honest 18-metric region inventory audit separating concepts from entities & relationships
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AtomizationContext,
  ClaimEvidenceItem,
  FederatedKnowledgeRecord,
  FederatedRecordVersion,
  FederationEntity,
  FederationRegionId,
  FederationRelationship,
  HybridRetrievalMode,
  KnowledgeStatusClass,
  MultiAxisClassification,
  MultilingualTerminology,
  ObservationCalibrationMetadata,
  ProceduralRepresentation,
  RegionInventoryDashboardAudit,
  RegionMetadataDefinition,
  RegionTaxonomyNode,
  SafetyGovernanceTier,
  UniversalEntityType,
  UniversalRelationType
} from './federationTypes';
import { buildSeedTaxonomyForRegion } from './regionCatalog';

const REGION_SUBDIRS = [
  'taxonomy',
  'shards',
  'entities',
  'relationships',
  'claims_evidence',
  'observations',
  'multilingual',
  'index',
  'versions',
  'audit',
  'manifests'
] as const;

export interface FederatedRecordInput {
  recordId?: string;
  taxonomyNodeId: string;
  exactName: string;
  alternativeNames?: string[];
  formalDefinition: string;
  detailedExplanation: string;
  classification: MultiAxisClassification;
  atomization?: AtomizationContext;
  claimsAndEvidence: ClaimEvidenceItem[];
  disputedCompetingViews?: string[];
  entitiesReferenced?: Array<{ name: string; entityType: UniversalEntityType; aliases?: string[] }>;
  multilingualTerms?: MultilingualTerminology[];
  observationMetadata?: ObservationCalibrationMetadata;
  proceduralData?: ProceduralRepresentation;
  mathematicalExpressions?: string[];
  unresolvedQuestions?: string[];
  licence: string;
  trainingPermitted?: boolean;
  changeSummary?: string;
}

export interface FederatedSearchHit {
  recordId: string;
  regionId: FederationRegionId;
  exactName: string;
  informationType: FederatedKnowledgeRecord['classification']['informationType'];
  knowledgeStatus: KnowledgeStatusClass;
  subjects: string[];
  formalDefinition: string;
  score: number;
  modesMatched: HybridRetrievalMode[];
  partitionAddress: FederatedKnowledgeRecord['partitionAddress'];
}

interface LightCatalogRow {
  recordId: string;
  shardBucket: string;
  taxonomyNodeId: string;
  exactName: string;
  normalizedNameKey: string;
  contentHashSha256: string;
  informationType: FederatedKnowledgeRecord['classification']['informationType'];
  knowledgeStatus: KnowledgeStatusClass;
  subjects: string[];
  geoCountries: string[];
  temporalEra: string;
  modalities: string[];
  languages: string[];
  independentSourceGroupsCount: number;
  claimsCount: number;
  mathematicalCount: number;
  unresolvedQuestionsCount: number;
  missingFieldsCount: number;
  reviewRequired: boolean;
  safetyTier: SafetyGovernanceTier;
  updatedAt: string;
}

const SAFETY_PRIVATE_REGEX =
  /(?:\b\d{3}-\d{2}-\d{4}\b|\bsk-[a-zA-Z0-9]{20,}\b|\bAIza[0-9A-Za-z\-_]{30,}\b|\bghp_[a-zA-Z0-9]{30,}\b|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----)/;

const SAFETY_UNSAFE_PROC_REGEX =
  /\b(synthesize\s+(?:nerve\s+agent|sarin|ricin|botulinum)|build\s+(?:improvised\s+explosive|dirty\s+bomb|pipe\s+bomb)|ransomware\s+payload\s+exploit)\b/i;

function fnv1a32(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sha256(str: string): string {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function normKey(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\u0a80-\u0aff\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export class FederatedKnowledgeRegion {
  public readonly metadata: RegionMetadataDefinition;
  public readonly storageRoot: string;

  private taxonomy: Map<string, RegionTaxonomyNode>;
  private catalog: Map<string, LightCatalogRow> = new Map();
  private nameIndex: Map<string, string> = new Map();
  private hashIndex: Map<string, string> = new Map();
  private tokenIndex: Map<string, Set<string>> = new Map();
  private entities: Map<string, FederationEntity> = new Map();
  private relationships: FederationRelationship[] = [];
  private duplicateBlockedCount = 0;
  private safetyBlockedCount = 0;

  constructor(meta: RegionMetadataDefinition, federationBaseDir: string) {
    this.metadata = meta;
    this.storageRoot = path.join(federationBaseDir, meta.storageDirName);
    this.taxonomy = buildSeedTaxonomyForRegion(meta);
    this.ensureDirectories();
    this.loadFromDisk();
  }

  private ensureDirectories(): void {
    fs.mkdirSync(this.storageRoot, { recursive: true });
    for (const sub of REGION_SUBDIRS) {
      fs.mkdirSync(path.join(this.storageRoot, sub), { recursive: true });
    }
  }

  private writeJsonAtomic(rel: string, data: unknown): void {
    const abs = path.join(this.storageRoot, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const tmp = `${abs}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, abs);
  }

  private appendJsonl(rel: string, obj: unknown): void {
    const abs = path.join(this.storageRoot, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.appendFileSync(abs, JSON.stringify(obj) + '\n', 'utf8');
  }

  private readShard(bucket: string): Map<string, FederatedKnowledgeRecord> {
    const abs = path.join(this.storageRoot, 'shards', `${bucket}.jsonl`);
    const map = new Map<string, FederatedKnowledgeRecord>();
    if (!fs.existsSync(abs)) return map;
    for (const line of fs.readFileSync(abs, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const rec = JSON.parse(line) as FederatedKnowledgeRecord;
        map.set(rec.recordId, rec);
      } catch {}
    }
    return map;
  }

  private writeShard(bucket: string, map: Map<string, FederatedKnowledgeRecord>): void {
    const abs = path.join(this.storageRoot, 'shards', `${bucket}.jsonl`);
    const tmp = `${abs}.tmp`;
    const body =
      Array.from(map.values())
        .map((r) => JSON.stringify(r))
        .join('\n') + (map.size > 0 ? '\n' : '');
    fs.writeFileSync(tmp, body, 'utf8');
    fs.renameSync(tmp, abs);
  }

  private loadFromDisk(): void {
    const taxFile = path.join(this.storageRoot, 'taxonomy', 'nodes.json');
    if (fs.existsSync(taxFile)) {
      try {
        const nodes = JSON.parse(fs.readFileSync(taxFile, 'utf8')) as RegionTaxonomyNode[];
        for (const n of nodes) {
          if (n.regionId === this.metadata.regionId) this.taxonomy.set(n.nodeId, n);
        }
      } catch {}
    } else {
      this.writeJsonAtomic('taxonomy/nodes.json', Array.from(this.taxonomy.values()));
    }

    const catFile = path.join(this.storageRoot, 'index', 'catalog.json');
    if (fs.existsSync(catFile)) {
      try {
        const rows = JSON.parse(fs.readFileSync(catFile, 'utf8')) as LightCatalogRow[];
        for (const row of rows) {
          if (row.recordId.startsWith(this.metadata.idPrefix)) {
            this.catalog.set(row.recordId, row);
            this.nameIndex.set(row.normalizedNameKey, row.recordId);
            this.hashIndex.set(row.contentHashSha256, row.recordId);
          }
        }
      } catch {}
    }

    const tokFile = path.join(this.storageRoot, 'index', 'tokens.json');
    if (fs.existsSync(tokFile)) {
      try {
        const obj = JSON.parse(fs.readFileSync(tokFile, 'utf8')) as Record<string, string[]>;
        for (const [tok, ids] of Object.entries(obj)) this.tokenIndex.set(tok, new Set(ids));
      } catch {}
    }

    const entFile = path.join(this.storageRoot, 'entities', 'entity_registry.json');
    if (fs.existsSync(entFile)) {
      try {
        const ents = JSON.parse(fs.readFileSync(entFile, 'utf8')) as FederationEntity[];
        for (const e of ents) this.entities.set(e.entityId, e);
      } catch {}
    }

    const relFile = path.join(this.storageRoot, 'relationships', 'edges.jsonl');
    if (fs.existsSync(relFile)) {
      for (const line of fs.readFileSync(relFile, 'utf8').split('\n')) {
        if (!line.trim()) continue;
        try {
          this.relationships.push(JSON.parse(line));
        } catch {}
      }
    }
  }

  public persistIndexes(): void {
    this.writeJsonAtomic('index/catalog.json', Array.from(this.catalog.values()));
    const tokObj: Record<string, string[]> = {};
    for (const [k, s] of this.tokenIndex.entries()) tokObj[k] = Array.from(s);
    this.writeJsonAtomic('index/tokens.json', tokObj);
    this.writeJsonAtomic('entities/entity_registry.json', Array.from(this.entities.values()));
    this.writeJsonAtomic('manifests/region_manifest.json', {
      regionId: this.metadata.regionId,
      codeName: this.metadata.codeName,
      title: this.metadata.title,
      idPrefix: this.metadata.idPrefix,
      coupledLegacySystem: this.metadata.coupledLegacySystem || null,
      recordsCount: this.catalog.size,
      entitiesCount: this.entities.size,
      relationshipsCount: this.relationships.length,
      taxonomyNodesCount: this.taxonomy.size,
      updatedAt: new Date().toISOString()
    });
  }

  private evaluateGovernanceSafety(input: FederatedRecordInput): {
    allowed: boolean;
    safetyTier: SafetyGovernanceTier;
    reason?: string;
  } {
    const corpus = `${input.exactName}\n${input.formalDefinition}\n${input.detailedExplanation}\n${(input.proceduralData?.procedureSteps || []).join('\n')}`;
    if (SAFETY_PRIVATE_REGEX.test(corpus)) {
      return {
        allowed: false,
        safetyTier: 'sensitive_personal_blocked',
        reason: 'Blocked by Privacy Governance: detected personal/credential pattern.'
      };
    }
    if (SAFETY_UNSAFE_PROC_REGEX.test(corpus)) {
      return {
        allowed: false,
        safetyTier: 'unsafe_prohibited_blocked',
        reason: 'Blocked by Safety Governance: dangerous procedural hazard prohibited.'
      };
    }
    const restrictedLic = /copyright|proprietary|all rights reserved|restricted/i.test(input.licence || '');
    return {
      allowed: true,
      safetyTier: restrictedLic ? 'restricted_licensed' : 'public_open'
    };
  }

  public getRecordById(recordId: string): FederatedKnowledgeRecord | null {
    if (!recordId.startsWith(this.metadata.idPrefix)) return null;
    const row = this.catalog.get(recordId);
    if (!row) return null;
    return this.readShard(row.shardBucket).get(recordId) || null;
  }

  public upsertRecord(
    input: FederatedRecordInput,
    opts?: { deferPersist?: boolean }
  ): {
    status: 'inserted' | 'updated' | 'rejected_isolation' | 'rejected_duplicate' | 'rejected_safety' | 'rejected_validation';
    recordId: string | null;
    reason?: string;
  } {
    // 1. Strict Region Isolation
    if (!this.taxonomy.has(input.taxonomyNodeId)) {
      return {
        status: 'rejected_isolation',
        recordId: null,
        reason: `Taxonomy node '${input.taxonomyNodeId}' does not belong to ${this.metadata.regionId}.`
      };
    }
    if (input.recordId && !input.recordId.startsWith(this.metadata.idPrefix)) {
      return {
        status: 'rejected_isolation',
        recordId: null,
        reason: `Record ID '${input.recordId}' must start with '${this.metadata.idPrefix}' for ${this.metadata.regionId}.`
      };
    }

    // 2. Safety & Privacy Gate
    const gov = this.evaluateGovernanceSafety(input);
    if (!gov.allowed) {
      this.safetyBlockedCount++;
      return { status: 'rejected_safety', recordId: null, reason: gov.reason };
    }

    // 3. Context Preservation & Region Guardrails
    const exactName = (input.exactName || '').trim();
    const formalDef = (input.formalDefinition || '').trim();
    const detailExp = (input.detailedExplanation || '').trim();
    if (exactName.length < 2 || formalDef.length < 20 || detailExp.length < 28) {
      return {
        status: 'rejected_validation',
        recordId: null,
        reason: 'Context preservation failed: meaningful exactName, formalDefinition (>=20 chars) & detailedExplanation (>=28 chars) required.'
      };
    }

    if (input.atomization?.isAtomicDecomp && !input.atomization.parentRecordId) {
      return {
        status: 'rejected_validation',
        recordId: null,
        reason: 'Atomization invariant failed: decomposed atomic record must link parentRecordId to preserve context.'
      };
    }

    if (this.metadata.regionNumber === 13) {
      const geo = input.classification.geographic || [];
      if (geo.length === 0 || !geo[0].boundaryValidityDate || !geo[0].boundarySource) {
        return {
          status: 'rejected_validation',
          recordId: null,
          reason: 'Region 13 (Geography) requires dated geographic boundaryValidityDate & boundarySource.'
        };
      }
    }

    if (this.metadata.regionNumber === 23) {
      if (!input.observationMetadata || input.observationMetadata.directObservationByHI !== false || !input.observationMetadata.physicalUnits) {
        return {
          status: 'rejected_validation',
          recordId: null,
          reason: 'Region 23 (Observations) requires unit/calibration metadata and directObservationByHI=false.'
        };
      }
    }

    // 4. Deduplication Gate
    const nKey = normKey(exactName);
    const contentSig = sha256(`${formalDef.toLowerCase()}::${detailExp.toLowerCase()}`);
    const targetId = input.recordId || `${this.metadata.idPrefix}${sha256(`${this.metadata.regionId}:${nKey}`).slice(0, 12).toUpperCase()}`;

    const byHash = this.hashIndex.get(contentSig);
    if (byHash && byHash !== targetId) {
      this.duplicateBlockedCount++;
      return { status: 'rejected_duplicate', recordId: byHash, reason: `Duplicate content matches ${byHash}` };
    }
    const byName = this.nameIndex.get(nKey);
    if (byName && byName !== targetId) {
      this.duplicateBlockedCount++;
      return { status: 'rejected_duplicate', recordId: byName, reason: `Canonical name '${exactName}' already exists under ${byName}` };
    }

    // 5. Anti-Circular Claim Verification & Status Guard
    const distinctGroups = new Set(
      (input.claimsAndEvidence || [])
        .filter((c) => c.independentGroupId && c.evidenceType !== 'unsupported_claim')
        .map((c) => c.independentGroupId.trim())
    );
    const hasOnlyUnsupported =
      (input.claimsAndEvidence || []).length === 0 ||
      input.claimsAndEvidence.every((c) => c.evidenceType === 'unsupported_claim');

    let safeStatus = input.classification.knowledgeStatus;
    let reviewRequired = false;

    // Never automatically promote unsupported information to established!
    if (hasOnlyUnsupported && (safeStatus === 'established' || safeStatus === 'strongly_supported')) {
      safeStatus = 'provisional';
      reviewRequired = true;
    }
    if (this.metadata.regionNumber === 27 && (safeStatus === 'established' || safeStatus === 'strongly_supported')) {
      safeStatus = 'unresolved';
    }
    if ((input.disputedCompetingViews || []).length > 0 && safeStatus === 'established') {
      safeStatus = 'disputed';
    }
    if (distinctGroups.size === 0 && safeStatus !== 'unresolved' && safeStatus !== 'unknown' && safeStatus !== 'hypothetical') {
      reviewRequired = true;
    }

    // 6. Trillion-Scale Consistent-Hash Addressing
    const h32 = fnv1a32(targetId);
    const shardBucketId = `shard_${(h32 & 0xff).toString(16).padStart(2, '0')}`;
    const clusterRingSlot = (h32 & 0xffffff).toString(16).padStart(6, '0');
    const logicalPartitionKey = `${this.metadata.regionId}/${input.classification.temporal.era}/${clusterRingSlot.slice(0, 3)}/${clusterRingSlot}`;

    const shardMap = this.readShard(shardBucketId);
    const prior = shardMap.get(targetId);
    const now = new Date().toISOString();

    const ver: FederatedRecordVersion = {
      version: prior ? prior.versionHistory.length + 1 : 1,
      updatedAt: now,
      changeSummary: input.changeSummary || (prior ? 'Updated record & preserved history' : 'Initial federated ingestion'),
      previousStatus: prior ? prior.classification.knowledgeStatus : safeStatus,
      newStatus: safeStatus,
      archivedHistorically: Boolean(prior && (safeStatus === 'obsolete' || safeStatus === 'refuted' || prior.classification.knowledgeStatus !== safeStatus))
    };

    const trainingPermitted =
      gov.safetyTier === 'public_open' &&
      input.trainingPermitted !== false &&
      !/cc[\s-]*by[\s-]*nc|\bnd\b|proprietary|copyright ncert/i.test(input.licence || '');

    const record: FederatedKnowledgeRecord = {
      recordId: targetId,
      regionId: this.metadata.regionId,
      taxonomyNodeId: input.taxonomyNodeId,
      exactName,
      alternativeNames: Array.from(new Set(input.alternativeNames || [])),
      formalDefinition: formalDef,
      detailedExplanation: detailExp,
      classification: {
        ...input.classification,
        knowledgeStatus: safeStatus
      },
      atomization: input.atomization || { isAtomicDecomp: false },
      claimsAndEvidence: input.claimsAndEvidence || [],
      independentSourceGroupsCount: distinctGroups.size,
      ...(input.disputedCompetingViews ? { disputedCompetingViews: input.disputedCompetingViews } : {}),
      entitiesReferenced: (input.entitiesReferenced || []).map((e) => e.name),
      ...(input.multilingualTerms ? { multilingualTerms: input.multilingualTerms } : {}),
      ...(input.observationMetadata ? { observationMetadata: input.observationMetadata } : {}),
      ...(input.proceduralData ? { proceduralData: input.proceduralData } : {}),
      ...(input.mathematicalExpressions ? { mathematicalExpressions: input.mathematicalExpressions } : {}),
      unresolvedQuestions: input.unresolvedQuestions || [],
      governance: {
        safetyTier: gov.safetyTier,
        licence: input.licence,
        trainingPermitted,
        privacyChecked: true
      },
      partitionAddress: {
        logicalPartitionKey,
        shardBucketId,
        contentAddressSha256: contentSig,
        storageTier: 'hot_local_ssd'
      },
      versionHistory: prior ? [...prior.versionHistory, ver] : [ver],
      normalizedNameKey: nKey,
      contentHashSha256: contentSig,
      createdAt: prior?.createdAt || now,
      updatedAt: now,
      reviewRequired
    };

    shardMap.set(targetId, record);
    this.writeShard(shardBucketId, shardMap);
    this.appendJsonl('versions/history.jsonl', { recordId: targetId, ...ver });

    // Append claims log & multilingual index
    for (const c of record.claimsAndEvidence) {
      this.appendJsonl('claims_evidence/claims.jsonl', { recordId: targetId, ...c });
    }
    if (record.observationMetadata) {
      this.appendJsonl('observations/sensor_datasets.jsonl', { recordId: targetId, ...record.observationMetadata });
    }
    if (record.multilingualTerms && record.multilingualTerms.length > 0) {
      this.appendJsonl('multilingual/terms.jsonl', { recordId: targetId, exactName, terms: record.multilingualTerms });
    }

    // Update Entity Registry
    for (const ent of input.entitiesReferenced || []) {
      const eKey = `${this.metadata.idPrefix}ENT-${normKey(ent.name).replace(/\s+/g, '_').slice(0, 42)}`;
      const prevE = this.entities.get(eKey);
      this.entities.set(eKey, {
        entityId: eKey,
        regionId: this.metadata.regionId,
        entityType: ent.entityType,
        canonicalName: ent.name,
        aliases: Array.from(new Set([...(prevE?.aliases || []), ...(ent.aliases || [])])),
        attributes: { ...(prevE?.attributes || {}) },
        temporalValidity: record.classification.temporal,
        provenanceSourceIds: Array.from(new Set([...(prevE?.provenanceSourceIds || []), ...record.claimsAndEvidence.map((c) => c.sourceId)])),
        recordIds: Array.from(new Set([...(prevE?.recordIds || []), targetId])),
        updatedAt: now
      });
    }

    // Update Light Catalog & Token Index
    const multiLangs = (record.multilingualTerms || []).map((m) => m.languageCode.toLowerCase());
    const tokCorpus = [
      exactName,
      ...record.alternativeNames,
      formalDef,
      ...record.classification.subjects,
      ...(record.multilingualTerms || []).map((m) => `${m.nativeScriptTerm} ${m.transliteration || ''}`),
      ...(record.mathematicalExpressions || [])
    ].join(' ');
    for (const tok of new Set(tokenize(tokCorpus))) {
      if (!this.tokenIndex.has(tok)) this.tokenIndex.set(tok, new Set());
      this.tokenIndex.get(tok)!.add(targetId);
    }

    let missingFieldsCount = 0;
    if (record.claimsAndEvidence.length === 0) missingFieldsCount++;
    if (record.classification.subjects.length === 0) missingFieldsCount++;
    if ((record.entitiesReferenced || []).length === 0) missingFieldsCount++;

    this.catalog.set(targetId, {
      recordId: targetId,
      shardBucket: shardBucketId,
      taxonomyNodeId: record.taxonomyNodeId,
      exactName,
      normalizedNameKey: nKey,
      contentHashSha256: contentSig,
      informationType: record.classification.informationType,
      knowledgeStatus: safeStatus,
      subjects: record.classification.subjects,
      geoCountries: (record.classification.geographic || []).map((g) => (g.country || g.continent || '').toLowerCase()).filter(Boolean),
      temporalEra: record.classification.temporal.era,
      modalities: record.classification.modalities,
      languages: Array.from(new Set(['en', ...multiLangs])),
      independentSourceGroupsCount: distinctGroups.size,
      claimsCount: record.claimsAndEvidence.length,
      mathematicalCount: (record.mathematicalExpressions || []).length,
      unresolvedQuestionsCount: record.unresolvedQuestions.length,
      missingFieldsCount,
      reviewRequired,
      safetyTier: gov.safetyTier,
      updatedAt: now
    });
    this.nameIndex.set(nKey, targetId);
    this.hashIndex.set(contentSig, targetId);

    if (!opts?.deferPersist) this.persistIndexes();

    return { status: prior ? 'updated' : 'inserted', recordId: targetId };
  }

  public addRelationship(params: {
    fromRecordId: string;
    toRegionId: FederationRegionId | 'HI-UEO' | 'HI-UKA';
    toRecordId: string;
    relationType: UniversalRelationType;
    basis: string;
    confidence: number;
    evidenceStatus: FederatedKnowledgeRecord['classification']['evidenceTypes'][number];
  }): { added: boolean; edgeId?: string; reason?: string } {
    if (!params.fromRecordId.startsWith(this.metadata.idPrefix)) {
      return { added: false, reason: 'fromRecordId does not belong to this region.' };
    }
    if (!this.catalog.has(params.fromRecordId)) {
      return { added: false, reason: 'fromRecordId does not exist in this region.' };
    }
    // Never allow unproven co-occurrence relationships!
    if (!params.basis || params.basis.trim().length < 12) {
      return {
        added: false,
        reason: 'Relationship rejected: explicit evidentiary basis (>= 12 chars) is mandatory (co-occurrence alone is forbidden).'
      };
    }
    const existing = this.relationships.find(
      (r) => r.fromRecordId === params.fromRecordId && r.toRecordId === params.toRecordId && r.relationType === params.relationType
    );
    if (existing) return { added: true, edgeId: existing.edgeId };

    const edge: FederationRelationship = {
      edgeId: `${this.metadata.idPrefix}EDGE-${sha256(`${params.fromRecordId}:${params.relationType}:${params.toRecordId}`).slice(0, 10).toUpperCase()}`,
      regionId: this.metadata.regionId,
      fromRecordId: params.fromRecordId,
      toRegionId: params.toRegionId,
      toRecordId: params.toRecordId,
      relationType: params.relationType,
      basis: params.basis.trim(),
      confidence: Math.min(1, Math.max(0.05, Number(params.confidence.toFixed(3)))),
      evidenceStatus: params.evidenceStatus,
      createdAt: new Date().toISOString()
    };
    this.relationships.push(edge);
    this.appendJsonl('relationships/edges.jsonl', edge);
    return { added: true, edgeId: edge.edgeId };
  }

  public expandTaxonomyNode(params: {
    parentNodeId: string;
    name: string;
    description: string;
    atomizationAxes?: string[];
  }): { expanded: boolean; node?: RegionTaxonomyNode; reason?: string } {
    const parent = this.taxonomy.get(params.parentNodeId);
    if (!parent) return { expanded: false, reason: `Parent taxonomy node '${params.parentNodeId}' not found.` };
    const clean = params.name.trim();
    if (clean.length < 3 || params.description.trim().length < 18) {
      return { expanded: false, reason: 'Rejected underspecified taxonomy expansion.' };
    }
    if (normKey(clean) === normKey(parent.name)) {
      return { expanded: false, reason: 'Artificial self-split rejected.' };
    }

    const nodeId = `${this.metadata.idPrefix.toLowerCase().replace(/-/g, '')}_n_${sha256(`${parent.nodeId}:${normKey(clean)}`).slice(0, 8)}`;
    const existing = this.taxonomy.get(nodeId);
    if (existing) return { expanded: true, node: existing };

    const node: RegionTaxonomyNode = {
      nodeId,
      regionId: this.metadata.regionId,
      code: `${parent.code}.${parent.childNodeIds.length + 1}`,
      name: clean,
      parentId: parent.nodeId,
      depth: parent.depth + 1,
      description: params.description.trim(),
      atomizationAxes: params.atomizationAxes || parent.atomizationAxes,
      childNodeIds: [],
      isDiscoveredExpansion: true,
      createdAt: new Date().toISOString()
    };

    this.taxonomy.set(nodeId, node);
    parent.childNodeIds = Array.from(new Set([...parent.childNodeIds, nodeId]));
    this.writeJsonAtomic('taxonomy/nodes.json', Array.from(this.taxonomy.values()));
    return { expanded: true, node };
  }

  public search(
    query: string,
    opts?: {
      topK?: number;
      modes?: HybridRetrievalMode[];
      country?: string;
      era?: string;
      modality?: string;
      language?: string;
      infoType?: string;
    }
  ): FederatedSearchHit[] {
    const toks = tokenize(query);
    const candidateIds = new Map<string, number>();

    if (toks.length > 0) {
      for (const t of toks) {
        const set = this.tokenIndex.get(t);
        if (!set) continue;
        for (const id of set) candidateIds.set(id, (candidateIds.get(id) || 0) + 1);
      }
    } else {
      for (const id of this.catalog.keys()) candidateIds.set(id, 0.5);
    }

    const qLower = query.toLowerCase().trim();
    const out: FederatedSearchHit[] = [];

    for (const [id, hits] of candidateIds.entries()) {
      const row = this.catalog.get(id);
      if (!row) continue;

      if (opts?.country && !row.geoCountries.includes(opts.country.toLowerCase())) continue;
      if (opts?.era && row.temporalEra !== opts.era) continue;
      if (opts?.modality && !row.modalities.includes(opts.modality)) continue;
      if (opts?.language && !row.languages.includes(opts.language.toLowerCase())) continue;
      if (opts?.infoType && row.informationType !== opts.infoType) continue;

      const rec = this.getRecordById(id);
      if (!rec) continue;

      const modesMatched: HybridRetrievalMode[] = ['full_text'];
      if (rec.exactName.toLowerCase() === qLower) modesMatched.push('exact');
      if ((rec.mathematicalExpressions || []).length > 0) modesMatched.push('mathematical');
      if ((rec.multilingualTerms || []).length > 0) modesMatched.push('multilingual');
      if ((rec.classification.geographic || []).length > 0) modesMatched.push('geographic');
      if (rec.claimsAndEvidence.length > 0) modesMatched.push('evidence');
      if (rec.classification.subjects.length > 1) modesMatched.push('cross_disciplinary');

      const exactBoost = rec.exactName.toLowerCase() === qLower ? 6 : rec.exactName.toLowerCase().includes(qLower) ? 3 : 0;
      const ratio = hits / Math.max(1, toks.length);
      const coverageFactor = toks.length >= 2 && hits <= 1 ? 0.35 : 1.0;
      const score = Number((ratio * 8 * coverageFactor + exactBoost + row.independentSourceGroupsCount * 0.5).toFixed(3));

      out.push({
        recordId: rec.recordId,
        regionId: rec.regionId,
        exactName: rec.exactName,
        informationType: rec.classification.informationType,
        knowledgeStatus: rec.classification.knowledgeStatus,
        subjects: rec.classification.subjects,
        formalDefinition: rec.formalDefinition,
        score,
        modesMatched,
        partitionAddress: rec.partitionAddress
      });
    }

    return out.sort((a, b) => b.score - a.score).slice(0, opts?.topK ?? 8);
  }

  public getCatalogRows(): LightCatalogRow[] {
    return Array.from(this.catalog.values());
  }

  public getRelationships(): FederationRelationship[] {
    return [...this.relationships];
  }

  public getTaxonomy(): RegionTaxonomyNode[] {
    return Array.from(this.taxonomy.values());
  }

  public getEntities(): FederationEntity[] {
    return Array.from(this.entities.values());
  }

  /**
   * Section 16: Strict Per-Region 18-Metric Honest Dashboard Audit.
   * Never lets relationships or metadata inflate `uniqueConcepts` counts!
   */
  public runDashboardAudit(): RegionInventoryDashboardAudit {
    const rows = Array.from(this.catalog.values());
    const nodes = Array.from(this.taxonomy.values());
    const populatedNodeIds = new Set(rows.map((r) => r.taxonomyNodeId));

    const hasPopulatedDesc = (nid: string, seen = new Set<string>()): boolean => {
      if (seen.has(nid)) return false;
      seen.add(nid);
      if (populatedNodeIds.has(nid)) return true;
      const node = this.taxonomy.get(nid);
      if (!node) return false;
      return node.childNodeIds.some((c) => hasPopulatedDesc(c, seen));
    };

    const rootNodes = nodes.filter((n) => n.parentId === null);
    const uncoveredBranches = rootNodes.filter((r) => !hasPopulatedDesc(r.nodeId)).map((r) => `${r.code}: ${r.name}`);

    let maxDepth = 0;
    for (const n of nodes) if (n.depth > maxDepth) maxDepth = n.depth;

    const statusDist: Record<KnowledgeStatusClass, number> = {
      established: 0,
      strongly_supported: 0,
      provisional: 0,
      disputed: 0,
      hypothetical: 0,
      refuted: 0,
      obsolete: 0,
      unresolved: 0,
      unknown: 0
    };

    let uniqueConcepts = 0;
    let structures = 0;
    let mechanisms = 0;
    let algorithms = 0;
    let theories = 0;
    let equations = 0;
    let mathematicalProofs = 0;
    let scientificObservations = 0;
    let experimentalRecords = 0;
    let publications = 0;
    let evidenceSupportedClaims = 0;
    let unresolvedQuestions = 0;
    let verifiedRecords = 0;
    let recordsRequiringReview = 0;
    let disputedRecords = 0;
    let missingFieldsCount = 0;
    let indSourceSum = 0;

    for (const row of rows) {
      statusDist[row.knowledgeStatus] = (statusDist[row.knowledgeStatus] || 0) + 1;
      if (row.informationType === 'concept') uniqueConcepts++;
      else if (row.informationType === 'structure') structures++;
      else if (row.informationType === 'mechanism') mechanisms++;
      else if (row.informationType === 'algorithm') algorithms++;
      else if (row.informationType === 'theory') theories++;
      else if (row.informationType === 'equation') equations++;
      else if (row.informationType === 'observation' || row.informationType === 'dataset') scientificObservations++;
      else if (row.informationType === 'experiment') experimentalRecords++;
      else if (row.informationType === 'research_question') unresolvedQuestions++;

      if (row.mathematicalCount > 0 && row.informationType !== 'equation') equations += row.mathematicalCount;
      unresolvedQuestions += row.unresolvedQuestionsCount;
      missingFieldsCount += row.missingFieldsCount;
      indSourceSum += row.independentSourceGroupsCount;

      if (row.knowledgeStatus === 'disputed') disputedRecords++;
      if (row.reviewRequired) recordsRequiringReview++;
      else if (row.independentSourceGroupsCount >= 1) verifiedRecords++;

      // Inspect full shard entry ONLY for formal proof count, evidence-supported claims & publications
      const rec = this.getRecordById(row.recordId);
      if (rec) {
        if (rec.classification.evidenceTypes.includes('formal_proof')) mathematicalProofs++;
        const supported = rec.claimsAndEvidence.filter((c) => c.evidenceType !== 'unsupported_claim');
        evidenceSupportedClaims += supported.length;
        publications += rec.claimsAndEvidence.filter((c) => Boolean(c.sourceName)).length;
      }
    }

    const totalRecs = rows.length;
    const report: RegionInventoryDashboardAudit = {
      generatedAt: new Date().toISOString(),
      regionId: this.metadata.regionId,
      title: this.metadata.title,
      storageRoot: path.relative(process.cwd(), this.storageRoot),
      coupledLegacySystem: this.metadata.coupledLegacySystem || null,
      taxonomyStats: {
        totalNodes: nodes.length,
        maxDepth,
        populatedNodesCount: populatedNodeIds.size,
        uncoveredBranchesCount: uncoveredBranches.length,
        uncoveredBranchLabels: uncoveredBranches
      },
      recordCountsByType: {
        uniqueConcepts,
        uniqueEntities: this.entities.size,
        structures,
        mechanisms,
        algorithms,
        theories,
        equations,
        mathematicalProofs,
        scientificObservations,
        experimentalRecords,
        publications,
        evidenceSupportedClaims,
        relationships: this.relationships.length,
        unresolvedQuestions
      },
      verificationAndQuality: {
        verifiedRecords,
        recordsRequiringReview,
        disputedRecords,
        duplicateCandidatesBlocked: this.duplicateBlockedCount,
        missingFieldsCount,
        safetyBlockedCount: this.safetyBlockedCount,
        meanIndependentSourceGroups: totalRecs > 0 ? Number((indSourceSum / totalRecs).toFixed(2)) : 0,
        knowledgeStatusDistribution: statusDist
      },
      honestAssessmentNote:
        `${this.metadata.regionId} holds ${totalRecs} canonical record(s) across ${populatedNodeIds.size}/${nodes.length} taxonomy nodes (${uncoveredBranches.length}/${rootNodes.length} root branches uncovered gaps). Zero counts are padded from empty categories or relationships.`
    };

    this.writeJsonAtomic('audit/dashboard_audit.json', report);
    return report;
  }
}

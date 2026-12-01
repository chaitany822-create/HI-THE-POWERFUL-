/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Knowledge Vault — Trillion-Scale Masterization Directive
 * Core Federation Types: 27+ Independent Regions, 8-Axis Classification,
 * 10 Memory Layers, 14 Hybrid Retrieval Modes, 16+ Entity/Relation Types,
 * Atomization, Multilingual Terminology, Safety Governance & Honest Audits.
 */

export type CoreRegionNumber =
  | '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09'
  | '10' | '11' | '12' | '13' | '14' | '15' | '16' | '17' | '18'
  | '19' | '20' | '21' | '22' | '23' | '24' | '25' | '26' | '27';

export type FederationRegionId = `HI-REG-${string}`;

// 3. Eight Independent Multi-Axis Classification Dimensions
export type InformationTypeClass =
  | 'concept'
  | 'entity'
  | 'structure'
  | 'mechanism'
  | 'equation'
  | 'algorithm'
  | 'theory'
  | 'experiment'
  | 'observation'
  | 'dataset'
  | 'event'
  | 'procedure'
  | 'research_question';

export type EvidenceTypeClass =
  | 'formal_proof'
  | 'experimental_evidence'
  | 'observational_evidence'
  | 'peer_reviewed_research'
  | 'historical_documentation'
  | 'expert_testimony'
  | 'unsupported_claim';

export type KnowledgeStatusClass =
  | 'established'
  | 'strongly_supported'
  | 'provisional'
  | 'disputed'
  | 'hypothetical'
  | 'refuted'
  | 'obsolete'
  | 'unresolved'
  | 'unknown';

export type ModalityClass =
  | 'text'
  | 'mathematical_notation'
  | 'image'
  | 'diagram'
  | 'audio'
  | 'video'
  | 'spatial_data'
  | 'temporal_data'
  | 'sensor_data'
  | 'multimodal';

export type TemporalEraClass =
  | 'deep_time_cosmological'
  | 'ancient'
  | 'historical'
  | 'contemporary'
  | 'future_oriented'
  | 'time_dependent';

export type ApplicationClass =
  | 'educational'
  | 'scientific'
  | 'industrial'
  | 'medical'
  | 'engineering'
  | 'computational'
  | 'cultural'
  | 'practical';

export interface GeographicClassificationTag {
  continent?: string;
  country?: string;
  stateOrProvince?: string;
  locality?: string;
  ecosystemOrBiome?: string;
  geographicFeature?: string;
  boundaryValidityDate: string; // Never assume political boundaries are permanent
  boundarySource: string;
}

export interface TemporalClassificationTag {
  era: TemporalEraClass;
  validFrom?: string;
  validTo?: string;
  asOfDate: string;
  isTimeDependent: boolean;
}

export interface MultiAxisClassification {
  subjects: string[]; // Axis A: Multiple subjects allowed on ONE record (never duplicate!)
  geographic?: GeographicClassificationTag[]; // Axis B
  temporal: TemporalClassificationTag; // Axis C
  informationType: InformationTypeClass; // Axis D
  evidenceTypes: EvidenceTypeClass[]; // Axis E
  knowledgeStatus: KnowledgeStatusClass; // Axis F
  modalities: ModalityClass[]; // Axis G
  applications: ApplicationClass[]; // Axis H
}

// 6. Universal Entity & Relationship Types
export type UniversalEntityType =
  | 'mathematical_object'
  | 'physical_object'
  | 'biological_organism'
  | 'person'
  | 'organization'
  | 'scientific_theory'
  | 'algorithm'
  | 'engineering_component'
  | 'technology'
  | 'geographic_location'
  | 'historical_event'
  | 'publication'
  | 'dataset'
  | 'experiment'
  | 'software_system'
  | 'natural_phenomenon';

export type UniversalRelationType =
  | 'is_a'
  | 'part_of'
  | 'instance_of'
  | 'depends_on'
  | 'derived_from'
  | 'causes'
  | 'influences'
  | 'contradicts'
  | 'supports'
  | 'located_in'
  | 'discovered_by'
  | 'invented_by'
  | 'measured_by'
  | 'used_in'
  | 'applied_to'
  | 'related_to';

export interface FederationEntity {
  entityId: string;
  regionId: FederationRegionId;
  entityType: UniversalEntityType;
  canonicalName: string;
  aliases: string[];
  attributes: Record<string, string | number | boolean>;
  temporalValidity: TemporalClassificationTag;
  provenanceSourceIds: string[];
  recordIds: string[];
  updatedAt: string;
}

export interface FederationRelationship {
  edgeId: string;
  regionId: FederationRegionId;
  fromRecordId: string;
  toRegionId: FederationRegionId | 'HI-UEO' | 'HI-UKA';
  toRecordId: string;
  relationType: UniversalRelationType;
  basis: string; // Explicit formal, experimental, citation, or historical basis (never co-occurrence only)
  confidence: number; // 0.0 - 1.0
  evidenceStatus: EvidenceTypeClass;
  createdAt: string;
}

// 8. Claim-Level Evidence & Disputed Competition Safeguard
export interface ClaimEvidenceItem {
  claimId: string;
  statement: string;
  evidenceType: EvidenceTypeClass;
  knowledgeStatus: KnowledgeStatusClass;
  sourceId: string;
  sourceName: string;
  independentGroupId: string;
  sourceCredibilityNote: string; // Distinct from claim accuracy!
  licence: string;
  citationOrUrl?: string;
  reproducibilityVerified?: boolean;
  competingExplanation?: string; // Preserved for disputed subjects
  verifiedAt: string;
}

// 9. Multilingual & Cultural Terminology
export interface MultilingualTerminology {
  languageCode: string; // en, hi, gu, sa, es, fr, de, ja, zh, etc.
  nativeScriptTerm: string;
  transliteration?: string;
  translatedDefinitionSummary?: string;
  culturalOrTechnicalNuanceNote: string; // Explicit warning where translation loses nuance
}

// 10. Physical Observation & Sensor Calibration Metadata
export interface ObservationCalibrationMetadata {
  instrumentOrDatasetName: string;
  physicalUnits: string;
  measurementTimestamp: string;
  calibrationStandard: string;
  measurementConditions: string;
  uncertaintyMargin: string;
  directObservationByHI: false; // Must never claim HI directly observed physical reality via downloaded data
}

// 11. Procedural & Tacit Knowledge Consent & Competence Distinction
export interface ProceduralRepresentation {
  procedureSteps: string[];
  demonstratedCompetenceVsText: 'textual_description_only' | 'verified_executable_simulation' | 'consented_expert_demonstration';
  safetyComplianceVerified: boolean;
  ipAndConsentStatus: string;
}

// 17. Safety & Governance Gate
export type SafetyGovernanceTier =
  | 'public_open'
  | 'restricted_licensed'
  | 'sensitive_personal_blocked'
  | 'unsafe_prohibited_blocked';

// 5. Knowledge Atomization & Parent Context Link
export interface AtomizationContext {
  isAtomicDecomp: boolean;
  parentRecordId?: string;
  atomAspect?: string; // e.g., 'Mathematical Properties' | 'Algorithms' | 'Proofs' | 'Limitations' | 'Research Problems'
  preservedContextSummary?: string;
}

// 4. Trillion-Scale Storage & Partition Addressing
export type StorageTier = 'hot_local_ssd' | 'warm_institutional_cluster' | 'cold_content_addressed_object_store';

export interface TrillionScalePartitionAddress {
  logicalPartitionKey: string; // regionId / temporalEpoch / bucket_XXXX
  shardBucketId: string; // shard_00..shard_ff locally; extensible 24-bit cluster ring
  contentAddressSha256: string;
  storageTier: StorageTier;
}

export interface FederatedRecordVersion {
  version: number;
  updatedAt: string;
  changeSummary: string;
  previousStatus: KnowledgeStatusClass;
  newStatus: KnowledgeStatusClass;
  archivedHistorically: boolean;
}

export interface FederatedKnowledgeRecord {
  recordId: string; // Strictly e.g. "REG01-..."
  regionId: FederationRegionId;
  taxonomyNodeId: string;
  exactName: string;
  alternativeNames: string[];
  formalDefinition: string;
  detailedExplanation: string;

  classification: MultiAxisClassification;
  atomization: AtomizationContext;
  claimsAndEvidence: ClaimEvidenceItem[];
  independentSourceGroupsCount: number;
  disputedCompetingViews?: string[];

  entitiesReferenced: string[];
  multilingualTerms?: MultilingualTerminology[];
  observationMetadata?: ObservationCalibrationMetadata;
  proceduralData?: ProceduralRepresentation;
  mathematicalExpressions?: string[];
  unresolvedQuestions: string[];

  governance: {
    safetyTier: SafetyGovernanceTier;
    licence: string;
    trainingPermitted: boolean;
    privacyChecked: boolean;
  };
  partitionAddress: TrillionScalePartitionAddress;
  versionHistory: FederatedRecordVersion[];

  normalizedNameKey: string;
  contentHashSha256: string;
  createdAt: string;
  updatedAt: string;
  reviewRequired: boolean;
  expirationCheckAt?: string;
}

export interface RegionTaxonomyNode {
  nodeId: string;
  regionId: FederationRegionId;
  code: string;
  name: string;
  parentId: string | null;
  depth: number;
  description: string;
  atomizationAxes: string[];
  childNodeIds: string[];
  isDiscoveredExpansion: boolean;
  createdAt: string;
}

// 13. Ten Universal Knowledge Memory Layers
export type MemoryLayerId =
  | 'working_knowledge_memory'
  | 'long_term_structured_knowledge'
  | 'episodic_research_memory'
  | 'source_provenance_memory'
  | 'mathematical_symbolic_memory'
  | 'entity_relationship_memory'
  | 'historical_temporal_memory'
  | 'experimental_observation_memory'
  | 'research_uncertainty_memory'
  | 'knowledge_evolution_memory';

// 14. Fourteen Complementary Retrieval Modes
export type HybridRetrievalMode =
  | 'exact'
  | 'full_text'
  | 'semantic'
  | 'vector'
  | 'graph_traversal'
  | 'entity'
  | 'mathematical'
  | 'multilingual'
  | 'temporal'
  | 'geographic'
  | 'evidence'
  | 'research_paper'
  | 'multimodal'
  | 'cross_disciplinary';

export interface RegionMetadataDefinition {
  regionId: FederationRegionId;
  regionNumber: number;
  codeName: string;
  title: string;
  idPrefix: string;
  storageDirName: string;
  scopeDescription: string;
  epistemicGuardrailNote: string;
  coupledLegacySystem?: 'HI-UEO' | 'HI-UKA' | null;
  isDiscoveredRegion: boolean;
  seedBranches: Array<{
    code: string;
    name: string;
    description: string;
    atomizationAxes?: string[];
    children?: Array<{ code: string; name: string; description: string }>;
  }>;
}

// 16. Strictly Honest Per-Region Inventory & Coverage Audit (18 distinct counters!)
export interface RegionInventoryDashboardAudit {
  generatedAt: string;
  regionId: FederationRegionId;
  title: string;
  storageRoot: string;
  coupledLegacySystem: 'HI-UEO' | 'HI-UKA' | null;
  taxonomyStats: {
    totalNodes: number;
    maxDepth: number;
    populatedNodesCount: number;
    uncoveredBranchesCount: number;
    uncoveredBranchLabels: string[];
  };
  recordCountsByType: {
    uniqueConcepts: number;
    uniqueEntities: number;
    structures: number;
    mechanisms: number;
    algorithms: number;
    theories: number;
    equations: number;
    mathematicalProofs: number;
    scientificObservations: number;
    experimentalRecords: number;
    publications: number;
    evidenceSupportedClaims: number;
    relationships: number;
    unresolvedQuestions: number;
  };
  verificationAndQuality: {
    verifiedRecords: number;
    recordsRequiringReview: number;
    disputedRecords: number;
    duplicateCandidatesBlocked: number;
    missingFieldsCount: number;
    safetyBlockedCount: number;
    meanIndependentSourceGroups: number;
    knowledgeStatusDistribution: Record<KnowledgeStatusClass, number>;
  };
  honestAssessmentNote: string;
}

export interface FederationInteropLink {
  linkId: string;
  sourceSystem: FederationRegionId | 'HI-UEO' | 'HI-UKA';
  sourceRecordId: string;
  sourceName: string;
  targetSystem: FederationRegionId | 'HI-UEO' | 'HI-UKA';
  targetRecordId: string;
  targetName: string;
  relationType: UniversalRelationType;
  basis: string;
  confidence: number;
  createdAt: string;
}

export interface TrillionScaleArchitectureReport {
  generatedAt: string;
  directiveTitle: string;
  longTermScaleTarget: string;
  initialTargetsPreserved: {
    hiUeoTarget: number;
    hiUeoCurrentRecords: number;
    hiUkaTarget: number;
    hiUkaCurrentRecords: number;
    note: string;
  };
  askAiGeminiCompliance: {
    askAiUsesGemini: false;
    verifiedFilesFreeOfGeminiFallback: boolean;
    provider: string;
  };
  phase1VaultAudit: {
    existingVaultDocs: number;
    existingVaultChunks: number;
    existingVaultGraphConcepts: number;
    existingKbEntries: number;
    existingUeoRecords: number;
    existingUkaRecords: number;
    existingUeoUkaInteropBridges: number;
    reusableSystems: string[];
  };
  federationSummary: {
    totalRegisteredRegions: number;
    coreRegionsCount: number;
    discoveredRegionsCount: number;
    totalUniqueConceptAndKnowledgeRecordsAcrossRegions: number;
    totalUniqueEntitiesAcrossRegions: number;
    totalTypedRelationshipsAcrossRegions: number;
    totalCrossRegionInteropLinks: number;
    strictIndependenceEnforced: boolean;
    zeroArtificialInflationVerified: boolean;
  };
  trillionScaleInfrastructureDesign: {
    architecturePattern: string;
    localHardwareProfile: {
      cpuCores: number;
      totalRamGB: number;
      freeDiskGB: number;
      maxLocalQuotaBytes: number;
    };
    distributedShardingStrategy: {
      hierarchicalPartitioning: string;
      horizontalConsistentHashing: string;
      contentAddressedObjectStore: string;
      tieredStorage: StorageTier[];
      capacityNote: string;
    };
    memoryLayersImplemented: Array<{ id: MemoryLayerId; role: string }>;
    retrievalModesSupported: HybridRetrievalMode[];
    acquisitionModalitiesSupported: string[];
  };
  regionDashboards: RegionInventoryDashboardAudit[];
  phasedImplementationPlan: Array<{
    phase: string;
    title: string;
    status: 'completed_audit' | 'implemented_architecture' | 'operational_foundation' | 'gated_future_scale';
    summary: string;
  }>;
}

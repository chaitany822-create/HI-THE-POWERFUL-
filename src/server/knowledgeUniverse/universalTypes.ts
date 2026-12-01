/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Universal Knowledge Architecture — Core Types, Strict Separation & Authenticity Contracts
 *
 * Enforces:
 *   - Strict separation between HI-UEO (System A: Engineering & Intelligence Ontology)
 *     and HI-UKA (System B: Universal Knowledge Atlas)
 *   - Section 6 Universal Typed Record Schemas (without forcing irrelevant fields)
 *   - Section 7 Authenticity, Epistemic Classification & Anti-Circular Provenance Rules
 *   - Section 5 Controlled Interoperability Layer Types
 *   - Section 9 Independent Inventory & Quality Audit Contracts
 */

export type KnowledgeRepositoryId = 'HI-UEO' | 'HI-UKA';

export type EpistemicStatus =
  | 'established_fact'
  | 'experimentally_supported'
  | 'peer_reviewed_research'
  | 'mathematical_proof'
  | 'widely_accepted_theory'
  | 'scientific_hypothesis'
  | 'theoretical_proposal'
  | 'engineering_design'
  | 'simulated_result'
  | 'historical_interpretation'
  | 'speculative_possibility'
  | 'unresolved_question';

export type UniversalRecordType =
  | 'concept'
  | 'structure'
  | 'entity'
  | 'algorithm'
  | 'theory'
  | 'principle'
  | 'mechanism'
  | 'operation'
  | 'evidence'
  | 'architecture'
  | 'historical_event'
  | 'research_question';

export type VerificationState =
  | 'verified'
  | 'requires_verification'
  | 'disputed'
  | 'superseded';

export interface ProvenanceSourceReference {
  sourceId: string;
  sourceName: string;
  authorityType:
    | 'peer_reviewed_journal'
    | 'standards_body'
    | 'textbook_canonical'
    | 'institutional_repository'
    | 'official_documentation'
    | 'historical_primary_source'
    | 'local_knowledge_vault'
    | 'mathematical_formalism';
  url?: string;
  licence: string;
  publicationDate?: string;
  independentGroupId: string; // Prevents treating mirrors/aggregators repeating one source as independent verification
  checksumSha256?: string;
  acquiredAt: string;
  excerptOrCitation: string;
}

export interface RecordVersionEntry {
  version: number;
  updatedAt: string;
  changeSummary: string;
  updatedBy: string;
  verificationState: VerificationState;
}

export interface UniversalKnowledgeRecord {
  // Core Identity (Mandatory for every record)
  recordId: string; // Strictly "UEO-..." for HI-UEO or "UKA-..." for HI-UKA
  repositoryId: KnowledgeRepositoryId;
  taxonomyNodeId: string; // Strictly "ueo_..." or "uka_..."
  parentCategory: string;
  subcategory: string;
  exactName: string;
  alternativeNames: string[];
  recordType: UniversalRecordType;
  formalDefinition: string;
  detailedExplanation: string;

  // Typed Optional Domain Facets (Section 6: only populate applicable facets)
  mathematicalRepresentation?: {
    notation: string;
    equations?: string[];
    spacesOrDomains?: string[];
    invariants?: string[];
  };
  structuralProfile?: {
    internalStructure: string;
    components: string[];
    properties: string[];
    complexityOrScale?: string;
  };
  operationalProfile?: {
    operations: string[];
    mechanisms: string[];
    governingPrinciples: string[];
    algorithms?: string[];
  };
  implementationProfile?: {
    applications: string[];
    engineeringImplementations?: string[];
    computationalImplementations?: string[];
    limitations: string[];
    failureConditions: string[];
  };
  evidenceAndEpistemics: {
    epistemicStatus: EpistemicStatus;
    verificationState: VerificationState;
    confidenceScore: number; // 0.0 - 1.0 calibrated score
    scientificEvidence: string[];
    sourceReferences: ProvenanceSourceReference[];
    independentVerificationCount: number; // Distinct independentGroupId count
  };
  relationalContext: {
    dependencies: string[];
    relatedConcepts: string[];
    relatedEntities: string[];
  };
  historicalContext?: {
    historicalDevelopment: string;
    keyContributors?: string[];
    eraOrYear?: string;
  };
  unresolvedQuestions: string[];
  versionHistory: RecordVersionEntry[];

  // Integrity & Deduplication Metadata
  normalizedNameKey: string;
  contentHashSha256: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaxonomyNode {
  nodeId: string; // Strictly prefixed "ueo_" or "uka_"
  repositoryId: KnowledgeRepositoryId;
  territoryCode: string; // e.g., "A".."Z" (UEO) or "A".."BC" (UKA)
  name: string;
  parentId: string | null;
  depth: number;
  description: string;
  expansionAxes: string[]; // Recursive decomposition axes (Concepts, Algorithms, Applications, etc.)
  childNodeIds: string[];
  isDiscoveredExpansion: boolean;
  createdAt: string;
}

export interface EntityRegistryEntry {
  entityId: string;
  repositoryId: KnowledgeRepositoryId;
  canonicalName: string;
  aliases: string[];
  recordIds: string[];
  taxonomyNodeIds: string[];
  updatedAt: string;
}

export interface RelationEdge {
  edgeId: string;
  repositoryId: KnowledgeRepositoryId;
  fromRecordId: string;
  toRecordId: string;
  relationType:
    | 'is_a'
    | 'part_of'
    | 'depends_on'
    | 'transforms_to'
    | 'generalizes'
    | 'implements'
    | 'causes'
    | 'contradicts'
    | 'evidences'
    | 'open_question_for';
  weight: number;
  provenanceNote: string;
  createdAt: string;
}

export interface EvidenceRecord {
  evidenceId: string;
  repositoryId: KnowledgeRepositoryId;
  recordId: string;
  epistemicStatus: EpistemicStatus;
  independentGroupId: string;
  sourceName: string;
  citationOrUrl: string;
  licence: string;
  verifiedAt: string;
  summary: string;
}

export interface InteropRelationType {
  type:
    | 'instantiated_in_science'
    | 'mathematical_foundation_of'
    | 'applied_in_domain'
    | 'engineered_from_principle'
    | 'experimental_validation_of'
    | 'historical_origin_of'
    | 'shared_concept_reference';
}

export interface InteropBridgeLink {
  bridgeId: string;
  ueoRecordId: string; // Must exist in HI-UEO
  ueoRecordName: string;
  ukaRecordId: string; // Must exist in HI-UKA
  ukaRecordName: string;
  relationType: InteropRelationType['type'];
  semanticDirection: 'ueo_to_uka' | 'uka_to_ueo' | 'bidirectional';
  rationale: string;
  sharedConcepts: string[];
  provenanceNote: string;
  confidenceScore: number;
  createdAt: string;
}

export interface RepositoryInventoryAuditReport {
  generatedAt: string;
  repositoryId: KnowledgeRepositoryId;
  repositoryTitle: string;
  storageRoot: string;
  targetInventory: number;
  completionPct: number;
  taxonomyStats: {
    rootTerritoriesCount: number;
    totalTaxonomyNodes: number;
    maxDepth: number;
    populatedNodesCount: number;
    uncoveredResearchTerritories: string[];
  };
  inventoryCounts: {
    totalDistinctRecords: number;
    totalConcepts: number;
    totalStructures: number;
    totalEntities: number;
    totalAlgorithms: number;
    totalTheories: number;
    totalPrinciples: number;
    totalEvidenceRecords: number;
    totalRelationships: number;
    totalResearchQuestions: number;
  };
  qualityAndIntegrity: {
    verifiedRecords: number;
    recordsRequiringVerification: number;
    disputedRecords: number;
    duplicateCandidates: number;
    missingInformationCount: number;
    brokenRelationships: number;
    meanIndependentSourcesPerRecord: number;
    taxonomyQualityScore: number; // 0..100
    epistemicDistribution: Record<EpistemicStatus, number>;
    sourceFreshnessSummary: {
      newestRecordDate: string | null;
      oldestRecordDate: string | null;
      recordsWithExplicitDates: number;
    };
  };
  honestCoverageNote: string;
}

export interface ArchitectureInspectionReport {
  generatedAt: string;
  strictCompliance: {
    ueoAndUkaStrictlySeparated: boolean;
    askAiGeminiFreeVerified: boolean;
    zeroFabricatedRecords: boolean;
    note: string;
  };
  existingSystemsInspection: Array<{
    componentName: string;
    pathOrModule: string;
    role: string;
    reusableFor: 'HI-UEO' | 'HI-UKA' | 'INTEROP' | 'VERIFICATION' | 'MODELS' | 'ASK_AI_PRESERVED';
    integrationConstraint: string;
  }>;
  ueoAudit: RepositoryInventoryAuditReport;
  ukaAudit: RepositoryInventoryAuditReport;
  interopSummary: {
    storageRoot: string;
    totalBridges: number;
    verifiedValidBridges: number;
    brokenBridges: number;
    sampleBridges: InteropBridgeLink[];
  };
  missingComponentsAndRoadmap: Array<{
    stage: string;
    component: string;
    purpose: string;
    status: 'implemented_foundation' | 'ready_for_controlled_expansion' | 'future_bulk_pipeline';
    licensingAndResourceGate: string;
  }>;
}

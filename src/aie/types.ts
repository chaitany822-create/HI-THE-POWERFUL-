/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 Artificial Intelligence Ecosystem — Core Types & Contracts
 */

// ==========================================
// 1. HI AIE (Artificial Intelligence Engine) Types
// ==========================================

export interface Tensor {
  shape: number[];
  data: Float32Array;
  strides: number[];
}

export type ActivationType = 'linear' | 'relu' | 'sigmoid' | 'tanh' | 'gelu' | 'softmax';

export interface NeuralLayer {
  name: string;
  type: 'dense' | 'conv2d' | 'maxpool2d' | 'dropout' | 'batchnorm' | 'flatten';
  weights?: Tensor;
  biases?: Tensor;
  activation?: ActivationType;
  inputShape: number[];
  outputShape: number[];
}

export interface TrainingConfig {
  epochs: number;
  batchSize: number;
  learningRate: number;
  optimizer: 'adam' | 'sgd' | 'rmsprop';
  lossFunction: 'mse' | 'binary_crossentropy' | 'categorical_crossentropy';
  earlyStoppingPatience?: number;
}

export interface TrainingMetricsEpoch {
  epoch: number;
  loss: number;
  accuracy: number;
  valLoss?: number;
  valAccuracy?: number;
  learningRate: number;
}

export interface MLModelSummary {
  algorithm: 'linear_regression' | 'logistic_regression' | 'kmeans' | 'decision_tree' | 'random_forest' | 'pca';
  parameters: Record<string, any>;
  trainAccuracy?: number;
  r2Score?: number;
  inertia?: number;
  featureImportances?: { feature: string; importance: number }[];
}

export interface CVFeatureResult {
  width: number;
  height: number;
  channels: number;
  edgeDensity: number;
  colorHistogram: { r: number[]; g: number[]; b: number[] };
  detectedObjects: { label: string; confidence: number; bbox: [number, number, number, number] }[];
  processedMatrixPreview: number[][]; // 2D downsampled kernel preview
}

export interface SpeechFeatureResult {
  sampleRate: number;
  durationSeconds: number;
  dominantFrequencies: number[];
  energyLevel: number;
  pitchHz: number;
  spectrogramFrames: number[][];
  phonemesEstimated: { phoneme: string; startSec: number; endSec: number }[];
  transcription: string;
}

export interface MultimodalAlignmentResult {
  textQuery: string;
  visualConcept: string;
  crossModalSimilarity: number; // 0 - 1
  jointEmbeddingDimension: number;
  attentionHeatmap: number[][];
  alignedTokens: { token: string; visualWeight: number }[];
}

export interface ModelProfileMetrics {
  name: string;
  architectureType: string;
  parameterCount: number;
  totalGFLOPS: number;
  memoryFootprintMB: {
    fp32: number;
    fp16: number;
    int8: number;
    int4: number;
  };
  latencyEstimatesMs: {
    cpu: number;
    gpu: number;
    edgeNpu: number;
  };
  recommendedQuantization: 'fp16' | 'int8' | 'int4';
}

export interface AgentWorkflowPlan {
  workflowId: string;
  goal: string;
  status: 'planning' | 'executing' | 'completed' | 'failed';
  steps: {
    id: string;
    stepIndex: number;
    name: string;
    toolName: string;
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
    inputData: Record<string, any>;
    outputData?: Record<string, any>;
    executionLog?: string;
  }[];
  trainingExperimentDetails?: {
    experimentName: string;
    datasetName: string;
    targetMetric: string;
    bestScore: number;
    status: 'idle' | 'running' | 'converged';
  };
}

export interface ResearchPaperAnalysis {
  paperTitle: string;
  authors: string[];
  publicationVenue: string;
  abstract: string;
  coreInnovations: string[];
  theoreticalFoundations: string[];
  experimentalFindings: { metric: string; baseline: number; proposed: number; delta: string }[];
  limitations: string[];
  futureResearchDirections: string[];
  methodologyScore: number; // 0 - 100
}

export interface AIEvalScorecard {
  modelName: string;
  accuracy: number;
  f1Score: number;
  precision: number;
  recall: number;
  bleuScore?: number;
  rougeL?: number;
  hallucinationRatePercent: number;
  biasSensitivityScore: number; // 0 (unbiased) - 100 (high bias)
  averageInferenceLatencyMs: number;
  safetyAlignmentRating: 'robust' | 'acceptable' | 'needs_tuning';
}

// ==========================================
// 2. HI GRE (Generative Response Engine) Types
// ==========================================

export type LLMProviderId = 'hi_native_llm' | 'hi_local_core';

export interface MultimodalAttachment {
  id: string;
  kind: 'image' | 'audio' | 'document' | 'video';
  filename: string;
  mimeType: string;
  sizeBytes: number;
  base64Data?: string;
  previewUrl?: string;
  extractedSummary?: string;
}

export interface TrainingReport {
  status: 'not_trained' | 'training' | 'completed';
  baseModel: string;
  adapterPath: string;
  method: string;
  datasets: string[];
  device: string;
  startedAt?: string;
  completedAt?: string;
  durationSeconds: number;
  stepsCompleted: number;
  epochsCompleted?: number;
  trainableParams?: number;
  totalParams?: number;
  initialTrainLoss?: number;
  finalTrainLoss?: number;
  evalLossBefore?: number;
  evalLossAfter?: number;
  perplexityBefore?: number;
  perplexityAfter?: number;
  peakMemoryMB?: number;
  checkpointPaths: string[];
  verifiedLoadable: boolean;
  verificationSample?: string;
}

export interface LLMProviderConfig {
  id: LLMProviderId;
  name: string;
  available: boolean;
  modelIdentifier: string;
  supportsStreaming: boolean;
  contextWindowTokens: number;
  requiresApiKey: boolean;
  apiKeyPresent: boolean;
}

export interface ResponsePlanStep {
  step: number;
  subGoal: string;
  targetFormat: 'text' | 'json' | 'code' | 'table';
  relevantSources: string[];
}

export interface GREAttachmentInput {
  id?: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'pdf' | 'audio' | 'text' | 'code';
  dataBase64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface ToolExecutionRecord {
  tool:
    | 'intent_router'
    | 'conversation_memory'
    | 'math_engine'
    | 'science_engine'
    | 'knowledge_base'
    | 'live_search'
    | 'multimodal_vision_doc'
    | 'translation_engine'
    | 'multilingual_engine'
    | 'code_engine'
    | 'instruction_constraint_solver'
    | 'neural_pattern_router'
    | 'pattern_generalizer'
    | 'deductive_logic_solver'
    | 'causal_reasoner'
    | 'moe_router'
    | 'civic_engine'
    | 'hypothesis_forge'
    | 'bayesian_reasoner'
    | 'abductive_reasoner'
    | 'open_problem_registry'
    | 'image_factory'
    | 'warp_router'
    | 'online_research'
    | 'llm_generator'
    | 'quality_validator'
    | 'query_intelligence_geography'
    | 'retrieval_relevance_gate'
    | 'query_answer_relevance_evaluator'
    | 'prompt_injection_guard'
    | 'pragmatic_reasoning_solver'
    | 'source_extraction_engine'
    | 'zip_archive_packager';
  label: string;
  status: 'executed' | 'skipped' | 'failed';
  latencyMs: number;
  summary: string;
}

export interface GREPromptContext {
  conversationId: string;
  userPrompt: string;
  systemInstruction?: string;
  dialogueHistory?: { role: 'user' | 'assistant' | 'system'; content: string }[];
  domainContext?: string[];
  attachments?: MultimodalAttachment[];
  mediaAttachments?: GREAttachmentInput[];
  preferredFormat?: 'markdown' | 'json' | 'structured_academic';
  responseLevel?: 'sorted' | 'mid' | 'high';
  modelPreference?: 'primary' | 'lora_adapted';
  temperature?: number;
  askAiNativeOnly?: boolean;
}

export interface GREResponseResult {
  id: string;
  providerUsed: LLMProviderId;
  modelUsed: string;
  generatedText: string;
  plan: ResponsePlanStep[];
  reasoningTrace: string[];
  toolsUsed?: ToolExecutionRecord[];
  routingDecision?: string;
  groundingSources?: { title: string; url: string; snippet?: string }[];
  structuredData?: Record<string, any>;
  audioWavBase64?: string;
  multimodalAnalysis?: {
    visionCaption?: string;
    ocrText?: string;
    audioTranscript?: string;
    documentMatches?: { title: string; score: number }[];
    videoFramesAnalyzed?: number;
    pipelineStages?: { stage: string; durationMs: number; detail: string }[];
  };
  qualityScore: {
    coherence: number;
    factualGroundedness: number;
    completeness: number;
    overall: number;
  };
  generationLatencyMs: number;
  tokensEstimated: {
    prompt: number;
    completion: number;
    total: number;
  };
}

// ==========================================
// 3. FIVE HI INNOVATIVE TECHNOLOGIES
// ==========================================

// Innovation A: Hypothesis Forge
export interface HypothesisItem {
  id: string;
  statement: string;
  underlyingAssumptions: string[];
  supportingEvidence: string[];
  opposingEvidence: string[];
  falsifiabilityScore: number; // 0 - 100
  proposedDistinguishingExperiment: {
    experimentName: string;
    independentVariable: string;
    dependentVariable: string;
    expectedOutcomeIfTrue: string;
    expectedOutcomeIfFalse: string;
  };
}

export interface HypothesisForgeResult {
  problemStatement: string;
  competingHypotheses: HypothesisItem[];
  recommendedDiscriminatorProtocol: string;
}

// Innovation B: Knowledge Evolution Engine
export interface KnowledgeEvolutionRecord {
  conceptId: string;
  conceptName: string;
  currentEstablishedFact: string;
  supersededConclusions: {
    priorAssertion: string;
    validityTimeframe: string;
    reasonForObsolescence: string;
    refutingPublication: string;
  }[];
  activeConflicts: {
    assertionA: string;
    sourceA: string;
    assertionB: string;
    sourceB: string;
    conflictType: 'empirical' | 'methodological' | 'interpretive';
  }[];
  provenanceChain: string[];
}

// Innovation C: Cross-Domain Discovery Engine
export interface CrossDomainBridge {
  domainA: string;
  conceptA: string;
  domainB: string;
  conceptB: string;
  structuralAnalogy: string;
  mathematicalIsomorphism: string;
  testableResearchOpportunity: string;
  evaluatedSignificance: 'breakthrough' | 'high' | 'moderate' | 'speculative';
  evidenceScore: number; // 0 - 100
}

// Innovation D: Self-Auditing Intelligence
export interface AuditIssue {
  claim: string;
  issueType: 'unsupported_assertion' | 'potential_contradiction' | 'epistemic_uncertainty' | 'extrapolation';
  severity: 'high' | 'medium' | 'low';
  explanation: string;
  remedyAction: string;
  sentToPardaForVerification: boolean;
}

export interface SelfAuditReport {
  textAudited: string;
  auditorConfidenceScore: number;
  issuesIdentified: AuditIssue[];
  auditorEpistemicWarning: string;
  passedAudit: boolean;
}

// Innovation E: Computational Invention Engine
export interface InventionConcept {
  id: string;
  engineeringChallenge: string;
  mathematicalFormulation: string;
  governingScientificPrinciples: string[];
  proposedArchitecture: string;
  simulationParameters: { parameter: string; valueRange: string; unit: string }[];
  evaluatedConstraints: { constraint: string; status: 'satisfied' | 'borderline' | 'violated' }[];
  testablePhysicalProposal: string;
  noveltyScore: number; // 0 - 100
}

// ==========================================
// 4. HI PARDA (Precision, Accuracy, Reliability, Data & Attribution)
// ==========================================

export interface PardaVerificationResult {
  claim: string;
  verdict: 'verified' | 'refuted' | 'disputed' | 'unverifiable';
  sourceReliabilityScore: number; // 0 - 100
  corroboratingSources: { source: string; domainAuthority: number; citationString: string }[];
  contradictingSources: { source: string; reason: string }[];
  attributionCompleteness: number; // 0 - 100%
  pardaConfidence: number;
}

export type { DatasetProfile, DeploymentSpecification } from '../aidev/devStudio';

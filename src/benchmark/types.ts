/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 — 699-Question 20-Domain Intelligence Benchmark Types
 */

export type BenchmarkQuestionType =
  | 'factual'
  | 'conceptual'
  | 'reasoning'
  | 'calculation'
  | 'application'
  | 'cross_domain';

export type BenchmarkDomainId =
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'mathematics'
  | 'computer_science_ai'
  | 'earth_space_science'
  | 'engineering_technology'
  | 'medicine_health'
  | 'economics_finance'
  | 'history'
  | 'geography'
  | 'law_civics'
  | 'philosophy_logic'
  | 'psychology_neuroscience'
  | 'literature_linguistics'
  | 'art_culture'
  | 'environmental_science'
  | 'agriculture_food_science'
  | 'sociology_anthropology'
  | 'practical_reasoning';

export interface BenchmarkDomainMeta {
  id: BenchmarkDomainId;
  name: string;
  targetCount: number;
}

export interface BenchmarkQuestion {
  id: string;
  domainId: BenchmarkDomainId;
  domainName: string;
  questionType: BenchmarkQuestionType;
  prompt: string;
  referenceAnswer: string;
  keyPoints: string[];
  expectsUncertaintyHandling?: boolean;
  exactNumericExpected?: string;
  isUnseenRetest?: boolean;
}

export interface BenchmarkDimensionScores {
  accuracy: number;
  reasoning: number;
  completeness: number;
  uncertaintyHandling: number;
  overall: number;
}

export interface BenchmarkQuestionResult {
  questionId: string;
  domainId: BenchmarkDomainId;
  domainName: string;
  questionType: BenchmarkQuestionType;
  prompt: string;
  referenceAnswer: string;
  hiResponse: string;
  scores: BenchmarkDimensionScores;
  evaluatorNotes: string;
  gradingMethod: 'exact_math' | 'llm_rubric' | 'deterministic_rubric';
  modelUsed: string;
  toolsExecuted: string[];
  latencyMs: number;
  batchIndex: number;
  isUnseenRetest: boolean;
  evaluatedAt: string;
}

export interface DomainPerformanceStat {
  domainId: BenchmarkDomainId;
  domainName: string;
  targetCount: number;
  evaluatedCount: number;
  accuracy: number;
  reasoning: number;
  completeness: number;
  uncertaintyHandling: number;
  overall: number;
}

export interface WeakDomainRecommendation {
  domainId: BenchmarkDomainId;
  domainName: string;
  overallScore: number;
  primaryWeakness: 'accuracy' | 'reasoning' | 'completeness' | 'uncertainty_handling';
  recommendation: string;
}

export interface BenchmarkRunRecord {
  id: string;
  label: string;
  mode: 'full_699' | 'unseen_retest';
  batchSize: number;
  status: 'pending' | 'in_progress' | 'completed';
  createdAt: string;
  updatedAt: string;
  totalQuestions: number;
  evaluatedCount: number;
  batchesCompleted: number;
  questionIds: string[];
  questionPool?: BenchmarkQuestion[];
  results: BenchmarkQuestionResult[];
  overallScores: BenchmarkDimensionScores;
  domainStats: DomainPerformanceStat[];
  weakDomains: WeakDomainRecommendation[];
  diagnosticDisclaimer: string;
}

export interface BenchmarkRunSummary {
  id: string;
  label: string;
  mode: 'full_699' | 'unseen_retest';
  batchSize: number;
  status: 'pending' | 'in_progress' | 'completed';
  createdAt: string;
  updatedAt: string;
  totalQuestions: number;
  evaluatedCount: number;
  batchesCompleted: number;
  overallScores: BenchmarkDimensionScores;
  weakDomainCount: number;
}

export interface BenchmarkCatalogInfo {
  totalQuestions: number;
  domainCount: number;
  domains: BenchmarkDomainMeta[];
  typeDistribution: Record<BenchmarkQuestionType, number>;
  diagnosticDisclaimer: string;
}

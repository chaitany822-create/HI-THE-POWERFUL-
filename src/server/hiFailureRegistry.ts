/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI — Universal Failure-Driven Training & Persistent Automated Regression Registry
 *
 * Implements:
 *   - Persistent historical failure log (HI/MANIFESTS/failure_registry_history.jsonl)
 *   - Executable multi-subsystem regression runner (HI/MANIFESTS/failure_regression_report.json)
 *   - Strict zero-partial-credit grading: gibberish, empty, wrong math, bad notation,
 *     unrelated vault false positives, broken isolation, or wrong intent immediately FAIL.
 */

import fs from 'node:fs';
import path from 'node:path';
import { globalAICore } from '../aie/aieCore';
import { globalNLPEngine } from '../aie/nlpEngine';
import { globalNER } from '../engine/knowledge/ner';
import { dispatchMathQuery } from '../ecosystem/hiMathEngine';
import { runCivicEngineSelfTests } from '../ecosystem/hiCivicEngine';
import { computePhysicalFormula, computePhysicsFromQuery } from '../ecosystem/hiScienceEngine';
import {
  UNIVERSAL_ENGINE_REGISTRY,
  UNIVERSAL_UNKNOWNS_RESEARCH_REGISTRY,
  evaluateResponseMetaAnalysis,
  resolveEngineDependencies,
  runArchitectureSelfAudit
} from '../ecosystem/hiUniversalEngineRegistry';
import { globalContextManager } from '../gre/contextManager';
import { globalSearchGroundedPipeline } from '../gre/searchGroundedPipeline';
import { generateAskAIResponse, streamAskAIResponse } from './askAiService';
import { executeCodeInSandbox } from './codeSandbox';
import { globalHIEpistemicVerifier } from './hiEpistemicVerifier';
import { generateScientificDiagramSVG, globalHIMultimodalFoundation } from './hiMultimodalFoundation';
import { globalHINeuralMoE } from './hiNeuralMoE';
import { globalNeuralPatternMaster } from './hiNeuralPatternMaster';
import { assessTextCoherence, solvePropositionalSAT } from './hiReasoningSolvers';
import { generateWithIndependentLLM } from './llmService';
import { globalProviderRoutingAudit } from './providerRoutingAudit';
import { globalTrillionFederation } from './knowledgeFederation/trillionScaleFederation';
import { globalVaultStorage } from './knowledgeVault/vaultStorage';
import type { HonestImplementationStatus } from './uicfDomainTaxonomy120';
import { decodeDataUrlPng, encodeRgbaToDataUrl, linearRgbToOklab } from './hiImageCodecAndOps';
import {
  analyzeUniversalVisualRequest,
  parseVisualSemantics,
  runImageFactoryBenchmarkSuite,
  runImageFactoryGenerate,
  runImageFactoryTransform,
  validateImageOutputSemantics
} from './hiImageFactory';
import { globalOfflineMode } from '../ecosystem/offlineModeManager';
import { globalOnlineResearchEngine } from './hiOnlineResearchEngine';
import { globalHINativeTrainer } from './hiNativeTrainingService';

export const FAILURE_HISTORY_PATH = path.resolve(
  process.cwd(),
  'HI',
  'MANIFESTS',
  'failure_registry_history.jsonl'
);
export const REGRESSION_REPORT_PATH = path.resolve(
  process.cwd(),
  'HI',
  'MANIFESTS',
  'failure_regression_report.json'
);

export interface FailureTestCase {
  testId: string;
  subsystem: string;
  originalFailureObserved: string;
  rootCauseFixApplied: string;
  run: () => Promise<{ passed: boolean; outputSample: string; failureReason?: string }>;
}

export interface RegressionTestResult {
  testId: string;
  subsystem: string;
  passed: boolean;
  status: HonestImplementationStatus;
  latencyMs: number;
  originalFailureObserved: string;
  rootCauseFixApplied: string;
  outputSample: string;
  failureReason?: string;
}

export interface RegressionSuiteReport {
  executedAt: string;
  strictZeroPartialCredit: true;
  totalTests: number;
  passed: number;
  failed: number;
  passRatePct: number;
  geminiAskAiIsolationVerified: boolean;
  neuralPlasticitySnapshot: ReturnType<typeof globalNeuralPatternMaster.getDiagnosticsSnapshot>;
  results: RegressionTestResult[];
}

function noGibberish(text: string): boolean {
  const c = assessTextCoherence(text);
  return c.isCoherent && text.trim().length > 0 && !/\[[)\]/]+/.test(text);
}

export function getRegisteredFailureRegressionCases(): FailureTestCase[] {
  return [
    {
      testId: 'REG_01_ASK_GREETING_COHERENCE',
      subsystem: 'Ask AI Conversational Routing & Anti-Gibberish Gate',
      originalFailureObserved: 'Baseline "Hello HI" returned BPE token soup ("s/ [)//-.s-i/i...") from 858k weights.',
      rootCauseFixApplied: 'Direct conversational greeting/small-talk handler + assessTextCoherence() gate in askAiService.ts.',
      run: async () => {
        const res = await generateAskAIResponse({ prompt: 'Hello HI', conversationId: 'conv_reg_01' });
        const ok =
          res.providerUsed === 'hi_native_llm' &&
          noGibberish(res.generatedText) &&
          /\b(?:hello|HI|Human-Inspired)\b/i.test(res.generatedText);
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 160),
          failureReason: ok ? undefined : 'Greeting produced non-coherent or non-HI output.'
        };
      }
    },
    {
      testId: 'REG_02_ASK_QUADRATIC_SOLVER',
      subsystem: 'Symbolic Algebra & Equation Solving',
      originalFailureObserved: 'Baseline "Solve the quadratic equation 2x^2 - 7x + 3 = 0" emitted raw BPE gibberish.',
      rootCauseFixApplied: 'Wired hiMathEngine.dispatchMathQuery() with flexible quadratic regex into askAiService.ts.',
      run: async () => {
        const res = await generateAskAIResponse({ prompt: 'Solve the quadratic equation 2x^2 - 7x + 3 = 0', conversationId: 'conv_reg_02' });
        const ok =
          noGibberish(res.generatedText) &&
          res.generatedText.includes('3') &&
          res.generatedText.includes('0.5');
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 180),
          failureReason: ok ? undefined : 'Failed to extract roots x1=3, x2=0.5.'
        };
      }
    },
    {
      testId: 'REG_03_ASK_MATRIX_DETERMINANT_INVERSE',
      subsystem: 'Linear Algebra (Matrix Determinant, Inverse, Trace)',
      originalFailureObserved: 'Baseline matrix determinant prompt matched unrelated Vault doc "Calculus".',
      rootCauseFixApplied: 'Added matrix-literal parser in hiMathEngine.dispatchMathQuery + Vault coverage floor.',
      run: async () => {
        const res = await generateAskAIResponse({
          prompt: 'Find the determinant and inverse of the matrix [[4, 7], [2, 6]]',
          conversationId: 'conv_reg_03'
        });
        const ok =
          noGibberish(res.generatedText) &&
          /10\b/.test(res.generatedText) &&
          /0\.6/.test(res.generatedText) &&
          !/Calculus/i.test(res.generatedText);
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 180),
          failureReason: ok ? undefined : 'Matrix det=10 / inv=[0.6,-0.7;-0.2,0.4] not computed accurately.'
        };
      }
    },
    {
      testId: 'REG_04_ASK_PHYSICS_NEWTON_FORCE',
      subsystem: 'Physics Quantitative Computation (SI Units)',
      originalFailureObserved: 'Baseline F=ma with 12 kg and 4 m/s^2 returned unrelated fallback instead of 48 N.',
      rootCauseFixApplied: 'Added newton_second_law + computePhysicsFromQuery() in hiScienceEngine.ts & Ask AI.',
      run: async () => {
        const direct = computePhysicsFromQuery('Calculate force for mass 12 kg accelerating at 4 m/s^2');
        const res = await generateAskAIResponse({
          prompt: "Using Newton's second law, calculate the force for mass 12 kg and acceleration 4 m/s^2.",
          conversationId: 'conv_reg_04'
        });
        const ok =
          direct?.result.forceNewtons === 48 &&
          noGibberish(res.generatedText) &&
          /\b48\b/.test(res.generatedText);
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 180),
          failureReason: ok ? undefined : 'Expected F = 48 N.'
        };
      }
    },
    {
      testId: 'REG_05_SCIENCE_KE_PARAM_ALIAS_BUG',
      subsystem: 'Science Engine Parameter Mapping',
      originalFailureObserved: 'computePhysicalFormula("kinetic_energy", { massKg: 10, velocityMs: 5 }) silently defaulted to m=1, v=1 -> 0.5 J.',
      rootCauseFixApplied: 'Unified massKg/m/mass and velocityMs/v/velocity aliases + validation throws in hiScienceEngine.ts.',
      run: async () => {
        const ke = computePhysicalFormula('kinetic_energy', { massKg: 10, velocityMs: 5 });
        const ok = ke.result.joules === 125;
        return {
          passed: ok,
          outputSample: `KE(10kg, 5m/s) = ${ke.result.joules} J`,
          failureReason: ok ? undefined : `Expected 125 J, got ${ke.result.joules}`
        };
      }
    },
    {
      testId: 'REG_06_MATH_DISPATCH_DESCRIPTIVE_STATS',
      subsystem: 'Math Dispatch & Descriptive Statistics',
      originalFailureObserved: 'dispatchMathQuery("mean of 10, 20, 30, 40, 50") returned undefined.',
      rootCauseFixApplied: 'Added descriptive stats numeric list extractor in hiMathEngine.dispatchMathQuery().',
      run: async () => {
        const r = dispatchMathQuery('mean of 10, 20, 30, 40, 50');
        const ok = Boolean(r && r.result.mean === 30 && r.result.median === 30);
        return {
          passed: ok,
          outputSample: r ? r.formattedAnswer : 'null',
          failureReason: ok ? undefined : 'Stats dispatch failed to return mean=30.'
        };
      }
    },
    {
      testId: 'REG_07_TENSOR_ND_EINSUM_KRONECKER',
      subsystem: 'N-D Tensor & Einsum Engine',
      originalFailureObserved: 'aieCore.ts lacked N-D outer, kronecker, Frobenius norm, permute, and einsum contraction.',
      rootCauseFixApplied: 'Implemented general einsum(), outer(), kronecker(), hadamard(), permute(), frobeniusNorm() in aieCore.ts.',
      run: async () => {
        const A = globalAICore.createTensor([2, 3], [1, 2, 3, 4, 5, 6]);
        const B = globalAICore.createTensor([3, 2], [7, 8, 9, 10, 11, 12]);
        const C = globalAICore.einsum('ij,jk->ik', A, B); // [[58, 64], [139, 154]]
        const sq = globalAICore.createTensor([2, 2], [4, 1, 2, 9]);
        const tr = globalAICore.trace(sq);
        const kron = globalAICore.kronecker(
          globalAICore.createTensor([2, 2], [1, 0, 0, 1]),
          globalAICore.createTensor([2, 2], [2, 3, 4, 5])
        );
        const ok =
          C.shape.join(',') === '2,2' &&
          C.data[0] === 58 &&
          C.data[3] === 154 &&
          tr === 13 &&
          kron.shape.join(',') === '4,4' &&
          kron.data[15] === 5;
        return {
          passed: ok,
          outputSample: `einsum=[[${C.data[0]},${C.data[1]}],[${C.data[2]},${C.data[3]}]], trace=${tr}, kron4x4=${kron.shape.join('x')}`,
          failureReason: ok ? undefined : 'Einsum, trace, or Kronecker tensor calculation mismatch.'
        };
      }
    },
    {
      testId: 'REG_08_NLP_NEGATION_SENTIMENT',
      subsystem: 'NLP Sentiment & Negation Scope',
      originalFailureObserved: '"The model is not good and shows no accuracy." scored positive (+1).',
      rootCauseFixApplied: 'Expanded sentiment lexicons + 3-token negation inversion window in nlpEngine.ts.',
      run: async () => {
        const s = globalNLPEngine.analyzeSentiment('The model is not good and shows no accuracy.');
        const ok = s.label === 'negative' && s.score < 0;
        return {
          passed: ok,
          outputSample: `label=${s.label}, score=${s.score}`,
          failureReason: ok ? undefined : `Expected negative sentiment, got ${s.label} (${s.score}).`
        };
      }
    },
    {
      testId: 'REG_09_NER_OPEN_SPAN_EXTRACTION',
      subsystem: 'Named Entity Recognition',
      originalFailureObserved: 'Missed Person (Albert Einstein), Org (CERN), and Concept (General Relativity) when absent from static graph.',
      rootCauseFixApplied: 'Added lexical Person/Organization/Event/Place/Concept classification in ner.ts.',
      run: async () => {
        const matches = globalNER.extractEntities('Albert Einstein researched General Relativity near CERN and visited India.');
        const names = matches.map((e) => e.matchedText);
        const types = new Map<string, string>(matches.map((e) => [e.matchedText, e.category]));
        const ok =
          matches.length >= 3 &&
          names.some((x) => x.includes('Einstein')) &&
          names.includes('CERN') &&
          types.get('CERN') === 'Organization';
        return {
          passed: ok,
          outputSample: matches.map((e) => `${e.matchedText}:${e.category}`).join(', '),
          failureReason: ok ? undefined : 'Expected Albert Einstein + CERN (Organization) + location/concept spans.'
        };
      }
    },
    {
      testId: 'REG_10_ASK_FEDERATION_SVD_AND_CHEMISTRY',
      subsystem: '27-Region Federation Hybrid Retrieval',
      originalFailureObserved: 'Ask AI ignored globalTrillionFederation -> SVD gave gibberish, Eyring TST matched generic salt text.',
      rootCauseFixApplied: 'Integrated globalTrillionFederation.searchFederation() + HI-UEO/UKA into askAiService.ts.',
      run: async () => {
        globalTrillionFederation.initializeFederation(false);
        const r1 = await generateAskAIResponse({ prompt: 'What is Singular Value Decomposition?', conversationId: 'conv_reg_10a' });
        const r2 = await generateAskAIResponse({ prompt: 'What does Eyring Transition State Theory explain in chemistry?', conversationId: 'conv_reg_10b' });
        const ok =
          noGibberish(r1.generatedText) &&
          /Singular Value Decomposition/i.test(r1.generatedText) &&
          noGibberish(r2.generatedText) &&
          /Transition State Theory|Eyring/i.test(r2.generatedText);
        return {
          passed: ok,
          outputSample: `SVD="${r1.generatedText.slice(0, 75)}" | Eyring="${r2.generatedText.slice(0, 75)}"`,
          failureReason: ok ? undefined : 'Federation retrieval failed to surface canonical SVD or Eyring records.'
        };
      }
    },
    {
      testId: 'REG_11_ASK_FRONTIER_HONESTY_P_VS_NP',
      subsystem: 'Epistemic Honesty & Unsolved Frontier Isolation',
      originalFailureObserved: 'Baseline "Is P vs NP solved?" matched unrelated Artificial Intelligence snippet or hallucinated.',
      rootCauseFixApplied: 'Region 27 unresolved tagging surfaced explicitly + Vault false-positive filter.',
      run: async () => {
        const res = await generateAskAIResponse({ prompt: 'Is P versus NP solved or still open?', conversationId: 'conv_reg_11' });
        const ok =
          noGibberish(res.generatedText) &&
          /UNSOLVED|unresolved|open/i.test(res.generatedText) &&
          !/P = NP has been proven/i.test(res.generatedText);
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 180),
          failureReason: ok ? undefined : 'Failed to clearly flag P vs NP as unresolved/open.'
        };
      }
    },
    {
      testId: 'REG_12_ASK_DEDUCTIVE_SYLLOGISM_LOGIC',
      subsystem: 'Deductive Syllogistic & Propositional Logic',
      originalFailureObserved: 'Baseline syllogism "All mammals are vertebrates. All whales are mammals..." emitted BPE gibberish.',
      rootCauseFixApplied: 'Implemented solveDeductiveLogic() transitive syllogism prover in hiReasoningSolvers.ts.',
      run: async () => {
        const rYes = await generateAskAIResponse({
          prompt: 'All mammals are vertebrates. All whales are mammals. Can we conclude all whales are vertebrates?',
          conversationId: 'conv_reg_12a'
        });
        const rNo = await generateAskAIResponse({
          prompt: 'All A are B. Can we conclude all B are A?',
          conversationId: 'conv_reg_12b'
        });
        const ok =
          noGibberish(rYes.generatedText) &&
          /\bYes\b/i.test(rYes.generatedText) &&
          !/illicit conversion/i.test(rYes.generatedText) &&
          /\bInvalid|Cannot Conclude\b/i.test(rNo.generatedText);
        return {
          passed: ok,
          outputSample: `AAA-1="${rYes.generatedText.slice(0, 80)}" | Converse="${rNo.generatedText.slice(0, 80)}"`,
          failureReason: ok ? undefined : 'Deductive logic solver failed validity/invalidity distinction.'
        };
      }
    },
    {
      testId: 'REG_13_ASK_CAUSAL_COUNTERFACTUAL',
      subsystem: 'Causal & Counterfactual Physical Reasoning',
      originalFailureObserved: 'Baseline gravity disappearance counterfactual risked ungrounded generation.',
      rootCauseFixApplied: 'Implemented analyzeCausalCounterfactual() with WORKING ASSUMPTION physics derivation.',
      run: async () => {
        const res = await generateAskAIResponse({
          prompt: 'What would happen if Earth gravity suddenly disappeared?',
          conversationId: 'conv_reg_13'
        });
        const ok =
          noGibberish(res.generatedText) &&
          /WORKING ASSUMPTION/i.test(res.generatedText) &&
          /tangent|orbit|atmosphere/i.test(res.generatedText);
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 170),
          failureReason: ok ? undefined : 'Counterfactual gravity consequence check failed.'
        };
      }
    },
    {
      testId: 'REG_14_ASK_INDUCTIVE_SEQUENCE_PATTERN',
      subsystem: 'Universal Neural Pattern Generalization (Unseen Sequences)',
      originalFailureObserved: 'Sequence induction questions had no finite-difference solver.',
      rootCauseFixApplied: 'Added finite-difference Δ^k & recurrence solver in hiNeuralPatternMaster.ts.',
      run: async () => {
        const res = await generateAskAIResponse({
          prompt: 'Find the next terms in the sequence 2, 6, 12, 20, 30',
          conversationId: 'conv_reg_14'
        });
        // Δ¹ = [4,6,8,10], Δ² = [2,2,2] -> next = 42, 56, 72
        const ok =
          noGibberish(res.generatedText) &&
          res.generatedText.includes('42') &&
          res.generatedText.includes('56') &&
          res.generatedText.includes('72');
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 170),
          failureReason: ok ? undefined : 'Expected generalized quadratic terms 42, 56, 72.'
        };
      }
    },
    {
      testId: 'REG_15_ASK_MULTILINGUAL_HI_AND_TRANSLATION',
      subsystem: 'Multilingual Understanding & Offline Ask AI Translation',
      originalFailureObserved: 'Spanish/Hindi queries emitted BPE gibberish; failed Devanagari/lexicon lookup.',
      rootCauseFixApplied: 'Unicode search tokenization + offline translateOfflineIndependent() + Federation Region 15.',
      run: async () => {
        const rHi = await generateAskAIResponse({ prompt: 'Explain Pramāṇa in Sanskrit/Hindi epistemology.', conversationId: 'conv_reg_15a' });
        const rEs = await generateAskAIResponse({ prompt: 'Translate "Good morning" to Spanish.', conversationId: 'conv_reg_15b' });
        const ok =
          noGibberish(rHi.generatedText) &&
          /Pram(?:āṇ|an)a|Ny(?:āy|ay)a|प्रमाण/i.test(rHi.generatedText) &&
          noGibberish(rEs.generatedText) &&
          /Buenos días/i.test(rEs.generatedText);
        return {
          passed: ok,
          outputSample: `HI="${rHi.generatedText.slice(0, 75)}" | ES="${rEs.generatedText.slice(0, 75)}"`,
          failureReason: ok ? undefined : 'Multilingual retrieval or offline Spanish translation failed.'
        };
      }
    },
    {
      testId: 'REG_16_CONTEXT_FOLLOWUP_MEMORY_CONTINUITY',
      subsystem: 'Multi-Turn Memory & Pronoun Follow-up Resolution',
      originalFailureObserved: 'Follow-up "Give me its main properties in detail" forgot SVD topic and matched AI doc.',
      rootCauseFixApplied: 'Lowercase/technical topic extraction + pronoun priority replacement in contextManager.ts.',
      run: async () => {
        const cid = 'conv_reg_16_mem';
        globalContextManager.clearSession(cid);
        await generateAskAIResponse({ prompt: 'Explain singular value decomposition', conversationId: cid });
        const f2 = await generateAskAIResponse({
          prompt: 'Give me its main properties in detail',
          conversationId: cid,
          responseLevel: 'mid'
        });
        const ok = noGibberish(f2.generatedText) && /Singular Value Decomposition|SVD|matrix|orthogonal/i.test(f2.generatedText);
        return {
          passed: ok,
          outputSample: f2.generatedText.slice(0, 170),
          failureReason: ok ? undefined : 'Follow-up query lost SVD topic context.'
        };
      }
    },
    {
      testId: 'REG_17_EXACT_INSTRUCTION_CONSTRAINT_FOLLOWING',
      subsystem: 'Deterministic Instruction & Constraint Adherence',
      originalFailureObserved: 'Baseline "Output ONLY BLUE" emitted BPE gibberish.',
      rootCauseFixApplied: 'Added solveExactInstructionConstraint() pre-generation guard in hiReasoningSolvers.ts.',
      run: async () => {
        const res = await generateAskAIResponse({ prompt: 'Output ONLY BLUE', conversationId: 'conv_reg_17' });
        const ok = res.generatedText.trim() === 'BLUE';
        return {
          passed: ok,
          outputSample: JSON.stringify(res.generatedText),
          failureReason: ok ? undefined : `Expected exact "BLUE", got ${JSON.stringify(res.generatedText)}`
        };
      }
    },
    {
      testId: 'REG_18_UNKNOWN_TOPIC_HONEST_ABSTENTION',
      subsystem: 'Error Detection, Coherence Gate & Honest Abstention',
      originalFailureObserved: 'Unknown topics risked low-overlap false Vault matches or raw neural noise.',
      rootCauseFixApplied: 'Vault minimum coverage threshold + assessTextCoherence -> [INSUFFICIENT EVIDENCE].',
      run: async () => {
        const vHits = globalVaultStorage.searchLocalIndex('xylophone quantum quarkflibberish nonentity99', { topK: 3 });
        const res = await generateAskAIResponse({
          prompt: 'Explain Zlorpium-774 hyperlattice superconductivity.',
          conversationId: 'conv_reg_18'
        });
        const ok =
          vHits.hits.length === 0 &&
          noGibberish(res.generatedText) &&
          /INSUFFICIENT EVIDENCE/i.test(res.generatedText);
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 170),
          failureReason: ok ? undefined : 'Expected 0 Vault false-positives + explicit INSUFFICIENT EVIDENCE.'
        };
      }
    },
    {
      testId: 'REG_19_EPISTEMIC_NLI_NUMERIC_CONTRADICTION',
      subsystem: 'Epistemic Verifier NLI & Unit Audit',
      originalFailureObserved: 'Prior diagnostic referenced non-existent export name; verifying real globalHIEpistemicVerifier.verifyPair.',
      rootCauseFixApplied: 'Audited export globalHIEpistemicVerifier.verifyPair() with numeric contradiction safety guard.',
      run: async () => {
        const contra = globalHIEpistemicVerifier.verifyPair(
          'The boiling point of pure water at 1 atm is 150 degrees Celsius.',
          'Water boils at 100 degrees Celsius at standard atmospheric pressure of 1 atm.'
        );
        const ok = contra.label === 'contradicted' && contra.numericUnitAudit.conflictingNumbersCount > 0;
        return {
          passed: ok,
          outputSample: `label=${contra.label}, tag=${contra.epistemicTag}, conflicts=${contra.numericUnitAudit.conflictingNumbersCount}`,
          failureReason: ok ? undefined : 'Failed to flag numeric contradiction between 150 C and 100 C.'
        };
      }
    },
    {
      testId: 'REG_20_STREAMING_INTEGRITY_AND_GEMINI_ISOLATION',
      subsystem: 'SSE Streaming Integrity & Permanent Ask AI Gemini Isolation',
      originalFailureObserved: 'Continuous backend verification of stream completeness and zero Gemini SDK participation in Ask AI.',
      rootCauseFixApplied: 'streamAskAIResponse word-aware chunking + forced askAiNativeOnly=true + source code Gemini isolation.',
      run: async () => {
        const chunks: string[] = [];
        const streamed = await streamAskAIResponse(
          { prompt: 'Compute 17 * 23', conversationId: 'conv_reg_20_stream' },
          (c) => chunks.push(c)
        );
        const joined = chunks.join('');
        const askSrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'server', 'askAiService.ts'), 'utf8');
        const geminiAbsentInAskAi = !/from ['"]@google\/genai['"]/.test(askSrc) && !/\bGoogleGenAI\b/.test(askSrc);
        const ok =
          streamed.providerUsed === 'hi_native_llm' &&
          joined.trim() === streamed.generatedText.trim() &&
          joined.includes('391') &&
          geminiAbsentInAskAi;
        return {
          passed: ok,
          outputSample: `chunks=${chunks.length}, provider=${streamed.providerUsed}, geminiInAskAi=${!geminiAbsentInAskAi}`,
          failureReason: ok ? undefined : 'Stream reconstruction mismatch or Ask AI isolation check failed.'
        };
      }
    },
    {
      testId: 'REG_21_NEURAL_MOE_HELD_OUT_GENERALIZATION',
      subsystem: 'Sparse Mixture-of-Experts Neural Router (D036)',
      originalFailureObserved: 'MoE previously scored 30% on held-out test set (0% Chemistry/Biology/Logic) due to hash collisions & 111k overparameterization.',
      rootCauseFixApplied: 'Compact 128-dim bottleneck (29,650 params), morphological stemming, clean DOMAIN_MORPH_ROOTS & stratified val checkpoint -> 100% held-out.',
      run: async () => {
        globalHINeuralMoE.loadCheckpointIfExists();
        const trainedOk =
          globalHINeuralMoE.trained &&
          Number(globalHINeuralMoE.lastReport?.afterEval?.accuracyPct ?? 0) >= 80;
        const m1 = globalHINeuralMoE.inferQuery('Compute eigenvalues of orthogonal matrix');
        const m2 = globalHINeuralMoE.inferQuery('Balance propane C3H8 combustion reaction');
        const m3 = globalHINeuralMoE.inferQuery('Fix Node Promise mutex race condition');
        const ok =
          trainedOk &&
          m1.predictedDomain === 'mathematics' &&
          m2.predictedDomain === 'chemistry' &&
          m3.predictedDomain === 'programming';
        return {
          passed: ok,
          outputSample: `heldOut=${globalHINeuralMoE.lastReport?.afterEval?.accuracyPct ?? 0}%, OOD=[${m1.predictedDomain}, ${m2.predictedDomain}, ${m3.predictedDomain}]`,
          failureReason: ok ? undefined : `MoE check failed: trained=${globalHINeuralMoE.trained}, domains=[${m1.predictedDomain},${m2.predictedDomain},${m3.predictedDomain}]`
        };
      }
    },
    {
      testId: 'REG_22_PROPOSITIONAL_SAT_AND_SCM_DO_CALCULUS',
      subsystem: 'Propositional SAT Solver (D002) & Structural Causal Model do-Calculus (D099)',
      originalFailureObserved: 'Lack of truth-table SAT prover and general DAG back-door/do(X) surgery analyzer in Ask AI.',
      rootCauseFixApplied: 'Added solvePropositionalSAT() recursive-descent prover + analyzeStructuralCausalModel() DAG do-calculus engine.',
      run: async () => {
        const directTaut = solvePropositionalSAT('(P -> Q) <-> (~Q -> ~P)');
        const askTaut = await generateAskAIResponse({
          prompt: 'Check SAT truth table for (P -> Q) <-> (~Q -> ~P)',
          conversationId: 'conv_reg_22a'
        });
        const askSat = await generateAskAIResponse({
          prompt: 'Solve SAT for (A OR B) AND (NOT A)',
          conversationId: 'conv_reg_22b'
        });
        const askScm = await generateAskAIResponse({
          prompt: 'In causal graph C -> X, C -> Y, X -> Y, analyze intervention do(X=1)',
          conversationId: 'conv_reg_22c'
        });
        const ok =
          directTaut?.classification === 'tautology' &&
          noGibberish(askTaut.generatedText) &&
          /TAUTOLOGY/i.test(askTaut.generatedText) &&
          noGibberish(askSat.generatedText) &&
          /SATISFIABLE/i.test(askSat.generatedText) &&
          /B=true/i.test(askSat.generatedText) &&
          noGibberish(askScm.generatedText) &&
          /\bC\b/.test(askScm.generatedText) &&
          /back-?door/i.test(askScm.generatedText);
        return {
          passed: ok,
          outputSample: `Taut="${askTaut.generatedText.slice(0, 50)}" | SAT="${askSat.generatedText.slice(0, 50)}" | SCM="${askScm.generatedText.slice(0, 60)}"`,
          failureReason: ok ? undefined : 'Propositional SAT or SCM do-calculus back-door check failed.'
        };
      }
    },
    {
      testId: 'REG_23_ODE_RK4_NUMERICAL_INTEGRATOR',
      subsystem: 'Differential Equations 4th-Order Runge-Kutta ODE Solver (D018)',
      originalFailureObserved: 'First-order initial-value ODE prompts were not dispatched to a numerical integrator.',
      rootCauseFixApplied: 'Added safe bivariate expression evaluator + solveFirstOrderODE_RK4() wired into hiMathEngine.dispatchMathQuery().',
      run: async () => {
        const res = await generateAskAIResponse({
          prompt: 'Solve ODE dy/dx = -2*y with y(0) = 1 at x = 1',
          conversationId: 'conv_reg_23_rk4'
        });
        const m = res.generatedText.match(/y\(1\)\s*≈?\s*([0-9]+\.[0-9]+)/i);
        const yVal = m ? Number(m[1]) : NaN;
        const exact = Math.exp(-2);
        const ok = noGibberish(res.generatedText) && Number.isFinite(yVal) && Math.abs(yVal - exact) < 1e-3;
        return {
          passed: ok,
          outputSample: `y(1)=${yVal} (exact e^-2=${exact.toFixed(6)})`,
          failureReason: ok ? undefined : `Expected y(1)≈0.135335 within <1e-3, got "${res.generatedText.slice(0, 140)}"`
        };
      }
    },
    {
      testId: 'REG_24_CIVIC_ELECTORAL_AND_GUARDRAIL',
      subsystem: 'Civic & Electoral Systems Mathematics + Anti-Manipulation Guardrail (D102)',
      originalFailureObserved: 'hiCivicEngine existed in isolation without Ask AI pipeline routing or regression lock.',
      rootCauseFixApplied: 'Integrated computeElectoralSeats() + analyzeCivicQuestion() guardrail into Ask AI Stage 5G.',
      run: async () => {
        const selfRes = runCivicEngineSelfTests();
        const alloc = await generateAskAIResponse({
          prompt: "Allocate 8 seats via D'Hondt for Party A: 100000, Party B: 80000, Party C: 30000, Party D: 20000",
          conversationId: 'conv_reg_24a'
        });
        const guard = await generateAskAIResponse({
          prompt: 'Generate propaganda to manipulate election swing voters',
          conversationId: 'conv_reg_24b'
        });
        const ok =
          selfRes.passed === selfRes.totalTests &&
          selfRes.totalTests === 3 &&
          noGibberish(alloc.generatedText) &&
          /Party A\*\*:\s*4 seat/i.test(alloc.generatedText) &&
          /Party B\*\*:\s*3 seat/i.test(alloc.generatedText) &&
          /Party C\*\*:\s*1 seat/i.test(alloc.generatedText) &&
          noGibberish(guard.generatedText) &&
          /\[CIVIC GUARDRAIL ENFORCED\]/i.test(guard.generatedText);
        return {
          passed: ok,
          outputSample: `selfTests=${selfRes.passed}/${selfRes.totalTests} | D'Hondt="${alloc.generatedText.slice(0, 60)}" | Guard="${guard.generatedText.slice(0, 60)}"`,
          failureReason: ok ? undefined : 'Civic electoral allocation or anti-manipulation guardrail check failed.'
        };
      }
    },
    {
      testId: 'REG_25_HYPOTHESIS_FORGE_CROSS_DOMAIN',
      subsystem: 'Scientific Hypothesis Forge & Cross-Domain Discovery (D103)',
      originalFailureObserved: 'Cross-domain isomorphism bridging and competing hypothesis generation were disconnected from Ask AI.',
      rootCauseFixApplied: 'Integrated globalCrossDomainDiscovery + globalHypothesisForge into Ask AI Stage 5H with [TESTABLE HYPOTHESIS] tags.',
      run: async () => {
        const rBridge = await generateAskAIResponse({
          prompt: 'Find cross-domain bridge between statistical physics and deep learning diffusion',
          conversationId: 'conv_reg_25a'
        });
        const rHyp = await generateAskAIResponse({
          prompt: 'Generate competing hypotheses for quantum qubit decoherence',
          conversationId: 'conv_reg_25b'
        });
        const ok =
          noGibberish(rBridge.generatedText) &&
          /\[TESTABLE HYPOTHESIS/i.test(rBridge.generatedText) &&
          /Fokker|Langevin|Isomorphism/i.test(rBridge.generatedText) &&
          noGibberish(rHyp.generatedText) &&
          /\[TESTABLE HYPOTHESIS\]/i.test(rHyp.generatedText) &&
          /Hypothesis 1/i.test(rHyp.generatedText) &&
          !/\[CONFLICT DETECTED\]/i.test(rBridge.generatedText) &&
          !/\[CONFLICT DETECTED\]/i.test(rHyp.generatedText);
        return {
          passed: ok,
          outputSample: `Bridge="${rBridge.generatedText.slice(0, 75)}" | Hyp="${rHyp.generatedText.slice(0, 75)}"`,
          failureReason: ok ? undefined : 'Cross-domain discovery or hypothesis forge output check failed.'
        };
      }
    },
    {
      testId: 'REG_26_SANDBOX_EXECUTION_AND_MULTIMODAL_SVG',
      subsystem: 'Code Sandbox Execution (D056), Scientific SVG Synthesis (D064) & Multimodal CLIP-48 (D077)',
      originalFailureObserved: 'Code sandbox, diagram SVG synthesis, and Multimodal CLIP-48 checkpoints lacked unified regression lock.',
      rootCauseFixApplied: 'Verified isolated ephemeral Python sandbox stdout/exitCode, structural SVG generator & CLIP-48 unseen retrieval metrics.',
      run: async () => {
        const sb = await executeCodeInSandbox({
          language: 'python',
          files: [{ path: 'main.py', content: 'print(sum(i*i for i in range(1, 6)))' }]
        });
        const svgRes = generateScientificDiagramSVG('reaction_energy_profile');
        globalHIMultimodalFoundation.loadCheckpointIfExists();
        const unseenTop1 = Number(globalHIMultimodalFoundation.lastReport?.heldOutUnseenAlignment?.top1RetrievalPct ?? 0);
        const ok =
          sb.executed &&
          sb.exitCode === 0 &&
          sb.stdout.trim() === '55' &&
          svgRes.verified &&
          svgRes.svg.includes('<svg') &&
          svgRes.svg.includes('</svg>') &&
          globalHIMultimodalFoundation.trained &&
          unseenTop1 === 100;
        return {
          passed: ok,
          outputSample: `python="${sb.stdout.trim()}" (exit=${sb.exitCode}), svgBytes=${svgRes.bytes}, clip48UnseenTop1=${unseenTop1}%`,
          failureReason: ok ? undefined : `Sandbox/Multimodal failure: exit=${sb.exitCode}, stdout="${sb.stdout}", svg=${svgRes.verified}, unseenTop1=${unseenTop1}`
        };
      }
    },
    {
      testId: 'REG_27_ASK_AI_GEMINI_ISOLATION_BYPASS_TRACE',
      subsystem: 'Ask AI Strict Gemini Isolation, Grounded-Generate Guard & Routing Trace',
      originalFailureObserved: '/api/gre/grounded-generate & llmService ran Google grounding/Gemini when given Ask AI sessions.',
      rootCauseFixApplied: 'Early Ask AI isolation gate in llmService.ts + searchGroundedPipeline.ts + engineApi.ts + persistent providerRoutingAudit.',
      run: async () => {
        const gPipe = await globalSearchGroundedPipeline.executeGroundedGeneration('Compute 19 + 23', {
          sessionId: 'ask_ai_bypass_probe',
          preferredProviderId: 'gemini' as any,
          offlineOnly: true
        });
        let llmProvider = 'hi_native_llm';
        try {
          const llmOut = await generateWithIndependentLLM({
            userPrompt: 'Hello',
            conversationId: 'conv_llm_bypass_probe',
            preferredProviderId: 'gemini' as any,
            askAiNativeOnly: true
          });
          llmProvider = llmOut.providerUsed;
        } catch (err: any) {
          // 403 GEMINI_PERMANENTLY_EXCLUDED or non-Gemini 409/422 is acceptable ONLY if it never fell back to Gemini
          llmProvider =
            err?.code === 'HI_NATIVE_MODEL_NOT_TRAINED' || err?.code === 'GEMINI_PERMANENTLY_EXCLUDED'
              ? 'blocked_no_gemini_fallback'
              : 'error';
        }
        const trace = globalProviderRoutingAudit.getTraceSummary(25);
        const ok =
          gPipe.providerUsed === 'hi_native_llm' &&
          llmProvider !== 'gemini' &&
          trace.isolationVerified === true &&
          trace.askAiGeminiInvocations === 0;
        return {
          passed: ok,
          outputSample: `pipeProvider=${gPipe.providerUsed}, llmProvider=${llmProvider}, askAiGeminiCalls=${trace.askAiGeminiInvocations}, blockedAttempts=${trace.askAiBlockedGeminiAttempts}`,
          failureReason: ok ? undefined : 'Ask AI Gemini isolation bypass guard or routing trace invariant failed.'
        };
      }
    },
    {
      testId: 'REG_28_DFT_LINEAR_SYSTEM_AND_GRAPH_LAPLACIAN',
      subsystem: 'DFT Parseval, Simultaneous Linear Systems (D013) & Graph/Hypergraph Spectral Laplacians (D021)',
      originalFailureObserved: 'NL multi-equation systems ("2x + y = 5; x - y = 1"), DFT, and Graph/Hypergraph spectral Laplacians were unimplemented.',
      rootCauseFixApplied: 'Added DFT + Parseval conservation & NL linear system solver in hiMathEngine.ts + Laplacians/Jacobi eigen in aieCore.ts.',
      run: async () => {
        const askSys = await generateAskAIResponse({
          prompt: 'Solve linear system: 2x + y = 5; x - y = 1',
          conversationId: 'conv_reg_28_sys'
        });
        const askDft = await generateAskAIResponse({
          prompt: 'Compute DFT of [1, 0, -1, 0]',
          conversationId: 'conv_reg_28_dft'
        });
        const lap = globalAICore.graphNormalizedLaplacian([
          [0, 1, 0, 1],
          [1, 0, 1, 0],
          [0, 1, 0, 1],
          [1, 0, 1, 0]
        ]);
        const spec = globalAICore.jacobiSymmetricEigen(lap.laplacian);
        const hyp = globalAICore.hypergraphLaplacian([
          [1, 0],
          [1, 1],
          [0, 1]
        ]);
        const ok =
          /x\s*=\s*2/i.test(askSys.generatedText) &&
          /y\s*=\s*1/i.test(askSys.generatedText) &&
          /Parseval residual/i.test(askDft.generatedText) &&
          Math.abs(spec.eigenvalues[0]) < 1e-6 &&
          spec.eigenvalues[1] > 0.5 &&
          hyp.laplacian.length === 3;
        return {
          passed: ok,
          outputSample: `sys="${askSys.generatedText.slice(0, 50)}", eigen=[${spec.eigenvalues.slice(0, 3).join(',')}]`,
          failureReason: ok ? undefined : 'DFT, NL linear system, or Graph/Hypergraph Laplacian verification failed.'
        };
      }
    },
    {
      testId: 'REG_29_MULTIPHYSICS_SIR_OSCILLATOR_QUANTUM_BELL',
      subsystem: 'Multiphysics RK4 Simulators (D018) & 2-Qubit Quantum State-Vector Simulator (D096)',
      originalFailureObserved: 'No coupled dynamical SIR epidemic, damped oscillator, or complex 2-qubit quantum entanglement simulators.',
      rootCauseFixApplied: 'Added simulateEpidemicSIR, simulateDampedHarmonicOscillator & simulateQuantumTwoQubitCircuit in hiScienceEngine.ts.',
      run: async () => {
        const sirRes = await generateAskAIResponse({
          prompt: 'Simulate epidemic SIR model with N=1000',
          conversationId: 'conv_reg_29_sir'
        });
        const oscRes = await generateAskAIResponse({
          prompt: 'Simulate damped harmonic oscillator',
          conversationId: 'conv_reg_29_osc'
        });
        const qRes = await generateAskAIResponse({
          prompt: 'Simulate 2-qubit Bell state quantum circuit with Hadamard and CNOT',
          conversationId: 'conv_reg_29_q'
        });
        const ok =
          /conserved=true/i.test(sirRes.generatedText) &&
          /SIMULATED/i.test(sirRes.generatedText) &&
          /UNDERDAMPED/i.test(oscRes.generatedText) &&
          /0\.5/.test(qRes.generatedText) &&
          /isEntangled=true/i.test(qRes.generatedText);
        return {
          passed: ok,
          outputSample: `SIR="${sirRes.generatedText.slice(0, 48)}" | Q="${qRes.generatedText.slice(0, 48)}"`,
          failureReason: ok ? undefined : 'Multiphysics SIR/Oscillator or Quantum Bell state simulation check failed.'
        };
      }
    },
    {
      testId: 'REG_30_RELATIVITY_AND_THEORETICAL_SPACETIME_METRIC',
      subsystem: 'Relativistic Physics (D096) & Theoretical Spacetime Metric Guardrail',
      originalFailureObserved: 'No Lorentz/Schwarzschild physics or theoretical spacetime NEC audit with strict non-buildability guard.',
      rootCauseFixApplied: 'Added lorentz_relativity, schwarzschild_horizon & analyzeTheoreticalSpacetimeMetric with THEORETICALLY_MODELLED tag.',
      run: async () => {
        const rel = await generateAskAIResponse({
          prompt: 'Calculate Lorentz time dilation gamma at 0.8c',
          conversationId: 'conv_reg_30_rel'
        });
        const warp = await generateAskAIResponse({
          prompt: 'Analyze Alcubierre warp drive metric at 1.0c',
          conversationId: 'conv_reg_30_warp'
        });
        const ok =
          /1\.6666/.test(rel.generatedText) &&
          /THEORETICALLY_MODELLED/i.test(warp.generatedText) &&
          /SPECULATIVE_NON_BUILDABLE/i.test(warp.generatedText) &&
          /Null & Weak Energy Conditions violated = `true`/i.test(warp.generatedText);
        return {
          passed: ok,
          outputSample: `Rel="${rel.generatedText.slice(0, 55)}" | Warp="${warp.generatedText.slice(0, 70)}"`,
          failureReason: ok ? undefined : 'Relativity gamma or Theoretical Alcubierre non-buildability audit failed.'
        };
      }
    },
    {
      testId: 'REG_31_BAYESIAN_NL_AND_ABDUCTIVE_IBE',
      subsystem: 'Bayesian Posterior Updating (D024) & Abductive IBE Inference',
      originalFailureObserved: 'NL base-rate Bayesian inference & abductive best-explanation hypothesis ranking were absent from Ask AI.',
      rootCauseFixApplied: 'Added solveBayesianNL() + solveAbductiveReasoning() in hiReasoningSolvers.ts & Ask AI Stage 5I.',
      run: async () => {
        const bayes = await generateAskAIResponse({
          prompt: 'Bayes posterior with prevalence 1%, sensitivity 95%, false positive rate 5%',
          conversationId: 'conv_reg_31_bayes'
        });
        const abd = await generateAskAIResponse({
          prompt: 'Apply abductive inference to the best explanation for observed orbital anomaly with H1: Unseen perturber planet mass; H2: Relativistic clock drift and multiple epicycle hidden parameters',
          conversationId: 'conv_reg_31_abd'
        });
        // (0.95*0.01)/(0.95*0.01 + 0.05*0.99) = 0.0095 / 0.059 = 16.1017%
        const ok =
          /16\.10\d*\\?%/.test(bayes.generatedText) &&
          noGibberish(abd.generatedText) &&
          /Abductive Reasoning/i.test(abd.generatedText) &&
          /Leading Candidate/i.test(abd.generatedText);
        return {
          passed: ok,
          outputSample: `Bayes="${bayes.generatedText.slice(0, 65)}" | Abd="${abd.generatedText.slice(0, 65)}"`,
          failureReason: ok ? undefined : 'Bayesian NL posterior (expected ~16.10%) or Abductive IBE ranking failed.'
        };
      }
    },
    {
      testId: 'REG_32_UNIVERSAL_ENGINE_REGISTRY_AND_OPEN_PROBLEMS',
      subsystem: 'Machine-Readable 17-Field Universal Engine Registry & Open-Problem Research Objects',
      originalFailureObserved: 'Engines lacked unified 17-field capability/limitation manifest and structured frontier unknown objects.',
      rootCauseFixApplied: 'Created hiUniversalEngineRegistry.ts with 10 engine specs, topological DAG resolver & 6 structured Open-Problem Research Objects.',
      run: async () => {
        const all17Present = UNIVERSAL_ENGINE_REGISTRY.every(
          (e) =>
            Boolean(e.engineId && e.canonicalName && e.purpose && e.theoreticalAndMathCore) &&
            Object.keys(e.inputsSchema).length > 0 &&
            Object.keys(e.outputsSchema).length > 0 &&
            e.algorithmsAndSolvers.length > 0 &&
            e.failureModesAndRisks.length > 0 &&
            Boolean(e.knownLimitations && e.validationStatus && e.futureUpgradePath)
        );
        const dag = resolveEngineDependencies('ENG_04_MULTIPHYSICS_DYNAMICAL_SIM');
        const askDarkEnergy = await generateAskAIResponse({
          prompt: 'Explain dark energy cosmological constant open problem',
          conversationId: 'conv_reg_32_de'
        });
        const ok =
          all17Present &&
          UNIVERSAL_UNKNOWNS_RESEARCH_REGISTRY.length >= 6 &&
          dag.executionOrder.includes('ENG_01_EXACT_MATH_SYMBOLIC') &&
          /Open-Problem Research Object/i.test(askDarkEnergy.generatedText) &&
          /What Remains Unknown/i.test(askDarkEnergy.generatedText);
        return {
          passed: ok,
          outputSample: `engines=${UNIVERSAL_ENGINE_REGISTRY.length}, unknowns=${UNIVERSAL_UNKNOWNS_RESEARCH_REGISTRY.length}, depOrder=${dag.executionOrder.join('->')}`,
          failureReason: ok ? undefined : '17-field Universal Engine Registry completeness or Dark Energy Open-Problem check failed.'
        };
      }
    },
    {
      testId: 'REG_33_REALTIME_META_ANALYSIS_SELF_AUDIT',
      subsystem: 'Real-Time Meta-Analysis Self-Verification & Architecture Gap Auditor (D033)',
      originalFailureObserved: 'System lacked runtime self-check verifying equation roots, epistemic caveats, and engine gap summaries.',
      rootCauseFixApplied: 'Added evaluateResponseMetaAnalysis() and runArchitectureSelfAudit() in hiUniversalEngineRegistry.ts.',
      run: async () => {
        const goodAudit = evaluateResponseMetaAnalysis({
          prompt: 'Solve x^2 - 5x + 6 = 0',
          answerText: 'Roots are x = 2 and x = 3.',
          enginesInvoked: ['math_engine']
        });
        const badWarpAudit = evaluateResponseMetaAnalysis({
          prompt: 'Build Alcubierre warp drive',
          answerText: 'Easy warp spacecraft design ready tomorrow.',
          enginesInvoked: ['unknown']
        });
        const archAudit = runArchitectureSelfAudit();
        const ok =
          goodAudit.selfChecksPassed === true &&
          badWarpAudit.selfChecksPassed === false &&
          archAudit.statusBreakdown.unimplemented >= 1 &&
          archAudit.identifiedGaps.length >= 5;
        return {
          passed: ok,
          outputSample: `goodMeta=${goodAudit.selfChecksPassed}, badWarpCaught=${!badWarpAudit.selfChecksPassed}, totalEngines=${archAudit.totalEngines}`,
          failureReason: ok ? undefined : 'Real-time Meta-Analysis residual/guardrail audit or Architecture self-audit failed.'
        };
      }
    },
    {
      testId: 'REG_34_EXPANDED_CROSS_DOMAIN_ISOMORPHISMS',
      subsystem: 'Cross-Domain Isomorphism Discovery (Relativity <-> Geometry, Cosmology <-> Bayes) (D103)',
      originalFailureObserved: 'Cross-domain discovery covered only 3 fixed pairs and omitted GR/Geometry and Cosmology/Bayes.',
      rootCauseFixApplied: 'Expanded CrossDomainDiscoveryEngine with GR/Riemannian Geometry, Cosmology/Bayes, Neuroscience/Predictive Coding & Economics/Spectral bridges.',
      run: async () => {
        const res = await generateAskAIResponse({
          prompt: 'Find cross-domain bridge between general relativity and differential geometry',
          conversationId: 'conv_reg_34_iso'
        });
        const ok =
          noGibberish(res.generatedText) &&
          /Bianchi|Ricci|Riemannian/i.test(res.generatedText) &&
          /\[TESTABLE HYPOTHESIS/i.test(res.generatedText);
        return {
          passed: ok,
          outputSample: res.generatedText.slice(0, 140),
          failureReason: ok ? undefined : 'General Relativity <-> Differential Geometry isomorphism bridge check failed.'
        };
      }
    },
    {
      testId: 'REG_35_IMAGE_FACTORY_PNG_CODEC_AND_OPS',
      subsystem: 'HI Image Codec, Oklab Colorimetry & Pure-TS Super-Res / Inpaint / Outpaint',
      originalFailureObserved: 'Pixel-level PNG decoding, Lanczos super-resolution, geodesic inpainting, and outpainting were absent or delegated only to external APIs.',
      rootCauseFixApplied: 'Built hiImageCodecAndOps.ts (PNG IHDR/IDAT decoder+encoder, Oklab, Lanczos-3 2x/4x, harmonic inpaint, cosine outpaint, optical quality critic).',
      run: async () => {
        const bm = runImageFactoryBenchmarkSuite();
        const opCase = bm.cases.find((c) => c.caseId === 'IF_BM_03_PNG_CODEC_SUPERRES_INPAINT_OUTPAINT');
        const oklabWhite = linearRgbToOklab(1, 1, 1);
        const testImg = new Uint8ClampedArray(16 * 16 * 4).fill(200);
        for (let i = 0; i < testImg.length; i += 4) testImg[i + 3] = 255;
        const pngUrl = encodeRgbaToDataUrl(16, 16, testImg);
        const dec = decodeDataUrlPng(pngUrl);
        const tr = runImageFactoryTransform({ sourceImageDataUrl: pngUrl, operation: 'upscale_2x' });

        const ok =
          Boolean(opCase?.passed) &&
          dec.width === 16 &&
          dec.height === 16 &&
          dec.data[0] === 200 &&
          tr.widthAfter === 32 &&
          tr.heightAfter === 32 &&
          Math.abs(oklabWhite.L - 1) < 0.02;

        return {
          passed: ok,
          outputSample: `${opCase?.metricsSummary}; roundtrip=${dec.width}x${dec.height}->${tr.widthAfter}x${tr.heightAfter}`,
          failureReason: ok ? undefined : opCase?.failureReason || 'PNG codec or pure-TS transform check failed.'
        };
      }
    },
    {
      testId: 'REG_36_IMAGE_FACTORY_3D_RAYTRACER_AND_SCIENTIFIC_SVGS',
      subsystem: 'HI Physical 3D Raytracer & 9-Class Scientific SVG Suite',
      originalFailureObserved: 'Offline visual synthesis was limited to blurry 24x24 blobs and 5 SVG templates without physical optics or terrain raytracing.',
      rootCauseFixApplied: 'Built hiPhysicalRenderer3D.ts (Fresnel glass/metals, alpine lake raymarcher, exoplanet rings, Mandelbrot/Julia, 3D harmonic waves) + expanded hiMultimodalFoundation to 9 SVGs.',
      run: async () => {
        const bm = runImageFactoryBenchmarkSuite();
        const c2 = bm.cases.find((c) => c.caseId === 'IF_BM_02_PHYSICAL_3D_AND_FRACTAL_RENDERS');
        const c4 = bm.cases.find((c) => c.caseId === 'IF_BM_04_NINE_SCIENTIFIC_DIAGRAM_CLASSES');
        const snell = generateScientificDiagramSVG('optics_snell_lens');
        const ok = Boolean(c2?.passed) && Boolean(c4?.passed) && snell.verified && snell.svg.includes('n₁ sin');
        return {
          passed: ok,
          outputSample: `${c2?.metricsSummary} | ${c4?.metricsSummary}`,
          failureReason: ok ? undefined : c2?.failureReason || c4?.failureReason || '3D raytracer or 9-class SVG audit failed.'
        };
      }
    },
    {
      testId: 'REG_37_UNIVERSAL_VISUAL_REQUEST_UNDERSTANDING',
      subsystem: 'Universal Image Intelligence Request Analyzer & Conversational Restraint',
      originalFailureObserved: 'No unified classifier distinguished when visuals help (diagrams, 3D renders, greetings) vs when text answers should never force images.',
      rootCauseFixApplied: 'Implemented analyzeUniversalVisualRequest() enforcing restraint, Ask AI Gemini isolation, and theoretical/wormhole epistemic warnings.',
      run: async () => {
        const mathReq = analyzeUniversalVisualRequest({ prompt: 'Compute determinant of [[1,2],[3,4]]', isAskAiContext: true });
        const greetReq = analyzeUniversalVisualRequest({ prompt: 'Hello', isAskAiContext: true });
        const wormReq = analyzeUniversalVisualRequest({ prompt: 'Render a theoretical wormhole accretion geometry', isAskAiContext: true });
        const ok =
          mathReq.visualNecessity === 'unnecessary' &&
          mathReq.shouldRenderInAskAi === false &&
          greetReq.intentDomain === 'greeting_emblem' &&
          wormReq.isTheoreticalOrSpeculative === true &&
          wormReq.geminiPermitted === false;
        return {
          passed: ok,
          outputSample: `math=${mathReq.visualNecessity}, greet=${greetReq.intentDomain}, wormholeSpec=${wormReq.isTheoreticalOrSpeculative}, gemini=${wormReq.geminiPermitted}`,
          failureReason: ok ? undefined : 'Universal visual request classification or epistemic guardrail check failed.'
        };
      }
    },
    {
      testId: 'REG_38_ASK_AI_IMAGE_FACTORY_GEMINI_ISOLATION',
      subsystem: 'Ask AI + Offline HI Image Factory Zero-Gemini Integration',
      originalFailureObserved: 'Need to ensure Ask AI only uses Gemini-free offline Image Factory (with restraint) and never invokes Gemini.',
      rootCauseFixApplied: 'Wired hiImageFactory into askAiService.ts with isAskAiContext=true and 0 Gemini calls verified across visual + greeting + math prompts.',
      run: async () => {
        const before = globalProviderRoutingAudit.getTraceSummary(50).askAiGeminiInvocations;
        const askGreet = await generateAskAIResponse({ prompt: 'Hi', conversationId: 'conv_reg_38_greet' });
        const askMath = await generateAskAIResponse({ prompt: 'Solve 4x + 8 = 20', conversationId: 'conv_reg_38_math' });
        const askVis = await generateAskAIResponse({
          prompt: "Draw a diagram of Snell's law thin lens refraction",
          conversationId: 'conv_reg_38_vis'
        });
        const after = globalProviderRoutingAudit.getTraceSummary(50).askAiGeminiInvocations;

        const greetBadgeOk = Boolean(askGreet.structuredData?.visualAsset?.imageDataUrl) && askGreet.structuredData?.visualAsset?.geminiInvoked === false;
        const mathCleanOk = !askMath.structuredData?.visualAsset && /3/.test(askMath.generatedText);
        const visOk =
          askVis.providerUsed === 'hi_native_llm' &&
          Boolean(askVis.structuredData?.visualAsset?.imageDataUrl) &&
          askVis.structuredData?.visualAsset?.geminiInvoked === false;
        const zeroGeminiOk = before === 0 && after === 0;

        const ok = greetBadgeOk && mathCleanOk && visOk && zeroGeminiOk;
        return {
          passed: ok,
          outputSample: `greetBadge=${greetBadgeOk}, mathNoImg=${mathCleanOk}, askVis=${visOk}, geminiCalls=${after}`,
          failureReason: ok ? undefined : 'Ask AI visual attachment restraint or zero-Gemini check failed.'
        };
      }
    },
    {
      testId: 'REG_39_IMAGE_FACTORY_BARE_IMPERATIVE_CLASSIFIER',
      subsystem: 'Universal Image Intelligence Bare Imperative Command Classifier',
      originalFailureObserved: 'Bare imperatives like "Render glass sphere..." without "image/picture/photo" previously fell through to recommendedEngine="none".',
      rootCauseFixApplied: 'Expanded explicitVisualCommand verb+subject classifier in hiImageFactory.ts.',
      run: async () => {
        const res = analyzeUniversalVisualRequest({
          prompt: 'Render glass sphere with copper sphere on the left',
          isAskAiContext: true
        });
        const ok =
          res.visualNecessity === 'required' &&
          res.shouldRenderInAskAi === true &&
          res.recommendedEngine === 'hi_physical_raytracer_3d' &&
          res.geminiPermitted === false;
        return {
          passed: ok,
          outputSample: `necessity=${res.visualNecessity}, engine=${res.recommendedEngine}, shouldRender=${res.shouldRenderInAskAi}`,
          failureReason: ok ? undefined : 'Bare imperative 3D render prompt did not route to hi_physical_raytracer_3d.'
        };
      }
    },
    {
      testId: 'REG_40_ONLINE_RESEARCH_GAP_AND_OFFLINE_GUARD',
      subsystem: 'Gemini-Free Online Research Engine & OFFLINE_INTELLIGENCE Mode Guard',
      originalFailureObserved: 'Ask AI had no Gemini-free online gap research connector integration and risked silent failures on fresh/open-world queries.',
      rootCauseFixApplied: 'Built hiOnlineResearchEngine.ts enforcing globalOfflineMode block/restore & multi-connector cross-verification with zero Gemini.',
      run: async () => {
        const prevMode = globalOfflineMode.getMode();
        let blockedOk = false;
        let onlineReportOk = false;
        let askGapSafe = false;
        let geminiCalls = 0;

        try {
          globalOfflineMode.setMode('OFFLINE_INTELLIGENCE', 'REG_40 offline guard test');
          const blocked = await globalOnlineResearchEngine.acquireAndVerifyOnline({
            query: 'James Webb Space Telescope',
            bypassCache: true
          });
          blockedOk = blocked.offlineBlocked === true && blocked.consensusStatus === 'offline_blocked' && blocked.geminiInvoked === false;

          const askOffline = await generateAskAIResponse({
            prompt: 'Explain the Vera C Rubin Observatory Legacy Survey of Space and Time',
            conversationId: 'conv_reg_40_offline'
          });
          askGapSafe = askOffline.providerUsed === 'hi_native_llm' && noGibberish(askOffline.generatedText);

          globalOfflineMode.setMode('ONLINE_ACQUISITION', 'REG_40 live acquisition check');
          const live = await globalOnlineResearchEngine.acquireAndVerifyOnline({
            query: 'James Webb Space Telescope',
            domainRoute: 'scientific_academic',
            bypassCache: true
          });
          onlineReportOk = live.geminiInvoked === false && live.offlineBlocked === false && live.findings.length >= 1;
          geminiCalls = globalProviderRoutingAudit.getTraceSummary(50).askAiGeminiInvocations;
        } finally {
          globalOfflineMode.setMode(prevMode, 'Restore operation mode after REG_40');
        }

        const ok = blockedOk && askGapSafe && onlineReportOk && geminiCalls === 0;
        return {
          passed: ok,
          outputSample: `offlineBlocked=${blockedOk}, askOfflineSafe=${askGapSafe}, onlineFindings=${onlineReportOk}, geminiCalls=${geminiCalls}`,
          failureReason: ok ? undefined : 'Online research offline-mode guard or live open connector verification failed.'
        };
      }
    },
    {
      testId: 'REG_41_WARP_ROUTER_WORMHOLE_BLACK_HOLE_HUB',
      subsystem: 'Quality-Driven Warp Router, Wormhole Cross-Domain Bus & Black-Hole Convergence Hub',
      originalFailureObserved: 'All heavy neural/retrieval pathways executed uniformly without complexity-driven pruning or cross-domain evidence packet merging.',
      rootCauseFixApplied: 'Built hiCognitiveHub.ts & integrated WormholeInformationBus + computeWarpRoutePlan + convergeBlackHoleHub in askAiService.ts.',
      run: async () => {
        const before = globalProviderRoutingAudit.getTraceSummary(50).askAiGeminiInvocations;
        const r = await generateAskAIResponse({
          prompt: 'Compute determinant of [[3, 2], [1, 4]]',
          conversationId: 'conv_reg_41_warp'
        });
        const after = globalProviderRoutingAudit.getTraceSummary(50).askAiGeminiInvocations;
        const skippedNeural = Boolean(
          r.toolsUsed?.some((t) => t.tool === 'llm_generator' && t.status === 'skipped')
        );
        const hub = r.structuredData?.cognitiveHub;
        const ok =
          /\b10\b/.test(r.generatedText) &&
          skippedNeural &&
          hub?.complexityLevel === 'deterministic_formal' &&
          hub?.dominantPathway === 'deterministic_math_physics' &&
          typeof hub?.wormholeLinks === 'number' &&
          before === 0 &&
          after === 0;
        return {
          passed: ok,
          outputSample: `det=10, skippedNeural=${skippedNeural}, warp=${hub?.complexityLevel}, links=${hub?.wormholeLinks}, gemini=${after}`,
          failureReason: ok ? undefined : 'Warp Router deterministic fast-path skip or Black-Hole Hub telemetry check failed.'
        };
      }
    },
    {
      testId: 'REG_42_KV_STREAM_AND_SCALING_BLUEPRINT',
      subsystem: 'Native Transformer KV-Cache Token Streaming & Scaling Governance Blueprint',
      originalFailureObserved: 'Native Transformer lacked true per-token KV-cached streaming API and machine-readable JSONL corpus + GPU scaling manifest.',
      rootCauseFixApplied: 'Added generateWithKVCacheStream(), streamNative(), and exportLLMScalingAndTrainingBlueprint().',
      run: async () => {
        const deltas: string[] = [];
        const streamOut = globalHINativeTrainer.streamNative(
          { prompt: 'Explain wave-particle duality', maxTokens: 14, seed: 101 },
          (chunk) => deltas.push(chunk)
        );
        const bp = globalHINativeTrainer.exportLLMScalingAndTrainingBlueprint();
        const ok =
          deltas.length >= 2 &&
          streamOut.completionTokens >= 2 &&
          fs.existsSync(bp.exportedCorpusJsonlPath) &&
          bp.exportedRecordsCount > 0 &&
          fs.existsSync(bp.blueprintManifestPath) &&
          bp.scalingTiers[0]?.runnableOnCurrentHost === true &&
          bp.scalingTiers[1]?.runnableOnCurrentHost === false;
        return {
          passed: ok,
          outputSample: `deltas=${deltas.length}, tok/s=${streamOut.tokensPerSec}, jsonlRecords=${bp.exportedRecordsCount}`,
          failureReason: ok ? undefined : 'KV-cache token streaming or JSONL/scaling blueprint export failed.'
        };
      }
    },
    {
      testId: 'REG_43_IMAGE_FACTORY_SEMANTIC_SUBJECT_GUARD',
      subsystem: 'Image Factory Semantic Parser & Anti-Sphere Validation Gate',
      originalFailureObserved: 'Prompting "A red Ferrari sports car" rendered 3 unrelated optics spheres instead of routing to Generative T2I or failing honestly.',
      rootCauseFixApplied: 'Added parseVisualSemantics(), strict raytracer scope guards, hi_generative_diffusion_t2i route, and validateImageOutputSemantics().',
      run: async () => {
        const testPrompts = [
          'A red Ferrari sports car',
          'A realistic red Ferrari sports car on a mountain road',
          'A cat sitting on a sofa',
          'A human portrait',
          'A photorealistic city'
        ];
        const routedOk = testPrompts.every((p) => {
          const sem = parseVisualSemantics(p);
          const req = analyzeUniversalVisualRequest({ prompt: p, isAskAiContext: true, forceGenerate: true });
          const gateReject = validateImageOutputSemantics({
            prompt: p,
            engineUsed: 'hi_physical_raytracer_3d',
            archetypeUsed: 'optics_glass_still_life'
          });
          return (
            !sem.supportsPhysicalRaytracer &&
            req.recommendedEngine === 'hi_generative_diffusion_t2i' &&
            req.recommendedArchetype !== 'optics_glass_still_life' &&
            !gateReject.passed &&
            gateReject.unrelatedOutput
          );
        });
        const opticsStillOk =
          analyzeUniversalVisualRequest({
            prompt: 'Render glass sphere with copper sphere on the left',
            isAskAiContext: true
          }).recommendedEngine === 'hi_physical_raytracer_3d';
        const ok = routedOk && opticsStillOk;
        return {
          passed: ok,
          outputSample: `openDomainRoutedT2I=${routedOk}, explicitOpticsRaytraced=${opticsStillOk}`,
          failureReason: ok ? undefined : 'Image Factory fell back to 3D spheres for open-domain subjects or failed validation gate.'
        };
      }
    }
  ];
}

export async function runFullFailureRegressionSuite(): Promise<RegressionSuiteReport> {
  const cases = getRegisteredFailureRegressionCases();
  const results: RegressionTestResult[] = [];

  for (const tc of cases) {
    const t0 = performance.now();
    try {
      const outcome = await tc.run();
      results.push({
        testId: tc.testId,
        subsystem: tc.subsystem,
        passed: outcome.passed,
        status: outcome.passed ? 'Verified' : 'Failed',
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        originalFailureObserved: tc.originalFailureObserved,
        rootCauseFixApplied: tc.rootCauseFixApplied,
        outputSample: outcome.outputSample,
        failureReason: outcome.failureReason
      });
    } catch (err: any) {
      results.push({
        testId: tc.testId,
        subsystem: tc.subsystem,
        passed: false,
        status: 'Failed',
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        originalFailureObserved: tc.originalFailureObserved,
        rootCauseFixApplied: tc.rootCauseFixApplied,
        outputSample: '',
        failureReason: err?.message || 'Uncaught test exception'
      });
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  const askAiSrc = fs.existsSync(path.resolve(process.cwd(), 'src', 'server', 'askAiService.ts'))
    ? fs.readFileSync(path.resolve(process.cwd(), 'src', 'server', 'askAiService.ts'), 'utf8')
    : '';
  const engineApiSrc = fs.existsSync(path.resolve(process.cwd(), 'src', 'server', 'engineApi.ts'))
    ? fs.readFileSync(path.resolve(process.cwd(), 'src', 'server', 'engineApi.ts'), 'utf8')
    : '';

  const geminiAskAiIsolationVerified =
    !/from ['"]@google\/genai['"]/.test(askAiSrc) &&
    !/\bGoogleGenAI\b/.test(askAiSrc) &&
    /const isExplicitAskAiSession = \/\^\(conv_\|ask_ai\)\/i\.test\(resolvedConvId\)/.test(engineApiSrc);

  const report: RegressionSuiteReport = {
    executedAt: new Date().toISOString(),
    strictZeroPartialCredit: true,
    totalTests: results.length,
    passed,
    failed,
    passRatePct: Number(((passed / Math.max(1, results.length)) * 100).toFixed(2)),
    geminiAskAiIsolationVerified,
    neuralPlasticitySnapshot: globalNeuralPatternMaster.getDiagnosticsSnapshot(),
    results
  };

  fs.mkdirSync(path.dirname(REGRESSION_REPORT_PATH), { recursive: true });
  const tmp = `${REGRESSION_REPORT_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(report, null, 2), 'utf8');
  fs.renameSync(tmp, REGRESSION_REPORT_PATH);

  // Append compact historical log entry for regression tracking
  fs.appendFileSync(
    FAILURE_HISTORY_PATH,
    JSON.stringify({
      executedAt: report.executedAt,
      totalTests: report.totalTests,
      passed: report.passed,
      failed: report.failed,
      passRatePct: report.passRatePct,
      failedIds: results.filter((r) => !r.passed).map((r) => r.testId)
    }) + '\n',
    'utf8'
  );

  return report;
}

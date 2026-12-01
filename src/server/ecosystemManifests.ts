/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Ecosystem Live Manifest Generator & Comprehensive Self-Test Runner (Parts 12 & 15)
 *
 * Writes 6 machine-readable JSON manifests strictly from real on-disk Vault, Corpus, Model,
 * Offline Mode, and Specialist states into both `HI/MANIFESTS/` and workspace root:
 *   1. source_registry.json
 *   2. collection_status.json
 *   3. dataset_manifest.json
 *   4. model_manifest.json
 *   5. specialist_registry.json
 *   6. training_permissions.json
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { globalVaultStorage, VAULT_ROOT, VAULT_CANONICAL_LAYERS } from './knowledgeVault/vaultStorage';
import { initializeVaultResourceCatalogue } from './knowledgeVault/sourceRegistry';
import { globalHINativeTrainer } from './hiNativeTrainingService';
import { HI_SPECIALIST_SYSTEMS, runAllSpecialistSelfTests } from '../ecosystem/hiSpecialists';
import { runMathEngineSelfTests } from '../ecosystem/hiMathEngine';
import { runScienceEngineSelfTests } from '../ecosystem/hiScienceEngine';
import { runHumanModelSelfTests } from '../ecosystem/hiHumanModelEngine';
import { runCivicEngineSelfTests } from '../ecosystem/hiCivicEngine';
import { globalHIUniversalRouter } from '../ecosystem/hiUniversalRouter';
import { globalOfflineMode, OfflineModeBlockedError } from '../ecosystem/offlineModeManager';
import { globalVaultAcquisition } from './knowledgeVault/acquisitionManager';

export const MANIFESTS_DIR = path.resolve(process.cwd(), 'HI', 'MANIFESTS');

function writeManifestPair(filename: string, data: unknown): string {
  fs.mkdirSync(MANIFESTS_DIR, { recursive: true });
  const json = JSON.stringify(data, null, 2);
  const subPath = path.join(MANIFESTS_DIR, filename);
  fs.writeFileSync(`${subPath}.tmp`, json, 'utf8');
  fs.renameSync(`${subPath}.tmp`, subPath);

  const rootPath = path.resolve(process.cwd(), filename);
  fs.writeFileSync(`${rootPath}.tmp`, json, 'utf8');
  fs.renameSync(`${rootPath}.tmp`, rootPath);

  return subPath;
}

export function generateAllEcosystemManifests(): {
  generatedAt: string;
  manifestsDir: string;
  filesWritten: string[];
  summary: Record<string, any>;
} {
  initializeVaultResourceCatalogue();
  const vaultManifest = globalVaultStorage.getManifest();
  const resources = Object.values(vaultManifest.resources || {});
  const docs = Object.values(vaultManifest.documents || {});
  const trainerStatus = globalHINativeTrainer.getStatusReport();
  const localStats = globalVaultStorage.getLocalSearchStats();

  const corpusRawDir = path.resolve(process.cwd(), 'HI', 'TRAINING', 'TRAINING_DATASETS');
  const corpusFiles = fs.existsSync(corpusRawDir) ? fs.readdirSync(corpusRawDir) : [];

  const hiModelRoot = path.resolve(process.cwd(), 'HI', 'MODEL');
  const hiModelDirs = fs.existsSync(hiModelRoot) ? fs.readdirSync(hiModelRoot) : [];

  // 1. source_registry.json
  const sourceRegistry = {
    generatedAt: new Date().toISOString(),
    schemaVersion: '1.0.0',
    totalRegisteredSources: resources.length,
    sources: resources.map((r) => ({
      id: r.id,
      name: r.name,
      url: r.url,
      category: r.category,
      subject: r.subject,
      language: r.language,
      licence: r.licence,
      trainingPermitted: r.trainingPermitted,
      retrievalMethod: r.retrievalMethod,
      downloadStatus: r.downloadStatus,
      processingStatus: r.processingStatus,
      discoveredItemsCount: r.discoveredItemsCount,
      acquiredDocsCount: r.acquiredDocsCount,
      bytesStored: r.bytesStored,
      robotsAllowed: r.robotsAllowed ?? null,
      lastHttpStatus: r.lastHttpStatus ?? null
    }))
  };

  // 2. collection_status.json
  const canonicalLayerStats = VAULT_CANONICAL_LAYERS.map((layer) => {
    const dirPath = path.join(VAULT_ROOT, layer);
    let fileCount = 0;
    const walk = (d: string) => {
      if (!fs.existsSync(d)) return;
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(path.join(d, entry.name));
        else fileCount++;
      }
    };
    walk(dirPath);
    return { layer, exists: fs.existsSync(dirPath), fileCount };
  });

  const collectionStatus = {
    generatedAt: new Date().toISOString(),
    operationMode: globalOfflineMode.getMode(),
    vaultRoot: VAULT_ROOT,
    totalDocumentsStored: docs.length,
    verifiedDocuments: docs.filter((d) => d.verification?.verificationStatus === 'VERIFIED').length,
    incompleteDocuments: docs.filter((d) => d.verification?.verificationStatus === 'INCOMPLETE').length,
    totalWordsExtracted: vaultManifest.storageStats.totalWordsExtracted,
    totalBytesStored: vaultManifest.storageStats.totalBytesRawAndExtracted,
    totalMB: vaultManifest.storageStats.totalMB,
    indexedChunks: localStats.totalChunks,
    canonicalLayers: canonicalLayerStats,
    bySubjectDirectory: vaultManifest.storageStats.bySubjectDirectory || {},
    blockedOrFailedCount: (vaultManifest.blockedOrFailedUrls || []).length
  };

  // 3. dataset_manifest.json
  const datasetManifest = {
    generatedAt: new Date().toISOString(),
    hi1000DatasetAudit: trainerStatus.dataset1000Summary,
    datasetsSummary: trainerStatus.datasetsSummary,
    corpusDirectory: corpusRawDir,
    corpusFilesOnDisk: corpusFiles,
    vaultTrainingEligibleDocsCount: docs.filter((d) => d.trainingPermitted && d.completeness !== 'blocked_by_licence').length,
    vaultReferenceOnlyDocsCount: docs.filter((d) => !d.trainingPermitted || d.completeness === 'blocked_by_licence').length
  };

  // 4. model_manifest.json
  const modelManifest = {
    generatedAt: new Date().toISOString(),
    modelStorageRoot: trainerStatus.modelStorageRoot,
    trainingStorageRoot: trainerStatus.trainingStorageRoot,
    activeCheckpointId: trainerStatus.activeCheckpointId,
    modelReady: trainerStatus.modelReady,
    architecture: trainerStatus.architecture,
    parameterCount: trainerStatus.parameterCount,
    tokenizer: trainerStatus.tokenizer,
    stageReports: trainerStatus.stageReports,
    lastTwelveAreaEval: trainerStatus.lastEvaluation
      ? {
          evaluatedAt: trainerStatus.lastEvaluation.evaluatedAt,
          beforeAvgScorePct: trainerStatus.lastEvaluation.beforeAvgScorePct,
          afterAvgScorePct: trainerStatus.lastEvaluation.afterAvgScorePct,
          improvementDeltaPct: trainerStatus.lastEvaluation.improvementDeltaPct
        }
      : null,
    last100Eval: trainerStatus.last100Evaluation
      ? {
          evaluatedAt: trainerStatus.last100Evaluation.evaluatedAt,
          beforeAvgScorePct: trainerStatus.last100Evaluation.beforeAvgScorePct,
          afterAvgScorePct: trainerStatus.last100Evaluation.afterAvgScorePct,
          beforePassRatePct: trainerStatus.last100Evaluation.beforePassRatePct,
          afterPassRatePct: trainerStatus.last100Evaluation.afterPassRatePct
        }
      : null,
    lastVaultPretraining: trainerStatus.lastVaultPretraining
      ? {
          trainedAt: trainerStatus.lastVaultPretraining.trainedAt,
          eligibleDocCount: trainerStatus.lastVaultPretraining.eligibleDocCount,
          initialUnseenValLoss: trainerStatus.lastVaultPretraining.initialUnseenValLoss,
          finalUnseenValLoss: trainerStatus.lastVaultPretraining.finalUnseenValLoss,
          valLossDelta: trainerStatus.lastVaultPretraining.valLossDelta
        }
      : null,
    hiModelDirectoriesOnDisk: hiModelDirs,
    checkpointsRegistered: trainerStatus.availableCheckpoints,
    hardwareProfile: {
      cpuCores: os.cpus().length,
      totalMemoryGB: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
      freeMemoryGB: Number((os.freemem() / 1024 ** 3).toFixed(2)),
      gpuCount: 0,
      runtime: `Node.js ${process.version} (Pure TypeScript Float32Array)`
    }
  };

  // 5. specialist_registry.json
  const specialistRegistry = {
    generatedAt: new Date().toISOString(),
    totalSpecialists: HI_SPECIALIST_SYSTEMS.length,
    specialists: HI_SPECIALIST_SYSTEMS.map((sp) => {
      const scopedVaultDocs = docs.filter((d) => sp.vaultSubjectDirs.includes(String(d.subjectDir || ''))).length;
      return {
        id: sp.id,
        codeName: sp.codeName,
        title: sp.title,
        vaultSubjectDirs: sp.vaultSubjectDirs,
        curatedCoreDocsCount: sp.coreCollection.length,
        scopedVaultDocsCount: scopedVaultDocs,
        reasoningToolName: sp.reasoningToolName,
        verificationRules: sp.verificationRules,
        collaboratesWellWith: sp.collaboratesWellWith,
        offlineReady: sp.offlineReady
      };
    })
  };

  // 6. training_permissions.json
  const trainingPermissions = {
    generatedAt: new Date().toISOString(),
    policyRule: 'Default-deny: unknown, proprietary, NCERT, Britannica, or NC/ND licenses set trainingPermitted=false strictly.',
    permittedSources: resources.filter((r) => r.trainingPermitted).map((r) => ({ id: r.id, name: r.name, licence: r.licence })),
    excludedOrReferenceOnlySources: resources
      .filter((r) => !r.trainingPermitted)
      .map((r) => ({ id: r.id, name: r.name, licence: r.licence, reason: r.restrictionsNote })),
    documentBreakdown: {
      trainingPermittedDocs: docs.filter((d) => d.trainingPermitted && d.completeness !== 'blocked_by_licence').length,
      excludedFromTrainingDocs: docs.filter((d) => !d.trainingPermitted || d.completeness === 'blocked_by_licence').length
    }
  };

  const filesWritten = [
    writeManifestPair('source_registry.json', sourceRegistry),
    writeManifestPair('collection_status.json', collectionStatus),
    writeManifestPair('dataset_manifest.json', datasetManifest),
    writeManifestPair('model_manifest.json', modelManifest),
    writeManifestPair('specialist_registry.json', specialistRegistry),
    writeManifestPair('training_permissions.json', trainingPermissions)
  ];

  return {
    generatedAt: new Date().toISOString(),
    manifestsDir: MANIFESTS_DIR,
    filesWritten,
    summary: {
      totalSources: sourceRegistry.totalRegisteredSources,
      totalVaultDocs: collectionStatus.totalDocumentsStored,
      totalSpecialists: specialistRegistry.totalSpecialists,
      modelReady: modelManifest.modelReady
    }
  };
}

export async function runComprehensiveEcosystemTests(): Promise<{
  executedAt: string;
  allPassed: boolean;
  mathEngine: ReturnType<typeof runMathEngineSelfTests>;
  scienceEngine: ReturnType<typeof runScienceEngineSelfTests>;
  humanModelEngine: ReturnType<typeof runHumanModelSelfTests>;
  civicEngine: ReturnType<typeof runCivicEngineSelfTests>;
  specialists20: ReturnType<typeof runAllSpecialistSelfTests>;
  universalRouterCheck: {
    passed: boolean;
    quantumRoutingSelected: string[];
    didNotBroadcastAll20: boolean;
    verificationStatus: string;
  };
  offlineIsolationTest: {
    passed: boolean;
    networkBlockedInOfflineMode: boolean;
    localRouterSucceededOffline: boolean;
    restoredMode: string;
  };
}> {
  const mathEngine = runMathEngineSelfTests();
  const scienceEngine = runScienceEngineSelfTests();
  const humanModelEngine = runHumanModelSelfTests();
  const civicEngine = runCivicEngineSelfTests();
  const specialists20 = runAllSpecialistSelfTests();

  // Verify selective routing on cross-disciplinary Quantum Computing query
  const qRoute = await globalHIUniversalRouter.routeQuery({
    query: 'Explain quantum computing superposition and matrix eigenvalues',
    sessionId: 'self_test_router',
    maxSpecialists: 4
  });
  const selectedIds = qRoute.routingDecision.selectedSpecialists.map((s) => s.specialistId);
  const didNotBroadcastAll20 = selectedIds.length >= 2 && selectedIds.length <= 4;
  const routerOk = didNotBroadcastAll20 && selectedIds.includes('HI-03') && qRoute.synthesizedAnswer.length > 60;

  // Verify genuine offline isolation: flip to OFFLINE_INTELLIGENCE -> check network blocked + local router succeeds -> restore previous mode
  const prevMode = globalOfflineMode.getMode();
  let networkBlockedInOfflineMode = false;
  let localRouterSucceededOffline = false;
  try {
    globalOfflineMode.setMode('OFFLINE_INTELLIGENCE', 'Automated ecosystem offline verification test');
    try {
      await globalVaultAcquisition.startAcquisition({ maxDocs: 1 });
    } catch (err: any) {
      if (err instanceof OfflineModeBlockedError || err?.code === 'OFFLINE_MODE_NETWORK_BLOCKED') {
        networkBlockedInOfflineMode = true;
      }
    }
    const offRoute = await globalHIUniversalRouter.routeQuery({
      query: 'Solve 2x^2 - 5x + 2 = 0 and explain thermodynamics',
      sessionId: 'offline_test_session'
    });
    localRouterSucceededOffline =
      offRoute.operationMode === 'OFFLINE_INTELLIGENCE' &&
      offRoute.synthesizedAnswer.includes('x₁') &&
      offRoute.specialistResponses.length >= 1;
  } finally {
    globalOfflineMode.setMode(prevMode, 'Restored operation mode after automated offline verification');
  }

  const offlineOk = networkBlockedInOfflineMode && localRouterSucceededOffline;
  const allPassed =
    mathEngine.failed === 0 &&
    scienceEngine.passed === scienceEngine.totalTests &&
    humanModelEngine.passed === humanModelEngine.totalTests &&
    civicEngine.passed === civicEngine.totalTests &&
    specialists20.failed === 0 &&
    routerOk &&
    offlineOk;

  return {
    executedAt: new Date().toISOString(),
    allPassed,
    mathEngine,
    scienceEngine,
    humanModelEngine,
    civicEngine,
    specialists20,
    universalRouterCheck: {
      passed: routerOk,
      quantumRoutingSelected: selectedIds,
      didNotBroadcastAll20,
      verificationStatus: qRoute.verification.status
    },
    offlineIsolationTest: {
      passed: offlineOk,
      networkBlockedInOfflineMode,
      localRouterSucceededOffline,
      restoredMode: globalOfflineMode.getMode()
    }
  };
}

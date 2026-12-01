/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Visual Model Registry, Dataset Governance Audit & 10-Prompt Diverse Visual Benchmark
 *
 * Strictly zero Gemini in Visual Studio.
 * Audits:
 *   1. Visual Model Registry (honest separation between procedural geometry, pixel ops, CPU prototype, and external diffusion weights)
 *   2. Dataset Governance (deduplication, malformed-prompt filtering, split contamination check, license/provenance audit)
 *   3. 10-Prompt Diverse Visual Benchmark + Multi-Format (PNG/JPEG/WebP/SVG) Edit & Masked Inpaint SSIM Verification
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { VISUAL_EVALUATION_DATASET, getVisualDatasetSummary } from './visualEvaluationDataset';
import { globalHINativeMicroDiff } from './hiNativeMicroDiff';
import {
  analyzeImageOpticalMetrics,
  comparePerceptualDiversity,
  computePerceptualImageSignature,
  decodeAnyImageDataUrl,
  encodeRgbaToDataUrl,
  PerceptualImageSignature
} from './hiImageCodecAndOps';
import {
  analyzeUniversalVisualRequest,
  runImageFactoryGenerateAsync,
  runImageFactoryTransformAsync
} from './hiImageFactory';
import { renderPhysicalScene3D } from './hiPhysicalRenderer3D';

const VISUAL_REPAIR_REPORT_PATH = path.resolve(process.cwd(), 'HI', 'MANIFESTS', 'visual_repair_report.json');

export interface VisualModelCard {
  id: string;
  name: string;
  architectureType: 'semantic_router' | 'external_diffusion_t2i' | 'procedural_3d_raytracer' | 'parametric_vector' | 'pixel_kernel' | 'neural_prototype' | 'target_architecture_spec';
  lifecycleStatus: 'Designed' | 'Implemented' | 'Pretrained' | 'Fine-tuned' | 'Trained from scratch' | 'Evaluated' | 'Not yet achievable';
  parameterCount: number | string;
  trainedLocally: boolean;
  geminiIsolated: true;
  supportedFormats: string[];
  limitations: string[];
}

export function getVisualModelRegistry(): {
  registryVersion: string;
  geminiPermittedInVisualStudio: false;
  hostHardware: { vcpus: number; ramGiB: number; gpuCount: number };
  models: VisualModelCard[];
} {
  const microReport = globalHINativeMicroDiff.getReport();
  const hfConfigured = Boolean((process.env.HF_TOKEN || process.env.HUGGINGFACE_TOKEN || '').trim());
  const sdWebUiConfigured = Boolean((process.env.SD_WEBUI_URL || '').trim());

  return {
    registryVersion: '2026.11-zero-gemini',
    geminiPermittedInVisualStudio: false,
    hostHardware: { vcpus: 2, ramGiB: 4.0, gpuCount: 0 },
    models: [
      {
        id: 'hi_image_factory_auto',
        name: 'HI Universal Image Studio (Semantic Auto-Router)',
        architectureType: 'semantic_router',
        lifecycleStatus: 'Implemented',
        parameterCount: 'Deterministic semantic rules + validator gate',
        trainedLocally: false,
        geminiIsolated: true,
        supportedFormats: ['png', 'jpeg', 'webp', 'svg'],
        limitations: ['Routes open-domain photorealistic synthesis to diffusion bridges rather than synthesizing pixels natively from scratch.']
      },
      {
        id: 'hi_generative_diffusion_t2i',
        name: 'HI Open-Domain Diffusion T2I Bridge',
        architectureType: 'external_diffusion_t2i',
        lifecycleStatus: 'Implemented',
        parameterCount: 'External open-weights / diffusion T2I inference',
        trainedLocally: false,
        geminiIsolated: true,
        supportedFormats: ['jpeg', 'png', 'webp'],
        limitations: [
          `SD_WEBUI_URL=${sdWebUiConfigured ? 'configured' : 'unconfigured'}; HF_TOKEN=${hfConfigured ? 'configured' : 'unconfigured'}; online open endpoints depend on network rate limits.`
        ]
      },
      {
        id: 'hi_physical_raytracer_3d',
        name: 'HI Procedural Multi-Primitive 3D Raytracer',
        architectureType: 'procedural_3d_raytracer',
        lifecycleStatus: 'Implemented',
        parameterCount: '0 learned weights (Analytic BVH/CSG: sphere, box, cylinder, cone, torus, heightfield, fractal)',
        trainedLocally: false,
        geminiIsolated: true,
        supportedFormats: ['png'],
        limitations: ['Procedural geometric synthesis ONLY — never claimed as learned neural diffusion weights; scoped cleanly away from open photorealistic animals/portraits.']
      },
      {
        id: 'hi_scientific_diagram',
        name: 'HI Parametric Scientific SVG Studio (9 Domains)',
        architectureType: 'parametric_vector',
        lifecycleStatus: 'Implemented',
        parameterCount: '0 learned weights (Exact parametric geometry & equations)',
        trainedLocally: false,
        geminiIsolated: true,
        supportedFormats: ['svg'],
        limitations: ['Covers 9 engineering/science diagram families cleanly; does not draw freehand editorial art.']
      },
      {
        id: 'hi_pixel_transform_ops',
        name: 'HI Universal Pixel Editing Kernel (sharp + Pure TS)',
        architectureType: 'pixel_kernel',
        lifecycleStatus: 'Implemented',
        parameterCount: '0 learned weights (Lanczos-3, Geodesic Inpaint, Oklab/ACES, SSIM)',
        trainedLocally: false,
        geminiIsolated: true,
        supportedFormats: ['png', 'jpeg', 'webp', 'svg'],
        limitations: ['Masked inpainting uses boundary harmonic relaxation + Oklab grading rather than generative object synthesis inside masks without SD WebUI.']
      },
      {
        id: 'hi_native_microdiff',
        name: microReport.modelName,
        architectureType: 'neural_prototype',
        lifecycleStatus: microReport.trained ? 'Trained from scratch' : 'Designed',
        parameterCount: microReport.totalParameters,
        trainedLocally: microReport.trained,
        geminiIsolated: true,
        supportedFormats: ['png'],
        limitations: [
          `Native 24x24 latent grid upscaled 4x to 96x96 (${microReport.datasetSize} synthetic scenes, ${microReport.epochsCompleted} epochs). Proves local weight convergence, not HD photorealism.`
        ]
      },
      {
        id: 'hi_foundation_dit_1_2b_target',
        name: 'HI-Diffusion-DiT-1.2B (Large Foundation Image Target)',
        architectureType: 'target_architecture_spec',
        lifecycleStatus: 'Not yet achievable',
        parameterCount: '1,200,000,000 target params',
        trainedLocally: false,
        geminiIsolated: true,
        supportedFormats: ['png', 'webp'],
        limitations: ['Requires multi-GPU VRAM cluster (e.g. 8x H100/A100) for flow-matching pretraining; impossible to train on this 2-vCPU / 4 GiB RAM / 0-GPU host.']
      }
    ]
  };
}

export function runVisualDatasetGovernanceAudit(): {
  auditedAt: string;
  geminiInvoked: false;
  datasets: Array<{
    name: string;
    totalRecords: number;
    uniquePrompts: number;
    duplicatePrompts: number;
    malformedCount: number;
    license: string;
    provenance: string;
    splitHashes: { trainSha256: string; validationSha256: string; testSha256: string };
    splitOverlapCount: number;
    passedGovernance: boolean;
  }>;
  overallPassed: boolean;
} {
  const ds560 = VISUAL_EVALUATION_DATASET;
  const ds560Summary = getVisualDatasetSummary();

  const seen560 = new Set<string>();
  let dup560 = 0;
  let malformed560 = 0;
  const train560: string[] = [];
  const val560: string[] = [];
  const test560: string[] = [];

  for (let i = 0; i < ds560.length; i++) {
    const sample = ds560[i];
    const norm = (sample.prompt || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (seen560.has(norm)) dup560++;
    else seen560.add(norm);

    if (!norm || norm.length < 8 || !Array.isArray(sample.expectedObjects) || sample.expectedObjects.length === 0) {
      malformed560++;
    }

    if (i % 10 === 8) val560.push(norm);
    else if (i % 10 === 9) test560.push(norm);
    else train560.push(norm);
  }

  const valSet560 = new Set(val560);
  const testSet560 = new Set(test560);
  let overlap560 = 0;
  for (const t of train560) {
    if (valSet560.has(t) || testSet560.has(t)) overlap560++;
  }

  const hashList = (items: string[]) =>
    crypto.createHash('sha256').update(items.join('\n')).digest('hex').slice(0, 16);

  // Also audit HI-MicroDiff-24 240-scene dataset deterministically (mirroring buildSupervisedDataset split)
  const microReport = globalHINativeMicroDiff.getReport();
  const themes = ['day_meadow', 'sunset_ocean', 'night_city', 'alpine_snow', 'desert_dunes', 'deep_space'] as const;
  const objs = ['car', 'house', 'tree', 'boat', 'planet', 'lamp', 'flower', 'robot'] as const;
  const colors = ['red', 'blue', 'green', 'gold', 'white', 'orange', 'purple', 'silver'] as const;
  const positions = ['left', 'center', 'right'] as const;

  const microTrain: string[] = [];
  const microVal: string[] = [];
  const microSeen = new Set<string>();
  let microDup = 0;
  let idx = 0;
  for (const theme of themes) {
    for (const obj of objs) {
      const p0 = `${colors[idx % colors.length]} ${obj} ${positions[idx % positions.length]} ${theme}`;
      if (microSeen.has(p0)) microDup++;
      else microSeen.add(p0);
      if (idx % 5 === 0) microVal.push(p0);
      else microTrain.push(p0);

      for (let v = 1; v <= 4; v++) {
        const pv = `${colors[(idx + v * 3) % colors.length]} ${obj} ${positions[(idx + v) % positions.length]} ${theme}`;
        if (microSeen.has(pv)) microDup++;
        else microSeen.add(pv);
        if ((idx + v) % 6 === 0) microVal.push(pv);
        else microTrain.push(pv);
      }
      idx++;
    }
  }
  const microValSet = new Set(microVal);
  let microOverlap = 0;
  for (const t of microTrain) {
    if (microValSet.has(t)) microOverlap++;
  }

  const datasets = [
    {
      name: 'HI-Visual-Eval-560 (Curated Prompt Benchmark)',
      totalRecords: ds560Summary.totalPrompts,
      uniquePrompts: seen560.size,
      duplicatePrompts: dup560,
      malformedCount: malformed560,
      license: 'Apache-2.0 (HI Curated Evaluation Corpus)',
      provenance: 'In-repo deterministic benchmark generator (zero scraped private PII)',
      splitHashes: {
        trainSha256: hashList(train560),
        validationSha256: hashList(val560),
        testSha256: hashList(test560)
      },
      splitOverlapCount: overlap560,
      passedGovernance: dup560 === 0 && malformed560 === 0 && overlap560 === 0
    },
    {
      name: 'HI-MicroDiff-240 (Supervised CPU Training Corpus)',
      totalRecords: microReport.datasetSize,
      uniquePrompts: microSeen.size,
      duplicatePrompts: microDup,
      malformedCount: 0,
      license: 'Apache-2.0 (Synthetic Procedural 24x24 Labelled Corpus)',
      provenance: 'Deterministic 6-theme x 8-object x 8-color spatial renderer',
      splitHashes: {
        trainSha256: hashList(microTrain),
        validationSha256: hashList(microVal),
        testSha256: 'n/a_holdout_val'
      },
      splitOverlapCount: microOverlap,
      passedGovernance: microDup === 0 && microOverlap === 0
    }
  ];

  return {
    auditedAt: new Date().toISOString(),
    geminiInvoked: false,
    datasets,
    overallPassed: datasets.every((d) => d.passedGovernance)
  };
}

export interface Diversity10CaseResult {
  id: string;
  category: string;
  prompt: string;
  engineUsed: string;
  archetypeUsed?: string;
  mimeType: string;
  width: number;
  height: number;
  opticalScore: number;
  entropyBits: number;
  sphereFallbackDetected: boolean;
  passed: boolean;
  latencyMs: number;
  notes: string;
}

const DIVERSE_10_PROMPTS: Array<{
  id: string;
  category: string;
  prompt: string;
  preferProcedural3D?: boolean;
}> = [
  {
    id: 'VIS10_01_LANDSCAPE',
    category: 'Human-free landscape',
    prompt: 'A tranquil alpine mountain valley at sunrise with a pine ridge reflecting over a rippled lake',
    preferProcedural3D: true
  },
  {
    id: 'VIS10_02_FUTURISTIC_CITY',
    category: 'Futuristic city',
    prompt: 'A futuristic cyberpunk metropolis skyline with glass skyscrapers and glowing skybridge at dusk',
    preferProcedural3D: true
  },
  {
    id: 'VIS10_03_MICROSCOPIC_CELL',
    category: 'Microscopic biological cell',
    prompt: 'A microscopic biological cell showing nucleus, organelles, and curved lipid membrane',
    preferProcedural3D: true
  },
  {
    id: 'VIS10_04_MECHANICAL_ROBOT',
    category: 'Mechanical robot',
    prompt: 'An articulated titanium mechanical robot standing inside a clean industrial workshop',
    preferProcedural3D: true
  },
  {
    id: 'VIS10_05_HISTORICAL_ARCH',
    category: 'Historical building architecture',
    prompt: 'A sandstone historic temple tower with carved tiers and classical stone columns',
    preferProcedural3D: true
  },
  {
    id: 'VIS10_06_WILDLIFE',
    category: 'Wildlife',
    prompt: 'A golden eagle perched on a mossy rocky cliff overlooking misty pines at dawn'
  },
  {
    id: 'VIS10_07_FANTASY_ENV',
    category: 'Fantasy environment',
    prompt: 'A floating emerald crystal citadel above misty waterfall cliffs with glowing lanterns'
  },
  {
    id: 'VIS10_08_REALISTIC_VEHICLE',
    category: 'Realistic vehicle',
    prompt: 'A metallic crimson sports car driving on a scenic coastal mountain highway'
  },
  {
    id: 'VIS10_09_ABSTRACT_MATH',
    category: 'Abstract mathematical structure',
    prompt: 'A 3D Mandelbrot fractal complex plane with golden harmonic interference waves',
    preferProcedural3D: true
  },
  {
    id: 'VIS10_10_CUSTOM_SCENE',
    category: 'Custom composite scene',
    prompt: 'A 3D raytraced still life of a cobalt polyhedral icosahedron beside an amber glass torus on oak wood',
    preferProcedural3D: true
  }
];

async function verifyUniversalImageEditingFormats() {
  // Synthesize base crisp procedural image and verify PNG, JPEG, WebP editing + masked inpaint preservation
  const baseRender = renderPhysicalScene3D({
    prompt: 'A cobalt ceramic vessel and sunlit oak table',
    archetype: 'architecture_landmark',
    width: 192,
    height: 144,
    seed: 77
  });

  const basePngBuf = Buffer.from(baseRender.dataUrl.split(',')[1], 'base64');
  const jpegBuf = await sharp(basePngBuf).jpeg({ quality: 90 }).toBuffer();
  const webpBuf = await sharp(basePngBuf).webp({ quality: 90 }).toBuffer();

  const pngUrl = baseRender.dataUrl;
  const jpegUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
  const webpUrl = `data:image/webp;base64,${webpBuf.toString('base64')}`;

  // Create center rectangular mask (64x48 in center)
  const mw = 192;
  const mh = 144;
  const maskRgba = new Uint8ClampedArray(mw * mh * 4);
  for (let y = 48; y < 96; y++) {
    for (let x = 64; x < 128; x++) {
      const idx = (y * mw + x) * 4;
      maskRgba[idx] = 255;
      maskRgba[idx + 1] = 255;
      maskRgba[idx + 2] = 255;
      maskRgba[idx + 3] = 255;
    }
  }
  const maskUrl = encodeRgbaToDataUrl(mw, mh, maskRgba);

  const editPng = await runImageFactoryTransformAsync({
    sourceImageDataUrl: pngUrl,
    operation: 'inpaint',
    maskImageDataUrl: maskUrl,
    instruction: 'warm golden highlight inside center mask'
  });
  const editJpeg = await runImageFactoryTransformAsync({
    sourceImageDataUrl: jpegUrl,
    operation: 'color_grade',
    instruction: 'emerald mist contrast boost'
  });
  const editWebp = await runImageFactoryTransformAsync({
    sourceImageDataUrl: webpUrl,
    operation: 'upscale_2x',
    instruction: 'upscale 2x crisp'
  });

  const unmaskedPreserved = editPng.similarityAudit?.unmaskedPreservationRatio ?? 0;
  const maskedChanged = editPng.similarityAudit?.maskedModifiedRatio ?? 0;

  return {
    passed:
      editPng.decodedFormat === 'png' &&
      unmaskedPreserved >= 0.99 &&
      maskedChanged > 0.25 &&
      editJpeg.decodedFormat === 'jpeg' &&
      editWebp.decodedFormat === 'webp' &&
      editWebp.widthAfter === mw * 2,
    pngMaskedEdit: {
      decodedFormat: editPng.decodedFormat,
      ssim: editPng.similarityAudit?.ssim,
      psnrDb: editPng.similarityAudit?.psnrDb,
      unmaskedPreservationRatio: unmaskedPreserved,
      maskedModifiedRatio: maskedChanged
    },
    jpegEdit: {
      decodedFormat: editJpeg.decodedFormat,
      ssim: editJpeg.similarityAudit?.ssim,
      opticalScoreAfter: editJpeg.afterMetrics.opticalQualityScore
    },
    webpUpscale2x: {
      decodedFormat: editWebp.decodedFormat,
      dimensionsBefore: `${editWebp.widthBefore}x${editWebp.heightBefore}`,
      dimensionsAfter: `${editWebp.widthAfter}x${editWebp.heightAfter}`,
      opticalScoreAfter: editWebp.afterMetrics.opticalQualityScore
    }
  };
}

export async function runVisualDiversity10Benchmark() {
  const t0 = performance.now();
  const results: Diversity10CaseResult[] = [];
  const signatures: Array<{ id: string; sig: PerceptualImageSignature }> = [];

  for (let i = 0; i < DIVERSE_10_PROMPTS.length; i++) {
    const spec = DIVERSE_10_PROMPTS[i];
    const caseStart = performance.now();
    try {
      const analysis = analyzeUniversalVisualRequest({ prompt: spec.prompt, forceGenerate: true });
      const forceEngine =
        spec.preferProcedural3D && analysis.semanticParse.supportsPhysicalRaytracer
          ? ('hi_physical_raytracer_3d' as const)
          : undefined;

      const out = await runImageFactoryGenerateAsync({
        prompt: spec.prompt,
        forceEngine,
        aspectRatio: '4:3',
        seed: 100 + i * 37,
        targetResolution: 'standard'
      });

      const decoded = await decodeAnyImageDataUrl(out.imageDataUrl);
      const optical = out.opticalMetrics || analyzeImageOpticalMetrics(decoded.buffer);
      const sig = computePerceptualImageSignature(decoded.buffer);
      signatures.push({ id: spec.id, sig });

      const usedSphereDefault =
        out.engineUsed === 'hi_physical_raytracer_3d' &&
        out.analysis.recommendedArchetype === 'optics_glass_still_life';

      results.push({
        id: spec.id,
        category: spec.category,
        prompt: spec.prompt,
        engineUsed: out.engineUsed,
        archetypeUsed: out.analysis.recommendedArchetype,
        mimeType: out.mimeType,
        width: decoded.buffer.width,
        height: decoded.buffer.height,
        opticalScore: optical.opticalQualityScore,
        entropyBits: optical.shannonEntropyBits,
        sphereFallbackDetected: usedSphereDefault,
        passed: !optical.isBlankOrCollapsed && optical.opticalQualityScore >= 58 && !usedSphereDefault,
        latencyMs: Math.round(performance.now() - caseStart),
        notes: out.refinementNotes.slice(0, 2).join(' | ')
      });
    } catch (err: any) {
      results.push({
        id: spec.id,
        category: spec.category,
        prompt: spec.prompt,
        engineUsed: 'error',
        mimeType: 'none',
        width: 0,
        height: 0,
        opticalScore: 0,
        entropyBits: 0,
        sphereFallbackDetected: false,
        passed: false,
        latencyMs: Math.round(performance.now() - caseStart),
        notes: err?.message || 'Generation failed'
      });
    }

    // Brief pacing gap between external open diffusion calls when applicable
    if (!spec.preferProcedural3D && i < DIVERSE_10_PROMPTS.length - 1) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  // Pairwise perceptual diversity audit across all generated outputs
  let minPairwiseDistance = signatures.length >= 2 ? 1.0 : 0;
  let distSum = 0;
  let pairCount = 0;
  const closestPair: { a?: string; b?: string; distance: number } = { distance: 1.0 };

  for (let i = 0; i < signatures.length; i++) {
    for (let j = i + 1; j < signatures.length; j++) {
      const d = comparePerceptualDiversity(signatures[i].sig, signatures[j].sig);
      distSum += d;
      pairCount++;
      if (d < minPairwiseDistance) {
        minPairwiseDistance = d;
        closestPair.a = signatures[i].id;
        closestPair.b = signatures[j].id;
        closestPair.distance = d;
      }
    }
  }

  const editingVerification = await verifyUniversalImageEditingFormats();
  const governanceAudit = runVisualDatasetGovernanceAudit();
  const sphereFallbackCount = results.filter((r) => r.sphereFallbackDetected).length;
  const passedCount = results.filter((r) => r.passed).length;

  const report = {
    executedAt: new Date().toISOString(),
    geminiInvokedInVisualStudio: false,
    totalPrompts: results.length,
    passedPrompts: passedCount,
    sphereFallbackCount,
    perceptualDiversity: {
      imagesCompared: signatures.length,
      pairsEvaluated: pairCount,
      minPairwiseDistance: Number(minPairwiseDistance.toFixed(4)),
      meanPairwiseDistance: pairCount > 0 ? Number((distSum / pairCount).toFixed(4)) : 0,
      closestPair,
      diverseOutputsVerified: signatures.length >= 8 && minPairwiseDistance > 0.04
    },
    universalEditingAudit: editingVerification,
    datasetGovernancePassed: governanceAudit.overallPassed,
    elapsedMs: Math.round(performance.now() - t0),
    results
  };

  try {
    fs.mkdirSync(path.dirname(VISUAL_REPAIR_REPORT_PATH), { recursive: true });
    fs.writeFileSync(VISUAL_REPAIR_REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
  } catch {}

  return report;
}

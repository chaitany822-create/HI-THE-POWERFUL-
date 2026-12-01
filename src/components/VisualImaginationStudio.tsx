/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Visual Imagination Studio — Text-to-Image, Conversational Editing, Inpainting/Outpainting,
 * 560-Prompt Evaluation Dataset, Vision Critic, and HI Native MicroDiff Lab.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Brush,
  Download,
  Eraser,
  Expand,
  FlaskConical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
  X,
  ZoomIn
} from 'lucide-react';
import {
  NativeModelReport,
  ReferenceConditionMode,
  VisualAspectRatio,
  VisualCategory,
  VisualEditOperation,
  VisualEvaluationCritique,
  VisualEvaluationSample,
  VisualGenerationResult,
  VisualImageSize,
  VisualProviderId,
  VisualProvidersPayload,
  VisualScenePlan,
  VisualStyleMode,
  VisualStyleTreatment,
  visualEngineClient
} from '../services/visualEngineClient';

interface VisualImaginationStudioProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrompt?: string;
  initialReferenceUrl?: string;
}

const STYLE_MODES: Array<{ id: VisualStyleMode; label: string }> = [
  { id: 'photorealistic', label: 'Photorealistic' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'artistic', label: 'Artistic' },
  { id: '3d', label: '3D Render' },
  { id: 'illustration', label: 'Illustration' }
];

const STYLE_TREATMENTS: Array<{ id: VisualStyleTreatment; label: string }> = [
  { id: 'natural', label: 'Natural Lighting (None)' },
  { id: 'cosmic_blue_purple', label: 'Cosmic Blue/Purple' },
  { id: 'golden_hour', label: 'Golden Hour Warm' },
  { id: 'emerald_mist', label: 'Emerald Mist' },
  { id: 'monochrome_silver', label: 'Monochrome Silver' },
  { id: 'neon_cyber', label: 'Neon Cyber Dusk' }
];

const ASPECT_RATIOS: VisualAspectRatio[] = ['1:1', '4:3', '3:4', '16:9', '9:16'];
const IMAGE_SIZES: VisualImageSize[] = ['1K', '2K', '4K'];

const STARTER_PROMPTS = [
  'A tennis ball',
  'A red sports car on a highway',
  'A golden retriever sitting on grass',
  'A glass of water on a wooden table',
  'A realistic mountain landscape'
];

export const VisualImaginationStudio: React.FC<VisualImaginationStudioProps> = ({
  isOpen,
  onClose,
  initialPrompt,
  initialReferenceUrl
}) => {
  const [studioTab, setStudioTab] = useState<'studio' | 'dataset' | 'native' | 'registry'>('studio');

  // Providers & Native status
  const [providersPayload, setProvidersPayload] = useState<VisualProvidersPayload | null>(null);
  const [providerId, setProviderId] = useState<VisualProviderId>('hi_image_factory_auto');
  const [modelRegistry, setModelRegistry] = useState<any>(null);
  const [governanceAudit, setGovernanceAudit] = useState<any>(null);
  const [diversityReport, setDiversityReport] = useState<any>(null);
  const [isRunningDiversity, setIsRunningDiversity] = useState(false);

  // Prompt & Scene controls
  const [prompt, setPrompt] = useState(
    initialPrompt ||
      'A matte emerald ceramic teapot beside two small matching cups on warm oak table under sunlit morning window'
  );
  const [styleMode, setStyleMode] = useState<VisualStyleMode>('photorealistic');
  const [styleTreatment, setStyleTreatment] = useState<VisualStyleTreatment>('natural');
  const [aspectRatio, setAspectRatio] = useState<VisualAspectRatio>('4:3');
  const [imageSize, setImageSize] = useState<VisualImageSize>('1K');
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 90000) + 1000);
  const [isEnhancingPrompt, setIsEnhancingPrompt] = useState(false);

  // Reference image conditioning
  const [referenceDataUrl, setReferenceDataUrl] = useState<string>('');
  const [referenceImageUrl, setReferenceImageUrl] = useState<string>(initialReferenceUrl || '');
  const [referenceMode, setReferenceMode] = useState<ReferenceConditionMode>('subject');
  const refUploadInput = useRef<HTMLInputElement | null>(null);
  const baseEditUploadInput = useRef<HTMLInputElement | null>(null);

  // Generation state & history
  const [sessionId, setSessionId] = useState<string>(() => `vis_studio_${Date.now().toString(36)}`);
  const [activeResult, setActiveResult] = useState<VisualGenerationResult | null>(null);
  const [history, setHistory] = useState<VisualGenerationResult[]>([]);
  const [scenePlanPreview, setScenePlanPreview] = useState<VisualScenePlan | null>(null);
  const [showScenePlan, setShowScenePlan] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Conversational Edit & Brush Inpainting
  const [editOperation, setEditOperation] = useState<VisualEditOperation>('edit');
  const [editInstruction, setEditInstruction] = useState('');
  const [isMaskDrawing, setIsMaskDrawing] = useState(false);
  const [brushActive, setBrushActive] = useState(false);
  const [hasMaskStrokes, setHasMaskStrokes] = useState(false);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Dataset & Regression tab
  const [datasetCategory, setDatasetCategory] = useState<VisualCategory | 'all'>('all');
  const [datasetSamples, setDatasetSamples] = useState<VisualEvaluationSample[]>([]);
  const [datasetSummary, setDatasetSummary] = useState<{
    totalPrompts: number;
    categoryCounts: Array<{ category: VisualCategory; label: string; count: number }>;
  } | null>(null);
  const [conditioningAudit, setConditioningAudit] = useState<any>(null);
  const [liveEvalReport, setLiveEvalReport] = useState<any>(null);
  const [liveSampleCount, setLiveSampleCount] = useState(4);
  const [isRunningAudit, setIsRunningAudit] = useState(false);

  // Native HI-MicroDiff Lab tab
  const [nativeReport, setNativeReport] = useState<NativeModelReport | null>(null);
  const [isTrainingNative, setIsTrainingNative] = useState(false);
  const [nativePrompt, setNativePrompt] = useState('red car on the left under bright blue sky and green forest ground');
  const [nativePreviewResult, setNativePreviewResult] = useState<VisualGenerationResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    visualEngineClient
      .getProvidersStatus()
      .then((res) => {
        setProvidersPayload(res);
        setProviderId((prev) => {
          const found = res.providers.find((p) => p.id === prev && p.configured);
          if (found) return prev;
          return res.defaultProvider;
        });
        setNativeReport(res.nativeModel);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (initialReferenceUrl) setReferenceImageUrl(initialReferenceUrl);
  }, [initialReferenceUrl]);

  useEffect(() => {
    if (!isOpen || studioTab !== 'dataset') return;
    visualEngineClient
      .getDataset(datasetCategory, 18, 0)
      .then((res) => {
        setDatasetSummary(res.summary);
        setDatasetSamples(res.samples || []);
      })
      .catch(() => {});
  }, [isOpen, studioTab, datasetCategory]);

  useEffect(() => {
    if (!isOpen || studioTab !== 'registry') return;
    visualEngineClient.getModelRegistry().then(setModelRegistry).catch(() => {});
    visualEngineClient.getGovernanceAudit().then(setGovernanceAudit).catch(() => {});
  }, [isOpen, studioTab]);

  if (!isOpen) return null;

  const clearMaskCanvas = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasMaskStrokes(false);
  };

  const getMaskPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = maskCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const paintMaskAt = (x: number, y: number) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    setHasMaskStrokes(true);
  };

  const handleUploadReference = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReferenceDataUrl(reader.result);
        setReferenceImageUrl('');
      }
    };
    reader.readAsDataURL(f);
  };

  const handleUploadBaseForEdit = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const mime = f.type || 'image/png';
        const placeholderPlan: VisualScenePlan = {
          rawPrompt: 'Uploaded user image',
          normalizedSubject: f.name,
          styleMode,
          requestedObjects: [],
          attributes: [],
          spatialRelationships: [],
          environment: 'User uploaded source canvas',
          lightingAndShadows: 'Original image lighting',
          texturesAndMaterials: 'Original surface',
          cameraAndPerspective: 'Original framing',
          antiArtifactDirectives: '',
          compiledPrompt: 'User uploaded base image for editing.',
          plannerSource: 'vision_core_heuristic'
        };
        const uploaded: VisualGenerationResult = {
          id: `upload_${Date.now().toString(36)}`,
          sessionId,
          turnNumber: history.length + 1,
          providerUsed: providerId,
          providerName: 'Uploaded Base Image',
          isNativePrototype: false,
          prompt: `Uploaded: ${f.name}`,
          compiledPrompt: 'Uploaded base image ready for editing / inpainting / outpainting.',
          scenePlan: placeholderPlan,
          styleMode,
          aspectRatio,
          imageSize,
          operation: 'edit',
          imageDataUrl: reader.result,
          mimeType: mime,
          latencyMs: 0,
          seed,
          moduleOrigin: 'user_upload'
        };
        setActiveResult(uploaded);
        setHistory((prev) => [uploaded, ...prev]);
        clearMaskCanvas();
      }
    };
    reader.readAsDataURL(f);
  };

  const handlePreviewScenePlan = async () => {
    if (!prompt.trim() || isEnhancingPrompt) return;
    setIsEnhancingPrompt(true);
    setErrorMsg(null);
    try {
      const plan = await visualEngineClient.planScene(prompt, styleMode, true, styleTreatment);
      setScenePlanPreview(plan);
      setShowScenePlan(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Prompt enhancement failed.');
    } finally {
      setIsEnhancingPrompt(false);
    }
  };

  const handleGenerate = async (overridePrompt?: string) => {
    const targetPrompt = (overridePrompt ?? prompt).trim();
    if (!targetPrompt || isGenerating) return;
    setIsGenerating(true);
    setErrorMsg(null);
    clearMaskCanvas();
    setBrushActive(false);

    try {
      const res = await visualEngineClient.generate({
        prompt: targetPrompt,
        provider: providerId,
        styleMode,
        styleTreatment,
        aspectRatio,
        imageSize,
        sessionId,
        referenceImageDataUrl: referenceDataUrl || undefined,
        referenceImageUrl: referenceImageUrl || undefined,
        referenceMode,
        seed,
        useVisionCorePlanner: false,
        autoEvaluate: false,
        autoOptimizeOnFailure: false,
        moduleOrigin: 'visual_imagination_studio'
      });

      setActiveResult(res);
      setHistory((prev) => [res, ...prev.slice(0, 15)]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Image generation failed. Verify server image API key or provider status.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyEdit = async (overrideOp?: VisualEditOperation, overrideInstruction?: string) => {
    const op = overrideOp || editOperation;
    const instr = (overrideInstruction ?? editInstruction).trim();
    if (!instr || isGenerating) return;

    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const maskDataUrl =
        op === 'inpaint' && hasMaskStrokes && maskCanvasRef.current
          ? maskCanvasRef.current.toDataURL('image/png')
          : undefined;

      const res = await visualEngineClient.edit({
        instruction: instr,
        operation: op,
        sourceImageDataUrl: activeResult?.imageDataUrl,
        maskImageDataUrl: maskDataUrl,
        sessionId,
        provider: providerId,
        styleMode,
        styleTreatment,
        aspectRatio,
        imageSize,
        moduleOrigin: 'visual_imagination_studio'
      });

      setActiveResult(res);
      setHistory((prev) => [res, ...prev.slice(0, 15)]);
      setEditInstruction('');
      clearMaskCanvas();
      setBrushActive(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Image editing failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleManualEvaluate = async () => {
    if (!activeResult || isEvaluating) return;
    setIsEvaluating(true);
    setErrorMsg(null);
    try {
      const critique: VisualEvaluationCritique = await visualEngineClient.evaluateImage({
        imageDataUrl: activeResult.imageDataUrl,
        originalPrompt: activeResult.prompt,
        styleMode: activeResult.styleMode,
        expectedObjects: activeResult.scenePlan?.requestedObjects
      });
      const updated = { ...activeResult, evaluation: critique };
      setActiveResult(updated);
      setHistory((prev) => prev.map((h) => (h.id === updated.id ? updated : h)));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Multimodal visual audit failed.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleDownloadActive = () => {
    if (!activeResult?.imageDataUrl) return;
    const filename = `hi-visual-${activeResult.id}.png`;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 1024;
        canvas.height = img.naturalHeight || 1024;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D unavailable');
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (!blob) {
            const link = document.createElement('a');
            link.href = activeResult.imageDataUrl;
            link.download = filename;
            link.click();
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
      } catch {
        const link = document.createElement('a');
        link.href = activeResult.imageDataUrl;
        link.download = filename;
        link.click();
      }
    };
    img.onerror = () => {
      const link = document.createElement('a');
      link.href = activeResult.imageDataUrl;
      link.download = filename;
      link.click();
    };
    img.src = activeResult.imageDataUrl;
  };

  const handleRun560Audit = async () => {
    setIsRunningAudit(true);
    setErrorMsg(null);
    try {
      const res = await visualEngineClient.runConditioning560Audit();
      setConditioningAudit(res);
    } catch (err: any) {
      setErrorMsg(err?.message || '560-prompt audit failed.');
    } finally {
      setIsRunningAudit(false);
    }
  };

  const handleRunLiveBatch = async () => {
    setIsRunningAudit(true);
    setErrorMsg(null);
    try {
      const res = await visualEngineClient.runLiveRegressionSample({
        sampleCount: liveSampleCount,
        category: datasetCategory,
        provider: providerId === 'hi_native_microdiff' ? 'hi_image_factory_auto' : providerId,
        autoOptimizeFailures: true
      });
      setLiveEvalReport(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Live image regression run failed.');
    } finally {
      setIsRunningAudit(false);
    }
  };

  const handleRunDiversity10 = async () => {
    setIsRunningDiversity(true);
    setErrorMsg(null);
    try {
      const res = await visualEngineClient.runDiversity10Benchmark();
      setDiversityReport(res);
    } catch (err: any) {
      setErrorMsg(err?.message || '10-prompt diversity benchmark failed.');
    } finally {
      setIsRunningDiversity(false);
    }
  };

  const handleTrainNative = async () => {
    setIsTrainingNative(true);
    setErrorMsg(null);
    try {
      const rep = await visualEngineClient.trainNativeMicroDiff(12);
      setNativeReport(rep);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Native model training failed.');
    } finally {
      setIsTrainingNative(false);
    }
  };

  const handleTestNativeGenerate = async () => {
    if (!nativePrompt.trim()) return;
    setIsTrainingNative(true);
    setErrorMsg(null);
    try {
      const res = await visualEngineClient.generate({
        prompt: nativePrompt,
        provider: 'hi_native_microdiff',
        seed: Math.floor(Math.random() * 9000) + 100
      });
      setNativePreviewResult(res);
      const status = await visualEngineClient.getProvidersStatus();
      setNativeReport(status.nativeModel);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Native generation failed.');
    } finally {
      setIsTrainingNative(false);
    }
  };

  const selectedProviderMeta = providersPayload?.providers.find((p) => p.id === providerId);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Visual Imagination Studio"
    >
      <div className="w-full max-w-6xl max-h-[94dvh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#070b14] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        {/* Compact 3-Zone Header */}
        <header className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-cyan-500 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold tracking-tight whitespace-nowrap">
              HI Visual Imagination Studio
            </h2>
          </div>

          <nav className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {[
              { id: 'studio', label: 'Generate & Edit' },
              { id: 'dataset', label: 'Evaluation & 560 Dataset' },
              { id: 'native', label: 'HI Native MicroDiff' },
              { id: 'registry', label: 'Model & Data Governance' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStudioTab(t.id as any)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  studioTab === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close Visual Imagination"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-xs underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* ===================================== */}
          {/* TAB 1: GENERATE & CONVERSATIONAL EDIT */}
          {/* ===================================== */}
          {studioTab === 'studio' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT CONTROLS COLUMN */}
              <div className="lg:col-span-5 space-y-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Scene Description
                  </label>
                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Describe objects, placement (left/center/right), environment, lighting, textures, and perspective..."
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 focus:outline-none text-sm text-slate-900 dark:text-slate-100 resize-y"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_PROMPTS.map((sp, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPrompt(sp)}
                        className="text-[11px] px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:border-cyan-500/60 text-slate-600 dark:text-slate-400 truncate max-w-[230px] cursor-pointer"
                        title={sp}
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Style Modes & Secondary Lighting Treatment */}
                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Visual Mode
                    </span>
                    <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      {STYLE_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setStyleMode(m.id)}
                          className={`flex-1 min-w-[78px] px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                            styleMode === m.id
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Secondary Style / Lighting Treatment
                    </label>
                    <select
                      value={styleTreatment}
                      onChange={(e) => setStyleTreatment(e.target.value as VisualStyleTreatment)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {STYLE_TREATMENTS.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Influences lighting and color grading only—the physical subject stays intact.
                    </p>
                  </div>
                </div>

                {/* Model Adapter & Aspect Ratio */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Generation Model
                    </label>
                    <select
                      value={providerId}
                      onChange={(e) => setProviderId(e.target.value as VisualProviderId)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {(providersPayload?.providers || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {p.configured ? '' : '(Unconfigured)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Aspect
                      </label>
                      <select
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value as VisualAspectRatio)}
                        className="w-full min-h-[42px] px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums"
                      >
                        {ASPECT_RATIOS.map((ar) => (
                          <option key={ar} value={ar}>
                            {ar}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Resolution
                      </label>
                      <select
                        value={imageSize}
                        onChange={(e) => setImageSize(e.target.value as VisualImageSize)}
                        className="w-full min-h-[42px] px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums"
                      >
                        {IMAGE_SIZES.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {selectedProviderMeta && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedProviderMeta.honestNote}
                  </p>
                )}

                {/* Reference Image Conditioning */}
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Reference Conditioning (Optional)
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={refUploadInput}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadReference}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => refUploadInput.current?.click()}
                        className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Ref</span>
                      </button>
                      {(referenceDataUrl || referenceImageUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            setReferenceDataUrl('');
                            setReferenceImageUrl('');
                          }}
                          className="text-xs text-rose-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={referenceImageUrl}
                      onChange={(e) => {
                        setReferenceImageUrl(e.target.value);
                        setReferenceDataUrl('');
                      }}
                      placeholder="Or paste reference image URL..."
                      className="min-h-[38px] px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                    <select
                      value={referenceMode}
                      onChange={(e) => setReferenceMode(e.target.value as ReferenceConditionMode)}
                      className="min-h-[38px] px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <option value="subject">Preserve Subject (IP-Adapter)</option>
                      <option value="style">Match Color &amp; Style</option>
                      <option value="structure_control">Preserve Structure / Layout</option>
                    </select>
                  </div>
                  {(referenceDataUrl || referenceImageUrl) && (
                    <div className="flex items-center gap-2 pt-1">
                      <img
                        src={referenceDataUrl || referenceImageUrl}
                        alt="Reference preview"
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                      />
                      <span className="text-[11px] text-slate-500">
                        Reference attached · Mode: {referenceMode.replace('_', ' ')}
                      </span>
                    </div>
                  )}
                </div>

                {/* Primary Actions — Separate Imagine & Prompt Enhancement Stages */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleGenerate()}
                    disabled={isGenerating || !prompt.trim()}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    <span>{isGenerating ? 'Imagining...' : 'Imagine'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePreviewScenePlan}
                    disabled={isEnhancingPrompt || !prompt.trim()}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    title="Separate stage: expand prompt details without overwriting generation"
                  >
                    {isEnhancingPrompt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-500" />
                    ) : (
                      <Sliders className="w-3.5 h-3.5 text-cyan-500" />
                    )}
                    <span>Enhance Prompt</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextSeed = Math.floor(Math.random() * 90000) + 1000;
                      setSeed(nextSeed);
                      if (activeResult) handleGenerate();
                    }}
                    disabled={isGenerating}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    title="Regenerate with new seed"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {showScenePlan && scenePlanPreview && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Separate Prompt Enhancement Stage ({scenePlanPreview.plannerSource})
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPrompt(scenePlanPreview.compiledPrompt.split('\n')[0] || scenePlanPreview.normalizedSubject);
                          }}
                          className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium cursor-pointer"
                        >
                          Use Subject
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowScenePlan(false)}
                          className="text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          Hide
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1 text-slate-600 dark:text-slate-400">
                      <div>
                        <strong className="text-slate-800 dark:text-slate-200">Objects:</strong>{' '}
                        {scenePlanPreview.requestedObjects.join(', ') || 'None parsed'}
                      </div>
                      <div>
                        <strong className="text-slate-800 dark:text-slate-200">Environment:</strong>{' '}
                        {scenePlanPreview.environment}
                      </div>
                      <div>
                        <strong className="text-slate-800 dark:text-slate-200">Lighting:</strong>{' '}
                        {scenePlanPreview.lightingAndShadows}
                      </div>
                      <div>
                        <strong className="text-slate-800 dark:text-slate-200">Perspective:</strong>{' '}
                        {scenePlanPreview.cameraAndPerspective}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT VIEWPORT & CONVERSATIONAL EDITING COLUMN */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                  {/* Image Display + Interactive Mask Overlay */}
                  <div className="relative min-h-[280px] sm:min-h-[380px] flex items-center justify-center bg-slate-900/5 dark:bg-black/40 p-3">
                    {isGenerating ? (
                      <div className="flex flex-col items-center gap-3 py-12 text-center">
                        <Loader2 className="w-8 h-8 animate-spin text-cyan-500" />
                        <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Rendering scene &amp; verifying visual quality...
                        </div>
                      </div>
                    ) : activeResult ? (
                      <div className="relative inline-block max-w-full">
                        <img
                          src={activeResult.imageDataUrl}
                          alt={activeResult.prompt}
                          referrerPolicy="no-referrer"
                          className={`max-h-[420px] w-auto mx-auto rounded-xl object-contain shadow-lg ${
                            activeResult.isNativePrototype ? 'w-64 h-64 image-rendering-pixelated' : ''
                          }`}
                        />
                        {brushActive && (
                          <canvas
                            ref={maskCanvasRef}
                            width={512}
                            height={512}
                            onPointerDown={(e) => {
                              setIsMaskDrawing(true);
                              const { x, y } = getMaskPointerPos(e);
                              paintMaskAt(x, y);
                            }}
                            onPointerMove={(e) => {
                              if (!isMaskDrawing) return;
                              const { x, y } = getMaskPointerPos(e);
                              paintMaskAt(x, y);
                            }}
                            onPointerUp={() => setIsMaskDrawing(false)}
                            onPointerLeave={() => setIsMaskDrawing(false)}
                            className="absolute inset-0 w-full h-full rounded-xl cursor-crosshair bg-cyan-500/10 border-2 border-dashed border-cyan-400 touch-none"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="text-center max-w-md py-12 px-4 space-y-3">
                        <ImageIcon className="w-9 h-9 text-slate-400 mx-auto" />
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          Ready for Visual Synthesis
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Describe any scene, product, animal, environment, or diagram on the left—or upload a base image to edit, inpaint, outpaint, or upscale.
                        </p>
                        <input
                          ref={baseEditUploadInput}
                          type="file"
                          accept="image/*"
                          onChange={handleUploadBaseForEdit}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => baseEditUploadInput.current?.click()}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-cyan-500" />
                          <span>Upload Base Image to Edit</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Metadata & Actions Footer */}
                  {activeResult && (
                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {activeResult.providerName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activeResult.styleMode}</span>
                        {activeResult.styleTreatment && activeResult.styleTreatment !== 'natural' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{STYLE_TREATMENTS.find((s) => s.id === activeResult.styleTreatment)?.label || activeResult.styleTreatment}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{activeResult.aspectRatio}</span>
                        <span aria-hidden="true">·</span>
                        <span>{activeResult.latencyMs}ms</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {!activeResult.isNativePrototype && (
                          <button
                            type="button"
                            onClick={handleManualEvaluate}
                            disabled={isEvaluating}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            {isEvaluating ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-3 h-3 text-emerald-500" />
                            )}
                            <span>Audit Image</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleDownloadActive}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Export PNG</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Multimodal / Optical Audit Report */}
                {(activeResult?.evaluation || activeResult?.opticalMetrics) && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2 text-xs">
                    {activeResult?.evaluation && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            Visual Quality Audit ({activeResult.evaluation.evaluatorModel}) ·{' '}
                            {activeResult.evaluation.passed ? 'Passed' : activeResult.evaluation.failureCategory}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{activeResult.evaluation.critiqueSummary}</p>
                        {activeResult.evaluation.missingObjects.length > 0 && (
                          <div className="text-amber-600 dark:text-amber-400">
                            Missing detected objects: {activeResult.evaluation.missingObjects.join(', ')}
                          </div>
                        )}
                      </>
                    )}
                    {(activeResult.evaluation?.opticalMetrics || activeResult.opticalMetrics) && (
                      <div className="pt-1 font-mono text-[11px] text-cyan-600 dark:text-cyan-400 tabular-nums">
                        {(() => {
                          const om = activeResult.evaluation?.opticalMetrics || activeResult.opticalMetrics!;
                          return `Optical Telemetry: ${om.width}x${om.height} · Score ${om.opticalQualityScore}/100 · Sharpness ${om.tenengradSharpness} · Entropy ${om.shannonEntropyBits}b · RMS Contrast ${om.rmsContrast}`;
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* Conversational Editing, Mask Inpainting & Outpainting Bar */}
                {activeResult && !activeResult.isNativePrototype && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        {[
                          { id: 'edit', label: 'Edit Scene' },
                          { id: 'inpaint', label: 'Inpaint Mask' },
                          { id: 'outpaint', label: 'Outpaint Expand' },
                          { id: 'upscale', label: 'Upscale 2K' }
                        ].map((op) => (
                          <button
                            key={op.id}
                            type="button"
                            onClick={() => {
                              setEditOperation(op.id as VisualEditOperation);
                              setBrushActive(op.id === 'inpaint');
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                              editOperation === op.id
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {op.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        {editOperation === 'inpaint' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setBrushActive((v) => !v)}
                              className={`px-2.5 py-1 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer ${
                                brushActive
                                  ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 bg-cyan-500/10'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              <Brush className="w-3 h-3" />
                              <span>{brushActive ? 'Drawing Mask' : 'Enable Brush'}</span>
                            </button>
                            {hasMaskStrokes && (
                              <button
                                type="button"
                                onClick={clearMaskCanvas}
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eraser className="w-3 h-3" />
                                <span>Clear</span>
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyEdit('upscale', 'Upscale crisp details, materials, and micro-textures cleanly.')
                          }
                          disabled={isGenerating}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ZoomIn className="w-3 h-3 text-cyan-500" />
                          <span>Enhance</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAspectRatio('16:9');
                            handleApplyEdit('outpaint', 'Expand the scene seamlessly horizontally into widescreen 16:9 preserving lighting and perspective.');
                          }}
                          disabled={isGenerating}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Expand className="w-3 h-3 text-cyan-500" />
                          <span>16:9 Outpaint</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editInstruction}
                        onChange={(e) => setEditInstruction(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyEdit();
                          }
                        }}
                        placeholder={
                          editOperation === 'inpaint'
                            ? 'Paint mask over area above, then describe replacement (e.g., "replace mug with brass compass")...'
                            : editOperation === 'outpaint'
                            ? 'Describe how the expanded borders should look...'
                            : 'Conversational follow-up edit (e.g., "add soft rain puddles on street", "change jacket to navy")...'
                        }
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs focus:border-cyan-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyEdit()}
                        disabled={isGenerating || !editInstruction.trim()}
                        className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Apply Edit</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Generation History Strip */}
                {history.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Session History ({history.length})</span>
                      <button
                        type="button"
                        onClick={() => {
                          setHistory([]);
                          setActiveResult(null);
                          setSessionId(`vis_studio_${Date.now().toString(36)}`);
                        }}
                        className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>New Session</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {history.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveResult(item);
                            setPrompt(item.prompt);
                          }}
                          className={`shrink-0 w-16 h-16 rounded-lg overflow-hidden border transition-transform cursor-pointer ${
                            activeResult?.id === item.id
                              ? 'border-cyan-500 ring-2 ring-cyan-500/30'
                              : 'border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100'
                          }`}
                          title={item.prompt}
                        >
                          <img
                            src={item.imageDataUrl}
                            alt={item.prompt}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================================== */}
          {/* TAB 2: 560-PROMPT DATASET & REGRESSION */}
          {/* ===================================== */}
          {studioTab === 'dataset' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">
                    Structured Visual Evaluation Dataset ({datasetSummary?.totalPrompts || 560} Prompts · 8 Domains)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tests object retention, spatial layout, lighting, perspective, scratch detection, and automatic prompt optimization.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRun560Audit}
                    disabled={isRunningAudit}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isRunningAudit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5 text-cyan-500" />}
                    <span>Run 560-Prompt Conditioning Audit</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={liveSampleCount}
                      onChange={(e) => setLiveSampleCount(Number(e.target.value))}
                      className="min-h-[38px] px-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums"
                    >
                      <option value={4}>4 Live Images</option>
                      <option value={8}>8 Live Images</option>
                      <option value={16}>16 Live Images</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleRunLiveBatch}
                      disabled={isRunningAudit}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isRunningAudit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      <span>Execute Live Vision Eval</span>
                    </button>
                  </div>
                </div>
              </div>

              {conditioningAudit && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      560-Prompt HI Vision Core Audit · {conditioningAudit.passed}/{conditioningAudit.totalExecuted} Passed ({conditioningAudit.passRatePercent}%) · {conditioningAudit.elapsedMs}ms
                    </span>
                    <span className="text-slate-500">{conditioningAudit.honestNote}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                    {(conditioningAudit.categoryBreakdown || []).map((c: any) => (
                      <div key={c.category} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="text-[11px] font-sans font-semibold truncate">{c.category}</div>
                        <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {c.passed}/{c.total} · {c.avgObjectRetentionPercent}% recall
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {liveEvalReport && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      Live Image Regression ({liveEvalReport.provider}) · Passed {liveEvalReport.passed}/{liveEvalReport.totalExecuted} ({liveEvalReport.passRatePercent}%) · Avg Score {liveEvalReport.averageVisionScore}/100 · Auto-Regenerated {liveEvalReport.regeneratedCount}
                    </span>
                    <span className="text-slate-500 font-mono tabular-nums">{liveEvalReport.elapsedMs}ms</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(liveEvalReport.records || []).map((rec: any) => (
                      <div key={rec.sampleId} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex gap-3 items-start">
                        {rec.previewDataUrl && (
                          <img
                            src={rec.previewDataUrl}
                            alt={rec.sampleId}
                            className="w-20 h-20 rounded-md object-cover shrink-0 border border-slate-300 dark:border-slate-700"
                          />
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="font-semibold font-mono tabular-nums">
                            {rec.sampleId} · {rec.finalScore}/100 · {rec.passed ? 'PASS' : rec.failureCategory}
                            {rec.regenerated ? ` (improved from ${rec.initialScore})` : ''}
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 line-clamp-2">{rec.critiqueSummary}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Category Filter */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDatasetCategory('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    datasetCategory === 'all'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  All ({datasetSummary?.totalPrompts || 560})
                </button>
                {(datasetSummary?.categoryCounts || []).map((cat) => (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() => setDatasetCategory(cat.category)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      datasetCategory === cat.category
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {cat.label} ({cat.count})
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {datasetSamples.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-mono text-[11px] text-slate-500">
                        {s.id} · {s.categoryLabel} · {s.recommendedMode}
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 line-clamp-2">{s.prompt}</p>
                      <div className="text-[11px] text-slate-500">
                        Objects: {s.expectedObjects.join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPrompt(s.prompt);
                        setStyleMode(s.recommendedMode);
                        setStudioTab('studio');
                        handleGenerate(s.prompt);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-xs font-medium shrink-0 cursor-pointer"
                    >
                      Test
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===================================== */}
          {/* TAB 3: HI NATIVE MICRODIFF LAB        */}
          {/* ===================================== */}
          {studioTab === 'native' && nativeReport && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FlaskConical className="w-5 h-5 text-cyan-500" />
                    <h3 className="text-sm font-bold">{nativeReport.modelName}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleTrainNative}
                    disabled={isTrainingNative}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isTrainingNative ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>Train 12 Epochs on CPU</span>
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{nativeReport.hardwareNote}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 font-mono text-xs tabular-nums">
                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                    <div className="text-[11px] text-slate-500 font-sans">Parameters</div>
                    <div className="font-bold">{nativeReport.totalParameters.toLocaleString()} ({nativeReport.approxMemoryMB} MB)</div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                    <div className="text-[11px] text-slate-500 font-sans">Epochs Trained</div>
                    <div className="font-bold">{nativeReport.epochsCompleted} · Dataset {nativeReport.datasetSize}</div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                    <div className="text-[11px] text-slate-500 font-sans">Train / Val MSE</div>
                    <div className="font-bold">
                      {nativeReport.finalLoss ?? 'Untrained'} / {nativeReport.validationMse ?? '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                    <div className="text-[11px] text-slate-500 font-sans">Val Color Accuracy</div>
                    <div className="font-bold">
                      {nativeReport.validationColorAccuracy !== null
                        ? `${(nativeReport.validationColorAccuracy * 100).toFixed(1)}%`
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Zero-API Native Weight Inference
                  </h4>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={nativePrompt}
                      onChange={(e) => setNativePrompt(e.target.value)}
                      placeholder="e.g. gold boat in center warm sunset blue ocean"
                      className="flex-1 min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleTestNativeGenerate}
                      disabled={isTrainingNative}
                      className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      Synthesize
                    </button>
                  </div>
                  {nativePreviewResult && (
                    <div className="flex items-center gap-4 pt-1">
                      <img
                        src={nativePreviewResult.imageDataUrl}
                        alt={nativePreviewResult.prompt}
                        className="w-32 h-32 rounded-lg border border-slate-300 dark:border-slate-700"
                      />
                      <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {nativePreviewResult.providerName}
                        </div>
                        <p>{nativePreviewResult.assistantNote}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Measured Epoch Loss History
                  </h4>
                  {nativeReport.lossHistory.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Click &quot;Train 12 Epochs on CPU&quot; to run gradient-descent training and save a checkpoint.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto text-xs font-mono tabular-nums">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                            <th className="py-1">Epoch</th>
                            <th className="py-1">Train MSE</th>
                            <th className="py-1">Val MSE</th>
                            <th className="py-1">Color Acc</th>
                          </tr>
                        </thead>
                        <tbody>
                          {nativeReport.lossHistory.slice(-10).map((row) => (
                            <tr key={row.epoch} className="border-b border-slate-100 dark:border-slate-900">
                              <td className="py-1">{row.epoch}</td>
                              <td className="py-1">{row.trainMse.toFixed(5)}</td>
                              <td className="py-1">{row.valMse.toFixed(5)}</td>
                              <td className="py-1">{(row.colorAccuracy * 100).toFixed(1)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================================== */}
          {/* TAB 4: MODEL & DATASET GOVERNANCE     */}
          {/* ===================================== */}
          {studioTab === 'registry' && (
            <div className="space-y-5 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Visual Intelligence Governance, Model Registry &amp; Multi-Format Audit
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400">
                    Strict Zero-Gemini visual pipeline verification. Procedural 3D raytracing is strictly labeled as deterministic geometry, and open-weights/diffusion engines are separated from native CPU research weights.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunDiversity10}
                  disabled={isRunningDiversity}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isRunningDiversity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  <span>Run 10-Prompt Diversity &amp; Format Audit</span>
                </button>
              </div>

              {/* 10-Prompt Benchmark Report Card */}
              {diversityReport && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      10-Prompt Diversity &amp; Lossless Editing Benchmark · Passed {diversityReport.passedPrompts}/{diversityReport.totalPrompts} · Spheres Fallback: {diversityReport.sphereFallbackCount} · Min Pairwise Dist: {diversityReport.perceptualDiversity?.minPairwiseDistance}
                    </span>
                    <span className="font-mono text-slate-500">{diversityReport.elapsedMs}ms</span>
                  </div>

                  {diversityReport.universalEditingAudit && (
                    <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-900 font-mono text-[11px] space-y-1">
                      <div className="font-sans font-semibold text-slate-700 dark:text-slate-300">
                        Multi-Format Image Codec &amp; Masked Inpainting Verification:
                      </div>
                      <div>
                        PNG Inpaint: SSIM={diversityReport.universalEditingAudit.pngMaskedEdit?.ssim} · PSNR={diversityReport.universalEditingAudit.pngMaskedEdit?.psnrDb}dB · Unmasked Preserved={(diversityReport.universalEditingAudit.pngMaskedEdit?.unmaskedPreservationRatio * 100).toFixed(1)}%
                      </div>
                      <div>
                        JPEG Graded: SSIM={diversityReport.universalEditingAudit.jpegEdit?.ssim} · WebP 2x Resampled: {diversityReport.universalEditingAudit.webpUpscale2x?.dimensionsBefore} -&gt; {diversityReport.universalEditingAudit.webpUpscale2x?.dimensionsAfter}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(diversityReport.results || []).map((r: any) => (
                      <div key={r.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                        <div className="space-y-0.5">
                          <div className="font-mono text-[11px] text-slate-500">{r.id} · {r.category}</div>
                          <div className="font-medium text-slate-800 dark:text-slate-200 line-clamp-1">{r.prompt}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{r.engineUsed} · {r.width}x{r.height} · Score {r.opticalScore}/100</div>
                        </div>
                        <div className="pt-1 flex items-center justify-between font-mono text-[11px]">
                          <span className={r.passed ? 'text-emerald-500 font-semibold' : 'text-rose-500 font-semibold'}>
                            {r.passed ? 'PASS' : 'FAIL'} {r.sphereFallbackDetected ? '(SPHERES COLLAPSE)' : ''}
                          </span>
                          <span className="text-slate-500">{r.latencyMs}ms</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Model Cards Grid */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Visual Model Registry ({modelRegistry?.models?.length || 0} Models)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(modelRegistry?.models || []).map((m: any) => (
                    <div key={m.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{m.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{m.id}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 shrink-0">
                          {m.lifecycleStatus}
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <div><strong className="text-slate-700 dark:text-slate-300">Type:</strong> {m.architectureType}</div>
                        <div><strong className="text-slate-700 dark:text-slate-300">Params:</strong> {typeof m.parameterCount === 'number' ? m.parameterCount.toLocaleString() : m.parameterCount}</div>
                        <div><strong className="text-slate-700 dark:text-slate-300">Formats:</strong> {m.supportedFormats?.join(', ')}</div>
                      </div>
                      {m.limitations?.length > 0 && (
                        <p className="text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-1.5 line-clamp-2">
                          {m.limitations[0]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Dataset Governance Cards */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Dataset Governance Audit ({governanceAudit?.datasets?.length || 0} Corpora)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(governanceAudit?.datasets || []).map((ds: any) => (
                    <div key={ds.name} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{ds.name}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${ds.passedGovernance ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-500'}`}>
                          {ds.passedGovernance ? 'AUDIT PASSED' : 'FLAGGED'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                        <div>Records: {ds.totalRecords}</div>
                        <div>Duplicates: {ds.duplicatePrompts}</div>
                        <div>Malformed: {ds.malformedCount}</div>
                        <div>Split Overlap: {ds.splitOverlapCount}</div>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        License: {ds.license} · {ds.provenance}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

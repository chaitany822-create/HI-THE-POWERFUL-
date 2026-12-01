/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 HYDROGEN — Full-Screen Generative AI Chat Experience
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowDown,
  Check,
  Copy,
  MessageSquarePlus,
  PanelLeft,
  RotateCcw,
  Search,
  Send,
  Square,
  Trash2,
  X,
  AlertCircle,
  Mic,
  MicOff,
  Cpu,
  Image as ImageIcon,
  Download,
  Loader2
} from 'lucide-react';
import { AIEcosystemService } from '../services/aiEcosystemService';
import { visualEngineClient } from '../services/visualEngineClient';
import { MarkdownRenderer } from './MarkdownRenderer';
import { HydrogenBackdrop, HydrogenCoreLogo } from './HydrogenVisuals';
import { HINeuralLabModal } from './HINeuralLabModal';
import {
  ExtractedProjectMeta,
  HIProjectAndZipCard,
  ZipArchiveAttachmentMeta
} from './HIProjectAndZipCard';

export type ResponseDepth = 'sorted' | 'mid' | 'high';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  generatedImage?: {
    dataUrl: string;
    providerName: string;
    prompt: string;
    sessionId: string;
    styleMode: string;
    criticScore?: number;
    isContextualBadge?: boolean;
  };
  extractedProject?: ExtractedProjectMeta;
  zipArchiveAttachment?: ZipArchiveAttachmentMeta;
}

export interface ChatConversation {
  id: string;
  title: string;
  updatedAt: number;
  responseDepth: ResponseDepth;
  messages: ChatMessage[];
}

interface TalkViewProps {
  aiService: AIEcosystemService;
  initialConversationId?: string | null;
  onNavigateHome: () => void;
  onNavigateSearch: () => void;
}

const STORAGE_KEY = 'hi_talk_conversations_v1';

const STARTER_PROMPTS = [
  'Why is the sky blue?',
  'Explain photosynthesis simply',
  'Write Python code for binary search',
  'Solve 2x + 5 = 17 step by step'
];

function createConversation(responseDepth: ResponseDepth = 'sorted'): ChatConversation {
  return {
    id: `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New chat',
    updatedAt: Date.now(),
    responseDepth,
    messages: []
  };
}

function deriveTitle(prompt: string): string {
  const clean = prompt.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  return clean.length > 42 ? clean.slice(0, 42).trimEnd() + '…' : clean;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const TalkView: React.FC<TalkViewProps> = ({
  aiService,
  initialConversationId,
  onNavigateHome,
  onNavigateSearch
}) => {
  const [conversations, setConversations] = useState<ChatConversation[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read failure
    }
    return [createConversation('sorted')];
  });

  const [activeConvId, setActiveConvId] = useState<string>(
    () => initialConversationId || conversations[0]?.id || ''
  );

  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
    }
  }, [initialConversationId]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{ message: string; retryPrompt?: string } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micHint, setMicHint] = useState<string | null>(null);
  const [showNeuralLab, setShowNeuralLab] = useState(false);
  const [nativeStatus, setNativeStatus] = useState<{
    modelReady: boolean;
    modelName?: string | null;
    checkpointId?: string | null;
    parameterCount?: number;
  } | null>(null);

  const refreshNativeStatus = useCallback(async () => {
    try {
      const st = await aiService.getAskAIStatus();
      setNativeStatus({
        modelReady: Boolean(st.modelReady),
        modelName: st.modelName || null,
        checkpointId: st.checkpointId || null,
        parameterCount: st.parameterCount || 0
      });
    } catch {
      // Leave null if server unavailable
    }
  }, [aiService]);

  useEffect(() => {
    refreshNativeStatus();
  }, [refreshNativeStatus]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<any>(null);
  const shouldAutoScrollRef = useRef(true);
  const submitLockRef = useRef(false);

  const activeConversation =
    conversations.find((c) => c.id === activeConvId) || conversations[0];

  // Persist conversations cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations.slice(0, 40)));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [conversations]);

  // Sync sidebar drawer with desktop (>=1024px) vs mobile (<1024px) breakpoint
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    setIsSidebarOpen(mq.matches);
    const onChange = (e: MediaQueryListEvent) => {
      setIsSidebarOpen(e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 44), 160);
    el.style.height = `${nextHeight}px`;
  }, [input]);

  // Pause decorative CSS animations when tab/page is inactive (Android battery optimization)
  useEffect(() => {
    const onVisibilityChange = () => {
      setIsPageHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Cleanup active stream & speech recognition if unmounted
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    shouldAutoScrollRef.current = true;
    setShowJumpToLatest(false);
  }, []);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    shouldAutoScrollRef.current = nearBottom;
    setShowJumpToLatest(!nearBottom);
  };

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      const el = scrollContainerRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [activeConversation?.messages, isThinking]);

  const updateConversation = useCallback(
    (convId: string, updater: (conv: ChatConversation) => ChatConversation) => {
      setConversations((prev) => prev.map((c) => (c.id === convId ? updater(c) : c)));
    },
    []
  );

  const handleNewChat = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    const currentDepth = activeConversation?.responseDepth || 'sorted';
    const fresh = createConversation(currentDepth);
    setConversations((prev) => [fresh, ...prev]);
    setActiveConvId(fresh.id);
    setErrorState(null);
    setInput('');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleSelectConversation = (convId: string) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    setActiveConvId(convId);
    setErrorState(null);
    shouldAutoScrollRef.current = true;
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  const handleDeleteConversation = (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (convId === activeConvId && isStreaming) {
      abortControllerRef.current?.abort();
    }
    aiService.resetGRESession(convId);

    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== convId);
      if (remaining.length === 0) {
        const fresh = createConversation(activeConversation?.responseDepth || 'sorted');
        setActiveConvId(fresh.id);
        return [fresh];
      }
      if (convId === activeConvId) {
        setActiveConvId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleDepthChange = (depth: ResponseDepth) => {
    if (!activeConversation) return;
    updateConversation(activeConversation.id, (conv) => ({
      ...conv,
      responseDepth: depth
    }));
  };

  const runGeneration = async (
    targetConvId: string,
    promptText: string,
    historyBeforeTurn: ChatMessage[],
    depth: ResponseDepth,
    assistantMsgId: string
  ) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    submitLockRef.current = true;
    setIsStreaming(true);
    setIsThinking(true);
    setStreamingMessageId(assistantMsgId);
    setErrorState(null);
    shouldAutoScrollRef.current = true;

    let receivedAnyChunk = false;

    try {
      const streamPayload = {
        prompt: promptText,
        conversationId: targetConvId,
        history: historyBeforeTurn.map((m) => ({
          role: m.role,
          content: m.content
        })),
        responseLevel: depth,
        signal: controller.signal,
        onDelta: (chunk: string) => {
          if (!receivedAnyChunk) {
            receivedAnyChunk = true;
            setIsThinking(false);
          }
          updateConversation(targetConvId, (conv) => ({
            ...conv,
            updatedAt: Date.now(),
            messages: conv.messages.map((m) =>
              m.id === assistantMsgId ? { ...m, content: m.content + chunk } : m
            )
          }));
        }
      };

      const result = await aiService.streamAskAIResponse(streamPayload);

      const visualAsset = result?.structuredData?.visualAsset;
      const extractedProject = result?.structuredData?.extractedProject as ExtractedProjectMeta | undefined;
      const zipArchiveAttachment = result?.structuredData?.zipArchiveAttachment as ZipArchiveAttachmentMeta | undefined;
      // Ensure final normalized text, optional HI Image Factory visual, repo extraction, and .zip archive metadata are stored cleanly
      updateConversation(targetConvId, (conv) => ({
        ...conv,
        updatedAt: Date.now(),
        messages: conv.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: result.generatedText || m.content,
                extractedProject: extractedProject || m.extractedProject,
                zipArchiveAttachment: zipArchiveAttachment || m.zipArchiveAttachment,
                generatedImage: visualAsset?.imageDataUrl
                  ? {
                      dataUrl: visualAsset.imageDataUrl,
                      providerName: visualAsset.engineLabel || 'HI Image Factory',
                      prompt: promptText,
                      sessionId: targetConvId,
                      styleMode: visualAsset.isContextualGreetingBadge ? 'badge' : 'scientific',
                      criticScore: visualAsset.opticalQualityScore,
                      isContextualBadge: Boolean(visualAsset.isContextualGreetingBadge)
                    }
                  : m.generatedImage
              }
            : m
        )
      }));
    } catch (err: any) {
      if (controller.signal.aborted) {
        // Keep partial output if any was streamed; remove empty placeholder
        updateConversation(targetConvId, (conv) => ({
          ...conv,
          messages: conv.messages.filter(
            (m) => m.id !== assistantMsgId || m.content.trim().length > 0
          )
        }));
      } else {
        // Remove empty assistant placeholder and surface clear inline error with Retry
        updateConversation(targetConvId, (conv) => ({
          ...conv,
          messages: conv.messages.filter(
            (m) => m.id !== assistantMsgId || m.content.trim().length > 0
          )
        }));
        setErrorState({
          message: err?.message || 'Unable to generate a response right now.',
          retryPrompt: promptText
        });
      }
    } finally {
      setIsStreaming(false);
      setIsThinking(false);
      setStreamingMessageId(null);
      abortControllerRef.current = null;
      submitLockRef.current = false;
    }
  };

  const handleGenerateVisualTurn = async (rawVisualPrompt: string) => {
    const cleanPrompt = rawVisualPrompt.replace(/^\/(imagine|image|draw)\s+/i, '').trim();
    if (!cleanPrompt || submitLockRef.current || isStreaming || !activeConversation) return;

    const targetConvId = activeConversation.id;
    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `msg_u_${now.toString(36)}`,
      role: 'user',
      content: `/imagine ${cleanPrompt}`,
      timestamp: now
    };
    const assistantMsgId = `msg_a_${(now + 1).toString(36)}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: now + 1
    };

    setInput('');
    submitLockRef.current = true;
    setIsStreaming(true);
    setIsThinking(true);
    setStreamingMessageId(assistantMsgId);
    setErrorState(null);
    shouldAutoScrollRef.current = true;

    updateConversation(targetConvId, (conv) => ({
      ...conv,
      title: conv.messages.length === 0 ? deriveTitle(`Visual: ${cleanPrompt}`) : conv.title,
      updatedAt: now,
      messages: [...conv.messages, userMsg, assistantPlaceholder]
    }));

    try {
      const priorVisualMsg = [...activeConversation.messages]
        .reverse()
        .find((m) => Boolean(m.generatedImage && !m.generatedImage.isContextualBadge));
      const isIterativeEdit =
        Boolean(priorVisualMsg?.generatedImage?.dataUrl?.startsWith('data:image/png')) &&
        /\b(edit|inpaint|outpaint|upscale|super[- ]?res|sharpen|color grade|make it|adjust|darker|brighter|golden hour|emerald|monochrome)\b/i.test(
          cleanPrompt
        );
      const res = isIterativeEdit
        ? await visualEngineClient.edit({
            sessionId: targetConvId,
            instruction: cleanPrompt,
            operation: 'edit',
            provider: 'hi_pixel_transform_ops',
            moduleOrigin: 'ask_ai'
          })
        : await visualEngineClient.generate({
            prompt: cleanPrompt,
            sessionId: targetConvId,
            styleMode: 'photorealistic',
            provider: 'hi_image_factory_auto',
            moduleOrigin: 'ask_ai',
            autoEvaluate: false,
            autoOptimizeOnFailure: false
          });

      const summary = [
        `**Visual Generated** via \`${res.providerName}\` (${res.latencyMs}ms)`,
        res.scenePlan?.requestedObjects?.length
          ? `Subjects: ${res.scenePlan.requestedObjects.join(', ')}`
          : '',
        'Send another `/imagine <edit instruction>` in this chat to iteratively edit while preserving scene context.'
      ]
        .filter(Boolean)
        .join('\n\n');

      updateConversation(targetConvId, (conv) => ({
        ...conv,
        updatedAt: Date.now(),
        messages: conv.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: summary,
                generatedImage: {
                  dataUrl: res.imageDataUrl,
                  providerName: res.providerName,
                  prompt: res.compiledPrompt || cleanPrompt,
                  sessionId: res.sessionId,
                  styleMode: res.styleMode,
                  criticScore: res.evaluation?.overallScore
                }
              }
            : m
        )
      }));
    } catch (err: any) {
      updateConversation(targetConvId, (conv) => ({
        ...conv,
        messages: conv.messages.filter((m) => m.id !== assistantMsgId)
      }));
      setErrorState({
        message: err?.message || 'Unable to generate image right now.',
        retryPrompt: `/imagine ${cleanPrompt}`
      });
    } finally {
      setIsStreaming(false);
      setIsThinking(false);
      setStreamingMessageId(null);
      submitLockRef.current = false;
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt !== undefined ? overridePrompt : input).trim();
    if (!promptText || submitLockRef.current || isStreaming || !activeConversation) return;

    if (/^\/(imagine|image|draw)\s+/i.test(promptText)) {
      await handleGenerateVisualTurn(promptText);
      return;
    }

    const targetConvId = activeConversation.id;
    const priorMessages = activeConversation.messages;
    const now = Date.now();

    const userMsg: ChatMessage = {
      id: `msg_u_${now.toString(36)}`,
      role: 'user',
      content: promptText,
      timestamp: now
    };

    const assistantMsgId = `msg_a_${(now + 1).toString(36)}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: now + 1
    };

    if (overridePrompt === undefined) {
      setInput('');
    }

    updateConversation(targetConvId, (conv) => ({
      ...conv,
      title: conv.messages.length === 0 ? deriveTitle(promptText) : conv.title,
      updatedAt: now,
      messages: [...conv.messages, userMsg, assistantPlaceholder]
    }));

    await runGeneration(
      targetConvId,
      promptText,
      priorMessages,
      activeConversation.responseDepth,
      assistantMsgId
    );
  };

  const handleRegenerate = async (assistantIndex: number) => {
    if (!activeConversation || isStreaming || submitLockRef.current) return;

    // Locate the preceding user message
    let userMsgIndex = assistantIndex - 1;
    while (userMsgIndex >= 0 && activeConversation.messages[userMsgIndex].role !== 'user') {
      userMsgIndex--;
    }
    if (userMsgIndex < 0) return;

    const promptText = activeConversation.messages[userMsgIndex].content;
    const historyBeforeTurn = activeConversation.messages.slice(0, userMsgIndex);
    const assistantMsgId = `msg_a_${Date.now().toString(36)}`;

    const updatedMessages: ChatMessage[] = [
      ...activeConversation.messages.slice(0, userMsgIndex + 1),
      {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: Date.now()
      }
    ];

    updateConversation(activeConversation.id, (conv) => ({
      ...conv,
      updatedAt: Date.now(),
      messages: updatedMessages
    }));

    await runGeneration(
      activeConversation.id,
      promptText,
      historyBeforeTurn,
      activeConversation.responseDepth,
      assistantMsgId
    );
  };

  const handleRetryError = async () => {
    if (!activeConversation || !errorState?.retryPrompt || isStreaming || submitLockRef.current) return;

    const promptText = errorState.retryPrompt;
    const msgs = activeConversation.messages;
    const lastIsSameUser =
      msgs.length > 0 && msgs[msgs.length - 1].role === 'user' && msgs[msgs.length - 1].content === promptText;

    const historyBeforeTurn = lastIsSameUser ? msgs.slice(0, -1) : msgs;
    const assistantMsgId = `msg_a_${Date.now().toString(36)}`;
    const baseMessages: ChatMessage[] = lastIsSameUser
      ? msgs
      : [
          ...msgs,
          {
            id: `msg_u_${Date.now().toString(36)}`,
            role: 'user',
            content: promptText,
            timestamp: Date.now()
          }
        ];

    updateConversation(activeConversation.id, (conv) => ({
      ...conv,
      updatedAt: Date.now(),
      messages: [
        ...baseMessages,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          timestamp: Date.now() + 1
        }
      ]
    }));

    await runGeneration(
      activeConversation.id,
      promptText,
      historyBeforeTurn,
      activeConversation.responseDepth,
      assistantMsgId
    );
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    let success = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(msg.content);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success) {
      try {
        const ta = document.createElement('textarea');
        ta.value = msg.content;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        success = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId((prev) => (prev === msg.id ? null : prev)), 1800);
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const handleToggleMic = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setMicHint('Voice input is not supported in this browser.');
      setTimeout(() => setMicHint(null), 2600);
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;

      const baseText = input.trim();
      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript || '';
        }
        const combined = baseText ? `${baseText} ${transcript.trim()}` : transcript.trim();
        setInput(combined);
      };
      recognition.onerror = () => {
        setIsListening(false);
        setMicHint('Microphone access was unavailable.');
        setTimeout(() => setMicHint(null), 2600);
      };
      recognition.onend = () => {
        setIsListening(false);
        textareaRef.current?.focus();
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setMicHint('Unable to start voice input.');
      setTimeout(() => setMicHint(null), 2600);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const depthOptions: Array<{ id: ResponseDepth; label: string }> = [
    { id: 'sorted', label: 'Sorted' },
    { id: 'mid', label: 'Mid' },
    { id: 'high', label: 'High' }
  ];

  const messages = activeConversation?.messages || [];

  return (
    <div
      data-hydrogen-paused={isPageHidden ? 'true' : 'false'}
      className="h-[100dvh] w-full flex overflow-hidden bg-[#07090e] text-slate-100 relative hydrogen-page-fade"
    >
      {/* Background Ambient Glows, Energy Waves & Floating Particles */}
      <HydrogenBackdrop isGenerating={isStreaming} />

      {/* Mobile Sidebar Backdrop */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden transition-opacity duration-200"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Conversation History Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-72 bg-[#0a0d15]/95 backdrop-blur-xl border-r border-slate-800/80 flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
          isSidebarOpen
            ? 'translate-x-0'
            : '-translate-x-full lg:hidden'
        }`}
        aria-label="Conversation history"
      >
        <div className="h-14 px-3.5 border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onNavigateHome}
            className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-800/70 transition-colors cursor-pointer min-h-[40px]"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-cyan-500 to-purple-500 flex items-center justify-center font-bold text-slate-950 text-xs">
              HI
            </div>
            <span className="font-semibold text-sm text-white tracking-tight">HI 3.0</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
            aria-label="Close history"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 shrink-0 space-y-2">
            <button
              type="button"
              onClick={() => {
                onNavigateHome();
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setIsSidebarOpen(false);
                }
              }}
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-slate-200 hover:text-cyan-300 text-xs font-semibold flex items-center gap-2.5 transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <span aria-hidden="true" className="text-sm leading-none font-bold text-cyan-400">
                ⌂
              </span>
              <span>Home</span>
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-slate-100 text-sm font-medium flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-cyan-400" />
              <span>New Chat</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-1">
            <div className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Conversations
            </div>
            {conversations.map((conv) => {
              const isActive = conv.id === activeConversation?.id;
              return (
                <div
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleSelectConversation(conv.id);
                  }}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm cursor-pointer transition-all duration-150 active:scale-[0.99] min-h-[44px] ${
                    isActive
                      ? 'bg-slate-800/85 text-white border border-cyan-500/30 shadow-[0_0_16px_-8px_rgba(34,211,238,0.45)]'
                      : 'text-slate-400 hover:bg-slate-900/90 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <span className="truncate flex-1">{conv.title}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteConversation(e, conv.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 opacity-70 lg:opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    aria-label={`Delete ${conv.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-slate-800/80 shrink-0 space-y-1.5">
            <button
              type="button"
              onClick={onNavigateSearch}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-900 flex items-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <Search className="w-4 h-4 text-purple-400" />
              <span>Search Curiosity</span>
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-900 flex items-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </button>
          </div>
        </aside>

        {/* Main Full-Screen Chat Area */}
        <div className="flex-1 flex flex-col min-w-0 h-full relative z-10">
          {/* Minimal Clean Top Header */}
          <header className="h-14 px-3 sm:px-5 border-b border-slate-800/70 bg-[#07090e]/85 backdrop-blur-md flex items-center justify-between gap-2 shrink-0 z-20">
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsSidebarOpen((prev) => !prev)}
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 transition-all duration-150 active:scale-95 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Toggle conversation history"
                title="History"
              >
                <PanelLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={onNavigateHome}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/70 transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>

              <div className="flex items-center gap-2.5 min-w-0 pl-1">
                <HydrogenCoreLogo size="sm" isActive={isStreaming} />
                <span className="font-semibold text-sm text-white truncate">
                  {activeConversation?.title === 'New chat' ? 'HI Talk' : activeConversation?.title}
                </span>
              </div>
            </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Response Depth Selector */}
            <div
              className="inline-flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800"
              role="group"
              aria-label="Response depth"
            >
              {depthOptions.map((opt) => {
                const selected = (activeConversation?.responseDepth || 'sorted') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleDepthChange(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer min-h-[34px] ${
                      selected
                        ? 'bg-slate-800 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowNeuralLab(true)}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-300 text-xs font-medium flex items-center gap-1.5 transition-all duration-150 active:scale-95 min-w-[44px] min-h-[40px] justify-center cursor-pointer"
              aria-label="HI Neural Lab"
              title="Inspect HI's from-scratch Transformer model"
            >
              <Cpu className="w-4 h-4 text-cyan-400" />
              <span className="hidden md:inline">Neural Lab</span>
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-all duration-150 active:scale-95 min-w-[44px] min-h-[40px] justify-center cursor-pointer"
              aria-label="New chat"
              title="New chat"
            >
              <MessageSquarePlus className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>
        </header>

        {/* Scrollable Message Viewport */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 py-6"
        >
          <div key={activeConversation?.id} className="max-w-3xl w-full mx-auto space-y-6">
            {messages.length === 0 ? (
              <div className="min-h-[58vh] flex flex-col items-center justify-center text-center px-2 py-6">
                <div className="mb-6">
                  <HydrogenCoreLogo size="lg" isActive={isStreaming} />
                </div>

                <h1
                  className="text-2xl sm:text-3xl font-bold text-white tracking-tight hydrogen-stagger"
                  style={{ animationDelay: '80ms' }}
                >
                  What would you like to explore?
                </h1>

                <p
                  className="mt-2.5 text-sm sm:text-base text-slate-400 max-w-md hydrogen-stagger"
                  style={{ animationDelay: '150ms' }}
                >
                  Ask anything — everyday questions, science, math, code, or follow-up ideas.
                </p>

                <div className="mt-3 text-xs text-slate-400 font-mono flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                  <span>HI Independent Model</span>
                  <span aria-hidden="true">·</span>
                  <span>Local Knowledge Vault</span>
                  <span aria-hidden="true">·</span>
                  {nativeStatus?.modelReady ? (
                    <span className="text-cyan-300">
                      {nativeStatus.modelName} ({nativeStatus.checkpointId}) ·{' '}
                      {Number(nativeStatus.parameterCount || 0).toLocaleString()} params
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowNeuralLab(true)}
                      className="text-amber-300 hover:underline cursor-pointer"
                    >
                      Untrained on CPU — Open Neural Lab to Train
                    </button>
                  )}
                </div>

                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                  {STARTER_PROMPTS.map((starter, sIdx) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => handleSend(starter)}
                      style={{ animationDelay: `${210 + sIdx * 55}ms` }}
                      className="hydrogen-stagger text-left px-4 py-3.5 rounded-xl bg-slate-900/75 hover:bg-slate-800/85 border border-slate-800/90 hover:border-cyan-400/50 hover:shadow-[0_0_24px_-6px_rgba(34,211,238,0.35)] hover:-translate-y-0.5 active:scale-[0.98] text-sm text-slate-200 transition-all duration-200 cursor-pointer min-h-[44px]"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isThisStreaming = isStreaming && msg.id === streamingMessageId;
                const isWaitingFirstToken = isThisStreaming && isThinking && !msg.content;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end hydrogen-enter">
                      <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-sm bg-slate-800/90 border border-slate-700/70 px-4 py-3 text-[15px] leading-relaxed text-slate-100 shadow-sm">
                        <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                        <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-400 text-right">
                          {formatTime(msg.timestamp)}
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3 sm:gap-4 hydrogen-enter">
                    <div className="mt-0.5">
                      <HydrogenCoreLogo size="sm" isActive={isThisStreaming} />
                    </div>
                    <div className="flex-1 min-w-0">
                      {isWaitingFirstToken ? (
                        <div className="py-2 flex items-center gap-2.5 text-sm text-cyan-200/90 hydrogen-enter">
                          <span className="inline-flex gap-1.5" aria-hidden="true">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 hydrogen-thinking-dot" />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-sky-400 hydrogen-thinking-dot"
                              style={{ animationDelay: '180ms' }}
                            />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-purple-400 hydrogen-thinking-dot"
                              style={{ animationDelay: '360ms' }}
                            />
                          </span>
                          <span className="text-slate-300">Thinking…</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {msg.generatedImage && (
                            <div
                              className={`rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 ${
                                msg.generatedImage.isContextualBadge ? 'max-w-[260px]' : 'max-w-md'
                              }`}
                            >
                              <img
                                src={msg.generatedImage.dataUrl}
                                alt={msg.generatedImage.prompt}
                                referrerPolicy="no-referrer"
                                className={`w-full h-auto object-contain bg-slate-950 block ${
                                  msg.generatedImage.isContextualBadge ? 'max-h-[140px]' : 'max-h-[380px]'
                                }`}
                              />
                              <div className="px-3 py-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                                <span className="truncate">
                                  {msg.generatedImage.providerName}
                                  {msg.generatedImage.criticScore !== undefined
                                    ? ` · ${msg.generatedImage.criticScore}/100`
                                    : ''}
                                </span>
                                <a
                                  href={msg.generatedImage.dataUrl}
                                  download={`hi-chat-visual-${msg.id}.png`}
                                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>PNG</span>
                                </a>
                              </div>
                            </div>
                          )}
                          <MarkdownRenderer
                            content={msg.content}
                            isStreaming={isThisStreaming}
                          />
                          {!isThisStreaming && (msg.extractedProject || msg.zipArchiveAttachment) && (
                            <HIProjectAndZipCard
                              extractedProject={msg.extractedProject}
                              zipArchiveAttachment={msg.zipArchiveAttachment}
                              disableActions={isStreaming}
                              onTriggerZip={() => handleSend('.zip')}
                            />
                          )}
                        </div>
                      )}

                      {!isThisStreaming && msg.content.trim().length > 0 && (
                        <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 hydrogen-controls-enter">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-900 hover:text-slate-200 transition-all duration-150 active:scale-95 cursor-pointer min-h-[36px]"
                            aria-label="Copy response"
                          >
                            {copiedMsgId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span className="text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRegenerate(idx)}
                            disabled={isStreaming}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-900 hover:text-slate-200 disabled:opacity-40 transition-all duration-150 active:scale-95 cursor-pointer min-h-[36px]"
                            aria-label="Regenerate response"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Regenerate</span>
                          </button>

                          <span className="font-mono text-[11px] tabular-nums ml-auto">
                            {formatTime(msg.timestamp)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Inline Error Card with Retry */}
            {errorState && (
              <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-800/70 text-sm text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hydrogen-enter">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorState.message}</span>
                </div>
                {errorState.retryPrompt && (
                  <button
                    type="button"
                    onClick={handleRetryError}
                    className="px-3.5 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-100 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-95 cursor-pointer shrink-0 min-h-[38px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Scroll-to-latest floating helper */}
        {showJumpToLatest && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-slate-900/95 border border-slate-700 hover:border-cyan-400/50 text-xs text-slate-200 shadow-lg flex items-center gap-1.5 hover:bg-slate-800 transition-all duration-150 active:scale-95 cursor-pointer hydrogen-enter"
          >
            <ArrowDown className="w-3.5 h-3.5 text-cyan-400" />
            <span>Latest</span>
          </button>
        )}

        {/* Keyboard-Aware Auto-Growing Composer */}
        <div className="px-3 sm:px-6 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[#07090e] via-[#07090e]/95 to-transparent shrink-0 hydrogen-composer-enter">
          <div className="max-w-3xl w-full mx-auto">
            {micHint && (
              <div className="mb-2 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-300 inline-block hydrogen-enter">
                {micHint}
              </div>
            )}
            <div className="bg-slate-900/90 backdrop-blur-md border border-slate-800 focus-within:border-cyan-400/60 focus-within:shadow-[0_0_28px_-8px_rgba(34,211,238,0.4)] rounded-2xl p-2 flex items-end gap-2 shadow-xl transition-all duration-200">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask HI anything or type /imagine <scene>…"
                className="flex-1 bg-transparent px-3 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:outline-none resize-none max-h-[160px] leading-relaxed"
                aria-label="Message HI"
              />

              <button
                type="button"
                onClick={() => handleGenerateVisualTurn(input)}
                disabled={!input.trim() || isStreaming}
                className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/40 disabled:opacity-35 text-purple-200 flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
                aria-label="Generate visual image from prompt"
                title="Generate Image with HI Visual Engine (/imagine)"
              >
                {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleToggleMic}
                className={`min-w-[44px] min-h-[44px] p-2.5 rounded-xl flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
                  isListening
                    ? 'bg-purple-500/25 border border-purple-400/60 text-purple-200 shadow-[0_0_18px_-4px_rgba(168,85,247,0.6)]'
                    : 'bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white border border-transparent'
                }`}
                aria-label={isListening ? 'Stop voice input' : 'Voice input'}
                title={isListening ? 'Stop voice input' : 'Voice input'}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
                  aria-label="Stop generating"
                  title="Stop generating"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSend()}
                  disabled={!input.trim() || isStreaming}
                  className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-gradient-to-tr from-cyan-500 to-sky-400 hover:from-cyan-400 hover:to-sky-300 disabled:opacity-35 disabled:hover:from-cyan-500 disabled:hover:to-sky-400 text-slate-950 font-semibold flex items-center justify-center shadow-md shadow-cyan-500/20 hover:shadow-cyan-400/30 transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <HINeuralLabModal
        isOpen={showNeuralLab}
        onClose={() => {
          setShowNeuralLab(false);
          refreshNativeStatus();
        }}
        aiService={aiService}
      />
    </div>
  );
};

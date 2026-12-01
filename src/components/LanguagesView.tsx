/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Languages — Full-Screen Interactive Language Learning, Animated Tutor & AI Translator App
 * Occupies 100% of viewport on mobile, tablet & desktop with zero half-screen modals.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Globe,
  HelpCircle,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Moon,
  Trophy,
  Volume2,
  VolumeX
} from 'lucide-react';
import { AIEcosystemService } from '../services/aiEcosystemService';
import { MarkdownRenderer } from './MarkdownRenderer';
import { LanguageTutorAvatar, TutorMood } from './LanguageTutorAvatar';
import { languageAudio } from '../utils/languageAudio';
import {
  SUPPORTED_LANGUAGES,
  TUTOR_FEEDBACK,
  LanguageCode,
  LanguageUnit,
  getUnitsForLanguage,
  getExplanationInLearnerLang
} from '../data/languageCurriculum';

type LanguagesScreen = 'dashboard' | 'lesson' | 'results' | 'translator';

interface LearnerProgress {
  xp: number;
  streak: number;
  completedUnitIds: string[];
  learnerLang: LanguageCode;
  practiceLang: LanguageCode;
}

const PROGRESS_STORAGE_KEY = 'hi_languages_progress_v1';

interface MistakeRecord {
  questionPrompt: string;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
}

export interface LanguagesViewProps {
  activeSearchLang: string;
  theme: 'dark' | 'light';
  aiService: AIEcosystemService;
  onToggleTheme: () => void;
  onSelectSearchLang: (code: string) => void;
  onSearchInLanguage: (query: string, lang: string) => void;
  onNavigateHome: () => void;
}

function toValidLangCode(code: string | undefined): LanguageCode {
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  return found ? found.code : 'en';
}

const CONFETTI_SPECS = [
  { left: '8%', delay: '0ms', x: '-14px', color: '#0EA5E9' },
  { left: '16%', delay: '220ms', x: '18px', color: '#10B981' },
  { left: '24%', delay: '410ms', x: '-10px', color: '#F59E0B' },
  { left: '34%', delay: '120ms', x: '22px', color: '#38BDF8' },
  { left: '46%', delay: '320ms', x: '-16px', color: '#10B981' },
  { left: '58%', delay: '90ms', x: '14px', color: '#F59E0B' },
  { left: '68%', delay: '270ms', x: '-20px', color: '#0EA5E9' },
  { left: '78%', delay: '180ms', x: '16px', color: '#38BDF8' },
  { left: '88%', delay: '350ms', x: '-12px', color: '#10B981' },
  { left: '94%', delay: '50ms', x: '10px', color: '#F59E0B' }
];

export const LanguagesView: React.FC<LanguagesViewProps> = ({
  activeSearchLang,
  theme,
  aiService,
  onToggleTheme,
  onSelectSearchLang,
  onSearchInLanguage,
  onNavigateHome
}) => {
  const [progress, setProgress] = useState<LearnerProgress>(() => {
    try {
      const saved = localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          xp: Number(parsed?.xp || 0),
          streak: Number(parsed?.streak || 1),
          completedUnitIds: Array.isArray(parsed?.completedUnitIds) ? parsed.completedUnitIds : [],
          learnerLang: toValidLangCode(parsed?.learnerLang || 'en'),
          practiceLang: toValidLangCode(
            parsed?.practiceLang || (activeSearchLang === 'en' ? 'es' : activeSearchLang)
          )
        };
      }
    } catch {}
    return {
      xp: 0,
      streak: 1,
      completedUnitIds: [],
      learnerLang: 'en',
      practiceLang: activeSearchLang === 'en' ? 'es' : toValidLangCode(activeSearchLang)
    };
  });

  const [screen, setScreen] = useState<LanguagesScreen>('dashboard');
  const [muted, setMuted] = useState<boolean>(() => languageAudio.isMuted());
  const [isPageHidden, setIsPageHidden] = useState(false);

  // Interactive Lesson Session State
  const [activeUnitId, setActiveUnitId] = useState<string>('');
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [builtTokens, setBuiltTokens] = useState<Array<{ token: string; sourceIdx: number }>>([]);
  const [answerStatus, setAnswerStatus] = useState<'pending' | 'correct' | 'incorrect'>('pending');
  const [attemptsOnCurrent, setAttemptsOnCurrent] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [correctFirstTryCount, setCorrectFirstTryCount] = useState(0);
  const [sessionMistakes, setSessionMistakes] = useState<MistakeRecord[]>([]);
  const [tutorMood, setTutorMood] = useState<TutorMood>('speaking');
  const [tutorCustomMessage, setTutorCustomMessage] = useState<string | null>(null);
  const [aiDeepTip, setAiDeepTip] = useState<string | null>(null);
  const [aiDeepTipLoading, setAiDeepTipLoading] = useState(false);

  // Preserved Translator & Cross-Lingual Search State
  const [sourceText, setSourceText] = useState('Knowledge is the foundation of scientific discovery.');
  const [translatorTargetName, setTranslatorTargetName] = useState<string>(() => {
    const match = SUPPORTED_LANGUAGES.find((l) => l.code === progress.practiceLang);
    return match ? match.name : 'Hindi';
  });
  const [translation, setTranslation] = useState('');
  const [translating, setTranslating] = useState(false);
  const [translationCopied, setTranslationCopied] = useState(false);

  const units = useMemo(
    () => getUnitsForLanguage(progress.practiceLang),
    [progress.practiceLang]
  );

  const activeUnit: LanguageUnit =
    units.find((u) => u.id === activeUnitId) || units[0];

  const currentExercise = activeUnit.exercises[exerciseIdx];
  const learnerCopy = TUTOR_FEEDBACK[progress.learnerLang] || TUTOR_FEEDBACK.en;
  const practiceMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === progress.practiceLang) || SUPPORTED_LANGUAGES[2];
  const learnerMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === progress.learnerLang) || SUPPORTED_LANGUAGES[0];

  // Persist learner progress cleanly
  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {}
  }, [progress]);

  // Pause non-essential animations when tab hidden (low-memory Android battery care)
  useEffect(() => {
    const onVis = () => setIsPageHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Gentle transition from speaking greeting -> idle after 3.2s on dashboard
  useEffect(() => {
    if (screen !== 'dashboard') return;
    setTutorMood('speaking');
    const t = setTimeout(() => {
      setTutorMood((m) => (m === 'speaking' ? 'idle' : m));
    }, 3200);
    return () => clearTimeout(t);
  }, [screen, progress.practiceLang, progress.learnerLang]);

  const handleToggleMute = () => {
    const next = !muted;
    languageAudio.setMuted(next);
    setMuted(next);
    if (!next) languageAudio.playTap();
  };

  const resetExerciseState = () => {
    setSelectedOption('');
    setBuiltTokens([]);
    setAnswerStatus('pending');
    setAttemptsOnCurrent(0);
    setAiDeepTip(null);
  };

  const handleStartUnit = (unit: LanguageUnit) => {
    languageAudio.playTap();
    setActiveUnitId(unit.id);
    setExerciseIdx(0);
    setSessionXp(0);
    setCorrectFirstTryCount(0);
    setSessionMistakes([]);
    resetExerciseState();
    setTutorMood('speaking');
    setTutorCustomMessage(learnerCopy.lessonIntro(unit.title));
    setScreen('lesson');
  };

  const handleSelectOption = (opt: string) => {
    if (answerStatus === 'correct') return;
    languageAudio.playTap();
    setSelectedOption(opt);
    if (answerStatus === 'incorrect') {
      setAnswerStatus('pending');
    }
    setTutorMood('thinking');
    setTutorCustomMessage(learnerCopy.thinking);
  };

  const handleTapBankToken = (token: string, sourceIdx: number) => {
    if (answerStatus === 'correct') return;
    languageAudio.playTap();
    if (builtTokens.some((b) => b.sourceIdx === sourceIdx)) return;
    setBuiltTokens((prev) => [...prev, { token, sourceIdx }]);
    if (answerStatus === 'incorrect') setAnswerStatus('pending');
    setTutorMood('thinking');
    setTutorCustomMessage(learnerCopy.thinking);
  };

  const handleRemoveBuiltToken = (sourceIdx: number) => {
    if (answerStatus === 'correct') return;
    languageAudio.playTap();
    setBuiltTokens((prev) => prev.filter((b) => b.sourceIdx !== sourceIdx));
    if (answerStatus === 'incorrect') setAnswerStatus('pending');
  };

  const currentSubmittedValue =
    currentExercise?.kind === 'sentence_builder'
      ? builtTokens.map((b) => b.token).join(' ').trim()
      : selectedOption.trim();

  const handleCheckAnswer = () => {
    if (!currentExercise || !currentSubmittedValue || answerStatus === 'correct') return;

    const normalizedUser = currentSubmittedValue.replace(/\s+/g, ' ').trim();
    const normalizedCorrect = currentExercise.correctAnswer.replace(/\s+/g, ' ').trim();
    const isCorrect = normalizedUser.toLowerCase() === normalizedCorrect.toLowerCase();

    if (isCorrect) {
      const gained = attemptsOnCurrent === 0 ? 15 : 8;
      languageAudio.playCorrect();
      setAnswerStatus('correct');
      setSessionXp((prev) => prev + gained);
      if (attemptsOnCurrent === 0) {
        setCorrectFirstTryCount((prev) => prev + 1);
      }
      setProgress((prev) => ({
        ...prev,
        xp: prev.xp + gained
      }));
      setTutorMood('celebrating');
      const msgs = learnerCopy.correctMessages;
      const pickedMsg = msgs[(exerciseIdx + gained) % msgs.length];
      setTutorCustomMessage(`${pickedMsg} (+${gained} XP)`);
    } else {
      languageAudio.playIncorrectGentle();
      setAttemptsOnCurrent((prev) => prev + 1);
      setAnswerStatus('incorrect');
      setTutorMood('disappointed');
      const gentleMsgs = learnerCopy.incorrectMessages;
      setTutorCustomMessage(gentleMsgs[(exerciseIdx + attemptsOnCurrent) % gentleMsgs.length]);

      const localizedExp = getExplanationInLearnerLang(
        currentExercise.grammarTip,
        currentExercise.correctAnswer,
        progress.learnerLang
      );
      setSessionMistakes((prev) => {
        if (prev.some((m) => m.questionPrompt === currentExercise.promptEn)) return prev;
        return [
          ...prev,
          {
            questionPrompt: currentExercise.promptEn,
            userAnswer: normalizedUser,
            correctAnswer: currentExercise.correctAnswer,
            explanation: localizedExp
          }
        ];
      });
    }
  };

  const handleRetryCurrentQuestion = () => {
    languageAudio.playTap();
    setSelectedOption('');
    setBuiltTokens([]);
    setAnswerStatus('pending');
    setAiDeepTip(null);
    setTutorMood('thinking');
    setTutorCustomMessage(learnerCopy.thinking);
  };

  const handleAskAITutorForExample = async () => {
    if (!currentExercise || aiDeepTipLoading) return;
    setAiDeepTipLoading(true);
    setTutorMood('thinking');
    try {
      const res = await aiService.generateGREResponse(
        `You are a kind language tutor. Briefly explain in ${learnerMeta.name} (${learnerMeta.native}) why "${currentExercise.correctAnswer}" is right for "${currentExercise.promptEn}" and give 1 short everyday example sentence. Keep it under 65 words.`,
        undefined,
        `lang_tutor_help_${progress.practiceLang}_${progress.learnerLang}`,
        undefined,
        'sorted'
      );
      setAiDeepTip(res.generatedText || '');
      setTutorMood('speaking');
    } catch {
      setAiDeepTip(
        getExplanationInLearnerLang(
          currentExercise.grammarTip,
          currentExercise.correctAnswer,
          progress.learnerLang
        )
      );
      setTutorMood('idle');
    } finally {
      setAiDeepTipLoading(false);
    }
  };

  const handleContinueLesson = () => {
    languageAudio.playTap();
    if (exerciseIdx + 1 < activeUnit.exercises.length) {
      setExerciseIdx((prev) => prev + 1);
      resetExerciseState();
      setTutorMood('speaking');
      setTutorCustomMessage(activeUnit.exercises[exerciseIdx + 1].promptEn);
      return;
    }

    // Complete unit & celebrate!
    const completionBonus = activeUnit.xpReward;
    languageAudio.playCelebrateUnit();
    setSessionXp((prev) => prev + completionBonus);
    setProgress((prev) => {
      const alreadyCompleted = prev.completedUnitIds.includes(activeUnit.id);
      return {
        ...prev,
        xp: prev.xp + completionBonus,
        streak: alreadyCompleted ? prev.streak : prev.streak + 1,
        completedUnitIds: alreadyCompleted
          ? prev.completedUnitIds
          : [...prev.completedUnitIds, activeUnit.id]
      };
    });
    setTutorMood('celebrating');
    setScreen('results');
  };

  const handleTranslate = async () => {
    if (!sourceText.trim() || translating) return;
    languageAudio.playTap();
    setTranslating(true);
    setTutorMood('thinking');
    try {
      const res = await aiService.generateGREResponse(
        `Translate the following text accurately into ${translatorTargetName} and provide a brief pronunciation or usage note (reply with clear formatting):\n\n"${sourceText.trim()}"`,
        undefined,
        `lang_studio_${Date.now()}`,
        undefined,
        'sorted'
      );
      setTranslation(res.generatedText || '');
      setTutorMood('celebrating');
    } catch {
      setTranslation('Translation service is currently unavailable.');
      setTutorMood('disappointed');
    } finally {
      setTranslating(false);
    }
  };

  const handleCopyTranslation = async () => {
    if (!translation) return;
    try {
      await navigator.clipboard.writeText(translation);
      setTranslationCopied(true);
      setTimeout(() => setTranslationCopied(false), 1800);
    } catch {}
  };

  const progressFraction =
    activeUnit.exercises.length > 0
      ? Math.min(
          1,
          (exerciseIdx + (answerStatus === 'correct' ? 1 : 0)) / activeUnit.exercises.length
        )
      : 0;

  const accuracyPct =
    activeUnit.exercises.length > 0
      ? Math.round((correctFirstTryCount / activeUnit.exercises.length) * 100)
      : 100;

  const activeTutorText =
    tutorCustomMessage ||
    (screen === 'dashboard'
      ? learnerCopy.welcome(`${practiceMeta.name} (${practiceMeta.native})`)
      : screen === 'results'
      ? learnerCopy.completedMessage(sessionXp, accuracyPct)
      : currentExercise?.promptEn || '');

  const localizedMistakeExplanation = currentExercise
    ? getExplanationInLearnerLang(
        currentExercise.grammarTip,
        currentExercise.correctAnswer,
        progress.learnerLang
      )
    : '';

  return (
    <div
      data-hydrogen-paused={isPageHidden ? 'true' : 'false'}
      className="min-h-[100dvh] w-full flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070b14] dark:text-slate-100 overflow-x-hidden hydrogen-page-fade"
    >
      {/* DEDICATED COMPACT 3-ZONE TOP APP BAR (<= 15% mobile height) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#090e1a]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8 min-w-0">
          {/* Zone 1: Back Home + Single-Line Brand */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                languageAudio.playTap();
                if (screen === 'lesson' || screen === 'results') {
                  setScreen('dashboard');
                } else {
                  onNavigateHome();
                }
              }}
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0"
              aria-label={screen === 'lesson' || screen === 'results' ? 'Back to dashboard' : 'Back to Home'}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">
                {screen === 'lesson' || screen === 'results' ? 'Dashboard' : 'Home'}
              </span>
            </button>

            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              HI Languages
            </span>
          </div>

          {/* Zone 2: Clean Segmented Navigation */}
          <nav
            aria-label="Language workspace sections"
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              onClick={() => {
                languageAudio.playTap();
                setScreen('dashboard');
                setTutorCustomMessage(null);
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                screen === 'dashboard'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Lessons
            </button>
            <button
              type="button"
              onClick={() => handleStartUnit(activeUnit)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                screen === 'lesson' || screen === 'results'
                  ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Practice
            </button>
            <button
              type="button"
              onClick={() => {
                languageAudio.playTap();
                setScreen('translator');
                setTutorCustomMessage(null);
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                screen === 'translator'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Translator
            </button>
          </nav>

          {/* Zone 3: Mute & Theme Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="min-w-[44px] min-h-[44px] p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-sky-500" />}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-w-[44px] min-h-[44px] p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-amber-300 flex items-center justify-center cursor-pointer transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* ============================================================ */}
      {/* VIEW 1: LANGUAGE DASHBOARD                                   */}
      {/* ============================================================ */}
      {screen === 'dashboard' && (
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
          {/* Two-Zone Hero: Tutor Greeting + Primary Action */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-5 sm:p-6 flex flex-col justify-between gap-5">
              <LanguageTutorAvatar
                mood={tutorMood}
                message={activeTutorText}
                label="Lumi · Your Language Tutor"
              />

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  <span>{progress.xp} XP Earned</span>
                  <span aria-hidden="true">·</span>
                  <span>{progress.streak} Streak</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {units.filter((u) => progress.completedUnitIds.includes(u.id)).length}/{units.length} Units Complete
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleStartUnit(activeUnit)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Start Lesson</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right Settings & Edition Quick Panel */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                    Study Preferences
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Practice any language and choose the language for mistake explanations.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                      Explain Mistakes &amp; Tutor Prompts In
                    </span>
                    <select
                      aria-label="Learner explanation language"
                      value={progress.learnerLang}
                      onChange={(e) => {
                        const code = toValidLangCode(e.target.value);
                        setProgress((p) => ({ ...p, learnerLang: code }));
                        languageAudio.playTap();
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name} ({l.native})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                      Active Search &amp; Wikipedia Edition
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="flex-1 min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 flex items-center gap-2 font-mono">
                        <Globe className="w-4 h-4 text-sky-500 shrink-0" />
                        <span className="truncate">
                          {activeSearchLang.toUpperCase()}.wikipedia.org
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          languageAudio.playTap();
                          onSelectSearchLang(progress.practiceLang);
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Use {progress.practiceLang.toUpperCase()}
                      </button>
                    </div>
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  languageAudio.playTap();
                  setScreen('translator');
                }}
                className="min-h-[44px] w-full px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-500/50 hover:bg-slate-50 dark:hover:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Compass className="w-4 h-4 text-sky-500" />
                <span>Open AI Translator &amp; Wikipedia Search</span>
              </button>
            </div>
          </section>

          {/* Language Course Selector Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                01. Choose a Language to Learn &amp; Search
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                9 Languages · Interactive Units &amp; Audio
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const isSelected = progress.practiceLang === lang.code;
                const isSearchEdition = activeSearchLang === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      languageAudio.playTap();
                      setProgress((p) => ({ ...p, practiceLang: lang.code }));
                      onSelectSearchLang(lang.code);
                      setTranslatorTargetName(lang.name);
                    }}
                    className={`min-h-[68px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1 ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-950/35 border-sky-500 text-sky-900 dark:text-sky-100'
                        : 'bg-white dark:bg-[#0d1424] border-slate-200 dark:border-slate-800 hover:border-sky-500/50 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold truncate">{lang.name}</span>
                      <span className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400 shrink-0">
                        {lang.code}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {lang.native}
                      {isSearchEdition ? ' · Active Wiki' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Curriculum Units Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                02. {practiceMeta.name} ({practiceMeta.native}) Curriculum Units
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {practiceMeta.scriptNote}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {units.map((unit) => {
                const isDone = progress.completedUnitIds.includes(unit.id);
                return (
                  <article
                    key={unit.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>Unit 0{unit.number}</span>
                        <span>+{unit.xpReward} XP · {unit.exercises.length} steps</span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {unit.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {unit.subtitle}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-medium inline-flex items-center gap-1.5 ${
                          isDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isDone ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Completed</span>
                          </>
                        ) : (
                          <>
                            <BookOpen className="w-4 h-4" />
                            <span>Ready</span>
                          </>
                        )}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleStartUnit(unit)}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          isDone
                            ? 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                            : 'bg-sky-600 hover:bg-sky-500 text-white'
                        }`}
                      >
                        <span>{isDone ? 'Review' : 'Start'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </main>
      )}

      {/* ============================================================ */}
      {/* VIEW 2: FULL-SCREEN INTERACTIVE LESSON & TUTOR STAGE         */}
      {/* ============================================================ */}
      {screen === 'lesson' && currentExercise && (
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-7 flex flex-col justify-between gap-5">
          {/* Animated Progress Bar & Step Counter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                {activeUnit.title}
              </span>
              <span className="shrink-0">
                Step {exerciseIdx + 1} / {activeUnit.exercises.length} · +{sessionXp} XP
              </span>
            </div>
            <div
              className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progressFraction * 100)}
            >
              <div
                className="h-full w-full bg-sky-500 origin-left transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ transform: `scaleX(${Math.max(0.06, progressFraction)})` }}
              />
            </div>
          </div>

          {/* Balanced 2-Zone Education Stage (Compact stacked mobile, side-by-side desktop) */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left/Top: Animated Tutor Stage */}
            <section
              aria-label="Virtual Language Tutor"
              className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-4 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="lg:hidden">
                <LanguageTutorAvatar
                  mood={tutorMood}
                  message={activeTutorText}
                  compact
                  label={`Lumi · ${practiceMeta.name}`}
                />
              </div>
              <div className="hidden lg:flex flex-col items-center justify-center flex-1">
                <LanguageTutorAvatar
                  mood={tutorMood}
                  message={activeTutorText}
                  label={`Lumi · ${practiceMeta.name}`}
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Target: <strong className="text-slate-800 dark:text-slate-200">{practiceMeta.name}</strong>
                </span>
                <span>
                  Feedback: <strong className="text-slate-800 dark:text-slate-200">{learnerMeta.native}</strong>
                </span>
              </div>
            </section>

            {/* Right/Bottom: Interactive Question & Feedback Deck */}
            <section
              key={currentExercise.id}
              aria-label="Interactive Lesson Exercise"
              className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-4 sm:p-6 flex flex-col justify-between gap-5 hydrogen-enter"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-mono text-sky-600 dark:text-sky-400">
                      {currentExercise.kind === 'sentence_builder'
                        ? 'Sentence Builder'
                        : currentExercise.kind === 'fill_blank'
                        ? 'Fill in the Blank'
                        : 'Phrase Recognition'}
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                      {currentExercise.promptEn}
                    </h2>
                  </div>

                  {currentExercise.targetPhrase && (
                    <button
                      type="button"
                      onClick={() =>
                        languageAudio.speakPhrase(
                          currentExercise.targetPhrase || '',
                          progress.practiceLang
                        )
                      }
                      disabled={muted}
                      aria-label="Listen to pronunciation"
                      title={muted ? 'Unmute audio to listen' : 'Listen to pronunciation'}
                      className="min-w-[44px] min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4 text-sky-500" />
                      <span className="hidden sm:inline">Listen</span>
                    </button>
                  )}
                </div>

                {/* Highlighted Target Phrase Card (whitespace & subtle surface only) */}
                {currentExercise.targetPhrase && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {currentExercise.targetPhrase}
                    </div>
                    {currentExercise.romanization &&
                      currentExercise.romanization !== currentExercise.targetPhrase && (
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {currentExercise.romanization}
                        </div>
                      )}
                  </div>
                )}

                {/* Exercise Input Surface: Sentence Builder OR Choice Tiles */}
                {currentExercise.kind === 'sentence_builder' ? (
                  <div className="space-y-4">
                    <div className="min-h-[64px] p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap gap-2 items-center">
                      {builtTokens.length === 0 ? (
                        <span className="text-xs text-slate-400">
                          Tap word tiles below in order to build the phrase…
                        </span>
                      ) : (
                        builtTokens.map((item) => (
                          <button
                            key={item.sourceIdx}
                            type="button"
                            onClick={() => handleRemoveBuiltToken(item.sourceIdx)}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-600 text-white text-sm font-semibold cursor-pointer active:scale-[0.97] transition-transform"
                          >
                            {item.token}
                          </button>
                        ))
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {currentExercise.options.map((tok, idx) => {
                        const used = builtTokens.some((b) => b.sourceIdx === idx);
                        return (
                          <button
                            key={`${tok}_${idx}`}
                            type="button"
                            disabled={used || answerStatus === 'correct'}
                            onClick={() => handleTapBankToken(tok, idx)}
                            className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                              used
                                ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-transparent select-none opacity-45'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-slate-800 dark:text-slate-100 active:scale-[0.97]'
                            }`}
                          >
                            {tok}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    {currentExercise.options.map((opt, idx) => {
                      const isSelected = selectedOption === opt;
                      const isCorrectOpt = opt === currentExercise.correctAnswer;
                      let stateClass =
                        'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-sky-500/60 text-slate-800 dark:text-slate-100';

                      if (answerStatus === 'correct' && isCorrectOpt) {
                        stateClass =
                          'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-semibold';
                      } else if (answerStatus === 'incorrect' && isSelected) {
                        stateClass =
                          'border-amber-500 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-100 font-semibold';
                      } else if (isSelected) {
                        stateClass =
                          'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-100 font-semibold';
                      }

                      return (
                        <button
                          key={`${opt}_${idx}`}
                          type="button"
                          onClick={() => handleSelectOption(opt)}
                          className={`min-h-[52px] w-full px-4 py-3 rounded-xl border text-left text-sm sm:text-base flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer ${stateClass}`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-lg border border-current/20 flex items-center justify-center text-xs font-mono shrink-0">
                              {idx + 1}
                            </span>
                            <span className="break-words">{opt}</span>
                          </span>
                          {answerStatus === 'correct' && isCorrectOpt && (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                          )}
                          {answerStatus === 'incorrect' && isSelected && (
                            <HelpCircle className="w-5 h-5 text-amber-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Intelligent Answer Feedback Card */}
                {answerStatus === 'correct' && (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-700/60 space-y-1.5 hydrogen-enter">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{tutorCustomMessage}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-emerald-900/90 dark:text-emerald-100/90 leading-relaxed">
                      {localizedMistakeExplanation}
                    </p>
                  </div>
                )}

                {answerStatus === 'incorrect' && (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/60 space-y-2.5 hydrogen-enter">
                    <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                      <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>{tutorCustomMessage}</span>
                    </div>

                    <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 space-y-1">
                      <div>
                        <strong className="text-slate-900 dark:text-white">
                          {learnerCopy.correctAnswerHeading}:
                        </strong>{' '}
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {currentExercise.correctAnswer}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        <strong>{learnerCopy.whyHeading}:</strong> {localizedMistakeExplanation}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleAskAITutorForExample}
                        disabled={aiDeepTipLoading}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/70 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {aiDeepTipLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                        )}
                        <span>
                          {aiDeepTipLoading
                            ? 'Asking HI Tutor...'
                            : `Extra Example in ${learnerMeta.name}`}
                        </span>
                      </button>
                    </div>

                    {aiDeepTip && (
                      <div className="p-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm">
                        <MarkdownRenderer content={aiDeepTip} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Action Bar (Thumb-Friendly Primary CTA) */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
                {answerStatus === 'incorrect' ? (
                  <>
                    <button
                      type="button"
                      onClick={handleRetryCurrentQuestion}
                      className="min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{learnerCopy.tryAgainLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleContinueLesson}
                      className="min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>{learnerCopy.continueLabel}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </>
                ) : answerStatus === 'correct' ? (
                  <button
                    type="button"
                    onClick={handleContinueLesson}
                    className="w-full sm:w-auto sm:ml-auto min-h-[48px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>{learnerCopy.continueLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCheckAnswer}
                    disabled={!currentSubmittedValue}
                    className="w-full sm:w-auto sm:ml-auto min-h-[48px] px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>{learnerCopy.checkLabel}</span>
                    <Check className="w-4 h-4" />
                  </button>
                )}
              </div>
            </section>
          </div>
        </main>
      )}

      {/* ============================================================ */}
      {/* VIEW 3: UNIT CELEBRATION & RESULTS SCREEN                    */}
      {/* ============================================================ */}
      {screen === 'results' && (
        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex flex-col justify-center">
          <section className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-6 sm:p-8 space-y-6 hydrogen-enter">
            {/* Lightweight CSS-compositor celebration confetti */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-40 overflow-hidden">
              {CONFETTI_SPECS.map((c, i) => (
                <span
                  key={i}
                  className="lang-confetti-piece absolute top-2 w-2.5 h-2.5 rounded-xs"
                  style={
                    {
                      left: c.left,
                      backgroundColor: c.color,
                      animationDelay: c.delay,
                      '--cf-x': c.x
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>

            <div className="relative z-10 flex flex-col items-center text-center space-y-4">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                <Trophy className="w-5 h-5" />
                <span>{learnerCopy.completedTitle}</span>
              </div>

              <div className="w-full max-w-lg">
                <LanguageTutorAvatar
                  mood="celebrating"
                  message={learnerCopy.completedMessage(sessionXp, accuracyPct)}
                  compact
                />
              </div>

              <div className="grid grid-cols-3 gap-3 w-full max-w-lg pt-2 font-mono tabular-nums">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-xl sm:text-2xl font-bold text-sky-600 dark:text-sky-400">
                    +{sessionXp}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Session XP</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    {accuracyPct}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">First-Try Accuracy</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {progress.xp}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Total XP</div>
                </div>
              </div>
            </div>

            {sessionMistakes.length > 0 && (
              <div className="relative z-10 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Key Concepts Reviewed
                </h3>
                <div className="space-y-2">
                  {sessionMistakes.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm space-y-1"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {m.questionPrompt} →{' '}
                        <span className="text-emerald-600 dark:text-emerald-400">{m.correctAnswer}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">{m.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="relative z-10 pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStartUnit(activeUnit)}
                className="min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Practice Again</span>
              </button>

              {(() => {
                const curIdx = units.findIndex((u) => u.id === activeUnit.id);
                const nextUnit = curIdx >= 0 && curIdx + 1 < units.length ? units[curIdx + 1] : null;
                if (!nextUnit) return null;
                return (
                  <button
                    type="button"
                    onClick={() => handleStartUnit(nextUnit)}
                    className="min-h-[48px] px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Next: Unit {nextUnit.number}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={() => {
                  languageAudio.playTap();
                  setScreen('dashboard');
                }}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </section>
        </main>
      )}

      {/* ============================================================ */}
      {/* VIEW 4: FULL-SCREEN AI TRANSLATOR & WIKIPEDIA EDITION STUDIO */}
      {/* ============================================================ */}
      {screen === 'translator' && (
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Active Search & Wikipedia Edition Picker */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-5 space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Active Search &amp; Wikipedia Edition
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Selecting a language updates HI&apos;s live Wikipedia search edition across the app.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {SUPPORTED_LANGUAGES.map((l) => {
                  const selected = activeSearchLang === l.code;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => {
                        languageAudio.playTap();
                        onSelectSearchLang(l.code);
                        setTranslatorTargetName(l.name);
                      }}
                      className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-colors ${
                        selected
                          ? 'bg-sky-50 dark:bg-sky-950/35 border-sky-500 text-sky-900 dark:text-sky-200 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                      }`}
                    >
                      <span className="text-sm truncate">
                        {l.name} ({l.native})
                      </span>
                      <span className="text-xs font-mono uppercase text-slate-500">{l.code}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Right: AI Translator & Cross-Lingual Query */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1424] p-5 space-y-4">
              <LanguageTutorAvatar
                mood={tutorMood}
                message={
                  translating
                    ? 'Translating with pronunciation and usage notes…'
                    : 'Translate any sentence below or run a live cross-lingual Wikipedia search.'
                }
                compact
                label="Lumi · AI Translation Helper"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  AI Translator &amp; Cross-Lingual Query
                </h2>
                <select
                  aria-label="Target translation language"
                  value={translatorTargetName}
                  onChange={(e) => setTranslatorTargetName(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.name} ({l.native})
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Enter text or a topic to translate or search..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm sm:text-base text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleTranslate}
                  disabled={translating || !sourceText.trim()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {translating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>{translating ? 'Translating...' : `Translate to ${translatorTargetName}`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSearchInLanguage(sourceText.trim(), activeSearchLang)}
                  disabled={!sourceText.trim()}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Search className="w-4 h-4 text-sky-500" />
                  <span>Search Wikipedia ({activeSearchLang.toUpperCase()})</span>
                </button>
              </div>

              {translation && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 hydrogen-enter">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                    <span className="text-xs font-mono text-slate-500">
                      Translated Output · {translatorTargetName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const targetCode =
                            SUPPORTED_LANGUAGES.find((l) => l.name === translatorTargetName)?.code ||
                            'en';
                          languageAudio.speakPhrase(translation.slice(0, 180), targetCode);
                        }}
                        disabled={muted}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-40"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyTranslation}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        {translationCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{translationCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="text-sm leading-relaxed">
                    <MarkdownRenderer content={translation} />
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      )}
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Lumi — Expressive Animated Virtual Language Tutor for HI Languages
 * Lightweight pure-SVG + GPU-composited CSS animations (transform & opacity only).
 */

import React from 'react';

export type TutorMood = 'idle' | 'speaking' | 'thinking' | 'celebrating' | 'disappointed';

interface LanguageTutorAvatarProps {
  mood: TutorMood;
  message: string;
  compact?: boolean;
  label?: string;
}

export const LanguageTutorAvatar: React.FC<LanguageTutorAvatarProps> = ({
  mood,
  message,
  compact = false,
  label = 'Lumi · HI Language Tutor'
}) => {
  const bodyAnimClass =
    mood === 'celebrating'
      ? 'lumi-hop'
      : mood === 'thinking'
      ? 'lumi-tilt-think'
      : mood === 'disappointed'
      ? 'lumi-nod-gentle'
      : 'lumi-breathe';

  const leftWingClass =
    mood === 'celebrating'
      ? 'lumi-wing-cheer-left'
      : mood === 'speaking'
      ? 'lumi-wing-wave'
      : '';

  const rightWingClass =
    mood === 'celebrating'
      ? 'lumi-wing-cheer-right'
      : mood === 'thinking'
      ? 'lumi-wing-chin'
      : '';

  return (
    <div
      data-tutor-mood={mood}
      className={`flex ${
        compact ? 'flex-row items-center gap-3' : 'flex-row lg:flex-col items-center gap-4 lg:gap-5'
      } w-full`}
    >
      {/* Expressive Animated Character Stage */}
      <div
        className={`relative shrink-0 flex items-center justify-center ${
          compact ? 'w-20 h-20' : 'w-24 h-24 sm:w-28 sm:h-28 lg:w-44 lg:h-44'
        }`}
        aria-hidden="true"
      >
        {/* Subtle ground shadow scaled with mood */}
        <div
          className={`absolute bottom-1 w-3/5 h-3 rounded-full bg-slate-900/15 dark:bg-cyan-950/60 blur-[2px] transition-transform duration-300 ${
            mood === 'celebrating' ? 'scale-75 opacity-60' : 'scale-100 opacity-90'
          }`}
        />

        {/* Celebratory Accent Stars (CSS compositor-only) */}
        {mood === 'celebrating' && (
          <svg
            viewBox="0 0 160 160"
            className="absolute inset-0 w-full h-full pointer-events-none lumi-stars-pop"
          >
            <path d="M26 36 L29 44 L37 47 L29 50 L26 58 L23 50 L15 47 L23 44 Z" fill="#FBBF24" />
            <path d="M134 32 L136 39 L143 41 L136 43 L134 50 L132 43 L125 41 L132 39 Z" fill="#38BDF8" />
            <path d="M132 106 L134 111 L139 113 L134 115 L132 120 L130 115 L125 113 L130 111 Z" fill="#10B981" />
          </svg>
        )}

        {/* Thinking Ellipsis Bubbles */}
        {mood === 'thinking' && (
          <div className="absolute -top-1 right-1 flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 hydrogen-thinking-dot" />
            <span
              className="w-1.5 h-1.5 rounded-full bg-sky-500 hydrogen-thinking-dot"
              style={{ animationDelay: '180ms' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full bg-sky-500 hydrogen-thinking-dot"
              style={{ animationDelay: '360ms' }}
            />
          </div>
        )}

        <svg
          viewBox="0 0 160 160"
          className={`w-full h-full overflow-visible ${bodyAnimClass}`}
        >
          {/* Left Wing / Hand */}
          <g className={leftWingClass} style={{ transformOrigin: '42px 96px' }}>
            <path
              d="M42 86 C22 90, 18 116, 36 126 C44 130, 50 118, 48 102 Z"
              fill="#0284C7"
              stroke="#0369A1"
              strokeWidth="2"
            />
          </g>

          {/* Right Wing / Hand */}
          <g className={rightWingClass} style={{ transformOrigin: '118px 96px' }}>
            <path
              d="M118 86 C138 90, 142 116, 124 126 C116 130, 110 118, 112 102 Z"
              fill="#0284C7"
              stroke="#0369A1"
              strokeWidth="2"
            />
          </g>

          {/* Feet */}
          <ellipse cx="64" cy="140" rx="11" ry="5" fill="#F59E0B" />
          <ellipse cx="96" cy="140" rx="11" ry="5" fill="#F59E0B" />

          {/* Main Torso & Head */}
          <ellipse cx="80" cy="96" rx="44" ry="44" fill="#0EA5E9" stroke="#0369A1" strokeWidth="2.5" />

          {/* Soft Belly Plumage */}
          <ellipse cx="80" cy="108" rx="28" ry="26" fill="#E0F2FE" />
          <path d="M68 103 Q80 110 92 103" fill="none" stroke="#BAE6FD" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M66 114 Q80 121 94 114" fill="none" stroke="#BAE6FD" strokeWidth="2.5" strokeLinecap="round" />

          {/* Ear Tufts / Crown Feathers */}
          <path d="M44 58 Q36 38 56 48 Z" fill="#0284C7" stroke="#0369A1" strokeWidth="2" />
          <path d="M116 58 Q124 38 104 48 Z" fill="#0284C7" stroke="#0369A1" strokeWidth="2" />

          {/* Facial Mask & Scholarly Glasses */}
          <circle cx="62" cy="70" r="19" fill="#FFFFFF" stroke="#0369A1" strokeWidth="2.2" />
          <circle cx="98" cy="70" r="19" fill="#FFFFFF" stroke="#0369A1" strokeWidth="2.2" />
          <path d="M79 69 Q80 67 81 69" stroke="#0369A1" strokeWidth="2.5" fill="none" />

          {/* Rosy Cheeks */}
          <ellipse
            cx="47"
            cy="83"
            rx="6"
            ry="3.5"
            fill={mood === 'celebrating' ? '#F43F5E' : '#FDA4AF'}
            opacity={mood === 'disappointed' ? 0.45 : 0.75}
          />
          <ellipse
            cx="113"
            cy="83"
            rx="6"
            ry="3.5"
            fill={mood === 'celebrating' ? '#F43F5E' : '#FDA4AF'}
            opacity={mood === 'disappointed' ? 0.45 : 0.75}
          />

          {/* Eyes per Mood */}
          {mood === 'celebrating' ? (
            <g>
              <path
                d="M53 71 Q62 60 71 71"
                fill="none"
                stroke="#0F172A"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                d="M89 71 Q98 60 107 71"
                fill="none"
                stroke="#0F172A"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g className="lumi-blink" style={{ transformOrigin: '80px 70px' }}>
              <circle
                cx={mood === 'thinking' ? 65 : 62}
                cy={mood === 'thinking' ? 67 : mood === 'disappointed' ? 72 : 70}
                r="7.2"
                fill="#0F172A"
              />
              <circle
                cx={mood === 'thinking' ? 101 : 98}
                cy={mood === 'thinking' ? 67 : mood === 'disappointed' ? 72 : 70}
                r="7.2"
                fill="#0F172A"
              />
              {/* Eye catchlights */}
              <circle
                cx={mood === 'thinking' ? 67 : 64.5}
                cy={mood === 'thinking' ? 64.5 : mood === 'disappointed' ? 69.5 : 67.5}
                r="2.4"
                fill="#FFFFFF"
              />
              <circle
                cx={mood === 'thinking' ? 103 : 100.5}
                cy={mood === 'thinking' ? 64.5 : mood === 'disappointed' ? 69.5 : 67.5}
                r="2.4"
                fill="#FFFFFF"
              />
            </g>
          )}

          {/* Expressive Eyebrows */}
          {mood === 'disappointed' && (
            <g>
              <path d="M51 56 Q61 52 69 57" stroke="#0369A1" strokeWidth="2.8" fill="none" strokeLinecap="round" />
              <path d="M91 57 Q99 52 109 56" stroke="#0369A1" strokeWidth="2.8" fill="none" strokeLinecap="round" />
            </g>
          )}
          {mood === 'thinking' && (
            <g>
              <path d="M52 54 Q62 50 70 54" stroke="#0369A1" strokeWidth="2.8" fill="none" strokeLinecap="round" />
              <path d="M90 50 Q98 46 108 50" stroke="#0369A1" strokeWidth="2.8" fill="none" strokeLinecap="round" />
            </g>
          )}

          {/* Beak / Expressive Mouth */}
          {mood === 'speaking' ? (
            <g className="lumi-talk" style={{ transformOrigin: '80px 83px' }}>
              <path d="M74 79 L86 79 L80 87 Z" fill="#F59E0B" stroke="#D97706" strokeWidth="1.2" />
              <ellipse cx="80" cy="85" rx="4.5" ry="3.8" fill="#7C2D12" />
            </g>
          ) : mood === 'celebrating' ? (
            <g>
              <path d="M73 78 L87 78 L80 89 Z" fill="#F59E0B" stroke="#D97706" strokeWidth="1.2" />
              <path d="M75 80 Q80 86 85 80" fill="#991B1B" />
            </g>
          ) : mood === 'disappointed' ? (
            <g>
              <path d="M75 80 L85 80 L80 86 Z" fill="#F59E0B" stroke="#D97706" strokeWidth="1.2" />
              <path d="M74 91 Q80 88 86 91" fill="none" stroke="#0369A1" strokeWidth="2" strokeLinecap="round" />
            </g>
          ) : (
            <g>
              <path d="M74 79 L86 79 L80 87 Z" fill="#F59E0B" stroke="#D97706" strokeWidth="1.2" />
            </g>
          )}
        </svg>
      </div>

      {/* Contextual Dialogue Bubble */}
      <div
        className={`flex-1 min-w-0 rounded-2xl border px-4 py-3 text-left transition-colors duration-200 ${
          mood === 'celebrating'
            ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-700/60'
            : mood === 'disappointed'
            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-700/60'
            : 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-2">
          <span>{label}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">
            {mood === 'disappointed' ? 'Encouraging' : mood}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
          {message}
        </p>
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Chess — Custom SVG Vector Pieces & 6 Visual Board Themes
 */

import React from 'react';
import type { Color, PieceType } from '../utils/chessEngine';

export type BoardThemeId =
  | 'classic_wood'
  | 'modern_minimal'
  | 'dark_premium'
  | 'royal_gold'
  | 'midnight_blue'
  | 'nature_green';

export type PieceStyleId = 'staunton' | 'modern' | 'royal';

export interface ChessBoardTheme {
  id: BoardThemeId;
  name: string;
  subtitle: string;
  lightSquare: string;
  darkSquare: string;
  frameBg: string;
  frameBorder: string;
  coordLight: string;
  coordDark: string;
  selectedBg: string;
  lastMoveLight: string;
  lastMoveDark: string;
  checkBg: string;
  targetDot: string;
  targetRing: string;
}

export const CHESS_BOARD_THEMES: Record<BoardThemeId, ChessBoardTheme> = {
  classic_wood: {
    id: 'classic_wood',
    name: 'Classic Wood',
    subtitle: 'Birch & walnut tournament',
    lightSquare: '#ecd6b0',
    darkSquare: '#a9744f',
    frameBg: '#3e2517',
    frameBorder: '#6e472d',
    coordLight: '#7c4c2e',
    coordDark: '#f4e4cb',
    selectedBg: '#e2b643',
    lastMoveLight: '#e3cc6c',
    lastMoveDark: '#c09b3e',
    checkBg: '#d9383a',
    targetDot: 'rgba(20, 83, 45, 0.45)',
    targetRing: 'rgba(20, 83, 45, 0.72)'
  },
  modern_minimal: {
    id: 'modern_minimal',
    name: 'Modern Minimal',
    subtitle: 'Alabaster & architectural slate',
    lightSquare: '#f1f5f9',
    darkSquare: '#7c8ea3',
    frameBg: '#1e293b',
    frameBorder: '#475569',
    coordLight: '#475569',
    coordDark: '#e2e8f0',
    selectedBg: '#38bdf8',
    lastMoveLight: '#bae6fd',
    lastMoveDark: '#5b8fb9',
    checkBg: '#e11d48',
    targetDot: 'rgba(14, 116, 144, 0.48)',
    targetRing: 'rgba(6, 182, 212, 0.82)'
  },
  dark_premium: {
    id: 'dark_premium',
    name: 'Dark Premium',
    subtitle: 'Charcoal & brushed obsidian',
    lightSquare: '#4b5563',
    darkSquare: '#232834',
    frameBg: '#0b0f17',
    frameBorder: '#334155',
    coordLight: '#cbd5e1',
    coordDark: '#94a3b8',
    selectedBg: '#0ea5e9',
    lastMoveLight: '#336b87',
    lastMoveDark: '#1c4259',
    checkBg: '#be123c',
    targetDot: 'rgba(56, 189, 248, 0.58)',
    targetRing: 'rgba(56, 189, 248, 0.90)'
  },
  royal_gold: {
    id: 'royal_gold',
    name: 'Royal Gold',
    subtitle: 'Champagne marble & bronze',
    lightSquare: '#f3e7ce',
    darkSquare: '#8e6b2d',
    frameBg: '#271b09',
    frameBorder: '#a37b2c',
    coordLight: '#6b4d18',
    coordDark: '#f5e7c9',
    selectedBg: '#eab308',
    lastMoveLight: '#ead46b',
    lastMoveDark: '#b3942a',
    checkBg: '#dc2626',
    targetDot: 'rgba(120, 53, 15, 0.45)',
    targetRing: 'rgba(180, 83, 9, 0.85)'
  },
  midnight_blue: {
    id: 'midnight_blue',
    name: 'Midnight Blue',
    subtitle: 'Ice frost & deep sapphire',
    lightSquare: '#d9e4f1',
    darkSquare: '#395a82',
    frameBg: '#0e1b2e',
    frameBorder: '#28456b',
    coordLight: '#2c486b',
    coordDark: '#d0deef',
    selectedBg: '#22d3ee',
    lastMoveLight: '#a5d8ee',
    lastMoveDark: '#2e6f95',
    checkBg: '#e11d48',
    targetDot: 'rgba(8, 145, 178, 0.50)',
    targetRing: 'rgba(34, 211, 238, 0.85)'
  },
  nature_green: {
    id: 'nature_green',
    name: 'Nature Green',
    subtitle: 'Tournament sage & cedar',
    lightSquare: '#eaecd0',
    darkSquare: '#648d4e',
    frameBg: '#23361c',
    frameBorder: '#436535',
    coordLight: '#496e37',
    coordDark: '#eaecd0',
    selectedBg: '#facc15',
    lastMoveLight: '#dde26a',
    lastMoveDark: '#8fa83b',
    checkBg: '#dc2626',
    targetDot: 'rgba(20, 83, 45, 0.46)',
    targetRing: 'rgba(21, 128, 61, 0.85)'
  }
};

export const PIECE_STYLES: Array<{ id: PieceStyleId; label: string }> = [
  { id: 'staunton', label: 'Staunton' },
  { id: 'modern', label: 'Modern' },
  { id: 'royal', label: 'Royal' }
];

interface ChessPieceSvgProps {
  color: Color;
  type: PieceType;
  style?: PieceStyleId;
  className?: string;
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = ({
  color,
  type,
  style = 'staunton',
  className = 'w-[82%] h-[82%]'
}) => {
  const isWhite = color === 'w';
  const fill = isWhite
    ? style === 'royal'
      ? '#fef9ec'
      : '#f8fafc'
    : style === 'royal'
    ? '#211c19'
    : '#1a1f29';

  const secondaryFill = isWhite
    ? style === 'royal'
      ? '#e8d8b0'
      : '#dce3ec'
    : style === 'royal'
    ? '#42362b'
    : '#313947';

  const stroke = isWhite ? '#1e293b' : '#090d14';
  const detailStroke = isWhite ? '#334155' : 'rgba(226, 232, 240, 0.55)';
  const crownAccent = style === 'royal' ? '#f59e0b' : isWhite ? '#cbd5e1' : '#94a3b8';

  const shadowClass = isWhite
    ? 'drop-shadow-[0_2px_2px_rgba(15,23,42,0.45)]'
    : 'drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]';

  const strokeWidth = style === 'modern' ? 1.9 : 1.75;

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className} ${shadowClass} pointer-events-none select-none`}
      aria-hidden="true"
    >
      {type === 'p' && (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          {style === 'modern' ? (
            <>
              <circle cx="22.5" cy="14" r="5.5" fill={fill} />
              <path d="M17.5 21.5h10l2.8 11.5H14.7z" fill={fill} />
              <rect x="11.5" y="34" width="22" height="4.5" rx="2.2" fill={secondaryFill} />
            </>
          ) : (
            <>
              <circle cx="22.5" cy="13.5" r="5.2" fill={fill} />
              <path d="M16.5 21.2c2.5-1.2 9.5-1.2 12 0 1.4 4.2 3.1 8.8 5 12.8H11.5c1.9-4 3.6-8.6 5-12.8z" fill={fill} />
              <path d="M16.2 21.2h12.6" stroke={detailStroke} strokeWidth="1.4" />
              <rect x="10.5" y="34" width="24" height="4.8" rx="2" fill={secondaryFill} />
            </>
          )}
        </g>
      )}

      {type === 'r' && (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M12 10.5h4v3.2h3.8v-3.2h5.4v3.2H29v-3.2h4v6.8l-3 2.5v11.5l3 2.7H12l3-2.7V19.8l-3-2.5z"
            fill={fill}
          />
          <path d="M15 19.8h15" stroke={detailStroke} strokeWidth="1.3" />
          <path d="M15 31.3h15" stroke={detailStroke} strokeWidth="1.3" />
          {style === 'royal' && <rect x="19.5" y="22.8" width="6" height="5.5" rx="1" fill={crownAccent} stroke="none" opacity="0.7" />}
          <rect x="10" y="34" width="25" height="5" rx="1.8" fill={secondaryFill} />
        </g>
      )}

      {type === 'n' && (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M14.5 34c.6-5.2 2.4-8.8 5.2-11.2-2.6.6-5.2.9-7.1-.6-1.5-1.2-.6-3.7 1.3-5.2l5.4-4.5-.8-3.4c2.8.8 4.4 2 5.4 3.4 4.3.7 7.6 4.6 8.3 10.2.5 4.2-.7 8.2-2.4 11.3H14.5z"
            fill={fill}
          />
          <circle cx="19.2" cy="16.2" r="1.15" fill={detailStroke} stroke="none" />
          <path d="M26.5 14.5c2 2.8 2.8 7 2 12.2" fill="none" stroke={detailStroke} strokeWidth="1.35" />
          <rect x="10.5" y="34" width="24" height="5" rx="1.8" fill={secondaryFill} />
        </g>
      )}

      {type === 'b' && (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="8.5" r="2.3" fill={style === 'royal' ? crownAccent : fill} />
          <path
            d="M22.5 11.2c-5 3.6-7.6 8.3-6.6 13.7.7 3.6 2.8 6.4 3 9.1h7.2c.2-2.7 2.3-5.5 3-9.1 1-5.4-1.6-10.1-6.6-13.7z"
            fill={fill}
          />
          {style !== 'modern' && (
            <>
              <path d="M22.5 16.5v6.2M19.4 19.6h6.2" stroke={detailStroke} strokeWidth="1.5" />
              <path d="M16.5 29.8c3.6-1.4 8.4-1.4 12 0" fill="none" stroke={detailStroke} strokeWidth="1.3" />
            </>
          )}
          <path d="M11 35.2c4.5-1.5 18.5-1.5 23 0l-1.5 3.5h-20z" fill={secondaryFill} />
        </g>
      )}

      {type === 'q' && (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9.5" cy="14" r="1.9" fill={style === 'royal' ? crownAccent : fill} />
          <circle cx="15.8" cy="10.5" r="1.9" fill={style === 'royal' ? crownAccent : fill} />
          <circle cx="22.5" cy="9" r="2.1" fill={style === 'royal' ? crownAccent : fill} />
          <circle cx="29.2" cy="10.5" r="1.9" fill={style === 'royal' ? crownAccent : fill} />
          <circle cx="35.5" cy="14" r="1.9" fill={style === 'royal' ? crownAccent : fill} />
          <path
            d="M10.2 16l4.6 12.5h15.4L34.8 16l-5.6 7.4L22.5 12l-6.7 11.4z"
            fill={fill}
          />
          <path d="M13.5 30.2c5-1.5 13-1.5 18 0l-.8 3.8H14.3z" fill={secondaryFill} />
          <rect x="11" y="34" width="23" height="4.8" rx="1.8" fill={secondaryFill} />
        </g>
      )}

      {type === 'k' && (
        <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 6.5v6.5M19.3 9.4h6.4" stroke={style === 'royal' ? crownAccent : stroke} strokeWidth="2.2" />
          <path
            d="M22.5 14c-3.8 0-8.8 3.1-9.6 7.8-.7 4.2 1.8 8.3 4.2 12.2h10.8c2.4-3.9 4.9-8 4.2-12.2-.8-4.7-5.8-7.8-9.6-7.8z"
            fill={fill}
          />
          <path d="M22.5 14.5v13.5" stroke={detailStroke} strokeWidth="1.35" />
          <path d="M15.6 29.2c4.4-1.6 9.4-1.6 13.8 0" fill="none" stroke={detailStroke} strokeWidth="1.4" />
          <rect x="11" y="34" width="23" height="4.8" rx="1.8" fill={secondaryFill} />
        </g>
      )}
    </svg>
  );
};

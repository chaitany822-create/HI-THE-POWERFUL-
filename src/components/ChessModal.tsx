/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Chess — Premium Responsive Multi-Theme 8x8 Chess Experience
 * Preserves full legal chess rules (castling, en passant, 4-piece promotion,
 * checkmate, stalemate, 50-move, threefold repetition, insufficient material, SAN)
 * with Player vs Computer (Minimax Alpha-Beta) & Player vs Player (Local),
 * Custom SVG Pieces, 6 Visual Themes, Chess Clock, Captured Pieces & Material Delta.
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  RotateCcw,
  ArrowUpDown,
  Volume2,
  VolumeX,
  Undo2,
  Trophy,
  Play,
  SlidersHorizontal,
  Users,
  Cpu,
  Clock,
  Plus,
  Handshake
} from 'lucide-react';
import {
  Color,
  ChessState,
  ChessMove,
  Difficulty,
  PromotionPieceType,
  createInitialState,
  generateLegalMoves,
  applyMoveRaw,
  formatMoveSan,
  isInCheck,
  evaluateGameOutcome,
  getPositionKey,
  computeCapturedAndMaterial,
  pickBotMove,
  squareToAlg
} from '../utils/chessEngine';
import {
  BoardThemeId,
  PieceStyleId,
  CHESS_BOARD_THEMES,
  PIECE_STYLES,
  ChessPieceSvg
} from './ChessPieces';

type GamePhase = 'TITLE' | 'PLAYING' | 'GAME_OVER';
type GameMode = 'pvc' | 'pvp';

interface TimePreset {
  id: string;
  label: string;
  baseSeconds: number;
  incrementSeconds: number;
}

const TIME_PRESETS: TimePreset[] = [
  { id: 'untimed', label: 'Untimed', baseSeconds: 0, incrementSeconds: 0 },
  { id: 'blitz_3', label: '3 min', baseSeconds: 180, incrementSeconds: 0 },
  { id: 'blitz_5', label: '5 min', baseSeconds: 300, incrementSeconds: 0 },
  { id: 'rapid_10', label: '10 min', baseSeconds: 600, incrementSeconds: 0 },
  { id: 'classical_15_10', label: '15 + 10s', baseSeconds: 900, incrementSeconds: 10 }
];

const CHESS_PREFS_KEY = 'hi_chess_visual_prefs_v1';

interface ChessPrefs {
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  soundEnabled: boolean;
}

function loadPrefs(): ChessPrefs {
  try {
    const raw = localStorage.getItem(CHESS_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        themeId: parsed.themeId && CHESS_BOARD_THEMES[parsed.themeId as BoardThemeId] ? parsed.themeId : 'classic_wood',
        pieceStyle: parsed.pieceStyle === 'modern' || parsed.pieceStyle === 'royal' ? parsed.pieceStyle : 'staunton',
        soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true
      };
    }
  } catch {}
  return { themeId: 'classic_wood', pieceStyle: 'staunton', soundEnabled: true };
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface HistorySnapshot {
  state: ChessState;
  san: string;
  lastMove: [number, number, number, number];
  wasCapture: boolean;
  positionKeyAfter: string;
  clocksBefore: { w: number; b: number };
}

interface ChessModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChessModal: React.FC<ChessModalProps> = ({ isOpen, onClose }) => {
  const initialPrefs = useMemo(loadPrefs, []);
  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [mode, setMode] = useState<GameMode>('pvc');
  const [difficulty, setDifficulty] = useState<Difficulty>('tactical');
  const [humanSide, setHumanSide] = useState<Color>('w');
  const [timePresetId, setTimePresetId] = useState<string>('rapid_10');

  const [themeId, setThemeId] = useState<BoardThemeId>(initialPrefs.themeId);
  const [pieceStyle, setPieceStyle] = useState<PieceStyleId>(initialPrefs.pieceStyle);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPrefs.soundEnabled);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);

  const [gameState, setGameState] = useState<ChessState>(() => createInitialState());
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [positionCounts, setPositionCounts] = useState<Record<string, number>>(() => {
    const s = createInitialState();
    return { [getPositionKey(s)]: 1 };
  });

  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [lastMove, setLastMove] = useState<[number, number, number, number] | null>(null);
  const [lastMoveCaptureSquare, setLastMoveCaptureSquare] = useState<[number, number] | null>(null);
  const [moveSeq, setMoveSeq] = useState(0);

  const [pendingPromotion, setPendingPromotion] = useState<{
    from: [number, number];
    to: [number, number];
    options: ChessMove[];
  } | null>(null);

  const [flipped, setFlipped] = useState(false);
  const [outcomeText, setOutcomeText] = useState<string>('');
  const [outcomeWinner, setOutcomeWinner] = useState<Color | 'draw' | null>(null);
  const [botThinking, setBotThinking] = useState(false);

  const [clocks, setClocks] = useState<{ w: number; b: number }>({ w: 600, b: 600 });

  const audioCtxRef = useRef<AudioContext | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const moveLogRef = useRef<HTMLDivElement | null>(null);

  const activeTheme = CHESS_BOARD_THEMES[themeId];
  const activePreset = TIME_PRESETS.find((p) => p.id === timePresetId) || TIME_PRESETS[3];
  const botSide: Color = humanSide === 'w' ? 'b' : 'w';
  const isHumanTurn =
    phase === 'PLAYING' &&
    !pendingPromotion &&
    (mode === 'pvp' || gameState.turn === humanSide);

  useEffect(() => {
    try {
      localStorage.setItem(
        CHESS_PREFS_KEY,
        JSON.stringify({ themeId, pieceStyle, soundEnabled })
      );
    } catch {}
  }, [themeId, pieceStyle, soundEnabled]);

  const playTone = useCallback(
    (kind: 'move' | 'capture' | 'castle' | 'check' | 'end') => {
      if (!soundEnabled) return;
      try {
        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === 'capture' ? 'triangle' : kind === 'castle' ? 'square' : 'sine';
        osc.frequency.setValueAtTime(
          kind === 'end'
            ? 587
            : kind === 'check'
            ? 540
            : kind === 'castle'
            ? 320
            : kind === 'capture'
            ? 240
            : 370,
          now
        );
        if (kind === 'move' || kind === 'capture') {
          osc.frequency.exponentialRampToValueAtTime(kind === 'capture' ? 110 : 210, now + 0.08);
        }
        gain.gain.setValueAtTime(0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'end' ? 0.38 : 0.11));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + (kind === 'end' ? 0.4 : 0.12));
      } catch {}
    },
    [soundEnabled]
  );

  // Clean up timers when modal closes
  useEffect(() => {
    if (!isOpen && botTimerRef.current) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
      setBotThinking(false);
    }
    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
      }
    };
  }, [isOpen]);

  // Real Game Clock countdown during active play
  useEffect(() => {
    if (!isOpen || phase !== 'PLAYING' || activePreset.baseSeconds === 0) return;
    const interval = window.setInterval(() => {
      setClocks((prev) => {
        const side = gameState.turn;
        const remaining = prev[side] - 1;
        if (remaining <= 0) {
          const winner: Color = side === 'w' ? 'b' : 'w';
          setOutcomeWinner(winner);
          setOutcomeText(
            `Time Out — ${winner === 'w' ? 'White' : 'Black'} wins on time`
          );
          setPhase('GAME_OVER');
          playTone('end');
          return { ...prev, [side]: 0 };
        }
        return { ...prev, [side]: remaining };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, phase, activePreset.baseSeconds, gameState.turn, playTone]);

  // Auto-scroll move history to latest move
  useEffect(() => {
    if (moveLogRef.current) {
      moveLogRef.current.scrollTop = moveLogRef.current.scrollHeight;
    }
  }, [history.length]);

  const commitMove = useCallback(
    (mv: ChessMove, fromState: ChessState, legalForState?: ChessMove[]) => {
      const next = applyMoveRaw(fromState, mv);
      const san = formatMoveSan(fromState, mv, next, legalForState);
      const nextKey = getPositionKey(next);
      const nextCounts = {
        ...positionCounts,
        [nextKey]: (positionCounts[nextKey] || 0) + 1
      };

      const prevClocks = { ...clocks };
      if (activePreset.baseSeconds > 0 && activePreset.incrementSeconds > 0) {
        setClocks((c) => ({
          ...c,
          [fromState.turn]: c[fromState.turn] + activePreset.incrementSeconds
        }));
      }

      const wasCapture = Boolean(mv.captured || mv.isEnPassant);
      const moveCoords: [number, number, number, number] = [
        mv.from[0],
        mv.from[1],
        mv.to[0],
        mv.to[1]
      ];

      setHistory((prev) => [
        ...prev,
        {
          state: fromState,
          san,
          lastMove: moveCoords,
          wasCapture,
          positionKeyAfter: nextKey,
          clocksBefore: prevClocks
        }
      ]);
      setPositionCounts(nextCounts);
      setGameState(next);
      setSelected(null);
      setPendingPromotion(null);
      setLastMove(moveCoords);
      setLastMoveCaptureSquare(wasCapture ? [mv.to[0], mv.to[1]] : null);
      setMoveSeq((s) => s + 1);

      const outcome = evaluateGameOutcome(next, nextCounts);
      if (outcome.status === 'checkmate') {
        const winnerLabel =
          mode === 'pvc'
            ? outcome.winner === humanSide
              ? 'You Win!'
              : 'HI Wins!'
            : outcome.winner === 'w'
            ? 'White Wins!'
            : 'Black Wins!';
        setOutcomeWinner(outcome.winner);
        setOutcomeText(`Checkmate — ${winnerLabel}`);
        setPhase('GAME_OVER');
        playTone('end');
      } else if (outcome.status === 'draw') {
        setOutcomeWinner('draw');
        setOutcomeText(outcome.reason);
        setPhase('GAME_OVER');
        playTone('end');
      } else if (isInCheck(next.board, next.turn)) {
        playTone('check');
      } else if (mv.isCastle) {
        playTone('castle');
      } else if (wasCapture) {
        playTone('capture');
      } else {
        playTone('move');
      }
    },
    [positionCounts, clocks, activePreset, mode, humanSide, playTone]
  );

  const startFreshGame = useCallback(
    (overrideSide?: Color, overrideMode?: GameMode) => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
      const fresh = createInitialState();
      const targetSide = overrideSide || humanSide;
      const targetMode = overrideMode || mode;
      setGameState(fresh);
      setHistory([]);
      setPositionCounts({ [getPositionKey(fresh)]: 1 });
      setSelected(null);
      setPendingPromotion(null);
      setLastMove(null);
      setLastMoveCaptureSquare(null);
      setOutcomeText('');
      setOutcomeWinner(null);
      setBotThinking(false);
      setShowSettingsDrawer(false);
      setFlipped(targetMode === 'pvc' && targetSide === 'b');
      setClocks({
        w: activePreset.baseSeconds,
        b: activePreset.baseSeconds
      });
      setPhase('PLAYING');
    },
    [humanSide, mode, activePreset.baseSeconds]
  );

  // Trigger HI Bot response automatically when it's computer's turn
  useEffect(() => {
    if (!isOpen || phase !== 'PLAYING' || mode !== 'pvc' || gameState.turn !== botSide) return;
    setBotThinking(true);
    botTimerRef.current = window.setTimeout(() => {
      const botMv = pickBotMove(gameState, difficulty);
      setBotThinking(false);
      if (!botMv) {
        const outcome = evaluateGameOutcome(gameState, positionCounts);
        if (outcome.status !== 'playing') {
          setOutcomeWinner(outcome.status === 'checkmate' ? outcome.winner : 'draw');
          setOutcomeText(outcome.reason);
          setPhase('GAME_OVER');
          playTone('end');
        }
        return;
      }
      commitMove(botMv, gameState);
    }, 360);

    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
  }, [isOpen, phase, mode, gameState, botSide, difficulty, positionCounts, commitMove, playTone]);

  const legalMovesForTurn = useMemo(
    () => (phase === 'PLAYING' ? generateLegalMoves(gameState) : []),
    [phase, gameState]
  );

  const selectedTargets = useMemo(
    () =>
      selected && isHumanTurn
        ? legalMovesForTurn.filter((m) => m.from[0] === selected[0] && m.from[1] === selected[1])
        : [],
    [selected, isHumanTurn, legalMovesForTurn]
  );

  const materialStats = useMemo(() => computeCapturedAndMaterial(gameState.board), [gameState.board]);

  if (!isOpen) return null;

  const handleSquareTap = (r: number, c: number) => {
    if (!isHumanTurn || botThinking) return;

    if (selected) {
      const matchingMoves = selectedTargets.filter((m) => m.to[0] === r && m.to[1] === c);
      if (matchingMoves.length > 0) {
        if (matchingMoves.length > 1 && matchingMoves.some((m) => m.promotion)) {
          setPendingPromotion({
            from: selected,
            to: [r, c],
            options: matchingMoves
          });
          return;
        }
        commitMove(matchingMoves[0], gameState, legalMovesForTurn);
        return;
      }
    }

    const piece = gameState.board[r][c];
    if (piece && piece.color === gameState.turn) {
      if (selected && selected[0] === r && selected[1] === c) {
        setSelected(null);
      } else {
        setSelected([r, c]);
      }
    } else {
      setSelected(null);
    }
  };

  const handleChoosePromotion = (promoType: PromotionPieceType) => {
    if (!pendingPromotion) return;
    const chosen =
      pendingPromotion.options.find((m) => m.promotion === promoType) ||
      pendingPromotion.options[0];
    if (chosen) {
      commitMove(chosen, gameState, legalMovesForTurn);
    }
  };

  const handleUndo = () => {
    if (botThinking || history.length === 0) return;
    const stepsBack =
      mode === 'pvp'
        ? 1
        : gameState.turn === humanSide && history.length >= 2
        ? 2
        : 1;
    const targetIdx = Math.max(0, history.length - stepsBack);
    const snap = history[targetIdx];
    const nextHist = history.slice(0, targetIdx);

    const rebuiltCounts: Record<string, number> = {
      [getPositionKey(createInitialState())]: 1
    };
    for (const h of nextHist) {
      rebuiltCounts[h.positionKeyAfter] = (rebuiltCounts[h.positionKeyAfter] || 0) + 1;
    }

    setGameState(snap.state);
    setHistory(nextHist);
    setPositionCounts(rebuiltCounts);
    setSelected(null);
    setPendingPromotion(null);
    setLastMove(nextHist.length > 0 ? nextHist[nextHist.length - 1].lastMove : null);
    setLastMoveCaptureSquare(null);
    setClocks(snap.clocksBefore);
    setPhase('PLAYING');
    setOutcomeText('');
    setOutcomeWinner(null);
  };

  const handleResignOrDraw = () => {
    if (phase !== 'PLAYING' || botThinking) return;
    if (mode === 'pvp') {
      const resigning = gameState.turn;
      const winner: Color = resigning === 'w' ? 'b' : 'w';
      setOutcomeWinner(winner);
      setOutcomeText(`${resigning === 'w' ? 'White' : 'Black'} resigned — ${winner === 'w' ? 'White' : 'Black'} wins`);
    } else {
      setOutcomeWinner(botSide);
      setOutcomeText('You resigned — HI Wins');
    }
    setPhase('GAME_OVER');
    playTone('end');
  };

  const inCheckSide: Color | null =
    isInCheck(gameState.board, 'w') ? 'w' : isInCheck(gameState.board, 'b') ? 'b' : null;

  const rowOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';

  const getPlayerLabel = (c: Color) => {
    if (mode === 'pvp') return c === 'w' ? 'Player 1 (White)' : 'Player 2 (Black)';
    if (c === humanSide) return `You (${c === 'w' ? 'White' : 'Black'})`;
    return `HI ${difficulty === 'tactical' ? 'Tactician' : 'Casual'} (${c === 'w' ? 'White' : 'Black'})`;
  };

  const renderPlayerCard = (sideColor: Color) => {
    const isActiveTurn = phase === 'PLAYING' && gameState.turn === sideColor;
    const isThinking = isActiveTurn && mode === 'pvc' && sideColor === botSide && botThinking;
    const captured =
      sideColor === 'w' ? materialStats.capturedByWhite : materialStats.capturedByBlack;
    const advantage =
      sideColor === 'w' ? materialStats.advantageWhite : -materialStats.advantageWhite;
    const clockSecs = clocks[sideColor];
    const isLowTime = activePreset.baseSeconds > 0 && clockSecs <= 30 && clockSecs > 0;

    return (
      <div
        className={`w-full max-w-[480px] rounded-xl px-3 py-2 border transition-colors flex items-center justify-between gap-2 ${
          isActiveTurn
            ? 'bg-cyan-500/10 border-cyan-500/50 dark:bg-cyan-500/10'
            : 'bg-slate-50/90 dark:bg-slate-900/75 border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              sideColor === 'w'
                ? 'bg-slate-100 border-slate-300'
                : 'bg-slate-900 border-slate-700'
            }`}
          >
            <ChessPieceSvg color={sideColor} type="k" style={pieceStyle} className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {getPlayerLabel(sideColor)}
              </span>
              {isActiveTurn && (
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isThinking ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500'
                  }`}
                />
              )}
            </div>
            <div className="flex items-center gap-1 min-h-[16px] flex-wrap">
              {captured.slice(0, 12).map((pType, i) => (
                <ChessPieceSvg
                  key={`${sideColor}-cap-${i}`}
                  color={sideColor === 'w' ? 'b' : 'w'}
                  type={pType}
                  style={pieceStyle}
                  className="w-3.5 h-3.5"
                />
              ))}
              {advantage > 0 && (
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums ml-1">
                  +{advantage}
                </span>
              )}
              {captured.length === 0 && advantage <= 0 && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isThinking ? 'Calculating move…' : isActiveTurn ? 'Turn active' : 'Waiting'}
                </span>
              )}
            </div>
          </div>
        </div>

        {activePreset.baseSeconds > 0 && (
          <div
            className={`px-2.5 py-1 rounded-lg font-mono text-xs sm:text-sm font-bold tabular-nums shrink-0 border ${
              isLowTime && isActiveTurn
                ? 'bg-rose-500/20 border-rose-500/60 text-rose-500'
                : isActiveTurn
                ? 'bg-slate-900 text-white border-cyan-500/50 dark:bg-slate-950'
                : 'bg-white dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
            }`}
          >
            {formatClock(clockSecs)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto overflow-x-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="HI Chess"
    >
      <div className="w-full max-w-5xl bg-white dark:bg-[#090e1a] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[96dvh]">
        {/* Top Bar HUD */}
        <div className="px-3 sm:px-5 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: activeTheme.frameBg,
                borderColor: activeTheme.frameBorder
              }}
            >
              <ChessPieceSvg color="w" type="n" style={pieceStyle} className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                  HI Chess
                </h2>
                <span className="hidden sm:inline text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  · {activeTheme.name}
                </span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                {phase === 'TITLE'
                  ? 'Full Legal 8×8 · Castling · En Passant · Promotion · Clock'
                  : phase === 'GAME_OVER'
                  ? outcomeText
                  : botThinking
                  ? 'HI Engine Calculating…'
                  : inCheckSide
                  ? `${inCheckSide === 'w' ? 'White' : 'Black'} King is in Check!`
                  : `Move ${gameState.fullMoves} · ${gameState.turn === 'w' ? 'White' : 'Black'} to move`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {phase !== 'TITLE' && (
              <button
                type="button"
                onClick={() => setShowSettingsDrawer((s) => !s)}
                className={`min-w-[40px] min-h-[40px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  showSettingsDrawer
                    ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-600 dark:text-cyan-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                aria-label="Chess Settings and Themes"
                title="Themes & Settings"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline whitespace-nowrap">Themes</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label={soundEnabled ? 'Mute chess audio' : 'Enable chess audio'}
              title={soundEnabled ? 'Sound On' : 'Muted'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Close Chess"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {phase === 'TITLE' ? (
            <div className="max-w-2xl mx-auto py-3 sm:py-6 space-y-6">
              {/* Hero */}
              <div className="text-center space-y-3">
                <div
                  className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center border-2 shadow-xl"
                  style={{
                    backgroundColor: activeTheme.frameBg,
                    borderColor: activeTheme.frameBorder
                  }}
                >
                  <ChessPieceSvg color="w" type="k" style={pieceStyle} className="w-11 h-11" />
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  HI Tactical Chess Studio
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                  Play Player vs Computer or Local 2-Player Chess with official FIDE move validation, promotion choices, clock timers, and customizable board themes.
                </p>
              </div>

              {/* Match Setup Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Mode & AI */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">
                      Game Mode
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setMode('pvc')}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          mode === 'pvc'
                            ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Cpu className="w-3.5 h-3.5" />
                        <span>vs Computer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('pvp')}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          mode === 'pvp'
                            ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>2 Players</span>
                      </button>
                    </div>
                  </div>

                  {mode === 'pvc' && (
                    <>
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">
                          Engine Strength
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(['casual', 'tactical'] as Difficulty[]).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setDifficulty(d)}
                              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                difficulty === d
                                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {d === 'casual' ? 'Casual' : 'Tactical'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">
                          Play As
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(['w', 'b'] as Color[]).map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setHumanSide(c)}
                              className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                                humanSide === c
                                  ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              <ChessPieceSvg color={c} type="k" style={pieceStyle} className="w-5 h-5" />
                              <span>{c === 'w' ? 'White' : 'Black'}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Time Control</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {TIME_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setTimePresetId(preset.id)}
                          className={`min-h-[38px] px-2.5 py-1 rounded-lg border text-xs font-mono cursor-pointer whitespace-nowrap ${
                            timePresetId === preset.id
                              ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300 font-bold'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Theme & Piece Style Selector */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">
                      Board Theme (6 Themes)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(Object.values(CHESS_BOARD_THEMES)).map((th) => {
                        const selectedTheme = themeId === th.id;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => setThemeId(th.id)}
                            className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                              selectedTheme
                                ? 'border-cyan-500 bg-cyan-500/10'
                                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <span className="w-6 h-6 rounded-md overflow-hidden grid grid-cols-2 grid-rows-2 border border-black/20 shrink-0">
                              <span style={{ backgroundColor: th.lightSquare }} />
                              <span style={{ backgroundColor: th.darkSquare }} />
                              <span style={{ backgroundColor: th.darkSquare }} />
                              <span style={{ backgroundColor: th.lightSquare }} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {th.name}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">
                      Piece Style (Vector SVG)
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {PIECE_STYLES.map((ps) => (
                        <button
                          key={ps.id}
                          type="button"
                          onClick={() => setPieceStyle(ps.id)}
                          className={`min-h-[44px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                            pieceStyle === ps.id
                              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <ChessPieceSvg color="w" type="q" style={ps.id} className="w-5 h-5" />
                          <span className="text-[11px] font-medium">{ps.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => startFreshGame()}
                  className="min-h-[48px] px-8 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-emerald-600/25 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Chess Match</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Player Cards + 8x8 Board + Controls */}
              <div className="lg:col-span-7 flex flex-col items-center space-y-2.5">
                {renderPlayerCard(topColor)}

                {/* 8x8 Chess Board */}
                <div
                  className="relative w-full max-w-[480px] p-1.5 sm:p-2 rounded-2xl shadow-2xl border-2 select-none"
                  style={{
                    backgroundColor: activeTheme.frameBg,
                    borderColor: activeTheme.frameBorder
                  }}
                >
                  <div
                    className="w-full aspect-square rounded-lg overflow-hidden grid grid-cols-8 grid-rows-8"
                    role="grid"
                    aria-label="Chessboard"
                  >
                    {rowOrder.map((r, visualRowIdx) =>
                      colOrder.map((c, visualColIdx) => {
                        const isLight = (r + c) % 2 === 0;
                        const piece = gameState.board[r][c];
                        const isSel = selected?.[0] === r && selected?.[1] === c;
                        const isTarget = selectedTargets.some(
                          (m) => m.to[0] === r && m.to[1] === c
                        );
                        const isLastFrom =
                          lastMove && lastMove[0] === r && lastMove[1] === c;
                        const isLastTo =
                          lastMove && lastMove[2] === r && lastMove[3] === c;
                        const isKingCheck =
                          piece?.type === 'k' && piece.color === inCheckSide;
                        const showCaptureBurst =
                          lastMoveCaptureSquare &&
                          lastMoveCaptureSquare[0] === r &&
                          lastMoveCaptureSquare[1] === c;

                        let squareBg = isLight
                          ? activeTheme.lightSquare
                          : activeTheme.darkSquare;
                        if (isKingCheck) squareBg = activeTheme.checkBg;
                        else if (isSel) squareBg = activeTheme.selectedBg;
                        else if (isLastFrom || isLastTo) {
                          squareBg = isLight
                            ? activeTheme.lastMoveLight
                            : activeTheme.lastMoveDark;
                        }

                        const coordColor = isLight
                          ? activeTheme.coordLight
                          : activeTheme.coordDark;

                        const showRankLabel = visualColIdx === 0;
                        const showFileLabel = visualRowIdx === 7;

                        return (
                          <button
                            key={`${r}-${c}`}
                            type="button"
                            onClick={() => handleSquareTap(r, c)}
                            style={{ backgroundColor: squareBg }}
                            aria-label={`${squareToAlg(r, c)}${
                              piece
                                ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}`
                                : ''
                            }`}
                            className="relative flex items-center justify-center transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                          >
                            {showRankLabel && (
                              <span
                                style={{ color: coordColor }}
                                className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none pointer-events-none opacity-85"
                              >
                                {8 - r}
                              </span>
                            )}
                            {showFileLabel && (
                              <span
                                style={{ color: coordColor }}
                                className="absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none pointer-events-none opacity-85"
                              >
                                {'abcdefgh'[c]}
                              </span>
                            )}

                            {isKingCheck && (
                              <span
                                aria-hidden="true"
                                className="chess-check-pulse absolute inset-1 rounded-full border-2 border-white/80 pointer-events-none"
                              />
                            )}

                            {showCaptureBurst && (
                              <span
                                key={`cap-${moveSeq}`}
                                aria-hidden="true"
                                className="chess-capture-pulse absolute inset-1 rounded-full border-2 border-amber-300 pointer-events-none"
                              />
                            )}

                            {piece && (
                              <span
                                key={isLastTo ? `mv-${moveSeq}` : `sq-${r}-${c}`}
                                className={`w-full h-full flex items-center justify-center ${
                                  isLastTo ? 'chess-piece-settle' : ''
                                } ${isSel ? 'scale-105 -translate-y-0.5 transition-transform duration-150' : ''}`}
                              >
                                <ChessPieceSvg
                                  color={piece.color}
                                  type={piece.type}
                                  style={pieceStyle}
                                />
                              </span>
                            )}

                            {isTarget && (
                              <span
                                style={{
                                  backgroundColor: piece ? 'transparent' : activeTheme.targetDot,
                                  borderColor: piece ? activeTheme.targetRing : 'transparent'
                                }}
                                className={`absolute rounded-full pointer-events-none ${
                                  piece ? 'inset-1 border-[3px]' : 'w-[28%] h-[28%]'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Pawn Promotion Chooser Overlay */}
                  {pendingPromotion && (
                    <div
                      className="absolute inset-0 z-20 bg-slate-950/70 backdrop-blur-sm rounded-2xl flex items-center justify-center p-4"
                      role="dialog"
                      aria-label="Choose pawn promotion piece"
                    >
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-2xl text-center space-y-3 max-w-xs w-full">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                          Promote Pawn To
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {(['q', 'r', 'b', 'n'] as PromotionPieceType[]).map((pt) => (
                            <button
                              key={pt}
                              type="button"
                              onClick={() => handleChoosePromotion(pt)}
                              aria-label={`Promote to ${pt.toUpperCase()}`}
                              className="min-h-[56px] p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-cyan-500 hover:bg-cyan-500/15 flex flex-col items-center justify-center gap-1 cursor-pointer"
                            >
                              <ChessPieceSvg
                                color={gameState.turn}
                                type={pt}
                                style={pieceStyle}
                                className="w-8 h-8"
                              />
                              <span className="text-[10px] font-mono font-bold uppercase text-slate-600 dark:text-slate-300">
                                {pt}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {renderPlayerCard(bottomColor)}

                {/* Action Controls */}
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2 w-full max-w-[480px]">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={history.length === 0 || botThinking}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>Flip</span>
                  </button>
                  {phase === 'PLAYING' && (
                    <button
                      type="button"
                      onClick={handleResignOrDraw}
                      disabled={botThinking}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Handshake className="w-3.5 h-3.5" />
                      <span>Resign</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startFreshGame()}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{phase === 'GAME_OVER' ? 'Play Again' : 'Restart'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhase('TITLE')}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 text-xs font-semibold hover:bg-cyan-500/20 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Game</span>
                  </button>
                </div>
              </div>

              {/* RIGHT: Settings Drawer, Game Result Banner, Move Notation */}
              <div className="lg:col-span-5 space-y-3.5">
                {phase === 'GAME_OVER' && (
                  <div
                    className={`p-4 rounded-2xl border space-y-3 ${
                      outcomeWinner === 'draw'
                        ? 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                        : 'bg-emerald-500/10 border-emerald-500/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Trophy
                          className={`w-6 h-6 shrink-0 ${
                            outcomeWinner === 'draw' ? 'text-slate-500' : 'text-amber-500'
                          }`}
                        />
                        <div>
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {outcomeText}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {history.length} half-moves · {activeTheme.name}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => startFreshGame()}
                        className="min-h-[40px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Rematch
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhase('TITLE')}
                        className="min-h-[40px] px-4 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        Change Setup
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Theme & Piece Switcher */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      Board Theme &amp; Pieces
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSettingsDrawer((s) => !s)}
                      className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                    >
                      {showSettingsDrawer ? 'Compact' : 'Customize'}
                    </button>
                  </div>

                  <div className="grid grid-cols-6 gap-1.5">
                    {Object.values(CHESS_BOARD_THEMES).map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setThemeId(th.id)}
                        title={th.name}
                        aria-label={`Select ${th.name} theme`}
                        className={`h-8 rounded-lg overflow-hidden grid grid-cols-2 grid-rows-2 border-2 cursor-pointer transition-transform ${
                          themeId === th.id
                            ? 'border-cyan-400 scale-105 shadow-md'
                            : 'border-slate-300 dark:border-slate-700 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <span style={{ backgroundColor: th.lightSquare }} />
                        <span style={{ backgroundColor: th.darkSquare }} />
                        <span style={{ backgroundColor: th.darkSquare }} />
                        <span style={{ backgroundColor: th.lightSquare }} />
                      </button>
                    ))}
                  </div>

                  {showSettingsDrawer && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Active: <strong className="text-slate-800 dark:text-slate-200">{activeTheme.name}</strong> — {activeTheme.subtitle}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {PIECE_STYLES.map((ps) => (
                          <button
                            key={ps.id}
                            type="button"
                            onClick={() => setPieceStyle(ps.id)}
                            className={`min-h-[36px] px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                              pieceStyle === ps.id
                                ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            <ChessPieceSvg color="w" type="n" style={ps.id} className="w-4 h-4" />
                            <span>{ps.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Move History */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Move History
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {mode === 'pvp' ? '2P Local' : `vs HI (${difficulty})`} · Ply {history.length}
                    </span>
                  </div>
                  <div
                    ref={moveLogRef}
                    className="mt-2 max-h-60 overflow-y-auto font-mono text-xs tabular-nums space-y-1 pr-1"
                  >
                    {history.length === 0 ? (
                      <div className="text-slate-500 py-5 text-center">
                        Select a White piece to play the opening move.
                      </div>
                    ) : (
                      Array.from({ length: Math.ceil(history.length / 2) }).map((_, pairIdx) => {
                        const w = history[pairIdx * 2];
                        const b = history[pairIdx * 2 + 1];
                        const isLatestW = pairIdx * 2 === history.length - 1;
                        const isLatestB = pairIdx * 2 + 1 === history.length - 1;
                        return (
                          <div
                            key={pairIdx}
                            className="grid grid-cols-12 px-2 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800/60"
                          >
                            <span className="col-span-2 text-slate-500">{pairIdx + 1}.</span>
                            <span
                              className={`col-span-5 px-1 rounded ${
                                isLatestW
                                  ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-bold'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {w?.san}
                            </span>
                            <span
                              className={`col-span-5 px-1 rounded ${
                                isLatestB
                                  ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-bold'
                                  : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {b?.san || ''}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

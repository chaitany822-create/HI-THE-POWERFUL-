/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Chess — Complete Pure 8x8 Rules & Minimax Alpha-Beta Engine
 * Zero external dependencies; designed for deterministic UI execution and automated verification.
 */

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPieceType = 'q' | 'r' | 'b' | 'n';
export type SquarePiece = { color: Color; type: PieceType } | null;

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessState {
  board: SquarePiece[][];
  turn: Color;
  castling: CastlingRights;
  enPassant: [number, number] | null;
  halfMoves: number;
  fullMoves: number;
}

export interface ChessMove {
  from: [number, number];
  to: [number, number];
  promotion?: PromotionPieceType;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
  captured?: SquarePiece;
  san?: string;
}

export type Difficulty = 'casual' | 'tactical';

export type GameOutcome =
  | { status: 'playing' }
  | { status: 'checkmate'; winner: Color; reason: string }
  | { status: 'draw'; reason: string };

export const PIECE_VALUE: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000
};

export const DISPLAY_PIECE_VALUE: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0
};

const CENTER_BONUS = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 8, 8, 8, 8, 8, 8, 5],
  [4, 8, 14, 18, 18, 14, 8, 4],
  [4, 8, 16, 24, 24, 16, 8, 4],
  [4, 8, 16, 24, 24, 16, 8, 4],
  [4, 8, 14, 18, 18, 14, 8, 4],
  [5, 8, 8, 8, 8, 8, 8, 5],
  [0, 0, 0, 0, 0, 0, 0, 0]
];

const KNIGHT_BONUS = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 5, 5, 0, 0, -10],
  [-10, 5, 12, 16, 16, 12, 5, -10],
  [-10, 5, 16, 22, 22, 16, 5, -10],
  [-10, 5, 16, 22, 22, 16, 5, -10],
  [-10, 5, 12, 16, 16, 12, 5, -10],
  [-10, 0, 0, 5, 5, 0, 0, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20]
];

export function createInitialState(): ChessState {
  const back: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: SquarePiece[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: back[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: back[c] };
  }
  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfMoves: 0,
    fullMoves: 1
  };
}

export function createEmptyBoard(): SquarePiece[][] {
  return Array.from({ length: 8 }, () => Array(8).fill(null));
}

export function cloneBoard(board: SquarePiece[][]): SquarePiece[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function squareToAlg(r: number, c: number): string {
  return `${'abcdefgh'[c]}${8 - r}`;
}

export function isSquareAttacked(
  board: SquarePiece[][],
  targetR: number,
  targetC: number,
  byColor: Color
): boolean {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  const knightSteps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1]
  ];
  for (const [dr, dc] of knightSteps) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function findKing(board: SquarePiece[][], color: Color): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') return [r, c];
    }
  }
  return null;
}

export function isInCheck(board: SquarePiece[][], color: Color): boolean {
  const k = findKing(board, color);
  if (!k) return false;
  return isSquareAttacked(board, k[0], k[1], color === 'w' ? 'b' : 'w');
}

export function applyMoveRaw(state: ChessState, move: ChessMove): ChessState {
  const board = cloneBoard(state.board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const moving = board[fr][fc];
  if (!moving) return state;

  const castling: CastlingRights = { ...state.castling };
  let nextEnPassant: [number, number] | null = null;

  if (move.isEnPassant) {
    board[fr][tc] = null;
  }

  board[tr][tc] = move.promotion ? { color: moving.color, type: move.promotion } : moving;
  board[fr][fc] = null;

  if (move.isCastle === 'K') {
    board[fr][5] = board[fr][7];
    board[fr][7] = null;
  } else if (move.isCastle === 'Q') {
    board[fr][3] = board[fr][0];
    board[fr][0] = null;
  }

  if (moving.type === 'p' && Math.abs(tr - fr) === 2) {
    nextEnPassant = [(fr + tr) / 2, fc];
  }

  if (moving.type === 'k') {
    if (moving.color === 'w') {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
  }
  if (fr === 7 && fc === 0) castling.wQ = false;
  if (fr === 7 && fc === 7) castling.wK = false;
  if (fr === 0 && fc === 0) castling.bQ = false;
  if (fr === 0 && fc === 7) castling.bK = false;
  if (tr === 7 && tc === 0) castling.wQ = false;
  if (tr === 7 && tc === 7) castling.wK = false;
  if (tr === 0 && tc === 0) castling.bQ = false;
  if (tr === 0 && tc === 7) castling.bK = false;

  const isReset = moving.type === 'p' || Boolean(move.captured) || Boolean(move.isEnPassant);

  return {
    board,
    turn: state.turn === 'w' ? 'b' : 'w',
    castling,
    enPassant: nextEnPassant,
    halfMoves: isReset ? 0 : state.halfMoves + 1,
    fullMoves: state.turn === 'b' ? state.fullMoves + 1 : state.fullMoves
  };
}

const PROMOTION_TYPES: PromotionPieceType[] = ['q', 'r', 'b', 'n'];

export function generateLegalMoves(state: ChessState): ChessMove[] {
  const pseudo: ChessMove[] = [];
  const color = state.turn;
  const opp: Color = color === 'w' ? 'b' : 'w';
  const board = state.board;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color) continue;

      if (p.type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const promoRow = color === 'w' ? 0 : 7;

        const r1 = r + dir;
        if (inBounds(r1, c) && !board[r1][c]) {
          if (r1 === promoRow) {
            for (const promo of PROMOTION_TYPES) {
              pseudo.push({ from: [r, c], to: [r1, c], promotion: promo });
            }
          } else {
            pseudo.push({ from: [r, c], to: [r1, c] });
            const r2 = r + dir * 2;
            if (r === startRow && !board[r2][c]) {
              pseudo.push({ from: [r, c], to: [r2, c] });
            }
          }
        }

        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (!inBounds(r1, nc)) continue;
          const target = board[r1][nc];
          if (target && target.color === opp) {
            if (r1 === promoRow) {
              for (const promo of PROMOTION_TYPES) {
                pseudo.push({ from: [r, c], to: [r1, nc], promotion: promo, captured: target });
              }
            } else {
              pseudo.push({ from: [r, c], to: [r1, nc], captured: target });
            }
          } else if (state.enPassant && state.enPassant[0] === r1 && state.enPassant[1] === nc) {
            pseudo.push({
              from: [r, c],
              to: [r1, nc],
              isEnPassant: true,
              captured: { color: opp, type: 'p' }
            });
          }
        }
      } else if (p.type === 'n') {
        for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = board[nr][nc];
          if (!target || target.color === opp) {
            pseudo.push({ from: [r, c], to: [nr, nc], captured: target || undefined });
          }
        }
      } else if (p.type === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(nr, nc)) continue;
            const target = board[nr][nc];
            if (!target || target.color === opp) {
              pseudo.push({ from: [r, c], to: [nr, nc], captured: target || undefined });
            }
          }
        }

        const homeRow = color === 'w' ? 7 : 0;
        if (r === homeRow && c === 4 && !isSquareAttacked(board, homeRow, 4, opp)) {
          const canK = color === 'w' ? state.castling.wK : state.castling.bK;
          const canQ = color === 'w' ? state.castling.wQ : state.castling.bQ;
          if (
            canK &&
            !board[homeRow][5] &&
            !board[homeRow][6] &&
            board[homeRow][7]?.type === 'r' &&
            board[homeRow][7]?.color === color &&
            !isSquareAttacked(board, homeRow, 5, opp) &&
            !isSquareAttacked(board, homeRow, 6, opp)
          ) {
            pseudo.push({ from: [r, c], to: [homeRow, 6], isCastle: 'K' });
          }
          if (
            canQ &&
            !board[homeRow][3] &&
            !board[homeRow][2] &&
            !board[homeRow][1] &&
            board[homeRow][0]?.type === 'r' &&
            board[homeRow][0]?.color === color &&
            !isSquareAttacked(board, homeRow, 3, opp) &&
            !isSquareAttacked(board, homeRow, 2, opp)
          ) {
            pseudo.push({ from: [r, c], to: [homeRow, 2], isCastle: 'Q' });
          }
        }
      } else {
        const dirs =
          p.type === 'b'
            ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
            : p.type === 'r'
            ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
            : [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]];

        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            const target = board[nr][nc];
            if (!target) {
              pseudo.push({ from: [r, c], to: [nr, nc] });
            } else {
              if (target.color === opp) {
                pseudo.push({ from: [r, c], to: [nr, nc], captured: target });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      }
    }
  }

  return pseudo.filter((mv) => {
    const next = applyMoveRaw(state, mv);
    return !isInCheck(next.board, color);
  });
}

export function getPositionKey(state: ChessState): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = '';
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      rowStr += p ? `${p.color}${p.type}` : '..';
    }
    rows.push(rowStr);
  }
  const cStr = [
    state.castling.wK ? 'K' : '',
    state.castling.wQ ? 'Q' : '',
    state.castling.bK ? 'k' : '',
    state.castling.bQ ? 'q' : ''
  ].join('') || '-';
  const ep = state.enPassant ? squareToAlg(state.enPassant[0], state.enPassant[1]) : '-';
  return `${rows.join('/')}_${state.turn}_${cStr}_${ep}`;
}

export function hasInsufficientMaterial(board: SquarePiece[][]): boolean {
  const whitePieces: Array<{ type: PieceType; r: number; c: number }> = [];
  const blackPieces: Array<{ type: PieceType; r: number; c: number }> = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.type === 'k') continue;
      if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
      if (p.color === 'w') whitePieces.push({ type: p.type, r, c });
      else blackPieces.push({ type: p.type, r, c });
    }
  }

  if (whitePieces.length === 0 && blackPieces.length === 0) return true;
  if (whitePieces.length === 1 && blackPieces.length === 0) {
    return whitePieces[0].type === 'b' || whitePieces[0].type === 'n';
  }
  if (blackPieces.length === 1 && whitePieces.length === 0) {
    return blackPieces[0].type === 'b' || blackPieces[0].type === 'n';
  }
  if (
    whitePieces.length === 1 &&
    blackPieces.length === 1 &&
    whitePieces[0].type === 'b' &&
    blackPieces[0].type === 'b'
  ) {
    const wSqColor = (whitePieces[0].r + whitePieces[0].c) % 2;
    const bSqColor = (blackPieces[0].r + blackPieces[0].c) % 2;
    return wSqColor === bSqColor;
  }

  return false;
}

export function evaluateGameOutcome(
  state: ChessState,
  positionCounts?: Record<string, number>
): GameOutcome {
  const legal = generateLegalMoves(state);
  if (legal.length === 0) {
    if (isInCheck(state.board, state.turn)) {
      const winner: Color = state.turn === 'w' ? 'b' : 'w';
      return {
        status: 'checkmate',
        winner,
        reason: `Checkmate — ${winner === 'w' ? 'White' : 'Black'} wins`
      };
    }
    return { status: 'draw', reason: 'Stalemate — Draw' };
  }

  if (state.halfMoves >= 100) {
    return { status: 'draw', reason: '50-Move Rule — Draw' };
  }

  if (hasInsufficientMaterial(state.board)) {
    return { status: 'draw', reason: 'Insufficient Material — Draw' };
  }

  if (positionCounts) {
    const key = getPositionKey(state);
    if ((positionCounts[key] || 0) >= 3) {
      return { status: 'draw', reason: 'Threefold Repetition — Draw' };
    }
  }

  return { status: 'playing' };
}

export function formatMoveSan(
  state: ChessState,
  mv: ChessMove,
  nextState: ChessState,
  allLegalFromState?: ChessMove[]
): string {
  const oppLegal = generateLegalMoves(nextState);
  const inCheck = isInCheck(nextState.board, nextState.turn);
  const suffix = inCheck ? (oppLegal.length === 0 ? '#' : '+') : '';

  if (mv.isCastle === 'K') return `O-O${suffix}`;
  if (mv.isCastle === 'Q') return `O-O-O${suffix}`;

  const piece = state.board[mv.from[0]][mv.from[1]];
  const pChar = piece && piece.type !== 'p' ? piece.type.toUpperCase() : '';
  let disambig = '';

  if (piece && piece.type !== 'p') {
    const candidates = (allLegalFromState || generateLegalMoves(state)).filter(
      (other) =>
        other.to[0] === mv.to[0] &&
        other.to[1] === mv.to[1] &&
        (other.from[0] !== mv.from[0] || other.from[1] !== mv.from[1]) &&
        state.board[other.from[0]][other.from[1]]?.type === piece.type &&
        state.board[other.from[0]][other.from[1]]?.color === piece.color
    );
    if (candidates.length > 0) {
      const sameFile = candidates.some((c) => c.from[1] === mv.from[1]);
      const sameRank = candidates.some((c) => c.from[0] === mv.from[0]);
      if (!sameFile) disambig = 'abcdefgh'[mv.from[1]];
      else if (!sameRank) disambig = String(8 - mv.from[0]);
      else disambig = `${'abcdefgh'[mv.from[1]]}${8 - mv.from[0]}`;
    }
  }

  const cap = mv.captured || mv.isEnPassant ? 'x' : '';
  const pawnFile = piece?.type === 'p' && cap ? 'abcdefgh'[mv.from[1]] : '';
  const dest = squareToAlg(mv.to[0], mv.to[1]);
  const promo = mv.promotion ? `=${mv.promotion.toUpperCase()}` : '';
  return `${pChar}${disambig}${pawnFile}${cap}${dest}${promo}${suffix}`;
}

export function computeCapturedAndMaterial(board: SquarePiece[][]): {
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  advantageWhite: number;
} {
  const initialCounts: Record<Exclude<PieceType, 'k'>, number> = {
    q: 1,
    r: 2,
    b: 2,
    n: 2,
    p: 8
  };
  const currentW: Record<Exclude<PieceType, 'k'>, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const currentB: Record<Exclude<PieceType, 'k'>, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.type === 'k') continue;
      if (p.color === 'w') {
        currentW[p.type]++;
        whiteMaterial += DISPLAY_PIECE_VALUE[p.type];
      } else {
        currentB[p.type]++;
        blackMaterial += DISPLAY_PIECE_VALUE[p.type];
      }
    }
  }

  const order: Array<Exclude<PieceType, 'k'>> = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];

  for (const t of order) {
    const missingB = Math.max(0, initialCounts[t] - currentB[t]);
    for (let i = 0; i < missingB; i++) capturedByWhite.push(t);

    const missingW = Math.max(0, initialCounts[t] - currentW[t]);
    for (let i = 0; i < missingW; i++) capturedByBlack.push(t);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    advantageWhite: whiteMaterial - blackMaterial
  };
}

function evaluateBoardForSide(state: ChessState, botColor: Color): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const posBonus =
        p.type === 'n'
          ? KNIGHT_BONUS[r][c]
          : p.type !== 'k'
          ? CENTER_BONUS[r][c]
          : 0;
      const val = PIECE_VALUE[p.type] + posBonus;
      score += p.color === botColor ? val : -val;
    }
  }
  return score;
}

export function pickBotMove(state: ChessState, difficulty: Difficulty): ChessMove | null {
  const moves = generateLegalMoves(state);
  if (moves.length === 0) return null;

  const botColor = state.turn;
  const moveScoreEstimate = (mv: ChessMove) =>
    (mv.captured ? PIECE_VALUE[mv.captured.type] : 0) +
    (mv.promotion ? PIECE_VALUE[mv.promotion] : 0) +
    (mv.isCastle ? 45 : 0);

  moves.sort((a, b) => moveScoreEstimate(b) - moveScoreEstimate(a));

  if (difficulty === 'casual' && Math.random() < 0.25 && moves.length > 2) {
    return moves[Math.floor(Math.random() * Math.min(moves.length, 4))];
  }

  const maxDepth = difficulty === 'tactical' ? 3 : 2;

  const minimax = (s: ChessState, depth: number, alpha: number, beta: number, maximizing: boolean): number => {
    if (depth === 0) return evaluateBoardForSide(s, botColor);
    const legal = generateLegalMoves(s);
    if (legal.length === 0) {
      if (isInCheck(s.board, s.turn)) {
        return maximizing ? -90000 - depth : 90000 + depth;
      }
      return 0;
    }
    legal.sort((a, b) => moveScoreEstimate(b) - moveScoreEstimate(a));

    if (maximizing) {
      let best = -Infinity;
      for (const mv of legal) {
        const val = minimax(applyMoveRaw(s, mv), depth - 1, alpha, beta, false);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const mv of legal) {
        const val = minimax(applyMoveRaw(s, mv), depth - 1, alpha, beta, true);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  };

  let bestMove = moves[0];
  let bestVal = -Infinity;
  for (const mv of moves) {
    const val = minimax(applyMoveRaw(state, mv), maxDepth - 1, -Infinity, Infinity, false);
    if (val > bestVal) {
      bestVal = val;
      bestMove = mv;
    }
  }
  return bestMove;
}

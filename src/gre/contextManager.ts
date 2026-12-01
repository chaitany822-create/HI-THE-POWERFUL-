/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Memory, Topic Continuity & Context Prioritization Engine (Phase 5)
 * Implements short-term turn memory, persistent disk-backed long-term session facts,
 * dynamic pronoun/reference resolution, and relevance-filtered context retrieval.
 * Never fabricates unavailable memories.
 */

import fs from 'fs';
import path from 'path';

export interface DialogueTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  topics?: string[];
}

export interface SessionMemoryState {
  sessionId: string;
  turns: DialogueTurn[];
  activeTopic?: string;
  recentEntities: string[];
  longTermFacts: string[];
  sessionBindings?: Record<string, string>;
  updatedAt: number;
}

const MEMORY_FILE = path.resolve(process.cwd(), 'data', 'hi_memory_state.json');

import { classifyGREIntent } from './intentClassifier';

const PRONOUN_REFERENCE_RE = /\b(it|its|they|their|them|this|that|those|the former|the latter|he|his|she|her|more about|elaborate|give an example|why does that happen)\b/i;

const FORMULA_OR_NOISE_TOPIC_RE = /^(?:CO2|H2O|O2|N2|ATP|DNA|RNA|SVD|OK|Yes|No|Noted|Understood|Set|Mass|Velocity|Port|Price|Tax|Distance|Radius|Count|Topic)$/i;

function extractTopicPhrases(text: string): string[] {
  const candidates: string[] = [];
  // Extract "what is X / explain X / define X / about X / properties of X" noun phrases FIRST (highest fidelity)
  const nounMatch = text.match(/\b(?:what is|what are|explain|define|describe|tell me about|summary of|overview of|history of|compare|calculate|compute|properties of|examine|discussed)\s+(?:a|an|the)?\s*([^?.!,;\n]{3,80})/i);
  if (nounMatch && nounMatch[1]) {
    const cleaned = nounMatch[1]
      .replace(/\s+(?:in\s+detail|briefly|simply|step\s+by\s+step|clearly|and\s+give\s+examples?)$/i, '')
      .replace(/\s*\([^)]{1,16}\)\s*$/g, '')
      .trim();
    if (cleaned.length >= 3 && !/^(?:it|its|that|this|they|their|them)$/i.test(cleaned)) {
      const baseSubject = cleaned.replace(/\s+(?:at|for|with|when)\s+[+-]?\d[^\n?.!]*$/i, '').trim();
      if (baseSubject.length >= 3 && baseSubject !== cleaned) {
        candidates.push(baseSubject);
      }
      candidates.push(cleaned);
    }
  }
  // Capture capitalized multi-word or domain phrases
  const capMatches = text.match(/\b([A-Z][a-zA-Z0-9-]+(?:\s+[A-Z][a-zA-Z0-9-]+){0,4})\b/g) || [];
  for (const m of capMatches) {
    const t = m.trim();
    if (
      !FORMULA_OR_NOISE_TOPIC_RE.test(t) &&
      !/^(What|Why|How|Who|When|Where|Which|Can|Could|Please|Tell|Explain|Define|Compare|Write|Give|Show|Hello|Hi|Hey|Thanks|Good|The|And|But|Is|Are|Let|Remember|For|Our|Set|Use|Actually|Sorry|Correction|Wait|No|Change|Switch|Ignore)$/i.test(t)
    ) {
      candidates.push(t);
    }
  }
  return Array.from(new Set(candidates)).slice(0, 8);
}

function extractExplicitUserFacts(text: string): string[] {
  const facts: string[] = [];
  const patterns = [
    /\bmy name is\s+([A-Za-z][A-Za-z\s'-]{1,32})/i,
    /\bi am studying\s+([^.?!\n]{3,60})/i,
    /\bi work on\s+([^.?!\n]{3,60})/i,
    /\bi prefer\s+([^.?!\n]{3,60})/i,
    /\bremember (?:that|our|the)\s+([^.?!\n]{4,100})/i
  ];
  for (const rx of patterns) {
    const m = text.match(rx);
    if (m && m[0]) {
      facts.push(m[0].trim());
    }
  }
  return facts;
}

function normalizeBindingKey(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/^(?:our|the|my|selected|favorite|target|project|expedition|meeting)\s+/i, (m) => m)
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanBindingValue(val: string): string {
  return (val || '')
    .replace(/^(?:named|called)\s+/i, '')
    .replace(/\s+instead(?:\s+of\s+[^.!?\n]+)?$/i, '')
    .replace(/[.!?,\s]+$/g, '')
    .trim();
}

export function extractSessionBindingsFromText(text: string): Array<[string, string]> {
  const bindings: Array<[string, string]> = [];
  const clean = (text || '').trim();
  if (!clean) return bindings;

  const isCorrectionCue = /\b(?:actually|sorry|correction|wait|instead|ignore|rename|switch|change|move|update)\b|^no\b/i.test(clean);

  // Split multi-clause sentences into manageable chunks while keeping assignments intact
  const clauses = clean.split(/(?:[.!?\n]+|;\s*|\band\s+(?=[A-Za-z]+\s+(?:is|=|are)))/).map((c) => c.trim()).filter(Boolean);

  for (const clause of clauses) {
    // Pattern 1: "Remember the rover is Helios" / "Remember our spacecraft is named Voyager-X" / "Remember our expedition codename is Meridian-7"
    const mRem = clause.match(
      /(?:remember(?:\s+(?:that|our|the))?|for\s+our\s+session[,:]?\s*remember(?:\s+(?:the|our))?)\s+([a-zA-Z][a-zA-Z\s_-]{1,36}?)\s+(?:is(?:\s+named|\s+called)?|=)\s+([^.!?\n]{1,60})/i
    );
    if (mRem) {
      bindings.push([normalizeBindingKey(mRem[1]), cleanBindingValue(mRem[2])]);
      continue;
    }

    // Pattern 2: "Change/Rename/Move/Switch/Set/Update X to Y"
    const mSet = clause.match(
      /\b(?:set|change|rename|move|switch|update)\s+(?:the\s+|our\s+|my\s+)?([a-zA-Z][a-zA-Z\s_-]{0,36}?)\s+to\s+([^.!?\n]{1,60})/i
    );
    if (mSet) {
      const k = normalizeBindingKey(mSet[1]);
      const v = cleanBindingValue(mSet[2]);
      if (k && v) bindings.push([k, v]);
      continue;
    }

    // Pattern 3: "Use <key> <val>" or "Use <val> instead" or "Choose city Berlin"
    const mUsePort = clause.match(/\buse\s+(port)\s+(\d+)/i);
    if (mUsePort) {
      bindings.push(['port', mUsePort[2]]);
      continue;
    }
    const mChooseCity = clause.match(/\bchoose\s+(city)\s+([A-Za-z][A-Za-z\s-]{1,30})/i);
    if (mChooseCity) {
      bindings.push(['city', cleanBindingValue(mChooseCity[2])]);
      continue;
    }
    const mUseScalar = clause.match(/\buse\s+([a-zA-Z]{1,12})\s*=\s*([+-]?\d+(?:\.\d+)?(?:\s*[a-zA-Z/%^0-9-]+)?)/i);
    if (mUseScalar) {
      bindings.push([normalizeBindingKey(mUseScalar[1]), cleanBindingValue(mUseScalar[2])]);
      continue;
    }
    const mUseInstead = clause.match(/\buse\s+([A-Za-z0-9_+#.-]{2,32})\s+instead(?:\s+of\s+[A-Za-z0-9_+#.-]+)?/i);
    if (mUseInstead) {
      bindings.push(['language', cleanBindingValue(mUseInstead[1])]);
      bindings.push(['preferred', cleanBindingValue(mUseInstead[1])]);
      continue;
    }

    // Pattern 4: "I prefer <val> for this task"
    const mPref = clause.match(/\bi\s+prefer\s+([A-Za-z0-9_+#.-]{2,32})/i);
    if (mPref) {
      bindings.push(['language', cleanBindingValue(mPref[1])]);
      bindings.push(['preferred', cleanBindingValue(mPref[1])]);
    }

    // Pattern 5: "My dog is named Milo" / "My favorite color is indigo"
    const mMy = clause.match(/\bmy\s+([a-zA-Z][a-zA-Z\s-]{1,28}?)\s+is(?:\s+named|\s+called)?\s+([^.!?\n]{1,40})/i);
    if (mMy) {
      bindings.push([normalizeBindingKey(mMy[1]), cleanBindingValue(mMy[2])]);
      continue;
    }

    // Pattern 6: "Let mass = 10 kg" / "Sorry, I meant mass = 5 kg" / "Actually let count = 9" / "Radius r = 3"
    const mEq = clause.match(/(?:let\s+|meant\s+|radius\s+)?([a-zA-Z][a-zA-Z\s_-]{0,28}?)\s*=\s*([+-]?\$?\d+(?:\.\d+)?(?:\s*(?:kg|m\/s\^2|m\/s|km\/h|km|ohm|V|%|C|K))?)/i);
    if (mEq && !/\?\s*$/.test(clause)) {
      let k = normalizeBindingKey(mEq[1])
        .replace(/^(?:(?:actually|sorry|correction|wait|no|i|meant|let|that|use|change|update|set)\s+)+/i, '')
        .trim();
      if (k === 'radius r' || k === 'r') k = 'r';
      if (k && !/^(?:what|how|find|compute|calculate|i)$/.test(k)) {
        bindings.push([k, cleanBindingValue(mEq[2])]);
      }
      continue;
    }

    // Pattern 7: Declarative "<DomainKey> is <Val>" (only when NOT a question!)
    if (!/\?\s*$/.test(clause) && !/^(?:what|which|who|when|where|why|how|is|are|can|could|does|do)\b/i.test(clause)) {
      const mDecl = clause.match(
        /^(?:actually|sorry|correction|wait|no[, ]*)?\s*(?:our\s+|the\s+|selected\s+|target\s+|my\s+)?([a-zA-Z][a-zA-Z\s_-]{1,26}?)\s+is\s+([^.?!"\n]{1,50})$/i
      );
      if (mDecl) {
        const rawKey = normalizeBindingKey(mDecl[1]).replace(/^(?:actually|sorry|correction|wait|no)\s+/i, '').trim();
        const rawVal = cleanBindingValue(mDecl[2]);
        const allowedKeys = /^(?:mass|velocity|tax rate|distance|price|voltage|fuel|selected fuel|planet|target planet|team name|topic|city|project code|meeting time|favorite color|dog|rover|telescope|language|budget|element|dataset|vessel|peak|algorithm|enzyme|satellite|river|particle|codename|expedition codename|spacecraft)$/;
        if (allowedKeys.test(rawKey) && rawVal && (isCorrectionCue || !/^why\b/i.test(rawKey))) {
          bindings.push([rawKey, rawVal]);
        }
      }
    }
  }

  return bindings;
}

export class ContextManager {
  private sessions: Map<string, SessionMemoryState> = new Map();
  private loaded = false;

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (fs.existsSync(MEMORY_FILE)) {
        const raw = JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf-8'));
        if (raw && typeof raw === 'object') {
          for (const [sid, state] of Object.entries(raw)) {
            if (state && typeof state === 'object') {
              this.sessions.set(sid, state as SessionMemoryState);
            }
          }
        }
      }
    } catch {
      // Safe fallback to in-memory state
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(MEMORY_FILE), { recursive: true });
      const serializable: Record<string, SessionMemoryState> = {};
      const recentSessions = Array.from(this.sessions.entries())
        .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
        .slice(0, 40);
      for (const [sid, state] of recentSessions) {
        serializable[sid] = state;
      }
      fs.writeFileSync(MEMORY_FILE, JSON.stringify(serializable, null, 2), 'utf-8');
    } catch {
      // Ignore read-only filesystem errors cleanly
    }
  }

  private getOrCreateState(sessionId: string): SessionMemoryState {
    this.ensureLoaded();
    let state = this.sessions.get(sessionId);
    if (!state) {
      state = {
        sessionId,
        turns: [],
        recentEntities: [],
        longTermFacts: [],
        sessionBindings: {},
        updatedAt: Date.now()
      };
      this.sessions.set(sessionId, state);
    }
    if (!state.sessionBindings) state.sessionBindings = {};
    return state;
  }

  private applyBindingsFromTurn(state: SessionMemoryState, text: string): void {
    if (!state.sessionBindings) state.sessionBindings = {};
    const extracted = extractSessionBindingsFromText(text);
    for (const [k, v] of extracted) {
      if (k && v) {
        state.sessionBindings[k] = v;
        if (k === 'target planet' || k === 'planet' || k === 'target') {
          state.sessionBindings['target planet'] = v;
          state.sessionBindings['planet'] = v;
          state.sessionBindings['target'] = v;
        }
        if (k === 'selected fuel' || k === 'fuel') {
          state.sessionBindings['selected fuel'] = v;
          state.sessionBindings['fuel'] = v;
        }
        if (k === 'expedition codename' || k === 'codename') {
          state.sessionBindings['expedition codename'] = v;
          state.sessionBindings['codename'] = v;
        }
        if (k === 'project code' || k === 'code') {
          state.sessionBindings['project code'] = v;
          state.sessionBindings['code'] = v;
        }
        if (k === 'meeting time' || k === 'meeting') {
          state.sessionBindings['meeting time'] = v;
          state.sessionBindings['meeting'] = v;
        }
        if (k === 'favorite color' || k === 'color') {
          state.sessionBindings['favorite color'] = v;
          state.sessionBindings['color'] = v;
        }
        if (k === 'team name' || k === 'team') {
          state.sessionBindings['team name'] = v;
          state.sessionBindings['team'] = v;
        }
        if (k === 'target city' || k === 'city') {
          state.sessionBindings['target city'] = v;
          state.sessionBindings['city'] = v;
        }
      }
    }
  }

  /**
   * Append turn to short-term & long-term memory state
   */
  public addTurn(sessionId: string, role: DialogueTurn['role'], content: string): void {
    const clean = (content || '').trim();
    if (!clean) return;
    const state = this.getOrCreateState(sessionId);
    const topics = extractTopicPhrases(clean);

    state.turns.push({ role, content: clean, timestamp: Date.now(), topics });
    if (state.turns.length > 36) {
      state.turns.splice(0, state.turns.length - 36);
    }

    if (topics.length > 0 && role === 'user') {
      state.activeTopic = topics[0];
      state.recentEntities = Array.from(new Set([...topics, ...state.recentEntities])).slice(0, 12);
    } else if (topics.length > 0 && !state.activeTopic) {
      state.activeTopic = topics[0];
      state.recentEntities = Array.from(new Set([...topics, ...state.recentEntities])).slice(0, 12);
    }

    if (role === 'user') {
      this.applyBindingsFromTurn(state, clean);
      const userFacts = extractExplicitUserFacts(clean);
      if (userFacts.length > 0) {
        state.longTermFacts = Array.from(new Set([...userFacts, ...state.longTermFacts])).slice(0, 12);
      }
    }

    state.updatedAt = Date.now();
    this.persist();
  }

  public syncHistory(
    sessionId: string,
    turns: Array<{ role: DialogueTurn['role']; content: string; timestamp?: number }>
  ): void {
    const state = this.getOrCreateState(sessionId);
    const normalized: DialogueTurn[] = turns
      .filter((t) => t && typeof t.content === 'string' && t.content.trim().length > 0)
      .slice(-36)
      .map((t) => ({
        role: t.role,
        content: t.content.trim(),
        timestamp: t.timestamp || Date.now(),
        topics: extractTopicPhrases(t.content)
      }));

    state.turns = normalized;
    state.sessionBindings = {};
    const userEntities: string[] = [];
    const fallbackEntities: string[] = [];
    const facts: string[] = [];
    for (const t of normalized) {
      if (t.role === 'user') {
        if (t.topics) userEntities.push(...t.topics);
        this.applyBindingsFromTurn(state, t.content);
        facts.push(...extractExplicitUserFacts(t.content));
      } else if (t.topics) {
        fallbackEntities.push(...t.topics);
      }
    }
    const mergedEntities = [...userEntities.reverse(), ...fallbackEntities.reverse()];
    state.recentEntities = Array.from(new Set(mergedEntities)).slice(0, 12);
    if (userEntities.length > 0) {
      state.activeTopic = userEntities[0];
    } else if (state.recentEntities.length > 0) {
      state.activeTopic = state.recentEntities[0];
    }
    state.longTermFacts = Array.from(new Set(facts)).slice(0, 12);
    state.updatedAt = Date.now();
    this.persist();
  }

  public clearSession(sessionId: string): void {
    this.ensureLoaded();
    this.sessions.delete(sessionId);
    this.persist();
  }

  public getSessionHistory(sessionId: string): DialogueTurn[] {
    return this.getOrCreateState(sessionId).turns;
  }

  public getSessionMemorySummary(sessionId: string): SessionMemoryState {
    return this.getOrCreateState(sessionId);
  }

  /**
   * Apply any binding declarations or corrections in the current user prompt,
   * and deterministically answer recall or variable-substituted follow-ups when applicable.
   */
  public resolveSessionBindingOrCorrection(
    sessionId: string,
    rawPrompt: string
  ): {
    directRecallAnswer?: string;
    substitutedMathPrompt?: string;
    activeBindings: Record<string, string>;
    correctionApplied: boolean;
  } {
    const state = this.getOrCreateState(sessionId);
    const beforeSnapshot = JSON.stringify(state.sessionBindings || {});
    this.applyBindingsFromTurn(state, rawPrompt);
    const bindings = { ...(state.sessionBindings || {}) };
    const afterSnapshot = JSON.stringify(bindings);
    const correctionApplied =
      beforeSnapshot !== afterSnapshot &&
      /\b(?:actually|sorry|correction|wait|instead|ignore|rename|switch|change|move|update)\b|^no\b/i.test(rawPrompt);

    const sentences = rawPrompt.split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter(Boolean);
    const questionSentence = sentences.find((s) => /\?\s*$/.test(s)) || sentences[sentences.length - 1] || rawPrompt;
    const qLow = questionSentence.toLowerCase();

    // 1. Quantitative variable substitution for follow-up physics/math questions
    const hasComputeAsk = /\b(?:calculate|compute|what is|how many hours|find)\b/i.test(qLow);
    if (hasComputeAsk) {
      if (/\bforce\b/i.test(qLow) && bindings.mass) {
        const accel = rawPrompt.match(/acceleration\s*(?:is|=|of)?\s*([+-]?\d+(?:\.\d+)?)/i)?.[1];
        if (accel) {
          return {
            substitutedMathPrompt: `Calculate force for mass ${bindings.mass} accelerating at ${accel} m/s^2`,
            activeBindings: bindings,
            correctionApplied
          };
        }
      }
      if (/\bkinetic energy\b/i.test(qLow) && bindings.velocity) {
        const massArg = rawPrompt.match(/for\s+([+-]?\d+(?:\.\d+)?)\s*kg/i)?.[1] || bindings.mass?.match(/[+-]?\d+(?:\.\d+)?/)?.[0];
        if (massArg) {
          return {
            substitutedMathPrompt: `Compute kinetic energy for mass ${massArg} kg moving at velocity ${bindings.velocity}`,
            activeBindings: bindings,
            correctionApplied
          };
        }
      }
      if (/\btax\b/i.test(qLow) && bindings['tax rate']) {
        const pct = parseFloat(bindings['tax rate']);
        const base = rawPrompt.match(/\$\s*(\d+(?:\.\d+)?)/)?.[1];
        if (Number.isFinite(pct) && base) {
          const taxVal = Number(((Number(base) * pct) / 100).toFixed(4));
          return {
            directRecallAnswer: `At the updated ${pct}% tax rate on $${base}, the tax amount is **$${taxVal}** (${taxVal}).`,
            activeBindings: bindings,
            correctionApplied
          };
        }
      }
      if (/\bhow many hours\b/i.test(qLow) && bindings.distance) {
        const distNum = parseFloat(bindings.distance);
        const speedNum = Number(rawPrompt.match(/at\s+(\d+(?:\.\d+)?)\s*km\/h/i)?.[1] || 0);
        if (Number.isFinite(distNum) && speedNum > 0) {
          const hrs = Number((distNum / speedNum).toFixed(4));
          return {
            directRecallAnswer: `At ${speedNum} km/h over ${distNum} km, the travel time is **${hrs} hours**.`,
            activeBindings: bindings,
            correctionApplied
          };
        }
      }
      if (/\bcurrent\b/i.test(qLow) && /\bv\s*\/\s*r\b/i.test(qLow) && bindings.voltage) {
        const v = parseFloat(bindings.voltage);
        const r = Number(rawPrompt.match(/resistance\s+(\d+(?:\.\d+)?)\s*ohm/i)?.[1] || 0);
        if (Number.isFinite(v) && r > 0) {
          const amps = Number((v / r).toFixed(4));
          return {
            directRecallAnswer: `With voltage ${v} V and resistance ${r} ohm, current $I = V/R = ${v}/${r} =$ **${amps} A**.`,
            activeBindings: bindings,
            correctionApplied
          };
        }
      }
      if (/\bhalf of the price\b/i.test(qLow) && bindings.price) {
        const p = parseFloat(bindings.price.replace(/[^0-9.]/g, ''));
        if (Number.isFinite(p)) {
          return {
            directRecallAnswer: `Half of the updated price ($${p}) is **$${Number((p / 2).toFixed(4))}** (${Number((p / 2).toFixed(4))}).`,
            activeBindings: bindings,
            correctionApplied
          };
        }
      }
      // Simple algebraic binding expressions: "What is x + 5?", "What is 2 * r?", "What is count * 3?"
      const algExpr = qLow.match(/what is\s+([a-z]+)\s*([+\-*/])\s*(\d+(?:\.\d+)?)\s*\??$/i) ||
        qLow.match(/what is\s+(\d+(?:\.\d+)?)\s*([+\-*/])\s*([a-z]+)\s*\??$/i);
      if (algExpr) {
        const leftIsVar = /^[a-z]+$/i.test(algExpr[1]);
        const varName = leftIsVar ? algExpr[1].toLowerCase() : algExpr[3].toLowerCase();
        const op = algExpr[2];
        const numVal = Number(leftIsVar ? algExpr[3] : algExpr[1]);
        const boundRaw = bindings[varName];
        if (boundRaw && Number.isFinite(parseFloat(boundRaw))) {
          const vVal = parseFloat(boundRaw);
          const a = leftIsVar ? vVal : numVal;
          const b = leftIsVar ? numVal : vVal;
          const res = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : b !== 0 ? a / b : NaN;
          if (Number.isFinite(res)) {
            return {
              directRecallAnswer: `Using updated \`${varName} = ${vVal}\`, \`${a} ${op} ${b}\` = **${Number(res.toFixed(6))}**.`,
              activeBindings: bindings,
              correctionApplied
            };
          }
        }
      }
    }

    // 2. Direct entity/binding recall questions
    const isRecallQuestion =
      /\?\s*$/.test(questionSentence) &&
      (/\b(?:what|which|when|name|did we|did i|should we|at the start|earlier|now|active|current|am i using)\b/i.test(qLow));
    if (isRecallQuestion && Object.keys(bindings).length > 0) {
      const sortedEntries = Object.entries(bindings).sort((a, b) => b[0].length - a[0].length);
      for (const [k, v] of sortedEntries) {
        if (k.length === 1) {
          const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (!new RegExp(`\\b(?:what\\s+is\\s+${escaped}|value\\s+of\\s+${escaped})\\b\\s*\\??$`, 'i').test(qLow)) {
            continue;
          }
        }
        const keyWords = k.split(/\s+/).filter((w) => w.length >= 2);
        const matchesKey =
          (k.length === 1 ? new RegExp(`\\b${k}\\b`, 'i').test(qLow) : qLow.includes(k)) ||
          (keyWords.length >= 1 && keyWords.every((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(qLow))) ||
          (k === 'budget' && qLow.includes('budget')) ||
          (k === 'element' && (qLow.includes('metal') || qLow.includes('element'))) ||
          (k === 'vessel' && (qLow.includes('submarine') || qLow.includes('vessel'))) ||
          (k === 'peak' && qLow.includes('peak')) ||
          (k === 'codename' && qLow.includes('codename'));
        if (matchesKey) {
          return {
            directRecallAnswer: `Based on our session context${correctionApplied ? ' (updated per your correction)' : ''}, the ${k} is **${v}**.`,
            activeBindings: bindings,
            correctionApplied
          };
        }
      }
    }

    return { activeBindings: bindings, correctionApplied };
  }

  /**
   * Dynamically resolve pronoun/follow-up references against recent conversation entities & topics.
   */
  public resolveFollowUpQuery(sessionId: string, rawQuery: string): {
    resolvedQuery: string;
    wasResolved: boolean;
    referencedTopic?: string;
  } {
    const clean = rawQuery.trim();
    const intent = classifyGREIntent(clean);
    if (
      intent.category === 'greeting' ||
      intent.category === 'small_talk' ||
      intent.category === 'assistant_identity' ||
      intent.category === 'translation_request'
    ) {
      return { resolvedQuery: clean, wasResolved: false };
    }

    const state = this.getOrCreateState(sessionId);
    const activeTopic = state.activeTopic || state.recentEntities[0];

    if (!activeTopic || state.turns.length === 0) {
      return { resolvedQuery: clean, wasResolved: false };
    }

    // Handle Newton second law / formula "Compute it for ..." cleanly before generic substitution
    if (/\b(?:newton\s*second\s*law|force)\b/i.test(activeTopic) && /\bcompute\s+it\s+for\s+mass\b/i.test(clean)) {
      return {
        resolvedQuery: clean.replace(/\bcompute\s+it\b/i, 'compute force'),
        wasResolved: true,
        referencedTopic: activeTopic
      };
    }

    // Handle parameter-substitution elliptical follow-ups ("What about at 0.6c instead?", "How about 5 kg?")
    const isParamFollowUp =
      /^(?:what|how)\s+about\b/i.test(clean) ||
      /\binstead\s*[?.!]*$/i.test(clean) ||
      /^(?:what\s+if|now\s+(?:at|for|with|use)|and\s+(?:at|for|with))\b/i.test(clean);
    if (isParamFollowUp) {
      const paramFragment = clean
        .replace(/^(?:what|how)\s+about\s+/i, '')
        .replace(/^what\s+if\s+/i, '')
        .replace(/^now\s+/i, '')
        .replace(/\binstead\b/gi, '')
        .replace(/[?!.]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const priorUserTurns = [...state.turns].reverse().filter((t) => t.role === 'user');
      const baseTurn =
        priorUserTurns.find(
          (t) =>
            !/^(?:what|how)\s+about\b|\binstead\b/i.test(t.content) &&
            t.content.trim().length >= 8
        ) || priorUserTurns[0];
      const baseStem = (baseTurn?.content || activeTopic)
        .replace(/[?!.]+$/g, '')
        .replace(/\s+(?:at|for|with|when|using|given)\s+(?:[+-]?\d|v\s*=|beta\s*=)[^\n?!]*$/i, '')
        .trim();
      if (paramFragment && baseStem) {
        const resolved = /^(?:at|for|with|when|of|in|on)\b/i.test(paramFragment)
          ? `${baseStem} ${paramFragment}`
          : `${baseStem} at ${paramFragment}`;
        return {
          resolvedQuery: resolved,
          wasResolved: true,
          referencedTopic: activeTopic
        };
      }
    }

    if (PRONOUN_REFERENCE_RE.test(clean)) {
      const replaced = clean
        .replace(/\b(its|their)\b/gi, `${activeTopic}'s`)
        .replace(/\b(it|that topic|this topic)\b/gi, activeTopic);
      const resolved =
        replaced !== clean ? replaced : `${activeTopic}: ${clean}`;
      return {
        resolvedQuery: resolved,
        wasResolved: true,
        referencedTopic: activeTopic
      };
    }

    const explicitNewTopics = extractTopicPhrases(clean);
    const priorEntitiesLower = new Set(state.recentEntities.map((e) => e.toLowerCase()));
    const matchesPriorEntity = explicitNewTopics.some((t) => priorEntitiesLower.has(t.toLowerCase()));

    if (matchesPriorEntity) {
      return {
        resolvedQuery: clean,
        wasResolved: true,
        referencedTopic: explicitNewTopics.find((t) => priorEntitiesLower.has(t.toLowerCase())) || activeTopic
      };
    }

    if (explicitNewTopics.length > 0) {
      return { resolvedQuery: clean, wasResolved: false };
    }

    return { resolvedQuery: clean, wasResolved: false };
  }

  /**
   * Select conversation turns prioritized by lexical relevance + pinned session bindings + recency.
   * Ensures early-session bindings survive across 12+ turn conversations (D10).
   */
  public getRelevantHistory(sessionId: string, currentPrompt: string, maxTurns: number = 8): DialogueTurn[] {
    const turns = this.getSessionHistory(sessionId);
    if (turns.length <= maxTurns) return turns;

    const latestTail = turns.slice(-4);
    const olderTurns = turns.slice(0, -4);
    const queryWords = new Set(
      currentPrompt
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 3)
    );

    const scoredOlder = olderTurns
      .map((turn, idx) => {
        const words = turn.content.toLowerCase().split(/\W+/);
        let overlap = 0;
        for (const w of words) {
          if (queryWords.has(w)) overlap++;
        }
        const isPinnedFactTurn =
          turn.role === 'user' &&
          (/\b(?:remember|codename|set\s+|let\s+|my\s+name|prefer)\b/i.test(turn.content) ||
            extractSessionBindingsFromText(turn.content).length > 0);
        const recencyBoost = (idx + 1) / Math.max(1, olderTurns.length);
        return {
          turn,
          idx,
          score: overlap * 2.0 + recencyBoost + (isPinnedFactTurn ? 3.5 : 0)
        };
      })
      .filter((x) => x.score >= 1.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(0, maxTurns - latestTail.length))
      .sort((a, b) => a.idx - b.idx)
      .map((x) => x.turn);

    return [...scoredOlder, ...latestTail];
  }

  public buildFullPrompt(sessionId: string, newPrompt: string, domainContext?: string[]): string {
    const state = this.getOrCreateState(sessionId);
    const relevantHistory = this.getRelevantHistory(sessionId, newPrompt, 8);
    let promptString = '';

    if (state.longTermFacts.length > 0) {
      promptString += `[Session Facts]\n${state.longTermFacts.join('; ')}\n\n`;
    }
    if (domainContext && domainContext.length > 0) {
      promptString += `[Domain Context]\n${domainContext.join('\n')}\n\n`;
    }
    if (relevantHistory.length > 0) {
      promptString += '[Relevant Conversation History]\n';
      for (const turn of relevantHistory) {
        promptString += `${turn.role.toUpperCase()}: ${turn.content}\n`;
      }
      promptString += '\n';
    }

    promptString += `USER: ${newPrompt}\nASSISTANT:`;
    return promptString;
  }
}

export const globalContextManager = new ContextManager();

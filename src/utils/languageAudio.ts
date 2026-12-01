/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Lightweight Web Audio Sound Effects & Speech Pronunciation Helper for HI Languages
 * Zero external audio downloads; gracefully no-ops when muted or unavailable.
 */

const MUTE_STORAGE_KEY = 'hi_languages_muted_v1';

class LanguageAudioEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(next));
    } catch {}
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    startOffsetSec: number,
    gainPeak: number,
    type: OscillatorType = 'sine'
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime + startOffsetSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {}
  }

  public playTap(): void {
    this.playTone(540, 0.055, 0, 0.045, 'triangle');
  }

  public playCorrect(): void {
    this.playTone(523.25, 0.14, 0, 0.08, 'triangle'); // C5
    this.playTone(659.25, 0.16, 0.08, 0.08, 'triangle'); // E5
    this.playTone(783.99, 0.24, 0.16, 0.09, 'sine'); // G5
  }

  public playIncorrectGentle(): void {
    // Soft supportive two-note descend — never harsh or alarming
    this.playTone(392.0, 0.16, 0, 0.06, 'sine'); // G4
    this.playTone(329.63, 0.24, 0.11, 0.055, 'sine'); // E4
  }

  public playCelebrateUnit(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.26, idx * 0.09, 0.085, 'triangle');
    });
  }

  public speakPhrase(text: string, langCode: string): boolean {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const localeMap: Record<string, string> = {
        en: 'en-US',
        hi: 'hi-IN',
        es: 'es-ES',
        fr: 'fr-FR',
        de: 'de-DE',
        ja: 'ja-JP',
        ar: 'ar-SA',
        pt: 'pt-BR',
        zh: 'zh-CN'
      };
      utter.lang = localeMap[langCode] || 'en-US';
      utter.rate = 0.92;
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      return false;
    }
  }
}

export const languageAudio = new LanguageAudioEngine();

import { MenuAudioVolume } from './types';

export type MenuSoundKind = 'focus' | 'select' | 'back' | 'toggle' | 'error';

export function gainForMenuVolume(level: MenuAudioVolume): number {
  switch (level) {
    case 'low':
      return 0.14;
    case 'medium':
      return 0.28;
    case 'high':
      return 0.48;
  }
}

export class MenuAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volumeLevel: MenuAudioVolume = 'medium';
  private lastFocusPlayedAt = 0;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setVolumeLevel(level: MenuAudioVolume) {
    this.volumeLevel = level;
  }

  getVolumeLevel(): MenuAudioVolume {
    return this.volumeLevel;
  }

  play(kind: MenuSoundKind) {
    if (!this.enabled) return;
    if (kind === 'focus') {
      const now = Date.now();
      if (now - this.lastFocusPlayedAt < 55) return;
      this.lastFocusPlayedAt = now;
    }
    this.triggerTone(kind);
  }

  playTestSound() {
    this.triggerTone('select');
    if (typeof window !== 'undefined') {
      window.setTimeout(() => this.triggerTone('toggle'), 95);
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private triggerTone(kind: MenuSoundKind) {
    const ctx = this.getAudioContext();
    if (!ctx) return;
    const baseGain = gainForMenuVolume(this.volumeLevel);
    const now = ctx.currentTime;

    const emitOsc = (
      type: OscillatorType,
      freqStart: number,
      freqEnd: number,
      durationSec: number,
      peakScale: number,
      offsetSec = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = now + offsetSec;
      const t1 = t0 + durationSec;

      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t1);
      }

      const peak = Math.max(0.001, baseGain * peakScale);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.01);
    };

    switch (kind) {
      case 'focus':
        emitOsc('sine', 520, 440, 0.038, 0.35);
        break;
      case 'select':
        emitOsc('triangle', 660, 660, 0.075, 0.55);
        emitOsc('sine', 990, 990, 0.085, 0.3, 0.015);
        break;
      case 'back':
        emitOsc('sine', 460, 310, 0.075, 0.45);
        break;
      case 'toggle':
        emitOsc('sine', 740, 880, 0.06, 0.48);
        break;
      case 'error':
        emitOsc('triangle', 190, 140, 0.11, 0.5);
        break;
    }
  }
}

export const menuAudio = new MenuAudioEngine();

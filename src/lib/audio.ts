type CueType = 'click' | 'night' | 'day' | 'vote' | 'reveal' | 'eliminated' | 'victory';

const MUTE_KEY = 'shadow_syndicate_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, String(this.muted));
    } catch {
      // ignore storage errors
    }
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType, gainPeak: number, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public play(cue: CueType) {
    switch (cue) {
      case 'click':
        this.tone(540, 0.06, 'triangle', 0.04);
        break;
      case 'reveal':
        this.tone(220, 0.35, 'sine', 0.07, 0);
        this.tone(330, 0.45, 'sine', 0.06, 0.12);
        break;
      case 'night':
        this.tone(196, 0.45, 'sine', 0.08, 0);
        this.tone(146.83, 0.65, 'sine', 0.07, 0.22);
        break;
      case 'day':
        this.tone(392, 0.2, 'triangle', 0.06, 0);
        this.tone(493.88, 0.28, 'triangle', 0.06, 0.11);
        break;
      case 'vote':
        this.tone(440, 0.15, 'square', 0.03, 0);
        this.tone(587.33, 0.22, 'triangle', 0.05, 0.1);
        break;
      case 'eliminated':
        this.tone(185, 0.3, 'sawtooth', 0.05, 0);
        this.tone(130.81, 0.55, 'triangle', 0.07, 0.16);
        break;
      case 'victory':
        this.tone(392, 0.18, 'triangle', 0.06, 0);
        this.tone(493.88, 0.18, 'triangle', 0.06, 0.12);
        this.tone(587.33, 0.22, 'triangle', 0.07, 0.24);
        this.tone(783.99, 0.45, 'sine', 0.08, 0.36);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();

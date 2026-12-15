class GameAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(mute: boolean) {
    this.muted = mute;
  }

  isMuted(): boolean {
    return this.muted;
  }

  playTone(freq: number, duration = 0.08, type: OscillatorType = 'triangle', gainPeak = 0.08) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone(460, 0.05, 'sine', 0.05);
  }

  playPositive() {
    this.playTone(523.25, 0.09, 'triangle', 0.07);
    window.setTimeout(() => this.playTone(659.25, 0.12, 'triangle', 0.07), 65);
  }

  playSteady() {
    this.playTone(392, 0.09, 'triangle', 0.05);
  }

  playWarning() {
    this.playTone(210, 0.14, 'sawtooth', 0.05);
  }

  playEnding(kind: 'champion' | 'progress' | 'turnover') {
    if (kind === 'champion') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        window.setTimeout(() => this.playTone(f, 0.14, 'triangle', 0.07), idx * 80);
      });
    } else if (kind === 'progress') {
      [440, 523.25, 659.25].forEach((f, idx) => {
        window.setTimeout(() => this.playTone(f, 0.13, 'triangle', 0.06), idx * 90);
      });
    } else {
      [293.66, 246.94, 196].forEach((f, idx) => {
        window.setTimeout(() => this.playTone(f, 0.16, 'sine', 0.06), idx * 100);
      });
    }
  }
}

export const gameAudio = new GameAudio();

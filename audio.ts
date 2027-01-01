// Crisp, gentle chiptune Web Audio synthesizer (zero external assets)
class RetroAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.04,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  slash(): void {
    this.playTone(420, 0.06, 'triangle', 0.022, 0, 140);
  }

  crit(): void {
    this.playTone(680, 0.08, 'square', 0.028, 0, 260);
    this.playTone(980, 0.09, 'triangle', 0.025, 0.03, 520);
  }

  coin(): void {
    this.playTone(988, 0.055, 'sine', 0.024, 0);
    this.playTone(1319, 0.085, 'sine', 0.02, 0.045);
  }

  upgrade(): void {
    this.playTone(523, 0.06, 'triangle', 0.04, 0);
    this.playTone(659, 0.06, 'triangle', 0.04, 0.05);
    this.playTone(784, 0.1, 'triangle', 0.04, 0.1);
  }

  levelUp(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this.playTone(f, 0.13, 'triangle', 0.045, i * 0.075));
  }

  bossClear(): void {
    const notes = [523, 659, 784, 659, 784, 1046];
    notes.forEach((f, i) => this.playTone(f, 0.18, 'square', 0.035, i * 0.09));
  }

  defeat(): void {
    this.playTone(280, 0.22, 'sawtooth', 0.03, 0, 150);
    this.playTone(200, 0.3, 'sawtooth', 0.025, 0.18, 95);
  }

  gachaReveal(highRarity: boolean): void {
    if (highRarity) {
      [587, 740, 880, 1175].forEach((f, i) => this.playTone(f, 0.18, 'triangle', 0.048, i * 0.08));
    } else {
      this.playTone(523, 0.08, 'triangle', 0.035, 0);
      this.playTone(659, 0.12, 'triangle', 0.035, 0.06);
    }
  }

  timerComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.12, 0.24, 0.36, 0.56, 0.68];
    notes.forEach((f, i) => this.playTone(f, 0.24, 'triangle', 0.06, delays[i]));
  }
}

export const audio = new RetroAudio();

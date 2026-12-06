class SleighAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    duration = 0.12,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore Web Audio autoplay blocks
    }
  }

  public playPlace(stackHeight = 0): void {
    const pitchBoost = 1 + Math.min(stackHeight, 3) * 0.08 + (Math.random() - 0.5) * 0.04;
    this.playTone(523.25 * pitchBoost, 0.12, 'triangle', 0.085, 0);
    this.playTone(659.25 * pitchBoost, 0.15, 'triangle', 0.075, 0.05);
  }

  public playRotate(): void {
    this.playTone(466.16, 0.07, 'sine', 0.05, 0);
  }

  public playUndo(): void {
    this.playTone(392, 0.09, 'triangle', 0.055, 0);
    this.playTone(329.63, 0.1, 'triangle', 0.045, 0.045);
  }

  public playError(): void {
    this.playTone(175, 0.14, 'sawtooth', 0.035, 0);
  }

  public playTakeoff(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.26, 'triangle', 0.08, idx * 0.085);
    });
  }

  public playUpgrade(): void {
    this.playTone(587.33, 0.15, 'triangle', 0.085, 0);
    this.playTone(739.99, 0.18, 'triangle', 0.085, 0.075);
    this.playTone(880, 0.28, 'triangle', 0.095, 0.15);
  }
}

export const sleighAudio = new SleighAudio();

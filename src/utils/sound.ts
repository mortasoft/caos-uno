class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delay = 0,
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCard() {
    this.tone(420, 0.08, 'triangle', 0.09);
    this.tone(580, 0.09, 'sine', 0.05, 0.03);
  }

  public drawCard() {
    this.tone(240, 0.09, 'sine', 0.07);
  }

  public stackChaos() {
    this.tone(330, 0.1, 'sawtooth', 0.06, 0);
    this.tone(440, 0.12, 'sawtooth', 0.06, 0.06);
    this.tone(587, 0.16, 'triangle', 0.08, 0.12);
  }

  public swapHands() {
    this.tone(520, 0.09, 'triangle', 0.08, 0);
    this.tone(390, 0.09, 'triangle', 0.08, 0.07);
    this.tone(660, 0.14, 'triangle', 0.08, 0.14);
  }

  public unoCall() {
    this.tone(660, 0.1, 'square', 0.06, 0);
    this.tone(880, 0.18, 'triangle', 0.09, 0.08);
  }

  public tickUrgent() {
    this.tone(920, 0.045, 'square', 0.04);
  }

  public winFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, 'triangle', 0.09, idx * 0.09);
    });
  }
}

export const sound = new SoundManager();

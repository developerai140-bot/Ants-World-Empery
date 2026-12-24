export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private rainGain: GainNode | null = null;
  private rainActive = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(mute || !this.rainActive ? 0 : 0.035, this.ctx.currentTime, 0.25);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setRainAmbience(active: boolean): void {
    this.rainActive = active;
    if (!this.ctx) return;
    if (active && !this.rainGain) {
      const bufSize = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = last * 1.9;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.6;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.rainGain = gain;
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(
        active && !this.muted ? 0.035 : 0,
        this.ctx.currentTime,
        0.4,
      );
    }
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.tone(460 * jitter, 310 * jitter, 0.055, 'triangle', 0.07);
  }

  public playBeacon(): void {
    this.tone(520, 780, 0.12, 'sine', 0.09);
    this.tone(780, 1040, 0.16, 'triangle', 0.05, 0.06);
  }

  public playDeposit(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.tone(640 * jitter, 860 * jitter, 0.09, 'sine', 0.055);
  }

  public playHatch(): void {
    this.tone(280, 520, 0.11, 'triangle', 0.09);
    this.tone(560, 720, 0.12, 'sine', 0.06, 0.07);
  }

  public playUpgrade(): void {
    this.tone(392, 392, 0.14, 'triangle', 0.09, 0);
    this.tone(493.88, 493.88, 0.14, 'triangle', 0.09, 0.08);
    this.tone(587.33, 783.99, 0.28, 'sine', 0.1, 0.16);
  }

  public playHit(heavy = false): void {
    const jitter = 0.92 + Math.random() * 0.16;
    if (heavy) {
      this.tone(180 * jitter, 58, 0.14, 'sawtooth', 0.095);
    } else {
      this.tone(260 * jitter, 110 * jitter, 0.07, 'square', 0.04);
    }
  }

  public playAcid(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.tone(820 * jitter, 260 * jitter, 0.11, 'sawtooth', 0.045);
  }

  public playEnemyKill(): void {
    this.tone(220, 90, 0.16, 'sawtooth', 0.08);
    this.tone(440, 620, 0.12, 'triangle', 0.06, 0.05);
  }

  public playWaveHorn(): void {
    this.tone(146.8, 138.6, 0.55, 'sawtooth', 0.075);
    this.tone(220.0, 207.7, 0.5, 'triangle', 0.05, 0.08);
  }

  public playVictory(): void {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((n, i) => {
      this.tone(n, n, 0.28 + (i === 3 ? 0.35 : 0), 'triangle', 0.095, i * 0.12);
    });
  }

  public playDefeat(): void {
    this.tone(260, 195, 0.28, 'sawtooth', 0.08, 0);
    this.tone(195, 110, 0.48, 'sawtooth', 0.09, 0.22);
  }
}

/**
 * Optional subtle Web Audio feedback engine for simulated playback & voice previews.
 * Clearly disclosed as locally synthesized ambient tone cadence (never claimed to be real ElevenLabs neural audio).
 */
export class DemoToneEngine {
  private ctx: AudioContext | null = null;
  private intervalId: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  startCadence(baseHz: number, volume: number, peaks: number[], getStepIndex: () => number): void {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || volume <= 0.01) return;

    const triggerPulse = () => {
      if (!this.ctx) return;
      const idx = Math.max(0, Math.min(peaks.length - 1, getStepIndex()));
      const peak = peaks[idx] ?? 0.5;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * (0.92 + peak * 0.22), this.ctx.currentTime);

      const safeGain = Math.min(0.035, volume * 0.035 * peak);
      gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, safeGain), this.ctx.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.16);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.17);
    };

    triggerPulse();
    this.intervalId = window.setInterval(triggerPulse, 220);
  }

  playShortPreview(baseHz: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || volume <= 0.01) return;

    const notes = [baseHz, baseHz * 1.125, baseHz * 1.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const startAt = ctx.currentTime + i * 0.11;
      osc.frequency.setValueAtTime(freq, startAt);

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(Math.min(0.04, volume * 0.04), startAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.12);
    });
  }

  stop(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}

export const demoToneEngine = new DemoToneEngine();

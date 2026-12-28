/**
 * Synthesized glass-chime and soft liquid droplet sound effects using Web Audio API.
 * Requires zero external audio assets and gracefully no-ops when muted or unsupported.
 */
class PotionSoundEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playStart(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /** Soft liquid glug + sparkling rising bubbles for pouring/mixing */
  public playPour(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const droplets = [
      { t: 0.0, f0: 280, f1: 560, v: 0.06 },
      { t: 0.11, f0: 360, f1: 720, v: 0.05 },
      { t: 0.23, f0: 420, f1: 880, v: 0.045 },
      { t: 0.37, f0: 340, f1: 680, v: 0.04 },
      { t: 0.54, f0: 510, f1: 1020, v: 0.035 },
      { t: 0.72, f0: 460, f1: 930, v: 0.03 },
    ];

    for (const d of droplets) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(d.f0, now + d.t);
      osc.frequency.exponentialRampToValueAtTime(d.f1, now + d.t + 0.085);

      gain.gain.setValueAtTime(0.0001, now + d.t);
      gain.gain.exponentialRampToValueAtTime(d.v, now + d.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + d.t + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + d.t);
      osc.stop(now + d.t + 0.13);
    }
  }

  /** Warm crystalline glass chord played when a focus session finishes */
  public playComplete(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Gentle liquid pour followed by harmonic glass bell arpeggio
    this.playPour(false);

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + 0.25 + i * 0.11;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const overGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2.0, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.075, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);

      overGain.gain.setValueAtTime(0.0001, t);
      overGain.gain.exponentialRampToValueAtTime(0.018, t + 0.015);
      overGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 1.5);
      overtone.stop(t + 0.7);
    });
  }

  /** Soft lantern bell + airy shimmer for clearing fog on Lantern Island */
  public playFogReveal(muted: boolean, rarity: 'common' | 'uncommon' | 'rare' | 'mythic') {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const chords: Record<typeof rarity, number[]> = {
      common: [392.0, 523.25],
      uncommon: [440.0, 554.37, 659.25],
      rare: [493.88, 659.25, 739.99, 987.77],
      mythic: [523.25, 659.25, 783.99, 987.77, 1318.51],
    };

    const notes = chords[rarity];
    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = rarity === 'common' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(rarity === 'mythic' ? 0.065 : 0.048, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (rarity === 'mythic' ? 1.85 : 1.05));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + (rarity === 'mythic' ? 1.9 : 1.1));
    });
  }
}

export const soundEngine = new PotionSoundEngine();

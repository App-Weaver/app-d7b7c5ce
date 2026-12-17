/**
 * Procedural Web Audio API synthesizer + Haptics engine for QuillCraft.
 * Zero external audio files — generates warm tactile paper clicks, pinch snaps,
 * ascending-pitch glue-set chimes, and completion arpeggios.
 */

class QuillAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private soundEnabled = true;
  private hapticsEnabled = true;

  setPreferences(sound: boolean, haptics: boolean) {
    this.soundEnabled = sound;
    this.hapticsEnabled = haptics;
  }

  private ensureContext(): AudioContext | null {
    if (!this.soundEnabled || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    // 20ms mono white-noise buffer for crisp 15ms paper-rustle bursts
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.02));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private vibrate(pattern: number | number[]) {
    if (!this.hapticsEnabled || typeof navigator === "undefined") return;
    try {
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  /**
   * Paper-rustle tick while holding the slotted tool:
   * 15ms bandpass noise burst + subtle rising-pitch paper click every ~60ms.
   * progress in [0, 1].
   */
  playWindTick(progress: number) {
    const ctx = this.ensureContext();
    this.vibrate(5);
    if (!ctx) return;

    const now = ctx.currentTime;
    const p = Math.max(0, Math.min(1, progress));

    // 1. 15ms bandpass-filtered noise burst (paper rustle)
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1400 + p * 2200, now);
    bp.Q.value = 2.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.003);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);

    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.016);

    // 2. Subtle rising-pitch tactile tick
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "triangle";
    const baseFreq = 360 + p * 480;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.015);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.045, now + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  /**
   * Soft elastic spring-open release sound when letting go of the winding pad.
   */
  playReleaseSettle() {
    const ctx = this.ensureContext();
    this.vibrate(10);
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Crisp paper crimp / pinch snap when morphing coil shape.
   */
  playPinchSnap() {
    const ctx = this.ensureContext();
    this.vibrate(12);
    if (!ctx) return;

    const now = ctx.currentTime;
    // Short filtered noise burst + woody pitch pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /**
   * Warm glue-set marimba chime on 5-point lock-in.
   * Ascending pitch shift (+1 to +2 semitones per consecutive streak step).
   */
  playLockChime(streak = 1) {
    const ctx = this.ensureContext();
    this.vibrate([12, 24, 18]);
    if (!ctx) return;

    const now = ctx.currentTime;
    // Pentatonic-friendly semitone climb clamped to +12 semitones
    const semitones = Math.min(12, Math.max(0, (streak - 1) * 1.5));
    const rootFreq = 523.25 * Math.pow(2, semitones / 12); // C5 upward

    [rootFreq, rootFreq * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? "sine" : "triangle";
      const t0 = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.07, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  }

  /**
   * Gentle wooden tap when a coil is dropped near a slot without meeting all 5 criteria.
   */
  playMismatchTap() {
    const ctx = this.ensureContext();
    this.vibrate(14);
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Celebratory warm harp arpeggio on completing a card.
   */
  playCompletionArpeggio() {
    const ctx = this.ensureContext();
    this.vibrate([18, 40, 22, 40, 32]);
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]; // C5 E5 G5 C6 E6
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const t0 = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.7);
    });
  }
}

export const quillAudio = new QuillAudioEngine();

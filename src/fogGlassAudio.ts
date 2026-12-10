import { connectSpatialMaster } from './spatialMaster';

/**
 * Realistic procedural Foley audio for Channel 4 (Frosted Glass):
 *   - ZERO music, ZERO constant drone, ZERO background static!
 *   - Fires ONLY when physically required:
 *       1. Crisp hollow knuckle-on-glass knocks (frames 52, 66, 92)
 *       2. Realistic damp palm-wiping-condensation-glass sweeps (frames 134..181 and 194..238)
 */
export class FogGlassAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled = false;
  private playing = true;
  private lastFrame = -1;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    connectSpatialMaster(ctx, master, {
      roomWet: 0.16,
      roomDecay: 0.85,
      roomDampHz: 3100,
      widthSec: 0.007,
    });

    // 2.0s clean filtered pink-noise buffer used strictly for brief transient knock clicks & damp glass wipe friction
    const length = Math.floor(ctx.sampleRate * 2.0);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.055;
        b1 = 0.985 * b1 + w * 0.14;
        b2 = 0.930 * b2 + w * 0.28;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 0.45));
      }
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.noiseBuffer = buffer;
    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && this.playing ? 0.92 : 0.0001;
    this.masterGain.gain.setTargetAtTime(target, now, 0.36);
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    if (next) {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().then(() => this.updateGainEnvelope());
      }
    } else {
      this.lastFrame = -1;
    }
    this.updateGainEnvelope();
  }

  public setPlaying(next: boolean) {
    this.playing = next;
    if (!next) {
      this.lastFrame = -1;
    }
    this.updateGainEnvelope();
  }

  public triggerFrame(frameIndex: number) {
    if (!this.enabled || !this.playing) return;
    if (frameIndex === this.lastFrame) return;
    this.lastFrame = frameIndex;

    const ctx = this.ctx;
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    // Exact physical knocks synced to knuckle-glass impacts (u = 0.1733, 0.2200, 0.3067)
    if (frameIndex === 52) {
      this.playGlassKnock(0.82, 1.0);
    } else if (frameIndex === 66) {
      this.playGlassKnock(0.90, 1.04);
    } else if (frameIndex === 92) {
      // Slightly heavier, insistent third knock
      this.playGlassKnock(1.12, 0.94);
    }

    // Exact damp-glass palm wiping sounds synced strictly to the two sweeping arcs!
    if (frameIndex === 134) {
      this.playGlassWipe(1.52, 0.92, 620, 980); // Stroke 1: left-center -> upper-right
    } else if (frameIndex === 194) {
      this.playGlassWipe(1.42, 0.85, 760, 520); // Stroke 2: upper-right -> lower-left
    }
  }

  /**
   * Realistic physical knuckle knock on thick window glass:
   *   - Tight 6ms dry knuckle impact click
   *   - Crisp hollow glass pane modal resonance (465 Hz & 1240 Hz)
   *   - Brief low thump of the glass frame (155 Hz -> 82 Hz)
   */
  private playGlassKnock(strength: number, pitchScale: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    // 1. Hollow pane thump
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(162 * pitchScale, now);
    body.frequency.exponentialRampToValueAtTime(78 * pitchScale, now + 0.055);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.36 * strength, now + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    body.connect(bodyGain);
    bodyGain.connect(this.masterGain!);
    body.start(now);
    body.stop(now + 0.085);

    // 2. Primary glass modal resonance (~470 Hz)
    const mode1 = ctx.createOscillator();
    const m1Gain = ctx.createGain();
    mode1.type = 'triangle';
    mode1.frequency.setValueAtTime(472 * pitchScale, now);
    mode1.frequency.exponentialRampToValueAtTime(438 * pitchScale, now + 0.06);
    m1Gain.gain.setValueAtTime(0.0001, now);
    m1Gain.gain.linearRampToValueAtTime(0.18 * strength, now + 0.002);
    m1Gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    mode1.connect(m1Gain);
    m1Gain.connect(this.masterGain!);
    mode1.start(now);
    mode1.stop(now + 0.095);

    // 3. Secondary bright glass tap harmonic (~1260 Hz)
    const mode2 = ctx.createOscillator();
    const m2Gain = ctx.createGain();
    mode2.type = 'sine';
    mode2.frequency.setValueAtTime(1260 * pitchScale, now);
    m2Gain.gain.setValueAtTime(0.0001, now);
    m2Gain.gain.linearRampToValueAtTime(0.095 * strength, now + 0.0015);
    m2Gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    mode2.connect(m2Gain);
    m2Gain.connect(this.masterGain!);
    mode2.start(now);
    mode2.stop(now + 0.05);

    // 4. Dry knuckle-on-glass surface transient click
    if (this.noiseBuffer) {
      const click = ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1950 * pitchScale;
      bp.Q.value = 2.0;

      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(0.32 * strength, now + 0.002);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

      click.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain!);
      click.start(now, Math.random() * 0.8, 0.03);
    }
  }

  /**
   * Realistic soft damp-palm wiping condensation off glass:
   *   - Smooth velocity-shaped skin-on-wet-glass friction swish (gentle bandpass glide, never harsh)
   *   - Delicate wet-glass rubbery/skin pressure whisper at peak palm pressure
   */
  private playGlassWipe(durationSec: number, strength: number, startHz: number, endHz: number) {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    // 1. Soft damp friction sweep
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(startHz, now);
    bp.frequency.linearRampToValueAtTime(Math.max(startHz, endHz) * 1.12, now + durationSec * 0.45);
    bp.frequency.exponentialRampToValueAtTime(endHz, now + durationSec);
    bp.Q.value = 1.6;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1850;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18 * strength, now + durationSec * 0.22);
    g.gain.linearRampToValueAtTime(0.14 * strength, now + durationSec * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain!);
    src.start(now, Math.random() * 0.6, durationSec + 0.05);

    // 2. Subtle organic wet-glass friction resonance (very soft, realistic damp skin grip!)
    const sq = ctx.createOscillator();
    const sqGain = ctx.createGain();
    const sqBp = ctx.createBiquadFilter();
    sq.type = 'sine';
    sq.frequency.setValueAtTime(startHz * 1.45, now + durationSec * 0.12);
    sq.frequency.exponentialRampToValueAtTime(endHz * 1.35, now + durationSec * 0.85);

    sqBp.type = 'bandpass';
    sqBp.frequency.value = 1150;
    sqBp.Q.value = 2.5;

    sqGain.gain.setValueAtTime(0.0001, now);
    sqGain.gain.setValueAtTime(0.0001, now + durationSec * 0.14);
    sqGain.gain.linearRampToValueAtTime(0.018 * strength, now + durationSec * 0.42);
    sqGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.88);

    sq.connect(sqBp);
    sqBp.connect(sqGain);
    sqGain.connect(this.masterGain!);
    sq.start(now + durationSec * 0.12);
    sq.stop(now + durationSec * 0.92);
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.noiseBuffer = null;
  }
}

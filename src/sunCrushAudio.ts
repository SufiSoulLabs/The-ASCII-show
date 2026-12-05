import { SC_TOTAL_FRAMES } from './sunCrushFrames';
import { connectSpatialMaster } from './spatialMaster';

/**
 * Pure deep-space atmospheric soundscape for Channel 3 (non-musical, zero harsh static):
 *   - Vast, velvety sub-bass cosmic presence + dark cavernous solar breath (strictly <= 145 Hz)
 *   - During the struggle: deep gravitational pressure compression & muffled seismic sub-pulses
 *     (zero chords/melodies, zero noisy static!)
 *   - Sudden soft vacuum drop into ABSOLUTE DEAD SILENCE during the pitch-black blackout
 *   - Whisper-quiet airy glass-breath shimmer as the sun's spirit flickers back in the dark,
 *     then the vast deep solar atmosphere slowly inhales back to life
 */
export class SunCrushAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Vast deep-space sub-atmospheric hum (pure smooth sine foundation + subtle beating sub-overtone)
  private subOscA: OscillatorNode | null = null;
  private subOscB: OscillatorNode | null = null;
  private subOscC: OscillatorNode | null = null;
  private subFilter: BiquadFilterNode | null = null;
  private subGain: GainNode | null = null;

  // Dark velvety brown-rumble solar breath (strictly lowpass <= 145 Hz — warm felt air, zero hiss!)
  private breathSource: AudioBufferSourceNode | null = null;
  private breathFilter: BiquadFilterNode | null = null;
  private breathGain: GainNode | null = null;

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
      roomWet: 0.17,
      roomDecay: 1.9,
      roomDampHz: 1800,
      widthSec: 0.01,
    });

    // 1. Deep, dark cavernous brownian air bed (filtered strictly below 145 Hz — pure warm space depth)
    const length = Math.floor(ctx.sampleRate * 4.0);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let acc = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        acc = (acc + 0.015 * w) / 1.015;
        data[i] = Math.max(-1, Math.min(1, acc * 3.1));
      }
      const fade = 320;
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const tail = length - fade + i;
        data[tail] = data[tail] * (1 - t) + data[i] * t;
      }
    }

    const breathSource = ctx.createBufferSource();
    breathSource.buffer = buffer;
    breathSource.loop = true;

    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = 'lowpass';
    breathFilter.frequency.value = 105;
    breathFilter.Q.value = 0.55;

    const breathGain = ctx.createGain();
    breathGain.gain.value = 0.14;

    breathSource.connect(breathFilter);
    breathFilter.connect(breathGain);
    breathGain.connect(master);
    breathSource.start();

    // 2. Vast cosmic gravitational sub-hum (non-musical deep space weight: ~55 Hz + 55.6 Hz slow beat + 110 Hz warm body)
    const subOscA = ctx.createOscillator();
    subOscA.type = 'sine';
    subOscA.frequency.value = 55.0;

    const subOscB = ctx.createOscillator();
    subOscB.type = 'sine';
    subOscB.frequency.value = 55.55; // Slow 0.55 Hz hypnotic cosmic breathing pulse

    const subOscC = ctx.createOscillator();
    subOscC.type = 'sine';
    subOscC.frequency.value = 110.0; // Warm audible octave for laptop speakers (pure sine, zero buzz)

    const gainC = ctx.createGain();
    gainC.gain.value = 0.28;

    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 165;
    subFilter.Q.value = 0.7;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.19;

    subOscA.connect(subFilter);
    subOscB.connect(subFilter);
    subOscC.connect(gainC);
    gainC.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(master);

    subOscA.start();
    subOscB.start();
    subOscC.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.subOscA = subOscA;
    this.subOscB = subOscB;
    this.subOscC = subOscC;
    this.subFilter = subFilter;
    this.subGain = subGain;
    this.breathSource = breathSource;
    this.breathFilter = breathFilter;
    this.breathGain = breathGain;

    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && this.playing ? 0.90 : 0.0001;
    this.masterGain.gain.setTargetAtTime(target, now, 0.20);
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

    const now = ctx.currentTime;
    const u = frameIndex / SC_TOTAL_FRAMES;

    const struggle =
      u >= 0.44 && u <= 0.74
        ? Math.sin(((u - 0.44) / 0.30) * Math.PI)
        : 0;
    const isBlackout = u >= 0.775 && u < 0.865;
    const isFlickerPhase = u >= 0.865 && u < 0.92;
    const rebirth = u >= 0.92 ? (u - 0.92) / 0.08 : 0;

    // 1. Dark cavernous solar air breath
    if (this.breathFilter && this.breathGain) {
      if (isBlackout || isFlickerPhase) {
        this.breathGain.gain.setTargetAtTime(0.0001, now, 0.06);
      } else {
        const life = u < 0.775 ? 1 - Math.max(0, (u - 0.68) / 0.095) : rebirth;
        // Slightly warmer, fuller deep air during the struggle — always velvety lowpass <= 145 Hz
        const cutoff = 95 + struggle * 50 + rebirth * 25;
        const gain = Math.max(0.0001, (0.14 + struggle * 0.09) * life);
        this.breathFilter.frequency.setTargetAtTime(cutoff, now, 0.16);
        this.breathGain.gain.setTargetAtTime(gain, now, 0.14);
      }
    }

    // 2. Vast deep-space sub-atmospheric presence
    if (this.subOscA && this.subOscB && this.subOscC && this.subFilter && this.subGain) {
      if (isBlackout || isFlickerPhase) {
        this.subGain.gain.setTargetAtTime(0.0001, now, 0.06);
      } else {
        const life = u < 0.775 ? 1 - Math.max(0, (u - 0.68) / 0.095) : rebirth;
        // Subtle heavy downward gravitational bend during the crush
        const bend = struggle * 4.0;
        this.subOscA.frequency.setTargetAtTime(55.0 - bend, now, 0.18);
        this.subOscB.frequency.setTargetAtTime(55.55 - bend + struggle * 0.9, now, 0.18);
        this.subOscC.frequency.setTargetAtTime(110.0 - bend * 2.0, now, 0.18);
        this.subFilter.frequency.setTargetAtTime(155 + struggle * 65, now, 0.16);
        this.subGain.gain.setTargetAtTime(Math.max(0.0001, (0.18 + struggle * 0.09) * life), now, 0.14);
      }
    }

    // 3. Muffled deep gravitational pressure swells synced to the 3 plasma flare eruptions during the struggle
    if (frameIndex === 146) {
      this.playDeepPressureWave(0.75, 1.3);
    } else if (frameIndex === 170) {
      this.playDeepPressureWave(1.0, 1.55);
    } else if (frameIndex === 194) {
      this.playDeepPressureWave(0.85, 1.15);
    } else if (frameIndex === Math.round(SC_TOTAL_FRAMES * 0.745)) {
      this.playVacuumDrop();
    } else if (frameIndex === Math.round(SC_TOTAL_FRAMES * 0.866)) {
      // Soft ethereal atmospheric shimmer in total darkness — NOT a chime or melody!
      this.playVoidBreathGlint(310, 0.036, 0.55);
    } else if (frameIndex === Math.round(SC_TOTAL_FRAMES * 0.898)) {
      this.playVoidBreathGlint(392, 0.052, 0.75);
    } else if (frameIndex === Math.round(SC_TOTAL_FRAMES * 0.925)) {
      this.playAtmosphericBloom();
    }
  }

  /**
   * Deep, velvety non-musical pressure wave (pure low resonant swell for plasma eruption weight)
   */
  private playDeepPressureWave(intensity: number, durationSec: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + durationSec * 0.85);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(170, now);
    lp.frequency.exponentialRampToValueAtTime(70, now + durationSec);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain!);

    osc.start(now);
    osc.stop(now + durationSec + 0.06);
  }

  /**
   * Hollow deep vacuum collapse right as the sun is snuffed into dead silence
   */
  private playVacuumDrop() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.58);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  /**
   * Whisper-quiet ethereal atmospheric glint in pitch-black silence (pure sine fade, zero bell/melody)
   */
  private playVoidBreathGlint(freq: number, peakGain: number, durationSec: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + durationSec);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peakGain, now + durationSec * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  }

  /**
   * Warm deep atmospheric inhale as the sun blooms back to full size
   */
  private playAtmosphericBloom() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(82, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 1.4);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  public dispose() {
    for (const node of [this.breathSource, this.subOscA, this.subOscB, this.subOscC]) {
      if (node) {
        try {
          node.stop();
        } catch {
          // Ignore already stopped
        }
      }
    }
    this.breathSource = null;
    this.subOscA = null;
    this.subOscB = null;
    this.subOscC = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.subFilter = null;
    this.subGain = null;
    this.breathFilter = null;
    this.breathGain = null;
  }
}

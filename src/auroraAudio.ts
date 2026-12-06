import { AURORA_SURGE_PEAK_FRAME, AU_TOTAL_FRAMES } from './channelMeta';
import { connectSpatialMaster } from './spatialMaster';

/**
 * Procedural Web Audio soundscape for Channel 8 (Aurora Borealis):
 *   1. Sacred minimalism (Eno / Pärt): solitary, slow, woody solo cello cantus firmus & fragile glass harmonics
 *   2. Hyper-real Arctic stillness: sub-zero fjord air, distant singing lake-ice groans, and faint
 *      high-altitude electrostatic aurora whisper flickering only during the substorm peak
 *   4. Weightless shimmer clouds (Sigur Rós): wide stereo rising octave overtones blooming directly
 *      with the dancing green/magenta/violet light curtains in a vast 5.8-second frozen hall reverb
 */

// 4-bar slow, sacred solo-cello line in C Aeolian / Eb Major (each bar = 120 frames = 4.0s)
interface CelloBar {
  celloHz: number;
  subHz: number;
  shimmerHz: readonly [number, number, number, number];
}

const CELLO_PHRASES: readonly CelloBar[] = [
  // Bar 0 (0s–4s): C2 — deep frozen solitude under midnight stars
  {
    celloHz: 130.81, // C3 solo cello
    subHz: 65.41,    // C2 distant mountain resonance
    shimmerHz: [523.25, 783.99, 1174.66, 1567.98], // C5, G5, D6, G6
  },
  // Bar 1 (4s–8s): Ab2 — aching minor-sixth lift as the aurora gathers
  {
    celloHz: 103.83, // Ab2
    subHz: 51.91,    // Ab1
    shimmerHz: [622.25, 783.99, 1046.5, 1567.98],  // Eb5, G5, C6, G6
  },
  // Bar 2 (8s–12s): G2 — vast, radiant suspension beneath the substorm peak (f=264)
  {
    celloHz: 98.0,   // G2
    subHz: 49.0,     // G1 / Eb2 warmth
    shimmerHz: [622.25, 932.33, 1396.91, 1567.98], // Eb5, Bb5, F6, G6
  },
  // Bar 3 (12s–16s): D2 -> resolves effortlessly into C2 at frame 0
  {
    celloHz: 116.54, // Bb2 drifting gracefully back toward C3
    subHz: 58.27,    // Bb1
    shimmerHz: [587.33, 783.99, 1174.66, 1396.91], // D5, G5, D6, F6
  },
];

// Fragile, slow-bowed glass-harmonica swells hanging weightlessly in empty space
const GLASS_SWELLS: ReadonlyArray<{ frame: number; freq: number; peak: number; pan: number; dur: number }> = [
  { frame: 24, freq: 392.0, peak: 0.036, pan: -0.34, dur: 5.2 },   // G4
  { frame: 108, freq: 587.33, peak: 0.032, pan: 0.38, dur: 5.4 },  // D5
  { frame: 176, freq: 622.25, peak: 0.038, pan: -0.26, dur: 5.6 }, // Eb5
  { frame: 254, freq: 783.99, peak: 0.044, pan: 0.08, dur: 6.2 },  // G5 — pure crystal halo on peak
  { frame: 326, freq: 698.46, peak: 0.034, pan: -0.40, dur: 5.4 }, // F5
  { frame: 410, freq: 523.25, peak: 0.032, pan: 0.28, dur: 5.2 },  // C5
];

// Distant hyper-real frozen fjord lake-ice singing groans during the quieter starry breaths
const ICE_GROAN_FRAMES: ReadonlyArray<{ frame: number; startHz: number; endHz: number; pan: number; amp: number }> = [
  { frame: 64, startHz: 460, endHz: 96, pan: -0.68, amp: 0.042 },
  { frame: 394, startHz: 390, endHz: 84, pan: 0.64, amp: 0.036 },
];

interface ShimmerPair {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  gain: GainNode;
}

export class AuroraAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // 1. Arctic fjord air + faint real-world aurora electrostatic sky whisper
  private airSource: AudioBufferSourceNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private airGain: GainNode | null = null;

  private staticSource: AudioBufferSourceNode | null = null;
  private staticFilter: BiquadFilterNode | null = null;
  private staticGain: GainNode | null = null;

  // 2. Solitary, warm, woody solo cello + distant sub-bass resonance
  private celloSaw: OscillatorNode | null = null;
  private celloTri: OscillatorNode | null = null;
  private celloSub: OscillatorNode | null = null;
  private celloVibratoLfo: OscillatorNode | null = null;
  private celloVibratoDepth: GainNode | null = null;
  private celloBowFilter: BiquadFilterNode | null = null;
  private celloGain: GainNode | null = null;
  private subGain: GainNode | null = null;

  // 3. Weightless Sigur Rós rising octave shimmer clouds
  private shimmerPairs: ShimmerPair[] = [];
  private shimmerBusGain: GainNode | null = null;
  private shimmerFilter: BiquadFilterNode | null = null;

  private enabled = false;
  private playing = true;
  private lastFrame = -1;
  private activeBarIdx = -1;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;

    // Vast 5.8-second frozen fjord & cathedral sky hall reverb
    connectSpatialMaster(ctx, master, {
      roomWet: 0.56,
      roomDecay: 5.8,
      roomDampHz: 2900,
      widthSec: 0.026,
    });

    const bar0 = CELLO_PHRASES[0];

    // ------------------------------------------------------------------------
    // A. HYPER-REAL ARCTIC FJORD AIR (ultra-quiet sub-zero open space)
    // ------------------------------------------------------------------------
    const airLen = Math.floor(ctx.sampleRate * 4.0);
    const airBuf = ctx.createBuffer(2, airLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = airBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < airLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.12;
        b6 = w * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink));
      }
      const fade = 260;
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const tail = airLen - fade + i;
        data[tail] = data[tail] * (1 - t) + data[i] * t;
      }
    }

    const airSource = ctx.createBufferSource();
    airSource.buffer = airBuf;
    airSource.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 220;
    airFilter.Q.value = 1.05;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.024;

    airSource.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(master);
    airSource.start();

    // ------------------------------------------------------------------------
    // B. FAINT REAL-WORLD AURORA ELECTROSTATIC WHISPER / CRACKLE (surge-gated)
    // ------------------------------------------------------------------------
    const statLen = Math.floor(ctx.sampleRate * 3.0);
    const statBuf = ctx.createBuffer(2, statLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = statBuf.getChannelData(ch);
      let env = 0;
      for (let i = 0; i < statLen; i++) {
        // Delicate silky static hiss punctuated by sparse microscopic electrostatic sparks
        const base = (Math.random() * 2 - 1) * 0.18;
        if (Math.random() < 0.0014) {
          env = Math.max(env, 0.45 + Math.random() * 0.55);
        }
        env *= 0.965;
        const spark = (Math.random() * 2 - 1) * env;
        data[i] = Math.max(-1, Math.min(1, base + spark));
      }
      const fade = 200;
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const tail = statLen - fade + i;
        data[tail] = data[tail] * (1 - t) + data[i] * t;
      }
    }

    const staticSource = ctx.createBufferSource();
    staticSource.buffer = statBuf;
    staticSource.loop = true;

    const staticFilter = ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.value = 3400;
    staticFilter.Q.value = 1.9;

    const staticGain = ctx.createGain();
    staticGain.gain.value = 0.0001;

    staticSource.connect(staticFilter);
    staticFilter.connect(staticGain);
    staticGain.connect(master);
    staticSource.start();

    // ------------------------------------------------------------------------
    // C. SOLITARY WOODY SOLO CELLO (sacred minimalism — warm, intimate, human)
    // ------------------------------------------------------------------------
    const celloSaw = ctx.createOscillator();
    celloSaw.type = 'sawtooth';
    celloSaw.frequency.value = bar0.celloHz;

    const celloTri = ctx.createOscillator();
    celloTri.type = 'triangle';
    celloTri.frequency.value = bar0.celloHz;
    celloTri.detune.value = 2.8;

    // Gentle human bow vibrato (~4.6 Hz)
    const celloVibratoLfo = ctx.createOscillator();
    celloVibratoLfo.type = 'sine';
    celloVibratoLfo.frequency.value = 4.6;
    const celloVibratoDepth = ctx.createGain();
    celloVibratoDepth.gain.value = 4.5; // cents
    celloVibratoLfo.connect(celloVibratoDepth);
    celloVibratoDepth.connect(celloSaw.detune);
    celloVibratoDepth.connect(celloTri.detune);

    const sawMix = ctx.createGain();
    sawMix.gain.value = 0.46;
    const triMix = ctx.createGain();
    triMix.gain.value = 0.58;

    // Acoustic wooden cello body resonance filters
    const bodyLow = ctx.createBiquadFilter();
    bodyLow.type = 'peaking';
    bodyLow.frequency.value = 235;
    bodyLow.Q.value = 2.2;
    bodyLow.gain.value = 4.8;

    const bodyMid = ctx.createBiquadFilter();
    bodyMid.type = 'peaking';
    bodyMid.frequency.value = 465;
    bodyMid.Q.value = 2.6;
    bodyMid.gain.value = 2.8;

    // Silky bow-pressure lowpass (keeps cello warm & woody, never buzzy synth)
    const celloBowFilter = ctx.createBiquadFilter();
    celloBowFilter.type = 'lowpass';
    celloBowFilter.frequency.value = 540;
    celloBowFilter.Q.value = 0.7;

    const celloPan = ctx.createStereoPanner();
    celloPan.pan.value = -0.10;

    const celloGain = ctx.createGain();
    celloGain.gain.value = 0.12;

    celloSaw.connect(sawMix);
    celloTri.connect(triMix);
    sawMix.connect(bodyLow);
    triMix.connect(bodyLow);
    bodyLow.connect(bodyMid);
    bodyMid.connect(celloBowFilter);
    celloBowFilter.connect(celloGain);
    celloGain.connect(celloPan);
    celloPan.connect(master);

    // Distant mountain valley sub-resonance underneath the solo cello
    const celloSub = ctx.createOscillator();
    celloSub.type = 'sine';
    celloSub.frequency.value = bar0.subHz;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.13;
    celloSub.connect(subGain);
    subGain.connect(master);

    celloSaw.start();
    celloTri.start();
    celloVibratoLfo.start();
    celloSub.start();

    // ------------------------------------------------------------------------
    // D. WEIGHTLESS SIGUR RÓS RISING OCTAVE SHIMMER CLOUDS
    // ------------------------------------------------------------------------
    const shimmerFilter = ctx.createBiquadFilter();
    shimmerFilter.type = 'lowpass';
    shimmerFilter.frequency.value = 1850;
    shimmerFilter.Q.value = 0.55;

    const shimmerBusGain = ctx.createGain();
    shimmerBusGain.gain.value = 0.045;

    shimmerFilter.connect(shimmerBusGain);
    shimmerBusGain.connect(master);

    const shimmerPans = [-0.72, -0.26, 0.30, 0.74];
    const shimmerBaseAmps = [0.34, 0.28, 0.20, 0.14];
    const shimmerPairs: ShimmerPair[] = [];

    for (let i = 0; i < 4; i++) {
      const f = bar0.shimmerHz[i];
      const panner = ctx.createStereoPanner();
      panner.pan.value = shimmerPans[i];

      const pairGain = ctx.createGain();
      pairGain.gain.value = shimmerBaseAmps[i];

      const oscA = ctx.createOscillator();
      oscA.type = i < 2 ? 'triangle' : 'sine';
      oscA.frequency.value = f;
      oscA.detune.value = -6.5;

      const oscB = ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.value = f;
      oscB.detune.value = 6.5;

      oscA.connect(pairGain);
      oscB.connect(pairGain);
      pairGain.connect(panner);
      panner.connect(shimmerFilter);

      oscA.start();
      oscB.start();
      shimmerPairs.push({ oscA, oscB, gain: pairGain });
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.airSource = airSource;
    this.airFilter = airFilter;
    this.airGain = airGain;
    this.staticSource = staticSource;
    this.staticFilter = staticFilter;
    this.staticGain = staticGain;
    this.celloSaw = celloSaw;
    this.celloTri = celloTri;
    this.celloSub = celloSub;
    this.celloVibratoLfo = celloVibratoLfo;
    this.celloVibratoDepth = celloVibratoDepth;
    this.celloBowFilter = celloBowFilter;
    this.celloGain = celloGain;
    this.subGain = subGain;
    this.shimmerPairs = shimmerPairs;
    this.shimmerBusGain = shimmerBusGain;
    this.shimmerFilter = shimmerFilter;
    this.activeBarIdx = 0;

    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && this.playing ? 0.90 : 0.0001;
    this.masterGain.gain.setTargetAtTime(target, now, 0.30);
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
      this.activeBarIdx = -1;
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
    const u = frameIndex / AU_TOTAL_FRAMES;

    // Exact substorm surge curve synchronized with auroraFrames.ts
    const surge =
      Math.exp(-Math.pow((u - 0.55) / 0.11, 2)) * 0.96 +
      Math.exp(-Math.pow((u - 0.64) / 0.065, 2)) * 0.46;
    const slowBreath = 0.5 + 0.5 * Math.sin(u * Math.PI * 2.0 - 0.8);

    // 1. Glide solo cello & weightless shimmer clouds across the 4-bar sacred progression
    const barIdx = Math.floor(u * 4) % 4;
    if (barIdx !== this.activeBarIdx) {
      this.activeBarIdx = barIdx;
      const bar = CELLO_PHRASES[barIdx];

      if (this.celloSaw && this.celloTri && this.celloSub) {
        // Expressive, singing cello portamento glide
        this.celloSaw.frequency.setTargetAtTime(bar.celloHz, now, 0.36);
        this.celloTri.frequency.setTargetAtTime(bar.celloHz, now, 0.36);
        this.celloSub.frequency.setTargetAtTime(bar.subHz, now, 0.55);
      }

      for (let i = 0; i < this.shimmerPairs.length; i++) {
        const f = bar.shimmerHz[i];
        this.shimmerPairs[i].oscA.frequency.setTargetAtTime(f, now, 0.70);
        this.shimmerPairs[i].oscB.frequency.setTargetAtTime(f, now, 0.70);
      }
    }

    // 2. Sculpt solo cello bow pressure & expressive vibrato
    const barPhase = (u * 4) % 1;
    const bowArc = Math.sin(barPhase * Math.PI); // soft breath on each 4-second bow stroke
    if (this.celloBowFilter && this.celloGain && this.subGain && this.celloVibratoDepth) {
      this.celloBowFilter.frequency.setTargetAtTime(420 + bowArc * 170 + surge * 380, now, 0.25);
      this.celloGain.gain.setTargetAtTime(0.085 + bowArc * 0.042 + surge * 0.075, now, 0.24);
      this.subGain.gain.setTargetAtTime(0.10 + slowBreath * 0.03 + surge * 0.07, now, 0.30);
      this.celloVibratoDepth.gain.setTargetAtTime(3.2 + bowArc * 3.0 + surge * 3.8, now, 0.28);
    }

    // 3. Bloom weightless shimmer clouds directly with the dancing curtains
    if (this.shimmerBusGain && this.shimmerFilter) {
      this.shimmerFilter.frequency.setTargetAtTime(1400 + slowBreath * 500 + surge * 2600, now, 0.28);
      this.shimmerBusGain.gain.setTargetAtTime(0.034 + slowBreath * 0.018 + surge * 0.135, now, 0.26);
    }

    // Independent slow cloud-drift breathing per shimmer harmonic
    const baseAmps = [0.34, 0.28, 0.20, 0.14];
    for (let i = 0; i < this.shimmerPairs.length; i++) {
      const drift = 0.58 + 0.42 * Math.sin(u * Math.PI * 2 * (i + 1) + i * 1.4);
      const highLift = i >= 2 ? 0.55 + surge * 0.95 : 1.0;
      this.shimmerPairs[i].gain.gain.setTargetAtTime(baseAmps[i] * drift * highLift, now, 0.28);
    }

    // 4. Cold Arctic valley air + real high-altitude electrostatic aurora whisper at peak
    if (this.airFilter && this.airGain) {
      this.airFilter.frequency.setTargetAtTime(195 + slowBreath * 75 + surge * 130, now, 0.35);
      this.airGain.gain.setTargetAtTime(0.020 + slowBreath * 0.008 + surge * 0.012, now, 0.30);
    }
    if (this.staticFilter && this.staticGain) {
      // Ghostly aurora static whisper emerges ONLY when the substorm curtain dances rapidly
      const staticLevel = surge > 0.18 ? Math.pow((surge - 0.18) / 1.1, 1.35) * 0.024 : 0.0001;
      this.staticFilter.frequency.setTargetAtTime(2900 + surge * 1650, now, 0.22);
      this.staticGain.gain.setTargetAtTime(staticLevel, now, 0.22);
    }

    // 5. Fragile glass-harmonica swells floating in vast cold silence
    for (let i = 0; i < GLASS_SWELLS.length; i++) {
      const g = GLASS_SWELLS[i];
      if (g.frame === frameIndex) {
        this.playGlassHarmonic(g.freq, g.peak, g.pan, g.dur);
      }
    }

    // 6. Hyper-real distant singing frozen fjord lake-ice groans
    for (let i = 0; i < ICE_GROAN_FRAMES.length; i++) {
      const ice = ICE_GROAN_FRAMES[i];
      if (ice.frame === frameIndex) {
        this.playFrozenLakeGroan(ice.startHz, ice.endHz, ice.pan, ice.amp);
      }
    }

    // 7. Weightless cascading octave-shimmer cloud bloom right at the substorm peak
    if (frameIndex === AURORA_SURGE_PEAK_FRAME) {
      this.playShimmerCloudBloom();
    }
  }

  /**
   * Slow-bowed wet crystal glass harmonica tone: zero sharp attack, pure luminous suspension.
   */
  private playGlassHarmonic(freq: number, peak: number, pan: number, duration: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + duration * 0.34);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);
    osc2.detune.setValueAtTime(3.2, now);
    const overG = ctx.createGain();
    overG.gain.value = 0.18;

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3.0, now);
    const over3G = ctx.createGain();
    over3G.gain.value = 0.045;

    osc1.connect(env);
    osc2.connect(overG);
    overG.connect(env);
    osc3.connect(over3G);
    over3G.connect(env);

    env.connect(panner);
    panner.connect(this.masterGain!);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(now + duration + 0.1);
    osc2.stop(now + duration + 0.1);
    osc3.stop(now + duration + 0.1);
  }

  /**
   * Authentic Arctic frozen-lake thermal ice-sheet singing groan echoing from the far shore.
   */
  private playFrozenLakeGroan(startHz: number, endHz: number, pan: number, amp: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const dur = 2.6;

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(startHz * 1.1, now);
    bp.frequency.exponentialRampToValueAtTime(endHz * 1.1, now + dur * 0.72);
    bp.Q.value = 7.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.07);
    env.gain.exponentialRampToValueAtTime(amp * 0.32, now + 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    // Classic downward-gliding hollow harmonic chirp of flexing black ice
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + dur * 0.68);

    const oscRing = ctx.createOscillator();
    oscRing.type = 'sine';
    oscRing.frequency.setValueAtTime(startHz * 1.62, now);
    oscRing.frequency.exponentialRampToValueAtTime(endHz * 1.54, now + dur * 0.62);
    const ringG = ctx.createGain();
    ringG.gain.value = 0.32;

    osc.connect(bp);
    oscRing.connect(ringG);
    ringG.connect(bp);
    bp.connect(env);
    env.connect(panner);
    panner.connect(this.masterGain!);

    osc.start(now);
    oscRing.start(now);
    osc.stop(now + dur + 0.1);
    oscRing.stop(now + dur + 0.1);
  }

  /**
   * Weightless Sigur Rós cascading octave shimmer bloom rising into the sky at the substorm peak.
   */
  private playShimmerCloudBloom() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    // Luminous ascending EbMaj9 overtone mist (G5 -> Bb5 -> D6 -> G6 -> Bb6)
    const cloud = [
      { freq: 783.99, pan: -0.58, peak: 0.032, delay: 0.0, dur: 5.2 },
      { freq: 932.33, pan: 0.52, peak: 0.028, delay: 0.24, dur: 5.0 },
      { freq: 1174.66, pan: -0.28, peak: 0.022, delay: 0.48, dur: 4.8 },
      { freq: 1567.98, pan: 0.36, peak: 0.017, delay: 0.72, dur: 4.6 },
      { freq: 1864.66, pan: -0.10, peak: 0.011, delay: 0.96, dur: 4.2 },
    ];

    for (const c of cloud) {
      const start = now + c.delay;
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(c.pan, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(c.peak, start + 1.45);
      env.gain.exponentialRampToValueAtTime(0.0001, start + c.dur);

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(c.freq, start);
      oscA.detune.setValueAtTime(-5.5, start);

      const oscB = ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(c.freq, start);
      oscB.detune.setValueAtTime(5.5, start);

      oscA.connect(env);
      oscB.connect(env);
      env.connect(panner);
      panner.connect(this.masterGain!);

      oscA.start(start);
      oscB.start(start);
      oscA.stop(start + c.dur + 0.1);
      oscB.stop(start + c.dur + 0.1);
    }
  }

  public dispose() {
    const stopNode = (node: OscillatorNode | AudioBufferSourceNode | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // Ignore already stopped
      }
    };

    stopNode(this.airSource);
    stopNode(this.staticSource);
    stopNode(this.celloSaw);
    stopNode(this.celloTri);
    stopNode(this.celloSub);
    stopNode(this.celloVibratoLfo);

    this.airSource = null;
    this.staticSource = null;
    this.celloSaw = null;
    this.celloTri = null;
    this.celloSub = null;
    this.celloVibratoLfo = null;

    for (const p of this.shimmerPairs) {
      stopNode(p.oscA);
      stopNode(p.oscB);
    }
    this.shimmerPairs = [];

    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.airFilter = null;
    this.airGain = null;
    this.staticFilter = null;
    this.staticGain = null;
    this.celloVibratoDepth = null;
    this.celloBowFilter = null;
    this.celloGain = null;
    this.subGain = null;
    this.shimmerBusGain = null;
    this.shimmerFilter = null;
    this.activeBarIdx = -1;
  }
}

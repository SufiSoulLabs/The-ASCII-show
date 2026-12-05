import { SZ_TOTAL_FRAMES, evalBreathingDepthZ } from './scaleZoomFrames';
import { connectSpatialMaster } from './spatialMaster';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Dynamic cinematic Web Audio soundscape for Channel 6 (32.0s breathing cosmic-to-atomic loop):
 *   - Cathedral sub-bass & fifths on the Milky Way and Solar System
 *   - Warm atmospheric wind & leafy rustle entering Earth, Rainforest Canopy, and Sunlit Leaf
 *   - Velocity-sensitive scale-crossing swell (breathes with the variable-tempo zoom)
 *   - Breathless drop to near-total hushed silence inside the empty intra-atomic void (frames 758..815)
 *   - Fragile luminous harmonic chord blooming as the Carbon-12 nucleus emerges out of nothing (frame 816)
 *   - Seamless Macro = Micro swell dissolving the nucleus back into the Milky Way's deep resonance
 */
export class ScaleZoomAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private rushFilter: BiquadFilterNode | null = null;
  private rushGain: GainNode | null = null;
  private foliageFilter: BiquadFilterNode | null = null;
  private foliageGain: GainNode | null = null;
  private cosmicFilter: BiquadFilterNode | null = null;
  private cosmicGain: GainNode | null = null;
  private quantumFilter: BiquadFilterNode | null = null;
  private quantumGain: GainNode | null = null;
  private oscs: OscillatorNode[] = [];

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
      roomWet: 0.22,
      roomDecay: 2.3,
      roomDampHz: 3400,
      widthSec: 0.01,
    });

    // Seamless 3.5-second stereo pink noise buffer for velocity rush & living rainforest wind
    const length = Math.floor(ctx.sampleRate * 3.5);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.18;
        b6 = w * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink));
      }
      const fade = 180;
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const tail = length - fade + i;
        data[tail] = data[tail] * (1 - t) + data[i] * t;
      }
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;

    // 1. Breathing kinetic velocity rush (swells during accelerations across empty gulfs, exhales on landmarks)
    const rushFilter = ctx.createBiquadFilter();
    rushFilter.type = 'bandpass';
    rushFilter.frequency.value = 170;
    rushFilter.Q.value = 1.3;

    const rushGain = ctx.createGain();
    rushGain.gain.value = 0.06;

    noiseSource.connect(rushFilter);
    rushFilter.connect(rushGain);
    rushGain.connect(master);

    // 2. Warm atmospheric wind & soft rainforest foliage rustle (Earth -> Rainforest -> Leaf)
    const foliageFilter = ctx.createBiquadFilter();
    foliageFilter.type = 'bandpass';
    foliageFilter.frequency.value = 540;
    foliageFilter.Q.value = 0.75;

    const foliageGain = ctx.createGain();
    foliageGain.gain.value = 0.0001;

    noiseSource.connect(foliageFilter);
    foliageFilter.connect(foliageGain);
    foliageGain.connect(master);

    noiseSource.start();

    // 3. Deep cathedral cosmic sub-bass & resonant open fifths (C1, C2, G2, C3, D3)
    const cosmicFilter = ctx.createBiquadFilter();
    cosmicFilter.type = 'lowpass';
    cosmicFilter.frequency.value = 280;
    cosmicFilter.Q.value = 0.65;

    const cosmicGain = ctx.createGain();
    cosmicGain.gain.value = 0.22;

    cosmicFilter.connect(cosmicGain);
    cosmicGain.connect(master);

    const oscs: OscillatorNode[] = [];
    const cosmicVoices: ReadonlyArray<{ f: number; type: OscillatorType; detune: number; amp: number }> = [
      { f: 32.7, type: 'sine', detune: 0, amp: 0.36 },
      { f: 65.41, type: 'sine', detune: -2.2, amp: 0.34 },
      { f: 98.0, type: 'triangle', detune: 2.5, amp: 0.22 },
      { f: 130.81, type: 'sine', detune: -1.4, amp: 0.24 },
      { f: 146.83, type: 'sine', detune: 3.1, amp: 0.11 },
    ];
    for (const v of cosmicVoices) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = v.type;
      osc.frequency.value = v.f;
      osc.detune.value = v.detune;
      g.gain.value = v.amp;
      osc.connect(g);
      g.connect(cosmicFilter);
      osc.start();
      oscs.push(osc);
    }

    // 4. Delicate molecular & quantum crystalline shimmer (D4, A4, E5, B5)
    const quantumFilter = ctx.createBiquadFilter();
    quantumFilter.type = 'bandpass';
    quantumFilter.frequency.value = 780;
    quantumFilter.Q.value = 0.9;

    const quantumGain = ctx.createGain();
    quantumGain.gain.value = 0.0001;

    quantumFilter.connect(quantumGain);
    quantumGain.connect(master);

    const quantumVoices: ReadonlyArray<{ f: number; detune: number; amp: number }> = [
      { f: 293.66, detune: -2.0, amp: 0.22 },
      { f: 440.0, detune: 2.4, amp: 0.20 },
      { f: 659.25, detune: -3.1, amp: 0.15 },
      { f: 987.77, detune: 4.0, amp: 0.09 },
    ];
    for (const v of quantumVoices) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = v.f;
      osc.detune.value = v.detune;
      g.gain.value = v.amp;
      osc.connect(g);
      g.connect(quantumFilter);
      osc.start();
      oscs.push(osc);
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.noiseSource = noiseSource;
    this.rushFilter = rushFilter;
    this.rushGain = rushGain;
    this.foliageFilter = foliageFilter;
    this.foliageGain = foliageGain;
    this.cosmicFilter = cosmicFilter;
    this.cosmicGain = cosmicGain;
    this.quantumFilter = quantumFilter;
    this.quantumGain = quantumGain;
    this.oscs = oscs;

    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && this.playing ? 0.88 : 0.0001;
    this.masterGain.gain.setTargetAtTime(target, now, 0.16);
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
    const isMicroToMacro = frameIndex >= 896;

    if (isMicroToMacro) {
      // Seamless Macro = Micro sonic bridge: crystalline nucleus dissolves back into Milky Way's deep cathedral swell
      const u = (frameIndex - 896) / (SZ_TOTAL_FRAMES - 1 - 896);
      const mwReturn = smoothstep(0.28, 1.0, u);
      const qDecay = 1 - smoothstep(0.0, 0.58, u);

      if (this.cosmicFilter && this.cosmicGain) {
        this.cosmicFilter.frequency.setTargetAtTime(160 + mwReturn * 240, now, 0.18);
        this.cosmicGain.gain.setTargetAtTime(0.05 + mwReturn * 0.21, now, 0.16);
      }
      if (this.rushFilter && this.rushGain) {
        this.rushFilter.frequency.setTargetAtTime(140 + Math.sin(u * Math.PI) * 180, now, 0.16);
        this.rushGain.gain.setTargetAtTime(0.04 + Math.sin(u * Math.PI) * 0.08, now, 0.15);
      }
      if (this.foliageGain) {
        this.foliageGain.gain.setTargetAtTime(0.0001, now, 0.12);
      }
      if (this.quantumGain) {
        this.quantumGain.gain.setTargetAtTime(Math.max(0.0001, qDecay * 0.11), now, 0.16);
      }
      return;
    }

    const z = evalBreathingDepthZ(frameIndex);
    const zNext = evalBreathingDepthZ(Math.min(896, frameIndex + 1));
    // Instantaneous breathing speed (0 on slow holds, ~1 on rapid dives between scales)
    const speedNorm = Math.min(1, Math.max(0, (zNext - z) / 0.017));
    const prog = Math.min(1, z / 10.0);

    // Breathless empty-void hush (frames 755..816): everything ducks to eerie near-silence before the Nucleus blooms!
    const voidDuck = smoothstep(750, 772, frameIndex) * (1 - smoothstep(812, 834, frameIndex));
    const voidEnv = 1 - voidDuck * 0.94;

    // 1. Velocity-sensitive kinetic rush (breathes dynamically with the zoom curve!)
    if (this.rushFilter && this.rushGain) {
      const freq = 140 * Math.pow(9.5, prog) + speedNorm * 160;
      const gain = (0.03 + speedNorm * 0.11) * voidEnv;
      this.rushFilter.frequency.setTargetAtTime(freq, now, 0.14);
      this.rushGain.gain.setTargetAtTime(Math.max(0.0001, gain), now, 0.12);
    }

    // 2. Warm atmospheric wind & leafy rainforest rustle (Earth -> Rainforest Canopy -> Sunlit Leaf)
    if (this.foliageFilter && this.foliageGain) {
      const bioEnv = smoothstep(2.05, 2.85, z) * (1 - smoothstep(4.25, 5.15, z));
      const rustleLfo = 0.78 + 0.22 * Math.sin(frameIndex * 0.16);
      this.foliageFilter.frequency.setTargetAtTime(420 + bioEnv * 480 + rustleLfo * 140, now, 0.18);
      this.foliageGain.gain.setTargetAtTime(Math.max(0.0001, bioEnv * 0.16 * rustleLfo), now, 0.16);
    }

    // 3. Cathedral cosmic sub-bass: majestic on Milky Way, softens into Earth/leaf, hushes in void, gentle warm floor on Nucleus
    if (this.cosmicFilter && this.cosmicGain) {
      const galaxyMajesty = 1 - smoothstep(0.25, 2.2, z) * 0.45;
      const microRecede = 1 - smoothstep(5.5, 9.1, z) * 0.58;
      const nucWarmth = smoothstep(816, 858, frameIndex) * 0.10;
      const cutoff = 180 + galaxyMajesty * 220 + speedNorm * 90;
      const gain = (0.25 * galaxyMajesty * microRecede + nucWarmth) * voidEnv;
      this.cosmicFilter.frequency.setTargetAtTime(cutoff, now, 0.18);
      this.cosmicGain.gain.setTargetAtTime(Math.max(0.0001, gain), now, 0.14);
    }

    // 4. Delicate molecular & quantum crystalline shimmer (Plant Cell -> B-DNA -> Molecule -> Electron Cloud, then hushes in void, blooms on Nucleus)
    if (this.quantumFilter && this.quantumGain) {
      const qBuild = smoothstep(5.4, 8.8, z);
      const nucGlow = smoothstep(818, 862, frameIndex) * 0.12;
      const qFreq = 620 + qBuild * 880 + speedNorm * 140;
      const qGain = (qBuild * 0.13 * voidEnv) + nucGlow;
      this.quantumFilter.frequency.setTargetAtTime(qFreq, now, 0.16);
      this.quantumGain.gain.setTargetAtTime(Math.max(0.0001, qGain), now, 0.14);
    }

    // Delicate landmark harmonic chimes (Earth Pale Blue Dot, Plant Cell, B-DNA, Electron Cloud)
    if (frameIndex === 236) {
      // Soft blue-dot fifth chime as Earth emerges
      this.playHarmonicNote(392.0, 0.35, 2.6, 0.036);
    } else if (frameIndex === 576) {
      this.playHarmonicNote(329.63, 0.25, 2.0, 0.036);
    } else if (frameIndex === 634) {
      this.playHarmonicNote(440.0, 0.22, 2.0, 0.042);
    } else if (frameIndex === 736) {
      this.playHarmonicNote(659.25, 0.20, 1.8, 0.040);
    } else if (frameIndex === 816) {
      // THE NUCLEUS BLOOM: fragile luminous C-major-9th harmonic chord emerging out of breathless silence!
      this.playHarmonicNote(261.63, 1.1, 4.4, 0.042);
      this.playHarmonicNote(523.25, 1.25, 4.6, 0.048);
      this.playHarmonicNote(783.99, 1.45, 4.5, 0.036);
      this.playHarmonicNote(1174.66, 1.65, 4.2, 0.024);
      this.playHarmonicNote(1318.51, 1.85, 4.0, 0.018);
    }
  }

  private playHarmonicNote(freq: number, attack: number, dur: number, peak: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + dur + 0.08);
  }

  public dispose() {
    if (this.noiseSource) {
      try {
        this.noiseSource.stop();
      } catch {
        // Ignore
      }
      this.noiseSource = null;
    }
    for (const osc of this.oscs) {
      try {
        osc.stop();
      } catch {
        // Ignore
      }
    }
    this.oscs = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.rushFilter = null;
    this.rushGain = null;
    this.foliageFilter = null;
    this.foliageGain = null;
    this.cosmicFilter = null;
    this.cosmicGain = null;
    this.quantumFilter = null;
    this.quantumGain = null;
  }
}

export { SZ_TOTAL_FRAMES };

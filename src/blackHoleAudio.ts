import { BH_TOTAL_FRAMES } from './blackHoleFrames';
import { connectSpatialMaster } from './spatialMaster';

/**
 * Procedural Web Audio API soundscape for Channel 4 (The Black Hole Plunge):
 *   - Swirling accretion plasma torrent swelling as you are dragged inward
 *   - Cathedral harmonic drone whose pitch & cutoff undergo gravitational redshift as you approach the horizon
 *   - Relativistic time-dilation ticks that stretch further apart and deepen as time slows near the horizon
 *   - Collapsing sub-vacuum drain into complete dead silence during Absolute Zero (u = 0.855..0.955)
 */
const BASE_ORGAN_VOICES: ReadonlyArray<{ freq: number; type: OscillatorType; detune: number; amp: number }> = [
  { freq: 110.0, type: 'sawtooth', detune: -3, amp: 0.28 },
  { freq: 164.81, type: 'triangle', detune: 2.5, amp: 0.34 },
  { freq: 220.0, type: 'sawtooth', detune: -1.8, amp: 0.22 },
  { freq: 220.0, type: 'sine', detune: 4.0, amp: 0.26 },
  { freq: 329.63, type: 'triangle', detune: -3.2, amp: 0.16 },
];

// Time-dilating tick schedule (frames): intervals stretch progressively wider as gravity deepens
const DILATION_TICKS: ReadonlyArray<{ frame: number; pitchScale: number; accent: boolean }> = [
  { frame: 10, pitchScale: 1.0, accent: true },
  { frame: 46, pitchScale: 0.94, accent: false },
  { frame: 88, pitchScale: 0.84, accent: true },
  { frame: 138, pitchScale: 0.70, accent: false },
  { frame: 196, pitchScale: 0.54, accent: true },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class BlackHoleAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;
  private organFilter: BiquadFilterNode | null = null;
  private organGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private organOscs: OscillatorNode[] = [];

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
      roomWet: 0.2,
      roomDecay: 2.2,
      roomDampHz: 1650,
      widthSec: 0.011,
    });

    // Seamless 3.5-second stereo pink noise buffer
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

    // 1. Accretion plasma wind torrent
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 0.95;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.22;

    noiseSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);

    // 1b. Early polar jet synchrotron shimmer
    const jetFilter = ctx.createBiquadFilter();
    jetFilter.type = 'bandpass';
    jetFilter.frequency.value = 1150;
    jetFilter.Q.value = 1.4;

    const jetGain = ctx.createGain();
    jetGain.gain.value = 0.0001;

    noiseSource.connect(jetFilter);
    jetFilter.connect(jetGain);
    jetGain.connect(master);
    noiseSource.start();

    // 2. Cathedral organ cosmic drone (pitch redshifted downward during plunge)
    const organFilter = ctx.createBiquadFilter();
    organFilter.type = 'lowpass';
    organFilter.frequency.value = 460;
    organFilter.Q.value = 0.85;

    const organGain = ctx.createGain();
    organGain.gain.value = 0.15;

    organFilter.connect(organGain);
    organGain.connect(master);

    const oscs: OscillatorNode[] = [];
    for (const v of BASE_ORGAN_VOICES) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = v.type;
      osc.frequency.value = v.freq;
      osc.detune.value = v.detune;
      g.gain.value = v.amp;
      osc.connect(g);
      g.connect(organFilter);
      osc.start();
      oscs.push(osc);
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.windFilter = windFilter;
    this.windGain = windGain;
    this.jetFilter = jetFilter;
    this.jetGain = jetGain;
    this.organFilter = organFilter;
    this.organGain = organGain;
    this.noiseSource = noiseSource;
    this.organOscs = oscs;

    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && this.playing ? 0.86 : 0.0001;
    this.masterGain.gain.setTargetAtTime(target, now, 0.18);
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
    const u = frameIndex / BH_TOTAL_FRAMES;

    // Absolute zero blackout window (u = 0.855..0.955): dead silence, reset pitch silently for next loop
    if (u >= 0.855 && u < 0.955) {
      if (this.windGain) this.windGain.gain.setTargetAtTime(0.0001, now, 0.05);
      if (this.jetGain) this.jetGain.gain.setTargetAtTime(0.0001, now, 0.04);
      if (this.organGain) this.organGain.gain.setTargetAtTime(0.0001, now, 0.05);
      if (u >= 0.92) {
        for (let i = 0; i < this.organOscs.length; i++) {
          this.organOscs[i].frequency.setTargetAtTime(BASE_ORGAN_VOICES[i].freq, now, 0.08);
        }
      }
      return;
    }

    const isRebirth = u >= 0.955;
    const rebirthEnv = isRebirth ? smoothstep(0.955, 0.998, u) : 1.0;

    // Plunge intensity climbs across 0.00 -> 0.72, then drains sharply to zero by 0.855
    const plunge = isRebirth ? 0 : smoothstep(0.05, 0.72, u);
    const horizonDrain = isRebirth ? rebirthEnv : 1 - smoothstep(0.68, 0.85, u);

    // Match early polar synchrotron shimmer (u = 0.05..0.44)
    const jetEnv = isRebirth
      ? 0
      : smoothstep(0.05, 0.16, u) * (1 - smoothstep(0.30, 0.44, u)) * 0.75;

    // Gravitational redshift: pitch bends smoothly downward (1.0 -> 0.56) as you fall into the well
    const pitchMult = isRebirth ? 1.0 : 1.0 - 0.44 * smoothstep(0.24, 0.84, u);
    for (let i = 0; i < this.organOscs.length; i++) {
      this.organOscs[i].frequency.setTargetAtTime(BASE_ORGAN_VOICES[i].freq * pitchMult, now, 0.16);
    }

    // Accretion torrent swells through mid-plunge, then chokes down to muffled sub-vacuum
    const choke = isRebirth ? 0 : smoothstep(0.54, 0.82, u);
    if (this.windFilter && this.windGain) {
      const targetFreq = Math.max(75, (230 + plunge * 320 + jetEnv * 150) * (1 - choke * 0.76));
      const targetGain = Math.max(0.0001, (0.19 + plunge * 0.16 + jetEnv * 0.06) * horizonDrain);
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.14);
      this.windGain.gain.setTargetAtTime(targetGain, now, 0.12);
    }

    if (this.jetFilter && this.jetGain) {
      this.jetFilter.frequency.setTargetAtTime(980 + jetEnv * 1100, now, 0.15);
      this.jetGain.gain.setTargetAtTime(0.0001 + jetEnv * 0.19 * horizonDrain, now, 0.14);
    }

    if (this.organFilter && this.organGain) {
      const targetCutoff = Math.max(85, (380 + plunge * 360 + jetEnv * 480) * (1 - choke * 0.80));
      const targetOrganGain = Math.max(0.0001, (0.14 + plunge * 0.09 + jetEnv * 0.06) * horizonDrain);
      this.organFilter.frequency.setTargetAtTime(targetCutoff, now, 0.14);
      this.organGain.gain.setTargetAtTime(targetOrganGain, now, 0.12);
    }

    // Relativistic time-dilation ticks slowing & deepening as you approach the horizon
    for (const tick of DILATION_TICKS) {
      if (frameIndex === tick.frame) {
        this.playRelativisticTick(tick.accent, tick.pitchScale);
        break;
      }
    }

    // Faint final dying singularity pinch pulse just before absolute zero (frame 242 ~ u=0.807)
    if (frameIndex === 242) {
      this.playSingularityDrain();
    }
  }

  private playRelativisticTick(accent: boolean, pitchScale: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const bp = ctx.createBiquadFilter();

    osc.type = 'triangle';
    const baseFreq = (accent ? 660 : 530) * pitchScale;
    const dur = 0.24 / Math.max(0.5, pitchScale);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, baseFreq * 0.42), now + 0.055 / Math.max(0.5, pitchScale));

    bp.type = 'bandpass';
    bp.frequency.value = (accent ? 900 : 700) * pitchScale;
    bp.Q.value = 3.0;

    const peak = (accent ? 0.11 : 0.075) * (0.65 + 0.35 * pitchScale);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  private playSingularityDrain() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.95);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 1.1);
  }

  public dispose() {
    if (this.noiseSource) {
      try {
        this.noiseSource.stop();
      } catch {
        // Ignore already stopped
      }
      this.noiseSource = null;
    }
    for (const osc of this.organOscs) {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.organOscs = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.jetFilter = null;
    this.jetGain = null;
    this.organFilter = null;
    this.organGain = null;
  }
}

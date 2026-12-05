import {
  BR_ACTIVE_FRAMES,
  BREATHLESS_HEARTBEATS,
  BREATHLESS_SPASMS,
  getBlackoutAmount,
} from './breathlessFrames';
import { connectSpatialMaster } from './spatialMaster';

const BUBBLE_CUE_FRAMES = new Set([6, 18, 30, 44, 59, 75, 92, 108]);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Procedural Web Audio API soundscape for Channel 5 (Breathless / No Air):
 *   - Heavy submerged hydrostatic water pressure bed (lowpass muffling deeper as you sink)
 *   - Rising escaping air bubble pops during the opening exhale
 *   - Muffled internal chest heartbeat (lub-dub) locked 1:1 to visual tunnel-vision pulses
 *   - Involuntary choked dry-inhale diaphragm spasms against empty lungs
 *   - Fragile high-pitched hypoxic ear-ringing (tinnitus) creeping in at peak oxygen deprivation
 *   - Brief raw survival gasp of air & re-submersion splash before the loop drags you back under
 */
export class BreathlessAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private waterSource: AudioBufferSourceNode | null = null;
  private waterFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private tinnitusOscA: OscillatorNode | null = null;
  private tinnitusOscB: OscillatorNode | null = null;
  private tinnitusGain: GainNode | null = null;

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
      roomDecay: 1.25,
      roomDampHz: 920,
      widthSec: 0.009,
    });

    // Seamless 3.5-second stereo pink noise buffer for water pressure, choked spasms & gasp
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
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.20;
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

    // 1. Submerged hydrostatic water pressure bed
    const waterSource = ctx.createBufferSource();
    waterSource.buffer = buffer;
    waterSource.loop = true;

    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 300;
    waterFilter.Q.value = 1.1;

    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.24;

    waterSource.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(master);
    waterSource.start();

    // 2. Fragile hypoxic tinnitus (dual closely-beating soft high sine tones)
    const tinnitusGain = ctx.createGain();
    tinnitusGain.gain.value = 0.0001;
    tinnitusGain.connect(master);

    const tinnitusOscA = ctx.createOscillator();
    const tinnitusOscB = ctx.createOscillator();
    tinnitusOscA.type = 'sine';
    tinnitusOscB.type = 'sine';
    tinnitusOscA.frequency.value = 2640;
    tinnitusOscB.frequency.value = 2649;
    tinnitusOscA.connect(tinnitusGain);
    tinnitusOscB.connect(tinnitusGain);
    tinnitusOscA.start();
    tinnitusOscB.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.noiseBuffer = buffer;
    this.waterSource = waterSource;
    this.waterFilter = waterFilter;
    this.waterGain = waterGain;
    this.tinnitusOscA = tinnitusOscA;
    this.tinnitusOscB = tinnitusOscB;
    this.tinnitusGain = tinnitusGain;

    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && this.playing ? 0.90 : 0.0001;
    this.masterGain.gain.setTargetAtTime(target, now, 0.14);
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

    // Complete silence during the still pause after the final heartbeat stops (frames 532..583)
    if (frameIndex >= 532 && frameIndex < 584) {
      if (this.waterGain) this.waterGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.tinnitusGain) this.tinnitusGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }

    // Gentle fade-in of muffled underwater bed right before frame 0 (frames 584..599)
    if (frameIndex >= 584) {
      const fadeIn = smoothstep(584, 599, frameIndex);
      if (this.waterFilter && this.waterGain) {
        this.waterFilter.frequency.setTargetAtTime(310, now, 0.12);
        this.waterGain.gain.setTargetAtTime(0.0001 + fadeIn * 0.25, now, 0.10);
      }
      if (this.tinnitusGain) this.tinnitusGain.gain.setTargetAtTime(0.0001, now, 0.05);
      return;
    }

    const u = frameIndex / BR_ACTIVE_FRAMES;
    // After final blackout (frame 446), all sound slowly drains away to absolute stillness by frame 532
    const finalDrain = frameIndex >= 446 ? 1 - smoothstep(446, 532, frameIndex) : 1.0;

    // 1. Modulate submerged water pressure: muffles deeper as you sink, hushes during blackouts
    const blackout = getBlackoutAmount(u);
    const descent = smoothstep(0.0, 0.84, u);
    if (this.waterFilter && this.waterGain) {
      const baseCutoff = Math.max(85, 310 - descent * 220);
      const cutoff = baseCutoff * (1 - blackout * 0.45);
      const baseGain = 0.25 - descent * 0.07;
      const gain = baseGain * (1 - blackout * 0.72) * finalDrain;
      this.waterFilter.frequency.setTargetAtTime(Math.max(55, cutoff), now, 0.12);
      this.waterGain.gain.setTargetAtTime(Math.max(0.0001, gain), now, 0.12);
    }

    // 2. Fragile hypoxic tinnitus creeping in from u = 0.50, lingering faintly then fading out completely
    if (this.tinnitusGain) {
      const ringEnv = smoothstep(0.50, 0.83, u) * (0.85 + 0.15 * blackout) * finalDrain;
      const targetRing = 0.0001 + ringEnv * 0.022;
      this.tinnitusGain.gain.setTargetAtTime(targetRing, now, 0.14);
    }

    // 3. Escaping air bubble pops during opening exhale
    if (BUBBLE_CUE_FRAMES.has(frameIndex)) {
      this.playBubblePop(0.75 + ((frameIndex * 17) % 10) * 0.05);
    }

    // 4. Exact heartbeat lub-dub synced 1:1 to visual tunnel-vision squeeze & isolated blackout beats
    for (let i = 0; i < BREATHLESS_HEARTBEATS.length; i++) {
      const hb = BREATHLESS_HEARTBEATS[i];
      if (frameIndex === hb.frame) {
        this.playHeartbeat(hb.strength, hb.dubDelay / 30, Boolean(hb.single));
        break;
      }
    }

    // 5. Involuntary choked dry-inhale diaphragm spasms
    for (let i = 0; i < BREATHLESS_SPASMS.length; i++) {
      const sp = BREATHLESS_SPASMS[i];
      if (frameIndex === sp.frame) {
        this.playChokedSpasm(sp.strength);
        break;
      }
    }
  }

  private playBubblePop(pitchMult: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    const f0 = 210 * pitchMult;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.75, now + 0.068);

    bp.type = 'bandpass';
    bp.frequency.value = f0 * 1.9;
    bp.Q.value = 3.2;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private playHeartbeat(strength: number, dubDelaySec: number, single = false) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const triggerThud = (startOffset: number, freqStart: number, freqEnd: number, amp: number, dur: number) => {
      const t0 = now + startOffset;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 175;
      lp.connect(this.masterGain!);

      // Dual-octave muffled thud (fundamental + chest-cavity harmonic so laptop speakers feel every beat)
      for (const [mult, ratio] of [
        [1.0, 0.72],
        [2.0, 0.34],
      ] as const) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqStart * mult, t0);
        osc.frequency.exponentialRampToValueAtTime(freqEnd * mult, t0 + dur);

        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp * ratio, t0 + 0.016);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(g);
        g.connect(lp);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
    };

    // Systolic LUB (scaled cleanly down to a faint dying murmur at low strength)
    triggerThud(0, 78, 40, strength * 0.52, single ? 0.22 : 0.14);
    // Diastolic DUB (omitted on final lone fading beat)
    if (!single) {
      triggerThud(dubDelaySec, 66, 36, strength * 0.36, 0.16);
    }
  }

  private playChokedSpasm(strength: number) {
    const ctx = this.ctx!;
    if (!this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Tight airless throat-catch pull that chokes shut abruptly
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(820, now);
    bp.frequency.exponentialRampToValueAtTime(1480, now + 0.11);
    bp.Q.value = 5.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22 * strength, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    src.start(now, Math.random() * 1.5, 0.19);

    // Accompanied by a hollow internal chest-clench thump
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.18);
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.18 * strength, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
    osc.connect(og);
    og.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public dispose() {
    for (const node of [this.waterSource, this.tinnitusOscA, this.tinnitusOscB]) {
      if (node) {
        try {
          node.stop();
        } catch {
          // Ignore already stopped
        }
      }
    }
    this.waterSource = null;
    this.tinnitusOscA = null;
    this.tinnitusOscB = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.noiseBuffer = null;
    this.waterFilter = null;
    this.waterGain = null;
    this.tinnitusGain = null;
  }
}

import { AB_TOTAL_FRAMES, ABYSS_FLASH_FRAME, ABYSS_PULSE_FRAMES } from './channelMeta';
import { connectSpatialMaster } from './spatialMaster';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const PULSE_SET = new Set(ABYSS_PULSE_FRAMES);

/**
 * Procedural Web Audio API soundscape for Channel 7 (Bioluminescent Abyss):
 *   - Deep 4,000m velvety ocean pressure current (muffled strictly below 190 Hz)
 *   - Soft resonant aquatic bell-contraction swells synced 1:1 to all 4 jellyfish propulsion cycles
 *   - Delicate glass-like bioluminescent water-chime harmonics shimmering in an expansive underwater hall
 *   - Quiet dark hush mid-loop followed by a radiant Lydian harmonic bloom right on the bioluminescent flash
 */
export class AbyssAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentFilter: BiquadFilterNode | null = null;
  private currentGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padGain: GainNode | null = null;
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
      roomWet: 0.28,
      roomDecay: 2.5,
      roomDampHz: 2400,
      widthSec: 0.012,
    });

    // 1. Deep velvety abyssal ocean current (smooth brownian noise, muffled underwater)
    const length = Math.floor(ctx.sampleRate * 4.0);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let acc = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        acc = (acc + 0.018 * w) / 1.018;
        data[i] = Math.max(-1, Math.min(1, acc * 2.8));
      }
      const fade = 320;
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const tail = length - fade + i;
        data[tail] = data[tail] * (1 - t) + data[i] * t;
      }
    }

    const currentSource = ctx.createBufferSource();
    currentSource.buffer = buffer;
    currentSource.loop = true;

    const currentFilter = ctx.createBiquadFilter();
    currentFilter.type = 'lowpass';
    currentFilter.frequency.value = 140;
    currentFilter.Q.value = 0.8;

    const currentGain = ctx.createGain();
    currentGain.gain.value = 0.22;

    currentSource.connect(currentFilter);
    currentFilter.connect(currentGain);
    currentGain.connect(master);
    currentSource.start();

    // 2. Submerged ethereal abyssal drone (E2=82.41, B2=123.47, F#3=185.00, B3=246.94)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 340;
    padFilter.Q.value = 0.7;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.14;

    padFilter.connect(padGain);
    padGain.connect(master);

    const oscs: OscillatorNode[] = [];
    const padVoices: ReadonlyArray<{ f: number; detune: number; amp: number }> = [
      { f: 82.41, detune: -2.0, amp: 0.34 },
      { f: 123.47, detune: 2.2, amp: 0.26 },
      { f: 185.0, detune: -1.8, amp: 0.18 },
      { f: 246.94, detune: 2.8, amp: 0.12 },
    ];
    for (const v of padVoices) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = v.f;
      osc.detune.value = v.detune;
      g.gain.value = v.amp;
      osc.connect(g);
      g.connect(padFilter);
      osc.start();
      oscs.push(osc);
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.currentSource = currentSource;
    this.currentFilter = currentFilter;
    this.currentGain = currentGain;
    this.padFilter = padFilter;
    this.padGain = padGain;
    this.oscs = oscs;

    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.enabled && this.playing ? 0.86 : 0.0001;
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

    const now = ctx.currentTime;
    const u = (frameIndex % AB_TOTAL_FRAMES) / AB_TOTAL_FRAMES;
    const swimPhase = u * 4.0 * Math.PI * 2;
    const squeeze = Math.pow(0.5 + 0.5 * Math.sin(swimPhase - 0.65), 1.75);

    // Mid-loop hush right before the bioluminescent flash
    const darkDip = smoothstep(0.45, 0.525, u) * (1 - smoothstep(0.555, 0.585, u));
    const flashEnv = Math.exp(-Math.pow((u - 0.58) / 0.045, 2));
    const hushed = 1 - darkDip * 0.72;

    if (this.currentFilter && this.currentGain) {
      this.currentFilter.frequency.setTargetAtTime(110 + squeeze * 68 + flashEnv * 55, now, 0.16);
      this.currentGain.gain.setTargetAtTime(Math.max(0.0001, (0.17 + squeeze * 0.09) * hushed), now, 0.16);
    }

    if (this.padFilter && this.padGain) {
      this.padFilter.frequency.setTargetAtTime(240 + squeeze * 120 + flashEnv * 380, now, 0.18);
      this.padGain.gain.setTargetAtTime(Math.max(0.0001, (0.13 + flashEnv * 0.08) * hushed), now, 0.18);
    }

    // Soft resonant underwater propulsion thrum + delicate bioluminescent drop chime on each bell pulse
    if (PULSE_SET.has(frameIndex)) {
      this.playSwimPulse();
      const chimeNotes = [659.25, 739.99, 987.77, 880.0];
      const idx = ABYSS_PULSE_FRAMES.indexOf(frameIndex);
      this.playBioChime(chimeNotes[Math.max(0, idx) % chimeNotes.length], 0.22, 2.4, 0.032);
    }

    // Signature midnight bioluminescent alarm flash: radiant crystalline E-Lydian harmonic bloom!
    if (frameIndex === ABYSS_FLASH_FRAME) {
      this.playBioChime(329.63, 0.35, 3.6, 0.042);
      this.playBioChime(493.88, 0.45, 3.8, 0.040);
      this.playBioChime(659.25, 0.55, 4.0, 0.036);
      this.playBioChime(932.33, 0.72, 3.8, 0.022);
      this.playBioChime(1244.51, 0.88, 3.5, 0.016);
    }
  }

  private playSwimPulse() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.52);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  private playBioChime(freq: number, attack: number, dur: number, peak: number) {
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
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch {
        // Ignore
      }
      this.currentSource = null;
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
    this.currentFilter = null;
    this.currentGain = null;
    this.padFilter = null;
    this.padGain = null;
  }
}

export { AB_TOTAL_FRAMES };

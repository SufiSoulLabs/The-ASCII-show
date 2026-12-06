import { NOIR_AUDIO_CUES as AUDIO_CUES } from './channelMeta';
import { connectSpatialMaster } from './spatialMaster';

interface FootstepCue {
  frame: number;
  pan: number;
  gain: number;
}

/**
 * Pure Web Audio API 1940s film-noir soundscape engine.
 * Synthesizes a layered midnight boulevard rain curtain & sizzling wet asphalt drizzle,
 * distant low thunder roll, empty-street slapback echo send, droplet detach tick,
 * pavement splash, walking upright jazz bass (D2 -> F2 -> A1) + velvety Rhodes-warm Dm9/G13
 * noir chords, felt brim brush + brim water-drip plink + ride shimmer, and echoing
 * stereo-panned wet-asphalt Oxford footsteps with zero external audio assets.
 */
export class NoirAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private alleySend: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private drizzleSource: AudioBufferSourceNode | null = null;
  private mistLfo: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private patterTimer: number | null = null;
  private dropletTimer: number | null = null;

  private enabled = false;
  private playing = true;
  private lastTriggeredFrame = -1;
  private footstepMap: Map<number, FootstepCue>;

  constructor() {
    this.footstepMap = new Map(AUDIO_CUES.footsteps.map((step) => [step.frame, step]));
  }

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
      roomWet: 0.13,
      roomDecay: 1.15,
      roomDampHz: 2500,
      widthSec: 0.008,
    });

    // Subtle rain-slicked midnight alley slapback / echo return (adds instant cinematic space!)
    const alleySend = ctx.createGain();
    alleySend.gain.value = 0.34;
    const delayL = ctx.createDelay(0.5);
    delayL.delayTime.value = 0.092;
    const delayR = ctx.createDelay(0.5);
    delayR.delayTime.value = 0.148;
    const fbLP = ctx.createBiquadFilter();
    fbLP.type = 'lowpass';
    fbLP.frequency.value = 1150;
    const fbGain = ctx.createGain();
    fbGain.gain.value = 0.24;

    alleySend.connect(delayL);
    delayL.connect(fbLP);
    fbLP.connect(delayR);
    delayR.connect(fbGain);
    fbGain.connect(delayL);
    fbLP.connect(master);
    delayR.connect(master);

    // Pre-bake a seamless 3-second stereo pink noise buffer for rain, asphalt sizzle & brushes
    const length = Math.floor(ctx.sampleRate * 3.0);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink));
      }
      const fade = 140;
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        const tailIdx = length - fade + i;
        data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
      }
    }

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    rainGain.connect(master);

    // Layer A: Feather-light airy drizzle mist bed (high-passed cleanly above 2100 Hz so zero heavy rain/storm roar)
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = buffer;
    rainSource.loop = true;
    const rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 2150;
    const rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.value = 5600;
    rainLP.Q.value = 0.45;
    const rainBedLevel = ctx.createGain();
    rainBedLevel.gain.value = 0.24;
    rainSource.connect(rainHP);
    rainHP.connect(rainLP);
    rainLP.connect(rainBedLevel);
    rainBedLevel.connect(rainGain);
    rainSource.start();

    // Layer B: Silky high-air drizzle shimmer on wet pavement with slow midnight-breeze breathing LFO
    const drizzleSource = ctx.createBufferSource();
    drizzleSource.buffer = buffer;
    drizzleSource.loop = true;
    const drizzleBP = ctx.createBiquadFilter();
    drizzleBP.type = 'bandpass';
    drizzleBP.frequency.value = 4800;
    drizzleBP.Q.value = 0.65;
    const drizzleLevel = ctx.createGain();
    drizzleLevel.gain.value = 0.22;

    const mistLfo = ctx.createOscillator();
    mistLfo.type = 'sine';
    mistLfo.frequency.value = 0.16;
    const mistLfoDepth = ctx.createGain();
    mistLfoDepth.gain.value = 0.055;
    mistLfo.connect(mistLfoDepth);
    mistLfoDepth.connect(drizzleLevel.gain);
    mistLfo.start();

    drizzleSource.connect(drizzleBP);
    drizzleBP.connect(drizzleLevel);
    drizzleLevel.connect(rainGain);
    drizzleSource.start(0, 1.37);

    this.ctx = ctx;
    this.masterGain = master;
    this.alleySend = alleySend;
    this.rainGain = rainGain;
    this.rainSource = rainSource;
    this.drizzleSource = drizzleSource;
    this.mistLfo = mistLfo;
    this.noiseBuffer = buffer;

    // Organic Poisson-spaced soft micro-droplet patter (the unmistakable sound of gentle drizzle on wet asphalt & fabric)
    const scheduleMicroPatter = () => {
      const nextDelay = 85 + Math.random() * 175;
      this.patterTimer = window.setTimeout(() => {
        if (this.enabled && this.playing && this.ctx && this.ctx.state === 'running') {
          this.playDrizzleMicroTick();
          // Occasional double-drop cluster for natural irregularity
          if (Math.random() < 0.32) {
            this.playDrizzleMicroTick(0.032 + Math.random() * 0.048);
          }
        }
        scheduleMicroPatter();
      }, nextDelay);
    };
    scheduleMicroPatter();

    // Sparse delicate puddle/eave droplet plinks
    const scheduleDroplet = () => {
      const nextDelay = 520 + Math.random() * 780;
      this.dropletTimer = window.setTimeout(() => {
        if (this.enabled && this.playing && this.ctx && this.ctx.state === 'running') {
          this.playAmbientRaindrop();
        }
        scheduleDroplet();
      }, nextDelay);
    };
    scheduleDroplet();

    return ctx;
  }

  private updateGainEnvelope() {
    if (!this.ctx || !this.masterGain || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.enabled ? 0.88 : 0.0001;
    const rainTarget = this.enabled && this.playing ? 0.105 : this.enabled ? 0.026 : 0.0001;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.14);
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.22);
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    if (next) {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
    } else {
      this.lastTriggeredFrame = -1;
    }
    this.updateGainEnvelope();
  }

  public setPlaying(next: boolean) {
    this.playing = next;
    if (!next) {
      this.lastTriggeredFrame = -1;
    }
    this.updateGainEnvelope();
  }

  public triggerFrame(frameIndex: number, speed: number) {
    if (!this.enabled || !this.playing) return;
    if (frameIndex === this.lastTriggeredFrame) return;
    this.lastTriggeredFrame = frameIndex;

    const ctx = this.ctx;
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const pace = Math.max(0.5, Math.min(1.5, speed));

    if (frameIndex === AUDIO_CUES.emberIgniteFrame) {
      this.playEmberIgnite();
    } else if (frameIndex === AUDIO_CUES.smokeVeilFrame) {
      this.playSmokeVeilWhoosh(pace);
    } else if (frameIndex === AUDIO_CUES.manifestSwellFrame) {
      this.playNoirManifestChord(pace);
    } else if (frameIndex === AUDIO_CUES.hatTipAccentFrame) {
      this.playHatTipAccent(pace);
    } else if (frameIndex === AUDIO_CUES.brimDripFrame) {
      this.playBrimDripPlink();
    } else if (frameIndex === AUDIO_CUES.lighterOpenFrame) {
      this.playZippoOpen();
    } else if (frameIndex === AUDIO_CUES.lighterSparkFrame) {
      this.playLighterSparkAndFlame();
    } else if (frameIndex === AUDIO_CUES.cigInhaleFrame) {
      this.playCigaretteInhale(pace);
    } else if (frameIndex === AUDIO_CUES.lighterCloseFrame) {
      this.playZippoCloseAndExhale(pace);
    } else if (frameIndex === AUDIO_CUES.headlightSweepFrame) {
      this.playDistantCarPass(pace);
    } else if (frameIndex === AUDIO_CUES.walkStartFrame) {
      this.playUprightBassNote(55.0, pace, 2.3);
    }

    const step = this.footstepMap.get(frameIndex);
    if (step) {
      this.playWetFootstep(step.pan, step.gain);
    }
  }

  private createPanner(pan: number): AudioNode {
    const ctx = this.ctx!;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.masterGain!);
      return p;
    }
    return this.masterGain!;
  }

  private playDistantCarPass(pace: number) {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const dur = 2.6 / pace;

    // Ultra-subtle distant wet-tire hiss sweeping gently left -> right with the passing headlights
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(860, now + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(420, now + dur);
    bp.Q.value = 1.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + dur * 0.48);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(-0.82, now);
      panner.pan.linearRampToValueAtTime(0.82, now + dur);
      g.connect(panner);
      panner.connect(this.masterGain!);
    } else {
      g.connect(this.masterGain!);
    }
    src.start(now, Math.random() * 0.8, dur + 0.05);
  }

  private playDrizzleMicroTick(offsetSec = 0) {
    if (!this.noiseBuffer || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + offsetSec;
    const dur = 0.009 + Math.random() * 0.011;

    // Tiny soft filtered-noise droplet tick hitting damp asphalt / trench coat gabardine
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2700 + Math.random() * 3800;
    bp.Q.value = 1.8 + Math.random() * 1.4;

    const gain = ctx.createGain();
    const peak = 0.012 + Math.random() * 0.016;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const panner = this.createPanner((Math.random() - 0.5) * 1.65);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(panner);
    src.start(now, Math.random() * 2.4, dur + 0.006);
  }

  private playAmbientRaindrop() {
    const ctx = this.ctx!;
    const now = ctx.currentTime + Math.random() * 0.05;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = 1480 + Math.random() * 1650;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.022);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.005 + Math.random() * 0.005, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    const panner = this.createPanner((Math.random() - 0.5) * 1.55);
    osc.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  private playEmberIgnite() {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    // Delicate glowing ember crackle + soft warm spark hiss out of thin air
    const crackle = ctx.createBufferSource();
    crackle.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.24);
    bp.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    crackle.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain!);
    if (this.alleySend) gain.connect(this.alleySend);
    crackle.start(now, Math.random() * 1.4, 0.30);
  }

  private playBrimDripPlink() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1520, now);
    osc.frequency.exponentialRampToValueAtTime(2480, now + 0.048);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.createPanner(0.12));
    if (this.alleySend) gain.connect(this.alleySend);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  private playZippoOpen() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const out = this.createPanner(0.08);

    // Classic brass Zippo hinged lid "clink-ping" (inharmonic metallic chime + crisp hinge click)
    const partials = [
      { freq: 2740, amp: 0.042, decay: 0.14 },
      { freq: 4320, amp: 0.028, decay: 0.095 },
      { freq: 6180, amp: 0.014, decay: 0.055 },
    ];
    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(out);
      if (this.alleySend) g.connect(this.alleySend);
      osc.start(now);
      osc.stop(now + p.decay + 0.01);
    });
  }

  private playLighterSparkAndFlame() {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const out = this.createPanner(0.06);

    // 1. Crisp flint wheel scratch ("zzt-chk")
    const flint = ctx.createBufferSource();
    flint.buffer = this.noiseBuffer;
    const flintBP = ctx.createBiquadFilter();
    flintBP.type = 'bandpass';
    flintBP.frequency.setValueAtTime(3400, now);
    flintBP.frequency.exponentialRampToValueAtTime(5600, now + 0.042);
    flintBP.Q.value = 2.4;
    const flintG = ctx.createGain();
    flintG.gain.setValueAtTime(0.0001, now);
    flintG.gain.linearRampToValueAtTime(0.14, now + 0.006);
    flintG.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
    flint.connect(flintBP);
    flintBP.connect(flintG);
    flintG.connect(out);
    flint.start(now, Math.random() * 1.4, 0.06);

    // 2. Soft warm fluid-flame ignition ("whoomph")
    const flame = ctx.createBufferSource();
    flame.buffer = this.noiseBuffer;
    const flameLP = ctx.createBiquadFilter();
    flameLP.type = 'lowpass';
    flameLP.frequency.setValueAtTime(240, now + 0.032);
    flameLP.frequency.exponentialRampToValueAtTime(860, now + 0.085);
    flameLP.frequency.exponentialRampToValueAtTime(290, now + 0.24);
    const flameG = ctx.createGain();
    flameG.gain.setValueAtTime(0.0001, now + 0.032);
    flameG.gain.linearRampToValueAtTime(0.16, now + 0.068);
    flameG.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    flame.connect(flameLP);
    flameLP.connect(flameG);
    flameG.connect(out);
    flame.start(now + 0.032, Math.random() * 1.2, 0.28);
  }

  private playCigaretteInhale(pace: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const scale = 1 / pace;

    // 1. Subtle papery ember glow crackle & slow inhale whisper
    if (this.noiseBuffer) {
      const inhale = ctx.createBufferSource();
      inhale.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.038, now + 0.14 * scale);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42 * scale);
      inhale.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      inhale.start(now, Math.random() * 1.3, 0.48 * scale);
    }

    // 2. Sultry late-night smoky noir chord turnaround (A7#9 muted Rhodes swell)
    const notes = [110.0, 196.0, 277.18, 311.13];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(260, now + 1.65 * scale);
    lp.connect(this.masterGain!);
    if (this.alleySend) lp.connect(this.alleySend);

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const t0 = now + idx * 0.026;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.022, t0 + 0.18 * scale);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55 * scale);
      osc.connect(g);
      g.connect(lp);
      osc.start(t0);
      osc.stop(t0 + 1.65 * scale);
    });
  }

  private playZippoCloseAndExhale(pace: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const scale = 1 / pace;
    const out = this.createPanner(0.10);

    // 1. Crisp brass Zippo lid snap shut ("clack")
    const snap = ctx.createOscillator();
    const snapG = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1950, now);
    snap.frequency.exponentialRampToValueAtTime(620, now + 0.032);
    snapG.gain.setValueAtTime(0.0001, now);
    snapG.gain.linearRampToValueAtTime(0.065, now + 0.002);
    snapG.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    snap.connect(snapG);
    snapG.connect(out);
    if (this.alleySend) snapG.connect(this.alleySend);
    snap.start(now);
    snap.stop(now + 0.048);

    // 2. Soft unhurried smoke exhale whisper
    if (this.noiseBuffer) {
      const exhale = ctx.createBufferSource();
      exhale.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now + 0.06);
      bp.frequency.exponentialRampToValueAtTime(760, now + 0.56 * scale);
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.06);
      g.gain.linearRampToValueAtTime(0.045, now + 0.16 * scale);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62 * scale);
      exhale.connect(bp);
      bp.connect(g);
      g.connect(out);
      exhale.start(now + 0.06, Math.random() * 1.2, 0.66 * scale);
    }
  }

  private playSmokeVeilWhoosh(pace: number) {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const dur = 1.25 / pace;

    // Silky, airy nocturnal smoke-veil swirl echoing softly across the wet street
    const swirl = ctx.createBufferSource();
    swirl.buffer = this.noiseBuffer;
    swirl.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1380, now + dur * 0.42);
    bp.frequency.exponentialRampToValueAtTime(440, now + dur);
    bp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    swirl.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain!);
    if (this.alleySend) gain.connect(this.alleySend);
    swirl.start(now, Math.random() * 1.2, dur + 0.06);
  }

  private playUprightBassNote(freq: number, pace: number, durationSec = 2.0) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const scale = 1 / pace;

    const bass = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const bassLP = ctx.createBiquadFilter();
    const bassGain = ctx.createGain();

    bass.type = 'triangle';
    bass.frequency.setValueAtTime(freq, now);
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, now);

    bassLP.type = 'lowpass';
    bassLP.frequency.setValueAtTime(360, now);
    bassLP.frequency.exponentialRampToValueAtTime(115, now + durationSec * 0.72 * scale);

    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.16, now + 0.028);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * scale);

    bass.connect(bassLP);
    sub.connect(bassLP);
    bassLP.connect(bassGain);
    bassGain.connect(this.masterGain!);
    bass.start(now);
    sub.start(now);
    bass.stop(now + (durationSec + 0.08) * scale);
    sub.stop(now + (durationSec + 0.08) * scale);
  }

  private playNoirManifestChord(pace: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const scale = 1 / pace;

    // Warm plucked upright double bass root (D2)
    this.playUprightBassNote(73.42, pace, 2.2);

    // Velvety low-pass filtered Rhodes/midnight-jazz Dm9 swell echoing down the wet street
    const notes = [146.83, 174.61, 220.0, 261.63, 329.63];
    const chordLP = ctx.createBiquadFilter();
    chordLP.type = 'lowpass';
    chordLP.frequency.setValueAtTime(420, now);
    chordLP.frequency.linearRampToValueAtTime(780, now + 0.65 * scale);
    chordLP.frequency.exponentialRampToValueAtTime(350, now + 2.5 * scale);
    chordLP.Q.value = 0.7;
    chordLP.connect(this.masterGain!);
    if (this.alleySend) chordLP.connect(this.alleySend);

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.value = (idx - 2) * 3.8;

      const t0 = now + idx * 0.032;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.025, t0 + 0.50 * scale);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.55 * scale);

      osc.connect(g);
      g.connect(chordLP);
      osc.start(t0);
      osc.stop(t0 + 2.65 * scale);
    });
  }

  private playHatTipAccent(pace: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const scale = 1 / pace;

    // Walking upright bass step up to F2 on his knowing nod & hat tip
    this.playUprightBassNote(87.31, pace, 1.9);

    // 1. Subtle brushed rabbit-felt brim whisper + soft jazz brush ride shimmer
    if (this.noiseBuffer) {
      const felt = ctx.createBufferSource();
      felt.buffer = this.noiseBuffer;
      const feltBP = ctx.createBiquadFilter();
      feltBP.type = 'bandpass';
      feltBP.frequency.setValueAtTime(1650, now);
      feltBP.Q.value = 1.6;
      const feltGain = ctx.createGain();
      feltGain.gain.setValueAtTime(0.0001, now);
      feltGain.gain.linearRampToValueAtTime(0.055, now + 0.028);
      feltGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      felt.connect(feltBP);
      feltBP.connect(feltGain);
      feltGain.connect(this.masterGain!);
      felt.start(now, Math.random() * 1.4, 0.18);

      const ride = ctx.createBufferSource();
      ride.buffer = this.noiseBuffer;
      const rideHP = ctx.createBiquadFilter();
      rideHP.type = 'highpass';
      rideHP.frequency.value = 5400;
      const rideGain = ctx.createGain();
      rideGain.gain.setValueAtTime(0.0001, now + 0.02);
      rideGain.gain.linearRampToValueAtTime(0.034, now + 0.05);
      rideGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48 * scale);
      ride.connect(rideHP);
      rideHP.connect(rideGain);
      rideGain.connect(this.createPanner(-0.22));
      ride.start(now + 0.02, Math.random() * 1.4, 0.54 * scale);
    }

    // 2. Warm resolved noir chord accent (G13 / Em9 voicing) with soft alley echo
    const accentNotes = [196.0, 246.94, 329.63, 369.99, 440.0];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(720, now);
    lp.frequency.exponentialRampToValueAtTime(320, now + 1.9 * scale);
    lp.connect(this.masterGain!);
    if (this.alleySend) lp.connect(this.alleySend);

    accentNotes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.value = (idx - 2) * 2.5;
      const t0 = now + idx * 0.028;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.022, t0 + 0.18 * scale);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.85 * scale);
      osc.connect(g);
      g.connect(lp);
      osc.start(t0);
      osc.stop(t0 + 1.95 * scale);
    });
  }

  private playWetFootstep(pan: number, gainScale: number) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const out = this.createPanner(pan);
    const amp = 0.78 * gainScale;

    // 1. Crisp leather Oxford heel strike on rain-wet asphalt
    const heel = ctx.createOscillator();
    const heelGain = ctx.createGain();
    heel.type = 'triangle';
    heel.frequency.setValueAtTime(175 + Math.random() * 25, now);
    heel.frequency.exponentialRampToValueAtTime(64, now + 0.048);
    heelGain.gain.setValueAtTime(0.0001, now);
    heelGain.gain.linearRampToValueAtTime(0.11 * amp, now + 0.004);
    heelGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
    heel.connect(heelGain);
    heelGain.connect(out);
    if (this.alleySend) heelGain.connect(this.alleySend);
    heel.start(now);
    heel.stop(now + 0.07);

    // 2. Crisp leather tap + wet-pavement splash micro-hiss
    if (this.noiseBuffer) {
      const tap = ctx.createBufferSource();
      tap.buffer = this.noiseBuffer;
      const tapBP = ctx.createBiquadFilter();
      tapBP.type = 'bandpass';
      tapBP.frequency.value = 1050 + Math.random() * 260;
      tapBP.Q.value = 2.0;
      const tapGain = ctx.createGain();
      tapGain.gain.setValueAtTime(0.0001, now);
      tapGain.gain.linearRampToValueAtTime(0.14 * amp, now + 0.003);
      tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
      tap.connect(tapBP);
      tapBP.connect(tapGain);
      tapGain.connect(out);
      if (this.alleySend) tapGain.connect(this.alleySend);
      tap.start(now, Math.random() * 1.5, 0.05);

      const wet = ctx.createBufferSource();
      wet.buffer = this.noiseBuffer;
      const wetBP = ctx.createBiquadFilter();
      wetBP.type = 'bandpass';
      wetBP.frequency.setValueAtTime(2800 + Math.random() * 500, now + 0.006);
      wetBP.Q.value = 1.2;
      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.0001, now + 0.006);
      wetGain.gain.linearRampToValueAtTime(0.075 * amp, now + 0.016);
      wetGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      wet.connect(wetBP);
      wetBP.connect(wetGain);
      wetGain.connect(out);
      wet.start(now + 0.006, Math.random() * 1.5, 0.11);
    }
  }

  public dispose() {
    if (this.patterTimer !== null) {
      window.clearTimeout(this.patterTimer);
      this.patterTimer = null;
    }
    if (this.dropletTimer !== null) {
      window.clearTimeout(this.dropletTimer);
      this.dropletTimer = null;
    }
    if (this.mistLfo) {
      try {
        this.mistLfo.stop();
      } catch {
        // Ignore if already stopped
      }
      this.mistLfo = null;
    }
    if (this.rainSource) {
      try {
        this.rainSource.stop();
      } catch {
        // Ignore if already stopped
      }
      this.rainSource = null;
    }
    if (this.drizzleSource) {
      try {
        this.drizzleSource.stop();
      } catch {
        // Ignore if already stopped
      }
      this.drizzleSource = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.alleySend = null;
    this.rainGain = null;
    this.noiseBuffer = null;
  }
}

export interface SpatialRoomOptions {
  /** Wet reverb blend (0..0.35). Keep subtle so clarity stays intact. */
  roomWet: number;
  /** Impulse response decay length in seconds (0.7..2.5). */
  roomDecay: number;
  /** Lowpass damping cutoff in Hz for the room tail (900..3600). */
  roomDampHz: number;
  /** Subtle Haas stereo width delay in seconds (0.006..0.012). */
  widthSec?: number;
}

export const AUTONOMIC_BREATH_PERIOD_SEC = 10.0;
const BREATH_RISE_SEC = 4.0;
const BREATH_FALL_SEC = 6.0;

/**
 * C1-continuous 0.1 Hz asymmetric autonomic breath curve (4s gentle rise, 6s longer release).
 * Returns a smooth value in [0, 1] with zero derivative discontinuity at t = 0, 4, and 10s.
 * Shared by audio and WebGL visuals so both remain seamlessly phase-locked.
 */
export function computeAutonomicBreath(nowMs: number): number {
  const phase =
    (((nowMs * 0.001) % AUTONOMIC_BREATH_PERIOD_SEC) + AUTONOMIC_BREATH_PERIOD_SEC) %
    AUTONOMIC_BREATH_PERIOD_SEC;
  if (phase < BREATH_RISE_SEC) {
    return 0.5 - 0.5 * Math.cos((Math.PI * phase) / BREATH_RISE_SEC);
  }
  return 0.5 + 0.5 * Math.cos((Math.PI * (phase - BREATH_RISE_SEC)) / BREATH_FALL_SEC);
}

/**
 * Connects a channel's master GainNode through a lightweight, zero-dependency stereo
 * spatializer + synthesized dark-room acoustic impulse response + spectral fatigue safety
 * + phase-locked 0.1 Hz (4s rise / 6s release) breath modulation + transparent limiter.
 */
export function connectSpatialMaster(
  ctx: AudioContext,
  master: GainNode,
  opts: SpatialRoomOptions
): void {
  const { roomWet, roomDecay, roomDampHz, widthSec = 0.0085 } = opts;

  // Spectral safety stage: gently eases harsh 1.5-4 kHz listening-fatigue band & brittle air hiss
  const fatigueCut = ctx.createBiquadFilter();
  fatigueCut.type = 'peaking';
  fatigueCut.frequency.value = 2650;
  fatigueCut.Q.value = 0.85;
  fatigueCut.gain.value = -2.8;

  const warmAir = ctx.createBiquadFilter();
  warmAir.type = 'highshelf';
  warmAir.frequency.value = 5600;
  warmAir.gain.value = -2.2;

  // Whisper-subtle 0.1 Hz (4s inhale rise / 6s exhale release) parasympathetic swell
  const breathGain = ctx.createGain();
  breathGain.gain.value = 1.0;

  // Transparent protective dynamics stage prevents clipping on loud swells while preserving dynamics
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4.5;
  limiter.knee.value = 8;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.006;
  limiter.release.value = 0.18;

  fatigueCut.connect(warmAir);
  warmAir.connect(breathGain);
  breathGain.connect(limiter);
  limiter.connect(ctx.destination);

  // Zero-JS-overhead looping 10s C1-continuous control buffer phase-locked to performance.now()
  const ctrlRate = 8000;
  const ctrlLen = Math.round(AUTONOMIC_BREATH_PERIOD_SEC * ctrlRate);
  const breathBuf = ctx.createBuffer(1, ctrlLen, ctrlRate);
  const breathData = breathBuf.getChannelData(0);
  for (let i = 0; i < ctrlLen; i++) {
    breathData[i] = (computeAutonomicBreath((i / ctrlRate) * 1000) - 0.5) * 2;
  }
  const breathLfo = ctx.createBufferSource();
  breathLfo.buffer = breathBuf;
  breathLfo.loop = true;

  const breathAmpDepth = ctx.createGain();
  breathAmpDepth.gain.value = 0.036; // +/-3.6% gentle amplitude breath
  breathLfo.connect(breathAmpDepth);
  breathAmpDepth.connect(breathGain.gain);

  const breathToneDepth = ctx.createGain();
  breathToneDepth.gain.value = 0.9; // +/-0.9 dB warmer shelf on exhale, slightly brighter on inhale
  breathLfo.connect(breathToneDepth);
  breathToneDepth.connect(warmAir.gain);

  const phaseSec =
    ((((typeof performance !== 'undefined' ? performance.now() : 0) * 0.001) %
      AUTONOMIC_BREATH_PERIOD_SEC) +
      AUTONOMIC_BREATH_PERIOD_SEC) %
    AUTONOMIC_BREATH_PERIOD_SEC;
  breathLfo.start(0, phaseSec);

  // 1. Direct center-anchored dry path
  const dryGain = ctx.createGain();
  dryGain.gain.value = 0.88;
  master.connect(dryGain);
  dryGain.connect(fatigueCut);

  // 2. Subtle stereo Haas micro-width (decorrelated left/right air without phase hollowing)
  const merger = ctx.createChannelMerger(2);
  const widthFilter = ctx.createBiquadFilter();
  widthFilter.type = 'lowpass';
  widthFilter.frequency.value = Math.min(4200, roomDampHz * 1.45);

  const delayL = ctx.createDelay(0.03);
  delayL.delayTime.value = widthSec * 0.45;
  const delayR = ctx.createDelay(0.03);
  delayR.delayTime.value = widthSec;

  const sideGainL = ctx.createGain();
  sideGainL.gain.value = 0.14;
  const sideGainR = ctx.createGain();
  sideGainR.gain.value = -0.14;

  master.connect(widthFilter);
  widthFilter.connect(delayL);
  widthFilter.connect(delayR);
  delayL.connect(sideGainL);
  delayR.connect(sideGainR);
  sideGainL.connect(merger, 0, 0);
  sideGainR.connect(merger, 0, 1);
  merger.connect(fatigueCut);

  // 3. Synthesized stereo dark-room acoustic convolution tail
  const irLen = Math.max(1, Math.floor(ctx.sampleRate * roomDecay));
  const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
  const preDelaySamples = Math.floor(ctx.sampleRate * 0.014);
  for (let ch = 0; ch < 2; ch++) {
    const data = irBuf.getChannelData(ch);
    let lp = 0;
    // Gentle one-pole smoothing coefficient scaled from roomDampHz
    const alpha = Math.min(0.95, Math.max(0.05, (2 * Math.PI * roomDampHz) / ctx.sampleRate));
    for (let i = 0; i < irLen; i++) {
      if (i < preDelaySamples) {
        data[i] = 0;
        continue;
      }
      const t = (i - preDelaySamples) / (irLen - preDelaySamples);
      // Smooth attack over first 18ms + natural exponential acoustic decay
      const attack = Math.min(1, (i - preDelaySamples) / (ctx.sampleRate * 0.018));
      const env = attack * Math.pow(1 - t, 2.6);
      const raw = (Math.random() * 2 - 1) * env;
      lp += (raw - lp) * alpha;
      data[i] = lp;
    }
  }

  const convolver = ctx.createConvolver();
  convolver.buffer = irBuf;

  const wetFilter = ctx.createBiquadFilter();
  wetFilter.type = 'lowpass';
  wetFilter.frequency.value = roomDampHz;

  const wetGain = ctx.createGain();
  wetGain.gain.value = roomWet;

  master.connect(convolver);
  convolver.connect(wetFilter);
  wetFilter.connect(wetGain);
  wetGain.connect(fatigueCut);
}

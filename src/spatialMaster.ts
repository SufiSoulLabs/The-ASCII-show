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

/**
 * Connects a channel's master GainNode through a lightweight, zero-dependency stereo
 * spatializer + synthesized dark-room acoustic impulse response + transparent limiter.
 * Turns mono oscillators & impacts into a cohesive, enveloping 3D headphone field.
 */
export function connectSpatialMaster(
  ctx: AudioContext,
  master: GainNode,
  opts: SpatialRoomOptions
): void {
  const { roomWet, roomDecay, roomDampHz, widthSec = 0.0085 } = opts;

  // Transparent protective dynamics stage prevents clipping on loud swells while preserving dynamics
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4.5;
  limiter.knee.value = 8;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.14;
  limiter.connect(ctx.destination);

  // 1. Direct center-anchored dry path
  const dryGain = ctx.createGain();
  dryGain.gain.value = 0.88;
  master.connect(dryGain);
  dryGain.connect(limiter);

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
  merger.connect(limiter);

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
  wetGain.connect(limiter);
}

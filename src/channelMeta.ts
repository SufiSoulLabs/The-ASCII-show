/**
 * Lightweight shared frame counts, cue timings, and breathing-zoom curve.
 * Kept separate from the procedural *Frames.ts renderers so the main UI bundle
 * and Web Audio engines never pull the 8 Web Worker frame renderers onto the main thread.
 */

export const CH1_BASE_FPS = 30;
export const CH1_TOTAL_FRAMES = 291;

export const NOIR_AUDIO_CUES = {
  emberIgniteFrame: 10,
  smokeVeilFrame: 24,
  manifestSwellFrame: 46,
  hatTipAccentFrame: 112,
  brimDripFrame: 123,
  lighterOpenFrame: 150,
  lighterSparkFrame: 158,
  cigInhaleFrame: 167,
  lighterCloseFrame: 185,
  walkStartFrame: 209,
  headlightSweepFrame: 195,
  footsteps: [
    { frame: 231, pan: 0.2276855365430462, gain: 0.8077322135858721 },
    { frame: 249, pan: 0.4536726431463274, gain: 0.616898656898657 },
    { frame: 268, pan: 0.6922145890053464, gain: 0.41546323595104084 },
    { frame: 286, pan: 0.88, gain: 0.2246296792638256 },
  ],
} as const;

export const FG_BASE_FPS = 30;
export const FG_TOTAL_FRAMES = 300;

export const SC_BASE_FPS = 30;
export const SC_TOTAL_FRAMES = 300;

export const BH_BASE_FPS = 30;
export const BH_TOTAL_FRAMES = 300;

export const BR_BASE_FPS = 30;
export const BR_TOTAL_FRAMES = 600;

export const SZ_BASE_FPS = 30;
export const SZ_TOTAL_FRAMES = 960;

export const AB_BASE_FPS = 30;
export const AB_TOTAL_FRAMES = 480;
export const ABYSS_PULSE_FRAMES: readonly number[] = [18, 138, 258, 378];
export const ABYSS_FLASH_FRAME = 276;

export const AU_BASE_FPS = 30;
export const AU_TOTAL_FRAMES = 480;
export const AURORA_SURGE_PEAK_FRAME = 264;

// Channel 6 variable-tempo "breathing" keyframes [frame, depthZ]
const ZOOM_KEYS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.0],
  [72, 0.22],
  [145, 1.0],
  [188, 1.24],
  [248, 2.0],
  [302, 2.24],
  [356, 3.0],
  [418, 4.0],
  [460, 4.24],
  [516, 5.0],
  [576, 6.0],
  [634, 7.0],
  [686, 8.0],
  [736, 9.0],
  [766, 9.48],
  [816, 9.62],
  [858, 10.0],
  [896, 10.06],
];

const ZOOM_TANGENTS: number[] = (() => {
  const n = ZOOM_KEYS.length;
  const sec: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    sec.push((ZOOM_KEYS[i + 1][1] - ZOOM_KEYS[i][1]) / (ZOOM_KEYS[i + 1][0] - ZOOM_KEYS[i][0]));
  }
  const m = new Array<number>(n).fill(0);
  m[0] = sec[0];
  m[n - 1] = sec[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const avg = 0.5 * (sec[i - 1] + sec[i]);
    const cap = 2.6 * Math.min(sec[i - 1], sec[i]);
    m[i] = Math.max(0, Math.min(avg, cap));
  }
  return m;
})();

export function evalBreathingDepthZ(frameIndex: number): number {
  const last = ZOOM_KEYS.length - 1;
  if (frameIndex <= ZOOM_KEYS[0][0]) return ZOOM_KEYS[0][1];
  if (frameIndex >= ZOOM_KEYS[last][0]) return ZOOM_KEYS[last][1];
  for (let i = 0; i < last; i++) {
    const f0 = ZOOM_KEYS[i][0];
    const f1 = ZOOM_KEYS[i + 1][0];
    if (frameIndex <= f1) {
      const h = f1 - f0;
      const t = (frameIndex - f0) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      return (
        h00 * ZOOM_KEYS[i][1] +
        h10 * h * ZOOM_TANGENTS[i] +
        h01 * ZOOM_KEYS[i + 1][1] +
        h11 * h * ZOOM_TANGENTS[i + 1]
      );
    }
  }
  return ZOOM_KEYS[last][1];
}

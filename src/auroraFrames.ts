import { CELL_ASPECT, type AsciiFrame } from './frameTypes';

export const AU_COLS = 280;
export const AU_ROWS = 126;
export const AU_BASE_FPS = 30;
export const AU_TOTAL_FRAMES = 480; // 16.0s seamless photorealistic Arctic Aurora Borealis loop

// Engraving-grade pure 7-bit ASCII luminance ramp for silky atmospheric mist & luminous folds
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
const RAMP_LEN = SHADE_RAMP.length;
const TAU = Math.PI * 2;

// Frame milestones for the geomagnetic substorm shimmer & crystalline chimes
export const AURORA_CHIME_FRAMES: readonly number[] = [36, 156, 232, 278, 344, 420];
export const AURORA_SURGE_PEAK_FRAME = 264;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Fast smooth 2D value noise for organic plasma wisps, alpine snow gullies & cold lake mist
function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(ix, iy);
  const n10 = hash2(ix + 1, iy);
  const n01 = hash2(ix, iy + 1);
  const n11 = hash2(ix + 1, iy + 1);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

// Horizon line separating dramatic Lofoten alpine peaks & glassy fjord reflection
const WATER_LINE = -0.34;

// Sculpted Lofoten / Reinebringen Arctic fjord skyline
function evalMountainHeight(nx: number): number {
  const pLeftWall = 0.255 * Math.exp(-Math.pow((nx + 1.18) / 0.44, 2));
  const pLeftSpire = 0.235 * Math.exp(-Math.pow((nx + 0.68) / 0.22, 2));
  const pLeftShoulder = 0.125 * Math.exp(-Math.pow((nx + 0.36) / 0.20, 2));
  const pCenterPass = 0.052 * Math.exp(-Math.pow((nx - 0.04) / 0.24, 2));
  const pRightHorn = 0.265 * Math.exp(-Math.pow((nx - 0.62) / 0.24, 2));
  const pRightSpire = 0.215 * Math.exp(-Math.pow((nx - 1.08) / 0.36, 2));
  const pFarRight = 0.165 * Math.exp(-Math.pow((nx - 1.44) / 0.32, 2));

  const base = Math.max(
    pLeftWall,
    pLeftSpire,
    pLeftShoulder,
    pCenterPass,
    pRightHorn,
    pRightSpire,
    pFarRight
  );

  const crags =
    (0.024 * Math.abs(Math.sin(nx * 11.4 + 0.7)) +
      0.013 * Math.abs(Math.cos(nx * 23.8 - 1.2)) +
      0.006 * Math.abs(Math.sin(nx * 47.0 + 0.3))) *
    smoothstep(0.02, 0.15, base);

  const shoreBench = smoothstep(0.09, 0.02, base);
  const pineLine =
    shoreBench * (0.010 + 0.015 * Math.pow(Math.abs(Math.sin(nx * 138.0 + Math.sin(nx * 31.0))), 2.4));

  return WATER_LINE + base + crags + pineLine;
}

function evalFarRidgeHeight(nx: number): number {
  const p1 = 0.145 * Math.exp(-Math.pow((nx + 0.18) / 0.32, 2));
  const p2 = 0.118 * Math.exp(-Math.pow((nx - 0.28) / 0.28, 2));
  const crag = 0.016 * Math.abs(Math.sin(nx * 16.5 + 0.9)) + 0.008 * Math.abs(Math.cos(nx * 33.0));
  return WATER_LINE + Math.max(p1, p2) + crag;
}

// Precomputed deterministic Arctic starfield (210 crisp northern sky stars)
interface StarSpec {
  x: number;
  y: number;
  mag: number;
  phase: number;
  tint: number;
}

const STARS: readonly StarSpec[] = (() => {
  const arr: StarSpec[] = [];
  for (let i = 0; i < 210; i++) {
    const x = (hash2(i * 1.91 + 3.7, 11.3) * 2 - 1) * 1.48;
    const y = WATER_LINE + 0.05 + hash2(i * 2.73 + 7.1, 19.7) * 1.29;
    arr.push({
      x,
      y,
      mag: 0.26 + Math.pow(hash2(i * 4.17, 29.1), 1.85) * 0.74,
      phase: hash2(i * 5.83, 41.3) * TAU,
      tint: hash2(i * 7.21, 53.7),
    });
  }
  return arr;
})();

// Subset of brightest northern stars eligible for glassy reflection in the dark fjord lake
const BRIGHT_STARS: readonly StarSpec[] = STARS.filter((s) => s.mag > 0.56 && s.y < 0.72);

// Realistic Arctic shooting comets / grazing bolides streaking cleanly across dark sky windows
interface CometSpec {
  startF: number;
  dur: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  tailLen: number;
  peak: number;
  slantHint: number; // 4 = '/' (down-left), 5 = '\' (down-right)
}

const SHOOTING_COMETS: readonly CometSpec[] = [
  // Single special meteor-shower event (once per 16s loop, ~2.5s window, all parallel upper-right -> lower-left)
  // 1. Lone vanguard comet heralding the shower across the quiet upper sky
  { startF: 168, dur: 26, x0: 0.42, y0: 0.94, x1: -0.36, y1: 0.57, tailLen: 0.24, peak: 1.04, slantHint: 4 },

  // 2. Main parallel group sweeping together in staggered formation across the dark starry vault
  { startF: 186, dur: 30, x0: 1.18, y0: 0.92, x1: 0.24, y1: 0.47, tailLen: 0.30, peak: 1.24, slantHint: 4 },
  { startF: 190, dur: 28, x0: 0.08, y0: 0.90, x1: -0.78, y1: 0.49, tailLen: 0.26, peak: 1.12, slantHint: 4 },
  { startF: 195, dur: 34, x0: 0.94, y0: 0.92, x1: -0.22, y1: 0.38, tailLen: 0.38, peak: 1.46, slantHint: 4 },
  { startF: 199, dur: 26, x0: 1.26, y0: 0.78, x1: 0.48, y1: 0.41, tailLen: 0.23, peak: 0.98, slantHint: 4 },
  { startF: 203, dur: 28, x0: -0.24, y0: 0.84, x1: -1.08, y1: 0.44, tailLen: 0.25, peak: 1.06, slantHint: 4 },
  { startF: 208, dur: 28, x0: 0.64, y0: 0.82, x1: -0.20, y1: 0.42, tailLen: 0.27, peak: 1.16, slantHint: 4 },

  // 3. Quiet trailing straggler gliding past as the aurora substorm begins to swell
  { startF: 218, dur: 26, x0: 1.08, y0: 0.86, x1: 0.30, y1: 0.49, tailLen: 0.24, peak: 0.96, slantHint: 4 },
];

interface ActiveComet {
  hx: number;
  hy: number;
  ux: number;
  uy: number;
  effTail: number;
  life: number;
  slantHint: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const _nearSkyline = new Float32Array(AU_COLS);
const _farSkyline = new Float32Array(AU_COLS);
const _slopeNear = new Float32Array(AU_COLS);
const _colNx = new Float32Array(AU_COLS);
let _skylineReady = false;

function ensureSkyline(): void {
  if (_skylineReady) return;
  _skylineReady = true;
  const aspect = AU_COLS / (AU_ROWS * CELL_ASPECT);
  for (let col = 0; col < AU_COLS; col++) {
    const nx = (((col + 0.5) / AU_COLS) * 2 - 1) * aspect;
    _colNx[col] = nx;
    _nearSkyline[col] = evalMountainHeight(nx);
    _farSkyline[col] = evalFarRidgeHeight(nx);
  }
  for (let col = 0; col < AU_COLS; col++) {
    const l = _nearSkyline[Math.max(0, col - 1)];
    const r = _nearSkyline[Math.min(AU_COLS - 1, col + 1)];
    _slopeNear[col] = (r - l) * 42.0;
  }
}

// 16 fine-precision 3D volumetric altitude slices for photographic hanging silk ribbons:
// Authentic G5 Arctic geomagnetic storm altitude physics:
//   h = 0.00..0.09 : Razor-crisp electric hot-pink / magenta N2+ lower hem (~95 km) — fast fluttering picket-fence!
//   h = 0.09..0.46 : Iconic blazing Arctic neon emerald-green O 557.7nm heart (~105-155 km)
//   h = 0.46..0.68 : Luminous electric turquoise-cyan & sapphire transition (~165-210 km)
//   h = 0.68..0.85 : Feathery royal indigo-violet (~215-255 km) — slow majestic drift!
//   h = 0.85..1.00 : Tall ghostly ruby-crimson & rose O 630.0nm storm tips (~260-320 km)
const NUM_SLICES = 16;
const SLICE_ALT = new Float32Array(NUM_SLICES);
const SLICE_H = new Float32Array(NUM_SLICES);
const SLICE_WT = new Float32Array(NUM_SLICES);
const SLICE_FAST_W = new Float32Array(NUM_SLICES); // Two-speed physics: 1 at lower active hem -> 0 in upper crown!
const SLICE_R = new Float32Array(NUM_SLICES);
const SLICE_G = new Float32Array(NUM_SLICES);
const SLICE_B = new Float32Array(NUM_SLICES);

for (let i = 0; i < NUM_SLICES; i++) {
  const h = i / (NUM_SLICES - 1);
  const hWarp = Math.pow(h, 1.24);
  SLICE_H[i] = hWarp;
  SLICE_ALT[i] = 0.24 + hWarp * 1.18;
  SLICE_FAST_W[i] = smoothstep(0.34, 0.02, hWarp);

  const botSharp = smoothstep(0.0, 0.05, hWarp) * 0.78 + 0.22;
  const topFade = Math.exp(-hWarp * 2.05) * (1 - smoothstep(0.82, 1.0, hWarp) * 0.72);
  SLICE_WT[i] = botSharp * topFade * 0.54;

  const bPink = Math.exp(-Math.pow((hWarp - 0.025) / 0.062, 2)) * 1.18;
  const bEmerald = Math.exp(-Math.pow((hWarp - 0.22) / 0.17, 2)) * 1.52;
  const bCyan = Math.exp(-Math.pow((hWarp - 0.44) / 0.16, 2)) * 1.04;
  const bViolet = Math.exp(-Math.pow((hWarp - 0.66) / 0.18, 2)) * 1.05;
  const bCrimson = Math.exp(-Math.pow((hWarp - 0.88) / 0.20, 2)) * 1.16;

  SLICE_R[i] = bPink * 1.32 + bEmerald * 0.06 + bCyan * 0.04 + bViolet * 0.62 + bCrimson * 1.36;
  SLICE_G[i] = bPink * 0.10 + bEmerald * 1.36 + bCyan * 1.08 + bViolet * 0.20 + bCrimson * 0.14;
  SLICE_B[i] = bPink * 0.94 + bEmerald * 0.42 + bCyan * 1.24 + bViolet * 1.32 + bCrimson * 0.60;
}

/**
 * Evaluates a strictly realistic 3D perspective volumetric aurora field along sky ray (sx, sy):
 *   - Two-speed ionospheric physics: fast fluttering "picket-fence" ripples dart rapidly along
 *     the sharp lower pink-emerald hem while tall upper violet-crimson pillars drift slowly overhead
 */
function sampleVolumetricAurora(
  sx: number,
  sy: number,
  loopAng: number,
  surge: number,
  out: Float32Array
): void {
  const el = sy - WATER_LINE;
  if (el <= 0.015) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    return;
  }

  const invEl = 1 / (el + 0.115);
  const horFade = smoothstep(0.015, 0.12, el);

  let ar = 0;
  let ag = 0;
  let ab = 0;
  let rayPeak = 0;

  const stormBoost = 1 + surge * 0.36;
  const pinkBoost = 1 + surge * 0.58;
  const crimsonBoost = 1 + surge * 0.54;
  const cosL = Math.cos(loopAng);
  const sinL = Math.sin(loopAng);

  for (let i = 0; i < NUM_SLICES; i++) {
    const h = SLICE_H[i];
    const z = SLICE_ALT[i] * invEl;
    if (z > 9.2) continue;

    const fastW = SLICE_FAST_W[i];
    const wx = sx * z;
    // Stronger overhead magnetic-zenith lean during substorm peak!
    const mz = z - h * (0.28 + surge * 0.10);

    // --- RIBBON 1: Sweeping hero foreground S-hook ribbon with true two-speed aurora physics ---
    const w1a = wx * 0.72 + loopAng;
    const w1b = wx * 1.48 - loopAng * 2.0 + 0.9;
    const w1c = wx * 2.65 + loopAng + 2.3;
    // Fast fluttering ripple strictly on the lower active hem (fastW -> 0 in upper crown!)
    const fastFlutter = fastW * (0.048 * Math.sin(wx * 4.4 - loopAng * 6.0) + 0.026 * Math.cos(wx * 8.2 + loopAng * 7.0));
    const c1Z = 2.15 + 0.78 * Math.sin(w1a) + 0.34 * Math.cos(w1b) + 0.13 * Math.sin(w1c) + fastFlutter;
    const d1 = mz - c1Z;
    let dens1 = 0;
    let ray1Val = 0;
    if (Math.abs(d1) < 0.52) {
      const sheetW1 = 0.017 + h * 0.043;
      const sheet1 = Math.exp(-(d1 * d1) / sheetW1);
      const turb1 = noise2(wx * 2.6 + cosL * 0.65, c1Z * 1.4 + sinL * 0.65);

      // Slow majestic drifting upper shafts (1x-2x harmonic speed)
      const slowShaft =
        0.34 +
        0.48 * Math.pow(turb1, 1.35) +
        0.34 * Math.pow(0.5 + 0.5 * Math.sin(wx * 5.2 + loopAng * 2.0 + turb1 * 4.2), 2.3);
      // Fast racing "picket-fence" rays snapping sideways along the active lower edge (6x-7x harmonic speed!)
      const fastPicket =
        0.26 +
        0.54 * Math.pow(0.5 + 0.5 * Math.sin(wx * 10.6 - loopAng * 6.0 + turb1 * 3.6), 2.8) +
        0.40 * Math.pow(0.5 + 0.5 * Math.sin(wx * 17.4 + loopAng * 7.0 + 1.3), 3.6);
      const combinedShaft = slowShaft * (1 - fastW * 0.45) + fastPicket * (fastW * (0.52 + surge * 0.48));

      const wave1 = 1 + surge * 0.52 * Math.pow(0.5 + 0.5 * Math.sin(wx * 2.1 - loopAng * 4.0), 2.6);
      dens1 = sheet1 * combinedShaft * wave1 * 1.42;
      ray1Val = sheet1 * combinedShaft;
    }

    // --- RIBBON 2: Graceful sweeping mid-distance emerald & turquoise arch ---
    const w2a = wx * 0.54 - loopAng + 0.6;
    const w2b = wx * 1.18 + loopAng * 2.0 + 1.9;
    const c2Z = 4.15 + 1.05 * Math.cos(w2a) + 0.44 * Math.sin(w2b) + fastW * 0.032 * Math.sin(wx * 5.5 + loopAng * 5.0);
    const d2 = mz - c2Z;
    let dens2 = 0;
    if (Math.abs(d2) < 0.76) {
      const sheetW2 = 0.042 + h * 0.075;
      const sheet2 = Math.exp(-(d2 * d2) / sheetW2);
      const turb2 = noise2(wx * 2.1 - sinL * 0.55 + 7.3, c2Z * 1.2 + cosL * 0.55);
      const slow2 = 0.36 + 0.46 * turb2 + 0.34 * Math.pow(0.5 + 0.5 * Math.sin(wx * 4.6 - loopAng * 2.0 + turb2 * 3.8), 2.3);
      const fast2 = fastW * 0.36 * Math.pow(0.5 + 0.5 * Math.sin(wx * 11.2 - loopAng * 6.0), 3.0);
      dens2 = sheet2 * (slow2 + fast2) * 1.08;
    }

    // --- RIBBON 3: Distant luminous violet-crimson storm veil arching above the valley pass ---
    const w3a = wx * 0.38 + loopAng + 2.4;
    const c3Z = 6.55 + 1.12 * Math.sin(w3a) + 0.42 * Math.cos(wx * 0.88 - loopAng);
    const d3 = mz - c3Z;
    let dens3 = 0;
    if (Math.abs(d3) < 1.15) {
      const sheetW3 = 0.12 + h * 0.14;
      const sheet3 = Math.exp(-(d3 * d3) / sheetW3);
      const shaft3 = 0.44 + 0.56 * Math.pow(0.5 + 0.5 * Math.sin(wx * 3.4 + loopAng * 2.0), 2.2);
      dens3 = sheet3 * shaft3 * 0.76;
    }

    const totalDens = (dens1 + dens2 + dens3) * SLICE_WT[i] * stormBoost;
    if (totalDens < 0.004) continue;

    const shimmer = 0.5 + 0.5 * Math.sin(wx * 0.92 - loopAng * 2.0 + h * 2.8);
    const rScale = h < 0.14 ? pinkBoost : h > 0.64 ? crimsonBoost : 1.0;
    const gScale = h > 0.09 && h < 0.50 ? 1.05 + 0.16 * (1 - shimmer) : 1.0;
    const bScale = h > 0.28 && h < 0.72 ? 0.88 + 0.36 * shimmer : 1.0;

    ar += totalDens * SLICE_R[i] * rScale;
    ag += totalDens * SLICE_G[i] * gScale;
    ab += totalDens * SLICE_B[i] * bScale;

    if (ray1Val > 0.58 && h > 0.12 && h < 0.68) {
      rayPeak = Math.max(rayPeak, totalDens * ray1Val);
    }
  }

  out[0] = ar * horFade;
  out[1] = ag * horFade;
  out[2] = ab * horFade;
  out[3] = rayPeak * horFade;
}

const _skyTmp = new Float32Array(4);

/**
 * Renders a single 280x126 pure 7-bit ASCII frame of Channel 8 (Aurora Borealis):
 *   - Strictly realistic 3D perspective volumetric aurora with two-speed storm physics
 *     (fast fluttering lower picket-fence hem + slow majestic upper violet-crimson pillars)
 *   - Sculpted snow-dusted Lofoten alpine peaks, whisper-thin Arctic ice mist drifting across the dark shoreline,
 *     solitary warm amber cabin, and glassy fjord lake mirroring both the aurora and brightest northern stars
 */
export function renderAuroraFrame(frameIndex: number): AsciiFrame {
  ensureSkyline();

  const idx = ((frameIndex % AU_TOTAL_FRAMES) + AU_TOTAL_FRAMES) % AU_TOTAL_FRAMES;
  const u = idx / AU_TOTAL_FRAMES; // [0, 1) exact seamless loop coordinate
  const loopAng = u * TAU;
  const cosL = Math.cos(loopAng);
  const sinL = Math.sin(loopAng);

  // Dramatic mid-loop geomagnetic substorm surge peaking smoothly around frame 264
  const surge =
    Math.exp(-Math.pow((u - 0.55) / 0.11, 2)) * 0.96 +
    Math.exp(-Math.pow((u - 0.64) / 0.065, 2)) * 0.46;

  const cols = AU_COLS;
  const rows = AU_ROWS;
  const totalCells = cols * rows;
  const chars = new Uint8Array(totalCells);
  const rgb = new Uint8Array(totalCells * 3);
  chars.fill(32);

  const cabinX = 0.16;
  const cabinY = WATER_LINE + 0.012;

  // Precompute all active shooting comets on this frame (supports overlapping meteor-shower pairs)
  const activeComets: ActiveComet[] = [];
  for (let c = 0; c < SHOOTING_COMETS.length; c++) {
    const cm = SHOOTING_COMETS[c];
    if (idx >= cm.startF && idx <= cm.startF + cm.dur) {
      const p = (idx - cm.startF) / cm.dur;
      const vx = cm.x1 - cm.x0;
      const vy = cm.y1 - cm.y0;
      const dist = Math.hypot(vx, vy);
      const ux = vx / dist;
      const uy = vy / dist;
      const hx = cm.x0 + vx * p;
      const hy = cm.y0 + vy * p;
      const flare = 1 + 0.42 * Math.exp(-Math.pow((p - 0.66) / 0.14, 2));
      const life = smoothstep(0.0, 0.18, p) * smoothstep(1.0, 0.72, p) * cm.peak * flare;
      const effTail = cm.tailLen * smoothstep(0.0, 0.30, p) * (0.42 + 0.58 * smoothstep(1.0, 0.66, p));
      if (life > 0.02 && effTail > 0.01) {
        const tx = hx - ux * effTail;
        const ty = hy - uy * effTail;
        const pad = 0.04;
        activeComets.push({
          hx,
          hy,
          ux,
          uy,
          effTail,
          life,
          slantHint: cm.slantHint,
          minX: Math.min(hx, tx) - pad,
          maxX: Math.max(hx, tx) + pad,
          minY: Math.min(hy, ty) - pad,
          maxY: Math.max(hy, ty) + pad,
        });
      }
    }
  }

  for (let row = 0; row < rows; row++) {
    const ny = 1 - ((row + 0.5) / rows) * 2;
    const rowOff = row * cols;
    const isWater = ny < WATER_LINE;
    const inMistBand = ny > WATER_LINE - 0.095 && ny < WATER_LINE + 0.065;

    for (let col = 0; col < cols; col++) {
      const nx = _colNx[col];
      const nearH = _nearSkyline[col];
      const farH = _farSkyline[col];

      let accR = 0;
      let accG = 0;
      let accB = 0;
      let hint = 0; // 0 = silky ramp, 1 = star/cabin/comet head, 2 = vertical ray, 3 = water ripple, 4/5 = comet tail '/' or '\'

      if (isWater) {
        // --------------------------------------------------------------------
        // 1. GLASSY ARCTIC FJORD LAKE MIRRORING AURORA + BRIGHT NORTHERN STARS
        // --------------------------------------------------------------------
        const depthBelow = WATER_LINE - ny;
        const ripFreq = 165.0 / (1.0 + depthBelow * 1.9);
        const ripA = Math.sin(ny * ripFreq - loopAng * 2.0 + nx * 5.8);
        const ripB = Math.cos(ny * (ripFreq * 0.58) + loopAng * 3.0 - nx * 9.6);
        const rippleWave = ripA * 0.64 + ripB * 0.36;

        const mirrorY = WATER_LINE + depthBelow * 1.44 + rippleWave * (0.006 + depthBelow * 0.022);
        const mirrorX = nx + rippleWave * (0.005 + depthBelow * 0.014);

        const reflMountainH = WATER_LINE + (nearH - WATER_LINE) * 0.92;
        if (mirrorY > reflMountainH) {
          sampleVolumetricAurora(mirrorX, mirrorY, loopAng, surge, _skyTmp);
          const shoreFade = smoothstep(0.0, 0.028, depthBelow) * (1 - smoothstep(0.48, 0.66, depthBelow) * 0.44);
          const streak = 0.62 + 0.38 * Math.pow(0.5 + 0.5 * ripA, 1.5);
          const waterAtten = 0.72 * shoreFade * streak;
          accR += _skyTmp[0] * waterAtten * 0.96;
          accG += _skyTmp[1] * waterAtten * 1.04;
          accB += _skyTmp[2] * waterAtten * 1.08;
          if (accR + accG + accB > 0.14 && Math.abs(ripA) > 0.52) hint = 3;

          // Glassy reflections of the brightest northern stars shimmering softly in the dark water!
          const wAuroraSum = _skyTmp[0] + _skyTmp[1] + _skyTmp[2];
          if (wAuroraSum < 0.75) {
            for (let s = 0; s < BRIGHT_STARS.length; s++) {
              const st = BRIGHT_STARS[s];
              const dxS = mirrorX - st.x;
              if (Math.abs(dxS) > 0.018) continue;
              const dyS = mirrorY - st.y;
              if (Math.abs(dyS) > 0.032) continue;
              // Horizontally pinched, vertically stretched micro-shimmer on dark water
              const d2S = (dxS * dxS) * 1.4 + (dyS * dyS) * 0.45;
              if (d2S < 0.00028) {
                const twinkle = 0.65 + 0.35 * Math.sin(loopAng * 4.0 + st.phase + ny * 30.0);
                const sl = Math.exp(-d2S / 0.000062) * st.mag * twinkle * shoreFade * 0.56;
                if (sl > 0.04) {
                  accR += sl * (0.80 + 0.18 * st.tint);
                  accG += sl * (0.88 + 0.06 * st.tint);
                  accB += sl * (1.0 - 0.14 * st.tint);
                  if (sl > 0.14 && wAuroraSum < 0.25) hint = 1;
                }
              }
            }
          }

          // Subtle glassy reflections of active shooting comets streaking above the fjord
          for (let ci = 0; ci < activeComets.length; ci++) {
            const ac = activeComets[ci];
            if (
              mirrorX >= ac.minX &&
              mirrorX <= ac.maxX &&
              mirrorY >= ac.minY &&
              mirrorY <= ac.maxY
            ) {
              const dxM = mirrorX - ac.hx;
              const dyM = mirrorY - ac.hy;
              const alongM = -(dxM * ac.ux + dyM * ac.uy);
              const perpM = Math.abs(-dxM * ac.uy + dyM * ac.ux);
              const headM = Math.exp(-(dxM * dxM + dyM * dyM) / 0.00038) * ac.life * 0.58;
              let tailM = 0;
              if (alongM >= 0 && alongM <= ac.effTail && perpM < 0.024) {
                const tF = alongM / ac.effTail;
                const wM = 0.0065 + tF * 0.0075;
                tailM = Math.pow(1 - tF, 2.0) * Math.exp(-(perpM * perpM) / (wM * wM)) * ac.life * 0.42;
              }
              const cRefl = (headM + tailM) * shoreFade * streak;
              if (cRefl > 0.03) {
                accR += cRefl * 0.90;
                accG += cRefl * 0.98;
                accB += cRefl * 1.12;
                if (cRefl > 0.12) hint = 3;
              }
            }
          }
        } else {
          const reflEdge = reflMountainH - mirrorY;
          if (reflEdge < 0.045) {
            const snowRefl = Math.exp(-reflEdge * 38.0) * (0.10 + surge * 0.08) * (0.55 + 0.45 * ripA);
            accR += snowRefl * 0.24;
            accG += snowRefl * 0.82;
            accB += snowRefl * 0.78;
            if (snowRefl > 0.05) hint = 3;
          }
        }

        // Delicate organic shoreline water-edge glint
        if (depthBelow < 0.015) {
          const shoreTex = noise2(nx * 11.5 + 3.1, 1.7) * noise2(nx * 27.0 - 1.4, 4.2);
          const shoreGlint = Math.exp(-depthBelow * 190.0) * (0.14 + surge * 0.12) * smoothstep(0.18, 0.65, shoreTex);
          accR += shoreGlint * 0.28;
          accG += shoreGlint * 0.88;
          accB += shoreGlint * 0.90;
        }

        // Shimmering warm golden-amber reflection of the solitary shoreline cabin light
        const dxCab = Math.abs(nx - cabinX);
        if (dxCab < 0.022 && depthBelow < 0.28) {
          const cabRefl =
            Math.exp(-(dxCab * dxCab) / 0.000044) *
            Math.exp(-depthBelow * 8.5) *
            (0.40 + 0.60 * Math.pow(0.5 + 0.5 * Math.sin(ny * 150.0 - loopAng * 4.0), 2.0)) *
            0.96;
          accR += cabRefl * 1.32;
          accG += cabRefl * 0.76;
          accB += cabRefl * 0.22;
          if (cabRefl > 0.15) hint = 3;
        }
      } else if (ny <= nearH) {
        // --------------------------------------------------------------------
        // 2. SCULPTED 3D SNOW-DUSTED LOFOTEN PEAKS CATCHING LIVE AURORA LIGHT
        // --------------------------------------------------------------------
        const edgeDist = nearH - ny;
        const heightAboveWater = ny - WATER_LINE;

        if (heightAboveWater > 0.026) {
          const slopeSign = _slopeNear[col];
          const gullyNoise = noise2(nx * 14.0 + ny * 9.0, ny * 26.0 - nx * 4.0);
          const ridgeFold = noise2(nx * 32.0, ny * 38.0);
          const snowField = smoothstep(0.42, 0.78, gullyNoise * 0.72 + ridgeFold * 0.28);
          const litFlank = clamp(0.45 + slopeSign * 0.18, 0.12, 1.0);
          const elevSnow = smoothstep(0.028, 0.16, heightAboveWater);
          const crestRim = Math.exp(-edgeDist * 95.0) * 0.36;
          const snowSheen = snowField * litFlank * elevSnow * Math.exp(-edgeDist * 5.2) * 0.28;

          const totalMount = (crestRim + snowSheen) * (0.82 + surge * 0.56);
          if (totalMount > 0.032) {
            const vioBounce = 0.22 + 0.38 * surge;
            accR += totalMount * (0.22 + vioBounce * 0.42);
            accG += totalMount * 0.94;
            accB += totalMount * (0.88 + vioBounce * 0.22);
          }
        }

        // Solitary warm amber cabin window glowing quietly on the dark shoreline
        const dxC = nx - cabinX;
        const dyC = ny - cabinY;
        const d2C = dxC * dxC + dyC * dyC;
        if (d2C < 0.00095) {
          const cabGlow = Math.exp(-d2C / 0.00019) * (1.12 + 0.08 * Math.sin(loopAng * 5.0));
          accR += cabGlow * 1.44;
          accG += cabGlow * 0.86;
          accB += cabGlow * 0.28;
          if (cabGlow > 0.28) hint = 1;
        }
      } else {
        // --------------------------------------------------------------------
        // 3. POLAR NIGHT SKY: FAR ALPINE RIDGE + MILKY WAY + STARS + 3D AURORA
        // --------------------------------------------------------------------
        if (ny <= farH) {
          const farEdge = farH - ny;
          const farSnow = noise2(nx * 18.0 + 4.1, ny * 30.0);
          const farGlow = (Math.exp(-farEdge * 85.0) * 0.20 + smoothstep(0.55, 0.85, farSnow) * 0.08) * (0.8 + surge * 0.4);
          if (farGlow > 0.03) {
            accR += farGlow * 0.26;
            accG += farGlow * 0.72;
            accB += farGlow * 0.86;
          }
        } else {
          sampleVolumetricAurora(nx, ny, loopAng, surge, _skyTmp);
          accR += _skyTmp[0];
          accG += _skyTmp[1];
          accB += _skyTmp[2];
          if (_skyTmp[3] > 0.28) hint = 2;

          // Subtle diagonal Arctic Milky Way star-dust veil visible in pitch-black sky pockets
          const auroraSum = _skyTmp[0] + _skyTmp[1] + _skyTmp[2];
          const auroraDim = 1 / (1 + auroraSum * 1.8);
          if (auroraDim > 0.35 && ny > 0.05) {
            const mwAxis = (ny - 0.52) - nx * 0.42;
            const mwBand = Math.exp(-(mwAxis * mwAxis) / 0.055);
            if (mwBand > 0.15) {
              const dust = noise2(nx * 7.5 + 3.2, ny * 7.5 - 1.4) * noise2(nx * 18.0, ny * 18.0);
              const mwGlow = mwBand * smoothstep(0.24, 0.72, dust) * 0.14 * auroraDim;
              accR += mwGlow * 0.68;
              accG += mwGlow * 0.78;
              accB += mwGlow * 1.05;
            }
          }

          // Crisp northern starfield shining cleanly through dark sky gaps & translucent upper crowns
          if (auroraDim > 0.16) {
            for (let s = 0; s < STARS.length; s++) {
              const st = STARS[s];
              const dxS = nx - st.x;
              if (Math.abs(dxS) > 0.016) continue;
              const dyS = ny - st.y;
              if (Math.abs(dyS) > 0.016) continue;
              const d2S = dxS * dxS + dyS * dyS;
              if (d2S < 0.00022) {
                const twinkle = 0.72 + 0.28 * Math.sin(loopAng * 3.0 + st.phase);
                const sl = Math.exp(-d2S / 0.000048) * st.mag * twinkle * auroraDim * 0.98;
                if (sl > 0.04) {
                  accR += sl * (0.82 + 0.18 * st.tint);
                  accG += sl * (0.88 + 0.06 * st.tint);
                  accB += sl * (1.0 - 0.16 * st.tint);
                  if (sl > 0.14 && auroraSum < 0.32) hint = 1;
                }
              }
            }
          }

          // Realistic shooting comets: crisp incandescent ice-white heads + tapered cyan-silver atmospheric tails
          for (let ci = 0; ci < activeComets.length; ci++) {
            const ac = activeComets[ci];
            if (
              nx >= ac.minX &&
              nx <= ac.maxX &&
              ny >= ac.minY &&
              ny <= ac.maxY
            ) {
              const dxM = nx - ac.hx;
              const dyM = ny - ac.hy;
              const d2Head = dxM * dxM + dyM * dyM;
              const alongM = -(dxM * ac.ux + dyM * ac.uy);
              const perpM = Math.abs(-dxM * ac.uy + dyM * ac.ux);

              // Incandescent coma / nucleus head
              if (d2Head < 0.0014) {
                const headL = Math.exp(-d2Head / 0.00022) * ac.life * 1.55;
                if (headL > 0.04) {
                  accR += headL * 1.16;
                  accG += headL * 1.18;
                  accB += headL * 1.24;
                  if (headL > 0.24) hint = 1;
                }
              }

              // Sleek tapered ion & dust trail behind the head
              if (alongM > 0.004 && alongM <= ac.effTail && perpM < 0.026) {
                const tFrac = alongM / ac.effTail;
                const halfW = 0.0044 + tFrac * 0.0062;
                const tailL =
                  Math.pow(1 - tFrac, 2.05) *
                  Math.exp(-(perpM * perpM) / (halfW * halfW)) *
                  ac.life *
                  0.96;
                if (tailL > 0.035) {
                  // Realistic meteor wake color: warm ice-white near coma -> pale cyan-green oxygen ion glow -> misty silver dust
                  const ionGlow = Math.exp(-Math.pow((tFrac - 0.30) / 0.22, 2));
                  accR += tailL * (1.02 - tFrac * 0.42);
                  accG += tailL * (1.06 + ionGlow * 0.22 - tFrac * 0.24);
                  accB += tailL * (1.16 + ionGlow * 0.14 - tFrac * 0.10);
                  if (hint === 0 && tailL > 0.10) {
                    hint = ac.slantHint;
                  }
                }
              }
            }
          }
        }
      }

      // ----------------------------------------------------------------------
      // 4. WHISPER-THIN ARCTIC ICE MIST DRIFTING QUIETLY OVER THE SHORELINE
      // ----------------------------------------------------------------------
      if (inMistBand) {
        const dyM = ny - (WATER_LINE - 0.012);
        const mistVert = Math.exp(-(dyM * dyM) / 0.0014);
        // Seamless looping drift using circular noise offset (100% periodic at u=0 === u=1!)
        const mistA = noise2(nx * 3.2 + cosL * 0.45 + 11.4, ny * 14.0 + sinL * 0.45 + 5.2);
        const mistB = noise2(nx * 6.8 - sinL * 0.35 + 23.1, ny * 24.0 + cosL * 0.35 + 9.7);
        const mistPatch = smoothstep(0.46, 0.84, mistA * 0.65 + mistB * 0.35);
        // Keep the warm cabin area crisp so the tiny light never gets muddied
        const cabinClear = smoothstep(0.04, 0.16, Math.abs(nx - cabinX));
        const mistLum = mistVert * mistPatch * cabinClear * (0.105 + surge * 0.085);
        if (mistLum > 0.016) {
          accR += mistLum * 0.24;
          accG += mistLum * 0.88;
          accB += mistLum * 0.86;
        }
      }

      const rawLum = accR * 0.25 + accG * 0.57 + accB * 0.18;
      if (rawLum < 0.045) continue;

      const peakC = Math.max(accR, accG, accB);
      const scaleTM = peakC > 0.0001 ? 1 / (1 + peakC * 0.42) : 1;
      const tmR = Math.min(1, accR * scaleTM);
      const tmG = Math.min(1, accG * scaleTM);
      const tmB = Math.min(1, accB * scaleTM);
      const mappedLum = Math.min(1, tmR * 0.25 + tmG * 0.57 + tmB * 0.18);
      if (mappedLum < 0.048) continue;

      let code: number;
      if (hint === 1 && mappedLum < 0.94) {
        code = mappedLum > 0.56 ? 42 : mappedLum > 0.30 ? 43 : 46; // '*' / '+' / '.' crisp stars, comet coma & warm cabin
      } else if (hint === 2 && mappedLum > 0.26 && mappedLum < 0.62) {
        code = mappedLum > 0.44 ? 124 : 33; // '|' / '!' razor-sharp bright vertical magnetic plasma ray peaks
      } else if (hint === 3 && mappedLum < 0.58) {
        code = mappedLum > 0.38 ? 61 : mappedLum > 0.20 ? 126 : 45; // '=' / '~' / '-' glassy fjord water ripples
      } else if ((hint === 4 || hint === 5) && mappedLum < 0.88) {
        code = mappedLum > 0.34 ? (hint === 4 ? 47 : 92) : mappedLum > 0.16 ? 58 : 46; // '/' or '\' -> ':' -> '.' sleek comet tail
      } else {
        const rIdx = Math.min(RAMP_LEN - 1, Math.max(1, Math.floor(mappedLum * (RAMP_LEN - 1) + 0.35)));
        code = SHADE_RAMP.charCodeAt(rIdx);
      }

      const cellIdx = rowOff + col;
      chars[cellIdx] = code;
      const p3 = cellIdx * 3;
      rgb[p3] = Math.min(255, Math.round(tmR * 255));
      rgb[p3 + 1] = Math.min(255, Math.round(tmG * 255));
      rgb[p3 + 2] = Math.min(255, Math.round(tmB * 255));
    }
  }

  return {
    chars,
    rgb,
    cols,
    rows,
    phase: 'The Ember',
    weight: 1,
  };
}

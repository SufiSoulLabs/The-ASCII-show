import { CELL_ASPECT, type AsciiFrame } from './frameTypes';

export const AB_COLS = 280;
export const AB_ROWS = 126;
export const AB_BASE_FPS = 30;
export const AB_TOTAL_FRAMES = 480; // 16.0s seamless abyssal loop (4 slow hypnotic propulsion cycles)

// Engraving-grade pure 7-bit ASCII luminance ramp
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
const RAMP_LEN = SHADE_RAMP.length;
const TAU = Math.PI * 2;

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

// Precomputed multi-depth drifting abyssal bioluminescent plankton & marine snow (100% seamless vertical loop)
interface PlanktonSpec {
  x0: number;
  y0: number;
  speed: number;
  driftAmp: number;
  phase: number;
  size: number;
  hueMix: number; // 0 = seafoam-aqua, 0.5 = electric cyan, 1 = orchid-violet
  depth: number;  // 0.35 (distant dust) -> 1.0 (near crisp star)
}

const PLANKTON: readonly PlanktonSpec[] = (() => {
  const arr: PlanktonSpec[] = [];
  for (let i = 0; i < 135; i++) {
    const depth = 0.35 + hash2(i * 8.41 + 3.1, 71.3) * 0.65;
    arr.push({
      x0: (hash2(i * 1.37 + 2.1, 7.3) * 2 - 1) * 1.44,
      y0: hash2(i * 2.19 + 5.7, 13.1) * 2.1 - 1.05,
      speed: 1 + Math.floor(hash2(i * 3.11, 19.7) * 2), // Integer 2.1-wraps per loop = zero seam!
      driftAmp: (0.025 + hash2(i * 4.23, 29.3) * 0.055) * depth,
      phase: hash2(i * 5.71, 41.9) * TAU,
      size: (0.0085 + hash2(i * 6.13, 53.1) * 0.0115) * (0.7 + 0.45 * depth),
      hueMix: hash2(i * 7.89, 61.7),
      depth,
    });
  }
  return arr;
})();

// 16 gossamer trailing marginal tentacles anchored around the scalloped 3D bell rim
interface TentacleSpec {
  angle: number;
  len: number;
  amp: number;
  freq: number;
  phase: number;
  sparkSpeed: number;
  thickness: number;
  orchidBead: boolean;
}

const TENTACLES: readonly TentacleSpec[] = (() => {
  const arr: TentacleSpec[] = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU + 0.11;
    const h = hash2(i * 3.7 + 1.2, 9.4);
    arr.push({
      angle,
      len: 0.76 + h * 0.36,
      amp: 0.042 + hash2(i * 5.1, 14.2) * 0.048,
      freq: 4.6 + hash2(i * 7.3, 21.8) * 2.6,
      phase: angle * 1.65 + h * 3.1,
      sparkSpeed: 1 + (i % 2),
      thickness: 0.0074 + (i % 4 === 0 ? 0.0028 : 0),
      orchidBead: i % 3 === 1,
    });
  }
  return arr;
})();

// 4 lush, lacy double-ruffled oral arms trailing like luminous silk curtains beneath the bell heart
interface OralArmSpec {
  angle: number;
  len: number;
  phase: number;
  width: number;
}

const ORAL_ARMS: readonly OralArmSpec[] = [
  { angle: 0.30, len: 0.72, phase: 0.2, width: 0.036 },
  { angle: 1.88, len: 0.80, phase: 1.8, width: 0.041 },
  { angle: 3.45, len: 0.68, phase: 3.3, width: 0.034 },
  { angle: 5.00, len: 0.76, phase: 4.9, width: 0.038 },
];

// Two distant, softer background companion medusae for abyssal ocean scale & depth parallax
interface CompanionSpec {
  baseX: number;
  baseY: number;
  scale: number;
  tilt: number;
  bobPhase: number;
  cycleOffset: number;
  dim: number;
  hueBias: number; // 0 = cool sapphire-cyan, 1 = soft orchid-aqua
}

const COMPANIONS: readonly CompanionSpec[] = [
  { baseX: -0.96, baseY: 0.42, scale: 0.27, tilt: 0.22, bobPhase: 1.1, cycleOffset: 0.35, dim: 0.44, hueBias: 0.15 },
  { baseX: 0.98, baseY: -0.18, scale: 0.21, tilt: -0.26, bobPhase: 3.7, cycleOffset: 0.72, dim: 0.36, hueBias: 0.75 },
];

// 28 dinoflagellate vortex-wake sparks shed in spiraling toroidal rings on every bell contraction
const WAKE_COUNT = 28;
const WAKE_ANGLES = new Float32Array(WAKE_COUNT);
const WAKE_JITTER = new Float32Array(WAKE_COUNT);
const WAKE_HUE = new Float32Array(WAKE_COUNT);
for (let i = 0; i < WAKE_COUNT; i++) {
  WAKE_ANGLES[i] = (i / WAKE_COUNT) * TAU + (hash2(i * 4.7, 9.1) - 0.5) * 0.22;
  WAKE_JITTER[i] = (hash2(i * 6.3, 17.4) - 0.5) * 0.16;
  WAKE_HUE[i] = hash2(i * 9.1, 23.8);
}

// Frame indices of the 4 hypnotic bell propulsion pulses + the signature midnight bioluminescent flash
export const ABYSS_PULSE_FRAMES: readonly number[] = [18, 138, 258, 378];
export const ABYSS_FLASH_FRAME = 276;

/**
 * Renders a single 280x126 pure 7-bit ASCII frame of Channel 7 (Bioluminescent Abyss):
 *   - Translucent double-walled 3D crown jellyfish glowing with sapphire-cyan glass, seafoam canals,
 *     orchid-magenta 4-petal clover heart, AND iridescent ctenophore prism comb-rows rippling down 8 ribs
 *   - Spiraling bioluminescent vortex wake rings of glowing blue-violet sparks shed on every contraction
 *   - Two soft distant companion jellyfish drifting in deep abyssal parallax
 *   - 4 lacy pleated oral arms, 16 gossamer tentacles with pearl sparks, and 135 flash-startled plankton
 */
export function renderAbyssFrame(frameIndex: number): AsciiFrame {
  const idx = ((frameIndex % AB_TOTAL_FRAMES) + AB_TOTAL_FRAMES) % AB_TOTAL_FRAMES;
  const u = idx / AB_TOTAL_FRAMES; // [0, 1) exact seamless loop coordinate
  const loopAng = u * TAU;

  // 4 exact smooth propulsion cycles across the 16.0s loop
  const swimCycle = u * 4.0;
  const swimPhase = swimCycle * TAU;
  const squeeze = Math.pow(0.5 + 0.5 * Math.sin(swimPhase - 0.65), 1.72);
  const pulseWavePos = (swimCycle + 0.14) % 1.0;
  const combShimmer = swimPhase * 2.0;

  // Dramatic mid-loop hush (u ~ 0.48..0.55) followed by full-bell bioluminescent alarm flash (u ~ 0.578)
  const darkDip = smoothstep(0.45, 0.525, u) * (1 - smoothstep(0.555, 0.585, u));
  const alarmFlash =
    Math.exp(-Math.pow((u - 0.578) / 0.034, 2)) * 1.12 +
    Math.exp(-Math.pow((u - 0.625) / 0.056, 2)) * 0.44;
  const flashRingProg = clamp((u - 0.560) / 0.16, 0, 1);
  const flashRingActive = u > 0.560 && u < 0.74;
  const flashRingR = 0.18 + flashRingProg * 1.28;
  const flashRingStr = Math.sin(flashRingProg * Math.PI) * 1.08;

  const bioPower = (1 - darkDip * 0.84) + alarmFlash * 0.64;

  // Hero jellyfish graceful weightless drift & tilt (100% seamless loop)
  const bodyX = Math.sin(loopAng) * 0.068;
  const bodyY = 0.25 + Math.sin(swimPhase - 1.35) * 0.058 + Math.cos(loopAng) * 0.024;
  const tilt = -0.15 + Math.sin(loopAng) * 0.058 + Math.cos(swimPhase) * 0.024;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  const bellRx = 0.455 - squeeze * 0.086;
  const bellRy = 0.315 + squeeze * 0.054;
  const bellBaseY = -0.145 - squeeze * 0.026;

  const cols = AB_COLS;
  const rows = AB_ROWS;
  const totalCells = cols * rows;
  const chars = new Uint8Array(totalCells);
  const rgb = new Uint8Array(totalCells * 3);
  chars.fill(32);

  const aspect = cols / (rows * CELL_ASPECT);

  // Precompute 2 overlapping spiraling bioluminescent vortex wake rings (shed every propulsion stroke!)
  // Ring 0 & Ring 1 stagger by half a cycle so one fresh ring blooms off the rim while the older ring expands & fades
  const totalWakeSparks = WAKE_COUNT * 2;
  const wX = new Float32Array(totalWakeSparks);
  const wY = new Float32Array(totalWakeSparks);
  const wGlow = new Float32Array(totalWakeSparks);
  const wHue = new Float32Array(totalWakeSparks);
  const wakeRingBaseX = bodyX + (-bellBaseY) * sinT;
  const wakeRingBaseY = bodyY + bellBaseY * cosT;

  for (let ring = 0; ring < 2; ring++) {
    const age = (swimCycle + 0.82 + ring * 0.5) % 1.0; // [0, 1) exact seamless wrap per pulse!
    const ringFade = smoothstep(0.0, 0.14, age) * (1 - smoothstep(0.45, 0.98, age));
    const ringRx = 0.36 + age * 0.48;
    const ringRy = ringRx * 0.24;
    const dropY = -0.05 - age * 0.78;
    const swirlDir = ring === 0 ? 1 : -1;

    for (let i = 0; i < WAKE_COUNT; i++) {
      const idxW = ring * WAKE_COUNT + i;
      const ang = WAKE_ANGLES[i] + swirlDir * age * 1.45;
      const lxW = Math.cos(ang) * ringRx * (1 + WAKE_JITTER[i]);
      const lyW = dropY + Math.sin(ang) * ringRy + WAKE_JITTER[i] * 0.12;
      // Rotate wake into the tilted jellyfish propulsion axis
      wX[idxW] = wakeRingBaseX + lxW * cosT + lyW * sinT;
      wY[idxW] = wakeRingBaseY - lxW * sinT + lyW * cosT;
      const depthZ = 0.55 + 0.45 * Math.sin(ang); // Brighter on front arc of the vortex torus
      wGlow[idxW] = ringFade * depthZ * (0.42 + alarmFlash * 0.45) * (1 - darkDip * 0.85);
      wHue[idxW] = WAKE_HUE[i];
    }
  }

  // Precompute companion jellyfish frame transforms & flash-response shimmer
  const compState = COMPANIONS.map((cp) => {
    const cCycle = (swimCycle + cp.cycleOffset) % 4.0;
    const cPhase = cCycle * TAU;
    const cSq = Math.pow(0.5 + 0.5 * Math.sin(cPhase - 0.65), 1.7);
    const cx = cp.baseX + Math.sin(loopAng + cp.bobPhase) * 0.045;
    const cy = cp.baseY + Math.sin(cPhase - 1.2) * 0.038 + Math.cos(loopAng + cp.bobPhase) * 0.025;
    const cTilt = cp.tilt + Math.sin(loopAng + cp.bobPhase) * 0.04;
    let cPower = cp.dim * (1 - darkDip * 0.80);
    if (flashRingActive) {
      const dist = Math.hypot(cx - bodyX, cy - bodyY);
      cPower += Math.exp(-Math.pow((dist - flashRingR) / 0.24, 2)) * flashRingStr * 0.42;
    }
    return {
      cx,
      cy,
      scale: cp.scale,
      invScale: 1 / cp.scale,
      cosT: Math.cos(cTilt),
      sinT: Math.sin(cTilt),
      cSq,
      cPhase,
      cPower,
      hueBias: cp.hueBias,
      boundR: cp.scale * 1.65,
    };
  });

  // Precompute multi-depth plankton positions
  const pX = new Float32Array(PLANKTON.length);
  const pY = new Float32Array(PLANKTON.length);
  const pGlow = new Float32Array(PLANKTON.length);
  for (let i = 0; i < PLANKTON.length; i++) {
    const p = PLANKTON[i];
    const pyRaw = p.y0 - u * 2.1 * p.speed;
    const wy = ((((pyRaw + 1.05) % 2.1) + 2.1) % 2.1) - 1.05;
    const wx = p.x0 + Math.sin(loopAng * p.speed + p.phase) * p.driftAmp;
    pX[i] = wx;
    pY[i] = wy;

    let g =
      (0.24 + 0.76 * Math.pow(0.5 + 0.5 * Math.sin(loopAng * 3.0 + p.phase), 2.5)) *
      p.depth *
      (1 - darkDip * 0.78);
    if (flashRingActive) {
      const dx = wx - bodyX;
      const dy = wy - bodyY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const startled = Math.exp(-Math.pow((dist - flashRingR) / 0.17, 2)) * flashRingStr;
      g += startled * (1.25 + 0.55 * p.depth);
    }
    pGlow[i] = g;
  }

  for (let row = 0; row < rows; row++) {
    const ny = 1 - ((row + 0.5) / rows) * 2;
    const rowOff = row * cols;

    for (let col = 0; col < cols; col++) {
      const nx = (((col + 0.5) / cols) * 2 - 1) * aspect;

      let accR = 0;
      let accG = 0;
      let accB = 0;
      let hint = 0; // 0 = ramp, 1 = spark/star, 2 = gossamer silk strand, 3 = lacy frill

      // ----------------------------------------------------------------------
      // 0. DISTANT BACKGROUND COMPANION JELLYFISH (abyssal depth parallax)
      // ----------------------------------------------------------------------
      for (let c = 0; c < compState.length; c++) {
        const cs = compState[c];
        const cdx = nx - cs.cx;
        const cdy = ny - cs.cy;
        if (Math.abs(cdx) > cs.boundR * 0.75 || cdy > cs.boundR * 0.45 || cdy < -cs.boundR * 1.15) continue;

        const clx = (cdx * cs.cosT - cdy * cs.sinT) * cs.invScale;
        const cly = (cdx * cs.sinT + cdy * cs.cosT) * cs.invScale;
        const cRx = 0.44 - cs.cSq * 0.08;
        const cRy = 0.30 + cs.cSq * 0.05;
        const cBase = -0.14 - cs.cSq * 0.02;

        if (cly > cBase - 0.05 && cly < cRy + 0.05 && Math.abs(clx) < cRx + 0.06) {
          const ch = clamp((cly - cBase) / (cRy - cBase), 0, 1);
          const cpW = cRx * Math.pow(Math.max(0, 1 - ch * ch), 0.54);
          const cxN = clamp(Math.abs(clx) / Math.max(0.02, cpW), 0, 1.2);
          if (cxN < 1.05) {
            const cIn = smoothstep(1.05, 0.85, cxN) * smoothstep(cBase - 0.03, cBase + 0.03, cly);
            const cZ = Math.sqrt(Math.max(0, 1 - Math.min(1, cxN * cxN)));
            const cRim = Math.pow(1 - cZ, 1.8) * 0.85 + Math.exp(-Math.pow((cly - (cBase + 0.02)) / 0.04, 2)) * 0.55;
            const cCore = Math.exp(-((clx * 3.2) ** 2 + ((cly - 0.06) * 4.5) ** 2)) * 0.65;
            const cLum = (0.14 + cRim + cCore) * cIn * cs.cPower;
            accR += cLum * (0.22 + 0.76 * cs.hueBias * (0.4 + cCore));
            accG += cLum * (0.86 - 0.28 * cs.hueBias);
            accB += cLum * 1.24;
          }
        } else if (cly <= cBase + 0.02 && cly > cBase - 1.15 && Math.abs(clx) < 0.52) {
          const ct = clamp((cBase - cly) / 1.12, 0, 1);
          for (let k = -1.5; k <= 1.5; k += 1.0) {
            const tx = k * 0.16 * (1 - ct * 0.25) + Math.sin(ct * 4.8 - cs.cPhase + k * 1.4) * (0.04 + ct * 0.09);
            const dtx = Math.abs(clx - tx);
            if (dtx < 0.045) {
              const tL = Math.exp(-((dtx / 0.022) ** 2)) * smoothstep(1.0, 0.2, ct) * 0.42 * cs.cPower;
              accR += tL * (0.24 + 0.52 * cs.hueBias);
              accG += tL * 0.78;
              accB += tL * 1.15;
              if (tL > 0.05 && accG < 0.35) hint = 2;
            }
          }
        }
      }

      // Transform pixel into hero jellyfish's local swimming coordinate frame
      const dxB = nx - bodyX;
      const dyB = ny - bodyY;
      const lx = dxB * cosT - dyB * sinT;
      const ly = dxB * sinT + dyB * cosT;

      // Subtle abyssal underwater scattering halo around the pulsing hero bell
      const haloD2 = lx * lx * 1.15 + (ly - 0.02) * (ly - 0.02) * 1.6;
      if (haloD2 < 0.78 && bioPower > 0.35) {
        const halo = Math.exp(-haloD2 * 3.6) * (0.042 + alarmFlash * 0.095) * bioPower;
        if (halo > 0.012) {
          accR += halo * 0.24;
          accG += halo * 0.78;
          accB += halo * 1.25;
        }
      }

      // ----------------------------------------------------------------------
      // 1. DOUBLE-WALLED TRANSLUCENT 3D MEDUSA BELL + IRIDESCENT PRISM COMB-ROWS
      // ----------------------------------------------------------------------
      if (ly > bellBaseY - 0.065 && ly < bellRy + 0.055 && Math.abs(lx) < bellRx + 0.09) {
        const h = clamp((ly - bellBaseY) / (bellRy - bellBaseY), 0, 1);
        const flare = (1 - h) * (1 - h) * (0.052 - squeeze * 0.070);
        const profileW = bellRx * (Math.pow(Math.max(0, 1 - h * h), 0.53) + flare);

        const absX = Math.abs(lx);
        if (absX < profileW + 0.036) {
          const xNorm = clamp(absX / Math.max(0.01, profileW), 0, 1.16);
          const scallopArg = (lx / Math.max(0.08, bellRx)) * Math.PI * 8.0;
          const scallop = Math.cos(scallopArg) * 0.024 * (1 - h);
          const rimCut = bellBaseY + scallop;

          if (ly >= rimCut - 0.020 && xNorm <= 1.04) {
            const insideBell = smoothstep(1.035, 0.94, xNorm) * smoothstep(rimCut - 0.016, rimCut + 0.020, ly);
            const zSurf = Math.sqrt(Math.max(0, 1 - Math.min(1, xNorm * xNorm)));
            const fresnel = Math.pow(1 - zSurf, 2.15);
            const phi = Math.atan2(lx / Math.max(0.02, profileW), Math.max(0.04, zSurf));

            // 16 internal radial bioluminescent canals
            const canalWave = Math.pow(0.5 + 0.5 * Math.cos(phi * 16.0), 6.2);
            const combBeads = 0.72 + 0.28 * Math.sin(h * 28.0 + combShimmer + phi * 4.0);
            const canalDepth = 0.42 + 0.58 * zSurf;
            const canals = canalWave * combBeads * canalDepth * (0.30 + 0.70 * (1 - h * 0.30));

            // 8 Ctenophore Iridescent Rainbow Prism Comb-Rows shimmering down the front ribs!
            const prismRib = Math.pow(0.5 + 0.5 * Math.cos(phi * 8.0), 7.5);
            const ciliaPulse = 0.24 + 0.76 * Math.pow(0.5 + 0.5 * Math.sin(h * 34.0 + combShimmer * 1.5 + phi * 2.0), 2.0);
            const prismStr = prismRib * ciliaPulse * (0.45 + 0.55 * zSurf) * (0.30 + 0.70 * smoothstep(0.05, 0.28, h)) * insideBell * bioPower;
            if (prismStr > 0.03) {
              const pAng = h * 7.8 - swimPhase * 2.0 + phi * 1.8;
              // Saturated spectral prism fire: sunlit gold -> rose-coral -> violet -> cyan -> emerald
              const pr = Math.max(0, 0.24 + 0.96 * Math.sin(pAng));
              const pg = Math.max(0, 0.24 + 0.96 * Math.sin(pAng + 2.094));
              const pb = Math.max(0, 0.24 + 0.96 * Math.sin(pAng + 4.189));
              accR += prismStr * pr * 1.38;
              accG += prismStr * pg * 1.24;
              accB += prismStr * pb * 1.15;
            }

            // Translucent inner subumbrella dome arch
            const innerArchY = bellBaseY + 0.055 + Math.sqrt(Math.max(0, 1 - Math.min(1, (xNorm / 0.86) ** 2))) * 0.075;
            const subRim =
              xNorm < 0.88
                ? Math.exp(-Math.pow((ly - innerArchY) / 0.014, 2)) * (0.45 + 0.55 * zSurf) * 0.52
                : 0;

            // Traveling Atolla bioluminescent ripple racing apex -> rim on every pulse
            const waveDist = Math.abs((1 - h) - pulseWavePos);
            const wrapDist = Math.min(waveDist, 1 - waveDist);
            const travelPulse = Math.exp(-(wrapDist * wrapDist) / 0.015) * (0.72 + 0.58 * canalWave);

            // Scalloped marginal nerve ring + lantern tips
            const rimBand = Math.exp(-Math.pow((ly - (rimCut + 0.018)) / 0.022, 2)) * (0.68 + 0.45 * zSurf);
            const lappetTip = Math.pow(0.5 + 0.5 * Math.cos(scallopArg), 4.0) * rimBand * 0.65;

            // Glowing 4-leaf clover horseshoe gonad crown inside upper dome
            const heartY = bellBaseY + (bellRy - bellBaseY) * 0.47;
            const hx = lx / (bellRx * 0.42);
            const hy = (ly - heartY) / (bellRy * 0.34);
            const hr = Math.sqrt(hx * hx + hy * hy);
            const hAng = Math.atan2(hy, hx);
            const cloverR = 0.58 + 0.24 * Math.cos(hAng * 4.0 + loopAng);
            const cloverRing =
              hr < 1.25
                ? (Math.exp(-Math.pow((hr - cloverR) / 0.16, 2)) * 0.88 + Math.exp(-hr * hr * 4.2) * 0.42) *
                  (0.84 + 0.16 * Math.sin(swimPhase - 0.3))
                : 0;

            const glassLum = (0.06 + 0.96 * fresnel + subRim + 0.66 * rimBand) * insideBell * bioPower;
            const aquaLum = (0.68 * canals + lappetTip) * insideBell * bioPower;
            const waveLum =
              (travelPulse * 1.18 + alarmFlash * (0.34 + 0.50 * rimBand + 0.44 * canalWave)) *
              insideBell *
              bioPower;
            const heartLum = cloverRing * insideBell * bioPower;

            accR += glassLum * 0.10 + aquaLum * 0.12 + heartLum * 1.18;
            accG += glassLum * 0.86 + aquaLum * 1.16 + heartLum * 0.32;
            accB += glassLum * 1.28 + aquaLum * 0.96 + heartLum * 1.06;

            const flashWhite = clamp(alarmFlash * 0.55, 0, 0.72);
            accR += waveLum * (0.96 - 0.34 * flashWhite);
            accG += waveLum * (0.28 + 0.74 * flashWhite);
            accB += waveLum * 1.32;

            if (h > 0.84 && zSurf > 0.62) {
              const apex = smoothstep(0.84, 0.99, h) * 0.34 * bioPower;
              accR += apex * 0.54;
              accG += apex * 1.02;
              accB += apex * 1.22;
            }
          }
        }
      }

      // ----------------------------------------------------------------------
      // 2. FOUR LACY DOUBLE-RUFFLED SILK ORAL ARMS (rose-orchid & violet curtains)
      // ----------------------------------------------------------------------
      if (ly < bellBaseY + 0.08 && ly > bellBaseY - 0.94 && Math.abs(lx) < 0.46) {
        const tArm = clamp((bellBaseY + 0.04 - ly) / 0.88, 0, 1);
        for (let a = 0; a < ORAL_ARMS.length; a++) {
          const arm = ORAL_ARMS[a];
          if (tArm > arm.len / 0.88) continue;
          const anchorX = Math.sin(arm.angle + Math.sin(loopAng) * 0.32) * bellRx * 0.25;
          const sway =
            Math.sin(tArm * 5.0 - swimPhase + arm.phase) * (0.032 + tArm * 0.105) +
            Math.cos(tArm * 10.2 - swimPhase * 2.0 + arm.phase) * 0.017;
          const armX = anchorX * (1 - tArm * 0.34) + sway;
          const dxA = Math.abs(lx - armX);
          const rufflePleat = 0.72 + 0.28 * Math.sin(tArm * 30.0 - swimPhase * 2.0 + arm.phase);
          const halfW = arm.width * (1 - tArm * 0.60) * rufflePleat;
          if (dxA < halfW * 1.65) {
            const normD = dxA / Math.max(0.004, halfW);
            const frillEdge =
              Math.exp(-Math.pow((normD - 0.78) / 0.28, 2)) * 0.82 +
              Math.exp(-normD * normD * 2.2) * 0.28;
            const laceSpark = 0.82 + 0.18 * Math.sin(tArm * 54.0 + normD * 8.0 - swimPhase * 2.0);
            const fadeTip = smoothstep(arm.len / 0.88, arm.len / 0.88 - 0.18, tArm);
            const fadeTop = smoothstep(0.0, 0.07, tArm);
            const armLum = frillEdge * laceSpark * fadeTip * fadeTop * 0.96 * bioPower;
            const tipShift = smoothstep(0.45, 0.95, tArm);
            accR += armLum * (1.06 - 0.36 * tipShift);
            accG += armLum * (0.34 + 0.44 * tipShift);
            accB += armLum * 1.24;
            if (armLum > 0.14 && armLum < 0.48) hint = 3;
          }
        }
      }

      // ----------------------------------------------------------------------
      // 3. SIXTEEN GOSSAMER TRAILING TENTACLES WITH DESCENDING PEARL SPARK BEADS
      // ----------------------------------------------------------------------
      if (ly < bellBaseY + 0.02 && ly > bellBaseY - 1.20 && Math.abs(lx) < 0.78) {
        const tTent = clamp((bellBaseY - ly) / 1.14, 0, 1);
        for (let t = 0; t < TENTACLES.length; t++) {
          const tn = TENTACLES[t];
          if (tTent > tn.len) continue;
          const zDepth = Math.cos(tn.angle);
          const depthDim = 0.46 + 0.54 * (0.5 + 0.5 * zDepth);
          const rootX = Math.sin(tn.angle) * bellRx * 0.91;
          const lagWave =
            Math.sin(tTent * tn.freq - swimPhase + tn.phase) * (tn.amp * (0.32 + tTent * 1.62)) +
            Math.sin(tTent * 2.4 - loopAng * 2.0 + tn.phase) * 0.036 * tTent;
          const tx = rootX * (1 - tTent * 0.26) + lagWave;
          const dxT = Math.abs(lx - tx);
          if (dxT < tn.thickness * 2.5) {
            const core = Math.exp(-((dxT / tn.thickness) ** 2));
            const tipFade = smoothstep(tn.len, tn.len - 0.22, tTent);
            const beadPhase = (tTent * 9.5 - u * 4.0 * tn.sparkSpeed + tn.phase) * TAU;
            const bead = Math.pow(0.5 + 0.5 * Math.sin(beadPhase), 11.0);
            const flashBoost = alarmFlash * Math.exp(-Math.pow((tTent - flashRingProg * 1.15) / 0.18, 2)) * 0.88;
            const tLum = core * tipFade * depthDim * (0.28 + 0.84 * bead + flashBoost) * bioPower;

            if (tLum > 0.024) {
              if (tn.orchidBead && bead > 0.35) {
                accR += tLum * (0.78 * bead + 0.14);
                accG += tLum * (0.64 - 0.18 * bead);
                accB += tLum * 1.24;
              } else {
                accR += tLum * (0.14 + 0.36 * bead);
                accG += tLum * (0.94 + 0.22 * bead);
                accB += tLum * 1.18;
              }
              if (bead > 0.52) {
                hint = 1;
              } else if (tLum < 0.46) {
                hint = 2;
              }
            }
          }
        }
      }

      // ----------------------------------------------------------------------
      // 4. SPIRALING BIOLUMINESCENT VORTEX WAKE RINGS SHED BEHIND THE RIM
      // ----------------------------------------------------------------------
      if (ny < bodyY + 0.10 && Math.abs(nx - bodyX) < 1.05) {
        for (let i = 0; i < totalWakeSparks; i++) {
          const gW = wGlow[i];
          if (gW < 0.03) continue;
          const dxW = nx - wX[i];
          if (Math.abs(dxW) > 0.045) continue;
          const dyW = ny - wY[i];
          if (Math.abs(dyW) > 0.045) continue;
          const d2W = dxW * dxW + dyW * dyW;
          if (d2W < 0.00062) {
            const spW = Math.exp(-d2W / 0.00014) * gW * 1.15;
            const hw = wHue[i];
            // Electric blue-violet & sapphire-cyan dinoflagellate vortex sparks
            accR += spW * (0.34 + 0.62 * hw);
            accG += spW * (0.72 - 0.34 * hw);
            accB += spW * 1.32;
            if (spW > 0.14 && accG < 0.72) hint = 1;
          }
        }
      }

      // ----------------------------------------------------------------------
      // 5. MULTI-DEPTH DRIFTING ABYSSAL PLANKTON & FLASH-STARTLED SHOCKWAVE
      // ----------------------------------------------------------------------
      for (let i = 0; i < PLANKTON.length; i++) {
        const dxP = nx - pX[i];
        if (Math.abs(dxP) > 0.035) continue;
        const dyP = ny - pY[i];
        if (Math.abs(dyP) > 0.035) continue;
        const d2 = dxP * dxP + dyP * dyP;
        const sz = PLANKTON[i].size;
        if (d2 < sz * sz * 2.6) {
          const sp = Math.exp(-d2 / (sz * sz * 0.44)) * pGlow[i] * 0.86;
          if (sp > 0.02) {
            const hm = PLANKTON[i].hueMix;
            if (hm < 0.35) {
              accR += sp * 0.16;
              accG += sp * 1.08;
              accB += sp * 0.96;
            } else if (hm < 0.72) {
              accR += sp * 0.18;
              accG += sp * 0.84;
              accB += sp * 1.24;
            } else {
              accR += sp * 0.88;
              accG += sp * 0.38;
              accB += sp * 1.20;
            }
            if (sp > 0.15 && accG < 0.82) hint = 1;
          }
        }
      }

      const rawLum = accR * 0.24 + accG * 0.56 + accB * 0.20;
      if (rawLum < 0.034) continue;

      const tmR = accR / (1 + accR * 0.50);
      const tmG = accG / (1 + accG * 0.50);
      const tmB = accB / (1 + accB * 0.50);
      const mappedLum = Math.min(1, tmR * 0.24 + tmG * 0.56 + tmB * 0.20);
      if (mappedLum < 0.038) continue;

      let code: number;
      if (hint === 1 && mappedLum < 0.74) {
        code = mappedLum > 0.45 ? 42 : mappedLum > 0.24 ? 43 : 46; // '*' / '+' / '.' bioluminescent pearls & wake sparks
      } else if (hint === 2 && mappedLum < 0.44) {
        code = mappedLum > 0.25 ? 126 : 124; // '~' / '|' gossamer silk tentacles
      } else if (hint === 3 && mappedLum < 0.50) {
        code = mappedLum > 0.32 ? 126 : mappedLum > 0.18 ? 59 : 58; // '~' / ';' / ':' lacy frilled curtains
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

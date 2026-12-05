import { CELL_ASPECT, type AsciiFrame } from './frameTypes';

export const SZ_COLS = 280;
export const SZ_ROWS = 126;
export const SZ_BASE_FPS = 30;
export const SZ_TOTAL_FRAMES = 960; // 32.0s breathing cosmic-to-atomic closed loop: Milky Way -> Rainforest -> Leaf -> Stomata -> Plant Cell -> B-DNA -> Carbon-12 Nucleus -> Milky Way

// Engraving-grade pure 7-bit ASCII shading ramp
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
const RAMP_LEN = SHADE_RAMP.length;

const TAU = Math.PI * 2;
const STAGE_SCALE_BASE = 9.0; // Apparent logarithmic expansion per stage step

// Variable-tempo "breathing" keyframes [frame, depthZ]:
// Linger gently on sacred landmarks (Milky Way, Earth, Leaf, Empty Atomic Void, Carbon-12 Nucleus)
// and accelerate cleanly across the empty gulfs between scales.
const ZOOM_KEYS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.0],
  [72, 0.22], // Linger on Milky Way before drifting to Orion-Cygnus Spur
  [145, 1.0], // Arrive at Solar System
  [188, 1.24], // Linger on Keplerian planetary orbits
  [248, 2.0], // Sweep past Pale Blue Dot onto Planet Earth
  [302, 2.24], // Linger on sunlit Earth as clouds part over equatorial rainforest
  [356, 3.0], // Descend into Rainforest Canopy & River
  [418, 4.0], // Arrive at Sunlit Botanical Leaf
  [460, 4.24], // Linger on glowing leaf veins
  [516, 5.0], // Leaf Epidermis & Open Stoma
  [576, 6.0], // Eukaryotic Plant Cell
  [634, 7.0], // Right-Handed B-DNA
  [686, 8.0], // Molecular Nucleobase Ring
  [736, 9.0], // Quantum Carbon-12 Electron Cloud
  [766, 9.48], // Rush past electron shells into the vast empty interior
  [816, 9.62], // Breathless 1.7s empty-void gasp inside the atom (only pinpoint center!)
  [858, 10.0], // Carbon-12 Nucleus blooms out of the pinpoint
  [896, 10.06], // Reverent hold on trembling Carbon-12 Nucleus
];

// Precompute monotone Fritsch-Carlson cubic Hermite tangents for silky, zero-overshoot velocity curves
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

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function valueNoise2(x: number, y: number): number {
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

function fbm2(x: number, y: number): number {
  return (
    valueNoise2(x, y) * 0.56 +
    valueNoise2(x * 2.07 + 13.1, y * 2.07 + 7.4) * 0.29 +
    valueNoise2(x * 4.19 + 29.3, y * 4.19 + 19.8) * 0.15
  );
}

interface ColorAcc {
  r: number;
  g: number;
  b: number;
  hint: number; // 0=default, 1=star/quantum dot, 2=orbital/membrane, 3=bond/rung
}

function stageWeight(z: number, center: number, fadeInSpan = 0.68, fadeOutSpan = 0.68): number {
  const d = z - center;
  if (d <= -fadeInSpan || d >= fadeOutSpan) return 0;
  const wIn = smoothstep(-fadeInSpan, -fadeInSpan * 0.14, d);
  const wOut = 1 - smoothstep(fadeOutSpan * 0.18, fadeOutSpan, d);
  return wIn * wOut;
}

// ============================================================================
// STAGE 0 (z = 0.0): OUTSIDE THE MILKY WAY GALAXY (10^21 m)
// SBbc barred spiral galaxy — smoothly pans ~26,000 ly out to the Orion-Cygnus Spur
// (NOT the galactic core!) where our Solar System actually resides.
// ============================================================================
function evalMilkyWay(
  nx: number,
  ny: number,
  scale: number,
  z: number,
  rotAngle: number,
  weight: number,
  out: ColorAcc
): void {
  const tilt = 0.56;
  const rot = rotAngle;
  const cR = Math.cos(rot);
  const sR = Math.sin(rot);

  // Orion-Cygnus Spur coordinates in galaxy disk plane (~0.50 galactic radius = ~26,000 ly out)
  const orionDiskX = 0.44;
  const orionDiskY = -0.24;
  // Rotate Orion Spur into screen plane and pan camera onto it as we dive in
  const orionScreenX = orionDiskX * cR + orionDiskY * sR;
  const orionScreenY = (-orionDiskX * sR + orionDiskY * cR) * tilt;
  const panToOrion = smoothstep(0.16, 0.78, z);

  const gx = nx / scale + orionScreenX * panToOrion;
  const gy = ny / scale + orionScreenY * panToOrion;

  const rx = gx * cR - (gy / tilt) * sR;
  const ry = gx * sR + (gy / tilt) * cR;

  const r = Math.sqrt(rx * rx + ry * ry);
  if (r > 2.35) return;

  const theta = Math.atan2(ry, rx);

  // Distant intergalactic deep-field stars outside the Milky Way
  const su = (gx + 3.0) * 28.0;
  const sv = (gy + 3.0) * 28.0;
  const cu = Math.floor(su);
  const cv = Math.floor(sv);
  const sh = hash2(cu * 1.7 + 11.3, cv * 2.3 + 5.7);
  if (sh > 0.968) {
    const dfx = su - cu - 0.5;
    const dfy = sv - cv - 0.5;
    const d2 = dfx * dfx + dfy * dfy;
    if (d2 < 0.06) {
      const sl = (1 - d2 / 0.06) * ((sh - 0.968) / 0.032) * 0.55 * weight;
      out.r += sl * 0.85;
      out.g += sl * 0.90;
      out.b += sl * 1.0;
      if (sl > 0.14) out.hint = 1;
    }
  }

  // Luminous golden-ivory SBbc central galactic bar (~27 deg orientation) & bulge
  const barX = rx * 0.89 + ry * 0.45;
  const barY = -rx * 0.45 + ry * 0.89;
  const bulgeD = Math.sqrt((barX * 0.52) ** 2 + (barY * 1.48) ** 2);
  const bulge = Math.exp(-bulgeD * 5.0) * 1.38 + Math.exp(-r * 2.7) * 0.40;

  // 2 major arms (Scutum-Centaurus, Perseus) + 2 minor arms (Sagittarius, Norma)
  const logR = Math.log(r + 0.085);
  const spiralAngle = theta - logR * 3.55;
  const armMajor = Math.pow(0.5 + 0.5 * Math.cos(spiralAngle * 2.0), 3.1);
  const armMinor = Math.pow(0.5 + 0.5 * Math.cos(spiralAngle * 2.0 + 1.55), 4.2) * 0.52;

  // Local Orion-Cygnus Spur bridge near (0.44, -0.24)
  const odx = rx - orionDiskX;
  const ody = ry - orionDiskY;
  const dOrion = Math.sqrt(odx * odx + ody * ody);
  const orionSpur = Math.exp(-(dOrion * dOrion) / 0.022) * 0.36;

  const radialEnv = smoothstep(0.05, 0.22, r) * Math.exp(-r * 1.46);
  const clumpy = fbm2(rx * 6.5 + 4.2, ry * 6.5 + 9.1);
  const dust = smoothstep(0.30, 0.78, fbm2(rx * 11.5 - 2.1, ry * 11.5 + 3.3));
  const arms = (armMajor + armMinor + orionSpur) * radialEnv * (0.48 + 1.15 * clumpy) * (0.64 + 0.36 * dust);

  // H-II star-forming knots & OB stellar clusters along the arms
  const starGrid = hash2(Math.floor(rx * 56), Math.floor(ry * 56));
  const starKnot = starGrid > 0.945 && arms > 0.11 ? (starGrid - 0.945) * 18.0 * radialEnv : 0;

  // Subtle pinpoint G2V Sun emerging right on the Orion Spur as we dive toward it
  const sunBeacon = panToOrion > 0.1 ? Math.exp(-(dOrion * dOrion) / 0.00055) * panToOrion * 1.15 : 0;

  const warmR = bulge * 1.05 + arms * (0.58 + 0.36 * clumpy) + starKnot * 0.95 + sunBeacon * 1.05;
  const warmG = bulge * 0.86 + arms * (0.72 + 0.24 * clumpy) + starKnot * 0.96 + sunBeacon * 0.92;
  const warmB = bulge * 0.62 + arms * (1.02 + 0.18 * armMajor) + starKnot * 1.05 + sunBeacon * 0.66;

  out.r += warmR * weight;
  out.g += warmG * weight;
  out.b += warmB * weight;
  if (starKnot > 0.25 || sunBeacon > 0.25) out.hint = 1;
}

// ============================================================================
// STAGE 1 (z = 1.0): THE SOLAR SYSTEM (10^12 m)
// Tight inner rocky planets, Main Asteroid Belt, wide gas/ice giants (all 8 planets),
// Keplerian orbital speeds (w ~ r^-1.5), plus Earth's Moon right beside Earth.
// ============================================================================
const PLANETS: ReadonlyArray<{
  r: number;
  ang: number;
  speed: number;
  size: number;
  cr: number;
  cg: number;
  cb: number;
  ring?: boolean;
}> = [
  { r: 0.14, ang: 1.0, speed: 0.68, size: 0.013, cr: 0.76, cg: 0.71, cb: 0.64 }, // Mercury
  { r: 0.22, ang: 2.5, speed: 0.42, size: 0.019, cr: 0.96, cg: 0.82, cb: 0.54 }, // Venus
  { r: 0.32, ang: -0.45, speed: 0.24, size: 0.023, cr: 0.32, cg: 0.76, cb: 1.0 }, // Earth
  { r: 0.43, ang: 1.45, speed: 0.16, size: 0.018, cr: 0.94, cg: 0.46, cb: 0.28 }, // Mars
  // Main Asteroid Belt sits at r = 0.54..0.66
  { r: 0.82, ang: -2.1, speed: 0.075, size: 0.044, cr: 0.92, cg: 0.75, cb: 0.58 }, // Jupiter
  { r: 1.08, ang: 0.32, speed: 0.052, size: 0.036, cr: 0.92, cg: 0.83, cb: 0.62, ring: true }, // Saturn
  { r: 1.32, ang: -1.25, speed: 0.036, size: 0.027, cr: 0.56, cg: 0.88, cb: 0.96 }, // Uranus
  { r: 1.54, ang: 2.15, speed: 0.026, size: 0.026, cr: 0.30, cg: 0.54, cb: 1.0 }, // Neptune
];

function evalSolarSystem(
  nx: number,
  ny: number,
  scale: number,
  z: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  const earth = PLANETS[2];
  const earthAng = earth.ang + tSec * earth.speed;
  const tilt = 0.50;
  const earthX = Math.cos(earthAng) * earth.r;
  const earthY = Math.sin(earthAng) * earth.r * tilt;
  const panToEarth = smoothstep(0.88, 1.38, z);

  const sx = nx / scale + earthX * panToEarth;
  const sy = ny / scale + earthY * panToEarth;

  const py = sy / tilt;
  const rOrb = Math.sqrt(sx * sx + py * py);

  // Blazing G2V central Sun + solar corona
  const dSun = Math.sqrt(sx * sx + sy * sy);
  if (dSun < 0.38) {
    const sunCore = Math.exp(-(dSun * dSun) / 0.0022) * 1.48;
    const corona = Math.exp(-dSun * 9.5) * 0.58;
    out.r += (sunCore * 1.05 + corona * 1.0) * weight;
    out.g += (sunCore * 0.96 + corona * 0.74) * weight;
    out.b += (sunCore * 0.78 + corona * 0.32) * weight;
  }

  // Main Asteroid Belt between Mars (0.43) and Jupiter (0.82)
  if (rOrb > 0.52 && rOrb < 0.68) {
    const beltEnv = Math.exp(-Math.pow((rOrb - 0.60) / 0.055, 2));
    const angB = Math.atan2(py, sx) - tSec * 0.09;
    const cellA = Math.floor(((angB + Math.PI) / TAU) * 120);
    const cellR = Math.floor(rOrb * 90);
    const bh = hash2(cellA * 2.3 + 7.1, cellR * 3.7 + 13.3);
    if (bh > 0.87) {
      const dust = ((bh - 0.87) / 0.13) * beltEnv * 0.42;
      out.r += dust * 0.74 * weight;
      out.g += dust * 0.68 * weight;
      out.b += dust * 0.60 * weight;
      if (dust > 0.14) out.hint = 1;
    }
  }

  // Orbit tracks + 8 planets + Earth's Moon
  const lineW = Math.max(0.004, 0.007 / Math.sqrt(Math.max(0.4, scale)));
  for (let i = 0; i < PLANETS.length; i++) {
    const p = PLANETS[i];
    const dRing = Math.abs(rOrb - p.r);
    if (dRing < lineW * 2.4) {
      const line = Math.exp(-(dRing * dRing) / (lineW * lineW)) * 0.32;
      const isEarthOrb = i === 2;
      out.r += line * (isEarthOrb ? 0.36 : 0.42) * weight;
      out.g += line * (isEarthOrb ? 0.78 : 0.56) * weight;
      out.b += line * (isEarthOrb ? 1.0 : 0.78) * weight;
      if (line > 0.12) out.hint = 2;
    }

    const ang = p.ang + tSec * p.speed;
    const px = Math.cos(ang) * p.r;
    const pY = Math.sin(ang) * p.r * tilt;
    const ddx = sx - px;
    const ddy = sy - pY;
    const pd = Math.sqrt(ddx * ddx + ddy * ddy);

    if (pd < p.size * 3.2) {
      if (p.ring) {
        const rr = Math.sqrt(ddx * ddx + (ddy * 2.45) ** 2);
        if (rr > p.size * 1.25 && rr < p.size * 2.45) {
          const ringL = Math.exp(-Math.pow((rr - p.size * 1.85) / (p.size * 0.45), 2)) * 0.68;
          out.r += ringL * 0.92 * weight;
          out.g += ringL * 0.82 * weight;
          out.b += ringL * 0.58 * weight;
        }
      }
      if (pd < p.size * 1.2) {
        const body = smoothstep(p.size * 1.15, p.size * 0.35, pd) * 1.15;
        out.r += body * p.cr * weight;
        out.g += body * p.cg * weight;
        out.b += body * p.cb * weight;
      }
      // Earth's orbiting Moon right beside Earth!
      if (i === 2) {
        const moonAng = tSec * 1.8 + 1.2;
        const mdx = ddx - Math.cos(moonAng) * 0.056;
        const mdy = ddy - Math.sin(moonAng) * 0.056 * tilt;
        const md = Math.sqrt(mdx * mdx + mdy * mdy);
        if (md < 0.011) {
          const mBody = smoothstep(0.011, 0.004, md) * 0.85;
          out.r += mBody * 0.84 * weight;
          out.g += mBody * 0.85 * weight;
          out.b += mBody * 0.88 * weight;
        }
      }
    }
  }
}

// ============================================================================
// STAGE 2 (z = 2.0): PLANET EARTH (10^7 m)
// Recognizable continent silhouettes (Americas, Africa, Eurasia, Greenland, Antarctica),
// swirling cloud cyclones, thin cyan Rayleigh atmosphere, and night-side city lights.
// ============================================================================
function sampleEarthContinent(lon: number, lat: number): number {
  // Wrap lon to [-PI, PI]
  const wLon = ((((lon + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  const g = (cx: number, cy: number, rx: number, ry: number) =>
    Math.exp(-(((wLon - cx) / rx) ** 2 + ((lat - cy) / ry) ** 2));

  // Stylized yet recognizable terrestrial landmasses (Africa, Europe, Asia, Americas, Greenland)
  const africa = g(0.35, 0.08, 0.38, 0.34) + g(0.45, -0.35, 0.20, 0.28) * 0.9;
  const europe = g(0.28, 0.78, 0.34, 0.19);
  const asia = g(1.32, 0.66, 0.78, 0.36) + g(1.38, 0.22, 0.22, 0.24) * 0.85; // India + Eurasia
  const northAm = g(-1.68, 0.70, 0.56, 0.32) + g(-1.42, 0.34, 0.24, 0.18) * 0.8;
  const southAm = g(-1.02, -0.34, 0.25, 0.44);
  const greenland = g(-0.68, 1.15, 0.22, 0.15) * 0.95;

  const macro = Math.max(africa, europe, asia, northAm, southAm, greenland);
  const coast = (fbm2(wLon * 3.4 + 2.1, lat * 3.4 + 5.7) - 0.48) * 0.34;
  return smoothstep(0.42, 0.54, macro + coast);
}

function evalEarth(
  nx: number,
  ny: number,
  scale: number,
  z: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  const ex = nx / scale;
  const ey = ny / scale;
  const r2 = ex * ex + ey * ey;
  const R = 0.66;
  const R2 = R * R;

  if (r2 > (R * 1.45) ** 2) return;
  const r = Math.sqrt(r2);

  // Subtle Pale Blue Dot sunlit glint when Earth first emerges as a distant jewel in space (z < 1.85)
  if (z < 1.88 && r > R * 0.85) {
    const dotFade = 1 - smoothstep(1.52, 1.88, z);
    const glint = Math.exp(-Math.pow((r - R) / 0.24, 2)) * 0.55 * dotFade;
    out.r += glint * 0.42 * weight;
    out.g += glint * 0.80 * weight;
    out.b += glint * 1.15 * weight;
  }

  // Thin realistic Rayleigh blue atmospheric scattering limb
  if (r > R * 0.93) {
    const rim = Math.exp(-Math.pow((r - R) / 0.042, 2)) * 0.88;
    const sunSide = Math.max(0.20, 0.55 - ex * 0.58 + ey * 0.35);
    out.r += rim * sunSide * 0.26 * weight;
    out.g += rim * sunSide * 0.72 * weight;
    out.b += rim * sunSide * 1.10 * weight;
    if (r >= R) return;
  }

  const nz = Math.sqrt(Math.max(0, R2 - r2)) / R;
  const sx = ex / R;
  const sy = ey / R;

  // Center sunlit equatorial African rainforest right at the dive target (sx=0, sy=0)
  const lon = Math.atan2(sx, nz) + 0.24 + tSec * 0.045;
  const lat = Math.asin(Math.max(-1, Math.min(1, sy)));

  const landMask = sampleEarthContinent(lon, lat);

  // Swirling tropospheric cloud bands — parting smoothly right over the rainforest target as we descend
  const cloudWarp = valueNoise2(lon * 3.2 - tSec * 0.07, lat * 4.4 + 2.7);
  const diveClearing = 1 - smoothstep(2.18, 2.60, z) * Math.exp(-(r2) / 0.09);
  const clouds =
    smoothstep(0.56, 0.80, fbm2(lon * 4.0 + cloudWarp * 1.7 + tSec * 0.05, lat * 4.8)) * diveClearing;

  const lDot = sx * -0.56 + sy * 0.32 + nz * 0.76;
  const dayLight = Math.max(0.05, Math.min(1.0, lDot * 1.18 + 0.16));
  const fresnel = Math.pow(1 - nz, 2.6);

  const oceanR = 0.07;
  const oceanG = 0.27 + 0.12 * (1 - Math.abs(sy));
  const oceanB = 0.68 + 0.18 * nz;

  // Desert Sahara belt around lat ~ 0.35, lush green tropics & temperate zones elsewhere
  const sahara = Math.exp(-(((lat - 0.38) / 0.22) ** 2)) * smoothstep(-0.3, 0.8, lon) * 0.75;
  const biome = Math.min(1, sahara + smoothstep(0.50, 0.85, valueNoise2(lon * 5.0 + 9.0, lat * 5.0)) * 0.45);
  const landR = 0.18 + 0.56 * biome;
  const landG = 0.56 + 0.06 * biome;
  const landB = 0.20 + 0.12 * biome;

  let sr = oceanR + (landR - oceanR) * landMask;
  let sg = oceanG + (landG - oceanG) * landMask;
  let sb = oceanB + (landB - oceanB) * landMask;

  // Polar ice caps
  const pole = smoothstep(0.80, 0.92, Math.abs(sy) + (cloudWarp - 0.5) * 0.08);
  sr += (0.94 - sr) * pole;
  sg += (0.96 - sg) * pole;
  sb += (0.99 - sb) * pole;

  // Mix bright swirling clouds
  sr += (0.96 - sr) * clouds * 0.82;
  sg += (0.98 - sg) * clouds * 0.82;
  sb += (1.0 - sb) * clouds * 0.82;

  let fr = sr * dayLight + fresnel * 0.22 * dayLight;
  let fg = sg * dayLight + fresnel * 0.64 * dayLight;
  let fb = sb * dayLight + fresnel * 0.98 * dayLight;

  if (lDot < 0.02 && landMask > 0.5 && clouds < 0.45) {
    const city = hash2(Math.floor(lon * 36), Math.floor(lat * 36));
    if (city > 0.90) {
      const glow = (city - 0.90) * 10.5 * smoothstep(0.02, -0.25, lDot);
      fr += glow * 1.0;
      fg += glow * 0.76;
      fb += glow * 0.34;
    }
  }

  out.r += fr * weight;
  out.g += fg * weight;
  out.b += fb * weight;
}

// ============================================================================
// STAGE 3 (z = 3.0): RAINFOREST CANOPY & WINDING RIVER (10^3 m)
// Aerial view descending into dense layered emerald tree crowns with a meandering
// rainforest river off-center, locking onto a sunlit emergent tree crown dead center.
// ============================================================================
function evalRainforest(
  nx: number,
  ny: number,
  scale: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  const fx = nx / scale;
  const fy = ny / scale;
  const r2 = fx * fx + fy * fy;
  if (r2 > 2.4 * 2.4) return;

  // Meandering dark-teal river slicing past the right flank for clear aerial scale
  const riverX = 0.44 + 0.18 * Math.sin(fy * 2.35 + 0.4) + 0.06 * Math.cos(fy * 5.1);
  const dRiver = Math.abs(fx - riverX);
  const riverMask = smoothstep(0.11, 0.045, dRiver);

  // Tiled organic tree crowns across the canopy using jittered Voronoi-like lattice
  const grid = 3.6;
  const gx = fx * grid;
  const gy = fy * grid;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);

  let crownHeight = 0;
  let crownSun = 0;
  let crownVar = 0.5;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const h1 = hash2(cx * 1.31 + 3.7, cy * 2.17 + 9.1);
      const h2 = hash2(cx * 2.73 + 11.4, cy * 1.19 + 4.3);
      const centerX = cx + 0.18 + h1 * 0.64;
      const centerY = cy + 0.18 + h2 * 0.64;
      const dx = gx - centerX;
      const dy = gy - centerY;
      const d2 = dx * dx + dy * dy;
      const rad = 0.44 + (h1 * 0.24);
      if (d2 < rad * rad) {
        const dome = Math.sqrt(Math.max(0, 1 - d2 / (rad * rad)));
        const puff = dome * (0.78 + 0.22 * fbm2(gx * 2.8 + h1 * 5, gy * 2.8 + h2 * 5));
        if (puff > crownHeight) {
          crownHeight = puff;
          // Sunlit top-left side of each tree crown
          crownSun = Math.max(0, -dx * 0.55 + dy * 0.55 + dome * 0.85);
          crownVar = h2;
        }
      }
    }
  }

  // Sunlit hero emergent tree crown dead center (0,0) guiding the eye into Stage 4's leaf
  const dCenter = Math.sqrt(r2);
  if (dCenter < 0.26) {
    const heroDome = Math.sqrt(Math.max(0, 1 - (dCenter / 0.26) ** 2));
    const leafClump = 0.78 + 0.26 * fbm2(fx * 22.0 + tSec * 0.12, fy * 22.0);
    const heroH = heroDome * leafClump * 1.08;
    if (heroH > crownHeight) {
      crownHeight = heroH;
      crownSun = Math.max(0.25, -fx * 1.6 + fy * 1.6 + heroDome * 0.92);
      crownVar = 0.75;
    }
  }

  // Deep dark shadow crevices between crowns + sunlit chartreuse/emerald foliage domes
  const lit = Math.max(0, crownHeight - 0.14) * (0.34 + 0.66 * crownSun);
  let fr = lit * (0.14 + 0.18 * crownVar);
  let fg = lit * (0.62 + 0.32 * crownSun);
  let fb = lit * (0.16 + 0.08 * (1 - crownSun));

  // Blend meandering river with sunlit water glint & misty banks
  if (riverMask > 0.01) {
    const ripple = 0.78 + 0.22 * Math.sin(fy * 38.0 + fx * 18.0 - tSec * 1.4);
    const bank = smoothstep(0.05, 0.10, dRiver) * 0.22;
    const wr = (0.06 + bank) * ripple;
    const wg = (0.34 + bank * 1.1) * ripple;
    const wb = (0.50 + bank * 0.8) * ripple;
    fr = fr * (1 - riverMask) + wr * riverMask;
    fg = fg * (1 - riverMask) + wg * riverMask;
    fb = fb * (1 - riverMask) + wb * riverMask;
  }

  // Soft tropical mist wisp drifting above outer canopy
  const mist = smoothstep(0.70, 0.94, fbm2(fx * 2.1 + tSec * 0.05, fy * 2.1 - 1.3)) * smoothstep(0.22, 0.78, dCenter) * 0.22;
  const vig = Math.exp(-r2 * 0.42);

  out.r += (fr + mist * 0.72) * vig * weight;
  out.g += (fg + mist * 0.88) * vig * weight;
  out.b += (fb + mist * 0.86) * vig * weight;
}

// ============================================================================
// STAGE 4 (z = 4.0): SUNLIT BOTANICAL LEAF & VENATION (10^-1 m)
// Tapered broad green leaf backlit by sunlight: central midrib, curved pinnate
// lateral veins, and delicate reticulate tertiary veinlets over translucent lamina.
// ============================================================================
function evalBotanicalLeaf(
  nx: number,
  ny: number,
  scale: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  // Slight organic tilt so the leaf diagonal feels natural and alive
  const ang = 0.28 + Math.sin(tSec * 0.35) * 0.015;
  const cA = Math.cos(ang);
  const sA = Math.sin(ang);
  const lx = (nx * cA - ny * sA) / scale;
  const ly = (nx * sA + ny * cA) / scale;

  // Offset leaf slightly left so dead center (0,0) sits on rich translucent green lamina between lateral veins!
  const u = lx + 0.14;
  const v = ly - 0.04;

  if (Math.abs(u) > 1.05 || Math.abs(v) > 1.25) return;

  // Petiole (leaf stem) at bottom (v < -0.78)
  if (v < -0.74 && v > -1.16) {
    const stemCurve = Math.sin((v + 0.74) * 3.2) * 0.05;
    const dStem = Math.abs(u - stemCurve);
    if (dStem < 0.036) {
      const sGlow = smoothstep(0.036, 0.008, dStem) * 0.72;
      out.r += sGlow * 0.38 * weight;
      out.g += sGlow * 0.78 * weight;
      out.b += sGlow * 0.28 * weight;
    }
  }

  // Tapered botanical leaf blade half-width w(v) for v in [-0.78, 0.86]
  if (v < -0.78 || v > 0.86) return;
  const t = (v + 0.78) / 1.64; // 0 at base, 1 at pointed apex
  // Realistic ovate-lanceolate leaf envelope with gentle serrated margin teeth
  const serration = 1 + 0.022 * Math.sin(t * 48.0);
  const halfW = 0.62 * Math.pow(Math.sin(t * Math.PI), 0.72) * (1.16 - 0.42 * t) * serration;
  const absU = Math.abs(u);
  if (absU > halfW + 0.04) return;

  const bladeMask = smoothstep(halfW + 0.025, halfW - 0.022, absU);
  if (bladeMask <= 0.005) return;

  // Central midrib tapering smoothly toward apex
  const midW = 0.022 * (1 - t * 0.68) + 0.004;
  const midrib = Math.exp(-((u / midW) ** 2)) * 0.95;

  // Curved pinnate lateral veins branching upward from midrib at ~48 degrees
  const veinPhase = (v - absU * 0.72 - absU * absU * 0.45) * 26.0;
  const latWave = Math.abs(Math.sin(veinPhase));
  const latVein = Math.exp(-latWave * 16.0) * smoothstep(0.01, 0.06, absU) * (1 - (absU / (halfW + 0.05)) * 0.35) * 0.70;

  // Fine tertiary reticulate vein network across the green blade
  const mesh1 = Math.abs(Math.sin((u * 38.0 + v * 26.0) + fbm2(u * 10, v * 10) * 1.4));
  const mesh2 = Math.abs(Math.sin((u * 24.0 - v * 42.0) - fbm2(u * 10 + 4, v * 10 + 4) * 1.4));
  const fineVein = (Math.exp(-mesh1 * 12.0) + Math.exp(-mesh2 * 12.0)) * 0.24;

  // Backlit sunlit leaf translucency (warm golden-chartreuse glow through chlorophyll blade)
  const sunGrad = 0.56 + 0.34 * Math.exp(-((u - 0.14) ** 2 + (v + 0.04) ** 2) * 1.5);
  const edgeRim = Math.exp(-Math.pow((halfW - absU) / 0.03, 2)) * 0.42;
  const veinTotal = Math.min(1.1, midrib + latVein + fineVein);

  const lr = (0.14 * sunGrad + veinTotal * 0.48 + edgeRim * 0.30) * bladeMask;
  const lg = (0.58 * sunGrad + veinTotal * 0.54 + edgeRim * 0.62) * bladeMask;
  const lb = (0.16 * sunGrad + veinTotal * 0.16 + edgeRim * 0.16) * bladeMask;

  out.r += lr * weight;
  out.g += lg * weight;
  out.b += lb * weight;
  if (veinTotal > 0.38 && veinTotal < 0.78) out.hint = 2;
}

// ============================================================================
// STAGE 5 (z = 5.0): LEAF EPIDERMIS & STOMATA (10^-4 m)
// Interlocking wavy jigsaw epidermal pavement cells and kidney-shaped guard cells
// framing an open stomatal pore dead center, descending into the palisade cells!
// ============================================================================
function evalLeafEpidermis(
  nx: number,
  ny: number,
  scale: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  const ex = nx / scale;
  const ey = ny / scale;
  const r2 = ex * ex + ey * ey;
  if (r2 > 2.2 * 2.2) return;

  // Jigsaw-puzzle undulating anticlinal cell walls of leaf epidermis
  const wx = ex * 3.8 + 0.28 * Math.sin(ey * 7.4 + 0.6);
  const wy = ey * 3.8 + 0.28 * Math.sin(ex * 7.4 - 0.8);
  const wallWave = Math.abs(Math.sin(wx * Math.PI) * Math.sin(wy * Math.PI));
  const cellWall = Math.exp(-wallWave * 11.5) * 0.72;

  // Translucent dark-emerald epidermal pavement cell interior so bright jigsaw walls & guard cells pop
  const tex = fbm2(ex * 6.5 + 2.3, ey * 6.5 - 1.7);
  let er = (0.03 + 0.05 * tex) + cellWall * 0.38;
  let eg = (0.10 + 0.12 * tex) + cellWall * 0.76;
  let eb = (0.05 + 0.06 * tex) + cellWall * 0.26;

  // Hero stoma at (0,0) plus 4 surrounding stomata across the epidermis
  const stomata: ReadonlyArray<{ x: number; y: number; s: number; rot: number }> = [
    { x: 0.0, y: 0.0, s: 1.0, rot: 0.12 },
    { x: 0.88, y: 0.44, s: 0.78, rot: -0.45 },
    { x: -0.84, y: 0.48, s: 0.76, rot: 0.62 },
    { x: 0.62, y: -0.68, s: 0.74, rot: 0.38 },
    { x: -0.66, y: -0.62, s: 0.76, rot: -0.52 },
  ];

  let inPore = false;
  for (let i = 0; i < stomata.length; i++) {
    const st = stomata[i];
    const dx = (ex - st.x) / st.s;
    const dy = (ey - st.y) / st.s;
    const d2 = dx * dx + dy * dy;
    if (d2 > 0.38 * 0.38) continue;

    const cR = Math.cos(st.rot);
    const sR = Math.sin(st.rot);
    const sx = dx * cR - dy * sR;
    const sy = dx * sR + dy * cR;

    // Subtle living breathing motion of stomatal aperture
    const open = 0.095 + 0.012 * Math.sin(tSec * 1.1 + i * 1.7);
    const outerEll = (sx / 0.27) ** 2 + (sy / 0.19) ** 2;
    const poreEll = (sx / 0.16) ** 2 + (sy / open) ** 2;

    if (poreEll < 1.0) {
      // Pitch-dark recessed stomatal pore opening straight into the interior mesophyll chamber!
      const rim = Math.pow(poreEll, 2.2);
      er = rim * 0.06;
      eg = rim * 0.16;
      eb = rim * 0.08;
      inPore = true;
    } else if (outerEll < 1.12) {
      // Plump kidney-shaped guard cells (upper & lower lips separated at left/right poles)
      const rim = Math.exp(-Math.pow((Math.sqrt(outerEll) - 0.82) / 0.24, 2));
      const lipSplit = smoothstep(0.0, 0.055, Math.abs(sy));
      const guard = rim * (0.45 + 0.55 * lipSplit) * smoothstep(1.12, 0.85, outerEll);
      // Guard cells contain tiny bright green chloroplasts!
      const chloDot = Math.pow(Math.max(0, Math.sin(sx * 48.0) * Math.cos(sy * 48.0)), 4.0) * guard * 0.55;
      er = er * (1 - guard * 0.75) + (guard * 0.44 + chloDot * 0.35);
      eg = eg * (1 - guard * 0.75) + (guard * 1.0 + chloDot * 0.55);
      eb = eb * (1 - guard * 0.75) + (guard * 0.36 + chloDot * 0.14);
      if (guard > 0.35) out.hint = 2;
    }
  }

  const vig = Math.exp(-r2 * 0.44);
  out.r += er * vig * weight;
  out.g += eg * vig * weight;
  out.b += eb * vig * weight;
  if (!inPore && cellWall > 0.34) out.hint = 2;
}

// ============================================================================
// STAGE 6 (z = 6.0): EUKARYOTIC PLANT CELL (10^-5 m)
// Rigid hexagonal cellulose cell wall + tiled neighboring plant cells, translucent
// central vacuole, green chloroplasts with stacked thylakoid grana, and glowing nucleus.
// ============================================================================
function hexDist(x: number, y: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return Math.max(ax * 0.8660254 + ay * 0.5, ay);
}

function evalPlantCell(
  nx: number,
  ny: number,
  scale: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  const cx = nx / scale;
  const cy = ny / scale;
  const r = Math.sqrt(cx * cx + cy * cy);
  if (r > 1.95) return;

  const hd = hexDist(cx * 0.92, cy * 1.04);
  const wallR = 0.76;

  // Neighboring hexagonal plant tissue lattice outside the hero cell
  if (hd > wallR * 0.96) {
    const tWeb = Math.abs(Math.sin(cx * 2.55) * Math.cos((cx * 1.27 + cy * 2.20)));
    const neighWall = Math.exp(-tWeb * 10.5) * Math.exp(-(hd - wallR) * 1.25) * 0.48;
    out.r += neighWall * 0.22 * weight;
    out.g += neighWall * 0.68 * weight;
    out.b += neighWall * 0.30 * weight;
  }

  // Thick rigid double-layered cellulose cell wall + inner plasma membrane
  const dOuterWall = Math.abs(hd - wallR);
  const dInnerMem = Math.abs(hd - (wallR - 0.062));
  const wallGlow =
    Math.exp(-(dOuterWall * dOuterWall) / 0.0016) * 0.98 +
    Math.exp(-(dInnerMem * dInnerMem) / 0.0009) * 0.54;

  if (wallGlow > 0.02) {
    out.r += wallGlow * 0.34 * weight;
    out.g += wallGlow * 0.92 * weight;
    out.b += wallGlow * 0.38 * weight;
    if (wallGlow > 0.30) out.hint = 2;
  }

  if (hd < wallR - 0.02) {
    // Cytoplasmic matrix
    const cyto = fbm2(cx * 5.0 + tSec * 0.12, cy * 5.0 - tSec * 0.09);
    const cytoBody = (0.10 + 0.14 * cyto) * (1 - (hd / wallR) * 0.25);
    out.r += cytoBody * 0.14 * weight;
    out.g += cytoBody * 0.46 * weight;
    out.b += cytoBody * 0.34 * weight;

    // Large translucent Central Vacuole nestled beside the nucleus (hallmark of plant cells!)
    const vx = (cx - 0.28) / 0.32;
    const vy = (cy + 0.18) / 0.24;
    const vd = Math.sqrt(vx * vx + vy * vy);
    if (vd < 1.08) {
      const vacRim = Math.exp(-Math.pow((vd - 0.94) / 0.10, 2)) * 0.48;
      const vacFill = vd < 0.95 ? (0.14 + 0.10 * (1 - vd)) : 0;
      out.r += (vacFill * 0.18 + vacRim * 0.34) * weight;
      out.g += (vacFill * 0.54 + vacRim * 0.78) * weight;
      out.b += (vacFill * 0.68 + vacRim * 0.94) * weight;
    }

    // 6 Oval Green Chloroplasts arranged around the cytoplasm with visible thylakoid grana stacks!
    const chloroPos: ReadonlyArray<{ x: number; y: number; a: number }> = [
      { x: -0.44, y: 0.28, a: 0.42 },
      { x: -0.48, y: -0.18, a: -0.35 },
      { x: -0.16, y: -0.48, a: 0.15 },
      { x: 0.12, y: 0.46, a: -0.22 },
      { x: 0.48, y: 0.26, a: 0.65 },
      { x: -0.18, y: 0.44, a: 0.24 },
    ];
    for (let m = 0; m < chloroPos.length; m++) {
      const cp = chloroPos[m];
      // Subtle cytoplasmic streaming drift
      const driftX = Math.cos(tSec * 0.25 + m * 1.3) * 0.015;
      const driftY = Math.sin(tSec * 0.22 + m * 1.7) * 0.015;
      const dx = cx - (cp.x + driftX);
      const dy = cy - (cp.y + driftY);
      const ca = Math.cos(cp.a);
      const sa = Math.sin(cp.a);
      const lx = dx * ca + dy * sa;
      const ly = -dx * sa + dy * ca;
      const md = Math.sqrt((lx * 1.0) ** 2 + (ly * 2.05) ** 2);
      if (md < 0.145) {
        // Internal stacked thylakoid grana discs inside each chloroplast
        const grana = 0.55 + 0.45 * Math.pow(Math.abs(Math.sin(lx * 46.0)), 1.6);
        const org = smoothstep(0.145, 0.04, md) * (0.48 + 0.42 * grana);
        out.r += org * 0.24 * weight;
        out.g += org * 0.96 * weight;
        out.b += org * 0.30 * weight;
      }
    }

    // Luminous Plant Cell Nucleus with nuclear envelope & chromatin threads dead center
    const ang = Math.atan2(cy, cx);
    const nucR = 0.225 + 0.010 * Math.sin(ang * 5.0 - tSec * 0.8);
    if (r < nucR * 1.32) {
      const nucRim = Math.exp(-Math.pow((r - nucR) / 0.022, 2)) * 0.96;
      const chromatin = r < nucR ? Math.pow(fbm2(cx * 16.0, cy * 16.0), 1.4) * 0.78 + 0.22 : 0;
      const totN = nucRim + chromatin * (r < nucR ? 1 - (r / nucR) * 0.30 : 0);
      out.r += totN * 0.98 * weight;
      out.g += totN * 0.72 * weight;
      out.b += totN * 0.34 * weight;
    }
  }
}

// ============================================================================
// STAGE 4 (z = 4.0): RIGHT-HANDED B-DNA DOUBLE HELIX (10^-8 m)
// Accurate asymmetric Major Groove (~22 A) and Minor Groove (~12 A) — 140 deg
// strand offset instead of symmetric 180 deg cartoon sine waves — 10.5 bp/turn.
// ============================================================================
function evalDnaHelix(
  nx: number,
  ny: number,
  scale: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  const cT = 0.927;
  const sT = 0.375;
  const lx = (nx * cT - ny * sT) / scale;
  const ly = (nx * sT + ny * cT) / scale;

  if (Math.abs(lx) > 0.74) return;

  const freq = 3.25;
  const phase1 = ly * freq + tSec * 1.15;
  // Real B-DNA antiparallel strand offset is ~140 degrees (2.44 rad), creating authentic major & minor grooves!
  const phase2 = phase1 + 2.44;
  const amp = 0.34;

  const x1 = Math.sin(phase1) * amp;
  const z1 = Math.cos(phase1);
  const x2 = Math.sin(phase2) * amp;
  const z2 = Math.cos(phase2);

  const w1 = 0.034 + 0.015 * (0.5 + 0.5 * z1);
  const w2 = 0.034 + 0.015 * (0.5 + 0.5 * z2);

  const d1 = Math.abs(lx - x1);
  const d2 = Math.abs(lx - x2);
  const s1 = Math.exp(-(d1 * d1) / (w1 * w1)) * (0.46 + 0.72 * (0.5 + 0.5 * z1));
  const s2 = Math.exp(-(d2 * d2) / (w2 * w2)) * (0.46 + 0.72 * (0.5 + 0.5 * z2));

  // ~10.5 base pairs per full turn (10.5 * freq / TAU ~ 5.43 rungs per unit ly)
  const rungF = ly * 5.43 + 0.5;
  const rungIdx = Math.floor(rungF);
  const rungDist = Math.abs(rungF - rungIdx - 0.5);
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  let rungLum = 0;
  let isPurineSide = false;
  if (lx > minX && lx < maxX && rungDist < 0.22) {
    const span = Math.max(0.05, maxX - minX);
    const bar = Math.exp(-(rungDist * rungDist) / 0.014) * Math.min(1, span / 0.14);
    // Asymmetric hydrogen-bond junction (purine 60% / pyrimidine 40% of rung span)
    const frac = (lx - minX) / span;
    const hBondPos = rungIdx % 2 === 0 ? 0.58 : 0.42;
    const hGap = 1 - Math.exp(-Math.pow((frac - hBondPos) / 0.055, 2)) * 0.55;
    rungLum = bar * hGap * 0.78;
    isPurineSide = frac < hBondPos !== (rungIdx % 2 === 0);
  }

  if (rungLum > 0.02) {
    out.r += rungLum * (isPurineSide ? 0.96 : 0.40) * weight;
    out.g += rungLum * (isPurineSide ? 0.64 : 0.88) * weight;
    out.b += rungLum * (isPurineSide ? 0.30 : 0.98) * weight;
    if (rungLum > 0.22) out.hint = 3;
  }

  // Sugar-phosphate backbones (antiparallel 5'->3' cyan & 3'->5' amber-gold)
  if (s1 > 0.02) {
    out.r += s1 * 0.42 * weight;
    out.g += s1 * 0.88 * weight;
    out.b += s1 * 1.06 * weight;
  }
  if (s2 > 0.02) {
    out.r += s2 * 1.04 * weight;
    out.g += s2 * 0.74 * weight;
    out.b += s2 * 0.34 * weight;
  }
}

// ============================================================================
// STAGE 5 (z = 5.0): MOLECULAR NUCLEOBASE RING (10^-9 m)
// Accurate sp2 120-deg fused purine/aromatic carbon-nitrogen ring with alternating
// double covalent bonds and CPK-inspired coloring, centered on a single Carbon-12 atom.
// ============================================================================
interface MolNode {
  x: number;
  y: number;
  r: number;
  elem: 'C' | 'N' | 'O' | 'H';
}

const MOL_NODES: readonly MolNode[] = (() => {
  const R = 0.42;
  // Exact 120-deg aromatic hexagon centered on hero Carbon atom (index 0 at origin!)
  const nodes: MolNode[] = [
    { x: 0.0, y: 0.0, r: 0.115, elem: 'C' }, // 0: Hero central Carbon-12 atom!
    { x: R, y: 0.0, r: 0.095, elem: 'N' }, // 1
    { x: R * 1.5, y: R * 0.866, r: 0.092, elem: 'C' }, // 2
    { x: R * 0.5, y: R * 0.866, r: 0.095, elem: 'C' }, // 3
    { x: -R * 0.5, y: R * 0.866, r: 0.092, elem: 'N' }, // 4
    { x: -R, y: 0.0, r: 0.095, elem: 'C' }, // 5
    { x: -R * 0.5, y: -R * 0.866, r: 0.092, elem: 'N' }, // 6
    { x: R * 0.5, y: -R * 0.866, r: 0.092, elem: 'C' }, // 7
    // Outer substituent atoms (carbonyl O & amine H)
    { x: -R * 1.75, y: 0.0, r: 0.088, elem: 'O' }, // 8
    { x: R * 0.92, y: -R * 1.55, r: 0.068, elem: 'H' }, // 9
    { x: -R * 0.92, y: R * 1.55, r: 0.068, elem: 'H' }, // 10
    { x: R * 2.15, y: R * 0.866, r: 0.068, elem: 'H' }, // 11
  ];
  return nodes;
})();

const MOL_BONDS: ReadonlyArray<{ a: number; b: number; dbl?: boolean }> = [
  { a: 0, b: 1, dbl: true },
  { a: 0, b: 3 },
  { a: 0, b: 5 },
  { a: 1, b: 2 },
  { a: 2, b: 3, dbl: true },
  { a: 3, b: 4 },
  { a: 4, b: 5, dbl: true },
  { a: 5, b: 6 },
  { a: 6, b: 7, dbl: true },
  { a: 7, b: 1 },
  { a: 5, b: 8, dbl: true },
  { a: 7, b: 9 },
  { a: 4, b: 10 },
  { a: 2, b: 11 },
];

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
  const dx = px - (ax + abx * t);
  const dy = py - (ay + aby * t);
  return Math.sqrt(dx * dx + dy * dy);
}

function evalMolecule(
  nx: number,
  ny: number,
  scale: number,
  tSec: number,
  weight: number,
  out: ColorAcc
): void {
  const rot = tSec * 0.16;
  const cR = Math.cos(rot);
  const sR = Math.sin(rot);
  const gx = nx / scale;
  const gy = ny / scale;
  const mx = gx * cR - gy * sR;
  const my = gx * sR + gy * cR;

  if (mx * mx + my * my > 1.55 * 1.55) return;

  // Covalent single & parallel double bonds
  let bestBond = 1e9;
  for (let i = 0; i < MOL_BONDS.length; i++) {
    const bond = MOL_BONDS[i];
    const a = MOL_NODES[bond.a];
    const b = MOL_NODES[bond.b];
    if (bond.dbl) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const px = (-dy / len) * 0.026;
      const py = (dx / len) * 0.026;
      const d1 = distToSegment(mx, my, a.x + px, a.y + py, b.x + px, b.y + py);
      const d2 = distToSegment(mx, my, a.x - px, a.y - py, b.x - px, b.y - py);
      const d = Math.min(d1, d2);
      if (d < bestBond) bestBond = d;
    } else {
      const d = distToSegment(mx, my, a.x, a.y, b.x, b.y);
      if (d < bestBond) bestBond = d;
    }
  }

  if (bestBond < 0.032) {
    const bGlow = Math.exp(-(bestBond * bestBond) / 0.00022) * 0.72;
    out.r += bGlow * 0.52 * weight;
    out.g += bGlow * 0.80 * weight;
    out.b += bGlow * 0.96 * weight;
    if (bGlow > 0.22) out.hint = 3;
  }

  // CPK-inspired specular atomic spheres
  for (let i = 0; i < MOL_NODES.length; i++) {
    const n = MOL_NODES[i];
    const dx = mx - n.x;
    const dy = my - n.y;
    const d2 = dx * dx + dy * dy;
    const r2 = n.r * n.r;
    if (d2 < r2 * 2.2) {
      const d = Math.sqrt(d2);
      if (d < n.r) {
        const nz = Math.sqrt(Math.max(0, r2 - d2)) / n.r;
        const spec = Math.pow(Math.max(0, (-dx / n.r) * 0.48 + (dy / n.r) * 0.48 + nz * 0.74), 4.0);
        const shade = 0.28 + 0.72 * nz + spec * 0.55;
        if (n.elem === 'C') {
          const heroBoost = i === 0 ? 1.15 : 0.92;
          out.r += shade * 0.74 * heroBoost * weight;
          out.g += shade * 0.82 * heroBoost * weight;
          out.b += shade * 0.94 * heroBoost * weight;
        } else if (n.elem === 'N') {
          out.r += shade * 0.34 * weight;
          out.g += shade * 0.66 * weight;
          out.b += shade * 1.04 * weight;
        } else if (n.elem === 'O') {
          out.r += shade * 1.02 * weight;
          out.g += shade * 0.36 * weight;
          out.b += shade * 0.30 * weight;
        } else {
          out.r += shade * 0.92 * weight;
          out.g += shade * 0.94 * weight;
          out.b += shade * 0.98 * weight;
        }
      } else {
        const halo = Math.exp(-Math.pow((d - n.r) / (n.r * 0.42), 2)) * 0.30;
        out.r += halo * 0.42 * weight;
        out.g += halo * 0.76 * weight;
        out.b += halo * 1.0 * weight;
      }
    }
  }
}

// ============================================================================
// STAGE 6 (z = 6.0): QUANTUM ELECTRON PROBABILITY CLOUD (10^-10 m)
// Scientifically accurate Carbon-12 |psi|^2 orbital density: inner 1s spherical core,
// radial nodal gap, outer 2s halo & orthogonal 2p_x / 2p_y dumbbell lobes — NO cartoon Bohr rings!
// ============================================================================
function evalElectronCloud(
  nx: number,
  ny: number,
  scale: number,
  z: number,
  tSec: number,
  idx: number,
  weight: number,
  out: ColorAcc
): void {
  const ax = nx / scale;
  const ay = ny / scale;
  const r2 = ax * ax + ay * ay;
  if (r2 > 1.75 * 1.75) return;

  const r = Math.sqrt(r2);
  const rot = tSec * 0.14;
  const cR = Math.cos(rot);
  const sR = Math.sin(rot);
  const rx = ax * cR - ay * sR;
  const ry = ax * sR + ay * cR;

  // As we plunge inside the 1s shell (z > 9.10), the cloud thins rapidly into the 99.9999999999999% empty interior
  const voidThin = 1 - smoothstep(9.10, 9.46, z);

  // 1s inner spherical probability density (compact bright inner cloud)
  const psi1s = Math.exp(-r * 8.2) * 0.88 * voidThin;

  // 2s outer shell with crisp dark quantum radial node around r ~ 0.34
  const nodeDip = smoothstep(0.05, 0.16, Math.abs(r - 0.34));
  const psi2s = nodeDip * Math.exp(-Math.pow((r - 0.58) / 0.22, 2)) * 0.32 * voidThin;

  // 2p_x and 2p_y orthogonal quantum dumbbell lobes (cos^2(theta) & sin^2(theta) * r^2 * e^-2r)
  const invR2 = 1 / (r2 + 0.001);
  const cos2 = (rx * rx) * invR2;
  const sin2 = (ry * ry) * invR2;
  const pRad = (r2 * 5.8) * Math.exp(-r * 3.45) * voidThin;
  const psi2px = pRad * cos2 * cos2;
  const psi2py = pRad * sin2 * sin2 * 0.72;

  const probDensity = psi1s * 0.72 + psi2s + (psi2px + psi2py) * 0.98;

  // Stochastic quantum measurement grain (electrons manifest as discrete shimmering probability points)
  const qCellX = Math.floor(ax * 76) + (idx % 11) * 17.3;
  const qCellY = Math.floor(ay * 76) + (idx % 13) * 11.7;
  const qRand = hash2(qCellX, qCellY);
  const probSpark = qRand > 1.0 - Math.min(0.62, probDensity * 0.74) ? 0.52 + 0.65 * qRand : 0;

  const smoothCloud = Math.max(0, probDensity - 0.035) * 0.42;
  const total = smoothCloud + probSpark * Math.min(1, probDensity * 1.35);

  if (total > 0.032) {
    // 1s/2s glows cool electric cyan; 2p lobes shift subtly toward pale violet-sapphire
    const pMix = Math.min(1, (psi2px + psi2py) / (probDensity + 0.01));
    out.r += total * (0.30 + 0.38 * pMix) * weight;
    out.g += total * (0.76 - 0.16 * pMix) * weight;
    out.b += total * (1.06 + 0.08 * pMix) * weight;
    if (probSpark > 0.38 && total < 0.72) out.hint = 1;
  }

  // Infinitesimally tiny nuclear beacon dead center — lingers solitary in screen space across the vast empty void!
  const screenR2 = nx * nx + ny * ny;
  if (screenR2 < 0.018) {
    const pulse = 0.88 + 0.14 * Math.sin(tSec * 4.5);
    const pinSig = 0.00024 + smoothstep(9.50, 9.72, z) * 0.00038;
    const pin = Math.exp(-screenR2 / pinSig) * 1.15 * pulse;
    out.r += pin * 1.08 * weight;
    out.g += pin * 0.62 * weight;
    out.b += pin * 0.36 * weight;
  }
}

// ============================================================================
// STAGE 7 (z = 7.0): CARBON-12 ATOMIC NUCLEUS (10^-15 m)
// Reached after crossing the vast empty interior of the atom:
// Exact 12 nucleons — 6 crimson-gold Protons & 6 silver-blue Neutrons — in a tight 3D cluster!
// ============================================================================
const CARBON12_NUCLEONS: ReadonlyArray<{ x: number; y: number; z: number; proton: boolean; ph: number }> = [
  // Exact Carbon-12: 6 protons (true) + 6 neutrons (false) packed in a 3-alpha-cluster 3D geometry
  { x: 0.0, y: 0.06, z: 0.05, proton: true, ph: 0.2 },
  { x: 0.09, y: 0.04, z: 0.02, proton: false, ph: 1.1 },
  { x: -0.09, y: 0.05, z: 0.03, proton: false, ph: 2.0 },
  { x: 0.04, y: -0.05, z: 0.08, proton: true, ph: 2.9 },
  { x: -0.05, y: -0.06, z: 0.07, proton: false, ph: 3.7 },
  { x: 0.0, y: 0.14, z: -0.02, proton: false, ph: 4.5 },
  { x: 0.12, y: -0.06, z: -0.03, proton: true, ph: 5.2 },
  { x: -0.12, y: -0.05, z: -0.02, proton: true, ph: 0.8 },
  { x: 0.05, y: 0.05, z: -0.09, proton: true, ph: 1.9 },
  { x: -0.06, y: 0.04, z: -0.09, proton: true, ph: 3.1 },
  { x: 0.0, y: -0.12, z: -0.04, proton: false, ph: 4.2 },
  { x: 0.01, y: -0.01, z: -0.02, proton: false, ph: 5.6 },
];

function evalCarbonNucleus(
  nx: number,
  ny: number,
  scale: number,
  tSec: number,
  idx: number,
  weight: number,
  out: ColorAcc
): void {
  const ax = nx / scale;
  const ay = ny / scale;
  const r2 = ax * ax + ay * ay;
  if (r2 > 0.65 * 0.65) return;

  const r = Math.sqrt(r2);

  // Faint strong-nuclear-force gluon field shimmer hugging the nucleus
  const strongHalo = Math.exp(-(r2) / 0.045) * 0.42;
  const qFlicker = hash2(Math.floor(ax * 62) + (idx & 7) * 19.1, Math.floor(ay * 62) + (idx & 7) * 9.3);
  const vacuumSpark = r > 0.18 && qFlicker > 0.955 ? (qFlicker - 0.955) * 14.0 * Math.exp(-r * 3.2) : 0;

  out.r += (strongHalo * 0.92 + vacuumSpark * 0.65) * weight;
  out.g += (strongHalo * 0.42 + vacuumSpark * 0.78) * weight;
  out.b += (strongHalo * 0.36 + vacuumSpark * 1.0) * weight;
  if (vacuumSpark > 0.16) out.hint = 1;

  // Depth-sorted 3D rendering of all 12 nucleons (frontmost visible nucleon wins per pixel!)
  const rotY = tSec * 0.72;
  const rotX = 0.34 + Math.sin(tSec * 0.45) * 0.12;
  const cY = Math.cos(rotY);
  const sY = Math.sin(rotY);
  const cX = Math.cos(rotX);
  const sX = Math.sin(rotX);

  const nucR = 0.088;
  const nucR2 = nucR * nucR;

  let bestZ = -1e9;
  let hitShade = 0;
  let hitProton = false;

  for (let i = 0; i < CARBON12_NUCLEONS.length; i++) {
    const n = CARBON12_NUCLEONS[i];
    // Subtle quantum zero-point tremor
    const jx = Math.sin(tSec * 15.0 + n.ph) * 0.006;
    const jy = Math.cos(tSec * 17.0 + n.ph * 1.3) * 0.006;
    const x1 = n.x * cY - n.z * sY + jx;
    const z1 = n.x * sY + n.z * cY;
    const y2 = n.y * cX - z1 * sX + jy;
    const z2 = n.y * sX + z1 * cX;

    const dx = ax - x1;
    const dy = ay - y2;
    const d2 = dx * dx + dy * dy;
    if (d2 < nucR2) {
      const nz = Math.sqrt(Math.max(0, nucR2 - d2));
      const surfZ = z2 + nz;
      if (surfZ > bestZ) {
        bestZ = surfZ;
        const nzn = nz / nucR;
        const spec = Math.pow(Math.max(0, (-dx / nucR) * 0.48 + (dy / nucR) * 0.48 + nzn * 0.74), 3.2);
        const depthAtten = 0.72 + 0.28 * Math.max(-1, Math.min(1, z2 * 5.0));
        hitShade = (0.28 + 0.76 * nzn + spec * 0.58) * depthAtten;
        hitProton = n.proton;
      }
    }
  }

  if (bestZ > -1e8) {
    if (hitProton) {
      // Protons (p+): incandescent crimson-amber
      out.r = (out.r * 0.25 + hitShade * 1.08 * weight);
      out.g = (out.g * 0.25 + hitShade * 0.42 * weight);
      out.b = (out.b * 0.25 + hitShade * 0.24 * weight);
    } else {
      // Neutrons (n0): cool luminous silver-sapphire
      out.r = (out.r * 0.25 + hitShade * 0.64 * weight);
      out.g = (out.g * 0.25 + hitShade * 0.84 * weight);
      out.b = (out.b * 0.25 + hitShade * 1.06 * weight);
    }
  }
}

/**
 * Renders a single 280x126 pure 7-bit ASCII frame of Channel 6 (Unhurried Botanical Cosmic Zoom):
 *   0.0 Milky Way (panning to Orion-Cygnus Spur, ~26,000 ly out)
 *   1.0 Solar System (8 planets, Asteroid Belt, Keplerian orbits, Earth + Moon)
 *   2.0 Planet Earth (continents, clouds parting over equatorial rainforest, Rayleigh limb)
 *   3.0 Rainforest Canopy & Winding River (aerial tree crowns & sunlit emergent tree)
 *   4.0 Sunlit Botanical Leaf & Venation (midrib, curved lateral veins, reticulate mesh)
 *   5.0 Leaf Epidermis & Stomata (jigsaw pavement cells & open guard-cell stoma)
 *   6.0 Eukaryotic Plant Cell (cellulose wall, central vacuole, chloroplasts with grana, nucleus)
 *   7.0 Right-Handed B-DNA (accurate asymmetric major/minor grooves, 10.5 bp/turn)
 *   8.0 Molecular Nucleobase Ring (120-deg sp2 carbon-nitrogen ring with double bonds)
 *   9.0 Quantum Carbon-12 Electron Cloud (1s/2s/2p |psi|^2 probability density)
 *   9.5 Vast Empty Interior of the Atom (99.9999999999999% empty space!)
 *  10.0 Carbon-12 Nucleus (exact 6 protons + 6 neutrons in 3D cluster)
 */
export function renderScaleZoomFrame(frameIndex: number): AsciiFrame {
  const idx = ((frameIndex % SZ_TOTAL_FRAMES) + SZ_TOTAL_FRAMES) % SZ_TOTAL_FRAMES;
  const tSec = idx / SZ_BASE_FPS;

  const cols = SZ_COLS;
  const rows = SZ_ROWS;
  const totalCells = cols * rows;
  const chars = new Uint8Array(totalCells);
  const rgb = new Uint8Array(totalCells * 3);
  chars.fill(32);

  // Poetic closed loop (frames 896..959): Carbon-12 nucleus shrinks into a solitary radiant seed
  // that blooms directly back into the barred core and spiral arms of the Milky Way (Macro = Micro!)
  const isMicroToMacro = idx >= 896;
  const loopU = isMicroToMacro ? (idx - 896) / (SZ_TOTAL_FRAMES - 1 - 896) : 0;

  const z = isMicroToMacro ? 0.0 : evalBreathingDepthZ(idx);

  let w0: number;
  let w1 = 0;
  let w2 = 0;
  let w3 = 0;
  let w4 = 0;
  let w5 = 0;
  let w6 = 0;
  let w7 = 0;
  let w8 = 0;
  let w9 = 0;
  let w10 = 0;

  let s0 = 1.0;
  let s10 = 1.45;
  let mwRot = tSec * 0.08;
  let seedBridge = 0;

  if (isMicroToMacro) {
    // 1. Nucleus recedes smoothly into a single radiant point dead center
    const shrink = smoothstep(0.0, 0.64, loopU);
    s10 = 1.54 * Math.pow(0.04, shrink);
    w10 = 1 - smoothstep(0.46, 0.70, loopU);

    // 2. Radiant golden singularity seed hands the glowing center from Nucleus -> Milky Way core
    seedBridge = Math.sin(smoothstep(0.28, 0.78, loopU) * Math.PI);

    // 3. Milky Way unfurls gracefully outward from that exact point, arriving at s0=1.0, rot=0.0 at frame 959 -> 0!
    const unfurl = smoothstep(0.36, 1.0, loopU);
    s0 = 0.07 + 0.93 * Math.pow(unfurl, 1.32);
    w0 = smoothstep(0.34, 0.66, loopU);
    mwRot = -(1 - unfurl) * 0.24;
  } else {
    w0 = stageWeight(z, 0.0, 0.70, 0.80);
    w1 = stageWeight(z, 1.0, 0.66, 0.72);
    w2 = stageWeight(z, 2.0, 0.66, 0.72);
    w3 = stageWeight(z, 3.0, 0.66, 0.72);
    w4 = stageWeight(z, 4.0, 0.66, 0.72);
    w5 = stageWeight(z, 5.0, 0.66, 0.72);
    w6 = stageWeight(z, 6.0, 0.66, 0.72);
    w7 = stageWeight(z, 7.0, 0.66, 0.72);
    w8 = stageWeight(z, 8.0, 0.66, 0.72);
    // Keep w9 alive through the breathless empty-void gasp (z = 9.48..9.66) so the solitary nuclear pinpoint shines!
    w9 = stageWeight(z, 9.0, 0.66, 0.86);
    // Nucleus blooms dramatically right out of the solitary pinpoint between z = 9.60 and 10.00!
    w10 = smoothstep(9.58, 9.86, z);
    s0 = Math.pow(STAGE_SCALE_BASE, z - 0.0);
    const nucBloom = smoothstep(9.60, 10.0, z);
    s10 = (0.08 + 1.37 * Math.pow(nucBloom, 1.85)) * (1 + Math.max(0, z - 10.0) * 1.1);
  }

  const s1 = Math.pow(STAGE_SCALE_BASE, z - 1.0);
  const s2 = Math.pow(STAGE_SCALE_BASE, z - 2.0);
  const s3 = Math.pow(STAGE_SCALE_BASE, z - 3.0);
  const s4 = Math.pow(STAGE_SCALE_BASE, z - 4.0);
  const s5 = Math.pow(STAGE_SCALE_BASE, z - 5.0);
  const s6 = Math.pow(STAGE_SCALE_BASE, z - 6.0);
  const s7 = Math.pow(STAGE_SCALE_BASE, z - 7.0);
  const s8 = Math.pow(STAGE_SCALE_BASE, z - 8.0);
  const s9 = Math.pow(STAGE_SCALE_BASE, z - 9.0);

  // Ultra-faint quantum vacuum micro-glints during the empty-void gasp (z ~ 9.46..9.72) so the abyss feels vast & alive
  const voidAbyss = isMicroToMacro ? 0 : smoothstep(9.40, 9.52, z) * (1 - smoothstep(9.64, 9.78, z));

  const aspectPhysical = cols / (rows * CELL_ASPECT);
  const acc: ColorAcc = { r: 0, g: 0, b: 0, hint: 0 };

  for (let row = 0; row < rows; row++) {
    const ny = 1 - ((row + 0.5) / rows) * 2;
    const rowOff = row * cols;

    for (let col = 0; col < cols; col++) {
      const nx = (((col + 0.5) / cols) * 2 - 1) * aspectPhysical;

      acc.r = 0;
      acc.g = 0;
      acc.b = 0;
      acc.hint = 0;

      if (w0 > 0.008) evalMilkyWay(nx, ny, s0, z, mwRot, w0, acc);
      if (w1 > 0.008) evalSolarSystem(nx, ny, s1, z, tSec, w1, acc);
      if (w2 > 0.008) evalEarth(nx, ny, s2, z, tSec, w2, acc);
      if (w3 > 0.008) evalRainforest(nx, ny, s3, tSec, w3, acc);
      if (w4 > 0.008) evalBotanicalLeaf(nx, ny, s4, tSec, w4, acc);
      if (w5 > 0.008) evalLeafEpidermis(nx, ny, s5, tSec, w5, acc);
      if (w6 > 0.008) evalPlantCell(nx, ny, s6, tSec, w6, acc);
      if (w7 > 0.008) evalDnaHelix(nx, ny, s7, tSec, w7, acc);
      if (w8 > 0.008) evalMolecule(nx, ny, s8, tSec, w8, acc);
      if (w9 > 0.008) evalElectronCloud(nx, ny, s9, z, tSec, idx, w9, acc);
      if (w10 > 0.008) evalCarbonNucleus(nx, ny, s10, tSec, idx, w10, acc);

      if (voidAbyss > 0.02) {
        const qv = hash2(col * 1.7 + (idx >> 1) * 13.7, row * 2.3 + (idx >> 1) * 7.1);
        if (qv > 0.9985) {
          const fl = ((qv - 0.9985) / 0.0015) * 0.42 * voidAbyss;
          acc.r += fl * 0.55;
          acc.g += fl * 0.78;
          acc.b += fl * 1.05;
          acc.hint = 1;
        }
      }

      if (seedBridge > 0.02) {
        const sr2 = nx * nx + ny * ny;
        if (sr2 < 0.06) {
          const glow = Math.exp(-sr2 / 0.0022) * 1.35 * seedBridge;
          acc.r += glow * 1.08;
          acc.g += glow * 0.88;
          acc.b += glow * 0.62;
        }
      }

      const rr = acc.r;
      const gg = acc.g;
      const bb = acc.b;
      const rawLum = rr * 0.28 + gg * 0.58 + bb * 0.14;
      if (rawLum < 0.036) continue;

      const tmR = rr / (1 + rr * 0.58);
      const tmG = gg / (1 + gg * 0.58);
      const tmB = bb / (1 + bb * 0.58);
      const mappedLum = Math.min(1, tmR * 0.28 + tmG * 0.58 + tmB * 0.14);
      if (mappedLum < 0.04) continue;

      let code: number;
      if (acc.hint === 1 && mappedLum < 0.65) {
        code = mappedLum > 0.40 ? 42 : mappedLum > 0.22 ? 43 : 46; // '*' / '+' / '.'
      } else if (acc.hint === 2 && mappedLum < 0.45) {
        code = mappedLum > 0.24 ? 126 : 45; // '~' / '-'
      } else if (acc.hint === 3 && mappedLum < 0.52) {
        code = mappedLum > 0.30 ? 61 : 45; // '=' / '-'
      } else {
        const rampIdx = Math.min(RAMP_LEN - 1, Math.max(1, Math.floor(mappedLum * (RAMP_LEN - 1) + 0.3)));
        code = SHADE_RAMP.charCodeAt(rampIdx);
      }

      const i = rowOff + col;
      chars[i] = code;
      const p3 = i * 3;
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

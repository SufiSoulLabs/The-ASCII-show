import { CELL_ASPECT, type AsciiFrame } from './asciiFrames';

export const BH_COLS = 280;
export const BH_ROWS = 126;
export const BH_BASE_FPS = 30;
export const BH_TOTAL_FRAMES = 300; // 10.0s inexorable gravitational plunge into absolute zero

// Perceptually smooth pure 7-bit ASCII luminance ramp (engraving-grade clarity)
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
const RAMP_LEN = SHADE_RAMP.length;

// Directional stroke glyphs for swirling accretion plasma & lensed photon arcs
const FLOW_HORIZ = '-=~=';
const FLOW_DIAG_POS = '/,/=';
const FLOW_DIAG_NEG = '\\`\\=';
const FLOW_VERT = '|:|I';

const TAU = Math.PI * 2;
const SCHWARZSCHILD_R = 1.0;
const HORIZON_R2 = 1.04 * 1.04;
const PHOTON_SPHERE_R = 1.5;
const DISK_INNER = 2.42;
const DISK_OUTER = 9.4;
const ESCAPE_R2 = 22.0 * 22.0;

// Deterministic hash for stars & plasma micro-structure
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Smooth periodic 2D value noise (periodic in angle over TAU)
function periodicDiskNoise(r: number, theta: number, freqTheta: number, radialScale: number, seed: number): number {
  const a = ((theta % TAU) + TAU) % TAU;
  const u = (a / TAU) * freqTheta;
  const v = r * radialScale + seed;

  const iu = Math.floor(u);
  const iv = Math.floor(v);
  const fu = u - iu;
  const fv = v - iv;
  const su = fu * fu * (3 - 2 * fu);
  const sv = fv * fv * (3 - 2 * fv);

  const iu0 = ((iu % freqTheta) + freqTheta) % freqTheta;
  const iu1 = (iu0 + 1) % freqTheta;

  const n00 = hash2(iu0 + seed * 13.7, iv);
  const n10 = hash2(iu1 + seed * 13.7, iv);
  const n01 = hash2(iu0 + seed * 13.7, iv + 1);
  const n11 = hash2(iu1 + seed * 13.7, iv + 1);

  const nx0 = n00 + (n10 - n00) * su;
  const nx1 = n01 + (n11 - n01) * su;
  return nx0 + (nx1 - nx0) * sv;
}

interface DiskSample {
  r: number;
  g: number;
  b: number;
  alpha: number;
  lum: number;
}

/**
 * Evaluates swirling incandescent plasma on the relativistic equatorial accretion disk.
 * Uses integer harmonic winding + dual-phase Keplerian shear so inner rings whip rapidly
 * while outer dust streams drift smoothly, looping seamlessly across uLoop = 0 === 1.
 */
function sampleAccretionDisk(
  x: number,
  z: number,
  r: number,
  rayDx: number,
  rayDz: number,
  uLoop: number,
  out: DiskSample
): void {
  if (r <= DISK_INNER || r >= DISK_OUTER) {
    out.alpha = 0;
    return;
  }

  const normR = (r - DISK_INNER) / (DISK_OUTER - DISK_INNER);

  const innerFade = Math.min(1, (r - DISK_INNER) / 0.44);
  const innerSmooth = innerFade * innerFade * (3 - 2 * innerFade);
  const outerFade = Math.max(0, 1 - normR);
  const outerSmooth = Math.pow(outerFade, 1.32);
  const radialProfile = innerSmooth * outerSmooth;
  if (radialProfile <= 0.002) {
    out.alpha = 0;
    return;
  }

  const theta = Math.atan2(z, x);
  const spiralTwist = Math.log(r / DISK_INNER + 0.32) * 4.6;

  const thInner = theta + spiralTwist * 1.15 + uLoop * TAU * 4;
  const thMid = theta + spiralTwist * 0.92 + uLoop * TAU * 2;
  const thOuter = theta + spiralTwist * 0.70 + uLoop * TAU * 1;

  const phA = uLoop;
  const phB = (uLoop + 0.5) % 1;
  const wA = Math.sin(phA * Math.PI);
  const wA2 = wA * wA;
  const wB2 = 1 - wA2;
  const omega = 2.1 * Math.pow(DISK_INNER / r, 1.12);
  const shearA = periodicDiskNoise(r, theta + spiralTwist + omega * phA * TAU, 16, 2.2, 1.7);
  const shearB = periodicDiskNoise(r, theta + spiralTwist + omega * phB * TAU, 16, 2.2, 1.7);
  const microShear = shearA * wA2 + shearB * wB2;

  const ringGrooves =
    0.64 +
    0.24 * Math.sin(r * 4.8 + Math.sin(thMid * 2) * 0.55) +
    0.14 * Math.cos(r * 10.2 + thInner);

  const fInner = periodicDiskNoise(r, thInner, 10, 1.4, 3.1);
  const fMid = periodicDiskNoise(r, thMid, 12, 1.8, 7.4);
  const fOuter = periodicDiskNoise(r, thOuter, 8, 1.1, 11.2);

  const innerZone = Math.exp(-normR * 3.6);
  const outerZone = Math.min(1, normR * 1.3);
  const midZone = Math.max(0, 1 - innerZone * 0.65 - outerZone * 0.45);
  const filamentRaw =
    (fInner * innerZone + fMid * midZone + fOuter * outerZone) / (innerZone + midZone + outerZone);

  const filament = Math.max(0.14, Math.min(1.55, (filamentRaw * 0.62 + microShear * 0.38) * 1.42 * ringGrooves));
  const innerHotBand = Math.exp(-Math.pow((r - (DISK_INNER + 0.52)) / 0.58, 2)) * (0.82 + 0.48 * fInner);

  // Relativistic orbital velocity (clockwise in XZ viewed from +Y)
  const invR = 1 / r;
  const tx = z * invR;
  const tz = -x * invR;
  const towardCam = -(tx * rayDx + tz * rayDz);
  const beta = Math.min(0.42, 0.68 / Math.sqrt(r));
  const dopplerRaw = 1 + beta * towardCam * 0.96;
  const dopplerBoost = Math.pow(Math.max(0.58, dopplerRaw), 1.55);

  const baseTemp = Math.pow(1 - normR, 0.68) * 0.86 + innerHotBand * 0.52 + (filament - 0.55) * 0.22;
  const temp = Math.max(0.08, Math.min(1.48, baseTemp * (0.78 + 0.34 * dopplerRaw)));

  const intensity = radialProfile * (0.48 + 1.02 * filament + innerHotBand * 1.05) * dopplerBoost;
  const alpha = Math.min(0.97, radialProfile * (0.56 + 0.68 * filament + innerHotBand * 0.60));

  let cr: number;
  let cg: number;
  let cb: number;
  if (temp < 0.34) {
    const t = temp / 0.34;
    cr = 0.54 + 0.40 * t;
    cg = 0.16 + 0.25 * t;
    cb = 0.05 + 0.08 * t;
  } else if (temp < 0.76) {
    const t = (temp - 0.34) / 0.42;
    cr = 0.94 + 0.06 * t;
    cg = 0.41 + 0.43 * t;
    cb = 0.13 + 0.35 * t;
  } else {
    const t = Math.min(1, (temp - 0.76) / 0.48);
    cr = 1.0;
    cg = 0.84 + 0.15 * t;
    cb = 0.48 + 0.49 * t;
  }

  if (towardCam > 0.22 && temp > 0.82) {
    const blueShift = (towardCam - 0.22) * 0.20;
    cb = Math.min(1.0, cb + blueShift);
    cg = Math.min(1.0, cg + blueShift * 0.42);
  }

  out.r = cr * intensity;
  out.g = cg * intensity;
  out.b = cb * intensity;
  out.alpha = alpha;
  out.lum = intensity;
}

/**
 * Samples the gravitationally lensed deep-space starfield using the final deflected ray direction.
 */
function sampleStarfield(dx: number, dy: number, dz: number, outRgb: Float32Array): void {
  const phi = Math.atan2(dz, dx);
  const theta = Math.asin(Math.max(-1, Math.min(1, dy)));

  let starLum = 0;
  let sr = 0.84;
  let sg = 0.89;
  let sb = 0.98;

  const u1 = (phi + Math.PI) * 32.0;
  const v1 = (theta + Math.PI * 0.5) * 32.0;
  const cu1 = Math.floor(u1);
  const cv1 = Math.floor(v1);
  const h1 = hash2(cu1 * 1.31 + 17.0, cv1 * 2.17 + 31.0);
  if (h1 > 0.954) {
    const fx = u1 - cu1 - (0.2 + 0.6 * hash2(cu1, cv1 + 5.1));
    const fy = v1 - cv1 - (0.2 + 0.6 * hash2(cu1 + 9.3, cv1));
    const d2 = fx * fx + fy * fy;
    if (d2 < 0.042) {
      const mag = (h1 - 0.954) / 0.046;
      starLum = (1 - d2 / 0.042) * (0.26 + 0.72 * mag);
      const tint = hash2(cu1 + 41.2, cv1 + 19.8);
      if (tint < 0.30) {
        sr = 1.0;
        sg = 0.84;
        sb = 0.64;
      } else if (tint > 0.66) {
        sr = 0.72;
        sg = 0.86;
        sb = 1.0;
      }
    }
  }

  if (starLum < 0.05) {
    const u2 = (phi + Math.PI) * 62.0;
    const v2 = (theta + Math.PI * 0.5) * 62.0;
    const cu2 = Math.floor(u2);
    const cv2 = Math.floor(v2);
    const h2 = hash2(cu2 * 3.13 + 73.0, cv2 * 1.91 + 11.0);
    if (h2 > 0.976) {
      const fx = u2 - cu2 - 0.5;
      const fy = v2 - cv2 - 0.5;
      const d2 = fx * fx + fy * fy;
      if (d2 < 0.05) {
        starLum = (1 - d2 / 0.05) * 0.34;
      }
    }
  }

  outRgb[0] = starLum * sr;
  outRgb[1] = starLum * sg;
  outRgb[2] = starLum * sb;
}

interface RayResult {
  r: number;
  g: number;
  b: number;
  lum: number;
  swallowed: boolean;
  photonGlow: number;
  diskHit: boolean;
  jetGlow: number;
}

const _diskSample: DiskSample = { r: 0, g: 0, b: 0, alpha: 0, lum: 0 };
const _starTmp = new Float32Array(3);

/**
 * Brief early relativistic polar synchrotron shimmer during distant approach,
 * subsiding cleanly as the viewer plunges past the accretion disk toward the horizon.
 */
function getJetState(uLoop: number): { power: number; reach: number; surge: number } {
  const rise = smoothstep(0.05, 0.16, uLoop);
  const fall = 1 - smoothstep(0.30, 0.44, uLoop);
  const power = rise * fall * 0.82;
  const reach = 1.6 + 11.5 * smoothstep(0.06, 0.22, uLoop);
  const surge = Math.exp(-Math.pow((uLoop - 0.18) / 0.06, 2)) * 0.75;
  return { power, reach, surge };
}

/**
 * Integrates a 3D Schwarzschild null geodesic from the camera using exact GR acceleration:
 *   d²r/dλ² = -(3/2) * Rs * h² * r / |r|^5
 * As camDist falls from 14.6 down toward 2.35, the event horizon shadow naturally expands
 * via true curved-spacetime capture until it swallows the entire viewport.
 */
function traceBlackHoleRay(
  camX: number,
  camY: number,
  camZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  uLoop: number,
  jetPower: number,
  jetReach: number,
  jetSurge: number,
  out: RayResult
): void {
  let px = camX;
  let py = camY;
  let pz = camZ;
  let vx = dirX;
  let vy = dirY;
  let vz = dirZ;

  const lx = py * vz - pz * vy;
  const ly = pz * vx - px * vz;
  const lz = px * vy - py * vx;
  const h2 = lx * lx + ly * ly + lz * lz;
  const gravK = -1.5 * SCHWARZSCHILD_R * h2;

  let accR = 0;
  let accG = 0;
  let accB = 0;
  let jetLumAcc = 0;
  let transmittance = 1.0;
  let minR = 1e9;
  let swallowed = false;
  let diskHit = false;

  const MAX_STEPS = 66;
  for (let step = 0; step < MAX_STEPS; step++) {
    const r2 = px * px + py * py + pz * pz;
    if (r2 <= HORIZON_R2) {
      swallowed = true;
      break;
    }
    if (r2 > ESCAPE_R2 && step > 5) {
      break;
    }

    const r = Math.sqrt(r2);
    if (r < minR) minR = r;

    const dt = r < 2.2 ? 0.065 + (r - 1.0) * 0.055 : Math.min(0.85, r * 0.115);

    const k0 = gravK / (r2 * r2 * r);
    const halfDt = 0.5 * dt;
    const hvx = vx + px * k0 * halfDt;
    const hvy = vy + py * k0 * halfDt;
    const hvz = vz + pz * k0 * halfDt;

    const nx = px + hvx * dt;
    const ny = py + hvy * dt;
    const nz = pz + hvz * dt;

    // Equatorial accretion disk plane crossing (y = 0)
    if ((py > 0 && ny <= 0) || (py < 0 && ny >= 0)) {
      const denom = py - ny;
      const frac = denom !== 0 ? py / denom : 0.5;
      const cx = px + (nx - px) * frac;
      const cz = pz + (nz - pz) * frac;
      const cr = Math.sqrt(cx * cx + cz * cz);

      if (cr > DISK_INNER && cr < DISK_OUTER) {
        const vLen = Math.sqrt(hvx * hvx + hvy * hvy + hvz * hvz) || 1;
        sampleAccretionDisk(cx, cz, cr, hvx / vLen, hvz / vLen, uLoop, _diskSample);
        if (_diskSample.alpha > 0.002) {
          diskHit = true;
          const boost = 1 + jetSurge * 0.20 * Math.exp(-Math.max(0, cr - DISK_INNER) * 0.65);
          accR += _diskSample.r * boost * transmittance;
          accG += _diskSample.g * boost * transmittance;
          accB += _diskSample.b * (boost + jetSurge * 0.09) * transmittance;
          transmittance *= 1 - _diskSample.alpha * 0.88;
          if (transmittance < 0.03) break;
        }
      }
    }

    // Relativistic Blandford-Znajek Polar Jets (active during distant pull)
    if (jetPower > 0.005) {
      const absY = Math.abs(ny);
      if (absY > 1.24 && absY < jetReach) {
        const rho2 = nx * nx + nz * nz;
        const yOff = absY - 1.24;
        const nozzleR = 0.17 + 0.056 * Math.pow(yOff, 1.12);
        const outerSheathR = nozzleR * 2.55;

        if (rho2 < outerSheathR * outerSheathR) {
          const rho = Math.sqrt(rho2);
          const baseFade = smoothstep(1.24, 1.95, absY);
          const tipFade = 1 - smoothstep(jetReach - 1.85, jetReach, absY);
          const axialAtten = Math.exp(-yOff * 0.095);

          const core = Math.exp(-(rho * rho) / (nozzleR * nozzleR * 0.42));
          const sheath = Math.exp(-(rho * rho) / (nozzleR * nozzleR * 2.15));

          const phiJet = Math.atan2(nz, nx);
          const flowPhase = absY * 1.45 - uLoop * 36.0;
          const helixA = 0.5 + 0.5 * Math.sin(phiJet * 2.0 - absY * 1.65 + uLoop * 24.0);
          const helixB = 0.5 + 0.5 * Math.cos(phiJet * 1.0 + absY * 2.30 - uLoop * 18.0);
          const knots = 0.66 + 0.34 * Math.sin(flowPhase) * (0.6 + 0.4 * Math.cos(absY * 0.72 - uLoop * 16.0));

          const density =
            jetPower *
            baseFade *
            tipFade *
            axialAtten *
            (core * (1.28 + 0.42 * knots + jetSurge * 0.45) + sheath * (0.28 + 0.42 * helixA * helixB) * knots);

          if (density > 0.002) {
            const stepEmit = density * dt * 0.92 * transmittance;
            const coreMix = Math.min(1, core * 1.35 + jetSurge * 0.25);
            const jr = 0.18 + 0.80 * coreMix;
            const jg = 0.52 + 0.46 * coreMix;
            const jb = 1.0;

            accR += stepEmit * jr;
            accG += stepEmit * jg;
            accB += stepEmit * jb;
            jetLumAcc += stepEmit;
          }
        }
      }
    }

    // Subtle glowing plasma corona grazing the inner equatorial disk
    if (r > 1.85 && r < 6.4 && Math.abs(ny) < 0.30) {
      const hFall = Math.exp(-(ny * ny) * 30.0);
      const rFall = Math.exp(-Math.pow((r - 3.0) / 2.0, 2));
      const haze = hFall * rFall * dt * 0.036 * transmittance;
      if (haze > 0.0005) {
        accR += haze * 1.18;
        accG += haze * 0.68;
        accB += haze * 0.28;
      }
    }

    const nr2 = nx * nx + ny * ny + nz * nz;
    if (nr2 <= HORIZON_R2) {
      swallowed = true;
      break;
    }
    const nr = Math.sqrt(nr2);
    const k1 = gravK / (nr2 * nr2 * nr);
    vx = hvx + nx * k1 * halfDt;
    vy = hvy + ny * k1 * halfDt;
    vz = hvz + nz * k1 * halfDt;

    px = nx;
    py = ny;
    pz = nz;
  }

  // Razor-thin incandescent photon ring hugging the entire circular event horizon shadow
  let photonGlow = 0;
  if (!swallowed && minR < 2.2) {
    const distFromPhoton = Math.max(0, minR - PHOTON_SPHERE_R);
    photonGlow = Math.exp(-distFromPhoton * 13.5) * (1.85 + jetSurge * 0.45);
    const asym = Math.max(0.72, 1.0 - dirX * 0.55);
    const pg = photonGlow * asym * (0.40 + 0.60 * transmittance);
    accR += pg * (1.24 - jetPower * 0.08);
    accG += pg * (0.94 + jetPower * 0.04);
    accB += pg * (0.64 + jetPower * 0.32);
  }

  // Deflected background stars (only for rays that escaped the event horizon)
  if (!swallowed && transmittance > 0.04) {
    const vLen = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    sampleStarfield(vx / vLen, vy / vLen, vz / vLen, _starTmp);
    accR += _starTmp[0] * transmittance;
    accG += _starTmp[1] * transmittance;
    accB += _starTmp[2] * transmittance;
  }

  out.r = accR;
  out.g = accG;
  out.b = accB;
  out.lum = accR * 0.30 + accG * 0.56 + accB * 0.14;
  out.swallowed = swallowed;
  out.photonGlow = photonGlow;
  out.diskHit = diskHit;
  out.jetGlow = jetLumAcc;
}

// Filmic ACES tone mapping so incandescent cores stay crisp ivory without neon clipping
function tonemapChannel(x: number): number {
  const a = 2.51;
  const b = 0.03;
  const c = 2.43;
  const d = 0.59;
  const e = 0.14;
  const v = (x * (a * x + b)) / (x * (c * x + d) + e);
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Adds faint radial infalling star-dust & plasma streaks rushing outward past the viewer
 * to convey unmistakable forward gravitational pull as you fall into the black hole.
 */
function sampleInfallStreaks(
  px: number,
  py: number,
  uLoop: number,
  pullStrength: number
): number {
  if (pullStrength <= 0.01) return 0;
  const r = Math.sqrt(px * px + py * py);
  if (r < 0.22) return 0;

  const ang = Math.atan2(py, px);
  const sectorCount = 54;
  const sectorF = ((ang + Math.PI) / TAU) * sectorCount;
  const sector = Math.floor(sectorF);
  const sFrac = sectorF - sector - 0.5;
  const angDist = Math.abs(sFrac);
  if (angDist > 0.16) return 0;

  const seed = hash2(sector * 3.71 + 19.3, 7.13);
  if (seed < 0.52) return 0;

  // Particles accelerate radially outward across the viewport as the viewer plunges inward
  const logR = Math.log(r + 0.08);
  const speed = 4.6 + seed * 3.8;
  const flow = logR * 1.45 - uLoop * speed + seed * 11.0;
  const band = flow - Math.floor(flow);
  const streakLen = 0.10 + pullStrength * 0.22;
  if (band > streakLen) return 0;

  const along = 1 - band / streakLen;
  const across = 1 - angDist / 0.16;
  const radialFade = smoothstep(0.24, 0.56, r);
  return pullStrength * radialFade * along * along * across * (0.28 + 0.45 * (seed - 0.52));
}

/**
 * Inside the event horizon (u = 0.72..0.855): the last trapped photons of the external
 * universe collapse inward into a shrinking, dimming crimson-ash ring and radial threads
 * until pinching to a single vanishing speck and extinguishing into absolute zero.
 */
function renderSingularityCollapseFrame(uLoop: number, cols: number, rows: number): AsciiFrame {
  const totalCells = cols * rows;
  const chars = new Uint8Array(totalCells);
  const rgb = new Uint8Array(totalCells * 3);
  chars.fill(32);

  // c goes 0.0 -> 1.0 across u = 0.740..0.855
  const c = Math.max(0, Math.min(1, (uLoop - 0.74) / 0.115));
  if (c >= 1) {
    return { chars, rgb, cols, rows, phase: 'The Ember', weight: 1 };
  }

  const aspectPhysical = cols / (rows * CELL_ASPECT);
  // Ring sweeps smoothly inward from outside the viewport edges down to exact singularity (0, 0)
  const collapseEase = Math.pow(1 - c, 2.0);
  const ringR = 1.22 * collapseEase;
  const ringThick = 0.012 + 0.058 * collapseEase;
  const twist = c * 3.8;

  // Smooth emergence from the darkened rim, draining smoothly to absolute zero with a final dying speck
  const emerge = smoothstep(0.0, 0.16, c);
  const baseFade = emerge * Math.pow(1 - c, 1.32);
  const pinFade = smoothstep(0.70, 0.91, c) * (1 - smoothstep(0.91, 0.995, c));

  for (let row = 0; row < rows; row++) {
    const ny = 1 - ((row + 0.5) / rows) * 2;
    const rowOff = row * cols;

    for (let col = 0; col < cols; col++) {
      const nx = (((col + 0.5) / cols) * 2 - 1) * aspectPhysical;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const ang = Math.atan2(ny, nx);

      let lum = 0;
      let isThread = false;

      // 1. Collapsing ring of the swallowed sky
      if (ringR > 0.018) {
        const dRing = Math.abs(dist - ringR);
        if (dRing < ringThick * 3.2) {
          const band = Math.exp(-(dRing * dRing) / (ringThick * ringThick));
          const clumps =
            0.55 +
            0.30 * Math.sin(ang * 5.0 + twist) +
            0.18 * Math.cos(ang * 11.0 - twist * 1.7);
          lum += band * clumps * baseFade * 0.92;
        }
      }

      // 2. Spaghettified radial photon threads pulled into the shrinking point
      if (dist > ringR * 0.65 && dist < ringR * 2.4 + 0.14 && c < 0.94) {
        const raySector = ((ang + twist * 0.18 + Math.PI) / TAU) * 44;
        const si = Math.floor(raySector);
        const sf = Math.abs(raySector - si - 0.5);
        const h = hash2(si * 5.3 + 11.1, 23.7);
        if (h > 0.58 && sf < 0.12) {
          const radialEnv = Math.exp(-Math.max(0, dist - ringR) / (0.18 * collapseEase + 0.04));
          const thread = (1 - sf / 0.12) * radialEnv * baseFade * (0.28 + 0.42 * (h - 0.58));
          if (thread > lum) isThread = true;
          lum += thread * 0.65;
        }
      }

      // 3. Final dying singularity speck at dead center (0, 0) before vanishing to 0
      const pinRadius = 0.016 + 0.036 * (1 - c);
      if (dist < pinRadius * 2.5) {
        const core = Math.exp(-(dist * dist) / (pinRadius * pinRadius * 0.55));
        lum += core * (pinFade * 0.95 + (1 - c) * 0.12 * smoothstep(0.60, 0.85, c));
      }

      if (lum < 0.045) continue;

      const clamped = Math.min(1, lum);
      // Gravitational redshift dying palette: faint amber-crimson -> cold ash -> zero
      const ashMix = smoothstep(0.55, 0.96, c);
      const rCol = clamped * (0.96 - 0.34 * ashMix);
      const gCol = clamped * (0.38 + 0.20 * ashMix - 0.18 * (1 - ashMix) * c);
      const bCol = clamped * (0.16 + 0.44 * ashMix);

      const i = rowOff + col;
      let code: number;
      if (isThread && clamped < 0.42) {
        const normAng = ((ang % Math.PI) + Math.PI) % Math.PI;
        if (normAng < 0.38 || normAng > Math.PI - 0.38) {
          code = 45; // '-'
        } else if (normAng < 1.18) {
          code = 47; // '/'
        } else if (normAng < 1.96) {
          code = 124; // '|'
        } else {
          code = 92; // '\'
        }
      } else {
        const rampIdx = Math.min(RAMP_LEN - 1, Math.max(1, Math.floor(clamped * (RAMP_LEN - 1))));
        code = SHADE_RAMP.charCodeAt(rampIdx);
      }

      chars[i] = code;
      const p = i * 3;
      rgb[p] = Math.min(255, Math.round(rCol * 255));
      rgb[p + 1] = Math.min(255, Math.round(gCol * 255));
      rgb[p + 2] = Math.min(255, Math.round(bCol * 255));
    }
  }

  return { chars, rgb, cols, rows, phase: 'The Ember', weight: 1 };
}

/**
 * Renders a single 280x126 pure 7-bit ASCII frame of Channel 4 (The Black Hole):
 *   0.00..0.22 : Distant Gargantua begins pulling the viewer inward
 *   0.22..0.58 : Accelerating gravitational plunge past the blazing accretion disk & tidal roll
 *   0.58..0.74 : Event horizon shadow expands via true Schwarzschild capture, swallowing the sky
 *   0.74..0.855: Inside the horizon, trapped light collapses to a single vanishing speck
 *   0.855..0.955: Absolute zero — total pitch-black void & silence
 *   0.955..1.00 : Quiet fade-in back to distant orbit for a seamless loop
 */
export function renderBlackHoleFrame(frameIndex: number): AsciiFrame {
  const idx = ((frameIndex % BH_TOTAL_FRAMES) + BH_TOTAL_FRAMES) % BH_TOTAL_FRAMES;
  const uLoop = idx / BH_TOTAL_FRAMES;

  const cols = BH_COLS;
  const rows = BH_ROWS;
  const totalCells = cols * rows;

  // Act V: Absolute Zero — total void (instantaneous < 0.1ms frame!)
  if (uLoop >= 0.855 && uLoop < 0.955) {
    const chars = new Uint8Array(totalCells);
    chars.fill(32);
    return {
      chars,
      rgb: new Uint8Array(totalCells * 3),
      cols,
      rows,
      phase: 'The Ember',
      weight: 1,
    };
  }

  // Act IV: Inside the Event Horizon — last trapped universe collapses to a point & vanishes
  if (uLoop >= 0.74 && uLoop < 0.855) {
    return renderSingularityCollapseFrame(uLoop, cols, rows);
  }

  // Act VI (0.955..1.00): Quiet seamless emergence back at starting vantage
  const isRebirth = uLoop >= 0.955;
  const rebirthFade = isRebirth ? smoothstep(0.955, 0.998, uLoop) : 1.0;

  // Plunge progress p in [0, 1] across Acts I-III (0.00 -> 0.74)
  const p = isRebirth ? 0 : Math.min(1, uLoop / 0.74);
  const plungeEase = 0.30 * p + 0.70 * Math.pow(p, 1.9);

  // Exponential camera plunge from majestic distant orbit (14.6) right into horizon capture (2.42)
  const camDist = 14.6 * Math.pow(2.42 / 14.6, plungeEase);

  // Subtle camera elevation dip right into the swirling accretion disk plane + gentle spiral drag
  const camElev = 0.165 * (1 - 0.84 * smoothstep(0.18, 0.88, p));
  const camAz = 0.34 * smoothstep(0.08, 0.96, p) * Math.sin(p * Math.PI * 0.85);
  const camRoll = 0.14 + 0.42 * Math.pow(p, 1.65);

  // Subtle tidal tremor as the viewer approaches the photon sphere
  const tremorAmt = smoothstep(0.50, 0.94, p) * 0.014;
  const tremorX = tremorAmt * Math.sin(idx * 1.93);
  const tremorY = tremorAmt * Math.cos(idx * 2.47);

  const { power: jetPower, reach: jetReach, surge: jetSurge } = isRebirth
    ? { power: 0, reach: 1.5, surge: 0 }
    : getJetState(uLoop);

  const cosEl = Math.cos(camElev);
  const camX = camDist * cosEl * Math.sin(camAz);
  const camY = camDist * Math.sin(camElev);
  const camZ = camDist * cosEl * Math.cos(camAz);

  const fLen = Math.sqrt(camX * camX + camY * camY + camZ * camZ) || 1;
  const fwdX = -camX / fLen;
  const fwdY = -camY / fLen;
  const fwdZ = -camZ / fLen;

  let rgtX = -fwdZ;
  const rgtY = 0;
  let rgtZ = fwdX;
  const rLen = Math.sqrt(rgtX * rgtX + rgtZ * rgtZ) || 1;
  rgtX /= rLen;
  rgtZ /= rLen;

  const baseUpX = rgtY * fwdZ - rgtZ * fwdY;
  const baseUpY = rgtZ * fwdX - rgtX * fwdZ;
  const baseUpZ = rgtX * fwdY - rgtY * fwdX;

  const cRoll = Math.cos(camRoll);
  const sRoll = Math.sin(camRoll);
  const rightX = rgtX * cRoll + baseUpX * sRoll;
  const rightY = rgtY * cRoll + baseUpY * sRoll;
  const rightZ = rgtZ * cRoll + baseUpZ * sRoll;
  const upX = -rgtX * sRoll + baseUpX * cRoll;
  const upY = -rgtY * sRoll + baseUpY * cRoll;
  const upZ = -rgtZ * sRoll + baseUpZ * cRoll;

  // Relativistic wide-angle aberration as velocity climbs toward c
  const fovScaleY = 0.445 + 0.40 * Math.pow(p, 1.55);
  const aspectPhysical = cols / (rows * CELL_ASPECT);
  const fovScaleX = fovScaleY * aspectPhysical;

  // Gravitational redshift & horizon darkness choke during final plunge (u = 0.50 -> 0.74)
  const redshift = isRebirth ? 0 : smoothstep(0.48, 0.74, uLoop);
  const horizonFade = isRebirth ? rebirthFade : 1 - smoothstep(0.67, 0.74, uLoop) * 0.92;
  const streakPower = isRebirth ? 0 : smoothstep(0.20, 0.56, uLoop) * (1 - smoothstep(0.66, 0.74, uLoop));

  const chars = new Uint8Array(totalCells);
  const rgb = new Uint8Array(totalCells * 3);
  const lumBuf = new Float32Array(totalCells);
  const rBuf = new Float32Array(totalCells);
  const gBuf = new Float32Array(totalCells);
  const bBuf = new Float32Array(totalCells);
  const flagBuf = new Uint8Array(totalCells);

  const rayRes: RayResult = {
    r: 0,
    g: 0,
    b: 0,
    lum: 0,
    swallowed: false,
    photonGlow: 0,
    diskHit: false,
    jetGlow: 0,
  };

  // Pass 1: Trace primary Schwarzschild null geodesics per ASCII cell
  for (let row = 0; row < rows; row++) {
    const ndcY = 1 - ((row + 0.5) / rows) * 2;
    const sy = (ndcY + tremorY) * fovScaleY;
    const rowOff = row * cols;

    for (let col = 0; col < cols; col++) {
      const ndcX = ((col + 0.5) / cols) * 2 - 1;
      const sx = (ndcX + tremorX) * fovScaleX;

      let dx = fwdX + rightX * sx + upX * sy;
      let dy = fwdY + rightY * sx + upY * sy;
      let dz = fwdZ + rightZ * sx + upZ * sy;
      const dLen = Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx /= dLen;
      dy /= dLen;
      dz /= dLen;

      traceBlackHoleRay(camX, camY, camZ, dx, dy, dz, uLoop, jetPower, jetReach, jetSurge, rayRes);

      let rr = rayRes.r;
      let gg = rayRes.g;
      let bb = rayRes.b;

      // Infalling star-dust/plasma velocity streaks around the periphery (only outside the shadow)
      if (!rayRes.swallowed && streakPower > 0.01) {
        const streak = sampleInfallStreaks(ndcX * aspectPhysical, ndcY, uLoop, streakPower);
        if (streak > 0.005) {
          rr += streak * 1.05;
          gg += streak * 0.78;
          bb += streak * 0.52;
        }
      }

      const cellIdx = rowOff + col;
      rBuf[cellIdx] = rr;
      gBuf[cellIdx] = gg;
      bBuf[cellIdx] = bb;
      lumBuf[cellIdx] = rr * 0.30 + gg * 0.56 + bb * 0.14;
      flagBuf[cellIdx] =
        (rayRes.swallowed ? 1 : 0) |
        (rayRes.diskHit ? 2 : 0) |
        (rayRes.photonGlow > 0.28 ? 4 : 0) |
        (rayRes.jetGlow > 0.025 ? 8 : 0);
    }
  }

  // Pass 2: Adaptive 2x2 sub-cell supersampling strictly on event horizon & photon ring silhouette
  if (horizonFade > 0.12) {
    const stepX = (2 / cols) * fovScaleX * 0.26;
    const stepY = (2 / rows) * fovScaleY * 0.26;
    const subOffsets: ReadonlyArray<readonly [number, number]> = [
      [-stepX, -stepY],
      [stepX, -stepY],
      [-stepX, stepY],
      [stepX, stepY],
    ];

    for (let row = 1; row < rows - 1; row++) {
      const ndcY = 1 - ((row + 0.5) / rows) * 2;
      const baseSy = (ndcY + tremorY) * fovScaleY;
      const rowOff = row * cols;

      for (let col = 1; col < cols - 1; col++) {
        const cellIdx = rowOff + col;
        const f = flagBuf[cellIdx];
        const sw = f & 1;
        const nearBoundary =
          (f & 4) !== 0 ||
          (flagBuf[cellIdx - 1] & 1) !== sw ||
          (flagBuf[cellIdx + 1] & 1) !== sw ||
          (flagBuf[cellIdx - cols] & 1) !== sw ||
          (flagBuf[cellIdx + cols] & 1) !== sw;

        if (!nearBoundary) continue;

        const ndcX = ((col + 0.5) / cols) * 2 - 1;
        const baseSx = (ndcX + tremorX) * fovScaleX;

        let sumR = rBuf[cellIdx];
        let sumG = gBuf[cellIdx];
        let sumB = bBuf[cellIdx];

        for (let s = 0; s < 4; s++) {
          const sx = baseSx + subOffsets[s][0];
          const sy = baseSy + subOffsets[s][1];
          let dx = fwdX + rightX * sx + upX * sy;
          let dy = fwdY + rightY * sx + upY * sy;
          let dz = fwdZ + rightZ * sx + upZ * sy;
          const dLen = Math.sqrt(dx * dx + dy * dy + dz * dz);
          dx /= dLen;
          dy /= dLen;
          dz /= dLen;

          traceBlackHoleRay(camX, camY, camZ, dx, dy, dz, uLoop, jetPower, jetReach, jetSurge, rayRes);
          sumR += rayRes.r;
          sumG += rayRes.g;
          sumB += rayRes.b;
        }

        const avgR = sumR * 0.2;
        const avgG = sumG * 0.2;
        const avgB = sumB * 0.2;
        rBuf[cellIdx] = avgR;
        gBuf[cellIdx] = avgG;
        bBuf[cellIdx] = avgB;
        lumBuf[cellIdx] = avgR * 0.30 + avgG * 0.56 + avgB * 0.14;
      }
    }
  }

  // Gravitational redshift multipliers: blue drains first, then green, leaving dying crimson-gold
  const rsR = 1.0;
  const rsG = 1.0 - redshift * 0.58;
  const rsB = 1.0 - redshift * 0.86;

  // Pass 3: Filmic tone mapping + redshift + directional engraving ASCII glyph selection
  for (let row = 0; row < rows; row++) {
    const rowOff = row * cols;
    const hasTop = row > 0;
    const hasBot = row < rows - 1;

    for (let col = 0; col < cols; col++) {
      const i = rowOff + col;
      const rawR = rBuf[i] * rsR * horizonFade;
      const rawG = gBuf[i] * rsG * horizonFade;
      const rawB = bBuf[i] * rsB * horizonFade;
      const rawLum = rawR * 0.30 + rawG * 0.56 + rawB * 0.14;

      if (rawLum < 0.032) {
        chars[i] = 32;
        continue;
      }

      const tmR = Math.pow(tonemapChannel(rawR * 1.24), 0.90);
      const tmG = Math.pow(tonemapChannel(rawG * 1.24), 0.90);
      const tmB = Math.pow(tonemapChannel(rawB * 1.24), 0.90);
      const mappedLum = tmR * 0.30 + tmG * 0.56 + tmB * 0.14;

      if (mappedLum < 0.042) {
        chars[i] = 32;
        continue;
      }

      const flags = flagBuf[i];
      const isDiskOrRing = (flags & 6) !== 0;
      const isJet = (flags & 8) !== 0;

      let code: number;
      if ((isDiskOrRing || isJet) && hasTop && hasBot && col > 0 && col < cols - 1) {
        const gx = lumBuf[i + 1] - lumBuf[i - 1];
        const gy = (lumBuf[i + cols] - lumBuf[i - cols]) / CELL_ASPECT;
        const gMag = Math.sqrt(gx * gx + gy * gy);

        if (gMag > 0.15 && mappedLum > 0.13 && mappedLum < 0.70) {
          const ang = Math.atan2(gx, -gy);
          const normAng = ((ang % Math.PI) + Math.PI) % Math.PI;
          const tier = Math.min(3, Math.floor(((mappedLum - 0.13) / 0.57) * 4));

          if (normAng < 0.36 || normAng > Math.PI - 0.36) {
            code = FLOW_HORIZ.charCodeAt(tier);
          } else if (normAng < 1.18) {
            code = FLOW_DIAG_POS.charCodeAt(tier);
          } else if (normAng < 1.96) {
            code = FLOW_VERT.charCodeAt(tier);
          } else {
            code = FLOW_DIAG_NEG.charCodeAt(tier);
          }
        } else {
          const rampIdx = Math.min(RAMP_LEN - 1, Math.max(1, Math.floor(mappedLum * (RAMP_LEN - 1) + 0.35)));
          code = SHADE_RAMP.charCodeAt(rampIdx);
        }
      } else {
        if (mappedLum > 0.48) {
          code = 42; // '*'
        } else if (mappedLum > 0.28) {
          code = 43; // '+'
        } else if (mappedLum > 0.13) {
          code = 46; // '.'
        } else {
          code = 39; // '''
        }
      }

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

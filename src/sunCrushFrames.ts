import { CELL_ASPECT, type AsciiFrame } from './frameTypes';

export const SC_COLS = 280;
export const SC_ROWS = 126;
export const SC_BASE_FPS = 30;
export const SC_TOTAL_FRAMES = 300; // 10.0s mythic struggle -> blackout -> defiant spirit flicker loop

// Engraving-grade pure 7-bit ASCII luminance ramp
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
const RAMP_LEN = SHADE_RAMP.length;

// Directional contour strokes for realistic anatomical contours & white-hot plasma jets
const FLOW_HORIZ = '-=~=';
const FLOW_DIAG_POS = '/,/=';
const FLOW_DIAG_NEG = '\\`\\=';
const FLOW_VERT = '|:|I';

const TAU = Math.PI * 2;
const FULL_SUN_RADIUS = 2.02;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smin(a: number, b: number, k: number): number {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
}

// Fast integer bit-mix hash (zero Math.sin overhead in inner pixel loops)
function hash3(x: number, y: number, z: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function hash2(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbm3(x: number, y: number, z: number, octaves = 3): number {
  let v = 0;
  let amp = 0.54;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise3(px, py, pz);
    px *= 2.07;
    py *= 2.07;
    pz *= 2.07;
    amp *= 0.48;
  }
  return v;
}

interface PhalanxSeg {
  ax: number;
  ay: number;
  az: number;
  bax: number;
  bay: number;
  baz: number;
  invBaLen2: number;
  ra: number;
  dr: number;
  bulge: number;
  flatZ: number;
  invFlatZ: number;
  blendK: number;
  // Exact bounding sphere for mathematically lossless per-segment SDF culling!
  cx: number;
  cy: number;
  cz: number;
  rBound: number;
}

function makePhalanxSeg(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  ra: number,
  rb: number,
  bulge: number,
  flatZ: number,
  blendK: number
): PhalanxSeg {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baLen2 = bax * bax + bay * bay + baz * baz;
  const halfLen = 0.5 * Math.sqrt(baLen2);
  const maxR = Math.max(ra, rb) + bulge + 0.015;
  return {
    ax,
    ay,
    az,
    bax,
    bay,
    baz,
    invBaLen2: 1 / (baLen2 || 1e-6),
    ra,
    dr: rb - ra,
    bulge,
    flatZ,
    invFlatZ: 1 / Math.max(1, flatZ),
    blendK,
    cx: (ax + bx) * 0.5,
    cy: (ay + by) * 0.5,
    cz: (az + bz) * 0.5,
    rBound: halfLen + maxR,
  };
}

function sdRoundBox(
  px: number,
  py: number,
  pz: number,
  bx: number,
  by: number,
  bz: number,
  rad: number
): number {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  const qz = Math.abs(pz) - bz;
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  const oz = qz > 0 ? qz : 0;
  const inside = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + inside - rad;
}

interface HandPose {
  active: boolean;
  ox: number;
  oy: number;
  oz: number;
  ux: number;
  uy: number;
  uz: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  scale: number;
  invScale: number;
  curl: number;
  cupAmt: number;
  segments: PhalanxSeg[];
  // Tight hand-local AABB for instant empty-sky ray rejection & exact march entry!
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface SceneState {
  u: number;
  sunRadius: number;
  sunIntensity: number;
  sunCool: number;
  sunSpin: number;
  struggle: number;
  plasmaBurst: number;
  blackout: number;
  spiritFlicker: number;
  starFade: number;
  shakeX: number;
  shakeY: number;
  hand: HandPose;
}

/**
 * Builds a colossal, hyper-realistic anatomical right hand (scale S = 2.28 to dwarf the huge 2.02 sun!)
 *   - Act I   (0.00..0.15): Giant boiling sun burns alone
 *   - Act II  (0.15..0.41): Titanic sculpted hand rises to cradle the massive sun
 *   - Act III (0.41..0.77): Fingers clench -> SUN FIGHTS BACK (fingers tremble & pry slightly under
 *                           violent white-hot plasma bursts!) -> Final merciless crush snuffs it out
 *   - Act IV  (0.77..1.00): Total pitch-black darkness — hand NEVER shown leaving! -> Defiant spirit flicker!
 */
function buildHandPose(u: number, struggle: number): HandPose {
  if (u < 0.12 || u >= 0.80) {
    return {
      active: false,
      ox: 18,
      oy: -18,
      oz: 0,
      ux: 1,
      uy: 0,
      uz: 0,
      vx: 0,
      vy: 1,
      vz: 0,
      wx: 0,
      wy: 0,
      wz: 1,
      scale: 2.28,
      invScale: 1 / 2.28,
      curl: 0,
      cupAmt: 0.14,
      segments: [],
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      minZ: 0,
      maxZ: 0,
    };
  }

  const reachT = smoothstep(0.12, 0.41, u);

  const firstClench = smoothstep(0.40, 0.55, u) * 0.78;
  const pushback = Math.exp(-Math.pow((u - 0.595) / 0.042, 2)) * 0.20;
  const finalCrush = smoothstep(0.62, 0.755, u) * 0.30;
  const tremor = struggle * (Math.sin(u * 340.0) * 0.026 + Math.cos(u * 510.0) * 0.014);
  const curl = clamp(firstClench - pushback + finalCrush + tremor, 0, 1.08);
  const spread = clamp(1 - curl * 0.76 + pushback * 0.75, 0.16, 1.0);

  const S = 2.28;

  const strainJitterX = struggle * Math.sin(u * 290.0) * 0.085;
  const strainJitterY = struggle * Math.cos(u * 370.0) * 0.075;
  const ox = mix(10.8, 0.62, reachT) - curl * 0.36 + strainJitterX;
  const oy = mix(-8.2, -1.24, reachT) + curl * 0.52 + strainJitterY;
  const oz = mix(-5.2, -2.42, reachT) + curl * 0.94;

  const yaw = mix(-0.34, -0.17, reachT) + curl * 0.14;
  const pitch = mix(-0.20, -0.12, reachT) + curl * 0.11;
  const roll = mix(0.44, 0.26, reachT) - curl * 0.07 + struggle * Math.sin(u * 230.0) * 0.018;

  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);

  const r00 = cr * cy;
  const r01 = cr * sy * sp - sr * cp;
  const r02 = cr * sy * cp + sr * sp;
  const r10 = sr * cy;
  const r11 = sr * sy * sp + cr * cp;
  const r12 = sr * sy * cp - cr * sp;
  const r20 = -sy;
  const r21 = cy * sp;
  const r22 = cy * cp;

  const segments: PhalanxSeg[] = [];

  // 0. Anatomical slender wrist flaring organically into a powerful sculptural forearm
  segments.push(makePhalanxSeg(-0.02, -0.84, -0.06, 0.14, -4.9, -0.48, 0.52, 0.88, 0.025, 1.24, 0.24));

  // 1..12. Anatomically Proportioned Fingers (Index, Middle, Ring, Pinky)
  const fingerDefs = [
    { bx: -0.74, by: 0.96, bz: 0.03, splay: -0.34, l1: 0.92, l2: 0.55, l3: 0.37, r0: 0.168, r1: 0.138, r2: 0.114, r3: 0.084, cBias: 0.95, phOff: 0.0 },
    { bx: -0.25, by: 1.12, bz: 0.05, splay: -0.09, l1: 1.04, l2: 0.63, l3: 0.41, r0: 0.176, r1: 0.145, r2: 0.120, r3: 0.088, cBias: 1.00, phOff: 1.1 },
    { bx: 0.25, by: 1.01, bz: 0.02, splay: 0.13, l1: 0.94, l2: 0.57, l3: 0.38, r0: 0.165, r1: 0.135, r2: 0.112, r3: 0.082, cBias: 1.05, phOff: 2.3 },
    { bx: 0.72, by: 0.80, bz: -0.03, splay: 0.36, l1: 0.73, l2: 0.44, l3: 0.30, r0: 0.142, r1: 0.116, r2: 0.095, r3: 0.070, cBias: 1.12, phOff: 3.7 },
  ];

  for (const fd of fingerDefs) {
    const fingerTwitch = struggle * Math.sin(u * 420.0 + fd.phOff) * 0.045;
    const fCurl = clamp(curl + fingerTwitch, 0, 1.12);
    const splayAng = fd.splay * spread;
    const sinS = Math.sin(splayAng);
    const cosS = Math.cos(splayAng);

    const a1 = mix(0.22, 1.38 * fd.cBias, fCurl);
    const a2 = a1 + mix(0.20, 1.14 * fd.cBias, fCurl);
    const a3 = a2 + mix(0.16, 0.86 * fd.cBias, fCurl);

    const p0x = fd.bx, p0y = fd.by, p0z = fd.bz;
    const p1x = p0x + sinS * Math.cos(a1) * fd.l1;
    const p1y = p0y + cosS * Math.cos(a1) * fd.l1;
    const p1z = p0z + Math.sin(a1) * fd.l1;

    const p2x = p1x + sinS * Math.cos(a2) * fd.l2;
    const p2y = p1y + cosS * Math.cos(a2) * fd.l2;
    const p2z = p1z + Math.sin(a2) * fd.l2;

    const p3x = p2x + sinS * Math.cos(a3) * fd.l3;
    const p3y = p2y + cosS * Math.cos(a3) * fd.l3;
    const p3z = p2z + Math.sin(a3) * fd.l3;

    segments.push(makePhalanxSeg(p0x, p0y, p0z, p1x, p1y, p1z, fd.r0, fd.r1, 0.024, 1.14, 0.090));
    segments.push(makePhalanxSeg(p1x, p1y, p1z, p2x, p2y, p2z, fd.r1, fd.r2, 0.020, 1.15, 0.048));
    segments.push(makePhalanxSeg(p2x, p2y, p2z, p3x, p3y, p3z, fd.r2, fd.r3, 0.013, 1.18, 0.044));
  }

  // 13..15. Powerful Opposable Thumb
  const tCurl = clamp(curl + struggle * Math.cos(u * 380.0) * 0.04, 0, 1.10);
  const t0x = -0.82, t0y = -0.34, t0z = 0.16;
  const t1x = t0x - mix(0.72, 0.34, tCurl);
  const t1y = t0y + mix(0.46, 0.56, tCurl);
  const t1z = t0z + mix(0.28, 0.74, tCurl);

  const t2x = t1x + mix(-0.56, 0.44, tCurl);
  const t2y = t1y + mix(0.52, 0.44, tCurl);
  const t2z = t1z + mix(0.32, 0.80, tCurl);

  const t3x = t2x + mix(-0.28, 0.64, tCurl);
  const t3y = t2y + mix(0.38, 0.12, tCurl);
  const t3z = t2z + mix(0.26, 0.36, tCurl);

  segments.push(makePhalanxSeg(t0x, t0y, t0z, t1x, t1y, t1z, 0.26, 0.205, 0.022, 1.14, 0.14));
  segments.push(makePhalanxSeg(t1x, t1y, t1z, t2x, t2y, t2z, 0.20, 0.162, 0.018, 1.16, 0.060));
  segments.push(makePhalanxSeg(t2x, t2y, t2z, t3x, t3y, t3z, 0.158, 0.114, 0.012, 1.20, 0.048));

  // Compute exact tight local AABB enclosing palm + every phalanx + blend margin
  let minX = -1.25, maxX = 1.25;
  let minY = -1.15, maxY = 1.25;
  let minZ = -0.65, maxZ = 0.85;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const pad = s.rBound + 0.18;
    if (s.cx - pad < minX) minX = s.cx - pad;
    if (s.cx + pad > maxX) maxX = s.cx + pad;
    if (s.cy - pad < minY) minY = s.cy - pad;
    if (s.cy + pad > maxY) maxY = s.cy + pad;
    if (s.cz - pad < minZ) minZ = s.cz - pad;
    if (s.cz + pad > maxZ) maxZ = s.cz + pad;
  }

  return {
    active: true,
    ox,
    oy,
    oz,
    ux: r00,
    uy: r10,
    uz: r20,
    vx: r01,
    vy: r11,
    vz: r21,
    wx: r02,
    wy: r12,
    wz: r22,
    scale: S,
    invScale: 1 / S,
    curl,
    cupAmt: 0.14 + curl * 0.12,
    segments,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
  };
}

/**
 * Evaluates hyper-realistic anatomical 3D signed distance in HAND-LOCAL space (unscaled):
 *   - Eliminates redundant matrix transforms during raymarching
 *   - Mathematically exact per-segment sphere culling skips ~85% of phalanges per step
 *   - Fast polynomial knuckle flare & palmar pads (zero Math.exp / Math.sin inside segment loop!)
 */
function sdHandLocal(px: number, py: number, pz: number, hand: HandPose): number {
  const cupZ = pz - px * px * hand.cupAmt - (py > 0.1 ? (py - 0.1) * 0.04 : 0);

  const palmHalfW = 0.77 + clamp(py * 0.16, -0.24, 0.16);
  const topSlope = py - 0.12 + px * 0.085;
  let d = sdRoundBox(px, topSlope, cupZ, palmHalfW, 0.80, 0.145, 0.205);

  // Palmar hollow + anatomical palm creases (only evaluated when actually near the palm!)
  if (d < 0.28 && pz > -0.05 && py > -0.65 && py < 1.0 && px > -0.95 && px < 0.95) {
    const palMask = smoothstep(-0.02, 0.22, pz);
    const hx = px + 0.04;
    const hy = py - 0.12;
    const hollow = Math.exp(-(hx * hx * 3.0 + hy * hy * 3.4));
    const lx = px + 0.65;
    const ly = py + 0.35;
    const lifeDist = Math.abs(Math.sqrt(lx * lx + ly * ly) - 0.68);
    const lifeCrease = lifeDist < 0.18 ? Math.exp(-lifeDist * lifeDist * 140.0) * smoothstep(-0.55, 0.35, py) : 0;
    const heartDist = Math.abs(py - 0.56 - px * 0.14);
    const heartCrease = heartDist < 0.18 ? Math.exp(-heartDist * heartDist * 160.0) * smoothstep(-0.75, 0.65, px) : 0;
    d += (hollow * 0.085 + (lifeCrease + heartCrease) * 0.022) * palMask;
  }

  // Prominent Thenar eminence (thumb muscle pad)
  const tdx = px + 0.57;
  const tdy = py + 0.27;
  const tdz = pz - 0.17;
  const thenar = Math.sqrt(tdx * tdx * 1.05 + tdy * tdy * 0.72 + tdz * tdz * 1.45) - 0.44;
  d = smin(d, thenar, 0.22);

  // Hypothenar eminence (outer muscular pad along pinky edge)
  const hdx = px - 0.64;
  const hdy = py + 0.14;
  const hdz = pz - 0.11;
  const hypothenar = Math.sqrt(hdx * hdx * 1.35 + hdy * hdy * 0.58 + hdz * hdz * 1.55) - 0.34;
  d = smin(d, hypothenar, 0.22);

  // Subtle palmar distal pad domes right below each knuckle base
  if (d < 0.18 && py > 0.52 && py < 1.15 && px > -0.95 && px < 0.95) {
    const dyPad = (py - 0.82) * 4.545;
    d -= Math.sin((px + 0.50) * 6.3) * 0.014 * Math.exp(-dyPad * dyPad);
  }

  // Wrist, forearm & all 5 articulated anatomical digits with exact bounding-sphere culling
  const segs = hand.segments;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const thresh = d + s.rBound + s.blendK;
    if (thresh > 0) {
      const cdx = px - s.cx;
      const cdy = py - s.cy;
      const cdz = pz - s.cz;
      if (cdx * cdx + cdy * cdy + cdz * cdz > thresh * thresh) continue;
    }

    const pax = px - s.ax;
    const pay = py - s.ay;
    const paz = pz - s.az;
    let h = (pax * s.bax + pay * s.bay + paz * s.baz) * s.invBaLen2;
    if (h < 0) h = 0;
    else if (h > 1) h = 1;

    const dx = pax - s.bax * h;
    const dy = pay - s.bay * h;
    const dz = (paz - s.baz * h) * s.flatZ;

    // Fast cubic knuckle prominence + parabolic palmar fat cushion (zero Math.exp / Math.sin!)
    const j = 1 - h * 3.0;
    const jointSwell = j > 0 ? s.bulge * j * j * j : 0;
    const padSwell = 0.048 * h * (1 - h);
    const r = s.ra + s.dr * h + jointSwell + padSwell;
    const df = (Math.sqrt(dx * dx + dy * dy + dz * dz) - r) * s.invFlatZ;

    d = smin(d, df, s.blendK);
  }

  // Subtle dorsal extensor tendon lines
  if (d < 0.08 && py > -0.85 && py < 1.12 && px > -0.98 && px < 0.98 && pz < 0.05) {
    const dorsalMask = smoothstep(0.05, -0.22, pz);
    d += Math.sin(px * 12.6) * 0.011 * smoothstep(-0.65, 0.65, py) * dorsalMask;
  }

  return d;
}

// Fast 4-tap tetrahedron normal directly in hand-local space, then rotated to world space!
function calcHandNormalLocal(
  px: number,
  py: number,
  pz: number,
  hand: HandPose,
  outWorld: Float32Array,
  outLocal: Float32Array
): void {
  const e = 0.0068;
  const d1 = sdHandLocal(px + e, py - e, pz - e, hand);
  const d2 = sdHandLocal(px - e, py - e, pz + e, hand);
  const d3 = sdHandLocal(px - e, py + e, pz - e, hand);
  const d4 = sdHandLocal(px + e, py + e, pz + e, hand);

  let lnx = d1 - d2 - d3 + d4;
  let lny = -d1 - d2 + d3 + d4;
  let lnz = -d1 + d2 - d3 + d4;
  const len = Math.sqrt(lnx * lnx + lny * lny + lnz * lnz) || 1;
  lnx /= len;
  lny /= len;
  lnz /= len;

  outLocal[0] = lnx;
  outLocal[1] = lny;
  outLocal[2] = lnz;

  // Rotate local unit normal into world space
  outWorld[0] = hand.ux * lnx + hand.vx * lny + hand.wx * lnz;
  outWorld[1] = hand.uy * lnx + hand.vy * lny + hand.wy * lnz;
  outWorld[2] = hand.uz * lnx + hand.vz * lny + hand.wz * lnz;
}

function calcHandAOLocal(
  px: number,
  py: number,
  pz: number,
  lnx: number,
  lny: number,
  lnz: number,
  hand: HandPose
): number {
  const h1 = 0.10;
  const h2 = 0.28;
  const occ1 = Math.max(0, h1 - sdHandLocal(px + lnx * h1, py + lny * h1, pz + lnz * h1, hand));
  const occ2 = Math.max(0, h2 - sdHandLocal(px + lnx * h2, py + lny * h2, pz + lnz * h2, hand));
  return clamp(1.0 - (occ1 * 0.62 + occ2 * 0.34) * hand.scale * 1.15, 0.14, 1.0);
}

function calcSunSoftShadowLocal(
  px: number,
  py: number,
  pz: number,
  llx: number,
  lly: number,
  llz: number,
  distSunLocal: number,
  hand: HandPose
): number {
  let res = 1.0;
  let t = 0.08;
  const maxT = Math.max(0.10, distSunLocal - 0.28);
  for (let i = 0; i < 4; i++) {
    if (t >= maxT) break;
    const d = sdHandLocal(px + llx * t, py + lly * t, pz + llz * t, hand);
    if (d < 0.005) return 0.12;
    const ratio = (4.6 * d) / t;
    if (ratio < res) res = ratio;
    t += clamp(d, 0.08, 0.36);
  }
  return clamp(res, 0.12, 1.0);
}

function buildSceneState(u: number): SceneState {
  const struggle = smoothstep(0.45, 0.54, u) * (1 - smoothstep(0.68, 0.75, u));

  // Three violent plasma flare surges erupting as the hand grips & struggles with the giant sun!
  const surge0 = Math.exp(-Math.pow((u - 0.505) / 0.040, 2)) * 0.82;
  const surge1 = Math.exp(-Math.pow((u - 0.585) / 0.052, 2)) * 1.25;
  const surge2 = Math.exp(-Math.pow((u - 0.660) / 0.042, 2)) * 1.05;
  const plasmaBurst = clamp((surge0 + surge1 + surge2 + struggle * 0.62) * (1 - smoothstep(0.715, 0.768, u)), 0, 1.85);

  const hand = buildHandPose(u, struggle);

  const blackoutEnter = smoothstep(0.745, 0.785, u);
  const blackoutExit = smoothstep(0.855, 0.875, u);
  const blackout = blackoutEnter * (1 - blackoutExit);

  const flick1 = Math.exp(-Math.pow((u - 0.872) / 0.012, 2)) * 0.58;
  const flick2 = Math.exp(-Math.pow((u - 0.904) / 0.015, 2)) * 0.92;
  const spiritBloom = smoothstep(0.922, 1.0, u);
  const spiritFlicker = clamp(flick1 + flick2 + Math.exp(-Math.pow((u - 0.935) / 0.024, 2)) * 0.65, 0, 1.35);

  let sunRadius: number;
  let sunIntensity: number;
  let sunCool: number;

  if (u < 0.41) {
    sunRadius = FULL_SUN_RADIUS;
    sunIntensity = 1.08;
    sunCool = 0.0;
  } else if (u < 0.775) {
    const t = (u - 0.41) / 0.365;
    const rebound = Math.exp(-Math.pow((u - 0.595) / 0.045, 2)) * 0.42;
    const baseShrink = 1 - Math.pow(t, 1.45);
    sunRadius = Math.max(0, FULL_SUN_RADIUS * clamp(baseShrink + rebound * (1 - t), 0, 1.05));

    const extinguish = Math.pow(clamp(1 - smoothstep(0.64, 0.77, u), 0, 1), 1.65);
    sunIntensity = (1.08 + plasmaBurst * 0.85) * extinguish;
    sunCool = smoothstep(0.67, 0.765, u);
  } else if (u < 0.86) {
    sunRadius = 0.0;
    sunIntensity = 0.0;
    sunCool = 1.0;
  } else {
    const flickerSize = flick1 * 0.24 + flick2 * 0.42;
    sunRadius = FULL_SUN_RADIUS * clamp(flickerSize + Math.pow(spiritBloom, 0.62), 0, 1);
    sunIntensity = clamp(flick1 * 1.45 + flick2 * 1.65 + Math.pow(spiritBloom, 0.70) * 1.08, 0, 1.85);
    sunCool = 0.0;
  }

  const starFade =
    u < 0.74
      ? 1.0
      : u < 0.785
        ? 1 - smoothstep(0.74, 0.785, u)
        : u < 0.915
          ? 0.0
          : smoothstep(0.915, 0.985, u);

  const tremorAmt = struggle * 0.075 + plasmaBurst * 0.055;
  const shakeX = Math.sin(u * 270.0) * tremorAmt;
  const shakeY = Math.cos(u * 335.0) * tremorAmt;

  return {
    u,
    sunRadius,
    sunIntensity,
    sunCool,
    sunSpin: u * TAU,
    struggle,
    plasmaBurst,
    blackout,
    spiritFlicker,
    starFade,
    shakeX,
    shakeY,
    hand,
  };
}

function tonemapChannel(x: number): number {
  const v = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const _normWorld = new Float32Array(3);
const _normLocal = new Float32Array(3);

function shadeSunSurface(
  nx: number,
  ny: number,
  nz: number,
  viewDot: number,
  cS: number,
  sS: number,
  pA: number,
  pB: number,
  state: SceneState,
  outRgb: Float32Array
): void {
  const rx = nx * cS - nz * sS;
  const rz = nx * sS + nz * cS;
  const ry = ny;

  const gran1 = fbm3(rx * 3.2 + pA, ry * 3.2 + pB, rz * 3.2, 3);
  const gran2 = fbm3(rx * 7.2 - pB * 1.4, ry * 7.2 + pA * 1.4, rz * 7.2, 2);

  const ridges = 1 - Math.abs(gran1 * 2 - 1);
  const cellPattern = ridges * ridges * 0.68 + gran2 * 0.54;

  let cracks = 0;
  if (state.plasmaBurst > 0.02) {
    const crackNoise = 1 - Math.abs(fbm3(rx * 5.8, ry * 5.8, rz * 5.8, 2) * 2 - 1);
    const c2 = clamp(crackNoise, 0, 1);
    cracks = c2 * c2 * c2 * c2 * c2 * state.plasmaBurst * 2.6;
  }

  const limb = Math.pow(clamp(viewDot, 0.04, 1.0), 0.44);
  const heat = clamp((0.36 + cellPattern * 0.94) * (0.44 + 0.58 * limb) + cracks, 0.05, 2.5) * state.sunIntensity;

  const cool = state.sunCool;
  let r: number, g: number, b: number;
  if (heat < 0.46) {
    const t = heat / 0.46;
    r = 0.64 + 0.34 * t;
    g = (0.14 + 0.28 * t) * (1 - cool * 0.68);
    b = (0.03 + 0.06 * t) * (1 - cool * 0.85);
  } else if (heat < 1.04) {
    const t = (heat - 0.46) / 0.58;
    r = 0.98 + 0.02 * t;
    g = (0.42 + 0.44 * t) * (1 - cool * 0.58);
    b = (0.09 + 0.36 * t) * (1 - cool * 0.82);
  } else {
    const t = clamp((heat - 1.04) / 0.78, 0, 1);
    r = 1.0;
    g = (0.86 + 0.14 * t) * (1 - cool * 0.42);
    b = (0.45 + 0.55 * t) * (1 - cool * 0.75);
  }

  const whiteHot = clamp(state.plasmaBurst * 0.38 + state.spiritFlicker * 0.28, 0, 0.75);
  outRgb[0] = (r + whiteHot * (1 - r)) * heat * 1.16;
  outRgb[1] = (g + whiteHot * (1 - g)) * heat * 1.16;
  outRgb[2] = (b + whiteHot * (1 - b)) * heat * 1.16;
}

function sampleSolarAndStruggleFX(
  camX: number,
  camY: number,
  camZ: number,
  dx: number,
  dy: number,
  dz: number,
  hitHand: boolean,
  hitDist: number,
  minFingerGap: number,
  state: SceneState,
  outRgb: Float32Array
): number {
  const tClosest = -(camX * dx + camY * dy + camZ * dz);
  const cx = camX + dx * tClosest;
  const cy = camY + dy * tClosest;
  const cz = camZ + dz * tClosest;
  const distCenter = Math.sqrt(cx * cx + cy * cy + cz * cz);

  let r = 0;
  let g = 0;
  let b = 0;
  let effectLum = 0;

  const handInFront = hitHand && hitDist < tClosest - 0.15;

  // 1. Clean tight solar corona (no flares outside the struggle!)
  if (state.sunRadius > 0.03 && state.sunIntensity > 0.01 && !handInFront && tClosest > 0) {
    const edgeDist = Math.max(0, distCenter - state.sunRadius);
    if (edgeDist < 2.0) {
      const innerCorona = Math.exp(-edgeDist * 4.4) * 1.16;
      const outerCorona = Math.exp(-edgeDist * 2.35) * 0.24;
      const power = (innerCorona + outerCorona) * state.sunIntensity;
      if (power > 0.01) {
        const cool = state.sunCool;
        r += power * 1.18;
        g += power * mix(0.56, 0.18, cool);
        b += power * mix(0.16, 0.03, cool);
        effectLum += power;
      }
    }
  }

  // 2. MASSIVE WHITE-HOT PLASMA FLARES BURSTING THROUGH & AROUND THE CLENCHED FINGERS!
  if (state.plasmaBurst > 0.02 && !handInFront && distCenter < 7.8) {
    const ang = Math.atan2(cy, cx);
    // Rays grazing right beside a finger edge catch blinding pressurized white-hot plasma blowouts!
    const gapBoost = minFingerGap < 0.90 ? 1.0 + 3.25 * Math.exp(-minFingerGap * 4.2) : 0.74;
    const gapSeep =
      minFingerGap < 0.42 ? Math.exp(-minFingerGap * 8.5) * Math.exp(-distCenter * 0.48) * 1.45 : 0;

    // Layer A: Razor-sharp radial plasma lances blasting straight out through the clenched finger gaps
    const sA = Math.max(0, Math.sin(ang * 7.0 + 0.4 + Math.sin(state.u * 46.0) * 0.22));
    const sA2 = sA * sA;
    const jetWaveA = sA2 * sA2;

    // Layer B: Rapid secondary needle flares flickering at high pressure
    const sB = Math.max(0, Math.cos(ang * 13.0 - 0.9 - state.u * 24.0));
    const sB2 = sB * sB;
    const jetWaveB = sB2 * sB2 * sB2;

    // Layer C: Curving, whipping coronal flare plumes curling dynamically around the fist!
    const curlAng = ang + distCenter * 0.16 * Math.sin(ang * 3.0 + state.u * 26.0);
    const sC = Math.max(0, Math.sin(curlAng * 5.0 - 1.2 + state.u * 14.0));
    const sC2 = sC * sC;
    const flareWhip = sC2 * sC2 * sC2 * 1.60;

    const radialReach = Math.exp(-Math.max(0, distCenter - 0.55) * 0.35);
    const longSpearReach = Math.exp(-Math.max(0, distCenter - 0.65) * 0.26);
    const coreSeep = Math.exp(-distCenter * 0.78) * 1.10;

    const jetPower =
      state.plasmaBurst *
      (((jetWaveA * 2.15 + flareWhip) * radialReach + jetWaveB * 1.90 * longSpearReach + coreSeep) *
        gapBoost +
        gapSeep);

    if (jetPower > 0.02) {
      const whiteCore = clamp(jetPower * 0.92, 0, 1);
      r += jetPower * 1.54;
      g += jetPower * mix(0.88, 1.44, whiteCore);
      b += jetPower * mix(0.42, 1.38, whiteCore);
      effectLum += jetPower;
    }
  }

  // 3. DEFIANT SPIRIT FLICKER — crisp incandescent cross-flare pulsing out of pure blackness!
  if (state.spiritFlicker > 0.02 && state.u >= 0.855 && distCenter < 4.5) {
    const coreGlow = Math.exp(-distCenter * distCenter * 2.8) * state.spiritFlicker * 2.2;
    const hSpike = Math.exp(-Math.abs(cy) * 14.0) * Math.exp(-Math.abs(cx) * 0.95);
    const vSpike = Math.exp(-Math.abs(cx) * 14.0) * Math.exp(-Math.abs(cy) * 0.95);
    const flare = (hSpike * 1.15 + vSpike * 0.95) * state.spiritFlicker * 1.65;
    const totalSpirit = coreGlow + flare;
    if (totalSpirit > 0.015) {
      r += totalSpirit * 1.32;
      g += totalSpirit * 1.10;
      b += totalSpirit * 0.72;
      effectLum += totalSpirit;
    }
  }

  outRgb[0] = r;
  outRgb[1] = g;
  outRgb[2] = b;
  return effectLum;
}

function sampleDeepStars(dx: number, dy: number, dz: number, starFade: number, outRgb: Float32Array): void {
  if (starFade <= 0.01) {
    outRgb[0] = 0;
    outRgb[1] = 0;
    outRgb[2] = 0;
    return;
  }
  const phi = Math.atan2(dz, dx);
  const theta = Math.asin(clamp(dy, -1, 1));
  const u1 = (phi + Math.PI) * 30.0;
  const v1 = (theta + Math.PI * 0.5) * 30.0;
  const cu1 = Math.floor(u1);
  const cv1 = Math.floor(v1);
  const h1 = hash2(cu1 * 17 + 23, cv1 * 31 + 41);
  if (h1 > 0.954) {
    const fx = u1 - cu1 - 0.5;
    const fy = v1 - cv1 - 0.5;
    const d2 = fx * fx + fy * fy;
    if (d2 < 0.042) {
      const mag = ((h1 - 0.954) / 0.046) * (1 - d2 / 0.042);
      const lum = (0.24 + 0.68 * mag) * starFade;
      const tint = hash2(cu1 + 11, cv1 + 5);
      outRgb[0] = lum * (tint < 0.35 ? 1.0 : 0.76);
      outRgb[1] = lum * (tint < 0.35 ? 0.86 : 0.88);
      outRgb[2] = lum * (tint < 0.35 ? 0.68 : 1.0);
      return;
    }
  }
  outRgb[0] = 0;
  outRgb[1] = 0;
  outRgb[2] = 0;
}

const _sunRgb = new Float32Array(3);
const _atmRgb = new Float32Array(3);
const _starRgb = new Float32Array(3);

// Reusable scratch buffers (zero GC churn per frame!)
const _totalCells = SC_COLS * SC_ROWS;
const _lumBuf = new Float32Array(_totalCells);
const _rBuf = new Float32Array(_totalCells);
const _gBuf = new Float32Array(_totalCells);
const _bBuf = new Float32Array(_totalCells);
const _matBuf = new Uint8Array(_totalCells);

export function renderSunCrushFrame(frameIndex: number): AsciiFrame {
  const idx = ((frameIndex % SC_TOTAL_FRAMES) + SC_TOTAL_FRAMES) % SC_TOTAL_FRAMES;
  const u = idx / SC_TOTAL_FRAMES;
  const state = buildSceneState(u);

  const cols = SC_COLS;
  const rows = SC_ROWS;
  const chars = new Uint8Array(_totalCells);
  const rgb = new Uint8Array(_totalCells * 3);

  // During absolute pitch-black blackout, return pure empty black screen immediately!
  if (state.blackout >= 0.995) {
    chars.fill(32);
    return { chars, rgb, cols, rows, phase: 'The Ember', weight: 1 };
  }

  const hand = state.hand;
  const lumBuf = _lumBuf;
  const rBuf = _rBuf;
  const gBuf = _gBuf;
  const bBuf = _bBuf;
  const matBuf = _matBuf;

  const camZ = 10.65 - state.struggle * 0.72 + Math.cos(u * TAU) * 0.20;
  const camX = 0.06 + Math.sin(u * TAU) * 0.12 + state.shakeX;
  const camY = 0.14 + Math.cos(u * TAU * 0.5) * 0.05 + state.shakeY;

  const fovScaleY = 0.46;
  const aspectPhysical = cols / (rows * CELL_ASPECT);
  const fovScaleX = fovScaleY * aspectPhysical;

  const sunR2 = state.sunRadius * state.sunRadius;
  const camLen2 = camX * camX + camY * camY + camZ * camZ;
  const cValSun = camLen2 - sunR2;
  const lightPower = state.sunIntensity;
  const sunCool = state.sunCool;
  const globalFade = 1 - state.blackout;

  const cS = Math.cos(state.sunSpin);
  const sS = Math.sin(state.sunSpin);
  const pA = Math.cos(u * TAU) * 0.50;
  const pB = Math.sin(u * TAU) * 0.50;

  // Precompute camera origin in hand-local space ONCE per frame!
  let camLocX = 0, camLocY = 0, camLocZ = 0;
  if (hand.active) {
    const cdx = (camX - hand.ox) * hand.invScale;
    const cdy = (camY - hand.oy) * hand.invScale;
    const cdz = (camZ - hand.oz) * hand.invScale;
    camLocX = cdx * hand.ux + cdy * hand.uy + cdz * hand.uz;
    camLocY = cdx * hand.vx + cdy * hand.vy + cdz * hand.vz;
    camLocZ = cdx * hand.wx + cdy * hand.wy + cdz * hand.wz;
  }

  const whiteHotHand = clamp(state.plasmaBurst * 0.42, 0, 0.72);
  const handLr = 1.24 + whiteHotHand * 0.24;
  const handLg = mix(0.62, 0.18, sunCool) + whiteHotHand * 0.60;
  const handLb = mix(0.22, 0.04, sunCool) + whiteHotHand * 0.94;
  const handSpecG = mix(0.82, 0.26, sunCool);
  const handSpecB = mix(0.42, 0.08, sunCool);
  const rimFade = clamp(lightPower * 1.4, 0, 1);

  for (let row = 0; row < rows; row++) {
    const ndcY = 1 - ((row + 0.5) / rows) * 2;
    const sy = ndcY * fovScaleY;
    const rowOff = row * cols;

    for (let col = 0; col < cols; col++) {
      const ndcX = ((col + 0.5) / cols) * 2 - 1;
      const sx = ndcX * fovScaleX;

      const invLen = 1 / Math.sqrt(sx * sx + sy * sy + 1.0);
      const dx = sx * invLen;
      const dy = sy * invLen;
      const dz = -invLen;

      // 1. Exact analytic ray-sphere intersection for the giant boiling sun
      let tSun = 1e9;
      if (state.sunRadius > 0.03) {
        const bDot = camX * dx + camY * dy + camZ * dz;
        const disc = bDot * bDot - cValSun;
        if (disc > 0) {
          const tHit = -bDot - Math.sqrt(disc);
          if (tHit > 0.1) tSun = tHit;
        }
      }

      // 2. Tight hand-local AABB slab test + direct hand-local SDF sphere-tracing!
      let tHand = 1e9;
      let minFingerGap = 1e9;
      let hitLocX = 0, hitLocY = 0, hitLocZ = 0;

      if (hand.active) {
        const ldx = dx * hand.ux + dy * hand.uy + dz * hand.uz;
        const ldy = dx * hand.vx + dy * hand.vy + dz * hand.vz;
        const ldz = dx * hand.wx + dy * hand.wy + dz * hand.wz;

        const invDx = 1 / (Math.abs(ldx) > 1e-6 ? ldx : 1e-6);
        const invDy = 1 / (Math.abs(ldy) > 1e-6 ? ldy : 1e-6);
        const invDz = 1 / (Math.abs(ldz) > 1e-6 ? ldz : 1e-6);

        const tx1 = (hand.minX - camLocX) * invDx;
        const tx2 = (hand.maxX - camLocX) * invDx;
        let tNear = tx1 < tx2 ? tx1 : tx2;
        let tFar = tx1 > tx2 ? tx1 : tx2;

        const ty1 = (hand.minY - camLocY) * invDy;
        const ty2 = (hand.maxY - camLocY) * invDy;
        const tny = ty1 < ty2 ? ty1 : ty2;
        const tfy = ty1 > ty2 ? ty1 : ty2;
        if (tny > tNear) tNear = tny;
        if (tfy < tFar) tFar = tfy;

        const tz1 = (hand.minZ - camLocZ) * invDz;
        const tz2 = (hand.maxZ - camLocZ) * invDz;
        const tnz = tz1 < tz2 ? tz1 : tz2;
        const tfz = tz1 > tz2 ? tz1 : tz2;
        if (tnz > tNear) tNear = tnz;
        if (tfz < tFar) tFar = tfz;

        const tEndLocal = Math.min(tFar, (tSun + 0.02) * hand.invScale);
        let tLoc = tNear > 0.08 ? tNear : 0.08;

        if (tLoc < tEndLocal) {
          for (let step = 0; step < 34; step++) {
            const px = camLocX + ldx * tLoc;
            const py = camLocY + ldy * tLoc;
            const pz = camLocZ + ldz * tLoc;
            const dLoc = sdHandLocal(px, py, pz, hand);
            const dWorld = dLoc * hand.scale;
            if (dWorld < minFingerGap) minFingerGap = dWorld;
            if (dLoc < 0.007) {
              tHand = tLoc * hand.scale;
              hitLocX = px;
              hitLocY = py;
              hitLocZ = pz;
              break;
            }
            tLoc += dLoc * 0.96;
            if (tLoc >= tEndLocal) break;
          }
        }
      }

      const cellIdx = rowOff + col;
      let cr = 0;
      let cg = 0;
      let cb = 0;
      let mat = 0;
      const hitHand = tHand < tSun && tHand < 1e8;

      if (hitHand) {
        mat = 2;
        const hx = camX + dx * tHand;
        const hy = camY + dy * tHand;
        const hz = camZ + dz * tHand;
        calcHandNormalLocal(hitLocX, hitLocY, hitLocZ, hand, _normWorld, _normLocal);
        const nx = _normWorld[0];
        const ny = _normWorld[1];
        const nz = _normWorld[2];

        const ao = calcHandAOLocal(hitLocX, hitLocY, hitLocZ, _normLocal[0], _normLocal[1], _normLocal[2], hand);
        const vx = -dx, vy = -dy, vz = -dz;
        const ndotv = clamp(nx * vx + ny * vy + nz * vz, 0, 1);
        const fresBase = 1 - ndotv;
        const fresnel = fresBase * fresBase * Math.sqrt(fresBase);

        let sunR = 0, sunG = 0, sunB = 0;
        if (lightPower > 0.005) {
          const distSun = Math.sqrt(hx * hx + hy * hy + hz * hz) || 0.1;
          const invDistSun = 1 / distSun;
          const lx = -hx * invDistSun;
          const ly = -hy * invDistSun;
          const lz = -hz * invDistSun;

          const nlDot = nx * lx + ny * ly + nz * lz;
          const ndotl = nlDot > 0 ? nlDot : 0;
          const wrapLight = clamp((nlDot + 0.25) * 0.8, 0, 1);

          // Rotate light direction to hand-local space for fast soft shadow ray!
          const llx = lx * hand.ux + ly * hand.uy + lz * hand.uz;
          const lly = lx * hand.vx + ly * hand.vy + lz * hand.vz;
          const llz = lx * hand.wx + ly * hand.wy + lz * hand.wz;
          const shadow = calcSunSoftShadowLocal(
            hitLocX, hitLocY, hitLocZ, llx, lly, llz, distSun * hand.invScale, hand
          );
          const atten = 1 / (0.48 + distSun * distSun * 0.11);

          const hfx = lx + vx, hfy = ly + vy, hfz = lz + vz;
          const hfLen = Math.sqrt(hfx * hfx + hfy * hfy + hfz * hfz) || 1;
          const ndoth = Math.max(0, (nx * hfx + ny * hfy + nz * hfz) / hfLen);
          const nh2 = ndoth * ndoth;
          const nh4 = nh2 * nh2;
          const nh8 = nh4 * nh4;
          const spec = nh8 * nh8 * nh8 * 0.85 * shadow * atten * lightPower;

          // Heavy charred-obsidian basalt albedo: dark brooding mass with searing solar Fresnel rim
          const diff = (ndotl * 0.28 + wrapLight * 0.04) * shadow * atten * lightPower;
          const rim =
            fresnel * (0.42 + 2.35 * wrapLight + state.plasmaBurst * 1.85) * shadow * atten * lightPower;

          sunR = diff * handLr * 0.88 + rim * handLr * 1.24 + spec * 1.32;
          sunG = diff * handLg * 0.62 + rim * (handLg * 1.12 + 0.10) + spec * handSpecG;
          sunB = diff * handLb * 0.42 + rim * (handLb * 1.10 + 0.06) + spec * handSpecB;
        }

        const moonKey = Math.max(0, nx * -0.45 + ny * 0.72 + nz * 0.52);
        const starRim =
          (0.022 + 0.145 * fresnel * (0.4 + 0.6 * moonKey) + 0.045 * moonKey) * ao * rimFade;

        const grain = 0.88 + 0.24 * noise3(hx * 3.4, hy * 3.4, hz * 3.4);
        cr = (starRim * 0.56 + sunR * ao) * grain;
        cg = (starRim * 0.68 + sunG * ao) * grain;
        cb = (starRim * 1.04 + sunB * ao) * grain;
      } else if (tSun < 1e8) {
        mat = 1;
        const sxHit = camX + dx * tSun;
        const syHit = camY + dy * tSun;
        const szHit = camZ + dz * tSun;
        const invR = 1 / (state.sunRadius || 1);
        const snx = sxHit * invR;
        const sny = syHit * invR;
        const snz = szHit * invR;
        const viewDot = Math.max(0, -(snx * dx + sny * dy + snz * dz));

        shadeSunSurface(snx, sny, snz, viewDot, cS, sS, pA, pB, state, _sunRgb);
        cr = _sunRgb[0];
        cg = _sunRgb[1];
        cb = _sunRgb[2];
      } else {
        sampleDeepStars(dx, dy, dz, state.starFade, _starRgb);
        cr = _starRgb[0];
        cg = _starRgb[1];
        cb = _starRgb[2];
      }

      const hitDist = tHand < tSun ? tHand : tSun;
      const atmLum = sampleSolarAndStruggleFX(
        camX, camY, camZ, dx, dy, dz, hitHand, hitDist, minFingerGap, state, _atmRgb
      );
      if (atmLum > 0.002) {
        cr += _atmRgb[0];
        cg += _atmRgb[1];
        cb += _atmRgb[2];
        if (mat === 0 && atmLum > 0.03) mat = 1;
      }

      cr *= globalFade;
      cg *= globalFade;
      cb *= globalFade;

      rBuf[cellIdx] = cr;
      gBuf[cellIdx] = cg;
      bBuf[cellIdx] = cb;
      lumBuf[cellIdx] = cr * 0.30 + cg * 0.56 + cb * 0.14;
      matBuf[cellIdx] = mat;
    }
  }

  // Pass 2: Filmic tone mapping + sculptural engraving ASCII glyph choreography
  for (let row = 0; row < rows; row++) {
    const rowOff = row * cols;
    const hasTop = row > 0;
    const hasBot = row < rows - 1;

    for (let col = 0; col < cols; col++) {
      const i = rowOff + col;
      const rawLum = lumBuf[i];
      if (rawLum < 0.028) {
        chars[i] = 32;
        continue;
      }

      const tmR = Math.pow(tonemapChannel(rBuf[i] * 1.18), 0.90);
      const tmG = Math.pow(tonemapChannel(gBuf[i] * 1.18), 0.90);
      const tmB = Math.pow(tonemapChannel(bBuf[i] * 1.18), 0.90);
      const mappedLum = tmR * 0.30 + tmG * 0.56 + tmB * 0.14;

      if (mappedLum < 0.038) {
        chars[i] = 32;
        continue;
      }

      const mat = matBuf[i];
      let code: number;

      if (mat > 0) {
        if (hasTop && hasBot && col > 0 && col < cols - 1) {
          const isSilhouette =
            matBuf[i - 1] !== mat ||
            matBuf[i + 1] !== mat ||
            matBuf[i - cols] !== mat ||
            matBuf[i + cols] !== mat;

          const gx = lumBuf[i + 1] - lumBuf[i - 1];
          const gy = (lumBuf[i + cols] - lumBuf[i - cols]) / CELL_ASPECT;
          const gMag = Math.sqrt(gx * gx + gy * gy);

          if ((isSilhouette || gMag > 0.17) && mappedLum > 0.10 && mappedLum < 0.72) {
            const ang = Math.atan2(gx, -gy);
            const normAng = ((ang % Math.PI) + Math.PI) % Math.PI;
            const tier = Math.min(3, Math.floor(((mappedLum - 0.10) / 0.62) * 4));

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
          const rampIdx = Math.min(RAMP_LEN - 1, Math.max(1, Math.floor(mappedLum * (RAMP_LEN - 1) + 0.35)));
          code = SHADE_RAMP.charCodeAt(rampIdx);
        }
      } else {
        if (mappedLum > 0.45) {
          code = 42;
        } else if (mappedLum > 0.25) {
          code = 43;
        } else if (mappedLum > 0.12) {
          code = 46;
        } else {
          code = 39;
        }
      }

      chars[i] = code;
      const p = i * 3;
      rgb[p] = Math.min(255, Math.round(tmR * 255));
      rgb[p + 1] = Math.min(255, Math.round(tmG * 255));
      rgb[p + 2] = Math.min(255, Math.round(tmB * 255));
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

import { CELL_ASPECT, type AsciiFrame } from './frameTypes';

export const FG_COLS = 280;
export const FG_ROWS = 126;
export const FG_BASE_FPS = 30;
export const FG_TOTAL_FRAMES = 300; // 10.0s loop: approach -> knock x3 -> wipe x2 -> retreat -> scary eyes -> re-fog

// Pure 7-bit ASCII luminance ramp tuned for frosty condensation mist & sharp dark-glass chiaroscuro
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
const RAMP_LEN = SHADE_RAMP.length;

// Soft translucent condensation frost glyphs
const FOG_GLYPHS = " .'`^,:;-~=";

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

function hash2(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  let v = 0;
  let amp = 0.55;
  let px = x;
  let py = y;
  for (let i = 0; i < 3; i++) {
    v += amp * noise2(px, py);
    px *= 2.04;
    py *= 2.04;
    amp *= 0.48;
  }
  return v;
}

interface Seg2D {
  ax: number;
  ay: number;
  bax: number;
  bay: number;
  invLen2: number;
  ra: number;
  dr: number;
  za: number; // Depth behind glass (0 = pressed flush against glass, larger = farther back)
  dz: number;
  jointBulge: number; // Subtle anatomical knuckle prominence at h=0
  padBulge: number; // Fleshy palmar pad swell mid-phalanx
  blendK: number;
  cx: number;
  cy: number;
  rBound: number;
}

function makeSeg2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ra: number,
  rb: number,
  za: number,
  zb: number,
  jointBulge: number,
  padBulge: number,
  blendK: number
): Seg2D {
  const bax = bx - ax;
  const bay = by - ay;
  const len2 = bax * bax + bay * bay;
  const halfLen = 0.5 * Math.sqrt(len2);
  return {
    ax,
    ay,
    bax,
    bay,
    invLen2: 1 / (len2 || 1e-6),
    ra,
    dr: rb - ra,
    za,
    dz: zb - za,
    jointBulge,
    padBulge,
    blendK,
    cx: (ax + bx) * 0.5,
    cy: (ay + by) * 0.5,
    rBound: halfLen + Math.max(ra, rb) + jointBulge + padBulge + 0.02,
  };
}

interface WipeStamp {
  x: number;
  y: number;
  rx: number;
  ry: number;
  cosA: number;
  sinA: number;
  ageFade: number;
}

interface HandGlassState {
  u: number;
  cx: number;
  cy: number;
  rot: number;
  cosR: number;
  sinR: number;
  scale: number;
  baseZ: number;
  fistAmount: number;
  knockImpact: number;
  knockX: number;
  knockY: number;
  visibility: number;
  refogFactor: number;
  eyesPresence: number; // Brief terrifying appearance of two eyes right after hand wipes & retreats!
  smileOpen: number; // Unsettling wide grin stretching open as the stalker comes into view
  eyeGazeX: number;
  eyeGazeY: number;
  segments: Seg2D[];
  knucklePoints: Array<{ x: number; y: number; r: number }>;
  fingertipPads: Array<{ lx: number; ly: number; r: number }>;
  wipeStamps: WipeStamp[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Smooth arm-pivoted wiping trajectory of the open palm across the foggy glass:
 *   - Stroke 1 (u = 0.445..0.605): wide sweeping arc from left-center across to upper-right
 *   - Pause    (u = 0.605..0.645): hand pivots at upper-right
 *   - Stroke 2 (u = 0.645..0.790): sweeping back down across the center to lower-left
 */
function sampleWipePosition(u: number): { x: number; y: number; rot: number } {
  if (u <= 0.445) {
    return { x: -0.44, y: -0.10, rot: 0.24 };
  }
  if (u <= 0.605) {
    const t = smoothstep(0.445, 0.605, u);
    const x = mix(-0.44, 0.56, t);
    const y = -0.10 + Math.sin(t * Math.PI) * 0.28 + t * 0.22;
    const rot = mix(0.24, -0.30, t);
    return { x, y, rot };
  }
  if (u <= 0.645) {
    return { x: 0.56, y: 0.12, rot: -0.30 };
  }
  const t = smoothstep(0.645, 0.790, u);
  const x = mix(0.56, -0.48, t);
  const y = mix(0.12, -0.26, t) - Math.sin(t * Math.PI) * 0.14;
  const rot = mix(-0.30, 0.26, t);
  return { x, y, rot };
}

function buildHandGlassState(u: number): HandGlassState {
  // Knock impact pulses (frames 52, 66, 92 -> u = 0.1733, 0.2200, 0.3067)
  const k1 = Math.exp(-Math.pow((u - 0.1733) / 0.011, 2));
  const k2 = Math.exp(-Math.pow((u - 0.2200) / 0.011, 2));
  const k3 = Math.exp(-Math.pow((u - 0.3067) / 0.013, 2)) * 1.15;
  const knockImpact = clamp(k1 + k2 + k3, 0, 1.15);

  const fistAmount = 1 - smoothstep(0.365, 0.44, u);

  let cx: number;
  let cy: number;
  let rot: number;
  let baseZ: number;
  let visibility = 1.0;

  if (u < 0.14) {
    const t = smoothstep(0.0, 0.14, u);
    cx = mix(0.38, 0.04, t);
    cy = mix(-0.56, -0.06, t);
    rot = mix(-0.24, -0.08, t);
    baseZ = mix(0.72, 0.24, t);
    visibility = smoothstep(0.01, 0.11, u);
  } else if (u < 0.365) {
    const subtleSway = Math.sin(u * 18.0) * 0.018;
    cx = 0.04 + subtleSway;
    cy = -0.06 + (k3 > 0.2 ? 0.03 : 0);
    rot = -0.08 - knockImpact * 0.04;
    baseZ = clamp(0.26 - knockImpact * 0.26, 0.0, 0.32);
  } else if (u < 0.445) {
    const t = smoothstep(0.365, 0.445, u);
    cx = mix(0.04, -0.44, t);
    cy = mix(-0.06, -0.10, t);
    rot = mix(-0.08, 0.24, t);
    baseZ = mix(0.18, 0.012, t);
  } else if (u < 0.790) {
    const wp = sampleWipePosition(u);
    cx = wp.x;
    cy = wp.y;
    rot = wp.rot;
    baseZ = 0.010;
  } else {
    // Hand withdraws swiftly out of the cleared window (0.79..0.87) to leave the dark clear pane open for THE EYES!
    const retreat = smoothstep(0.795, 0.875, u);
    cx = mix(-0.48, -0.62, retreat);
    cy = mix(-0.26, -0.95, retreat);
    rot = mix(0.26, 0.12, retreat);
    baseZ = mix(0.010, 0.95, retreat);
    visibility = 1 - smoothstep(0.825, 0.885, u);
  }

  // Keep the wiped window crystal-clear while the stalker stares deadpan and then smiles in the final second,
  // then breathe cold fog smoothly back right before the 10s loop repeats seamlessly!
  const refogFactor = smoothstep(0.954, 0.998, u);

  // Terrifying finale (~1.5s):
  //   0.848..0.874: cold, deadpan sleepless eyes emerge silently from the dark behind the cleared glass
  //   0.874..0.896: unblinking, expressionless stare locked dead-on onto the viewer
  //   0.896..0.966: in the LAST SECOND before the loop repeats, a slow, chilling, slightly asymmetric stalker smile creeps across his face
  //   0.966..0.996: swallowed smoothly back into darkness & cold condensation fog for a seamless restart
  const eyesIn = smoothstep(0.848, 0.874, u);
  const eyesOut = 1 - smoothstep(0.966, 0.996, u);
  const eyesPresence = eyesIn * eyesOut;
  // Deadpan until the last second (~9.0s), then a slow, taut, knowing stalker smile creeps across the lower face while the eyes stay dead still!
  const smileOpen = smoothstep(0.896, 0.946, u) * eyesOut;
  // Subtle eerie gaze lock: pupils drift slightly from down-left (watching the retreating hand) straight onto YOU!
  const gazeLock = smoothstep(0.858, 0.895, u);
  const eyeGazeX = mix(-0.018, 0.0, gazeLock);
  const eyeGazeY = mix(-0.010, 0.002, gazeLock);

  // Persistent wiped-glass stamps along the hand's exact path up to current time u
  const wipeStamps: WipeStamp[] = [];
  if (u > 0.435 && refogFactor < 0.99) {
    const startU = 0.435;
    const endU = Math.min(u, 0.790);
    const stepU = 0.0085;
    for (let su = startU; su <= endU; su += stepU) {
      const wp = sampleWipePosition(su);
      const ca = Math.cos(wp.rot);
      const sa = Math.sin(wp.rot);
      const ox = wp.x - sa * 0.12;
      const oy = wp.y + ca * 0.12;
      const elapsed = u - su;
      const ageFade = clamp((1 - elapsed * 0.10) * (1 - refogFactor), 0, 1);
      if (ageFade > 0.02) {
        wipeStamps.push({
          x: ox,
          y: oy,
          rx: 0.31,
          ry: 0.40,
          cosA: ca,
          sinA: sa,
          ageFade,
        });
      }
    }
  }

  // Anatomically realistic human hand proportions (slender articulated phalanges, curved natural posture,
  // realistic MCP knuckle arch, fleshy fingertip pads & sculpted wrist!)
  const scale = 0.56;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const segments: Seg2D[] = [];
  const knucklePoints: Array<{ x: number; y: number; r: number }> = [];
  const fingertipPads: Array<{ lx: number; ly: number; r: number }> = [];

  // Slender anatomical wrist flaring naturally into a forearm receding behind the pane
  segments.push(makeSeg2D(-0.02, -0.50, 0.09, -2.4, 0.24, 0.38, 0.14, 0.56, 0.015, 0.0, 0.15));

  // 4 realistic human fingers (golden-ratio phalanx lengths, subtle natural curve & slender bone taper!)
  const fDefs = [
    // Index: gently curved inward toward middle
    { bx: -0.35, by: 0.42, splay: -0.22, bend: 0.05, l1: 0.43, l2: 0.26, l3: 0.18, r0: 0.088, r1: 0.075, r2: 0.064, r3: 0.052 },
    // Middle: longest central pillar, highest MCP knuckle
    { bx: -0.11, by: 0.50, splay: -0.04, bend: 0.01, l1: 0.49, l2: 0.30, l3: 0.20, r0: 0.092, r1: 0.079, r2: 0.067, r3: 0.054 },
    // Ring: slightly shorter, subtle curve inward
    { bx: 0.13, by: 0.45, splay: 0.11, bend: -0.04, l1: 0.44, l2: 0.27, l3: 0.18, r0: 0.086, r1: 0.073, r2: 0.062, r3: 0.050 },
    // Pinky: slender outer digit, natural lower MCP knuckle
    { bx: 0.35, by: 0.34, splay: 0.27, bend: -0.07, l1: 0.34, l2: 0.21, l3: 0.15, r0: 0.074, r1: 0.063, r2: 0.053, r3: 0.043 },
  ];

  const openFactor = 1 - fistAmount;

  for (let i = 0; i < fDefs.length; i++) {
    const fd = fDefs[i];
    const sp1 = fd.splay * (0.26 + 0.74 * openFactor);
    const sp2 = sp1 + fd.bend * openFactor;
    const sp3 = sp2 + fd.bend * 1.1 * openFactor;

    const lenScale1 = mix(0.42, 1.0, openFactor);
    const lenScale2 = mix(0.20, 1.0, openFactor);
    const lenScale3 = mix(0.10, 1.0, openFactor);

    const p0x = fd.bx;
    const p0y = fd.by;

    const p1x = p0x + Math.sin(sp1) * fd.l1 * lenScale1;
    const p1y = p0y + Math.cos(sp1) * fd.l1 * lenScale1;

    const p2x = p1x + Math.sin(sp2) * fd.l2 * lenScale2;
    const p2y = p1y + Math.cos(sp2) * fd.l2 * lenScale2 - fistAmount * 0.15;

    const p3x = p2x + Math.sin(sp3) * fd.l3 * lenScale3;
    const p3y = p2y + Math.cos(sp3) * fd.l3 * lenScale3 - fistAmount * 0.12;

    // Realistic depth profile against glass:
    //   - Open wiping palm: fingertips (p3) & MCP distal palm pads (p0) press flush (z=0.00..0.02),
    //     while mid-finger arches slightly back (z=0.035..0.045) for true lifelike glass-press look!
    //   - Knocking fist: proximal knuckles (p1) jut dead flush (z=0.00) while folded tips curl back!
    const z0 = mix(0.08, 0.015, openFactor);
    const z1 = mix(0.00, 0.042, openFactor);
    const z2 = mix(0.15, 0.028, openFactor);
    const z3 = mix(0.24, 0.000, openFactor);

    segments.push(makeSeg2D(p0x, p0y, p1x, p1y, fd.r0, fd.r1, z0, z1, 0.011, 0.006, 0.062));
    segments.push(makeSeg2D(p1x, p1y, p2x, p2y, fd.r1, fd.r2, z1, z2, 0.010, 0.006, 0.032));
    segments.push(makeSeg2D(p2x, p2y, p3x, p3y, fd.r2, fd.r3, z2, z3, 0.007, 0.008, 0.028));

    if (openFactor > 0.3) {
      fingertipPads.push({ lx: p3x, ly: p3y, r: fd.r3 * 1.18 });
    }

    if (fistAmount > 0.35) {
      const wx = cx + (p1x * cosR - p1y * sinR) * scale;
      const wy = cy + (p1x * sinR + p1y * cosR) * scale;
      knucklePoints.push({ x: wx, y: wy, r: fd.r1 * scale * 1.05 });
    }
  }

  // Anatomically curved Opposable Thumb (3 articulated segments: metacarpal + proximal + distal pad)
  const t0x = -0.38, t0y = -0.22;
  const t1x = t0x - mix(0.14, 0.28, openFactor);
  const t1y = t0y + mix(0.20, 0.24, openFactor);
  const t2x = t1x + mix(0.18, -0.22, openFactor);
  const t2y = t1y + mix(0.16, 0.24, openFactor);
  const t3x = t2x + mix(0.20, -0.10, openFactor);
  const t3y = t2y + mix(0.06, 0.18, openFactor);

  segments.push(makeSeg2D(t0x, t0y, t1x, t1y, 0.135, 0.105, mix(0.11, 0.018, openFactor), mix(0.09, 0.032, openFactor), 0.010, 0.008, 0.10));
  segments.push(makeSeg2D(t1x, t1y, t2x, t2y, 0.102, 0.084, mix(0.09, 0.032, openFactor), mix(0.12, 0.022, openFactor), 0.009, 0.007, 0.045));
  segments.push(makeSeg2D(t2x, t2y, t3x, t3y, 0.082, 0.064, mix(0.12, 0.022, openFactor), mix(0.16, 0.000, openFactor), 0.006, 0.009, 0.035));

  if (openFactor > 0.3) {
    fingertipPads.push({ lx: t3x, ly: t3y, r: 0.075 });
  }

  const pad = 1.65 * scale;
  const knockX = cx + (-0.05 * cosR - 0.66 * sinR) * scale;
  const knockY = cy + (-0.05 * sinR + 0.66 * cosR) * scale;

  return {
    u,
    cx,
    cy,
    rot,
    cosR,
    sinR,
    scale,
    baseZ,
    fistAmount,
    knockImpact,
    knockX,
    knockY,
    visibility,
    refogFactor,
    eyesPresence,
    smileOpen,
    eyeGazeX,
    eyeGazeY,
    segments,
    knucklePoints,
    fingertipPads,
    wipeStamps,
    minX: cx - pad,
    maxX: cx + pad,
    minY: cy - 2.6 * scale,
    maxY: cy + pad,
  };
}

/**
 * Evaluates realistic anatomical 2.5D hand SDF + glass-contact depth + subtle skin creases in hand-local space.
 * Writes [dist, localZ, creaseShade] into out.
 */
function evalHand2D(lx: number, ly: number, state: HandGlassState, out: Float32Array): void {
  // Sculpted metacarpal palm arch (slender toward wrist, gently sloped MCP knuckle line!)
  const palmHalfW = 0.38 + clamp(ly * 0.16, -0.15, 0.09);
  const topSlope = ly - 0.02 + lx * 0.065;
  const qx = Math.abs(lx) - palmHalfW;
  const qy = Math.abs(topSlope) - 0.39;
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  let d = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - 0.11;

  const openF = 1 - state.fistAmount;

  // Real cupped palm depth: hollow center pulls AWAY from glass while heel & sub-knuckle cushions press flush!
  const hollow = Math.exp(-((lx + 0.01) * (lx + 0.01) * 9.5 + (ly - 0.04) * (ly - 0.04) * 8.5));
  const subKnucklePad = Math.exp(-Math.pow((ly - 0.34) / 0.13, 2)) * smoothstep(0.46, 0.12, Math.abs(lx));
  let bestZ = mix(0.14, 0.032 + hollow * 0.135 - subKnucklePad * 0.024, openF);

  // Thenar (fleshy thumb muscle mound — major realistic glass-contact island!)
  const tdx = lx + 0.26;
  const tdy = ly + 0.15;
  const thenar = Math.sqrt(tdx * tdx * 1.15 + tdy * tdy * 0.78) - 0.23;
  if (thenar < d + 0.12) {
    const w = clamp(0.5 + (0.5 * (d - thenar)) / 0.12, 0, 1);
    const thenarZ = mix(0.15, 0.004 + Math.max(0, thenar + 0.18) * 0.12, openF);
    bestZ = bestZ + (thenarZ - bestZ) * w;
  }
  d = smin(d, thenar, 0.12);

  // Hypothenar (curved outer pinky heel pad — second major glass-contact island!)
  const hdx = lx - 0.30;
  const hdy = ly + 0.11;
  const hypo = Math.sqrt(hdx * hdx * 1.45 + hdy * hdy * 0.62) - 0.185;
  if (hypo < d + 0.11) {
    const w = clamp(0.5 + (0.5 * (d - hypo)) / 0.11, 0, 1);
    const hypoZ = mix(0.14, 0.006 + Math.max(0, hypo + 0.15) * 0.12, openF);
    bestZ = bestZ + (hypoZ - bestZ) * w;
  }
  d = smin(d, hypo, 0.11);

  // Wrist & all 5 articulated digits with knuckle swell & palmar pad sculpting
  const segs = state.segments;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const thresh = d + s.rBound + s.blendK;
    if (thresh > 0) {
      const cdx = lx - s.cx;
      const cdy = ly - s.cy;
      if (cdx * cdx + cdy * cdy > thresh * thresh) continue;
    }

    const pax = lx - s.ax;
    const pay = ly - s.ay;
    let h = (pax * s.bax + pay * s.bay) * s.invLen2;
    if (h < 0) h = 0;
    else if (h > 1) h = 1;

    const dx = pax - s.bax * h;
    const dy = pay - s.bay * h;
    const j = 1 - h * 3.0;
    const jointSwell = j > 0 ? s.jointBulge * j * j * j : 0;
    const padSwell = 4.0 * s.padBulge * h * (1 - h);
    const r = s.ra + s.dr * h + jointSwell + padSwell;
    const distSeg = Math.sqrt(dx * dx + dy * dy) - r;

    if (distSeg < d + s.blendK) {
      // Cross-sectional roundness: edges of each finger curve away from the glass cylinder-style!
      const cylDepth = clamp((distSeg + r) / (r || 0.05), 0, 1);
      const segZ = s.za + s.dz * h + cylDepth * cylDepth * 0.042;
      const w = clamp(0.5 + (0.5 * (d - distSeg)) / (s.blendK || 0.05), 0, 1);
      bestZ = bestZ + (segZ - bestZ) * w;
    }
    d = smin(d, distSeg, s.blendK);
  }

  // Subtle realistic anatomical palmar creases (life line, heart line, head line & knuckle-fold ridges!)
  let creaseShade = 0;
  if (d < -0.005) {
    if (openF > 0.35 && ly > -0.35 && ly < 0.42 && Math.abs(lx) < 0.40) {
      // Curved life-line crease wrapping around the thenar thumb pad
      const lifeR = Math.sqrt((lx + 0.30) * (lx + 0.30) + (ly + 0.16) * (ly + 0.16));
      const lifeC = Math.exp(-Math.pow((lifeR - 0.29) / 0.016, 2)) * smoothstep(-0.28, 0.18, ly);
      // Transverse heart-line fold below the knuckles
      const heartC = Math.exp(-Math.pow((ly - 0.21 - lx * 0.16) / 0.015, 2)) * smoothstep(-0.32, 0.34, lx);
      // Mid-palm head-line crease
      const headC = Math.exp(-Math.pow((ly - 0.08 + lx * 0.22) / 0.015, 2)) * smoothstep(0.28, -0.30, lx);
      creaseShade = clamp((lifeC * 0.65 + heartC * 0.55 + headC * 0.42) * openF, 0, 0.75);
    } else if (state.fistAmount > 0.35 && ly > 0.18 && ly < 0.72) {
      // Deep shadow crevices between the curled fist fingers!
      const fingerGrooves = Math.pow(Math.abs(Math.sin((lx + 0.01) * 13.0)), 6.0);
      creaseShade = fingerGrooves * 0.55 * state.fistAmount;
    }
  }

  out[0] = d;
  out[1] = bestZ;
  out[2] = creaseShade;
}

/**
 * Evaluates TWO UNSETTLING, HYPER-REALISTIC SCARY HUMAN EYES staring dead-on through the cleared glass!
 * Returns [eyeLum, glintHighlight, darkSocketMask] into out:
 *   - Deep sunken shadowy orbital brow & hollows around the eyes
 *   - Narrow, intense almond-shaped eyelid aperture (heavy upper lid shadow = genuinely eerie, NOT cartoonish!)
 *   - Pale icy-grey sclera with shadowed corners
 *   - Dark staring iris + pinpoint pitch-black pupil locked straight onto the viewer
 *   - Single razor-sharp tiny white specular catchlight on each cornea (makes them feel horrifyingly alive!)
 */
function evalScaryEyes(
  wx: number,
  wy: number,
  state: HandGlassState,
  out: Float32Array
): void {
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  out[3] = 0;

  if (state.eyesPresence <= 0.01) return;

  // Centered right inside the wiped transparent window (eyes slightly above center so the big grin sits cleanly in the clear pane)
  const eyCenterY = 0.150;
  const eyHalfSep = 0.228;
  const dy = wy - eyCenterY;
  if (dy > 0.32 || dy < -0.54) return;

  // Hollow nose bridge, gaunt motionless cheeks, and a TAUT, KNOWING STALKER SMILE creeping across the lower face in the last second!
  let faceGhost = 0;
  let smileMask = 0;
  let smileGlint = 0;
  let smileRed = 0;
  if (dy < -0.01 && Math.abs(wx) < 0.42) {
    // Gaunt vertical nose-bridge highlight + cold nose tip & shadowed nostrils
    const noseLine =
      Math.exp(-Math.pow(wx / 0.015, 2)) *
      smoothstep(-0.155, -0.04, dy) *
      smoothstep(0.04, -0.05, dy) *
      0.19;
    const noseTip =
      Math.exp(-Math.pow(wx / 0.025, 2)) *
      Math.exp(-Math.pow((dy + 0.145) / 0.016, 2)) *
      0.14;
    const nostrils =
      Math.exp(-Math.pow((Math.abs(wx) - 0.035) / 0.012, 2)) *
      Math.exp(-Math.pow((dy + 0.158) / 0.009, 2)) *
      0.10;

    // Gaunt, cold, NON-Duchenne cheekbones — upper face stays unnervingly still while ONLY the mouth stretches!
    const cheekBone =
      Math.exp(-Math.pow((Math.abs(wx) - 0.228) / 0.056, 2)) *
      Math.exp(-Math.pow((dy + 0.128) / 0.032, 2)) *
      0.17;

    // Subtle taut chin contour beneath the stretched lower lip
    const chinHint =
      Math.exp(-Math.pow(wx / 0.072, 2)) *
      Math.exp(-Math.pow((dy + 0.375) / 0.020, 2)) *
      (0.09 + 0.06 * state.smileOpen);

    faceGhost = (noseLine + noseTip + nostrils + cheekBone + chinHint) * state.eyesPresence;

    // PREDATORY STALKER SMILE (sociopathic / non-Duchenne):
    //   - Completely flat, thin, deadpan closed mouth while eyes stare (sm = 0)
    //   - In the final second (sm -> 1), thin bloodless lips pull tautly outward into a flat-centered,
    //     subtly asymmetric knowing smile (right corner hooks slightly higher & sharper), with tight
    //     clenched teeth barely gleaming through the narrow stretched parting and deep pinched corner creases!
    const sm = state.smileOpen;
    if (dy < -0.14 && dy > -0.42) {
      // Subtle real-human asymmetry: right side stretches a touch wider & hooks slightly higher ("I see you")
      const sideBias = wx >= 0 ? 1.05 : 0.95;
      const halfW = mix(0.132, 0.244, sm) * sideBias;
      const absX = Math.abs(wx);
      const nxM = absX / halfW;

      // Flat, controlled, tense across the middle — then deliberately hooked upward at the pulled corners!
      const hookLift = Math.pow(nxM, 2.35) * mix(0.002, 0.066, sm);
      const asymTilt = wx * 0.044 * sm;
      const mouthBaseY = -0.272;
      const seamY = mouthBaseY + hookLift + asymTilt;

      if (nxM < 1.32) {
        const arch = Math.max(0, 1 - nxM * nxM);
        // Very tight, clenched parting (thin slit — NOT a big open friendly laugh!):
        // lips stay pressed nearly shut until sm > 0.25, then pull tightly over clenched upper teeth
        const partT = smoothstep(0.22, 0.95, sm);
        const halfGap = mix(0.002, 0.017, partT) * Math.pow(arch, 0.65);
        const cupidDip = -0.004 * Math.exp(-Math.pow(wx / 0.026, 2)) * arch;
        const upperY = seamY + halfGap * 0.78 + cupidDip;
        const lowerY = seamY - halfGap * 1.05;

        // Sharp, pinched tension creases & parenthesis folds carved tightly around the pulled mouth corners
        if (sm > 0.08) {
          const cornerX = halfW + 0.010;
          const cornerY = mouthBaseY + mix(0.002, 0.066, sm) + (wx >= 0 ? 1 : -1) * halfW * 0.044 * sm;
          // Deep shadowed pocket dimple dug right into the hooked corner of the mouth
          const dimpleDist2 = Math.pow((absX - (halfW - 0.004)) / 0.018, 2) + Math.pow((dy - cornerY) / 0.016, 2);
          if (dimpleDist2 < 2.2) {
            smileMask = Math.max(smileMask, Math.exp(-dimpleDist2 * 1.4) * 0.85 * sm);
          }
          // Taut, razor-clean lit skin fold curving tightly around the outer corner & up toward the hollow cheek
          const foldCurveX = cornerX + 0.012 + Math.pow(Math.max(0, dy - cornerY), 1.4) * 0.35 - Math.max(0, cornerY - dy) * 0.22;
          const tensionFold =
            Math.exp(-Math.pow((absX - foldCurveX) / 0.013, 2)) *
            Math.exp(-Math.pow((dy - (cornerY + 0.022)) / 0.062, 2)) *
            0.34 *
            sm;
          faceGhost = Math.max(faceGhost, tensionFold * state.eyesPresence);
        }

        if (nxM < 1.02) {
          const widthFade = smoothstep(1.02, 0.72, nxM);

          // Thin, stretched, bloodless upper & lower lip edges pulled tight across the jaw
          const upperEdge =
            Math.exp(-Math.pow((dy - (upperY + 0.009)) / 0.0085, 2)) *
            widthFade *
            mix(0.18, 0.38, sm);
          const lowerEdge =
            Math.exp(-Math.pow((dy - (lowerY - 0.010)) / 0.0095, 2)) *
            widthFade *
            mix(0.22, 0.44, sm);
          // Crisp cold highlight along the tense lower lip ridge
          const lowerHighlight =
            Math.exp(-Math.pow((dy - (lowerY - 0.010)) / 0.006, 2)) *
            Math.exp(-Math.pow(wx / 0.12, 2)) *
            mix(0.08, 0.18, sm);

          const lipVal = (upperEdge + lowerEdge + lowerHighlight) * state.eyesPresence;
          faceGhost = Math.max(faceGhost, lipVal);
          smileRed = Math.max(smileRed, (upperEdge + lowerEdge) * 0.26 * state.eyesPresence);

          // Razor-dark mouth seam & narrow clenched-teeth gleam right between the stretched thin lips
          if (dy <= upperY + 0.003 && dy >= lowerY - 0.003 && nxM < 0.98) {
            const innerFade = smoothstep(0.98, 0.70, nxM);
            smileMask = Math.max(smileMask, 0.96 * innerFade * state.eyesPresence);

            if (partT > 0.05 && dy < upperY && dy > lowerY && nxM < 0.88) {
              // Tight, pale clenched teeth glinting coldly inside the narrow stretched lip slit!
              const tV = (dy - lowerY) / Math.max(0.002, upperY - lowerY);
              const teethWidthFade = smoothstep(0.88, 0.26, nxM);
              // Fine, realistic human teeth rhythm (tight, even, NOT monster fangs!)
              const toothPhase = wx * (78.0 + absX * 36.0);
              const toothSlit = 0.48 + 0.52 * smoothstep(0.10, 0.46, 0.5 + 0.5 * Math.cos(toothPhase));
              // Thin dark shadow under upper lip & crisp clenched edge
              const vertProfile = smoothstep(0.0, 0.28, tV) * smoothstep(1.0, 0.68, tV);
              const clenchedTeeth = (0.68 * toothSlit) * vertProfile * teethWidthFade * partT;

              // Subtle cold wet gleam right on the central clenched teeth
              const wetGlint =
                absX < 0.11
                  ? toothSlit * vertProfile * Math.exp(-Math.pow(wx / 0.095, 2)) * 0.16 * partT
                  : 0;

              faceGhost = Math.max(faceGhost * 0.12, clenchedTeeth * state.eyesPresence);
              smileGlint = wetGlint * state.eyesPresence;
            } else {
              // Deep dark closed-lip seam line cutting cleanly across the pale taut lips
              faceGhost *= 0.18;
            }
          }
        }
      }
    }
  }

  // Mirror across X to evaluate left & right eyes identically
  const sx = Math.abs(wx) - eyHalfSep;
  const sideSign = wx < 0 ? -1 : 1;
  if (Math.abs(sx) > 0.28 || dy < -0.22) {
    out[0] = faceGhost;
    out[1] = smileGlint;
    out[2] = smileMask;
    out[3] = smileRed;
    return;
  }

  // 1. Deep, sleepless, gaunt bruised orbital hollows & menacing lowered Kubrick-stare brow!
  const sockD = (sx * sx) / (0.215 * 0.215) + ((dy + 0.014) * (dy + 0.014)) / (0.148 * 0.148);
  const darkSocket = sockD < 2.1 ? Math.exp(-sockD * 1.25) * state.eyesPresence : 0;

  // Low, tense predatory brow pressing down toward the nose bridge (subtle menace, NOT cartoon horns)
  const browY = 0.070 + sx * 0.24 - sx * sx * 0.34;
  const browArc = Math.exp(-Math.pow((dy - browY) / 0.017, 2)) * Math.exp(-Math.pow((sx - 0.01) / 0.19, 2));
  // Pronounced sleepless hollowed under-eye bags + sharp taut frown furrow between the brows
  const lowerBag = Math.exp(-Math.pow((dy + 0.062 - sx * sx * 0.48) / 0.016, 2)) * Math.exp(-sx * sx * 18.0);
  const frownCrease =
    Math.exp(-Math.pow((Math.abs(wx) - 0.032) / 0.009, 2)) *
    Math.exp(-Math.pow((dy - 0.056) / 0.048, 2));
  const ghostBone =
    Math.max(faceGhost, (browArc * 0.34 + lowerBag * 0.22 + frownCrease * 0.30) * state.eyesPresence);

  // 2. Unhinged, sleepless stalker stare (Sanpaku horror):
  //    - Wide exposed cold pale sclera around & beneath a small sunken iris
  //    - Heavy tense upper lid pressing right over the top edge of the iris
  //    - Lifeless pale-ash iris framed by a stark black limbal ring & whisper of dark blood shadow
  //    - Unnaturally tight, razor-small pitch-black pinpoint-vertical pupil (ZERO cute puppy-eye roundness!)
  const innerTilt = sx * 0.11;
  const eyeW = 0.162;
  const nx = sx / eyeW;
  let eyeLum = ghostBone;
  let glint = 0;
  let eyeRed = 0;

  if (Math.abs(nx) < 1.0) {
    const arch = 1 - nx * nx;
    const innerPress = smoothstep(0.09, -0.14, sx) * 0.014;
    const upperY = 0.044 * Math.pow(arch, 0.56) + innerTilt - innerPress;
    // Slightly pulled-down lower lid exposing cold white beneath the iris (classic Sanpaku terror!)
    const lowerY = -0.050 * Math.pow(arch, 0.72) + innerTilt * 0.30;

    if (dy < upperY && dy > lowerY) {
      const topFade = smoothstep(upperY, upperY - 0.009, dy);
      const botFade = smoothstep(lowerY, lowerY + 0.008, dy);
      const cornerFade = smoothstep(1.0, 0.68, Math.abs(nx));
      // Heavy overhanging shadow from the lowered brow
      const lidShadow = 0.24 + 0.76 * smoothstep(upperY, upperY - 0.022, dy);

      const ix = wx - (sideSign * eyHalfSep + state.eyeGazeX);
      // Slight upward-locked gaze from beneath lowered brow (Kubrick stare!)
      const iy = dy - (state.eyeGazeY + 0.006);
      const rIris = Math.sqrt(ix * ix + iy * iy);

      const irisRadius = 0.045;
      // Tiny, razor-pinched pitch-black pinpoint-vertical pupil (cold, predatory, unmistakably uncanny!)
      const pupilNorm = (ix * ix) / (0.0092 * 0.0092) + (iy * iy) / (0.0255 * 0.0255);

      let eyeballVal: number;
      if (rIris > irisRadius) {
        // Stark cold sleepless pale-grey sclera with bruised shadowed corners & faint bloodshot threads
        const cornerShadow = 0.26 + 0.74 * smoothstep(0.95, 0.22, Math.abs(nx));
        const veins = Math.pow(Math.abs(Math.sin(Math.atan2(iy, ix) * 9.0 + rIris * 44.0)), 6.0);
        const cornerBlood = smoothstep(0.36, 0.92, Math.abs(nx));
        eyeballVal = (0.58 * cornerShadow + 0.12 * veins * cornerBlood) * cornerFade * lidShadow;
        eyeRed = (0.12 + 0.36 * veins * cornerBlood) * topFade * botFade * state.eyesPresence;
      } else if (pupilNorm > 1.0) {
        // Stark dark outer limbal ring enclosing a dead, pale-ash / cold-oxblood ring staring around the tiny black pinpoint!
        const tIris = rIris / irisRadius;
        const radAngle = Math.atan2(iy, ix);
        const stria = 0.72 + 0.28 * Math.sin(radAngle * 14.0 + tIris * 6.0);
        const outerBlackRing = smoothstep(1.0, 0.76, tIris);
        const innerFire = Math.exp(-Math.max(0, pupilNorm - 1.0) * 1.3) * 0.24;
        eyeballVal = (0.08 + 0.34 * stria * outerBlackRing + innerFire) * lidShadow;
        eyeRed = (0.46 + innerFire * 1.15) * topFade * botFade * state.eyesPresence;
      } else {
        // Razor-small void-black pinpoint pupil locked straight onto the viewer
        eyeballVal = 0.001;
        eyeRed = 0;
      }

      // Single cold, needle-tiny dead reflection (NOT a glossy cute anime catchlight!)
      const gx = ix + 0.011;
      const gy = iy - 0.008;
      const gDist2 = gx * gx + gy * gy;
      if (gDist2 < 0.00014) {
        glint = Math.exp(-gDist2 / 0.000042) * 0.58 * topFade * state.eyesPresence;
      }

      eyeLum = Math.max(ghostBone * 0.22, eyeballVal * topFade * botFade * state.eyesPresence);
    } else {
      // Tense upper-eyelid shadow crease
      const lidCrease = Math.exp(-Math.pow((dy - (upperY + 0.009)) / 0.006, 2)) * arch;
      eyeLum = Math.max(0, ghostBone + lidCrease * 0.24 * state.eyesPresence);
    }
  }

  out[0] = eyeLum;
  out[1] = Math.max(glint, smileGlint);
  out[2] = Math.max(darkSocket, smileMask);
  out[3] = Math.max(eyeRed, smileRed);
}

const _handTmp = new Float32Array(3);
const _handDxTmp = new Float32Array(3);
const _handDyTmp = new Float32Array(3);
const _eyeTmp = new Float32Array(4);
const _totalCells = FG_COLS * FG_ROWS;

// Precompute static organic frosted-glass condensation field ONCE
const _baseFogField = new Float32Array(_totalCells);
const _beadField = new Float32Array(_totalCells);
let _fogFieldReady = false;

function ensureStaticFogField(): void {
  if (_fogFieldReady) return;
  _fogFieldReady = true;
  const cols = FG_COLS;
  const rows = FG_ROWS;
  const aspect = cols / (rows * CELL_ASPECT);

  for (let row = 0; row < rows; row++) {
    const wy = 1 - ((row + 0.5) / rows) * 2;
    const rowOff = row * cols;
    for (let col = 0; col < cols; col++) {
      const wx = (((col + 0.5) / cols) * 2 - 1) * aspect;
      const i = rowOff + col;

      const n1 = fbm2(wx * 1.35 + 3.7, wy * 1.35 - 1.9);
      const n2 = noise2(wx * 5.4 - 2.1, wy * 5.4 + 4.3);
      const edgeDist2 = (wx / aspect) * (wx / aspect) * 0.65 + wy * wy * 0.75;
      const frost = clamp(0.46 + n1 * 0.44 + (n2 - 0.5) * 0.14 + edgeDist2 * 0.16, 0.34, 0.98);
      _baseFogField[i] = frost;

      const streak = noise2(wx * 22.0, wy * 2.4 + 11.0);
      const bead = hash2(col * 3 + 7, row * 5 + 13);
      _beadField[i] = streak > 0.78 && bead > 0.86 ? (bead - 0.86) / 0.14 : 0;
    }
  }
}

export function renderFogGlassFrame(frameIndex: number): AsciiFrame {
  ensureStaticFogField();

  const idx = ((frameIndex % FG_TOTAL_FRAMES) + FG_TOTAL_FRAMES) % FG_TOTAL_FRAMES;
  const u = idx / FG_TOTAL_FRAMES;
  const state = buildHandGlassState(u);

  const cols = FG_COLS;
  const rows = FG_ROWS;
  const chars = new Uint8Array(_totalCells);
  const rgb = new Uint8Array(_totalCells * 3);

  const aspect = cols / (rows * CELL_ASPECT);
  const invScale = 1 / state.scale;
  const stamps = state.wipeStamps;
  const stampCount = stamps.length;
  const hasKnuckles = state.knucklePoints.length > 0 && state.knockImpact > 0.04;
  const hasEyes = state.eyesPresence > 0.01;

  for (let row = 0; row < rows; row++) {
    const wy = 1 - ((row + 0.5) / rows) * 2;
    const rowOff = row * cols;

    for (let col = 0; col < cols; col++) {
      const wx = (((col + 0.5) / cols) * 2 - 1) * aspect;
      const cellIdx = rowOff + col;

      // 1. Condensation fog thickness minus the hand's persistent swept wipe arcs
      let fog = _baseFogField[cellIdx];
      let wipeCleared = 0;
      let wetEdge = 0;

      if (stampCount > 0) {
        let minEllip = 10.0;
        let maxClear = 0.0;
        for (let s = 0; s < stampCount; s++) {
          const st = stamps[s];
          const dx = wx - st.x;
          const dy = wy - st.y;
          if (dx * dx + dy * dy > 0.29) continue;
          const rx = (dx * st.cosA + dy * st.sinA) / st.rx;
          const ry = (-dx * st.sinA + dy * st.cosA) / st.ry;
          const e = Math.sqrt(rx * rx + ry * ry);
          if (e < minEllip) minEllip = e;
          if (e < 1.15) {
            const streakTex = 0.90 + 0.10 * Math.sin(ry * 15.0 + rx * 4.0);
            const clear = (1 - smoothstep(0.72, 1.08, e)) * st.ageFade * streakTex;
            if (clear > maxClear) maxClear = clear;
          }
        }
        wipeCleared = clamp(maxClear, 0, 0.98);
        if (minEllip > 0.78 && minEllip < 1.24) {
          wetEdge = Math.exp(-Math.pow((minEllip - 0.98) / 0.12, 2)) * (1 - state.refogFactor);
        }
        fog = clamp(fog * (1 - wipeCleared) + wetEdge * 0.16, 0.0, 1.0);
      }

      // 2. Sculpted 2.5D realistic anatomical hand behind the glass
      let handCov = 0;
      let handContact = 0;
      let handShade = 0;
      let handRim = 0;

      if (
        state.visibility > 0.01 &&
        wx >= state.minX &&
        wx <= state.maxX &&
        wy >= state.minY &&
        wy <= state.maxY
      ) {
        const dx = (wx - state.cx) * invScale;
        const dy = (wy - state.cy) * invScale;
        const lx = dx * state.cosR + dy * state.sinR;
        const ly = -dx * state.sinR + dy * state.cosR;

        evalHand2D(lx, ly, state, _handTmp);
        const dHand = _handTmp[0];
        const localZ = _handTmp[1];
        const creaseShade = _handTmp[2];
        const handDepth = state.baseZ + localZ;

        // Real frosted-glass optical blur: deeper behind thicker fog = softer ghostly shadow
        const blur = 0.016 + fog * (0.044 + handDepth * 0.34);
        handCov = (1 - smoothstep(-blur * 0.45, blur, dHand)) * state.visibility;

        if (handCov > 0.01 && dHand < 0.025) {
          // Real 2.5D anatomical surface normal via 2-tap heightfield gradient (only inside the hand silhouette!)
          const eps = 0.022;
          evalHand2D(lx + eps, ly, state, _handDxTmp);
          evalHand2D(lx, ly + eps, state, _handDyTmp);

          // Combine SDF edge slope + anatomical depth slope for realistic rounded cylindrical fingers & hollow palm!
          const h0 = Math.max(0, -dHand) * 0.55 - localZ * 0.85;
          const hx = Math.max(0, -_handDxTmp[0]) * 0.55 - _handDxTmp[1] * 0.85;
          const hy = Math.max(0, -_handDyTmp[0]) * 0.55 - _handDyTmp[1] * 0.85;
          let nx = (h0 - hx) / eps;
          let ny = (h0 - hy) / eps;
          let nz = 0.72;
          const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;

          // Grazing cool overhead-left directional light sculpting every finger cylinder, knuckle, and palm mound
          const keyLight = clamp(nx * -0.46 + ny * 0.54 + nz * 0.70, 0.06, 1.0);
          const fresnelRim = Math.pow(clamp(1 - nz, 0, 1), 1.8) * (0.45 + 0.55 * keyLight);

          // Realistic glass-contact pressure map: fingertips, heel pads & striking knuckles press bright & flush,
          // while the arched palm hollow and finger sides recede darker into shadow!
          const press = Math.pow(clamp(1 - smoothstep(0.005, 0.095, handDepth), 0, 1), 1.35);
          const inside = 1 - smoothstep(-0.028, 0.012, dHand);

          // Fingertip cushion pads press extra flush when wiping flat!
          let tipPadBoost = 0;
          if (state.fistAmount < 0.45 && state.fingertipPads.length > 0) {
            for (let t = 0; t < state.fingertipPads.length; t++) {
              const tp = state.fingertipPads[t];
              const tx = lx - tp.lx;
              const ty = ly - tp.ly;
              const td2 = tx * tx + ty * ty;
              const tr2 = tp.r * tp.r;
              if (td2 < tr2 * 1.4) {
                tipPadBoost = Math.max(tipPadBoost, Math.exp(-td2 / (tr2 * 0.65)) * (1 - state.fistAmount));
              }
            }
          }

          handContact = clamp((inside * press + tipPadBoost * 0.35 * press) * (1 - creaseShade * 0.55), 0, 1) * state.visibility;
          const depthAtten = 1 - clamp(handDepth * 0.72, 0, 0.78);
          handShade = inside * keyLight * depthAtten * (1 - creaseShade * 0.62) * state.visibility;
          handRim = fresnelRim * inside * (1 - fog * 0.55) * state.visibility;
        }
      }

      // 3. Crisp knuckle-impact condensation prints & subtle glass vibration ring during knocks
      let knockHighlight = 0;
      let knockRipple = 0;
      if (hasKnuckles) {
        for (let k = 0; k < state.knucklePoints.length; k++) {
          const kp = state.knucklePoints[k];
          const kdx = wx - kp.x;
          const kdy = wy - kp.y;
          const kd2 = kdx * kdx + kdy * kdy;
          const r2 = kp.r * kp.r;
          if (kd2 < r2 * 2.2) {
            knockHighlight = Math.max(knockHighlight, Math.exp(-kd2 / (r2 * 0.55)) * state.knockImpact);
          }
        }
        const rdx = wx - state.knockX;
        const rdy = wy - state.knockY;
        const rDist = Math.sqrt(rdx * rdx + rdy * rdy);
        const ringR = 0.08 + (1 - state.knockImpact) * 0.42;
        const ring = Math.exp(-Math.pow((rDist - ringR) / 0.028, 2)) * state.knockImpact * 0.55;
        knockRipple = ring * (0.3 + 0.7 * fog);
      }

      // 4. TWO SCARY EYES staring through the cleared dark window right before the fog returns!
      let eyeLum = 0;
      let eyeGlint = 0;
      let eyeSocket = 0;
      let eyeRed = 0;
      if (hasEyes) {
        evalScaryEyes(wx, wy, state, _eyeTmp);
        // Eyes sit behind the glass: razor-sharp where wiped clear, swallowed & blurred as condensation fog returns!
        const clearReveal = Math.pow(clamp(1 - fog * 1.15, 0, 1), 1.25);
        eyeLum = _eyeTmp[0] * clearReveal;
        eyeGlint = _eyeTmp[1] * clearReveal;
        eyeSocket = _eyeTmp[2] * clearReveal;
        eyeRed = _eyeTmp[3] * clearReveal;
      }

      // 5. Tiny glistening condensation droplet trickling slowly down inside the cleared wiped glass
      let droplet = 0;
      if (wipeCleared > 0.35 && state.refogFactor < 0.7) {
        const dropCellX = Math.floor(wx * 9.0);
        const dropPhase = hash2(dropCellX * 19 + 3, 71);
        if (dropPhase > 0.55) {
          const dropX = (dropCellX + 0.5 + (dropPhase - 0.75) * 0.5) / 9.0;
          const dropY = 0.42 - ((u * 1.45 + dropPhase * 2.0) % 1.15);
          const ddx = wx - dropX;
          const ddy = wy - dropY;
          if (ddx * ddx + ddy * ddy < 0.00055) {
            droplet = 0.85 * wipeCleared * (1 - state.refogFactor);
          } else if (Math.abs(ddx) < 0.008 && wy > dropY && wy < dropY + 0.16) {
            droplet = Math.max(droplet, 0.24 * (1 - (wy - dropY) / 0.16) * wipeCleared * (1 - state.refogFactor));
          }
        }
      }

      // 6. Composite nocturnal frosted-glass lighting, realistic sculptural hand & chilling eyes
      const fogLight = fog * (0.28 + 0.08 * _beadField[cellIdx]) + wetEdge * 0.14;
      const shadowOcclusion = handCov * (0.72 - handContact * 0.38) * fog;
      const baseFogLum = Math.max(0.0, fogLight * (1 - shadowOcclusion) * (1 - eyeSocket * 0.65));

      const clearHandBody = handShade * (1 - fog * 0.82) * 0.44 + handRim * 0.30;
      const skinContactGlow = handContact * (0.46 + 0.24 * fog);
      const impactGlow = knockHighlight * 0.52 + knockRipple * 0.26 + droplet * 0.62;
      const eyesTotal = eyeLum * 0.92 + eyeGlint * 1.15;

      const totalLum = clamp(baseFogLum + clearHandBody + skinContactGlow + impactGlow + eyesTotal, 0, 1);

      if (totalLum < 0.032) {
        chars[cellIdx] = 32;
        continue;
      }

      // Color choreography:
      //   - Frosted mist: cold nocturnal blue-slate (#8ca0b8)
      //   - Pressed human hand: lifelike subtle warm pale ivory-skin tint (#dcd1c6) contrasting against cold glass
      //   - Scary eyes: cold ghostly sclera with a restrained touch of dark crimson in the iris & corners,
      //     plus crisp icy-white cornea catchlights!
      const warmTouch = clamp(skinContactGlow * 1.45 + knockHighlight * 1.35 + clearHandBody * 0.95, 0, 1);
      const icyGlint = clamp(droplet + wetEdge * 0.6 + knockRipple + eyeGlint * 1.4, 0, 1);
      const eerieEyeTint = clamp(eyeLum * 1.6, 0, 1);

      let cr = totalLum * mix(0.68, 0.96, warmTouch) + icyGlint * 0.18;
      let cg = totalLum * mix(0.79, 0.91, warmTouch) + icyGlint * 0.22;
      let cb = totalLum * mix(0.94, 0.85, warmTouch) + icyGlint * 0.26;

      if (eerieEyeTint > 0.02) {
        const redTouch = clamp(eyeRed * 0.92 * (1 - eyeGlint * 0.90), 0, 0.76);
        // Sickly cold dead-ash sclera + subtle dark blood-rust undertone inside the iris + needle-cold reflection
        const eyeR = totalLum * mix(0.82, 1.08, redTouch) + eyeGlint * 0.26;
        const eyeG = totalLum * mix(0.86, 0.34, redTouch) + eyeGlint * 0.28;
        const eyeB = totalLum * mix(0.90, 0.32, redTouch) + eyeGlint * 0.30;
        cr = mix(cr, eyeR, eerieEyeTint);
        cg = mix(cg, eyeG, eerieEyeTint);
        cb = mix(cb, eyeB, eerieEyeTint);
      }

      cr = clamp(cr, 0, 1);
      cg = clamp(cg, 0, 1);
      cb = clamp(cb, 0, 1);

      const isCrispDetail =
        skinContactGlow > 0.10 ||
        clearHandBody > 0.10 ||
        knockHighlight > 0.15 ||
        droplet > 0.25 ||
        wetEdge > 0.45 ||
        eyesTotal > 0.06;

      let code: number;
      if (eyeGlint > 0.30) {
        code = 42; // Cold pinprick '*' wet reflection (sinister, never a glossy cartoon sparkle!)
      } else if (!isCrispDetail && fog > 0.22) {
        const fIdx = Math.min(FOG_GLYPHS.length - 1, Math.max(1, Math.floor(totalLum * (FOG_GLYPHS.length * 1.9))));
        code = FOG_GLYPHS.charCodeAt(fIdx);
      } else {
        const rIdx = Math.min(RAMP_LEN - 1, Math.max(1, Math.floor(Math.pow(totalLum, 0.88) * (RAMP_LEN - 1) + 0.35)));
        code = SHADE_RAMP.charCodeAt(rIdx);
      }

      chars[cellIdx] = code;
      const p = cellIdx * 3;
      rgb[p] = Math.min(255, Math.round(cr * 255));
      rgb[p + 1] = Math.min(255, Math.round(cg * 255));
      rgb[p + 2] = Math.min(255, Math.round(cb * 255));
    }
  }

  // Visual pure-ASCII "tap" / "tap" / "TAP." words originating directly from the knocking knuckles
  // (always visible on the foggy glass even when volume is muted!)
  const knockCol = Math.round(((state.knockX / aspect + 1) * 0.5) * cols);
  const knockRow = Math.round(((1 - state.knockY) * 0.5) * rows);
  const tapCues: ReadonlyArray<{
    start: number;
    dur: number;
    text: string;
    offX: number;
    offY: number;
    driftX: number;
    driftY: number;
    bright: number;
  }> = [
    { start: 52, dur: 22, text: 't a p', offX: 8, offY: -3, driftX: 11, driftY: -5, bright: 0.92 },
    { start: 66, dur: 22, text: 't a p', offX: -14, offY: -4, driftX: -11, driftY: -5, bright: 0.96 },
    { start: 92, dur: 24, text: 'T A P .', offX: 9, offY: -5, driftX: 13, driftY: -6, bright: 1.0 },
  ];

  for (let i = 0; i < tapCues.length; i++) {
    const cue = tapCues[i];
    if (idx < cue.start || idx >= cue.start + cue.dur) continue;
    const t = (idx - cue.start) / cue.dur;
    const easeOut = 1 - (1 - t) * (1 - t);
    const alpha = Math.sin(Math.min(1, t * 4.5) * (Math.PI * 0.5)) * Math.pow(1 - t, 1.35);
    if (alpha < 0.06) continue;

    const baseCol = Math.round(knockCol + cue.offX + cue.driftX * easeOut);
    const baseRow = Math.round(knockRow + cue.offY + cue.driftY * easeOut);
    if (baseRow < 2 || baseRow >= rows - 2) continue;

    // Subtle darkened halo right behind the letters so the word reads crisply against frosted mist
    for (let dr = -1; dr <= 1; dr++) {
      const rr = baseRow + dr;
      for (let dc = -1; dc <= cue.text.length; dc++) {
        const cc = baseCol + dc;
        if (cc < 1 || cc >= cols - 1) continue;
        const ci = rr * cols + cc;
        const p = ci * 3;
        const dim = 1 - alpha * (dr === 0 ? 0.62 : 0.34);
        rgb[p] = Math.round(rgb[p] * dim);
        rgb[p + 1] = Math.round(rgb[p + 1] * dim);
        rgb[p + 2] = Math.round(rgb[p + 2] * dim);
      }
    }

    const rCol = Math.min(255, Math.round((215 + 40 * cue.bright) * alpha + 65 * (1 - alpha)));
    const gCol = Math.min(255, Math.round((224 + 31 * cue.bright) * alpha + 74 * (1 - alpha)));
    const bCol = Math.min(255, Math.round((238 + 17 * cue.bright) * alpha + 88 * (1 - alpha)));

    for (let k = 0; k < cue.text.length; k++) {
      const ch = cue.text.charCodeAt(k);
      if (ch === 32) continue;
      const cc = baseCol + k;
      if (cc < 1 || cc >= cols - 1) continue;
      const ci = baseRow * cols + cc;
      chars[ci] = ch;
      const p = ci * 3;
      rgb[p] = rCol;
      rgb[p + 1] = gCol;
      rgb[p + 2] = bCol;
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

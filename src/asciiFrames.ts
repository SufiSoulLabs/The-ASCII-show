import { CELL_ASPECT, type AnimationPhase, type AsciiFrame } from './frameTypes';
export { CELL_ASPECT, type AnimationPhase, type AsciiFrame };

export type ResolutionMode = 'standard' | 'ultra';

export const RESOLUTION_PRESETS: Record<ResolutionMode, { cols: number; rows: number }> = {
  standard: { cols: 280, rows: 126 },
  ultra: { cols: 340, rows: 154 },
};

export let GRID_COLS = RESOLUTION_PRESETS.standard.cols;
export let GRID_ROWS = RESOLUTION_PRESETS.standard.rows;
export const BASE_FPS = 30;
const TIME_SCALE = 20 / BASE_FPS;

// Perspective 85mm portrait cinema camera looking at the rain-slicked midnight boulevard
const WORLD_HEIGHT = 2.08;
const GROUND_Y = 1.83;
const BASE_CAM_Y = 0.94;
const BASE_CAM_Z = 3.95;
let CAM_X = 0;
let CAM_Y = BASE_CAM_Y;
let CAM_Z = BASE_CAM_Z;
let LAMP_DIM = 1.0;
let PIXELS_PER_UNIT_Y = (GRID_ROWS - 1) / WORLD_HEIGHT;
let COLS_PER_UNIT_X = PIXELS_PER_UNIT_Y * CELL_ASPECT;
let FOCAL_Y = BASE_CAM_Z * PIXELS_PER_UNIT_Y;
let FOCAL_X = BASE_CAM_Z * COLS_PER_UNIT_X;
let SCALE_X = 1.0;
let SCALE_Y = 1.0;

function applyResolution(mode: ResolutionMode) {
  const preset = RESOLUTION_PRESETS[mode];
  if (GRID_COLS === preset.cols && GRID_ROWS === preset.rows) return;
  GRID_COLS = preset.cols;
  GRID_ROWS = preset.rows;
  PIXELS_PER_UNIT_Y = (GRID_ROWS - 1) / WORLD_HEIGHT;
  COLS_PER_UNIT_X = PIXELS_PER_UNIT_Y * CELL_ASPECT;
  FOCAL_Y = BASE_CAM_Z * PIXELS_PER_UNIT_Y;
  FOCAL_X = BASE_CAM_Z * COLS_PER_UNIT_X;
  SCALE_X = GRID_COLS / 280;
  SCALE_Y = GRID_ROWS / 126;
}

// Vintage cast-iron boulevard streetlamp position (he walks right in front of & underneath its warm glow!)
const LAMP_X = 0.88;
const LAMP_Y = 0.28;
const LAMP_Z = -0.30;

// 32-level perceptually smooth pure 7-bit ASCII tonal ramp (zero noisy punctuation like ! ? 1)
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
// Top-heavy / bottom-heavy sub-cell glyphs for crisp horizontal edge anti-aliasing (brim, eyelids, lips, soles)
const TOP_EDGE_GLYPHS = " '`^,-~=+*";
const BOT_EDGE_GLYPHS = " .,_:;+=#";

// Material IDs for 1940s film-noir detective trench coat, weathered felt fedora, wet optics & human anatomy
const MAT_WATER = 0;
const MAT_SKIN = 1;
const MAT_HAIR = 2;
const MAT_JACKET = 3;
const MAT_LAPEL = 4;
const MAT_SHIRT = 5;
const MAT_TIE = 6;
const MAT_PANTS = 10;
const MAT_SHOES = 11;
const MAT_EYE_WHITE = 12;
const MAT_IRIS = 13;
const MAT_LIP = 14;
const MAT_HAT = 15;
const MAT_HAT_BAND = 16;
const MAT_CIG = 18;
const MAT_EMBER = 19;
const MAT_LIGHTER = 20;

// 4x4 ordered Bayer dithering matrix normalized to [-0.5, +0.5]
const BAYER4 = [
  -0.46875, 0.03125, -0.34375, 0.15625,
  0.28125, -0.21875, 0.40625, -0.09375,
  -0.28125, 0.21875, -0.40625, 0.09375,
  0.46875, -0.03125, 0.34375, -0.15625,
];

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface FingerSeg {
  ax: number;
  ay: number;
  az: number;
  mx: number;
  my: number;
  mz: number;
  bx: number;
  by: number;
  bz: number;
  rBase: number;
  rMid: number;
  rTip: number;
}

interface HumanPose {
  manifest: number;
  rShoulderAngle: number;
  rElbowBend: number;
  rWristAngle: number;
  rFingerSpread: number;
  hatGrip: number;
  rPocket: number;
  hatTip: number;
  headNod: number;
  headTilt: number;
  headYaw: number;
  torsoSway: number;
  breath: number;
  blink: number;
  walkX: number;
  bodyYaw: number;
  walkCycle: number;
  walkAmount: number;
  lCup?: number;
  lighterRaise?: number;
  cigPresence?: number;
  emberGlow?: number;
  lighterPresence?: number;
  breeze?: number;
  eyeGazeX?: number;
  eyeGazeY?: number;
}

interface HumanRig {
  headC: Vec3;
  neckTop: Vec3;
  neckBot: Vec3;
  lShoulder: Vec3;
  rShoulder: Vec3;
  chestC: Vec3;
  waistC: Vec3;
  pelvisC: Vec3;
  // Classic gentleman's fedora transform
  hatBaseC: Vec3;
  hatPitch: number;
  hatRoll: number;
  cosHatPitch: number;
  sinHatPitch: number;
  cosHatRoll: number;
  sinHatRoll: number;
  // Left arm poised effortlessly with hand in trouser pocket (or smoothly cupping flame against the rain!)
  lElbow: Vec3;
  lWrist: Vec3;
  lCuffA: Vec3;
  lCuffB: Vec3;
  lPalmC: Vec3;
  lCup: number;
  // Right arm (tailored sleeve -> French cuff -> wristwatch -> articulated 5-finger hand)
  rElbow: Vec3;
  rWrist: Vec3;
  rSleeveEnd: Vec3;
  rCuffA: Vec3;
  rCuffB: Vec3;
  rPalmC: Vec3;
  rHandAngle: number;
  rFingers: FingerSeg[];
  // Noir cigarette & brushed-brass Zippo lighter anchors (body-local coords)
  cigBase: Vec3;
  cigTip: Vec3;
  cigPresence: number;
  emberGlow: number;
  lighterPos: Vec3;
  flamePos: Vec3;
  lighterPresence: number;
  // Contrapposto / natural counter-twisted bipedal walking legs & polished Oxfords
  lHip: Vec3;
  lKnee: Vec3;
  lCalf: Vec3;
  lAnkle: Vec3;
  lToe: Vec3;
  rHip: Vec3;
  rKnee: Vec3;
  rCalf: Vec3;
  rAnkle: Vec3;
  rToe: Vec3;
  blendK: number;
  seamK: number;
  headTilt: number;
  headNod: number;
  manifest: number;
  blink: number;
  armRaiseFactor: number;
  rPocket: number;
  walkX: number;
  bodyYaw: number;
  cosYaw: number;
  sinYaw: number;
  cosHead: number;
  sinHead: number;
  cosHeadYaw: number;
  sinHeadYaw: number;
  cosNod: number;
  sinNod: number;
  cosHand: number;
  sinHand: number;
  // Coat tail & silk tie gentle stride + midnight breeze sway
  coatSwayZ: number;
  coatBreezeX: number;
  tieSwayX: number;
  breeze: number;
  eyeGazeX: number;
  eyeGazeY: number;
  // Precomputed tight local arm bounds for zero-waste SDF culling
  lArmMinX: number;
  lArmMaxX: number;
  lArmMinY: number;
  lArmMaxY: number;
  rArmMinX: number;
  rArmMaxX: number;
  rArmMinY: number;
  rArmMaxY: number;
  // World-space AABB for ultra-fast ray-box culling
  boxMinX: number;
  boxMaxX: number;
  boxMinY: number;
  boxMaxY: number;
  boxMinZ: number;
  boxMaxZ: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smin(a: number, b: number, k: number): number {
  if (k <= 0.0001) return a < b ? a : b;
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0.0, 1.0);
  return b + (a - b) * h - k * h * (1.0 - h);
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

function sdSphere(px: number, py: number, pz: number, cx: number, cy: number, cz: number, r: number): number {
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

function sdEllipsoid(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number
): number {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  const dz = (pz - cz) / rz;
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const dx2 = dx / rx;
  const dy2 = dy / ry;
  const dz2 = dz / rz;
  const k1 = Math.sqrt(dx2 * dx2 + dy2 * dy2 + dz2 * dz2);
  return (k0 * (k0 - 1.0)) / k1;
}

function sdTaperedCapsule(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  rA: number,
  rB: number
): number {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const baLenSq = bax * bax + bay * bay + baz * baz;
  const h = baLenSq > 1e-6 ? clamp((pax * bax + pay * bay + paz * baz) / baLenSq, 0, 1) : 0;
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  const dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (rA + (rB - rA) * h);
}

/** Tapered rounded vertical cylinder (for sculpted Borsalino fedora crown & ribbon band) */
function sdBellCylinderY(
  px: number,
  py: number,
  pz: number,
  h: number,
  rBase: number,
  rWaist: number,
  rTop: number,
  roundR: number
): number {
  const halfH = h * 0.5;
  const u = clamp((py + halfH) / Math.max(h, 1e-4), 0, 1);
  const r =
    u < 0.5
      ? lerp(rTop, rWaist, smoothstep(0, 0.5, u))
      : lerp(rWaist, rBase, smoothstep(0.5, 1, u));
  const radial = Math.sqrt(px * px + pz * pz) - (r - roundR);
  const vert = Math.abs(py) - (halfH - roundR);
  const outR = radial > 0 ? radial : 0;
  const outV = vert > 0 ? vert : 0;
  const inside = radial > vert ? radial : vert;
  return Math.sqrt(outR * outR + outV * outV) + (inside < 0 ? inside : 0) - roundR;
}

function buildHumanRig(pose: HumanPose): HumanRig {
  const m = pose.manifest;
  const wa = pose.walkAmount * m;
  const wc = pose.walkCycle;
  const strideSin = Math.sin(wc);
  const strideCos = Math.cos(wc);

  // Rhythmic swagger: confident lateral glide, springy strut bounce, pelvic/shoulder counter-twist & shoulder roll
  const sway = (pose.torsoSway + wa * strideSin * 0.026) * m;
  const breath = pose.breath * m;
  const walkBob = wa * (-Math.pow(Math.abs(strideSin), 0.78) * 0.032 + 0.015);
  const riseY = lerp(0.18, 0, smoothstep(0, 0.78, m)) + walkBob;
  const widthScale = lerp(0.40, 1.0, smoothstep(0.05, 0.85, m));

  const hipTwistZ = wa * strideSin * 0.040;
  const shoulderTwistZ = -wa * strideSin * 0.044;
  const shoulderDip = wa * strideSin * 0.025;
  const breeze = (pose.breeze ?? 0) * m;
  const coatSwayZ = -wa * Math.sin(wc - 0.55) * 0.044 - Math.abs(breeze) * 0.014;
  const coatBreezeX = breeze * 0.024;
  const tieSwayX = breeze * 0.014 + wa * Math.sin(wc - 0.35) * 0.008;
  // Cool lean-back poise during saunter (shoulders relaxed back over hips, never hunched)
  const coolLeanZ = -wa * 0.014;

  const pelvisC: Vec3 = {
    x: sway * 0.28 - 0.018 * m * (1 - wa),
    y: 1.066 + riseY * 0.4,
    z: wa * 0.008,
  };
  const waistC: Vec3 = {
    x: sway * 0.56 - 0.010 * m * (1 - wa),
    y: 0.932 + riseY * 0.55,
    z: 0.005 + wa * 0.004,
  };
  const chestC: Vec3 = {
    x: sway * 0.84,
    y: 0.780 + riseY * 0.7 - breath,
    z: 0.016 + coolLeanZ,
  };

  const neckBot: Vec3 = { x: sway * 0.94, y: 0.652 + riseY * 0.8 - breath, z: -0.004 + coolLeanZ * 0.9 };
  const neckTop: Vec3 = {
    x: sway * 1.02 + pose.headTilt * 0.028,
    y: 0.566 + riseY * 0.88 - breath,
    z: 0.007 + coolLeanZ * 0.8,
  };

  // Head pivots smoothly forward-and-down around neckTop (with subtle double-time swagger groove during walk)
  const nod = (pose.headNod + wa * Math.sin(wc * 2 - 0.4) * 0.042) * m;
  const cosNod = Math.cos(nod);
  const sinNod = Math.sin(nod);
  const headYaw = pose.headYaw * m;
  const cosHeadYaw = Math.cos(headYaw);
  const sinHeadYaw = Math.sin(headYaw);
  const hOffY = -0.100;
  const hOffZ = 0.014;
  const headC: Vec3 = {
    x: sway * 1.06 + pose.headTilt * 0.056,
    y: neckTop.y + hOffY * cosNod + hOffZ * sinNod,
    z: neckTop.z - hOffY * sinNod + hOffZ * cosNod,
  };

  // Classic Borsalino gentleman's fedora perched at a dashing rake
  const tip = pose.hatTip * m;
  const hatLocalY = -0.056;
  const hatLocalZ = 0.004;
  const hatBaseC: Vec3 = {
    x: headC.x - hatLocalY * Math.sin(pose.headTilt) + tip * 0.026,
    y: headC.y + hatLocalY * cosNod + hatLocalZ * sinNod - tip * 0.012,
    z: headC.z - hatLocalY * sinNod + hatLocalZ * cosNod + tip * 0.028,
  };

  const hatPitch = nod * 0.94 + tip * 0.34 + 0.036 * m;
  const hatRoll = pose.headTilt + tip * 0.28 - 0.105 * m + wa * strideCos * 0.024;

  const lCup = (pose.lCup ?? 0) * m;
  const lighterRaise = (pose.lighterRaise ?? 0) * m;
  const cigPresence = (pose.cigPresence ?? 0) * m;
  const emberGlow = (pose.emberGlow ?? 0) * m;
  const lighterPresence = (pose.lighterPresence ?? 0) * m;

  // Exact head-local -> body-local point helper so cigarette & flame lock cleanly to his lips through every nod & yaw
  const cTiltFwd = Math.cos(pose.headTilt);
  const sTiltFwd = Math.sin(pose.headTilt);
  const headLocalToBody = (lx: number, ly: number, lz: number): Vec3 => {
    const hdx = lx * cTiltFwd - ly * sTiltFwd;
    const ny1 = lx * sTiltFwd + ly * cTiltFwd;
    const hdy = ny1 * cosNod + lz * sinNod;
    const hdz = -ny1 * sinNod + lz * cosNod;
    const hdx0 = hdx * cosHeadYaw + hdz * sinHeadYaw;
    const hdz0 = -hdx * sinHeadYaw + hdz * cosHeadYaw;
    return {
      x: headC.x + hdx0,
      y: headC.y + hdy,
      z: headC.z + hdz0,
    };
  };

  // Slim ivory cigarette angled rakishly from the right corner of his lips
  const cigBase = headLocalToBody(0.014, 0.054, 0.080);
  const cigTip = headLocalToBody(0.044, 0.068, 0.168);
  const flamePos: Vec3 = {
    x: cigTip.x + 0.005,
    y: cigTip.y + 0.007,
    z: cigTip.z + 0.004,
  };
  const lighterPos: Vec3 = {
    x: flamePos.x + 0.005,
    y: flamePos.y + 0.032,
    z: flamePos.z + 0.002,
  };

  const armRaiseFactor = clamp(Math.max((pose.rShoulderAngle - 0.22) / 1.35, pose.hatGrip, lighterRaise * 0.85), 0, 1);

  // Broad, sharply structured Savile Row roped shoulders with unmistakable swagger roll & drop
  const shoulderHalf = 0.192 * widthScale;
  const lShoulder: Vec3 = {
    x: chestC.x - shoulderHalf,
    y: 0.714 + riseY * 0.75 - breath + sway * 0.16 + 0.008 * m * (1 - wa) + shoulderDip - lCup * 0.014,
    z: 0.014 * m * (1 - wa * 0.45) - shoulderTwistZ + coolLeanZ,
  };
  const rShoulder: Vec3 = {
    x: chestC.x + shoulderHalf,
    y: 0.710 + riseY * 0.75 - breath - sway * 0.16 - armRaiseFactor * 0.020 - shoulderDip,
    z: -0.008 * m * (1 - wa * 0.45) + shoulderTwistZ + coolLeanZ,
  };

  // --- LEFT ARM: Hand-in-Pocket Swagger <-> Rain-Shielding Cupped Hand Beside Flame ---
  const armReach = smoothstep(0.15, 0.9, m);
  const upperLen = 0.252;
  const foreLen = 0.238;

  const lPocketElbow: Vec3 = {
    x: lShoulder.x - 0.072 * armReach,
    y: lShoulder.y + 0.236,
    z: -0.014 - shoulderTwistZ * 0.65,
  };
  const lPocketWrist: Vec3 = {
    x: pelvisC.x - 0.112 * armReach,
    y: pelvisC.y + 0.044,
    z: 0.048 + wa * 0.010,
  };

  let lElbow = lPocketElbow;
  let lWrist = lPocketWrist;
  let lPalmC: Vec3 = { x: lWrist.x, y: lWrist.y + 0.02, z: lWrist.z };

  if (lCup > 0.001) {
    // Smooth 2-bone IK lifts left hand cleanly to shield the lighter flame from the rain
    const lIkWrist: Vec3 = {
      x: flamePos.x - 0.072,
      y: flamePos.y + 0.044,
      z: flamePos.z + 0.004,
    };
    const ldx = lIkWrist.x - lShoulder.x;
    const ldy = lIkWrist.y - lShoulder.y;
    const ldz = lIkWrist.z - lShoulder.z;
    const lDist = clamp(Math.sqrt(ldx * ldx + ldy * ldy + ldz * ldz), 0.10, upperLen + foreLen - 0.008);
    const lux = ldx / lDist;
    const luy = ldy / lDist;
    const luz = ldz / lDist;
    const lAlong = (upperLen * upperLen + lDist * lDist - foreLen * foreLen) / (2 * lDist);
    const lPerpH = Math.sqrt(Math.max(0.0001, upperLen * upperLen - lAlong * lAlong));

    let lpx = -0.86;
    let lpy = 0.44;
    let lpz = 0.22;
    const lDot = lpx * lux + lpy * luy + lpz * luz;
    lpx -= lux * lDot;
    lpy -= luy * lDot;
    lpz -= luz * lDot;
    const lpLen = Math.sqrt(lpx * lpx + lpy * lpy + lpz * lpz) || 1;
    lpx /= lpLen;
    lpy /= lpLen;
    lpz /= lpLen;

    const lIkElbow: Vec3 = {
      x: lShoulder.x + lux * lAlong + lpx * lPerpH,
      y: lShoulder.y + luy * lAlong + lpy * lPerpH,
      z: lShoulder.z + luz * lAlong + lpz * lPerpH,
    };

    lElbow = {
      x: lerp(lPocketElbow.x, lIkElbow.x, lCup),
      y: lerp(lPocketElbow.y, lIkElbow.y, lCup),
      z: lerp(lPocketElbow.z, lIkElbow.z, lCup),
    };
    lWrist = {
      x: lerp(lPocketWrist.x, lIkWrist.x, lCup),
      y: lerp(lPocketWrist.y, lIkWrist.y, lCup),
      z: lerp(lPocketWrist.z, lIkWrist.z, lCup),
    };
    lPalmC = {
      x: lerp(lWrist.x, flamePos.x - 0.044, lCup),
      y: lerp(lWrist.y, flamePos.y + 0.016, lCup),
      z: lerp(lWrist.z, flamePos.z + 0.008, lCup),
    };
  }

  const lCuffA: Vec3 = {
    x: lerp(lElbow.x, lWrist.x, 0.84),
    y: lerp(lElbow.y, lWrist.y, 0.84),
    z: lerp(lElbow.z, lWrist.z, 0.84),
  };
  const lCuffB: Vec3 = {
    x: lerp(lElbow.x, lWrist.x, 0.96),
    y: lerp(lElbow.y, lWrist.y, 0.96),
    z: lerp(lElbow.z, lWrist.z, 0.96),
  };

  // --- RIGHT ARM: Relaxed Side <-> Pocket Swagger <-> Brim Tip IK <-> Lighter Flame IK ---
  const rPocket = pose.rPocket * armReach;

  const shAng = pose.rShoulderAngle * armReach;
  const foreAng = shAng + pose.rElbowBend * armReach;
  const sideElbow: Vec3 = {
    x: rShoulder.x + Math.sin(shAng) * upperLen * widthScale,
    y: rShoulder.y + Math.cos(shAng) * upperLen,
    z: rShoulder.z + 0.014,
  };
  const sideWrist: Vec3 = {
    x: sideElbow.x + Math.sin(foreAng) * foreLen,
    y: sideElbow.y + Math.cos(foreAng) * foreLen,
    z: sideElbow.z + 0.022,
  };

  // Effortless swagger pocket-tuck mirror of the left arm, staying neatly close to flanks in side profile
  const pocketElbow: Vec3 = {
    x: rShoulder.x + 0.072 * armReach,
    y: rShoulder.y + 0.236,
    z: -0.014 + shoulderTwistZ * 0.65,
  };
  const pocketWrist: Vec3 = {
    x: pelvisC.x + 0.112 * armReach,
    y: pelvisC.y + 0.044,
    z: 0.048 + wa * 0.010,
  };

  const fkElbow: Vec3 = {
    x: lerp(sideElbow.x, pocketElbow.x, rPocket),
    y: lerp(sideElbow.y, pocketElbow.y, rPocket),
    z: lerp(sideElbow.z, pocketElbow.z, rPocket),
  };
  const fkWrist: Vec3 = {
    x: lerp(sideWrist.x, pocketWrist.x, rPocket),
    y: lerp(sideWrist.y, pocketWrist.y, rPocket),
    z: lerp(sideWrist.z, pocketWrist.z, rPocket),
  };

  const solveRightArmIK = (targetWrist: Vec3, poleX: number, poleY: number, poleZ: number) => {
    const dx = targetWrist.x - rShoulder.x;
    const dy = targetWrist.y - rShoulder.y;
    const dz = targetWrist.z - rShoulder.z;
    const dist = clamp(Math.sqrt(dx * dx + dy * dy + dz * dz), 0.10, upperLen + foreLen - 0.008);
    const ux = dx / dist;
    const uy = dy / dist;
    const uz = dz / dist;

    const along = (upperLen * upperLen + dist * dist - foreLen * foreLen) / (2 * dist);
    const perpH = Math.sqrt(Math.max(0.0001, upperLen * upperLen - along * along));

    let px = poleX;
    let py = poleY;
    let pz = poleZ;
    const dot = px * ux + py * uy + pz * uz;
    px -= ux * dot;
    py -= uy * dot;
    pz -= uz * dot;
    const pLen = Math.sqrt(px * px + py * py + pz * pz) || 1;
    px /= pLen;
    py /= pLen;
    pz /= pLen;

    return {
      elbow: {
        x: rShoulder.x + ux * along + px * perpH,
        y: rShoulder.y + uy * along + py * perpH,
        z: rShoulder.z + uz * along + pz * perpH,
      },
      wrist: targetWrist,
    };
  };

  const grip = pose.hatGrip * armReach;
  let rElbow = fkElbow;
  let rWrist = fkWrist;
  let handAng = lerp(foreAng + pose.rWristAngle * armReach, -0.35, rPocket);

  if (grip > 0.001) {
    // Exact front-right snapped edge of the Borsalino fedora brim in hat-local coords (including headYaw)
    const bx0 = 0.122;
    const by0 = 0.015;
    const bz0 = 0.072;
    const cR = Math.cos(hatRoll);
    const sR = Math.sin(hatRoll);
    const rx1 = bx0 * cR - by0 * sR;
    const ry1 = bx0 * sR + by0 * cR;
    const cP = Math.cos(hatPitch);
    const sP = Math.sin(hatPitch);
    const ry2 = ry1 * cP + bz0 * sP;
    const rz2 = -ry1 * sP + bz0 * cP;
    const rx3 = rx1 * cosHeadYaw + rz2 * sinHeadYaw;
    const rz3 = -rx1 * sinHeadYaw + rz2 * cosHeadYaw;

    const brimTarget: Vec3 = {
      x: hatBaseC.x + rx3,
      y: hatBaseC.y + ry2,
      z: hatBaseC.z + rz3,
    };

    const ik = solveRightArmIK(
      { x: brimTarget.x + 0.062, y: brimTarget.y + 0.056, z: brimTarget.z + 0.014 },
      0.92,
      0.36,
      0.18
    );

    rElbow = {
      x: lerp(fkElbow.x, ik.elbow.x, grip),
      y: lerp(fkElbow.y, ik.elbow.y, grip),
      z: lerp(fkElbow.z, ik.elbow.z, grip),
    };
    rWrist = {
      x: lerp(fkWrist.x, ik.wrist.x, grip),
      y: lerp(fkWrist.y, ik.wrist.y, grip),
      z: lerp(fkWrist.z, ik.wrist.z, grip),
    };

    const gripHandAng = Math.atan2(brimTarget.x - rWrist.x, brimTarget.y - rWrist.y);
    handAng = lerp(handAng, gripHandAng, grip);
  }

  if (lighterRaise > 0.001) {
    const ik = solveRightArmIK(
      { x: lighterPos.x + 0.044, y: lighterPos.y + 0.046, z: lighterPos.z + 0.006 },
      0.86,
      0.44,
      0.22
    );
    rElbow = {
      x: lerp(rElbow.x, ik.elbow.x, lighterRaise),
      y: lerp(rElbow.y, ik.elbow.y, lighterRaise),
      z: lerp(rElbow.z, ik.elbow.z, lighterRaise),
    };
    rWrist = {
      x: lerp(rWrist.x, ik.wrist.x, lighterRaise),
      y: lerp(rWrist.y, ik.wrist.y, lighterRaise),
      z: lerp(rWrist.z, ik.wrist.z, lighterRaise),
    };
    const lHandAng = Math.atan2(lighterPos.x - rWrist.x, lighterPos.y - rWrist.y);
    handAng = lerp(handAng, lHandAng, lighterRaise);
  }

  const rSleeveEnd: Vec3 = {
    x: lerp(rElbow.x, rWrist.x, 0.82),
    y: lerp(rElbow.y, rWrist.y, 0.82),
    z: lerp(rElbow.z, rWrist.z, 0.82),
  };
  const rCuffA: Vec3 = {
    x: lerp(rElbow.x, rWrist.x, 0.80),
    y: lerp(rElbow.y, rWrist.y, 0.80),
    z: lerp(rElbow.z, rWrist.z, 0.80),
  };
  const rCuffB: Vec3 = {
    x: lerp(rElbow.x, rWrist.x, 0.94),
    y: lerp(rElbow.y, rWrist.y, 0.94),
    z: lerp(rElbow.z, rWrist.z, 0.94),
  };

  const palmDist = 0.044 * (1 - rPocket * 0.65);
  const rPalmC: Vec3 = {
    x: rWrist.x + Math.sin(handAng) * palmDist,
    y: rWrist.y + Math.cos(handAng) * palmDist,
    z: rWrist.z + 0.008,
  };

  const spread = lerp(0.08, 0.34, pose.rFingerSpread) * armReach;
  const dirX = Math.sin(handAng);
  const dirY = Math.cos(handAng);
  const perpX = Math.cos(handAng);
  const perpY = -Math.sin(handAng);

  const fingerDefs = [
    { ang: 0.42 * spread + 0.14 + grip * 0.18, baseFwd: 0.004, side: 0.019, len: 0.062, rBase: 0.0124, rMid: 0.0104, rTip: 0.0084 },
    { ang: 0.14 * spread, baseFwd: 0.024, side: 0.018, len: 0.084, rBase: 0.0102, rMid: 0.0086, rTip: 0.0070 },
    { ang: 0.01 * spread, baseFwd: 0.027, side: 0.003, len: 0.090, rBase: 0.0104, rMid: 0.0088, rTip: 0.0072 },
    { ang: -0.14 * spread, baseFwd: 0.023, side: -0.012, len: 0.080 * (1 - grip * 0.16), rBase: 0.0098, rMid: 0.0082, rTip: 0.0068 },
    { ang: -0.28 * spread, baseFwd: 0.016, side: -0.024, len: 0.064 * (1 - grip * 0.22), rBase: 0.0088, rMid: 0.0074, rTip: 0.0062 },
  ];

  const fingerScale = clamp(1 - rPocket * 1.15, 0, 1);
  const rFingers: FingerSeg[] = fingerDefs.map((f) => {
    const a1 = handAng + f.ang;
    const a2 = a1 + f.ang * 0.08;
    const len = f.len * fingerScale;
    const rScale = lerp(0.55, 1.0, fingerScale);
    const ax = rPalmC.x + dirX * (f.baseFwd * fingerScale) + perpX * (f.side * fingerScale);
    const ay = rPalmC.y + dirY * (f.baseFwd * fingerScale) + perpY * (f.side * fingerScale);
    const az = rPalmC.z;
    const mx = ax + Math.sin(a1) * (len * 0.56);
    const my = ay + Math.cos(a1) * (len * 0.56);
    const mz = az + 0.004 * fingerScale;
    const bx = mx + Math.sin(a2) * (len * 0.44);
    const by = my + Math.cos(a2) * (len * 0.44);
    const bz = mz + 0.006 * fingerScale;
    return { ax, ay, az, mx, my, mz, bx, by, bz, rBase: f.rBase * rScale, rMid: f.rMid * rScale, rTip: f.rTip * rScale };
  });

  // --- CONTRAPPOSTO STANCE <-> REALISTIC BIOMECHANICAL STRIDE WITH PELVIC TWIST ---
  const legSep = lerp(0.12, 1.0, smoothstep(0.08, 0.85, m));
  const thighLen = 0.345;
  const shinLen = 0.345;

  const lHip: Vec3 = { x: pelvisC.x - 0.074 * legSep, y: 1.114 + riseY * 0.25, z: 0.005 - hipTwistZ };
  const rHip: Vec3 = { x: pelvisC.x + 0.080 * legSep, y: 1.114 + riseY * 0.25, z: -0.004 + hipTwistZ };

  const standLKnee: Vec3 = { x: -0.082 * legSep, y: 1.452, z: 0.016 };
  const standLAnkle: Vec3 = { x: -0.080 * legSep, y: 1.784, z: -0.004 };
  const standLToe: Vec3 = { x: -0.130 * legSep, y: GROUND_Y - 0.015, z: 0.088 };

  const standRKnee: Vec3 = { x: 0.114 * legSep, y: 1.454, z: 0.028 };
  const standRAnkle: Vec3 = { x: 0.138 * legSep, y: 1.784, z: 0.008 };
  const standRToe: Vec3 = { x: 0.200 * legSep, y: GROUND_Y - 0.015, z: 0.076 };

  const computeWalkLeg = (hip: Vec3, phase: number, sideSign: number) => {
    // Natural, poised noir detective stride (compact, grounded, never lunging backward)
    const hipSwing = Math.sin(phase) * 0.30;
    const swingLift = Math.max(0, Math.cos(phase - 0.22));
    const kneeFlex = 0.04 + swingLift * 0.30;
    const shinPitch = hipSwing - kneeFlex;

    const knee: Vec3 = {
      x: hip.x + sideSign * 0.005,
      y: hip.y + Math.cos(hipSwing) * thighLen,
      z: hip.z + Math.sin(hipSwing) * thighLen,
    };
    const ankle: Vec3 = {
      x: hip.x + sideSign * 0.003,
      y: Math.min(GROUND_Y - 0.034, knee.y + Math.cos(shinPitch) * shinLen),
      z: knee.z + Math.sin(shinPitch) * shinLen,
    };
    const calf: Vec3 = {
      x: lerp(knee.x, ankle.x, 0.46),
      y: lerp(knee.y, ankle.y, 0.46),
      z: lerp(knee.z, ankle.z, 0.46) - 0.014,
    };
    // Crisp heel-strike -> flat planted sole -> subtle toe-off roll
    const footPitch = Math.sin(phase - 0.45) * 0.20;
    const toe: Vec3 = {
      x: ankle.x + sideSign * 0.012,
      y: Math.min(GROUND_Y - 0.014, ankle.y + 0.026 - Math.sin(footPitch) * 0.030),
      z: ankle.z + 0.098,
    };
    return { knee, calf, ankle, toe };
  };

  const walkL = computeWalkLeg(lHip, wc + Math.PI, -1);
  const walkR = computeWalkLeg(rHip, wc, 1);

  const lKnee: Vec3 = {
    x: lerp(standLKnee.x, walkL.knee.x, wa),
    y: lerp(standLKnee.y, walkL.knee.y, wa),
    z: lerp(standLKnee.z, walkL.knee.z, wa),
  };
  const lAnkle: Vec3 = {
    x: lerp(standLAnkle.x, walkL.ankle.x, wa),
    y: lerp(standLAnkle.y, walkL.ankle.y, wa),
    z: lerp(standLAnkle.z, walkL.ankle.z, wa),
  };
  const lCalf: Vec3 = {
    x: lerp(-0.084 * legSep, walkL.calf.x, wa),
    y: lerp(1.598, walkL.calf.y, wa),
    z: lerp(-0.008, walkL.calf.z, wa),
  };
  const lToe: Vec3 = {
    x: lerp(standLToe.x, walkL.toe.x, wa),
    y: lerp(standLToe.y, walkL.toe.y, wa),
    z: lerp(standLToe.z, walkL.toe.z, wa),
  };

  const rKnee: Vec3 = {
    x: lerp(standRKnee.x, walkR.knee.x, wa),
    y: lerp(standRKnee.y, walkR.knee.y, wa),
    z: lerp(standRKnee.z, walkR.knee.z, wa),
  };
  const rAnkle: Vec3 = {
    x: lerp(standRAnkle.x, walkR.ankle.x, wa),
    y: lerp(standRAnkle.y, walkR.ankle.y, wa),
    z: lerp(standRAnkle.z, walkR.ankle.z, wa),
  };
  const rCalf: Vec3 = {
    x: lerp(0.132 * legSep, walkR.calf.x, wa),
    y: lerp(1.598, walkR.calf.y, wa),
    z: lerp(0.006, walkR.calf.z, wa),
  };
  const rToe: Vec3 = {
    x: lerp(standRToe.x, walkR.toe.x, wa),
    y: lerp(standRToe.y, walkR.toe.y, wa),
    z: lerp(standRToe.z, walkR.toe.z, wa),
  };

  const blendK = lerp(0.14, 0.019, smoothstep(0.0, 0.92, m));
  const seamK = lerp(blendK, 0.006, smoothstep(0.32, 0.95, m));

  // Exact world-space AABB for zero-waste ray-box acceleration
  const cosYaw = Math.cos(pose.bodyYaw);
  const sinYaw = Math.sin(pose.bodyYaw);
  const absCos = Math.abs(cosYaw);
  const absSin = Math.abs(sinYaw);
  const localHalfX = Math.max(0.35, Math.abs(lElbow.x) + 0.10, Math.abs(rElbow.x) + 0.10, Math.abs(rPalmC.x) + 0.12);
  const localHalfZ = 0.24 + wa * 0.18 + (cigPresence > 0.01 ? 0.04 : 0);
  const worldHalfX = localHalfX * absCos + localHalfZ * absSin + 0.05;
  const worldHalfZ = localHalfX * absSin + localHalfZ * absCos + 0.07;

  return {
    headC,
    neckTop,
    neckBot,
    lShoulder,
    rShoulder,
    chestC,
    waistC,
    pelvisC,
    hatBaseC,
    hatPitch,
    hatRoll,
    cosHatPitch: Math.cos(-hatPitch),
    sinHatPitch: Math.sin(-hatPitch),
    cosHatRoll: Math.cos(-hatRoll),
    sinHatRoll: Math.sin(-hatRoll),
    lElbow,
    lWrist,
    lCuffA,
    lCuffB,
    lPalmC,
    lCup,
    rElbow,
    rWrist,
    rSleeveEnd,
    rCuffA,
    rCuffB,
    rPalmC,
    rHandAngle: handAng,
    rFingers,
    cigBase,
    cigTip,
    cigPresence,
    emberGlow,
    lighterPos,
    flamePos,
    lighterPresence,
    lHip,
    lKnee,
    lCalf,
    lAnkle,
    lToe,
    rHip,
    rKnee,
    rCalf,
    rAnkle,
    rToe,
    blendK,
    seamK,
    headTilt: pose.headTilt,
    headNod: nod,
    manifest: m,
    blink: pose.blink,
    armRaiseFactor,
    rPocket,
    walkX: pose.walkX,
    bodyYaw: pose.bodyYaw,
    cosYaw,
    sinYaw,
    cosHead: Math.cos(-pose.headTilt),
    sinHead: Math.sin(-pose.headTilt),
    cosHeadYaw,
    sinHeadYaw,
    cosNod: Math.cos(-nod),
    sinNod: Math.sin(-nod),
    cosHand: Math.cos(-handAng),
    sinHand: Math.sin(-handAng),
    coatSwayZ,
    coatBreezeX,
    tieSwayX,
    breeze,
    eyeGazeX: (pose.eyeGazeX ?? 0) * m,
    eyeGazeY: (pose.eyeGazeY ?? 0) * m,
    lArmMinX: Math.min(lShoulder.x, lElbow.x, lCuffB.x) - 0.11,
    lArmMaxX: Math.max(lShoulder.x, lElbow.x, lCuffB.x) + 0.11,
    lArmMinY: Math.min(lShoulder.y, lElbow.y, lCuffB.y) - 0.11,
    lArmMaxY: Math.max(lShoulder.y, lElbow.y, lCuffB.y) + 0.11,
    rArmMinX: Math.min(rShoulder.x, rElbow.x, rCuffB.x) - 0.11,
    rArmMaxX: Math.max(rShoulder.x, rElbow.x, rCuffB.x) + 0.11,
    rArmMinY: Math.min(rShoulder.y, rElbow.y, rCuffB.y) - 0.11,
    rArmMaxY: Math.max(rShoulder.y, rElbow.y, rCuffB.y) + 0.11,
    boxMinX: pose.walkX - worldHalfX,
    boxMaxX: pose.walkX + worldHalfX,
    boxMinY: Math.min(hatBaseC.y - 0.18, rPalmC.y - 0.14),
    boxMaxY: GROUND_Y + 0.03,
    boxMinZ: -worldHalfZ,
    boxMaxZ: worldHalfZ,
  };
}

let outMat = MAT_WATER;
let outLocalX = 0;
let outLocalY = 0;
let outStubble = 0;

/** Zero-allocation 3D SDF for the impeccably tailored Savile Row gentleman in a brushed-felt fedora */
function evalHumanSdf(wx: number, py: number, wz: number, rig: HumanRig, computeMat: boolean): number {
  const k = rig.blendK;
  const m = rig.manifest;

  let px = wx - rig.walkX;
  let pz = wz;
  if (rig.bodyYaw !== 0) {
    const lx = px * rig.cosYaw - pz * rig.sinYaw;
    const lz = px * rig.sinYaw + pz * rig.cosYaw;
    px = lx;
    pz = lz;
  }

  // --- 0. CLASSIC SAVILE ROW BORSALINO FEDORA (CLEAN SNAP BRIM, TEARDROP CROWN & SATIN RIBBON) ---
  let hatDist = 1e6;
  let hatBandDist = 1e6;
  if (m > 0.30 && py < 0.55) {
    const hatOutX = Math.abs(px - rig.hatBaseC.x) - 0.21;
    const hatOutZ = Math.abs(pz - rig.hatBaseC.z) - 0.21;
    if (hatOutX < 0.045 && hatOutZ < 0.045) {
      const hatBound = sdSphere(px, py, pz, rig.hatBaseC.x, rig.hatBaseC.y - 0.03, rig.hatBaseC.z, 0.21);
      if (hatBound < 0.045) {
        const hdx0 = px - rig.hatBaseC.x;
        const hdy = py - rig.hatBaseC.y;
        const hdz0 = pz - rig.hatBaseC.z;
        const hdx = hdx0 * rig.cosHeadYaw - hdz0 * rig.sinHeadYaw;
        const hdz = hdx0 * rig.sinHeadYaw + hdz0 * rig.cosHeadYaw;
        const cP = rig.cosHatPitch;
        const sP = -rig.sinHatPitch;
        const py1 = hdy * cP - hdz * sP;
        const pz1 = hdy * sP + hdz * cP;
        const cR = rig.cosHatRoll;
        const sR = -rig.sinHatRoll;
        const lx = hdx * cR + py1 * sR;
        const ly = -hdx * sR + py1 * cR;
        const lz = pz1;

        // Refined snap brim: graceful subtle dip in front (+z) and neat flip in back (-z)
        const brimSnap = lz * 0.185 - lz * lz * 0.16 + lx * lx * 0.09;
        const brim = sdEllipsoid(lx, ly - brimSnap, lz, 0, 0.004, 0.006, 0.146, 0.014, 0.156);

        // Sculpted Borsalino teardrop crown with refined front pinches
        let crown = sdBellCylinderY(lx, ly + 0.048, lz, 0.094, 0.086, 0.079, 0.068, 0.020);
        const topCrease = sdTaperedCapsule(lx, ly, lz, 0, -0.102, -0.052, 0, -0.100, 0.054, 0.020, 0.016);
        const pinchL = sdEllipsoid(lx, ly, lz, -0.064, -0.064, 0.052, 0.026, 0.027, 0.032);
        const pinchR = sdEllipsoid(lx, ly, lz, 0.064, -0.064, 0.052, 0.026, 0.027, 0.032);
        crown = smax(crown, -topCrease, 0.010);
        crown = smax(crown, -pinchL, 0.012);
        crown = smax(crown, -pinchR, 0.012);

        hatDist = smin(brim, crown, 0.011);

        if (m > 0.50) {
          // Crisp satin grosgrain ribbon band
          const band = sdBellCylinderY(lx, ly + 0.017, lz, 0.026, 0.089, 0.087, 0.085, 0.004);
          hatBandDist = band;
        }
      } else {
        hatDist = hatBound;
      }
    } else {
      hatDist = hatOutX > hatOutZ ? hatOutX : hatOutZ;
    }
  }

  // --- 1. PHOTOREALISTIC CHISELED FACE, EYELIDS, EXPRESSIVE GAZE & STERN SET JAW ---
  let head = 1e6;
  let hairDist = 1e6;
  let eyeWhiteDist = 1e6;
  let irisDist = 1e6;
  let lipDist = 1e6;
  let headStubble = 0;

  let headBound = 1e6;
  if (py < 0.68) {
    const hdOutX = Math.abs(px - rig.headC.x) - 0.135;
    const hdOutZ = Math.abs(pz - rig.headC.z) - 0.135;
    if (hdOutX < 0.04 && hdOutZ < 0.04) {
      headBound = sdSphere(px, py, pz, rig.headC.x, rig.headC.y, rig.headC.z, 0.135);
    } else {
      headBound = hdOutX > hdOutZ ? hdOutX : hdOutZ;
    }
  }
  if (headBound < 0.04) {
    const hdx0 = px - rig.headC.x;
    const hdy = py - rig.headC.y;
    const hdz0 = pz - rig.headC.z;
    const hdx = hdx0 * rig.cosHeadYaw - hdz0 * rig.sinHeadYaw;
    const hdz = hdx0 * rig.sinHeadYaw + hdz0 * rig.cosHeadYaw;
    const cN = rig.cosNod;
    const sN = -rig.sinNod;
    const ny1 = hdy * cN - hdz * sN;
    const nz1 = hdy * sN + hdz * cN;
    const hx = rig.headC.x + hdx * rig.cosHead - ny1 * rig.sinHead;
    const hy = rig.headC.y + hdx * rig.sinHead + ny1 * rig.cosHead;
    const hz = rig.headC.z + nz1;
    const hcx = rig.headC.x;
    const hcy = rig.headC.y;
    const hcz = rig.headC.z;

    const cranium = sdEllipsoid(hx, hy, hz, hcx, hcy - 0.018, hcz - 0.008, 0.075, 0.091, 0.089);
    // Sharp protruding zygomatic arches (cheekbones) framing a narrower skeletal mandible
    const cheekbones = sdEllipsoid(hx, hy, hz, hcx, hcy + 0.016, hcz + 0.028, 0.084, 0.025, 0.080);
    const jaw = sdEllipsoid(hx, hy, hz, hcx, hcy + 0.058, hcz + 0.020, 0.044, 0.050, 0.066);
    const chin = sdSphere(hx, hy, hz, hcx, hcy + 0.091, hcz + 0.056, 0.019);
    head = smin(smin(cranium, cheekbones, 0.013), smin(jaw, chin, 0.012), 0.013);

    if (m > 0.42) {
      // Deeply carved sub-zygomatic cheek hollows & gaunt sunken temples exposing skull structure
      const lHollow = sdEllipsoid(hx, hy, hz, hcx - 0.048, hcy + 0.046, hcz + 0.065, 0.031, 0.033, 0.033);
      const rHollow = sdEllipsoid(hx, hy, hz, hcx + 0.048, hcy + 0.046, hcz + 0.065, 0.031, 0.033, 0.033);
      const lTemple = sdEllipsoid(hx, hy, hz, hcx - 0.064, hcy - 0.016, hcz + 0.042, 0.020, 0.026, 0.025);
      const rTemple = sdEllipsoid(hx, hy, hz, hcx + 0.064, hcy - 0.016, hcz + 0.042, 0.020, 0.026, 0.025);
      head = smax(head, -lHollow, 0.006);
      head = smax(head, -rHollow, 0.006);
      head = smax(head, -lTemple, 0.007);
      head = smax(head, -rTemple, 0.007);

      // Sharp bony supraorbital brow ridge overhanging cavernous dark eye sockets
      const brow = sdTaperedCapsule(
        hx, hy, hz,
        hcx - 0.052, hcy - 0.017, hcz + 0.081,
        hcx + 0.052, hcy - 0.017, hcz + 0.081,
        0.0155, 0.0155
      );
      head = smin(head, brow, 0.006);

      // Cavernous, wide skull-like orbital sockets carved deep into the face
      const lOrb = sdEllipsoid(hx, hy, hz, hcx - 0.029, hcy + 0.004, hcz + 0.087, 0.0275, 0.0235, 0.036);
      const rOrb = sdEllipsoid(hx, hy, hz, hcx + 0.029, hcy + 0.004, hcz + 0.087, 0.0275, 0.0235, 0.036);
      head = smax(head, -lOrb, 0.004);
      head = smax(head, -rOrb, 0.004);

      // Deeply recessed eyes gleaming dimly from inside the dark skeletal sockets
      const lEye = sdSphere(hx, hy, hz, hcx - 0.029, hcy + 0.004, hcz + 0.057, 0.0124);
      const rEye = sdSphere(hx, hy, hz, hcx + 0.029, hcy + 0.004, hcz + 0.057, 0.0124);
      eyeWhiteDist = lEye < rEye ? lEye : rEye;

      if (rig.blink < 0.65) {
        const gazeOffX = rig.eyeGazeX * 0.0058;
        const gazeOffY = rig.eyeGazeY * 0.0045;
        const lIris = sdSphere(hx, hy, hz, hcx - 0.028 + gazeOffX, hcy + 0.004 + gazeOffY, hcz + 0.0665, 0.0072);
        const rIris = sdSphere(hx, hy, hz, hcx + 0.028 + gazeOffX, hcy + 0.004 + gazeOffY, hcz + 0.0665, 0.0072);
        irisDist = lIris < rIris ? lIris : rIris;
      }

      const lidDrop = lerp(-0.010, 0.006, rig.blink);
      const lLid = sdEllipsoid(hx, hy, hz, hcx - 0.029, hcy + lidDrop, hcz + 0.067, 0.0175, 0.0080 + rig.blink * 0.007, 0.012);
      const rLid = sdEllipsoid(hx, hy, hz, hcx + 0.029, hcy + lidDrop, hcz + 0.067, 0.0175, 0.0080 + rig.blink * 0.007, 0.012);
      head = smin(head, lLid < rLid ? lLid : rLid, 0.004);

      // Narrow bony nasal bridge over a hollowed, shadowed piriform nasal cavity
      const noseBridge = sdTaperedCapsule(
        hx, hy, hz,
        hcx, hcy - 0.010, hcz + 0.078,
        hcx, hcy + 0.024, hcz + 0.095,
        0.0068, 0.0076
      );
      const noseTip = sdEllipsoid(hx, hy, hz, hcx, hcy + 0.025, hcz + 0.090, 0.0085, 0.0068, 0.0085);
      head = smin(head, smin(noseBridge, noseTip, 0.004), 0.005);
      const nasalHollow = sdEllipsoid(hx, hy, hz, hcx, hcy + 0.034, hcz + 0.088, 0.0145, 0.0135, 0.018);
      head = smax(head, -nasalHollow, 0.003);

      // Taut, sunken skeletal mouth & faint maxillary ridge tension around the cigarette
      const upperLip = sdEllipsoid(hx, hy, hz, hcx, hcy + 0.056, hcz + 0.077, 0.027, 0.0042, 0.009);
      const lowerLip = sdEllipsoid(hx, hy, hz, hcx, hcy + 0.062, hcz + 0.075, 0.024, 0.0048, 0.009);
      lipDist = smin(upperLip, lowerLip, 0.0025);
      const toothRidge = Math.sin((hx - hcx) * 520) * 0.0011;
      const smileLine = sdTaperedCapsule(
        hx, hy, hz,
        hcx - 0.029, hcy + 0.059, hcz + 0.086,
        hcx + 0.030, hcy + 0.057, hcz + 0.085,
        0.0044 + toothRidge, 0.0044 + toothRidge
      );
      lipDist = smax(lipDist, -smileLine, 0.002);

      const lBrowHair = sdTaperedCapsule(hx, hy, hz, hcx - 0.045, hcy - 0.014, hcz + 0.082, hcx - 0.010, hcy - 0.016, hcz + 0.084, 0.0056, 0.0062);
      const rBrowHair = sdTaperedCapsule(hx, hy, hz, hcx + 0.010, hcy - 0.016, hcz + 0.084, hcx + 0.045, hcy - 0.014, hcz + 0.082, 0.0062, 0.0056);
      hairDist = lBrowHair < rBrowHair ? lBrowHair : rBrowHair;

      const lEar = sdEllipsoid(hx, hy, hz, hcx - 0.076, hcy + 0.008, hcz - 0.008, 0.013, 0.028, 0.017);
      const rEar = sdEllipsoid(hx, hy, hz, hcx + 0.076, hcy + 0.008, hcz - 0.008, 0.013, 0.028, 0.017);
      head = smin(head, lEar < rEar ? lEar : rEar, 0.006);

      // Neatly tapered classic temples, sideburns & full tapered back-of-head haircut beneath the fedora brim
      const strandGroove = Math.sin(hx * 140 - hy * 50) * 0.0020;
      const hairCrown = sdEllipsoid(hx, hy, hz, hcx + 0.004, hcy - 0.056, hcz - 0.008, 0.080, 0.050, 0.092);
      const hairSideL = sdEllipsoid(hx, hy, hz, hcx - 0.064, hcy - 0.018, hcz - 0.014, 0.026, 0.050, 0.070);
      const hairSideR = sdEllipsoid(hx, hy, hz, hcx + 0.064, hcy - 0.018, hcz - 0.014, 0.024, 0.048, 0.068);
      const hairBackUpper = sdEllipsoid(hx, hy, hz, hcx, hcy - 0.008, hcz - 0.026, 0.078, 0.076, 0.078);
      const hairNape = sdEllipsoid(hx, hy, hz, hcx, hcy + 0.046, hcz - 0.036, 0.054, 0.038, 0.046);
      const hairBack = smax(smin(hairBackUpper, hairNape, 0.018), hz - (hcz + 0.002), 0.012);
      const hairSides = hairSideL < hairSideR ? hairSideL : hairSideR;
      const mainHair = smin(smin(hairCrown, hairBack, 0.016), hairSides, 0.018) + strandGroove;
      if (mainHair < hairDist) hairDist = mainHair;
    }
  } else {
    head = headBound;
  }

  // --- 2. NECK, CRISP SPREAD COLLAR, WINDSOR SILK TIE KNOT & BLADE ---
  let skinHeadNeck = head;
  let shirtDist = 1e6;
  let tieDist = 1e6;

  if (py > 0.44 && py < 1.14 && Math.abs(px - rig.chestC.x) < 0.22) {
    const neck = sdTaperedCapsule(
      px, py, pz,
      rig.neckTop.x, rig.neckTop.y, rig.neckTop.z,
      rig.neckBot.x, rig.neckBot.y, rig.neckBot.z,
      0.035, 0.041
    );
    skinHeadNeck = smin(head, neck, 0.020);

    if (m > 0.48 && pz > -0.06) {
      const collarBand = sdTaperedCapsule(
        px, py, pz,
        rig.neckBot.x, rig.neckBot.y - 0.012, rig.neckBot.z + 0.008,
        rig.neckBot.x, rig.neckBot.y + 0.026, rig.neckBot.z + 0.014,
        0.044, 0.049
      );
      // Crisp white shirt extending down to the trouser waistband inside the open front longjacket
      const shirtChest = sdEllipsoid(px, py, pz, rig.chestC.x, rig.chestC.y + 0.068, rig.chestC.z + 0.006, 0.105, 0.195, 0.080);
      shirtDist = smin(collarBand, shirtChest, 0.014);

      // Crisp sculpted crimson-burgundy necktie (Windsor knot + flat-fronted blade + pointed tip sitting proud of shirt!)
      if (Math.abs(px - rig.chestC.x) < 0.055 && pz > 0.02 && py > 0.645 && py < 1.055) {
        const tieTopY = rig.neckBot.y + 0.012;
        const tieBotY = rig.waistC.y + 0.040;
        const ty = clamp((py - tieTopY) / (tieBotY - tieTopY), 0, 1);
        const shirtCy = rig.chestC.y + 0.068;
        const dyShirt = clamp((py - shirtCy) / 0.195, -0.95, 0.95);
        const shirtFrontZ = rig.chestC.z + 0.006 + 0.080 * Math.sqrt(Math.max(0.06, 1 - dyShirt * dyShirt));
        const knotBoostZ = ty < 0.11 ? (1 - ty / 0.11) * 0.0045 : 0;
        const tieCz = Math.max(shirtFrontZ, 0.066) + 0.0085 + knotBoostZ;
        const tieCx = lerp(rig.neckBot.x, rig.waistC.x, ty) + rig.tieSwayX * (ty * ty);

        // Classic Windsor knot tapering into a crisp flat blade, then diamond pointed tip
        let halfW: number;
        if (ty < 0.10) {
          halfW = lerp(0.022, 0.013, ty / 0.10);
        } else if (ty < 0.86) {
          halfW = lerp(0.0135, 0.024, (ty - 0.10) / 0.76);
        } else {
          halfW = lerp(0.024, 0.0015, (ty - 0.86) / 0.14);
        }

        const dx = Math.abs(px - tieCx) - halfW;
        const dy = Math.max(tieTopY - py, py - tieBotY);
        const dz = Math.abs(pz - tieCz) - 0.006;
        const ox = dx > 0 ? dx : 0;
        const oy = dy > 0 ? dy : 0;
        const oz = dz > 0 ? dz : 0;
        tieDist = Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(dx, Math.max(dy, dz)), 0) - 0.0022;
      }
    }
  }

  // --- 3. OPEN BROWN LONGJACKET WITH POPPED UPTURNED COLLARS ---
  let jacketDist = 1e6;
  let lapelDist = 1e6;

  if (py > 0.48 && py < 1.48) {
    const torsoOutX = Math.abs(px - rig.chestC.x) - 0.28;
    let bodyJacket = 1e6;
    if (torsoOutX < 0.06 && py > 0.56) {
      const chest = py < 1.08
        ? sdEllipsoid(px, py, pz, rig.chestC.x, rig.chestC.y + 0.008, rig.chestC.z + 0.002, 0.166, 0.138, 0.105)
        : 1e6;
      const waist = py > 0.74 && py < 1.24
        ? sdEllipsoid(px, py, pz, rig.waistC.x, rig.waistC.y + 0.016, rig.waistC.z, 0.136, 0.138, 0.096)
        : 1e6;
      const hipHem = py > 0.88 && py < 1.34
        ? sdEllipsoid(px, py, pz, rig.pelvisC.x + rig.coatBreezeX * 0.45, rig.pelvisC.y + 0.035, rig.pelvisC.z + rig.coatSwayZ * 0.4, 0.152, 0.160, 0.102)
        : 1e6;
      // Sleek below-knee longjacket skirt draping smoothly behind and around the flanks
      const skirtTrailZ = -0.022 * Math.abs(rig.sinYaw) + rig.coatSwayZ * 0.75;
      const coatSkirt = py > 1.02
        ? sdEllipsoid(px, py, pz, rig.pelvisC.x + rig.coatBreezeX * 1.15, 1.30, rig.pelvisC.z + skirtTrailZ, 0.168, 0.245, 0.114)
        : 1e6;

      let upperBody = chest;
      if (py < 0.88) {
        const trapL = sdTaperedCapsule(px, py, pz, rig.neckBot.x - 0.026, rig.neckBot.y + 0.004, 0.002, rig.lShoulder.x + 0.006, rig.lShoulder.y - 0.004, rig.lShoulder.z, 0.045, 0.053);
        const trapR = sdTaperedCapsule(px, py, pz, rig.neckBot.x + 0.026, rig.neckBot.y + 0.004, 0.002, rig.rShoulder.x - 0.006, rig.rShoulder.y - 0.004, rig.rShoulder.z, 0.045, 0.053);
        const lDelt = sdSphere(px, py, pz, rig.lShoulder.x, rig.lShoulder.y + 0.008, rig.lShoulder.z, 0.057);
        const rDelt = sdSphere(px, py, pz, rig.rShoulder.x, rig.rShoulder.y + 0.008, rig.rShoulder.z, 0.057);
        upperBody = smin(upperBody, smin(trapL, trapR, 0.028), 0.028);
        upperBody = smin(upperBody, lDelt < rDelt ? lDelt : rDelt, k + 0.014);
      }

      const torsoCore = upperBody < 1e5 && waist < 1e5 ? smin(upperBody, waist, 0.052) : (upperBody < waist ? upperBody : waist);
      const midBody = torsoCore < 1e5 && hipHem < 1e5 ? smin(torsoCore, hipHem, 0.048) : (torsoCore < hipHem ? torsoCore : hipHem);
      bodyJacket = midBody < 1e5 && coatSkirt < 1e5 ? smin(midBody, coatSkirt, 0.054) : (midBody < coatSkirt ? midBody : coatSkirt);

      // Clean below-knee longjacket hem cut (leaves shins & Oxford shoes crisp and unobstructed)
      if (py > 1.35) {
        bodyJacket = smax(bodyJacket, py - 1.445, 0.014);
      }
    } else if (py > 0.56) {
      bodyJacket = torsoOutX;
    }

    // Crisp slim tailored overcoat sleeves (strictly bounded by precomputed arm AABBs)
    let lSleeveDist = 1e6;
    if (py >= rig.lArmMinY && py <= rig.lArmMaxY && px >= rig.lArmMinX && px <= rig.lArmMaxX) {
      const lUpperSleeve = sdTaperedCapsule(
        px, py, pz,
        rig.lShoulder.x, rig.lShoulder.y, rig.lShoulder.z,
        rig.lElbow.x, rig.lElbow.y, rig.lElbow.z,
        0.056, 0.046
      );
      const lForeSleeve = sdTaperedCapsule(
        px, py, pz,
        rig.lElbow.x, rig.lElbow.y, rig.lElbow.z,
        rig.lCuffB.x, rig.lCuffB.y, rig.lCuffB.z,
        0.046, 0.037
      );
      lSleeveDist = smin(lUpperSleeve, lForeSleeve, 0.020);
    }

    let rSleeveDist = 1e6;
    if (py >= rig.rArmMinY && py <= rig.rArmMaxY && px >= rig.rArmMinX && px <= rig.rArmMaxX) {
      const rUpperSleeve = sdTaperedCapsule(
        px, py, pz,
        rig.rShoulder.x, rig.rShoulder.y, rig.rShoulder.z,
        rig.rElbow.x, rig.rElbow.y, rig.rElbow.z,
        0.056, 0.046
      );
      const rForeSleeve = sdTaperedCapsule(
        px, py, pz,
        rig.rElbow.x, rig.rElbow.y, rig.rElbow.z,
        rig.rCuffB.x, rig.rCuffB.y, rig.rCuffB.z,
        0.046, 0.037
      );
      rSleeveDist = smin(rUpperSleeve, rForeSleeve, 0.020);
    }

    const sleeveMin = lSleeveDist < rSleeveDist ? lSleeveDist : rSleeveDist;
    jacketDist = sleeveMin < 1e5 ? smin(bodyJacket, sleeveMin, k + 0.008) : bodyJacket;

    // Clean full-length OPEN FRONT parting from collarbone to hem (showcasing shirt, tie & striding trousers)
    if (m > 0.48 && pz > -0.04 && Math.abs(px - rig.chestC.x) < 0.22 && py > 0.60) {
      const openT = clamp((py - 0.66) / 0.78, 0, 1);
      const openHalfW = 0.048 + openT * 0.046;
      const frontCutX = Math.abs(px - rig.chestC.x) - openHalfW;
      const frontCutZ = 0.006 - pz;
      const frontCutY = 0.62 - py;
      const openChannel = Math.max(frontCutX, Math.max(frontCutZ, frontCutY));
      jacketDist = smax(jacketDist, -openChannel, 0.014);
    }

    // Iconic upturned POPPED COLLARS cradling neck & jaw + sleek vertical open lapels framing the coat front
    if (m > 0.48 && Math.abs(px - rig.chestC.x) < 0.16) {
      if (py > 0.50 && py < 0.72) {
        // Left & right flared upturned collar wings
        const lWing = sdTaperedCapsule(
          px, py, pz,
          rig.neckBot.x - 0.054, rig.neckBot.y + 0.020, 0.038,
          rig.neckTop.x - 0.072, rig.neckTop.y - 0.018, 0.018,
          0.018, 0.013
        );
        const rWing = sdTaperedCapsule(
          px, py, pz,
          rig.neckBot.x + 0.054, rig.neckBot.y + 0.020, 0.038,
          rig.neckTop.x + 0.072, rig.neckTop.y - 0.018, 0.018,
          0.018, 0.013
        );
        // Upturned back collar wall wrapping smoothly behind the neck between both popped wings
        const lBackWing = sdTaperedCapsule(
          px, py, pz,
          rig.neckTop.x - 0.068, rig.neckTop.y - 0.012, 0.010,
          rig.neckTop.x, rig.neckTop.y - 0.020, -0.054,
          0.015, 0.016
        );
        const rBackWing = sdTaperedCapsule(
          px, py, pz,
          rig.neckTop.x + 0.068, rig.neckTop.y - 0.012, 0.010,
          rig.neckTop.x, rig.neckTop.y - 0.020, -0.054,
          0.015, 0.016
        );
        const backCollarWall = sdEllipsoid(
          px, py, pz,
          rig.neckBot.x, rig.neckBot.y - 0.016, -0.044,
          0.068, 0.060, 0.022
        );
        const wings = smin(lWing, rWing, 0.012);
        const backCollar = smin(smin(lBackWing, rBackWing, 0.016), backCollarWall, 0.016);
        lapelDist = smin(wings, backCollar, 0.014);
      }

      // Clean open-coat front lapel edges descending smoothly from the popped collar wings
      if (py > 0.64 && py < 1.12 && pz > 0.0) {
        const lLapel = sdTaperedCapsule(
          px, py, pz,
          rig.neckBot.x - 0.056, rig.neckBot.y + 0.020, 0.048,
          rig.waistC.x - 0.060, rig.waistC.y + 0.052, 0.080,
          0.017, 0.013
        );
        const rLapel = sdTaperedCapsule(
          px, py, pz,
          rig.neckBot.x + 0.056, rig.neckBot.y + 0.020, 0.048,
          rig.waistC.x + 0.060, rig.waistC.y + 0.052, 0.080,
          0.017, 0.013
        );
        const frontLapels = smin(lLapel, rLapel, 0.010);
        lapelDist = lapelDist < 1e5 ? smin(lapelDist, frontLapels, 0.012) : frontLapels;
      }
    }
  }

  // --- 4. SLENDER ARTICULATED 5-FINGER HAND (SMOOTHLY TUCKS INTO RIGHT TROUSER POCKET) ---
  let rHandSkin = 1e6;
  const hOutY = Math.abs(py - rig.rPalmC.y) - 0.16;
  const hOutX = Math.abs(px - rig.rPalmC.x) - 0.16;
  if (hOutY < 0.04 && hOutX < 0.04) {
    const handBound = sdSphere(px, py, pz, rig.rPalmC.x, rig.rPalmC.y, rig.rPalmC.z, 0.16);
    if (handBound < 0.04) {
      const rWristSkin = sdTaperedCapsule(
        px, py, pz,
        rig.rCuffB.x, rig.rCuffB.y, rig.rCuffB.z,
        rig.rWrist.x, rig.rWrist.y, rig.rWrist.z,
        0.023, 0.021
      );

      const pdx = px - rig.rPalmC.x;
      const pdy = py - rig.rPalmC.y;
      const plx = pdx * rig.cosHand - pdy * rig.sinHand;
      const ply = pdx * rig.sinHand + pdy * rig.cosHand;
      const palmScale = lerp(1.0, 0.46, rig.rPocket);
      let rPalm = sdEllipsoid(plx, ply, pz - rig.rPalmC.z, 0, 0, 0, 0.035 * palmScale, 0.043 * palmScale, 0.015);
      if (m > 0.55) {
        const thumbPad = sdEllipsoid(plx, ply, pz - rig.rPalmC.z, 0.017 * palmScale, -0.012 * palmScale, 0.007, 0.016 * palmScale, 0.021 * palmScale, 0.013);
        rPalm = smin(rPalm, thumbPad, 0.010);
      }

      let rHand = rPalm;
      if (m > 0.4 && rig.rPocket < 0.86) {
        for (let i = 0; i < rig.rFingers.length; i++) {
          const f = rig.rFingers[i];
          const f1 = sdTaperedCapsule(px, py, pz, f.ax, f.ay, f.az, f.mx, f.my, f.mz, f.rBase, f.rMid);
          const f2 = sdTaperedCapsule(px, py, pz, f.mx, f.my, f.mz, f.bx, f.by, f.bz, f.rMid, f.rTip);
          rHand = smin(rHand, f1 < f2 ? f1 : f2, 0.005);
        }
      }
      rHandSkin = smin(rWristSkin, rHand, 0.011);
    } else {
      rHandSkin = handBound;
    }
  } else {
    rHandSkin = hOutY > hOutX ? hOutY : hOutX;
  }

  let lPocketThumb = 1e6;
  let lCupHand = 1e6;
  if (rig.lCup > 0.05) {
    const lhOutY = Math.abs(py - rig.lPalmC.y) - 0.11;
    const lhOutX = Math.abs(px - rig.lPalmC.x) - 0.11;
    if (lhOutY < 0.035 && lhOutX < 0.035) {
      const lHandBound = sdSphere(px, py, pz, rig.lPalmC.x, rig.lPalmC.y, rig.lPalmC.z, 0.11);
      if (lHandBound < 0.035) {
        const lWristSkin = sdTaperedCapsule(
          px, py, pz,
          rig.lCuffB.x, rig.lCuffB.y, rig.lCuffB.z,
          rig.lWrist.x, rig.lWrist.y, rig.lWrist.z,
          0.022, 0.020
        );
        // Gracefully cupped palm & curved fingers shielding the flame against the midnight rain
        const lPalm = sdEllipsoid(px, py, pz, rig.lPalmC.x, rig.lPalmC.y, rig.lPalmC.z, 0.024, 0.036, 0.028);
        const lCupFingers = sdTaperedCapsule(
          px, py, pz,
          rig.lPalmC.x + 0.008, rig.lPalmC.y - 0.012, rig.lPalmC.z + 0.016,
          rig.lPalmC.x + 0.032, rig.lPalmC.y - 0.028, rig.lPalmC.z + 0.024,
          0.018, 0.012
        );
        lCupHand = smin(lWristSkin, smin(lPalm, lCupFingers, 0.012), 0.010);
      } else {
        lCupHand = lHandBound;
      }
    }
  } else if (m > 0.55 && px < 0.0 && py > 0.96 && py < 1.24) {
    lPocketThumb = sdSphere(px, py, pz, rig.lWrist.x + 0.010, rig.lWrist.y + 0.012, rig.lWrist.z + 0.016, 0.018);
  }

  let skinDist = skinHeadNeck;
  if (rHandSkin < skinDist) skinDist = rHandSkin;
  if (lCupHand < skinDist) skinDist = lCupHand;
  if (lPocketThumb < skinDist) skinDist = lPocketThumb;

  // --- 4b. SLIM NOIR CIGARETTE, GLOWING CHERRY EMBER & BRUSHED-BRASS ZIPPO LIGHTER ---
  let cigDist = 1e6;
  let emberDist = 1e6;
  let lighterDist = 1e6;
  if (rig.cigPresence > 0.05 && py > 0.42 && py < 0.72) {
    const cigScale = rig.cigPresence;
    const tipX = lerp(rig.cigBase.x, rig.cigTip.x, cigScale);
    const tipY = lerp(rig.cigBase.y, rig.cigTip.y, cigScale);
    const tipZ = lerp(rig.cigBase.z, rig.cigTip.z, cigScale);
    cigDist = sdTaperedCapsule(px, py, pz, rig.cigBase.x, rig.cigBase.y, rig.cigBase.z, tipX, tipY, tipZ, 0.0056, 0.0052);
    if (rig.emberGlow > 0.05) {
      emberDist = sdSphere(px, py, pz, tipX, tipY, tipZ, 0.0068);
    }
  }
  if (rig.lighterPresence > 0.05 && Math.abs(py - rig.lighterPos.y) < 0.09 && Math.abs(px - rig.lighterPos.x) < 0.09) {
    const ls = rig.lighterPresence;
    lighterDist = sdEllipsoid(px, py, pz, rig.lighterPos.x, rig.lighterPos.y, rig.lighterPos.z, 0.014 * ls, 0.023 * ls, 0.011 * ls);
  }

  // --- 5. TAILORED CREASED DRESS TROUSERS & MIRROR-SHINED OXFORD SHOES ---
  let pantsDist = 1e6;
  let shoeDist = 1e6;
  if (py > 0.90) {
    const legOutX = Math.abs(px - rig.pelvisC.x) - 0.26;
    if (legOutX < 0.06) {
      const pelvis = py < 1.24 ? sdEllipsoid(px, py, pz, rig.pelvisC.x, rig.pelvisC.y + 0.02, rig.pelvisC.z, 0.132, 0.095, 0.088) : 1e6;

      let lLeg = 1e6;
      if (px < rig.pelvisC.x + 0.15) {
        const lThigh = py < 1.50
          ? sdTaperedCapsule(px, py, pz, rig.lHip.x, rig.lHip.y, rig.lHip.z, rig.lKnee.x, rig.lKnee.y, rig.lKnee.z, 0.072, 0.052)
          : 1e6;
        const lUpperCalf = py > 1.22 && py < 1.72
          ? sdTaperedCapsule(px, py, pz, rig.lKnee.x, rig.lKnee.y, rig.lKnee.z, rig.lCalf.x, rig.lCalf.y, rig.lCalf.z, 0.051, 0.050)
          : 1e6;
        const lLowerCalf = py > 1.44
          ? sdTaperedCapsule(px, py, pz, rig.lCalf.x, rig.lCalf.y, rig.lCalf.z, rig.lAnkle.x, rig.lAnkle.y - 0.012, rig.lAnkle.z, 0.049, 0.040)
          : 1e6;
        const lCalf = lUpperCalf < 1e5 && lLowerCalf < 1e5 ? smin(lUpperCalf, lLowerCalf, 0.024) : (lUpperCalf < lLowerCalf ? lUpperCalf : lLowerCalf);
        lLeg = lThigh < 1e5 && lCalf < 1e5 ? smin(lThigh, lCalf, 0.022) : (lThigh < lCalf ? lThigh : lCalf);
        if (m > 0.6 && pz > -0.02 && lLeg < 0.036) {
          const lCrease = sdTaperedCapsule(px, py, pz, rig.lHip.x, rig.lHip.y + 0.12, rig.lHip.z + 0.062, rig.lAnkle.x, rig.lAnkle.y - 0.02, rig.lAnkle.z + 0.040, 0.011, 0.009);
          lLeg = smin(lLeg, lCrease, 0.016);
        }
      }

      let rLeg = 1e6;
      if (px > rig.pelvisC.x - 0.15) {
        const rThigh = py < 1.50
          ? sdTaperedCapsule(px, py, pz, rig.rHip.x, rig.rHip.y, rig.rHip.z, rig.rKnee.x, rig.rKnee.y, rig.rKnee.z, 0.072, 0.052)
          : 1e6;
        const rUpperCalf = py > 1.22 && py < 1.72
          ? sdTaperedCapsule(px, py, pz, rig.rKnee.x, rig.rKnee.y, rig.rKnee.z, rig.rCalf.x, rig.rCalf.y, rig.rCalf.z, 0.051, 0.050)
          : 1e6;
        const rLowerCalf = py > 1.44
          ? sdTaperedCapsule(px, py, pz, rig.rCalf.x, rig.rCalf.y, rig.rCalf.z, rig.rAnkle.x, rig.rAnkle.y - 0.012, rig.rAnkle.z, 0.049, 0.040)
          : 1e6;
        const rCalf = rUpperCalf < 1e5 && rLowerCalf < 1e5 ? smin(rUpperCalf, rLowerCalf, 0.024) : (rUpperCalf < rLowerCalf ? rUpperCalf : rLowerCalf);
        rLeg = rThigh < 1e5 && rCalf < 1e5 ? smin(rThigh, rCalf, 0.022) : (rThigh < rCalf ? rThigh : rCalf);
        if (m > 0.6 && pz > -0.02 && rLeg < 0.036) {
          const rCrease = sdTaperedCapsule(px, py, pz, rig.rHip.x, rig.rHip.y + 0.12, rig.rHip.z + 0.062, rig.rAnkle.x, rig.rAnkle.y - 0.02, rig.rAnkle.z + 0.040, 0.011, 0.009);
          rLeg = smin(rLeg, rCrease, 0.016);
        }
      }

      const legsMin = lLeg < 1e5 && rLeg < 1e5 ? smin(lLeg, rLeg, 0.012) : (lLeg < rLeg ? lLeg : rLeg);
      pantsDist = pelvis < 1e5 && legsMin < 1e5 ? smin(pelvis, legsMin, k + 0.010) : (pelvis < legsMin ? pelvis : legsMin);

      if (py > 1.64) {
        // Sculpted Oxford shoes with defined heel & tapered cap toe
        const lShoe = sdTaperedCapsule(
          px, py, pz,
          rig.lAnkle.x, rig.lAnkle.y + 0.016, rig.lAnkle.z - 0.010,
          rig.lToe.x, rig.lToe.y, rig.lToe.z,
          0.034, 0.022
        );
        const rShoe = sdTaperedCapsule(
          px, py, pz,
          rig.rAnkle.x, rig.rAnkle.y + 0.016, rig.rAnkle.z - 0.010,
          rig.rToe.x, rig.rToe.y, rig.rToe.z,
          0.034, 0.022
        );
        shoeDist = lShoe < rShoe ? lShoe : rShoe;
      }
    } else {
      pantsDist = legOutX;
    }
  }

  const seamK = rig.seamK;
  let total = hairDist < 1e5 ? smin(skinDist, hairDist, seamK * 0.7) : skinDist;
  if (hatDist < 1e5) total = total < 1e5 ? smin(total, hatDist, seamK * 0.7) : hatDist;
  if (hatBandDist < 1e5) total = smin(total, hatBandDist, 0.003);
  if (eyeWhiteDist < total) total = smin(total, eyeWhiteDist, 0.003);
  if (irisDist < total) total = irisDist;
  if (lipDist < 1e5) total = smin(total, lipDist, 0.005);
  if (shirtDist < 1e5) total = total < 1e5 ? smin(total, shirtDist, seamK * 0.8) : shirtDist;
  if (tieDist < 1e5) total = smin(total, tieDist, 0.005);
  if (jacketDist < 1e5) total = total < 1e5 ? smin(total, jacketDist, seamK) : jacketDist;
  if (lapelDist < 1e5) total = smin(total, lapelDist, 0.006);
  if (cigDist < 1e5) total = smin(total, cigDist, 0.002);
  if (emberDist < 1e5) total = emberDist < total ? emberDist : total;
  if (lighterDist < 1e5) total = smin(total, lighterDist, 0.003);
  if (pantsDist < 1e5) total = total < 1e5 ? smin(total, pantsDist, seamK) : pantsDist;
  if (shoeDist < 1e5) total = total < 1e5 ? smin(total, shoeDist, seamK * 0.8) : shoeDist;

  if (py > GROUND_Y - 0.04) {
    total = smax(total, py - GROUND_Y, 0.005);
  }

  if (computeMat) {
    outLocalX = px;
    outLocalY = py;
    outStubble = headStubble;
    if (m <= 0.35) {
      outMat = MAT_WATER;
    } else {
      let best = skinDist;
      outMat = MAT_SKIN;
      if (lipDist < best + 0.002) { best = lipDist; outMat = MAT_LIP; }
      if (eyeWhiteDist < best + 0.001) { best = eyeWhiteDist; outMat = MAT_EYE_WHITE; }
      if (irisDist < best + 0.002) { best = irisDist; outMat = MAT_IRIS; }
      if (hairDist < best) { best = hairDist; outMat = MAT_HAIR; }
      if (hatDist < best + 0.001) { best = hatDist; outMat = MAT_HAT; }
      if (hatBandDist < best + 0.003) { best = hatBandDist; outMat = MAT_HAT_BAND; }
      if (shirtDist < best) { best = shirtDist; outMat = MAT_SHIRT; }
      if (tieDist < best + 0.002) { best = tieDist; outMat = MAT_TIE; }
      if (jacketDist < best) { best = jacketDist; outMat = MAT_JACKET; }
      if (lapelDist < best + 0.002) { best = lapelDist; outMat = MAT_LAPEL; }
      if (cigDist < best + 0.002) { best = cigDist; outMat = MAT_CIG; }
      if (emberDist < best + 0.003) { best = emberDist; outMat = MAT_EMBER; }
      if (lighterDist < best + 0.002) { best = lighterDist; outMat = MAT_LIGHTER; }
      if (pantsDist < best) { best = pantsDist; outMat = MAT_PANTS; }
      if (shoeDist < best) { outMat = MAT_SHOES; }
    }
  }

  return total;
}

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Project a 3D world point through our 85mm portrait perspective camera onto ASCII grid coordinates */
function projectCol(wx: number, wz = 0): number {
  const dz = Math.max(0.5, CAM_Z - wz);
  return (GRID_COLS - 1) * 0.5 + ((wx - CAM_X) / dz) * FOCAL_X;
}

function projectRow(wy: number, wz = 0): number {
  const dz = Math.max(0.5, CAM_Z - wz);
  return (BASE_CAM_Y * PIXELS_PER_UNIT_Y) + ((wy - CAM_Y) / dz) * FOCAL_Y;
}

function colToWorldZ0(col: number): number {
  return (col - (GRID_COLS - 1) * 0.5) / COLS_PER_UNIT_X;
}

function rowToWorldZ0(row: number): number {
  return row / PIXELS_PER_UNIT_Y;
}

interface FrameBuffer {
  chars: Uint8Array;
  rgb: Uint8Array;
}

function createBuffer(): FrameBuffer {
  const size = GRID_COLS * GRID_ROWS;
  const chars = new Uint8Array(size);
  chars.fill(32);
  const rgb = new Uint8Array(size * 3);
  return { chars, rgb };
}

function setCell(buf: FrameBuffer, col: number, row: number, chCode: number, r: number, g: number, b: number) {
  const c = Math.round(col);
  const y = Math.round(row);
  if (y < 0 || y >= GRID_ROWS || c < 0 || c >= GRID_COLS) return;
  const idx = y * GRID_COLS + c;
  buf.chars[idx] = chCode;
  const p = idx * 3;
  buf.rgb[p] = clamp(Math.round(r), 0, 255);
  buf.rgb[p + 1] = clamp(Math.round(g), 0, 255);
  buf.rgb[p + 2] = clamp(Math.round(b), 0, 255);
}

function pickEdgeGlyph(nx: number, ny: number): number {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  if (ay > ax * 2.0) return ny < 0 ? 45 : 95;
  if (ax > ay * 2.0) return 124;
  return nx * ny < 0 ? 92 : 47;
}

// 4-bit 2x2 sub-cell quadrant coverage (TL=8, TR=4, BL=2, BR=1) -> exact shape-matched 7-bit ASCII glyphs
// Brighter / higher-ink tier vs delicate low-ink tier for true sub-cell anti-aliased contours!
const QUAD_GLYPH_LIGHT = [
  32, // 0000 empty
  46, // 0001 BR -> .
  44, // 0010 BL -> ,
  95, // 0011 BL+BR -> _
  39, // 0100 TR -> '
  41, // 0101 TR+BR -> )
  47, // 0110 TR+BL -> /
  47, // 0111 missing TL -> /
  96, // 1000 TL -> `
  92, // 1001 TL+BR -> \
  40, // 1010 TL+BL -> (
  92, // 1011 missing TR -> \
  94, // 1100 TL+TR -> ^
  92, // 1101 missing BL -> \
  47, // 1110 missing BR -> /
  35, // 1111 full
];

const QUAD_GLYPH_BOLD = [
  32, // 0000 empty
  44, // 0001 BR -> ,
  44, // 0010 BL -> ,
  95, // 0011 BL+BR -> _
  39, // 0100 TR -> '
  124, // 0101 TR+BR -> |
  47, // 0110 TR+BL -> /
  74, // 0111 missing TL -> J
  96, // 1000 TL -> `
  92, // 1001 TL+BR -> \
  124, // 1010 TL+BL -> |
  76, // 1011 missing TR -> L
  34, // 1100 TL+TR -> "
  55, // 1101 missing BL -> 7
  80, // 1110 missing BR -> P
  35, // 1111 full
];

/** Fast slab ray-AABB intersection returning [tEnter, tExit] or -1 if missed */
let aabbEnter = 0;
let aabbExit = 0;
function intersectRayBox(
  rox: number,
  roy: number,
  roz: number,
  rdx: number,
  rdy: number,
  rdz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): boolean {
  const invX = Math.abs(rdx) > 1e-6 ? 1 / rdx : 1e6;
  const invY = Math.abs(rdy) > 1e-6 ? 1 / rdy : 1e6;
  const invZ = Math.abs(rdz) > 1e-6 ? 1 / rdz : 1e6;

  let tx1 = (minX - rox) * invX;
  let tx2 = (maxX - rox) * invX;
  let tmin = tx1 < tx2 ? tx1 : tx2;
  let tmax = tx1 > tx2 ? tx1 : tx2;

  const ty1 = (minY - roy) * invY;
  const ty2 = (maxY - roy) * invY;
  const tymin = ty1 < ty2 ? ty1 : ty2;
  const tymax = ty1 > ty2 ? ty1 : ty2;
  if (tymin > tmin) tmin = tymin;
  if (tymax < tmax) tmax = tymax;

  const tz1 = (minZ - roz) * invZ;
  const tz2 = (maxZ - roz) * invZ;
  const tzmin = tz1 < tz2 ? tz1 : tz2;
  const tzmax = tz1 > tz2 ? tz1 : tz2;
  if (tzmin > tmin) tmin = tzmin;
  if (tzmax < tmax) tmax = tzmax;

  if (tmax < Math.max(0.1, tmin)) return false;
  aabbEnter = Math.max(0.1, tmin);
  aabbExit = tmax;
  return true;
}

function stormNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, 41);
  const b = hash2(ix + 1, iy, 41);
  const c = hash2(ix, iy + 1, 41);
  const d = hash2(ix + 1, iy + 1, 41);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/**
 * Film-noir midnight atmosphere: distant rain-veiled streetlamp halo, brooding lightning-tinged storm clouds,
 * volumetric diagonal streetlamp rain-beam sparkle, passing-car headlight sweep & receding horizon.
 */
function drawNoirBackdrop(buf: FrameBuffer, frameIndex: number, headlightU = -1) {
  const tFrame = frameIndex * TIME_SCALE;
  const horizonRow = Math.round(projectRow(GROUND_Y, -3.2));
  const lampCol = Math.round(GRID_COLS * 0.24);
  const lampRow = Math.round(GRID_ROWS * 0.22);

  // 1. Subtle distant moonlit haze on upper-left sky (cool blue counterweight to the warm streetlamp)
  const lampRx = Math.ceil(GRID_COLS * 0.20);
  const lampRy = Math.ceil(GRID_ROWS * 0.30);
  const lampMinRow = Math.max(0, lampRow - lampRy);
  const lampMaxRow = Math.min(horizonRow - 1, lampRow + lampRy);
  const lampMinCol = Math.max(0, lampCol - lampRx);
  const lampMaxCol = Math.min(GRID_COLS - 1, lampCol + lampRx);
  const invLampRx = 1 / (GRID_COLS * 0.20);
  const invLampRy = 1 / (GRID_ROWS * 0.30);
  for (let row = lampMinRow; row <= lampMaxRow; row++) {
    const dy = (row - lampRow) * invLampRy;
    const dy2 = dy * dy;
    const bayerRow = (row & 3) << 2;
    for (let col = lampMinCol; col <= lampMaxCol; col++) {
      const dx = (col - lampCol) * invLampRx;
      const d2 = dx * dx + dy2;
      if (d2 < 1.0) {
        const glow = Math.pow(1.0 - d2, 2.8);
        const bayer = BAYER4[bayerRow + (col & 3)];
        if (glow > 0.56 + bayer * 0.28) {
          const code = glow > 0.90 ? 58 : 46;
          const inten = 12 + glow * 16;
          setCell(buf, col, row, code, inten * 0.80, inten * 0.92, inten * 1.18);
        }
      }
    }
  }

  // 2. Brooding, dark multi-layered storm cloud banks tinged with internal sheet lightning
  const maxCloudRow = Math.min(horizonRow - 1, Math.round(30 * SCALE_Y));
  const driftFar = Math.sin(tFrame * 0.022) * 0.09;
  const driftNear = Math.sin(tFrame * 0.036 + 0.8) * 0.14;

  // Three localized internal sheet-lightning pockets flickering organically inside the thunderheads
  const flashPulse = (centerF: number, strength: number): number => {
    const d1 = frameIndex - centerF;
    const d2 = frameIndex - (centerF + 5);
    const d3 = frameIndex - (centerF + 9);
    return (
      (Math.exp(-(d1 * d1) / 3.4) +
        0.72 * Math.exp(-(d2 * d2) / 5.2) +
        0.34 * Math.exp(-(d3 * d3) / 7.5)) *
      strength
    );
  };

  // Persistent brooding electric charge + intermittent double-flicker sheet lightning bursts
  const bolts = [
    { x: -0.78, y: 0.14, rx: 0.54, ry: 0.17, glow: 0.20 + flashPulse(60, 0.98) },
    { x: 0.72, y: 0.12, rx: 0.58, ry: 0.18, glow: 0.18 + flashPulse(162, 1.05) },
    { x: -0.14, y: 0.08, rx: 0.46, ry: 0.14, glow: 0.14 + flashPulse(232, 0.86) },
  ];

  // Layered dark storm cloud banks: distinct billowing thunderheads + ragged low rain scud (separated by dark sky rifts)
  const banks = [
    // Far-left brooding anvil bank
    { x: -1.16 + driftFar, y: 0.11, rx: 0.42, ry: 0.125, dark: 1.15 },
    { x: -0.78 + driftNear, y: 0.22, rx: 0.34, ry: 0.095, dark: 1.24 },
    // High left-center towering storm billow
    { x: -0.44 + driftFar, y: 0.07, rx: 0.29, ry: 0.095, dark: 1.12 },
    // High center-upper broken thunderhead (leaves dark dramatic sky rift above fedora)
    { x: 0.06 + driftFar * 0.8, y: 0.05, rx: 0.26, ry: 0.072, dark: 1.18 },
    // Mid-right rolling storm swell & lower scud behind streetlamp
    { x: 0.50 + driftFar, y: 0.09, rx: 0.33, ry: 0.105, dark: 1.12 },
    { x: 0.92 + driftNear, y: 0.17, rx: 0.38, ry: 0.115, dark: 1.22 },
    // Far-right heavy cumulonimbus wall
    { x: 1.28 + driftFar, y: 0.26, rx: 0.34, ry: 0.105, dark: 1.28 },
    // Ragged lower rain-bearing scud wisps drifting above the rooflines
    { x: -0.26 + driftNear * 1.1, y: 0.19, rx: 0.21, ry: 0.058, dark: 1.22 },
    { x: 0.34 + driftNear * 0.9, y: 0.23, rx: 0.23, ry: 0.062, dark: 1.25 },
  ];

  for (let row = 0; row <= maxCloudRow; row++) {
    const wy = rowToWorldZ0(row);
    const bayerRow = (row & 3) << 2;
    const altFade = 1.0 - smoothstep(0.32, 0.50, wy);
    if (altFade <= 0.01) continue;

    for (let col = 0; col < GRID_COLS; col++) {
      const wx = colToWorldZ0(col);

      // Multi-octave organic billowing turbulence (breaks up all flat oval edges)
      const n1 = stormNoise2(wx * 3.4 - driftFar * 2.0 + 4.1, wy * 8.8 + 1.7);
      const n2 = stormNoise2(wx * 8.0 - driftNear * 3.0 + 11.3, wy * 20.0 - 2.4);
      const n3 = stormNoise2(wx * 16.0 + 2.8, wy * 35.0 + 6.9);
      const fbm = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;

      // Combine distinct storm cloud banks with ragged turbulent edges
      let bestD = 9.0;
      let localDark = 1.0;
      let secondD = 9.0;
      for (let i = 0; i < banks.length; i++) {
        const bk = banks[i];
        const dx = (wx - bk.x) / bk.rx;
        if (Math.abs(dx) > 1.35) continue;
        const dy = (wy - bk.y) / bk.ry;
        if (Math.abs(dy) > 1.35) continue;
        // Billowing cauliflower top, flatter torn rain-belly underside
        const dyWarped = dy > 0 ? dy * 1.25 : dy * 0.92;
        const d = Math.hypot(dx, dyWarped) + (fbm - 0.50) * 0.62;
        if (d < bestD) {
          secondD = bestD;
          bestD = d;
          localDark = bk.dark;
        } else if (d < secondD) {
          secondD = d;
        }
      }

      if (bestD >= 0.95) continue;

      const core = clamp((0.95 - bestD) * 1.38, 0, 1) * altFade;
      if (core < 0.07) continue;

      // Cloud seam/rift mask: edges & overlapping cloud fissures catch the electric lightning glow!
      const rimEdge = smoothstep(0.95, 0.58, bestD) * smoothstep(0.24, 0.70, bestD);
      const seamCrack = Math.exp(-Math.pow((secondD - bestD) / 0.22, 2)) * smoothstep(0.92, 0.42, bestD);
      const billowCrest = smoothstep(0.46, 0.84, n2 * 0.65 + n3 * 0.35);

      // Evaluate localized internal sheet-lightning illumination from the 3 storm pockets
      let elec = 0;
      let coreFlash = 0;
      for (let b = 0; b < bolts.length; b++) {
        const bt = bolts[b];
        const bx = (wx - bt.x) / bt.rx;
        const by = (wy - bt.y) / bt.ry;
        const bd2 = bx * bx + by * by;
        if (bd2 < 2.2) {
          const rad = Math.exp(-bd2 * 1.75);
          elec += rad * bt.glow;
          // Organic internal sheet-lightning hot pocket glowing through billowing cloud folds
          if (bt.glow > 0.48 && bd2 < 0.55) {
            const foldFlash = Math.exp(-bd2 * 4.5) * smoothstep(0.42, 0.82, n2 * 0.6 + n3 * 0.4);
            coreFlash = Math.max(coreFlash, foldFlash * (bt.glow - 0.42) * 1.15);
          }
        }
      }

      // Base cloud is brooding dark midnight charcoal-slate; lightning tinges crevices, rims & undersides!
      const baseDepth = clamp((core * (0.52 + 0.48 * fbm)) / localDark, 0, 1);
      const lightningCatch = elec * (0.30 + 0.68 * rimEdge + 0.62 * seamCrack + 0.40 * billowCrest);
      const totalGlow = clamp(baseDepth * 0.28 + lightningCatch * 0.86 + coreFlash * 0.72, 0, 1.35);

      // Deep storm-charcoal body -> cold electric blue-violet rim tinge -> crisp ice-white sheet flash
      const r = lerp(12, 30, baseDepth) + lightningCatch * 108 + coreFlash * 160;
      const g = lerp(15, 37, baseDepth) + lightningCatch * 130 + coreFlash * 182;
      const b = lerp(24, 58, baseDepth) + lightningCatch * 188 + coreFlash * 228;

      const bayer = BAYER4[bayerRow + (col & 3)] * 0.07;
      const tone = totalGlow + bayer;

      // Dark billowing storm ink stays brooding & textured; only lightning-tinged edges & cores flare bright
      let code = 46; // '.'
      if (coreFlash > 0.46) code = 35; // '#' bright internal sheet-lightning heart
      else if (tone > 0.78) code = 42; // '*' electric hot cloud edge
      else if (tone > 0.58) code = 43; // '+' charged silver-blue lining
      else if (tone > 0.42) code = 61; // '=' lit storm ridge
      else if (tone > 0.28) code = 126; // '~' heavy rolling storm belly
      else if (tone > 0.17) code = 45; // '-' dark brooding slate mass
      else if (tone > 0.10) code = 58; // ':' misty ragged cloud fringe
      setCell(buf, col, row, code, r, g, b);
    }
  }

  // 2b. Rain-veiled Haussmann / Mayfair boulevard silhouettes, distant warm windows, far streetlamp & passing headlights
  drawNoirCityscape(buf, tFrame, horizonRow, headlightU);

  // 3. Vintage Cast-Iron Noir Streetlamp with warm gaslight lantern & diagonal volumetric rain-cone
  drawVintageStreetlamp(buf, tFrame);

  // 4. Crisp midnight drizzle streaks (cleaner sky around the detective, sparkling gold inside the streetlamp cone)
  const gasCol = projectCol(LAMP_X, LAMP_Z);
  const gasRow = projectRow(LAMP_Y, LAMP_Z);
  const baseRow = projectRow(GROUND_Y, LAMP_Z);
  const coneSpanR = Math.max(1, baseRow - gasRow);
  const rainCount = Math.round(44 * Math.sqrt(SCALE_X));
  const minRainRow = Math.round(11 * SCALE_Y);
  const rainZoneH = horizonRow + Math.round(6 * SCALE_Y);
  for (let i = 0; i < rainCount; i++) {
    const depth = (i % 3) * 0.35 + 0.3;
    const baseCol = hash2(i, 1, 13) * GRID_COLS;
    const baseRowR = hash2(i, 2, 29) * rainZoneH;
    const speedY = (2.4 + depth * 3.1) * SCALE_Y;
    const r = ((baseRowR + tFrame * speedY) % rainZoneH) + Math.round(8 * SCALE_Y);
    const c = (baseCol - tFrame * speedY * 0.24 * (SCALE_X / SCALE_Y) + GRID_COLS * 4) % GRID_COLS;
    if (r < minRainRow || r > rainZoneH) continue;
    if (tFrame < 28 && Math.abs(c - GRID_COLS * 0.5) < 26 * SCALE_X) continue;

    // Diagonal streetlamp volumetric light cone (slants gently left toward the boulevard path)
    const dyLamp = r - gasRow;
    const coneCenterC = gasCol - Math.max(0, dyLamp) * 0.16 * (SCALE_X / SCALE_Y);
    const coneHalf = (8 * SCALE_X) + Math.max(0, dyLamp) * 0.50 * (SCALE_X / SCALE_Y);
    const inCone = (dyLamp > -3 * SCALE_Y
      ? Math.pow(clamp(1 - Math.abs(c - coneCenterC) / coneHalf, 0, 1), 1.25) * clamp(1 - dyLamp / (coneSpanR * 1.15), 0.18, 1)
      : 0) * LAMP_DIM;

    const lum = 34 + depth * 26 + inCone * 145;
    const rr = lerp(lum * 0.76, Math.min(255, lum * 1.28), inCone);
    const rg = lerp(lum * 0.90, Math.min(244, lum * 1.02), inCone);
    const rb = lerp(lum * 1.14, Math.min(186, lum * 0.60), inCone);
    const glyph = inCone > 0.56 ? (i % 4 === 0 ? 42 : 47) : (depth > 0.8 || inCone > 0.32 ? 47 : 46);
    setCell(buf, c, r, glyph, rr, rg, rb);
    if ((depth > 0.82 || inCone > 0.30) && r > minRainRow + 1) {
      setCell(buf, c + 0.35 * SCALE_X, r - 1, inCone > 0.48 ? 58 : 39, rr * 0.74, rg * 0.72, rb * 0.70);
    }
  }

  // 4b. Dedicated fine golden drizzle glints dancing cleanly inside the volumetric streetlamp beam
  const beamGlints = Math.round(16 * Math.sqrt(SCALE_X));
  for (let g = 0; g < beamGlints; g++) {
    const uY = ((hash2(g, 5, 61) + tFrame * (0.048 + (g % 3) * 0.014)) % 1.0);
    const r = gasRow + 3 * SCALE_Y + uY * (coneSpanR - 4 * SCALE_Y);
    const dyLamp = r - gasRow;
    const coneCenterC = gasCol - dyLamp * 0.16 * (SCALE_X / SCALE_Y);
    const coneHalf = (6 * SCALE_X) + dyLamp * 0.44 * (SCALE_X / SCALE_Y);
    const lane = (hash2(g, 8, 89) * 2 - 1) * 0.88;
    const c = coneCenterC + lane * coneHalf - uY * 6 * SCALE_X;
    const edgeSoft = Math.pow(clamp(1 - Math.abs(lane), 0, 1), 0.7) * Math.sin(uY * Math.PI);
    if (edgeSoft < 0.18) continue;
    const sparkle = (0.78 + Math.sin(tFrame * 1.7 + g * 2.3) * 0.22) * LAMP_DIM;
    if (sparkle < 0.12) continue;
    const inten = (128 + edgeSoft * 118) * sparkle;
    setCell(buf, c, r, edgeSoft > 0.62 ? 47 : 39, inten * 1.12, inten * 0.88, inten * 0.48);
  }
}

/**
 * Ultra-subtle rain-veiled 1940s midnight boulevard architecture along the far edges & receding horizon:
 * quiet Art-Deco/Haussmann rooftops, rain-softened distant amber windows, a far-left gaslight streetlamp,
 * and a slow distant passing-car headlight sweep washing across the wet facades.
 */
function drawNoirCityscape(buf: FrameBuffer, tFrame: number, horizonRow: number, headlightU: number) {
  const sx = SCALE_X;
  const sy = SCALE_Y;
  // Passing car headlight sweep center across the distant city facades (0..1 -> left to right)
  const carSweepActive = headlightU > 0.0 && headlightU < 1.0;
  const carSweepEnv = carSweepActive ? Math.sin(headlightU * Math.PI) : 0;
  const carBeamCol = lerp(-24 * sx, GRID_COLS + 28 * sx, headlightU);

  const buildings: Array<{ c0: number; c1: number; top: number; depth: number; windows: Array<[number, number, number]> }> = [
    {
      c0: 0,
      c1: Math.round(36 * sx),
      top: Math.round(18 * sy),
      depth: 0.72,
      windows: [
        [6, 28, 0.76], [15, 28, 0.42], [24, 28, 0.62],
        [6, 40, 0.36], [15, 40, 0.84],
        [10, 52, 0.64], [24, 52, 0.40],
        [6, 65, 0.52], [19, 65, 0.72],
      ],
    },
    {
      c0: Math.round(37 * sx),
      c1: Math.round(62 * sx),
      top: Math.round(35 * sy),
      depth: 0.46,
      windows: [
        [43, 46, 0.56], [53, 46, 0.38],
        [48, 59, 0.62],
      ],
    },
    {
      c0: Math.round(258 * sx),
      c1: GRID_COLS - 1,
      top: Math.round(28 * sy),
      depth: 0.36,
      windows: [
        [264, 40, 0.44],
        [270, 56, 0.38],
      ],
    },
  ];

  const cityShift = Math.round(-CAM_X * 14 * sx);
  const cityLampHush = lerp(0.64, 1.0, clamp(LAMP_DIM, 0, 1));

  for (let b = 0; b < buildings.length; b++) {
    const bld = buildings[b];
    const c0 = bld.c0 === 0 ? 0 : bld.c0 + cityShift;
    const c1 = bld.c1 === GRID_COLS - 1 ? GRID_COLS - 1 : bld.c1 + cityShift;
    const baseLum = (18 + bld.depth * 14) * lerp(0.75, 1.0, clamp(LAMP_DIM, 0, 1));
    const bMidC = (c0 + c1) * 0.5;
    const facadeWash = carSweepActive
      ? Math.pow(clamp(1 - Math.abs(bMidC - carBeamCol) / (58 * sx), 0, 1), 1.6) * carSweepEnv
      : 0;
    const corniceStep = Math.max(10, Math.round(14 * sy));

    for (let r = bld.top; r < horizonRow; r++) {
      const hFade = clamp((horizonRow - r) / (horizonRow - bld.top + 8 * sy), 0.22, 1.0);
      const lowBoost = clamp((r - bld.top) / Math.max(1, horizonRow - bld.top), 0, 1);
      const wash = facadeWash * (0.35 + 0.65 * lowBoost);
      if (r === bld.top) {
        for (let c = c0; c <= c1; c++) {
          setCell(buf, c, r, 95, baseLum * 1.16 + wash * 54, baseLum * 1.28 + wash * 46, baseLum * 1.54 + wash * 28);
        }
      } else {
        const edgeC = bld.c0 === 0 ? c1 : c0;
        setCell(
          buf,
          edgeC,
          r,
          124,
          baseLum * 1.06 * hFade + wash * 68,
          baseLum * 1.18 * hFade + wash * 58,
          baseLum * 1.44 * hFade + wash * 36
        );
        if ((r - bld.top) % corniceStep === 0 && r > bld.top + 6) {
          for (let c = c0 + 1; c < c1; c += 3) {
            setCell(
              buf,
              c,
              r,
              45,
              baseLum * 0.82 * hFade + wash * 56,
              baseLum * 0.92 * hFade + wash * 48,
              baseLum * 1.14 * hFade + wash * 30
            );
          }
        }
      }
    }

    // Rain-softened warm golden apartment windows (subtle midnight life in the distance)
    for (let w = 0; w < bld.windows.length; w++) {
      const wc = Math.round(bld.windows[w][0] * sx) + cityShift;
      const wr = Math.round(bld.windows[w][1] * sy);
      const bright = bld.windows[w][2];
      if (wr >= horizonRow - 2) continue;
      const sway = 0.92 + Math.sin(tFrame * 0.08 + w * 2.1 + b) * 0.08;
      const lum = (48 + bright * 74) * bld.depth * sway * cityLampHush;
      const rCol = lum * 1.18;
      const gCol = lum * 0.90;
      const bCol = lum * 0.52;
      setCell(buf, wc, wr, 58, rCol, gCol, bCol);
      setCell(buf, wc + 1, wr, 61, rCol * 1.08, gCol * 1.05, bCol * 0.98);
      setCell(buf, wc + 2, wr, 58, rCol * 0.85, gCol * 0.85, bCol * 0.85);
      setCell(buf, wc, wr + 1, 46, rCol * 0.72, gCol * 0.72, bCol * 0.76);
      setCell(buf, wc + 1, wr + 1, 58, rCol * 0.88, gCol * 0.86, bCol * 0.84);
      setCell(buf, wc + 2, wr + 1, 46, rCol * 0.62, gCol * 0.62, bCol * 0.68);
    }
  }

  // Slow distant passing-car twin headlights & soft misty forward beam sweeping along the midnight horizon!
  if (carSweepActive && carSweepEnv > 0.04) {
    const hRow = horizonRow - 1;
    const beamSpan = Math.round(42 * sx);
    const cMin = Math.max(2, Math.floor(carBeamCol - 12 * sx));
    const cMax = Math.min(GRID_COLS - 3, Math.ceil(carBeamCol + beamSpan));
    for (let dr = -4; dr <= 0; dr++) {
      const r = hRow + dr;
      if (r < 8) continue;
      const vFade = 1 - Math.abs(dr) / 5.2;
      const bayerRow = (r & 3) << 2;
      for (let c = cMin; c <= cMax; c++) {
        const dx = c - carBeamCol;
        if (dx < -4 * sx) continue;
        const cone = dx < 0 ? 1 - Math.abs(dx) / (4 * sx) : Math.pow(clamp(1 - dx / beamSpan, 0, 1), 1.55);
        const beam = cone * vFade * carSweepEnv * 0.68;
        if (beam < 0.14) continue;
        const bayer = BAYER4[bayerRow + (c & 3)];
        if (beam > 0.18 + bayer * 0.24) {
          const idx = r * GRID_COLS + c;
          if (buf.chars[idx] === 32) {
            const lum = 48 + beam * 138;
            setCell(buf, c, r, beam > 0.45 ? 58 : 46, lum * 1.12, lum * 1.02, lum * 0.78);
          }
        }
      }
    }
    // Crisp distant twin headlamp points gliding behind the mist
    if (carBeamCol > 6 && carBeamCol < GRID_COLS - 10) {
      const hl = 195 * carSweepEnv;
      setCell(buf, carBeamCol, hRow, 42, hl * 1.22, hl * 1.14, hl * 0.92);
      setCell(buf, carBeamCol + Math.round(4 * sx), hRow, 42, hl * 1.15, hl * 1.06, hl * 0.85);
    }
  }

  // Far-left receding gaslight streetlamp down the misty boulevard (creates instant 3D depth of field!)
  const farCol = Math.round(76 * sx - CAM_X * 22 * sx);
  const farLanternRow = Math.max(Math.round(40 * sy), horizonRow - Math.round(34 * sy));
  const farFlicker = (0.95 + Math.cos(tFrame * 0.29 + 1.4) * 0.04) * cityLampHush;

  // Soft distant amber bokeh halo
  const fRadR = Math.round(8 * sy);
  const fRadC = Math.round(13 * sx);
  for (let row = farLanternRow - Math.round(7 * sy); row <= farLanternRow + Math.round(12 * sy); row++) {
    const dy = (row - farLanternRow) / fRadR;
    const bayerRow = (row & 3) << 2;
    for (let col = farCol - Math.round(14 * sx); col <= farCol + Math.round(14 * sx); col++) {
      const dx = (col - farCol) / fRadC;
      const d = Math.hypot(dx, dy);
      if (d < 1.0) {
        const g = Math.pow(1 - d, 2.2) * farFlicker;
        const bayer = BAYER4[bayerRow + (col & 3)];
        if (g > 0.22 + bayer * 0.26) {
          const inten = (28 + g * 115) * farFlicker;
          setCell(buf, col, row, g > 0.66 ? 58 : 46, inten * 1.10, inten * 0.84, inten * 0.50);
        }
      }
    }
  }
  // Slender distant cast-iron post + tiny glowing lantern bulb
  for (let r = farLanternRow + 2; r < horizonRow; r++) {
    setCell(buf, farCol, r, 124, 42, 46, 56);
  }
  setCell(buf, farCol - 1, farLanternRow - 1, 47, 88, 78, 68);
  setCell(buf, farCol, farLanternRow - 1, 94, 96, 84, 72);
  setCell(buf, farCol + 1, farLanternRow - 1, 92, 84, 74, 66);
  setCell(buf, farCol - 1, farLanternRow, 42, 210 * farFlicker, 168 * farFlicker, 102 * farFlicker);
  setCell(buf, farCol, farLanternRow, 79, 248 * farFlicker, 214 * farFlicker, 148 * farFlicker);
  setCell(buf, farCol + 1, farLanternRow, 42, 200 * farFlicker, 158 * farFlicker, 98 * farFlicker);
  setCell(buf, farCol, farLanternRow + 1, 61, 102, 88, 72);
}

/**
 * Glowing vintage cast-iron streetlamp standing along the right boulevard behind the gentleman's path,
 * casting a diagonal volumetric golden-amber light cone through the midnight drizzle.
 */
function drawVintageStreetlamp(buf: FrameBuffer, tFrame: number) {
  const sx = SCALE_X;
  const sy = SCALE_Y;
  const postCol = Math.round(projectCol(LAMP_X, LAMP_Z));
  const lanternRow = Math.round(projectRow(LAMP_Y, LAMP_Z));
  const baseRow = Math.round(projectRow(GROUND_Y, LAMP_Z));
  const lampPower = LAMP_DIM;
  const filamentPower = lerp(0.46, 1.0, clamp(lampPower, 0, 1.15));
  const flicker = (0.96 + Math.sin(tFrame * 0.37) * 0.025 + Math.cos(tFrame * 0.83) * 0.015) * lampPower;

  // 1. Volumetric warm golden gaslight halo & diagonal downward rain-cone (subtle Bayer-dithered glow)
  const haloMinR = Math.max(4, lanternRow - Math.round(14 * sy));
  const haloMaxR = Math.min(baseRow, lanternRow + Math.round(86 * sy));
  const haloMinC = Math.max(0, postCol - Math.round(66 * sx));
  const haloMaxC = Math.min(GRID_COLS - 1, postCol + Math.round(54 * sx));

  for (let row = haloMinR; row <= haloMaxR; row++) {
    const dy = row - lanternRow;
    const bayerRow = (row & 3) << 2;
    for (let col = haloMinC; col <= haloMaxC; col++) {
      const dx = col - postCol;

      // Radial lantern halo around the glass globe
      const rad = Math.hypot(dx / (24 * sx), dy / (14 * sy));
      const radialGlow = rad < 1.0 ? Math.pow(1.0 - rad, 2.15) * 0.95 : 0;

      // Diagonal volumetric beam shaft cutting softly down-left toward his boulevard path
      let coneGlow = 0;
      if (dy > 2) {
        const coneCenter = -dy * 0.16 * (sx / sy);
        const coneW = (9 * sx) + dy * 0.50 * (sx / sy);
        const nx = Math.abs(dx - coneCenter) / coneW;
        if (nx < 1.0) {
          const vertFade = Math.pow(clamp(1 - dy / (baseRow - lanternRow + 10 * sy), 0, 1), 1.25);
          // Subtle soft volumetric dust/drizzle shafts inside the cone
          const rayMod = 0.88 + Math.sin((dx - coneCenter) * 0.22 - dy * 0.08 + tFrame * 0.12) * 0.12;
          coneGlow = Math.pow(1.0 - nx * nx, 1.55) * vertFade * 0.50 * rayMod;
        }
      }

      const glow = Math.max(radialGlow, coneGlow) * flicker;
      if (glow < 0.08) continue;

      const bayer = BAYER4[bayerRow + (col & 3)];
      if (glow > 0.15 + bayer * 0.24) {
        let code = 46; // .
        if (glow > 0.72) code = 42; // *
        else if (glow > 0.50) code = 58; // :
        else if (glow > 0.30) code = 44; // ,

        const inten = 30 * lampPower + glow * 178;
        setCell(buf, col, row, code, inten * 1.10, inten * 0.85, inten * 0.49);
      }
    }
  }

  // 2. Cast-iron post shaft, ornate collar rings & flared Victorian pedestal base
  const collar2 = lanternRow + Math.round(18 * sy);
  for (let r = lanternRow + 4; r <= baseRow; r++) {
    const t = (r - lanternRow) / Math.max(1, baseRow - lanternRow);
    const warm = Math.pow(1 - t, 2.2) * 62 * lampPower;
    const pr = 46 + warm * 1.1;
    const pg = 50 + warm * 0.85;
    const pb = 62 + warm * 0.45;

    if (r >= baseRow - 4) {
      const halfW = r >= baseRow - 1 ? 2 : 1;
      for (let dc = -halfW; dc <= halfW; dc++) {
        const ch = Math.abs(dc) === halfW ? (dc < 0 ? 47 : 92) : 124;
        setCell(buf, postCol + dc, r, ch, pr + 8, pg + 8, pb + 10);
      }
    } else if (r === lanternRow + 5 || r === collar2) {
      setCell(buf, postCol - 1, r, 45, pr + 18, pg + 14, pb + 10);
      setCell(buf, postCol, r, 61, pr + 26, pg + 22, pb + 14);
      setCell(buf, postCol + 1, r, 45, pr + 12, pg + 10, pb + 8);
    } else {
      setCell(buf, postCol - 1, r, 124, pr + 14, pg + 12, pb + 10);
      setCell(buf, postCol, r, 124, pr, pg, pb);
    }
  }

  // 3. Ornate Victorian glass lantern housing, peaked hood & glowing gas filament core
  setCell(buf, postCol, lanternRow - 4, 94, 95, 86, 82);
  setCell(buf, postCol - 1, lanternRow - 3, 47, 108, 96, 86);
  setCell(buf, postCol, lanternRow - 3, 61, 124, 106, 88);
  setCell(buf, postCol + 1, lanternRow - 3, 92, 92, 84, 78);
  for (let dc = -3; dc <= 3; dc++) {
    setCell(buf, postCol + dc, lanternRow - 2, dc === -3 ? 47 : dc === 3 ? 92 : 61, 118, 102, 86);
  }
  for (let dr = -1; dr <= 1; dr++) {
    const half = dr === 1 ? 2 : 3;
    for (let dc = -half; dc <= half; dc++) {
      if (Math.abs(dc) === half) {
        setCell(buf, postCol + dc, lanternRow + dr, dr === 1 ? (dc < 0 ? 92 : 47) : 124, 130, 110, 88);
      } else if (dr === 0 && Math.abs(dc) <= 1) {
        setCell(buf, postCol + dc, lanternRow + dr, dc === 0 ? 64 : 35, 255 * filamentPower, 232 * filamentPower, 174 * filamentPower);
      } else {
        setCell(buf, postCol + dc, lanternRow + dr, dr === 0 ? 79 : 42, 245 * filamentPower, 198 * filamentPower, 122 * filamentPower);
      }
    }
  }
  for (let dc = -2; dc <= 2; dc++) {
    setCell(buf, postCol + dc, lanternRow + 2, 61, 128, 106, 84);
  }
  setCell(buf, postCol - 3, lanternRow + 3, 45, 96, 86, 78);
  setCell(buf, postCol - 2, lanternRow + 3, 45, 112, 98, 84);
  setCell(buf, postCol - 1, lanternRow + 3, 61, 122, 106, 88);
  setCell(buf, postCol, lanternRow + 3, 35, 132, 112, 90);
  setCell(buf, postCol + 1, lanternRow + 3, 61, 112, 98, 84);
  setCell(buf, postCol + 2, lanternRow + 3, 45, 96, 86, 78);
  setCell(buf, postCol + 3, lanternRow + 3, 45, 84, 78, 72);
}

// Reusable zero-GC screen-space material & luminance buffer for crisp material-seam contrast sharpening
let sdfBufSize = 0;
let sdfMatBuf = new Int8Array(0);
let sdfLumBuf = new Float32Array(0);

function ensureSdfBuffers(cellCount: number) {
  if (cellCount <= sdfBufSize) return;
  sdfBufSize = cellCount;
  sdfMatBuf = new Int8Array(cellCount);
  sdfLumBuf = new Float32Array(cellCount);
}

/**
 * True 3D perspective pinhole raymarcher with AABB acceleration, clean sculptural broadcloth shading,
 * specular eye catchlights, Rembrandt key + moonlit rim lighting, sub-cell edge glyphs, and crisp depth/material contours.
 */
function renderPerspectiveSdf(
  buf: FrameBuffer,
  evalDist: (x: number, y: number, z: number, computeMat: boolean) => number,
  opts: {
    boxMinX: number;
    boxMaxX: number;
    boxMinY: number;
    boxMaxY: number;
    boxMinZ: number;
    boxMaxZ: number;
    manifest: number;
    waterGloss: number;
    flameLight?: { x: number; y: number; z: number; intensity: number };
    emberIntensity?: number;
    shadowFade?: number;
    smokeMorph?: {
      radius: number;
      ghostRadius: number;
      ghostOpacity: number;
      time: number;
      emberX: number;
      emberY: number;
      emberZ: number;
      emberGlow: number;
    };
  }
) {
  const {
    boxMinX,
    boxMaxX,
    boxMinY,
    boxMaxY,
    boxMinZ,
    boxMaxZ,
    manifest,
    waterGloss,
    flameLight,
    emberIntensity = 0,
    shadowFade = 1.0,
    smokeMorph,
  } = opts;
  if (shadowFade <= 0.04) return;

  // Project AABB corners to tight screen-space bounds
  const nearZ = Math.min(CAM_Z - 0.5, boxMaxZ);
  const farZ = boxMinZ;
  const c1 = projectCol(boxMinX, nearZ);
  const c2 = projectCol(boxMaxX, nearZ);
  const c3 = projectCol(boxMinX, farZ);
  const c4 = projectCol(boxMaxX, farZ);
  const minCol = clamp(Math.floor(Math.min(c1, c2, c3, c4)) - 1, 0, GRID_COLS - 1);
  const maxCol = clamp(Math.ceil(Math.max(c1, c2, c3, c4)) + 1, 0, GRID_COLS - 1);

  const r1 = projectRow(boxMinY, nearZ);
  const r2 = projectRow(boxMaxY, nearZ);
  const r3 = projectRow(boxMinY, farZ);
  const r4 = projectRow(boxMaxY, farZ);
  const minRow = clamp(Math.floor(Math.min(r1, r2, r3, r4)) - 1, 0, GRID_ROWS - 1);
  const maxRow = clamp(Math.ceil(Math.max(r1, r2, r3, r4)) + 1, 0, GRID_ROWS - 1);
  if (minCol > maxCol || minRow > maxRow) return;

  // Rembrandt warm-ivory key light (upper-left-front) + cool silver moonlight rim (upper-right-back)
  const l1x = -0.50;
  const l1y = -0.45;
  const l1z = 0.74;

  const l2x = 0.78;
  const l2y = -0.30;
  const l2z = 0.34;

  const eps = 0.0026;
  const rampMax = SHADE_RAMP.length - 1;
  const mf = smoothstep(0.35, 0.92, manifest);
  const halfCols = (GRID_COLS - 1) * 0.5;
  const camRowY = BASE_CAM_Y * PIXELS_PER_UNIT_Y;

  const boxW = maxCol - minCol + 1;
  const boxH = maxRow - minRow + 1;
  const boxCells = boxW * boxH;
  ensureSdfBuffers(boxCells);
  sdfMatBuf.fill(-1, 0, boxCells);

  for (let row = minRow; row <= maxRow; row++) {
    const bayerRow = (row & 3) << 2;
    const rawDy = (row - camRowY) / FOCAL_Y;
    const boxRowOff = (row - minRow) * boxW;

    for (let col = minCol; col <= maxCol; col++) {
      const rawDx = (col - halfCols) / FOCAL_X;
      const rLen = Math.sqrt(rawDx * rawDx + rawDy * rawDy + 1.0);
      const rdx = rawDx / rLen;
      const rdy = rawDy / rLen;
      const rdz = -1.0 / rLen;

      if (!intersectRayBox(CAM_X, CAM_Y, CAM_Z, rdx, rdy, rdz, boxMinX, boxMaxX, boxMinY, boxMaxY, boxMinZ, boxMaxZ)) {
        continue;
      }

      let t = aabbEnter;
      const tMax = aabbExit;
      let hit = false;
      let minDist = 1e6;
      let bestT = aabbEnter;
      let hx = 0;
      let hy = 0;
      let hz = 0;
      let dHit = 0;

      for (let step = 0; step < 14; step++) {
        hx = CAM_X + rdx * t;
        hy = CAM_Y + rdy * t;
        hz = CAM_Z + rdz * t;
        const d = evalDist(hx, hy, hz, false);
        if (d < minDist) {
          minDist = d;
          bestT = t;
        }
        if (d < 0.0042) {
          hit = true;
          dHit = d;
          break;
        }
        t += d;
        if (t > tMax) break;
      }

      // Ultra-fast single-tap 2x2 sub-cell silhouette recovery right along the 1-cell outer contour
      let quadMask = hit ? 15 : 0;
      let quadHits = hit ? 4 : 0;
      let didSuper = false;
      if (!hit) {
        if (minDist > 0.014) continue;
        didSuper = true;
        quadMask = 0;
        quadHits = 0;
        let firstSubHit = false;
        const tProbe = bestT;
        const cxP = CAM_X + rdx * tProbe;
        const cyP = CAM_Y + rdy * tProbe;
        const czP = CAM_Z + rdz * tProbe;
        const stepX = (0.25 * tProbe) / FOCAL_X;
        const stepY = (0.25 * tProbe) / FOCAL_Y;
        for (let q = 0; q < 4; q++) {
          const sxp = cxP + (q & 1 ? stepX : -stepX);
          const syp = cyP + (q & 2 ? stepY : -stepY);
          const sd = evalDist(sxp, syp, czP, false);
          if (sd < 0.0085) {
            quadMask |= 1 << (3 - q);
            quadHits++;
            if (!firstSubHit) {
              firstSubHit = true;
              hx = sxp;
              hy = syp;
              hz = czP;
              dHit = sd;
              hit = true;
            }
          }
        }
        if (!hit) continue;
      }

      let smokeFrontierGlow = 0;
      if (smokeMorph) {
        // Organic 3D radial smoke-bloom & ember-rimmed crystallization expanding directly out of the floating ember
        const ex = hx - smokeMorph.emberX;
        const ey = hy - smokeMorph.emberY;
        const ez = hz - smokeMorph.emberZ;
        const distEmber = Math.sqrt(ex * ex * 1.28 + ey * ey * 0.68 + ez * ez * 1.32);
        const st = smokeMorph.time;
        const curl =
          Math.sin(hx * 11.0 + hy * 5.2 - st * 2.5) * 0.090 +
          Math.cos(hy * 14.5 - hz * 11.5 + st * 1.8) * 0.062 +
          Math.sin((hx - hy) * 18.0 + st * 3.0) * 0.032;

        if (distEmber > smokeMorph.ghostRadius + curl) continue;

        const delta = distEmber - (smokeMorph.radius + curl);
        if (delta > -0.055) {
          // Fast 3-tap normal for 3D volumetric backlit smoke rim & condensation sheen
          const sgx = evalDist(hx + eps, hy, hz, false) - dHit;
          const sgy = evalDist(hx, hy + eps, hz, false) - dHit;
          const sgz = evalDist(hx, hy, hz + eps, false) - dHit;
          const sgLen = Math.sqrt(sgx * sgx + sgy * sgy + sgz * sgz) || 1;
          const sNdv = clamp((-rdx * sgx - rdy * sgy - rdz * sgz) / sgLen, 0, 1);
          const rim3d = Math.pow(1.0 - sNdv, 1.35);
          const billow =
            0.52 +
            0.28 * Math.sin(hy * 13.5 + st * 3.0 + Math.sin(hx * 9.5 - st * 1.7)) +
            0.20 * Math.cos(hx * 16.0 - hy * 8.0 + st * 2.1);

          if (delta > 0.075) {
            // Zone A: Billowing 3D ghostly smoke sculpture (expanding outward from the ember BEFORE solidifying!)
            const outerFade = smoothstep(smokeMorph.ghostRadius + curl, smokeMorph.ghostRadius + curl - 0.34, distEmber);
            const density = smokeMorph.ghostOpacity * outerFade * (0.28 + rim3d * 0.72) * billow;
            const n = hash2(col, row, Math.floor(st * 4) + 19);
            if (density < 0.14 || n > density * 1.15) continue;

            const warm = clamp(1.0 - distEmber * 1.55, 0, 1) * smokeMorph.emberGlow;
            const lum = clamp(density * 1.12, 0.15, 0.96) * shadowFade;
            const ch = density > 0.64 ? 126 : density > 0.46 ? 45 : density > 0.30 ? 58 : 46; // ~ - : .
            setCell(
              buf,
              col,
              row,
              ch,
              (156 + warm * 102) * lum,
              (172 + warm * 44) * lum,
              (202 - warm * 34) * lum
            );
            continue;
          }

          // Zone B: Incandescent ember-rimmed condensation frontier (-0.055 .. +0.075)
          const frontT = clamp((delta + 0.055) / 0.13, 0, 1); // 0 = solid side, 1 = smoke side
          const n = hash2(col, row, Math.floor(st * 4) + 31);
          if (frontT > 0.32 && n < frontT * 0.92) {
            // Glowing ember-kissed smoke band right on the phase boundary
            const band = Math.sin(frontT * Math.PI);
            const warm = clamp(0.32 + band * 0.68, 0, 1) * Math.max(0.35, smokeMorph.emberGlow);
            const lum = clamp((0.68 + rim3d * 0.32) * (1.0 - frontT * 0.25), 0.25, 1.0) * shadowFade;
            const ch = frontT < 0.56 ? 61 : frontT < 0.76 ? 126 : 45; // = ~ -
            setCell(
              buf,
              col,
              row,
              ch,
              Math.min(255, (172 + warm * 110) * lum),
              Math.min(255, (164 + warm * 36) * lum),
              Math.min(255, (192 - warm * 78) * lum)
            );
            continue;
          }
          // Subtle warm rim glint kissing the freshly solidified edge
          smokeFrontierGlow = (1.0 - frontT) * Math.max(0.25, smokeMorph.emberGlow) * 0.55;
        }
      }

      evalDist(hx, hy, hz, true);
      const mat = outMat;
      const lx = outLocalX;
      const ly = outLocalY;

      // Fast 3-tap forward finite-difference 3D normal (reuses dHit -> 25% fewer SDF evals per hit cell!)
      const gx = evalDist(hx + eps, hy, hz, false) - dHit;
      const gy = evalDist(hx, hy + eps, hz, false) - dHit;
      const gz = evalDist(hx, hy, hz + eps, false) - dHit;
      const gLen = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      const nx = gx / gLen;
      const ny = gy / gLen;
      const nz = gz / gLen;

      // Sculptural ambient occlusion + 1-step soft self-shadow (skip extra taps on 1-cell silhouette fringe pixels)
      const ndl1 = nx * l1x + ny * l1y + nz * l1z;
      let ao = 0.82;
      let shadow = 0.88;
      if (!didSuper) {
        const aoTap = evalDist(hx + nx * 0.030, hy + ny * 0.030, hz + nz * 0.030, false) / 0.030;
        ao = clamp(0.34 + 0.66 * clamp(aoTap, 0, 1), 0.32, 1.0);
        if (ndl1 > -0.15) {
          const sd = evalDist(hx + l1x * 0.048, hy + l1y * 0.048, hz + l1z * 0.048, false);
          shadow = sd < 0.002 ? 0.34 : clamp(5.5 * (sd / 0.048), 0.34, 1.0);
        } else {
          shadow = 1.0;
        }
      }
      // Keep bony facial ridges readable under the fedora brim while letting orbital & cheek hollows drop dark
      if (mat === MAT_SKIN || mat === MAT_LIP) {
        shadow = Math.max(shadow, 0.42);
      } else if (mat === MAT_EYE_WHITE || mat === MAT_IRIS) {
        shadow = Math.max(shadow, 0.30);
      }

      // View vector (-rd) for true perspective Fresnel & half-vector specular
      const vx = -rdx;
      const vy = -rdy;
      const vz = -rdz;
      const hvx = l1x + vx;
      const hvy = l1y + vy;
      const hvz = l1z + vz;
      const hvLen = Math.sqrt(hvx * hvx + hvy * hvy + hvz * hvz) || 1;
      const hnx = hvx / hvLen;
      const hny = hvy / hvLen;
      const hnz = hvz / hvLen;
      const ndv = clamp(nx * vx + ny * vy + nz * vz, 0, 1);

      let baseR = 192;
      let baseG = 228;
      let baseB = 250;
      let albedo = 0.94;
      let specAmt = waterGloss;
      let specPow = 24;
      let sss = 0.0;
      let velvetSheen = 0.0;
      let microTex = 0.0;

      if (mf > 0.01 && mat !== MAT_WATER) {
        let tr = 235;
        let tg = 200;
        let tb = 178;
        let ta = 0.94;
        let ts = 0.16;
        let tp = 12;
        let tsss = 0.0;

        switch (mat) {
          case MAT_SKIN: {
            // Stark pale bone-ivory noir complexion with deep ash-shadowed jaw hollows
            const isStubble = outStubble > 0;
            const stubGrain = isStubble ? Math.sin(lx * 420 + ly * 370) * 0.016 : 0;
            tr = isStubble ? 140 : 236;
            tg = isStubble ? 136 : 228;
            tb = isStubble ? 130 : 212;
            ta = (isStubble ? 0.54 : 0.92) + stubGrain;
            ts = 0.28; tp = 18; tsss = 0.05;
            break;
          }
          case MAT_LIP:
            tr = 118; tg = 112; tb = 108;
            ta = 0.46; ts = 0.14; tp = 14; tsss = 0.02;
            break;
          case MAT_EYE_WHITE:
            tr = 148; tg = 156; tb = 166;
            ta = 0.42; ts = 0.65; tp = 28;
            break;
          case MAT_IRIS:
            tr = 28; tg = 36; tb = 48;
            ta = 0.14; ts = 1.45; tp = 48;
            break;
          case MAT_HAIR:
            tr = 88; tg = 76; tb = 70;
            ta = 0.44; ts = 0.38; tp = 16;
            break;
          case MAT_JACKET:
            // Rich chestnut-espresso brown tailored wool longjacket (warm contrast against cool midnight rain)
            tr = 152; tg = 104; tb = 70;
            ta = 0.66; ts = 0.18; tp = 12;
            velvetSheen = 0.28;
            break;
          case MAT_LAPEL:
            // Lighter warm cognac-brown popped collar wings & open front lapels catching silver moonlight
            tr = 182; tg = 130; tb = 90;
            ta = 0.78; ts = 0.30; tp = 16;
            break;
          case MAT_SHIRT:
            // Crisp ivory-white dress shirt shining inside the open brown longjacket
            tr = 248; tg = 248; tb = 252;
            ta = 0.98; ts = 0.14; tp = 10;
            break;
          case MAT_TIE: {
            // Deep, unmistakable crimson-burgundy silk necktie (high luminance & chroma contrast against the crisp white shirt)
            const silkRib = Math.sin((lx + ly) * 190) * 0.025;
            tr = 212; tg = 24; tb = 38;
            ta = 0.44 + silkRib; ts = 0.08; tp = 34;
            break;
          }
          case MAT_PANTS:
            // Dark charcoal-slate tailored trousers contrasting cleanly inside the open brown coat
            tr = 86; tg = 88; tb = 102;
            ta = 0.52; ts = 0.16; tp = 12;
            velvetSheen = 0.20;
            break;
          case MAT_SHOES:
            // Mirror-shined dark espresso-black leather Oxford dress shoes
            tr = 96; tg = 88; tb = 86;
            ta = 0.54; ts = 0.96; tp = 30;
            break;
          case MAT_HAT:
            // Coordinated warm espresso-brown brushed felt Borsalino fedora
            tr = 134; tg = 94; tb = 68;
            ta = 0.64; ts = 0.22; tp = 14;
            velvetSheen = 0.40;
            break;
          case MAT_HAT_BAND:
            // Deep obsidian satin ribbon band cleanly separating crown from brim
            tr = 46; tg = 42; tb = 46;
            ta = 0.28; ts = 0.52; tp = 20;
            break;
          case MAT_CIG:
            // Crisp ivory rolling paper cylinder
            tr = 244; tg = 238; tb = 226;
            ta = 0.96; ts = 0.14; tp = 10;
            break;
          case MAT_EMBER:
            // Glowing cherry-orange burning cigarette tip
            tr = 255; tg = 96; tb = 32;
            ta = 1.0; ts = 0.40; tp = 14;
            break;
          case MAT_LIGHTER:
            // Gleaming brushed-brass Zippo lighter
            tr = 236; tg = 198; tb = 128;
            ta = 0.92; ts = 1.05; tp = 28;
            break;
        }

        baseR = lerp(192, tr, mf);
        baseG = lerp(228, tg, mf);
        baseB = lerp(250, tb, mf);
        albedo = clamp(lerp(0.94, ta + microTex, mf), 0.18, 1.0);
        specAmt = lerp(waterGloss, ts, mf);
        specPow = lerp(24, tp, mf);
        sss = tsss * mf;
      }

      const lampHush = lerp(0.72, 1.0, clamp(LAMP_DIM, 0, 1));
      const keyDiff = clamp((ndl1 + 0.18 + sss) / (1.18 + sss), 0, 1) * shadow * lerp(0.82, 1.0, clamp(LAMP_DIM, 0, 1));
      const fillDiff = clamp((nz * 0.56 - nx * 0.36 + 0.38) / 1.38, 0, 1) * 0.25 * lampHush;
      // Subtle cool upward bounce light from the rain-slicked wet boulevard
      const groundBounce = clamp((ny + 0.25) / 1.25, 0, 1) * 0.10 * mf;

      const f1 = clamp(1.0 - ndv, 0, 1);
      const fresnel = f1 * f1 * Math.sqrt(f1);
      const rimMask = clamp(nx * l2x + ny * l2y + nz * l2z + 0.36, 0, 1);
      const rim = fresnel * rimMask * (0.58 + (1 - manifest) * 0.34) + fresnel * velvetSheen * 0.28 * shadow;

      const ndh = nx * hnx + ny * hny + nz * hnz;
      const spec = ndh > 0.12 ? Math.pow(ndh, specPow) * specAmt * shadow : 0;

      // Dynamic warm amber point-light from the vintage boulevard streetlamp (dimmed during ember rebirth, blooming back as he solidifies)
      const lpx = LAMP_X - hx;
      const lpy = LAMP_Y - hy;
      const lpz = 0.24 - hz;
      const lpDistSq = lpx * lpx + lpy * lpy + lpz * lpz;
      const lpDist = Math.sqrt(lpDistSq) || 1;
      const lpNx = lpx / lpDist;
      const lpNy = lpy / lpDist;
      const lpNz = lpz / lpDist;
      const lpAtten = 1.0 / (1.55 + lpDistSq * 1.45);
      const lpNdl = nx * lpNx + ny * lpNy + nz * lpNz;
      const lpDiff = clamp((lpNdl + 0.14) / 1.14, 0, 1) * lpAtten;
      const lpRim = fresnel * clamp(lpNdl + 0.45, 0, 1) * lpAtten * 0.65;
      const lphx = lpNx + vx;
      const lphy = lpNy + vy;
      const lphz = lpNz + vz;
      const lphLen = Math.sqrt(lphx * lphx + lphy * lphy + lphz * lphz) || 1;
      const lpNdh = (nx * lphx + ny * lphy + nz * lphz) / lphLen;
      const lpSpec = lpNdh > 0.18 ? Math.pow(lpNdh, Math.max(8, specPow * 0.8)) * specAmt * lpAtten * 0.62 : 0;
      const lampTotal = Math.min(0.46, (lpDiff * albedo * 0.52 + lpRim * 0.45 + lpSpec * 0.50) * ao) * LAMP_DIM;

      // Dynamic warm firelight from his Zippo lighter illuminating his face, under-brim & cupped hands!
      let flameTotal = 0;
      if (flameLight && flameLight.intensity > 0.01) {
        const flx = flameLight.x - hx;
        const fly = flameLight.y - hy;
        const flz = flameLight.z - hz;
        const flDistSq = flx * flx + fly * fly + flz * flz;
        if (flDistSq < 0.72) {
          const flDist = Math.sqrt(flDistSq) || 1;
          const flNx = flx / flDist;
          const flNy = fly / flDist;
          const flNz = flz / flDist;
          const flAtten = flameLight.intensity / (1.0 + flDistSq * 13.5);
          const flDiff = clamp((nx * flNx + ny * flNy + nz * flNz + 0.24) / 1.24, 0, 1) * flAtten;
          const flNdh = (nx * (flNx + vx) + ny * (flNy + vy) + nz * (flNz + vz)) / 1.8;
          const flSpec = flNdh > 0.15 ? Math.pow(flNdh, 10) * (specAmt + 0.25) * flAtten * 0.6 : 0;
          flameTotal = (flDiff * (albedo + 0.25) * 0.92 + flSpec) * clamp(ao + 0.2, 0.3, 1.0);
        }
      }

      // Rain-dampened top-facing sheen on fedora crown, shoulders & leather shoes
      const wetTop = clamp((-ny - 0.25) / 0.75, 0, 1) * fresnel * (mat === MAT_HAT || mat === MAT_JACKET || mat === MAT_SHOES ? 0.34 : 0.12) * mf;

      const sssGlow = sss > 0 ? sss * Math.exp(-Math.pow(ndl1 * 2.5, 2)) * 0.34 : 0;
      const emberBoost = mat === MAT_EMBER ? 0.55 + emberIntensity * 0.65 : 0;

      const shade = clamp((0.12 + (keyDiff * 0.86 + fillDiff * 1.12 + groundBounce) * albedo) * ao, 0.08, 1.05);
      const rawLum = clamp(shade + rim * 0.92 + spec * 0.94 + wetTop + lampTotal * 0.72 + flameTotal * 1.15 + emberBoost + smokeFrontierGlow * 0.65, 0.06, 1.0);
      // Crisp high-definition cinema S-curve contrast, smoothly fading into dark midnight alley shadow as he walks off right
      const totalLum = clamp((rawLum * rawLum * (3.0 - 2.0 * rawLum) * 0.36 + rawLum * 0.64) * shadowFade, 0.04, 1.0);

      // Crisp neo-noir split-tone grading (razor silhouette silver rim + high-contrast sculptural subject)
      const shadowCool = clamp(1.0 - shade * 1.85, 0, 1);
      let litR = (baseR * (0.34 + 0.76 * shade) + sssGlow * 145 + rim * 168 + spec * 250 + wetTop * 190 + lampTotal * 220 + flameTotal * 265 + smokeFrontierGlow * 210) * shadowFade;
      let litG = (baseG * (0.35 + 0.75 * shade) + sssGlow * 58 + rim * 204 + spec * 250 + wetTop * 215 + lampTotal * 165 + flameTotal * 152 + smokeFrontierGlow * 102 + shadowCool * 5) * shadowFade;
      let litB = (baseB * (0.39 + 0.71 * shade) + groundBounce * 62 + rim * 252 + spec * 255 + wetTop * 240 + lampTotal * 88 + flameTotal * 44 + smokeFrontierGlow * 28 + shadowCool * 14) * shadowFade;
      if (mat === MAT_EMBER) {
        const ePulse = (0.65 + emberIntensity * 0.55) * shadowFade;
        litR = 255 * ePulse;
        litG = (95 + emberIntensity * 85) * ePulse;
        litB = (26 + emberIntensity * 30) * ePulse;
      }
      if (shadowFade < 0.99 && litR + litG + litB < 44) continue;

      // Ultra-fast linear single-tap 2x2 sub-cell edge probe on grazing silhouette contours only
      if (!didSuper && ndv < 0.26) {
        quadMask = 0;
        quadHits = 0;
        const stepX = (0.25 * t) / FOCAL_X;
        const stepY = (0.25 * t) / FOCAL_Y;
        for (let q = 0; q < 4; q++) {
          const sd = evalDist(hx + (q & 1 ? stepX : -stepX), hy + (q & 2 ? stepY : -stepY), hz, false);
          if (sd < 0.009) {
            quadMask |= 1 << (3 - q);
            quadHits++;
          }
        }
        if (quadHits === 0) {
          quadMask = 15;
          quadHits = 4;
        }
      }

      // 2x2 sub-cell coverage-aware & edge-matched pure 7-bit ASCII glyph selection
      let chCode: number;
      if (mat === MAT_EMBER) {
        chCode = emberIntensity > 0.72 ? 64 : 42; // @ or * glowing cherry coal
      } else if (quadHits > 0 && quadHits < 4 && mat !== MAT_IRIS) {
        // True sub-cell quadrant-matched edge glyph + crisp coverage contrast
        const covScale = 0.58 + 0.42 * (quadHits * 0.25);
        litR *= covScale;
        litG *= covScale;
        litB *= covScale;
        chCode = totalLum > 0.50 ? QUAD_GLYPH_BOLD[quadMask] : QUAD_GLYPH_LIGHT[quadMask];
      } else if (ndv < 0.25 && totalLum < 0.52 && mat !== MAT_IRIS) {
        chCode = pickEdgeGlyph(nx, ny);
      } else if (Math.abs(ny) > 0.86 && ndv < 0.36 && mat !== MAT_IRIS) {
        const idx = clamp(Math.floor(totalLum * 8.5), 1, 8);
        chCode = (ny < 0 ? TOP_EDGE_GLYPHS : BOT_EDGE_GLYPHS).charCodeAt(idx);
      } else {
        const dither = BAYER4[bayerRow + (col & 3)] * 0.006;
        const rampIdx = clamp(Math.floor((totalLum + dither) * rampMax + 0.5), 1, rampMax);
        chCode = SHADE_RAMP.charCodeAt(rampIdx);
      }

      setCell(buf, col, row, chCode, litR, litG, litB);

      // Record material & luminance for clean material-seam contrast boost (lapels, tie, collar, hatband)
      const bi = boxRowOff + (col - minCol);
      sdfMatBuf[bi] = mat;
      sdfLumBuf[bi] = totalLum;
    }
  }

  // Clean material-seam local contrast boost (sharpens lapels vs shirt, tie vs shirt, hatband vs felt without distorting glyphs)
  if (mf > 0.35 && shadowFade > 0.15) {
    const edgeStrength = mf * shadowFade;
    for (let r = 1; r < boxH - 1; r++) {
      const rowOff = r * boxW;
      const screenRow = minRow + r;
      for (let c = 1; c < boxW - 1; c++) {
        const bi = rowOff + c;
        const mat = sdfMatBuf[bi];
        if (mat < 0 || mat === MAT_EMBER || mat === MAT_IRIS || mat === MAT_EYE_WHITE) continue;

        const mL = sdfMatBuf[bi - 1];
        const mR = sdfMatBuf[bi + 1];
        const mU = sdfMatBuf[bi - boxW];
        const mD = sdfMatBuf[bi + boxW];
        let neighborLum = -1;
        if (mL >= 0 && mL !== mat) neighborLum = sdfLumBuf[bi - 1];
        else if (mR >= 0 && mR !== mat) neighborLum = sdfLumBuf[bi + 1];
        else if (mU >= 0 && mU !== mat) neighborLum = sdfLumBuf[bi - boxW];
        else if (mD >= 0 && mD !== mat) neighborLum = sdfLumBuf[bi + boxW];

        if (neighborLum >= 0) {
          const lumDiff = sdfLumBuf[bi] - neighborLum;
          if (Math.abs(lumDiff) > 0.10) {
            const screenCol = minCol + c;
            const p = (screenRow * GRID_COLS + screenCol) * 3;
            const seamScale = lumDiff > 0 ? 1.0 + 0.14 * edgeStrength : 1.0 - 0.14 * edgeStrength;
            buf.rgb[p] = clamp(Math.round(buf.rgb[p] * seamScale), 0, 255);
            buf.rgb[p + 1] = clamp(Math.round(buf.rgb[p + 1] * seamScale), 0, 255);
            buf.rgb[p + 2] = clamp(Math.round(buf.rgb[p + 2] * seamScale), 0, 255);
          }
        }
      }
    }
  }
}

interface WetFootprint {
  x: number;
  age: number; // 0 = fresh impact, fades out over ~16 frames
  side: number; // -1 left foot, +1 right foot
}

/**
 * Perspective rain-slicked midnight boulevard: warm gaslight streetlamp reflection shimmer,
 * flickering Zippo flame & glowing cigarette ember puddle reflections, passing-car headlight sheen,
 * dynamic shifting directional shadow, glistening wet Oxford footprints & wet mirror reflection.
 */
function drawWetBoulevard(
  buf: FrameBuffer,
  frameIndex: number,
  opts: {
    rippleRadius?: number;
    rippleStrength?: number;
    shadowWidth?: number;
    shadowCenterX?: number;
    reflectionStrength?: number;
    footprints?: WetFootprint[];
    flameReflect?: { x: number; intensity: number; emberOnly?: boolean };
    headlightU?: number;
  } = {}
) {
  const {
    rippleRadius = 0,
    rippleStrength = 0,
    shadowWidth = 0,
    shadowCenterX = 0,
    reflectionStrength = 0.60,
    footprints = [],
    flameReflect,
    headlightU = -1,
  } = opts;

  const tFrame = frameIndex * TIME_SCALE;
  const sx = SCALE_X;
  const sy = SCALE_Y;
  const gRow = Math.round(projectRow(GROUND_Y, 0));
  const horizonRow = Math.round(projectRow(GROUND_Y, -3.2));
  const moonCol = Math.round(GRID_COLS * 0.24);
  const farLampCol = Math.round(76 * sx - CAM_X * 22 * sx);
  const gasCol = Math.round(projectCol(LAMP_X, LAMP_Z));
  const cx = (GRID_COLS - 1) * 0.5;
  const shadowCx = projectCol(shadowCenterX, 0);
  const gasPoolScale = LAMP_DIM;
  const farPoolScale = lerp(0.64, 1.0, clamp(LAMP_DIM, 0, 1));

  const carSweepActive = headlightU > 0.0 && headlightU < 1.0;
  const carSweepEnv = carSweepActive ? Math.sin(headlightU * Math.PI) : 0;
  const carCol = lerp(-24 * sx, GRID_COLS + 28 * sx, headlightU);

  // 1. Wet asphalt sheen, distant streetlamp shimmer, passing-car headlight streak & warm amber streetlamp pool
  for (let r = horizonRow; r < GRID_ROWS; r++) {
    const tDepth = (r - horizonRow) / Math.max(1, GRID_ROWS - horizonRow);
    for (let c = 2; c < GRID_COLS - 2; c++) {
      const idx = r * GRID_COLS + c;
      if (buf.chars[idx] !== 32) continue;

      const shimmer = Math.sin((r / sy) * 1.4 - tFrame * 0.16 + (c / sx) * 0.15);
      const gasDist = Math.abs(c - gasCol) / ((12 + tDepth * 44) * sx);
      const farDist = Math.abs(c - farLampCol) / ((5 + tDepth * 16) * sx);
      const moonDist = Math.abs(c - moonCol) / ((10 + tDepth * 28) * sx);
      const carDist = carSweepActive ? Math.abs(c - (carCol + tDepth * 14 * sx)) / ((14 + tDepth * 34) * sx) : 99;

      if (carDist < 1.0 && tDepth < 0.78 && shimmer > -0.05) {
        const s = Math.pow(1.0 - carDist, 1.55) * (1 - tDepth * 0.75) * carSweepEnv;
        if (s > 0.12) {
          const code = s > 0.52 ? 61 : s > 0.28 ? 45 : 46;
          setCell(buf, c, r, code, 76 + s * 158, 70 + s * 142, 54 + s * 98);
          continue;
        }
      }

      if (gasDist < 1.0 && shimmer > -0.10) {
        const s = Math.pow(1.0 - gasDist, 1.45) * (0.45 + 0.55 * tDepth) * gasPoolScale;
        if (s > 0.08) {
          const code = s > 0.62 ? 61 : s > 0.34 ? 45 : 46;
          setCell(buf, c, r, code, 76 * gasPoolScale + s * 142, 60 * gasPoolScale + s * 102, 36 * gasPoolScale + s * 50);
        }
      } else if (farDist < 1.0 && shimmer > 0.05 && tDepth < 0.72) {
        const s = Math.pow(1.0 - farDist, 1.5) * (1 - tDepth * 0.65) * farPoolScale;
        const code = s > 0.45 ? 45 : 46;
        setCell(buf, c, r, code, 66 * farPoolScale + s * 98, 52 * farPoolScale + s * 72, 32 * farPoolScale + s * 36);
      } else if (moonDist < 1.0 && shimmer > 0.22) {
        const s = (1.0 - moonDist) * (0.35 + 0.55 * tDepth);
        const code = s > 0.58 ? 45 : 46;
        setCell(buf, c, r, code, 44 + s * 42, 52 + s * 50, 68 + s * 64);
      } else if (r === gRow) {
        const edgeFade = Math.abs(c - cx) / (GRID_COLS * 0.5);
        if (edgeFade < 0.90) {
          setCell(buf, c, r, 95, 58, 68, 82);
        } else if (c % 2 === 0) {
          setCell(buf, c, r, 46, 46, 54, 66);
        }
      } else if (r > gRow && ((r + c * 3) % 19 === 0) && shimmer > 0.65) {
        setCell(buf, c, r, 46, 38, 46, 58);
      }
    }
  }

  // 1b. Subtle drifting midnight boulevard ground mist hugging the distant wet horizon
  const mistDrift = tFrame * 0.65;
  const mistBand = Math.max(2, Math.round(3 * sy));
  for (let mRow = horizonRow - Math.round(2 * sy); mRow <= horizonRow + mistBand; mRow++) {
    if (mRow < 0 || mRow >= GRID_ROWS) continue;
    const vFade = 1.0 - Math.abs(mRow - horizonRow) / (4.2 * sy);
    for (let c = Math.round(6 * sx); c < GRID_COLS - Math.round(6 * sx); c += 2) {
      const idx = mRow * GRID_COLS + c;
      if (buf.chars[idx] !== 32) continue;
      const wave = Math.sin(((c / sx) + mistDrift) * 0.065 + (mRow / sy) * 0.9) * Math.cos(((c / sx) - mistDrift * 0.5) * 0.032);
      if (wave > 0.46) {
        const warmM = clamp(1 - Math.abs(c - gasCol) / (56 * sx), 0, 1);
        const a = (wave - 0.46) * 1.85 * vFade;
        const lum = 34 + a * 58;
        setCell(
          buf,
          c,
          mRow,
          a > 0.45 ? 126 : 46,
          lerp(lum * 0.80, lum * 1.24, warmM),
          lerp(lum * 0.92, lum * 0.98, warmM),
          lerp(lum * 1.15, lum * 0.64, warmM)
        );
      }
    }
  }

  // 1c. Live ambient drizzle micro-rings pattering delicately across the wet asphalt puddles!
  const puddleDrops = 10;
  for (let d = 0; d < puddleDrops; d++) {
    const period = 10 + (d % 4) * 3;
    const cycle = (Math.floor(tFrame) + d * 7) % period;
    if (cycle > 4) continue;
    const bucket = Math.floor((Math.floor(tFrame) + d * 7) / period);
    const pCol = 14 * sx + hash2(d, bucket, 41) * (GRID_COLS - 28 * sx);
    const pRow = horizonRow + 2 * sy + hash2(d, bucket, 73) * Math.max(2, GRID_ROWS - horizonRow - 5 * sy);
    const ring = (1.2 + cycle * 1.4) * sx;
    const fade = 1 - cycle / 5;
    const warmP = clamp(1 - Math.abs(pCol - gasCol) / (52 * sx), 0, 1);
    const pr = lerp(112, 224, warmP) * fade;
    const pg = lerp(146, 180, warmP) * fade;
    const pb = lerp(188, 114, warmP) * fade;

    if (cycle === 0) {
      setCell(buf, pCol, pRow, 39, pr * 1.15, pg * 1.15, pb * 1.15);
    } else {
      const ch = cycle <= 2 ? 126 : 46;
      setCell(buf, pCol - ring, pRow, ch, pr, pg, pb);
      setCell(buf, pCol + ring, pRow, ch, pr, pg, pb);
    }
  }

  // 2. Ripple-distorted mirror reflection of the gentleman & raindrop on the wet boulevard
  if (reflectionStrength > 0.04) {
    for (let dr = 1; dr < GRID_ROWS - gRow; dr++) {
      const dstRow = gRow + dr;
      const srcRow = Math.round(gRow - dr * 1.62);
      if (srcRow < Math.round(12 * sy)) continue;
      const fade = Math.pow(1 - dr / (GRID_ROWS - gRow), 1.30) * reflectionStrength;

      for (let col = Math.round(4 * sx); col < GRID_COLS - Math.round(4 * sx); col++) {
        const rippleShift = Math.round(
          Math.sin((dr / sy) * 1.08 + tFrame * 0.22 + (col / sx) * 0.07) * (0.8 + rippleStrength * 1.8) * sx
        );
        const srcCol = clamp(col + rippleShift, 0, GRID_COLS - 1);
        const srcIdx = srcRow * GRID_COLS + srcCol;
        const srcCode = buf.chars[srcIdx];
        if (srcCode === 32) continue;

        const p = srcIdx * 3;
        const rr = buf.rgb[p] * fade * 0.62;
        const rg = buf.rgb[p + 1] * fade * 0.66;
        const rb = buf.rgb[p + 2] * fade * 0.80;
        if (rr + rg + rb < 38) continue;
        const reflCode = fade > 0.44 ? (dr % 2 === 0 ? 58 : 45) : 46;
        setCell(buf, col, dstRow, reflCode, rr, rg, rb);
      }
    }
  }

  // 2b. Real flickering wet-puddle reflection of the Zippo flame & glowing cigarette cherry ember!
  if (flameReflect && flameReflect.intensity > 0.05) {
    const fCol = projectCol(flameReflect.x, 0.14);
    const inten = clamp(flameReflect.intensity, 0, 1);
    const isEmber = Boolean(flameReflect.emberOnly);
    const maxDr = Math.min(GRID_ROWS - gRow - 1, Math.round((isEmber ? 7 : 14) * sy));
    const baseHalfW = (isEmber ? 3.2 : 8.5) * sx;

    for (let dr = 1; dr <= maxDr; dr++) {
      const u = dr / Math.max(1, maxDr);
      const row = gRow + dr;
      const waveX = Math.sin(dr * 1.35 + tFrame * 0.85) * (isEmber ? 1.0 : 2.1) * sx;
      const halfW = baseHalfW * (0.55 + 0.75 * u);
      const vFade = Math.pow(1 - u, isEmber ? 1.35 : 1.15) * inten;
      for (let dc = -Math.ceil(halfW); dc <= Math.ceil(halfW); dc++) {
        const col = Math.round(fCol + waveX + dc);
        if (col < 2 || col >= GRID_COLS - 2) continue;
        const radial = Math.abs(dc) / Math.max(1, halfW);
        const shim = 0.65 + 0.35 * Math.sin(tFrame * 1.4 + dr * 1.9 + dc * 0.55);
        const s = (1 - radial * radial) * vFade * shim;
        if (s < 0.16) continue;
        const code = s > 0.58 ? 126 : s > 0.34 ? 45 : 46;
        if (isEmber) {
          setCell(buf, col, row, code, 185 * s + 55, 62 * s + 18, 22 * s + 8);
        } else {
          setCell(buf, col, row, code, 252 * s + 30, 152 * s + 18, 48 * s + 8);
        }
      }
    }
  }

  // 3. Dynamic shifting ground shadow: swings smoothly as the gentleman walks beneath & past the streetlamp!
  if (shadowWidth > 0) {
    const sw = shadowWidth * sx;
    const relLamp = shadowCenterX - LAMP_X;
    const lampPush = clamp(relLamp * 0.58, -0.45, 0.72);
    const castCenter = shadowCx + sw * (0.14 + lampPush);
    const stretchW = sw * (1.0 + Math.abs(lampPush) * 0.35);

    for (let dr = 0; dr <= 2; dr++) {
      const w = stretchW * (1.0 - dr * 0.22);
      for (let col = Math.floor(castCenter - w); col <= Math.ceil(castCenter + w); col++) {
        if (col < 0 || col >= GRID_COLS) continue;
        const d = Math.abs(col - castCenter) / Math.max(1, w);
        const rRow = gRow + 1 + dr;
        if (dr === 0 && d < 0.55) setCell(buf, col, rRow, 61, 34, 38, 48);
        else if (d < 0.82) setCell(buf, col, rRow, 45, 38, 42, 52);
        else setCell(buf, col, rRow, 46, 36, 40, 50);
      }
    }
  }

  // 4. Glistening wet Oxford footprints & micro-splash rings trailing behind his saunter
  for (let i = 0; i < footprints.length; i++) {
    const fp = footprints[i];
    const ageNorm = fp.age * TIME_SCALE;
    const fade = clamp(1 - ageNorm / 22, 0, 1);
    if (fade <= 0.05) continue;
    const fCol = Math.round(projectCol(fp.x, 0));
    const fRow = gRow + (fp.side > 0 ? 2 : 1);
    const warmBoost = clamp(1 - Math.abs(fp.x - LAMP_X) / 0.85, 0, 1);
    const rCol = lerp(128, 224, warmBoost) * fade;
    const gCol = lerp(164, 186, warmBoost) * fade;
    const bCol = lerp(206, 128, warmBoost) * fade;

    setCell(buf, fCol - 2, fRow, 95, rCol * 0.85, gCol * 0.85, bCol * 0.88);
    setCell(buf, fCol - 1, fRow, 45, rCol, gCol, bCol);
    setCell(buf, fCol, fRow, 45, rCol, gCol, bCol);
    setCell(buf, fCol + 1, fRow, 95, rCol * 0.82, gCol * 0.82, bCol * 0.86);

    if (ageNorm < 7) {
      const ringR = (3 + ageNorm * 1.9) * sx;
      const rFade = (1 - ageNorm / 7) * 0.95;
      const rr = lerp(155, 245, warmBoost) * rFade;
      const rg = lerp(202, 206, warmBoost) * rFade;
      const rb = lerp(238, 140, warmBoost) * rFade;
      setCell(buf, fCol - ringR, fRow, ageNorm < 3 ? 126 : 46, rr, rg, rb);
      setCell(buf, fCol + ringR, fRow, ageNorm < 3 ? 126 : 46, rr, rg, rb);
      if (ageNorm < 3) {
        setCell(buf, fCol - (3 + ageNorm) * sx, gRow - 1 - (ageNorm >= 0.8 && ageNorm < 1.8 ? 1 : 0), 39, rr, rg, rb);
        setCell(buf, fCol + (3 + ageNorm) * sx, gRow - 1, 46, rr * 0.9, rg * 0.9, rb * 0.9);
      }
    }
  }

  // 5. Expanding perspective concentric water ripples on impact
  if (rippleRadius > 0.02 && rippleStrength > 0.04) {
    const rx = rippleRadius * 114 * sx;
    const ry = rippleRadius * 13.5 * sy;

    for (let r = Math.max(gRow - Math.round(5 * sy), 0); r < GRID_ROWS; r++) {
      for (let c = Math.round(4 * sx); c < GRID_COLS - Math.round(4 * sx); c++) {
        const nx = (c - cx) / Math.max(rx, 1);
        const ny = (r - (gRow + 1.8 * sy)) / Math.max(ry, 1.0);
        const ell = Math.sqrt(nx * nx + ny * ny);

        const ring1 = Math.abs(ell - 1.0);
        const ring2 = Math.abs(ell - 0.66);
        const ring3 = Math.abs(ell - 0.36);

        if (ring1 < 0.068) {
          const code = rippleStrength > 0.62 ? 126 : rippleStrength > 0.34 ? 45 : 46;
          const b = 144 + rippleStrength * 108;
          setCell(buf, c, r, code, b * 0.72, b * 0.90, b);
        } else if (ring2 < 0.074 && rippleRadius > 0.18) {
          const code = rippleStrength > 0.52 ? 61 : rippleStrength > 0.28 ? 45 : 46;
          const b = 124 + rippleStrength * 100;
          setCell(buf, c, r, code, b * 0.68, b * 0.88, b);
        } else if (ring3 < 0.088 && rippleRadius > 0.35) {
          const code = rippleStrength > 0.55 ? 45 : 46;
          const b = 108 + rippleStrength * 85;
          setCell(buf, c, r, code, b * 0.65, b * 0.84, b);
        }
      }
    }
  }
}

/** Transform a local body-space point to world coordinates */
function localToWorld(rig: HumanRig, lx: number, ly: number, lz: number): Vec3 {
  return {
    x: rig.walkX + lx * rig.cosYaw + lz * rig.sinYaw,
    y: ly,
    z: -lx * rig.sinYaw + lz * rig.cosYaw,
  };
}

/**
 * Living atmospheric micro-physics & foreground depth-of-field parallax:
 * 1. Rising silver water-vapor shimmer as the gentleman manifests from liquid.
 * 2. Falling drizzle droplets physically splashing/beading off his fedora crown, brim & Savile Row shoulders.
 * 3. A single glistening raindrop rolling off the dipped front tip of his fedora brim during the hat tip.
 * 4. Zippo flint sparks, golden teardrop flame & breeze-drifting curling cigarette smoke.
 * 5. Foreground parallax drizzle streaks catching gold inside the diagonal streetlamp beam.
 */
function drawMicroPhysics(
  buf: FrameBuffer,
  frameIndex: number,
  rig: HumanRig | null,
  breathAmount = 0,
  brimDripProgress = -1,
  lighterFx?: { spark: number; flame: number; smokeExhale: number }
) {
  const tFrame = frameIndex * TIME_SCALE;
  const sx = SCALE_X;
  const sy = SCALE_Y;
  const gasCol = projectCol(LAMP_X, LAMP_Z);
  const gasRow = projectRow(LAMP_Y, LAMP_Z);

  if (rig) {
    const offscreenFade = clamp(1 - smoothstep(1.06, 1.56, rig.walkX), 0, 1);
    const warmGlow = clamp(1 - Math.abs(rig.walkX - LAMP_X) / 0.95, 0, 1);

    // 1. Ethereal rising silver water-vapor beads during manifestation
    if (rig.manifest > 0.12 && rig.manifest < 0.97) {
      const vaporFade = Math.sin(clamp((rig.manifest - 0.12) / 0.85, 0, 1) * Math.PI);
      for (let v = 0; v < 14; v++) {
        const ang = v * 2.3999 + tFrame * 0.16;
        const rad = 0.18 + (v % 4) * 0.075;
        const vy = 1.72 - ((v * 0.13 + rig.manifest * 1.15) % 1.38);
        const vx = Math.cos(ang) * rad;
        const vz = Math.sin(ang) * rad * 0.5;
        const sc = projectCol(vx, vz);
        const sr = projectRow(vy, vz);
        const idx = Math.round(sr) * GRID_COLS + Math.round(sc);
        if (idx >= 0 && idx < buf.chars.length && buf.chars[idx] === 32) {
          const lum = (110 + (v % 3) * 35) * vaporFade;
          setCell(buf, sc, sr, v % 3 === 0 ? 58 : 46, lum * 0.82, lum * 0.96, lum * 1.15);
        }
      }
    }

    if (rig.manifest >= 0.78 && offscreenFade > 0.05) {
      // 2. Drizzle micro-splashes bouncing off fedora crown, brim flanks & broad shoulders
      const anchors: Array<{ lx: number; ly: number; lz: number; period: number; phase: number }> = [
        { lx: rig.hatBaseC.x - 0.09, ly: rig.hatBaseC.y - 0.04, lz: rig.hatBaseC.z + 0.04, period: 12, phase: 2 },
        { lx: rig.hatBaseC.x + 0.06, ly: rig.hatBaseC.y - 0.09, lz: rig.hatBaseC.z + 0.02, period: 14, phase: 7 },
        { lx: rig.lShoulder.x - 0.02, ly: rig.lShoulder.y - 0.05, lz: rig.lShoulder.z + 0.02, period: 10, phase: 4 },
        { lx: rig.rShoulder.x + 0.02, ly: rig.rShoulder.y - 0.05, lz: rig.rShoulder.z + 0.02, period: 13, phase: 9 },
      ];

      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i];
        const cycle = (Math.floor(tFrame) + a.phase) % a.period;
        if (cycle > 3) continue;

        const wp = localToWorld(rig, a.lx, a.ly, a.lz);
        const sc = projectCol(wp.x, wp.z);
        const sr = projectRow(wp.y, wp.z);
        if (sc < 2 || sc >= GRID_COLS - 2) continue;

        const fade = (1 - cycle / 4) * offscreenFade;
        const rr = lerp(175, 250, warmGlow) * fade;
        const rg = lerp(218, 212, warmGlow) * fade;
        const rb = lerp(248, 150, warmGlow) * fade;

        if (cycle === 0) {
          setCell(buf, sc, sr, 42, rr, rg, rb);
        } else {
          const arcUp = (cycle === 1 ? -1.4 : cycle === 2 ? -1.8 : -0.8) * sy;
          const spreadX = cycle * 1.3 * sx;
          setCell(buf, sc - spreadX, sr + arcUp, cycle === 1 ? 39 : 46, rr, rg, rb);
          setCell(buf, sc + spreadX, sr + arcUp * 0.85, cycle === 1 ? 96 : 46, rr * 0.92, rg * 0.92, rb * 0.94);
        }
      }

      // 2b. Glistening rainwater beads rolling off his sloped trench coat shoulders & fedora brim edge!
      const beadSpecs = [
        { side: -1, period: 28, phase: 4, startX: rig.lShoulder.x + 0.03, startY: rig.lShoulder.y - 0.045, startZ: rig.lShoulder.z + 0.03 },
        { side: 1, period: 32, phase: 17, startX: rig.rShoulder.x - 0.03, startY: rig.rShoulder.y - 0.045, startZ: rig.rShoulder.z + 0.03 },
        { side: -1, period: 25, phase: 12, startX: rig.hatBaseC.x - 0.135, startY: rig.hatBaseC.y + 0.025, startZ: rig.hatBaseC.z + 0.055 },
      ];
      for (let b = 0; b < beadSpecs.length; b++) {
        const bs = beadSpecs[b];
        const u = ((tFrame * 0.85 + bs.phase) % bs.period) / bs.period;
        if (u > 0.58) continue;
        const tBead = u / 0.58;
        let bx = bs.startX;
        let by = bs.startY;
        let bz = bs.startZ;
        if (tBead < 0.42) {
          // Bead rolls smoothly outward along the wet trench shoulder / brim slope
          const rollT = tBead / 0.42;
          bx += bs.side * rollT * 0.042;
          by += rollT * rollT * 0.026;
        } else {
          // Bead detaches and falls gracefully alongside his trench coat
          const fallT = (tBead - 0.42) / 0.58;
          bx += bs.side * (0.042 + fallT * 0.014);
          by += 0.026 + fallT * fallT * 0.52;
        }
        const wp = localToWorld(rig, bx, by, bz);
        const bc = projectCol(wp.x, wp.z);
        const br = projectRow(wp.y, wp.z);
        if (bc < 2 || bc >= GRID_COLS - 2 || br < 2 || br >= GRID_ROWS - 2) continue;
        const fade = Math.sin(tBead * Math.PI) * offscreenFade;
        if (fade < 0.16) continue;
        const rr = lerp(185, 255, warmGlow) * fade;
        const rg = lerp(224, 218, warmGlow) * fade;
        const rb = lerp(252, 160, warmGlow) * fade;
        const glyph = tBead < 0.35 ? 46 : tBead < 0.72 ? 58 : 39;
        setCell(buf, bc, br, glyph, rr, rg, rb);
      }

      // 3. Hero cinema detail: a glistening raindrop rolls off the dipped fedora brim during the hat tip!
      if (brimDripProgress >= 0 && brimDripProgress <= 1.0) {
        const brimTipW = localToWorld(rig, rig.hatBaseC.x + 0.02, rig.hatBaseC.y + 0.04, rig.hatBaseC.z + 0.19);
        const dropFallY = lerp(brimTipW.y, GROUND_Y - 0.03, brimDripProgress * brimDripProgress);
        const dropX = brimTipW.x + brimDripProgress * 0.03;
        const dc = projectCol(dropX, brimTipW.z + 0.04);
        const dr = projectRow(dropFallY, brimTipW.z + 0.04);
        setCell(buf, dc, dr, brimDripProgress < 0.15 ? 42 : 58, 215, 238, 255);
        if (brimDripProgress > 0.12) {
          setCell(buf, dc, dr - 1, 39, 152, 198, 232);
        }
      }

      // 3b. Zippo flint spark burst & flickering golden teardrop flame dancing right at his cigarette tip!
      const sparkAmt = lighterFx?.spark ?? 0;
      const flameAmt = lighterFx?.flame ?? 0;
      if (sparkAmt > 0.02 || flameAmt > 0.02) {
        const fw = localToWorld(rig, rig.flamePos.x, rig.flamePos.y, rig.flamePos.z + 0.01);
        const fc = projectCol(fw.x, fw.z);
        const fr = projectRow(fw.y, fw.z);

        if (sparkAmt > 0.02) {
          setCell(buf, fc, fr, 42, 255, 246, 200);
          setCell(buf, fc - 2.2 * sx, fr - 1.1 * sy, 39, 255, 214, 128);
          setCell(buf, fc + 2.4 * sx, fr - 0.8 * sy, 96, 255, 204, 118);
          setCell(buf, fc - 1.4 * sx, fr - 2.1 * sy, 46, 255, 196, 108);
          setCell(buf, fc + 1.8 * sx, fr + 0.9 * sy, 46, 255, 182, 92);
        }

        if (flameAmt > 0.02) {
          const flick = Math.sin(tFrame * 1.9) * 0.65;
          const swayX = Math.cos(tFrame * 1.4) * 0.55 + rig.breeze * 0.45;
          const hR = Math.round(4 * sy);
          const hC = Math.round(5 * sx);
          for (let dr = -hR; dr <= Math.round(2 * sy); dr++) {
            for (let dc = -hC; dc <= hC; dc++) {
              const dist = Math.hypot(dc / (4.8 * sx), (dr + sy) / (3.4 * sy));
              if (dist < 1.0 && dist > 0.34) {
                const idx = Math.round(fr + dr) * GRID_COLS + Math.round(fc + dc);
                if (idx >= 0 && idx < buf.chars.length && buf.chars[idx] === 32) {
                  const g = (1 - dist) * flameAmt;
                  if (g > 0.22) {
                    setCell(buf, fc + dc, fr + dr, g > 0.50 ? 58 : 46, 240 * g, 152 * g, 58 * g);
                  }
                }
              }
            }
          }
          setCell(buf, fc, fr, 64, 255 * flameAmt, 242 * flameAmt, 192 * flameAmt);
          setCell(buf, fc - 1, fr, 42, 255 * flameAmt, 198 * flameAmt, 96 * flameAmt);
          setCell(buf, fc + 1, fr, 42, 255 * flameAmt, 198 * flameAmt, 96 * flameAmt);
          setCell(buf, fc + swayX * 0.4, fr - 1, 35, 255 * flameAmt, 214 * flameAmt, 118 * flameAmt);
          setCell(buf, fc - 1 + swayX * 0.3, fr - 1, 40, 245 * flameAmt, 156 * flameAmt, 58 * flameAmt);
          setCell(buf, fc + 1 + swayX * 0.3, fr - 1, 41, 245 * flameAmt, 156 * flameAmt, 58 * flameAmt);
          setCell(buf, fc + swayX * 0.8, fr - 2 - (flick > 0.2 ? 0.5 : 0), 94, 255 * flameAmt, 142 * flameAmt, 44 * flameAmt);
          if (flameAmt > 0.65) {
            setCell(buf, fc + swayX, fr - 3, 39, 235 * flameAmt, 112 * flameAmt, 38 * flameAmt);
          }
        }
      }

      // 3c. Continuous twin-ribbon film-noir cigarette smoke trail & rich curling exhale plume!
      const smokeExhale = lighterFx?.smokeExhale ?? 0;
      if (rig.emberGlow > 0.10 || smokeExhale > 0.02) {
        const tipW = localToWorld(rig, rig.cigTip.x, rig.cigTip.y, rig.cigTip.z + 0.01);
        const tc = projectCol(tipW.x, tipW.z);
        const tr = projectRow(tipW.y, tipW.z);

        if (rig.emberGlow > 0.15) {
          const ep = clamp(rig.emberGlow, 0.35, 1.0) * offscreenFade;
          setCell(buf, tc, tr, rig.emberGlow > 0.72 ? 64 : 42, 255 * ep, (108 + ep * 75) * ep, 34 * ep);
        }

        if (rig.emberGlow > 0.22) {
          const isWalking = rig.walkX > 0.02;
          const walkTrail = (isWalking ? -19.0 : 2.2) + rig.breeze * 6.2;
          // Primary continuous laminar-to-curling smoke ribbon streaming cleanly from the lit ember
          for (let s = 0; s < 24; s++) {
            const u = ((tFrame * 0.068 + s / 24) % 1.0);
            const curlAmp = 0.7 + u * u * (isWalking ? 4.6 : 3.2);
            const curl = Math.sin(u * 9.6 - tFrame * 0.22 + s * 0.18) * curlAmp;
            const driftX = walkTrail * Math.pow(u, 1.15) + curl;
            const riseY = 0.8 + u * (isWalking ? 13.5 : 14.5) + Math.cos(u * 6.5 - tFrame * 0.16) * u * 1.1;
            const smokeX: number = tc + driftX * sx;
            const smokeY: number = tr - riseY * sy;
            const alpha = Math.pow(Math.sin(u * Math.PI), 0.75) * 0.82 * offscreenFade;
            if (alpha < 0.13) continue;
            const idx = Math.round(smokeY) * GRID_COLS + Math.round(smokeX);
            if (idx >= 0 && idx < buf.chars.length && buf.chars[idx] === 32) {
              const code =
                u < 0.22 ? (curl > 0 ? 40 : 41) :
                alpha > 0.56 ? 126 :
                alpha > 0.36 ? (s % 2 === 0 ? 115 : 58) :
                alpha > 0.22 ? 58 : 46;
              const lum = 92 + alpha * 124;
              const warmSmoke = clamp(warmGlow * 0.65 + u * 0.22, 0, 1);
              setCell(
                buf,
                smokeX,
                smokeY,
                code,
                lerp(lum * 0.88, lum * 1.14, warmSmoke),
                lerp(lum * 0.94, lum * 0.98, warmSmoke),
                lerp(lum * 1.10, lum * 0.80, warmSmoke)
              );
            }
          }

          // Secondary delicate wispy eddy ribbon branching softly off the main trail
          for (let s = 0; s < 12; s++) {
            const u = ((tFrame * 0.056 + s / 12 + 0.37) % 1.0);
            if (u < 0.22) continue;
            const spread = (u - 0.22) * 5.2;
            const eddyX: number = tc + (walkTrail * Math.pow(u, 1.25) - spread + Math.cos(u * 10.5 - tFrame * 0.18 + s) * (1.2 + spread * 0.5)) * sx;
            const eddyY: number = tr - (1.4 + u * 15.8) * sy;
            const alpha = Math.sin(u * Math.PI) * 0.54 * offscreenFade;
            if (alpha < 0.14) continue;
            const idx = Math.round(eddyY) * GRID_COLS + Math.round(eddyX);
            if (idx >= 0 && idx < buf.chars.length && buf.chars[idx] === 32) {
              const code = alpha > 0.34 ? 58 : 46;
              const lum = 78 + alpha * 102;
              const warmSmoke = clamp(warmGlow * 0.55 + u * 0.25, 0, 1);
              setCell(
                buf,
                eddyX,
                eddyY,
                code,
                lerp(lum * 0.86, lum * 1.10, warmSmoke),
                lerp(lum * 0.94, lum * 0.98, warmSmoke),
                lerp(lum * 1.10, lum * 0.82, warmSmoke)
              );
            }
          }
        }

        if (smokeExhale > 0.02) {
          const mouthW = localToWorld(rig, rig.cigBase.x + 0.01, rig.cigBase.y, rig.cigBase.z + 0.03);
          const mc = projectCol(mouthW.x, mouthW.z);
          const mr = projectRow(mouthW.y, mouthW.z);
          for (let s = 0; s < 26; s++) {
            const u = clamp(smokeExhale * 1.18 - s * 0.030, 0, 1);
            if (u <= 0.03 || u >= 0.98) continue;
            const curl = Math.sin(u * 8.8 + s * 0.65) * (1.5 + u * 4.8);
            const exhaleX: number = mc + (u * (19.0 + rig.breeze * 5.2) + curl) * sx;
            const exhaleY: number = mr - (u * 15.5 - Math.cos(u * 6.2 + s) * 1.3) * sy;
            const puff = Math.sin(u * Math.PI) * smoothstep(0.0, 0.22, smokeExhale) * offscreenFade;
            if (puff < 0.13) continue;
            const idx = Math.round(exhaleY) * GRID_COLS + Math.round(exhaleX);
            if (idx >= 0 && idx < buf.chars.length && buf.chars[idx] === 32) {
              const code = puff > 0.64 ? 126 : puff > 0.44 ? (s % 2 === 0 ? 41 : 115) : puff > 0.26 ? 58 : 46;
              const lum = 96 + puff * 128;
              const warmSmoke = clamp(u * 0.45 + warmGlow * 0.55, 0, 1);
              setCell(
                buf,
                exhaleX,
                exhaleY,
                code,
                lerp(lum * 0.90, lum * 1.14, warmSmoke),
                lerp(lum * 0.96, lum * 1.00, warmSmoke),
                lerp(lum * 1.10, lum * 0.84, warmSmoke)
              );
            }
          }
        }
      }

      // 4. Subtle cool-night breath mist curling from his lips
      if (breathAmount > 0.02) {
        const mouthW = localToWorld(rig, rig.headC.x + 0.012, rig.headC.y + 0.062, rig.headC.z + 0.115);
        const mc = projectCol(mouthW.x, mouthW.z);
        const mr = projectRow(mouthW.y, mouthW.z);

        for (let p = 0; p < 8; p++) {
          const u = ((tFrame * 0.11 + p * 0.15) % 1.0);
          const driftX = (u * 12.5 + Math.sin(u * 5.2 + p) * 1.4) * sx;
          const driftY = (-u * 4.4 + Math.cos(u * 4.0 + p * 2) * 0.7) * sy;
          const puffAlpha = Math.sin(u * Math.PI) * breathAmount * offscreenFade;
          if (puffAlpha < 0.15) continue;

          const col = mc + driftX;
          const row = mr + driftY;
          const cIdx = Math.round(row) * GRID_COLS + Math.round(col);
          if (cIdx >= 0 && cIdx < buf.chars.length && buf.chars[cIdx] === 32) {
            const code = puffAlpha > 0.56 ? 58 : puffAlpha > 0.34 ? 126 : 46;
            const lum = 78 + puffAlpha * 118;
            const warmTint = clamp(u * 0.55 + warmGlow * 0.5, 0, 1);
            setCell(
              buf,
              col,
              row,
              code,
              lerp(lum * 0.88, lum * 1.12, warmTint),
              lerp(lum * 0.96, lum * 0.98, warmTint),
              lerp(lum * 1.12, lum * 0.82, warmTint)
            );
          }
        }
      }
    }
  }

  // 5. Foreground depth-of-field parallax drizzle streaks catching gold in the diagonal streetlamp cone
  const fgCount = Math.round(12 * Math.sqrt(sx));
  for (let i = 0; i < fgCount; i++) {
    const baseCol = hash2(i, 9, 97) * GRID_COLS;
    const baseRow = hash2(i, 4, 53) * GRID_ROWS;
    const speedY = (6.8 + (i % 3) * 1.5) * sy;
    const r = (baseRow + tFrame * speedY) % (GRID_ROWS - 4);
    const c = (baseCol - tFrame * speedY * 0.25 * (sx / sy) + GRID_COLS * 8) % GRID_COLS;
    if (tFrame < 30 && Math.abs(c - GRID_COLS * 0.5) < 32 * sx) continue;
    if (rig && Math.abs(c - projectCol(rig.headC.x + rig.walkX, rig.headC.z)) < 16 * sx && r > 18 * sy && r < 56 * sy) continue;

    const dyLamp = r - gasRow;
    const coneCenterC = gasCol - Math.max(0, dyLamp) * 0.16 * (sx / sy);
    const coneHalf = (10 * sx) + Math.max(0, dyLamp) * 0.52 * (sx / sy);
    const inCone = dyLamp > -4 * sy
      ? Math.pow(clamp(1 - Math.abs(c - coneCenterC) / coneHalf, 0, 1), 1.2) * clamp(1 - dyLamp / (112 * sy), 0.2, 1)
      : 0;
    const lum = 56 + inCone * 138;
    const rr = lerp(lum * 0.78, Math.min(255, lum * 1.26), inCone);
    const rg = lerp(lum * 0.92, Math.min(242, lum * 0.99), inCone);
    const rb = lerp(lum * 1.16, Math.min(182, lum * 0.58), inCone);
    setCell(buf, c, r, inCone > 0.35 ? 47 : 39, rr, rg, rb);
    if (r > 2 && inCone > 0.25) {
      setCell(buf, c + 0.45 * sx, r - 1, 39, rr * 0.70, rg * 0.68, rb * 0.68);
    }
  }
}

interface FrameRecipe {
  phase: AnimationPhase;
  weight: number;
  render: (frameIndex: number) => FrameBuffer;
}

function buildFrameRecipes(): {
  recipes: FrameRecipe[];
  strikeEvents: Array<{ frame: number; x: number; side: number }>;
  hatTipAccentFrame: number;
  brimDripFrame: number;
  lighterOpenFrame: number;
  lighterSparkFrame: number;
  cigInhaleFrame: number;
  lighterCloseFrame: number;
  walkStartFrame: number;
  headlightSweepFrame: number;
} {
  const recipes: FrameRecipe[] = [];

  // Smooth midnight breeze wave across the boulevard (gentle gust swells after he lights up & strolls)
  const sampleBreeze = (absFrame: number, gustBoost = 0) => {
    const t = absFrame * TIME_SCALE;
    return (Math.sin(t * 0.15) * 0.45 + Math.cos(t * 0.27 + 0.8) * 0.30) * (0.45 + gustBoost * 0.75) + gustBoost * 0.38;
  };

  // Distant passing-car headlight sweep progress (-1 when inactive, 0..1 when sweeping left->right)
  let headlightStart = 9999;
  const headlightDuration = 88;
  const getHeadlightU = (absFrame: number) => {
    if (absFrame < headlightStart || absFrame > headlightStart + headlightDuration) return -1;
    return smoothstep(0, 1, (absFrame - headlightStart) / headlightDuration);
  };

  // Cinematic camera pulse & dramatic streetlamp contrast synced to the recursive timeline (zero seam across loop)
  let totalTimelineFrames = 291;
  let cameraWalkStart = 209;
  let cameraLighterSpark = 158;

  const applyCinemaCameraAndLight = (frameIndex: number) => {
    const N = Math.max(1, totalTimelineFrames);
    const loopPhase = (frameIndex / N) * Math.PI * 2;

    // Slow hypnotic dolly push-in as smoke sculpts him; smooth pull-back as ember returns home
    const pushIn =
      smoothstep(14, 88, frameIndex) *
      (1.0 - smoothstep(cameraWalkStart + 24, N - 3, frameIndex));

    // Intimate close beat during Zippo flint spark & golden inhale
    const lighterU = clamp((frameIndex - (cameraLighterSpark - 6)) / 42, 0, 1);
    const lighterPush =
      frameIndex >= cameraLighterSpark - 6 && frameIndex <= cameraLighterSpark + 36
        ? Math.sin(lighterU * Math.PI)
        : 0;

    // Gentle right pan following him toward the streetlamp, then gliding smoothly back left with the detached ember
    const panRight =
      smoothstep(cameraWalkStart + 6, cameraWalkStart + 50, frameIndex) *
      (1.0 - smoothstep(cameraWalkStart + 50, N - 3, frameIndex));

    // Periodic cinema breathing (exact value & slope match at frame 0 and frame N)
    const breathX = Math.sin(loopPhase * 2) * 0.008;
    const breathY = Math.sin(loopPhase * 3) * 0.006;

    CAM_X = panRight * 0.15 + breathX;
    CAM_Y = BASE_CAM_Y - pushIn * 0.016 - lighterPush * 0.010 + breathY;
    CAM_Z = BASE_CAM_Z - pushIn * 0.27 - lighterPush * 0.07;

    // Streetlamp hushes into deep midnight darkness during the ember spiral so the ember owns the room,
    // then blooms warmly back as his face & red tie solidify, with a subtle intimate dip during the Zippo flame
    const hushDown = smoothstep(8, 24, frameIndex);
    const bloomBack = smoothstep(54, 92, frameIndex);
    const rebirthDim = lerp(1.0, 0.26, hushDown * (1.0 - bloomBack));
    const revealCrest =
      frameIndex >= 68 && frameIndex <= 100
        ? Math.sin(smoothstep(68, 100, frameIndex) * Math.PI) * 0.12
        : 0;
    LAMP_DIM = clamp(rebirthDim + revealCrest - lighterPush * 0.18, 0.22, 1.14);
  };

  const add = (
    phase: AnimationPhase,
    drawFn: (buf: FrameBuffer, frameIndex: number, headlightU: number) => void,
    weight = 1
  ) => {
    recipes.push({
      phase,
      weight,
      render: (frameIndex: number) => {
        applyCinemaCameraAndLight(frameIndex);
        const hlU = getHeadlightU(frameIndex);
        const buf = createBuffer();
        drawNoirBackdrop(buf, frameIndex, hlU);
        drawFn(buf, frameIndex, hlU);
        return buf;
      },
    });
  };

  // Helper: floating cigarette ember & 3D helical silver-smoke ribbons sculpting his silhouette out of thin air
  const EMBER_X = 0.036;
  const EMBER_Y = 0.562;
  const EMBER_Z = 0.148;

  // Shared Walking Off kinematics + recursive ember detachment point (so the ember peels off his exact cigarette tip!)
  const WALK_FRAMES = 82;
  const EMBER_DETACH_WALK_I = 50; // right before he melts into the dark right-hand shadows
  const EMBER_GLIDE_IN_FRAMES = 10; // frames 0..10 of Act 1 finish the glide into center-frame
  const EMBER_GLIDE_TOTAL_STEPS = (WALK_FRAMES - EMBER_DETACH_WALK_I) + 1 + EMBER_GLIDE_IN_FRAMES; // 43 steps

  const computeWalkPose = (i: number) => {
    const u = i / WALK_FRAMES;
    const turnT = smoothstep(0.0, 0.22, u);
    const bodyYaw = lerp(0.32, 1.38, turnT);
    const walkAmount = smoothstep(0.0, 0.20, u);
    const speedRamp = u < 0.18 ? (u * u) / 0.36 : u - 0.09;
    const walkX = (speedRamp / 0.91) * 1.78;
    const walkCycle = walkX * 7.2;
    const glanceBack = lerp(-0.32, 0.0, smoothstep(0.14, 0.42, u));
    return { u, bodyYaw, walkAmount, walkX, walkCycle, glanceBack };
  };

  // Pre-compute exact 3D world position of his cigarette tip at the moment the ember peels free
  const detachPose = computeWalkPose(EMBER_DETACH_WALK_I);
  const detachRig = buildHumanRig({
    manifest: 1,
    rShoulderAngle: 0.22,
    rElbowBend: -0.06,
    rWristAngle: 0,
    rFingerSpread: 0.04,
    hatGrip: 0,
    rPocket: 1.0,
    lCup: 0,
    lighterRaise: 0,
    cigPresence: 1.0,
    emberGlow: 0.72,
    lighterPresence: 0,
    hatTip: 0,
    headNod: -0.03 * (1 - detachPose.u * 0.4),
    headTilt: Math.sin(detachPose.walkCycle) * 0.030 + 0.024 * (1 - detachPose.u),
    headYaw: detachPose.glanceBack,
    torsoSway: 0,
    breath: Math.sin(detachPose.walkCycle * 0.5) * 0.005,
    blink: 0,
    walkX: detachPose.walkX,
    bodyYaw: detachPose.bodyYaw,
    walkCycle: detachPose.walkCycle,
    walkAmount: detachPose.walkAmount,
    breeze: 0,
  });
  const EMBER_DETACH_POS = localToWorld(detachRig, detachRig.cigTip.x, detachRig.cigTip.y, detachRig.cigTip.z);

  // Active 3D spiral orbit keeping the floating ember gracefully in motion from arrival through fadeout (never stationary!)
  const sampleEmberSpiral = (framePos: number): Vec3 => {
    const dt = Math.max(0, framePos - EMBER_GLIDE_IN_FRAMES);
    const uSpiral = clamp(dt / 72, 0, 1);
    // Start at ang=0.45 rad so initial velocity moves leftward, matching the glide arriving from his exiting cigarette
    const ang = 0.45 + dt * 0.24;
    const swell = Math.sin(clamp(uSpiral * 1.45, 0, 1) * Math.PI);
    const tighten = lerp(1.0, 0.26, smoothstep(0.56, 1.0, uSpiral));
    const radX = lerp(0.092, 0.132, swell) * tighten;
    const radY = lerp(0.050, 0.074, swell) * tighten;
    const radZ = lerp(0.064, 0.092, swell) * tighten;
    const liftY = smoothstep(0.54, 1.0, uSpiral) * 0.068;
    return {
      x: EMBER_X + Math.cos(ang) * radX,
      y: EMBER_Y + Math.sin(ang * 1.08) * radY - liftY,
      z: EMBER_Z + Math.sin(ang) * radZ,
    };
  };

  const EMBER_SPIRAL_ENTRY = sampleEmberSpiral(EMBER_GLIDE_IN_FRAMES);

  // Smooth buoyant wind-arc with subtle spiral curl carrying the detached ember directly into the 3D vortex (p: 0 -> 1)
  const sampleEmberGlide = (p: number): Vec3 => {
    const cp = clamp(p, 0, 1);
    // Blend linear + smoothstep so velocity never stalls to zero at p=1 as it enters the spiral
    const s = lerp(cp, smoothstep(0, 1, cp), 0.42);
    const curlEnv = Math.sin(cp * Math.PI);
    return {
      x: lerp(EMBER_DETACH_POS.x, EMBER_SPIRAL_ENTRY.x, s) + Math.sin(cp * Math.PI * 2.5) * 0.030 * curlEnv,
      y: lerp(EMBER_DETACH_POS.y, EMBER_SPIRAL_ENTRY.y, s) - curlEnv * 0.11 + Math.cos(cp * Math.PI * 2.5) * 0.026 * curlEnv,
      z: lerp(EMBER_DETACH_POS.z, EMBER_SPIRAL_ENTRY.z, s) + curlEnv * 0.05,
    };
  };

  // Draw the glowing cherry-orange ember core, soft halo, and optional radial sparks at any 3D world position
  const drawEmberCoreAt = (
    buf: FrameBuffer,
    fIdx: number,
    pos: Vec3,
    emberGlow: number,
    sparkBurst = 0
  ) => {
    if (emberGlow <= 0.03) return;
    const t = fIdx * TIME_SCALE;
    const ec = Math.round(projectCol(pos.x, pos.z));
    const er = Math.round(projectRow(pos.y, pos.z));
    const pulse = 0.86 + Math.sin(t * 1.45) * 0.14;
    const g = clamp(emberGlow * pulse, 0, 1.15);

    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        if (dr === 0 && dc === 0) continue;
        const d = Math.hypot(dc / 2.6, dr / 1.6);
        if (d > 1.15) continue;
        const halo = (1.15 - d) * g * 0.62;
        if (halo < 0.10) continue;
        const ch = halo > 0.42 ? 42 : halo > 0.24 ? 58 : 46;
        setCell(buf, ec + dc, er + dr, ch, 255 * halo, 126 * halo, 42 * halo);
      }
    }
    setCell(buf, ec, er, g > 0.62 ? 64 : 42, Math.min(255, 255 * g), Math.min(255, 138 * g), Math.min(255, 48 * g));

    if (sparkBurst > 0.02) {
      const sparkDirs = [
        { vx: -0.14, vy: -0.09 },
        { vx: 0.16, vy: -0.07 },
        { vx: -0.09, vy: 0.08 },
        { vx: 0.13, vy: 0.06 },
        { vx: 0.04, vy: -0.13 },
        { vx: -0.16, vy: 0.02 },
      ];
      const age = 1.0 - sparkBurst;
      for (let i = 0; i < sparkDirs.length; i++) {
        const sd = sparkDirs[i];
        const sx = pos.x + sd.vx * age;
        const sy = pos.y + sd.vy * age + age * age * 0.12;
        const sc = Math.round(projectCol(sx, pos.z));
        const sr = Math.round(projectRow(sy, pos.z));
        setCell(buf, sc, sr, sparkBurst > 0.55 ? 42 : 46, 255 * sparkBurst, 178 * sparkBurst, 74 * sparkBurst);
      }
    }
  };

  // Draw the glowing ember core, soft halo, optional sparks, and continuous trailing smoke wake along the glide path
  const drawDriftingEmber = (
    buf: FrameBuffer,
    fIdx: number,
    p: number,
    emberGlow: number,
    sparkBurst = 0,
    trailStrength = 1.0
  ) => {
    const pos = sampleEmberGlide(p);
    const t = fIdx * TIME_SCALE;

    // 1. Delicate curling silver-amber smoke filament trailing behind the drifting ember
    if (trailStrength > 0.03 && p > 0.005) {
      for (let k = 1; k <= 16; k++) {
        const tp = p - k * 0.011;
        if (tp < 0) break;
        const past = sampleEmberGlide(tp);
        const u = k / 16;
        // Smoke rises gently upward and sways softly as it trails behind the coal
        const wx = past.x + Math.sin(t * 0.35 + k * 0.55) * (0.008 + u * 0.022);
        const wy = past.y - u * 0.075 + Math.cos(t * 0.28 + k * 0.42) * 0.009;
        const wz = past.z - u * 0.03;
        const fade = (1 - u) * (1 - u * 0.35) * trailStrength * (0.55 + emberGlow * 0.45);
        if (fade < 0.08) continue;

        const col = Math.round(projectCol(wx, wz));
        const row = Math.round(projectRow(wy, wz));
        const warm = Math.max(0, 1 - u * 2.8) * emberGlow;
        const ch = fade > 0.56 ? 126 : fade > 0.36 ? 45 : fade > 0.20 ? 58 : 46; // ~ - : .
        const r = (148 + warm * 104) * fade;
        const g = (164 + warm * 46) * fade;
        const b = (192 - warm * 26) * fade;
        setCell(buf, col, row, ch, r, g, b);
      }
    }

    // 2. Glowing cherry-orange ember core + soft radial halo + radial sparks
    drawEmberCoreAt(buf, fIdx, pos, emberGlow, sparkBurst);
  };

  const drawFloatingEmberAndSmokeVeil = (
    buf: FrameBuffer,
    fIdx: number,
    opts: {
      emberGlow: number;
      sparkBurst: number;
      veilReach: number; // 0..1 how far downward the helical smoke veil wraps
      veilDensity: number; // 0..1 overall opacity/strength of swirling smoke ribbons
      breeze: number;
      emberPos?: Vec3;
      spiralFrame?: number;
      drawEmberCore?: boolean;
    }
  ) => {
    const {
      emberGlow,
      sparkBurst,
      veilReach,
      veilDensity,
      breeze,
      emberPos = { x: EMBER_X, y: EMBER_Y, z: EMBER_Z },
      spiralFrame,
      drawEmberCore = true,
    } = opts;
    const t = fIdx * TIME_SCALE;

    // 1. Rising twin lazy smoke wisps curling directly off the spiraling ember
    if (emberGlow > 0.04 && veilDensity > 0.02) {
      for (let strand = 0; strand < 2; strand++) {
        const strandSign = strand === 0 ? 1 : -1;
        for (let k = 0; k < 28; k++) {
          const u = k / 27;
          const sy = emberPos.y - u * (0.28 + veilReach * 0.22);
          const sway =
            Math.sin(u * 6.5 - t * 0.34 + strand * 1.9) * (0.018 + u * 0.095) +
            strandSign * u * 0.040 +
            breeze * u * 0.10;
          const sx = emberPos.x + sway;
          const sz = emberPos.z - u * 0.08 + Math.cos(u * 5.2 - t * 0.28 + strand) * 0.04;
          const fade = Math.sin(u * Math.PI) * veilDensity * (0.55 + emberGlow * 0.45);
          if (fade < 0.08) continue;

          const col = Math.round(projectCol(sx, sz));
          const row = Math.round(projectRow(sy, sz));
          const warm = Math.max(0, 1 - u * 3.2) * emberGlow;
          const ch = fade > 0.58 ? 126 : fade > 0.38 ? 45 : fade > 0.22 ? 58 : 46; // ~ - : .
          const r = (146 + warm * 104) * fade;
          const g = (162 + warm * 46) * fade;
          const b = (188 - warm * 28) * fade;
          setCell(buf, col, row, ch, r, g, b);
          if (fade > 0.42) {
            setCell(buf, col + strandSign, row, 46, r * 0.62, g * 0.64, b * 0.68);
          }
        }
      }
    }

    // 2. Sculptural 3D helical smoke veil sweeping outward & downward around his fedora, popped collar & longjacket
    if (veilReach > 0.01 && veilDensity > 0.02) {
      const numRibbons = 5;
      const stepsPerRibbon = 56;
      const maxSpanY = 1.48 * veilReach;

      for (let rb = 0; rb < numRibbons; rb++) {
        const phaseOff = (rb / numRibbons) * Math.PI * 2;
        const speedMul = 0.26 + (rb % 3) * 0.05;

        for (let s = 0; s < stepsPerRibbon; s++) {
          const u = s / (stepsPerRibbon - 1);
          const wy = 0.28 + u * maxSpanY;
          if (wy > GROUND_Y - 0.02) continue;

          // Anatomical envelope width so the smoke veil traces his fedora -> neck/collar -> wide shoulders -> long coat!
          let envR = 0.14;
          if (wy < 0.48) envR = lerp(0.11, 0.19, (wy - 0.28) / 0.20); // Fedora brim halo
          else if (wy < 0.68) envR = lerp(0.15, 0.12, (wy - 0.48) / 0.20); // Jaw & popped collar
          else if (wy < 0.92) envR = lerp(0.16, 0.26, (wy - 0.68) / 0.24); // Coat shoulders & arms
          else envR = lerp(0.24, 0.19, clamp((wy - 0.92) / 0.88, 0, 1)); // Flowing open longjacket

          const ang = u * (7.8 + rb * 0.55) - t * speedMul + phaseOff;
          const radialPulse = 1.0 + Math.sin(u * 11.0 + t * 0.4 + rb) * 0.16;
          const rad = envR * radialPulse;
          const wx = Math.cos(ang) * rad + breeze * (0.04 + u * 0.12);
          const wz = Math.sin(ang) * (rad * 0.68);

          // Depth shading: ribbons sweeping across the front (+z) shine brighter than those wrapping behind (-z)
          const depthBoost = 0.52 + 0.48 * clamp((wz / (rad + 0.01) + 1) * 0.5, 0, 1);
          const endFade = smoothstep(0.0, 0.10, u) * smoothstep(1.0, 0.78, u);
          const alpha = veilDensity * depthBoost * endFade;
          if (alpha < 0.08) continue;

          const col = Math.round(projectCol(wx, wz));
          const row = Math.round(projectRow(wy, wz));

          // Warm amber kiss near the spiraling ember; cool silver-blue mist everywhere else
          const distToEmber = Math.hypot(wx - emberPos.x, wy - emberPos.y);
          const emberKiss = clamp(1.0 - distToEmber * 2.6, 0, 1) * emberGlow;
          const ch =
            alpha > 0.70 ? 61 : // =
            alpha > 0.54 ? 126 : // ~
            alpha > 0.38 ? 45 : // -
            alpha > 0.24 ? 58 : // :
            46; // .
          const r = (150 + emberKiss * 102) * alpha;
          const g = (166 + emberKiss * 48) * alpha;
          const b = (194 - emberKiss * 26) * alpha;
          setCell(buf, col, row, ch, r, g, b);
          if (alpha > 0.46) {
            const sideChar = wz > 0 ? 126 : 46;
            setCell(buf, col + (Math.cos(ang) >= 0 ? 1 : -1), row, sideChar, r * 0.72, g * 0.74, b * 0.78);
          }
        }
      }
    }

    // 3. Curved luminous spiral smoke wake trailing directly behind the orbiting ember
    if (spiralFrame !== undefined && emberGlow > 0.06) {
      for (let k = 1; k <= 12; k++) {
        const pastFrame = spiralFrame - k * 0.62;
        const past = pastFrame >= EMBER_GLIDE_IN_FRAMES
          ? sampleEmberSpiral(pastFrame)
          : sampleEmberGlide(clamp(1.0 - (EMBER_GLIDE_IN_FRAMES - pastFrame) / EMBER_GLIDE_TOTAL_STEPS, 0, 1));
        const u = k / 12;
        const wy = past.y - u * 0.032;
        const fade = (1.0 - u) * (1.0 - u * 0.3) * clamp(emberGlow, 0, 1) * 0.82;
        if (fade < 0.09) continue;
        const col = Math.round(projectCol(past.x, past.z));
        const row = Math.round(projectRow(wy, past.z));
        const warm = Math.max(0, 1 - u * 2.4) * emberGlow;
        const ch = fade > 0.54 ? 126 : fade > 0.34 ? 45 : fade > 0.18 ? 58 : 46;
        setCell(buf, col, row, ch, (152 + warm * 100) * fade, (164 + warm * 46) * fade, (192 - warm * 30) * fade);
      }
    }

    // 4. Glowing floating cherry-orange ember core + soft halo + ignition sparks
    if (drawEmberCore && emberGlow > 0.03) {
      drawEmberCoreAt(buf, fIdx, emberPos, emberGlow, sparkBurst);
    }
  };

  // =========================================================================
  // ACT 1: THE EMBER — THE DETACHED CIGARETTE EMBER GLIDES IN & SWEEPS DIRECTLY INTO A 3D SPIRAL (22 frames @ 30fps)
  // =========================================================================
  for (let i = 0; i < 22; i++) {
    const absIdx = recipes.length;
    const glideStep = (WALK_FRAMES - EMBER_DETACH_WALK_I) + 1 + i; // seamlessly continues from Walking Off!
    const p = clamp(glideStep / EMBER_GLIDE_TOTAL_STEPS, 0, 1);
    const emberPos = i < EMBER_GLIDE_IN_FRAMES ? sampleEmberGlide(p) : sampleEmberSpiral(absIdx);
    const settledT = i >= EMBER_GLIDE_IN_FRAMES ? (i - EMBER_GLIDE_IN_FRAMES) / (21 - EMBER_GLIDE_IN_FRAMES) : 0;
    const sparkBurst = i >= EMBER_GLIDE_IN_FRAMES && i <= EMBER_GLIDE_IN_FRAMES + 7
      ? 1.0 - (i - EMBER_GLIDE_IN_FRAMES) / 7
      : 0;
    const emberGlow = i < EMBER_GLIDE_IN_FRAMES
      ? lerp(0.76, 0.86, i / EMBER_GLIDE_IN_FRAMES)
      : 0.86 + Math.sin(settledT * Math.PI) * 0.28;
    const wispDensity = smoothstep(0.05, 1.0, settledT) * 0.65;
    const breeze = sampleBreeze(absIdx, 0);

    add(
      'The Ember',
      (buf, fIdx, hlU) => {
        drawWetBoulevard(buf, fIdx, {
          reflectionStrength: 0.36,
          flameReflect: { x: emberPos.x, intensity: emberGlow * 0.65, emberOnly: true },
          headlightU: hlU,
        });
        if (i < EMBER_GLIDE_IN_FRAMES) {
          drawDriftingEmber(buf, fIdx, p, emberGlow, 0, 0.92);
        } else {
          drawFloatingEmberAndSmokeVeil(buf, fIdx, {
            emberGlow,
            sparkBurst,
            veilReach: smoothstep(0.25, 1.0, settledT) * 0.16,
            veilDensity: wispDensity,
            breeze,
            emberPos,
            spiralFrame: absIdx,
          });
        }
        drawMicroPhysics(buf, fIdx, null);
      },
      1.0
    );
  }

  // =========================================================================
  // ACT 2: SMOKE VEIL — SPIRALING EMBER SPINS BILLOWING 3D SMOKE INTO HIS GHOSTLY FORM (24 frames @ 30fps)
  // =========================================================================
  for (let i = 0; i < 24; i++) {
    const absIdx = recipes.length;
    const u = i / 23;
    const emberPos = sampleEmberSpiral(absIdx);
    const ghostRadius = lerp(0.16, 1.56, smoothstep(0.0, 1.0, u));
    const solidRadius = lerp(0.0, 0.24, smoothstep(0.35, 1.0, u));
    const ghostOpacity = lerp(0.35, 1.0, smoothstep(0.0, 0.55, u));
    const veilReach = lerp(0.16, 0.92, smoothstep(0.0, 1.0, u));
    const veilDensity = lerp(0.55, 0.76, smoothstep(0.0, 0.65, u));
    const emberGlow = 0.90 + Math.sin(u * Math.PI * 2) * 0.18;
    const breeze = sampleBreeze(absIdx, 0.18);

    const rig = buildHumanRig({
      manifest: lerp(0.50, 0.64, u),
      rShoulderAngle: lerp(0.10, 0.14, u),
      rElbowBend: -0.02,
      rWristAngle: 0,
      rFingerSpread: 0.05,
      hatGrip: 0,
      rPocket: 0,
      hatTip: 0,
      headNod: lerp(0.10, 0.07, u),
      headTilt: lerp(0.0, 0.015, u),
      headYaw: lerp(0.02, 0.06, u),
      torsoSway: 0,
      breath: Math.sin(u * Math.PI) * 0.005,
      blink: 1,
      walkX: 0,
      bodyYaw: lerp(-0.02, -0.05, u),
      walkCycle: 0,
      walkAmount: 0,
      breeze,
    });

    add(
      'Smoke Veil',
      (buf, fIdx, hlU) => {
        renderPerspectiveSdf(
          buf,
          (x, y, z, computeMat) => {
            const waveAmp = 0.016;
            const wx = x + Math.sin(y * 11 + fIdx * 0.24) * waveAmp;
            return evalHumanSdf(wx, y, z, rig, computeMat);
          },
          {
            boxMinX: rig.boxMinX - 0.05,
            boxMaxX: rig.boxMaxX + 0.05,
            boxMinY: rig.boxMinY,
            boxMaxY: rig.boxMaxY,
            boxMinZ: rig.boxMinZ,
            boxMaxZ: rig.boxMaxZ,
            manifest: lerp(0.50, 0.64, u),
            waterGloss: 0.08,
            flameLight: { x: emberPos.x, y: emberPos.y, z: emberPos.z, intensity: emberGlow * 0.44 },
            smokeMorph: {
              radius: solidRadius,
              ghostRadius,
              ghostOpacity,
              time: fIdx * TIME_SCALE * 0.55,
              emberX: EMBER_X,
              emberY: EMBER_Y,
              emberZ: EMBER_Z,
              emberGlow,
            },
          }
        );

        drawWetBoulevard(buf, fIdx, {
          shadowWidth: lerp(0, 14, smoothstep(0.30, 1.0, u)),
          shadowCenterX: 0,
          reflectionStrength: lerp(0.38, 0.52, u),
          flameReflect: { x: emberPos.x, intensity: emberGlow * 0.72, emberOnly: true },
          headlightU: hlU,
        });
        drawFloatingEmberAndSmokeVeil(buf, fIdx, {
          emberGlow,
          sparkBurst: 0,
          veilReach,
          veilDensity,
          breeze,
          emberPos,
          spiralFrame: absIdx,
        });
        drawMicroPhysics(buf, fIdx, null);
      },
      0.95
    );
  }

  // =========================================================================
  // ACT 3: COALESCING — EMBER-RIMMED CRYSTALLIZATION EXPANDS AS THE EMBER ORBITS HIS FORM (26 frames @ 30fps)
  // =========================================================================
  for (let i = 0; i < 26; i++) {
    const absIdx = recipes.length;
    const u = i / 25;
    const emberPos = sampleEmberSpiral(absIdx);
    const m = lerp(0.64, 0.90, smoothstep(0.0, 1.0, u));
    const solidRadius = lerp(0.24, 1.48, smoothstep(0.0, 1.0, u));
    const ghostRadius = lerp(1.56, 2.10, smoothstep(0.0, 0.75, u));
    const ghostOpacity = lerp(1.0, 0.58, smoothstep(0.25, 1.0, u));
    const emberGlow = lerp(1.04, 0.68, smoothstep(0.45, 1.0, u));
    const veilDensity = lerp(0.76, 0.36, smoothstep(0.25, 1.0, u));
    const breeze = sampleBreeze(absIdx, 0.12);

    const rig = buildHumanRig({
      manifest: m,
      rShoulderAngle: lerp(0.14, 0.22, u),
      rElbowBend: lerp(-0.02, -0.06, u),
      rWristAngle: 0,
      rFingerSpread: 0.05,
      hatGrip: 0,
      rPocket: 0,
      hatTip: 0,
      headNod: lerp(0.07, 0.0, u),
      headTilt: lerp(0.015, 0.040, u),
      headYaw: lerp(0.06, 0.14, u),
      torsoSway: lerp(0.0, -0.018, u),
      breath: Math.sin(u * Math.PI) * 0.005,
      blink: 1,
      walkX: 0,
      bodyYaw: lerp(-0.05, -0.14, u),
      walkCycle: 0,
      walkAmount: 0,
      breeze,
    });

    add(
      'Coalescing',
      (buf, fIdx, hlU) => {
        renderPerspectiveSdf(
          buf,
          (x, y, z, computeMat) => {
            const waveAmp = (1.0 - u) * 0.014;
            const wx = x + Math.sin(y * 12 + fIdx * 0.24) * waveAmp;
            return evalHumanSdf(wx, y, z, rig, computeMat);
          },
          {
            boxMinX: rig.boxMinX - 0.04,
            boxMaxX: rig.boxMaxX + 0.04,
            boxMinY: rig.boxMinY,
            boxMaxY: rig.boxMaxY,
            boxMinZ: rig.boxMinZ,
            boxMaxZ: rig.boxMaxZ,
            manifest: m,
            waterGloss: 0.10,
            flameLight: { x: emberPos.x, y: emberPos.y, z: emberPos.z, intensity: emberGlow * 0.42 },
            smokeMorph: {
              radius: solidRadius,
              ghostRadius,
              ghostOpacity,
              time: fIdx * TIME_SCALE * 0.55,
              emberX: EMBER_X,
              emberY: EMBER_Y,
              emberZ: EMBER_Z,
              emberGlow,
            },
          }
        );

        drawWetBoulevard(buf, fIdx, {
          shadowWidth: lerp(14, 28, u),
          shadowCenterX: 0,
          reflectionStrength: lerp(0.52, 0.58, u),
          flameReflect: { x: emberPos.x, intensity: emberGlow * 0.65, emberOnly: true },
          headlightU: hlU,
        });
        drawFloatingEmberAndSmokeVeil(buf, fIdx, {
          emberGlow,
          sparkBurst: 0,
          veilReach: 1.0,
          veilDensity,
          breeze,
          emberPos,
          spiralFrame: absIdx,
        });
        drawMicroPhysics(buf, fIdx, null);
      },
      0.95
    );
  }

  // =========================================================================
  // ACT 4: MANIFESTING — EMBER SPIRALS UPWARD & VANISHES AS HE OPENS HIS EYES (24 frames @ 30fps)
  // =========================================================================
  for (let i = 0; i < 24; i++) {
    const absIdx = recipes.length;
    const t = i / 23;
    const emberPos = sampleEmberSpiral(absIdx);
    const m = lerp(0.90, 1.0, smoothstep(0.0, 0.85, t));
    const emberGlow = lerp(0.68, 0.0, smoothstep(0.0, 0.55, t));
    const veilDensity = lerp(0.36, 0.0, smoothstep(0.0, 0.75, t));
    const morphActive = t < 0.36;
    const breeze = sampleBreeze(absIdx, 0.05 * (1 - t));

    const rig = buildHumanRig({
      manifest: m,
      rShoulderAngle: 0.22,
      rElbowBend: -0.06,
      rWristAngle: 0,
      rFingerSpread: 0.05,
      hatGrip: 0,
      rPocket: 0,
      hatTip: 0,
      headNod: lerp(0.0, -0.03, t),
      headTilt: lerp(0.040, 0.045, t),
      headYaw: lerp(0.14, 0.16, t),
      torsoSway: lerp(-0.018, -0.020, t),
      breath: Math.sin(t * Math.PI) * 0.006,
      blink: t < 0.38 ? 1 : lerp(1, 0, smoothstep(0.38, 0.76, t)),
      walkX: 0,
      bodyYaw: lerp(-0.14, -0.16, t),
      walkCycle: 0,
      walkAmount: 0,
      breeze,
    });

    add(
      'Manifesting',
      (buf, fIdx, hlU) => {
        renderPerspectiveSdf(
          buf,
          (x, y, z, computeMat) => evalHumanSdf(x, y, z, rig, computeMat),
          {
            boxMinX: rig.boxMinX - 0.02,
            boxMaxX: rig.boxMaxX + 0.02,
            boxMinY: rig.boxMinY,
            boxMaxY: rig.boxMaxY,
            boxMinZ: rig.boxMinZ,
            boxMaxZ: rig.boxMaxZ,
            manifest: m,
            waterGloss: 0.16,
            flameLight: emberGlow > 0.04 ? { x: emberPos.x, y: emberPos.y, z: emberPos.z, intensity: emberGlow * 0.36 } : undefined,
            smokeMorph: morphActive
              ? {
                  radius: lerp(1.48, 2.05, t / 0.36),
                  ghostRadius: 2.25,
                  ghostOpacity: lerp(0.58, 0.0, t / 0.36),
                  time: fIdx * TIME_SCALE * 0.55,
                  emberX: EMBER_X,
                  emberY: EMBER_Y,
                  emberZ: EMBER_Z,
                  emberGlow,
                }
              : undefined,
          }
        );

        drawWetBoulevard(buf, fIdx, {
          shadowWidth: lerp(28, 32, t),
          shadowCenterX: 0,
          reflectionStrength: 0.60,
          flameReflect: emberGlow > 0.08 ? { x: emberPos.x, intensity: emberGlow * 0.50, emberOnly: true } : undefined,
          headlightU: hlU,
        });
        if (veilDensity > 0.02 || emberGlow > 0.03) {
          drawFloatingEmberAndSmokeVeil(buf, fIdx, {
            emberGlow,
            sparkBurst: 0,
            veilReach: 1.0,
            veilDensity,
            breeze,
            emberPos,
            spiralFrame: absIdx,
          });
        }
        drawMicroPhysics(buf, fIdx, rig, smoothstep(0.55, 1.0, t) * 0.70);
      },
      i === 23 ? 1.8 : 1.0
    );
  }

  const renderGentleman = (
    buf: FrameBuffer,
    fIdx: number,
    hlU: number,
    rig: HumanRig,
    breathAmount = 0,
    footprints: WetFootprint[] = [],
    brimDripProgress = -1,
    lighterFx?: { spark: number; flame: number; smokeExhale: number },
    detachedEmberReflect?: { x: number; intensity: number }
  ) => {
    // Silky film-noir shadow fade as he walks past the streetlamp into the dark right-hand night (no hard border slicing!)
    const offscreenFade = clamp(1 - smoothstep(1.06, 1.56, rig.walkX), 0, 1);
    let flameLight: { x: number; y: number; z: number; intensity: number } | undefined;
    let flameReflect: { x: number; intensity: number; emberOnly?: boolean } | undefined;

    if (lighterFx && (lighterFx.flame > 0.02 || lighterFx.spark > 0.02)) {
      const fw = localToWorld(rig, rig.flamePos.x, rig.flamePos.y, rig.flamePos.z);
      const flicker = 0.90 + Math.sin(fIdx * TIME_SCALE * 2.1) * 0.10;
      const intensity = Math.max(lighterFx.flame * flicker, lighterFx.spark * 0.65);
      flameLight = { x: fw.x, y: fw.y, z: fw.z, intensity };
      flameReflect = { x: fw.x, intensity: intensity * offscreenFade, emberOnly: false };
    } else if (detachedEmberReflect) {
      flameReflect = { x: detachedEmberReflect.x, intensity: detachedEmberReflect.intensity, emberOnly: true };
    } else if (rig.emberGlow > 0.18 && offscreenFade > 0.08) {
      const tipW = localToWorld(rig, rig.cigTip.x, rig.cigTip.y, rig.cigTip.z);
      flameReflect = { x: tipW.x, intensity: rig.emberGlow * 0.72 * offscreenFade, emberOnly: true };
    }

    if (offscreenFade > 0.04 && projectCol(rig.boxMinX, rig.boxMaxZ) < GRID_COLS + 2) {
      renderPerspectiveSdf(buf, (x, y, z, cm) => evalHumanSdf(x, y, z, rig, cm), {
        boxMinX: rig.boxMinX,
        boxMaxX: rig.boxMaxX,
        boxMinY: rig.boxMinY,
        boxMaxY: rig.boxMaxY,
        boxMinZ: rig.boxMinZ,
        boxMaxZ: rig.boxMaxZ,
        manifest: 1,
        waterGloss: 0.16,
        flameLight,
        emberIntensity: rig.emberGlow,
        shadowFade: offscreenFade,
      });
    }

    drawWetBoulevard(buf, fIdx, {
      shadowWidth: 32 * offscreenFade,
      shadowCenterX: rig.walkX,
      reflectionStrength: lerp(0.36, 0.58, offscreenFade),
      footprints,
      flameReflect,
      headlightU: hlU,
    });
    drawMicroPhysics(buf, fIdx, rig, breathAmount, brimDripProgress, lighterFx);
  };

  // =========================================================================
  // ACT 5: SILKY SWAGGER FEDORA BRIM TIP & KNOWING NOD (47 frames @ 30fps, unhurried cadence)
  // =========================================================================
  // 5a. Fluid 14-frame sweep up to the snapped brim
  for (let i = 1; i <= 14; i++) {
    const absIdx = recipes.length;
    const t = smoothstep(0, 1, i / 14);
    const rig = buildHumanRig({
      manifest: 1,
      rShoulderAngle: lerp(0.22, 0.96, t),
      rElbowBend: lerp(-0.06, 0.92, t),
      rWristAngle: lerp(0, 0.06, t),
      rFingerSpread: lerp(0.05, 0.36, t),
      hatGrip: smoothstep(0.06, 1.0, t),
      rPocket: 0,
      hatTip: 0,
      headNod: lerp(-0.03, 0.03, t),
      headTilt: lerp(0.045, -0.040, t),
      headYaw: lerp(0.16, 0.18, t),
      torsoSway: lerp(-0.020, -0.030, t),
      breath: Math.sin(t * Math.PI) * 0.005,
      blink: 0,
      walkX: 0,
      bodyYaw: lerp(-0.16, -0.18, t),
      walkCycle: 0,
      walkAmount: 0,
      breeze: sampleBreeze(absIdx, 0),
    });

    add('Tipping Hat', (buf, fIdx, hlU) => renderGentleman(buf, fIdx, hlU, rig, 0.55 * (1 - t * 0.4)), 0.98);
  }

  const hatTipAccentFrame = recipes.length + 2;
  const brimDripFrame = recipes.length + 13;

  // 5b. Silky, continuous 33-frame knowing nod & low brim tip
  for (let i = 0; i < 33; i++) {
    const absIdx = recipes.length;
    const u = i / 32;
    const tipCurve = Math.sin(u * Math.PI);
    const peakHold = Math.pow(tipCurve, 0.72);
    const nodCurve = Math.sin(clamp((u - 0.04) / 0.92, 0, 1) * Math.PI);

    let blink = 0;
    if (i === 12 || i === 18) blink = 0.55;
    else if (i >= 13 && i <= 17) blink = 1.0;

    const rig = buildHumanRig({
      manifest: 1,
      rShoulderAngle: 0.96,
      rElbowBend: 0.92,
      rWristAngle: 0.06,
      rFingerSpread: 0.36,
      hatGrip: 1.0,
      rPocket: 0,
      hatTip: peakHold * 1.08,
      headNod: 0.03 + nodCurve * 0.30,
      headTilt: lerp(-0.040, 0.048, peakHold),
      headYaw: 0.18,
      torsoSway: -0.030 + peakHold * 0.016,
      breath: Math.sin(u * Math.PI) * 0.006,
      blink,
      walkX: 0,
      bodyYaw: -0.18,
      walkCycle: 0,
      walkAmount: 0,
      breeze: sampleBreeze(absIdx, 0),
    });

    const breathExhale = Math.sin(clamp((u - 0.25) / 0.70, 0, 1) * Math.PI) * 0.85;
    const brimDrip = i >= 13 && i <= 27 ? (i - 13) / 14 : -1;
    add(
      'Tipping Hat',
      (buf, fIdx, hlU) => renderGentleman(buf, fIdx, hlU, rig, breathExhale, [], brimDrip),
      i >= 12 && i <= 17 ? 1.25 : 0.98
    );
  }

  // =========================================================================
  // ACT 5.5: CLASSIC FILM-NOIR CIGARETTE LIGHT-UP (66 frames @ 30fps)
  // =========================================================================
  const lighterOpenFrame = recipes.length + 7;

  // 5.5a. Fluid 15-frame transition: right hand lowers from brim & raises Zippo while left hand cups against drizzle
  for (let i = 1; i <= 15; i++) {
    const absIdx = recipes.length;
    const t = smoothstep(0, 1, i / 15);
    const hatRelease = 1.0 - smoothstep(0.0, 0.55, t);
    const raiseLighter = smoothstep(0.18, 1.0, t);
    const cupLeft = smoothstep(0.12, 1.0, t);
    const cigIn = smoothstep(0.15, 0.72, t);
    const rig = buildHumanRig({
      manifest: 1,
      rShoulderAngle: lerp(0.96, 0.54, t),
      rElbowBend: lerp(0.92, 0.65, t),
      rWristAngle: lerp(0.06, 0.02, t),
      rFingerSpread: lerp(0.36, 0.14, t),
      hatGrip: hatRelease,
      rPocket: 0,
      lCup: cupLeft,
      lighterRaise: raiseLighter,
      cigPresence: cigIn,
      emberGlow: 0,
      lighterPresence: smoothstep(0.28, 0.80, t),
      hatTip: 0,
      headNod: lerp(0.03, 0.17, smoothstep(0.25, 1.0, t)),
      headTilt: lerp(-0.040, 0.032, t),
      headYaw: lerp(0.18, 0.14, t),
      torsoSway: lerp(-0.030, -0.014, t),
      breath: Math.sin(t * Math.PI) * 0.004,
      blink: 0,
      walkX: 0,
      bodyYaw: -0.18,
      walkCycle: 0,
      walkAmount: 0,
      breeze: sampleBreeze(absIdx, 0),
      eyeGazeX: lerp(0.0, 0.62, smoothstep(0.20, 1.0, t)),
      eyeGazeY: lerp(0.0, 0.78, smoothstep(0.20, 1.0, t)),
    });

    add('Lighting Up', (buf, fIdx, hlU) => renderGentleman(buf, fIdx, hlU, rig, 0), 1.0);
  }

  const lighterSparkFrame = recipes.length;
  const cigInhaleFrame = recipes.length + 9;

  // 5.5b. Iconic 27-frame flint spark, golden flame chiaroscuro & unhurried slow inhale
  for (let i = 0; i < 27; i++) {
    const absIdx = recipes.length;
    const u = i / 26;
    const spark = i <= 2 ? (i === 0 ? 1.0 : i === 1 ? 0.65 : 0.30) : 0;
    const flame = i >= 1 && i <= 22
      ? smoothstep(1, 4, i) * (1 - smoothstep(18, 23, i))
      : 0;
    const ember = i < 6
      ? 0
      : clamp(smoothstep(6, 13, i) * (0.72 + Math.sin(clamp((i - 8) / 14, 0, 1) * Math.PI) * 0.42), 0.55, 1.0);
    const inhaleLift = Math.sin(clamp((u - 0.30) / 0.55, 0, 1) * Math.PI);

    let blink = 0;
    if (i === 7 || i === 16) blink = 0.45;
    else if (i >= 8 && i <= 15) blink = 0.72;

    const rig = buildHumanRig({
      manifest: 1,
      rShoulderAngle: 0.54,
      rElbowBend: 0.65,
      rWristAngle: 0.02,
      rFingerSpread: 0.14,
      hatGrip: 0,
      rPocket: 0,
      lCup: 1.0,
      lighterRaise: 1.0,
      cigPresence: 1.0,
      emberGlow: ember,
      lighterPresence: 1.0,
      hatTip: 0,
      headNod: 0.17 - inhaleLift * 0.04,
      headTilt: 0.032 - inhaleLift * 0.015,
      headYaw: 0.14,
      torsoSway: -0.014,
      breath: inhaleLift * 0.011,
      blink,
      walkX: 0,
      bodyYaw: -0.18,
      walkCycle: 0,
      walkAmount: 0,
      breeze: sampleBreeze(absIdx, 0.1),
      eyeGazeX: 0.66,
      eyeGazeY: 0.82 - inhaleLift * 0.14,
    });

    add(
      'Lighting Up',
      (buf, fIdx, hlU) => renderGentleman(buf, fIdx, hlU, rig, 0, [], -1, { spark, flame, smokeExhale: 0 }),
      i >= 9 && i <= 17 ? 1.18 : 1.0
    );
  }

  const lighterCloseFrame = recipes.length;
  headlightStart = lighterCloseFrame + 10;

  // 5.5c. Smooth 24-frame Zippo snap-shut -> both hands glide into pockets -> lazy smoke exhale & poised heel-pivot!
  for (let i = 1; i <= 24; i++) {
    const absIdx = recipes.length;
    const t = smoothstep(0, 1, i / 24);
    const bodyYaw = lerp(-0.18, 0.32, smoothstep(0.32, 1.0, t));
    const headYaw = lerp(0.14, -0.32, smoothstep(0.28, 1.0, t));
    const smokeExhale = smoothstep(0.08, 0.96, t);
    const rig = buildHumanRig({
      manifest: 1,
      rShoulderAngle: lerp(0.54, 0.22, t),
      rElbowBend: lerp(0.65, -0.06, t),
      rWristAngle: lerp(0.02, 0, t),
      rFingerSpread: lerp(0.14, 0.04, t),
      hatGrip: 0,
      rPocket: smoothstep(0.25, 1.0, t),
      lCup: 1.0 - smoothstep(0.0, 0.78, t),
      lighterRaise: 1.0 - smoothstep(0.0, 0.72, t),
      cigPresence: 1.0,
      emberGlow: lerp(0.76, 0.62, t),
      lighterPresence: 1.0 - smoothstep(0.25, 0.68, t),
      hatTip: 0,
      headNod: lerp(0.15, -0.04, smoothstep(0.0, 0.70, t)),
      headTilt: lerp(0.032, 0.024, t),
      headYaw,
      torsoSway: lerp(-0.014, 0.0, t),
      breath: (1 - t) * 0.005,
      blink: 0,
      walkX: 0,
      bodyYaw,
      walkCycle: 0,
      walkAmount: 0,
      breeze: sampleBreeze(absIdx, smoothstep(0.15, 0.95, t) * 0.75),
      eyeGazeX: lerp(0.66, 0.84, smoothstep(0.35, 1.0, t)) - Math.sin(clamp(t * 2.2, 0, 1) * Math.PI) * 0.55,
      eyeGazeY: lerp(0.76, -0.04, smoothstep(0.0, 0.55, t)),
    });

    add(
      'Lighting Up',
      (buf, fIdx, hlU) => renderGentleman(buf, fIdx, hlU, rig, 0, [], -1, { spark: 0, flame: 0, smokeExhale }),
      i === 24 ? 1.10 : 1.0
    );
  }

  // =========================================================================
  // ACT 6: UNHURRIED BOTH-HANDS-IN-POCKETS SAUNTER — EMBER PEELS OFF HIS CIGARETTE TO LOOP BACK (82 frames @ 30fps)
  // =========================================================================
  const walkStartFrame = recipes.length;
  const strikeEvents: Array<{ frame: number; x: number; side: number }> = [];
  let prevStepBucket = 0;

  for (let i = 1; i <= WALK_FRAMES; i++) {
    const { u, bodyYaw, walkAmount, walkX, walkCycle, glanceBack } = computeWalkPose(i);

    const stepBucket = Math.floor((walkCycle + 0.55) / Math.PI);
    const absFrame = walkStartFrame + i - 1;
    if (stepBucket > prevStepBucket && walkX < 1.85) {
      prevStepBucket = stepBucket;
      strikeEvents.push({
        frame: absFrame,
        x: walkX + 0.06,
        side: stepBucket % 2 === 0 ? 1 : -1,
      });
    }

    const footprints: WetFootprint[] = [];
    for (let s = 0; s < strikeEvents.length; s++) {
      const age = absFrame - strikeEvents[s].frame;
      if (age >= 0 && age < 33) {
        footprints.push({ x: strikeEvents[s].x, age, side: strikeEvents[s].side });
      }
    }

    const detached = i >= EMBER_DETACH_WALK_I;
    const detachStep = i - EMBER_DETACH_WALK_I;
    const glideP = detached ? clamp(detachStep / EMBER_GLIDE_TOTAL_STEPS, 0, 1) : 0;
    const detachSpark = detached && detachStep <= 5 ? (1.0 - detachStep / 5) * 0.65 : 0;
    const detachedGlow = detached ? lerp(0.92, 0.76, detachStep / (WALK_FRAMES - EMBER_DETACH_WALK_I)) : 0;
    const detachedPos = detached ? sampleEmberGlide(glideP) : null;

    // His own cigarette dims smoothly once its glowing ember breaks free into the wind
    const emberPulse = detached
      ? lerp(0.68, 0.16, smoothstep(0, 8, detachStep))
      : 0.62 + Math.sin(u * Math.PI * 5) * 0.14;
    const breezeGust = Math.sin(u * Math.PI) * 0.85;

    const rig = buildHumanRig({
      manifest: 1,
      rShoulderAngle: 0.22,
      rElbowBend: -0.06,
      rWristAngle: 0,
      rFingerSpread: 0.04,
      hatGrip: 0,
      rPocket: 1.0,
      lCup: 0,
      lighterRaise: 0,
      cigPresence: 1.0,
      emberGlow: emberPulse,
      lighterPresence: 0,
      hatTip: 0,
      headNod: -0.03 * (1 - u * 0.4),
      headTilt: Math.sin(walkCycle) * 0.030 + 0.024 * (1 - u),
      headYaw: glanceBack,
      torsoSway: 0,
      breath: Math.sin(walkCycle * 0.5) * 0.005,
      blink: 0,
      walkX,
      bodyYaw,
      walkCycle,
      walkAmount,
      breeze: sampleBreeze(absFrame, breezeGust),
      eyeGazeX: lerp(0.82, 0.42, smoothstep(0.0, 0.45, u)),
      eyeGazeY: 0.0,
    });

    add(
      'Walking Off',
      (buf, fIdx, hlU) => {
        renderGentleman(
          buf,
          fIdx,
          hlU,
          rig,
          0,
          footprints,
          -1,
          undefined,
          detachedPos ? { x: detachedPos.x, intensity: detachedGlow * 0.65 } : undefined
        );
        if (detached) {
          drawDriftingEmber(buf, fIdx, glideP, detachedGlow, detachSpark, 0.92);
        }
      },
      detached ? 1.0 : 0.95
    );
  }

  totalTimelineFrames = recipes.length;
  cameraWalkStart = walkStartFrame;
  cameraLighterSpark = lighterSparkFrame;

  return {
    recipes,
    strikeEvents,
    hatTipAccentFrame,
    brimDripFrame,
    lighterOpenFrame,
    lighterSparkFrame,
    cigInhaleFrame,
    lighterCloseFrame,
    walkStartFrame,
    headlightSweepFrame: headlightStart,
  };
}

const BUILT_TIMELINE = buildFrameRecipes();
const FRAME_RECIPES = BUILT_TIMELINE.recipes;
export const TOTAL_FRAMES = FRAME_RECIPES.length;
/** Exact frame indices & stereo pan positions for timeline-synced noir sound design */
export const AUDIO_CUES = {
  emberIgniteFrame: 10,
  smokeVeilFrame: 24,
  manifestSwellFrame: 46,
  hatTipAccentFrame: BUILT_TIMELINE.hatTipAccentFrame,
  brimDripFrame: BUILT_TIMELINE.brimDripFrame,
  lighterOpenFrame: BUILT_TIMELINE.lighterOpenFrame,
  lighterSparkFrame: BUILT_TIMELINE.lighterSparkFrame,
  cigInhaleFrame: BUILT_TIMELINE.cigInhaleFrame,
  lighterCloseFrame: BUILT_TIMELINE.lighterCloseFrame,
  walkStartFrame: BUILT_TIMELINE.walkStartFrame,
  headlightSweepFrame: BUILT_TIMELINE.headlightSweepFrame,
  footsteps: BUILT_TIMELINE.strikeEvents.map((e) => ({
    frame: e.frame,
    pan: clamp(e.x / 1.9, 0, 0.88),
    gain: clamp(1 - e.x / 2.25, 0.22, 1.0),
  })),
};

export function renderFrameUncached(index: number, resolution: ResolutionMode = 'standard'): AsciiFrame {
  applyResolution(resolution);
  const safeIdx = ((index % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
  const recipe = FRAME_RECIPES[safeIdx];
  const buf = recipe.render(safeIdx);
  return {
    chars: buf.chars,
    rgb: buf.rgb,
    cols: GRID_COLS,
    rows: GRID_ROWS,
    phase: recipe.phase,
    weight: recipe.weight,
  };
}

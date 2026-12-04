import { CELL_ASPECT, type AsciiFrame } from './asciiFrames';

export const BR_COLS = 280;
export const BR_ROWS = 126;
export const BR_BASE_FPS = 30;
export const BR_ACTIVE_FRAMES = 540; // 18.0s breathless descent through 3 blackouts to stillness
export const BR_TOTAL_FRAMES = 600; // 20.0s total including silent dark pause before restart

// Pure 7-bit ASCII shading ramp
const SHADE_RAMP = " .'`^,:;-~=+*oxvunrczJCQO0#%W@";
const RAMP_LEN = SHADE_RAMP.length;
const SPARK_GLYPHS = ".,'`:+*";

const TAU = Math.PI * 2;

// 3 hypoxic blackout windows (normalized u over BR_ACTIVE_FRAMES): the 3rd never reopens
export const BREATHLESS_BLACKOUTS: ReadonlyArray<{
  start: number;
  holdStart: number;
  holdEnd: number;
  end: number;
}> = [
  // Blackout 1 (~1.0s around 10.3s..11.3s)
  { start: 0.565, holdStart: 0.580, holdEnd: 0.612, end: 0.630 },
  // Blackout 2 (~1.2s around 12.5s..13.7s)
  { start: 0.692, holdStart: 0.706, holdEnd: 0.746, end: 0.764 },
  // Blackout 3 (14.6s onward: final darkness — stays black through the silent pause)
  { start: 0.812, holdStart: 0.828, holdEnd: 1.20, end: 1.25 },
];

// Shared exact heartbeat timestamps (in frames): accelerating, then slowing & fading to silence in final darkness
export const BREATHLESS_HEARTBEATS: ReadonlyArray<{
  frame: number;
  strength: number;
  dubDelay: number;
  single?: boolean;
}> = [
  { frame: 78, strength: 0.24, dubDelay: 6 },
  { frame: 112, strength: 0.32, dubDelay: 6 },
  { frame: 144, strength: 0.42, dubDelay: 6 },
  { frame: 174, strength: 0.52, dubDelay: 5 },
  { frame: 201, strength: 0.62, dubDelay: 5 },
  { frame: 226, strength: 0.72, dubDelay: 5 },
  { frame: 249, strength: 0.82, dubDelay: 5 },
  { frame: 270, strength: 0.90, dubDelay: 4 },
  { frame: 290, strength: 0.96, dubDelay: 4 },
  // Isolated heavy beat inside Blackout 1 (frames 305..340)
  { frame: 321, strength: 0.94, dubDelay: 6 },
  // Flickering consciousness between Blackout 1 & 2
  { frame: 348, strength: 0.98, dubDelay: 5 },
  { frame: 365, strength: 1.0, dubDelay: 5 },
  // Two slow heavy beats inside Blackout 2 (frames 374..413)
  { frame: 385, strength: 0.95, dubDelay: 6 },
  { frame: 404, strength: 0.88, dubDelay: 7 },
  // Last dim fragile flicker between Blackout 2 & 3
  { frame: 424, strength: 0.90, dubDelay: 6 },
  // Final slowing, fading beats inside total darkness before stopping completely
  { frame: 454, strength: 0.72, dubDelay: 8 },
  { frame: 482, strength: 0.44, dubDelay: 9 },
  { frame: 514, strength: 0.22, dubDelay: 10, single: true },
];

// Involuntary diaphragm spasms / dry airless heaves (frame index & intensity)
export const BREATHLESS_SPASMS: ReadonlyArray<{ frame: number; strength: number }> = [
  { frame: 185, strength: 0.70 },
  { frame: 265, strength: 0.88 },
  { frame: 356, strength: 0.96 },
  { frame: 428, strength: 1.0 },
];

interface BubbleSpec {
  spawnU: number;
  lifeU: number;
  baseX: number;
  driftX: number;
  wobbleFreq: number;
  wobblePhase: number;
  radius: number;
  bright: number;
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getBlackoutAmount(u: number): number {
  let b = 0;
  for (let i = 0; i < BREATHLESS_BLACKOUTS.length; i++) {
    const w = BREATHLESS_BLACKOUTS[i];
    if (u <= w.start || u >= w.end) continue;
    let v: number;
    if (u < w.holdStart) {
      v = smoothstep(w.start, w.holdStart, u);
    } else if (u <= w.holdEnd) {
      v = 1.0;
    } else {
      v = 1 - smoothstep(w.holdEnd, w.end, u);
    }
    if (v > b) b = v;
  }
  return b;
}

// Deterministic rising air bubbles: steady stream of escaping breath early (0.00..0.22),
// then nothing — except a few tiny desperate micro-bubbles jolted loose during spasms,
// plus rushing surface foam during the ragged gasp (0.898..0.958).
const BUBBLES: readonly BubbleSpec[] = (() => {
  const list: BubbleSpec[] = [];

  // 1. Your last air escaping upward (0.00..0.22)
  for (let i = 0; i < 32; i++) {
    const r0 = hash1(i * 3.1 + 1.7);
    const r1 = hash1(i * 7.3 + 5.2);
    const r2 = hash1(i * 11.9 + 9.4);
    const r3 = hash1(i * 17.7 + 2.1);
    list.push({
      spawnU: -0.05 + (i / 32) * 0.23 + (r0 - 0.5) * 0.02,
      lifeU: 0.13 + r1 * 0.11,
      baseX: (r2 - 0.5) * 0.34,
      driftX: (r3 - 0.5) * 0.18,
      wobbleFreq: 7 + r0 * 9,
      wobblePhase: r1 * TAU,
      radius: 0.015 + r3 * 0.032,
      bright: 0.72 + r2 * 0.28,
    });
  }

  // 2. Desperate tiny micro-bubbles shaken loose by diaphragm spasms
  BREATHLESS_SPASMS.forEach((sp, sIdx) => {
    const su = sp.frame / BR_ACTIVE_FRAMES;
    const count = sIdx >= 2 ? 3 : 4;
    for (let k = 0; k < count; k++) {
      const r0 = hash1(100 + sIdx * 19 + k * 4.7);
      const r1 = hash1(200 + sIdx * 23 + k * 6.1);
      list.push({
        spawnU: su + k * 0.004,
        lifeU: 0.08 + r0 * 0.045,
        baseX: (r1 - 0.5) * 0.18,
        driftX: (r0 - 0.5) * 0.09,
        wobbleFreq: 11 + r1 * 7,
        wobblePhase: r0 * TAU,
        radius: 0.011 + r1 * 0.013,
        bright: 0.60 + r0 * 0.25,
      });
    }
  });

  return list;
})();

/**
 * Computes combined heartbeat double-pulse intensity (0..1) at exact fractional frame.
 */
function getHeartbeatPulse(frameIdx: number): number {
  let pulse = 0;
  for (let i = 0; i < BREATHLESS_HEARTBEATS.length; i++) {
    const hb = BREATHLESS_HEARTBEATS[i];
    const dt1 = frameIdx - hb.frame;
    if (dt1 >= -1.5 && dt1 < 16) {
      // Sharp systolic lub
      const lub = dt1 < 0 ? Math.exp(-(dt1 * dt1) * 1.4) : Math.exp(-dt1 * 0.42);
      // Secondary diastolic dub
      const dt2 = dt1 - hb.dubDelay;
      const dub = dt2 < 0 ? Math.exp(-(dt2 * dt2) * 1.6) * 0.65 : Math.exp(-dt2 * 0.36) * 0.65;
      const v = Math.max(lub, dub) * hb.strength;
      if (v > pulse) pulse = v;
    }
  }
  return pulse;
}

/**
 * Computes involuntary diaphragm spasm jolt (0..1) for chest-contraction squeeze & camera shudder.
 */
function getSpasmPulse(frameIdx: number): number {
  let sp = 0;
  for (let i = 0; i < BREATHLESS_SPASMS.length; i++) {
    const s = BREATHLESS_SPASMS[i];
    const dt = frameIdx - s.frame;
    if (dt >= -1 && dt < 22) {
      const env =
        dt < 2.5
          ? smoothstep(-1, 2.5, dt)
          : Math.exp(-(dt - 2.5) * 0.19) * (0.85 + 0.15 * Math.sin((dt - 2.5) * 1.6));
      const v = env * s.strength;
      if (v > sp) sp = v;
    }
  }
  return sp;
}

/**
 * Renders a single 280x126 pure 7-bit ASCII frame of Channel 5 (Breathless / No Air):
 *   0.00..0.24 : Submerged looking straight up at Snell's window of air; your last bubbles escape upward
 *   0.24..0.56 : Sinking deeper as the bright air portal shrinks; first involuntary diaphragm heave & heartbeat start
 *   0.56..0.87 : Acute hypoxia — pulsing tunnel vision squeezes inward on every heartbeat, phosphene snow
 *                glitters at the edges, spasms clench vision down to a needle-thin unreachable speck of surface light
 *   0.88..0.955: Violent desperate surface gasp — blinding cold air & churning foam snap vision open
 *   0.955..1.00: Dark rippling water washes smoothly back over the lens into frame 0
 */
export function renderBreathlessFrame(frameIndex: number): AsciiFrame {
  const idx = ((frameIndex % BR_TOTAL_FRAMES) + BR_TOTAL_FRAMES) % BR_TOTAL_FRAMES;

  const cols = BR_COLS;
  const rows = BR_ROWS;
  const totalCells = cols * rows;
  const chars = new Uint8Array(totalCells);
  const rgb = new Uint8Array(totalCells * 3);
  chars.fill(32);

  // Quiet pitch-black darkness from final blackout through end pause (frames 448..583)
  if (idx >= 448 && idx < 584) {
    return { chars, rgb, cols, rows, phase: 'The Ember', weight: 1 };
  }

  // Smooth continuous fade-in back into frame 0 after the quiet dark pause (frames 584..599)
  const isRestartFadeIn = idx >= 584;
  const u = isRestartFadeIn ? (idx - BR_TOTAL_FRAMES) / BR_ACTIVE_FRAMES : idx / BR_ACTIVE_FRAMES;
  const tSec = isRestartFadeIn ? (idx - BR_TOTAL_FRAMES) / BR_BASE_FPS : idx / BR_BASE_FPS;
  const loopEdgeVis = isRestartFadeIn ? smoothstep(584, 599, idx) : 1.0;

  const aspectPhysical = cols / (rows * CELL_ASPECT);

  // Instant pitch-black void during peak hypoxic blackout moments
  const blackout = isRestartFadeIn ? 0 : getBlackoutAmount(u);
  if (blackout >= 0.985) {
    return { chars, rgb, cols, rows, phase: 'The Ember', weight: 1 };
  }
  const blackoutVis = (1 - blackout) * loopEdgeVis;

  const hbPulse = isRestartFadeIn ? 0 : getHeartbeatPulse(idx);
  const spasm = isRestartFadeIn ? 0 : getSpasmPulse(idx);

  // Continuous inexorable descent 0 -> 1 until final darkness
  const uPos = Math.max(0, u);
  const descent = smoothstep(0.0, 0.84, uPos) * 0.92 + Math.pow(Math.min(1, uPos / 0.84), 2.0) * 0.08;

  // Hypoxia climbs relentlessly from u = 0.20 to 1.0
  const hypoxia = isRestartFadeIn ? 0 : Math.max(0, Math.min(1, smoothstep(0.20, 0.83, uPos)));

  // Snell's window (the unreachable circle of air overhead): shrinks & drifts further away as you sink
  const portalY = 0.14 + descent * 0.24 + spasm * 0.055; // in normalized Y (+Y is UP!)
  const portalX = Math.sin(tSec * 0.55) * 0.045 * (1 - descent * 0.45);
  const portalR = (0.64 - descent * 0.46) * (1 - spasm * 0.11);

  // Pulsing hypoxic tunnel vision radius: closes from wide open (1.85) down to suffocating pinhole (0.14)
  // and squeezes tightly shut on each blackout
  const baseTunnelR = (1.85 - Math.pow(hypoxia, 1.16) * 1.68) * (1 - blackout * 0.78);
  const tunnelR = Math.max(
    0.06,
    baseTunnelR - hbPulse * (0.045 + hypoxia * 0.095) - spasm * 0.085
  );
  const tunnelFeather = 0.26 - hypoxia * 0.15 + hbPulse * 0.03;

  // Involuntary chest-heave camera shudder & subtle sinking sway
  const shakeX =
    Math.sin(tSec * 0.9) * 0.018 +
    spasm * Math.sin(idx * 2.9) * 0.036 +
    hbPulse * Math.sin(idx * 1.7) * 0.008 * hypoxia;
  const shakeY =
    Math.cos(tSec * 0.72) * 0.015 -
    spasm * 0.048 +
    hbPulse * 0.012 * hypoxia;

  // Pre-evaluate active bubbles for this frame (fast small array <= 18 active)
  const activeBubbles: Array<{ x: number; y: number; r: number; bright: number }> = [];
  for (let b = 0; b < BUBBLES.length; b++) {
    const spec = BUBBLES[b];
    const age = (u - spec.spawnU) / spec.lifeU;
    if (age <= 0 || age >= 1) continue;
    // Escaping breath rises from bottom center (-1.05) toward the shrinking Snell's window overhead
    const riseEase = Math.pow(age, 0.82);
    const bx =
      spec.baseX * (1 - riseEase * 0.52) +
      portalX * riseEase +
      Math.sin(age * spec.wobbleFreq + spec.wobblePhase) * (0.045 * (1 - riseEase * 0.5)) +
      spec.driftX * riseEase;
    const by = -1.08 + riseEase * (1.08 + portalY + portalR * 0.15);
    const br = spec.radius * (1.0 - riseEase * 0.64) * (1 - descent * 0.25);
    const fade = smoothstep(0, 0.08, age) * (1 - smoothstep(0.84, 1.0, age));
    if (br > 0.005 && fade > 0.05) {
      activeBubbles.push({ x: bx, y: by, r: br, bright: spec.bright * fade });
    }
  }

  for (let row = 0; row < rows; row++) {
    const nyRaw = 1 - ((row + 0.5) / rows) * 2; // +1 top, -1 bottom
    const ny = nyRaw + shakeY;
    const rowOff = row * cols;

    for (let col = 0; col < cols; col++) {
      const nxRaw = (((col + 0.5) / cols) * 2 - 1) * aspectPhysical;
      const nx = nxRaw + shakeX;

      // Distance from center of viewer's collapsing tunnel vision (centered slightly toward Snell's window)
      const tvX = nxRaw * 0.92;
      const tvY = (nyRaw - portalY * 0.35) * 1.08;
      const tvDist = Math.sqrt(tvX * tvX + tvY * tvY);

      // Compute Snell's window coordinates
      const dx = nx - portalX;
      const dy = ny - portalY;
      const distP = Math.sqrt(dx * dx + dy * dy);
      const angP = Math.atan2(dy, dx);

      // Multi-frequency undulating water surface ripples warping the air portal
      const wave1 = Math.sin(angP * 5.0 + tSec * 2.1 + distP * 6.5);
      const wave2 = Math.cos(angP * 8.0 - tSec * 1.65 + nx * 5.2);
      const wave3 = Math.sin(nx * 7.8 - ny * 6.2 + tSec * 2.6);
      const ripple = (wave1 * 0.45 + wave2 * 0.35 + wave3 * 0.20) * (0.045 + (1 - descent) * 0.025);
      const effPortalR = portalR + ripple;

      // Base deep underwater ambient color (true midnight abyss so Snell's window, ripples & bubbles pop)
      const depthFade = 1 - descent * 0.72;
      let rr = 0.005 * depthFade;
      let gg = 0.022 * depthFade;
      let bb = 0.036 * depthFade;
      let isRipple = false;
      let isBubble = false;
      let isSpark = false;

      // 1. Snell's Window — the shimmering bright portal of sky & air overhead
      if (distP < effPortalR * 1.18) {
        const inside = 1 - smoothstep(effPortalR * 0.72, effPortalR * 1.08, distP);
        // Rippling bright surface caustics across the water ceiling
        const causticA = 0.5 + 0.5 * Math.sin(nx * 14.0 + Math.sin(ny * 10.0 + tSec * 2.3) * 1.8 + tSec * 1.8);
        const causticB = 0.5 + 0.5 * Math.cos(ny * 13.0 - Math.cos(nx * 11.0 - tSec * 1.9) * 1.6 - tSec * 1.4);
        const surfaceShimmer = Math.pow(causticA * 0.55 + causticB * 0.45, 1.35);

        // Bright pale daylight center, cooler turquoise-silver around the refracted rim
        const coreRatio = Math.max(0, 1 - distP / Math.max(0.08, effPortalR));
        const skyBright = (0.48 + 0.56 * coreRatio + 0.44 * surfaceShimmer) * (1 - descent * 0.52);

        rr += inside * skyBright * (0.52 + 0.44 * coreRatio);
        gg += inside * skyBright * (0.86 + 0.14 * coreRatio);
        bb += inside * skyBright * (0.98);

        // Refracted luminous turquoise wave rim right at the critical angle boundary
        const rimBand = Math.exp(-Math.pow((distP - effPortalR * 0.96) / (0.042 + portalR * 0.08), 2));
        if (rimBand > 0.15) {
          const rimBright = rimBand * (0.45 + 0.55 * (0.5 + 0.5 * wave3)) * (1 - descent * 0.48);
          rr += rimBright * 0.24;
          gg += rimBright * 0.76;
          bb += rimBright * 0.88;
          isRipple = true;
        }
      } else {
        // 2. Dark Total Internal Reflection under-surface ripples outside Snell's window
        const darkWave =
          0.5 +
          0.5 *
            Math.sin(nx * 8.5 + wave1 * 1.4 + tSec * 1.35) *
            Math.cos(ny * 6.5 - tSec * 1.1 + wave2 * 0.9);
        const distFall = Math.exp(-Math.max(0, distP - effPortalR) * 1.75);
        const underSurface = Math.pow(darkWave, 2.4) * distFall * (0.28 - descent * 0.17);
        if (underSurface > 0.015) {
          rr += underSurface * 0.18;
          gg += underSurface * 0.62;
          bb += underSurface * 0.76;
          isRipple = true;
        }
      }

      // 3. Piercing Volumetric God-Rays (light shafts descending from the air portal)
      if (distP > effPortalR * 0.45 && distP < 1.85) {
        const rayPhase = angP * 7.0 + Math.sin(tSec * 0.85 + angP * 2.0) * 0.65;
        const rayBeam = Math.pow(0.5 + 0.5 * Math.sin(rayPhase), 5.0);
        const raySecondary = Math.pow(0.5 + 0.5 * Math.cos(angP * 11.0 - tSec * 0.55), 6.0);
        const shafts = (rayBeam * 0.72 + raySecondary * 0.40) * Math.exp(-Math.max(0, distP - effPortalR * 0.6) * 1.35);
        const shaftVis = shafts * (0.34 - descent * 0.24);
        if (shaftVis > 0.01) {
          rr += shaftVis * 0.32;
          gg += shaftVis * 0.78;
          bb += shaftVis * 0.86;
        }
      }

      // 4. Rising Escaping Air Bubbles (specular silver-cyan rings)
      for (let b = 0; b < activeBubbles.length; b++) {
        const bub = activeBubbles[b];
        const bdx = nx - bub.x;
        const bdy = ny - bub.y;
        const bd2 = bdx * bdx + bdy * bdy;
        const br2 = bub.r * bub.r;
        if (bd2 < br2 * 1.35) {
          const bd = Math.sqrt(bd2) / bub.r;
          const ring = Math.exp(-Math.pow((bd - 0.80) / 0.22, 2));
          const glintDx = bdx / bub.r + 0.34;
          const glintDy = bdy / bub.r - 0.38;
          const glint = Math.exp(-(glintDx * glintDx + glintDy * glintDy) * 6.5);
          const body = bd < 0.85 ? 0.16 * (1 - bd * 0.5) : 0;
          const bLum = (ring * 0.75 + glint * 1.05 + body) * bub.bright;
          if (bLum > 0.04) {
            rr += bLum * 0.72;
            gg += bLum * 0.94;
            bb += bLum * 1.0;
            isBubble = true;
          }
        }
      }

      // 5. Hypoxic Tunnel Vision + Pulsing Arterial Pressure Rim + Phosphene Snow
      if (hypoxia > 0.01) {
        const tunnelMask = 1 - smoothstep(tunnelR - tunnelFeather, tunnelR + tunnelFeather * 0.65, tvDist);
        const chokeFloor = (1 - hypoxia) * 0.18;
        const vis = Math.max(chokeFloor, tunnelMask);

        rr *= vis;
        gg *= vis;
        bb *= vis;

        // Faint bruised arterial crimson-violet throb right along the closing tunnel border on each heartbeat
        const rimDist = Math.abs(tvDist - tunnelR);
        if (rimDist < 0.22 && (hbPulse > 0.05 || spasm > 0.05)) {
          const rimPulse = Math.exp(-(rimDist * rimDist) / 0.014) * hypoxia * (hbPulse * 0.34 + spasm * 0.28);
          rr += rimPulse * 0.82;
          gg += rimPulse * 0.12;
          bb += rimPulse * 0.24;
        }

        // Hypoxic phosphene sparks ("seeing stars" glittering wildly in the darkened periphery)
        if (hypoxia > 0.22 && tvDist > tunnelR * 0.72) {
          const sparkCell = hash2(col * 1.7 + (idx >> 1) * 19.3, row * 2.3 + (idx >> 1) * 7.1);
          const sparkThresh = 0.996 - hypoxia * 0.017 - hbPulse * 0.008 - spasm * 0.010;
          if (sparkCell > sparkThresh) {
            const spMag = (sparkCell - sparkThresh) / (1 - sparkThresh);
            const bandFade = Math.exp(-Math.max(0, tvDist - tunnelR) * 1.45);
            const spLum = spMag * bandFade * hypoxia * (0.45 + 0.55 * hbPulse + 0.35 * spasm);
            if (spLum > 0.06) {
              const warmTint = hash2(col + 3.1, row + idx * 0.7) > 0.65;
              rr += spLum * (warmTint ? 0.95 : 0.72);
              gg += spLum * (warmTint ? 0.32 : 0.76);
              bb += spLum * (warmTint ? 0.42 : 0.96);
              isSpark = true;
            }
          }
        }
      }

      // Apply smooth dimming on blackout moments and loop end pause/fade-in
      if (blackoutVis < 0.999) {
        rr *= blackoutVis;
        gg *= blackoutVis;
        bb *= blackoutVis;
      }

      // Filmic soft clamp + pure 7-bit ASCII glyph mapping
      const lum = rr * 0.28 + gg * 0.58 + bb * 0.14;
      if (lum < 0.038) continue;

      const tmR = rr / (1 + rr * 0.65);
      const tmG = gg / (1 + gg * 0.65);
      const tmB = bb / (1 + bb * 0.65);
      const mappedLum = Math.min(1, tmR * 0.28 + tmG * 0.58 + tmB * 0.14);
      if (mappedLum < 0.04) continue;

      let code: number;
      if (isSpark) {
        const sIdx = Math.min(SPARK_GLYPHS.length - 1, Math.floor(mappedLum * SPARK_GLYPHS.length));
        code = SPARK_GLYPHS.charCodeAt(sIdx);
      } else if (isBubble && mappedLum > 0.18) {
        code = mappedLum > 0.62 ? 79 : mappedLum > 0.38 ? 48 : 111; // 'O' / '0' / 'o'
      } else if (isRipple && mappedLum > 0.09 && mappedLum < 0.46) {
        code = mappedLum > 0.26 ? 126 : mappedLum > 0.16 ? 61 : 45; // '~' / '=' / '-'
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

import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { CELL_ASPECT, type AsciiFrame } from './frameTypes';
import {
  AB_BASE_FPS,
  AB_TOTAL_FRAMES,
  AU_BASE_FPS,
  AU_TOTAL_FRAMES,
  BH_BASE_FPS,
  BH_TOTAL_FRAMES,
  BR_BASE_FPS,
  BR_TOTAL_FRAMES,
  CH1_BASE_FPS,
  CH1_TOTAL_FRAMES,
  FG_BASE_FPS,
  FG_TOTAL_FRAMES,
  SC_BASE_FPS,
  SC_TOTAL_FRAMES,
  SZ_BASE_FPS,
  SZ_TOTAL_FRAMES,
} from './channelMeta';
import { NoirAudioEngine } from './noirAudio';
import { BlackHoleAudioEngine } from './blackHoleAudio';
import { SunCrushAudioEngine } from './sunCrushAudio';
import { FogGlassAudioEngine } from './fogGlassAudio';
import { BreathlessAudioEngine } from './breathlessAudio';
import { ScaleZoomAudioEngine } from './scaleZoomAudio';
import { AbyssAudioEngine } from './abyssAudio';
import { AuroraAudioEngine } from './auroraAudio';
import { CHANNELS } from './channels';
import { computeAutonomicBreath } from './spatialMaster';

const STAGE_BG = '#040508';

const ATLAS_COLS = 16;
const ATLAS_ROWS = 6; // Covers ASCII 32..127 (96 slots)

interface CrispAtlas {
  cellPxW: number;
  cellPxH: number;
  atlasW: number;
  atlasH: number;
  alpha: Uint8Array;
}

/**
 * Rasterizes printable 7-bit ASCII (33..126) into an exact physical-pixel 16x6 tile atlas
 * and applies an unsharp-mask + tight contrast curve on the alpha channel so every stroke snaps cleanly.
 */
function buildCrispGlyphAtlas(cellPxW: number, cellPxH: number): CrispAtlas {
  const atlasW = ATLAS_COLS * cellPxW;
  const atlasH = ATLAS_ROWS * cellPxH;
  // 2x supersampling eliminates uneven sub-pixel hinting on thin punctuation across 1080p & Retina displays
  const ss = 2;
  const ssCellW = cellPxW * ss;
  const ssCellH = cellPxH * ss;
  const ssW = atlasW * ss;
  const ssH = atlasH * ss;

  const canvas = document.createElement('canvas');
  canvas.width = ssW;
  canvas.height = ssH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, ssW, ssH);

  // Semibold 600 sized strictly within each tile so wide glyphs (@, W, %, #) stay open and never bleed into neighbors
  const fontSizePx = Math.min(cellPxW / 0.62, cellPxH * 0.84) * ss;
  ctx.font = `600 ${fontSizePx.toFixed(2)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';

  for (let code = 33; code <= 126; code++) {
    const idx = code - 32;
    const ox = (idx & 15) * ssCellW;
    const oy = (idx >> 4) * ssCellH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, ssCellW, ssCellH);
    ctx.clip();
    ctx.fillText(String.fromCharCode(code), ox + ssCellW * 0.5, oy + ssCellH * 0.52);
    ctx.restore();
  }

  const rgba = ctx.getImageData(0, 0, ssW, ssH).data;
  const raw = new Uint8Array(atlasW * atlasH);
  for (let y = 0; y < atlasH; y++) {
    const dstRow = y * atlasW;
    const srcRow0 = y * 2 * ssW;
    const srcRow1 = (y * 2 + 1) * ssW;
    for (let x = 0; x < atlasW; x++) {
      const sx = x * 2;
      const a00 = rgba[(srcRow0 + sx) * 4 + 3];
      const a10 = rgba[(srcRow0 + sx + 1) * 4 + 3];
      const a01 = rgba[(srcRow1 + sx) * 4 + 3];
      const a11 = rgba[(srcRow1 + sx + 1) * 4 + 3];
      raw[dstRow + x] = (a00 + a10 + a01 + a11 + 2) >> 2;
    }
  }

  // Per-tile subtle unsharp mask + balanced contrast curve: razor-crisp edges without bloating dense glyphs or dropping fine dots
  const alpha = new Uint8Array(atlasW * atlasH);
  for (let code = 33; code <= 126; code++) {
    const idx = code - 32;
    const ox = (idx & 15) * cellPxW;
    const oy = (idx >> 4) * cellPxH;

    for (let y = 0; y < cellPxH; y++) {
      const py = oy + y;
      const rowOff = py * atlasW;
      const yPrev = y > 0 ? py - 1 : py;
      const yNext = y < cellPxH - 1 ? py + 1 : py;

      for (let x = 0; x < cellPxW; x++) {
        const px = ox + x;
        const c = raw[rowOff + px];
        if (c === 0) continue;

        const xPrev = x > 0 ? px - 1 : px;
        const xNext = x < cellPxW - 1 ? px + 1 : px;
        const avg =
          (raw[yPrev * atlasW + px] +
            raw[yNext * atlasW + px] +
            raw[rowOff + xPrev] +
            raw[rowOff + xNext]) *
          0.25;

        const sharp = c + (c - avg) * 0.28;
        if (sharp <= 14) continue;
        const t = Math.min(1, (sharp - 14) / 206);
        alpha[rowOff + px] = Math.round(Math.pow(t, 0.84) * 255);
      }
    }
  }

  return { cellPxW, cellPxH, atlasW, atlasH, alpha };
}

interface WebGLRendererState {
  kind: 'webgl2';
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject | null;
  atlasTex: WebGLTexture;
  cellsTex: WebGLTexture;
  uTargetSize: WebGLUniformLocation | null;
  uPad: WebGLUniformLocation | null;
  uCellSize: WebGLUniformLocation | null;
  uGridSize: WebGLUniformLocation | null;
  uSceneEnergy: WebGLUniformLocation | null;
  uFrameSeed: WebGLUniformLocation | null;
  uBreath: WebGLUniformLocation | null;
  uStillness: WebGLUniformLocation | null;
  drawCounter: number;
  cellRgba: Uint8Array;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  cols: number;
  rows: number;
  cellPxW: number;
  cellPxH: number;
  padXPx: number;
  padYPx: number;
  targetW: number;
  targetH: number;
  fontVersion: number;
}

interface Fallback2DRendererState {
  kind: '2d';
  ctx: CanvasRenderingContext2D;
  atlas: CrispAtlas;
  bgPixels: Uint8ClampedArray;
  imageData: ImageData;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  cols: number;
  rows: number;
  cellPxW: number;
  cellPxH: number;
  padXPx: number;
  padYPx: number;
  targetW: number;
  targetH: number;
  fontVersion: number;
}

type StageRenderer = WebGLRendererState | Fallback2DRendererState;

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uAtlas;
uniform sampler2D uCells;
uniform ivec2 uTargetSize;
uniform ivec2 uPad;
uniform ivec2 uCellSize;
uniform ivec2 uGridSize;
uniform float uSceneEnergy;
uniform float uFrameSeed;
uniform float uBreath;
uniform float uStillness;
out vec4 outColor;

vec3 samplePeakHalo(int nc, int nr, vec2 fCell) {
  if (nc < 0 || nc >= uGridSize.x || nr < 0 || nr >= uGridSize.y) return vec3(0.0);
  vec4 nCell = texelFetch(uCells, ivec2(nc, nr), 0);
  int nCode = int(nCell.a * 255.0 + 0.5);
  if (nCode <= 32 || nCode > 126) return vec3(0.0);
  vec3 nLin = nCell.rgb * nCell.rgb;
  float nLum = dot(nLin, vec3(0.2126, 0.7152, 0.0722));
  float peak = smoothstep(0.55, 0.96, nLum);
  if (peak <= 0.001) return vec3(0.0);
  vec2 diff = (fCell - vec2(float(nc) + 0.5, float(nr) + 0.5)) * vec2(1.0, 1.35);
  return nLin * peak * exp(-dot(diff, diff) * 0.68) * 0.052;
}

void main() {
  int px = int(gl_FragCoord.x);
  int py = uTargetSize.y - 1 - int(gl_FragCoord.y);

  // Subtle 0.1 Hz (4s rise / 6s release) autonomic breath wave (strictly silent on pure obsidian voids)
  float breathSigned = uBreath - 0.5;
  float breathScale = 1.0 + breathSigned * (0.045 + 0.030 * uStillness);

  // Dynamic midnight vignette that collapses cleanly to true obsidian #040508 during blackouts & deep voids
  vec2 uv = vec2(float(px), float(py)) / vec2(uTargetSize);
  vec2 d = (uv - vec2(0.47, 0.42)) * vec2(1.42, 1.32);
  float vig = clamp(1.0 - dot(d, d) * 2.1, 0.0, 1.0);
  vec3 obsidian = vec3(0.0157, 0.0196, 0.0314);
  vec3 midnightLift = vec3(0.0314, 0.0392, 0.0588);
  vec3 bgSrgb = mix(obsidian, midnightLift, clamp(vig * vig * uSceneEnergy * (1.0 + breathSigned * 0.12), 0.0, 1.0));
  vec3 bgLin = bgSrgb * bgSrgb;

  int ox = px - uPad.x;
  int oy = py - uPad.y;
  int gridW = uGridSize.x * uCellSize.x;
  int gridH = uGridSize.y * uCellSize.y;

  if (ox < 0 || oy < 0 || ox >= gridW || oy >= gridH) {
    outColor = vec4(bgSrgb, 1.0);
    return;
  }

  int col = ox / uCellSize.x;
  int row = oy / uCellSize.y;
  vec2 fCell = vec2(float(ox) / float(uCellSize.x), float(oy) / float(uCellSize.y));

  // Subtle optical phosphor halation bleeding exclusively off hot incandescent glyphs in linear light
  vec3 haloLin = vec3(0.0);
  if (uSceneEnergy > 0.001) {
    for (int dy = -1; dy <= 1; dy++) {
      int nr = row + dy;
      if (nr < 0 || nr >= uGridSize.y) continue;
      for (int dx = -1; dx <= 1; dx++) {
        int nc = col + dx;
        if (nc < 0 || nc >= uGridSize.x) continue;
        vec4 nCell = texelFetch(uCells, ivec2(nc, nr), 0);
        int nCode = int(nCell.a * 255.0 + 0.5);
        if (nCode <= 32 || nCode > 126) continue;
        vec3 nLin = nCell.rgb * nCell.rgb;
        float nLum = dot(nLin, vec3(0.2126, 0.7152, 0.0722));
        float hot = smoothstep(0.32, 0.92, nLum);
        if (hot <= 0.001) continue;
        vec2 diff = (fCell - vec2(float(nc) + 0.5, float(nr) + 0.5)) * vec2(1.0, 1.35);
        float w = exp(-dot(diff, diff) * 1.48);
        haloLin += nLin * hot * w * 0.082;
      }
    }
    // 4 outer cardinal +/-2-cell taps strictly for intense incandescent peaks (zero local arrays for universal WebGL2 compatibility)
    haloLin += samplePeakHalo(col - 2, row, fCell);
    haloLin += samplePeakHalo(col + 2, row, fCell);
    haloLin += samplePeakHalo(col, row - 2, fCell);
    haloLin += samplePeakHalo(col, row + 2, fCell);
    haloLin *= 1.0 + breathSigned * (0.10 + 0.05 * uStillness);
  }

  vec3 baseLin = bgLin + haloLin;
  vec3 outLin = baseLin;

  vec4 cell = texelFetch(uCells, ivec2(col, row), 0);
  int code = int(cell.a * 255.0 + 0.5);

  if (code > 32 && code <= 126) {
    int gi = code - 32;
    int tileCol = gi & 15;
    int tileRow = gi >> 4;
    int gx = ox - col * uCellSize.x;
    int gy = oy - row * uCellSize.y;

    float a = texelFetch(uAtlas, ivec2(tileCol * uCellSize.x + gx, tileRow * uCellSize.y + gy), 0).r;
    // Linear-light glyph compositing keeps thin punctuation (stars, rain, sparks) razor-luminous without dark sRGB fringes
    vec3 glyphLin = cell.rgb * cell.rgb + haloLin * 0.30;
    outLin = mix(baseLin, glyphLin, a);
  }

  // Separate lit content from obsidian backdrop so border pixels stay bit-exact #040508 with zero seam
  vec3 litLin = max(vec3(0.0), outLin - bgLin);
  // Soft highlight-preserving shoulder above 0.74 linear: prevents bright colored cores from clipping to flat white
  vec3 toneLit = litLin / (1.0 + max(vec3(0.0), litLin - 0.74) * 0.52);
  // Night-safety: restrain harsh 460-480nm pure-blue melanopsin peaks & soften blinding pure-white glare
  float blueExcess = max(0.0, toneLit.b - max(toneLit.r, toneLit.g) * 0.90);
  toneLit.b -= blueExcess * (0.18 + 0.08 * uStillness);
  vec3 duskWhite = mix(vec3(1.0, 0.985, 0.948), vec3(1.0, 0.974, 0.920), uStillness);
  float breathMul = mix(1.0, breathScale, smoothstep(0.0, 0.04, uSceneEnergy));
  vec3 toneLin = bgLin + toneLit * duskWhite * (0.95 * breathMul);
  vec3 outSrgb = sqrt(clamp(toneLin, 0.0, 1.0));

  // Slow, whisper-quiet cinema grain (updated 3x slower to avoid 30Hz micro-flicker; strictly 0 on pitch-black voids)
  if (uSceneEnergy > 0.002) {
    float gHash = fract(sin(dot(gl_FragCoord.xy + vec2(uFrameSeed * 17.3, uFrameSeed * 31.7), vec2(12.9898, 78.233))) * 43758.5453);
    float luma = dot(outSrgb, vec3(0.299, 0.587, 0.114));
    float quietAmp = 0.010 * (1.0 - 0.35 * uStillness);
    float grain = (gHash - 0.5) * quietAmp * smoothstep(0.0, 0.04, uSceneEnergy) * (0.26 + 0.74 * smoothstep(0.0, 0.30, luma));
    outSrgb = clamp(outSrgb + vec3(grain), 0.0, 1.0);
  }

  outColor = vec4(outSrgb, 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function computeSnappedMetrics(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  cols: number,
  rows: number
) {
  const rawW = Math.max(320, Math.floor(cssWidth * dpr));
  const rawH = Math.max(180, Math.floor(cssHeight * dpr));
  const minPadX = Math.max(6, Math.round(rawW * 0.008));
  const minPadY = Math.max(8, Math.round(rawH * 0.010));
  const maxWByWidth = Math.floor((rawW - minPadX * 2) / cols);
  const maxWByHeight = Math.floor((rawH - minPadY * 2) / (rows * CELL_ASPECT));
  let cellPxW = Math.max(2, Math.min(maxWByWidth, maxWByHeight));
  let cellPxH = Math.max(4, Math.round(cellPxW * CELL_ASPECT));
  while (cellPxW > 2 && rows * cellPxH + minPadY * 2 > rawH) {
    cellPxW -= 1;
    cellPxH = Math.max(4, Math.round(cellPxW * CELL_ASPECT));
  }
  const gridW = cols * cellPxW;
  const gridH = rows * cellPxH;
  const padXPx = Math.max(minPadX, Math.floor((rawW - gridW) / 2));
  const padYPx = Math.max(minPadY, Math.floor((rawH - gridH) / 2));
  const targetW = gridW + padXPx * 2;
  const targetH = gridH + padYPx * 2;
  return { cellPxW, cellPxH, padXPx, padYPx, targetW, targetH };
}

function initWebGL2Renderer(canvas: HTMLCanvasElement): WebGLRendererState | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vao = gl.createVertexArray();
  const atlasTex = gl.createTexture();
  const cellsTex = gl.createTexture();
  if (!atlasTex || !cellsTex) return null;

  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, 'uAtlas'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'uCells'), 1);

  for (const tex of [atlasTex, cellsTex]) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  return {
    kind: 'webgl2',
    gl,
    program,
    vao,
    atlasTex,
    cellsTex,
    uTargetSize: gl.getUniformLocation(program, 'uTargetSize'),
    uPad: gl.getUniformLocation(program, 'uPad'),
    uCellSize: gl.getUniformLocation(program, 'uCellSize'),
    uGridSize: gl.getUniformLocation(program, 'uGridSize'),
    uSceneEnergy: gl.getUniformLocation(program, 'uSceneEnergy'),
    uFrameSeed: gl.getUniformLocation(program, 'uFrameSeed'),
    uBreath: gl.getUniformLocation(program, 'uBreath'),
    uStillness: gl.getUniformLocation(program, 'uStillness'),
    drawCounter: 0,
    cellRgba: new Uint8Array(0),
    cssWidth: 0,
    cssHeight: 0,
    dpr: 0,
    cols: 0,
    rows: 0,
    cellPxW: 0,
    cellPxH: 0,
    padXPx: 0,
    padYPx: 0,
    targetW: 0,
    targetH: 0,
    fontVersion: -1,
  };
}

function buildFallback2DState(
  ctx: CanvasRenderingContext2D,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  cols: number,
  rows: number,
  fontVersion: number
): Fallback2DRendererState {
  const m = computeSnappedMetrics(cssWidth, cssHeight, dpr, cols, rows);
  const atlas = buildCrispGlyphAtlas(m.cellPxW, m.cellPxH);

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = m.targetW;
  bgCanvas.height = m.targetH;
  const bgCtx = bgCanvas.getContext('2d', { alpha: false })!;
  const grad = bgCtx.createRadialGradient(
    m.targetW * 0.47,
    m.targetH * 0.42,
    m.targetW * 0.06,
    m.targetW * 0.5,
    m.targetH * 0.5,
    Math.min(m.targetW, m.targetH) * 0.56
  );
  grad.addColorStop(0, '#090b11');
  grad.addColorStop(1, STAGE_BG);
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, m.targetW, m.targetH);
  const bgPixels = bgCtx.getImageData(0, 0, m.targetW, m.targetH).data;
  const imageData = ctx.createImageData(m.targetW, m.targetH);

  return {
    kind: '2d',
    ctx,
    atlas,
    bgPixels,
    imageData,
    cssWidth,
    cssHeight,
    dpr,
    cols,
    rows,
    ...m,
    fontVersion,
  };
}

function drawAsciiFrameCrisp(
  canvas: HTMLCanvasElement,
  rendererRef: { current: StageRenderer | null },
  frame: AsciiFrame,
  cssWidth: number,
  cssHeight: number,
  fontVersion: number,
  breath: number,
  stillness: number
) {
  if (cssWidth <= 0 || cssHeight <= 0) return;

  // Native Retina / HiDPI 1:1 physical pixels on 2x-3x screens, and 2x supersampled on 1x screens
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
  const { cols, rows, chars, rgb } = frame;

  let renderer = rendererRef.current;
  if (renderer && renderer.kind === 'webgl2' && renderer.gl.isContextLost()) {
    renderer = null;
    rendererRef.current = null;
  }

  if (!renderer) {
    renderer = initWebGL2Renderer(canvas);
    if (!renderer) {
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;
      renderer = buildFallback2DState(ctx, cssWidth, cssHeight, dpr, cols, rows, fontVersion);
    }
    rendererRef.current = renderer;
  }

  if (renderer.kind === 'webgl2') {
    const gl = renderer.gl;
    const needsResize =
      renderer.cssWidth !== cssWidth ||
      renderer.cssHeight !== cssHeight ||
      renderer.dpr !== dpr ||
      renderer.cols !== cols ||
      renderer.rows !== rows ||
      renderer.fontVersion !== fontVersion;

    if (needsResize) {
      const m = computeSnappedMetrics(cssWidth, cssHeight, dpr, cols, rows);
      const gridChanged = renderer.cols !== cols || renderer.rows !== rows;
      const atlasChanged =
        renderer.cellPxW !== m.cellPxW ||
        renderer.cellPxH !== m.cellPxH ||
        renderer.fontVersion !== fontVersion;

      renderer.cssWidth = cssWidth;
      renderer.cssHeight = cssHeight;
      renderer.dpr = dpr;
      renderer.cols = cols;
      renderer.rows = rows;
      renderer.cellPxW = m.cellPxW;
      renderer.cellPxH = m.cellPxH;
      renderer.padXPx = m.padXPx;
      renderer.padYPx = m.padYPx;
      renderer.targetW = m.targetW;
      renderer.targetH = m.targetH;
      renderer.fontVersion = fontVersion;

      if (canvas.width !== m.targetW || canvas.height !== m.targetH) {
        canvas.width = m.targetW;
        canvas.height = m.targetH;
      }
      // Exact 1:1 physical-to-CSS pixel sizing on Retina & clean 2:1 fit on 1x displays
      canvas.style.width = `${m.targetW / dpr}px`;
      canvas.style.height = `${m.targetH / dpr}px`;

      if (atlasChanged) {
        const atlas = buildCrispGlyphAtlas(m.cellPxW, m.cellPxH);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, renderer.atlasTex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.R8,
          atlas.atlasW,
          atlas.atlasH,
          0,
          gl.RED,
          gl.UNSIGNED_BYTE,
          atlas.alpha
        );
      }

      if (gridChanged) {
        renderer.cellRgba = new Uint8Array(cols * rows * 4);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, renderer.cellsTex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          cols,
          rows,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null
        );
      }

      gl.viewport(0, 0, m.targetW, m.targetH);
      gl.useProgram(renderer.program);
      gl.uniform2i(renderer.uTargetSize, m.targetW, m.targetH);
      gl.uniform2i(renderer.uPad, m.padXPx, m.padYPx);
      gl.uniform2i(renderer.uCellSize, m.cellPxW, m.cellPxH);
      gl.uniform2i(renderer.uGridSize, cols, rows);
    }

    const totalCells = cols * rows;
    const out = renderer.cellRgba;
    let litCount = 0;
    for (let i = 0, p = 0, q = 0; i < totalCells; i++, p += 3, q += 4) {
      const code = chars[i];
      if (code > 32 && code <= 126) litCount++;
      out[q] = rgb[p];
      out[q + 1] = rgb[p + 1];
      out[q + 2] = rgb[p + 2];
      out[q + 3] = code;
    }

    const sceneEnergy = Math.min(1, litCount / (totalCells * 0.20));
    renderer.drawCounter = (renderer.drawCounter + 1) % 997;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, renderer.atlasTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, renderer.cellsTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, out);

    gl.useProgram(renderer.program);
    gl.uniform1f(renderer.uSceneEnergy, sceneEnergy);
    gl.uniform1f(renderer.uFrameSeed, Math.floor(renderer.drawCounter / 3));
    gl.uniform1f(renderer.uBreath, breath);
    gl.uniform1f(renderer.uStillness, stillness);
    if (renderer.vao) gl.bindVertexArray(renderer.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return;
  }

  // Automatic 2D Canvas crisp fallback (integer-snapped physical pixels, sharpened atlas, zero haze)
  if (
    renderer.cssWidth !== cssWidth ||
    renderer.cssHeight !== cssHeight ||
    renderer.dpr !== dpr ||
    renderer.cols !== cols ||
    renderer.rows !== rows ||
    renderer.fontVersion !== fontVersion
  ) {
    renderer = buildFallback2DState(renderer.ctx, cssWidth, cssHeight, dpr, cols, rows, fontVersion);
    rendererRef.current = renderer;
  }

  if (canvas.width !== renderer.targetW || canvas.height !== renderer.targetH) {
    canvas.width = renderer.targetW;
    canvas.height = renderer.targetH;
  }
  canvas.style.width = `${renderer.targetW / dpr}px`;
  canvas.style.height = `${renderer.targetH / dpr}px`;

  const { targetW, padXPx, padYPx, cellPxW, cellPxH, atlas, bgPixels, imageData, ctx } = renderer;
  const dst = imageData.data;
  dst.set(bgPixels);
  const atlasAlpha = atlas.alpha;
  const atlasW = atlas.atlasW;

  for (let row = 0; row < rows; row++) {
    const baseY = padYPx + row * cellPxH;
    const rowOff = row * cols;
    for (let col = 0; col < cols; col++) {
      const idx = rowOff + col;
      const code = chars[idx];
      if (code <= 32 || code > 126) continue;

      const p = idx * 3;
      const r = rgb[p];
      const gr = rgb[p + 1];
      const b = rgb[p + 2];

      const gi = code - 32;
      const tileX = (gi & 15) * cellPxW;
      const tileY = (gi >> 4) * cellPxH;
      const baseX = padXPx + col * cellPxW;

      for (let gy = 0; gy < cellPxH; gy++) {
        const aRow = (tileY + gy) * atlasW + tileX;
        const dRow = (baseY + gy) * targetW + baseX;
        for (let gx = 0; gx < cellPxW; gx++) {
          const a = atlasAlpha[aRow + gx];
          if (a === 0) continue;
          const o = (dRow + gx) << 2;
          if (a === 255) {
            dst[o] = r;
            dst[o + 1] = gr;
            dst[o + 2] = b;
          } else {
            const invA = 255 - a;
            dst[o] = (dst[o] * invA + r * a) >> 8;
            dst[o + 1] = (dst[o + 1] * invA + gr * a) >> 8;
            dst[o + 2] = (dst[o + 2] * invA + b * a) >> 8;
          }
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

interface WorkerFrameMessage {
  index: number;
  chars: Uint8Array;
  rgb: Uint8Array;
  cols: number;
  rows: number;
  phase: AsciiFrame['phase'];
  weight: number;
}

interface ChannelAudioAdapter {
  setPlaying: (next: boolean) => void;
  setEnabled: (next: boolean) => void;
  triggerFrame: (frameIndex: number) => void;
  dispose: () => void;
}

interface ChannelRuntimeConfig {
  id: number;
  totalFrames: number;
  baseFps: number;
  useFrameWeight: boolean;
  defaultSoundOn: boolean;
  ariaLabel: string;
  createWorker: () => Worker;
  createAudio: () => ChannelAudioAdapter;
  extraInit?: Record<string, unknown>;
}

const CHANNEL_CONFIGS: Record<number, ChannelRuntimeConfig> = {
  1: {
    id: 1,
    totalFrames: CH1_TOTAL_FRAMES,
    baseFps: CH1_BASE_FPS,
    useFrameWeight: true,
    defaultSoundOn: false,
    ariaLabel:
      'Channel 1: Recursive ASCII animation of a glowing cigarette ember drifting across a rain-slicked midnight boulevard whose swirling smoke sculpts a 1940s noir gentleman in an open brown longjacket and fedora',
    createWorker: () => new Worker(new URL('./asciiWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => {
      const engine = new NoirAudioEngine();
      return {
        setPlaying: (n) => engine.setPlaying(n),
        setEnabled: (n) => engine.setEnabled(n),
        triggerFrame: (idx) => engine.triggerFrame(idx, 1),
        dispose: () => engine.dispose(),
      };
    },
    extraInit: { resolution: 'standard' },
  },
  2: {
    id: 2,
    totalFrames: FG_TOTAL_FRAMES,
    baseFps: FG_BASE_FPS,
    useFrameWeight: false,
    defaultSoundOn: true,
    ariaLabel:
      'Channel 2: Pure 7-bit ASCII animation of a frosted foggy glass screen with a realistic hand knocking from the other side and wiping clear sweeping arcs through the condensation',
    createWorker: () => new Worker(new URL('./fogGlassWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => new FogGlassAudioEngine(),
  },
  3: {
    id: 3,
    totalFrames: SC_TOTAL_FRAMES,
    baseFps: SC_BASE_FPS,
    useFrameWeight: false,
    defaultSoundOn: false,
    ariaLabel:
      'Channel 3: 3D ASCII cosmic cinema animation of a colossal boiling sun gripped by a titanic realistic hand, struggling with white-hot plasma bursting through the clenched fingers until extinguished into pitch-black darkness, before flickering defiantly back to life',
    createWorker: () => new Worker(new URL('./sunCrushWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => new SunCrushAudioEngine(),
  },
  4: {
    id: 4,
    totalFrames: BH_TOTAL_FRAMES,
    baseFps: BH_BASE_FPS,
    useFrameWeight: false,
    defaultSoundOn: false,
    ariaLabel:
      'Channel 4: Real-time 3D Schwarzschild geodesic ASCII animation slowly dragging the viewer into a supermassive black hole past the glowing accretion disk and across the event horizon until trapped light collapses to a single point and everything becomes absolute zero',
    createWorker: () => new Worker(new URL('./blackHoleWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => new BlackHoleAudioEngine(),
  },
  5: {
    id: 5,
    totalFrames: AB_TOTAL_FRAMES,
    baseFps: AB_BASE_FPS,
    useFrameWeight: false,
    defaultSoundOn: false,
    ariaLabel:
      'Channel 5: Pure 7-bit ASCII bioluminescent deep-sea abyss animation of a translucent 3D crown jellyfish pulsing in pitch-black ocean water with glowing electric-cyan radial canals, ruffled lavender oral arms, gossamer trailing tentacles, and startled bioluminescent plankton',
    createWorker: () => new Worker(new URL('./abyssWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => new AbyssAudioEngine(),
  },
  6: {
    id: 6,
    totalFrames: SZ_TOTAL_FRAMES,
    baseFps: SZ_BASE_FPS,
    useFrameWeight: false,
    defaultSoundOn: false,
    ariaLabel:
      'Channel 6: Pure 7-bit ASCII continuous logarithmic zoom plunging from outside the Milky Way spiral galaxy through the Orion-Cygnus Spur, Solar System, Planet Earth, rainforest canopy and river, a sunlit botanical leaf and venation, leaf epidermis and open stoma, a plant cell with cellulose wall and chloroplasts, right-handed B-DNA, a molecular ring, a quantum electron probability cloud, the empty interior of the atom, and into a 12-nucleon Carbon-12 nucleus',
    createWorker: () => new Worker(new URL('./scaleZoomWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => new ScaleZoomAudioEngine(),
  },
  7: {
    id: 7,
    totalFrames: BR_TOTAL_FRAMES,
    baseFps: BR_BASE_FPS,
    useFrameWeight: false,
    defaultSoundOn: false,
    ariaLabel:
      'Channel 7: Pure 7-bit ASCII first-person breathless descent beneath dark water looking up at the shrinking surface of air as your last bubbles escape, diaphragm spasms clench, and heartbeat-pulsing hypoxic tunnel vision closes through three blackouts until the heartbeat slows and fades into stillness and silence',
    createWorker: () => new Worker(new URL('./breathlessWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => new BreathlessAudioEngine(),
  },
  8: {
    id: 8,
    totalFrames: AU_TOTAL_FRAMES,
    baseFps: AU_BASE_FPS,
    useFrameWeight: false,
    defaultSoundOn: false,
    ariaLabel:
      'Channel 8: Pure 7-bit ASCII Aurora Borealis cinema over an Arctic fjord mountain silhouette and glassy glacial lake reflection, featuring three undulating hanging silk auroral curtains in emerald-teal, violet-magenta, and starlit indigo with a solitary shoreline cabin light',
    createWorker: () => new Worker(new URL('./auroraWorker.ts', import.meta.url), { type: 'module' }),
    createAudio: () => new AuroraAudioEngine(),
  },
};

export default function App() {
  const [activeChannelIndex, setActiveChannelIndex] = useState(0);
  const [pendingChannelIndex, setPendingChannelIndex] = useState<number | null>(null);
  const [tuningDip, setTuningDip] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [hasInteractedAudio, setHasInteractedAudio] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [isStill, setIsStill] = useState(false);
  const [tabHidden, setTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );

  const activeChannel = CHANNELS[activeChannelIndex] ?? CHANNELS[0];
  const activeId = activeChannel.id;
  const activeConfig = CHANNEL_CONFIGS[activeId] ?? CHANNEL_CONFIGS[1];

  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<StageRenderer | null>(null);
  const activeWorkersRef = useRef<Worker[]>([]);
  const defaultSoundMutedRef = useRef(false);
  const tuneTimersRef = useRef<number[]>([]);
  const tuneAudioCtxRef = useRef<AudioContext | null>(null);

  // Imperative refs keep 30fps playback & canvas draws completely free of React re-renders
  const stageSizeRef = useRef({ width: 1280, height: 720 });
  const fontVersionRef = useRef(0);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const tabHiddenRef = useRef(tabHidden);
  tabHiddenRef.current = tabHidden;
  const isStillRef = useRef(false);
  const stillnessRef = useRef(0);

  const cachesRef = useRef<Record<number, Array<AsciiFrame | undefined>>>({
    1: new Array(CH1_TOTAL_FRAMES),
    2: new Array(FG_TOTAL_FRAMES),
    3: new Array(SC_TOTAL_FRAMES),
    4: new Array(BH_TOTAL_FRAMES),
    5: new Array(AB_TOTAL_FRAMES),
    6: new Array(SZ_TOTAL_FRAMES),
    7: new Array(BR_TOTAL_FRAMES),
    8: new Array(AU_TOTAL_FRAMES),
  });
  const cachedCountsRef = useRef<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 });
  const cursorsRef = useRef<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 });
  const audioEnginesRef = useRef<Record<number, ChannelAudioAdapter | undefined>>({});

  const drawCurrentFrame = useCallback((channelId: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cache = cachesRef.current[channelId];
    const curIdx = cursorsRef.current[channelId] ?? 0;
    const frame = cache?.[curIdx] ?? cache?.[0];
    if (!frame) return;
    drawAsciiFrameCrisp(
      canvas,
      rendererRef,
      frame,
      stageSizeRef.current.width,
      stageSizeRef.current.height,
      fontVersionRef.current,
      computeAutonomicBreath(performance.now()),
      stillnessRef.current
    );
  }, []);

  const syncAudioEngines = useCallback((channelId: number, enabled: boolean, hidden: boolean) => {
    const shouldPlay = enabled && !hidden;
    if (shouldPlay && !audioEnginesRef.current[channelId]) {
      const cfg = CHANNEL_CONFIGS[channelId];
      if (cfg) audioEnginesRef.current[channelId] = cfg.createAudio();
    }
    for (const ch of CHANNELS) {
      const engine = audioEnginesRef.current[ch.id];
      if (!engine) continue;
      const active = ch.id === channelId && !hidden;
      engine.setPlaying(active);
      engine.setEnabled(active && enabled);
    }
  }, []);

  // Pause workers & audio automatically when the browser tab is hidden to save CPU/battery
  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Measure full-bleed viewport cleanly for crisp Retina ASCII canvas scaling
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = Math.floor(el.clientWidth);
      const h = Math.floor(el.clientHeight);
      if (w > 0 && h > 0 && (stageSizeRef.current.width !== w || stageSizeRef.current.height !== h)) {
        stageSizeRef.current = { width: w, height: h };
        drawCurrentFrame(activeId);
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeId, drawCurrentFrame]);

  // Graceful WebGL context loss & restoration handling
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onLost = (e: Event) => {
      e.preventDefault();
      rendererRef.current = null;
    };
    const onRestored = () => {
      rendererRef.current = null;
      drawCurrentFrame(activeId);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [activeId, drawCurrentFrame]);

  // Explicitly load JetBrains Mono 600 for the canvas atlas and redraw once ready
  useEffect(() => {
    let active = true;
    const fonts = document.fonts;
    if (!fonts) return;
    Promise.all([
      fonts.load('600 16px "JetBrains Mono"').catch(() => []),
      fonts.ready,
    ]).then(() => {
      if (active) {
        fontVersionRef.current += 1;
        drawCurrentFrame(activeId);
      }
    });
    return () => {
      active = false;
    };
  }, [activeId, drawCurrentFrame]);

  // Let the quiet bottom sound invite fade away on its own if the viewer prefers silence
  useEffect(() => {
    if (soundEnabled || hasInteractedAudio) return;
    const timer = window.setTimeout(() => setHintDismissed(true), 6500);
    return () => window.clearTimeout(timer);
  }, [soundEnabled, hasInteractedAudio]);

  // Zero-demand stillness reward: after 6.5s of no input, dissolve controls and settle visual warmth & breath
  useEffect(() => {
    let idleTimer = 0;
    const scheduleStill = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        isStillRef.current = true;
        setIsStill(true);
      }, 6500);
    };
    const onActivity = () => {
      if (isStillRef.current) {
        isStillRef.current = false;
        setIsStill(false);
      }
      scheduleStill();
    };

    scheduleStill();
    window.addEventListener('pointermove', onActivity, { passive: true });
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });
    window.addEventListener('wheel', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener('pointermove', onActivity);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('touchstart', onActivity);
      window.removeEventListener('wheel', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, []);

  // Single active-channel worker pool with bounded memory:
  //   - Evicts inactive channels' frames (keeping frame 0 for instant zero-flash return) to cap RAM
  //   - Renders ahead of cursor off-thread and terminates pool immediately once 100% cached
  useEffect(() => {
    const cfg = CHANNEL_CONFIGS[activeId];
    if (!cfg) return;

    // Release cached frames of inactive channels (retaining frame 0 only) to keep browser RAM bounded
    for (const ch of CHANNELS) {
      if (ch.id === activeId) continue;
      if (cachedCountsRef.current[ch.id] > 1) {
        const oldCache = cachesRef.current[ch.id];
        const frame0 = oldCache?.[0];
        const fresh: Array<AsciiFrame | undefined> = new Array(CHANNEL_CONFIGS[ch.id].totalFrames);
        if (frame0) {
          fresh[0] = frame0;
          cachedCountsRef.current[ch.id] = 1;
        } else {
          cachedCountsRef.current[ch.id] = 0;
        }
        cachesRef.current[ch.id] = fresh;
      }
    }

    const cache = cachesRef.current[activeId];
    if (cache[0]) {
      drawCurrentFrame(activeId);
      setTuningDip(false);
    }

    if (tabHidden || typeof Worker === 'undefined') return;
    if (cachedCountsRef.current[activeId] >= cfg.totalFrames) return;

    const skipIndices: number[] = [];
    for (let i = 0; i < cfg.totalFrames; i++) {
      if (cache[i]) skipIndices.push(i);
    }

    const poolSize = Math.min(3, Math.max(2, (navigator.hardwareConcurrency || 4) - 1));
    const pool: Worker[] = [];
    const startIndex = cursorsRef.current[activeId] ?? 0;

    const terminatePool = () => {
      for (const w of pool) w.terminate();
      if (activeWorkersRef.current === pool) {
        activeWorkersRef.current = [];
      }
    };

    const onMessage = (event: MessageEvent<WorkerFrameMessage>) => {
      const msg = event.data;
      if (!msg) return;
      if (!cache[msg.index]) {
        cachedCountsRef.current[activeId] += 1;
      }
      cache[msg.index] = {
        chars: msg.chars,
        rgb: msg.rgb,
        cols: msg.cols,
        rows: msg.rows,
        phase: msg.phase,
        weight: msg.weight,
      };
      if (msg.index === cursorsRef.current[activeId]) {
        drawCurrentFrame(activeId);
        setTuningDip(false);
      }
      // Free worker memory & threads the instant every frame of this channel is cached!
      if (cachedCountsRef.current[activeId] >= cfg.totalFrames) {
        terminatePool();
      }
    };

    for (let w = 0; w < poolSize; w++) {
      const worker = cfg.createWorker();
      worker.onmessage = onMessage;
      worker.postMessage({
        type: 'init',
        workerId: w,
        workerCount: poolSize,
        skipIndices,
        startIndex,
        ...cfg.extraInit,
      });
      pool.push(worker);
    }

    activeWorkersRef.current = pool;
    for (let offset = 0; offset <= 4; offset++) {
      const idx = (startIndex + offset) % cfg.totalFrames;
      if (!cache[idx]) {
        pool[idx % pool.length]?.postMessage({ type: 'prioritize', index: idx });
      }
    }

    return terminatePool;
  }, [activeId, tabHidden, drawCurrentFrame]);

  // Zero-re-render 30fps playback loop: advances cursor, draws canvas directly, and fires audio cues
  useEffect(() => {
    if (tabHidden) return;
    const cfg = CHANNEL_CONFIGS[activeId];
    if (!cfg) return;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastPrioritized = -1;
    const cache = cachesRef.current[activeId];

    // Trigger current frame's audio cue on channel enter if sound is active
    if (soundEnabledRef.current) {
      audioEnginesRef.current[activeId]?.triggerFrame(cursorsRef.current[activeId] ?? 0);
    }

    const tick = (now: number) => {
      const dt = Math.min(now - lastTime, 120);
      lastTime = now;
      elapsed += dt;

      // Smoothly ease stillness depth (settles over ~12s when idle, releases softly over ~1s on input)
      const stillTarget = isStillRef.current ? 1 : 0;
      const stillRate = stillTarget > stillnessRef.current ? 1 - Math.exp(-dt / 10000) : 1 - Math.exp(-dt / 900);
      stillnessRef.current += (stillTarget - stillnessRef.current) * stillRate;

      const curIdx = cursorsRef.current[activeId] ?? 0;
      const curFrame = cache[curIdx];
      // Wait for frame 0 to arrive before advancing so channel entry never skips frame 0 or flashes stale content
      if (!curFrame) {
        elapsed = 0;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const weight = cfg.useFrameWeight ? curFrame.weight : 1;
      const frameDuration = (1000 / cfg.baseFps) * weight;

      if (elapsed >= frameDuration) {
        const nextIdx = (curIdx + 1) % cfg.totalFrames;
        if (cache[nextIdx]) {
          elapsed -= frameDuration;
          lastPrioritized = -1;
          cursorsRef.current[activeId] = nextIdx;
          drawCurrentFrame(activeId);
          if (soundEnabledRef.current && !tabHiddenRef.current) {
            audioEnginesRef.current[activeId]?.triggerFrame(nextIdx);
          }
        } else if (activeWorkersRef.current.length > 0) {
          elapsed = frameDuration;
          if (lastPrioritized !== nextIdx) {
            lastPrioritized = nextIdx;
            const pool = activeWorkersRef.current;
            for (let look = 0; look < 4; look++) {
              const target = (nextIdx + look) % cfg.totalFrames;
              if (!cache[target]) {
                pool[target % pool.length]?.postMessage({ type: 'prioritize', index: target });
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeId, tabHidden, drawCurrentFrame]);

  // Clean up all procedural Web Audio engines & pending tune timers on unmount
  useEffect(() => {
    return () => {
      for (const id of tuneTimersRef.current) window.clearTimeout(id);
      tuneTimersRef.current = [];
      if (tuneAudioCtxRef.current) {
        void tuneAudioCtxRef.current.close();
        tuneAudioCtxRef.current = null;
      }
      for (const ch of CHANNELS) {
        audioEnginesRef.current[ch.id]?.dispose();
        audioEnginesRef.current[ch.id] = undefined;
      }
    };
  }, []);

  // Velvet-soft, warm low-passed pink air sigh on channel transitions (no percussive click or harsh static)
  const playTuneBrush = useCallback(() => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx = tuneAudioCtxRef.current;
    if (!ctx) {
      ctx = new AudioCtx();
      tuneAudioCtxRef.current = ctx;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const dur = 0.58;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.996 * b0 + w * 0.055;
      b1 = 0.980 * b1 + w * 0.14;
      b2 = 0.920 * b2 + w * 0.25;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2) * 0.48));
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    filter.Q.value = 0.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.016, now + 0.13);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur - 0.01);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }, []);

  // Route audio cleanly to the active (or incoming during tune dip) channel and silence inactive channels or hidden tabs
  const effectiveAudioId = CHANNELS[pendingChannelIndex ?? activeChannelIndex]?.id ?? activeId;
  useEffect(() => {
    syncAudioEngines(effectiveAudioId, soundEnabled, tabHidden);
  }, [effectiveAudioId, soundEnabled, tabHidden, syncAudioEngines]);

  const setSound = useCallback(
    (next: boolean) => {
      setHasInteractedAudio(true);
      setHintDismissed(true);
      setSoundEnabled(next);
      syncAudioEngines(activeId, next, tabHiddenRef.current);
    },
    [activeId, syncAudioEngines]
  );

  const toggleSound = useCallback(() => {
    const next = !soundEnabled;
    if (CHANNEL_CONFIGS[activeId]?.defaultSoundOn) {
      defaultSoundMutedRef.current = !next;
    }
    setSound(next);
  }, [soundEnabled, activeId, setSound]);

  const selectChannel = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= CHANNELS.length) return;
      const currentEffective = pendingChannelIndex ?? activeChannelIndex;
      if (nextIndex === currentEffective) return;

      const nextCh = CHANNELS[nextIndex];
      const nextId = nextCh?.id ?? 1;

      for (const id of tuneTimersRef.current) window.clearTimeout(id);
      tuneTimersRef.current = [];

      // Unlock/route audio synchronously inside the user gesture so browser autoplay policies stay happy
      const autoEnable = Boolean(CHANNEL_CONFIGS[nextId]?.defaultSoundOn && !defaultSoundMutedRef.current);
      const willHaveSound = autoEnable || soundEnabledRef.current;
      if (autoEnable) {
        setHasInteractedAudio(true);
        setHintDismissed(true);
        setSoundEnabled(true);
      }
      if (willHaveSound && !tabHiddenRef.current) {
        playTuneBrush();
      }
      syncAudioEngines(nextId, willHaveSound, tabHiddenRef.current);

      // Smooth ~1.1s velvet cinema cross-dip through #040508 black, always starting the incoming channel from frame 0
      setPendingChannelIndex(nextIndex);
      setTuningDip(true);

      const swapTimer = window.setTimeout(() => {
        cursorsRef.current[nextId] = 0;
        setActiveChannelIndex(nextIndex);
        setPendingChannelIndex(null);

        // Reveal gently if frame 0 is already cached; otherwise onMessage reveals once frame 0 paints
        if (cachesRef.current[nextId]?.[0]) {
          const revealTimer = window.setTimeout(() => {
            setTuningDip(false);
          }, 60);
          tuneTimersRef.current.push(revealTimer);
        }
      }, 420);
      tuneTimersRef.current.push(swapTimer);
    },
    [activeChannelIndex, pendingChannelIndex, playTuneBrush, syncAudioEngines]
  );

  const handleStageClick = useCallback(() => {
    if (activeChannel.hasAudio && !hasInteractedAudio && !soundEnabled) {
      setSound(true);
    }
  }, [activeChannel.hasAudio, hasInteractedAudio, soundEnabled, setSound]);

  // Keyboard shortcuts: M to toggle sound, 1-6 to jump directly to a channel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.key === 'm' || e.key === 'M') && activeChannel.hasAudio) {
        e.preventDefault();
        toggleSound();
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= CHANNELS.length) {
        e.preventDefault();
        selectChannel(num - 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChannel.hasAudio, toggleSound, selectChannel]);

  const canClickStageForSound = activeChannel.hasAudio && !hasInteractedAudio && !soundEnabled;
  const showSoundInvite = canClickStageForSound && !hintDismissed;

  return (
    <main
      ref={stageRef}
      onClick={handleStageClick}
      aria-label={activeConfig.ariaLabel}
      className={`fixed inset-0 bg-[#040508] text-zinc-100 flex items-center justify-center overflow-hidden select-none ${
        canClickStageForSound ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      <canvas
        ref={canvasRef}
        className={`block select-none transition-opacity ${
          tuningDip ? 'opacity-0 duration-500 ease-out' : 'opacity-100 duration-700 ease-in-out'
        }`}
      />

      <header className="pointer-events-none fixed top-3 inset-x-3 sm:top-6 sm:inset-x-6 z-20 flex items-center justify-between gap-2">
        <nav
          aria-label="Channels"
          onClick={(e) => e.stopPropagation()}
          className={`pointer-events-auto inline-flex items-center gap-0.5 sm:gap-1 p-1 rounded-lg border border-white/[0.12] bg-[#040508]/65 backdrop-blur-sm hover:opacity-100 focus-within:opacity-100 transition-opacity duration-1000 ease-in-out min-w-0 overflow-x-auto ${
            isStill ? 'opacity-0' : 'opacity-45'
          }`}
        >
          {CHANNELS.map((ch, idx) => {
            const isActive = idx === (pendingChannelIndex ?? activeChannelIndex);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => selectChannel(idx)}
                aria-pressed={isActive}
                aria-label={ch.label}
                title={`${ch.label} (${ch.id})`}
                className={`inline-flex items-center justify-center min-w-[26px] sm:min-w-[34px] h-[28px] sm:h-[32px] px-1.5 sm:px-2 rounded-md font-mono text-xs font-medium transition-colors duration-300 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-300/80 cursor-pointer ${
                  isActive
                    ? 'bg-white/[0.16] text-zinc-50 border border-white/[0.22]'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                {ch.id}
              </button>
            );
          })}
        </nav>

        {activeChannel.hasAudio && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSound();
            }}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute soundscape' : 'Enable soundscape'}
            title="Toggle sound (M)"
            className={`pointer-events-auto inline-flex items-center justify-center gap-1.5 h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg border backdrop-blur-sm text-xs font-medium transition-all duration-1000 ease-in-out whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300/80 cursor-pointer ${
              soundEnabled
                ? `border-amber-400/30 bg-[#040508]/55 text-amber-200/90 hover:opacity-100 focus-visible:opacity-100 ${
                    isStill ? 'opacity-0' : 'opacity-30'
                  }`
                : `border-white/[0.12] bg-[#040508]/65 text-zinc-300 hover:opacity-100 hover:text-zinc-100 focus-visible:opacity-100 ${
                    isStill ? 'opacity-0' : 'opacity-75'
                  }`
            }`}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span className="hidden sm:inline">Sound On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sound</span>
              </>
            )}
          </button>
        )}
      </header>

      <p
        aria-hidden={!showSoundInvite}
        className={`pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 z-20 text-xs tracking-[0.12em] text-zinc-400/80 transition-opacity duration-1000 whitespace-nowrap ${
          showSoundInvite ? 'opacity-100' : 'opacity-0'
        }`}
      >
        Click anywhere for sound
      </p>
    </main>
  );
}

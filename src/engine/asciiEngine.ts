import type {
  AsciiCell,
  AsciiFrame,
  AsciiRenderSettings,
  CharsetPreset,
  ColorPaletteMode,
} from '../types/ascii';
import { adjustPixelColor, sampleImagePixels } from '../utils/imageProcessing';

/**
 * Density ramps ordered from darkest/sparsest to brightest/densest on a dark (#050508) canvas.
 */
export const CHARSET_RAMPS: Record<CharsetPreset, { label: string; ramp: string }> = {
  detailed: {
    label: 'Detailed (@#W$...)',
    ramp: ' _.,-=+:;cba!?0123456789$W#@',
  },
  classic: {
    label: 'Classic (.:-=+*#%@)',
    ramp: ' .:-=+*#%@',
  },
  minimal: {
    label: 'Minimal ( .·:+*#)',
    ramp: ' .·:+*#',
  },
  blocks: {
    label: 'Halftone (░▒▓█)',
    ramp: ' ░▒▓█',
  },
  poetic: {
    label: 'Poetic (·:*+♡✦✧◈)',
    ramp: ' .·:*+~♡✦✧◈❖',
  },
};

export const PALETTE_MODES: Record<
  ColorPaletteMode,
  { label: string; description: string; swatches: string[] }
> = {
  love: {
    label: 'LOVE',
    description: 'Soft pink, rose, and velvet purple',
    swatches: ['#9d306d', '#ff5ca8', '#f8b4ff'],
  },
  galaxy: {
    label: 'GALAXY',
    description: 'Deep indigo, cyan, violet, and cosmic glow',
    swatches: ['#4338ca', '#7c3aed', '#42e8ff'],
  },
  cyberpunk: {
    label: 'CYBERPUNK',
    description: 'Electric pink and luminous cyan contrast',
    swatches: ['#6d28d9', '#ff4fd8', '#42e8ff'],
  },
  sunset: {
    label: 'SUNSET',
    description: 'Amber, gold, rose, and warm dusk gradients',
    swatches: ['#be3455', '#f97316', '#facc15'],
  },
  dream: {
    label: 'DREAM',
    description: 'Pastel lavender, soft lilac, and blush pink',
    swatches: ['#a78bfa', '#f472b6', '#fbcfe8'],
  },
  matrix: {
    label: 'MATRIX',
    description: 'Phosphor emerald and crisp terminal greens',
    swatches: ['#0d6e35', '#22c55e', '#86efac'],
  },
  'original-rgb': {
    label: 'ORIGINAL',
    description: 'Faithful source photograph colors and skin tones',
    swatches: ['#f4c6a8', '#8c6df0', '#42e8ff'],
  },
  monochrome: {
    label: 'MONOCHROME',
    description: 'Timeless silver-gelatin whites and soft greys',
    swatches: ['#38344c', '#9e97b8', '#f4f2ff'],
  },
};

export function normalizePaletteMode(palette: string): ColorPaletteMode {
  if (palette in PALETTE_MODES) {
    return palette as ColorPaletteMode;
  }
  switch (palette) {
    case 'purple-pink':
    case 'warm-romantic':
      return 'love';
    case 'neon-rgb':
      return 'galaxy';
    default:
      return 'original-rgb';
  }
}

type RGB = [number, number, number];

function lerpColor(a: RGB, b: RGB, t: number): RGB {
  const clamped = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * clamped),
    Math.round(a[1] + (b[1] - a[1]) * clamped),
    Math.round(a[2] + (b[2] - a[2]) * clamped),
  ];
}

function sampleGradient(stops: Array<{ at: number; color: RGB }>, t: number): RGB {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const current = stops[i];
    const next = stops[i + 1];
    if (clamped >= current.at && clamped <= next.at) {
      const localT =
        (clamped - current.at) / Math.max(0.0001, next.at - current.at);
      return lerpColor(current.color, next.color, localT);
    }
  }
  return stops[stops.length - 1].color;
}

const LOVE_STOPS: Array<{ at: number; color: RGB }> = [
  { at: 0, color: [34, 12, 34] },
  { at: 0.34, color: [152, 46, 108] },
  { at: 0.68, color: [244, 104, 174] },
  { at: 0.9, color: [245, 174, 248] },
  { at: 1, color: [255, 236, 248] },
];

const GALAXY_STOPS: Array<{ at: number; color: RGB }> = [
  { at: 0, color: [10, 14, 38] },
  { at: 0.3, color: [67, 56, 202] },
  { at: 0.6, color: [139, 92, 246] },
  { at: 0.86, color: [66, 232, 255] },
  { at: 1, color: [236, 248, 255] },
];

const CYBERPUNK_STOPS: Array<{ at: number; color: RGB }> = [
  { at: 0, color: [12, 14, 30] },
  { at: 0.32, color: [115, 42, 218] },
  { at: 0.64, color: [248, 79, 212] },
  { at: 0.88, color: [66, 232, 255] },
  { at: 1, color: [244, 242, 255] },
];

const SUNSET_STOPS: Array<{ at: number; color: RGB }> = [
  { at: 0, color: [34, 14, 28] },
  { at: 0.3, color: [184, 52, 86] },
  { at: 0.62, color: [244, 118, 42] },
  { at: 0.86, color: [250, 200, 58] },
  { at: 1, color: [255, 242, 218] },
];

const DREAM_STOPS: Array<{ at: number; color: RGB }> = [
  { at: 0, color: [29, 21, 50] },
  { at: 0.34, color: [167, 139, 250] },
  { at: 0.68, color: [244, 114, 182] },
  { at: 0.9, color: [251, 207, 232] },
  { at: 1, color: [252, 245, 255] },
];

const MATRIX_STOPS: Array<{ at: number; color: RGB }> = [
  { at: 0, color: [4, 22, 10] },
  { at: 0.34, color: [16, 110, 54] },
  { at: 0.72, color: [42, 198, 98] },
  { at: 0.92, color: [134, 239, 172] },
  { at: 1, color: [232, 255, 238] },
];

const MONOCHROME_STOPS: Array<{ at: number; color: RGB }> = [
  { at: 0, color: [24, 22, 34] },
  { at: 0.5, color: [152, 145, 180] },
  { at: 1, color: [244, 242, 255] },
];

function applySaturation(rgb: RGB, sat: number): RGB {
  if (Math.abs(sat - 1) < 0.01) return rgb;
  const luma = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return [
    Math.max(0, Math.min(255, Math.round(luma + (rgb[0] - luma) * sat))),
    Math.max(0, Math.min(255, Math.round(luma + (rgb[1] - luma) * sat))),
    Math.max(0, Math.min(255, Math.round(luma + (rgb[2] - luma) * sat))),
  ];
}

function mapColorByPalette(
  r: number,
  g: number,
  b: number,
  lum: number,
  palette: ColorPaletteMode,
  saturation: number
): RGB {
  const mode = normalizePaletteMode(palette);
  let mapped: RGB;
  switch (mode) {
    case 'love':
      mapped = sampleGradient(LOVE_STOPS, lum);
      break;
    case 'galaxy':
      mapped = sampleGradient(GALAXY_STOPS, lum);
      break;
    case 'cyberpunk':
      mapped = sampleGradient(CYBERPUNK_STOPS, lum);
      break;
    case 'sunset':
      mapped = sampleGradient(SUNSET_STOPS, lum);
      break;
    case 'dream':
      mapped = sampleGradient(DREAM_STOPS, lum);
      break;
    case 'matrix':
      mapped = sampleGradient(MATRIX_STOPS, lum);
      break;
    case 'monochrome':
      return sampleGradient(MONOCHROME_STOPS, lum);
    case 'original-rgb':
    default: {
      // Perceptual shadow-floor lift with chroma preservation so dark hair, eyes,
      // and evening clothing retain lifelike texture against #06060b without greying out
      if (lum < 0.02) return [r, g, b];
      const liftFactor = lum < 0.28 ? 1 + (0.28 - lum) * 0.48 : 1;
      const floor = lum > 0.04 && lum < 0.22 ? 6 : 0;
      return [
        Math.min(255, Math.round(r * liftFactor + floor)),
        Math.min(255, Math.round(g * liftFactor + floor)),
        Math.min(255, Math.round(b * liftFactor + floor)),
      ];
    }
  }
  // Gently respect color saturation slider on stylized palettes without oversaturating
  const gentleSat = 0.65 + saturation * 0.32;
  return applySaturation(mapped, gentleSat);
}

export function renderAsciiFrame(
  img: HTMLImageElement,
  settings: AsciiRenderSettings
): AsciiFrame {
  const { data, width, height } = sampleImagePixels(img, settings.columns);
  const ramp = CHARSET_RAMPS[settings.charset]?.ramp || CHARSET_RAMPS.detailed.ramp;
  const maxIndex = ramp.length - 1;

  // First pass: adjusted RGB and perceptual luminance grid for edge-aware detail sharpening
  const total = width * height;
  const adjR = new Uint8Array(total);
  const adjG = new Uint8Array(total);
  const adjB = new Uint8Array(total);
  const rawR = new Uint8Array(total);
  const rawG = new Uint8Array(total);
  const rawB = new Uint8Array(total);
  const baseLum = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const alpha = data[idx + 3] / 255;
    const rr = Math.round(data[idx] * alpha);
    const rg = Math.round(data[idx + 1] * alpha);
    const rb = Math.round(data[idx + 2] * alpha);
    rawR[i] = rr;
    rawG[i] = rg;
    rawB[i] = rb;

    const [ar, ag, ab] = adjustPixelColor(rr, rg, rb, settings);
    adjR[i] = ar;
    adjG[i] = ag;
    adjB[i] = ab;

    let lum = (0.2126 * ar + 0.7152 * ag + 0.0722 * ab) / 255;
    if (settings.invert) {
      lum = 1 - lum;
    }
    baseLum[i] = Math.max(0, Math.min(1, lum));
  }

  // Second pass: subtle unsharp luminance micro-contrast so portraits (eyes, hair, smiles)
  // choose sharper, more expressive glyphs without distorting smooth tonal gradients
  const rows: AsciiCell[][] = [];
  for (let y = 0; y < height; y++) {
    const row: AsciiCell[] = [];
    const yUp = Math.max(0, y - 1);
    const yDn = Math.min(height - 1, y + 1);

    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const xLt = Math.max(0, x - 1);
      const xRt = Math.min(width - 1, x + 1);

      const centerLum = baseLum[i];
      const neighborAvg =
        (baseLum[yUp * width + x] +
          baseLum[yDn * width + x] +
          baseLum[y * width + xLt] +
          baseLum[y * width + xRt]) *
        0.25;

      const detailDelta = centerLum - neighborAvg;
      const enhancedLum = Math.max(
        0,
        Math.min(1, centerLum + detailDelta * 0.42)
      );

      const charIdx = Math.round(enhancedLum * maxIndex);
      const char = ramp[charIdx] ?? ' ';
      const [mr, mg, mb] = mapColorByPalette(
        adjR[i],
        adjG[i],
        adjB[i],
        centerLum,
        settings.palette,
        settings.colorIntensity
      );

      row.push({
        char,
        r: mr,
        g: mg,
        b: mb,
        origR: rawR[i],
        origG: rawG[i],
        origB: rawB[i],
        lum: centerLum,
      });
    }
    rows.push(row);
  }

  const sourceWidth = img.naturalWidth || img.width;
  const sourceHeight = img.naturalHeight || img.height;

  return {
    width,
    height,
    rows,
    aspectRatio: sourceWidth / Math.max(1, sourceHeight),
    sourceWidth,
    sourceHeight,
  };
}

export interface PaintCanvasOptions {
  targetWidth?: number;
  backgroundColor?: string;
  transparentBackground?: boolean;
  charSize?: number;
  glowEnabled?: boolean;
  glowStrength?: number;
  bloom?: number;
  scanlines?: number;
  filmGrain?: number;
  chromaticAberration?: number;
  vignette?: number;
  cosmicBackdrop?: boolean;
  caption?: string;
  pointerLight?: { x: number; y: number; active: boolean } | null;
  ripple?: { x: number; y: number; progress: number } | null;
  timeSec?: number;
  magicBoost?: number;
}

/**
 * Draws the cosmic darkroom backdrop (deep black, cosmic gradient, soft animated light blobs, subtle stars)
 */
export function paintCosmicBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec = 0,
  pointerLight?: { x: number; y: number; active: boolean } | null
): void {
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, width, height);

  // Subtle cosmic diagonal wash
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, 'rgba(28, 14, 52, 0.34)');
  bgGrad.addColorStop(0.5, 'rgba(8, 8, 16, 0.2)');
  bgGrad.addColorStop(1, 'rgba(38, 12, 42, 0.3)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Animated soft light blobs behind the characters
  const driftA = Math.sin(timeSec * 0.45) * 0.06;
  const driftB = Math.cos(timeSec * 0.38) * 0.06;

  const blob1 = ctx.createRadialGradient(
    width * (0.24 + driftA),
    height * (0.28 + driftB),
    0,
    width * (0.24 + driftA),
    height * (0.28 + driftB),
    width * 0.48
  );
  blob1.addColorStop(0, 'rgba(139, 92, 246, 0.14)');
  blob1.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = blob1;
  ctx.fillRect(0, 0, width, height);

  const blob2 = ctx.createRadialGradient(
    width * (0.76 - driftB),
    height * (0.72 + driftA),
    0,
    width * (0.76 - driftB),
    height * (0.72 + driftA),
    width * 0.46
  );
  blob2.addColorStop(0, 'rgba(255, 79, 216, 0.11)');
  blob2.addColorStop(1, 'rgba(255, 79, 216, 0)');
  ctx.fillStyle = blob2;
  ctx.fillRect(0, 0, width, height);

  // Deterministic subtle stars behind artwork
  for (let i = 0; i < 36; i++) {
    const s1 = Math.sin(i * 91.7 + 13.3) * 43758.5453;
    const s2 = Math.sin(i * 47.1 + 79.9) * 29431.1234;
    const fx = s1 - Math.floor(s1);
    const fy = s2 - Math.floor(s2);
    const twinkle = 0.22 + 0.16 * Math.sin(timeSec * 1.4 + i * 1.7);
    ctx.fillStyle = `rgba(244, 242, 255, ${twinkle.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(fx * width, fy * height, (i % 3 === 0 ? 1.25 : 0.75), 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle interactive pointer spotlight behind characters (never moves glyphs)
  if (pointerLight && pointerLight.active) {
    const lx = pointerLight.x * width;
    const ly = pointerLight.y * height;
    const spot = ctx.createRadialGradient(lx, ly, 0, lx, ly, width * 0.34);
    spot.addColorStop(0, 'rgba(255, 130, 226, 0.14)');
    spot.addColorStop(0.45, 'rgba(168, 85, 247, 0.08)');
    spot.addColorStop(1, 'rgba(5, 5, 8, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
  }
}

let cachedNoiseCanvas: HTMLCanvasElement | null = null;
function getGrainPatternCanvas(): HTMLCanvasElement {
  if (cachedNoiseCanvas) return cachedNoiseCanvas;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const gctx = c.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    gctx.putImageData(img, 0, 0);
  }
  cachedNoiseCanvas = c;
  return c;
}

let bloomScratchCanvas: HTMLCanvasElement | null = null;

export function applyPostEffectsToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: {
    bloom?: number;
    scanlines?: number;
    filmGrain?: number;
    vignette?: number;
    transparentBackground?: boolean;
  }
): void {
  const {
    bloom = 0,
    scanlines = 0,
    filmGrain = 0,
    vignette = 0,
    transparentBackground = false,
  } = options;

  // Soft controlled bloom pass (preserves crisp character edges)
  if (bloom > 0.02) {
    if (!bloomScratchCanvas) {
      bloomScratchCanvas = document.createElement('canvas');
    }
    const bw = Math.max(64, Math.round(width * 0.25));
    const bh = Math.max(64, Math.round(height * 0.25));
    if (bloomScratchCanvas.width !== bw || bloomScratchCanvas.height !== bh) {
      bloomScratchCanvas.width = bw;
      bloomScratchCanvas.height = bh;
    }
    const bctx = bloomScratchCanvas.getContext('2d');
    if (bctx) {
      bctx.clearRect(0, 0, bw, bh);
      bctx.drawImage(ctx.canvas, 0, 0, bw, bh);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.42, bloom * 0.46);
      ctx.filter = `blur(${Math.max(4, Math.round(width * 0.008 * bloom))}px)`;
      ctx.drawImage(bloomScratchCanvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
  }

  // Subtle scanlines
  if (scanlines > 0.02) {
    ctx.save();
    ctx.fillStyle = `rgba(5, 5, 10, ${(scanlines * 0.32).toFixed(3)})`;
    const step = 4;
    for (let y = 0; y < height; y += step) {
      ctx.fillRect(0, y, width, 1.5);
    }
    ctx.restore();
  }

  // Subtle organic film grain
  if (filmGrain > 0.02) {
    const grain = getGrainPatternCanvas();
    const pattern = ctx.createPattern(grain, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = Math.min(0.18, filmGrain * 0.16);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // Soft vignette (skip when exporting transparent PNG)
  if (vignette > 0.02 && !transparentBackground) {
    const vGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.34,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    vGrad.addColorStop(0, 'rgba(5, 5, 8, 0)');
    vGrad.addColorStop(1, `rgba(3, 3, 7, ${Math.min(0.82, vignette * 0.82).toFixed(3)})`);
    ctx.save();
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

let neonGlowScratchCanvas: HTMLCanvasElement | null = null;

export function paintAsciiToCanvas(
  canvas: HTMLCanvasElement,
  frame: AsciiFrame,
  options: PaintCanvasOptions = {}
): void {
  const {
    targetWidth = 960,
    backgroundColor = '#050508',
    transparentBackground = false,
    charSize = 1.0,
    glowEnabled = true,
    glowStrength = 0.28,
    bloom = 0.22,
    scanlines = 0,
    filmGrain = 0,
    chromaticAberration = 0,
    vignette = 0.28,
    cosmicBackdrop = false,
    caption,
    pointerLight = null,
    ripple = null,
    timeSec = 0,
    magicBoost = 0,
  } = options;

  const dpr =
    typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const padX = caption ? Math.round(targetWidth * 0.03) : 0;
  const padTop = caption ? Math.round(targetWidth * 0.03) : 0;
  const captionBarHeight = caption ? Math.round(targetWidth * 0.068) : 0;

  const artWidth = targetWidth - padX * 2;
  const cellWidth = artWidth / frame.width;
  const cellHeight = cellWidth / 0.54;
  const artHeight = Math.round(frame.height * cellHeight);
  const totalHeight = artHeight + padTop + captionBarHeight;

  canvas.width = Math.round(targetWidth * dpr);
  canvas.height = Math.round(totalHeight * dpr);
  canvas.style.aspectRatio = `${targetWidth} / ${totalHeight}`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);

  if (transparentBackground) {
    ctx.clearRect(0, 0, targetWidth, totalHeight);
  } else if (cosmicBackdrop) {
    paintCosmicBackdrop(ctx, targetWidth, totalHeight, timeSec, pointerLight);
  } else {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, targetWidth, totalHeight);
  }

  const fontSize = Math.max(5.5, cellHeight * 0.92 * charSize);
  const fontStr = `500 ${fontSize}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
  ctx.font = fontStr;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Controlled neon glow: rendered via a fast quarter-res additive highlight halo
  // so foreground glyphs stay 100% razor-sharp without ctx.shadowBlur overhead
  const effectiveGlow = glowEnabled
    ? Math.min(0.75, glowStrength + magicBoost * 0.32)
    : magicBoost * 0.35;

  let glowCtx: CanvasRenderingContext2D | null = null;
  const glowScale = 0.35;
  if (effectiveGlow > 0.04 && !transparentBackground) {
    if (!neonGlowScratchCanvas) {
      neonGlowScratchCanvas = document.createElement('canvas');
    }
    const gw = Math.max(64, Math.round(targetWidth * glowScale));
    const gh = Math.max(64, Math.round(totalHeight * glowScale));
    if (neonGlowScratchCanvas.width !== gw || neonGlowScratchCanvas.height !== gh) {
      neonGlowScratchCanvas.width = gw;
      neonGlowScratchCanvas.height = gh;
    }
    glowCtx = neonGlowScratchCanvas.getContext('2d');
    if (glowCtx) {
      glowCtx.setTransform(glowScale, 0, 0, glowScale, 0, 0);
      glowCtx.clearRect(0, 0, targetWidth, totalHeight);
      glowCtx.font = fontStr;
      glowCtx.textBaseline = 'top';
      glowCtx.textAlign = 'left';
    }
  }

  const aberrationPx = chromaticAberration > 0.04 ? chromaticAberration * 2.0 : 0;
  const rippleRadius = ripple ? ripple.progress * 0.68 : 0;
  const rippleFade = ripple ? Math.sin(ripple.progress * Math.PI) : 0;

  for (let y = 0; y < frame.height; y++) {
    const row = frame.rows[y];
    const py = padTop + y * cellHeight;
    const ny = y / frame.height;

    for (let x = 0; x < frame.width; x++) {
      const cell = row[x];
      if (cell.char === ' ' || cell.lum < 0.03) continue;

      const px = padX + x * cellWidth;
      const nx = x / frame.width;

      let r = cell.r;
      let g = cell.g;
      let b = cell.b;

      // Subtle mouse spotlight warmth on characters without displacing positions
      if (pointerLight && pointerLight.active) {
        const dist = Math.hypot(nx - pointerLight.x, ny - pointerLight.y);
        if (dist < 0.28) {
          const boost = (1 - dist / 0.28) * 30;
          r = Math.min(255, Math.round(r + boost * 1.08));
          g = Math.min(255, Math.round(g + boost * 0.72));
          b = Math.min(255, Math.round(b + boost * 1.12));
        }
      }

      // Tactile interactive light ripple ring on click/tap
      if (ripple && rippleFade > 0.02) {
        const dist = Math.hypot(nx - ripple.x, ny - ripple.y);
        const ringDelta = Math.abs(dist - rippleRadius);
        if (ringDelta < 0.075) {
          const wave = (1 - ringDelta / 0.075) * rippleFade * 54;
          r = Math.min(255, Math.round(r + wave * 1.1));
          g = Math.min(255, Math.round(g + wave * 0.78));
          b = Math.min(255, Math.round(b + wave * 1.2));
        }
      }

      if (magicBoost > 0.01) {
        const lift = magicBoost * 34 * (0.5 + cell.lum * 0.5);
        r = Math.min(255, Math.round(r + lift));
        g = Math.min(255, Math.round(g + lift * 0.68));
        b = Math.min(255, Math.round(b + lift * 1.1));
      }

      if (aberrationPx > 0.1 && cell.lum > 0.48) {
        ctx.fillStyle = `rgba(255, 79, 216, ${(0.28 * chromaticAberration).toFixed(2)})`;
        ctx.fillText(cell.char, px - aberrationPx, py);
        ctx.fillStyle = `rgba(66, 232, 255, ${(0.28 * chromaticAberration).toFixed(2)})`;
        ctx.fillText(cell.char, px + aberrationPx, py);
      }

      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillText(cell.char, px, py);

      if (glowCtx && cell.lum > 0.5) {
        glowCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        glowCtx.fillText(cell.char, px, py);
      }
    }
  }

  // Composite controlled highlight neon halo behind/around bright characters
  if (glowCtx && neonGlowScratchCanvas && effectiveGlow > 0.04) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.46, effectiveGlow * 0.56);
    ctx.filter = `blur(${Math.max(3, Math.round(fontSize * 0.42))}px)`;
    ctx.drawImage(
      neonGlowScratchCanvas,
      0,
      0,
      ctx.canvas.width,
      ctx.canvas.height
    );
    ctx.restore();
  }

  applyPostEffectsToCanvas(ctx, targetWidth, totalHeight, {
    bloom: Math.min(0.9, bloom + magicBoost * 0.28),
    scanlines,
    filmGrain,
    vignette,
    transparentBackground,
  });

  if (caption && caption.trim()) {
    ctx.fillStyle = 'rgba(244, 242, 255, 0.9)';
    ctx.font = `italic 500 ${Math.max(
      16,
      Math.round(targetWidth * 0.019)
    )}px "Cormorant Garamond", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      caption.trim(),
      targetWidth / 2,
      padTop + artHeight + captionBarHeight * 0.5
    );
  }

  ctx.restore();
}

export function exportAsciiText(frame: AsciiFrame): string {
  return frame.rows.map((row) => row.map((cell) => cell.char).join('')).join('\n');
}

export function exportAsciiPng(
  frame: AsciiFrame,
  settings: AsciiRenderSettings,
  filename = 'our-little-universe.png'
): void {
  const offscreen = document.createElement('canvas');
  paintAsciiToCanvas(offscreen, frame, {
    targetWidth: 1600,
    backgroundColor: '#050508',
    charSize: settings.charSize,
    glowEnabled: settings.glowEnabled,
    glowStrength: settings.glowStrength,
    bloom: settings.bloom,
    scanlines: settings.scanlines,
    filmGrain: settings.filmGrain,
    chromaticAberration: settings.chromaticAberration,
    vignette: settings.vignette,
  });

  const url = offscreen.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

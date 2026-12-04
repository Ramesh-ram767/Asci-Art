import type {
  ArtPaintingStyleId,
  CropAspectPreset,
  PaintingEditState,
} from '../types/expansion';

export interface ArtStyleMeta {
  id: ArtPaintingStyleId;
  label: string;
  tagline: string;
  algorithmNote: string;
  accent: string;
}

export const ART_PAINTING_STYLES: ArtStyleMeta[] = [
  {
    id: 'oil-painting',
    label: 'Oil Painting',
    tagline: 'Rich painterly brush regions & canvas texture',
    algorithmNote:
      'Canvas algorithmic Kuwahara region smoothing + subtle woven impasto texture.',
    accent: '#ff6eb4',
  },
  {
    id: 'watercolor',
    label: 'Watercolor',
    tagline: 'Soft pigment washes & delicate wet edges',
    algorithmNote:
      'Algorithmic pigment diffusion with Sobel wet-edge darkening and paper tooth.',
    accent: '#a855f7',
  },
  {
    id: 'pencil-sketch',
    label: 'Pencil Sketch',
    tagline: 'Hand-drawn graphite contours on paper',
    algorithmNote:
      'Luminance inversion, separable blur, and Color Dodge contour extraction.',
    accent: '#e2dff4',
  },
  {
    id: 'charcoal',
    label: 'Charcoal',
    tagline: 'Dramatic chiaroscuro & expressive grain',
    algorithmNote:
      'Deep tonal threshold curve combined with Sobel edge charcoal strokes.',
    accent: '#b4adc9',
  },
  {
    id: 'vintage',
    label: 'Vintage',
    tagline: 'Warm nostalgic emulsion & soft vignette',
    algorithmNote:
      'Warm channel toning, lifted matte shadows, radial vignette, and fine grain.',
    accent: '#f59e0b',
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    tagline: 'Pastel rose-violet mist & luminous highlights',
    algorithmNote:
      'Soft highlight screen bloom layered with gentle pastel lavender-pink grading.',
    accent: '#f472b6',
  },
  {
    id: 'neon-art',
    label: 'Neon Art',
    tagline: 'Electric pink & cyan glowing edge contours',
    algorithmNote:
      'Sobel gradient edge detection mapped across magenta, violet, and cyan.',
    accent: '#42e8ff',
  },
  {
    id: 'soft-portrait',
    label: 'Soft Portrait',
    tagline: 'Silky skin tones with crisp eye & edge detail',
    algorithmNote:
      'Edge-preserving local smoothing with warm champagne highlight lift.',
    accent: '#fbcfe8',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    tagline: 'Nocturnal indigo shadows & golden highlights',
    algorithmNote:
      'Filmic S-curve contrast with cool shadow / warm highlight split-toning.',
    accent: '#38bdf8',
  },
  {
    id: 'black-and-white',
    label: 'Black & White',
    tagline: 'Archival silver-gelatin monochrome',
    algorithmNote:
      'BT.709 perceptual luminance conversion with balanced darkroom S-curve.',
    accent: '#f4f2ff',
  },
  {
    id: 'original',
    label: 'Original Tone',
    tagline: 'Clean optical edits without stylized filter',
    algorithmNote:
      'Applies only crop, rotate, resize, brightness, contrast, saturation, and sharpness.',
    accent: '#94a3b8',
  },
];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function getAspectRatioValue(
  preset: CropAspectPreset,
  naturalRatio: number
): number {
  switch (preset) {
    case '1:1':
      return 1;
    case '4:3':
      return 4 / 3;
    case '3:4':
      return 3 / 4;
    case '16:9':
      return 16 / 9;
    case 'original':
    default:
      return naturalRatio;
  }
}

export function computeOutputDimensions(
  img: HTMLImageElement,
  state: PaintingEditState,
  maxPreviewDimension?: number
): { width: number; height: number } {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const rotatedW = state.rotateDeg === 90 || state.rotateDeg === 270 ? natH : natW;
  const rotatedH = state.rotateDeg === 90 || state.rotateDeg === 270 ? natW : natH;

  const targetRatio = getAspectRatioValue(
    state.cropAspect,
    rotatedW / Math.max(1, rotatedH)
  );

  let cropW = rotatedW;
  let cropH = rotatedH;
  if (rotatedW / rotatedH > targetRatio) {
    cropW = rotatedH * targetRatio;
  } else {
    cropH = rotatedW / targetRatio;
  }

  let outW = Math.max(32, Math.round((cropW / state.cropZoom) * state.resizeScale));
  let outH = Math.max(32, Math.round((cropH / state.cropZoom) * state.resizeScale));

  if (maxPreviewDimension && Math.max(outW, outH) > maxPreviewDimension) {
    const scale = maxPreviewDimension / Math.max(outW, outH);
    outW = Math.max(32, Math.round(outW * scale));
    outH = Math.max(32, Math.round(outH * scale));
  }

  return { width: outW, height: outH };
}

/**
 * Renders the rotated, cropped, resized base image onto a scratch canvas
 * and extracts raw pixel data for genuine Canvas pixel processing.
 */
function renderBasePixels(
  img: HTMLImageElement,
  state: PaintingEditState,
  maxDimension?: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; width: number; height: number } {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;

  // Step 1: Rotate onto temporary canvas if needed
  const rotCanvas = document.createElement('canvas');
  const swap = state.rotateDeg === 90 || state.rotateDeg === 270;
  rotCanvas.width = swap ? natH : natW;
  rotCanvas.height = swap ? natW : natH;
  const rctx = rotCanvas.getContext('2d');
  if (!rctx) throw new Error('2D canvas context unavailable.');

  rctx.save();
  rctx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
  rctx.rotate((state.rotateDeg * Math.PI) / 180);
  rctx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
  rctx.restore();

  // Step 2: Crop & resize
  const targetRatio = getAspectRatioValue(
    state.cropAspect,
    rotCanvas.width / Math.max(1, rotCanvas.height)
  );

  let baseCropW = rotCanvas.width;
  let baseCropH = rotCanvas.height;
  if (rotCanvas.width / rotCanvas.height > targetRatio) {
    baseCropW = rotCanvas.height * targetRatio;
  } else {
    baseCropH = rotCanvas.width / targetRatio;
  }

  const cropW = baseCropW / Math.max(1, state.cropZoom);
  const cropH = baseCropH / Math.max(1, state.cropZoom);

  const maxShiftX = Math.max(0, (rotCanvas.width - cropW) * 0.5);
  const maxShiftY = Math.max(0, (rotCanvas.height - cropH) * 0.5);
  const sx = Math.max(
    0,
    Math.min(
      rotCanvas.width - cropW,
      (rotCanvas.width - cropW) * 0.5 + state.cropOffsetX * maxShiftX * 2
    )
  );
  const sy = Math.max(
    0,
    Math.min(
      rotCanvas.height - cropH,
      (rotCanvas.height - cropH) * 0.5 + state.cropOffsetY * maxShiftY * 2
    )
  );

  const { width, height } = computeOutputDimensions(img, state, maxDimension);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const octx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!octx) throw new Error('2D canvas context unavailable.');

  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(rotCanvas, sx, sy, cropW, cropH, 0, 0, width, height);

  return { canvas: outCanvas, ctx: octx, width, height };
}

function applyOpticalAdjustments(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  state: PaintingEditState
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const bOffset = state.brightness * 2.55;

  for (let i = 0; i < data.length; i += 4) {
    let r = (data[i] - 128) * state.contrast + 128 + bOffset;
    let g = (data[i + 1] - 128) * state.contrast + 128 + bOffset;
    let b = (data[i + 2] - 128) * state.contrast + 128 + bOffset;

    r = r < 0 ? 0 : r > 255 ? 255 : r;
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    b = b < 0 ? 0 : b > 255 ? 255 : b;

    if (Math.abs(state.saturation - 1) > 0.01) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = luma + (r - luma) * state.saturation;
      g = luma + (g - luma) * state.saturation;
      b = luma + (b - luma) * state.saturation;
    }

    out[i] = clampByte(r);
    out[i + 1] = clampByte(g);
    out[i + 2] = clampByte(b);
    out[i + 3] = data[i + 3];
  }

  // Genuine 3x3 sharpening convolution kernel
  if (state.sharpness > 0.02) {
    const k = state.sharpness * 0.65;
    const src = new Uint8ClampedArray(out);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const up = ((y - 1) * width + x) * 4;
        const dn = ((y + 1) * width + x) * 4;
        const lt = (y * width + (x - 1)) * 4;
        const rt = (y * width + (x + 1)) * 4;

        for (let c = 0; c < 3; c++) {
          const val =
            src[idx + c] * (1 + 4 * k) -
            (src[up + c] + src[dn + c] + src[lt + c] + src[rt + c]) * k;
          out[idx + c] = clampByte(val);
        }
      }
    }
  }

  return out;
}

function boxBlurRGB(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  const temp = new Uint8ClampedArray(src.length);
  const dst = new Uint8ClampedArray(src.length);
  const windowSize = radius * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    for (let dx = -radius; dx <= radius; dx++) {
      const cx = Math.max(0, Math.min(width - 1, dx));
      const i = (y * width + cx) * 4;
      rSum += src[i];
      gSum += src[i + 1];
      bSum += src[i + 2];
    }
    for (let x = 0; x < width; x++) {
      const outIdx = (y * width + x) * 4;
      temp[outIdx] = Math.round(rSum / windowSize);
      temp[outIdx + 1] = Math.round(gSum / windowSize);
      temp[outIdx + 2] = Math.round(bSum / windowSize);
      temp[outIdx + 3] = src[outIdx + 3];

      const addX = Math.min(width - 1, x + radius + 1);
      const subX = Math.max(0, x - radius);
      const addIdx = (y * width + addX) * 4;
      const subIdx = (y * width + subX) * 4;
      rSum += src[addIdx] - src[subIdx];
      gSum += src[addIdx + 1] - src[subIdx + 1];
      bSum += src[addIdx + 2] - src[subIdx + 2];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      const cy = Math.max(0, Math.min(height - 1, dy));
      const i = (cy * width + x) * 4;
      rSum += temp[i];
      gSum += temp[i + 1];
      bSum += temp[i + 2];
    }
    for (let y = 0; y < height; y++) {
      const outIdx = (y * width + x) * 4;
      dst[outIdx] = Math.round(rSum / windowSize);
      dst[outIdx + 1] = Math.round(gSum / windowSize);
      dst[outIdx + 2] = Math.round(bSum / windowSize);
      dst[outIdx + 3] = temp[outIdx + 3];

      const addY = Math.min(height - 1, y + radius + 1);
      const subY = Math.max(0, y - radius);
      const addIdx = (addY * width + x) * 4;
      const subIdx = (subY * width + x) * 4;
      rSum += temp[addIdx] - temp[subIdx];
      gSum += temp[addIdx + 1] - temp[subIdx + 1];
      bSum += temp[addIdx + 2] - temp[subIdx + 2];
    }
  }

  return dst;
}

function computeSobelMagnitude(
  src: Uint8ClampedArray,
  width: number,
  height: number
): Float32Array {
  const lum = new Float32Array(width * height);
  for (let i = 0; i < lum.length; i++) {
    const p = i * 4;
    lum[i] = 0.2126 * src[p] + 0.7152 * src[p + 1] + 0.0722 * src[p + 2];
  }
  const mag = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const tl = lum[(y - 1) * width + (x - 1)];
      const tc = lum[(y - 1) * width + x];
      const tr = lum[(y - 1) * width + (x + 1)];
      const ml = lum[y * width + (x - 1)];
      const mr = lum[y * width + (x + 1)];
      const bl = lum[(y + 1) * width + (x - 1)];
      const bc = lum[(y + 1) * width + x];
      const br = lum[(y + 1) * width + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      mag[y * width + x] = Math.min(255, Math.hypot(gx, gy) * 0.45);
    }
  }
  return mag;
}

/**
 * Fast Kuwahara-like 4-quadrant minimum-variance brushstroke filter for Oil Painting.
 */
function applyKuwaharaOil(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const offsets = [
    [-radius, 0, -radius, 0],
    [0, radius, -radius, 0],
    [-radius, 0, 0, radius],
    [0, radius, 0, radius],
  ];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let bestVar = Infinity;
      let bestR = src[(y * width + x) * 4];
      let bestG = src[(y * width + x) * 4 + 1];
      let bestB = src[(y * width + x) * 4 + 2];

      for (let q = 0; q < 4; q++) {
        const [x0, x1, y0, y1] = offsets[q];
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumL2 = 0;
        let sumL = 0;
        let count = 0;

        for (let dy = y0; dy <= y1; dy++) {
          const py = Math.max(0, Math.min(height - 1, y + dy));
          for (let dx = x0; dx <= x1; dx++) {
            const px = Math.max(0, Math.min(width - 1, x + dx));
            const idx = (py * width + px) * 4;
            const r = src[idx];
            const g = src[idx + 1];
            const b = src[idx + 2];
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            sumR += r;
            sumG += g;
            sumB += b;
            sumL += l;
            sumL2 += l * l;
            count++;
          }
        }

        const meanL = sumL / count;
        const variance = sumL2 / count - meanL * meanL;
        if (variance < bestVar) {
          bestVar = variance;
          bestR = sumR / count;
          bestG = sumG / count;
          bestB = sumB / count;
        }
      }

      const idx = (y * width + x) * 4;
      // Subtle canvas brushstroke micro-weave texture
      const weave =
        (Math.sin(x * 0.9 + y * 0.2) + Math.cos(y * 0.85)) * 3.5;
      out[idx] = clampByte(bestR * 1.03 + weave);
      out[idx + 1] = clampByte(bestG * 1.02 + weave);
      out[idx + 2] = clampByte(bestB * 1.01 + weave);
      out[idx + 3] = src[idx + 3];
    }
  }

  return out;
}

function applyArtisticStyle(
  adjusted: Uint8ClampedArray,
  width: number,
  height: number,
  style: ArtPaintingStyleId,
  strength: number
): Uint8ClampedArray {
  if (style === 'original' || strength <= 0.01) {
    return adjusted;
  }

  let styled = new Uint8ClampedArray(adjusted.length);

  switch (style) {
    case 'oil-painting': {
      const radius = Math.max(2, Math.min(4, Math.round(Math.min(width, height) / 220)));
      styled = applyKuwaharaOil(adjusted, width, height, radius);
      break;
    }

    case 'watercolor': {
      const diffused = boxBlurRGB(adjusted, width, height, 3);
      const edges = computeSobelMagnitude(adjusted, width, height);
      for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        const x = i % width;
        const y = Math.floor(i / width);
        // Quantize pigment subtly + darken wet edges + light paper tooth
        const qR = Math.round(diffused[p] / 14) * 14;
        const qG = Math.round(diffused[p + 1] / 14) * 14;
        const qB = Math.round(diffused[p + 2] / 14) * 14;
        const edgeDark = 1 - Math.min(0.32, (edges[i] / 255) * 0.36);
        const tooth = (Math.sin(x * 1.3) * Math.cos(y * 1.1)) * 5;
        styled[p] = clampByte((diffused[p] * 0.55 + qR * 0.45) * edgeDark + 12 + tooth);
        styled[p + 1] = clampByte((diffused[p + 1] * 0.55 + qG * 0.45) * edgeDark + 10 + tooth);
        styled[p + 2] = clampByte((diffused[p + 2] * 0.55 + qB * 0.45) * edgeDark + 16 + tooth);
        styled[p + 3] = adjusted[p + 3];
      }
      break;
    }

    case 'pencil-sketch': {
      const gray = new Uint8ClampedArray(adjusted.length);
      const inv = new Uint8ClampedArray(adjusted.length);
      for (let i = 0; i < adjusted.length; i += 4) {
        const l = Math.round(
          0.2126 * adjusted[i] + 0.7152 * adjusted[i + 1] + 0.0722 * adjusted[i + 2]
        );
        gray[i] = gray[i + 1] = gray[i + 2] = l;
        gray[i + 3] = adjusted[i + 3];
        inv[i] = inv[i + 1] = inv[i + 2] = 255 - l;
        inv[i + 3] = adjusted[i + 3];
      }
      const blurredInv = boxBlurRGB(inv, width, height, 6);
      for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        const x = i % width;
        const y = Math.floor(i / width);
        const base = gray[p];
        const blend = blurredInv[p];
        const dodge = blend >= 254 ? 255 : Math.min(255, (base * 255) / (255 - blend));
        const hatch = ((x + y) % 5 === 0 ? -7 : 3);
        const paper = clampByte(dodge + hatch);
        // Subtle warm archival paper tint
        styled[p] = clampByte(paper * 0.99);
        styled[p + 1] = clampByte(paper * 0.97);
        styled[p + 2] = clampByte(paper * 0.94);
        styled[p + 3] = adjusted[p + 3];
      }
      break;
    }

    case 'charcoal': {
      const edges = computeSobelMagnitude(adjusted, width, height);
      for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        const x = i % width;
        const y = Math.floor(i / width);
        const l =
          (0.2126 * adjusted[p] + 0.7152 * adjusted[p + 1] + 0.0722 * adjusted[p + 2]) /
          255;
        // High-contrast S-curve + charcoal edge strokes + paper grain
        const contrastL = 1 / (1 + Math.exp(-(l - 0.48) * 6.5));
        const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        const charcoalVal =
          contrastL * 235 - edges[i] * 0.65 + (grain - 0.5) * 18;
        const v = clampByte(charcoalVal);
        styled[p] = v;
        styled[p + 1] = clampByte(v * 0.98);
        styled[p + 2] = clampByte(v * 0.96);
        styled[p + 3] = adjusted[p + 3];
      }
      break;
    }

    case 'vintage': {
      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxR = Math.hypot(cx, cy) || 1;
      for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        const x = i % width;
        const y = Math.floor(i / width);
        const r = adjusted[p];
        const g = adjusted[p + 1];
        const b = adjusted[p + 2];

        const vr = r * 0.42 + g * 0.62 + b * 0.14 + 18;
        const vg = r * 0.32 + g * 0.58 + b * 0.12 + 12;
        const vb = r * 0.22 + g * 0.42 + b * 0.28 + 16;

        const dist = Math.hypot(x - cx, y - cy) / maxR;
        const vignette = 1 - Math.max(0, dist - 0.35) * 0.45;
        const grain = ((Math.sin(x * 91.7 + y * 47.1) * 29431.1) % 1) * 10 - 5;

        styled[p] = clampByte(vr * vignette + grain);
        styled[p + 1] = clampByte(vg * vignette + grain);
        styled[p + 2] = clampByte(vb * vignette + grain);
        styled[p + 3] = adjusted[p + 3];
      }
      break;
    }

    case 'dreamy': {
      const glow = boxBlurRGB(adjusted, width, height, 6);
      for (let i = 0; i < adjusted.length; i += 4) {
        // Screen blend with blurred highlight glow + soft lavender/rose veil
        const sr = 255 - ((255 - adjusted[i]) * (255 - glow[i] * 0.72)) / 255;
        const sg = 255 - ((255 - adjusted[i + 1]) * (255 - glow[i + 1] * 0.66)) / 255;
        const sb = 255 - ((255 - adjusted[i + 2]) * (255 - glow[i + 2] * 0.78)) / 255;

        styled[i] = clampByte(sr * 0.96 + 14);
        styled[i + 1] = clampByte(sg * 0.91 + 6);
        styled[i + 2] = clampByte(sb * 0.98 + 18);
        styled[i + 3] = adjusted[i + 3];
      }
      break;
    }

    case 'neon-art': {
      const edges = computeSobelMagnitude(adjusted, width, height);
      for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        const x = i % width;
        const e = Math.min(1, edges[i] / 135);
        const horizMix = x / Math.max(1, width);

        // Deep nocturnal shadow base + electric pink/violet/cyan neon contours
        const baseR = adjusted[p] * 0.22;
        const baseG = adjusted[p + 1] * 0.16;
        const baseB = adjusted[p + 2] * 0.34;

        const neonR = 255 * (1 - horizMix * 0.65) + 66 * (horizMix * 0.65);
        const neonG = 79 * (1 - horizMix) + 232 * horizMix;
        const neonB = 216 * (1 - horizMix * 0.1) + 255 * (horizMix * 0.2);

        styled[p] = clampByte(baseR + neonR * e * 1.15);
        styled[p + 1] = clampByte(baseG + neonG * e * 1.05);
        styled[p + 2] = clampByte(baseB + neonB * e * 1.2);
        styled[p + 3] = adjusted[p + 3];
      }
      break;
    }

    case 'soft-portrait': {
      const soft = boxBlurRGB(adjusted, width, height, 3);
      const edges = computeSobelMagnitude(adjusted, width, height);
      for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        // Keep sharp detail around eyes/hair edges while smoothing skin gradients
        const edgeWeight = Math.min(1, edges[i] / 90);
        const keepOrig = 0.28 + edgeWeight * 0.68;
        const r = adjusted[p] * keepOrig + soft[p] * (1 - keepOrig);
        const g = adjusted[p + 1] * keepOrig + soft[p + 1] * (1 - keepOrig);
        const b = adjusted[p + 2] * keepOrig + soft[p + 2] * (1 - keepOrig);

        styled[p] = clampByte(r * 1.04 + 6);
        styled[p + 1] = clampByte(g * 1.01 + 3);
        styled[p + 2] = clampByte(b * 0.98 + 2);
        styled[p + 3] = adjusted[p + 3];
      }
      break;
    }

    case 'cinematic': {
      for (let i = 0; i < adjusted.length; i += 4) {
        const r = adjusted[i];
        const g = adjusted[i + 1];
        const b = adjusted[i + 2];
        const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

        // Filmic S-curve + cool indigo/teal shadows & warm golden highlights
        const s = 1 / (1 + Math.exp(-(l - 0.5) * 4.5));
        const toneShift = (s - 0.5) * 18;
        const shadowCool = Math.max(0, 0.5 - l) * 32;
        const hiWarm = Math.max(0, l - 0.5) * 28;

        styled[i] = clampByte(r * 0.96 + hiWarm + toneShift - shadowCool * 0.3);
        styled[i + 1] = clampByte(g * 0.97 + hiWarm * 0.65 + toneShift);
        styled[i + 2] = clampByte(b * 0.98 + shadowCool + toneShift - hiWarm * 0.45);
        styled[i + 3] = adjusted[i + 3];
      }
      break;
    }

    case 'black-and-white': {
      for (let i = 0; i < adjusted.length; i += 4) {
        const l =
          (0.2126 * adjusted[i] +
            0.7152 * adjusted[i + 1] +
            0.0722 * adjusted[i + 2]) /
          255;
        const silver = (1 / (1 + Math.exp(-(l - 0.49) * 4.8))) * 255;
        const v = clampByte(l * 255 * 0.45 + silver * 0.55);
        styled[i] = v;
        styled[i + 1] = v;
        styled[i + 2] = v;
        styled[i + 3] = adjusted[i + 3];
      }
      break;
    }
  }

  if (strength >= 0.99) {
    return styled;
  }

  const blended = new Uint8ClampedArray(adjusted.length);
  for (let i = 0; i < adjusted.length; i += 4) {
    blended[i] = clampByte(adjusted[i] + (styled[i] - adjusted[i]) * strength);
    blended[i + 1] = clampByte(
      adjusted[i + 1] + (styled[i + 1] - adjusted[i + 1]) * strength
    );
    blended[i + 2] = clampByte(
      adjusted[i + 2] + (styled[i + 2] - adjusted[i + 2]) * strength
    );
    blended[i + 3] = adjusted[i + 3];
  }
  return blended;
}

/**
 * Renders both the "Before" (geometrically cropped/rotated/resized) canvas
 * and the "After" (optically adjusted + artistically processed) canvas.
 */
export function renderPaintingCanvases(
  img: HTMLImageElement,
  state: PaintingEditState,
  targetCanvas: HTMLCanvasElement,
  beforeCanvas?: HTMLCanvasElement | null,
  maxDimension = 860
): { width: number; height: number } {
  const { canvas: baseCanvas, ctx: baseCtx, width, height } = renderBasePixels(
    img,
    state,
    maxDimension
  );

  if (beforeCanvas) {
    beforeCanvas.width = width;
    beforeCanvas.height = height;
    const bctx = beforeCanvas.getContext('2d');
    bctx?.drawImage(baseCanvas, 0, 0);
  }

  const rawImageData = baseCtx.getImageData(0, 0, width, height);
  const adjusted = applyOpticalAdjustments(
    rawImageData.data,
    width,
    height,
    state
  );
  const processed = applyArtisticStyle(
    adjusted,
    width,
    height,
    state.style,
    state.filterStrength
  );

  targetCanvas.width = width;
  targetCanvas.height = height;
  const tctx = targetCanvas.getContext('2d');
  if (tctx) {
    tctx.putImageData(new ImageData(new Uint8ClampedArray(processed), width, height), 0, 0);
  }

  return { width, height };
}

export async function renderPaintingToBlob(
  img: HTMLImageElement,
  state: PaintingEditState,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  maxDimension = 2048
): Promise<Blob> {
  const offscreen = document.createElement('canvas');
  renderPaintingCanvases(img, state, offscreen, null, maxDimension);

  const blob = await new Promise<Blob | null>((resolve) =>
    offscreen.toBlob((b) => resolve(b), mimeType, 0.92)
  );
  if (!blob) {
    throw new Error('Failed to encode painted artwork image.');
  }
  return blob;
}

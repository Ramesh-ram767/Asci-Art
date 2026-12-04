import { exportAsciiText, paintAsciiToCanvas } from '../engine/asciiEngine';
import type {
  AsciiFrame,
  AsciiRenderSettings,
  TransitionRevealStyle,
  TransitionSettings,
} from '../types/ascii';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function slugifyFilename(name: string, fallback = 'our-little-universe'): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || fallback;
}

export async function downloadOriginalPhoto(
  sourceBlob: Blob | null,
  sourceUrl: string | null,
  title: string
): Promise<string> {
  let blob = sourceBlob;
  let ext = 'jpg';

  if (blob) {
    if (blob instanceof File && blob.name.includes('.')) {
      ext = blob.name.split('.').pop()?.toLowerCase() || ext;
    } else if (blob.type) {
      const subtype = blob.type.split('/')[1]?.toLowerCase();
      if (subtype === 'png' || subtype === 'webp' || subtype === 'jpeg') {
        ext = subtype === 'jpeg' ? 'jpg' : subtype;
      }
    }
  } else if (sourceUrl) {
    const response = await fetch(sourceUrl);
    if (!response.ok) {
      throw new Error('Could not retrieve original photograph data.');
    }
    blob = await response.blob();
    if (blob.type.includes('png')) ext = 'png';
    else if (blob.type.includes('webp')) ext = 'webp';
  } else {
    throw new Error('No source photograph is loaded.');
  }

  const filename = `${slugifyFilename(title)}-original.${ext}`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export interface PngExportOptions {
  transparentBackground: boolean;
  caption?: string;
}

export async function exportHighResAsciiPng(
  frame: AsciiFrame,
  settings: AsciiRenderSettings,
  title: string,
  options: PngExportOptions = { transparentBackground: false }
): Promise<string> {
  const offscreen = document.createElement('canvas');
  paintAsciiToCanvas(offscreen, frame, {
    targetWidth: 1920,
    backgroundColor: '#050508',
    transparentBackground: options.transparentBackground,
    cosmicBackdrop: !options.transparentBackground,
    charSize: settings.charSize,
    glowEnabled: settings.glowEnabled,
    glowStrength: settings.glowStrength,
    bloom: settings.bloom,
    scanlines: settings.scanlines,
    filmGrain: settings.filmGrain,
    chromaticAberration: settings.chromaticAberration,
    vignette: options.transparentBackground ? 0 : settings.vignette,
    caption: options.caption,
  });

  const blob = await new Promise<Blob | null>((resolve) =>
    offscreen.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('Failed to encode high-resolution PNG.');
  }

  const filename = `${slugifyFilename(title)}-ascii.png`;
  triggerBlobDownload(blob, filename);
  return filename;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportAsciiSvg(
  frame: AsciiFrame,
  settings: AsciiRenderSettings,
  title: string,
  options: PngExportOptions = { transparentBackground: false }
): string {
  const width = 1400;
  const pad = options.caption ? 36 : 20;
  const captionSpace = options.caption ? 52 : 0;
  const artWidth = width - pad * 2;
  const cellW = artWidth / frame.width;
  const cellH = cellW / 0.54;
  const artHeight = Math.round(frame.height * cellH);
  const totalHeight = artHeight + pad * 2 + captionSpace;
  const fontSize = Math.max(6, cellH * 0.9 * settings.charSize);

  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${totalHeight}" width="${width}" height="${totalHeight}">`
  );
  if (!options.transparentBackground) {
    lines.push(`<rect width="100%" height="100%" fill="#050508" />`);
  }
  lines.push(
    `<g font-family="JetBrains Mono, ui-monospace, Menlo, Consolas, monospace" font-size="${fontSize.toFixed(
      2
    )}" font-weight="500" xml:space="preserve">`
  );

  for (let y = 0; y < frame.height; y++) {
    const row = frame.rows[y];
    const py = (pad + y * cellH + fontSize * 0.85).toFixed(2);
    let tspans = '';
    let runText = '';
    let runColor = '';
    let runStartX = 0;

    const flushRun = () => {
      if (!runText) return;
      const px = (pad + runStartX * cellW).toFixed(2);
      tspans += `<tspan x="${px}" fill="${runColor}">${escapeXml(runText)}</tspan>`;
      runText = '';
    };

    for (let x = 0; x < frame.width; x++) {
      const cell = row[x];
      if (cell.char === ' ' || cell.lum < 0.03) {
        flushRun();
        continue;
      }
      const color = `rgb(${cell.r},${cell.g},${cell.b})`;
      if (runText && color === runColor) {
        runText += cell.char;
      } else {
        flushRun();
        runColor = color;
        runStartX = x;
        runText = cell.char;
      }
    }
    flushRun();

    if (tspans) {
      lines.push(`<text y="${py}">${tspans}</text>`);
    }
  }

  lines.push('</g>');

  if (options.caption && options.caption.trim()) {
    lines.push(
      `<text x="${width / 2}" y="${
        pad + artHeight + captionSpace * 0.65
      }" text-anchor="middle" fill="#f4f2ff" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-size="24">${escapeXml(
        options.caption.trim()
      )}</text>`
    );
  }

  lines.push('</svg>');

  const svgBlob = new Blob([lines.join('\n')], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const filename = `${slugifyFilename(title)}-ascii.svg`;
  triggerBlobDownload(svgBlob, filename);
  return filename;
}

export function exportAsciiTxtFile(frame: AsciiFrame, title: string): string {
  const content = exportAsciiText(frame);
  if (!content.trim()) {
    throw new Error('ASCII frame is empty.');
  }
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const filename = `${slugifyFilename(title)}-ascii.txt`;
  triggerBlobDownload(blob, filename);
  return filename;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutSine(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

function computeDelay(
  x: number,
  y: number,
  w: number,
  h: number,
  lum: number,
  style: TransitionRevealStyle
): number {
  switch (style) {
    case 'shadows-first':
      return lum * 0.85;
    case 'radial-bloom':
      return Math.min(1, Math.hypot(x / Math.max(1, w) - 0.5, y / Math.max(1, h) - 0.5) * 1.45);
    case 'scan-sweep':
      return (y / Math.max(1, h)) * 0.85;
    case 'highlights-first':
    default:
      return (1 - lum) * 0.85;
  }
}

export async function recordTransformationWebm(
  image: HTMLImageElement,
  frame: AsciiFrame,
  settings: AsciiRenderSettings,
  transitionSettings: TransitionSettings,
  title: string
): Promise<string> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Animated video export is unavailable in this browser. Please export a high-resolution PNG or SVG instead.'
    );
  }

  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') {
    throw new Error(
      'Canvas stream recording is unavailable in this browser. Please export PNG or SVG instead.'
    );
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mimeType) {
    throw new Error('No supported WebM encoder found in this browser.');
  }

  const targetWidth = 960;
  const cellWidth = targetWidth / frame.width;
  const cellHeight = cellWidth / 0.54;
  const targetHeight = Math.round(frame.height * cellHeight);
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to create offscreen recording canvas.');
  }

  const cells: Array<{
    x: number;
    y: number;
    char: string;
    r: number;
    g: number;
    b: number;
    origR: number;
    origG: number;
    origB: number;
    lum: number;
    driftX: number;
    driftY: number;
    delay: number;
  }> = [];

  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      const c = frame.rows[y][x];
      if (c.char === ' ' || c.lum < 0.03) continue;
      const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const angle = frac * Math.PI * 2;
      const dist = 5 + frac * 12;
      cells.push({
        x,
        y,
        char: c.char,
        r: c.r,
        g: c.g,
        b: c.b,
        origR: c.origR,
        origG: c.origG,
        origB: c.origB,
        lum: c.lum,
        driftX: Math.cos(angle) * dist,
        driftY: Math.sin(angle) * dist - 4,
        delay: computeDelay(
          x,
          y,
          frame.width,
          frame.height,
          c.lum,
          transitionSettings.revealStyle
        ),
      });
    }
  }

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 2_800_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('Recording failed while encoding WebM.'));
  });

  recorder.start(100);

  const fontSize = Math.max(5.5, cellHeight * 0.92 * settings.charSize);
  const fontString = `500 ${fontSize}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
  const durationMs = Math.max(2000, Math.min(4500, transitionSettings.durationSec * 1000));
  const holdMs = 700;
  const totalMs = durationMs + holdMs;

  await new Promise<void>((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      const p = Math.min(1, elapsed / durationMs);

      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, targetWidth, targetHeight);

      if (p < 0.46) {
        const photoAlpha =
          p < 0.18
            ? easeOutCubic(p / 0.18)
            : 1 - easeInOutSine((p - 0.18) / 0.28);
        if (photoAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, photoAlpha));
          ctx.drawImage(image, 0, 0, targetWidth, targetHeight);
          ctx.restore();
        }
      }

      if (p >= 0.16) {
        const particlePresence =
          p < 0.44
            ? easeInOutSine((p - 0.16) / 0.28)
            : p < 0.72
            ? 1 - easeInOutSine((p - 0.44) / 0.28)
            : 0;
        const charFormGlobal = p < 0.42 ? 0 : Math.min(1, (p - 0.42) / 0.36);
        const settleGlobal = p < 0.72 ? 0 : easeOutCubic((p - 0.72) / 0.26);
        const colorBlend = p < 0.7 ? 0 : easeInOutSine((p - 0.7) / 0.28);

        ctx.font = fontString;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';

        for (let i = 0; i < cells.length; i++) {
          const c = cells[i];
          const baseX = c.x * cellWidth;
          const baseY = c.y * cellHeight;
          const driftEnvelope =
            p < 0.44
              ? easeInOutSine((p - 0.16) / 0.28)
              : 1 - easeOutCubic((p - 0.44) / 0.5);
          const curX = baseX + c.driftX * driftEnvelope;
          const curY = baseY + c.driftY * driftEnvelope;
          const r = Math.round(c.origR + (c.r - c.origR) * colorBlend);
          const g = Math.round(c.origG + (c.g - c.origG) * colorBlend);
          const b = Math.round(c.origB + (c.b - c.origB) * colorBlend);

          if (particlePresence > 0.04) {
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(particlePresence * 0.8).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(curX + cellWidth * 0.4, curY + cellHeight * 0.45, Math.max(1, cellWidth * 0.24), 0, Math.PI * 2);
            ctx.fill();
          }

          if (charFormGlobal > 0) {
            const staggered = Math.max(0, Math.min(1, (charFormGlobal - c.delay * 0.55) / 0.45));
            const alpha = Math.max(settleGlobal, easeOutCubic(staggered));
            if (alpha > 0.02) {
              ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
              ctx.fillText(c.char, curX, curY);
            }
          }
        }
      }

      if (elapsed < totalMs) {
        window.requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    window.requestAnimationFrame(step);
  });

  recorder.stop();
  const webmBlob = await stopped;
  stream.getTracks().forEach((t) => t.stop());

  const filename = `${slugifyFilename(title)}-transformation.webm`;
  triggerBlobDownload(webmBlob, filename);
  return filename;
}

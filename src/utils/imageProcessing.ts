import type { AsciiRenderSettings } from '../types/ascii';

export const ACCEPTED_IMAGE_EXTENSIONS = ['JPG', 'JPEG', 'PNG', 'WEBP'];
export const MAX_PHOTO_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per photograph
export const LARGE_PHOTO_PREVIEW_THRESHOLD_BYTES = 1.5 * 1024 * 1024;

export function isSupportedImageFile(file: File): boolean {
  if (file.type) {
    return ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
      file.type.toLowerCase()
    );
  }
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function deriveMemoryTitleFromFilename(fileName: string): string {
  const clean = fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Untitled Memory';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export async function computeFileHash(blob: Blob): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buffer = await blob.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall back to metadata fingerprint if subtle crypto is unavailable
  }
  const file = blob as Partial<File>;
  return `meta:${file.name ?? 'photo'}:${blob.size}:${file.lastModified ?? 0}:${blob.type}`;
}

export function loadImageFromFile(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'Could not decode photograph. Please choose a valid JPG, JPEG, PNG, or WEBP file.'
        )
      );
    };
    img.src = objectUrl;
  });
}

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image source.'));
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | undefined> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob ?? undefined), mimeType, quality);
  });
}

/**
 * Validates that a file is a decodable image, measures its natural dimensions,
 * and generates a lightweight display preview blob for very large files while
 * leaving the original File completely untouched.
 */
export async function inspectAndPreparePhoto(file: File): Promise<{
  width: number;
  height: number;
  previewBlob?: Blob;
}> {
  const img = await loadImageFromFile(file);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  if (width <= 0 || height <= 0) {
    throw new Error('Photograph appears empty or unreadable.');
  }

  const maxSide = Math.max(width, height);
  if (maxSide <= 1280 && file.size <= LARGE_PHOTO_PREVIEW_THRESHOLD_BYTES) {
    return { width, height };
  }

  const scale = Math.min(1, 1280 / maxSide);
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { width, height };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const previewBlob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
  return {
    width,
    height,
    previewBlob: previewBlob && previewBlob.size < file.size ? previewBlob : undefined,
  };
}

/**
 * Downscales very large camera photographs safely while maintaining exact aspect ratio.
 */
export function createCompressedDataUrl(
  img: HTMLImageElement,
  maxDimension = 1440,
  quality = 0.9
): string {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Samples pixels onto a grid calibrated for monospace glyph proportions (~0.54 w/h)
 * so portrait, square, and landscape photographs preserve natural proportions.
 */
export function sampleImagePixels(
  img: HTMLImageElement,
  columns: number,
  glyphAspectRatio = 0.54
): { data: Uint8ClampedArray; width: number; height: number } {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const width = Math.max(32, Math.min(200, Math.round(columns)));
  const height = Math.max(
    18,
    Math.round((srcH / Math.max(1, srcW)) * width * glyphAspectRatio)
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  return {
    data: imageData.data,
    width,
    height,
  };
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function adjustPixelColor(
  r: number,
  g: number,
  b: number,
  settings: Pick<AsciiRenderSettings, 'brightness' | 'contrast' | 'colorIntensity'>
): [number, number, number] {
  const bOffset = settings.brightness * 255;

  let nr = (r - 128) * settings.contrast + 128 + bOffset;
  let ng = (g - 128) * settings.contrast + 128 + bOffset;
  let nb = (b - 128) * settings.contrast + 128 + bOffset;

  nr = Math.max(0, Math.min(255, nr));
  ng = Math.max(0, Math.min(255, ng));
  nb = Math.max(0, Math.min(255, nb));

  if (settings.colorIntensity !== 1) {
    const luma = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
    nr = luma + (nr - luma) * settings.colorIntensity;
    ng = luma + (ng - luma) * settings.colorIntensity;
    nb = luma + (nb - luma) * settings.colorIntensity;
  }

  return [clampByte(nr), clampByte(ng), clampByte(nb)];
}

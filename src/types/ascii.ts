export type ColorPaletteMode =
  | 'love'
  | 'galaxy'
  | 'cyberpunk'
  | 'sunset'
  | 'dream'
  | 'matrix'
  | 'original-rgb'
  | 'monochrome';

export type CharsetPreset =
  | 'detailed'
  | 'classic'
  | 'minimal'
  | 'blocks'
  | 'poetic';

export type TransitionRevealStyle =
  | 'highlights-first'
  | 'shadows-first'
  | 'radial-bloom'
  | 'scan-sweep';

export interface AsciiRenderSettings {
  columns: number;
  charSize: number;
  contrast: number;
  brightness: number;
  colorIntensity: number;
  palette: ColorPaletteMode;
  charset: CharsetPreset;
  glowEnabled: boolean;
  glowStrength: number;
  bloom: number;
  scanlines: number;
  filmGrain: number;
  chromaticAberration: number;
  particleIntensity: number;
  vignette: number;
  invert: boolean;
}

export interface TransitionSettings {
  durationSec: number;
  revealStyle: TransitionRevealStyle;
}

export interface AsciiCell {
  char: string;
  r: number;
  g: number;
  b: number;
  origR: number;
  origG: number;
  origB: number;
  lum: number;
}

export interface AsciiFrame {
  width: number;
  height: number;
  rows: AsciiCell[][];
  aspectRatio: number;
  sourceWidth: number;
  sourceHeight: number;
}

export type MemoryKind = 'photo' | 'ascii';

export interface CoupleMemory {
  id: string;
  kind?: MemoryKind;
  userId?: string;
  storagePath?: string;
  signedUrlExpiresAt?: number;
  title: string;
  caption: string;
  date?: string;
  location?: string;
  /** Legacy alias kept for compatibility with older Studio saves */
  note?: string;
  /**
   * Original uploaded file/blob when loaded locally or fetched via authenticated download.
   */
  originalBlob?: Blob;
  /** Optional downscaled preview blob */
  previewBlob?: Blob;
  /**
   * Private Supabase signed URL or runtime Object URL.
   * Never persisted into localStorage.
   */
  imageSrc: string;
  /** Runtime display URL (signed URL or Object URL) */
  previewSrc?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  fileHash?: string;
  width?: number;
  height?: number;
  settings: AsciiRenderSettings;
  createdAt: number;
  updatedAt?: number;
}

export interface CoupleSession {
  coupleName: string;
  enteredAt: number;
}

export interface PersonalMessage {
  title: string;
  message: string;
  names?: string;
}

export interface RomanticAtmosphereSettings {
  floatingHearts: boolean;
  shootingStars: boolean;
  lightParticles: boolean;
  heartCursor: boolean;
}

export const DEFAULT_ASCII_SETTINGS: AsciiRenderSettings = {
  columns: 100,
  charSize: 1.0,
  contrast: 1.15,
  brightness: 0.03,
  colorIntensity: 1.12,
  palette: 'original-rgb',
  charset: 'detailed',
  glowEnabled: true,
  glowStrength: 0.28,
  bloom: 0.22,
  scanlines: 0.08,
  filmGrain: 0.12,
  chromaticAberration: 0.08,
  particleIntensity: 0.45,
  vignette: 0.32,
  invert: false,
};

export const DEFAULT_TRANSITION_SETTINGS: TransitionSettings = {
  durationSec: 3.4,
  revealStyle: 'highlights-first',
};

export const DEFAULT_PERSONAL_MESSAGE: PersonalMessage = {
  title:
    'Somewhere between a thousand pixels and a million memories, I would still choose you.',
  message:
    'Every frame here holds a quiet moment we lived together—turned into light so it never fades.',
  names: '',
};

export const DEFAULT_ATMOSPHERE_SETTINGS: RomanticAtmosphereSettings = {
  floatingHearts: true,
  shootingStars: true,
  lightParticles: true,
  heartCursor: false,
};

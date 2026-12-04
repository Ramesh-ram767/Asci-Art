export type ArtPaintingStyleId =
  | 'original'
  | 'oil-painting'
  | 'watercolor'
  | 'pencil-sketch'
  | 'charcoal'
  | 'vintage'
  | 'dreamy'
  | 'neon-art'
  | 'soft-portrait'
  | 'cinematic'
  | 'black-and-white';

export type CropAspectPreset = 'original' | '1:1' | '4:3' | '3:4' | '16:9';

export interface PaintingEditState {
  style: ArtPaintingStyleId;
  filterStrength: number; // 0..1
  brightness: number; // -40..40
  contrast: number; // 0.5..1.8
  saturation: number; // 0..2.0
  sharpness: number; // 0..1.0
  rotateDeg: 0 | 90 | 180 | 270;
  cropAspect: CropAspectPreset;
  cropZoom: number; // 1..2.4
  cropOffsetX: number; // -0.5..0.5
  cropOffsetY: number; // -0.5..0.5
  resizeScale: number; // 0.25..1.0
}

export const DEFAULT_PAINTING_STATE: PaintingEditState = {
  style: 'oil-painting',
  filterStrength: 0.85,
  brightness: 0,
  contrast: 1.06,
  saturation: 1.05,
  sharpness: 0.15,
  rotateDeg: 0,
  cropAspect: 'original',
  cropZoom: 1,
  cropOffsetX: 0,
  cropOffsetY: 0,
  resizeScale: 1,
};

export interface SavedArtwork {
  id: string;
  userId: string;
  title: string;
  originalStoragePath: string | null;
  artworkStoragePath: string;
  artStyle: string;
  createdAt: string;
  updatedAt: string;
  signedUrl: string;
  originalSignedUrl?: string;
}

export interface SiteRatingSummary {
  totalRatings: number;
  averageRating: number | null;
}

export interface PrivacyPolicySection {
  heading: string;
  body: string;
}

export interface EditablePrivacyPolicy {
  lastUpdated: string;
  intro: string;
  sections: PrivacyPolicySection[];
}

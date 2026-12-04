export type ReferenceCategory =
  | 'Person'
  | 'Location'
  | 'Clothing'
  | 'Object'
  | 'Inspiration';

export interface ReferencePhotoItem {
  id: string;
  file?: File;
  storagePath?: string;
  previewUrl: string;
  category: ReferenceCategory;
  label: string;
}

export type EngineArtStyle =
  | 'Cinematic Realism'
  | 'Digital Painting'
  | 'Oil Painting'
  | 'Watercolor'
  | 'Romantic Illustration'
  | 'Anime Art'
  | 'Fantasy Art'
  | 'Vintage Photography'
  | 'Storybook Illustration'
  | 'Photorealistic Reconstruction';

export type EngineAspectRatio = '16:9' | '4:3' | '1:1' | '9:16';

export type StoryFormat =
  | 'Short romantic story'
  | 'Detailed cinematic narration'
  | 'First-person memory'
  | 'Third-person storytelling'
  | 'Diary entry'
  | 'Poetic version'
  | 'Conversation between characters';

export interface OptionalSceneDetails {
  location: string;
  timeOfDay: string;
  weather: string;
  season: string;
  clothing: string;
  peopleAndPositions: string;
  facialExpressions: string;
  backgroundObjects: string;
  lighting: string;
  cameraAngle: string;
  artisticStyle: EngineArtStyle;
  mood: string;
}

export const DEFAULT_OPTIONAL_SCENE_DETAILS: OptionalSceneDetails = {
  location: '',
  timeOfDay: '',
  weather: '',
  season: '',
  clothing: '',
  peopleAndPositions: '',
  facialExpressions: '',
  backgroundObjects: '',
  lighting: '',
  cameraAngle: '',
  artisticStyle: 'Cinematic Realism',
  mood: '',
};

export interface SceneCharacterSummary {
  name: string;
  role: string;
  clothing: string;
  expression: string;
  position: string;
}

export interface SceneInterpretationSummary {
  peopleCount: number;
  characters: SceneCharacterSummary[];
  location: string;
  environment: string;
  timeAndLighting: string;
  objects: string[];
  mood: string;
  composition: string;
  artisticStyle: string;
  missingDetails: string[];
  clarificationQuestion: string | null;
}

export interface SceneConversationTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface PaintingQuotaStatus {
  freePaintingsUsed: number;
  freeStoriesUsed: number;
  freePaintingsLimit: number;
  freeStoriesLimit: number;
  activePlanType: 'weekly' | 'monthly' | null;
  subscriptionStartsAt: string | null;
  subscriptionExpiresAt: string | null;
}

export interface PaymentOrderRecord {
  id: string;
  gatewayOrderId: string;
  amount: number;
  currency: string;
  status: string;
  planType: 'weekly' | 'monthly';
  gatewayPaymentId: string | null;
  createdAt: string;
}

export interface PaintedMemoryVersion {
  id: string;
  storagePath: string;
  signedUrl: string;
  label: string;
  createdAt: string;
}

export interface PaintedMemoryRecord {
  id: string;
  userId: string;
  title: string;
  originalPrompt: string;
  sceneSummary: SceneInterpretationSummary | null;
  generatedImagePath: string;
  originalGeneratedPath: string;
  generatedSignedUrl: string;
  originalSignedUrl: string;
  referenceImagePaths: string[];
  versionHistory: PaintedMemoryVersion[];
  story: string | null;
  storyFormat: string | null;
  style: string;
  createdAt: string;
  updatedAt: string;
}

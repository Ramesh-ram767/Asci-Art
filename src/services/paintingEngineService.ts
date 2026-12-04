import {
  requireSupabaseClient,
  SUPABASE_BUCKET,
} from '../lib/supabaseClient';
import type {
  EngineArtStyle,
  EngineAspectRatio,
  OptionalSceneDetails,
  PaintedMemoryRecord,
  PaintedMemoryVersion,
  PaintingQuotaStatus,
  PaymentOrderRecord,
  SceneConversationTurn,
  SceneInterpretationSummary,
  StoryFormat,
} from '../types/paintingEngine';
import {
  formatFileSize,
  isSupportedImageFile,
  loadImageFromFile,
  MAX_PHOTO_FILE_BYTES,
} from '../utils/imageProcessing';

const SIGNED_URL_TTL = 3600;
const PAINTING_ENGINE_FN =
  import.meta.env.VITE_PAINTING_ENGINE_FUNCTION?.trim() || 'clever-responder';

export class PaintingEngineApiError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'PaintingEngineApiError';
    this.code = code;
    this.status = status;
  }
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'reference.jpg'
  );
}

async function getAuthenticatedUser() {
  const supabase = requireSupabaseClient();
  const { data: sessionData, error: sessionErr } =
    await supabase.auth.getSession();
  if (sessionErr || !sessionData.session) {
    throw new Error('Please sign in to use the Painting Engine.');
  }

  let activeSession = sessionData.session;
  const nowSec = Math.floor(Date.now() / 1000);
  if (activeSession.expires_at && activeSession.expires_at - nowSec < 60) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (refreshed.session) {
      activeSession = refreshed.session;
    }
  }

  const { data, error } = await supabase.auth.getUser(activeSession.access_token);
  if (error || !data.user) {
    throw new Error('Unable to verify authenticated session.');
  }
  return { user: data.user, accessToken: activeSession.access_token };
}

async function invokeEdgeFunction<T>(
  fnName: string,
  body: Record<string, unknown>
): Promise<T> {
  const supabase = requireSupabaseClient();
  const { accessToken } = await getAuthenticatedUser();
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
  const publishableKey =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

  if (!supabaseUrl || !publishableKey) {
    throw new PaintingEngineApiError(
      'Supabase environment variables are missing.',
      'ENV_MISSING'
    );
  }

  // Call Edge Function directly with a client timeout slightly above server image timeout
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 70_000);
  let res: Response;
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/${fnName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new PaintingEngineApiError(
        `Request to "${fnName}" timed out. Please try again.`,
        'CLIENT_TIMEOUT',
        504
      );
    }
    if (err instanceof TypeError) {
      throw new PaintingEngineApiError(
        `Unable to reach Supabase Edge Function "${fnName}" (HTTP 404 / CORS preflight blocked because "${fnName}" is not deployed to Supabase yet, or your network/firewall blocked the request). Deploy "supabase/functions/${fnName}" and set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, and GEMINI_API_KEY in Supabase Edge Function Secrets.`,
        'FUNCTION_NOT_DEPLOYED',
        503
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = (await res.json()) as Record<string, unknown>;
  } catch {
    // Response might not be JSON if function isn't deployed yet
  }

  if (!res.ok) {
    const code = typeof parsed.code === 'string' ? parsed.code : undefined;
    const msg =
      typeof parsed.error === 'string'
        ? parsed.error
        : res.status === 404
        ? `Supabase Edge Function "${fnName}" is not deployed yet. Deploy supabase/functions/${fnName} to enable server-side AI & payments.`
        : `Request to "${fnName}" failed (HTTP ${res.status}).`;
    throw new PaintingEngineApiError(msg, code || (res.status === 404 ? 'FUNCTION_NOT_DEPLOYED' : undefined), res.status);
  }

  // Refresh session state reference cleanly
  void supabase;
  return parsed as T;
}

async function prepareReferenceUploadBlob(
  file: File
): Promise<{ blob: Blob; contentType: string }> {
  const fallbackMime =
    file.type === 'image/jpg' ? 'image/jpeg' : file.type || 'image/jpeg';
  // Keep compact images untouched; resize oversized camera photos for reliable Cloudflare img2img payloads
  if (file.size <= 1.2 * 1024 * 1024) {
    return { blob: file, contentType: fallbackMime };
  }

  try {
    const img = await loadImageFromFile(file);
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, contentType: fallbackMime };
    ctx.drawImage(img, 0, 0, width, height);

    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88)
    );
    if (compressed && compressed.size > 0) {
      return { blob: compressed, contentType: 'image/jpeg' };
    }
  } catch {
    // Fall back to original file if canvas re-encoding fails
  }
  return { blob: file, contentType: fallbackMime };
}

export async function uploadReferencePhotoToStorage(
  file: File
): Promise<{ storagePath: string; signedUrl: string }> {
  const supabase = requireSupabaseClient();
  const { user } = await getAuthenticatedUser();

  if (!isSupportedImageFile(file)) {
    throw new Error(`"${file.name}" must be a JPG, JPEG, PNG, or WEBP image.`);
  }
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty.`);
  }
  if (file.size > MAX_PHOTO_FILE_BYTES) {
    throw new Error(
      `"${file.name}" (${formatFileSize(file.size)}) exceeds the 25 MB limit.`
    );
  }

  const prepared = await prepareReferenceUploadBlob(file);
  const storagePath = `${user.id}/painting-engine/references/${generateUuid()}-${sanitizeFilename(
    file.name
  )}`;

  const { error: upErr } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .upload(storagePath, prepared.blob, {
      contentType: prepared.contentType,
      cacheControl: '3600',
      upsert: false,
    });

  if (upErr) {
    throw new Error(`Reference upload failed: ${upErr.message}`);
  }

  const { data: signed } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL);

  return {
    storagePath,
    signedUrl: signed?.signedUrl ?? '',
  };
}

export async function fetchPaintingQuota(): Promise<PaintingQuotaStatus> {
  const supabase = requireSupabaseClient();
  await getAuthenticatedUser();

  const { data, error } = await supabase.rpc('get_or_init_painting_quota');
  if (error) {
    console.error('[PaintingQuota] RPC failed:', error);
    throw new Error(error.message || 'Unable to load Painting Engine credits.');
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    freePaintingsUsed: Number(row?.free_paintings_used ?? 0),
    freeStoriesUsed: Number(row?.free_stories_used ?? 0),
    freePaintingsLimit: Number(row?.free_paintings_limit ?? 2),
    freeStoriesLimit: Number(row?.free_stories_limit ?? 1),
    activePlanType:
      row?.active_plan_type === 'weekly' || row?.active_plan_type === 'monthly'
        ? row.active_plan_type
        : null,
    subscriptionStartsAt: row?.subscription_starts_at ?? null,
    subscriptionExpiresAt: row?.subscription_expires_at ?? null,
  };
}

export async function fetchPaymentHistory(): Promise<PaymentOrderRecord[]> {
  const supabase = requireSupabaseClient();
  const { user } = await getAuthenticatedUser();

  const { data, error } = await supabase
    .from('payment_orders')
    .select(
      'id, gateway_order_id, amount, currency, status, plan_type, gateway_payment_id, created_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(12);

  if (error) {
    throw new Error(error.message || 'Unable to fetch payment history.');
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    gatewayOrderId: row.gateway_order_id as string,
    amount: Number(row.amount),
    currency: String(row.currency ?? 'INR'),
    status: String(row.status),
    planType: row.plan_type as 'weekly' | 'monthly',
    gatewayPaymentId: (row.gateway_payment_id as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

export async function interpretSceneWithAI(params: {
  description: string;
  details: OptionalSceneDetails;
  references: Array<{ category: string; label: string }>;
  referencePaths?: string[];
  conversationHistory?: Array<Pick<SceneConversationTurn, 'role' | 'text'>>;
  preferredProvider?: 'auto' | 'gemini' | 'openai';
}): Promise<SceneInterpretationSummary> {
  const res = await invokeEdgeFunction<{ summary: SceneInterpretationSummary }>(
    PAINTING_ENGINE_FN,
    {
      action: 'interpret_scene',
      description: params.description,
      details: params.details,
      references: params.references,
      referencePaths: params.referencePaths ?? [],
      conversationHistory: params.conversationHistory ?? [],
      preferredProvider: params.preferredProvider ?? 'auto',
    }
  );
  return res.summary;
}

export async function generatePaintingWithAI(params: {
  description: string;
  sceneSummary: SceneInterpretationSummary | null;
  referencePaths: string[];
  artStyle: EngineArtStyle;
  aspectRatio: EngineAspectRatio;
  preferredProvider?: 'auto' | 'gemini' | 'openai';
}): Promise<{
  storagePath: string;
  signedUrl: string;
  providerUsed?: string;
  modelUsed?: string;
  fallbackUsed?: boolean;
}> {
  return invokeEdgeFunction<{
    storagePath: string;
    signedUrl: string;
    providerUsed?: string;
    modelUsed?: string;
    fallbackUsed?: boolean;
  }>(PAINTING_ENGINE_FN, {
    action: 'generate_painting',
    description: params.description,
    sceneSummary: params.sceneSummary,
    referencePaths: params.referencePaths,
    artStyle: params.artStyle,
    aspectRatio: params.aspectRatio,
    preferredProvider: params.preferredProvider ?? 'auto',
  });
}

export async function editPaintingWithAI(params: {
  sourceImagePath: string;
  description: string;
  sceneSummary: SceneInterpretationSummary | null;
  referencePaths: string[];
  artStyle: EngineArtStyle;
  aspectRatio: EngineAspectRatio;
  editInstruction: string;
  preferredProvider?: 'auto' | 'gemini' | 'openai';
}): Promise<{
  storagePath: string;
  signedUrl: string;
  providerUsed?: string;
  modelUsed?: string;
  fallbackUsed?: boolean;
}> {
  return invokeEdgeFunction<{
    storagePath: string;
    signedUrl: string;
    providerUsed?: string;
    modelUsed?: string;
    fallbackUsed?: boolean;
  }>(PAINTING_ENGINE_FN, {
    action: 'edit_artwork',
    sourceImagePath: params.sourceImagePath,
    description: params.description,
    sceneSummary: params.sceneSummary,
    referencePaths: params.referencePaths,
    artStyle: params.artStyle,
    aspectRatio: params.aspectRatio,
    editInstruction: params.editInstruction,
    preferredProvider: params.preferredProvider ?? 'auto',
  });
}

export async function generateStoryWithAI(params: {
  description: string;
  format: StoryFormat;
  preferredProvider?: 'auto' | 'gemini' | 'openai';
}): Promise<string> {
  const res = await invokeEdgeFunction<{ story: string }>(PAINTING_ENGINE_FN, {
    action: 'generate_story',
    description: params.description,
    format: params.format,
    preferredProvider: params.preferredProvider ?? 'auto',
  });
  return res.story;
}

export async function initiatePhonePeCheckout(
  planType: 'weekly' | 'monthly'
): Promise<{
  orderId: string;
  amountInr: number;
  planType: 'weekly' | 'monthly';
  environment: string;
  checkoutUrl: string | null;
}> {
  return invokeEdgeFunction('phonepe-checkout', {
    planType,
    redirectUrl: window.location.origin,
  });
}

export async function verifyPhonePeOrderStatus(orderId: string): Promise<{
  status: string;
  message?: string;
}> {
  return invokeEdgeFunction('phonepe-status', { orderId });
}

export async function savePaintedMemoryRecord(params: {
  id?: string;
  title: string;
  originalPrompt: string;
  sceneSummary: SceneInterpretationSummary | null;
  generatedImagePath: string;
  originalGeneratedPath: string;
  referenceImagePaths: string[];
  versionHistory: PaintedMemoryVersion[];
  story: string | null;
  storyFormat: string | null;
  style: string;
}): Promise<PaintedMemoryRecord> {
  const supabase = requireSupabaseClient();
  const { user } = await getAuthenticatedUser();

  const payload = {
    title: params.title.trim() || 'Painted Memory',
    original_prompt: params.originalPrompt,
    scene_summary: params.sceneSummary,
    generated_image_path: params.generatedImagePath,
    original_generated_path: params.originalGeneratedPath,
    reference_image_paths: params.referenceImagePaths,
    version_history: params.versionHistory,
    story: params.story,
    story_format: params.storyFormat,
    style: params.style,
  };

  const query = params.id
    ? supabase
        .from('painting_artworks')
        .update(payload)
        .eq('id', params.id)
        .eq('user_id', user.id)
        .select('*')
        .single()
    : supabase
        .from('painting_artworks')
        .insert({
          user_id: user.id,
          ...payload,
        })
        .select('*')
        .single();

  const { data, error } = await query;

  if (error || !data) {
    throw new Error(error?.message || 'Unable to save painted memory.');
  }

  const { data: signed } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .createSignedUrls(
      [data.generated_image_path, data.original_generated_path],
      SIGNED_URL_TTL
    );

  const map = new Map<string, string>();
  for (const s of signed ?? []) {
    if (s.path && s.signedUrl) map.set(s.path, s.signedUrl);
  }

  return {
    id: data.id,
    userId: data.user_id,
    title: data.title,
    originalPrompt: data.original_prompt,
    sceneSummary: data.scene_summary,
    generatedImagePath: data.generated_image_path,
    originalGeneratedPath: data.original_generated_path,
    generatedSignedUrl: map.get(data.generated_image_path) ?? '',
    originalSignedUrl: map.get(data.original_generated_path) ?? '',
    referenceImagePaths: data.reference_image_paths ?? [],
    versionHistory: data.version_history ?? [],
    story: data.story ?? null,
    storyFormat: data.story_format ?? null,
    style: data.style,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function fetchPaintedMemories(): Promise<PaintedMemoryRecord[]> {
  const supabase = requireSupabaseClient();
  const { user } = await getAuthenticatedUser();

  const { data, error } = await supabase
    .from('painting_artworks')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Unable to load My Painted Memories.');
  }

  const rows = data ?? [];
  if (rows.length === 0) return [];

  const paths = Array.from(
    new Set(
      rows.flatMap((r) => [r.generated_image_path, r.original_generated_path])
    )
  );
  const { data: signed } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL);

  const urlMap = new Map<string, string>();
  for (const entry of signed ?? []) {
    if (entry.path && entry.signedUrl && !entry.error) {
      urlMap.set(entry.path, entry.signedUrl);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    title: row.title,
    originalPrompt: row.original_prompt,
    sceneSummary: row.scene_summary,
    generatedImagePath: row.generated_image_path,
    originalGeneratedPath: row.original_generated_path,
    generatedSignedUrl: urlMap.get(row.generated_image_path) ?? '',
    originalSignedUrl: urlMap.get(row.original_generated_path) ?? '',
    referenceImagePaths: row.reference_image_paths ?? [],
    versionHistory: row.version_history ?? [],
    story: row.story ?? null,
    storyFormat: row.story_format ?? null,
    style: row.style,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function deletePaintedMemoryRecord(
  record: PaintedMemoryRecord
): Promise<void> {
  const supabase = requireSupabaseClient();
  const { user } = await getAuthenticatedUser();

  if (record.userId !== user.id) {
    throw new Error('Unauthorized deletion attempt.');
  }

  const allPaths = Array.from(
    new Set([
      record.generatedImagePath,
      record.originalGeneratedPath,
      ...record.versionHistory.map((v) => v.storagePath),
      ...record.referenceImagePaths,
    ])
  ).filter((p) => p && p.startsWith(`${user.id}/`));

  if (allPaths.length > 0) {
    const { error: stErr } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .remove(allPaths);
    if (stErr) {
      throw new Error(`Could not delete Storage files: ${stErr.message}`);
    }
  }

  const { error: dbErr } = await supabase
    .from('painting_artworks')
    .delete()
    .eq('id', record.id)
    .eq('user_id', user.id);

  if (dbErr) {
    throw new Error(`Could not delete artwork record: ${dbErr.message}`);
  }
}

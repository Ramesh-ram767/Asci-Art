import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type ActionId =
  | 'interpret_scene'
  | 'generate_painting'
  | 'edit_artwork'
  | 'generate_story';

interface ProviderImageBlob {
  mimeType: string;
  base64: string;
  bytes: Uint8Array;
  roleLabel: string;
}

class ProviderCallError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = 'PROVIDER_ERROR', status = 502) {
    super(message);
    this.name = 'ProviderCallError';
    this.code = code;
    this.status = status;
  }
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

const BUCKET = Deno.env.get('SUPABASE_BUCKET') || 'file_storage';
const GEMINI_TEXT_MODEL =
  Deno.env.get('GEMINI_TEXT_MODEL') || 'gemini-2.5-flash';
const CF_TEXT_TO_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const CF_FLUX_2_KLEIN_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const CF_FLUX_2_DEV_MODEL = '@cf/black-forest-labs/flux-2-dev';
const CF_IMG2IMG_LEGACY_MODEL = '@cf/runwayml/stable-diffusion-v1-5-img2img';

const TEXT_TIMEOUT_MS = 25_000;
const IMAGE_TIMEOUT_MS = 55_000;
const MAX_REF_IMAGES = 4;
// Keep raw input image <= 3.5 MB so uint8 JSON array stays well inside Cloudflare REST body limits
const MAX_REF_BYTES = 3.5 * 1024 * 1024;
const MAX_PROMPT_CHARS = 4000;
const MAX_CF_PROMPT_CHARS = 2000;

// Lightweight per-isolate rate limiter (burst & spam protection per user)
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const userRequestTimestamps = new Map<string, number[]>();

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}

function sanitizeErrorMessage(raw: string, secrets: string[]): string {
  let clean = raw || 'AI request failed.';
  for (const s of secrets) {
    if (s && s.length > 6) {
      clean = clean.split(s).join('[REDACTED]');
    }
  }
  return clean;
}

function checkRateLimit(userId: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = userRequestTimestamps.get(userId) ?? [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000)
    );
    userRequestTimestamps.set(userId, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  userRequestTimestamps.set(userId, recent);
  return { allowed: true, retryAfterSec: 0 };
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const cleaned = b64.includes(',') ? b64.split(',').pop() ?? '' : b64;
  const bin = atob(cleaned);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function detectImageMimeType(bytes: Uint8Array, fallback = 'image/png'): string {
  if (bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
  }
  return fallback;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  providerLabel: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ProviderCallError(
        `${providerLabel} request timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`,
        'PROVIDER_TIMEOUT',
        504
      );
    }
    throw new ProviderCallError(
      err instanceof Error ? err.message : `Network error contacting ${providerLabel}.`,
      'PROVIDER_NETWORK_ERROR',
      502
    );
  } finally {
    clearTimeout(timer);
  }
}

async function safeReadJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { rawText: text.slice(0, 400) };
  }
}

async function downloadUserImage(
  admin: ReturnType<typeof createClient>,
  userId: string,
  path: string,
  roleLabel: string
): Promise<ProviderImageBlob> {
  if (!path || !path.startsWith(`${userId}/`) || path.includes('..')) {
    throw new ProviderCallError(
      'Unauthorized or invalid storage image path.',
      'INVALID_IMAGE_PATH',
      403
    );
  }

  const { data: blob, error } = await admin.storage.from(BUCKET).download(path);
  if (error || !blob) {
    throw new ProviderCallError(
      `Could not load stored image (${roleLabel}) from private storage.`,
      'STORAGE_IMAGE_READ_FAILED',
      400
    );
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new ProviderCallError(
      `Image "${roleLabel}" is empty.`,
      'INVALID_IMAGE_SIZE',
      400
    );
  }
  if (bytes.byteLength > MAX_REF_BYTES) {
    throw new ProviderCallError(
      `Image "${roleLabel}" is too large (${(bytes.byteLength / (1024 * 1024)).toFixed(1)} MB). Please upload an image under 3.5 MB for reference processing.`,
      'IMAGE_TOO_LARGE',
      400
    );
  }

  const mimeType = detectImageMimeType(bytes, blob.type || 'image/jpeg');
  return {
    mimeType,
    base64: uint8ToBase64(bytes),
    bytes,
    roleLabel,
  };
}

// -----------------------------------------------------------------------------
// GEMINI HELPERS (Scene Interpretation, Prompt Enhancement, Story Generation)
// -----------------------------------------------------------------------------
function classifyGeminiError(status: number, msg: string): ProviderCallError {
  if (status === 429) {
    return new ProviderCallError(
      `Gemini rate limit or quota reached: ${msg}`,
      'PROVIDER_RATE_LIMITED',
      429
    );
  }
  if (status === 401 || status === 403) {
    return new ProviderCallError(
      `Gemini credentials rejected (${status}): ${msg}`,
      'PROVIDER_AUTH_OR_PERMISSION_ERROR',
      status
    );
  }
  return new ProviderCallError(
    `Gemini request failed (${status}): ${msg}`,
    'PROVIDER_UPSTREAM_ERROR',
    status >= 500 ? status : 502
  );
}

async function callGeminiInterpret(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  images: ProviderImageBlob[]
): Promise<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
  for (const img of images) {
    parts.push({ text: `[Reference photo: ${img.roleLabel}]` });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  }

  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    },
    TEXT_TIMEOUT_MS,
    'Gemini'
  );

  const data = await safeReadJson(res);
  if (!res.ok) {
    const errObj = data?.error as { message?: string } | undefined;
    throw classifyGeminiError(
      res.status,
      errObj?.message || 'Scene interpretation failed.'
    );
  }

  const candidates = data?.candidates as
    | Array<{ content?: { parts?: Array<{ text?: string }> } }>
    | undefined;
  const rawText = candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!rawText.trim()) {
    throw new ProviderCallError(
      'Gemini returned an empty scene interpretation response.',
      'MODEL_EMPTY_OUTPUT',
      502
    );
  }

  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new ProviderCallError(
      'Gemini returned malformed JSON during scene interpretation.',
      'MODEL_INVALID_JSON',
      502
    );
  }
}

async function enhancePromptWithGemini(params: {
  apiKey: string;
  action: 'generate_painting' | 'edit_artwork';
  description: string;
  artStyle: string;
  aspectRatio: string;
  sceneSummary: string;
  editInstruction: string;
  images: ProviderImageBlob[];
}): Promise<{ prompt: string; enhanced: boolean }> {
  const fallbackPrompt = [
    `${params.artStyle} style.`,
    params.action === 'edit_artwork' && params.editInstruction
      ? `Modify the reference image carefully: ${params.editInstruction}.`
      : '',
    params.description,
    params.sceneSummary ? `Scene details: ${params.sceneSummary}` : '',
    `Aspect composition ${params.aspectRatio}, rich lighting, cohesive atmosphere, high detail.`,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, MAX_CF_PROMPT_CHARS);

  if (!params.apiKey) {
    return { prompt: fallbackPrompt, enhanced: false };
  }

  const systemInstruction = `You are an expert visual prompt director for diffusion image generation and image-to-image transformation.
Convert the user's memory description, optional scene summary, artistic style, and any edit instruction into ONE clear, vivid, single-paragraph visual prompt (under 1500 characters) optimized for ${
    params.action === 'edit_artwork' || params.images.length > 0
      ? 'Stable Diffusion img2img'
      : 'Flux text-to-image'
  }.
STRICT RULES:
- Preserve every specific person count, clothing color, pose, expression, location, lighting, weather, and object specified by the user.
- If reference/source images are attached, incorporate visible visual cues (attire, color palette, setting, composition) faithfully into the prompt.
- Output ONLY the final visual prompt text (no quotes, no markdown, no preamble).`;

  const userText = JSON.stringify({
    mode: params.action,
    artStyle: params.artStyle,
    aspectRatio: params.aspectRatio,
    description: params.description,
    sceneSummary: params.sceneSummary || undefined,
    editInstruction: params.editInstruction || undefined,
  });

  const parts: Array<Record<string, unknown>> = [{ text: userText }];
  for (const img of params.images) {
    parts.push({ text: `[Attached image: ${img.roleLabel}]` });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  }

  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': params.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.35 },
        }),
      },
      TEXT_TIMEOUT_MS,
      'Gemini'
    );

    if (!res.ok) {
      return { prompt: fallbackPrompt, enhanced: false };
    }
    const data = await safeReadJson(res);
    const candidates = data?.candidates as
      | Array<{ content?: { parts?: Array<{ text?: string }> } }>
      | undefined;
    const enhancedText = candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
    if (!enhancedText) {
      return { prompt: fallbackPrompt, enhanced: false };
    }
    return {
      prompt: enhancedText.slice(0, MAX_CF_PROMPT_CHARS),
      enhanced: true,
    };
  } catch {
    // Do not fail image generation if optional prompt enhancement times out or rate-limits
    return { prompt: fallbackPrompt, enhanced: false };
  }
}

async function callGeminiStory(
  apiKey: string,
  storyPrompt: string
): Promise<string> {
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: storyPrompt }] }],
        generationConfig: { temperature: 0.75 },
      }),
    },
    TEXT_TIMEOUT_MS,
    'Gemini'
  );

  const data = await safeReadJson(res);
  if (!res.ok) {
    const errObj = data?.error as { message?: string } | undefined;
    throw classifyGeminiError(
      res.status,
      errObj?.message || 'Story generation failed.'
    );
  }

  const candidates = data?.candidates as
    | Array<{ content?: { parts?: Array<{ text?: string }> } }>
    | undefined;
  const story = candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!story.trim()) {
    throw new ProviderCallError(
      'Gemini returned an empty story response.',
      'MODEL_EMPTY_OUTPUT',
      502
    );
  }
  return story.trim();
}

// -----------------------------------------------------------------------------
// CLOUDFLARE WORKERS AI IMAGE GENERATION & IMG2IMG EDITING
// -----------------------------------------------------------------------------
function classifyCloudflareError(
  status: number,
  data: Record<string, unknown>
): ProviderCallError {
  const cfErrors = Array.isArray(data?.errors)
    ? (data.errors as Array<{ code?: number; message?: string }>)
    : [];
  const firstMsg =
    cfErrors[0]?.message ||
    (typeof data?.rawText === 'string' ? data.rawText : '') ||
    'Cloudflare Workers AI request failed.';
  const firstCode = cfErrors[0]?.code;

  if (
    firstCode === 5018 ||
    firstCode === 5016 ||
    firstCode === 5035 ||
    firstCode === 3041 ||
    /not allowed to access|accept.*terms|license/i.test(firstMsg)
  ) {
    return new ProviderCallError(
      `Cloudflare model access restricted (${firstCode ?? status}: ${firstMsg}). Enable/accept model terms in Cloudflare Dashboard → Workers AI or try an enabled model.`,
      'MODEL_ACCESS_RESTRICTED',
      403
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    firstCode === 10000 ||
    /authentication error|unauthorized|invalid access token/i.test(firstMsg)
  ) {
    return new ProviderCallError(
      `Cloudflare authentication/permission error (${firstCode ?? status}: ${firstMsg}). Verify CLOUDFLARE_ACCOUNT_ID (32-char hex Account ID) and ensure CLOUDFLARE_API_TOKEN has "Account -> Workers AI -> Read & Edit" permission.`,
      'PROVIDER_AUTH_OR_PERMISSION_ERROR',
      status === 401 || status === 403 ? status : 403
    );
  }
  if (
    status === 429 ||
    /quota|neuron|rate limit|daily limit|too many requests/i.test(firstMsg)
  ) {
    return new ProviderCallError(
      `Cloudflare Workers AI daily free-tier quota or rate limit was reached (${firstCode ?? status}: ${firstMsg}). Please wait and try again later.`,
      'CLOUDFLARE_QUOTA_EXHAUSTED',
      429
    );
  }
  if (status === 404) {
    return new ProviderCallError(
      'Cloudflare Workers AI model endpoint was not found. Check CLOUDFLARE_ACCOUNT_ID and model availability.',
      'MODEL_UNSUPPORTED_OR_NOT_FOUND',
      404
    );
  }
  return new ProviderCallError(
    `Cloudflare Workers AI error (${status}): ${firstMsg}`,
    status >= 500 ? 'PROVIDER_UPSTREAM_ERROR' : 'PROVIDER_BAD_REQUEST',
    status >= 500 ? status : 502
  );
}

async function callCloudflareTextToImage(params: {
  accountId: string;
  apiToken: string;
  prompt: string;
}): Promise<{ bytes: Uint8Array; mimeType: string; modelUsed: string }> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    params.accountId
  )}/ai/run/${CF_TEXT_TO_IMAGE_MODEL}`;

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: params.prompt.slice(0, MAX_CF_PROMPT_CHARS),
        steps: 6,
      }),
    },
    IMAGE_TIMEOUT_MS,
    'Cloudflare Workers AI'
  );

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    const errJson = contentType.includes('application/json')
      ? await safeReadJson(res)
      : { rawText: (await res.text()).slice(0, 300) };
    throw classifyCloudflareError(res.status, errJson);
  }

  // flux-1-schnell returns JSON { result: { image: "<base64>" }, success: true }
  if (contentType.includes('application/json')) {
    const data = await safeReadJson(res);
    if (data?.success === false) {
      throw classifyCloudflareError(res.status, data);
    }
    const result = data?.result as { image?: string } | undefined;
    if (!result?.image) {
      throw new ProviderCallError(
        'Cloudflare flux-1-schnell returned no image data.',
        'MODEL_NO_IMAGE_OUTPUT',
        502
      );
    }
    const bytes = base64ToUint8(result.image);
    if (bytes.byteLength === 0) {
      throw new ProviderCallError(
        'Cloudflare flux-1-schnell returned empty image bytes.',
        'MODEL_NO_IMAGE_OUTPUT',
        502
      );
    }
    return {
      bytes,
      mimeType: detectImageMimeType(bytes, 'image/jpeg'),
      modelUsed: CF_TEXT_TO_IMAGE_MODEL,
    };
  }

  // Fallback in case binary image bytes are returned directly
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new ProviderCallError(
      'Cloudflare flux-1-schnell returned empty binary output.',
      'MODEL_NO_IMAGE_OUTPUT',
      502
    );
  }
  return {
    bytes,
    mimeType: detectImageMimeType(bytes, 'image/png'),
    modelUsed: CF_TEXT_TO_IMAGE_MODEL,
  };
}

function resolveDimensions(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '1:1':
      return { width: 1024, height: 1024 };
    case '9:16':
      return { width: 768, height: 1024 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '16:9':
    default:
      return { width: 1024, height: 576 };
  }
}

async function callCloudflareFlux2MultiRef(params: {
  accountId: string;
  apiToken: string;
  model: string;
  prompt: string;
  aspectRatio: string;
  images: ProviderImageBlob[];
}): Promise<{ bytes: Uint8Array; mimeType: string; modelUsed: string }> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    params.accountId
  )}/ai/run/${params.model}`;

  const { width, height } = resolveDimensions(params.aspectRatio);
  const form = new FormData();
  form.append('prompt', params.prompt.slice(0, MAX_CF_PROMPT_CHARS));
  form.append('width', String(width));
  form.append('height', String(height));
  if (params.model === CF_FLUX_2_DEV_MODEL) {
    form.append('steps', '20');
  }

  params.images.slice(0, 4).forEach((img, idx) => {
    const ext = img.mimeType.includes('png')
      ? 'png'
      : img.mimeType.includes('webp')
        ? 'webp'
        : 'jpg';
    const blob = new Blob([img.bytes], { type: img.mimeType });
    form.append(`input_image_${idx}`, blob, `input-${idx}.${ext}`);
  });

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiToken}`,
      },
      body: form,
    },
    IMAGE_TIMEOUT_MS,
    'Cloudflare Workers AI'
  );

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    const errJson = contentType.includes('application/json')
      ? await safeReadJson(res)
      : { rawText: (await res.text()).slice(0, 300) };
    throw classifyCloudflareError(res.status, errJson);
  }

  if (contentType.includes('application/json')) {
    const data = await safeReadJson(res);
    if (data?.success === false) {
      throw classifyCloudflareError(res.status, data);
    }
    const result = data?.result as { image?: string } | undefined;
    if (!result?.image) {
      throw new ProviderCallError(
        `Cloudflare ${params.model} returned no image data.`,
        'MODEL_NO_IMAGE_OUTPUT',
        502
      );
    }
    const bytes = base64ToUint8(result.image);
    return {
      bytes,
      mimeType: detectImageMimeType(bytes, 'image/png'),
      modelUsed: params.model,
    };
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new ProviderCallError(
      `Cloudflare ${params.model} returned empty binary output.`,
      'MODEL_NO_IMAGE_OUTPUT',
      502
    );
  }
  return {
    bytes,
    mimeType: detectImageMimeType(bytes, 'image/png'),
    modelUsed: params.model,
  };
}

async function callCloudflareLegacyImg2Img(params: {
  accountId: string;
  apiToken: string;
  prompt: string;
  sourceImage: ProviderImageBlob;
  isArtworkEdit: boolean;
}): Promise<{ bytes: Uint8Array; mimeType: string; modelUsed: string }> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    params.accountId
  )}/ai/run/${CF_IMG2IMG_LEGACY_MODEL}`;

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: params.prompt.slice(0, MAX_CF_PROMPT_CHARS),
        image: Array.from(params.sourceImage.bytes),
        strength: params.isArtworkEdit ? 0.62 : 0.72,
        guidance: 7.5,
        num_steps: 20,
      }),
    },
    IMAGE_TIMEOUT_MS,
    'Cloudflare Workers AI'
  );

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    const errJson = contentType.includes('application/json')
      ? await safeReadJson(res)
      : { rawText: (await res.text()).slice(0, 300) };
    throw classifyCloudflareError(res.status, errJson);
  }

  if (contentType.includes('application/json')) {
    const data = await safeReadJson(res);
    if (data?.success === false) {
      throw classifyCloudflareError(res.status, data);
    }
    const result = data?.result as { image?: string } | undefined;
    if (!result?.image) {
      throw new ProviderCallError(
        'Cloudflare img2img returned JSON without image data.',
        'MODEL_NO_IMAGE_OUTPUT',
        502
      );
    }
    const bytes = base64ToUint8(result.image);
    return {
      bytes,
      mimeType: detectImageMimeType(bytes, 'image/png'),
      modelUsed: CF_IMG2IMG_LEGACY_MODEL,
    };
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new ProviderCallError(
      'Cloudflare img2img returned empty image output.',
      'MODEL_NO_IMAGE_OUTPUT',
      502
    );
  }
  return {
    bytes,
    mimeType: detectImageMimeType(bytes, 'image/png'),
    modelUsed: CF_IMG2IMG_LEGACY_MODEL,
  };
}

async function callCloudflareImg2Img(params: {
  accountId: string;
  apiToken: string;
  prompt: string;
  aspectRatio: string;
  images: ProviderImageBlob[];
  isArtworkEdit: boolean;
}): Promise<{ bytes: Uint8Array; mimeType: string; modelUsed: string }> {
  const attempts: string[] = [];

  for (const model of [CF_FLUX_2_KLEIN_MODEL, CF_FLUX_2_DEV_MODEL]) {
    try {
      return await callCloudflareFlux2MultiRef({
        accountId: params.accountId,
        apiToken: params.apiToken,
        model,
        prompt: params.prompt,
        aspectRatio: params.aspectRatio,
        images: params.images,
      });
    } catch (err) {
      const pErr = err instanceof ProviderCallError ? err : null;
      if (
        pErr &&
        (pErr.code === 'MODEL_ACCESS_RESTRICTED' ||
          pErr.code === 'MODEL_UNSUPPORTED_OR_NOT_FOUND')
      ) {
        attempts.push(`${model}: ${pErr.message}`);
        continue;
      }
      throw err;
    }
  }

  try {
    return await callCloudflareLegacyImg2Img({
      accountId: params.accountId,
      apiToken: params.apiToken,
      prompt: params.prompt,
      sourceImage: params.images[0],
      isArtworkEdit: params.isArtworkEdit,
    });
  } catch (err) {
    const pErr = err instanceof ProviderCallError ? err : null;
    if (pErr && attempts.length > 0) {
      throw new ProviderCallError(
        `${attempts.join(' | ')} | ${CF_IMG2IMG_LEGACY_MODEL}: ${pErr.message}`,
        pErr.code,
        pErr.status
      );
    }
    throw err;
  }
}

// -----------------------------------------------------------------------------
// EDGE FUNCTION ENTRYPOINT
// -----------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';
  const cfAccountId =
    (Deno.env.get('CLOUDFLARE_ACCOUNT_ID')?.trim() ?? '').replace(/^["']|["']$/g, '');
  const cfApiToken =
    (Deno.env.get('CLOUDFLARE_API_TOKEN')?.trim() ?? '')
      .replace(/^Bearer\s+/i, '')
      .replace(/^["']|["']$/g, '');
  const secretList = [geminiKey, cfAccountId, cfApiToken];

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';

    if (!supabaseUrl || !serviceRoleKey || !authHeader) {
      return jsonResponse({ error: 'Unauthorized or misconfigured backend.' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !user) {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    const rate = checkRateLimit(user.id);
    if (!rate.allowed) {
      return jsonResponse(
        {
          code: 'RATE_LIMITED',
          error: `Too many requests. Please wait ${rate.retryAfterSec}s before trying again.`,
        },
        429,
        { 'Retry-After': String(rate.retryAfterSec) }
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const payload = await req.json();
    const action = String(payload?.action ?? '') as ActionId;

    if (
      !['interpret_scene', 'generate_painting', 'edit_artwork', 'generate_story'].includes(
        action
      )
    ) {
      return jsonResponse({ error: `Unsupported action: ${action}` }, 400);
    }

    // -------------------------------------------------------------------------
    // ACTION 1: Gemini Scene Understanding (Multimodal: text + reference photos)
    // -------------------------------------------------------------------------
    if (action === 'interpret_scene') {
      if (!geminiKey) {
        return jsonResponse(
          {
            code: 'PROVIDER_NOT_CONFIGURED',
            error:
              'GEMINI_API_KEY is required for AI scene interpretation. Add GEMINI_API_KEY in Supabase Edge Function Secrets.',
          },
          503
        );
      }

      const description = String(payload?.description ?? '')
        .trim()
        .slice(0, MAX_PROMPT_CHARS);
      if (description.length < 10) {
        return jsonResponse(
          { error: 'Please describe your moment in at least a few words.' },
          400
        );
      }

      const refPaths: string[] = Array.isArray(payload?.referencePaths)
        ? payload.referencePaths.slice(0, MAX_REF_IMAGES)
        : [];
      const refMeta: Array<{ category?: string; label?: string }> = Array.isArray(
        payload?.references
      )
        ? payload.references
        : [];

      const loadedRefs: ProviderImageBlob[] = [];
      for (let i = 0; i < refPaths.length; i += 1) {
        const meta = refMeta[i];
        const label = meta
          ? `${meta.category ?? 'Reference'}: ${meta.label ?? `Image ${i + 1}`}`
          : `Reference ${i + 1}`;
        loadedRefs.push(await downloadUserImage(admin, user.id, refPaths[i], label));
      }

      const systemPrompt = `You are a Memory Accuracy Scene Interpreter for a romantic memory reconstruction studio.
Extract structured details strictly from the user's description, optional structured fields, and any attached reference photos.
CRITICAL ACCURACY RULES:
- Never invent specific clothing colors, hairstyles, faces, or personal objects if the user did not specify them and they are not visible in a tagged reference photo.
- Mark unspecified critical items in "missingDetails" and ask one gentle "clarificationQuestion" if important details like clothing colors or time of day are missing.
- Never assume two reference photos represent the same person unless explicitly labeled.
Return ONLY valid JSON with keys:
peopleCount (number), characters (array of {name, role, clothing, expression, position}), location (string), environment (string), timeAndLighting (string), objects (string[]), mood (string), composition (string), artisticStyle (string), missingDetails (string[]), clarificationQuestion (string|null).`;

      const conversationHistory = Array.isArray(payload?.conversationHistory)
        ? payload.conversationHistory.slice(-10)
        : [];

      const userPrompt = JSON.stringify({
        description,
        details: payload?.details ?? {},
        references: refMeta,
        conversationHistory,
      });

      const summary = await callGeminiInterpret(
        geminiKey,
        systemPrompt,
        userPrompt,
        loadedRefs
      );

      return jsonResponse({
        summary,
        providerUsed: 'gemini',
        modelUsed: GEMINI_TEXT_MODEL,
      });
    }

    // -------------------------------------------------------------------------
    // ACTION 2: Generate or Reference-Edit Memory Painting via Cloudflare Workers AI
    // -------------------------------------------------------------------------
    if (action === 'generate_painting' || action === 'edit_artwork') {
      if (!cfAccountId || !cfApiToken) {
        return jsonResponse(
          {
            code: 'PROVIDER_NOT_CONFIGURED',
            error:
              'Cloudflare Workers AI credentials are not configured. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in Supabase Edge Function Secrets.',
          },
          503
        );
      }

      const isReferenceEdit =
        action === 'edit_artwork' ||
        (Array.isArray(payload?.referencePaths) &&
          payload.referencePaths.length > 0);

      let useMonthlySubscriptionQuota = true;
      const { data: subAccessRows, error: subAccessErr } = await admin.rpc(
        'check_subscription_generation_server',
        { p_user_id: user.id, p_is_reference_edit: isReferenceEdit }
      );

      if (subAccessErr) {
        // Fall back to legacy painting_usage RPC if 20261204_subscriptions.sql is not yet applied
        useMonthlySubscriptionQuota = false;
        if (action === 'generate_painting') {
          const { data: accessRows, error: accErr } = await admin.rpc(
            'check_painting_access_server',
            { p_user_id: user.id, p_kind: 'painting' }
          );
          if (accErr) throw accErr;
          const access = Array.isArray(accessRows) ? accessRows[0] : accessRows;
          if (!access?.allowed) {
            return jsonResponse(
              {
                code: 'QUOTA_EXHAUSTED',
                error:
                  'Monthly image allowance reached. Upgrade your plan in Choose Your Painting Experience to continue generating.',
              },
              402
            );
          }
        }
      } else {
        const subAccess = Array.isArray(subAccessRows)
          ? subAccessRows[0]
          : subAccessRows;
        if (!subAccess?.allowed) {
          const isRefBlocked =
            subAccess?.reason === 'REFERENCE_EDITING_REQUIRES_PAID_PLAN';
          return jsonResponse(
            {
              code: isRefBlocked ? 'PLAN_UPGRADE_REQUIRED' : 'QUOTA_EXHAUSTED',
              error: isRefBlocked
                ? 'Reference image editing is included in Starter (₹99/mo), Pro (₹199/mo), and Premium (₹399/mo) plans.'
                : `Monthly image limit reached (${subAccess?.images_used ?? 0}/${subAccess?.monthly_limit ?? 3} on ${String(subAccess?.plan_id ?? 'free').toUpperCase()} plan). Upgrade your plan to continue.`,
            },
            402
          );
        }
      }

      const description = String(payload?.description ?? '')
        .trim()
        .slice(0, MAX_PROMPT_CHARS);
      const artStyle = String(payload?.artStyle ?? 'Cinematic Realism');
      const aspectRatio = String(payload?.aspectRatio ?? '16:9');
      const editInstruction = String(payload?.editInstruction ?? '')
        .trim()
        .slice(0, 1200);
      const sceneSummary = payload?.sceneSummary
        ? JSON.stringify(payload.sceneSummary)
        : '';

      if (!description) {
        return jsonResponse(
          { error: 'A memory description is required.' },
          400
        );
      }

      const inputImages: ProviderImageBlob[] = [];
      const sourceImagePath = String(payload?.sourceImagePath ?? '').trim();

      if (action === 'edit_artwork') {
        if (!editInstruction) {
          return jsonResponse(
            { error: 'Please specify an editing instruction.' },
            400
          );
        }
        if (!sourceImagePath) {
          return jsonResponse(
            {
              code: 'MISSING_SOURCE_IMAGE',
              error:
                'Reference/source canvas path is required for image editing.',
            },
            400
          );
        }
        inputImages.push(
          await downloadUserImage(
            admin,
            user.id,
            sourceImagePath,
            'Primary Artwork Canvas To Edit'
          )
        );
      }

      const refPaths: string[] = Array.isArray(payload?.referencePaths)
        ? payload.referencePaths.slice(0, MAX_REF_IMAGES)
        : [];
      for (let i = 0; i < refPaths.length; i += 1) {
        if (refPaths[i] === sourceImagePath) continue;
        inputImages.push(
          await downloadUserImage(
            admin,
            user.id,
            refPaths[i],
            `User Reference Image ${i + 1}`
          )
        );
      }

      // Step A: Gemini prompt enhancement (never generates images; improves diffusion prompt)
      const { prompt: finalPrompt, enhanced: promptEnhanced } =
        await enhancePromptWithGemini({
          apiKey: geminiKey,
          action,
          description,
          artStyle,
          aspectRatio,
          sceneSummary,
          editInstruction,
          images: inputImages,
        });

      // Step B: Cloudflare Workers AI generation or multi-reference img2img editing (no paid fallback)
      const cfResult =
        inputImages.length > 0
          ? await callCloudflareImg2Img({
              accountId: cfAccountId,
              apiToken: cfApiToken,
              prompt: finalPrompt,
              aspectRatio,
              images: inputImages,
              isArtworkEdit: action === 'edit_artwork',
            })
          : await callCloudflareTextToImage({
              accountId: cfAccountId,
              apiToken: cfApiToken,
              prompt: finalPrompt,
            });

      const ext = cfResult.mimeType.includes('jpeg')
        ? 'jpg'
        : cfResult.mimeType.includes('webp')
          ? 'webp'
          : 'png';
      const storagePath = `${user.id}/painting-engine/generated/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await admin.storage
        .from(BUCKET)
        .upload(storagePath, cfResult.bytes, {
          contentType: cfResult.mimeType,
          upsert: false,
        });

      if (upErr) {
        throw new Error(`Failed to store generated painting: ${upErr.message}`);
      }

      // Record usage ONLY after actual Cloudflare image bytes succeeded & uploaded
      if (useMonthlySubscriptionQuota) {
        const { error: recErr } = await admin.rpc(
          'record_subscription_generation_server',
          { p_user_id: user.id, p_is_reference_edit: isReferenceEdit }
        );
        if (recErr) {
          await admin.storage.from(BUCKET).remove([storagePath]);
          return jsonResponse(
            {
              code: 'QUOTA_EXHAUSTED',
              error: 'Monthly image generation allowance reached.',
            },
            402
          );
        }
      } else if (action === 'generate_painting') {
        const { error: consErr } = await admin.rpc(
          'consume_painting_credit_server',
          { p_user_id: user.id, p_kind: 'painting' }
        );
        if (consErr) {
          await admin.storage.from(BUCKET).remove([storagePath]);
          return jsonResponse(
            {
              code: 'QUOTA_EXHAUSTED',
              error: 'Free painting credits exhausted.',
            },
            402
          );
        }
      }

      const { data: signed } = await admin.storage
        .from(BUCKET)
        .createSignedUrl(storagePath, 3600);

      return jsonResponse({
        storagePath,
        signedUrl: signed?.signedUrl ?? '',
        providerUsed: 'cloudflare',
        modelUsed: cfResult.modelUsed,
        promptEnhancedByGemini: promptEnhanced,
      });
    }

    // -------------------------------------------------------------------------
    // ACTION 3: Generate Romantic Story via Gemini
    // -------------------------------------------------------------------------
    if (action === 'generate_story') {
      if (!geminiKey) {
        return jsonResponse(
          {
            code: 'PROVIDER_NOT_CONFIGURED',
            error:
              'GEMINI_API_KEY is required for story generation. Add GEMINI_API_KEY in Supabase Edge Function Secrets.',
          },
          503
        );
      }

      const { data: accessRows, error: accErr } = await admin.rpc(
        'check_painting_access_server',
        { p_user_id: user.id, p_kind: 'story' }
      );
      if (accErr) throw accErr;
      const access = Array.isArray(accessRows) ? accessRows[0] : accessRows;
      if (!access?.allowed) {
        return jsonResponse(
          {
            code: 'QUOTA_EXHAUSTED',
            error:
              'Free story credit (1 / 1) used. Unlock Weekly (₹20) or Monthly (₹100) access for continued story generation.',
          },
          402
        );
      }

      const description = String(payload?.description ?? '')
        .trim()
        .slice(0, MAX_PROMPT_CHARS);
      if (!description) {
        return jsonResponse({ error: 'Memory description is required.' }, 400);
      }
      const format = String(payload?.format ?? 'Short romantic story');
      const storyPrompt = `Write a "${format}" based faithfully on this memory description.
Preserve every real detail supplied by the user without inventing fake historical facts, and keep emotional realism genuine.
Memory description:
${description}`;

      const story = await callGeminiStory(geminiKey, storyPrompt);

      const { error: consErr } = await admin.rpc(
        'consume_painting_credit_server',
        { p_user_id: user.id, p_kind: 'story' }
      );
      if (consErr) {
        return jsonResponse(
          { code: 'QUOTA_EXHAUSTED', error: 'Free story credit exhausted.' },
          402
        );
      }

      return jsonResponse({
        story,
        providerUsed: 'gemini',
        modelUsed: GEMINI_TEXT_MODEL,
      });
    }

    return jsonResponse({ error: 'Invalid operation.' }, 400);
  } catch (err) {
    const pErr = err instanceof ProviderCallError ? err : null;
    const rawMsg =
      err instanceof Error ? err.message : 'Internal Painting Engine error.';
    return jsonResponse(
      {
        code: pErr?.code || 'INTERNAL_ERROR',
        error: sanitizeErrorMessage(rawMsg, secretList),
      },
      pErr?.status || 500
    );
  }
});

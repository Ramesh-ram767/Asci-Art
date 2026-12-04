import {
  requireSupabaseClient,
  SUPABASE_BUCKET,
  type MemoryRow,
} from '../lib/supabaseClient';
import { DEFAULT_ASCII_SETTINGS, type CoupleMemory } from '../types/ascii';
import {
  deriveMemoryTitleFromFilename,
  formatFileSize,
  isSupportedImageFile,
  MAX_PHOTO_FILE_BYTES,
} from '../utils/imageProcessing';

const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour private signed URL

export interface UploadMemoryDraft {
  file: File;
  title: string;
  caption: string;
  date?: string;
}

export interface UploadProgressState {
  completed: number;
  total: number;
  currentTitle: string;
  percent: number;
}

export function encodeMemoryCaption(
  title: string,
  caption: string,
  date?: string
): string {
  const cleanTitle = title.trim();
  const cleanCaption = caption.trim();
  const cleanDate = date?.trim();

  if (!cleanTitle && !cleanCaption && !cleanDate) {
    return '';
  }

  const baseTitle = cleanTitle || 'Untitled Memory';
  const body = cleanCaption ? `${baseTitle} — ${cleanCaption}` : baseTitle;
  return cleanDate ? `${body} [${cleanDate}]` : body;
}

export function parseMemoryCaption(
  rawCaption: string | null | undefined,
  storagePath: string
): { title: string; caption: string; date?: string } {
  const raw = (rawCaption ?? '').trim();
  if (!raw) {
    const fileSegment = storagePath.split('/').pop() ?? '';
    const strippedUuid = fileSegment.replace(/^[0-9a-f-]{36}-/i, '');
    return {
      title: deriveMemoryTitleFromFilename(strippedUuid || 'Our Memory'),
      caption: '',
    };
  }

  let working = raw;
  let date: string | undefined;
  const dateMatch = working.match(/\s+\[(\d{4}-\d{2}-\d{2}|[^[\]]{3,24})\]$/);
  if (dateMatch) {
    date = dateMatch[1].trim();
    working = working.slice(0, dateMatch.index).trim();
  }

  const sepIdx = working.indexOf(' — ');
  if (sepIdx !== -1) {
    return {
      title: working.slice(0, sepIdx).trim() || 'Untitled Memory',
      caption: working.slice(sepIdx + 3).trim(),
      date,
    };
  }

  return {
    title: working,
    caption: '',
    date,
  };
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
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'memory.jpg';
}

function resolveUploadMimeType(file: File): string {
  const raw = (file.type || '').toLowerCase().trim();
  if (raw === 'image/jpg' || raw === 'image/jpeg') return 'image/jpeg';
  if (raw === 'image/png' || raw === 'image/webp') return raw;
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function buildUserStoragePath(userId: string, originalFileName: string): string {
  const uuid = generateUuid();
  const safeName = sanitizeFilename(originalFileName);
  return `${userId}/${uuid}-${safeName}`;
}

async function getAuthenticatedUserId(): Promise<string> {
  const supabase = requireSupabaseClient();

  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();
  if (sessionError) {
    console.error('[SupabaseAuth] getSession failed:', sessionError);
    throw new Error(`Authentication session check failed: ${sessionError.message}`);
  }
  if (!sessionData.session) {
    console.error('[SupabaseAuth] No active session found.');
    throw new Error('You are not signed in. Please sign in to access your private album.');
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    console.error('[SupabaseAuth] getUser verification failed:', error);
    throw new Error(
      error?.message || 'Unable to verify your authenticated user session. Please sign in again.'
    );
  }
  return data.user.id;
}

function mapRowToMemory(
  row: MemoryRow,
  signedUrl: string,
  expiresAt: number
): CoupleMemory {
  const parsed = parseMemoryCaption(row.caption, row.storage_path);
  return {
    id: row.id,
    kind: 'photo',
    userId: row.user_id,
    storagePath: row.storage_path,
    signedUrlExpiresAt: expiresAt,
    title: parsed.title,
    caption: parsed.caption,
    note: parsed.caption,
    date: parsed.date,
    imageSrc: signedUrl,
    previewSrc: signedUrl,
    settings: { ...DEFAULT_ASCII_SETTINGS },
    createdAt: new Date(row.created_at).getTime() || Date.now(),
  };
}

export async function fetchUserMemories(): Promise<CoupleMemory[]> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  const { data: rows, error } = await supabase
    .from('memories')
    .select('id, user_id, storage_path, caption, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[MemoriesFetch] Failed to query public.memories:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw new Error(error.message || 'Unable to load your memories from Supabase.');
  }

  const memoryRows = (rows ?? []) as MemoryRow[];
  if (memoryRows.length === 0) {
    return [];
  }

  const paths = memoryRows.map((r) => r.storage_path);
  const { data: signedEntries, error: signError } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);

  if (signError) {
    console.error('[MemoriesFetch] Failed to generate signed URLs:', {
      bucket: SUPABASE_BUCKET,
      signError,
    });
    throw new Error(
      signError.message || 'Unable to generate private image links for your album.'
    );
  }

  const urlMap = new Map<string, string>();
  for (const entry of signedEntries ?? []) {
    if (entry.path && entry.signedUrl && !entry.error) {
      urlMap.set(entry.path, entry.signedUrl);
    } else if (entry.error) {
      console.warn('[MemoriesFetch] Signed URL warning for path:', entry.path, entry.error);
    }
  }

  const expiresAt = Date.now() + SIGNED_URL_TTL_SECONDS * 1000;
  return memoryRows.map((row) =>
    mapRowToMemory(row, urlMap.get(row.storage_path) ?? '', expiresAt)
  );
}

export async function refreshMemorySignedUrl(
  storagePath: string
): Promise<{ signedUrl: string; expiresAt: number }> {
  const supabase = requireSupabaseClient();
  await getAuthenticatedUserId();

  const { data, error } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) {
    console.error('[MemoriesSignedUrl] Failed to create signed URL:', {
      bucket: SUPABASE_BUCKET,
      storagePath,
      error,
    });
    throw new Error(error?.message || 'Could not refresh private photo URL.');
  }

  return {
    signedUrl: data.signedUrl,
    expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
  };
}

export async function downloadOriginalMemoryBlob(
  storagePath: string
): Promise<Blob> {
  const supabase = requireSupabaseClient();
  await getAuthenticatedUserId();

  const { data, error } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .download(storagePath);

  if (error || !data) {
    console.error('[MemoriesDownload] Storage download failed:', {
      bucket: SUPABASE_BUCKET,
      storagePath,
      error,
    });
    throw new Error(
      error?.message || 'Unable to download original photograph from Supabase Storage.'
    );
  }

  return data;
}

export async function uploadMemoriesToSupabase(
  drafts: UploadMemoryDraft[],
  onProgress?: (state: UploadProgressState) => void
): Promise<CoupleMemory[]> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  if (drafts.length === 0) return [];

  const uploaded: CoupleMemory[] = [];
  const total = drafts.length;

  for (let i = 0; i < total; i++) {
    const draft = drafts[i];
    const { file, title, caption, date } = draft;

    if (!isSupportedImageFile(file)) {
      throw new Error(
        `"${file.name}" is not a supported JPG, JPEG, PNG, or WEBP photograph.`
      );
    }
    if (file.size === 0) {
      throw new Error(`"${file.name}" is empty.`);
    }
    if (file.size > MAX_PHOTO_FILE_BYTES) {
      throw new Error(
        `"${file.name}" (${formatFileSize(file.size)}) exceeds the 25 MB upload limit.`
      );
    }

    onProgress?.({
      completed: i,
      total,
      currentTitle: title || file.name,
      percent: Math.round(((i + 0.15) / total) * 100),
    });

    // Step 1: Upload photograph to private Supabase Storage bucket
    const storagePath = buildUserStoragePath(userId, file.name);
    const contentType = resolveUploadMimeType(file);

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .upload(storagePath, file, {
        contentType,
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError || !uploadData?.path) {
      console.error('[MemoriesUpload] Supabase Storage upload failed:', {
        bucket: SUPABASE_BUCKET,
        storagePath,
        contentType,
        fileSize: file.size,
        uploadError,
      });
      const rawMessage = uploadError?.message || 'No storage path returned.';
      const rlsHint = /row-level security/i.test(rawMessage)
        ? ' Apply the storage.objects RLS policies from supabase/schema.sql (or Storage → file_storage → Policies in Supabase Dashboard).'
        : '';
      throw new Error(
        `Storage upload failed for "${title || file.name}" (bucket "${SUPABASE_BUCKET}"): ${rawMessage}${rlsHint}`
      );
    }

    const confirmedStoragePath = uploadData.path || storagePath;

    onProgress?.({
      completed: i,
      total,
      currentTitle: title || file.name,
      percent: Math.round(((i + 0.6) / total) * 100),
    });

    // Step 2: Insert metadata record into public.memories
    const encodedCaption = encodeMemoryCaption(title, caption, date);
    const insertPayload = {
      user_id: userId,
      storage_path: confirmedStoragePath,
      caption: encodedCaption,
    };

    const { data: insertedRow, error: dbError } = await supabase
      .from('memories')
      .insert(insertPayload)
      .select('id, user_id, storage_path, caption, created_at')
      .single();

    const row = insertedRow as MemoryRow | null;

    if (dbError || !row || !row.id || !row.user_id || !row.storage_path) {
      console.error('[MemoriesUpload] Database INSERT into public.memories failed:', {
        insertPayload,
        dbError: dbError
          ? {
              code: dbError.code,
              message: dbError.message,
              details: dbError.details,
              hint: dbError.hint,
            }
          : null,
        insertedRow,
      });

      // Step 3 (Failure Cleanup): Remove orphaned Storage object
      const { error: cleanupError } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .remove([confirmedStoragePath]);

      if (cleanupError) {
        console.error('[MemoriesUpload] Orphaned Storage cleanup failed:', {
          bucket: SUPABASE_BUCKET,
          storagePath: confirmedStoragePath,
          cleanupError,
        });
      }

      const dbReason = dbError
        ? [dbError.message, dbError.details, dbError.hint].filter(Boolean).join(' — ')
        : 'Insert returned no verified record (missing id, user_id, or storage_path).';

      const cleanupNote = cleanupError
        ? ` Orphaned Storage cleanup also failed (${cleanupError.message}).`
        : ' The uploaded Storage file was rolled back cleanly.';

      throw new Error(
        `Database save to public.memories failed for "${title || file.name}": ${dbReason}.${cleanupNote}`
      );
    }

    // Step 4: Generate private signed URL for immediate display
    const { signedUrl, expiresAt } = await refreshMemorySignedUrl(row.storage_path);
    uploaded.push(mapRowToMemory(row, signedUrl, expiresAt));

    onProgress?.({
      completed: i + 1,
      total,
      currentTitle: title || file.name,
      percent: Math.round(((i + 1) / total) * 100),
    });
  }

  return uploaded;
}

export async function updateSupabaseMemoryCaption(
  id: string,
  patch: { title: string; caption: string; date?: string }
): Promise<void> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  const encoded = encodeMemoryCaption(patch.title, patch.caption, patch.date);
  const { data, error } = await supabase
    .from('memories')
    .update({ caption: encoded })
    .eq('id', id)
    .eq('user_id', userId)
    .select('id')
    .single();

  if (error || !data) {
    console.error('[MemoriesUpdate] Failed to update public.memories row:', {
      id,
      userId,
      error,
    });
    throw new Error(error?.message || 'Unable to update memory caption.');
  }
}

export async function deleteSupabaseMemory(memory: CoupleMemory): Promise<void> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  if (memory.userId && memory.userId !== userId) {
    throw new Error('You do not have permission to delete this photograph.');
  }

  if (memory.storagePath) {
    const { error: storageError } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .remove([memory.storagePath]);

    if (storageError) {
      console.error('[MemoriesDelete] Storage deletion failed:', {
        bucket: SUPABASE_BUCKET,
        storagePath: memory.storagePath,
        storageError,
      });
      throw new Error(
        `Could not remove file from Supabase Storage: ${storageError.message}`
      );
    }
  }

  const { error: dbError } = await supabase
    .from('memories')
    .delete()
    .eq('id', memory.id)
    .eq('user_id', userId);

  if (dbError) {
    console.error('[MemoriesDelete] Database deletion failed:', {
      id: memory.id,
      userId,
      dbError,
    });
    throw new Error(
      `Storage file removed, but database record deletion failed: ${dbError.message}`
    );
  }
}

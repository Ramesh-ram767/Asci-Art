import {
  requireSupabaseClient,
  SUPABASE_BUCKET,
} from '../lib/supabaseClient';
import type { SavedArtwork } from '../types/expansion';

const SIGNED_URL_TTL_SECONDS = 3600;

interface ArtworkRow {
  id: string;
  user_id: string;
  title: string;
  original_storage_path: string | null;
  artwork_storage_path: string;
  art_style: string;
  created_at: string;
  updated_at: string;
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
  return cleaned || 'artwork.png';
}

async function getAuthenticatedUserId(): Promise<string> {
  const supabase = requireSupabaseClient();
  const { data: sessionData, error: sessionErr } =
    await supabase.auth.getSession();
  if (sessionErr || !sessionData.session) {
    throw new Error('Please sign in to access your saved artworks.');
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Unable to verify your authenticated session.');
  }
  return data.user.id;
}

export async function fetchUserArtworks(): Promise<SavedArtwork[]> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  const { data, error } = await supabase
    .from('artworks')
    .select(
      'id, user_id, title, original_storage_path, artwork_storage_path, art_style, created_at, updated_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[ArtworksFetch] Failed to query public.artworks:', error);
    throw new Error(error.message || 'Unable to load your saved artworks.');
  }

  const rows = (data ?? []) as ArtworkRow[];
  if (rows.length === 0) return [];

  const pathsToSign = Array.from(
    new Set(
      rows.flatMap((r) =>
        r.original_storage_path
          ? [r.artwork_storage_path, r.original_storage_path]
          : [r.artwork_storage_path]
      )
    )
  );

  const { data: signedEntries, error: signErr } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .createSignedUrls(pathsToSign, SIGNED_URL_TTL_SECONDS);

  if (signErr) {
    throw new Error(signErr.message || 'Unable to generate private artwork URLs.');
  }

  const urlMap = new Map<string, string>();
  for (const entry of signedEntries ?? []) {
    if (entry.path && entry.signedUrl && !entry.error) {
      urlMap.set(entry.path, entry.signedUrl);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    title: row.title,
    originalStoragePath: row.original_storage_path,
    artworkStoragePath: row.artwork_storage_path,
    artStyle: row.art_style,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    signedUrl: urlMap.get(row.artwork_storage_path) ?? '',
    originalSignedUrl: row.original_storage_path
      ? urlMap.get(row.original_storage_path)
      : undefined,
  }));
}

export async function saveArtworkToSupabase(params: {
  title: string;
  artStyle: string;
  editedBlob: Blob;
  originalFile?: File | null;
  existingOriginalStoragePath?: string | null;
}): Promise<SavedArtwork> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  const cleanTitle = params.title.trim() || 'Untitled Artwork';
  const uploadedPathsToRollback: string[] = [];

  try {
    let originalPath: string | null = params.existingOriginalStoragePath ?? null;

    // Preserve original separately under user-scoped artworks/originals/ if uploaded directly
    if (!originalPath && params.originalFile) {
      const origName = sanitizeFilename(params.originalFile.name);
      const origPath = `${userId}/artworks/originals/${generateUuid()}-${origName}`;
      const mime =
        params.originalFile.type === 'image/jpg'
          ? 'image/jpeg'
          : params.originalFile.type || 'image/jpeg';

      const { error: origErr } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .upload(origPath, params.originalFile, {
          contentType: mime,
          cacheControl: '3600',
          upsert: false,
        });

      if (origErr) {
        throw new Error(`Original photo upload failed: ${origErr.message}`);
      }
      originalPath = origPath;
      uploadedPathsToRollback.push(origPath);
    }

    const editedPath = `${userId}/artworks/edited/${generateUuid()}-${sanitizeFilename(
      cleanTitle
    )}.png`;

    const { error: editedErr } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .upload(editedPath, params.editedBlob, {
        contentType: 'image/png',
        cacheControl: '3600',
        upsert: false,
      });

    if (editedErr) {
      throw new Error(`Artwork upload failed: ${editedErr.message}`);
    }
    uploadedPathsToRollback.push(editedPath);

    const { data: insertedRow, error: dbError } = await supabase
      .from('artworks')
      .insert({
        user_id: userId,
        title: cleanTitle,
        original_storage_path: originalPath,
        artwork_storage_path: editedPath,
        art_style: params.artStyle,
      })
      .select(
        'id, user_id, title, original_storage_path, artwork_storage_path, art_style, created_at, updated_at'
      )
      .single();

    const row = insertedRow as ArtworkRow | null;
    if (dbError || !row || !row.id || !row.artwork_storage_path) {
      throw new Error(
        dbError?.message || 'Saving artwork metadata to public.artworks failed.'
      );
    }

    const { data: signed } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .createSignedUrl(row.artwork_storage_path, SIGNED_URL_TTL_SECONDS);

    return {
      id: row.id,
      userId: row.user_id,
      title: row.title,
      originalStoragePath: row.original_storage_path,
      artworkStoragePath: row.artwork_storage_path,
      artStyle: row.art_style,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      signedUrl: signed?.signedUrl ?? '',
    };
  } catch (err) {
    if (uploadedPathsToRollback.length > 0) {
      const { error: cleanupErr } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .remove(uploadedPathsToRollback);
      if (cleanupErr) {
        console.error('[ArtworksSave] Rollback cleanup failed:', cleanupErr);
      }
    }
    console.error('[ArtworksSave] Save artwork failed:', err);
    throw err;
  }
}

export async function renameArtworkInSupabase(
  id: string,
  title: string
): Promise<void> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new Error('Artwork title cannot be empty.');
  }

  const { data, error } = await supabase
    .from('artworks')
    .update({ title: cleanTitle })
    .eq('id', id)
    .eq('user_id', userId)
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Unable to rename artwork.');
  }
}

export async function downloadArtworkBlob(storagePath: string): Promise<Blob> {
  const supabase = requireSupabaseClient();
  await getAuthenticatedUserId();

  const { data, error } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .download(storagePath);

  if (error || !data) {
    throw new Error(error?.message || 'Unable to download artwork file.');
  }
  return data;
}

export async function deleteArtworkFromSupabase(
  artwork: SavedArtwork
): Promise<void> {
  const supabase = requireSupabaseClient();
  const userId = await getAuthenticatedUserId();

  if (artwork.userId !== userId) {
    throw new Error('You do not have permission to delete this artwork.');
  }

  // Only delete the edited artwork file (never delete a shared original memory photo!)
  const filesToRemove = [artwork.artworkStoragePath];
  if (
    artwork.originalStoragePath &&
    artwork.originalStoragePath.startsWith(`${userId}/artworks/originals/`)
  ) {
    filesToRemove.push(artwork.originalStoragePath);
  }

  const { error: storageErr } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .remove(filesToRemove);

  if (storageErr) {
    throw new Error(`Storage deletion failed: ${storageErr.message}`);
  }

  const { error: dbErr } = await supabase
    .from('artworks')
    .delete()
    .eq('id', artwork.id)
    .eq('user_id', userId);

  if (dbErr) {
    throw new Error(
      `Storage file removed, but artwork record deletion failed: ${dbErr.message}`
    );
  }
}

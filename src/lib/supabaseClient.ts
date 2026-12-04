import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface MemoryRow {
  id: string;
  user_id: string;
  storage_path: string;
  caption: string | null;
  created_at: string;
}

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const rawPublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
const rawBucket = import.meta.env.VITE_SUPABASE_BUCKET?.trim() || 'file_storage';

function validateConfig(): string | null {
  if (!rawUrl || !rawPublishableKey) {
    return 'Missing Supabase configuration. Please set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env file.';
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'VITE_SUPABASE_URL must be a valid HTTP/HTTPS URL.';
    }
  } catch {
    return 'VITE_SUPABASE_URL is not a valid URL.';
  }
  if (/service_role/i.test(rawPublishableKey) || rawPublishableKey.startsWith('sb_secret_')) {
    return 'Unsafe key detected in VITE_SUPABASE_PUBLISHABLE_KEY. Never use a secret or service_role key in browser code.';
  }
  return null;
}

export const supabaseConfigError: string | null = validateConfig();
export const isSupabaseConfigured = supabaseConfigError === null;
export const SUPABASE_BUCKET = rawBucket;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawPublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function requireSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      supabaseConfigError ??
        'Supabase client is not initialized. Check your environment configuration.'
    );
  }
  return supabase;
}

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseMode = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseMode
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

const TOKEN_KEY = 'inzutrack_sb_session_token';

export function getStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredSessionToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function uploadReceiptToSupabase(file: File): Promise<string> {
  if (!supabase) throw new Error('Supabase client is not configured.');

  const extMatch = file.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|pdf)$/);
  const ext = extMatch ? extMatch[0] : '.bin';
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const objectPath = `${uuid}${ext}`;

  const { error } = await supabase.storage.from('receipts').upload(objectPath, file, {
    contentType: file.type || undefined,
    upsert: false,
  });

  if (error) {
    throw new Error(`Receipt upload failed: ${error.message}`);
  }

  const { data } = supabase.storage.from('receipts').getPublicUrl(objectPath);
  return data.publicUrl;
}

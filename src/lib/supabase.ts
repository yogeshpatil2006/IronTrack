import { createClient, SupabaseClient } from "@supabase/supabase-js";

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || "";
const envAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || "";

export function isValidSupabaseUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes("your-project-id")) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Validates public Supabase client keys, supporting both:
 * - New publishable keys (`sb_publishable_...`)
 * - Legacy JWT anon keys (`eyJ...`)
 * Rejects placeholders and server-only secret keys (`sb_secret_...`).
 */
export function isValidSupabaseClientKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed || trimmed.includes("your-supabase-anon-key")) return false;
  if (/\s/.test(trimmed)) return false;
  if (trimmed.startsWith("sb_secret_")) return false;

  if (trimmed.startsWith("sb_publishable_")) {
    return /^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(trimmed);
  }

  // Legacy Supabase JWT anon key (three Base64URL segments starting with eyJ)
  if (trimmed.startsWith("eyJ")) {
    return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trimmed);
  }

  return trimmed.length >= 20;
}

export const SUPABASE_CONFIGURED =
  isValidSupabaseUrl(envUrl) && isValidSupabaseClientKey(envAnonKey);

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_CONFIGURED) return null;
  if (!clientInstance) {
    clientInstance = createClient(envUrl, envAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: "irontrack_supabase_auth_v2",
      },
    });
  }
  return clientInstance;
}

export function getMissingSupabaseMessage(): string {
  const missing: string[] = [];
  if (!isValidSupabaseUrl(envUrl)) missing.push("VITE_SUPABASE_URL");
  if (!isValidSupabaseClientKey(envAnonKey)) missing.push("VITE_SUPABASE_ANON_KEY");
  return missing.length > 0
    ? `Missing valid environment variables: ${missing.join(", ")}`
    : "";
}

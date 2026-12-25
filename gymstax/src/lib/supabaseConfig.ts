/**
 * Supabase environment configuration & validation helpers.
 * Filters out template placeholder strings so a valid publishable/anon key is
 * never shadowed by an unedited placeholder variable.
 */

const PLACEHOLDER_PATTERNS = [
  'your-project.supabase.co',
  'your-anon-key',
  'your-anon-or-publishable-key',
  'placeholder',
  '<your',
  'changeme',
  'replace-me'
];

export function isPlaceholderValue(value: string | undefined | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
}

function isValidSupabaseUrl(rawUrl: string | undefined | null): boolean {
  if (isPlaceholderValue(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl!.trim());
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    return (isHttps || isLocalHttp) && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function pickFirstValidEnvValue(candidates: Array<string | undefined>): string {
  for (const candidate of candidates) {
    if (candidate && !isPlaceholderValue(candidate)) {
      return candidate.trim();
    }
  }
  return '';
}

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
export const supabaseUrl: string = isValidSupabaseUrl(rawUrl) ? rawUrl : '';

export const supabaseKey: string = pickFirstValidEnvValue([
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  import.meta.env.VITE_SUPABASE_KEY
]);

export function getSupabaseConfigIssue(): string | null {
  if (!rawUrl || isPlaceholderValue(rawUrl)) {
    return 'Supabase URL is missing or still set to a placeholder in .env (VITE_SUPABASE_URL).';
  }
  if (!isValidSupabaseUrl(rawUrl)) {
    return 'Supabase URL (VITE_SUPABASE_URL) is not a valid HTTPS URL.';
  }
  if (!supabaseKey) {
    return 'Supabase API key is missing or still set to a placeholder in .env (VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY).';
  }
  return null;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfigIssue() === null;
}

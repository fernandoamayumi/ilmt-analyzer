export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/**
 * E-mails com acesso ao sistema (separados por vírgula). Só é lido no servidor.
 * Se estiver vazio, ninguém entra: o acesso é fechado por padrão.
 */
export function isEmailAllowed(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.ALLOWED_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

/** Sem as variáveis do Supabase o sistema roda sem login e sem histórico. */
export const supabaseEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

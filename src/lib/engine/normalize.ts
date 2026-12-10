/** Padroniza o hostname: remove espaços e domínio, converte para maiúsculas. */
export function normalizeHostname(value: string | undefined | null): string {
  if (!value) return '';
  return value.trim().split('.')[0].trim().toUpperCase();
}

/**
 * Lê datas nos formatos mais comuns das exportações:
 * yyyy-MM-dd HH:mm:ss, dd/MM/yyyy HH:mm (padrão Brasil) e MM/dd/yyyy hh:mm AM/PM.
 * Datas com barra são lidas como dia/mês, a menos que o segundo número passe de 12.
 */
export function parseDate(value: string | undefined | null): Date | null {
  if (!value) return null;
  const s = value.trim();
  if (!s) return null;

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return build(+m[1], +m[2], +m[3], m[4], m[5], m[6]);

  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?/.exec(s);
  if (m) {
    let a = +m[1];
    let b = +m[2];
    if (b > 12 && a <= 12) [a, b] = [b, a]; // formato americano
    let h = m[4] ? +m[4] : 0;
    if (m[7]) {
      const pm = m[7].toLowerCase() === 'pm';
      if (pm && h < 12) h += 12;
      if (!pm && h === 12) h = 0;
    }
    return build(+m[3], b, a, String(h), m[5], m[6]);
  }

  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t);
}

function build(y: number, mo: number, d: number, h?: string, mi?: string, se?: string): Date | null {
  const date = new Date(y, mo - 1, d, h ? +h : 0, mi ? +mi : 0, se ? +se : 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const DAY_MS = 86_400_000;
export const daysBetween = (from: Date, to: Date) => Math.floor((to.getTime() - from.getTime()) / DAY_MS);

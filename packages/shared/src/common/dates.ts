export const SCHOOL_TIMEZONE = 'Africa/Porto-Novo';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  timeZone: SCHOOL_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** Affiche une date au format JJ/MM/AAAA, dans le fuseau Africa/Porto-Novo. */
export function formatDate(date: Date | string): string {
  return dateFormatter.format(typeof date === 'string' ? new Date(date) : date);
}

/** Date du jour (AAAA-MM-JJ) dans le fuseau de l'école, pour l'appel et les échéances. */
export function todayIsoDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SCHOOL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts; // en-CA donne déjà AAAA-MM-JJ
}

/** Vraie date du calendrier au format AAAA-MM-JJ (refuse le 31 février). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** « 21/09/2026 » ou « 1/9/2026 » → « 2026-09-21 » ; null si incomplète ou impossible. */
export function parseFrenchDate(text: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, d = '', m = '', y = ''] = match;
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isIsoDate(iso) ? iso : null;
}

/** Ajoute les barres obliques pendant la frappe : « 21092026 » → « 21/09/2026 ». */
export function maskFrenchDate(text: string): string {
  return text
    .replace(/[^\d/]/g, '')
    .replace(/^(\d{2})(\d+)/, '$1/$2')
    .replace(/^(\d{1,2}\/\d{2})(\d+)/, '$1/$2')
    .slice(0, 10);
}

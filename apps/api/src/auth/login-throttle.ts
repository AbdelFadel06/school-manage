/**
 * Limitation des tentatives de connexion.
 * Les échecs sont déjà inscrits au journal (`auth.login_failed`) : on les recompte,
 * sans dépendance ni stockage en plus, et la règle vaut pour toutes les instances de l'API.
 */

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
/** Échecs tolérés pour un même identifiant (e-mail ou téléphone) dans la fenêtre. */
export const MAX_FAILURES_PER_IDENTIFIER = 5;
/**
 * Échecs tolérés depuis une même adresse IP (plusieurs identifiants essayés).
 * Réglable (LOGIN_IP_MAX_FAILURES) : grand réseau d'école derrière une seule IP, tests E2E.
 */
export const maxFailuresPerIp = (): number => Number(process.env.LOGIN_IP_MAX_FAILURES) || 20;

/**
 * Durée de blocage restante (ms), 0 si la connexion est permise.
 * Blocage dès `max` échecs dans la fenêtre ; il se lève quand le plus ancien
 * de ces `max` échecs sort de la fenêtre.
 *
 * @param failures dates des échecs comptés (déjà filtrés : fenêtre, dernier succès)
 */
export function lockoutRemainingMs(failures: readonly Date[], max: number, now: Date): number {
  if (failures.length < max) return 0;
  const recent = [...failures].sort((a, b) => b.getTime() - a.getTime()).slice(0, max);
  const oldest = recent[max - 1];
  if (!oldest) return 0;
  return Math.max(0, oldest.getTime() + LOGIN_WINDOW_MS - now.getTime());
}

/** « Réessayez dans 12 minutes. » (arrondi à la minute supérieure). */
export function lockoutMessage(remainingMs: number): string {
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `Trop de tentatives de connexion. Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.`;
}

/** Clé stable d'un identifiant saisi : e-mail en minuscules ou téléphone au format +229. */
export function identifierKey(
  parsed: { email: string } | { phone: string } | null,
  raw: string,
): string {
  if (parsed) return 'email' in parsed ? parsed.email : parsed.phone;
  return raw.trim().toLowerCase().slice(0, 160);
}

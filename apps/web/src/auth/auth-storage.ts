import type { AuthUser } from '@ecole/shared';
import { parseAuthUser } from './auth-guards';

// Copie locale de l'utilisateur : l'application reste utilisable hors ligne
// (le cookie de session, lui, n'est pas lisible par JavaScript).
const USER_KEY = 'ecole.user';

export function readCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return parseAuthUser(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeCachedUser(user: AuthUser | null): void {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

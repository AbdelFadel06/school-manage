import type { Request } from 'express';
import type { AuthUser } from '@ecole/shared';

export interface SessionPayload {
  sub: string; // id de la personne
  sid: string | null; // école active (null : pas encore choisie)
}

/** Utilisateur de la requête : ce que voit le front, plus le rattachement actif. */
export interface SessionUser extends AuthUser {
  membershipId: string | null;
}

export interface AuthenticatedRequest extends Request {
  user: SessionUser;
}

export const SESSION_COOKIE = 'ecole_session';
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours : connexion instable, éviter les reconnexions

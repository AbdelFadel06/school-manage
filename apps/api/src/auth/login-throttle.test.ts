import { describe, expect, it } from 'vitest';
import {
  identifierKey,
  lockoutMessage,
  lockoutRemainingMs,
  LOGIN_WINDOW_MS,
} from './login-throttle.js';

const now = new Date('2026-12-11T10:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

describe('lockoutRemainingMs', () => {
  it('permet la connexion sous le seuil', () => {
    expect(lockoutRemainingMs([minutesAgo(1), minutesAgo(2)], 5, now)).toBe(0);
  });

  it('bloque au 5e échec jusqu’à ce que le plus ancien sorte de la fenêtre', () => {
    const failures = [1, 2, 3, 4, 10].map(minutesAgo);
    expect(lockoutRemainingMs(failures, 5, now)).toBe(LOGIN_WINDOW_MS - 10 * 60_000);
  });

  it('ne compte que les échecs les plus récents', () => {
    // 6 échecs : le blocage dépend du 5e plus récent (4 min), pas du 6e (14 min)
    const failures = [14, 1, 2, 3, 4, 0].map(minutesAgo);
    expect(lockoutRemainingMs(failures, 5, now)).toBe(LOGIN_WINDOW_MS - 4 * 60_000);
  });

  it('lève le blocage une fois la fenêtre passée', () => {
    expect(lockoutRemainingMs([15, 16, 17, 18, 19].map(minutesAgo), 5, now)).toBe(0);
  });
});

describe('lockoutMessage', () => {
  it('arrondit à la minute supérieure', () => {
    expect(lockoutMessage(30_000)).toBe(
      'Trop de tentatives de connexion. Réessayez dans 1 minute.',
    );
    expect(lockoutMessage(11 * 60_000 + 1)).toBe(
      'Trop de tentatives de connexion. Réessayez dans 12 minutes.',
    );
  });
});

describe('identifierKey', () => {
  it('normalise e-mail et téléphone', () => {
    expect(identifierKey({ email: 'a@b.bj' }, ' A@B.BJ ')).toBe('a@b.bj');
    expect(identifierKey({ phone: '+2290197000001' }, '01 97 00 00 01')).toBe('+2290197000001');
    expect(identifierKey(null, '  Inconnu ')).toBe('inconnu');
  });
});

import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.js';

describe('mots de passe', () => {
  it('vérifie le bon mot de passe et refuse le mauvais', async () => {
    const stored = await hashPassword('Cotonou2026!');
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('Cotonou2026!', stored)).toBe(true);
    expect(await verifyPassword('cotonou2026!', stored)).toBe(false);
  });

  it('produit un hash différent à chaque fois (sel aléatoire)', async () => {
    expect(await hashPassword('secret123')).not.toBe(await hashPassword('secret123'));
  });

  it('refuse un hash mal formé', async () => {
    expect(await verifyPassword('x', 'n-importe-quoi')).toBe(false);
  });
});

describe('mots de passe provisoires', () => {
  it('sont lisibles, sans caractère ambigu, et tous différents', async () => {
    const { generateTemporaryPassword } = await import('./password.js');
    const all = Array.from({ length: 200 }, generateTemporaryPassword);
    for (const p of all) expect(p).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/);
    expect(new Set(all).size).toBe(all.length);
  });
});

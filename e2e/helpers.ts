import { execFileSync } from 'node:child_process';
import { expect, type Locator, type Page } from '@playwright/test';

const E2E_DATABASE_URL = 'postgresql://ecole:ecole@localhost:5434/ecole_e2e';
const SHOTS = process.env.E2E_SCREENSHOTS_DIR;

export const shot = async (page: Page, name: string, fullPage = false) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
};

/** Crée le gestionnaire de la plateforme avec la commande serveur ; renvoie son mot de passe provisoire. */
export function createPlatformAdmin(email: string, name: string): string {
  const out = execFileSync(
    'node',
    ['dist/cli/create-platform-admin.js', '--email', email, '--name', name],
    {
      cwd: 'apps/api',
      env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
      encoding: 'utf8',
    },
  );
  const match = /Mot de passe provisoire : (\S+)/.exec(out);
  if (!match?.[1]) throw new Error(`Sortie inattendue : ${out}`);
  return match[1];
}

export async function login(page: Page, identifier: string, password: string) {
  await page.goto('/connexion');
  await page.getByLabel('E-mail ou téléphone').fill(identifier);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

export async function setOwnPassword(page: Page, temporary: string, password: string) {
  await expect(page).toHaveURL(/\/mot-de-passe$/);
  await page.getByLabel('Mot de passe provisoire').fill(temporary);
  await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(password);
  await page.getByLabel('Confirmer le nouveau mot de passe').fill(password);
  await page.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Menu du compte' }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/connexion$/);
}

export async function readTemporaryPassword(page: Page): Promise<string> {
  const value = await page.getByTestId('temporary-password').textContent();
  if (!value) throw new Error('Mot de passe provisoire absent');
  return value.trim();
}

/**
 * Prépare par l'API une école et son promoteur, puis connecte la page avec ce compte
 * (mot de passe définitif déjà choisi). Pour les tests qui commencent dans l'école.
 */
export async function setupSchoolAndLogin(
  page: Page,
  run: string,
): Promise<{ schoolName: string; email: string; password: string }> {
  const request = page.request;
  const adminEmail = `admin-${run}@test.bj`.toLowerCase();
  const adminTemp = createPlatformAdmin(adminEmail, 'Gestion Tests');
  const ok = async (res: Awaited<ReturnType<typeof request.post>>) => {
    if (!res.ok()) throw new Error(`${res.url()} → ${res.status()} ${await res.text()}`);
    return res;
  };
  const changePassword = (current: string, next: string) =>
    request
      .post('/api/auth/change-password', {
        data: { currentPassword: current, newPassword: next, confirmPassword: next },
      })
      .then(ok);

  await request
    .post('/api/auth/login', { data: { identifier: adminEmail, password: adminTemp } })
    .then(ok);
  await changePassword(adminTemp, 'admin-tests-2026');
  const schoolName = `Collège Test ${run}`;
  const email = `promoteur-${run}@test.bj`.toLowerCase();
  const created = (await (
    await request
      .post('/api/platform/schools', {
        data: {
          schoolName,
          matriculePrefix: run.slice(0, 6),
          adminFullName: 'Adjovi Marc',
          adminEmail: email,
          adminPhone: '',
          adminRoleKey: 'FOUNDER',
        },
      })
      .then(ok)
  ).json()) as { temporaryPassword: string };
  await request.post('/api/auth/logout').then(ok);

  const password = 'promoteur-tests-2026';
  await request
    .post('/api/auth/login', { data: { identifier: email, password: created.temporaryPassword } })
    .then(ok);
  await changePassword(created.temporaryPassword, password);
  return { schoolName, email, password };
}

/** Éléments sur la même ligne : même haut et même bas, au pixel près. */
export async function expectSameLine(a: Locator, b: Locator) {
  const [boxA, boxB] = [await a.boundingBox(), await b.boundingBox()];
  expect(Math.abs(boxA!.y - boxB!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxA!.height - boxB!.height)).toBeLessThanOrEqual(1);
}

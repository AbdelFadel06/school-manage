import { expect, test } from '@playwright/test';
import {
  createPlatformAdmin,
  login,
  logout,
  readTemporaryPassword,
  setOwnPassword,
  shot,
} from './helpers';

// Base E2E dédiée (voir playwright.config.ts). Identifiants uniques à chaque lancement :
// le test peut tourner plusieurs fois sans rien effacer.
const RUN = Date.now().toString(36).slice(-5).toUpperCase();
const PHONE_DIGITS = `0196${String(Date.now()).slice(-6)}`;
test('plateforme → école → promoteur → rôles → personnel', async ({ page }) => {
  // 1. Gestionnaire de la plateforme : mot de passe provisoire à remplacer
  const adminTemp = createPlatformAdmin(
    `plateforme-${RUN}@test.bj`.toLowerCase(),
    'Gestion Plateforme',
  );
  await login(page, `plateforme-${RUN}@test.bj`.toLowerCase(), adminTemp);
  await setOwnPassword(page, adminTemp, 'plateforme-2026');
  await expect(page).toHaveURL(/\/plateforme$/);
  await expect(page.getByRole('heading', { name: 'Écoles de la plateforme' })).toBeVisible();

  // 2. Création d'une école et de son promoteur
  await page.getByRole('button', { name: 'Nouvelle école' }).first().click();
  await page.getByRole('button', { name: "Créer l'école" }).click();
  await expect(page.getByText('Nom trop court').first()).toBeVisible();
  await page.getByLabel("Nom de l'établissement").fill(`Complexe Scolaire Les Bambins ${RUN}`);
  await page.getByLabel('Préfixe des matricules').fill(`b${RUN}`);
  await page.getByLabel('Nom et prénoms').fill('Dossou Afi');
  await page.getByLabel('Adresse e-mail').fill(`promoteur-${RUN}@bambins.bj`);
  await shot(page, '1-plateforme-nouvelle-ecole');
  await page.getByRole('button', { name: "Créer l'école" }).click();
  const founderTemp = await readTemporaryPassword(page);
  await shot(page, '2-identifiants-provisoires');
  await page.getByRole('button', { name: 'Terminé' }).click();
  await expect(page.getByText(`Complexe Scolaire Les Bambins ${RUN}`)).toBeVisible();
  await logout(page);

  // 3. Le promoteur se connecte, change son mot de passe, voit son tableau de bord
  await login(page, `PROMOTEUR-${RUN}@bambins.bj`, 'mauvais-mdp');
  await expect(page.getByText('Identifiant ou mot de passe incorrect')).toBeVisible();
  await login(page, `PROMOTEUR-${RUN}@bambins.bj`, founderTemp);
  await setOwnPassword(page, founderTemp, 'bambins-2026');
  await expect(page.getByRole('heading', { name: 'Bonjour Afi' })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText(`Complexe Scolaire Les Bambins ${RUN}`);
  await expect(page.getByText('Pour bien démarrer')).toBeVisible();

  // 4. Rôles : les 9 rôles par défaut, création d'un rôle propre à l'école
  await page.goto('/parametres/roles');
  await expect(page.getByRole('heading', { name: 'Rôles et permissions' })).toBeVisible();
  for (const name of [
    'Promoteur / Fondateur',
    'Censeur / Directeur des études',
    'Surveillant général',
    'Caissier',
    'Secrétaire',
    'Enseignant',
  ]) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await shot(page, '3-roles-mobile', true);
  await page.getByRole('button', { name: 'Nouveau rôle' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(dialog.getByText('Cochez au moins une permission')).toBeVisible();
  await dialog.getByLabel('Intitulé').fill("Chef d'atelier");
  // Cocher « Saisir les notes de ses classes » coche aussi « Voir les notes de ses classes »
  await dialog.getByLabel('Saisir les notes de ses classes').check();
  await expect(dialog.getByLabel('Voir les notes de ses classes')).toBeChecked();
  await shot(page, '4-role-formulaire');
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(page.getByRole('heading', { name: "Chef d'atelier" })).toBeVisible();
  await expect(page.getByText("Créé par l'école")).toBeVisible();

  // 5. Comptes : un caissier, identifié par son téléphone
  await page.goto('/parametres/utilisateurs');
  await page.getByRole('button', { name: 'Ajouter une personne' }).click();
  await page.getByLabel('Nom et prénoms').fill('Kossi Agbo');
  await page.getByRole('combobox', { name: 'Rôle' }).click();
  await page.getByRole('option', { name: 'Caissier' }).click();
  await page.getByLabel('Téléphone').fill(PHONE_DIGITS.replace(/(\d{2})(?=\d)/g, '$1 '));
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  const cashierTemp = await readTemporaryPassword(page);
  await expect(page.getByRole('dialog')).toContainText(
    PHONE_DIGITS.replace(/(\d{2})(?=\d)/g, '$1 '),
  );
  await page.getByRole('button', { name: 'Terminé' }).click();
  await expect(page.getByRole('button', { name: /Kossi Agbo/ })).toBeVisible();
  await expect(page.getByText('Mot de passe provisoire').first()).toBeVisible();
  await shot(page, '5-comptes-mobile', true);

  await page.setViewportSize({ width: 1366, height: 860 });
  await shot(page, '6-comptes-desktop');
  await page.goto('/parametres/roles');
  await shot(page, '7-roles-desktop', true);
  await page.setViewportSize({ width: 412, height: 915 });
  await logout(page);

  // 6. Le caissier : connexion par téléphone, accès limité
  await login(page, PHONE_DIGITS, cashierTemp);
  await setOwnPassword(page, cashierTemp, 'caisse-2026');
  await expect(page).toHaveURL(/\/eleves$/); // pas de tableau de bord pour ce rôle
  const nav = page.getByRole('navigation', { name: 'Navigation principale' }).last();
  await expect(nav.getByRole('link', { name: 'Paiements' })).toBeVisible();
  await expect(nav.getByText('Paramètres')).toHaveCount(0);

  // Le serveur refuse ce que le rôle ne permet pas, même en appel direct
  expect((await page.request.get('/api/staff')).status()).toBe(403);
  expect((await page.request.get('/api/platform/schools')).status()).toBe(403);
  await page.goto('/parametres/roles');
  await expect(page.getByText("Vous n'avez pas accès à cette page.")).toBeVisible();
});

test('trop de mots de passe erronés : identifiant bloqué 15 minutes', async ({ page }) => {
  const identifier = `inconnu-${Date.now().toString(36)}@test.bj`;
  for (let i = 0; i < 5; i++) {
    await login(page, identifier, `essai-${i}`);
    await expect(page.getByText('Identifiant ou mot de passe incorrect')).toBeVisible();
  }
  await login(page, identifier, 'essai-6');
  await expect(
    page.getByText('Trop de tentatives de connexion. Réessayez dans 15 minutes.'),
  ).toBeVisible();
});

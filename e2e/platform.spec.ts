import { expect, test } from '@playwright/test';
import {
  createPlatformAdmin,
  login,
  logout,
  readTemporaryPassword,
  setOwnPassword,
  shot,
} from './helpers';

// Identifiants uniques (préfixe « S » pour ne jamais croiser le test access.spec.ts).
const RUN = `S${Date.now().toString(36).slice(-4).toUpperCase()}`;
const ADMIN_EMAIL = `support-${RUN}@test.bj`.toLowerCase();
const FOUNDER_EMAIL = `directeur-${RUN}@support.bj`.toLowerCase();
const SCHOOL = `École Support ${RUN}`;
const ROLE = `Économe ${RUN}`;

test('support plateforme : réinitialisation, rôles, suspension, journal', async ({ page }) => {
  // 1. Gestionnaire de la plateforme + une école
  const adminTemp = createPlatformAdmin(ADMIN_EMAIL, 'Gestion Support');
  await login(page, ADMIN_EMAIL, adminTemp);
  await setOwnPassword(page, adminTemp, 'support-2026');
  await page.getByRole('button', { name: 'Nouvelle école' }).first().click();
  await page.getByLabel("Nom de l'établissement").fill(SCHOOL);
  await page.getByLabel('Préfixe des matricules').fill(RUN);
  await page.getByLabel('Nom et prénoms').fill('Houngbo Jean');
  await page.getByLabel('Adresse e-mail').fill(FOUNDER_EMAIL);
  await page.getByRole('button', { name: "Créer l'école" }).click();
  await readTemporaryPassword(page);
  await page.getByRole('button', { name: 'Terminé' }).click();

  // 2. Fiche de l'école
  await page.getByRole('link', { name: new RegExp(SCHOOL) }).click();
  await expect(page).toHaveURL(/\/plateforme\/ecoles\/[0-9a-f-]+$/);
  const schoolUrl = page.url();
  await expect(page.getByRole('heading', { name: SCHOOL })).toBeVisible();
  await expect(page.getByText('Houngbo Jean')).toBeVisible();

  // 3. Le responsable a perdu son mot de passe : nouveau mot de passe provisoire
  await page.getByRole('button', { name: 'Nouveau mot de passe provisoire' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Nouveau mot de passe provisoire' })
    .click();
  const founderTemp = await readTemporaryPassword(page);
  await page.getByRole('button', { name: 'Terminé' }).click();
  await shot(page, 'p1-fiche-ecole');

  // 4. Aide à la mise en route : la plateforme crée un rôle pour l'école
  await page.getByRole('link', { name: 'Gérer les rôles' }).click();
  await expect(page.getByRole('heading', { name: `Rôles · ${SCHOOL}` })).toBeVisible();
  await page.getByRole('button', { name: 'Nouveau rôle' }).click();
  const roleDialog = page.getByRole('dialog');
  await roleDialog.getByLabel('Intitulé').fill(ROLE);
  await roleDialog.getByLabel('Saisir les notes de ses classes').check();
  await roleDialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(page.getByRole('heading', { name: ROLE })).toBeVisible();

  // 5. Suspension (motif obligatoire)
  await page.goto(schoolUrl);
  await page.getByRole('button', { name: 'Suspendre l’école' }).click();
  const suspendDialog = page.getByRole('dialog');
  await suspendDialog.getByLabel('Motif').fill('Abonnement non réglé');
  await suspendDialog.getByRole('button', { name: 'Suspendre l’école' }).click();
  await expect(page.getByText(/École suspendue depuis le/)).toBeVisible();
  await shot(page, 'p2-ecole-suspendue', true);

  // 6. Journal de la plateforme
  await page.goto('/plateforme/journal');
  const suspendEntry = page
    .getByRole('listitem')
    .filter({ hasText: `Gestion Support a suspendu l’école ${SCHOOL}` });
  await expect(suspendEntry.getByText('Motif : Abonnement non réglé')).toBeVisible();
  await expect(page.getByText(`Gestion Support a créé le rôle « ${ROLE} »`)).toBeVisible();
  await shot(page, 'p3-journal-plateforme', true);
  await logout(page);

  // 7. École suspendue : connexion refusée, avec la raison
  await login(page, FOUNDER_EMAIL, founderTemp);
  await expect(page.getByText(/L'accès de votre école est suspendu/)).toBeVisible();

  // 8. Réactivation
  await login(page, ADMIN_EMAIL, 'support-2026');
  await expect(page).toHaveURL(/\/plateforme$/);
  await page.goto(schoolUrl);
  await page.getByRole('button', { name: 'Réactiver' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Réactiver' }).click();
  await expect(page.getByText(/École suspendue depuis le/)).toHaveCount(0);
  await logout(page);

  // 9. Le directeur se connecte et voit les interventions de la plateforme dans son journal
  await login(page, FOUNDER_EMAIL, founderTemp);
  await setOwnPassword(page, founderTemp, 'directeur-2026');
  await expect(page.getByRole('heading', { name: 'Bonjour Jean' })).toBeVisible();
  await page.goto('/parametres/journal');
  await expect(page.getByRole('heading', { name: 'Journal des actions' })).toBeVisible();
  const roleEntry = page.getByRole('listitem').filter({ hasText: `a créé le rôle « ${ROLE} »` });
  await expect(roleEntry.getByText('Plateforme', { exact: true })).toBeVisible();
  await expect(page.getByText('Houngbo Jean a remplacé son mot de passe provisoire')).toBeVisible();
  await shot(page, 'p4-journal-ecole', true);

  // Le directeur d'école n'a aucun accès aux routes de la plateforme
  expect((await page.request.get('/api/platform/schools')).status()).toBe(403);
  expect((await page.request.get('/api/platform/audit')).status()).toBe(403);
});

import { expect, test } from '@playwright/test';
import { setupSchoolAndLogin, shot } from './helpers';

const RUN = `E${Date.now().toString(36).slice(-4).toUpperCase()}`;

test('paramétrage › établissement : identité, logo, formule, mentions', async ({ page }) => {
  const { schoolName } = await setupSchoolAndLogin(page, RUN);
  await page.goto('/parametres/etablissement');
  await expect(page.getByRole('heading', { name: 'Établissement', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Nom de l’établissement')).toHaveValue(schoolName);

  // Identité
  await page.getByLabel('Adresse', { exact: true }).fill('Quartier Zogbo, Cotonou');
  await page.getByLabel('Téléphone').fill('01 97 11 22 33');

  // Formule : l'erreur classique est expliquée, avec la correction
  const formula = page.getByLabel('Formule de la moyenne par matière');
  await formula.fill('I + D + C / 3');
  await formula.blur();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(
    page.getByText('Ajoutez des parenthèses, par exemple « (I + D + C) / 3 »'),
  ).toBeVisible();
  // Les exemples sont dans une aide dépliable
  await page.getByText('Exemples de formules (un clic pour l’utiliser)').click();
  await page.getByRole('button', { name: '(I + D1 + D2) / 3' }).click();
  // Exemple : I = 12, D1 = 13, D2 = 15 → 13,33
  await expect(page.getByText('Formule valide — exemple :')).toBeVisible();
  await expect(page.getByText('moyenne 13,33 / 20')).toBeVisible();

  // Mentions : seuil en double refusé, virgule acceptée
  await page.getByRole('button', { name: 'Ajouter une mention' }).click();
  const labels = page.getByLabel('Mention', { exact: true });
  const mins = page.getByLabel('À partir de');
  await labels.last().fill('Excellent');
  await mins.last().fill('16');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Deux mentions ne peuvent pas avoir le même seuil')).toBeVisible();
  await mins.last().fill('18,5');
  await shot(page, 'e1-etablissement-mobile', true);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Paramètres enregistrés')).toBeVisible();

  // Après rechargement : valeurs enregistrées, mentions triées de la plus haute à la plus basse
  await page.reload();
  await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue('Quartier Zogbo, Cotonou');
  await expect(formula).toHaveValue('(I + D1 + D2) / 3');
  await expect(page.getByLabel('Téléphone')).toHaveValue('+229 01 97 11 22 33');
  await expect(labels.first()).toHaveValue('Excellent');
  await expect(mins.first()).toHaveValue('18,5');

  // Logo : envoyé tout de suite, affiché
  await page.locator('input[type="file"]').setInputFiles('e2e/fixtures/logo.png');
  await expect(page.getByText('Logo enregistré')).toBeVisible();
  await expect(page.getByRole('img', { name: `Logo de ${schoolName}` })).toBeVisible();

  // Journal : les modifications sont tracées
  await page.goto('/parametres/journal');
  await expect(
    page.getByText('Adjovi Marc a modifié la formule de moyenne ou les mentions'),
  ).toBeVisible();
  await expect(page.getByText('Formule : (I + 2 * D) / 3 → (I + D1 + D2) / 3')).toBeVisible();
  await expect(page.getByText('Adjovi Marc a changé le logo de l’école')).toBeVisible();

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/parametres/etablissement');
  await expect(page.getByRole('img', { name: `Logo de ${schoolName}` })).toBeVisible();
  await shot(page, 'e2-etablissement-desktop', true);
});

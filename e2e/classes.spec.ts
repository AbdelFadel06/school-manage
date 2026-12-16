import { expect, test } from '@playwright/test';
import { expectSameLine, setupSchoolAndLogin, shot } from './helpers';

const RUN = `C${Date.now().toString(36).slice(-4).toUpperCase()}`;

test('paramétrage › classes et matières : cycles, classes, coefficients, enseignants', async ({
  page,
}) => {
  await setupSchoolAndLogin(page, RUN);
  await page.goto('/parametres/classes');

  // Cycles : les niveaux et matières sont préremplis
  for (const name of ['Secondaire 1er cycle', 'Secondaire 2nd cycle', 'Maternelle']) {
    await page.getByRole('checkbox', { name }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  // Retirer un cycle sans classe
  await page.getByRole('checkbox', { name: 'Maternelle' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByRole('heading', { name: 'Maternelle', exact: true })).toHaveCount(0);

  // Classes du 1er cycle : nom proposé, doublon refusé
  const dialog = page.getByRole('dialog');
  const addClass = (level: string) =>
    page.getByRole('button', { name: `Ajouter une classe : ${level}` }).click();
  await addClass('6e');
  await expect(dialog.getByLabel('Nom de la classe')).toHaveValue('6e A');
  await dialog.getByLabel('Effectif maximum').fill('abc');
  await dialog.getByRole('button', { name: 'Ajouter la classe' }).click();
  await expect(dialog.getByText('Nombre d’élèves')).toBeVisible();
  await expectSameLine(
    dialog.getByLabel('Nom de la classe'),
    dialog.getByLabel('Effectif maximum'),
  );
  await dialog.getByLabel('Effectif maximum').fill('60');
  await dialog.getByRole('button', { name: 'Ajouter la classe' }).click();
  await expect(page.getByRole('link', { name: /6e A/ })).toBeVisible();
  await addClass('6e');
  await expect(dialog.getByLabel('Nom de la classe')).toHaveValue('6e B');
  await dialog.getByLabel('Nom de la classe').fill('6E a');
  await dialog.getByRole('button', { name: 'Ajouter la classe' }).click();
  await expect(dialog.getByText('Cette classe existe déjà')).toBeVisible();
  await page.keyboard.press('Escape');

  // 2nd cycle : la série est obligatoire, ses coefficients sont préremplis
  await addClass('Tle');
  await dialog.getByLabel('Nom de la classe').fill('T');
  await dialog.getByRole('button', { name: 'Ajouter la classe' }).click();
  await expect(dialog.getByText('Choisissez la série')).toBeVisible();
  await page.keyboard.press('Escape');
  await addClass('Tle');
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: /^D ·/ }).click();
  await expect(dialog.getByLabel('Nom de la classe')).toHaveValue('Tle D');
  await dialog.getByRole('button', { name: 'Ajouter la classe' }).click();
  await expect(page.getByRole('link', { name: /Tle D/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /série D.*8 matières/ })).toBeVisible();
  await page.waitForTimeout(4500); // les notifications disparaissent avant la capture
  await shot(page, 'c1-classes-mobile', true);

  // Un cycle avec des classes ne se retire pas
  await page.getByRole('checkbox', { name: 'Secondaire 1er cycle' }).click();
  await dialog.getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByText(/contient des classes/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Secondaire 1er cycle' })).toBeChecked();

  // Matières et coefficients de Tle D
  await page.getByRole('link', { name: /série D/ }).click();
  await expect(page.getByRole('heading', { name: 'Matières : Tle D' })).toBeVisible();
  const maths = page.getByLabel('Coefficient : Mathématiques');
  await expect(maths).toHaveValue('4');
  await maths.fill('12');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('De 1 à 10')).toBeVisible();
  await maths.fill('5');
  await page.getByLabel('Ajouter une matière').fill('mathématiques');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByText('Cette matière est déjà dans la liste')).toBeVisible();
  await expectSameLine(
    page.getByLabel('Ajouter une matière'),
    page.getByRole('button', { name: 'Ajouter', exact: true }),
  );
  await page.getByLabel('Ajouter une matière').fill('Informatique');
  await page.getByLabel('Ajouter une matière').press('Enter');
  await page.getByLabel('Coefficient : Informatique').fill('2');
  await page.getByRole('button', { name: 'Retirer Philosophie' }).click();
  await page.getByLabel('Autre formule').click();
  await page.getByLabel('Formule du niveau').fill('(I + D + C) / 3');
  await shot(page, 'c2-matieres-mobile', true);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Matières enregistrées')).toBeVisible();
  await page.reload();
  await expect(maths).toHaveValue('5');
  await expect(page.getByLabel('Coefficient : Informatique')).toHaveValue('2');
  await expect(page.getByLabel('Coefficient : Philosophie')).toHaveCount(0);
  await expect(page.getByLabel('Formule du niveau')).toHaveValue('(I + D + C) / 3');

  // La classe : enseignant et exception de coefficient
  await page.getByRole('button', { name: 'Retour à la page précédente' }).click();
  await page.getByRole('link', { name: /^Tle D/ }).click();
  await expect(page.getByRole('heading', { name: 'Tle D' })).toBeVisible();
  const choose = async (label: string) => {
    await page.getByLabel(label).click();
    await page.getByRole('option', { name: 'Adjovi Marc' }).click();
  };
  await choose('Professeur principal');
  await choose('Enseignant : Mathématiques');
  await maths.fill('6');
  await expectSameLine(maths, page.getByLabel('Enseignant : Mathématiques'));
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Classe enregistrée')).toBeVisible();
  await page.reload();
  await expect(maths).toHaveValue('6');
  await expect(page.getByLabel('Enseignant : Mathématiques')).toContainText('Adjovi Marc');
  await expect(page.getByLabel('Professeur principal')).toContainText('Adjovi Marc');
  await shot(page, 'c3-classe-mobile', true);
  await page.setViewportSize({ width: 1366, height: 900 });
  await shot(page, 'c4-classe-desktop');

  // Supprimer une classe, puis la recréer sous le même nom
  await page.goto('/parametres/classes');
  await expect(page.getByRole('link', { name: /^6e A/ })).toBeVisible();
  await shot(page, 'c5-classes-desktop');
  await page.getByRole('link', { name: /^6e A/ }).click();
  await page.getByRole('button', { name: 'Supprimer' }).click();
  await dialog.getByRole('button', { name: 'Supprimer' }).click();
  await expect(page).toHaveURL(/\/parametres\/classes$/);
  await expect(page.getByRole('link', { name: /^6e A/ })).toHaveCount(0);
  await addClass('6e');
  await dialog.getByRole('button', { name: 'Ajouter la classe' }).click();
  await expect(page.getByRole('link', { name: /^6e A/ })).toBeVisible();

  // Le journal dit ce qui a changé
  await page.goto('/parametres/journal');
  await expect(page.getByText(/Mathématiques : 4 → 5/)).toBeVisible();
  await expect(page.getByText('Adjovi Marc a supprimé la classe 6e A')).toBeVisible();

  // Sans connexion : 401 ; identifiant inconnu : 404
  const unknown = '0191b4d0-0000-7000-8000-000000000000';
  expect((await page.request.delete(`/api/curriculum/classrooms/${unknown}`)).status()).toBe(404);
  await page.request.post('/api/auth/logout');
  expect((await page.request.get('/api/curriculum')).status()).toBe(401);
});

import { expect, test } from '@playwright/test';
import { setupSchoolAndLogin, shot } from './helpers';

const RUN = `I${Date.now().toString(36).slice(-4).toUpperCase()}`;
const FILE = 'e2e/fixtures/eleves-exemple.xlsx';

test('élèves › import Excel : modèle, aperçu, refus, import, réimport sans doublon', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupSchoolAndLogin(page, RUN);
  const prefix = RUN.slice(0, 6);
  const request = page.request;
  await request.put('/api/curriculum/cycles/SECONDAIRE_1');
  const { levels } = (await (await request.get('/api/curriculum')).json()) as {
    levels: Array<{ id: string; name: string }>;
  };
  for (const [level, name] of [
    ['6e', '6e A'],
    ['6e', '6e B'],
    ['5e', '5e A'],
  ] as const) {
    const res = await request.post('/api/curriculum/classrooms', {
      data: {
        levelId: levels.find((l) => l.name === level)!.id,
        seriesCode: null,
        name,
        capacity: 60,
      },
    });
    expect(res.ok()).toBeTruthy();
  }

  // Depuis la liste vide
  await page.goto('/eleves');
  await page.getByRole('link', { name: 'Importer un fichier Excel' }).click();
  await expect(page).toHaveURL(/\/eleves\/import$/);

  // Modèle téléchargé
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger le modèle' }).click();
  expect((await download).suggestedFilename()).toBe('modele-import-eleves.xlsx');

  // Aperçu : 60 prêts, 4 refusés avec la raison
  await page.getByLabel('Choisir un fichier (.xlsx ou .csv)').setInputFiles(FILE);
  const summary = page.getByTestId('import-summary');
  await expect(summary).toContainText('60 élèves prêts');
  await expect(summary).toContainText('4 lignes refusées');
  await page.getByText('Voir seulement les lignes refusées').click();
  const rows = page.getByTestId('import-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText: 'TCHIBOZO' })).toContainText('Sexe : Choisissez le sexe');
  await expect(rows.filter({ hasText: 'HOUNGBEDJI' })).toContainText(
    'Date de naissance : Date invalide (JJ/MM/AAAA)',
  );
  await expect(rows.filter({ hasText: 'AFFO' })).toContainText('Classe « CM2 Z » inconnue');
  await expect(rows.filter({ hasText: 'KIKI' })).toContainText(
    'Téléphone du parent : Numéro invalide',
  );
  await shot(page, 'i1-import-refus', true);

  // Import : matricules dans l'ordre du fichier
  await page.getByRole('button', { name: 'Importer 60 élèves' }).click();
  await expect(page).toHaveURL(/\/eleves$/);
  await expect(page.getByText('Synchronisé')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/· 60 élèves$/)).toBeVisible();
  await page.getByLabel('Rechercher', { exact: true }).fill(`${prefix}-000060`);
  await expect(page.getByRole('link', { name: /ALLADAYE/ }).first()).toBeVisible();
  await page.getByLabel('Rechercher', { exact: true }).fill(`${prefix}-000001`);
  await expect(page.getByRole('link', { name: /AGOSSOU Koffi Kodjo/ }).first()).toBeVisible();

  // Fiche : ancien numéro à 8 chiffres complété par 01, redoublant
  await page
    .getByRole('link', { name: /AGOSSOU Koffi Kodjo/ })
    .first()
    .click();
  await expect(page.getByText('+229 01 90 10 20 00')).toBeVisible();
  await expect(page.getByText('Redoublant')).toBeVisible();

  // Réimport du même contenu (CSV) : rien en double
  await page.goto('/eleves/import');
  await page
    .getByLabel('Choisir un fichier (.xlsx ou .csv)')
    .setInputFiles('e2e/fixtures/eleves-exemple.csv');
  await expect(summary).toContainText('0 élève prêt');
  await expect(rows.filter({ hasText: 'Ligne 2AGOSSOU' })).toContainText(
    `Déjà inscrit (${prefix}-000001)`,
  );
  await expect(page.getByRole('button', { name: 'Importer 0 élève' })).toBeDisabled();

  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, 'i2-import-desktop');
});

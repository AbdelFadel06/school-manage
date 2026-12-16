import { expect, test, type Page } from '@playwright/test';
import { expectSameLine, setupSchoolAndLogin, shot } from './helpers';

const RUN = `S${Date.now().toString(36).slice(-4).toUpperCase()}`;

/** Remplit le formulaire d'inscription. */
async function fillStudent(
  page: Page,
  s: { last: string; first: string; sex: 'Masculin' | 'Féminin'; npi?: string; phone: string },
) {
  await page.getByLabel('Nom', { exact: true }).fill(s.last);
  await page.getByLabel('Prénoms', { exact: true }).fill(s.first);
  await page.getByLabel(s.sex).click();
  await page.getByRole('textbox', { name: 'Date de naissance' }).fill('02/03/2015');
  await page.getByLabel('Lieu de naissance').fill('Cotonou');
  if (s.npi) await page.getByLabel('NPI').fill(s.npi);
  await page.getByRole('combobox', { name: 'Classe' }).click();
  await page.getByRole('option', { name: /^6e A/ }).click();
  await page.getByLabel('Nom et prénoms').fill(`Parent ${s.last}`);
  await page.getByLabel('Téléphone').fill(s.phone);
}

test('élèves : inscription en ligne et hors ligne, matricule, fiche, liste', async ({
  page,
  context,
}) => {
  await setupSchoolAndLogin(page, RUN);
  const prefix = RUN.slice(0, 6);

  // Une classe pour inscrire
  await page.request.put('/api/curriculum/cycles/SECONDAIRE_1');
  const { levels } = (await (await page.request.get('/api/curriculum')).json()) as {
    levels: Array<{ id: string; name: string }>;
  };
  const sixth = levels.find((l) => l.name === '6e')!;
  await page.request.post('/api/curriculum/classrooms', {
    data: { levelId: sixth.id, seriesCode: null, name: '6e A', capacity: 40 },
  });

  await page.goto('/eleves');
  await expect(page.getByText('Aucun élève inscrit')).toBeVisible();
  await page.getByRole('link', { name: 'Inscrire un élève' }).first().click();

  // Erreurs claires sous les champs ; champs côte à côte alignés
  await page.getByRole('button', { name: 'Inscrire l’élève' }).click();
  await expect(page.getByText('Nom obligatoire')).toBeVisible();
  await expect(page.getByText('Choisissez le sexe')).toBeVisible();
  await expect(page.getByText('Choisissez la classe')).toBeVisible();
  await page.getByLabel('NPI').fill('123');
  await page.getByLabel('Téléphone').fill('97000001');
  await page.getByRole('button', { name: 'Inscrire l’élève' }).click();
  await expect(page.getByText('Le NPI compte 10 chiffres')).toBeVisible();
  await expect(page.getByText(/Numéro invalide/)).toBeVisible();
  await expectSameLine(page.getByLabel('Nationalité'), page.getByLabel('NPI'));
  await expectSameLine(
    page.getByLabel('Téléphone'),
    page.getByRole('button', { name: 'Retirer le contact 1' }),
  );
  await shot(page, 's1-inscription-erreurs', true);

  // Inscription en ligne : matricule attribué
  await fillStudent(page, {
    last: 'agossou',
    first: 'Éric',
    sex: 'Masculin',
    npi: '1234567890',
    phone: '01 97 00 00 01',
  });
  await page.getByRole('button', { name: 'Inscrire l’élève' }).click();
  await expect(page.getByRole('heading', { name: 'AGOSSOU Éric' })).toBeVisible();
  await expect(page.getByText(`${prefix}-000001`)).toBeVisible();
  await expect(page.getByText('+229 01 97 00 00 01')).toBeVisible();
  await shot(page, 's2-fiche', true);

  // Hors ligne : enregistré sur le téléphone, envoyé au retour du réseau
  await page.goto('/eleves/nouveau');
  await expect(page.getByRole('combobox', { name: 'Classe' })).toBeVisible();
  await context.setOffline(true);
  await fillStudent(page, { last: 'Dossou', first: 'Awa', sex: 'Féminin', phone: '0197000002' });
  await page.getByRole('button', { name: 'Inscrire l’élève' }).click();
  await expect(page.getByText(/Enregistré sur le téléphone/)).toBeVisible();
  await expect(page.getByText('Matricule attribué à l’envoi')).toBeVisible();
  await expect(page.getByText('Pas encore envoyé')).toBeVisible();
  await expect(page.getByText(/Hors ligne · 1 modification en attente/)).toBeVisible();

  // Hors ligne toujours : un doublon de NPI sera refusé à l'envoi
  // (navigation dans l'application : pas de rechargement sans réseau)
  await page.getByRole('button', { name: 'Retour à la page précédente' }).click();
  await expect(page).toHaveURL(/\/eleves$/);
  await expect(page.getByRole('link', { name: /DOSSOU Awa/ })).toBeVisible();
  await page.getByRole('link', { name: 'Inscrire un élève' }).first().click();
  await fillStudent(page, {
    last: 'Houndji',
    first: 'Paul',
    sex: 'Masculin',
    npi: '1234567890',
    phone: '0197000003',
  });
  await page.getByRole('button', { name: 'Inscrire l’élève' }).click();
  await expect(page.getByText(/2 modifications en attente/)).toBeVisible();

  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('1 fiche à corriger')).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByText(/Fiche refusée : Ce NPI est déjà celui de AGOSSOU Éric/),
  ).toBeVisible();

  // Correction : l'erreur est sous le champ, puis l'envoi réussit
  await page.getByRole('link', { name: 'Corriger' }).click();
  await expect(page.getByText('Ce NPI est déjà celui de AGOSSOU Éric')).toBeVisible();
  await page.getByLabel('NPI').fill('');
  await page.getByRole('button', { name: 'Inscrire l’élève' }).click();
  await expect(page.getByText(`${prefix}-000003`)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Synchronisé')).toBeVisible();

  // Liste : recherche sans accents, matricules, filtre
  await page.goto('/eleves');
  await expect(page.getByText('3 élèves')).toBeVisible();
  await expect(
    page.getByRole('link', { name: new RegExp(`DOSSOU Awa.*${prefix}-000002`) }),
  ).toBeVisible();
  await page.getByLabel('Rechercher').fill('eric');
  await expect(page.getByRole('link', { name: /AGOSSOU Éric/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /DOSSOU/ })).toHaveCount(0);
  await page.getByLabel('Rechercher').fill('');
  await shot(page, 's3-liste-mobile', true);

  // Modification : changement de nom, journal
  await page.getByRole('link', { name: /DOSSOU Awa/ }).click();
  await page.getByRole('link', { name: 'Modifier' }).click();
  await page.getByLabel('Prénoms', { exact: true }).fill('Awa Grâce');
  await page.getByLabel('Redouble cette classe').check();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'DOSSOU Awa Grâce' })).toBeVisible();
  await expect(page.getByText('Redoublant')).toBeVisible({ timeout: 15_000 });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/eleves');
  // Desktop : recherche, classe et impression sur la même ligne
  await expectSameLine(
    page.getByLabel('Rechercher'),
    page.getByRole('combobox', { name: 'Classe' }),
  );
  await shot(page, 's4-liste-desktop');
  await page.goto('/parametres/journal');
  await expect(
    page.getByText(`Adjovi Marc a modifié la fiche de DOSSOU Awa Grâce (${prefix}-000002)`),
  ).toBeVisible();
});

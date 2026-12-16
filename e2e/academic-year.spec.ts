import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { expectSameLine, setupSchoolAndLogin, shot } from './helpers';

const RUN = `A${Date.now().toString(36).slice(-4).toUpperCase()}`;

/** Agit sur la base E2E (pour faire « passer le temps » : terminer l'année). */
const sql = (query: string) =>
  execFileSync('docker', [
    ...['compose', 'exec', '-T', 'postgres', 'psql', '-U', 'ecole', '-d', 'ecole_e2e'],
    ...['-v', 'ON_ERROR_STOP=1', '-c', query],
  ]);

// Téléphone réglé en anglais : les dates doivent quand même s'afficher JJ/MM/AAAA.
test.use({ locale: 'en-US' });

test('paramétrage › année scolaire : année en cours, périodes, année suivante', async ({
  page,
}) => {
  const { schoolName } = await setupSchoolAndLogin(page, RUN);
  const endYearSql = () =>
    sql(
      `UPDATE "AcademicYear" SET "endDate" = now()::date - 1
       WHERE "isCurrent" AND "schoolId" = (SELECT id FROM "School" WHERE name = '${schoolName}')`,
    );

  // Année ouverte avec son seul libellé ; la suivante ne peut pas être créée
  await page.goto('/parametres/annee');
  const now = new Date();
  const first = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const label = `${first}-${first + 1}`;
  await expect(page.getByRole('heading', { name: label })).toBeVisible();
  await expect(page.getByText('Dates à renseigner').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ouvrir \d/ })).toHaveCount(0);
  expect((await page.request.post('/api/academic-years')).status()).toBe(409);

  // Passage aux semestres et retour aux trimestres
  for (const [type, third] of [
    ['Semestres', 0],
    ['Trimestres', 1],
  ] as const) {
    await page.getByRole('button', { name: 'Modifier' }).click();
    await page.getByRole('dialog').getByLabel(type).check();
    await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('3e trimestre')).toHaveCount(third);
  }

  // Des dates incomplètes s'enregistrent
  await page.getByRole('button', { name: 'Modifier' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Dates au format JJ/MM/AAAA, barres ajoutées pendant la frappe
  await page.getByRole('button', { name: 'Modifier' }).click();
  const dialog = page.getByRole('dialog');
  const start = dialog.getByRole('textbox', { name: 'Rentrée' });
  await expect(start).toHaveValue('');
  await start.pressSequentially(`2109${first}`);
  await expect(start).toHaveValue(`21/09/${first}`);
  await dialog.getByRole('textbox', { name: 'Fin de l’année' }).fill(`25/06/${first + 1}`);
  const from = (name: string) =>
    dialog.getByRole('group', { name }).getByRole('textbox', { name: 'Du' });
  const to = (name: string) =>
    dialog.getByRole('group', { name }).getByRole('textbox', { name: 'Au' });
  await expect(dialog.getByRole('button', { name: /Répartir/ })).toHaveCount(0);
  const fillPeriods = async () => {
    await from('1er trimestre').fill(`21/09/${first}`);
    await to('1er trimestre').fill(`21/12/${first}`);
    await from('2e trimestre').fill(`22/12/${first}`);
    await to('2e trimestre').fill(`25/03/${first + 1}`);
    await from('3e trimestre').fill(`26/03/${first + 1}`);
    await to('3e trimestre').fill(`25/06/${first + 1}`);
  };
  await fillPeriods();

  // Calendrier : dates avant la fin de la période précédente grisées
  const calendar = (name: string, n: number) =>
    dialog.getByRole('group', { name }).locator('input[type="date"]').nth(n);
  await expect(calendar('2e trimestre', 0)).toHaveAttribute('min', `${first}-12-22`);
  await expect(calendar('1er trimestre', 0)).toHaveAttribute('min', `${first}-09-21`);
  await expect(calendar('3e trimestre', 1)).toHaveAttribute('max', `${first + 1}-06-25`);
  // Fin choisie plus tard : la période suivante commence le lendemain, sans chevauchement
  await calendar('1er trimestre', 1).fill(`${first + 1}-01-08`);
  await expect(to('1er trimestre')).toHaveValue(`08/01/${first + 1}`);
  await expect(from('2e trimestre')).toHaveValue(`09/01/${first + 1}`);
  await fillPeriods();

  // Erreurs : date impossible, chevauchement ; les champs restent alignés
  await from('2e trimestre').fill(`31/02/${first + 1}`);
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.getByText('Date invalide (JJ/MM/AAAA)')).toBeVisible();
  await from('2e trimestre').fill(`01/12/${first}`);
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.getByText('Chevauche la période précédente')).toBeVisible();
  await expectSameLine(from('2e trimestre'), to('2e trimestre'));
  await expectSameLine(start, dialog.getByRole('textbox', { name: 'Fin de l’année' }));
  await shot(page, 'a1-annee-formulaire');
  await fillPeriods();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(`Du 21/09/${first} au 25/06/${first + 1}`)).toBeVisible();
  await expect(page.getByText('Dates à renseigner')).toHaveCount(0);

  // Rien à verrouiller tant qu'aucune note n'est saisie, même en appel direct
  type Year = {
    id: string;
    periods: Array<{ id: string; startDate: string; endDate: string }>;
  };
  const currentYear = async () => {
    const response = await page.request.get('/api/academic-years');
    return ((await response.json()) as { years: Year[] }).years[0]!;
  };
  await expect(page.getByText('Aucune note')).toBeVisible();
  await expect(page.getByText('À venir')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /^Verrouiller/ })).toHaveCount(0);
  const { id: yearId, periods } = await currentYear();
  for (const { id } of periods) {
    const lock = await page.request.post(`/api/academic-years/${yearId}/periods/${id}/lock`);
    expect(lock.status()).toBe(409);
  }

  // Une première note au 1er trimestre (le module Notes n'existe pas encore)
  sql(`WITH s AS (SELECT id FROM "School" WHERE name = '${schoolName}'),
    l AS (INSERT INTO "Level" (id, "schoolId", name, cycle, "order", "updatedAt")
      SELECT gen_random_uuid(), id, '6e', 'SECONDAIRE_1', 1, now() FROM s RETURNING id),
    c AS (INSERT INTO "Classroom" (id, "academicYearId", "levelId", name, "updatedAt")
      SELECT gen_random_uuid(), '${yearId}', id, '6e A', now() FROM l RETURNING id),
    m AS (INSERT INTO "Subject" (id, "schoolId", name, "shortName", "updatedAt")
      SELECT gen_random_uuid(), id, 'Maths', 'Maths', now() FROM s RETURNING id),
    e AS (INSERT INTO "Student" (id, "schoolId", "lastName", "firstNames", sex, "updatedAt")
      SELECT gen_random_uuid(), id, 'Test', 'Élève', 'F', now() FROM s RETURNING id),
    v AS (INSERT INTO "Evaluation" (id, "classroomId", "subjectId", "periodId", type, index, "updatedAt")
      SELECT gen_random_uuid(), c.id, m.id, '${periods[0]!.id}',
        (enum_range(NULL::"EvaluationType"))[1], 1, now() FROM c, m RETURNING id)
    INSERT INTO "Grade" (id, "evaluationId", "studentId", value, "enteredById", "updatedAt")
      SELECT gen_random_uuid(), v.id, e.id, 12, (SELECT "userId" FROM "Membership" WHERE "schoolId" = s.id LIMIT 1), now()
      FROM v, e, s`);
  await page.reload();
  await expect(page.getByText('Saisie des notes ouverte')).toBeVisible();

  // Verrouillage, puis déverrouillage avec motif obligatoire
  await page.getByRole('button', { name: 'Verrouiller : 1er trimestre', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Verrouiller' }).click();
  await expect(page.getByText(/Par Adjovi Marc/)).toBeVisible();
  await shot(page, 'a2-annee-mobile', true);

  // Le serveur refuse de modifier une période verrouillée, même en appel direct
  const year = await currentYear();
  const put = await page.request.put(`/api/academic-years/${year.id}`, {
    data: {
      ...year,
      periods: year.periods.map((p, i) => (i === 0 ? { ...p, endDate: `${first}-12-01` } : p)),
    },
  });
  expect(put.status()).toBe(409);

  await page.getByRole('button', { name: 'Déverrouiller : 1er trimestre' }).click();
  const unlock = page.getByRole('dialog');
  await unlock.getByRole('button', { name: 'Déverrouiller' }).click();
  await expect(unlock.getByText('Indiquez le motif')).toBeVisible();
  await unlock.getByLabel('Motif').fill('Erreur en 3e B');
  await unlock.getByRole('button', { name: 'Déverrouiller' }).click();
  await expect(page.getByText(/Par Adjovi Marc/)).toHaveCount(0);

  // Des notes existent : le découpage en trimestres ne change plus
  await page.getByRole('button', { name: 'Modifier' }).click();
  await expect(page.getByRole('dialog').getByLabel('Semestres')).toBeDisabled();
  await page.keyboard.press('Escape');

  // Bouton retour ; étape validée signalée sur le tableau de bord
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Retour à la page précédente' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Validé/ }).first()).toBeVisible();
  await shot(page, 'a4-dashboard', true);
  await page.getByRole('link', { name: /année scolaire/i }).click();
  await expect(page.getByRole('heading', { name: label })).toBeVisible();
  await page.getByRole('button', { name: 'Retour à la page précédente' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/parametres/annee');

  // Année terminée, mode automatique : rien avant le mois choisi par l'école
  const opening = page.getByRole('textbox', { name: 'Ouvrir les inscriptions le' });
  await expect(opening).toHaveValue(`01/08/${first + 1}`);
  await opening.fill(`01/06/${first + 1}`);
  await expect(page.getByText(/Choisissez une date entre le 26\/06/)).toBeVisible();
  await page.locator('input[type="date"]').fill(`${first + 1}-08-16`); // choix dans le calendrier
  await expect(page.getByText('Choix enregistré')).toBeVisible();
  await page.reload();
  await expect(opening).toHaveValue(`16/08/${first + 1}`);
  endYearSql();
  await page.reload();
  await expect(page.getByText('Terminée', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(1);

  // Ouverture à la main : une confirmation, aucune date à saisir
  const next = `${first + 1}-${first + 2}`;
  await page.getByRole('button', { name: `Ouvrir ${next}` }).click();
  await shot(page, 'a2b-annee-ouvrir');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: `Ouvrir ${next}` })
    .click();
  await expect(page.getByRole('heading', { name: next })).toBeVisible();
  await expect(page.getByText('Inscriptions ouvertes', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ouvrir \d/ })).toHaveCount(0);

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.waitForTimeout(5000); // les notifications disparaissent avant la capture
  await shot(page, 'a3-annee-desktop');

  // Journal
  await page.goto('/parametres/journal');
  await expect(page.getByText(`Adjovi Marc a déverrouillé : 1er trimestre ${label}`)).toBeVisible();
  await expect(page.getByText('Motif : Erreur en 3e B')).toBeVisible();
  await expect(page.getByText(`Année scolaire ${label} ouverte automatiquement`)).toBeVisible();

  // Alignement des lignes de mentions (champ, champ, corbeille)
  await page.goto('/parametres/etablissement');
  await expectSameLine(
    page.getByLabel('Mention', { exact: true }).first(),
    page.getByLabel('À partir de').first(),
  );
  await expectSameLine(
    page.getByLabel('À partir de').first(),
    page.getByRole('button', { name: /Supprimer la mention/ }).first(),
  );
});

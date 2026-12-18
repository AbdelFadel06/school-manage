import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { setupSchoolAndLogin, shot } from './helpers';

const RUN = `G${Date.now().toString(36).slice(-4).toUpperCase()}`;

async function enroll(request: APIRequestContext, last: string, classroomId: string, n: number) {
  const id = randomUUID();
  const res = await request.post('/api/sync/push', {
    data: {
      changes: [
        {
          id: randomUUID(),
          entity: 'student',
          entityId: id,
          operation: 'create',
          baseVersion: 0,
          createdAt: new Date().toISOString(),
          payload: {
            id,
            lastName: last,
            firstNames: 'Test',
            sex: 'M',
            birthDate: '2014-05-01',
            birthPlace: 'Cotonou',
            nationality: 'Béninoise',
            npi: null,
            previousSchool: null,
            medicalNotes: null,
            classroomId,
            repeating: false,
            guardians: [
              {
                id: randomUUID(),
                relationship: 'MOTHER',
                fullName: `Mère ${last}`,
                phone: `0196${String(n).padStart(6, '0')}`,
              },
            ],
          },
        },
      ],
    },
  });
  expect(((await res.json()) as { results: Array<{ status: string }> }).results[0]?.status).toBe(
    'applied',
  );
  return id;
}

test('notes : grille de saisie, moyenne, hors ligne, période verrouillée, droits de l’enseignant', async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(180_000);
  await setupSchoolAndLogin(page, RUN);
  const request = page.request;
  await request.put('/api/curriculum/cycles/SECONDAIRE_1');
  const curriculum = (await (await request.get('/api/curriculum')).json()) as {
    levels: Array<{ id: string; name: string }>;
    subjects: Array<{ id: string; name: string }>;
  };
  await request.post('/api/curriculum/classrooms', {
    data: {
      levelId: curriculum.levels.find((l) => l.name === '6e')!.id,
      seriesCode: null,
      name: '6e A',
      capacity: 40,
    },
  });
  const { classrooms } = (await (await request.get('/api/students')).json()) as {
    classrooms: Array<{ id: string }>;
  };
  const classId = classrooms[0]!.id;
  const ids = [
    await enroll(request, 'ADJOVI', classId, 1),
    await enroll(request, 'BOKO', classId, 2),
    await enroll(request, 'CAKPO', classId, 3),
  ];

  // Choix de la matière
  await page.goto('/notes');
  await page.getByRole('link', { name: /^Mathématiques/ }).click();
  await expect(page.getByRole('heading', { name: 'Mathématiques · 6e A' })).toBeVisible();
  await expect(page.getByText(/Aucune évaluation pour cette période/)).toBeVisible();

  // Deux colonnes : I1 et D1
  for (const type of ['Interrogation', 'Devoir']) {
    await page.getByRole('button', { name: 'Nouvelle évaluation' }).click();
    await page.getByRole('dialog').getByText(type, { exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  }
  const cell = (name: string, column: string) =>
    page.getByRole('textbox', { name: `${name} Test, ${column}` });
  await expect(cell('ADJOVI', 'Interrogation 1')).toBeVisible();
  await expect(cell('ADJOVI', 'Devoir 1')).toBeVisible();

  // Saisie au clavier : Entrée passe à l'élève suivant ; virgule acceptée ; Abs
  await cell('ADJOVI', 'Interrogation 1').fill('12,5');
  await page.keyboard.press('Enter');
  await expect(cell('BOKO', 'Interrogation 1')).toBeFocused();
  await page.keyboard.type('abs');
  await page.keyboard.press('Enter');
  await page.keyboard.type('25');
  await page.keyboard.press('Enter');
  await expect(page.getByText('CAKPO Test · I1 : Note entre 0 et 20')).toBeVisible();
  await cell('CAKPO', 'Interrogation 1').fill('9');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Note entre 0 et 20/)).toHaveCount(0);

  await cell('ADJOVI', 'Devoir 1').fill('14');
  await page.keyboard.press('Enter');
  await page.keyboard.type('11');
  await page.keyboard.press('Enter');

  // Moyenne (I + 2D) / 3 ; BOKO absent à I : moyenne non calculable
  const averages = page.getByTestId('average');
  await expect(averages.nth(0)).toHaveText('13,50');
  await expect(averages.nth(1)).toHaveText('—');
  await expect(averages.nth(2)).toHaveText('—');
  await expect(page.getByText('Synchronisé')).toBeVisible({ timeout: 15_000 });

  // Après rechargement : notes du serveur, numéros donnés par le serveur
  await page.reload();
  await expect(cell('ADJOVI', 'Interrogation 1')).toHaveValue('12,5');
  await expect(cell('BOKO', 'Interrogation 1')).toHaveValue('Abs');
  await expect(averages.nth(0)).toHaveText('13,50');
  await shot(page, 'g1-grille');

  // Hors ligne : saisie gardée, envoyée au retour du réseau ; correction inscrite au journal
  await context.setOffline(true);
  await cell('ADJOVI', 'Interrogation 1').fill('15');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Hors ligne · 1 modification en attente')).toBeVisible();
  await expect(averages.nth(0)).toHaveText('14,33');
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('Synchronisé')).toBeVisible({ timeout: 15_000 });

  // Période verrouillée pendant une saisie hors ligne : refusée, à retirer
  await context.setOffline(true);
  await cell('CAKPO', 'Interrogation 1').fill('10');
  await page.keyboard.press('Enter');
  const years = (await (await request.get('/api/academic-years')).json()) as {
    years: Array<{ id: string; isCurrent: boolean; periods: Array<{ id: string }> }>;
  };
  const year = years.years.find((y) => y.isCurrent)!;
  expect(
    (await request.post(`/api/academic-years/${year.id}/periods/${year.periods[0]!.id}/lock`)).ok(),
  ).toBeTruthy();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('Saisies refusées par le serveur')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/CAKPO Test : Le 1er trimestre est verrouillé/)).toBeVisible();
  await page.getByRole('button', { name: 'Retirer' }).click();
  // Ouverture : la première période non verrouillée (2e trimestre) ; on revient au 1er.
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Période' })).toHaveText(/2e trimestre/);
  await page.goto(`${new URL(page.url()).pathname}?periode=${year.periods[0]!.id}`);
  await expect(page.getByText(/Le 1er trimestre est verrouillé : les notes/)).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nouvelle évaluation' })).toHaveCount(0);

  await page.goto('/parametres/journal');
  await expect(page.getByText(/a modifié la note : ADJOVI Test · Interrogation 1/)).toBeVisible();

  // Enseignant : seulement sa matière
  const roles = (await (await request.get('/api/roles')).json()) as Array<{
    id: string;
    name: string;
  }>;
  const created = (await (
    await request.post('/api/staff', {
      data: {
        fullName: 'Prof Maths',
        email: `prof-${RUN}@test.bj`.toLowerCase(),
        phone: null,
        roleId: roles.find((r) => r.name === 'Enseignant')!.id,
      },
    })
  ).json()) as { login: string; temporaryPassword: string };
  const staff = (await (await request.get('/api/staff')).json()) as Array<{
    userId: string;
    fullName: string;
  }>;
  const maths = curriculum.subjects.find((s) => s.name === 'Mathématiques')!;
  const french = curriculum.subjects.find((s) => s.name === 'Français')!;
  expect(
    (
      await request.put(`/api/curriculum/classrooms/${classId}/subjects`, {
        data: {
          subjects: [
            {
              subjectId: maths.id,
              teacherId: staff.find((s) => s.fullName === 'Prof Maths')!.userId,
              coefficientOverride: null,
            },
          ],
        },
      })
    ).ok(),
  ).toBeTruthy();

  const teacher = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const tr = teacher.request;
  await tr.post('/api/auth/login', {
    data: { identifier: created.login, password: created.temporaryPassword },
  });
  await tr.post('/api/auth/change-password', {
    data: {
      currentPassword: created.temporaryPassword,
      newPassword: 'prof-maths-2026',
      confirmPassword: 'prof-maths-2026',
    },
  });
  const options = (await (await tr.get('/api/grades/options')).json()) as {
    periods: Array<{ id: string }>;
    classrooms: Array<{ subjects: Array<{ name: string; canEdit: boolean }> }>;
  };
  expect(options.classrooms[0]!.subjects).toEqual([
    expect.objectContaining({ name: 'Mathématiques', canEdit: true }),
  ]);
  const frenchSheet = await tr.get(
    `/api/grades/sheet?classroomId=${classId}&subjectId=${french.id}&periodId=${options.periods[1]!.id}`,
  );
  expect(frenchSheet.status()).toBe(403);
  const evaluationId = randomUUID();
  const push = await tr.post('/api/sync/push', {
    data: {
      changes: [
        {
          id: randomUUID(),
          entity: 'evaluation',
          entityId: evaluationId,
          operation: 'create',
          baseVersion: 0,
          createdAt: new Date().toISOString(),
          payload: {
            id: evaluationId,
            classroomId: classId,
            subjectId: french.id,
            periodId: options.periods[1]!.id,
            type: 'DEVOIR',
            date: null,
          },
        },
        {
          id: randomUUID(),
          entity: 'student',
          entityId: ids[0],
          operation: 'update',
          baseVersion: 1,
          createdAt: new Date().toISOString(),
          payload: {},
        },
      ],
    },
  });
  const results = ((await push.json()) as { results: Array<{ status: string; message: string }> })
    .results;
  expect(results[0]).toMatchObject({
    status: 'rejected',
    message: 'Vous n’avez pas le droit de saisir les notes de cette matière',
  });
  expect(results[1]?.status).toBe('rejected');
  await teacher.close();
});

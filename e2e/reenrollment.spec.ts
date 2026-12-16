import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { expectSameLine, setupSchoolAndLogin, shot } from './helpers';

const RUN = `R${Date.now().toString(36).slice(-4).toUpperCase()}`;

/** Agit sur la base E2E (pour faire « passer le temps » : terminer l'année). */
const sql = (query: string) =>
  execFileSync('docker', [
    ...['compose', 'exec', '-T', 'postgres', 'psql', '-U', 'ecole', '-d', 'ecole_e2e'],
    ...['-v', 'ON_ERROR_STOP=1', '-c', query],
  ]);

interface Curriculum {
  levels: Array<{ id: string; name: string }>;
  classrooms: Array<{ id: string; name: string }>;
}
const curriculum = async (request: APIRequestContext) =>
  (await (await request.get('/api/curriculum')).json()) as Curriculum;

async function addClass(request: APIRequestContext, level: string, name: string) {
  const { levels } = await curriculum(request);
  const res = await request.post('/api/curriculum/classrooms', {
    data: {
      levelId: levels.find((l) => l.name === level)!.id,
      seriesCode: null,
      name,
      capacity: 40,
    },
  });
  expect(res.ok()).toBeTruthy();
}

/** Inscription directe par la file de synchronisation (comme un téléphone). */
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
            sex: 'F',
            birthDate: '2014-05-01',
            birthPlace: 'Parakou',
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
                phone: `0197${String(n).padStart(6, '0')}`,
              },
            ],
          },
        },
      ],
    },
  });
  const body = (await res.json()) as { results: Array<{ status: string }> };
  expect(body.results[0]?.status).toBe('applied');
  return id;
}

test('élèves › réinscription : une classe entière, puis un retardataire hors ligne', async ({
  page,
  context,
}) => {
  const { schoolName } = await setupSchoolAndLogin(page, RUN);
  const request = page.request;

  // Année 1 : 6e A (3 élèves) et 6e B (1 élève)
  await request.put('/api/curriculum/cycles/SECONDAIRE_1');
  await addClass(request, '6e', '6e A');
  await addClass(request, '6e', '6e B');
  const year1 = await curriculum(request);
  const id = (name: string) => year1.classrooms.find((c) => c.name === name)!.id;
  await enroll(request, 'ADJOVI', id('6e A'), 1);
  await enroll(request, 'BOKO', id('6e A'), 2);
  const late = await enroll(request, 'CAKPO', id('6e A'), 3);
  await enroll(request, 'DOSSOU', id('6e B'), 4);

  // Pas d'année précédente : rien à réinscrire
  await page.goto('/eleves/reinscription');
  await expect(page.getByText(/Aucune année précédente/)).toBeVisible();

  // L'année se termine ; la suivante s'ouvre et reprend les classes, plus les 5e
  sql(
    `UPDATE "AcademicYear" SET "endDate" = now()::date - 1
     WHERE "isCurrent" AND "schoolId" = (SELECT id FROM "School" WHERE name = '${schoolName}')`,
  );
  expect((await request.post('/api/academic-years')).ok()).toBeTruthy();
  expect((await request.post('/api/curriculum/classrooms/copy')).ok()).toBeTruthy();
  await addClass(request, '5e', '5e A');
  await addClass(request, '5e', '5e B');

  // La liste de la nouvelle année signale les élèves à réinscrire
  await page.goto('/eleves');
  await page.getByRole('link', { name: '4 élèves de l’an dernier à réinscrire' }).click();
  await expect(page).toHaveURL(/\/eleves\/reinscription$/);

  // Classe entière : 6e A proposée en 5e A
  const rows = page.getByTestId('reenroll-row');
  await expect(rows).toHaveCount(3);
  const row = (name: string) => rows.filter({ hasText: name });
  await expect(row('ADJOVI').getByRole('combobox', { name: /Classe en/ })).toHaveText(/5e A/);
  await shot(page, 'r1-reinscription-classe', true);

  // BOKO redouble : 6e A ; CAKPO ne revient pas encore : décoché
  await row('BOKO').getByText('Redouble').click();
  await expect(row('BOKO').getByRole('combobox', { name: /Classe en/ })).toHaveText(/6e A/);
  await row('CAKPO').getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Réinscrire 2 élèves' }).click();
  await expect(page.getByText('2 élèves réinscrits')).toBeVisible();

  // Recherche d'un élève d'une autre classe : 6e B → 5e B
  await page.getByLabel('Rechercher un élève de l’an dernier').fill('dossou');
  await expect(rows).toHaveCount(1);
  await expect(row('DOSSOU').getByRole('combobox', { name: /Classe en/ })).toHaveText(/5e B/);
  await page.getByRole('button', { name: 'Réinscrire 1 élève' }).click();
  await expect(page.getByText('1 élève réinscrit')).toBeVisible();

  // Liste : les trois élèves, BOKO redoublant
  await page.goto('/eleves');
  await expect(
    page.getByRole('link', { name: '1 élève de l’an dernier à réinscrire' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /BOKO Test/ }).first()).toContainText('Redoublant');

  // Retardataire, depuis sa fiche, sans réseau
  await page.goto(`/eleves/${late}`);
  await expect(
    page.getByText(/Pas encore inscrit en \d{4}-\d{4}\. En \d{4}-\d{4} : 6e A\./),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Réinscrire' }).click();
  await expect(rows).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Réinscrire 1 élève' })).toBeVisible();

  // Ordinateur : décision et classe sur la même ligne
  const phone = page.viewportSize()!;
  await page.setViewportSize({ width: 1280, height: 900 });
  await expectSameLine(
    row('CAKPO').getByText('Passe', { exact: true }),
    row('CAKPO').getByRole('combobox', { name: /Classe en/ }),
  );
  const cakpoRow = row('CAKPO');
  const [legend, label] = [
    await cakpoRow.getByText('Décision').boundingBox(),
    await cakpoRow.getByText(/^Classe en/).boundingBox(),
  ];
  expect(Math.abs(legend!.y - label!.y)).toBeLessThanOrEqual(1);
  await shot(page, 'r2-reinscription-desktop');
  await page.setViewportSize(phone);

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Réinscrire 1 élève' }).click();
  await expect(page.getByText(/1 réinscription gardée sur le téléphone/)).toBeVisible();
  await expect(page.getByText('Tous les élèves sont réinscrits')).toBeVisible();
  await expect(page.getByText('Hors ligne · 1 modification en attente')).toBeVisible();

  await page.getByRole('link', { name: 'Voir la liste des élèves' }).click();
  const cakpo = page.getByRole('link', { name: /CAKPO Test/ }).first();
  await expect(cakpo).toContainText('Pas encore envoyé');

  // Retour du réseau : envoyée
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('Synchronisé')).toBeVisible({ timeout: 15_000 });
  await expect(cakpo).not.toContainText('Pas encore envoyé');
  await expect(page.getByText(/à réinscrire/)).toHaveCount(0);

  // Journal
  await page.goto('/parametres/journal');
  await expect(page.getByText(/a réinscrit DOSSOU Test/)).toBeVisible();
});

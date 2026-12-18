import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { setupSchoolAndLogin, shot } from './helpers';

const RUN = `P${Date.now().toString(36).slice(-4).toUpperCase()}`;

test('élèves › photo : ajout, changement hors ligne, retrait', async ({ page, context }) => {
  await setupSchoolAndLogin(page, RUN);
  const request = page.request;
  await request.put('/api/curriculum/cycles/SECONDAIRE_1');
  const { levels } = (await (await request.get('/api/curriculum')).json()) as {
    levels: Array<{ id: string; name: string }>;
  };
  await request.post('/api/curriculum/classrooms', {
    data: {
      levelId: levels.find((l) => l.name === '6e')!.id,
      seriesCode: null,
      name: '6e A',
      capacity: 40,
    },
  });
  const { classrooms } = (await (await request.get('/api/students')).json()) as {
    classrooms: Array<{ id: string }>;
  };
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
            lastName: 'ZINSOU',
            firstNames: 'Grâce',
            sex: 'F',
            birthDate: '2014-05-01',
            birthPlace: 'Ouidah',
            nationality: 'Béninoise',
            npi: null,
            previousSchool: null,
            medicalNotes: null,
            classroomId: classrooms[0]!.id,
            repeating: false,
            guardians: [
              {
                id: randomUUID(),
                relationship: 'MOTHER',
                fullName: 'ZINSOU Edwige',
                phone: '0196000001',
              },
            ],
          },
        },
      ],
    },
  });
  expect(res.ok()).toBeTruthy();

  // Sans photo : initiales
  await page.goto(`/eleves/${id}`);
  await expect(page.getByText('ZG', { exact: true })).toBeVisible();

  // Ajout : réduite sur le téléphone, envoyée, servie par l'API
  await page.getByLabel('Ajouter une photo').setInputFiles('e2e/fixtures/logo.png');
  await expect(page.getByText('Photo enregistrée')).toBeVisible();
  await expect(page.getByText('Synchronisé')).toBeVisible({ timeout: 15_000 });
  await page.reload();
  const img = page.locator('img[src^="/api/students/"]');
  await expect(img).toBeVisible();
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await shot(page, 'ph1-fiche-photo');

  // Photo protégée : pas sans session
  const src = (await img.getAttribute('src'))!;
  const anonymous = await (
    await import('@playwright/test')
  ).request.newContext({
    baseURL: page.url(),
  });
  expect((await anonymous.get(src)).status()).toBe(401);
  await anonymous.dispose();

  // Changement hors ligne : affichée tout de suite, envoyée au retour du réseau
  await context.setOffline(true);
  await page.getByLabel('Changer la photo').setInputFiles('e2e/fixtures/logo.png');
  await expect(page.getByText(/Photo gardée sur le téléphone/)).toBeVisible();
  await expect(page.locator('img[src^="data:image/jpeg"]')).toBeVisible();
  await expect(page.getByText('Hors ligne · 1 modification en attente')).toBeVisible();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('Synchronisé')).toBeVisible({ timeout: 15_000 });

  // Retrait, après confirmation
  await page.getByRole('button', { name: 'Retirer la photo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retirer la photo' }).click();
  await expect(page.getByText('Synchronisé')).toBeVisible({ timeout: 15_000 });
  await page.reload();
  await expect(page.getByText('ZG', { exact: true })).toBeVisible();

  await page.goto('/parametres/journal');
  await expect(page.getByText(/a retiré la photo de ZINSOU Grâce/)).toBeVisible();
});

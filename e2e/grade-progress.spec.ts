import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';
import { setupSchoolAndLogin, shot } from './helpers';

const RUN = `P${Date.now().toString(36).slice(-4).toUpperCase()}`;

type Change = { entity: string; entityId: string; payload: Record<string, unknown> };

async function push(request: APIRequestContext, changes: Change[]) {
  const res = await request.post('/api/sync/push', {
    data: {
      changes: changes.map((c) => ({
        id: randomUUID(),
        operation: c.entity === 'grade' ? 'update' : 'create',
        baseVersion: 0,
        createdAt: new Date().toISOString(),
        ...c,
      })),
    },
  });
  const { results } = (await res.json()) as { results: Array<{ status: string }> };
  expect(results.map((r) => r.status)).toEqual(changes.map(() => 'applied'));
}

function student(last: string, classroomId: string, n: number): Change {
  const id = randomUUID();
  return {
    entity: 'student',
    entityId: id,
    payload: {
      id,
      lastName: last,
      firstNames: 'Test',
      sex: 'F',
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
          phone: `0197${String(n).padStart(6, '0')}`,
        },
      ],
    },
  };
}

/** Une évaluation et ses notes ; `null` = case laissée vide. */
function evaluation(
  classroomId: string,
  subjectId: string,
  periodId: string,
  type: 'INTERROGATION' | 'DEVOIR',
  grades: Array<[string, number | null]>,
): Change[] {
  const id = randomUUID();
  return [
    {
      entity: 'evaluation',
      entityId: id,
      payload: { id, classroomId, subjectId, periodId, type, date: null },
    },
    ...grades
      .filter(([, value]) => value !== null)
      .map(([studentId, value]) => ({
        entity: 'grade',
        entityId: randomUUID(),
        payload: { evaluationId: id, studentId, value, absent: false },
      })),
  ];
}

async function staffLogin(browser: Browser, origin: string, login: string, password: string) {
  const context = await browser.newContext({ baseURL: origin });
  await context.request.post('/api/auth/login', { data: { identifier: login, password } });
  await context.request.post('/api/auth/change-password', {
    data: {
      currentPassword: password,
      newPassword: 'suivi-notes-2026',
      confirmPassword: 'suivi-notes-2026',
    },
  });
  return context;
}

type Progress = {
  scope: string;
  rows: Array<{ classroomName: string; subjectName: string; status: string; mine: boolean }>;
};

test('suivi des notes incomplètes : enseignant, professeur principal, direction', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await setupSchoolAndLogin(page, RUN);
  const origin = baseURL!;
  const request = page.request;
  await request.put('/api/curriculum/cycles/SECONDAIRE_1');
  const curriculum = (await (await request.get('/api/curriculum')).json()) as {
    levels: Array<{ id: string; name: string }>;
    subjects: Array<{ id: string; name: string }>;
  };
  const sixth = curriculum.levels.find((l) => l.name === '6e')!.id;
  for (const name of ['6e A', '6e B'])
    await request.post('/api/curriculum/classrooms', {
      data: { levelId: sixth, seriesCode: null, name, capacity: 40 },
    });
  const { classrooms } = (await (await request.get('/api/students')).json()) as {
    classrooms: Array<{ id: string; name: string }>;
  };
  const classA = classrooms.find((c) => c.name === '6e A')!.id;
  const classB = classrooms.find((c) => c.name === '6e B')!.id;
  const students = [
    student('ADJOVI', classA, 1),
    student('BOKO', classA, 2),
    student('DOSSOU', classB, 3),
  ];
  await push(request, students);
  const [adjovi, boko] = students.map((s) => s.entityId);

  const options = (await (await request.get('/api/grades/options')).json()) as {
    periods: Array<{ id: string; label: string }>;
  };
  const t1 = options.periods[0]!.id;
  const subject = (name: string) => curriculum.subjects.find((s) => s.name === name)!.id;
  const maths = subject('Mathématiques');
  const french = subject('Français');

  // 6e A : Maths complet (I + D pour tous) ; Français : une case vide.
  await push(request, [
    ...evaluation(classA, maths, t1, 'INTERROGATION', [
      [adjovi!, 12],
      [boko!, 9],
    ]),
    ...evaluation(classA, maths, t1, 'DEVOIR', [
      [adjovi!, 14],
      [boko!, 11],
    ]),
    ...evaluation(classA, french, t1, 'DEVOIR', [
      [adjovi!, 13],
      [boko!, null],
    ]),
  ]);

  // Enseignant de Maths dans les deux classes ; un autre professeur principal de la 6e A.
  const roles = (await (await request.get('/api/roles')).json()) as Array<{
    id: string;
    name: string;
  }>;
  const teacherRole = roles.find((r) => r.name === 'Enseignant')!.id;
  const accounts: Record<string, { login: string; temporaryPassword: string }> = {};
  for (const [key, fullName] of [
    ['maths', 'Prof Maths'],
    ['principal', 'Prof Principal'],
  ] as const)
    accounts[key] = (await (
      await request.post('/api/staff', {
        data: {
          fullName,
          email: `${key}-${RUN}@test.bj`.toLowerCase(),
          phone: null,
          roleId: teacherRole,
        },
      })
    ).json()) as { login: string; temporaryPassword: string };
  const staff = (await (await request.get('/api/staff')).json()) as Array<{
    userId: string;
    fullName: string;
  }>;
  const userId = (name: string) => staff.find((s) => s.fullName === name)!.userId;
  for (const classId of [classA, classB])
    expect(
      (
        await request.put(`/api/curriculum/classrooms/${classId}/subjects`, {
          data: {
            subjects: [
              { subjectId: maths, teacherId: userId('Prof Maths'), coefficientOverride: null },
            ],
          },
        })
      ).ok(),
    ).toBeTruthy();
  expect(
    (
      await request.put(`/api/curriculum/classrooms/${classA}`, {
        data: { name: '6e A', capacity: 40, mainTeacherId: userId('Prof Principal') },
      })
    ).ok(),
  ).toBeTruthy();

  // Direction : toute l'école
  const all = (await (await request.get(`/api/grades/progress?periodId=${t1}`)).json()) as Progress;
  expect(all.scope).toBe('ALL');
  const status = (p: Progress, c: string, s: string) =>
    p.rows.find((r) => r.classroomName === c && r.subjectName === s)?.status;
  expect(status(all, '6e A', 'Mathématiques')).toBe('COMPLETE');
  expect(status(all, '6e A', 'Français')).toBe('INCOMPLETE');
  expect(status(all, '6e B', 'Mathématiques')).toBe('NO_EVALUATION');

  // Enseignant : seulement ses matières (Maths en 6e A et 6e B)
  const mathsCtx = await staffLogin(
    browser,
    origin,
    accounts.maths!.login,
    accounts.maths!.temporaryPassword,
  );
  const mine = (await (
    await mathsCtx.request.get(`/api/grades/progress?periodId=${t1}`)
  ).json()) as Progress;
  expect(mine.scope).toBe('MINE');
  expect(mine.rows.map((r) => `${r.classroomName} · ${r.subjectName}`).sort()).toEqual([
    '6e A · Mathématiques',
    '6e B · Mathématiques',
  ]);
  await mathsCtx.close();

  // Professeur principal : toutes les matières de la 6e A, aucune grille ouvrable
  const principalCtx = await staffLogin(
    browser,
    origin,
    accounts.principal!.login,
    accounts.principal!.temporaryPassword,
  );
  const principal = (await (
    await principalCtx.request.get(`/api/grades/progress?periodId=${t1}`)
  ).json()) as Progress;
  expect(new Set(principal.rows.map((r) => r.classroomName))).toEqual(new Set(['6e A']));
  expect(principal.rows.map((r) => r.subjectName)).toEqual(
    expect.arrayContaining(['Mathématiques', 'Français']),
  );
  expect(principal.rows.every((r) => !r.mine)).toBeTruthy();
  const principalPage = await principalCtx.newPage();
  await principalPage.goto(`/notes/suivi?periode=${t1}`);
  await expect(
    principalPage.getByText('Vos matières et la classe dont vous êtes professeur principal'),
  ).toBeVisible();
  const frenchRow = principalPage.getByTestId('progress-row').filter({ hasText: 'Français' });
  await expect(frenchRow).toContainText('1 note manquante');
  await expect(frenchRow.getByRole('link')).toHaveCount(0);
  await shot(principalPage, 'p3-suivi-principal');
  await principalCtx.close();

  // Badges sur /notes (direction)
  await page.goto('/notes');
  const subjectRow = (name: RegExp) => page.getByRole('link', { name });
  await expect(subjectRow(/^Mathématiques/)).toContainText('Complet');
  await expect(subjectRow(/^Français/)).toContainText('1 note manquante');
  await expect(
    page.getByRole('link', { name: /matières à compléter · 1er trimestre/ }),
  ).toBeVisible();
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await overflow()).toBeLessThanOrEqual(0);
  await shot(page, 'p1-notes-badges');

  // Page de suivi : filtrée sur les matières à compléter ; Maths 6e A (complet) masquée
  await page.getByRole('link', { name: /matières à compléter/ }).click();
  await expect(page).toHaveURL(/\/notes\/suivi/);
  await expect(page.getByRole('heading', { name: 'Suivi des notes' })).toBeVisible();
  const section = (name: string) => page.getByRole('region', { name });
  await expect(
    section('6e A').getByTestId('progress-row').filter({ hasText: 'Mathématiques' }),
  ).toHaveCount(0);
  await expect(
    section('6e B').getByTestId('progress-row').filter({ hasText: 'Mathématiques' }),
  ).toContainText('Aucune évaluation');
  await page.getByText('Seulement les matières à compléter').click();
  await expect(
    section('6e A').getByTestId('progress-row').filter({ hasText: 'Mathématiques' }),
  ).toContainText('Complet');
  expect(await overflow()).toBeLessThanOrEqual(0);
  await shot(page, 'p2-suivi-direction');

  // Tableau de bord
  await page.goto('/');
  await expect(
    page.getByRole('link', { name: /matières à compléter · 1er trimestre/ }),
  ).toBeVisible();

  // Verrouillage : avertissement dans la confirmation
  await page.goto('/parametres/annee');
  await page
    .getByRole('button', { name: /Verrouiller.*1er trimestre/ })
    .first()
    .click();
  const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await expect(dialog.getByText(/matières ont encore des notes manquantes/)).toBeVisible();
  await expect(dialog.getByText(/6e A · Français/)).toBeVisible();
  await shot(page, 'p4-verrouillage');
});

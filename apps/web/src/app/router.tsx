import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { AppLayout } from '@/layouts/app-layout';
import { SettingsLayout } from '@/layouts/settings-layout';
import { RequireAuth } from '@/auth/require-auth';

// Chargement paresseux de chaque page (bundle initial < 200 Ko gzip).
const LoginPage = lazy(() => import('@/pages/login-page'));
const ChangePasswordPage = lazy(() => import('@/pages/change-password-page'));
const ChooseSchoolPage = lazy(() => import('@/pages/choose-school-page'));
const HomePage = lazy(() => import('@/pages/home-page'));
const PlatformPage = lazy(() => import('@/pages/platform-page'));
const PlatformSchoolPage = lazy(() => import('@/pages/platform-school-page'));
const PlatformSchoolRolesPage = lazy(() => import('@/pages/platform-school-roles-page'));
const PlatformAuditPage = lazy(() => import('@/pages/platform-audit-page'));
const AuditPage = lazy(() => import('@/pages/settings/audit-page'));
const YearPage = lazy(() => import('@/pages/settings/year-page'));
const SchoolPage = lazy(() => import('@/pages/settings/school-page'));
const ClassesPage = lazy(() => import('@/pages/settings/classes-page'));
const ClassroomPage = lazy(() => import('@/pages/settings/classroom-page'));
const ProgramPage = lazy(() => import('@/pages/settings/program-page'));
const StudentsPage = lazy(() => import('@/pages/students/students-page'));
const StudentPage = lazy(() => import('@/pages/students/student-page'));
const StudentFormPage = lazy(() => import('@/pages/students/student-form-page'));
const ImportPage = lazy(() => import('@/pages/students/import-page'));
const GradesPage = lazy(() => import('@/pages/grades/grades-page'));
const ProgressPage = lazy(() => import('@/pages/grades/progress-page'));
const GradeSheetPage = lazy(() => import('@/pages/grades/grade-sheet-page'));
const ReenrollmentPage = lazy(() => import('@/pages/students/reenrollment-page'));
const RolesPage = lazy(() => import('@/pages/settings/roles-page'));
const UsersPage = lazy(() => import('@/pages/settings/users-page'));
const ComingSoonPage = lazy(() => import('@/pages/coming-soon-page'));
const NotFoundPage = lazy(() => import('@/pages/not-found-page'));

const page = (node: ReactNode) => <Suspense fallback={null}>{node}</Suspense>;
const soon = <ComingSoonPage />;

export const router = createBrowserRouter([
  { path: '/connexion', element: page(<LoginPage />) },
  { path: '/mot-de-passe', element: page(<ChangePasswordPage />) },
  { path: '/choisir-ecole', element: page(<ChooseSchoolPage />) },
  { path: '/installation', element: <Navigate to="/connexion" replace /> },
  {
    element: (
      <RequireAuth school={false}>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      {
        // Gestionnaire de la plateforme uniquement.
        path: 'plateforme',
        element: (
          <RequireAuth school={false} platform>
            <Outlet />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <PlatformPage /> },
          { path: 'journal', element: <PlatformAuditPage /> },
          { path: 'ecoles/:id', element: <PlatformSchoolPage /> },
          { path: 'ecoles/:id/roles', element: <PlatformSchoolRolesPage /> },
        ],
      },
      {
        // Pages d'une école : une école doit être choisie.
        element: (
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <HomePage /> },
          {
            path: 'eleves',
            element: (
              <RequireAuth permissions={['students.view']}>
                <Outlet />
              </RequireAuth>
            ),
            children: [
              { index: true, element: <StudentsPage /> },
              {
                path: 'nouveau',
                element: (
                  <RequireAuth permissions={['students.edit', 'students.contacts']}>
                    <StudentFormPage />
                  </RequireAuth>
                ),
              },
              {
                path: 'import',
                element: (
                  <RequireAuth permissions={['students.import', 'students.contacts']}>
                    <ImportPage />
                  </RequireAuth>
                ),
              },
              {
                path: 'reinscription',
                element: (
                  <RequireAuth permissions={['students.edit']}>
                    <ReenrollmentPage />
                  </RequireAuth>
                ),
              },
              { path: ':id', element: <StudentPage /> },
              {
                path: ':id/modifier',
                element: (
                  <RequireAuth permissions={['students.edit', 'students.contacts']}>
                    <StudentFormPage />
                  </RequireAuth>
                ),
              },
            ],
          },
          {
            path: 'notes',
            element: (
              <RequireAuth permissions={['grades.view.assigned']}>
                <Outlet />
              </RequireAuth>
            ),
            children: [
              { index: true, element: <GradesPage /> },
              { path: 'suivi', element: <ProgressPage /> },
              { path: ':classeId/:matiereId', element: <GradeSheetPage /> },
            ],
          },
          { path: 'bulletins', element: soon },
          { path: 'paiements/*', element: soon },
          { path: 'presences', element: soon },
          { path: 'messages', element: soon },
          {
            path: 'parametres',
            element: <SettingsLayout />,
            children: [
              {
                path: 'etablissement',
                element: (
                  <RequireAuth permissions={['school.manage']}>
                    <SchoolPage />
                  </RequireAuth>
                ),
              },
              {
                path: 'annee',
                element: (
                  <RequireAuth permissions={['year.manage']}>
                    <YearPage />
                  </RequireAuth>
                ),
              },
              {
                path: 'classes',
                element: (
                  <RequireAuth permissions={['classes.manage']}>
                    <Outlet />
                  </RequireAuth>
                ),
                children: [
                  { index: true, element: <ClassesPage /> },
                  { path: 'matieres/:levelId/:seriesId?', element: <ProgramPage /> },
                  { path: ':id', element: <ClassroomPage /> },
                ],
              },
              {
                path: 'utilisateurs',
                element: (
                  <RequireAuth permissions={['users.manage']}>
                    <UsersPage />
                  </RequireAuth>
                ),
              },
              {
                path: 'roles',
                element: (
                  <RequireAuth permissions={['roles.manage']}>
                    <RolesPage />
                  </RequireAuth>
                ),
              },
              {
                path: 'journal',
                element: (
                  <RequireAuth permissions={['audit.view']}>
                    <AuditPage />
                  </RequireAuth>
                ),
              },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

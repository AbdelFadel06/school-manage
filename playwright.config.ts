import { defineConfig, devices } from '@playwright/test';

/**
 * Tests E2E sur une base dédiée (ecole_e2e) : la base de développement n'est jamais touchée.
 * Rien n'est effacé : chaque lancement crée ses propres comptes (identifiants uniques).
 * - API : port 3101 (migrations appliquées, puis démarrage)
 * - Front : port 5174, qui relaie /api vers l'API de test
 */
const E2E_DATABASE_URL = 'postgresql://ecole:ecole@localhost:5434/ecole_e2e';
const API_PORT = 3101;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 90_000,
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Africa/Porto-Novo',
  },
  projects: [{ name: 'mobile', use: { ...devices['Pixel 7'] } }],
  webServer: [
    {
      command: 'npx prisma migrate deploy && npx nest build && node dist/main.js',
      cwd: 'apps/api',
      url: `http://localhost:${API_PORT}/api/health`,
      // Tous les tests viennent de la même IP : limite par IP relevée (celle par identifiant reste testée).
      env: {
        DATABASE_URL: E2E_DATABASE_URL,
        PORT: String(API_PORT),
        LOGIN_IP_MAX_FAILURES: '10000',
      },
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      cwd: 'apps/web',
      url: `http://localhost:${WEB_PORT}`,
      // --bypass-lock : instance volontairement distincte de celle de pnpm dev (port 5173).
      env: { API_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});

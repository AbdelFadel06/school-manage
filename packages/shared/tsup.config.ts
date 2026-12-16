import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  // « permissions » : point d'entrée sans zod, pour le bundle initial du front.
  entry: { index: 'src/index.ts', permissions: 'src/auth/permissions.ts' },
  format: ['esm', 'cjs'],
  dts: true,
  // En mode watch (pnpm dev), ne pas vider dist : l'API et le front le lisent pendant ce temps.
  clean: !options.watch,
  sourcemap: true,
  target: 'es2022',
}));

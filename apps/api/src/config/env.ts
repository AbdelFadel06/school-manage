import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  PORT: z.coerce.number().int().positive().default(3000),
  TZ: z.string().default('Africa/Porto-Novo'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET doit contenir au moins 32 caractères'),
});

export type Env = z.infer<typeof envSchema>;

/** Valide les variables d'environnement au démarrage : l'API refuse de démarrer si la config est invalide. */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Configuration invalide :\n${result.error.message}`);
  }
  return result.data;
}

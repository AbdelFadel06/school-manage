import { readCache, writeCache } from '@/db/db';
import { api, ApiError } from '@/lib/api-client';

/** Réponse de l'API, gardée sur le téléphone ; hors ligne, la dernière copie est utilisée. */
export async function cached<T>(
  key: string,
  path: string,
  parse: (data: unknown) => T,
): Promise<T> {
  try {
    const data = await api(path, { schema: parse });
    await writeCache(key, data);
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.isOffline) {
      const copy = await readCache(key, parse);
      if (copy) return copy;
    }
    throw error;
  }
}

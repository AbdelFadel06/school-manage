import type { ZodType } from 'zod';
// (import de type uniquement : zod n'entre pas dans le bundle initial)

/** Erreur d'appel à l'API. status 0 = pas de réseau. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isOffline(): boolean {
    return this.status === 0;
  }
}

interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Validation de la réponse (jamais de confiance aveugle dans le réseau) : schéma Zod ou fonction. */
  schema?: ZodType<T> | ((data: unknown) => T);
}

function readError(data: unknown): { message: string; errors: Record<string, string> } {
  if (typeof data === 'object' && data !== null) {
    const record = data as { message?: unknown; errors?: unknown };
    return {
      message: typeof record.message === 'string' ? record.message : 'Une erreur est survenue',
      errors:
        typeof record.errors === 'object' && record.errors !== null
          ? (record.errors as Record<string, string>)
          : {},
    };
  }
  return { message: 'Une erreur est survenue', errors: {} };
}

/** Appel à l'API (même origine, cookie de session envoyé automatiquement). */
export async function api<T = void>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: options.body === undefined ? undefined : { 'content-type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'Pas de connexion internet');
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { message, errors } = readError(data);
    throw new ApiError(response.status, message, errors);
  }
  const { schema } = options;
  if (!schema) return data as T;
  return typeof schema === 'function' ? schema(data) : schema.parse(data);
}

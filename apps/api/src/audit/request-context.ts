import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/** Contexte de la requête en cours, lu par le journal d'audit (d'où vient l'action ?). */
export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function currentRequestContext(): RequestContext {
  return storage.getStore() ?? { ipAddress: null, userAgent: null };
}

/** Middleware Express : enregistre l'IP et l'appareil de chaque requête. */
export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const userAgent = req.get('user-agent');
  storage.run(
    { ipAddress: req.ip ?? null, userAgent: userAgent ? userAgent.slice(0, 300) : null },
    next,
  );
}

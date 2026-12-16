import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Valide le corps d'une requête avec un schéma Zod de @ecole/shared.
 * En cas d'erreur : 400 avec un message par champ, en français.
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path.join('.') || '_';
      errors[field] ??= issue.message;
    }
    throw new BadRequestException({ message: 'Données invalides', errors });
  }
}

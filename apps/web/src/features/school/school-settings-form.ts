import { z } from 'zod';
import { gradingSettingsInputSchema, schoolProfileInputSchema } from '@ecole/shared';

/** Un seul formulaire (un seul bouton « Enregistrer ») pour l'identité et la notation. */
export const schoolSettingsFormSchema = z.object({
  ...schoolProfileInputSchema.shape,
  ...gradingSettingsInputSchema.shape,
});
export type SchoolSettingsForm = z.input<typeof schoolSettingsFormSchema>;
export type SchoolSettingsValues = z.output<typeof schoolSettingsFormSchema>;

export const PROFILE_FIELDS = ['name', 'address', 'phone', 'email'] as const;
export const GRADING_FIELDS = ['gradeFormula', 'mentionThresholds'] as const;

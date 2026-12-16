import { z } from 'zod';
import { idSchema } from './common';

export const SMS_TYPES = ['ABSENCE', 'REPORT_CARD', 'PAYMENT_REMINDER', 'BULK', 'OTP'] as const;
export const smsTypeSchema = z.enum(SMS_TYPES);

export const SMS_STATUSES = ['QUEUED', 'SENT', 'DELIVERED', 'FAILED'] as const;

/** SMS groupé : à une ou plusieurs classes, ou à tout l'établissement. */
export const bulkSmsInputSchema = z.object({
  schoolId: idSchema,
  classroomIds: z.array(idSchema), // vide = tout l'établissement
  body: z.string().trim().min(1, 'Message vide').max(459, '3 SMS maximum (459 caractères)'),
});
export type BulkSmsInput = z.infer<typeof bulkSmsInputSchema>;

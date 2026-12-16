import { z } from 'zod';
import { amountSchema, idSchema, isoDateSchema, isoDateTimeSchema } from './common';

export const FEE_KINDS = ['REGISTRATION', 'TUITION', 'APE', 'OTHER'] as const; // inscription, scolarité, APE
export const feeKindSchema = z.enum(FEE_KINDS);

/** Frais d'un niveau pour une année, découpés en tranches. */
export const feeItemInputSchema = z.object({
  academicYearId: idSchema,
  levelId: idSchema,
  kind: feeKindSchema,
  label: z.string().trim().min(1).max(60),
  installments: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40), // « 1re tranche »
        amount: amountSchema,
        dueDate: isoDateSchema,
      }),
    )
    .min(1, 'Au moins une tranche'),
});
export type FeeItemInput = z.infer<typeof feeItemInputSchema>;

export const PAYMENT_METHODS = ['CASH', 'MTN_MOMO', 'MOOV_MONEY', 'CELTIIS_CASH'] as const;
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const PAYMENT_STATUSES = ['PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED'] as const;
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);

/** Encaissement : la clé d'idempotence empêche tout double enregistrement à la synchronisation. */
export const paymentInputSchema = z.object({
  id: idSchema,
  idempotencyKey: idSchema,
  studentId: idSchema,
  academicYearId: idSchema,
  amount: amountSchema.refine((a) => a > 0, 'Le montant doit être supérieur à 0'),
  method: paymentMethodSchema,
  paidAt: isoDateTimeSchema,
  note: z.string().trim().max(200).nullable(),
});
export type PaymentInput = z.infer<typeof paymentInputSchema>;

import { z } from 'zod';
import { idSchema, isoDateSchema } from './common';

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE'] as const;
export const attendanceStatusSchema = z.enum(ATTENDANCE_STATUSES);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

/** Appel du jour pour une classe. */
export const attendanceSheetInputSchema = z.object({
  classroomId: idSchema,
  date: isoDateSchema,
  records: z
    .array(
      z.object({
        studentId: idSchema,
        status: attendanceStatusSchema,
        note: z.string().trim().max(200).nullable(),
      }),
    )
    .min(1),
});
export type AttendanceSheetInput = z.infer<typeof attendanceSheetInputSchema>;

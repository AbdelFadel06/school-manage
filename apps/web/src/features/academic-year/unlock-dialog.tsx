import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { periodUnlockSchema, type AcademicPeriod, type PeriodUnlockInput } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';
import { TextField } from '@ecole/ui/components/text-field';
import { toast } from '@ecole/ui/components/sonner';
import { applyServerErrors } from '@/lib/form-errors';
import { useUnlockPeriod } from './use-academic-years';

/** Déverrouiller une période : motif obligatoire, inscrit au journal. */
export function UnlockDialog({
  yearId,
  period,
  onClose,
}: {
  yearId: string;
  period: AcademicPeriod;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const unlock = useUnlockPeriod();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PeriodUnlockInput>({
    resolver: zodResolver(periodUnlockSchema),
    defaultValues: { reason: '' },
  });

  const onSubmit = handleSubmit(async ({ reason }) => {
    setFormError('');
    try {
      await unlock.mutateAsync({ yearId, periodId: period.id, reason });
      toast.success(t('year.unlockedToast', { label: period.label }));
      onClose();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['reason'] as const));
    }
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('year.unlockTitle', { label: period.label })}</DialogTitle>
          <DialogDescription>{t('year.unlockText')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && (
            <Alert variant="danger">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <TextField
            label={t('year.reason')}
            placeholder={t('year.reasonPlaceholder')}
            error={errors.reason?.message}
            {...register('reason')}
          />
          <Button type="submit" size="lg" disabled={unlock.isPending}>
            {unlock.isPending ? t('common.saving') : t('year.unlock')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

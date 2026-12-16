import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import {
  platformAdminAddSchema,
  platformSchoolUpdateSchema,
  platformSuspendSchema,
  type CreatedAccount,
  type PlatformAdminAddInput,
  type PlatformSchoolDetail,
  type PlatformSchoolUpdateInput,
  type PlatformSuspendInput,
} from '@ecole/shared';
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
import { cn } from '@ecole/ui/lib/utils';
import { applyServerErrors } from '@/lib/form-errors';
import { useAddManager, useSuspendSchool, useUpdateSchool } from '@/features/access/use-access';

function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <Alert variant="danger">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

/** Modifier le nom et le préfixe (préfixe figé dès le premier matricule). Monté seulement à l'ouverture. */
export function EditSchoolDialog({
  school,
  onClose,
}: {
  school: PlatformSchoolDetail;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateSchool(school.id);
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.input<typeof platformSchoolUpdateSchema>, unknown, PlatformSchoolUpdateInput>({
    resolver: zodResolver(platformSchoolUpdateSchema),
    defaultValues: { name: school.name, matriculePrefix: school.matriculePrefix },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await update.mutateAsync(values);
      toast.success(t('platformSchool.saved'));
      onClose();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['name', 'matriculePrefix'] as const));
    }
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('platformSchool.editTitle')}</DialogTitle>
          <DialogDescription>{t('platformSchool.editIntro')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormError message={formError} />
          <TextField
            label={t('platform.schoolName')}
            error={errors.name?.message}
            {...register('name')}
          />
          <TextField
            label={t('platform.matriculePrefix')}
            hint={
              school.matriculeLocked
                ? t('platformSchool.prefixLocked')
                : t('platform.matriculePrefixHint')
            }
            readOnly={school.matriculeLocked}
            autoCapitalize="characters"
            maxLength={6}
            error={errors.matriculePrefix?.message}
            {...register('matriculePrefix')}
          />
          <Button type="submit" size="lg" disabled={update.isPending}>
            {update.isPending ? t('common.saving') : t('common.save')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Suspendre une école : motif obligatoire, inscrit au journal. */
export function SuspendSchoolDialog({
  school,
  onClose,
}: {
  school: PlatformSchoolDetail;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const suspend = useSuspendSchool(school.id);
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PlatformSuspendInput>({
    resolver: zodResolver(platformSuspendSchema),
    defaultValues: { reason: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await suspend.mutateAsync(values);
      toast.success(t('platformSchool.suspended'));
      onClose();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['reason'] as const));
    }
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('platformSchool.suspendTitle', { name: school.name })}</DialogTitle>
          <DialogDescription>{t('platformSchool.suspendIntro')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormError message={formError} />
          <TextField
            label={t('platformSchool.reason')}
            placeholder={t('platformSchool.reasonPlaceholder')}
            error={errors.reason?.message}
            {...register('reason')}
          />
          <Button type="submit" variant="destructive" size="lg" disabled={suspend.isPending}>
            {suspend.isPending ? t('common.saving') : t('platformSchool.suspendConfirm')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Ajouter un responsable (nouveau directeur, repreneur…). */
export function AddManagerDialog({
  schoolId,
  onClose,
  onCreated,
}: {
  schoolId: string;
  onClose: () => void;
  onCreated: (account: CreatedAccount) => void;
}) {
  const { t } = useTranslation();
  const add = useAddManager(schoolId);
  const [formError, setFormError] = useState('');
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.input<typeof platformAdminAddSchema>, unknown, PlatformAdminAddInput>({
    resolver: zodResolver(platformAdminAddSchema),
    defaultValues: { roleKey: 'DIRECTOR', fullName: '', email: '', phone: '' },
  });
  const roleKey = useWatch({ control, name: 'roleKey' });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      onCreated(await add.mutateAsync(values));
    } catch (error) {
      setFormError(
        applyServerErrors(error, setError, ['fullName', 'email', 'phone', 'roleKey'] as const),
      );
    }
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('platformSchool.addManagerTitle')}</DialogTitle>
          <DialogDescription>{t('platformSchool.addManagerIntro')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormError message={formError} />
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-[13px] font-medium">{t('platform.adminRole')}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['FOUNDER', 'DIRECTOR'] as const).map((key) => (
                <label
                  key={key}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-[15px]',
                    roleKey === key && 'border-primary bg-primary-soft',
                  )}
                >
                  <input
                    type="radio"
                    value={key}
                    className="size-4 accent-primary"
                    {...register('roleKey')}
                  />
                  {t(`platform.roleKey.${key}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <TextField
            label={t('staff.fullName')}
            autoComplete="off"
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <TextField
            label={t('staff.email')}
            type="email"
            inputMode="email"
            autoComplete="off"
            error={errors.email?.message}
            {...register('email')}
          />
          <TextField
            label={t('staff.phone')}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="01 XX XX XX XX"
            hint={t('staff.contactHint')}
            error={errors.phone?.message}
            {...register('phone')}
          />
          <Button type="submit" size="lg" disabled={add.isPending}>
            {add.isPending ? t('common.saving') : t('platformSchool.addManagerSubmit')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

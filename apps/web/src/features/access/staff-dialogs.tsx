import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { KeyRound } from 'lucide-react';
import {
  formatBeninPhone,
  formatDate,
  staffCreateSchema,
  staffUpdateSchema,
  type CreatedAccount,
  type SchoolRole,
  type StaffCreateInput,
  type StaffMember,
  type StaffUpdateInput,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Checkbox } from '@ecole/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';
import { Separator } from '@ecole/ui/components/separator';
import { TextField } from '@ecole/ui/components/text-field';
import { toast } from '@ecole/ui/components/sonner';
import { applyServerErrors } from '@/lib/form-errors';
import { ApiError } from '@/lib/api-client';
import { RoleSelect } from './role-select';
import { useCreateStaff, useResetPassword, useUpdateStaff } from './use-access';

const CREATE_FIELDS = ['fullName', 'email', 'phone', 'roleId'] as const;

export function CreateStaffDialog({
  roles,
  open,
  onOpenChange,
  onCreated,
}: {
  roles: SchoolRole[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (account: CreatedAccount) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateStaff();
  const [formError, setFormError] = useState('');
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.input<typeof staffCreateSchema>, unknown, StaffCreateInput>({
    defaultValues: { fullName: '', email: '', phone: '' },
    resolver: zodResolver(staffCreateSchema),
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      onCreated(await create.mutateAsync(values));
    } catch (error) {
      setFormError(applyServerErrors(error, setError, CREATE_FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('staff.createTitle')}</DialogTitle>
          <DialogDescription>{t('staff.createIntro')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && (
            <Alert variant="danger">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <TextField
            label={t('staff.fullName')}
            autoComplete="off"
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <Controller
            control={control}
            name="roleId"
            render={({ field }) => (
              <RoleSelect
                roles={roles}
                value={field.value}
                onChange={field.onChange}
                error={errors.roleId?.message}
              />
            )}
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
          <Button type="submit" size="lg" disabled={create.isPending}>
            {create.isPending ? t('common.saving') : t('staff.createSubmit')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditStaffDialog({
  member,
  roles,
  onClose,
  onPasswordReset,
}: {
  member: StaffMember;
  roles: SchoolRole[];
  onClose: () => void;
  onPasswordReset: (account: CreatedAccount) => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateStaff();
  const resetPassword = useResetPassword();
  const [formError, setFormError] = useState('');
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StaffUpdateInput>({
    resolver: zodResolver(staffUpdateSchema),
    defaultValues: { roleId: member.role.id, isActive: member.isActive },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await update.mutateAsync({ id: member.id, input: values });
      toast.success(t('staff.saved'));
      onClose();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['roleId', 'isActive'] as const));
    }
  });

  const onReset = () =>
    resetPassword.mutate(member.id, {
      onSuccess: (account) => {
        onClose();
        onPasswordReset(account);
      },
      onError: (error) =>
        setFormError(error instanceof ApiError ? error.message : t('common.loadError')),
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{member.fullName}</DialogTitle>
          <DialogDescription>
            {[member.email, member.phone && formatBeninPhone(member.phone)]
              .filter(Boolean)
              .join(' · ')}
            {member.lastLoginAt &&
              ` · ${t('staff.lastLogin', { date: formatDate(member.lastLoginAt) })}`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && (
            <Alert variant="danger">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <Controller
            control={control}
            name="roleId"
            render={({ field }) => (
              <RoleSelect
                roles={roles}
                value={field.value}
                onChange={field.onChange}
                error={errors.roleId?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <label
                htmlFor="staff-active"
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3"
              >
                <Checkbox
                  id="staff-active"
                  className="mt-0.5"
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />
                <span className="grid gap-0.5">
                  <span className="font-medium">{t('staff.activeLabel')}</span>
                  <span className="text-[13px] text-muted-foreground">{t('staff.activeHint')}</span>
                </span>
              </label>
            )}
          />
          <Separator />
          <div className="grid gap-2">
            <p className="text-[15px] font-semibold">{t('staff.passwordSection')}</p>
            {member.sharedAccount ? (
              <p className="text-[14px] text-muted-foreground">{t('staff.sharedAccount')}</p>
            ) : (
              <>
                <p className="text-[14px] text-muted-foreground">{t('staff.resetHint')}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="justify-self-start"
                  disabled={resetPassword.isPending}
                  onClick={onReset}
                >
                  <KeyRound aria-hidden="true" />
                  {t('staff.resetPassword')}
                </Button>
              </>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

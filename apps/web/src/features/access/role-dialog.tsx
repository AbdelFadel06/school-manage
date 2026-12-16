import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { Lock } from 'lucide-react';
import {
  expandPermissions,
  PERMISSION_GROUPS,
  roleInputSchema,
  type Permission,
  type RoleInput,
  type SchoolRole,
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
import { TextField } from '@ecole/ui/components/text-field';
import { toast } from '@ecole/ui/components/sonner';
import { cn } from '@ecole/ui/lib/utils';
import { useCurrentUser } from '@/auth/use-auth';
import { applyServerErrors } from '@/lib/form-errors';
import { useSaveRole } from './use-access';

const FIELDS = ['name', 'description', 'permissions'] as const;
type FormValues = z.input<typeof roleInputSchema>;

interface RoleDialogProps {
  /** Rôle à modifier ou consulter ; null = nouveau rôle. */
  role: SchoolRole | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Point d'API des rôles (école active par défaut). */
  base?: string;
  /** Aide de la plateforme : toutes les permissions peuvent être données. */
  grantAll?: boolean;
}

/** Création / modification d'un rôle : intitulé + permissions cochées, groupées par module. */
export function RoleDialog({ role, open, onOpenChange, base, grantAll = false }: RoleDialogProps) {
  // Le formulaire n'est monté que dialogue ouvert : il repart des valeurs du rôle à chaque ouverture.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {open && (
          <RoleForm
            role={role}
            base={base}
            grantAll={grantAll}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RoleForm({
  role,
  base,
  grantAll,
  onDone,
}: {
  role: SchoolRole | null;
  base?: string;
  grantAll: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { data: me } = useCurrentUser();
  const save = useSaveRole(base);
  const [formError, setFormError] = useState('');
  const readOnly = role !== null && !role.editable;
  const mine = new Set<string>(
    grantAll ? PERMISSION_GROUPS.flatMap((g) => g.permissions) : (me?.permissions ?? []),
  );

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues, unknown, RoleInput>({
    resolver: zodResolver(roleInputSchema),
    defaultValues: {
      name: role?.name ?? '',
      description: role?.description ?? '',
      permissions: (role?.permissions ?? []) as Permission[],
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await save.mutateAsync({ id: role?.id ?? null, input: values });
      toast.success(role ? t('roles.saved') : t('roles.created'));
      onDone();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FIELDS));
    }
  });

  const title =
    role === null ? t('roles.createTitle') : readOnly ? role.name : t('roles.editTitle');

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {readOnly
            ? role.locked
              ? t('roles.lockedHint')
              : t('roles.readOnlyHint')
            : t('roles.formIntro')}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        {formError && (
          <Alert variant="danger">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        {!readOnly && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('roles.name')}
              placeholder={t('roles.namePlaceholder')}
              error={errors.name?.message}
              {...register('name')}
            />
            <TextField
              label={t('roles.descriptionField')}
              error={errors.description?.message}
              {...register('description')}
            />
          </div>
        )}

        <Controller
          control={control}
          name="permissions"
          render={({ field }) => {
            const selected = new Set((field.value ?? []) as Permission[]);
            const toggle = (p: Permission, checked: boolean) => {
              const next = new Set(selected);
              if (checked) next.add(p);
              else next.delete(p);
              // Cocher « saisir les notes » coche aussi « voir les notes », etc.
              field.onChange(checked ? expandPermissions(next) : [...next]);
            };
            return (
              <fieldset
                className="grid gap-4"
                aria-describedby={errors.permissions ? 'permissions-error' : undefined}
              >
                <legend className="mb-2 text-[15px] font-semibold">{t('roles.permissions')}</legend>
                {errors.permissions?.message && (
                  <p
                    id="permissions-error"
                    role="alert"
                    className="text-[13px] font-medium text-destructive"
                  >
                    {errors.permissions.message}
                  </p>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  {PERMISSION_GROUPS.map((group) => (
                    <div key={group.key} className="rounded-xl border p-3">
                      <p className="mb-1 px-1 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
                        {t(`permissionGroups.${group.key}`)}
                      </p>
                      <ul className="grid">
                        {group.permissions.map((p) => {
                          const grantable = mine.has(p);
                          const disabled = readOnly || !grantable;
                          const id = `perm-${p}`;
                          return (
                            <li key={p}>
                              <label
                                htmlFor={id}
                                className={cn(
                                  'flex min-h-11 items-center gap-3 rounded-lg px-1 text-[15px]',
                                  disabled ? 'cursor-default' : 'cursor-pointer hover:bg-muted',
                                  !grantable && !readOnly && 'text-muted-foreground',
                                )}
                              >
                                <Checkbox
                                  id={id}
                                  checked={selected.has(p)}
                                  disabled={disabled}
                                  onCheckedChange={(v) => toggle(p, v === true)}
                                />
                                <span className="flex-1">{t(`permissionLabels.${p}`)}</span>
                                {!grantable && !readOnly && (
                                  <Lock className="size-4" aria-label={t('roles.notGrantable')} />
                                )}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </fieldset>
            );
          }}
        />

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            {readOnly ? t('common.close') : t('common.cancel')}
          </Button>
          {!readOnly && (
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? t('common.saving') : t('roles.submit')}
            </Button>
          )}
        </DialogFooter>
      </form>
    </>
  );
}

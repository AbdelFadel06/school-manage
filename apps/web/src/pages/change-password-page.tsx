import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { toast } from '@ecole/ui/components/sonner';
import type { z } from 'zod';
import { KeyRound } from 'lucide-react';
import { changePasswordSchema, type ChangePasswordInput } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader } from '@ecole/ui/components/card';
import { TextField } from '@ecole/ui/components/text-field';
import { useChangePassword, useCurrentUser, useLogout } from '@/auth/use-auth';
import { AuthShell } from '@/layouts/auth-shell';
import { applyServerErrors } from '@/lib/form-errors';

const FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'] as const;

/** Changement de mot de passe : obligatoire après un mot de passe provisoire. */
export default function ChangePasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useCurrentUser();
  const change = useChangePassword();
  const logout = useLogout();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.input<typeof changePasswordSchema>, unknown, ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
  });

  if (me.isPending) return null;
  if (!me.data) return <Navigate to="/connexion" replace />;
  const forced = me.data.mustChangePassword;

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await change.mutateAsync(values);
      toast.success(t('password.changed'));
      void navigate('/', { replace: true });
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FIELDS));
    }
  });

  return (
    <AuthShell>
      <Card>
        <CardHeader>
          <span className="mb-2 flex size-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <KeyRound className="size-6" aria-hidden="true" />
          </span>
          <h1 className="text-[22px] leading-tight font-semibold lg:text-[24px]">
            {forced ? t('password.forcedTitle') : t('password.title')}
          </h1>
          <CardDescription className="text-[15px]">
            {forced ? t('password.forcedIntro', { name: me.data.fullName }) : t('password.intro')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            {formError && (
              <Alert variant="danger">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <TextField
              label={forced ? t('password.temporary') : t('password.current')}
              type="password"
              autoComplete="current-password"
              error={errors.currentPassword?.message}
              {...register('currentPassword')}
            />
            <TextField
              label={t('password.new')}
              type="password"
              autoComplete="new-password"
              hint={t('password.hint')}
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />
            <TextField
              label={t('password.confirm')}
              type="password"
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <Button type="submit" size="lg" disabled={change.isPending} className="mt-2 w-full">
              {change.isPending ? t('common.saving') : t('password.submit')}
            </Button>
            {forced ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  logout.mutate(undefined, {
                    onSettled: () => void navigate('/connexion', { replace: true }),
                  })
                }
              >
                {t('auth.logout')}
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => void navigate(-1)}>
                {t('common.cancel')}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </AuthShell>
  );
}

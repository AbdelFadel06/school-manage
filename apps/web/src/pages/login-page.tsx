import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { LogIn } from 'lucide-react';
import { loginSchema, type LoginInput } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader } from '@ecole/ui/components/card';
import { TextField } from '@ecole/ui/components/text-field';
import { useCurrentUser, useLogin } from '@/auth/use-auth';
import { AuthShell } from '@/layouts/auth-shell';
import { applyServerErrors } from '@/lib/form-errors';

const FIELDS = ['identifier', 'password'] as const;

/** Connexion du personnel : e-mail ou téléphone + mot de passe. (Parents par SMS : module 6.) */
export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const me = useCurrentUser();
  const login = useLogin();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.input<typeof loginSchema>, unknown, LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  if (me.data && !login.isPending) return <Navigate to="/" replace />;

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      await login.mutateAsync(values);
      // Les gardes de route orientent ensuite : mot de passe provisoire, choix de l'école…
      void navigate(from, { replace: true });
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FIELDS));
    }
  });

  return (
    <AuthShell>
      <Card>
        <CardHeader>
          <h1 className="text-[22px] leading-tight font-semibold lg:text-[24px]">
            {t('auth.loginTitle')}
          </h1>
          <CardDescription className="text-[15px]">{t('auth.loginIntro')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            {formError && (
              <Alert variant="danger">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <TextField
              label={t('auth.identifier')}
              hint={t('auth.identifierHint')}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              error={errors.identifier?.message}
              {...register('identifier')}
            />
            <TextField
              label={t('auth.password')}
              type="password"
              autoComplete="current-password"
              error={errors.password?.message}
              {...register('password')}
            />
            <Button type="submit" size="lg" disabled={login.isPending} className="mt-2 w-full">
              <LogIn aria-hidden="true" />
              {login.isPending ? t('auth.submitting') : t('auth.submit')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </AuthShell>
  );
}

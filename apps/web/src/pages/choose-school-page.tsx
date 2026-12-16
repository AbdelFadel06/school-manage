import { Navigate, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { toast } from '@ecole/ui/components/sonner';
import { ArrowRight, School, ShieldCheck } from 'lucide-react';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader } from '@ecole/ui/components/card';
import { cn } from '@ecole/ui/lib/utils';
import { useCurrentUser, useSelectSchool } from '@/auth/use-auth';
import { AuthShell } from '@/layouts/auth-shell';
import { ApiError } from '@/lib/api-client';

/** Choix de l'école, pour une personne rattachée à plusieurs écoles (ex. enseignant vacataire). */
export default function ChooseSchoolPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useCurrentUser();
  const select = useSelectSchool();

  if (me.isPending) return null;
  const user = me.data;
  if (!user) return <Navigate to="/connexion" replace />;
  if (user.mustChangePassword) return <Navigate to="/mot-de-passe" replace />;

  const choose = (schoolId: string) =>
    select.mutate(schoolId, {
      onSuccess: () => void navigate('/', { replace: true }),
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : t('common.loadError')),
    });

  return (
    <AuthShell>
      <Card>
        <CardHeader>
          <h1 className="text-[22px] leading-tight font-semibold lg:text-[24px]">
            {t('chooseSchool.title')}
          </h1>
          <CardDescription className="text-[15px]">{t('chooseSchool.intro')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {user.memberships.map((m) => {
            const current = user.school?.id === m.schoolId;
            return (
              <button
                key={m.schoolId}
                type="button"
                disabled={select.isPending}
                onClick={() => choose(m.schoolId)}
                aria-current={current ? 'true' : undefined}
                className={cn(
                  'flex min-h-16 items-center gap-3 rounded-lg border px-3 text-left hover:bg-muted disabled:opacity-60',
                  current && 'border-primary bg-primary-soft',
                )}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <School className="size-5" aria-hidden="true" />
                </span>
                <span className="grid min-w-0 flex-1">
                  <span className="truncate font-medium">{m.schoolName}</span>
                  <span className="truncate text-[13px] text-muted-foreground">
                    {m.roleName}
                    {current && ` · ${t('chooseSchool.current')}`}
                  </span>
                </span>
                <ArrowRight className="size-5 text-muted-foreground" aria-hidden="true" />
              </button>
            );
          })}
          {user.isPlatformAdmin && (
            <Button variant="outline" className="mt-2" onClick={() => void navigate('/plateforme')}>
              <ShieldCheck aria-hidden="true" />
              {t('nav.platform')}
            </Button>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  );
}

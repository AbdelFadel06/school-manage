import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  Ban,
  KeyRound,
  Pencil,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  UserMinus,
  UserPlus,
  UserCheck,
} from 'lucide-react';
import {
  formatBeninPhone,
  formatDate,
  type CreatedAccount,
  type PlatformManager,
} from '@ecole/shared';
import { Alert, AlertDescription, AlertTitle } from '@ecole/ui/components/alert';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@ecole/ui/components/card';
import { toast } from '@ecole/ui/components/sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ListError, ListSkeleton } from '@/components/list-states';
import { UserAvatar } from '@/components/user-avatar';
import { CreatedAccountDialog } from '@/features/access/created-account-dialog';
import {
  usePlatformSchool,
  useReactivateSchool,
  useResetManagerPassword,
  useSetManagerActive,
} from '@/features/access/use-access';
import {
  AddManagerDialog,
  EditSchoolDialog,
  SuspendSchoolDialog,
} from '@/features/platform/school-dialogs';
import { ApiError } from '@/lib/api-client';

type Pending =
  | { kind: 'reset'; manager: PlatformManager }
  | { kind: 'toggle'; manager: PlatformManager }
  | { kind: 'reactivate' }
  | null;

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

/** Une école vue par la plateforme : informations, responsables, suspension. */
export default function PlatformSchoolPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const school = usePlatformSchool(id);
  const resetPassword = useResetManagerPassword();
  const setActive = useSetManagerActive();
  const reactivate = useReactivateSchool(id);
  const [dialog, setDialog] = useState<'edit' | 'suspend' | 'add' | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [account, setAccount] = useState<CreatedAccount | null>(null);

  if (school.isPending) return <ListSkeleton />;
  if (school.isError) {
    return <ListError error={school.error} onRetry={() => void school.refetch()} />;
  }
  const s = school.data;
  const fail = (error: unknown) => toast.error(errorMessage(error, t('common.loadError')));

  const confirm = () => {
    if (!pending) return;
    if (pending.kind === 'reset') {
      resetPassword.mutate(pending.manager.membershipId, {
        onSuccess: (a) => {
          setPending(null);
          setAccount(a);
        },
        onError: fail,
      });
    } else if (pending.kind === 'toggle') {
      const next = !pending.manager.isActive;
      setActive.mutate(
        { id: pending.manager.membershipId, input: { isActive: next } },
        {
          onSuccess: () => {
            setPending(null);
            toast.success(
              next ? t('platformSchool.managerActivated') : t('platformSchool.managerDeactivated'),
            );
          },
          onError: fail,
        },
      );
    } else {
      reactivate.mutate(undefined, {
        onSuccess: () => {
          setPending(null);
          toast.success(t('platformSchool.reactivated'));
        },
        onError: fail,
      });
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-2">
          <h1 className="text-[22px] leading-tight font-semibold lg:text-[28px]">{s.name}</h1>
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            {s.suspendedAt ? (
              <Badge variant="danger">{t('platform.suspendedBadge')}</Badge>
            ) : (
              <Badge variant="success">{t('platform.activeBadge')}</Badge>
            )}
            <Badge variant="secondary" className="font-mono">
              {s.matriculePrefix}
            </Badge>
            <span className="text-[14px]">
              {t('platform.createdOn', { date: formatDate(s.createdAt) })}
            </span>
          </div>
        </div>
        <Button variant="outline" onClick={() => setDialog('edit')}>
          <Pencil aria-hidden="true" />
          {t('common.edit')}
        </Button>
      </div>

      {s.suspendedAt && (
        <Alert variant="danger" className="mb-6">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>
            {t('platformSchool.suspendedTitle', { date: formatDate(s.suspendedAt) })}
          </AlertTitle>
          <AlertDescription className="grid gap-3">
            <p>{t('platformSchool.suspendedText', { reason: s.suspendedReason ?? '—' })}</p>
            <Button
              variant="outline"
              className="justify-self-start"
              onClick={() => setPending({ kind: 'reactivate' })}
            >
              <PlayCircle aria-hidden="true" />
              {t('platformSchool.reactivate')}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-[18px] lg:text-[20px]">
              {t('platformSchool.managers')}
            </CardTitle>
            <Button size="sm" onClick={() => setDialog('add')}>
              <UserPlus aria-hidden="true" />
              {t('platformSchool.addManager')}
            </Button>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-[14px] text-muted-foreground">{t('platformSchool.managersHint')}</p>
            <ul className="grid gap-2">
              {s.managers.map((m) => (
                <li key={m.membershipId} className="grid gap-3 rounded-xl border p-3">
                  <div className="flex items-start gap-3">
                    <UserAvatar name={m.fullName} className="size-10" />
                    <div className="grid min-w-0 flex-1 gap-1">
                      <p className="truncate font-medium">{m.fullName}</p>
                      <p className="truncate text-[13px] text-muted-foreground">
                        {m.roleName} · {m.email ?? (m.phone && formatBeninPhone(m.phone))}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {m.isActive ? (
                          <Badge variant="success">{t('staff.active')}</Badge>
                        ) : (
                          <Badge variant="danger">{t('staff.inactive')}</Badge>
                        )}
                        {m.mustChangePassword && (
                          <Badge variant="warning">{t('staff.pendingPassword')}</Badge>
                        )}
                        <span className="text-[13px] text-muted-foreground">
                          {m.lastLoginAt
                            ? t('staff.lastLogin', { date: formatDate(m.lastLoginAt) })
                            : t('platformSchool.neverLoggedIn')}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPending({ kind: 'reset', manager: m })}
                    >
                      <KeyRound aria-hidden="true" />
                      {t('staff.resetPassword')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPending({ kind: 'toggle', manager: m })}
                    >
                      {m.isActive ? (
                        <UserMinus aria-hidden="true" />
                      ) : (
                        <UserCheck aria-hidden="true" />
                      )}
                      {m.isActive ? t('platformSchool.deactivate') : t('platformSchool.activate')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-[18px]">{t('platformSchool.rolesCard')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <p className="text-[14px] text-muted-foreground">
                {t('platformSchool.rolesCardText')}
              </p>
              <Button variant="outline" className="justify-self-start" asChild>
                <Link to={`/plateforme/ecoles/${s.id}/roles`}>
                  <ShieldCheck aria-hidden="true" />
                  {t('platformSchool.manageRoles')}
                </Link>
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-[18px]">{t('platformSchool.figures')}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-[15px]">{t('platform.members', { count: s.memberCount })}</p>
              <p className="mt-2 text-[13px] text-muted-foreground">
                {t('platformSchool.privacy')}
              </p>
            </CardContent>
          </Card>
          {!s.suspendedAt && (
            <Card className="border-danger/40">
              <CardHeader>
                <CardTitle className="text-[18px]">{t('platformSchool.dangerZone')}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                <p className="text-[14px] text-muted-foreground">
                  {t('platformSchool.suspendHint')}
                </p>
                <Button
                  variant="destructive"
                  className="justify-self-start"
                  onClick={() => setDialog('suspend')}
                >
                  <Ban aria-hidden="true" />
                  {t('platformSchool.suspend')}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {dialog === 'edit' && <EditSchoolDialog school={s} onClose={() => setDialog(null)} />}
      {dialog === 'suspend' && <SuspendSchoolDialog school={s} onClose={() => setDialog(null)} />}
      {dialog === 'add' && (
        <AddManagerDialog
          schoolId={s.id}
          onClose={() => setDialog(null)}
          onCreated={(a) => {
            setDialog(null);
            setAccount(a);
          }}
        />
      )}

      <ConfirmDialog
        open={pending !== null}
        title={
          pending?.kind === 'reset'
            ? t('platformSchool.resetTitle', { name: pending.manager.fullName })
            : pending?.kind === 'toggle'
              ? pending.manager.isActive
                ? t('platformSchool.deactivateTitle', { name: pending.manager.fullName })
                : t('platformSchool.activateTitle', { name: pending.manager.fullName })
              : t('platformSchool.reactivateTitle', { name: s.name })
        }
        description={
          pending?.kind === 'reset'
            ? t('platformSchool.resetText')
            : pending?.kind === 'toggle'
              ? pending.manager.isActive
                ? t('platformSchool.deactivateText')
                : t('platformSchool.activateText')
              : t('platformSchool.reactivateText')
        }
        confirmLabel={
          pending?.kind === 'reset'
            ? t('staff.resetPassword')
            : pending?.kind === 'toggle'
              ? pending.manager.isActive
                ? t('platformSchool.deactivate')
                : t('platformSchool.activate')
              : t('platformSchool.reactivate')
        }
        destructive={pending?.kind === 'toggle' && pending.manager.isActive}
        pending={resetPassword.isPending || setActive.isPending || reactivate.isPending}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
      <CreatedAccountDialog account={account} onClose={() => setAccount(null)} />
    </>
  );
}

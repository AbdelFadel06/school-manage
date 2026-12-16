import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { ArrowRight, Plus, School, Users } from 'lucide-react';
import { Link } from 'react-router';
import {
  formatDate,
  platformSchoolCreateSchema,
  type CreatedAccount,
  type PlatformSchoolCreateInput,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';
import { Separator } from '@ecole/ui/components/separator';
import { TextField } from '@ecole/ui/components/text-field';
import { cn } from '@ecole/ui/lib/utils';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { CreatedAccountDialog } from '@/features/access/created-account-dialog';
import { useCreateSchool, usePlatformSchools } from '@/features/access/use-access';
import { applyServerErrors } from '@/lib/form-errors';

const FIELDS = [
  'schoolName',
  'matriculePrefix',
  'adminFullName',
  'adminEmail',
  'adminPhone',
  'adminRoleKey',
] as const;
type FormValues = z.input<typeof platformSchoolCreateSchema>;

function CreateSchoolDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (a: CreatedAccount) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateSchool();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors },
  } = useForm<FormValues, unknown, PlatformSchoolCreateInput>({
    resolver: zodResolver(platformSchoolCreateSchema),
    defaultValues: { adminRoleKey: 'FOUNDER', adminEmail: '', adminPhone: '' },
  });
  const roleKey = useWatch({ control, name: 'adminRoleKey' });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      const account = await create.mutateAsync(values);
      reset();
      onCreated(account);
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('platform.createTitle')}</DialogTitle>
          <DialogDescription>{t('platform.createIntro')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && (
            <Alert variant="danger">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <TextField
            label={t('platform.schoolName')}
            autoComplete="organization"
            error={errors.schoolName?.message}
            {...register('schoolName')}
          />
          <TextField
            label={t('platform.matriculePrefix')}
            hint={t('platform.matriculePrefixHint')}
            autoCapitalize="characters"
            maxLength={6}
            error={errors.matriculePrefix?.message}
            {...register('matriculePrefix')}
          />
          <Separator />
          <h3 className="text-[16px] font-semibold">{t('platform.adminSection')}</h3>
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
                    {...register('adminRoleKey')}
                  />
                  {t(`platform.roleKey.${key}`)}
                </label>
              ))}
            </div>
            <p className="text-[13px] text-muted-foreground">{t('platform.adminRoleHint')}</p>
          </fieldset>
          <TextField
            label={t('staff.fullName')}
            autoComplete="off"
            error={errors.adminFullName?.message}
            {...register('adminFullName')}
          />
          <TextField
            label={t('staff.email')}
            type="email"
            inputMode="email"
            autoComplete="off"
            error={errors.adminEmail?.message}
            {...register('adminEmail')}
          />
          <TextField
            label={t('staff.phone')}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="01 XX XX XX XX"
            hint={t('staff.contactHint')}
            error={errors.adminPhone?.message}
            {...register('adminPhone')}
          />
          <Button type="submit" size="lg" disabled={create.isPending}>
            {create.isPending ? t('common.saving') : t('platform.createSubmit')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Console de la plateforme : liste des écoles et création. */
export default function PlatformPage() {
  const { t } = useTranslation();
  const schools = usePlatformSchools();
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<CreatedAccount | null>(null);

  const newButton = (
    <Button onClick={() => setOpen(true)}>
      <Plus aria-hidden="true" />
      {t('platform.create')}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t('platform.title')}
        description={t('platform.description')}
        actions={newButton}
      />

      {schools.isPending && <ListSkeleton />}
      {schools.isError && (
        <ListError error={schools.error} onRetry={() => void schools.refetch()} />
      )}
      {schools.data?.length === 0 && (
        <EmptyState
          icon={School}
          title={t('platform.emptyTitle')}
          text={t('platform.emptyText')}
          action={newButton}
        />
      )}
      {schools.data && schools.data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {schools.data.map((s) => (
            <li key={s.id}>
              <Link
                to={`/plateforme/ecoles/${s.id}`}
                className="block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full py-4 transition-colors hover:border-primary">
                  <CardContent className="flex items-start gap-3 px-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <School className="size-5" aria-hidden="true" />
                    </span>
                    <div className="grid min-w-0 flex-1 gap-1">
                      <p className="truncate font-semibold">{s.name}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                        {s.suspendedAt && (
                          <Badge variant="danger">{t('platform.suspendedBadge')}</Badge>
                        )}
                        <Badge variant="secondary" className="font-mono">
                          {s.matriculePrefix}
                        </Badge>
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-4" aria-hidden="true" />
                          {t('platform.members', { count: s.memberCount })}
                        </span>
                      </div>
                      <p className="text-[13px] text-muted-foreground">
                        {t('platform.createdOn', { date: formatDate(new Date(s.createdAt)) })}
                      </p>
                    </div>
                    <ArrowRight
                      className="size-5 shrink-0 self-center text-muted-foreground"
                      aria-hidden="true"
                    />
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateSchoolDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={(account) => {
          setOpen(false);
          setCreated(account);
        }}
      />
      <CreatedAccountDialog account={created} onClose={() => setCreated(null)} />
    </>
  );
}

import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { CloudOff } from 'lucide-react';
import { formatBeninPhone, type SchoolSettings } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@ecole/ui/components/card';
import { TextField } from '@ecole/ui/components/text-field';
import { toast } from '@ecole/ui/components/sonner';
import { InfoDisclosure } from '@/components/info-disclosure';
import { PageHeader } from '@/components/page-header';
import { ListError, ListSkeleton } from '@/components/list-states';
import { useOnline } from '@/hooks/use-online';
import { applyServerErrors } from '@/lib/form-errors';
import { FormulaPreview } from '@/features/school/formula-preview';
import { LogoCard } from '@/features/school/logo-card';
import { MentionsEditor } from '@/features/school/mentions-editor';
import {
  GRADING_FIELDS,
  PROFILE_FIELDS,
  schoolSettingsFormSchema,
  type SchoolSettingsForm,
  type SchoolSettingsValues,
} from '@/features/school/school-settings-form';
import {
  useSchoolSettings,
  useUpdateGrading,
  useUpdateProfile,
} from '@/features/school/use-school-settings';

/** Formules courantes, proposées en un clic (l'école peut écrire la sienne). */
const FORMULA_EXAMPLES = ['(I + 2 * D) / 3', '(I + D1 + D2) / 3', '(I + D + C) / 3', '(I + D) / 2'];

/** Paramétrage › Établissement : identité, logo, formule de la moyenne, mentions. */
export default function SchoolPage() {
  const { t } = useTranslation();
  const settings = useSchoolSettings();

  return (
    <>
      <PageHeader title={t('schoolSettings.title')} description={t('schoolSettings.description')} />
      {settings.isPending ? (
        <ListSkeleton />
      ) : settings.isError ? (
        <ListError error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        // Clé : le formulaire repart des valeurs enregistrées après chaque sauvegarde.
        <SchoolSettingsEditor key={settings.dataUpdatedAt} settings={settings.data} />
      )}
    </>
  );
}

function SchoolSettingsEditor({ settings }: { settings: SchoolSettings }) {
  const { t } = useTranslation();
  const online = useOnline();
  const updateProfile = useUpdateProfile();
  const updateGrading = useUpdateGrading();
  const [formError, setFormError] = useState('');
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = useForm<SchoolSettingsForm, unknown, SchoolSettingsValues>({
    resolver: zodResolver(schoolSettingsFormSchema),
    defaultValues: {
      name: settings.name,
      address: settings.address ?? '',
      phone: settings.phone ? formatBeninPhone(settings.phone) : '',
      email: settings.email ?? '',
      gradeFormula: settings.gradeFormula,
      mentionThresholds: settings.mentionThresholds,
    },
  });
  const formula = useWatch({ control, name: 'gradeFormula' });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    const dirty = (fields: readonly string[]) =>
      fields.some((f) => dirtyFields[f as keyof typeof dirtyFields]);
    try {
      // Seules les parties modifiées sont envoyées (deux entrées distinctes au journal).
      if (dirty(PROFILE_FIELDS)) {
        const { name, address, phone, email } = values;
        await updateProfile.mutateAsync({ name, address, phone, email });
      }
      if (dirty(GRADING_FIELDS)) {
        const { gradeFormula, mentionThresholds } = values;
        await updateGrading.mutateAsync({ gradeFormula, mentionThresholds });
      }
      toast.success(t('schoolSettings.saved'));
    } catch (error) {
      setFormError(
        applyServerErrors(error, setError, [...PROFILE_FIELDS, ...GRADING_FIELDS] as const),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 pb-24 lg:pb-0">
      {!online && (
        <Alert variant="warning">
          <CloudOff aria-hidden="true" />
          <AlertDescription>{t('schoolSettings.offline')}</AlertDescription>
        </Alert>
      )}
      {formError && (
        <Alert variant="danger">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle className="text-[18px] lg:text-[20px]">
              {t('schoolSettings.identity')}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <TextField
              label={t('schoolSettings.name')}
              autoComplete="organization"
              error={errors.name?.message}
              {...register('name')}
            />
            <TextField
              label={t('schoolSettings.address')}
              placeholder={t('schoolSettings.addressPlaceholder')}
              autoComplete="street-address"
              error={errors.address?.message}
              {...register('address')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t('schoolSettings.phone')}
                type="tel"
                inputMode="tel"
                placeholder="01 97 00 00 00"
                error={errors.phone?.message}
                {...register('phone')}
              />
              <TextField
                label={t('schoolSettings.email')}
                type="email"
                inputMode="email"
                autoComplete="email"
                error={errors.email?.message}
                {...register('email')}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-medium">{t('schoolSettings.prefix')}</span>
              <Badge variant="outline" className="font-mono">
                {settings.matriculePrefix}
              </Badge>
            </div>
            <InfoDisclosure summary={t('schoolSettings.identityHelp')}>
              <p>{t('schoolSettings.nameHint')}</p>
              <p>
                {t('schoolSettings.prefixHint', { example: `${settings.matriculePrefix}-000123` })}
              </p>
            </InfoDisclosure>
          </CardContent>
        </Card>

        <LogoCard settings={settings} disabled={!online} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-[18px] lg:text-[20px]">
            {t('schoolSettings.grading')}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="grid gap-3">
            <TextField
              label={t('schoolSettings.formula')}
              className="[&_input]:font-mono"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              error={errors.gradeFormula?.message}
              {...register('gradeFormula')}
            />
            <FormulaPreview formula={formula} />
            <InfoDisclosure summary={t('schoolSettings.formulaHelpTitle')}>
              <p>{t('schoolSettings.formulaHelp')}</p>
              <p>{t('schoolSettings.formulaHelpAdvanced')}</p>
              <p>{t('schoolSettings.exampleDetail')}</p>
              <p>{t('schoolSettings.formulaLevels')}</p>
            </InfoDisclosure>
            <InfoDisclosure summary={t('schoolSettings.formulaExamples')}>
              <div className="flex flex-wrap gap-2">
                {FORMULA_EXAMPLES.map((example) => (
                  <Button
                    key={example}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="font-mono"
                    aria-pressed={formula === example}
                    onClick={() =>
                      setValue('gradeFormula', example, { shouldDirty: true, shouldValidate: true })
                    }
                  >
                    {example}
                  </Button>
                ))}
              </div>
            </InfoDisclosure>
          </div>

          <MentionsEditor control={control} register={register} errors={errors} />
        </CardContent>
      </Card>

      {/* Mobile : bouton principal collé en bas, au-dessus de la barre de navigation. */}
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-10 border-t bg-surface/95 p-3 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <Button
          type="submit"
          className="w-full lg:w-auto"
          disabled={!online || !isDirty || isSubmitting}
        >
          {isSubmitting ? t('common.saving') : t('schoolSettings.save')}
        </Button>
      </div>
    </form>
  );
}

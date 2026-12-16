import {
  Controller,
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { MAX_MENTIONS } from '@ecole/shared';
import { Button } from '@ecole/ui/components/button';
import { TextField } from '@ecole/ui/components/text-field';
import { InfoDisclosure } from '@/components/info-disclosure';
import type { SchoolSettingsForm } from './school-settings-form';
import { ThresholdInput } from './threshold-input';

/** Seuils des mentions : une ligne par mention, de la plus haute à la plus basse. */
export function MentionsEditor({
  control,
  register,
  errors,
}: {
  control: Control<SchoolSettingsForm>;
  register: UseFormRegister<SchoolSettingsForm>;
  errors: FieldErrors<SchoolSettingsForm>;
}) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'mentionThresholds' });

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-[15px] font-semibold">{t('schoolSettings.mentions')}</legend>
      <InfoDisclosure summary={t('schoolSettings.mentionsHelp')}>
        <p>{t('schoolSettings.mentionsHint')}</p>
      </InfoDisclosure>
      <ul className="grid gap-3">
        {fields.map((field, i) => (
          <li key={field.id} className="grid grid-cols-[1fr_7.5rem_auto] items-start gap-2">
            <TextField
              label={t('schoolSettings.mentionLabel')}
              error={errors.mentionThresholds?.[i]?.label?.message}
              {...register(`mentionThresholds.${i}.label`)}
            />
            <Controller
              control={control}
              name={`mentionThresholds.${i}.min`}
              render={({ field: { value, onChange, onBlur, name, ref } }) => (
                <ThresholdInput
                  label={t('schoolSettings.mentionMin')}
                  error={errors.mentionThresholds?.[i]?.min?.message}
                  value={value}
                  onChange={onChange}
                  onBlur={onBlur}
                  name={name}
                  inputRef={ref}
                />
              )}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              // 19,5 px de libellé + 6 px d'espace : aligné sur les champs
              className="mt-[25.5px]"
              disabled={fields.length <= 1}
              aria-label={t('schoolSettings.mentionRemove', { label: field.label })}
              onClick={() => remove(i)}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      {errors.mentionThresholds?.message && (
        <p role="alert" className="text-[13px] font-medium text-destructive">
          {errors.mentionThresholds.message}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        disabled={fields.length >= MAX_MENTIONS}
        onClick={() => append({ label: '', min: Number.NaN })}
      >
        <Plus aria-hidden="true" />
        {t('schoolSettings.mentionAdd')}
      </Button>
    </fieldset>
  );
}

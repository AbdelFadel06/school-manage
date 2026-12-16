import { useId } from 'react';
import {
  Controller,
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { GUARDIAN_RELATIONSHIPS, uuidv7, type StudentFormInput } from '@ecole/shared';
import { Button } from '@ecole/ui/components/button';
import { Label } from '@ecole/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecole/ui/components/select';
import { TextField } from '@ecole/ui/components/text-field';

/** Parents et tuteurs (1 à 3) ; le premier reçoit les SMS. */
export function GuardianFields({
  control,
  register,
  errors,
}: {
  control: Control<StudentFormInput>;
  register: UseFormRegister<StudentFormInput>;
  errors: FieldErrors<StudentFormInput>;
}) {
  const { t } = useTranslation();
  const baseId = useId();
  const { fields, append, remove } = useFieldArray({ control, name: 'guardians' });

  return (
    <div className="grid gap-4">
      {fields.map((f, i) => (
        <fieldset key={f.id} className="grid gap-3 rounded-lg border p-3">
          <legend className="px-1 text-[13px] font-medium text-muted-foreground">
            {i === 0 ? t('student.primaryContact') : t('student.otherContact', { n: i + 1 })}
          </legend>
          <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
            <Controller
              control={control}
              name={`guardians.${i}.relationship`}
              render={({ field }) => (
                <div className="grid content-start gap-1.5">
                  <Label htmlFor={`${baseId}-${i}`} className="text-[13px]">
                    {t('student.relationship')}
                  </Label>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={`${baseId}-${i}`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GUARDIAN_RELATIONSHIPS.map((r) => (
                        <SelectItem key={r} value={r} className="min-h-11 text-[15px]">
                          {t(`student.relationships.${r}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
            <TextField
              label={t('student.guardianName')}
              autoComplete="off"
              error={errors.guardians?.[i]?.fullName?.message}
              {...register(`guardians.${i}.fullName`)}
            />
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <TextField
              label={t('student.phone')}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="01 97 00 00 00"
              error={errors.guardians?.[i]?.phone?.message}
              {...register(`guardians.${i}.phone`)}
            />
            {/* Aligné sur le champ (sous le libellé), même avec une erreur. */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="mt-[25.5px] size-11 text-muted-foreground"
              disabled={fields.length === 1}
              aria-label={t('student.removeContact', { n: i + 1 })}
              onClick={() => remove(i)}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        </fieldset>
      ))}
      {errors.guardians?.root?.message && (
        <p role="alert" className="text-[13px] font-medium text-destructive">
          {errors.guardians.root.message}
        </p>
      )}
      {fields.length < 3 && (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => append({ id: uuidv7(), relationship: 'MOTHER', fullName: '', phone: '' })}
        >
          <Plus aria-hidden="true" />
          {t('student.addContact')}
        </Button>
      )}
    </div>
  );
}

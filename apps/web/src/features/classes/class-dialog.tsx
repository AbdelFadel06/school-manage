import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import {
  BENIN_SERIES,
  classroomCreateSchema,
  suggestClassName,
  type ClassroomCreate,
  type Level,
} from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';
import { Label } from '@ecole/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecole/ui/components/select';
import { toast } from '@ecole/ui/components/sonner';
import { TextField } from '@ecole/ui/components/text-field';
import { applyServerErrors } from '@/lib/form-errors';
import { optionalNumber } from './numbers';
import { useCreateClassroom } from './use-curriculum';

/** Ajouter une classe à un niveau. Au 2nd cycle, la série vient d'abord. */
export function ClassDialog({
  level,
  takenNames,
  onClose,
}: {
  level: Level;
  takenNames: string[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const create = useCreateClassroom();
  const [formError, setFormError] = useState('');
  const withSeries = level.cycle === 'SECONDAIRE_2';
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, dirtyFields },
  } = useForm<ClassroomCreate>({
    resolver: zodResolver(classroomCreateSchema),
    defaultValues: {
      levelId: level.id,
      seriesCode: null,
      name: withSeries ? '' : suggestClassName(level.name, null, takenNames),
      capacity: null,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    if (withSeries && !values.seriesCode) {
      setError('seriesCode', { message: t('classes.seriesRequired') });
      return;
    }
    try {
      await create.mutateAsync(values);
      toast.success(t('classes.created', { name: values.name }));
      onClose();
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['name', 'seriesCode', 'capacity'] as const));
    }
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('classes.addTitle', { level: level.name })}</DialogTitle>
          <DialogDescription className="sr-only">{t('classes.addText')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && (
            <Alert variant="danger">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          {withSeries && (
            <Controller
              control={control}
              name="seriesCode"
              render={({ field, fieldState }) => (
                <div className="grid content-start gap-1.5">
                  <Label htmlFor={id} className="text-[13px]">
                    {t('classes.series')}
                  </Label>
                  <Select
                    value={field.value ?? ''}
                    onValueChange={(code) => {
                      field.onChange(code);
                      // Nom proposé, tant que l'école n'a pas tapé le sien.
                      if (!dirtyFields.name)
                        setValue('name', suggestClassName(level.name, code, takenNames));
                    }}
                  >
                    <SelectTrigger
                      id={id}
                      ref={field.ref}
                      className="w-full"
                      aria-invalid={fieldState.error ? true : undefined}
                    >
                      <SelectValue placeholder={t('classes.seriesPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {BENIN_SERIES.map((s) => (
                        <SelectItem key={s.code} value={s.code} className="min-h-11 text-[15px]">
                          {s.code} · {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldState.error && (
                    <p role="alert" className="text-[13px] font-medium text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </div>
              )}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={t('classes.name')}
              error={errors.name?.message}
              {...register('name')}
            />
            <TextField
              label={t('classes.capacity')}
              inputMode="numeric"
              placeholder={t('classes.optional')}
              error={errors.capacity?.message}
              {...register('capacity', { setValueAs: optionalNumber })}
            />
          </div>
          <Button type="submit" size="lg" disabled={create.isPending}>
            {create.isPending ? t('common.saving') : t('classes.add')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import * as React from 'react';
import { cn } from '@ecole/ui/lib/utils';
import { Input } from '@ecole/ui/components/input';
import { Label } from '@ecole/ui/components/label';

export interface TextFieldProps extends React.ComponentProps<'input'> {
  label: string;
  hint?: string;
  error?: string;
  /** Élément au bout du champ, à l'intérieur (44 px : bouton calendrier…). */
  trailing?: React.ReactNode;
}

/**
 * Champ complet : libellé, aide, et message d'erreur en clair sous le champ.
 * `content-start` : côte à côte, les champs restent alignés même si un seul a une erreur.
 */
function TextField({ label, hint, error, trailing, className, id, ...props }: TextFieldProps) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const describedBy = [hint && !error && `${inputId}-hint`, error && `${inputId}-error`]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <Label htmlFor={inputId} className="text-[13px]">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={trailing ? 'pr-11' : undefined}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-0">{trailing}</div>}
      </div>
      {hint && !error && (
        <p id={`${inputId}-hint`} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="text-[13px] font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export { TextField };

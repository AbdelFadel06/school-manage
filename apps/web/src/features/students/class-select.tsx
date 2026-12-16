import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@ecole/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecole/ui/components/select';

interface ClassOption {
  id: string;
  name: string;
  capacity: number | null;
  count?: number;
}

/** Choix d'une classe de l'année ; l'effectif s'affiche quand il est connu (« 32 / 60 »). */
export function ClassSelect({
  label,
  classrooms,
  value,
  onChange,
  error,
  allLabel,
  triggerRef,
}: {
  label: string;
  classrooms: ClassOption[];
  value: string;
  onChange: (id: string) => void;
  error?: string;
  /** Option « toutes les classes » (filtre) : valeur ''. */
  allLabel?: string;
  triggerRef?: React.Ref<HTMLButtonElement>;
}) {
  const { t } = useTranslation();
  const id = useId();
  const ALL = 'all';
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id} className="text-[13px]">
        {label}
      </Label>
      <Select
        value={value || (allLabel ? ALL : '')}
        onValueChange={(v) => onChange(v === ALL ? '' : v)}
      >
        <SelectTrigger
          id={id}
          ref={triggerRef}
          className="w-full"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={t('student.classPlaceholder')} />
        </SelectTrigger>
        <SelectContent>
          {allLabel && (
            <SelectItem value={ALL} className="min-h-11 text-[15px]">
              {allLabel}
            </SelectItem>
          )}
          {classrooms.map((c) => (
            <SelectItem key={c.id} value={c.id} className="min-h-11 text-[15px]">
              {c.name}
              {c.count !== undefined && (
                <span className="text-muted-foreground tabular-nums">
                  {c.capacity ? ` · ${c.count} / ${c.capacity}` : ` · ${c.count}`}
                </span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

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

const NONE = 'none';

/** Choix d'un enseignant (ou aucun). Seuls les comptes dont le rôle saisit des notes sont proposés. */
export function TeacherSelect({
  label,
  hideLabel = false,
  teachers,
  value,
  disabled,
  onChange,
}: {
  label: string;
  /** Libellé lu par les lecteurs d'écran seulement (tableau). */
  hideLabel?: boolean;
  teachers: Array<{ id: string; name: string }>;
  value: string | null;
  disabled?: boolean;
  onChange: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const gone = value !== null && !teachers.some((x) => x.id === value);
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <Label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-[13px]'}>
        {label}
      </Label>
      <Select
        value={value ?? NONE}
        disabled={disabled}
        onValueChange={(v) => onChange(v === NONE ? null : v)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE} className="min-h-11 text-[15px]">
            {t('classes.noTeacher')}
          </SelectItem>
          {gone && (
            <SelectItem value={value} className="min-h-11 text-[15px]">
              {t('classes.teacherGone')}
            </SelectItem>
          )}
          {teachers.map((x) => (
            <SelectItem key={x.id} value={x.id} className="min-h-11 text-[15px]">
              {x.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

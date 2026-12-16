import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { SchoolRole } from '@ecole/shared';
import { Label } from '@ecole/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecole/ui/components/select';

interface RoleSelectProps {
  roles: SchoolRole[];
  value: string | undefined;
  onChange: (roleId: string) => void;
  error?: string;
}

/** Choix du rôle : seuls les rôles que la personne connectée peut attribuer sont proposés. */
export function RoleSelect({ roles, value, onChange, error }: RoleSelectProps) {
  const { t } = useTranslation();
  const id = useId();
  const options = roles.filter((r) => r.assignable || r.id === value);
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id} className="text-[13px]">
        {t('staff.role')}
      </Label>
      <Select value={value ?? ''} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={t('staff.rolePlaceholder')} />
        </SelectTrigger>
        <SelectContent>
          {options.map((r) => (
            <SelectItem
              key={r.id}
              value={r.id}
              disabled={!r.assignable}
              className="min-h-11 text-[15px]"
            >
              {r.name}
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

import { useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays } from 'lucide-react';
import { isIsoDate, maskFrenchDate, parseFrenchDate } from '@ecole/shared';
import { TextField } from '@ecole/ui/components/text-field';

const toFrench = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Date toujours au format JJ/MM/AAAA. (Un simple <input type="date"> suit la langue
 * du téléphone et afficherait MM/JJ/AAAA sur un appareil en anglais.)
 * Saisie au clavier, ou choix dans le calendrier du téléphone.
 *
 * `value` et `onChange` : AAAA-MM-JJ ; une saisie incomplète est transmise telle quelle,
 * la validation du formulaire la refuse.
 */
export function DateField({
  label,
  value,
  onChange,
  onBlur,
  name,
  error,
  readOnly = false,
  min,
  max,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  error?: string;
  readOnly?: boolean;
  /** Dates hors de [min, max] grisées dans le calendrier (AAAA-MM-JJ). */
  min?: string;
  max?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const { t } = useTranslation();
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(value);
  // Date changée ailleurs (calendrier, calcul automatique) : elle prime sur le texte tapé.
  const shown = isIsoDate(value) && parseFrenchDate(text) !== value ? toFrench(value) : text;

  return (
    <TextField
      label={label}
      name={name}
      ref={inputRef}
      inputMode="numeric"
      autoComplete="off"
      placeholder={t('common.datePlaceholder')}
      readOnly={readOnly}
      error={error}
      value={shown}
      onBlur={onBlur}
      onChange={(e) => {
        const next = maskFrenchDate(e.target.value);
        setText(next);
        onChange(parseFrenchDate(next) ?? next);
      }}
      trailing={
        !readOnly && (
          <>
            <input
              ref={picker}
              type="date"
              min={min && isIsoDate(min) ? min : undefined}
              max={max && isIsoDate(max) ? max : undefined}
              tabIndex={-1}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-full opacity-0"
              value={isIsoDate(value) ? value : ''}
              onChange={(e) => e.target.value && onChange(e.target.value)}
            />
            <button
              type="button"
              aria-label={t('common.openCalendar', { label })}
              className="relative flex size-11 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => picker.current?.showPicker?.()}
            >
              <CalendarDays className="size-5" aria-hidden="true" />
            </button>
          </>
        )
      }
    />
  );
}

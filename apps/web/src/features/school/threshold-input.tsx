import { useState, type Ref } from 'react';
import { TextField } from '@ecole/ui/components/text-field';

/** Affichage à la française : 18.5 → « 18,5 ». */
const display = (v: number) => (Number.isFinite(v) ? String(v).replace('.', ',') : '');
/** « 12,5 » et « 12.5 » acceptés ; case vide → NaN (refusé par la validation). */
const parse = (text: string) => Number(text.replace(',', '.').trim() || Number.NaN);

/** Seuil d'une mention (note sur 20) : garde le texte saisi, transmet le nombre. */
export function ThresholdInput({
  label,
  error,
  value,
  onChange,
  onBlur,
  name,
  inputRef,
}: {
  label: string;
  error?: string;
  value: number;
  onChange: (value: number) => void;
  onBlur: () => void;
  name: string;
  inputRef: Ref<HTMLInputElement>;
}) {
  const [text, setText] = useState(() => display(value));
  return (
    <TextField
      label={label}
      inputMode="decimal"
      className="[&_input]:tabular-nums"
      error={error}
      name={name}
      ref={inputRef}
      value={text}
      onBlur={onBlur}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parse(e.target.value));
      }}
    />
  );
}

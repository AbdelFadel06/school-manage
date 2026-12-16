import { useTranslation } from 'react-i18next';
import { CheckCircle2 } from 'lucide-react';
import { computeSubjectAverage, parseFormula, validateFormula } from '@ecole/shared';

/** Notes d'exemple (détaillées dans l'aide dépliable) : 2 interrogations, 2 devoirs, 1 composition. */
const EXAMPLE = { interrogations: [11, 13], devoirs: [13, 15], compositions: [10] };

const fr = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Retour court sous le champ : formule valide + résultat sur les notes d'exemple. */
export function FormulaPreview({ formula }: { formula: string }) {
  const { t } = useTranslation();
  if (!formula.trim() || !validateFormula(formula).ok) return null;
  const result = computeSubjectAverage(parseFormula(formula), EXAMPLE);
  return (
    <p className="flex items-center gap-2 text-[13px] text-success" aria-live="polite">
      <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
      <span>
        {t('schoolSettings.valid')}{' '}
        <span className="tabular font-medium">
          {result.ok
            ? t('schoolSettings.exampleResult', { value: fr(result.value) })
            : t('schoolSettings.exampleMissing', {
                list: result.reason === 'missing' ? result.missing.join(', ') : '',
              })}
        </span>
      </span>
    </p>
  );
}

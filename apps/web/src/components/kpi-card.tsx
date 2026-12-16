import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@ecole/ui/components/card';
import { Skeleton } from '@ecole/ui/components/skeleton';
import { cn } from '@ecole/ui/lib/utils';

type Tone = 'primary' | 'success' | 'warning' | 'danger';
const TONES: Record<Tone, string> = {
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

/** Chiffre clé du tableau de bord (28 px mobile / 32 px desktop, chiffres tabulaires). */
export function KpiCard({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  tone = 'primary',
  loading = false,
}: {
  label: string;
  value: string;
  /** Unité affichée en plus petit après la valeur (ex. « FCFA »). */
  unit?: string;
  hint?: string;
  icon: LucideIcon;
  tone?: Tone;
  loading?: boolean;
}) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex flex-col gap-2 p-3 sm:gap-3 sm:p-4 lg:p-5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[13px] leading-tight font-medium text-muted-foreground">{label}</p>
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg sm:size-9',
              TONES[tone],
            )}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
        </div>
        {loading ? (
          <Skeleton className="h-8 w-2/3" />
        ) : (
          <p className="tabular flex min-w-0 items-baseline gap-1 leading-tight font-semibold">
            <span className="truncate text-[24px] min-[400px]:text-[28px] lg:text-[32px]">
              {value}
            </span>
            {unit && (
              <span className="shrink-0 text-[13px] font-medium text-muted-foreground">{unit}</span>
            )}
          </p>
        )}
        {hint && (
          <p className="text-[12px] leading-snug text-muted-foreground sm:text-[13px]">{hint}</p>
        )}
      </CardContent>
    </Card>
  );
}

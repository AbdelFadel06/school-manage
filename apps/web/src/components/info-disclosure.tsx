import type { ReactNode } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import { cn } from '@ecole/ui/lib/utils';

/**
 * Aide dépliable (fermée par défaut) : explications et exemples sans surcharger l'écran.
 * Élément natif <details> : accessible au clavier et aux lecteurs d'écran, sans JavaScript.
 */
export function InfoDisclosure({
  summary,
  children,
  className,
}: {
  summary: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={cn('group rounded-lg border bg-muted/30', className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-muted-foreground select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <Info className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">{summary}</span>
        <ChevronDown
          className="size-4 shrink-0 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="grid gap-2 border-t px-3 py-3 text-[13px] leading-relaxed text-muted-foreground">
        {children}
      </div>
    </details>
  );
}

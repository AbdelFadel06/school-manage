import type { ReactNode } from 'react';
import { InfoDisclosure } from './info-disclosure';

/** En-tête de page : titre (22 px mobile / 28 px desktop), description, actions à droite. */
export function PageHeader({
  title,
  description,
  actions,
  help,
}: {
  title: string;
  /** Une phrase courte. Le reste va dans `help`. */
  description?: string;
  actions?: ReactNode;
  /** Explications détaillées, dépliables : { summary, content }. */
  help?: { summary: string; content: ReactNode };
}) {
  return (
    <div className="mb-6 grid gap-3">
      {/* Titre et actions sur la même ligne, centrés l'un sur l'autre. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-[22px] leading-tight font-semibold lg:text-[28px]">{title}</h1>
          {description && <p className="text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex gap-2">{actions}</div>}
      </div>
      {help && <InfoDisclosure summary={help.summary}>{help.content}</InfoDisclosure>}
    </div>
  );
}

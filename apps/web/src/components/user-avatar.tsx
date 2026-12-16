import { Avatar, AvatarFallback } from '@ecole/ui/components/avatar';
import { cn } from '@ecole/ui/lib/utils';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')
  ).toUpperCase();
}

/** Avatar à initiales (pas de photo à télécharger : économise les données mobiles). */
export function UserAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <Avatar className={cn('size-9', className)} aria-hidden="true">
      <AvatarFallback className="bg-primary-soft text-[13px] font-semibold text-primary">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

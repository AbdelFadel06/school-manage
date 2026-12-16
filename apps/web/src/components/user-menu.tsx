import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, ChevronsUpDown, KeyRound, LogOut } from 'lucide-react';
import type { AuthUser } from '@ecole/shared';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@ecole/ui/components/dropdown-menu';
import { cn } from '@ecole/ui/lib/utils';
import { useLogout } from '@/auth/use-auth';
import { UserAvatar } from './user-avatar';

/** Menu de l'utilisateur. `compact` : avatar seul (en-tête mobile). */
export function UserMenu({ user, compact = false }: { user: AuthUser; compact?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const logout = useLogout();

  const onLogout = () =>
    logout.mutate(undefined, { onSettled: () => void navigate('/connexion', { replace: true }) });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('userMenu.open')}
        className={cn(
          'flex min-h-11 items-center gap-3 rounded-lg text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
          compact ? 'size-11 justify-center' : 'w-full px-2 py-1.5',
        )}
      >
        <UserAvatar name={user.fullName} />
        {!compact && (
          <>
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="truncate text-[14px] font-medium">{user.fullName}</span>
              <span className="truncate text-[13px] text-muted-foreground">
                {user.role?.name ?? (user.isPlatformAdmin ? t('userMenu.platformAdmin') : '')}
              </span>
            </span>
            <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden="true" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={compact ? 'end' : 'start'}
        side={compact ? 'bottom' : 'top'}
        className="w-60"
      >
        <DropdownMenuLabel className="grid gap-0.5">
          <span className="truncate">{user.fullName}</span>
          <span className="truncate text-[13px] font-normal text-muted-foreground">
            {user.email ?? user.phone}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user.memberships.length > 1 && (
          <DropdownMenuItem
            onSelect={() => void navigate('/choisir-ecole')}
            className="min-h-11 text-[15px]"
          >
            <ArrowLeftRight aria-hidden="true" />
            {t('userMenu.switchSchool')}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => void navigate('/mot-de-passe')}
          className="min-h-11 text-[15px]"
        >
          <KeyRound aria-hidden="true" />
          {t('userMenu.changePassword')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onLogout} className="min-h-11 text-[15px]">
          <LogOut aria-hidden="true" />
          {t('auth.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

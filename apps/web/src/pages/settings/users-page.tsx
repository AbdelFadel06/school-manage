import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Search, Users } from 'lucide-react';
import type { CreatedAccount, StaffMember } from '@ecole/shared';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card } from '@ecole/ui/components/card';
import { Input } from '@ecole/ui/components/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@ecole/ui/components/table';
import { formatBeninPhone, formatDate } from '@ecole/shared';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { UserAvatar } from '@/components/user-avatar';
import { CreatedAccountDialog } from '@/features/access/created-account-dialog';
import { CreateStaffDialog, EditStaffDialog } from '@/features/access/staff-dialogs';
import { useRoles, useStaff } from '@/features/access/use-access';
import { useCurrentUser } from '@/auth/use-auth';

function StatusBadges({ member }: { member: StaffMember }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      {member.isActive ? (
        <Badge variant="success">{t('staff.active')}</Badge>
      ) : (
        <Badge variant="danger">{t('staff.inactive')}</Badge>
      )}
      {member.isActive && member.mustChangePassword && (
        <Badge variant="warning">{t('staff.pendingPassword')}</Badge>
      )}
    </div>
  );
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Comptes du personnel de l'école : création, rôle, désactivation, mot de passe provisoire. */
export default function UsersPage() {
  const { t } = useTranslation();
  const staff = useStaff();
  const { data: me } = useCurrentUser();
  const roles = useRoles();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [account, setAccount] = useState<CreatedAccount | null>(null);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!staff.data || !q) return staff.data ?? [];
    return staff.data.filter((m) =>
      [m.fullName, m.email ?? '', m.phone ?? '', m.role.name].some((v) => normalize(v).includes(q)),
    );
  }, [staff.data, query]);

  const roleList = roles.data ?? [];
  const newButton = (
    <Button onClick={() => setCreating(true)} disabled={!roles.data}>
      <Plus aria-hidden="true" />
      {t('staff.create')}
    </Button>
  );
  const open = (m: StaffMember) => m.manageable && setEditing(m);

  return (
    <>
      <PageHeader
        title={t('staff.title')}
        description={t('staff.description')}
        actions={newButton}
      />

      {staff.isPending && <ListSkeleton />}
      {staff.isError && <ListError error={staff.error} onRetry={() => void staff.refetch()} />}
      {staff.data?.length === 0 && (
        <EmptyState
          icon={Users}
          title={t('staff.emptyTitle')}
          text={t('staff.emptyText')}
          action={newButton}
        />
      )}

      {staff.data && staff.data.length > 0 && (
        <div className="grid gap-4">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('staff.search')}
              aria-label={t('staff.search')}
              className="pl-10"
            />
          </div>

          {filtered.length === 0 && <p className="text-muted-foreground">{t('staff.noMatch')}</p>}

          {/* Mobile : cartes */}
          <ul className="grid gap-2 md:hidden">
            {filtered.map((m) => (
              <li key={m.id}>
                <Card className="py-0">
                  <button
                    type="button"
                    onClick={() => open(m)}
                    disabled={!m.manageable}
                    className="flex w-full items-center gap-3 p-3 text-left disabled:cursor-default"
                  >
                    <UserAvatar name={m.fullName} className="size-10" />
                    <span className="grid min-w-0 flex-1 gap-1">
                      <span className="truncate font-medium">{m.fullName}</span>
                      <span className="truncate text-[13px] text-muted-foreground">
                        {m.role.name}
                      </span>
                      <StatusBadges member={m} />
                    </span>
                    {m.manageable && (
                      <Pencil className="size-5 text-muted-foreground" aria-hidden="true" />
                    )}
                  </button>
                </Card>
              </li>
            ))}
          </ul>

          {/* Desktop : tableau */}
          {filtered.length > 0 && (
            <Card className="hidden overflow-hidden py-0 md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{t('staff.person')}</TableHead>
                    <TableHead>{t('staff.role')}</TableHead>
                    <TableHead>{t('staff.status')}</TableHead>
                    <TableHead>{t('staff.lastLoginColumn')}</TableHead>
                    <TableHead className="pr-4 text-right">
                      <span className="sr-only">{t('common.actions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar name={m.fullName} />
                          <div className="grid min-w-0">
                            <span className="truncate font-medium">{m.fullName}</span>
                            <span className="truncate text-[13px] text-muted-foreground">
                              {m.email ?? (m.phone && formatBeninPhone(m.phone))}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{m.role.name}</TableCell>
                      <TableCell>
                        <StatusBadges member={m} />
                      </TableCell>
                      <TableCell className="tabular text-muted-foreground">
                        {m.lastLoginAt ? formatDate(m.lastLoginAt) : t('staff.never')}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        {m.manageable ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => open(m)}
                            aria-label={t('staff.manageLabel', { name: m.fullName })}
                          >
                            {t('common.edit')}
                          </Button>
                        ) : (
                          <span className="text-[13px] text-muted-foreground">
                            {m.userId === me?.id ? t('staff.you') : t('staff.notManageable')}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      )}

      {/* Montés à l'ouverture : chaque formulaire repart de zéro. */}
      {creating && (
        <CreateStaffDialog
          roles={roleList}
          open={creating}
          onOpenChange={setCreating}
          onCreated={(a) => {
            setCreating(false);
            setAccount(a);
          }}
        />
      )}
      {editing && (
        <EditStaffDialog
          key={editing.id}
          member={editing}
          roles={roleList}
          onClose={() => setEditing(null)}
          onPasswordReset={setAccount}
        />
      )}
      <CreatedAccountDialog account={account} onClose={() => setAccount(null)} />
    </>
  );
}

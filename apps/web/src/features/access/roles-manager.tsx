import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, KeyRound, Lock, Pencil, Plus, Trash2, Users } from 'lucide-react';
import type { SchoolRole } from '@ecole/shared';
import { Badge } from '@ecole/ui/components/badge';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent } from '@ecole/ui/components/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';
import { toast } from '@ecole/ui/components/sonner';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ListError, ListSkeleton } from '@/components/list-states';
import { RoleDialog } from '@/features/access/role-dialog';
import { useDeleteRole, useRoles } from '@/features/access/use-access';
import { ApiError } from '@/lib/api-client';

interface RolesManagerProps {
  title: string;
  description: string;
  /** Point d'API des rôles (école active par défaut). */
  base?: string;
  /** Aide de la plateforme : toutes les permissions peuvent être données. */
  grantAll?: boolean;
}

/** Liste et gestion des rôles d'une école : utilisée par l'école et par la plateforme. */
export function RolesManager({ title, description, base, grantAll = false }: RolesManagerProps) {
  const { t } = useTranslation();
  const roles = useRoles(base);
  const remove = useDeleteRole(base);
  const [editing, setEditing] = useState<SchoolRole | null>(null);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<SchoolRole | null>(null);

  const openRole = (role: SchoolRole | null) => {
    setEditing(role);
    setOpen(true);
  };

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(t('roles.deleted'));
        setDeleting(null);
      },
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : t('common.loadError')),
    });
  };

  const newButton = (
    <Button onClick={() => openRole(null)}>
      <Plus aria-hidden="true" />
      {t('roles.create')}
    </Button>
  );

  return (
    <>
      <PageHeader title={title} description={description} actions={newButton} />

      {roles.isPending && <ListSkeleton />}
      {roles.isError && <ListError error={roles.error} onRetry={() => void roles.refetch()} />}
      {roles.data?.length === 0 && (
        <EmptyState
          icon={KeyRound}
          title={t('roles.emptyTitle')}
          text={t('roles.emptyText')}
          action={newButton}
        />
      )}
      {roles.data && roles.data.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {roles.data.map((role) => (
            <li key={role.id}>
              <Card className="h-full gap-3 py-4">
                <CardContent className="grid gap-3 px-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="grid min-w-0 gap-1">
                      <h2 className="truncate text-[16px] font-semibold">{role.name}</h2>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={role.key ? 'secondary' : 'info'}>
                          {role.key ? t('roles.default') : t('roles.custom')}
                        </Badge>
                        {role.locked && (
                          <Badge variant="outline">
                            <Lock aria-hidden="true" />
                            {t('roles.locked')}
                          </Badge>
                        )}
                        <Badge variant="outline">
                          {t('roles.permissionCount', { count: role.permissions.length })}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  {role.description && (
                    <p className="text-[14px] text-muted-foreground">{role.description}</p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <span className="inline-flex items-center gap-1.5 text-[14px] text-muted-foreground">
                      <Users className="size-4" aria-hidden="true" />
                      {t('roles.members', { count: role.memberCount })}
                    </span>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openRole(role)}>
                        {role.editable ? <Pencil aria-hidden="true" /> : <Eye aria-hidden="true" />}
                        {role.editable ? t('common.edit') : t('common.view')}
                      </Button>
                      {role.editable && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="text-danger hover:text-danger"
                          aria-label={t('roles.deleteLabel', { name: role.name })}
                          onClick={() => setDeleting(role)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <RoleDialog
        role={editing}
        open={open}
        onOpenChange={setOpen}
        base={base}
        grantAll={grantAll}
      />

      <Dialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('roles.deleteTitle', { name: deleting?.name ?? '' })}</DialogTitle>
            <DialogDescription>
              {deleting && deleting.memberCount > 0
                ? t('roles.deleteBlocked', { count: deleting.memberCount })
                : t('roles.deleteText')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending || (deleting?.memberCount ?? 0) > 0}
              onClick={confirmDelete}
            >
              {t('roles.deleteConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

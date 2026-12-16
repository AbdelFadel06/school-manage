import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, MessageCircle, TriangleAlert } from 'lucide-react';
import { formatBeninPhone, type CreatedAccount } from '@ecole/shared';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { Button } from '@ecole/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ecole/ui/components/dialog';

/**
 * Identifiants d'un compte créé ou réinitialisé. Le mot de passe provisoire n'est affiché
 * qu'une fois : on propose de le copier ou de l'envoyer par WhatsApp.
 */
export function CreatedAccountDialog({
  account,
  onClose,
}: {
  account: CreatedAccount | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  if (!account) return null;

  const message = account.temporaryPassword
    ? t('createdAccount.shareText', {
        name: account.fullName,
        login: formatBeninPhone(account.login),
        password: account.temporaryPassword,
        url: window.location.origin,
      })
    : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('createdAccount.title', { name: account.fullName })}</DialogTitle>
          <DialogDescription>
            {account.temporaryPassword ? t('createdAccount.intro') : t('createdAccount.existing')}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid gap-3 rounded-lg border bg-background p-4">
          <div className="grid gap-0.5">
            <dt className="text-[13px] font-medium text-muted-foreground">
              {t('createdAccount.login')}
            </dt>
            <dd className="font-medium break-all">{formatBeninPhone(account.login)}</dd>
          </div>
          {account.temporaryPassword && (
            <div className="grid gap-0.5">
              <dt className="text-[13px] font-medium text-muted-foreground">
                {t('createdAccount.password')}
              </dt>
              <dd
                className="font-mono text-[20px] font-semibold tracking-wider"
                data-testid="temporary-password"
              >
                {account.temporaryPassword}
              </dd>
            </div>
          )}
        </dl>

        {account.temporaryPassword && (
          <Alert variant="warning">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>{t('createdAccount.once')}</AlertDescription>
          </Alert>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          {account.temporaryPassword && (
            <>
              <Button variant="outline" onClick={() => void copy()}>
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copied ? t('createdAccount.copied') : t('createdAccount.copy')}
              </Button>
              <Button variant="outline" asChild>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle aria-hidden="true" />
                  {t('createdAccount.whatsapp')}
                </a>
              </Button>
            </>
          )}
          <Button onClick={onClose}>{t('createdAccount.done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

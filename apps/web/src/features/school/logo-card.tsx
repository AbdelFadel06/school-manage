import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageUp, School, Trash2 } from 'lucide-react';
import type { SchoolSettings } from '@ecole/shared';
import { Button } from '@ecole/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@ecole/ui/components/card';
import { toast } from '@ecole/ui/components/sonner';
import { InfoDisclosure } from '@/components/info-disclosure';
import { ApiError } from '@/lib/api-client';
import { resizeLogo } from './resize-logo';
import { useRemoveLogo, useUploadLogo } from './use-school-settings';

/** Logo : réduit dans le navigateur puis envoyé tout de suite (pas besoin du bouton Enregistrer). */
export function LogoCard({ settings, disabled }: { settings: SchoolSettings; disabled: boolean }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadLogo();
  const remove = useRemoveLogo();
  const busy = upload.isPending || remove.isPending;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await resizeLogo(file);
      await upload.mutateAsync({ dataUrl });
      toast.success(t('schoolSettings.logoSaved'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('schoolSettings.logoInvalid'));
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-[18px] lg:text-[20px]">{t('schoolSettings.logo')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-4">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white">
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={t('schoolSettings.logoAlt', { name: settings.name })}
              className="size-full object-contain"
            />
          ) : (
            <School className="size-10 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              disabled={disabled || busy}
              onClick={() => input.current?.click()}
            >
              <ImageUp aria-hidden="true" />
              {upload.isPending
                ? t('common.saving')
                : settings.logoUrl
                  ? t('schoolSettings.logoReplace')
                  : t('schoolSettings.logoChoose')}
            </Button>
            {settings.logoUrl && (
              <Button
                type="button"
                variant="ghost"
                disabled={disabled || busy}
                onClick={() =>
                  remove.mutate(undefined, {
                    onSuccess: () => toast.success(t('schoolSettings.logoRemoved')),
                  })
                }
              >
                <Trash2 aria-hidden="true" />
                {t('schoolSettings.logoRemove')}
              </Button>
            )}
          </div>
        </div>
        <InfoDisclosure summary={t('schoolSettings.logoHelp')} className="w-full">
          <p>{t('schoolSettings.logoHint')}</p>
        </InfoDisclosure>
      </CardContent>
    </Card>
  );
}

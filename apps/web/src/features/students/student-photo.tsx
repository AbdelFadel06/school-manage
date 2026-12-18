import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Trash2 } from 'lucide-react';
import { Button } from '@ecole/ui/components/button';
import { toast } from '@ecole/ui/components/sonner';
import { cn } from '@ecole/ui/lib/utils';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { savePhotoLocally } from './outbox';
import { resizePhoto } from './resize-photo';
import { usePendingPhoto } from './use-students';

const initials = (lastName: string, firstNames: string) =>
  `${lastName.trim()[0] ?? ''}${firstNames.trim()[0] ?? ''}`.toUpperCase();

/** Photo d'identité ou initiales ; hors ligne, une photo jamais chargée laisse les initiales. */
export function StudentAvatar({
  src,
  lastName,
  firstNames,
  className,
}: {
  src: string | null;
  lastName: string;
  firstNames: string;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = src && failed !== src;
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden rounded-xl border bg-primary-soft font-semibold text-primary',
        className,
      )}
    >
      {show ? (
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          onError={() => setFailed(src)}
          loading="lazy"
        />
      ) : (
        <span aria-hidden="true">{initials(lastName, firstNames)}</span>
      )}
    </span>
  );
}

/** Photo de la fiche : prise avec l'appareil ou choisie, réduite puis envoyée (même hors ligne). */
export function StudentPhoto({
  studentId,
  photoUrl,
  lastName,
  firstNames,
  canEdit,
}: {
  studentId: string;
  photoUrl: string | null;
  lastName: string;
  firstNames: string;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const pending = usePendingPhoto(studentId);
  const [confirm, setConfirm] = useState(false);
  const src = pending === undefined ? photoUrl : pending;

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      await savePhotoLocally(studentId, await resizePhoto(file));
      toast.success(navigator.onLine ? t('photo.saved') : t('photo.savedOffline'));
    } catch {
      toast.error(t('photo.unreadable'));
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className="flex items-center gap-4">
      <StudentAvatar
        src={src}
        lastName={lastName}
        firstNames={firstNames}
        className="size-24 text-[28px]"
      />
      {canEdit && (
        <div className="grid gap-2">
          <Button variant="outline" onClick={() => input.current?.click()}>
            <Camera aria-hidden="true" />
            {src ? t('photo.change') : t('photo.add')}
          </Button>
          {src && (
            <Button variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
              <Trash2 aria-hidden="true" />
              {t('photo.remove')}
            </Button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label={src ? t('photo.change') : t('photo.add')}
            tabIndex={-1}
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={t('photo.removeTitle')}
        description={t('photo.removeText', { name: `${lastName} ${firstNames}` })}
        confirmLabel={t('photo.remove')}
        destructive
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void savePhotoLocally(studentId, null);
        }}
      />
    </div>
  );
}

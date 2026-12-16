import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Envoie la file des modifications : au démarrage, au retour du réseau, puis chaque minute. */
export function useSyncRunner(enabled: boolean): void {
  const { t } = useTranslation();
  useEffect(() => {
    if (!enabled) return;
    // Chargés après le premier affichage (Dexie, schémas) : bundle initial léger.
    const run = () =>
      void Promise.all([import('./outbox'), import('@ecole/ui/components/sonner')])
        .then(async ([{ flushOutbox }, { toast }]) => {
          const { conflicts } = await flushOutbox();
          for (const message of conflicts) toast.warning(t('student.conflict', { message }));
        })
        .catch(() => undefined);
    run();
    window.addEventListener('online', run);
    const timer = window.setInterval(run, 60_000);
    return () => {
      window.removeEventListener('online', run);
      window.clearInterval(timer);
    };
  }, [enabled, t]);
}

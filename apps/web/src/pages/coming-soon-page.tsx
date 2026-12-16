import { useTranslation } from 'react-i18next';
import { Construction } from 'lucide-react';
import { Card, CardContent } from '@ecole/ui/components/card';

/** Page d'un module du MVP pas encore construit. */
export default function ComingSoonPage() {
  const { t } = useTranslation();
  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted">
          <Construction className="size-6 text-muted-foreground" aria-hidden="true" />
        </span>
        <h1 className="text-[20px] font-semibold">{t('comingSoon.title')}</h1>
        <p className="text-muted-foreground">{t('comingSoon.text')}</p>
      </CardContent>
    </Card>
  );
}

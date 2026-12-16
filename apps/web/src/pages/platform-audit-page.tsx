import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/page-header';
import { AuditList } from '@/features/audit/audit-list';

/** Journal de la plateforme : actions des gestionnaires, connexions échouées ou bloquées. */
export default function PlatformAuditPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('audit.platformTitle')} description={t('audit.platformDescription')} />
      <AuditList scope="platform" />
    </>
  );
}

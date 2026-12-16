import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/page-header';
import { AuditList } from '@/features/audit/audit-list';

/** Journal de l'école : qui a fait quoi, quand, depuis quel appareil. */
export default function AuditPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        title={t('audit.schoolTitle')}
        description={t('audit.schoolDescription')}
        help={{ summary: t('audit.schoolHelpTitle'), content: <p>{t('audit.schoolHelp')}</p> }}
      />
      <AuditList scope="school" />
    </>
  );
}

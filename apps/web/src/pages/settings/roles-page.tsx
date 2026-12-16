import { useTranslation } from 'react-i18next';
import { RolesManager } from '@/features/access/roles-manager';

/** Rôles de l'école active : rôles par défaut et rôles créés par l'école. */
export default function RolesPage() {
  const { t } = useTranslation();
  return <RolesManager title={t('roles.title')} description={t('roles.description')} />;
}

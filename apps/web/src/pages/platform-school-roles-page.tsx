import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription } from '@ecole/ui/components/alert';
import { platformRolesPath, usePlatformSchool } from '@/features/access/use-access';
import { RolesManager } from '@/features/access/roles-manager';

/** La plateforme aide une école à paramétrer ses rôles (avant ou après la mise en service). */
export default function PlatformSchoolRolesPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const school = usePlatformSchool(id);
  const name = school.data?.name ?? '…';

  return (
    <>
      <Alert variant="info" className="mb-6">
        <AlertDescription>{t('platformSchool.rolesNotice')}</AlertDescription>
      </Alert>
      <RolesManager
        title={t('platformSchool.rolesTitle', { name })}
        description={t('platformSchool.rolesDescription')}
        base={platformRolesPath(id)}
        grantAll
      />
    </>
  );
}

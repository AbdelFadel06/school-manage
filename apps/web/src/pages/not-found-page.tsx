import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <section>
      <h1 className="text-[22px] font-semibold lg:text-[28px]">{t('notFound.title')}</h1>
      <Link to="/" className="mt-4 inline-block text-primary underline">
        {t('notFound.back')}
      </Link>
    </section>
  );
}

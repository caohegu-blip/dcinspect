import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@client/src/components/LanguageSwitcher';

export default function NotFoundPage() {
  const { t } = useTranslation('ui');
  return <div className="px-4 py-4 md:p-6">
    <div className="flex justify-end"><LanguageSwitcher /></div>
    <div className="panel empty max-w-4xl mx-auto">
      <div className="empty-icon"><AlertTriangle size={24} /></div>
      <div className="empty-title">{t('notFoundTitle')}</div>
      <p>{t('notFoundDescription')}</p>
      <Link className="btn btn-primary empty-action" to="/tasks">{t('notFoundReturn')}</Link>
    </div>
  </div>;
}

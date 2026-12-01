import { useTranslation } from 'react-i18next';
import { changeLanguage } from '@client/src/i18n';

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation(['ui', 'common']);
  const current = i18n.language === 'th' ? 'th' : 'zh';
  return <div className="language-switcher" role="group" aria-label={t('languageSwitch', { ns: 'ui' })}>
    <button className={`btn btn-sm ${current === 'zh' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => void changeLanguage('zh')} type="button">{t('chinese', { ns: 'common' })}</button>
    <button className={`btn btn-sm ${current === 'th' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => void changeLanguage('th')} type="button">{t('thai', { ns: 'common' })}</button>
  </div>;
}

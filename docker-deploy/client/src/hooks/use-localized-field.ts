import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { localizedField } from '@shared/localized-field';
import { supportedLanguage } from '@client/src/utils/format-locale';

export function useLocalizedField() {
  const { i18n, t } = useTranslation('common');
  const language = supportedLanguage(i18n.language);
  const field = useCallback((zh?: string | null, th?: string | null, placeholder?: string) =>
    localizedField(zh, th, language, placeholder ?? t('notFilled')), [language, t]);
  return { field, language };
}

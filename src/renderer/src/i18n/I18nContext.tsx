import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { AppLocale, TextDirection } from '@shared/types';
import { TRANSLATIONS, type TranslationDict } from './translations';
import { useApi } from '../api/ApiContext';

interface I18nContextValue {
  locale: AppLocale;
  dir: TextDirection;
  t: TranslationDict;
  setLocale: (locale: AppLocale) => void;
  toggleLocale: () => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale = 'en',
  children,
}: {
  initialLocale?: AppLocale;
  children: React.ReactNode;
}) {
  const api = useApi();
  const [locale, setLocaleState] = useState<AppLocale>(initialLocale);
  const dir: TextDirection = locale === 'fa' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = locale;
  }, [dir, locale]);

  const setLocale = (next: AppLocale) => {
    setLocaleState(next);
    void api?.app.setLocale(next).catch(() => undefined);
  };

  const toggleLocale = () => {
    setLocale(locale === 'fa' ? 'en' : 'fa');
  };

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir,
      t: TRANSLATIONS[locale],
      setLocale,
      toggleLocale,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, dir],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}

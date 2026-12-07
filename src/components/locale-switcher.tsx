'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { LOCALES } from '@/lib/constants';

/** Same page in another language. Names are shown in their own language, so they never change. */
export function LocaleSwitcher() {
  const t = useTranslations('Locale');
  const current = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t('label')} className="flex justify-end gap-3 p-4 text-sm">
      {LOCALES.map((locale) =>
        locale === current ? (
          <span key={locale} lang={locale} aria-current="true" className="font-semibold">
            {t(locale)}
          </span>
        ) : (
          <Link key={locale} href={pathname} locale={locale} lang={locale} className="underline">
            {t(locale)}
          </Link>
        ),
      )}
    </nav>
  );
}

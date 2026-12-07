import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

type Item = { href: string; label: string; current?: boolean };

/** A row of links: used for previous/next/today, site and room choices. */
export async function LinkRow({ label, items }: { label: string; items: Item[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-3 text-sm">
      {items.map((i) =>
        i.current ? (
          <span key={i.href} aria-current="page" className="font-semibold">
            {i.label}
          </span>
        ) : (
          <Link key={i.href} href={i.href} className="underline">
            {i.label}
          </Link>
        ),
      )}
    </nav>
  );
}

/** Day / week switch plus previous, today, next, all keeping the URL parameters. */
export async function TimeNav({
  prev,
  today,
  next,
  dayHref,
  weekHref,
  view,
}: {
  prev: string;
  today: string;
  next: string;
  dayHref: string;
  weekHref: string;
  view: 'day' | 'week';
}) {
  const t = await getTranslations('Planning');
  return (
    <div className="flex flex-wrap gap-6">
      <LinkRow
        label={t('title')}
        items={[
          { href: dayHref, label: t('day'), current: view === 'day' },
          { href: weekHref, label: t('week'), current: view === 'week' },
        ]}
      />
      <LinkRow
        label={t(view === 'day' ? 'day' : 'week')}
        items={[
          { href: prev, label: t('previous') },
          { href: today, label: t('today') },
          { href: next, label: t('next') },
        ]}
      />
    </div>
  );
}

import { getFormatter, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { PlanningGrid } from '@/features/bookings/components/planning-grid';
import { LinkRow, TimeNav } from '@/features/bookings/components/planning-nav';
import { dayPlanning } from '@/features/bookings/planning';
import { Link } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';

type Search = Promise<{ site?: string; date?: string }>;

export default async function PlanningPage({ searchParams }: { searchParams: Search }) {
  const [t, format, user, params] = await Promise.all([
    getTranslations('Planning'),
    getFormatter(),
    requireUser(),
    searchParams,
  ]);
  const plan = await dayPlanning(getDb(), user, params);
  if (!plan.site) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-8">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p>{t('noSites')}</p>
      </main>
    );
  }

  const url = (date: string, site = plan.site!.id) => `/planning?site=${site}&date=${date}`;
  const weekFor = plan.rooms[0]
    ? `/planning/week?room=${plan.rooms[0].id}&date=${plan.date}`
    : `/planning/week?date=${plan.date}`;
  const title = format.dateTime(new Date(`${plan.date}T00:00:00Z`), {
    dateStyle: 'full',
    timeZone: 'UTC',
  });

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <TimeNav
        prev={url(plan.previous)}
        today={url(plan.today)}
        next={url(plan.next)}
        dayHref={url(plan.date)}
        weekHref={weekFor}
        view="day"
      />
      {plan.sites.length > 1 ? (
        <LinkRow
          label={t('sites')}
          items={plan.sites.map((s) => ({
            href: url(plan.date, s.id),
            label: s.name,
            current: s.id === plan.site!.id,
          }))}
        />
      ) : null}
      <p className="text-lg" aria-live="polite">
        {title} &middot; {plan.site.name}
      </p>
      <Link href={`/bookings/new?date=${plan.date}`} className="underline">
        {t('newBooking')}
      </Link>
      {plan.rooms.length === 0 ? (
        <p>{t('noRooms')}</p>
      ) : (
        <PlanningGrid
          label={title}
          window={plan.window}
          timeZone={plan.site.timezone}
          columns={plan.rooms.map((r) => ({
            key: r.id,
            heading: r.name,
            action: { href: `/bookings/new?room=${r.id}&date=${plan.date}`, label: t('book') },
            bookings: r.bookings,
            nowPct: plan.nowPct,
          }))}
        />
      )}
    </main>
  );
}

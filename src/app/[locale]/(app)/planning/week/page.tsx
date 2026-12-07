import { getFormatter, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { PlanningGrid } from '@/features/bookings/components/planning-grid';
import { LinkRow, TimeNav } from '@/features/bookings/components/planning-nav';
import { weekPlanning } from '@/features/bookings/planning';
import { Link } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';

type Search = Promise<{ room?: string; date?: string }>;

export default async function WeekPlanningPage({ searchParams }: { searchParams: Search }) {
  const [t, format, user, params] = await Promise.all([
    getTranslations('Planning'),
    getFormatter(),
    requireUser(),
    searchParams,
  ]);
  const plan = await weekPlanning(getDb(), user, params);
  if (!plan.room) {
    return (
      <main className="flex flex-1 flex-col gap-4 p-8">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p>{t('noRooms')}</p>
      </main>
    );
  }

  const room = plan.room;
  const url = (date: string, roomId = room.id) => `/planning/week?room=${roomId}&date=${date}`;
  const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
  const weekTitle = t('weekOf', {
    date: format.dateTime(utc(plan.monday), { dateStyle: 'long', timeZone: 'UTC' }),
  });

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <TimeNav
        prev={url(plan.previous)}
        today={url(plan.today)}
        next={url(plan.next)}
        dayHref={`/planning?site=${room.siteId}&date=${plan.monday}`}
        weekHref={url(plan.monday)}
        view="week"
      />
      <LinkRow
        label={t('rooms')}
        items={plan.rooms.map((r) => ({
          href: url(plan.monday, r.id),
          label: `${r.siteName} / ${r.name}`,
          current: r.id === room.id,
        }))}
      />
      <p className="text-lg" aria-live="polite">
        {weekTitle} &middot; {room.name}
      </p>
      <Link href={`/bookings/new?room=${room.id}&date=${plan.monday}`} className="underline">
        {t('book')}
      </Link>
      <PlanningGrid
        label={weekTitle}
        window={plan.window}
        timeZone={room.timezone}
        columns={plan.days.map((d) => ({
          key: d.date,
          heading: format.dateTime(utc(d.date), {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          }),
          action: { href: `/bookings/new?room=${room.id}&date=${d.date}`, label: t('book') },
          bookings: d.bookings,
          nowPct: d.nowPct,
        }))}
      />
    </main>
  );
}

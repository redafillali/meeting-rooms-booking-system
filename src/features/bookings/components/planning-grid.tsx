import { getFormatter } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { PlacedBooking } from '../planning';

export type GridColumn = {
  key: string;
  heading: string;
  /** A link shown under the heading, e.g. "Book this room". */
  action?: { href: string; label: string };
  bookings: PlacedBooking[];
  nowPct: number | null;
};

const ROW_REM = 3; // height of one hour

/**
 * Columns of bookings against an hour scale. Server-rendered from data: no client script.
 * Each column is a section with a heading and a list, so it reads well without the layout.
 */
export async function PlanningGrid({
  columns,
  window,
  timeZone,
  label,
}: {
  columns: GridColumn[];
  window: { fromMinute: number; toMinute: number };
  timeZone: string;
  label: string;
}) {
  const format = await getFormatter();
  const hours = Array.from(
    { length: (window.toMinute - window.fromMinute) / 60 + 1 },
    (_, i) => window.fromMinute / 60 + i,
  );
  const span = window.toMinute - window.fromMinute;
  const height = `${(span / 60) * ROW_REM}rem`;
  const time = (d: Date) =>
    format.dateTime(d, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });

  return (
    <section aria-label={label} className="flex w-full overflow-x-auto">
      <div className="w-12 shrink-0 text-xs text-neutral-700">
        <div className="h-16" aria-hidden="true" />
        <div className="relative" style={{ height }} aria-hidden="true">
          {hours.map((h) => (
            <span
              key={h}
              className="absolute -translate-y-1/2"
              style={{ top: `${((h * 60 - window.fromMinute) / span) * 100}%` }}
            >
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>
      </div>
      {columns.map((c) => (
        <section key={c.key} className="min-w-40 flex-1 border-l border-neutral-300">
          <header className="flex h-16 flex-col px-2">
            <h2 className="text-sm font-semibold">{c.heading}</h2>
            {c.action ? (
              <Link href={c.action.href} className="text-xs underline">
                {c.action.label}
              </Link>
            ) : null}
          </header>
          <div className="relative border-t border-neutral-300" style={{ height }}>
            {hours.map((h) => (
              <div
                key={h}
                aria-hidden="true"
                className="absolute inset-x-0 border-t border-neutral-200"
                style={{ top: `${((h * 60 - window.fromMinute) / span) * 100}%` }}
              />
            ))}
            {c.nowPct !== null ? (
              <div
                aria-hidden="true"
                data-testid="now-marker"
                className="absolute inset-x-0 z-10 border-t-2 border-red-700"
                style={{ top: `${c.nowPct}%` }}
              />
            ) : null}
            <ol>
              {c.bookings.map((b) => {
                const body = (
                  <>
                    <span className="block font-semibold">{b.title}</span>
                    <span className="block">
                      {time(b.start)}&ndash;{time(b.end)}
                    </span>
                    <span className="block">{b.ownerName}</span>
                  </>
                );
                const style = { top: `${b.topPct}%`, height: `${b.heightPct}%` };
                const box =
                  'absolute inset-x-1 overflow-hidden rounded border border-blue-800 bg-blue-100 px-1 text-xs text-neutral-900';
                return (
                  <li key={b.id} className={box} style={style}>
                    {b.editable ? (
                      <Link
                        href={`/bookings/${b.id}`}
                        className="block h-full underline-offset-2 hover:underline"
                      >
                        {body}
                      </Link>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      ))}
    </section>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { saveBookingAction, type BookingState } from '../actions';
import { CancelButton } from './cancel-button';

export type BookingFormValues = {
  id?: string;
  roomId?: string;
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  description: string | null;
  attendees: number;
};

const initial: BookingState = {};
const field = 'rounded border border-neutral-400 px-3 py-2 text-base';

export function BookingForm({
  rooms,
  values,
}: {
  rooms: { id: string; label: string }[];
  values: BookingFormValues;
}) {
  const t = useTranslations('Bookings.form');
  const errors = useTranslations('Bookings.error');
  const violations = useTranslations('Bookings.violation');
  const [state, action, pending] = useActionState(saveBookingAction, initial);

  return (
    <div className="flex w-full max-w-xl flex-col gap-4">
      <form action={action} className="flex flex-col gap-4">
        {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
        <label className="flex flex-col gap-1 text-sm">
          {t('room')}
          <select name="roomId" required defaultValue={values.roomId} className={field}>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('date')}
          <input name="date" type="date" required defaultValue={values.date} className={field} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1 text-sm">
            {t('start')}
            <input
              name="startTime"
              type="time"
              required
              defaultValue={values.startTime}
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t('end')}
            <input
              name="endTime"
              type="time"
              required
              defaultValue={values.endTime}
              className={field}
            />
          </label>
        </div>
        <p className="text-xs text-neutral-700">{t('timeNote')}</p>
        <label className="flex flex-col gap-1 text-sm">
          {t('title')}
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={values.title}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('attendees')}
          <input
            name="attendees"
            type="number"
            min={1}
            max={1000}
            required
            defaultValue={values.attendees}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('description')}
          <textarea
            name="description"
            rows={3}
            maxLength={2000}
            defaultValue={values.description ?? ''}
            className={field}
          />
        </label>
        <div role="alert" className="min-h-5 text-sm text-red-700">
          {state.error ? <p>{errors(state.error)}</p> : null}
          {state.violations?.length ? (
            <ul className="list-disc pl-5">
              {state.violations.map((v) => (
                <li key={v}>{violations(v)}</li>
              ))}
            </ul>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-60"
        >
          {values.id ? t('save') : t('create')}
        </button>
      </form>
      {values.id ? <CancelButton id={values.id} /> : null}
    </div>
  );
}

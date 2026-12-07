'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { cancelBookingAction, type BookingState } from '../actions';

const initial: BookingState = {};

export function CancelButton({ id }: { id: string }) {
  const t = useTranslations('Bookings');
  const [state, action, pending] = useActionState(cancelBookingAction, initial);

  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending || state.done}
        className="self-start rounded border border-neutral-400 px-3 py-1.5 disabled:opacity-60"
      >
        {t('cancel')}
      </button>
      <p role="status" className="min-h-5 text-sm">
        {state.done ? t('cancelled') : null}
        {state.error ? <span className="text-red-700">{t(`error.${state.error}`)}</span> : null}
      </p>
    </form>
  );
}

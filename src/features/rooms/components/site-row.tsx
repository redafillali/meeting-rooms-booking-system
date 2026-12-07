'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { deleteSiteAction, saveSiteAction, type RoomsState } from '../actions';
import { buttonClass, inputClass } from './field';

const initial: RoomsState = {};

/** One site as an editable row, or the "add" row when no site is given. */
export function SiteRow({
  site,
}: {
  site?: { id: string; name: string; timezone: string; address: string | null };
}) {
  const t = useTranslations('Sites');
  const errors = useTranslations('RoomsError');
  const [saved, save, saving] = useActionState(saveSiteAction, initial);
  const [removed, remove, removing] = useActionState(deleteSiteAction, initial);
  const error = saved.error ?? removed.error;
  const id = site?.id ?? 'new';

  return (
    <li className="flex flex-col gap-2 border-t border-neutral-300 py-3">
      <form action={save} className="flex flex-wrap items-end gap-3">
        {site ? <input type="hidden" name="id" value={site.id} /> : null}
        <label className="flex flex-col gap-1 text-sm">
          {t('name')}
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={site?.name}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('timezone')}
          <input
            name="timezone"
            required
            list="time-zones"
            defaultValue={site?.timezone ?? 'UTC'}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('address')}
          <input
            name="address"
            maxLength={300}
            defaultValue={site?.address ?? ''}
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={saving} className={buttonClass}>
          {site ? t('save') : t('add')}
        </button>
      </form>
      {site ? (
        <form action={remove}>
          <input type="hidden" name="id" value={site.id} />
          <button type="submit" disabled={removing} className={buttonClass}>
            {t('delete')}
          </button>
        </form>
      ) : null}
      <p role="status" id={`site-status-${id}`} className="min-h-5 text-sm">
        {saved.done && site ? t('saved') : null}
        {error ? <span className="text-red-700">{errors(error)}</span> : null}
      </p>
    </li>
  );
}

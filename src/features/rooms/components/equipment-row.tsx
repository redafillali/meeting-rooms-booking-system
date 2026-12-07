'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { deleteEquipmentAction, saveEquipmentAction, type RoomsState } from '../actions';
import { buttonClass, inputClass } from './field';

const initial: RoomsState = {};

/** One equipment item as an editable row, or the "add" row when no item is given. */
export function EquipmentRow({ item }: { item?: { id: string; name: string } }) {
  const t = useTranslations('Equipment');
  const errors = useTranslations('RoomsError');
  const [saved, save, saving] = useActionState(saveEquipmentAction, initial);
  const [removed, remove, removing] = useActionState(deleteEquipmentAction, initial);
  const error = saved.error ?? removed.error;

  return (
    <li className="flex flex-col gap-2 border-t border-neutral-300 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <form action={save} className="flex items-end gap-3">
          {item ? <input type="hidden" name="id" value={item.id} /> : null}
          <label className="flex flex-col gap-1 text-sm">
            {t('name')}
            <input
              name="name"
              required
              maxLength={100}
              defaultValue={item?.name}
              className={inputClass}
            />
          </label>
          <button type="submit" disabled={saving} className={buttonClass}>
            {item ? t('save') : t('add')}
          </button>
        </form>
        {item ? (
          <form action={remove}>
            <input type="hidden" name="id" value={item.id} />
            <button type="submit" disabled={removing} className={buttonClass}>
              {t('delete')}
            </button>
          </form>
        ) : null}
      </div>
      <p role="status" className="min-h-5 text-sm">
        {saved.done && item ? t('saved') : null}
        {error ? <span className="text-red-700">{errors(error)}</span> : null}
      </p>
    </li>
  );
}

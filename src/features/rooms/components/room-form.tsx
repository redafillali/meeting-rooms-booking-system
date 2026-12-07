'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { removeRoomAction, saveRoomAction, type RoomsState } from '../actions';
import { buttonClass, Field, inputClass, primaryButtonClass } from './field';

type Option = { id: string; name: string };
export type RoomFormValues = {
  id: string;
  siteId: string;
  name: string;
  capacity: number;
  floor: string | null;
  description: string | null;
  openFrom: string;
  openTo: string;
  active: boolean;
  equipmentIds: string[];
  rules: {
    minDurationMinutes: number;
    maxDurationMinutes: number;
    minNoticeMinutes: number;
    maxAdvanceDays: number;
  };
};

const initial: RoomsState = {};

export function RoomForm({
  sites,
  equipment,
  room,
}: {
  sites: Option[];
  equipment: Option[];
  room?: RoomFormValues;
}) {
  const t = useTranslations('Rooms.form');
  const errors = useTranslations('RoomsError');
  const [state, action, pending] = useActionState(saveRoomAction, initial);
  const [removal, removeAction, removing] = useActionState(removeRoomAction, initial);
  const rules = room?.rules;
  const error = state.error ?? removal.error;

  return (
    <div className="flex w-full max-w-xl flex-col gap-6">
      <form action={action} className="flex flex-col gap-4">
        {room ? <input type="hidden" name="id" value={room.id} /> : null}
        <Field label={t('site')}>
          <select name="siteId" required defaultValue={room?.siteId} className={inputClass}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('name')}>
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={room?.name}
            className={inputClass}
          />
        </Field>
        <Field label={t('capacity')}>
          <input
            name="capacity"
            type="number"
            min={1}
            max={1000}
            required
            defaultValue={room?.capacity ?? 8}
            className={inputClass}
          />
        </Field>
        <Field label={t('floor')}>
          <input
            name="floor"
            maxLength={50}
            defaultValue={room?.floor ?? ''}
            className={inputClass}
          />
        </Field>
        <Field label={t('description')}>
          <textarea
            name="description"
            maxLength={1000}
            rows={3}
            defaultValue={room?.description ?? ''}
            className={inputClass}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t('openFrom')}>
            <input
              name="openFrom"
              type="time"
              required
              defaultValue={room?.openFrom ?? '08:00'}
              className={inputClass}
            />
          </Field>
          <Field label={t('openTo')}>
            <input
              name="openTo"
              type="time"
              required
              defaultValue={room?.openTo ?? '19:00'}
              className={inputClass}
            />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-3 rounded border border-neutral-300 p-3">
          <legend className="px-1 text-sm font-semibold">{t('rules')}</legend>
          <Field label={t('minDuration')}>
            <input
              name="minDurationMinutes"
              type="number"
              min={5}
              max={1440}
              required
              defaultValue={rules?.minDurationMinutes ?? 15}
              className={inputClass}
            />
          </Field>
          <Field label={t('maxDuration')}>
            <input
              name="maxDurationMinutes"
              type="number"
              min={5}
              max={1440}
              required
              defaultValue={rules?.maxDurationMinutes ?? 240}
              className={inputClass}
            />
          </Field>
          <Field label={t('minNotice')}>
            <input
              name="minNoticeMinutes"
              type="number"
              min={0}
              max={43200}
              required
              defaultValue={rules?.minNoticeMinutes ?? 0}
              className={inputClass}
            />
          </Field>
          <Field label={t('maxAdvance')}>
            <input
              name="maxAdvanceDays"
              type="number"
              min={1}
              max={730}
              required
              defaultValue={rules?.maxAdvanceDays ?? 90}
              className={inputClass}
            />
          </Field>
        </fieldset>
        {equipment.length > 0 ? (
          <fieldset className="flex flex-col gap-2 rounded border border-neutral-300 p-3">
            <legend className="px-1 text-sm font-semibold">{t('equipment')}</legend>
            {equipment.map((e) => (
              <label key={e.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="equipmentId"
                  value={e.id}
                  defaultChecked={room?.equipmentIds.includes(e.id)}
                />
                {e.name}
              </label>
            ))}
          </fieldset>
        ) : null}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={room?.active ?? true} />
          {t('active')}
        </label>
        <p role="status" className="min-h-5 text-sm">
          {state.done && room ? t('saved') : null}
          {error ? <span className="text-red-700">{errors(error)}</span> : null}
          {removal.deactivated ? t('deactivated') : null}
        </p>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {room ? t('save') : t('create')}
        </button>
      </form>
      {room ? (
        <form action={removeAction}>
          <input type="hidden" name="id" value={room.id} />
          <button type="submit" disabled={removing} className={buttonClass}>
            {t('delete')}
          </button>
        </form>
      ) : null}
    </div>
  );
}

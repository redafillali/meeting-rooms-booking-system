'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ROLES } from '@/lib/constants';
import { inviteUserAction, type InviteState } from '../actions';

const initial: InviteState = {};

export function InviteForm() {
  const t = useTranslations('Users.invite');
  const roles = useTranslations('Roles');
  const [state, action, pending] = useActionState(inviteUserAction, initial);

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('title')}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t('email')}
        <input
          name="email"
          type="email"
          autoComplete="off"
          required
          className="rounded border border-neutral-400 px-3 py-2 text-base"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('role')}
        <select
          name="role"
          defaultValue="user"
          className="rounded border border-neutral-400 px-3 py-2 text-base"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {roles(r)}
            </option>
          ))}
        </select>
      </label>
      <p role="status" className="min-h-5 text-sm">
        {state.sent ? t('sent') : null}
        {state.error ? <span className="text-red-700">{t(`error.${state.error}`)}</span> : null}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-60"
      >
        {t('submit')}
      </button>
    </form>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ROLES } from '@/lib/constants';
import { changeRoleAction, setActiveAction, type AdminState } from '../actions';

type Row = {
  id: string;
  email: string;
  name: string;
  role: (typeof ROLES)[number];
  status: string;
};

const initial: AdminState = {};

export function UserRow({ user, isSelf }: { user: Row; isSelf: boolean }) {
  const t = useTranslations('Users');
  const roles = useTranslations('Roles');
  const [roleState, roleAction, rolePending] = useActionState(changeRoleAction, initial);
  const [activeState, activeAction, activePending] = useActionState(setActiveAction, initial);
  const active = user.status === 'active';
  const message = roleState.error ?? activeState.error;

  return (
    <tr className="border-t border-neutral-300 align-top">
      <td className="py-2 pr-4">{user.email}</td>
      <td className="py-2 pr-4">{user.name}</td>
      <td className="py-2 pr-4">
        <form action={roleAction} className="flex items-center gap-2">
          <input type="hidden" name="userId" value={user.id} />
          <select
            name="role"
            defaultValue={user.role}
            disabled={isSelf}
            aria-label={t('list.role')}
            className="rounded border border-neutral-400 px-2 py-1"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {roles(r)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={isSelf || rolePending}
            className="rounded border border-neutral-400 px-2 py-1 disabled:opacity-60"
          >
            {t('list.save')}
          </button>
        </form>
      </td>
      <td className="py-2 pr-4">{active ? t('list.active') : t('list.deactivated')}</td>
      <td className="py-2">
        <form action={activeAction}>
          <input type="hidden" name="userId" value={user.id} />
          <input type="hidden" name="active" value={active ? 'false' : 'true'} />
          <button
            type="submit"
            disabled={isSelf || activePending}
            className="rounded border border-neutral-400 px-2 py-1 disabled:opacity-60"
          >
            {active ? t('list.deactivate') : t('list.reactivate')}
          </button>
        </form>
        <p role="status" className="min-h-5 text-sm text-red-700">
          {message ? t(`error.${message}`) : null}
        </p>
      </td>
    </tr>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { confirmResetAction, type ConfirmResetState } from '../actions';

const initial: ConfirmResetState = {};

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations('Reset.confirm');
  const [state, action, pending] = useActionState(confirmResetAction, initial);

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <input type="hidden" name="token" value={token} />
      <label className="flex flex-col gap-1 text-sm">
        {t('password')}
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          className="rounded border border-neutral-400 px-3 py-2 text-base"
        />
      </label>
      <p role="alert" className="min-h-5 text-sm text-red-700">
        {state.error ? t(`error.${state.error}`) : null}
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

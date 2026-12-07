'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { requestResetAction, type RequestResetState } from '../actions';

const initial: RequestResetState = {};

export function RequestResetForm() {
  const t = useTranslations('Reset.request');
  const [state, action, pending] = useActionState(requestResetAction, initial);

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <label className="flex flex-col gap-1 text-sm">
        {t('email')}
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className="rounded border border-neutral-400 px-3 py-2 text-base"
        />
      </label>
      <p role="status" className="min-h-5 text-sm">
        {state.sent ? t('sent') : null}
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

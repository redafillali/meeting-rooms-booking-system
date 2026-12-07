'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { Link } from '@/i18n/navigation';
import { loginAction, type LoginState } from '../actions';

const initial: LoginState = {};

export function LoginForm() {
  const t = useTranslations('Login');
  const [state, action, pending] = useActionState(loginAction, initial);

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <label className="flex flex-col gap-1 text-sm">
        {t('email')}
        <input
          name="email"
          defaultValue={state.email}
          type="email"
          autoComplete="username"
          required
          className="rounded border border-neutral-400 px-3 py-2 text-base"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('password')}
        <input
          name="password"
          type="password"
          autoComplete="current-password"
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
      <Link href="/reset" className="text-sm underline">
        {t('forgot')}
      </Link>
    </form>
  );
}

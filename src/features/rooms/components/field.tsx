import type { ReactNode } from 'react';

/** A labelled form control. One place for the label and spacing used by every admin form. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

export const inputClass = 'rounded border border-neutral-400 px-3 py-2 text-base';
export const buttonClass = 'rounded border border-neutral-400 px-3 py-1.5 disabled:opacity-60';
export const primaryButtonClass = 'rounded bg-neutral-900 px-4 py-2 text-white disabled:opacity-60';

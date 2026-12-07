/** A form field as text, or undefined when absent or not text (files, missing). */
export function formText(form: FormData, key: string): string | undefined {
  const value = form.get(key);
  return typeof value === 'string' ? value : undefined;
}

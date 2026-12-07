import { expect, test } from '@playwright/test';
import { ADMIN, resetDatabase } from './support/db';
import { signIn } from './support/auth';
import { clearMail, mailCountFor, waitForMail } from './support/mail';

test.beforeEach(async () => {
  await resetDatabase();
  await clearMail();
});

const SENT = 'If an account exists for this address, an e-mail with a reset link has been sent.';

test('forgot password: reset link, new password, old one stops working', async ({
  page,
  baseURL,
}) => {
  await page.goto('/en/login');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await page.locator('input[name=email]').fill(ADMIN.email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(SENT)).toBeVisible();

  const mail = await waitForMail(ADMIN.email, baseURL!);
  await page.goto(mail.link);
  await page.locator('input[name=password]').fill('password1234');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'too weak' })).toBeVisible();

  await page.locator('input[name=password]').fill('my brand new passphrase');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page).toHaveURL(/\/en\/login$/);

  await page.locator('input[name=email]').fill(ADMIN.email);
  await page.locator('input[name=password]').fill(ADMIN.password);
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('alert').filter({ hasText: 'Incorrect' })).toBeVisible();

  await signIn(page, ADMIN.email, 'my brand new passphrase');
  await expect(page.getByText(`Welcome, ${ADMIN.name}`)).toBeVisible();

  // The link works once.
  await page.goto(mail.link);
  await page.locator('input[name=password]').fill('yet another passphrase');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'invalid or has expired' })).toBeVisible();
});

test('an unknown address gets the same answer and no e-mail', async ({ page }) => {
  await page.goto('/en/reset');
  await page.locator('input[name=email]').fill('nobody@example.test');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(SENT)).toBeVisible();
  await new Promise((r) => setTimeout(r, 1500));
  expect(await mailCountFor('nobody@example.test')).toBe(0);
});

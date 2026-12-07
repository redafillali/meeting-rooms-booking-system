import { expect, test, type Page } from '@playwright/test';
import fr from '../messages/fr.json';
import { ADMIN, resetDatabase, userRow } from './support/db';
import { signIn } from './support/auth';

// The users page also lists accounts, so scope to the invitation form.
const inviteForm = (page: Page, submit: string) =>
  page.locator('form').filter({ has: page.getByRole('button', { name: submit }) });
import { clearMail, waitForMail } from './support/mail';

test.beforeEach(async () => {
  await resetDatabase();
  await clearMail();
});

test('an admin invites someone who activates their account once', async ({ page, baseURL }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.getByRole('link', { name: 'Manage users' }).click();
  const form = inviteForm(page, 'Send invitation');
  await form.locator('input[name=email]').fill('bea@example.test');
  await form.locator('select[name=role]').selectOption({ label: 'Room manager' });
  await form.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText('Invitation sent.')).toBeVisible();

  const mail = await waitForMail('bea@example.test', baseURL!);
  expect(mail.subject).toContain('invited');
  await page.context().clearCookies();

  await page.goto(mail.link);
  await page.locator('input[name=name]').fill('Bea Martin');
  await page.locator('input[name=password]').fill('password1234');
  await page.getByRole('button', { name: 'Activate account' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'too weak' })).toBeVisible();
  await expect(page.locator('input[name=name]')).toHaveValue('Bea Martin');

  await page.locator('input[name=password]').fill('a strong passphrase for Bea');
  await page.getByRole('button', { name: 'Activate account' }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByText('Welcome, Bea Martin')).toBeVisible();
  expect(await userRow('bea@example.test')).toEqual({ role: 'manager', status: 'active' });

  // A manager does not see the administration entry and cannot open it.
  await expect(page.getByRole('link', { name: 'Manage users' })).toHaveCount(0);
  await page.goto('/en/users');
  await expect(page).toHaveURL(/\/en$/);

  // The link works once.
  await page.goto(mail.link);
  await page.locator('input[name=name]').fill('Someone Else');
  await page.locator('input[name=password]').fill('another strong passphrase');
  await page.getByRole('button', { name: 'Activate account' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'invalid or has expired' })).toBeVisible();
});

test('the invitation e-mail follows the language of the inviter', async ({ page, baseURL }) => {
  await signIn(page, ADMIN.email, ADMIN.password, 'fr');
  await page.goto('/fr/users');
  const form = inviteForm(page, fr.Users.invite.submit);
  await form.locator('input[name=email]').fill('chloe@example.test');
  await form.getByRole('button', { name: fr.Users.invite.submit }).click();
  await expect(page.getByText(fr.Users.invite.sent)).toBeVisible();
  const mail = await waitForMail('chloe@example.test', baseURL!);
  expect(mail.subject).toContain('Invitation');
  expect(mail.link).toContain('/fr/invitation/');
});

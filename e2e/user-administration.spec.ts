import { expect, test } from '@playwright/test';
import { addUser, ADMIN, auditActions, resetDatabase, sessionCount, userRow } from './support/db';
import { signIn } from './support/auth';

const BEA = {
  email: 'bea@example.test',
  name: 'Bea Martin',
  password: 'bea has a long passphrase',
};

test.beforeEach(async () => {
  await resetDatabase();
  await addUser({ ...BEA, role: 'manager' });
});

test('an admin changes a role and deactivates an account', async ({ page, browser }) => {
  // Bea signs in on her own browser so she has a session to lose.
  const bea = await browser.newPage();
  await signIn(bea, BEA.email, BEA.password);
  expect(await sessionCount(BEA.email)).toBe(1);

  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/users');
  const row = page.getByRole('row', { name: new RegExp(BEA.email) });
  await row.getByRole('combobox').selectOption({ label: 'User' });
  await row.getByRole('button', { name: 'Save role' }).click();
  await expect.poll(() => userRow(BEA.email)).toMatchObject({ role: 'user' });
  expect(await sessionCount(BEA.email)).toBe(0);

  // Bea's old session is gone: her next page load sends her to sign in.
  await bea.goto('/en');
  await expect(bea).toHaveURL(/\/en\/login$/);

  await row.getByRole('button', { name: 'Deactivate' }).click();
  await expect(row.getByText('Deactivated')).toBeVisible();
  await expect.poll(() => userRow(BEA.email)).toMatchObject({ status: 'deactivated' });

  await bea.locator('input[name=email]').fill(BEA.email);
  await bea.locator('input[name=password]').fill(BEA.password);
  await bea.locator('button[type=submit]').click();
  await expect(bea.getByRole('alert').filter({ hasText: 'Incorrect' })).toBeVisible();

  expect(await auditActions()).toEqual(['user.role_changed', 'user.deactivated']);

  await row.getByRole('button', { name: 'Reactivate' }).click();
  await expect(row.getByText('Active')).toBeVisible();
  await bea.close();
});

test('an admin cannot change their own account', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto('/en/users');
  const row = page.getByRole('row', { name: new RegExp(ADMIN.email) });
  await expect(row.getByRole('combobox')).toBeDisabled();
  await expect(row.getByRole('button', { name: 'Deactivate' })).toBeDisabled();
});

test('a manager cannot reach the administration page', async ({ page }) => {
  await signIn(page, BEA.email, BEA.password);
  await page.goto('/en/users');
  await expect(page).toHaveURL(/\/en$/);
});

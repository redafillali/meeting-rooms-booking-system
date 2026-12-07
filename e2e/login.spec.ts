import { expect, test } from '@playwright/test';
import fr from '../messages/fr.json';
import { ADMIN, resetDatabase, sessionCount } from './support/db';
import { signIn } from './support/auth';

test.beforeEach(resetDatabase);

test('anonymous visitors are sent to the sign-in page', async ({ page }) => {
  await page.goto('/en');
  await expect(page).toHaveURL(/\/en\/login$/);
  await page.goto('/en/users');
  await expect(page).toHaveURL(/\/en\/login$/);
});

test('a wrong password shows one generic error and keeps the e-mail', async ({ page }) => {
  await page.goto('/en/login');
  await page.locator('input[name=email]').fill(ADMIN.email);
  await page.locator('input[name=password]').fill('not the right password');
  await page.locator('button[type=submit]').click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Incorrect e-mail address or password.' }),
  ).toBeVisible();
  await expect(page.locator('input[name=email]')).toHaveValue(ADMIN.email);
  // An unknown account gets the very same message.
  await page.locator('input[name=email]').fill('nobody@example.test');
  await page.locator('button[type=submit]').click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Incorrect e-mail address or password.' }),
  ).toBeVisible();
});

test('signing in and out', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await expect(page.getByText(`Welcome, ${ADMIN.name}`)).toBeVisible();
  expect(await sessionCount(ADMIN.email)).toBe(1);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
  expect(await sessionCount(ADMIN.email)).toBe(0);
  await page.goto('/en');
  await expect(page).toHaveURL(/\/en\/login$/);
});

test('the session cookie is not readable by scripts', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  expect(await page.evaluate(() => document.cookie)).toBe('');
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'creno_session')).toMatchObject({
    httpOnly: true,
    sameSite: 'Lax',
  });
});

test('the language can be switched and is kept across pages', async ({ page }) => {
  await page.goto('/en/login');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByRole('link', { name: fr.Locale.fr }).click();
  await expect(page).toHaveURL(/\/fr\/login$/);
  await expect(page.getByRole('heading', { name: fr.Login.title })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

  await page.locator('input[name=email]').fill(ADMIN.email);
  await page.locator('input[name=password]').fill(ADMIN.password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/fr$/);
  await expect(page.getByText(fr.Home.welcome.replace('{name}', ADMIN.name))).toBeVisible();
});

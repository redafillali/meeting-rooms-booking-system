import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { inDays } from './support/dates';
import { addBookingAt, addEquipment, addRoom, addSite, ADMIN, resetDatabase } from './support/db';
import { signIn } from './support/auth';

test.beforeEach(resetDatabase);

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

for (const locale of ['en', 'fr']) {
  test(`public pages have no WCAG A/AA violations (${locale})`, async ({ page }) => {
    for (const path of [
      'login',
      'reset',
      'reset/some-token-value-for-the-form',
      'invitation/some-token-value-for-the-form',
    ]) {
      await page.goto(`/${locale}/${path}`);
      await page.locator('form').waitFor();
      await expectNoViolations(page);
    }
  });

  test(`signed-in pages have no WCAG A/AA violations (${locale})`, async ({ page }) => {
    await signIn(page, ADMIN.email, ADMIN.password, locale);
    await expectNoViolations(page);
    await page.goto(`/${locale}/users`);
    await page.locator('table').waitFor();
    await expectNoViolations(page);
  });
}

for (const locale of ['en', 'fr']) {
  test(`room administration pages have no WCAG A/AA violations (${locale})`, async ({ page }) => {
    const siteId = await addSite('HQ', 'Africa/Casablanca');
    const roomId = await addRoom(siteId, 'Atlas');
    await addEquipment('Projector');
    await signIn(page, ADMIN.email, ADMIN.password, locale);
    for (const path of ['rooms', 'rooms/new', `rooms/${roomId}`, 'sites', 'equipment']) {
      await page.goto(`/${locale}/${path}`);
      await page.locator('main').waitFor();
      await expectNoViolations(page);
    }
  });
}

for (const locale of ['en', 'fr']) {
  test(`planning and booking pages have no WCAG A/AA violations (${locale})`, async ({ page }) => {
    const day = inDays(10);
    const siteId = await addSite('HQ', 'UTC');
    const roomId = await addRoom(siteId, 'Atlas');
    await addRoom(siteId, 'Rif', 4);
    const bookingId = await addBookingAt(
      roomId,
      ADMIN.email,
      `${day}T09:00:00Z`,
      `${day}T10:00:00Z`,
      'Weekly sync',
    );
    await signIn(page, ADMIN.email, ADMIN.password, locale);
    for (const path of [
      `planning?site=${siteId}&date=${day}`,
      `planning/week?room=${roomId}&date=${day}`,
      'bookings',
      `bookings/new?room=${roomId}&date=${day}`,
      `bookings/${bookingId}`,
    ]) {
      await page.goto(`/${locale}/${path}`);
      await page.locator('main').waitFor();
      await expectNoViolations(page);
    }
  });
}

test('every form control has an accessible name and the page has one main landmark', async ({
  page,
}) => {
  await page.goto('/en/login');
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByLabel('E-mail address')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
});

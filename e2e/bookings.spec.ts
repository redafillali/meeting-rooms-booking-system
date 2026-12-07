import { expect, test, type Page } from '@playwright/test';
import fr from '../messages/fr.json';
import { signIn } from './support/auth';
import { inDays, mondayOf } from './support/dates';
import {
  addBookingAt,
  addRoom,
  addSite,
  addUser,
  ADMIN,
  auditActions,
  bookingTitles,
  outboxTypes,
  resetDatabase,
} from './support/db';

const BEA = {
  email: 'bea@example.test',
  name: 'Bea Martin',
  password: 'bea has a long passphrase',
};
const CARL = {
  email: 'carl@example.test',
  name: 'Carl Dupont',
  password: 'carl has a long passphrase',
};
const DAY = inDays(10);

let siteId: string;
let atlas: string;

test.beforeEach(async () => {
  await resetDatabase();
  await addUser({ ...BEA, role: 'manager' });
  await addUser({ ...CARL, role: 'user' });
  siteId = await addSite('HQ', 'UTC');
  atlas = await addRoom(siteId, 'Atlas', 8);
});

async function book(
  page: Page,
  fields: Partial<Record<'start' | 'end' | 'title' | 'people', string>>,
) {
  await page.getByLabel('Start').fill(fields.start ?? '09:00');
  await page.getByLabel('End').fill(fields.end ?? '10:00');
  await page.getByLabel('Title').fill(fields.title ?? 'Design review');
  await page.getByLabel('Number of people').fill(fields.people ?? '4');
  await page.getByRole('button', { name: 'Book', exact: true }).click();
}

test('book from the planning, see it on the grid, edit it, then cancel it', async ({ page }) => {
  await signIn(page, CARL.email, CARL.password);
  await page.goto(`/en/planning?site=${siteId}&date=${DAY}`);
  await expect(page.getByRole('heading', { name: 'Atlas' })).toBeVisible();
  await page.getByRole('link', { name: 'Book this room' }).click();
  await expect(page.getByLabel('Room')).toHaveValue(atlas);
  await expect(page.getByLabel('Date')).toHaveValue(DAY);

  await book(page, {});
  await expect(page).toHaveURL(/\/en\/bookings$/);
  const upcoming = page.getByRole('row', { name: /Design review/ });
  await expect(upcoming).toContainText('Atlas');
  expect(await outboxTypes()).toEqual(['booking.confirmed']);

  // The grid shows it, with its owner, as a link because it is Carl's own.
  await page.goto(`/en/planning?site=${siteId}&date=${DAY}`);
  const slot = page.getByRole('link', { name: /Design review/ });
  await expect(slot).toContainText('Carl Dupont');
  await expect(slot).toContainText('09:00');

  await slot.click();
  await expect(page.getByRole('heading', { name: 'Edit booking' })).toBeVisible();
  await page.getByLabel('Title').fill('Design review v2');
  await page.getByLabel('End').fill('11:00');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(/\/en\/bookings$/);
  await expect(page.getByRole('row', { name: /Design review v2/ })).toBeVisible();
  expect(await auditActions()).toEqual(['booking.updated']);

  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('No upcoming booking.')).toBeVisible();
  expect(await bookingTitles('cancelled')).toEqual(['Design review v2']);
  expect(await outboxTypes()).toEqual([
    'booking.confirmed',
    'booking.updated',
    'booking.cancelled',
  ]);

  await page.goto(`/en/planning?site=${siteId}&date=${DAY}`);
  await expect(page.getByText('Design review v2')).toHaveCount(0);
});

test('a conflicting slot is refused, back-to-back is fine', async ({ page }) => {
  await addBookingAt(atlas, BEA.email, `${DAY}T09:00:00Z`, `${DAY}T10:00:00Z`, 'Bea meeting');
  await signIn(page, CARL.email, CARL.password);
  await page.goto(`/en/bookings/new?room=${atlas}&date=${DAY}`);
  await book(page, { start: '09:30', end: '10:30', title: 'Overlap' });
  await expect(page.getByRole('alert')).toContainText('The room is already booked at that time.');
  expect(await bookingTitles()).toEqual(['Bea meeting']);

  await book(page, { start: '10:00', end: '11:00', title: 'Right after' });
  await expect(page).toHaveURL(/\/en\/bookings$/);
  expect(await bookingTitles()).toEqual(['Bea meeting', 'Right after']);
});

test('broken room rules are listed', async ({ page }) => {
  await signIn(page, CARL.email, CARL.password);
  await page.goto(`/en/bookings/new?room=${atlas}&date=${DAY}`);
  await book(page, { start: '05:00', end: '06:00', people: '20' });
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('breaks the rules of the room');
  await expect(alert).toContainText('outside the opening hours');
  await expect(alert).toContainText('more people than the room holds');

  await book(page, { start: '11:00', end: '10:00', people: '2' });
  await expect(alert).toContainText('The end must be after the start.');
  expect(await bookingTitles()).toEqual([]);
});

test('people only change what the policy lets them', async ({ page, browser }) => {
  const carlBooking = await addBookingAt(
    atlas,
    CARL.email,
    `${DAY}T09:00:00Z`,
    `${DAY}T10:00:00Z`,
    'Carl meeting',
  );
  const beaBooking = await addBookingAt(
    atlas,
    BEA.email,
    `${DAY}T13:00:00Z`,
    `${DAY}T14:00:00Z`,
    'Bea meeting',
  );

  await signIn(page, CARL.email, CARL.password);
  await page.goto(`/en/planning?site=${siteId}&date=${DAY}`);
  await expect(page.getByRole('link', { name: /Carl meeting/ })).toBeVisible();
  // Bea's booking is visible but is not a link for Carl.
  await expect(page.getByText('Bea meeting')).toBeVisible();
  await expect(page.getByRole('link', { name: /Bea meeting/ })).toHaveCount(0);
  await page.goto(`/en/bookings/${beaBooking}`);
  await expect(page).toHaveURL(/\/en\/bookings$/);

  // A manager may open and cancel anyone's booking.
  const manager = await browser.newPage();
  await signIn(manager, BEA.email, BEA.password);
  await manager.goto(`/en/bookings/${carlBooking}`);
  await expect(manager.getByText('Booked by Carl Dupont')).toBeVisible();
  await manager.getByRole('button', { name: 'Cancel booking' }).click();
  // The page reloads without the form once the booking is cancelled.
  await expect(manager.getByText('can no longer be changed')).toBeVisible();
  expect(await bookingTitles()).toEqual(['Bea meeting']);
  expect(await outboxTypes()).toEqual(['booking.cancelled']);
  await manager.close();
});

test('two people booking the same slot at once: exactly one wins', async ({ browser }) => {
  const [a, b] = [await browser.newPage(), await browser.newPage()];
  for (const [page, user] of [
    [a, CARL],
    [b, BEA],
  ] as const) {
    await signIn(page, user.email, user.password);
    await page.goto(`/en/bookings/new?room=${atlas}&date=${DAY}`);
    await page.getByLabel('Title').fill(`By ${user.name}`);
  }
  await Promise.all([
    a.getByRole('button', { name: 'Book', exact: true }).click(),
    b.getByRole('button', { name: 'Book', exact: true }).click(),
  ]);
  await expect.poll(async () => (await bookingTitles()).length).toBe(1);
  const landed = [a, b].filter((p) => /\/en\/bookings$/.test(p.url()));
  const refused = [a, b].filter((p) => /\/bookings\/new/.test(p.url()));
  await expect.poll(() => [a, b].filter((p) => /\/en\/bookings$/.test(p.url())).length).toBe(1);
  expect(landed.length + refused.length).toBe(2);
  await expect(refused[0]!.getByRole('alert')).toContainText('already booked');
  await a.close();
  await b.close();
});

test('the week view follows the URL, moves by week and lists the days', async ({ page }) => {
  const monday = mondayOf(DAY);
  const wednesday = new Date(`${monday}T00:00:00Z`);
  wednesday.setUTCDate(wednesday.getUTCDate() + 2);
  const wed = wednesday.toISOString().slice(0, 10);
  await addBookingAt(atlas, BEA.email, `${wed}T09:00:00Z`, `${wed}T10:00:00Z`, 'Midweek sync');
  await signIn(page, CARL.email, CARL.password);

  await page.goto(`/en/planning/week?room=${atlas}&date=${DAY}`);
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(7);
  await expect(page.getByText('Midweek sync')).toBeVisible();

  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page).toHaveURL(/date=/);
  await expect(page.getByText('Midweek sync')).toHaveCount(0);
  await page.getByRole('link', { name: 'Previous' }).click();
  await expect(page.getByText('Midweek sync')).toBeVisible();

  await page.getByRole('link', { name: 'Day', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/planning\?site=/);
  await page.goto(`/en/planning?site=${siteId}&date=${wed}`);
  await expect(page.getByText('Midweek sync')).toBeVisible();
  await page.getByRole('link', { name: 'Week', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/planning\/week\?room=/);
});

test('today shows a now line in rooms open all day', async ({ page }) => {
  await addRoom(siteId, 'Night owl', 4, { openFrom: '00:00', openTo: '24:00' });
  await signIn(page, CARL.email, CARL.password);
  await page.goto(`/en/planning?site=${siteId}&date=${inDays(0)}`);
  await expect(page.getByTestId('now-marker').first()).toBeAttached();
  await page.goto(`/en/planning?site=${siteId}&date=${inDays(1)}`);
  await expect(page.getByTestId('now-marker')).toHaveCount(0);
});

test('the planning is useful with no site and the form with no room', async ({ page }) => {
  await resetDatabase();
  await addUser({ ...CARL, role: 'user' });
  await signIn(page, CARL.email, CARL.password);
  await page.goto('/en/planning');
  await expect(page.getByText('No site yet.')).toBeVisible();
  await page.goto('/en/bookings/new');
  await expect(page.getByText('No room is available yet.')).toBeVisible();
  await page.goto('/en/planning/week');
  await expect(page.getByText('No room in this site.')).toBeVisible();
});

test('everything is reachable in French too', async ({ page }) => {
  await signIn(page, CARL.email, CARL.password, 'fr');
  await page.goto(`/fr/planning?site=${siteId}&date=${DAY}`);
  await page.getByRole('link', { name: fr.Planning.book }).click();
  await page.getByLabel(fr.Bookings.form.title).fill('Design review FR');
  await page.getByRole('button', { name: fr.Bookings.form.create, exact: true }).click();
  await expect(page).toHaveURL(/\/fr\/bookings$/);
  await expect(page.getByRole('row', { name: /Design review FR/ })).toBeVisible();
});

test('an admin sees the booking trail through the audit log', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/en/bookings/new?room=${atlas}&date=${DAY}`);
  await book(page, { title: 'Board meeting' });
  await expect(page).toHaveURL(/\/en\/bookings$/);
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('No upcoming booking.')).toBeVisible();
  expect(await auditActions()).toEqual(['booking.cancelled']);
});

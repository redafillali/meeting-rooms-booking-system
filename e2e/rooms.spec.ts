import { expect, test } from '@playwright/test';
import { signIn } from './support/auth';
import {
  addBooking,
  addEquipment,
  addRoom,
  addSite,
  addUser,
  ADMIN,
  auditActions,
  resetDatabase,
  roomRow,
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

test.beforeEach(async () => {
  await resetDatabase();
  await addUser({ ...BEA, role: 'manager' });
  await addUser({ ...CARL, role: 'user' });
});

test('an admin sets up a site, equipment and a room, edits it, then deletes it', async ({
  page,
}) => {
  await signIn(page, ADMIN.email, ADMIN.password);

  await page.goto('/en/sites');
  const addSiteRow = page.getByRole('listitem').first();
  await addSiteRow.locator('input[name=name]').fill('Casablanca HQ');
  await addSiteRow.locator('input[name=timezone]').fill('Africa/Casablanca');
  await addSiteRow.getByRole('button', { name: 'Add a site' }).click();
  await expect(page.locator('input[name=name]').nth(1)).toHaveValue('Casablanca HQ');

  await page.goto('/en/equipment');
  for (const name of ['Projector', 'Whiteboard']) {
    const row = page.getByRole('listitem').first();
    await row.locator('input[name=name]').fill(name);
    await row.getByRole('button', { name: 'Add equipment' }).click();
    await expect(page.locator(`input[name=name][value="${name}"]`)).toBeVisible();
  }

  await page.goto('/en/rooms/new');
  await page.getByLabel('Name').fill('Atlas');
  await page.getByLabel('Capacity (people)').fill('12');
  await page.getByLabel('Floor').fill('1');
  await page.getByLabel('Opens at').fill('09:00');
  await page.getByLabel('Closes at').fill('18:00');
  await page.getByLabel('Maximum duration (minutes)').fill('120');
  await page.getByLabel('Projector').check();
  await page.getByRole('button', { name: 'Create room' }).click();
  await expect(page).toHaveURL(/\/en\/rooms$/);
  const listRow = page.getByRole('row', { name: /Atlas/ });
  await expect(listRow).toContainText('Casablanca HQ');
  await expect(listRow).toContainText('12');
  await expect(listRow).toContainText('Projector');
  await expect(listRow).toContainText('In service');

  await page.getByRole('link', { name: 'Atlas' }).click();
  await expect(page.getByLabel('Opens at')).toHaveValue('09:00');
  await expect(page.getByLabel('Maximum duration (minutes)')).toHaveValue('120');
  await expect(page.getByLabel('Projector')).toBeChecked();
  await expect(page.getByLabel('Whiteboard')).not.toBeChecked();

  await page.getByLabel('Capacity (people)').fill('6');
  await page.getByLabel('Whiteboard').check();
  await page.getByLabel('In service').uncheck();
  await page.getByRole('button', { name: 'Save room' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  expect((await roomRow('Atlas'))?.active).toBe(false);
  expect(await auditActions()).toEqual(['room.deactivated']);

  await page.goto('/en/rooms');
  await expect(page.getByRole('row', { name: /Atlas/ })).toContainText('Out of service');
  await expect(page.getByRole('row', { name: /Atlas/ })).toContainText('Projector, Whiteboard');

  await page.getByRole('link', { name: 'Atlas' }).click();
  await page.getByRole('button', { name: 'Delete room' }).click();
  await expect(page).toHaveURL(/\/en\/rooms$/);
  await expect(page.getByText('No rooms yet.')).toBeVisible();
  expect(await roomRow('Atlas')).toBeUndefined();
});

test('invalid input and duplicate names are explained', async ({ page }) => {
  const siteId = await addSite('HQ');
  await addRoom(siteId, 'Atlas');
  await signIn(page, ADMIN.email, ADMIN.password);

  await page.goto('/en/rooms/new');
  await page.getByLabel('Name').fill('atlas');
  await page.getByRole('button', { name: 'Create room' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'This name is already used.' }),
  ).toBeVisible();

  await page.getByLabel('Name').fill('Rif');
  await page.getByLabel('Opens at').fill('18:00');
  await page.getByLabel('Closes at').fill('09:00');
  await page.getByRole('button', { name: 'Create room' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Please check the fields' }),
  ).toBeVisible();

  await page.goto('/en/sites');
  const row = page.getByRole('listitem').first();
  await row.locator('input[name=name]').fill('hq');
  await row.getByRole('button', { name: 'Add a site' }).click();
  await expect(page.getByText('This name is already used.')).toBeVisible();
  await row.locator('input[name=name]').fill('Elsewhere');
  await row.locator('input[name=timezone]').fill('Mars/Olympus');
  await row.getByRole('button', { name: 'Add a site' }).click();
  await expect(page.getByText('Please check the fields')).toBeVisible();
});

test('a site with rooms cannot be deleted, and a booked room is deactivated, not deleted', async ({
  page,
}) => {
  const siteId = await addSite('HQ');
  const roomId = await addRoom(siteId, 'Atlas');
  await addBooking(roomId, ADMIN.email);
  await signIn(page, ADMIN.email, ADMIN.password);

  await page.goto('/en/sites');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('This site still has rooms.')).toBeVisible();

  await page.goto(`/en/rooms/${roomId}`);
  await page.getByRole('button', { name: 'Delete room' }).click();
  await expect(
    page.getByText('it was taken out of service instead of being deleted'),
  ).toBeVisible();
  expect((await roomRow('Atlas'))?.active).toBe(false);
  expect(await auditActions()).toEqual(['room.deactivated']);
});

test('a manager manages rooms and equipment but not sites', async ({ page }) => {
  const siteId = await addSite('HQ');
  await addRoom(siteId, 'Atlas');
  await signIn(page, BEA.email, BEA.password);
  await expect(page.getByRole('link', { name: 'Rooms' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Equipment' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sites' })).toHaveCount(0);

  await page.goto('/en/sites');
  await expect(page).toHaveURL(/\/en$/);

  await page.goto('/en/equipment');
  const row = page.getByRole('listitem').first();
  await row.locator('input[name=name]').fill('Phone');
  await row.getByRole('button', { name: 'Add equipment' }).click();
  await expect(page.locator('input[name=name][value="Phone"]')).toBeVisible();

  await page.goto('/en/rooms');
  await expect(page.getByRole('link', { name: 'Atlas' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New room' })).toBeVisible();
});

test('a regular user only reads the room list', async ({ page }) => {
  const siteId = await addSite('HQ');
  const roomId = await addRoom(siteId, 'Atlas');
  await addEquipment('Projector');
  await signIn(page, CARL.email, CARL.password);

  await expect(page.getByRole('link', { name: 'Equipment' })).toHaveCount(0);
  await page.goto('/en/rooms');
  await expect(page.getByRole('row', { name: /Atlas/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Atlas' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'New room' })).toHaveCount(0);

  for (const path of ['/en/rooms/new', `/en/rooms/${roomId}`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/en\/rooms$/);
  }
  for (const path of ['/en/sites', '/en/equipment']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/en$/);
  }
});

test('an unknown room id gives a not-found page', async ({ page }) => {
  await signIn(page, ADMIN.email, ADMIN.password);
  const response = await page.goto('/en/rooms/00000000-0000-4000-8000-000000000000');
  expect(response?.status()).toBe(404);
  const bad = await page.goto('/en/rooms/not-a-uuid');
  expect(bad?.status()).toBe(404);
});

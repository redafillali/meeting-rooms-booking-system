import { expect, type Page } from '@playwright/test';

export async function signIn(page: Page, email: string, password: string, locale = 'en') {
  await page.goto(`/${locale}/login`);
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}$`));
}

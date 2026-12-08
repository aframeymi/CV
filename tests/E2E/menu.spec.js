// The profile menu in the navbar opens and closes when the picture or the name is clicked
import { expect, test } from '@playwright/test';

test('the profile menu opens and closes', async ({ page }) => {
  await page.goto('/');
  const menu = page.locator('#hiddenLinks');
  await expect(menu).toBeHidden();

  await page.locator('#navprofile').click();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Sign in' })).toBeVisible();

  await page.locator('#navprofile').click();
  await expect(menu).toBeHidden();
});

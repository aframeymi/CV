// Every public page loads, and its scripts run without errors under the Content Security Policy
import { expect, test } from '@playwright/test';
import { collectConsoleErrors } from './helpers.js';

const publicPages = ['/', '/sign_in', '/sign_up', '/graph', '/report', '/track'];

for (const path of publicPages) {
  test(`${path} loads without errors in the browser`, async ({ page }) => {
    const errors = collectConsoleErrors(page);

    const response = await page.goto(path);
    await page.waitForLoadState('networkidle');

    expect(response.status()).toBe(200);
    await expect(page.locator('.navbar')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

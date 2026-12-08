// The neighborhood list of the report form follows the chosen city. The form is never sent.
import { expect, test } from '@playwright/test';

test('choosing a city fills the neighborhood list with that city only', async ({ page }) => {
  await page.goto('/report');
  const neighborhoods = page.locator('#neighborhoodId');
  await expect(neighborhoods).toBeDisabled();

  const cities = JSON.parse(await page.locator('#cities-data').textContent());
  const city = cities.find((candidate) => candidate.neighborhoods.length > 0);
  test.skip(!city, 'The database has no city with neighborhoods');

  await page.locator('#city').selectOption(city.id);

  await expect(neighborhoods).toBeEnabled();
  const shown = await neighborhoods.locator('option:not([value=""])').allTextContents();
  expect(shown).toEqual(city.neighborhoods.map((neighborhood) => neighborhood.name));

  await page.locator('#city').selectOption('');
  await expect(neighborhoods).toBeDisabled();
});

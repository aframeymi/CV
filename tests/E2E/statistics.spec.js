// The graph page draws its charts, and the home page shows the real report counts
import { expect, test } from '@playwright/test';

async function readStatistics(page) {
  const response = await page.request.get('/api/stats');
  return response.json();
}

test('the graph page draws both charts from the public totals', async ({ page }) => {
  const { countsByStatus } = await readStatistics(page);
  await page.goto('/graph');

  // This function runs inside the browser, where Chart.js is loaded
  const drawnCounts = await page.waitForFunction(() => {
    const chart = globalThis.Chart?.getChart('statusChart');
    const neighborhoodChart = globalThis.Chart?.getChart('neighborhoodChart');
    return chart && neighborhoodChart && chart.data.datasets[0].data;
  });

  expect(await drawnCounts.jsonValue()).toEqual(countsByStatus.map((entry) => entry.count));
});

test('the home page shows the report counts from the database', async ({ page }) => {
  const { countsByStatus } = await readStatistics(page);
  const total = countsByStatus.reduce((sum, entry) => sum + entry.count, 0);

  await page.goto('/');

  await expect(page.locator('#recordedCount')).toHaveText(String(total));
});

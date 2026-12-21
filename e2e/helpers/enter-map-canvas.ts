import type { Page } from '@playwright/test';

/** Start existing network, evidence and governance journeys in the full workspace. */
export async function enterMapCanvas(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Workspace menu' }).click();
  await page.getByRole('link', { name: 'Map canvas', exact: true }).click();
  await page.getByRole('navigation', { name: 'Primary' }).waitFor({state: 'attached'});
}

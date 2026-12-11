import type { Page } from '@playwright/test';

export async function openWorkspacePanel(page: Page): Promise<void> {
  const trigger = page.getByRole('button', { name: 'Filters & status', exact: true });
  await trigger.waitFor({ state: 'visible' });
  if ((await trigger.getAttribute('aria-expanded')) === 'false') {
    await trigger.click();
  }
}

import { test, expect } from '@playwright/test';

test('a planner can challenge an ECN, approve a preference and undo it without network calls from the workbench', async ({page}) => {
  const requests:string[]=[];
  page.on('request', request=>{
    if (!request.isNavigationRequest() && request.frame()!==page.mainFrame() && /^https?:/.test(request.url())) {
      requests.push(request.url());
    }
  });
  await page.goto('/canvas');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('button',{name:'Engineering change workbench'}).click();
  const frame=page.frameLocator('iframe[title="Engineering change workbench"]');
  const click=(name:string)=>frame.getByRole('button',{name,exact:true}).click();
  const headline=frame.getByRole('heading',{level:1});
  await expect(headline).toContainText('$18,400');
  await expect(frame.getByRole('button',{name:'Log decision · B'})).toBeEnabled();
  await click('Dark mode');
  await expect(frame.locator('html')).toHaveAttribute('data-theme','command');
  await click('Inventory shortage');
  await expect(headline).toContainText('$28,500');
  await click('MES unavailable');
  await expect(frame.getByRole('alert')).toContainText('42 min old');
  await expect(frame.getByRole('button',{name:'Log decision · B'})).toBeDisabled();
  await click('Conflicting BOM units');
  await expect(frame.getByRole('alert')).toContainText('EA / KG');
  await click('Revision B → C');
  await click('Log decision · B');
  await click('Record outcome');
  await click('Propose lesson');
  await click('Replay 16 checks');
  await click('Approve local lesson');
  await expect(frame.locator('main')).toContainText('at 11:00');
  await click('Roll back lesson');
  await expect(frame.locator('main')).toContainText('at 10:00');
  const download=page.waitForEvent('download');
  await frame.getByRole('button',{name:/Export JSONL/}).click();
  expect((await download).suggestedFilename()).toBe('F50-ECN-4418.jsonl');
  await page.getByRole('button',{name:/Return to Facility Twin/}).click();
  await expect(page.getByRole('button',{name:'Dark mode'})).toHaveAttribute('aria-pressed','true');
  expect(requests).toEqual([]);
});

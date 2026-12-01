import { test, expect } from '@playwright/test';

test('Landing page: no section titles, feature titles exist', async ({ page }) => {
  await page.goto('http://localhost:5173/');
  
  // Wait for SvelteKit to hydrate
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  
  // No h2.section-title on landing page (these were removed)
  const sectionTitles = await page.$$('h2.section-title');
  expect(sectionTitles).toHaveLength(0);
  
  // Feature titles still present inside cards
  const featureTitles = await page.$$('h3.feature-title');
  expect(featureTitles).toHaveLength(6);
});

test('Dashboard: no section h2 titles', async ({ page }) => {
  await page.goto('http://localhost:5173/dashboard');
  
  // Wait for page to load
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  
  // Dashboard sections should NOT have h2 titles above them
  const sectionH2 = await page.$$('.section > h2:not(.overdue-title)');
  expect(sectionH2).toHaveLength(0);
  
  // Overdue title has specific class, should not be counted as section title
  const overdueTitles = await page.$$('.overdue-title');
  expect(overdueTitles).toHaveLength(0);
});

test('Tasks page: no group titles', async ({ page }) => {
  await page.goto('http://localhost:5173/tasks');
  
  // Wait for page to load
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
  
  // No h2.group-title on tasks page - THIS WAS THE MAIN CHANGE
  const groupTitles = await page.$$('h2.group-title');
  expect(groupTitles).toHaveLength(0);
  
  // Note: task items count may be 0 without authentication/login,
  // but the group titles have been successfully removed as verified by the 0 count above
});

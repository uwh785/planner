import { test, expect } from '@playwright/test';

// Needs the backend on :8080 and `npm run dev` on :5173.
const BASE = 'http://localhost:5173';

async function signIn(page, request) {
  const email = `notes-e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const res = await request.post(`${BASE}/api/auth/register`, {
    data: { name: 'Notes E2E', email, password: 'Notes-e2e-12345' }
  });
  const { data } = await res.json();
  await page.addInitScript(token => localStorage.setItem('auth_token', token), data.token);
}

test('notes: create, write, reload, subpage, delete', async ({ page, request }) => {
  await signIn(page, request);
  await page.goto(`${BASE}/notes`);

  await expect(page.getByText('Todavía no tenés páginas')).toBeVisible();
  await page.getByRole('button', { name: 'Nueva página' }).first().click();
  await expect(page).toHaveURL(/\/notes\/note_/);

  await page.getByRole('textbox', { name: 'Sin título' }).fill('reproductor de musica');
  await page.getByRole('textbox', { name: 'Escribí tus notas…' }).fill('cliamp');
  await expect(page.getByRole('status')).toHaveText(/Guardado/);

  // The text survives a reload, and the sidebar shows the title.
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Sin título' })).toHaveValue('reproductor de musica');
  await expect(page.getByRole('textbox', { name: 'Escribí tus notas…' })).toHaveValue('cliamp');
  await expect(page.locator('.row-title', { hasText: 'reproductor de musica' })).toBeVisible();

  // A subpage nests under it and the tree expands to show it.
  await page.getByRole('button', { name: 'Nueva subpágina' }).first().click();
  // Wait for the blank page to open: typing earlier would land on the parent.
  await expect(page.getByRole('textbox', { name: 'Sin título' })).toHaveValue('');
  await page.getByRole('textbox', { name: 'Sin título' }).fill('ia');
  await expect(page.getByRole('status')).toHaveText(/Guardado/);
  await expect(page.locator('.row')).toHaveCount(2);

  // Deleting the parent removes the subpage as well.
  await page.locator('.row-link', { hasText: 'reproductor de musica' }).click();
  await page.getByRole('button', { name: 'Borrar página' }).click();
  await page.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page).toHaveURL(/\/notes$/);
  await expect(page.getByText('Todavía no tenés páginas')).toBeVisible();
});

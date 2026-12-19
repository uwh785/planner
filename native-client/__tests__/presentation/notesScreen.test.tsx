import { fireEvent, screen } from '@testing-library/react-native';
import { renderSignedIn, type Rendered } from '../helpers/renderApp';

let env: Rendered;

async function open(locale: 'es' | 'en' = 'en') {
  env = await renderSignedIn({ locale });
  fireEvent.press(
    await screen.findByRole('tab', {
      name: locale === 'es' ? 'Notas' : 'Notes',
    }),
  );
  await screen.findByRole('header', {
    name: locale === 'es' ? 'Notas' : 'Notes',
  });
}

describe('Notes tab', () => {
  it('shows the empty state with a way to start', async () => {
    await open();
    expect(await screen.findByText('You have no pages yet')).toBeTruthy();
    expect(screen.getByText('Create a page to start writing.')).toBeTruthy();
  });

  it('speaks Spanish', async () => {
    await open('es');
    expect(await screen.findByText('Todavía no tienes páginas')).toBeTruthy();
  });

  it('lists top-level pages and hides subpages until expanded', async () => {
    const a = await env_seed();
    expect(await screen.findByText('Trips')).toBeTruthy();
    expect(screen.queryByText('Lisbon')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Expand' }));
    expect(await screen.findByText('Lisbon')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Collapse' }));
    expect(screen.queryByText('Lisbon')).toBeNull();
    expect(a).toBeTruthy();
  });

  it('calls a page without a title "Untitled"', async () => {
    await open();
    await env.world.notes.create({});
    expect(await screen.findByText('Untitled')).toBeTruthy();
  });

  it('shows a page whose parent is missing at the top level', async () => {
    await open();
    await env.world.notes.create({ title: 'Lost', parentId: 'gone' });
    expect(await screen.findByText('Lost')).toBeTruthy();
  });

  it('"New page" creates a blank page and opens it', async () => {
    await open();
    fireEvent.press(screen.getByRole('button', { name: 'New page' }));
    expect(await screen.findByLabelText('Untitled')).toBeTruthy();
    const [page] = await env.world.notes.list();
    expect(page).toMatchObject({ title: '', body: '', parentId: null });
  });

  it('the row "+" creates a subpage under that page and opens it', async () => {
    await open();
    const parent = await env.world.notes.create({ title: 'Trips' });
    fireEvent.press(await screen.findByRole('button', { name: 'New subpage' }));
    await screen.findByLabelText('Untitled');
    const pages = await env.world.notes.list();
    expect(pages).toHaveLength(2);
    expect(pages[1]!.parentId).toBe(parent.id);
  });

  it('pressing a row opens the page', async () => {
    await open();
    await env.world.notes.create({ title: 'Trips', body: 'Pack light' });
    fireEvent.press(await screen.findByText('Trips'));
    expect(await screen.findByDisplayValue('Pack light')).toBeTruthy();
  });
});

async function env_seed() {
  await open();
  const a = await env.world.notes.create({ title: 'Trips' });
  await env.world.notes.create({ title: 'Lisbon', parentId: a.id });
  return a;
}

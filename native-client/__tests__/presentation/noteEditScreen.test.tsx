import { AppState } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { Note } from '@/domain';
import { flushAsync } from '../helpers/plannerWorld';
import { renderSignedIn, type Rendered } from '../helpers/renderApp';
import { outboxSummary } from '../helpers/testRepositories';

let env: Rendered;
const settle = () => act(async () => flushAsync());

async function openPage(
  seed: { title?: string; body?: string; parentId?: string | null } = {},
  locale: 'es' | 'en' = 'en',
) {
  env = await renderSignedIn({ locale });
  const page = await env.world.notes.create(seed);
  fireEvent.press(
    await screen.findByRole('tab', {
      name: locale === 'es' ? 'Notas' : 'Notes',
    }),
  );
  fireEvent.press(await screen.findByText(page.title || 'Untitled'));
  await screen.findByLabelText('Untitled');
  return page;
}
const stored = async (id: string): Promise<Note> =>
  (await env.world.notes.get(id))!;

describe('the note editor', () => {
  it('opens a page with its title and text', async () => {
    await openPage({ title: 'Trips', body: 'Pack light' });
    expect(screen.getByDisplayValue('Trips')).toBeTruthy();
    expect(screen.getByDisplayValue('Pack light')).toBeTruthy();
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('autosaves after a pause and shows Saving then Saved', async () => {
    const page = await openPage({ title: 'Trips' });
    fireEvent.changeText(screen.getByLabelText('Untitled'), 'Trips 2027');
    expect(screen.getByText('Saving…')).toBeTruthy();
    expect((await stored(page.id)).title).toBe('Trips');
    await waitFor(
      async () => expect((await stored(page.id)).title).toBe('Trips 2027'),
      { timeout: 3000 },
    );
    await screen.findByText('Saved');
  });

  it('saves the last text when leaving before the pause ends', async () => {
    const page = await openPage({ title: 'Trips' });
    fireEvent.changeText(screen.getByLabelText('Untitled'), 'Quick edit');
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await settle();
    await waitFor(async () =>
      expect((await stored(page.id)).title).toBe('Quick edit'),
    );
  });

  it('saves when the app goes to the background', async () => {
    let onChange: (state: string) => void = () => undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _: string,
      handler: (state: string) => void,
    ) => {
      onChange = handler;
      return { remove: jest.fn() };
    }) as never);
    const page = await openPage({ title: 'Trips' });
    fireEvent.changeText(
      screen.getByLabelText('Untitled'),
      'Before background',
    );
    await act(async () => {
      onChange('background');
      await flushAsync();
    });
    expect((await stored(page.id)).title).toBe('Before background');
  });

  it('puts the cursor in the title of a blank page', async () => {
    env = await renderSignedIn();
    fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
    fireEvent.press(await screen.findByRole('button', { name: 'New page' }));
    const title = await screen.findByLabelText('Untitled');
    expect(title.props.autoFocus).toBe(true);
  });

  it('moves the page under another and back to the top level', async () => {
    env = await renderSignedIn();
    const other = await env.world.notes.create({ title: 'Trips' });
    const page = await env.world.notes.create({ title: 'Lisbon' });
    fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
    fireEvent.press(await screen.findByText('Lisbon'));
    await screen.findByDisplayValue('Lisbon');
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('button', { name: 'Move to' }));
    // The page itself is not offered as a parent.
    expect(screen.queryByRole('radio', { name: 'Lisbon' })).toBeNull();
    fireEvent.press(screen.getByRole('radio', { name: 'Trips' }));
    await act(async () => flushAsync());
    await waitFor(async () =>
      expect((await stored(page.id)).parentId).toBe(other.id),
    );
    fireEvent.press(screen.getByRole('radio', { name: 'Top level' }));
    await waitFor(async () =>
      expect((await stored(page.id)).parentId).toBeNull(),
    );
  });

  it('does not offer a subpage as the new parent', async () => {
    env = await renderSignedIn();
    const a = await env.world.notes.create({ title: 'Trips' });
    await env.world.notes.create({ title: 'Lisbon', parentId: a.id });
    fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
    fireEvent.press(await screen.findByText('Trips'));
    await screen.findByDisplayValue('Trips');
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('button', { name: 'Move to' }));
    expect(screen.queryByRole('radio', { name: 'Lisbon' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Trips' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Top level' })).toBeTruthy();
  });

  it('deletes in two steps, with its subpages, and returns to the tree', async () => {
    env = await renderSignedIn();
    const a = await env.world.notes.create({ title: 'Trips' });
    await env.world.notes.create({ title: 'Lisbon', parentId: a.id });
    fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
    fireEvent.press(await screen.findByText('Trips'));
    await screen.findByDisplayValue('Trips');
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('button', { name: 'Delete page' }));
    expect(await env.world.notes.get(a.id)).not.toBeNull();
    expect(screen.getByText('Delete this page and its subpages?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Yes, delete' }));
    await screen.findByText('You have no pages yet');
    expect(await env.world.notes.list()).toEqual([]);
    expect(await outboxSummary(env.world.db)).toEqual([]);
  });

  it('shows an error with Retry when saving fails, and keeps the text', async () => {
    const page = await openPage({ title: 'Trips' });
    const fail = jest
      .spyOn(env.world.db, 'transaction')
      .mockRejectedValueOnce(new Error('disk'));
    fireEvent.changeText(screen.getByLabelText('Untitled'), 'Keep me');
    await screen.findByText('Could not save. Your changes are still here.');
    fail.mockRestore();
    fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText('Saved');
    expect((await stored(page.id)).title).toBe('Keep me');
  });

  it('keeps the text on screen when another device deletes the page meanwhile', async () => {
    env = await renderSignedIn();
    await env.world.notes.create({ title: 'Trips' });
    fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
    fireEvent.press(await screen.findByText('Trips'));
    await screen.findByDisplayValue('Trips');
    // Another device deleted it and the pull applied the tombstone.
    await env.world.remoteChanges.applyRemoteChanges({
      cursor: 9,
      notes: [
        {
          note_id: (await env.world.notes.list())[0]!.id,
          deleted: true,
          updated_at: 5000,
        },
      ],
    });
    await settle();
    expect(screen.getByDisplayValue('Trips')).toBeTruthy();
    expect(screen.queryByText('That page does not exist.')).toBeNull();
  });
});

describe('the note editor and other devices', () => {
  it('shows a long body of 4-byte characters whole', async () => {
    const long = '😀'.repeat(15000); // 15000 characters, 30000 UTF-16 units
    env = await renderSignedIn();
    await env.world.notes.create({ title: 'Big', body: long });
    fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
    fireEvent.press(await screen.findByText('Big'));
    const body = await screen.findByLabelText('Write your notes…');
    expect(body.props.value).toBe(long);
    expect(body.props.maxLength).toBeGreaterThanOrEqual(long.length);
  });

  it('does not undo a move made on another device when the text is edited', async () => {
    env = await renderSignedIn();
    const home = await env.world.notes.create({ title: 'Home' });
    const page = await env.world.notes.create({ title: 'Lisbon' });
    await env.world.db.execute('DELETE FROM outbox'); // both already synced
    fireEvent.press(await screen.findByRole('tab', { name: 'Notes' }));
    fireEvent.press(await screen.findByText('Lisbon'));
    await screen.findByDisplayValue('Lisbon');
    await env.world.remoteChanges.applyRemoteChanges({
      cursor: 5,
      notes: [
        {
          note_id: page.id,
          parent_id: home.id,
          title: 'Lisbon',
          body: '',
          created_at: page.createdAt,
          updated_at: 9_999_999,
          deleted: false,
        },
      ],
    });
    fireEvent.changeText(screen.getByLabelText('Untitled'), 'Lisbon 2027');
    await waitFor(
      async () => expect((await stored(page.id)).title).toBe('Lisbon 2027'),
      { timeout: 3000 },
    );
    expect((await stored(page.id)).parentId).toBe(home.id);
  });
});

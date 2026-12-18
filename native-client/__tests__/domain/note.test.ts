import { ValidationError, normalizeNote, type Note } from '@/domain';

const note = (over: Partial<Note> = {}): Note => ({
  id: 'note_1',
  parentId: null,
  title: 'Idea',
  body: 'texto',
  createdAt: 1,
  updatedAt: 1,
  deleted: false,
  ...over,
});

describe('normalizeNote', () => {
  it('trims the title and accepts an empty title and body', () => {
    expect(normalizeNote(note({ title: '  Hola  ' })).title).toBe('Hola');
    const blank = normalizeNote(note({ title: '', body: '' }));
    expect(blank).toMatchObject({ title: '', body: '' });
  });

  it('refuses a title over 200 characters and a body over 20000', () => {
    expect(() => normalizeNote(note({ title: 'a'.repeat(201) }))).toThrow(
      ValidationError,
    );
    expect(() => normalizeNote(note({ body: 'a'.repeat(20001) }))).toThrow(
      ValidationError,
    );
    expect(normalizeNote(note({ body: 'a'.repeat(20000) })).body).toHaveLength(
      20000,
    );
  });

  it('counts characters, not bytes', () => {
    expect(normalizeNote(note({ title: 'ñ'.repeat(200) })).title).toHaveLength(
      200,
    );
    expect(() => normalizeNote(note({ title: '😀'.repeat(201) }))).toThrow(
      ValidationError,
    );
  });

  it('refuses a NUL in the title or body', () => {
    expect(() => normalizeNote(note({ title: 'a\0b' }))).toThrow(
      ValidationError,
    );
    expect(() => normalizeNote(note({ body: 'a\0b' }))).toThrow(
      ValidationError,
    );
  });

  it('refuses a page that is its own parent and maps an empty parent to null', () => {
    expect(() => normalizeNote(note({ parentId: 'note_1' }))).toThrow(
      ValidationError,
    );
    expect(normalizeNote(note({ parentId: '' })).parentId).toBeNull();
  });

  it('refuses ids over 64 characters', () => {
    expect(() => normalizeNote(note({ parentId: 'p'.repeat(65) }))).toThrow(
      ValidationError,
    );
  });
});

<script>
  import { onDestroy, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { api } from '$lib/api.svelte.js';
  import { t } from '$lib/i18n.svelte.js';
  import { N, saveNote, removeNote, noteErrorKey } from '$lib/notes.svelte.js';
  import { pickerRows } from '$lib/notes.js';
  import { ArrowLeft, Trash2 } from '@lucide/svelte';

  const SAVE_DELAY_MS = 800;

  const id = $derived($page.params.id);

  let note = $state(null); // the page as loaded: its id is what saves target
  let title = $state('');
  let body = $state('');
  let parentId = $state(null);
  // loading | saved | saving | error | missing | loadError
  let status = $state('loading');
  let errorKey = $state('noteSaveFailed');
  let confirmingDelete = $state(false);

  let dirty = false;
  let timer = null;
  let saving = null;
  const parentOptions = $derived(note ? pickerRows(N.items, note.note_id) : []);

  // A save that did not go through, kept so Retry (or leaving) tries it again.
  let failed = null;

  // Only the id starts a load; what load reads and writes must not re-run it.
  $effect(() => {
    const next = id;
    untrack(() => load(next));
  });

  async function load(noteId) {
    // Take what is pending off the screen's state at once: the inputs belong
    // to the next page from here on, and typing into them must not reach this one.
    clearTimeout(timer);
    const leaving = dirty && note ? { id: note.note_id, payload: { title, body, parent_id: parentId } } : null;
    dirty = false;
    note = null;
    confirmingDelete = false;
    status = 'loading';
    if (saving) await saving;
    if (leaving) await persist(leaving.id, leaving.payload);
    try {
      const loaded = await api(`/api/notes/${noteId}`);
      if (noteId !== id) return;
      note = loaded;
      title = loaded.title;
      body = loaded.body;
      parentId = loaded.parent_id ?? null;
      status = failed ? 'error' : 'saved';
    } catch (e) {
      if (noteId !== id) return;
      status = e.status === 404 ? 'missing' : 'loadError';
    }
  }

  function touched() {
    dirty = true;
    status = 'saving';
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY_MS);
  }

  // persist saves one page's fields and reports whether it went through.
  function persist(target, payload) {
    saving = (async () => {
      try {
        await saveNote(target, payload);
        if (failed?.id === target) failed = null;
        return true;
      } catch (e) {
        failed = { id: target, payload };
        errorKey = noteErrorKey(e.status);
        status = 'error';
        return false;
      } finally {
        saving = null;
      }
    })();
    return saving;
  }

  // flush saves pending changes now. A failed save stays pending, so the Retry
  // button, the next edit or leaving the page tries again.
  async function flush() {
    clearTimeout(timer);
    if (saving) await saving;
    if (failed && !(await persist(failed.id, failed.payload))) return;
    if (!dirty || !note) return;
    const target = note.note_id;
    const payload = { title, body, parent_id: parentId };
    dirty = false;
    status = 'saving';
    const ok = await persist(target, payload);
    if (ok && note?.note_id === target && !dirty) status = 'saved';
  }

  async function confirmDelete() {
    const target = note.note_id;
    dirty = false;
    failed = null;
    clearTimeout(timer);
    try {
      await removeNote(target);
      goto('/notes');
    } catch (e) {
      errorKey = noteErrorKey(e.status);
      status = 'error';
      confirmingDelete = false;
    }
  }

  onDestroy(() => {
    flush();
  });

  // The browser asks before a tab closes with changes that were not saved.
  function beforeUnload(event) {
    if (dirty) event.preventDefault();
  }
</script>

<svelte:window onbeforeunload={beforeUnload} />

{#if status === 'missing'}
  <p class="state">{t('notesNotFound')}</p>
{:else if status === 'loadError'}
  <p class="state">{t('notesLoadError')}</p>
{:else if !note}
  <p class="state" aria-busy="true"></p>
{:else}
  <article class="note">
    <header class="bar">
      <a href="/notes" class="back" aria-label={t('notesBack')}><ArrowLeft size={18} /></a>
      <span class="save-state" class:failed={status === 'error'} role="status" aria-live="polite">
        {#if status === 'saving'}{t('notesSaving')}
        {:else if status === 'error'}{t(errorKey)}
          <button class="link-btn" onclick={flush}>{t('notesRetry')}</button>
        {:else}{t('notesSaved')}{/if}
      </span>
      <span class="spacer"></span>
      <label class="move">
        <span>{t('notesMoveTo')}</span>
        <select bind:value={parentId} onchange={touched}>
          <option value={null}>{t('notesRoot')}</option>
          {#each parentOptions as option (option.note.note_id)}
            <option value={option.note.note_id}>
              {'  '.repeat(option.depth)}{option.note.title || t('notesUntitled')}
            </option>
          {/each}
        </select>
      </label>
      {#if confirmingDelete}
        <span class="confirm">
          {t('notesDeleteConfirm')}
          <button class="danger" onclick={confirmDelete}>{t('notesDeleteYes')}</button>
        </span>
      {:else}
        <button class="icon-btn" onclick={() => (confirmingDelete = true)} aria-label={t('notesDelete')} title={t('notesDelete')}>
          <Trash2 size={18} />
        </button>
      {/if}
    </header>

    <input
      class="title"
      bind:value={title}
      oninput={touched}
      placeholder={t('notesTitlePlaceholder')}
      aria-label={t('notesTitlePlaceholder')}
      maxlength="200"
    />
    <textarea
      class="body"
      bind:value={body}
      oninput={touched}
      placeholder={t('notesBodyPlaceholder')}
      aria-label={t('notesBodyPlaceholder')}
      maxlength="20000"
    ></textarea>
  </article>
{/if}

<style>
  .state {
    color: var(--text2);
    padding: 48px 0;
    text-align: center;
  }

  .note {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    font-size: 13px;
    color: var(--text2);
    flex-wrap: wrap;
  }

  .spacer {
    flex: 1;
  }

  .back {
    display: none;
    color: var(--text);
    align-items: center;
    min-width: 44px;
    min-height: 44px;
    justify-content: center;
  }

  .save-state.failed {
    color: var(--red);
  }

  .link-btn {
    background: none;
    border: 0;
    color: var(--accent);
    cursor: pointer;
    font-size: inherit;
    text-decoration: underline;
  }

  .move {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .move select {
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 4px 6px;
    max-width: 180px;
    min-height: 32px;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
    border: 0;
    background: transparent;
    color: var(--text2);
    border-radius: 8px;
    cursor: pointer;
  }

  .icon-btn:hover {
    color: var(--red);
    background: var(--surface2);
  }

  .confirm {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--text);
  }

  .danger {
    background: var(--red);
    color: #fff;
    border: 0;
    border-radius: 8px;
    padding: 6px 12px;
    font-weight: 600;
    cursor: pointer;
    min-height: 36px;
  }

  .title {
    width: 100%;
    background: transparent;
    border: 0;
    outline: 0;
    color: var(--text);
    font-size: 36px;
    font-weight: 800;
    letter-spacing: -0.5px;
    padding: 8px 0;
  }

  .title::placeholder,
  .body::placeholder {
    color: var(--text2);
    opacity: 0.6;
  }

  .body {
    width: 100%;
    min-height: 55vh;
    background: transparent;
    border: 0;
    outline: 0;
    resize: none;
    color: var(--text);
    font: inherit;
    font-size: 16px;
    line-height: 1.6;
    field-sizing: content;
  }

  @media (max-width: 639px) {
    .back {
      display: inline-flex;
    }

    .title {
      font-size: 28px;
    }
  }
</style>

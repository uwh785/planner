<script>
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { A } from '$lib/api.svelte.js';
  import { t } from '$lib/i18n.svelte.js';
  import { N, loadNotes, createNote, noteErrorKey } from '$lib/notes.svelte.js';
  import { buildTree, visibleRows } from '$lib/notes.js';
  import { P, loadPlan, limitNotice } from '$lib/plan.svelte.js';
  import { ChevronRight, ChevronDown, FileText, Plus } from '@lucide/svelte';

  let { children } = $props();

  let expanded = $state({});
  let notice = $state('');
  let atLimit = $state(false);

  const openId = $derived($page.params.id ?? null);
  const rows = $derived(visibleRows(buildTree(N.items), expanded));

  $effect(() => {
    if (!A.token) {
      goto('/');
      return;
    }
    loadNotes();
    loadPlan();
  });

  // Opening a page (a link, a reload) shows where it sits in the tree.
  $effect(() => {
    if (!openId || !N.loaded) return;
    const byId = new Map(N.items.map(n => [n.note_id, n]));
    const next = { ...expanded };
    const seen = new Set();
    for (let p = byId.get(openId)?.parent_id; p && byId.has(p) && !seen.has(p); p = byId.get(p).parent_id) {
      seen.add(p);
      next[p] = true;
    }
    if (seen.size && [...seen].some(id => !expanded[id])) expanded = next;
  });

  function toggle(id) {
    expanded = { ...expanded, [id]: !expanded[id] };
  }

  async function add(parentId) {
    notice = '';
    atLimit = false;
    try {
      const created = await createNote(parentId);
      if (parentId) expanded = { ...expanded, [parentId]: true };
      loadPlan({ force: true });
      goto(`/notes/${created.note_id}`);
    } catch (e) {
      if (e.status === 402) {
        notice = limitNotice('notes');
        atLimit = true;
        loadPlan({ force: true });
      } else {
        notice = t(noteErrorKey(e.status));
      }
    }
  }
</script>

<div class="notes-shell" class:has-open={openId}>
  <aside class="sidebar" aria-label={t('notesSidebarLabel')}>
    <div class="sidebar-head">
      <span class="sidebar-title">{t('notesSidebarLabel')}</span>
      <button class="icon-btn" onclick={() => add(null)} aria-label={t('notesNewPage')} title={t('notesNewPage')}>
        <Plus size={18} />
      </button>
    </div>

    {#if notice}
      <p class="notice" role="alert">
        {notice}
        {#if atLimit}<a href="/#pricing" class="notice-link">{t('planUpgradeCta')}</a>{/if}
      </p>
    {/if}

    {#if N.failed && !N.loaded}
      <p class="hint">{t('notesLoadError')}</p>
    {:else if N.loaded && rows.length === 0}
      <div class="empty">
        <strong>{t('notesEmptyTitle')}</strong>
        <span>{t('notesEmptyHint')}</span>
        <button class="btn-new" onclick={() => add(null)}>{t('notesNewPage')}</button>
      </div>
    {:else}
      <ul class="tree">
        {#each rows as row (row.note.note_id)}
          <li class="row" class:current={row.note.note_id === openId} style:padding-left="{row.depth * 16 + 4}px">
            {#if row.hasChildren}
              <button
                class="icon-btn chevron"
                onclick={() => toggle(row.note.note_id)}
                aria-label={row.open ? t('notesCollapse') : t('notesExpand')}
                aria-expanded={row.open}
              >
                {#if row.open}<ChevronDown size={16} />{:else}<ChevronRight size={16} />{/if}
              </button>
            {:else}
              <span class="chevron-gap"></span>
            {/if}
            <a href={`/notes/${row.note.note_id}`} class="row-link" aria-current={row.note.note_id === openId ? 'page' : undefined}>
              <FileText size={16} />
              <span class="row-title">{row.note.title || t('notesUntitled')}</span>
            </a>
            <button class="icon-btn add" onclick={() => add(row.note.note_id)} aria-label={t('notesNewSubpage')} title={t('notesNewSubpage')}>
              <Plus size={16} />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </aside>

  <section class="content">
    {@render children()}
  </section>
</div>

<style>
  .notes-shell {
    display: grid;
    grid-template-columns: 260px minmax(0, 1fr);
    gap: 24px;
    min-height: calc(100vh - 140px);
  }

  .sidebar {
    border-right: 1px solid var(--border);
    padding-right: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .sidebar-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
  }

  .sidebar-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text2);
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }

  .tree {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .row {
    display: flex;
    align-items: center;
    border-radius: 8px;
    min-height: 36px;
  }

  .row:hover,
  .row.current {
    background: var(--surface2);
  }

  .row-link {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text);
    text-decoration: none;
    font-size: 14px;
    min-height: 36px;
  }

  .row-link :global(svg) {
    flex: none;
  }

  .row-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row.current .row-title {
    font-weight: 600;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--text2);
    cursor: pointer;
    flex: none;
  }

  .icon-btn:hover {
    color: var(--text);
    background: var(--border);
  }

  .chevron-gap {
    width: 28px;
    flex: none;
  }

  /* The per-row "+" shows on hover or focus, and always on touch screens. */
  .add {
    opacity: 0;
  }

  .row:hover .add,
  .row:focus-within .add {
    opacity: 1;
  }

  @media (hover: none) {
    .add {
      opacity: 1;
    }
  }

  .notice,
  .hint {
    font-size: 13px;
    color: var(--text2);
  }

  .notice {
    color: var(--orange);
  }

  .notice-link {
    color: var(--accent);
    margin-left: 4px;
  }

  .empty {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 4px;
    font-size: 14px;
    color: var(--text2);
  }

  .empty strong {
    color: var(--text);
  }

  .btn-new {
    align-self: flex-start;
    background: var(--accent);
    color: #fff;
    border: 0;
    border-radius: 8px;
    padding: 8px 14px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    min-height: 44px;
  }

  .content {
    min-width: 0;
  }

  /* Narrow screens: the tree and the page take turns. */
  @media (max-width: 639px) {
    .notes-shell {
      grid-template-columns: minmax(0, 1fr);
    }

    .sidebar {
      border-right: 0;
      padding-right: 0;
    }

    .notes-shell.has-open .sidebar {
      display: none;
    }

    .notes-shell:not(.has-open) .content {
      display: none;
    }
  }
</style>

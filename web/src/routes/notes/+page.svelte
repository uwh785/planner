<script>
  import { t } from '$lib/i18n.svelte.js';
</script>

<p class="select-hint">{t('notesSelectHint')}</p>

<style>
  .select-hint {
    color: var(--text2);
    padding: 48px 0;
    text-align: center;
  }
</style>

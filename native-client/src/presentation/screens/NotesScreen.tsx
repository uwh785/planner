import React, { useMemo, useState } from 'react';
import { buildTree, visibleRows } from '@/application/notes/tree';
import { Frame } from '../components/atoms/Screen';
import { useWideLayout } from '../useWideLayout';
import { InlineMessage } from '../components/atoms/InlineMessage';
import { Tip } from '../components/molecules/Tip';
import { ScreenHeader } from '../components/molecules/ScreenHeader';
import { NotesTree } from '../components/organisms/NotesTree';
import { errorSentence } from '../errorMessages';
import { useI18n } from '../i18n/I18nProvider';
import type { TabScreenProps } from '../navigation/routes';
import { useLiveQuery, usePlanner } from '../plannerContext';

/** Notes: the page tree. A new page opens at once, ready to type. Container. */
export function NotesScreen({ navigation }: TabScreenProps<'Notes'>) {
  const { t } = useI18n();
  const planner = usePlanner();
  const live = useLiveQuery(p => p.queries.watchNotes(), []);
  const data = live.status === 'loading' ? null : live.data;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      visibleRows(buildTree(data?.notes ?? []), expanded).map(row => ({
        id: row.note.id,
        title: row.note.title || t('notesUntitled'),
        depth: row.depth,
        hasChildren: row.hasChildren,
        open: row.open,
      })),
    [data, expanded, t],
  );

  async function add(parentId: string | null) {
    setError(null);
    try {
      const page = await planner.notes.create(parentId);
      if (parentId !== null) {
        setExpanded(current => ({ ...current, [parentId]: true }));
      }
      navigation.navigate('NoteEdit', { noteId: page.id });
    } catch (e) {
      setError(errorSentence(e, t));
    }
  }

  const wide = useWideLayout();
  return (
    <Frame wide={wide}>
      <ScreenHeader
        inline={wide}
        title={t('notesTitle')}
        actions={[{ label: t('notesNewPage'), onPress: () => add(null) }]}
      />
      <Tip id="notes" text={t('tipNotes')} />
      {error ? <InlineMessage kind="error" message={error} /> : null}
      {live.status === 'error' && !data ? (
        <InlineMessage kind="error" message={t('notesLoadError')} />
      ) : null}
      {data ? (
        <NotesTree
          rows={rows}
          onOpen={noteId => navigation.navigate('NoteEdit', { noteId })}
          onToggle={id =>
            setExpanded(current => ({ ...current, [id]: !current[id] }))
          }
          onAddChild={add}
        />
      ) : null}
    </Frame>
  );
}

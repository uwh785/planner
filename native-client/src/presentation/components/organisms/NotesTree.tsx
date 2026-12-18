import React from 'react';
import { FlatList } from 'react-native';
import { useT } from '../../i18n/I18nProvider';
import { EmptyState } from '../molecules/EmptyState';
import { NoteRow, type NoteRowModel } from '../molecules/NoteRow';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';

const makeStyles = (t: Theme) => ({
  content: { paddingHorizontal: t.spacing.md, paddingBottom: t.spacing.lg },
});

/** The visible pages of the tree, or the empty state when there are none. */
export function NotesTree({
  rows,
  onOpen,
  onToggle,
  onAddChild,
}: {
  rows: readonly NoteRowModel[];
  onOpen: (id: string) => void;
  onToggle: (id: string) => void;
  onAddChild: (id: string) => void;
}) {
  const t = useT();
  const styles = useStyles(makeStyles);
  return (
    <FlatList
      data={rows}
      keyExtractor={row => row.id}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      renderItem={({ item }) => (
        <NoteRow
          model={item}
          onOpen={() => onOpen(item.id)}
          onToggle={() => onToggle(item.id)}
          onAddChild={() => onAddChild(item.id)}
        />
      )}
      ListFooterComponent={
        rows.length === 0 ? (
          <EmptyState title={t('notesEmptyTitle')} body={t('notesEmptyHint')} />
        ) : undefined
      }
    />
  );
}

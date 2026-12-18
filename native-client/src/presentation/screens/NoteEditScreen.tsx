import React, { useEffect, useState } from 'react';
import { TextInput } from 'react-native';
import type { Note } from '@/domain';
import { Frame } from '../components/atoms/Screen';
import { ScreenHeader } from '../components/molecules/ScreenHeader';
import { useI18n } from '../i18n/I18nProvider';
import type { ScreenProps } from '../navigation/routes';
import { usePlanner } from '../plannerContext';

/** Placeholder until the editor lands: shows the page, read only. */
export function NoteEditScreen({ navigation, route }: ScreenProps<'NoteEdit'>) {
  const { t } = useI18n();
  const planner = usePlanner();
  const [note, setNote] = useState<Note | null>(null);
  useEffect(() => {
    planner.queries.notes().then(({ notes }) => {
      setNote(notes.find(n => n.id === route.params.noteId) ?? null);
    });
  }, [planner, route.params.noteId]);
  return (
    <Frame>
      <ScreenHeader
        title={t('notesTitle')}
        onBack={() => navigation.goBack()}
      />
      {note ? (
        <>
          <TextInput
            accessibilityLabel={t('notesTitlePlaceholder')}
            value={note.title}
            editable={false}
          />
          <TextInput
            accessibilityLabel={t('notesBodyPlaceholder')}
            value={note.body}
            editable={false}
          />
        </>
      ) : null}
    </Frame>
  );
}

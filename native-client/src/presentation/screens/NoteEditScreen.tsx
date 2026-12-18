import React, { useEffect, useMemo, useState } from 'react';
import { AppState, ScrollView, Text, TextInput, View } from 'react-native';
import { pickerRows } from '@/application/notes/tree';
import { Button } from '../components/atoms/Button';
import { Frame } from '../components/atoms/Screen';
import { ArrowLeft, Ellipsis } from '../components/atoms/icons';
import { IconButton } from '../components/atoms/IconButton';
import { RadioRow } from '../components/atoms/RadioRow';
import { MessageView } from '../components/molecules/MessageView';
import { errorSentence } from '../errorMessages';
import { useAutosave } from '../hooks/useAutosave';
import { useI18n } from '../i18n/I18nProvider';
import type { ScreenProps } from '../navigation/routes';
import { useLiveQuery, usePlanner } from '../plannerContext';
import { useStyles, useTheme } from '../theme';
import type { Theme } from '../theme';

interface Fields {
  title: string;
  body: string;
  parentId: string | null;
  /** The parent is sent only once the user moved the page here. */
  moved: boolean;
}

const makeStyles = (t: Theme) => ({
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.xs,
  },
  status: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    paddingHorizontal: t.spacing.lg,
  },
  statusError: { color: t.colors.danger },
  page: { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.xl },
  title: {
    ...t.typography.title,
    fontWeight: '800' as const,
    color: t.colors.text,
    paddingVertical: t.spacing.sm,
  },
  body: {
    ...t.typography.body,
    color: t.colors.text,
    minHeight: 240,
    textAlignVertical: 'top' as const,
  },
  menu: {
    marginHorizontal: t.spacing.lg,
    marginTop: t.spacing.sm,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radii.control,
    backgroundColor: t.colors.surface,
  },
  menuTitle: {
    ...t.typography.callout,
    color: t.colors.textMuted,
    padding: t.spacing.md,
  },
});

/**
 * One page: a big title and free text, saved as you type. Opening a blank page
 * puts the cursor in the title. The text is seeded once from the stored page;
 * later pulls never overwrite what is being typed. Container.
 */
export function NoteEditScreen({ navigation, route }: ScreenProps<'NoteEdit'>) {
  const { t } = useI18n();
  const planner = usePlanner();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { noteId } = route.params;
  const live = useLiveQuery(p => p.queries.watchNotes(), []);
  const notes = live.status === 'loading' ? null : live.data?.notes ?? null;
  const [fields, setFields] = useState<Fields | null>(null);
  const [blank, setBlank] = useState(false);
  const [menu, setMenu] = useState<'closed' | 'open' | 'move' | 'delete'>(
    'closed',
  );
  const [error, setError] = useState<string | null>(null);

  const autosave = useAutosave(fields, async current => {
    if (current !== null) {
      const { moved, ...patch } = current;
      await planner.notes.save(
        noteId,
        moved ? patch : { title: patch.title, body: patch.body },
      );
    }
  });

  useEffect(() => {
    if (fields !== null || notes === null) {
      return;
    }
    const note = notes.find(n => n.id === noteId);
    if (note) {
      setFields({
        title: note.title,
        body: note.body,
        parentId: note.parentId,
        moved: false,
      });
      setBlank(note.title === '' && note.body === '');
    }
  }, [fields, notes, noteId]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        autosave.flush();
      }
    });
    return () => sub.remove();
  }, [autosave]);

  const parents = useMemo(
    () => (notes === null ? [] : pickerRows(notes, noteId)),
    [notes, noteId],
  );

  function change(patch: Partial<Fields>) {
    setError(null);
    setFields(current =>
      current === null ? current : { ...current, ...patch },
    );
    autosave.touch();
  }

  async function remove() {
    autosave.cancel();
    try {
      await planner.notes.remove(noteId);
      navigation.goBack();
    } catch (e) {
      setError(errorSentence(e, t));
      setMenu('open');
    }
  }

  if (fields === null) {
    return notes !== null ? (
      <MessageView
        title={t('notesNotFound')}
        action={{ label: t('back'), onPress: () => navigation.goBack() }}
      />
    ) : null;
  }

  const statusText =
    autosave.status === 'saving'
      ? t('notesSaving')
      : autosave.status === 'error'
      ? t('notesSaveError')
      : t('notesSaved');

  return (
    <Frame>
      <View style={styles.bar}>
        <IconButton
          icon={ArrowLeft}
          label={t('back')}
          onPress={() => navigation.goBack()}
        />
        <IconButton
          icon={Ellipsis}
          label={t('notesMenu')}
          onPress={() => setMenu(menu === 'closed' ? 'open' : 'closed')}
        />
      </View>
      <Text
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={[
          styles.status,
          autosave.status === 'error' && styles.statusError,
        ]}
      >
        {statusText}
      </Text>
      {autosave.status === 'error' ? (
        <Button
          variant="link"
          label={t('notesRetry')}
          onPress={autosave.retry}
        />
      ) : null}
      {error ? <Text style={styles.statusError}>{error}</Text> : null}
      {menu !== 'closed' ? (
        <View style={styles.menu}>
          <Button
            variant="link"
            label={t('notesMoveTo')}
            onPress={() => setMenu(menu === 'move' ? 'open' : 'move')}
          />
          {menu === 'move' ? (
            <View>
              <RadioRow
                label={t('notesRoot')}
                selected={fields.parentId === null}
                onPress={() => change({ parentId: null, moved: true })}
              />
              {parents.map(row => (
                <RadioRow
                  key={row.note.id}
                  label={`${'  '.repeat(row.depth)}${
                    row.note.title || t('notesUntitled')
                  }`}
                  selected={fields.parentId === row.note.id}
                  onPress={() => change({ parentId: row.note.id, moved: true })}
                />
              ))}
            </View>
          ) : null}
          {menu === 'delete' ? (
            <View>
              <Text style={styles.menuTitle}>{t('notesDeleteConfirm')}</Text>
              <Button
                variant="destructive"
                label={t('notesDeleteYes')}
                onPress={remove}
              />
            </View>
          ) : (
            <Button
              variant="link"
              label={t('notesDelete')}
              onPress={() => setMenu('delete')}
            />
          )}
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
      >
        <TextInput
          accessibilityLabel={t('notesTitlePlaceholder')}
          placeholder={t('notesTitlePlaceholder')}
          placeholderTextColor={colors.textMuted}
          style={styles.title}
          value={fields.title}
          onChangeText={title => change({ title })}
          // Android counts UTF-16 units; never cut a stored title.
          maxLength={Math.max(200, fields.title.length)}
          autoFocus={blank}
          multiline
          blurOnSubmit
        />
        <TextInput
          accessibilityLabel={t('notesBodyPlaceholder')}
          placeholder={t('notesBodyPlaceholder')}
          placeholderTextColor={colors.textMuted}
          style={styles.body}
          value={fields.body}
          onChangeText={body => change({ body })}
          maxLength={Math.max(20000, fields.body.length)}
          multiline
        />
      </ScrollView>
    </Frame>
  );
}

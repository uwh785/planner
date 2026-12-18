import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useT } from '../../i18n/I18nProvider';
import { useStyles, useTheme } from '../../theme';
import type { Theme } from '../../theme';
import { ChevronDown, ChevronRight, Plus } from '../atoms/icons';

export interface NoteRowModel {
  id: string;
  /** Already "Untitled" for a page without a title. */
  title: string;
  depth: number;
  hasChildren: boolean;
  open: boolean;
}

const INDENT = 20;

const makeStyles = (t: Theme) => ({
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    minHeight: t.minTouch,
  },
  side: {
    width: t.minTouch,
    height: t.minTouch,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  title: {
    flex: 1,
    minHeight: t.minTouch,
    justifyContent: 'center' as const,
  },
  titleText: { ...t.typography.body, color: t.colors.text },
  pressed: { opacity: 0.8 },
});

/**
 * One page of the tree: a chevron when it has subpages, its title (opens it)
 * and a "+" for a new subpage. Depth indents the row.
 */
export function NoteRow({
  model,
  onOpen,
  onToggle,
  onAddChild,
}: {
  model: NoteRowModel;
  onOpen: () => void;
  onToggle: () => void;
  onAddChild: () => void;
}) {
  const t = useT();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { paddingLeft: model.depth * INDENT }]}>
      {model.hasChildren ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            model.open ? t('notesCollapse') : t('notesExpand')
          }
          accessibilityState={{ expanded: model.open }}
          onPress={onToggle}
          style={({ pressed }) => [styles.side, pressed && styles.pressed]}
        >
          {model.open ? (
            <ChevronDown size={20} color={colors.textMuted} />
          ) : (
            <ChevronRight size={20} color={colors.textMuted} />
          )}
        </Pressable>
      ) : (
        <View style={styles.side} />
      )}
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.title, pressed && styles.pressed]}
      >
        <Text style={styles.titleText} numberOfLines={2}>
          {model.title}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('notesNewSubpage')}
        onPress={onAddChild}
        style={({ pressed }) => [styles.side, pressed && styles.pressed]}
      >
        <Plus size={20} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

import React from 'react';
import { Pressable, SectionList, Text, View } from 'react-native';
import { useT } from '../../i18n/I18nProvider';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';
import { EmptyState } from '../molecules/EmptyState';
import { TaskCard, type TaskCardModel } from '../molecules/TaskCard';

/**
 * How the completed tasks show: collapsed behind a header (the "All" view),
 * always open (the "Completed" filter) or not at all (other filters).
 */
export type CompletedMode = 'collapsible' | 'open' | 'none';

interface TasksViewProps {
  /** Rendered first inside the scroll: header, quick add, filters. */
  header: React.ReactNode;
  open: readonly TaskCardModel[];
  completed: readonly TaskCardModel[];
  /** The real number of completed tasks, which may exceed `completed`. */
  completedTotal: number;
  completedMode: CompletedMode;
  /** Whether the "All" view has anything at all (decides the empty state). */
  filtered: boolean;
  completing: ReadonlySet<string>;
  completedExpanded: boolean;
  onToggleCompleted: () => void;
  onStartTask: (id: string) => void;
  onPauseTask: (id: string) => void;
  onCompleteTask: (id: string) => void;
  onUndo: (id: string) => void;
  onOpenTask: (id: string) => void;
  /** Cards per row; more than one on a desktop window. */
  columns?: number;
}

interface Section {
  key: 'open' | 'completed';
  /** Rows of cards: one card each on a phone, `columns` on a desktop. */
  data: readonly (readonly TaskCardModel[])[];
}

const rowsOf = (tasks: readonly TaskCardModel[], size: number) =>
  Array.from({ length: Math.ceil(tasks.length / size) }, (_, i) =>
    tasks.slice(i * size, i * size + size),
  );

const makeStyles = (t: Theme) => ({
  content: { paddingBottom: t.spacing.xl },
  inset: { paddingHorizontal: t.spacing.lg },
  row: { flexDirection: 'row' as const, gap: t.spacing.sm },
  cell: { flex: 1, minWidth: 0 },
  heading: {
    ...t.typography.callout,
    color: t.colors.textMuted,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.md,
    paddingBottom: t.spacing.xs,
  },
  completedHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    minHeight: t.minTouch,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.xs,
    gap: t.spacing.sm,
  },
  pressed: { opacity: 0.8 },
  completedTitle: {
    ...t.typography.callout,
    color: t.colors.textMuted,
    flexShrink: 1,
  },
  toggleWord: {
    ...t.typography.callout,
    color: t.colors.accentText,
    textDecorationLine: 'underline' as const,
  },
  caption: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.xs,
  },
  gap: { height: t.spacing.sm },
  header: { paddingBottom: t.spacing.xs },
});

/** The space between two cards. */
function Gap() {
  const styles = useStyles(makeStyles);
  return <View style={styles.gap} />;
}

/** Open task cards, then a collapsed Completed section, under the screen header. */
export function TasksView({
  header,
  open,
  completed,
  completedTotal,
  completedMode,
  filtered,
  completing,
  completedExpanded,
  onToggleCompleted,
  onStartTask,
  onPauseTask,
  onCompleteTask,
  onUndo,
  onOpenTask,
  columns = 1,
}: TasksViewProps) {
  const t = useT();
  const styles = useStyles(makeStyles);
  const expanded = completedMode === 'open' || completedExpanded;
  const sections: Section[] = [{ key: 'open', data: rowsOf(open, columns) }];
  if (completedMode !== 'none' && completedTotal > 0) {
    sections.push({
      key: 'completed',
      data: expanded ? rowsOf(completed, columns) : [],
    });
  }
  const nothingAtAll =
    open.length === 0 && (completedMode === 'none' || completedTotal === 0);
  return (
    <SectionList<readonly TaskCardModel[], Section>
      sections={sections}
      keyExtractor={row => row[0]?.id ?? ''}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={<View style={styles.header}>{header}</View>}
      ItemSeparatorComponent={Gap}
      renderSectionHeader={({ section }) => {
        if (section.key === 'open') {
          return completedMode === 'collapsible' && completedTotal > 0 ? (
            <Text accessibilityRole="header" style={styles.heading}>
              {t('sectionOpen')}
            </Text>
          ) : null;
        }
        if (completedMode === 'open') {
          return (
            <Text accessibilityRole="header" style={styles.heading}>
              {t('completedHeader', { count: completedTotal })}
            </Text>
          );
        }
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('completedHeaderLabel', {
              count: completedTotal,
              state: completedExpanded
                ? t('completedShown')
                : t('completedHidden'),
            })}
            accessibilityState={{ expanded: completedExpanded }}
            onPress={onToggleCompleted}
            style={({ pressed }) => [
              styles.completedHeader,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.completedTitle}>
              {t('completedHeader', { count: completedTotal })}
            </Text>
            <Text style={styles.toggleWord}>
              {completedExpanded ? t('hide') : t('show')}
            </Text>
          </Pressable>
        );
      }}
      renderItem={({ item: row }) => (
        <View style={[styles.inset, styles.row]}>
          {Array.from({ length: columns }, (_, i) => row[i]).map((task, i) => {
            return (
              <View key={task?.id ?? `gap${i}`} style={styles.cell}>
                {task ? (
                  <TaskCard
                    task={task}
                    completing={completing.has(task.id)}
                    onOpen={() => onOpenTask(task.id)}
                    onStart={() => onStartTask(task.id)}
                    onPause={() => onPauseTask(task.id)}
                    onComplete={() => onCompleteTask(task.id)}
                    onUndo={() => onUndo(task.id)}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      renderSectionFooter={({ section }) => {
        if (section.key === 'open' && open.length === 0) {
          if (nothingAtAll) {
            return filtered ? (
              <EmptyState title={t('tasksEmpty')} body={t('tasksNoMatch')} />
            ) : (
              <EmptyState title={t('tasksEmpty')} body={t('tasksEmptyHint')} />
            );
          }
          return (
            <EmptyState
              title={t('nothingOpenTitle')}
              body={t('nothingOpenBody')}
            />
          );
        }
        if (
          section.key === 'completed' &&
          expanded &&
          completedTotal > completed.length
        ) {
          return (
            <View>
              <Text style={styles.caption}>
                {t('completedCap', {
                  shown: completed.length,
                  total: completedTotal,
                })}
              </Text>
            </View>
          );
        }
        return null;
      }}
    />
  );
}

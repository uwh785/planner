import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { MessageKey } from '@/application/i18n';
import { mondayIndexToDow } from '@/application/schedule/scheduleTime';
import { InlineMessage } from '../atoms/InlineMessage';
import { Announcement } from '../molecules/Announcement';
import { ClassCard } from '../molecules/ClassCard';
import { DayTabs } from '../molecules/DayTabs';
import { useT } from '../../i18n/I18nProvider';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';
import type { MessageRef } from '@/application/i18n';
import type { ClassCardModel } from '../../format/classCardModel';

interface ScheduleViewProps {
  /** Rendered first inside the scroll (the screen header). */
  header: React.ReactNode;
  /** The selected weekday, 0 (Sunday) to 6. */
  day: number;
  onChangeDay: (dayOfWeek: number) => void;
  /** That day's classes, by start time. */
  classes: readonly ClassCardModel[];
  /** A message when the classes could not be read. */
  error?: string | null;
  notice?: { id: number; message: MessageRef } | null;
  onOpenClass: (id: string) => void;
  /**
   * Every day's classes, by weekday (0 Sunday to 6). Given, the week shows
   * as seven columns, Monday first, instead of one day at a time.
   */
  week?: ReadonlyMap<number, readonly ClassCardModel[]>;
}

const WEEK = [0, 1, 2, 3, 4, 5, 6].map(mondayIndexToDow);

const makeStyles = (t: Theme) => ({
  content: { paddingBottom: t.spacing.xl },
  body: { paddingHorizontal: t.spacing.lg, gap: t.spacing.md },
  cards: { gap: t.spacing.sm },
  empty: { paddingVertical: t.spacing.lg, alignItems: 'center' as const },
  grid: { flexDirection: 'row' as const, gap: t.spacing.sm },
  column: { flex: 1, minWidth: 0, gap: t.spacing.sm },
  columnHead: {
    minHeight: t.minTouch,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: t.radii.control,
    borderWidth: 1,
    borderColor: t.colors.borderStrong,
  },
  columnHeadOn: {
    borderWidth: 2,
    borderColor: t.colors.accent,
    backgroundColor: t.colors.surface,
  },
  columnName: { ...t.typography.callout, color: t.colors.textMuted },
  columnNameOn: { color: t.colors.accentText, fontWeight: '700' as const },
  columnEmpty: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    textAlign: 'center' as const,
    paddingVertical: t.spacing.md,
  },
  emptyText: {
    ...t.typography.body,
    color: t.colors.textMuted,
    textAlign: 'center' as const,
  },
});

/**
 * The web's Schedule on a phone: the weekday tabs, then the selected day's
 * classes as cards, or one line when the day is free.
 */
export function ScheduleView({
  header,
  day,
  onChangeDay,
  classes,
  error = null,
  notice = null,
  onOpenClass,
  week,
}: ScheduleViewProps) {
  const t = useT();
  const styles = useStyles(makeStyles);
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {header}
      <Announcement notice={notice} />
      <View style={styles.body}>
        {week ? null : (
          <DayTabs
            label={t('scheduleDay')}
            value={day}
            onChange={onChangeDay}
          />
        )}
        <InlineMessage kind="error" message={error} />
        {week ? (
          <View style={styles.grid}>
            {WEEK.map(dow => {
              const on = dow === day;
              const dayClasses = week.get(dow) ?? [];
              return (
                <View key={dow} style={styles.column}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => onChangeDay(dow)}
                    style={[styles.columnHead, on && styles.columnHeadOn]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[styles.columnName, on && styles.columnNameOn]}
                    >
                      {t(`scheduleDayName${dow}` as MessageKey)}
                    </Text>
                  </Pressable>
                  {dayClasses.length === 0 ? (
                    <Text style={styles.columnEmpty}>—</Text>
                  ) : (
                    dayClasses.map(model => (
                      <ClassCard
                        key={model.id}
                        model={model}
                        onPress={() => onOpenClass(model.id)}
                      />
                    ))
                  )}
                </View>
              );
            })}
          </View>
        ) : classes.length === 0 && error === null ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t('scheduleEmptyDay')}</Text>
          </View>
        ) : (
          <View style={styles.cards}>
            {classes.map(model => (
              <ClassCard
                key={model.id}
                model={model}
                onPress={() => onOpenClass(model.id)}
              />
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

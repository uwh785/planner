import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { MessageKey } from '@/application/i18n';
import { mondayIndexToDow } from '@/application/schedule/scheduleTime';
import type { ClassCardModel } from '../../format/classCardModel';
import { hourRange, placeDay } from '../../format/weekGridLayout';
import { useT } from '../../i18n/I18nProvider';
import { useStyles, useTheme } from '../../theme';
import type { Theme } from '../../theme';

/** A class card's text plus where it sits in the day. */
export type WeekClass = ClassCardModel & {
  startMinute: number;
  endMinute: number;
};

interface WeekGridProps {
  /** Every day's classes, by weekday (0 Sunday to 6). */
  week: ReadonlyMap<number, readonly WeekClass[]>;
  /** The highlighted weekday; new classes go to it. */
  day: number;
  onChangeDay: (dayOfWeek: number) => void;
  onOpenClass: (id: string) => void;
}

const WEEK = [0, 1, 2, 3, 4, 5, 6].map(mondayIndexToDow);
const HOUR_HEIGHT = 64;
const GUTTER = 56;
/** Below this height a block shows the subject and time on one line. */
const SHORT_BLOCK = 52;

const pad = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
/** The class color at 12% alpha, for the block's fill: muted caption text stays at 4.5:1 or more on every class color in both themes. */
const tint = (color: string) =>
  /^#[0-9a-f]{6}$/i.test(color) ? `${color}1f` : undefined;

const makeStyles = (t: Theme) => ({
  heads: { flexDirection: 'row' as const, paddingLeft: GUTTER },
  head: {
    flex: 1,
    minHeight: t.minTouch,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: t.radii.control,
  },
  pressed: { opacity: 0.7 },
  headText: { ...t.typography.callout, color: t.colors.textMuted },
  headTextOn: { color: t.colors.accentText, fontWeight: '700' as const },
  // Selected is not color alone: a bar under the name too.
  headBar: {
    marginTop: t.spacing.xxs,
    width: 24,
    height: 3,
    borderRadius: t.radii.pill,
  },
  headBarOn: { backgroundColor: t.colors.accent },
  body: { flexDirection: 'row' as const, marginTop: t.spacing.xs },
  gutter: { width: GUTTER },
  hourLabel: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    position: 'absolute' as const,
    right: t.spacing.xs,
  },
  columns: { flex: 1, flexDirection: 'row' as const },
  hourLine: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: t.colors.border,
  },
  column: {
    flex: 1,
    borderLeftWidth: 1,
    borderColor: t.colors.border,
  },
  slot: { position: 'absolute' as const, paddingHorizontal: 2 },
  block: {
    flex: 1,
    borderRadius: t.radii.control - 2,
    // A full edge in the class color; side stripes are not used (DESIGN.md).
    borderWidth: 1,
    paddingHorizontal: t.spacing.xs,
    paddingVertical: t.spacing.xxs + 2,
    overflow: 'hidden' as const,
    backgroundColor: t.colors.surface2,
  },
  subject: {
    ...t.typography.caption,
    fontWeight: '700' as const,
    color: t.colors.text,
  },
  detail: { ...t.typography.caption, color: t.colors.textMuted },
});

/**
 * The week as a timetable for desktop windows: weekdays across, hours down,
 * each class a block as tall as it lasts and filled with its color, so free
 * time and the order of the days read at a glance.
 */
export function WeekGrid({
  week,
  day,
  onChangeDay,
  onOpenClass,
}: WeekGridProps) {
  const t = useT();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const all = WEEK.flatMap(dow => week.get(dow) ?? []);
  const { from, to } = hourRange(all);
  // Every hour line, the closing one included.
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const height = (to - from) * HOUR_HEIGHT;
  const y = (minute: number) => ((minute - from * 60) / 60) * HOUR_HEIGHT;

  return (
    <View>
      <View style={styles.heads}>
        {WEEK.map(dow => {
          const on = dow === day;
          return (
            <Pressable
              key={dow}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChangeDay(dow)}
              style={({ pressed }) => [styles.head, pressed && styles.pressed]}
            >
              <Text
                numberOfLines={1}
                style={[styles.headText, on && styles.headTextOn]}
              >
                {t(`scheduleDayName${dow}` as MessageKey)}
              </Text>
              <View style={[styles.headBar, on && styles.headBarOn]} />
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.body, { height }]}>
        <View style={styles.gutter}>
          {hours.map(hour => (
            <Text
              key={hour}
              style={[styles.hourLabel, { top: y(hour * 60) - 8 }]}
            >
              {pad(hour)}
            </Text>
          ))}
        </View>
        <View style={styles.columns}>
          {hours.map(hour => (
            <View key={hour} style={[styles.hourLine, { top: y(hour * 60) }]} />
          ))}
          {WEEK.map(dow => (
            <View key={dow} style={styles.column}>
              {placeDay(week.get(dow) ?? []).map(({ item, lane, lanes }) => {
                const color = item.color || colors.accent;
                const top = y(item.startMinute) + 2;
                const blockHeight = y(item.endMinute) - y(item.startMinute) - 4;
                const short = blockHeight < SHORT_BLOCK;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={[item.subject, item.time, item.place]
                      .filter(Boolean)
                      .join(', ')}
                    onPress={() => onOpenClass(item.id)}
                    style={({ pressed }) => [
                      styles.slot,
                      {
                        top,
                        height: blockHeight,
                        left: `${(lane / lanes) * 100}%`,
                        width: `${100 / lanes}%`,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.block,
                        { borderColor: color },
                        tint(color) ? { backgroundColor: tint(color) } : null,
                      ]}
                    >
                      <Text
                        numberOfLines={short ? 1 : 2}
                        style={styles.subject}
                      >
                        {item.subject}
                      </Text>
                      {short ? null : (
                        <>
                          <Text numberOfLines={1} style={styles.detail}>
                            {item.time}
                          </Text>
                          {item.place ? (
                            <Text numberOfLines={1} style={styles.detail}>
                              {item.place}
                            </Text>
                          ) : null}
                        </>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

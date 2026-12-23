import React from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { EVENT_COLORS } from '@/application/calendar/eventColors';
import { Button } from '../atoms/Button';
import { ColorDot } from '../atoms/ColorDot';
import { CalendarDays } from '../atoms/icons';
import { InlineMessage } from '../atoms/InlineMessage';
import { TextField } from '../atoms/TextField';
import { FilterChips } from '../molecules/FilterChips';
import { FormSection } from '../molecules/FormSection';
import { TimeField } from '../molecules/TimeField';
import { useT } from '../../i18n/I18nProvider';
import { useStyles, useTheme } from '../../theme';
import type { Theme } from '../../theme';

export interface EventFormValues {
  title: string;
  /** Local midnight of the event's day. */
  date: number;
  allDay: boolean;
  /** Show on the home panel with a days-left countdown. */
  remind: boolean;
  /** "09:00". */
  startTime: string;
  /** "10:30", or empty for no end. */
  endTime: string;
  location: string;
  description: string;
  color: string;
}

/** The "in N days" date shortcuts, in days from the From date. */
export const SHORTCUT_DAYS = [30, 60, 90] as const;
export type ShortcutDays = (typeof SHORTCUT_DAYS)[number];

/** The web's limits (backend model/event.go). */
export const EVENT_LIMITS = {
  title: 200,
  location: 200,
  description: 5000,
} as const;

interface EventEditFormProps {
  values: EventFormValues;
  /** "Oct 22, 2026". */
  dateText: string;
  /** The day the shortcuts count from, as dateText. */
  fromText: string;
  /** "29 days left" for a day to come, "Today", or null for a past day. */
  daysLeftText: string | null;
  /** The shortcut the form date matches from the From date, if any. */
  shortcut: ShortcutDays | null;
  titleError: string | null;
  /** The start-time or end-before-start sentence, under the times. */
  startError: string | null;
  endError: string | null;
  error: string | null;
  busy: boolean;
  /** Shows Delete. */
  editing: boolean;
  onChange: (patch: Partial<EventFormValues>) => void;
  onPickDate: () => void;
  onPickFrom: () => void;
  /** Sets the date to From plus the days and turns the reminder on. */
  onShortcut: (days: ShortcutDays) => void;
  onPickStart: () => void;
  onPickEnd: () => void;
  onSave: () => void;
  onDelete: () => void;
}

const makeStyles = (t: Theme) => ({
  content: { padding: t.spacing.lg, paddingBottom: t.spacing.xxl },
  // Pairs share a row so the whole form fits a phone screen unscrolled.
  pair: {
    flexDirection: 'row' as const,
    gap: t.spacing.md,
    marginBottom: t.spacing.sm,
  },
  row: {
    flex: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    minHeight: t.minTouch,
    gap: t.spacing.xs,
  },
  rowLabel: { ...t.typography.body, color: t.colors.text, flexShrink: 1 },
  times: { flexDirection: 'row' as const, gap: t.spacing.sm },
  timesWrap: { marginBottom: t.spacing.xs },
  daysLeft: {
    ...t.typography.callout,
    color: t.colors.textMuted,
    marginBottom: t.spacing.xs,
  },
  notes: { minHeight: t.minTouch, textAlignVertical: 'top' as const },
  swatches: { flexDirection: 'row' as const },
  swatch: {
    flex: 1,
    minHeight: t.minTouch,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  // Selected is not color alone: a ring around the dot.
  ring: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  ringOn: { borderColor: t.colors.text },
  actions: {
    flexDirection: 'row' as const,
    gap: t.spacing.sm,
    marginTop: t.spacing.xs,
  },
  action: { flex: 1 },
  clear: { alignItems: 'flex-start' as const, marginBottom: t.spacing.md },
  // The chips bring the screen's side padding themselves, so the row scrolls
  // edge to edge and still starts on the form's margin.
  shortcuts: { marginHorizontal: -t.spacing.lg, marginBottom: t.spacing.xs },
});

/**
 * The web's event form, laid out to fit a phone screen unscrolled: title,
 * the From and event dates with the "in N days" shortcuts, the all-day and
 * reminder switches, start and optional end (hidden for an all-day event),
 * location, notes and a row of the eight color swatches (each named for
 * TalkBack); Delete beside Save when editing.
 */
export function EventEditForm({
  values,
  dateText,
  fromText,
  daysLeftText,
  shortcut,
  titleError,
  startError,
  endError,
  error,
  busy,
  editing,
  onChange,
  onPickDate,
  onPickFrom,
  onShortcut,
  onPickStart,
  onPickEnd,
  onSave,
  onDelete,
}: EventEditFormProps) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const { colors } = useTheme();
  const known = EVENT_COLORS.some(
    c => c.value.toLowerCase() === values.color.toLowerCase(),
  );
  const swatches = [
    ...(known ? [] : [{ value: values.color, label: t('colorCustom') }]),
    ...EVENT_COLORS.map(c => ({ value: c.value, label: t(`color${c.key}`) })),
  ];
  const shortcutOptions = SHORTCUT_DAYS.map(days => ({
    value: String(days),
    label: t('eventInDays', { count: days }),
  }));
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <InlineMessage kind="error" message={error} />
      <TextField
        label={t('eventTitle')}
        value={values.title}
        error={titleError}
        maxLength={EVENT_LIMITS.title}
        onChangeText={title => onChange({ title })}
        returnKeyType="next"
      />
      <View style={styles.pair}>
        <TimeField
          label={t('eventFrom')}
          time={fromText}
          icon={CalendarDays}
          onPress={onPickFrom}
        />
        <TimeField
          label={t('eventDate')}
          time={dateText}
          icon={CalendarDays}
          onPress={onPickDate}
        />
      </View>
      {daysLeftText !== null ? (
        <Text style={styles.daysLeft} accessibilityLiveRegion="polite">
          {daysLeftText}
        </Text>
      ) : null}
      <View style={styles.shortcuts}>
        <FilterChips
          label={t('eventShortcuts')}
          options={shortcutOptions}
          value={shortcut === null ? '' : String(shortcut)}
          onChange={picked => {
            const days = SHORTCUT_DAYS.find(d => String(d) === picked);
            if (days !== undefined) {
              onShortcut(days);
            }
          }}
        />
      </View>
      <View style={styles.pair}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('allDay')}</Text>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel={t('allDay')}
            value={values.allDay}
            onValueChange={allDay => onChange({ allDay })}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
            thumbColor={colors.surface}
          />
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('eventRemind')}</Text>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel={t('eventRemind')}
            value={values.remind}
            onValueChange={remind => onChange({ remind })}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
            thumbColor={colors.surface}
          />
        </View>
      </View>
      {values.allDay ? null : (
        <View style={styles.timesWrap}>
          <View style={styles.times}>
            <TimeField
              label={t('eventStart')}
              time={values.startTime}
              error={startError}
              onPress={onPickStart}
            />
            <TimeField
              label={t('eventEnd')}
              time={values.endTime || '--:--'}
              error={endError}
              onPress={onPickEnd}
            />
          </View>
          {values.endTime !== '' ? (
            <View style={styles.clear}>
              <Button
                variant="link"
                label={t('eventEndClear')}
                onPress={() => onChange({ endTime: '' })}
              />
            </View>
          ) : null}
        </View>
      )}
      <TextField
        label={t('eventLocation')}
        value={values.location}
        maxLength={EVENT_LIMITS.location}
        onChangeText={location => onChange({ location })}
        returnKeyType="next"
      />
      <TextField
        label={t('eventNotes')}
        value={values.description}
        maxLength={EVENT_LIMITS.description}
        multiline
        onChangeText={description => onChange({ description })}
      />
      <FormSection
        title={`${t('eventColor')}: ${
          swatches.find(
            s => s.value.toLowerCase() === values.color.toLowerCase(),
          )?.label ?? t('colorCustom')
        }`}
      >
        <View accessibilityRole="radiogroup" style={styles.swatches}>
          {swatches.map(swatch => {
            const selected =
              swatch.value.toLowerCase() === values.color.toLowerCase();
            return (
              <Pressable
                key={swatch.value}
                accessibilityRole="radio"
                accessibilityLabel={swatch.label}
                accessibilityState={{ selected }}
                onPress={() => onChange({ color: swatch.value })}
                style={styles.swatch}
              >
                <View style={[styles.ring, selected && styles.ringOn]}>
                  <ColorDot color={swatch.value} size={26} />
                </View>
              </Pressable>
            );
          })}
        </View>
      </FormSection>
      <View style={styles.actions}>
        {editing ? (
          <View style={styles.action}>
            <Button
              variant="destructive"
              label={t('eventDelete')}
              disabled={busy}
              onPress={onDelete}
            />
          </View>
        ) : null}
        <View style={styles.action}>
          <Button
            label={t('save')}
            busyLabel={t('saving')}
            busy={busy}
            onPress={onSave}
          />
        </View>
      </View>
    </ScrollView>
  );
}

import React from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Calendar,
  CalendarDays,
  LayoutDashboard,
  ListTodo,
  NotebookText,
  Settings,
} from '../atoms/icons';
import { useT } from '../../i18n/I18nProvider';
import type { TabParamList } from '../../navigation/routes';
import { useStyles, useTheme } from '../../theme';
import type { Theme } from '../../theme';

const ICONS = {
  Panel: LayoutDashboard,
  Tasks: ListTodo,
  Schedule: CalendarDays,
  Calendar,
  Notes: NotebookText,
  Config: Settings,
} as const;

const LABEL = {
  Panel: 'navDashboard',
  Tasks: 'navTasks',
  Schedule: 'navSchedule',
  Calendar: 'navCalendar',
  Notes: 'navNotes',
  Config: 'navConfig',
} as const;

/** From this window width (dp) the bar becomes a navigation rail on the left. */
export const RAIL_MIN_WIDTH = 840;

/** Labels follow the system font only this far, so six fit across a phone. */
const MAX_LABEL_SCALE = 1.3;

const makeStyles = (t: Theme) => ({
  rail: {
    flexDirection: 'column' as const,
    justifyContent: 'center' as const,
    width: 96,
    borderTopWidth: 0,
    borderRightWidth: 1,
    borderRightColor: t.colors.border,
  },
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'stretch' as const,
    backgroundColor: t.colors.surface,
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
  },
  tab: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  // In the rail the tabs stack at their own height instead of sharing it.
  railTab: { flex: 0, minHeight: 72, paddingVertical: 12 },
  pressed: { opacity: 0.8 },
  // Material's active indicator: a pill behind the icon of the selected tab.
  indicator: {
    width: 56,
    height: 32,
    borderRadius: t.radii.pill,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  indicatorOn: { backgroundColor: t.colors.surface2 },
  label: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    textAlign: 'center' as const,
  },
  // The selected tab is told apart by weight and stroke, not by color alone.
  labelOn: { color: t.colors.accentText, fontWeight: '700' as const },
});

/**
 * The web's mobile bottom bar: an icon over a label for Panel, Tasks,
 * Schedule, Calendar and Config, the selected one in the accent with an
 * indicator pill, clear of the system gesture area. On wide windows the same
 * tabs stand in a column on the left (a navigation rail).
 * Every tab is at least 56dp tall; labels follow the system font up to 1.3x
 * and then shrink to stay on one line.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const t = useT();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const rail = width >= RAIL_MIN_WIDTH;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={t('tabsLabel')}
      style={[
        styles.bar,
        rail
          ? [styles.rail, { paddingLeft: insets.left, paddingTop: insets.top }]
          : { paddingBottom: insets.bottom },
      ]}
    >
      {state.routes.map((route, index) => {
        const name = route.name as keyof TabParamList;
        const Icon = ICONS[name];
        const selected = state.index === index;
        const label = t(LABEL[name]);
        const color = selected ? colors.accentText : colors.textMuted;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            testID={`tab-${name}`}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!selected && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            }}
            onLongPress={() =>
              navigation.emit({ type: 'tabLongPress', target: route.key })
            }
            style={({ pressed }) => [
              styles.tab,
              rail ? styles.railTab : null,
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[styles.indicator, selected ? styles.indicatorOn : null]}
            >
              <Icon size={22} color={color} strokeWidth={selected ? 2.5 : 2} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={MAX_LABEL_SCALE}
              style={[styles.label, selected ? styles.labelOn : null]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

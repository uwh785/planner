import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { MessageKey } from '@/application/i18n';
import { Button } from '../components/atoms/Button';
import {
  CalendarDays,
  LayoutDashboard,
  WifiOff,
} from '../components/atoms/icons';
import { Screen } from '../components/atoms/Screen';
import { useI18n } from '../i18n/I18nProvider';
import { useStyles, useTheme } from '../theme';
import type { Theme } from '../theme';

const STEPS: {
  Icon: typeof WifiOff;
  title: MessageKey;
  body: MessageKey;
}[] = [
  { Icon: LayoutDashboard, title: 'welcome1Title', body: 'welcome1Body' },
  { Icon: CalendarDays, title: 'welcome2Title', body: 'welcome2Body' },
  { Icon: WifiOff, title: 'welcome3Title', body: 'welcome3Body' },
];

/** How far a finger must travel, in dp, to count as a swipe. */
const SWIPE = 50;

const makeStyles = (t: Theme) => ({
  body: { alignItems: 'center' as const, gap: t.spacing.md },
  step: { ...t.typography.caption, color: t.colors.textMuted },
  title: {
    ...t.typography.title,
    color: t.colors.text,
    textAlign: 'center' as const,
  },
  text: {
    ...t.typography.body,
    color: t.colors.textMuted,
    textAlign: 'center' as const,
  },
  actions: { marginTop: t.spacing.xl, gap: t.spacing.sm },
});

/** What the app does, in three short steps, before the first sign-in. */
export function WelcomeScreen({ onDone }: { onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const { Icon, title, body } = STEPS[index]!;
  const last = index === STEPS.length - 1;
  // A horizontal swipe also moves between steps; the buttons stay the main way.
  const startX = useRef(0);
  function swiped(endX: number) {
    const dx = endX - startX.current;
    if (dx < -SWIPE && !last) {
      setIndex(index + 1);
    } else if (dx > SWIPE && index > 0) {
      setIndex(index - 1);
    }
  }
  return (
    <Screen>
      <View
        style={styles.body}
        testID="welcome-step"
        onTouchStart={e => {
          startX.current = e.nativeEvent.pageX;
        }}
        onTouchEnd={e => swiped(e.nativeEvent.pageX)}
      >
        <Icon size={48} color={colors.accentText} />
        <Text style={styles.step}>
          {t('welcomeStep', { step: index + 1, total: STEPS.length })}
        </Text>
        <Text accessibilityRole="header" style={styles.title}>
          {t(title)}
        </Text>
        <Text style={styles.text}>{t(body)}</Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={t(last ? 'welcomeStart' : 'welcomeNext')}
          onPress={last ? onDone : () => setIndex(index + 1)}
        />
        {last ? null : (
          <Button label={t('welcomeSkip')} variant="link" onPress={onDone} />
        )}
      </View>
    </Screen>
  );
}

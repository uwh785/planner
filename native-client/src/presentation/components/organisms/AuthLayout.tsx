import React from 'react';
import {
  ScrollView,
  StatusBar,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MessageKey } from '@/application/i18n';
import type { IconComponent } from '../atoms/IconButton';
import { CalendarDays, ListTodo, WifiOff } from '../atoms/icons';
import { Logo } from '../atoms/Logo';
import { useT } from '../../i18n/I18nProvider';
import { useStyles, useTheme } from '../../theme';
import type { Theme } from '../../theme';

/** From this window width the brand column shows beside the form. */
const TWO_COLUMNS_MIN_WIDTH = 900;
const CARD_MAX_WIDTH = 440;

const FEATURES: { icon: IconComponent; title: MessageKey; body: MessageKey }[] =
  [
    { icon: ListTodo, title: 'authFeatTasksTitle', body: 'authFeatTasksBody' },
    {
      icon: CalendarDays,
      title: 'authFeatWeekTitle',
      body: 'authFeatWeekBody',
    },
    {
      icon: WifiOff,
      title: 'authFeatOfflineTitle',
      body: 'authFeatOfflineBody',
    },
  ];

const makeStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  row: { flexGrow: 1, flexDirection: 'row' as const },
  column: { flexGrow: 1, justifyContent: 'center' as const },
  pane: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    padding: t.spacing.xl,
  },
  divider: { width: 1, backgroundColor: t.colors.border },
  brand: {
    width: '100%' as const,
    maxWidth: 420,
    alignItems: 'center' as const,
  },
  appName: {
    ...t.typography.headline,
    fontWeight: '800' as const,
    color: t.colors.text,
    marginTop: t.spacing.sm,
  },
  tagline: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: '800' as const,
    letterSpacing: -1,
    color: t.colors.text,
    textAlign: 'center' as const,
    marginTop: t.spacing.lg,
  },
  taglineBody: {
    ...t.typography.body,
    color: t.colors.textMuted,
    textAlign: 'center' as const,
    marginTop: t.spacing.sm,
    marginBottom: t.spacing.xl,
  },
  feature: {
    width: '100%' as const,
    flexDirection: 'row' as const,
    gap: t.spacing.md,
    padding: t.spacing.md,
    marginBottom: t.spacing.sm,
    borderRadius: t.radii.sheet,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: t.radii.pill,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.colors.surface2,
  },
  featureText: { flex: 1 },
  featureTitle: {
    ...t.typography.callout,
    fontWeight: '700' as const,
    color: t.colors.text,
  },
  featureBody: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    marginTop: 2,
  },
  formPane: {
    width: '100%' as const,
    maxWidth: CARD_MAX_WIDTH,
    alignSelf: 'center' as const,
  },
  card: {
    padding: t.spacing.xl,
    borderRadius: t.radii.sheet + 8,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  narrowPad: { padding: t.spacing.md, paddingVertical: t.spacing.xl },
});

/**
 * The sign-in page frame: the form in a card and, on wide windows, a brand
 * column with what Planner does. Phones get the card alone.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const t = useT();
  const dark = useColorScheme() === 'dark';
  const wide = useWindowDimensions().width >= TWO_COLUMNS_MIN_WIDTH;

  const card = (
    <View style={styles.formPane}>
      <View style={styles.card}>{children}</View>
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <ScrollView
        contentContainerStyle={
          wide ? styles.row : [styles.column, styles.narrowPad]
        }
        keyboardShouldPersistTaps="handled"
      >
        {wide ? (
          <>
            <View style={styles.pane}>
              <View style={styles.brand}>
                <Logo size={72} />
                <Text style={styles.appName}>{t('appName')}</Text>
                <Text style={styles.tagline}>{t('authTagline')}</Text>
                <Text style={styles.taglineBody}>{t('authTaglineBody')}</Text>
                {FEATURES.map(({ icon: Icon, title, body }) => (
                  <View key={title} style={styles.feature}>
                    <View style={styles.featureIcon}>
                      <Icon size={18} color={theme.colors.accentText} />
                    </View>
                    <View style={styles.featureText}>
                      <Text style={styles.featureTitle}>{t(title)}</Text>
                      <Text style={styles.featureBody}>{t(body)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
            <View style={styles.divider} />
            <View style={styles.pane}>{card}</View>
          </>
        ) : (
          card
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

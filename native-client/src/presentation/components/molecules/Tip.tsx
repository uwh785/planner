import React from 'react';
import { Text, View } from 'react-native';
import type { OnboardingKey } from '@/application/onboarding/OnboardingService';
import { Button } from '../atoms/Button';
import { useI18n } from '../../i18n/I18nProvider';
import { useOnboarding } from '../../onboardingContext';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';

const makeStyles = (t: Theme) => ({
  card: {
    marginHorizontal: t.spacing.lg,
    marginBottom: t.spacing.md,
    padding: t.spacing.md,
    borderRadius: t.radii.card,
    backgroundColor: t.colors.surface2,
    gap: t.spacing.sm,
  },
  text: { ...t.typography.callout, color: t.colors.text },
  action: { alignSelf: 'flex-end' as const },
});

/**
 * How to use this screen, the first time it opens. One sentence and
 * "Got it"; once dismissed it never comes back on this device.
 */
export function Tip({ id, text }: { id: OnboardingKey; text: string }) {
  const styles = useStyles(makeStyles);
  const { t } = useI18n();
  const { show, dismiss } = useOnboarding(id);
  if (!show) {
    return null;
  }
  return (
    <View style={styles.card} testID={`tip-${id}`}>
      <Text style={styles.text}>{text}</Text>
      <View style={styles.action}>
        <Button label={t('tipGotIt')} variant="secondary" onPress={dismiss} />
      </View>
    </View>
  );
}

import React from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { useT } from '../../i18n/I18nProvider';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';

export type StatTone = 'neutral' | 'accent' | 'success' | 'danger';

interface StatTileProps {
  label: string;
  count: number;
  tone?: StatTone;
}

/** Above this system font scale the four counters stand two by two. */
const BIG_FONT_SCALE = 1.3;

const makeStyles = (t: Theme) => ({
  tile: {
    flex: 1,
    alignItems: 'center' as const,
    paddingVertical: t.spacing.xs,
    paddingHorizontal: t.spacing.xxs,
    borderRadius: t.radii.control,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  value: { ...t.typography.headline, fontWeight: '700' as const },
  label: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    textAlign: 'center' as const,
  },
  // Big text: two tiles per row, so a label never breaks inside a word.
  big: { flexBasis: '47%' as const },
  neutral: { color: t.colors.text },
  accent: { color: t.colors.accentText },
  success: { color: t.colors.success },
  danger: { color: t.colors.danger },
});

/**
 * One Panel counter: the number and its label, compact so the four sit in
 * one row and leave the screen to what matters. The number's color only
 * reinforces the label (the web's blue, green and red, in AA-safe values);
 * the tile is read as one "label: count".
 */
export function StatTile({ label, count, tone = 'neutral' }: StatTileProps) {
  const t = useT();
  const styles = useStyles(makeStyles);
  const big = useWindowDimensions().fontScale > BIG_FONT_SCALE;
  return (
    <View
      accessible
      accessibilityLabel={t('statTileLabel', { label, count })}
      style={[styles.tile, big ? styles.big : null]}
    >
      <Text style={[styles.value, styles[tone]]}>{count}</Text>
      <Text style={styles.label} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

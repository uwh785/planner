import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '../atoms/Button';
import { ArrowLeft } from '../atoms/icons';
import { IconButton } from '../atoms/IconButton';
import { useT } from '../../i18n/I18nProvider';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';

export interface HeaderAction {
  label: string;
  onPress: () => void;
}

interface ScreenHeaderProps {
  title: string;
  onBack?: () => void;
  actions?: readonly HeaderAction[];
  /**
   * Keeps the title for screen readers but draws nothing, for a screen whose
   * name is already on its tab button.
   */
  titleHidden?: boolean;
  /**
   * A desktop window: the title and the actions share one row and the
   * actions are buttons, not links.
   */
  inline?: boolean;
}

const makeStyles = (t: Theme) => ({
  wrap: {
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.xs,
    paddingBottom: t.spacing.sm,
  },
  bar: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
  },
  // The link buttons carry their own padding; pull the last one to the edge.
  actions: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    marginRight: -t.spacing.md,
  },
  title: { ...t.typography.title, color: t.colors.text },
  // 1dp tall and clipped: TalkBack still reaches it, nothing is drawn.
  titleHidden: { height: 1, overflow: 'hidden' as const, opacity: 0 },
  inlineRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: t.spacing.md,
    paddingTop: t.spacing.sm,
  },
  inlineActions: { flexDirection: 'row' as const, gap: t.spacing.xs },
  wrapHidden: { paddingTop: t.spacing.xs, paddingBottom: 0 },
});

/**
 * The top of a screen: Back on the left, actions on the right, the title
 * below so it can wrap at large text sizes without pushing anything off.
 */
export function ScreenHeader({
  title,
  onBack,
  actions = [],
  titleHidden = false,
  inline = false,
}: ScreenHeaderProps) {
  const styles = useStyles(makeStyles);
  const t = useT();
  if (inline && !onBack && !titleHidden) {
    return (
      <View style={[styles.wrap, styles.inlineRow]}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <View style={styles.inlineActions}>
          {actions.map(action => (
            <Button
              key={action.label}
              label={action.label}
              onPress={action.onPress}
            />
          ))}
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.wrap, titleHidden ? styles.wrapHidden : null]}>
      {onBack || actions.length > 0 ? (
        <View style={styles.bar}>
          {onBack ? (
            <IconButton icon={ArrowLeft} label={t('back')} onPress={onBack} />
          ) : (
            <View />
          )}
          <View style={styles.actions}>
            {actions.map(action => (
              <Button
                key={action.label}
                variant="link"
                label={action.label}
                onPress={action.onPress}
              />
            ))}
          </View>
        </View>
      ) : null}
      <Text
        accessibilityRole="header"
        style={[styles.title, titleHidden ? styles.titleHidden : null]}
      >
        {title}
      </Text>
    </View>
  );
}

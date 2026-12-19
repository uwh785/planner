import React from 'react';
import { ScrollView, StatusBar, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';

/** Widest a screen's content grows, in dp. */
export const MAX_CONTENT_WIDTH = 640;

const makeStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  // Wide windows (tablets, unfolded foldables) keep a phone-width column.
  column: {
    flex: 1,
    width: '100%' as const,
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center' as const,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center' as const,
    padding: t.spacing.lg,
    paddingVertical: t.spacing.xl,
  },
  wide: { maxWidth: 1400 },
  top: { justifyContent: 'flex-start' as const, paddingVertical: t.spacing.md },
});

/**
 * Page frame: safe area and theme background. Children fill it as they like
 * (a list needs the whole height); see `Screen` for the scrolling version.
 */
export function Frame({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  /** Let the content use the whole window (a week grid on a desktop). */
  wide?: boolean;
}) {
  const styles = useStyles(makeStyles);
  const dark = useColorScheme() === 'dark';
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <View style={[styles.column, wide && styles.wide]}>{children}</View>
    </SafeAreaView>
  );
}

/**
 * Page frame that scrolls when the font is large. `align="center"` (the
 * default) suits short forms and messages; `align="top"` suits long ones.
 */
export function Screen({
  children,
  align = 'center',
}: {
  children: React.ReactNode;
  align?: 'center' | 'top';
}) {
  const styles = useStyles(makeStyles);
  return (
    <Frame>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          align === 'top' ? styles.top : null,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </Frame>
  );
}

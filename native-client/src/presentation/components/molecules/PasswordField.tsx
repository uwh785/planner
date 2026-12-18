import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useT } from '../../i18n/I18nProvider';
import { useTheme } from '../../theme';
import { Eye, EyeOff } from '../atoms/icons';
import { TextField } from '../atoms/TextField';
import type { TextFieldProps } from '../atoms/TextField';

/** A TextField for secrets with a show/hide eye, named for screen readers. */
export function PasswordField(props: Omit<TextFieldProps, 'trailing'>) {
  const t = useT();
  const { colors, minTouch } = useTheme();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <TextField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? t('passwordHide') : t('passwordShow')}
          onPress={() => setVisible(shown => !shown)}
          hitSlop={4}
          style={[
            styles.toggle,
            { minWidth: minTouch, minHeight: minTouch - 8 },
          ]}
        >
          <Icon size={20} color={colors.textMuted} />
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  toggle: { alignItems: 'center', justifyContent: 'center' },
});

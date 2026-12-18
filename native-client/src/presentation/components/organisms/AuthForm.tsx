import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../atoms/Button';
import { InlineMessage } from '../atoms/InlineMessage';
import { TextField } from '../atoms/TextField';
import type { TextInputHandle } from '../atoms/TextField';
import { LanguageLink } from '../molecules/LanguageLink';
import { PasswordField } from '../molecules/PasswordField';
import type { MessageKey } from '@/application/i18n';
import { useT } from '../../i18n/I18nProvider';
import { useStyles } from '../../theme';
import type { Theme } from '../../theme';

export type AuthFormMode = 'signIn' | 'register';

export interface AuthFormValues {
  email: string;
  name: string;
  password: string;
}

interface AuthFormProps {
  mode: AuthFormMode;
  busy: boolean;
  initialEmail?: string;
  /** Calm information above the form, e.g. "Your session expired...". */
  notice?: string | null;
  /** A failed attempt, announced to screen readers. */
  formError?: string | null;
  /** A new object per failed check; focus moves to the first invalid field. */
  fieldErrors?: { email?: string; password?: string };
  onSubmit: (values: AuthFormValues) => void;
  onSwitchMode: () => void;
  /** Shows "Continue without signing in" when given. */
  onContinueAsGuest?: () => void;
}

/** The catalog keys for each mode's copy. */
const COPY: Record<
  AuthFormMode,
  {
    title: MessageKey;
    hint: MessageKey;
    submit: MessageKey;
    busy: MessageKey;
    prompt: MessageKey;
    switchTo: MessageKey;
  }
> = {
  signIn: {
    title: 'authWelcomeBack',
    hint: 'authSignInHint',
    submit: 'loginButton',
    busy: 'authSigningIn',
    prompt: 'authNoAccount',
    switchTo: 'registerButton',
  },
  register: {
    title: 'authCreateYourAccount',
    hint: 'authRegisterHint',
    submit: 'registerButton',
    busy: 'authCreatingAccount',
    prompt: 'authHaveAccount',
    switchTo: 'registerLogin',
  },
};

const makeStyles = (t: Theme) => ({
  tabs: {
    flexDirection: 'row' as const,
    padding: t.spacing.xxs,
    borderRadius: t.radii.card,
    backgroundColor: t.colors.surface2,
    marginBottom: t.spacing.lg,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    borderRadius: t.radii.control,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  tabOn: { backgroundColor: t.colors.surface },
  tabText: { ...t.typography.callout, color: t.colors.textMuted },
  tabTextOn: { color: t.colors.accentText, fontWeight: '600' as const },
  title: {
    ...t.typography.headline,
    fontWeight: '700' as const,
    color: t.colors.text,
  },
  hint: {
    ...t.typography.caption,
    color: t.colors.textMuted,
    marginTop: t.spacing.xxs,
    marginBottom: t.spacing.lg,
  },
  actions: { marginTop: t.spacing.xs },
  promptRow: {
    marginTop: t.spacing.sm,
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  prompt: { ...t.typography.caption, color: t.colors.textMuted },
  switchRow: { marginTop: t.spacing.sm, alignItems: 'center' as const },
  hidden: { height: 0 },
});

/** Presentational sign-in / register form: props in, callbacks out. */
export function AuthForm({
  mode,
  busy,
  initialEmail = '',
  notice,
  formError,
  fieldErrors,
  onSubmit,
  onSwitchMode,
  onContinueAsGuest,
}: AuthFormProps) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const copy = COPY[mode];
  const [email, setEmail] = useState(initialEmail);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const emailRef = useRef<TextInputHandle>(null);
  const nameRef = useRef<TextInputHandle>(null);
  const passwordRef = useRef<TextInputHandle>(null);

  useEffect(() => {
    if (fieldErrors?.email) {
      emailRef.current?.focus();
    } else if (fieldErrors?.password) {
      passwordRef.current?.focus();
    }
  }, [fieldErrors]);

  const submit = () => onSubmit({ email, name, password });
  const register = mode === 'register';

  return (
    <View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(['signIn', 'register'] as const).map(tab => {
          const on = tab === mode;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: on, disabled: busy }}
              disabled={busy}
              onPress={on ? undefined : onSwitchMode}
              style={[styles.tab, on && styles.tabOn]}
            >
              <Text style={[styles.tabText, on && styles.tabTextOn]}>
                {t(tab === 'signIn' ? 'loginTitle' : 'registerButton')}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {t(copy.title)}
      </Text>
      <Text style={styles.hint}>{t(copy.hint)}</Text>
      <InlineMessage kind="notice" message={notice} />
      <InlineMessage kind="error" message={formError} />
      <TextField
        ref={emailRef}
        label={t('loginEmail')}
        value={email}
        onChangeText={setEmail}
        error={fieldErrors?.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() =>
          (register ? nameRef : passwordRef).current?.focus()
        }
      />
      {register ? (
        <TextField
          ref={nameRef}
          label={t('registerNameOptional')}
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
      ) : null}
      <PasswordField
        ref={passwordRef}
        label={t('loginPassword')}
        value={password}
        onChangeText={setPassword}
        error={fieldErrors?.password}
        autoComplete={register ? 'new-password' : 'current-password'}
        textContentType={register ? 'newPassword' : 'password'}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <View style={styles.actions}>
        <Button
          label={t(copy.submit)}
          busyLabel={t(copy.busy)}
          busy={busy}
          onPress={submit}
        />
      </View>
      <View style={styles.promptRow}>
        <Text style={styles.prompt}>{t(copy.prompt)}</Text>
        <Button
          variant="link"
          label={t(copy.switchTo)}
          disabled={busy}
          onPress={onSwitchMode}
        />
      </View>
      {onContinueAsGuest ? (
        <View style={styles.switchRow}>
          <Button
            variant="link"
            label={t('authContinueAsGuest')}
            disabled={busy}
            onPress={onContinueAsGuest}
          />
        </View>
      ) : null}
      <View style={styles.switchRow}>
        <LanguageLink />
      </View>
    </View>
  );
}

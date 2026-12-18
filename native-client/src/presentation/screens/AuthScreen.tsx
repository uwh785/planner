import React, { useEffect, useMemo, useRef, useState } from 'react';
import { validateCredentials } from '@/application/auth/credentials';
import type { CredentialErrors } from '@/application/auth/credentials';
import { AuthLayout } from '../components/organisms/AuthLayout';
import { AuthForm } from '../components/organisms/AuthForm';
import type { AuthFormValues } from '../components/organisms/AuthForm';
import { useSession } from '../sessionContext';
import { useI18n } from '../i18n/I18nProvider';
import { authErrorMessage } from './authMessages';
import type { AuthMode } from './authMessages';

interface AuthScreenProps {
  /** Shown above the form, e.g. after the session expired. */
  notice?: string | null;
  initialEmail?: string;
  /** A guest who opened the form from Settings goes back with this instead. */
  onBackToGuest?: () => void;
}

/** Container: validates, calls the session use cases and maps their errors. */
export function AuthScreen({
  notice,
  initialEmail,
  onBackToGuest,
}: AuthScreenProps) {
  const { login, register, continueAsGuest } = useSession();
  const { t } = useI18n();
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [busy, setBusy] = useState(false);
  // The failure itself: it is worded at render, so a language switch applies.
  const [formError, setFormError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  // The ref closes the gap before `busy` re-renders, so a fast double tap
  // cannot send two requests.
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A new object per failed check, so the form moves focus to the field.
  const shownErrors = useMemo(
    () => ({
      email: fieldErrors.email ? t('authEmailRequired') : undefined,
      password: fieldErrors.password ? t('authPasswordRequired') : undefined,
    }),
    [fieldErrors, t],
  );

  async function submit(values: AuthFormValues) {
    if (inFlight.current) {
      return;
    }
    const invalid = validateCredentials(values.email, values.password);
    if (invalid.email || invalid.password) {
      setFormError(null);
      setFieldErrors(invalid);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setFormError(null);
    setFieldErrors({});
    try {
      if (mode === 'signIn') {
        await login({ email: values.email, password: values.password });
      } else {
        await register({
          email: values.email,
          name: values.name,
          password: values.password,
        });
      }
    } catch (error) {
      if (mounted.current) {
        setFormError(error);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  async function guest() {
    if (onBackToGuest) {
      onBackToGuest();
      return;
    }
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      await continueAsGuest();
    } catch (error) {
      if (mounted.current) {
        setFormError(error);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  function switchMode() {
    setMode(current => (current === 'signIn' ? 'register' : 'signIn'));
    setFormError(null);
    setFieldErrors({});
  }

  return (
    <AuthLayout>
      <AuthForm
        mode={mode}
        busy={busy}
        initialEmail={initialEmail}
        notice={notice}
        formError={
          formError === null ? null : authErrorMessage(formError, mode, t)
        }
        fieldErrors={shownErrors}
        onSubmit={submit}
        onSwitchMode={switchMode}
        onContinueAsGuest={guest}
      />
    </AuthLayout>
  );
}

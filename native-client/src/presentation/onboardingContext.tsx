import React, { createContext, useContext, useSyncExternalStore } from 'react';
import type {
  OnboardingKey,
  OnboardingService,
} from '@/application/onboarding/OnboardingService';

const OnboardingContext = createContext<OnboardingService | null>(null);

const NONE = { ready: true, seen: new Set<string>() };
const noop = () => () => {};

/**
 * Shares the introductions' state. Without a service (tests, dev smokes)
 * nothing is shown; with one, children wait until it has been read so a
 * returning user never sees the welcome flash.
 */
export function OnboardingProvider({
  service,
  children,
}: {
  service?: OnboardingService;
  children: React.ReactNode;
}) {
  const { ready } = useSyncExternalStore(
    service?.subscribe ?? noop,
    service?.getSnapshot ?? (() => NONE),
  );
  return (
    <OnboardingContext.Provider value={service ?? null}>
      {ready ? children : null}
    </OnboardingContext.Provider>
  );
}

/** Shows the introductions again; null when the app has none wired. */
export function useReplayOnboarding(): (() => void) | null {
  const service = useContext(OnboardingContext);
  return service
    ? () => {
        service.reset();
      }
    : null;
}

/** Whether this introduction is still to be shown, and how to dismiss it. */
export function useOnboarding(key: OnboardingKey): {
  show: boolean;
  dismiss: () => void;
} {
  const service = useContext(OnboardingContext);
  useSyncExternalStore(
    service?.subscribe ?? noop,
    service?.getSnapshot ?? (() => NONE),
  );
  return {
    show: service?.isNew(key) ?? false,
    dismiss: () => {
      service?.dismiss(key);
    },
  };
}

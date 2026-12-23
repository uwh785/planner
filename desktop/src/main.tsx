import React from 'react';
import { AppRegistry } from 'react-native';
import { ReminderSync } from '@/application/calendar/ReminderSync';
import { LocaleService } from '@/application/i18n';
import { bootstrapApp } from '@/infrastructure/composition/bootstrapApp';
import { AsyncStorageLocaleStore } from '@/infrastructure/storage/AsyncStorageLocaleStore';
import { AsyncStorageOnboardingStore } from '@/infrastructure/storage/AsyncStorageOnboardingStore';
import { OnboardingService } from '@/application/onboarding/OnboardingService';
import App from '@/presentation/App';
import { StartupErrorScreen } from '@/presentation/screens/StartupErrorScreen';
import { DesktopReminderNotifier } from './DesktopReminderNotifier';

const locale = new LocaleService(new AsyncStorageLocaleStore());
locale.restore();

// Which introductions this device has already shown.
const onboarding = new OnboardingService(new AsyncStorageOnboardingStore());
onboarding.restore();

// Development talks to the local backend; release builds use the deployed one.
const boot = bootstrapApp(import.meta.env.DEV ? { apiBaseUrl: 'http://localhost:8081' } : undefined);
if (boot.kind === 'ready') {
  boot.services.sync.start();
  // System notifications for the events flagged as reminders, while the app runs.
  new ReminderSync({
    session: boot.services.session,
    containers: boot.services.containers,
    locale,
    lifecycle: boot.services.runtime.lifecycle,
    clock: boot.services.runtime.clock,
    notifier: new DesktopReminderNotifier(),
  }).start();
}

function Root() {
  return boot.kind === 'ready' ? (
    <App
      session={boot.services.session}
      containers={boot.services.containers}
      sync={boot.services.sync}
      plan={boot.services.plan}
      locale={locale}
      onboarding={onboarding}
    />
  ) : (
    <StartupErrorScreen locale={locale} />
  );
}

AppRegistry.registerComponent('planner', () => Root);
AppRegistry.runApplication('planner', { rootTag: document.getElementById('root') });

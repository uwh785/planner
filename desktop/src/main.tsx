import React from 'react';
import { AppRegistry } from 'react-native';
import { LocaleService } from '@/application/i18n';
import { bootstrapApp } from '@/infrastructure/composition/bootstrapApp';
import { AsyncStorageLocaleStore } from '@/infrastructure/storage/AsyncStorageLocaleStore';
import App from '@/presentation/App';
import { StartupErrorScreen } from '@/presentation/screens/StartupErrorScreen';

const locale = new LocaleService(new AsyncStorageLocaleStore());
locale.restore();

// Development talks to the local backend; release builds use the deployed one.
const boot = bootstrapApp(import.meta.env.DEV ? { apiBaseUrl: 'http://localhost:8081' } : undefined);
if (boot.kind === 'ready') {
  boot.services.sync.start();
}

function Root() {
  return boot.kind === 'ready' ? (
    <App
      session={boot.services.session}
      containers={boot.services.containers}
      sync={boot.services.sync}
      plan={boot.services.plan}
      locale={locale}
    />
  ) : (
    <StartupErrorScreen locale={locale} />
  );
}

AppRegistry.registerComponent('planner', () => Root);
AppRegistry.runApplication('planner', { rootTag: document.getElementById('root') });

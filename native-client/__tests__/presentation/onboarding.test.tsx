import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SessionService } from '@/application/auth/SessionService';
import {
  InMemoryOnboardingStore,
  OnboardingService,
} from '@/application/onboarding/OnboardingService';
import App from '@/presentation/App';
import {
  active,
  FakeAuthGateway,
  InMemorySessionStore,
} from '../helpers/authFakes';
import { asContainer } from '../helpers/plannerWorld';
import { openTestWorld } from '../helpers/testRepositories';

async function renderApp(store: InMemoryOnboardingStore) {
  const session = new SessionService({
    gateway: new FakeAuthGateway(),
    store: new InMemorySessionStore(active()),
    users: { setUser: async () => undefined },
  });
  await session.restore();
  const container = asContainer(await openTestWorld());
  const onboarding = new OnboardingService(store);
  await onboarding.restore();
  render(
    <App
      session={session}
      containers={{ acquire: async () => container, release: () => {} }}
      onboarding={onboarding}
    />,
  );
}

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

test('walks through the welcome, then shows the Panel tip until Got it', async () => {
  const store = new InMemoryOnboardingStore();
  await renderApp(store);

  expect(await screen.findByText('1 de 3')).toBeTruthy();
  expect(screen.getByText('Tu semana en un solo lugar')).toBeTruthy();
  fireEvent.press(screen.getByText('Siguiente'));
  expect(screen.getByText('Hecho para tu horario de clases')).toBeTruthy();
  fireEvent.press(screen.getByText('Siguiente'));
  expect(screen.getByText('3 de 3')).toBeTruthy();
  expect(screen.queryByText('Saltar')).toBeNull();
  fireEvent.press(screen.getByText('Empezar'));

  expect(await screen.findByTestId('tip-panel')).toBeTruthy();
  fireEvent.press(screen.getByText('Entendido'));
  expect(screen.queryByTestId('tip-panel')).toBeNull();
  expect(JSON.parse(store.value!)).toEqual(['welcome', 'panel']);
});

test('skips the welcome and never shows it again', async () => {
  const store = new InMemoryOnboardingStore();
  await renderApp(store);
  fireEvent.press(await screen.findByText('Saltar'));
  expect(await screen.findByTestId('tip-panel')).toBeTruthy();
  screen.unmount();

  await renderApp(store);
  expect(await screen.findByTestId('tip-panel')).toBeTruthy();
  expect(screen.queryByText('Saltar')).toBeNull();
});

test('a swipe moves between the welcome steps', async () => {
  await renderApp(new InMemoryOnboardingStore());
  const step = await screen.findByTestId('welcome-step');
  fireEvent(step, 'touchStart', { nativeEvent: { pageX: 300 } });
  fireEvent(step, 'touchEnd', { nativeEvent: { pageX: 100 } });
  expect(screen.getByText('2 de 3')).toBeTruthy();
  fireEvent(step, 'touchStart', { nativeEvent: { pageX: 100 } });
  fireEvent(step, 'touchEnd', { nativeEvent: { pageX: 300 } });
  expect(screen.getByText('1 de 3')).toBeTruthy();
});

test('Settings shows the welcome and the tips again', async () => {
  const store = new InMemoryOnboardingStore(
    JSON.stringify([
      'welcome',
      'panel',
      'tasks',
      'schedule',
      'calendar',
      'notes',
    ]),
  );
  await renderApp(store);
  fireEvent.press(await screen.findByText('Config'));
  fireEvent.press(await screen.findByText('Ver la introducción otra vez'));
  expect(await screen.findByText('1 de 3')).toBeTruthy();
  expect(store.value).toBe('[]');
});

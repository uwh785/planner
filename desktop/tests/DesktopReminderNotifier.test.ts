import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DesktopReminderNotifier, type NotificationApi } from '../src/DesktopReminderNotifier';

vi.mock('@tauri-apps/plugin-notification', () => ({ isPermissionGranted: vi.fn(), requestPermission: vi.fn(), sendNotification: vi.fn() }));

let sent: string[];
let granted: boolean;
const api: NotificationApi = {
  granted: async () => granted,
  request: async () => false,
  send: title => sent.push(title),
};

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  sent = [];
  granted = true;
});
afterEach(() => vi.useRealTimers());

test('fires each future reminder at its time and skips past ones', async () => {
  const notifier = new DesktopReminderNotifier(api, Date.now);
  await notifier.replace([
    { id: 'past', at: -1, title: 'past', body: '' },
    { id: 'a', at: 1000, title: 'a', body: '' },
    { id: 'b', at: 5000, title: 'b', body: '' },
  ]);
  await vi.advanceTimersByTimeAsync(1000);
  expect(sent).toEqual(['a']);
  await vi.advanceTimersByTimeAsync(4000);
  expect(sent).toEqual(['a', 'b']);
});

test('replace cancels the reminders scheduled before', async () => {
  const notifier = new DesktopReminderNotifier(api, Date.now);
  await notifier.replace([{ id: 'a', at: 1000, title: 'a', body: '' }]);
  await notifier.replace([{ id: 'b', at: 2000, title: 'b', body: '' }]);
  await vi.advanceTimersByTimeAsync(3000);
  expect(sent).toEqual(['b']);
});

test('schedules nothing when notifications are refused', async () => {
  granted = false;
  const notifier = new DesktopReminderNotifier(api, Date.now);
  await notifier.replace([{ id: 'a', at: 1000, title: 'a', body: '' }]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(sent).toEqual([]);
});

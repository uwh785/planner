import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import type { ReminderNotification, ReminderNotifier } from '@/application/ports/ReminderNotifier';

// setTimeout's ceiling (about 24.8 days).
const MAX_DELAY = 2 ** 31 - 1;

export interface NotificationApi {
  granted(): Promise<boolean>;
  request(): Promise<boolean>;
  send(title: string, body: string): void;
}

const tauriNotifications: NotificationApi = {
  granted: isPermissionGranted,
  request: async () => (await requestPermission()) === 'granted',
  send: (title, body) => sendNotification({ title, body }),
};

/**
 * Reminders as system notifications, timed in the webview.
 * shortcut: they only fire while the app is running; a background service would be needed to fire with it closed.
 */
export class DesktopReminderNotifier implements ReminderNotifier {
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(
    private readonly api: NotificationApi = tauriNotifications,
    private readonly now: () => number = Date.now,
  ) {}

  async replace(notifications: ReminderNotification[]): Promise<void> {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const due = notifications.filter(n => {
      const delay = n.at - this.now();
      return delay > 0 && delay <= MAX_DELAY;
    });
    if (due.length === 0) return;
    if (!(await this.api.granted()) && !(await this.api.request())) return;
    // A later replace() may have run while the permission prompt was open.
    this.timers.forEach(clearTimeout);
    this.timers = due.map(n => setTimeout(() => this.api.send(n.title, n.body), n.at - this.now()));
  }
}

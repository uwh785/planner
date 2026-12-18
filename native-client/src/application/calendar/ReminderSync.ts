import type { AppContainer, ContainerSource } from '../container';
import { translate } from '../i18n/translate';
import type { LocaleService } from '../i18n/LocaleService';
import type { AppLifecycle } from '../ports/AppLifecycle';
import type { Clock } from '../ports/Clock';
import type { ReminderNotifier } from '../ports/ReminderNotifier';
import type { SessionStateSource } from '../sync/SyncCoordinator';
import { localUserId } from '../auth/sessionState';
import { reminderAlarms } from './reminderAlarms';

export interface ReminderSyncDeps {
  session: SessionStateSource;
  containers: ContainerSource;
  locale: LocaleService;
  lifecycle: AppLifecycle;
  clock: Clock;
  notifier: ReminderNotifier;
}

/**
 * Keeps the scheduled notifications equal to the signed-in user's reminder
 * events. Signing out clears them; an expired session keeps them, as it keeps
 * the data.
 */
export class ReminderSync {
  private open: { userId: string; container: AppContainer } | null = null;
  private unwatch: (() => void) | null = null;
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly deps: ReminderSyncDeps) {}

  start(): void {
    const { session, locale, lifecycle } = this.deps;
    session.subscribe(() => this.refresh());
    locale.subscribe(() => this.refresh());
    // Also retries a permission or scheduling failure.
    lifecycle.subscribe(foreground => {
      if (foreground) {
        this.refresh();
      }
    });
    this.refresh();
  }

  private refresh(): void {
    this.chain = this.chain
      .then(() => this.apply())
      .catch(error => console.warn('reminders not scheduled', error));
  }

  private async apply(): Promise<void> {
    const state = this.deps.session.state();
    const userId = localUserId(state);
    if (this.open !== null && this.open.userId !== userId) {
      this.unwatch?.();
      this.open = null;
      this.deps.containers.release();
    }
    if (state.status === 'signedOut') {
      await this.deps.notifier.replace([]);
      return;
    }
    const { locale, ready } = this.deps.locale.getSnapshot();
    if (userId === null) {
      return;
    }
    if (this.open === null) {
      const container = await this.deps.containers.acquire();
      this.open = { userId, container };
      this.unwatch = container.dataChanges.subscribe(() => this.refresh());
    }
    if (!ready) {
      return; // the locale subscription brings us back
    }
    const events = await this.open.container.events.list();
    await this.deps.notifier.replace(
      reminderAlarms(events, this.deps.clock.now()).map(alarm => ({
        id: alarm.id,
        at: alarm.at,
        title: alarm.title,
        body: translate(
          locale,
          alarm.daysBefore === 0
            ? 'reminderNotifyToday'
            : 'reminderNotifyTomorrow',
        ),
      })),
    );
  }
}

import { reminderAlarms } from '@/application/calendar/reminderAlarms';
import { ReminderSync } from '@/application/calendar/ReminderSync';
import { InMemoryLocaleStore, LocaleService } from '@/application/i18n';
import type { SessionState } from '@/application/auth/sessionState';

const at = (day: number, hour: number) =>
  new Date(2027, 0, day, hour).getTime();
const event = { id: 'e1', title: 'Netflix', startAt: at(10, 0), remind: true };

describe('reminderAlarms', () => {
  it('fires the day before and the day itself at 9:00', () => {
    expect(reminderAlarms([event], at(1, 12))).toEqual([
      { id: 'e1:1', title: 'Netflix', at: at(9, 9), daysBefore: 1 },
      { id: 'e1:0', title: 'Netflix', at: at(10, 9), daysBefore: 0 },
    ]);
  });

  it('skips events without the flag or without a date', () => {
    const events = [
      { ...event, remind: false },
      { ...event, startAt: 0 },
    ];
    expect(reminderAlarms(events, at(1, 12))).toEqual([]);
  });

  it('keeps an alarm up to a day late, for one not delivered yet', () => {
    expect(reminderAlarms([event], at(10, 10)).map(a => a.id)).toEqual([
      'e1:0',
    ]);
    expect(reminderAlarms([event], at(11, 10))).toEqual([]);
  });
});

describe('ReminderSync', () => {
  // Lets every queued refresh run; all the fakes resolve in microtasks.
  const settle = () => new Promise(resolve => setImmediate(resolve));

  function setup(initial: SessionState) {
    let state = initial;
    let changed = () => {};
    let sessionChanged = () => {};
    const replace = jest.fn(async (_: unknown) => {});
    const release = jest.fn();
    const locale = new LocaleService(new InMemoryLocaleStore());
    locale.restore();
    const sync = new ReminderSync({
      session: {
        state: () => state,
        subscribe: listener => {
          sessionChanged = listener;
          return () => {};
        },
      },
      containers: {
        release,
        acquire: async () =>
          ({
            events: { list: async () => [event] },
            dataChanges: {
              subscribe: (listener: () => void) => {
                changed = listener;
                return () => {};
              },
            },
          } as never),
      },
      locale,
      lifecycle: { isForeground: () => true, subscribe: () => () => {} },
      clock: { now: () => at(1, 12) },
      notifier: { replace },
    });
    sync.start();
    return {
      sync,
      replace,
      release,
      change: () => changed(),
      become: (next: SessionState) => {
        state = next;
        sessionChanged();
      },
    };
  }
  const user = { userId: 'u1', email: 'a@b.c', name: 'A' };

  it('schedules on sign-in and on every data change, clears on sign-out', async () => {
    const t = setup({ status: 'signedIn', user });
    await settle();
    expect(t.replace).toHaveBeenLastCalledWith([
      { id: 'e1:1', at: at(9, 9), title: 'Netflix', body: 'Es mañana' },
      { id: 'e1:0', at: at(10, 9), title: 'Netflix', body: 'Es hoy' },
    ]);
    const before = t.replace.mock.calls.length;
    t.change();
    await settle();
    expect(t.replace).toHaveBeenCalledTimes(before + 1);
    t.become({ status: 'signedOut' });
    await settle();
    expect(t.replace).toHaveBeenLastCalledWith([]);
    expect(t.release).toHaveBeenCalledTimes(1);
  });

  it('leaves scheduled alarms alone while restoring or expired', async () => {
    const t = setup({ status: 'restoring' });
    t.become({ status: 'expired', user });
    await settle();
    expect(t.replace).not.toHaveBeenCalled();
  });
});

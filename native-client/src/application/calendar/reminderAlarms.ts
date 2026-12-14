import type { Event } from '@/domain';
import { addDays, startOfLocalDay } from './localDate';

export const REMINDER_HOUR = 9;
// shortcut: Android caps an app at 500 alarms; the soonest 200 are plenty.
const MAX_ALARMS = 200;
const DAY_MS = 86_400_000;

export interface ReminderAlarm {
  id: string;
  title: string;
  at: number;
  daysBefore: 0 | 1;
}

/**
 * When to notify for the events flagged as reminders: the day before and the
 * day itself at 9:00. Alarms up to a day old are included so one the system
 * has delayed is not cancelled (see ReminderNotifier.replace).
 */
export function reminderAlarms(
  events: readonly Pick<Event, 'id' | 'title' | 'startAt' | 'remind'>[],
  nowMs: number,
): ReminderAlarm[] {
  return events
    .filter(event => event.remind && event.startAt > 0)
    .flatMap(event =>
      ([1, 0] as const).map(daysBefore => ({
        id: `${event.id}:${daysBefore}`,
        title: event.title,
        at: new Date(
          addDays(startOfLocalDay(event.startAt), -daysBefore),
        ).setHours(REMINDER_HOUR),
        daysBefore,
      })),
    )
    .filter(alarm => alarm.at > nowMs - DAY_MS)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_ALARMS);
}

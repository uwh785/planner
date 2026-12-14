export interface ReminderNotification {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  title: string;
  body: string;
}

/** The platform's scheduled notifications. */
export interface ReminderNotifier {
  /**
   * Makes `notifications` the whole scheduled set. One already due is kept
   * only if it was scheduled before and not delivered yet.
   */
  replace(notifications: ReminderNotification[]): Promise<void>;
}

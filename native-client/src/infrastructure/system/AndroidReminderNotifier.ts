import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import type {
  ReminderNotification,
  ReminderNotifier,
} from '@/application/ports/ReminderNotifier';

/** Over the app's own `ReminderAlarms` module (android/.../reminders). */
export class AndroidReminderNotifier implements ReminderNotifier {
  async replace(notifications: ReminderNotification[]): Promise<void> {
    await NativeModules.ReminderAlarms.replace(JSON.stringify(notifications));
    // Android 13+ asks once there is something to show. Scheduled first, so a
    // refusal or a not-yet-attached activity loses nothing.
    if (notifications.length > 0 && Number(Platform.Version) >= 33) {
      await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!,
      );
    }
  }
}

package app.planner.mobile.reminders

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import app.planner.mobile.MainActivity
import app.planner.mobile.R

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.data?.schemeSpecificPart
    if (id == null) {
      ReminderAlarms.reschedule(context)
      return
    }
    val item = ReminderAlarms.take(context, id) ?: return
    val manager = context.getSystemService(NotificationManager::class.java)
    val builder =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          manager.createNotificationChannel(
              NotificationChannel(
                  CHANNEL, context.getString(R.string.reminders_channel), NotificationManager.IMPORTANCE_DEFAULT))
          Notification.Builder(context, CHANNEL)
        } else {
          @Suppress("DEPRECATION") Notification.Builder(context)
        }
    val open =
        PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
    // Ignored by the system while the notification permission is not granted.
    manager.notify(
        id,
        0,
        builder
            .setSmallIcon(R.drawable.ic_reminder)
            .setContentTitle(item.getString("title"))
            .setContentText(item.getString("body"))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build())
  }

  private companion object {
    const val CHANNEL = "reminders"
  }
}

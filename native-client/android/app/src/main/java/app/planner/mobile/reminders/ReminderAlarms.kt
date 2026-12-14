package app.planner.mobile.reminders

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject

/** The scheduled reminders: kept in preferences, mirrored into AlarmManager. */
object ReminderAlarms {
  private const val PREFS = "reminders"
  private const val KEY = "scheduled"

  /** Same rule as the ReminderNotifier port: a due one stays only if already pending. */
  @Synchronized
  fun replace(context: Context, json: String) {
    val old = load(context)
    val incoming = JSONArray(json)
    val now = System.currentTimeMillis()
    val next = (0 until incoming.length())
        .map { incoming.getJSONObject(it) }
        .filter { item ->
          item.getLong("at") > now ||
              old[item.getString("id")]?.getLong("at") == item.getLong("at")
        }
        .associateBy { it.getString("id") }
    (old.keys - next.keys).forEach { alarms(context).cancel(pending(context, it)) }
    save(context, next)
    next.values.forEach { set(context, it) }
  }

  /** After a reboot or an update, which drop every alarm. */
  @Synchronized
  fun reschedule(context: Context) {
    load(context).values.forEach { set(context, it) }
  }

  /** Removes and returns a reminder that is being delivered. */
  @Synchronized
  fun take(context: Context, id: String): JSONObject? {
    val all = load(context)
    val item = all[id] ?: return null
    save(context, all - id)
    return item
  }

  private fun set(context: Context, item: JSONObject) {
    // Inexact on purpose: no exact-alarm permission; a few minutes late is fine.
    alarms(context).setAndAllowWhileIdle(
        AlarmManager.RTC_WAKEUP, item.getLong("at"), pending(context, item.getString("id")))
  }

  private fun alarms(context: Context) = context.getSystemService(AlarmManager::class.java)

  private fun pending(context: Context, id: String): PendingIntent =
      PendingIntent.getBroadcast(
          context,
          0,
          // The data URI is what tells one reminder's intent from another's.
          Intent(context, ReminderReceiver::class.java).setData(Uri.fromParts("reminder", id, null)),
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun load(context: Context): Map<String, JSONObject> {
    val array = JSONArray(prefs(context).getString(KEY, "[]"))
    return (0 until array.length()).map { array.getJSONObject(it) }.associateBy { it.getString("id") }
  }

  private fun save(context: Context, items: Map<String, JSONObject>) {
    prefs(context).edit().putString(KEY, JSONArray(items.values.toList()).toString()).apply()
  }
}

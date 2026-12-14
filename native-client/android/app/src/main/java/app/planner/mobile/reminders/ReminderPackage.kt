package app.planner.mobile.reminders

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class ReminderModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {
  override fun getName() = "ReminderAlarms"

  @ReactMethod
  fun replace(json: String, promise: Promise) {
    try {
      ReminderAlarms.replace(context, json)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("reminders", e)
    }
  }
}

@Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
class ReminderPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
      listOf(ReminderModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}

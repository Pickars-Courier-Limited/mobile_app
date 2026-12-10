package expo.modules.pickarscallandroid

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Lock-screen state for an in-app call. MainActivity (see
 * plugins/withPickarsCallKit.js) reads it on create/resume, next to its check
 * for an active call notification, so the call screen stays over the lock
 * screen after the app has taken the ring over from the notification.
 */
object PickarsCallLockScreen {
  @Volatile
  @JvmStatic
  var active: Boolean = false
}

/**
 * Turns the screen on for a ringing call, independent of the full-screen
 * intent (Android 14+ often refuses that, and then the call is only a
 * notification on a dark screen). Shared by the headless and the normal JS
 * runtime, so one ring holds at most one wake lock.
 */
object PickarsCallWake {
  private var lock: PowerManager.WakeLock? = null

  @Synchronized
  fun wake(ctx: Context, timeoutMs: Long): Boolean {
    val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    if (pm.isInteractive) return false // screen already on
    release()
    // ACQUIRE_CAUSES_WAKEUP turns the screen on; apps targeting Android 14+
    // need android.permission.TURN_SCREEN_ON in the manifest for it to work
    // (added by plugins/withPickarsCallKit.js).
    @Suppress("DEPRECATION")
    val wl = pm.newWakeLock(
      PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
      "pickars:incoming-call"
    )
    wl.setReferenceCounted(false)
    wl.acquire(timeoutMs.coerceIn(1_000L, 60_000L))
    lock = wl
    return true
  }

  @Synchronized
  fun release() {
    try {
      lock?.let { if (it.isHeld) it.release() }
    } catch (e: Exception) {
      // already released by its timeout
    }
    lock = null
  }
}

class PickarsCallAndroidModule : Module() {
  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("PickarsCallAndroid")

    // Android 14+: Play only grants USE_FULL_SCREEN_INTENT to calling/alarm
    // apps, and users can revoke it. Without it a ringing call can't wake the
    // screen or appear over the lock screen (it is a heads-up banner instead).
    Function("canUseFullScreenIntent") {
      val ctx = context ?: return@Function true
      if (Build.VERSION.SDK_INT < 34) return@Function true
      val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.canUseFullScreenIntent()
    }

    Function("openFullScreenIntentSettings") {
      val ctx = context ?: return@Function false
      val pkg = Uri.parse("package:${ctx.packageName}")
      val intent =
        if (Build.VERSION.SDK_INT >= 34) {
          Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg)
        } else {
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)
        }
      try {
        ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      } catch (e: Exception) {
        try {
          ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          true
        } catch (e2: Exception) {
          false
        }
      }
    }

    // Ringing call: turn the screen on (no-op if it is already on). The lock
    // is released by releaseCallWake or after timeoutMs, whichever is first.
    Function("wakeScreenForCall") { timeoutMs: Double ->
      val ctx = context ?: return@Function false
      try {
        PickarsCallWake.wake(ctx, timeoutMs.toLong())
      } catch (e: Exception) {
        false
      }
    }

    Function("releaseCallWake") {
      PickarsCallWake.release()
    }

    // While a call is ringing/connecting/active, let MainActivity show over
    // the lock screen and turn the screen on. Off again when the call ends.
    Function("setCallLockScreen") { active: Boolean ->
      PickarsCallLockScreen.active = active
      val activity = appContext.currentActivity
      if (activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        activity.runOnUiThread {
          activity.setShowWhenLocked(active)
          activity.setTurnScreenOn(active)
        }
      }
    }
  }
}

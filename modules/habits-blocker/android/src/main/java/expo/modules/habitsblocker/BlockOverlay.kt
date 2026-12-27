package expo.modules.habitsblocker

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Build
import android.provider.Settings
import android.text.format.DateFormat
import android.view.Gravity
import android.view.KeyEvent
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Date

/** The full-screen page shown over a blocked app. */
class BlockOverlay(private val context: Context) {
  private val windows = context.getSystemService(WindowManager::class.java)
  private var view: LinearLayout? = null
  private var shownFor: String? = null

  private class Action(val label: String, val run: () -> Unit)

  fun showBlocked(pkg: String, session: Session) = show("blocked $pkg ${session.id}") {
    val until = DateFormat.getTimeFormat(context)
      .format(Date(System.currentTimeMillis() + SessionManager.remaining(context, session)))
    page(
      pkg, "${Apps.label(context, pkg)} is paused", "${session.name} runs until $until.",
      if (session.beast) null else Action("Open Habits") { openHabits() }
    )
  }

  fun showGate(limit: Limit, left: Int, onOpen: () -> Unit) = show("gate ${limit.pkg} $left") {
    val app = Apps.label(context, limit.pkg)
    if (limit.dailyMinutes > 0) {
      page(
        limit.pkg, "No $app time left today", "You have used your ${limit.dailyMinutes} minutes. Going on breaks today's limit.",
        Action("Break my limit", onOpen)
      )
    } else if (left > 0) {
      val opens = if (left == 1) "This is your last open today." else "You have $left opens left today."
      page(limit.pkg, "Open $app?", opens, Action("Open for ${limit.minutesPerOpen} min", onOpen))
    } else {
      page(
        limit.pkg, "That was your last $app open", "Opening it again breaks today's limit.",
        Action("Break my limit", onOpen)
      )
    }
  }

  /** Leaves the app for real, so nothing keeps playing behind the page. */
  fun showTimeUp(limit: Limit, left: Int) {
    val body = if (limit.dailyMinutes > 0) "That was your ${limit.dailyMinutes} minutes for today." else when (left) {
      0 -> "That was your last open today."
      1 -> "You have 1 open left today."
      else -> "You have $left opens left today."
    }
    show("$TIME_UP ${limit.pkg}") {
      page(limit.pkg, "Time's up for ${Apps.label(context, limit.pkg)}", body, null, Action("Done") { hide() })
    }
    // Android only lets us go home from the background once our page is visible.
    view?.postDelayed({ goHome() }, 200)
  }

  val isShowingTimeUp: Boolean get() = shownFor?.startsWith(TIME_UP) == true

  private fun show(key: String, build: () -> LinearLayout) {
    if (shownFor == key) return
    hide()
    if (!Settings.canDrawOverlays(context)) return
    val page = build()
    @Suppress("DEPRECATION")
    val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    else WindowManager.LayoutParams.TYPE_PHONE
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.OPAQUE
    )
    if (Build.VERSION.SDK_INT >= 30) {
      params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
    }
    windows.addView(page, params)
    view = page
    shownFor = key
  }

  fun hide() {
    view?.let { runCatching { windows.removeView(it) } }
    view = null
    shownFor = null
  }

  private fun goHome() {
    context.startActivity(
      Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
  }

  private fun dp(v: Int) = (v * context.resources.displayMetrics.density).toInt()

  private fun page(
    pkg: String, title: String, body: String, second: Action?,
    first: Action = Action("Go to home screen") { goHome() }
  ): LinearLayout {
    val page = object : LinearLayout(context) {
      override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
          if (event.action == KeyEvent.ACTION_UP) first.run()
          return true
        }
        return super.dispatchKeyEvent(event)
      }
    }
    page.orientation = LinearLayout.VERTICAL
    page.gravity = Gravity.CENTER
    page.setBackgroundColor(PINE)
    page.setPadding(dp(32), dp(48), dp(32), dp(48))

    val icon = ImageView(context)
    runCatching { icon.setImageDrawable(context.packageManager.getApplicationIcon(pkg)) }
    icon.alpha = 0.55f
    icon.importantForAccessibility = ImageView.IMPORTANT_FOR_ACCESSIBILITY_NO
    page.addView(icon, LinearLayout.LayoutParams(dp(72), dp(72)))

    page.addView(text(title, 28f, CREAM, bold = true), row(top = 28))
    page.addView(text(body, 17f, MUTED), row(top = 10))
    page.addView(button(first.label, APRICOT, PINE, first.run), row(top = 40, height = 56))
    if (second != null) {
      page.addView(button(second.label, Color.TRANSPARENT, CREAM, second.run), row(top = 8, height = 56))
    }
    return page
  }

  private fun openHabits() {
    context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)?.let { context.startActivity(it) }
  }

  private fun row(top: Int, height: Int? = null) = LinearLayout.LayoutParams(
    LinearLayout.LayoutParams.MATCH_PARENT, height?.let { dp(it) } ?: LinearLayout.LayoutParams.WRAP_CONTENT
  ).apply { topMargin = dp(top) }

  private fun text(value: String, size: Float, color: Int, bold: Boolean = false) = TextView(context).apply {
    text = value
    textSize = size
    setTextColor(color)
    gravity = Gravity.CENTER
    if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
  }

  private fun button(label: String, fill: Int, ink: Int, onClick: () -> Unit) =
    text(label, 17f, ink, bold = true).apply {
      val shape = GradientDrawable().apply { setColor(fill); cornerRadius = dp(18).toFloat() }
      val mask = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = dp(18).toFloat() }
      background = RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), shape, mask)
      isClickable = true
      isFocusable = true
      setOnClickListener { onClick() }
    }

  private companion object {
    const val TIME_UP = "time-up"
    val PINE = Color.parseColor("#12261F")
    val CREAM = Color.parseColor("#F5F0E3")
    val MUTED = Color.parseColor("#A9B8AF")
    val APRICOT = Color.parseColor("#FFB169")
  }
}

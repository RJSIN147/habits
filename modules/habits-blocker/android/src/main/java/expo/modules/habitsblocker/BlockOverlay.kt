package expo.modules.habitsblocker

import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Build
import android.provider.Settings
import android.text.format.DateFormat
import android.view.Gravity
import android.view.KeyEvent
import android.view.WindowManager
import android.view.animation.OvershootInterpolator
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
      Look.STOP, "Nice try!", "${Apps.label(context, pkg)} is paused until $until.",
      if (session.beast) null else Action("Open Habits") { openHabits() }
    )
  }

  fun showGate(limit: Limit, left: Int, onOpen: () -> Unit) = show("gate ${limit.pkg} $left") {
    val app = Apps.label(context, limit.pkg)
    if (limit.dailyMinutes > 0) {
      page(
        Look.STOP, "No $app time left today", "You have used your ${limit.dailyMinutes} minutes. Going on breaks today's limit.",
        Action("Break my limit", onOpen)
      )
    } else if (left > 0) {
      val opens = if (left == 1) "This is your last open today." else "You have $left opens left today."
      page(Look.ASK, "Open $app?", opens, Action("Open for ${limit.minutesPerOpen} min", onOpen))
    } else {
      page(
        Look.STOP, "No $app opens left today", "Opening it now breaks today's limit.",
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
      page(Look.REST, "Time's up for ${Apps.label(context, limit.pkg)}", body, null, Action("Done") { hide() })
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
    look: Look, title: String, body: String, second: Action?,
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
    page.background = Rays(look.fill, look.ray)
    page.setPadding(dp(28), dp(56), dp(28), dp(40))

    page.addView(text(title, 38f, INK, R.font.rubik_black).apply { setLineSpacing(0f, 0.92f) }, row(top = 0))
    page.addView(text(body, 18f, INK, R.font.rubik_medium), row(top = 10))

    // Biscuit takes whatever room the words and buttons leave.
    val biscuit = ImageView(context)
    biscuit.setImageResource(look.art)
    biscuit.scaleType = ImageView.ScaleType.FIT_CENTER
    biscuit.importantForAccessibility = ImageView.IMPORTANT_FOR_ACCESSIBILITY_NO
    page.addView(biscuit, LinearLayout.LayoutParams(dp(260), 0, 1f).apply { topMargin = dp(20); bottomMargin = dp(24) })
    biscuit.scaleX = 0.8f
    biscuit.scaleY = 0.8f
    biscuit.animate().scaleX(1f).scaleY(1f).setDuration(420).setInterpolator(OvershootInterpolator(2.4f)).start()

    page.addView(button(first.label, first.run), row(top = 0, height = 60))
    if (second != null) {
      val quiet = text(second.label, 17f, INK, R.font.rubik_bold).apply {
        isClickable = true
        isFocusable = true
        setOnClickListener { second.run() }
      }
      page.addView(quiet, row(top = 6, height = 52))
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

  private fun text(value: String, size: Float, color: Int, font: Int) = TextView(context).apply {
    text = value
    textSize = size
    setTextColor(color)
    gravity = Gravity.CENTER
    typeface = if (Build.VERSION.SDK_INT >= 26) context.resources.getFont(font)
    else Typeface.create("sans-serif-medium", Typeface.NORMAL)
  }

  /** The app's thick button: a darker edge under the face. */
  private fun button(label: String, onClick: () -> Unit) =
    text(label, 18f, Color.WHITE, R.font.rubik_bold).apply {
      fun shape(color: Int) = GradientDrawable().apply { setColor(color); cornerRadius = dp(18).toFloat() }
      val layers = LayerDrawable(arrayOf(shape(EDGE), shape(INK)))
      layers.setLayerInset(1, 0, 0, 0, dp(5))
      background = RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), layers, shape(Color.WHITE))
      setPadding(dp(16), 0, dp(16), dp(5))
      isClickable = true
      isFocusable = true
      setOnClickListener { onClick() }
    }

  private enum class Look(val art: Int, val fill: Int, val ray: Int) {
    STOP(R.drawable.habits_biscuit_stop, 0xFFFF5A4E.toInt(), 0xFFFF7268.toInt()),
    ASK(R.drawable.habits_biscuit_ready, 0xFFFFCB2E.toInt(), 0xFFFFD75C.toInt()),
    REST(R.drawable.habits_biscuit_rest, 0xFF19C99A.toInt(), 0xFF3AD3AB.toInt()),
  }

  /** A sunburst behind Biscuit. */
  private class Rays(private val fill: Int, ray: Int) : Drawable() {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ray }

    override fun draw(canvas: Canvas) {
      canvas.drawColor(fill)
      val x = bounds.exactCenterX()
      val y = bounds.height() * 0.52f
      val far = bounds.height().toFloat()
      val circle = RectF(x - far, y - far, x + far, y + far)
      for (i in 0 until 12) canvas.drawArc(circle, i * 30f, 15f, true, paint)
    }

    override fun setAlpha(alpha: Int) = Unit
    override fun setColorFilter(filter: ColorFilter?) = Unit
    @Deprecated("Deprecated in Java")
    override fun getOpacity() = PixelFormat.OPAQUE
  }

  private companion object {
    const val TIME_UP = "time-up"
    val INK = Color.parseColor("#1B1440")
    val EDGE = Color.parseColor("#07031C")
  }
}

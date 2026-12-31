package expo.modules.donephone

import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.widget.ScrollView
import com.facebook.react.uimanager.events.NativeGestureUtil
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs

/** Tells how far the list inside is pulled down when it is already at its top. The list itself doesn't move. */
class PullView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
    var active = true
    private val onPull by EventDispatcher()
    private val onLetGo by EventDispatcher()

    private val slop = ViewConfiguration.get(context).scaledTouchSlop
    // On the screen, because this view itself moves with the finger.
    private var startX = 0f
    private var startY = 0f
    private var pulling = false

    override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) start(event)
        return event.actionMasked == MotionEvent.ACTION_MOVE && startsPull(event)
    }

    // Also gets every touch that nothing inside wants.
    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> start(event)
            MotionEvent.ACTION_MOVE ->
                if (pulling || startsPull(event)) onPull(mapOf("y" to (event.rawY - startY) / resources.displayMetrics.density))
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (pulling) {
                pulling = false
                NativeGestureUtil.notifyNativeGestureEnded(this, event)
                onLetGo(emptyMap<String, Any>())
            }
        }
        return true
    }

    private fun start(event: MotionEvent) {
        startX = event.rawX
        startY = event.rawY
        pulling = false
    }

    private fun startsPull(event: MotionEvent): Boolean {
        val y = event.rawY - startY
        if (!active || y <= slop || y <= abs(event.rawX - startX) || !isAtTop(this)) return false
        pulling = true
        startY = event.rawY // Without a jump
        parent?.requestDisallowInterceptTouchEvent(true)
        NativeGestureUtil.notifyNativeGestureStarted(this, event)
        return true
    }

    private fun isAtTop(view: View): Boolean = when (view) {
        is ScrollView -> !view.canScrollVertically(-1)
        is ViewGroup -> (0 until view.childCount).all { isAtTop(view.getChildAt(it)) }
        else -> true
    }
}

package com.focuslock.android.blocking

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Intent
import android.view.accessibility.AccessibilityEvent

/**
 * Native Android AccessibilityService that monitors foreground window changes
 * and launches the FocusLockGateActivity whenever a user opens a blocked package
 * while required daily missions remain incomplete.
 *
 * NOTE: UsageStatsManager alone only reads historical app usage; AccessibilityService
 * (with explicit user approval in Android Accessibility Settings) is the supported
 * consumer Android mechanism for real-time foreground app interception.
 */
class FocusLockAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        serviceInfo = AccessibilityServiceInfo().apply {
            eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
            feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC
            flags = AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS
            notificationTimeout = 100
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return

        // Never block essential device functions, dialer, emergency services, or FocusLock itself
        if (FocusLockController.isEssentialPackage(pkg) || pkg == packageName) return

        val state = FocusLockController.getLockState(applicationContext)
        if (state.isLocked && state.blockedPackages.contains(pkg)) {
            val gateIntent = Intent(this, FocusLockGateActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("blocked_package", pkg)
                putExtra("remaining_missions", state.remainingRequiredMissions)
            }
            startActivity(gateIntent)
        }
    }

    override fun onInterrupt() {
        // Required override when system interrupts accessibility feedback
    }
}

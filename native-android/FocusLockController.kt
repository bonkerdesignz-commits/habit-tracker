package com.focuslock.android.blocking

import android.content.Context

data class NativeLockState(
    val isLocked: Boolean,
    val blockedPackages: Set<String>,
    val remainingRequiredMissions: Int,
    val emergencyOverrideUntilMs: Long
)

object FocusLockController {
    private const val PREFS = "focuslock_native_state"

    private val ESSENTIAL_PACKAGES = setOf(
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.phone",
        "com.android.emergency",
        "com.android.settings",
        "com.android.systemui"
    )

    fun isEssentialPackage(packageName: String): Boolean =
        ESSENTIAL_PACKAGES.contains(packageName)

    fun syncFromBackend(
        context: Context,
        isEnabled: Boolean,
        allRequiredCompleted: Boolean,
        remainingCount: Int,
        blockedPackages: Set<String>,
        emergencyOverrideUntilMs: Long
    ) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val emergencyActive = now < emergencyOverrideUntilMs
        val shouldLock = isEnabled && !allRequiredCompleted && !emergencyActive

        prefs.edit()
            .putBoolean("is_locked", shouldLock)
            .putInt("remaining_missions", remainingCount)
            .putStringSet("blocked_packages", blockedPackages)
            .putLong("emergency_until_ms", emergencyOverrideUntilMs)
            .apply()
    }

    fun getLockState(context: Context): NativeLockState {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val emergencyUntil = prefs.getLong("emergency_until_ms", 0L)
        val rawLocked = prefs.getBoolean("is_locked", false)
        val isLocked = rawLocked && System.currentTimeMillis() >= emergencyUntil
        return NativeLockState(
            isLocked = isLocked,
            blockedPackages = prefs.getStringSet("blocked_packages", emptySet()) ?: emptySet(),
            remainingRequiredMissions = prefs.getInt("remaining_missions", 0),
            emergencyOverrideUntilMs = emergencyUntil
        )
    }
}

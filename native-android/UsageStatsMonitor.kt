package com.focuslock.android.blocking

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Process
import android.provider.Settings

data class AppUsageSummary(
    val packageName: String,
    val totalForegroundMinutes: Long
)

/**
 * Reads screen-time metrics via Android UsageStatsManager after the user grants
 * PACKAGE_USAGE_STATS permission in Settings -> Special app access -> Usage access.
 *
 * UsageStatsManager is strictly a telemetry/monitoring API; it does not block apps.
 */
object UsageStatsMonitor {

    fun hasUsageAccessPermission(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.unsafeCheckOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        )
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun openUsageAccessSettings(context: Context) {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun getTodayUsage(context: Context, trackedPackages: Set<String>): List<AppUsageSummary> {
        if (!hasUsageAccessPermission(context)) return emptyList()
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val end = System.currentTimeMillis()
        val start = end - (24L * 60L * 60L * 1000L)
        val stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end) ?: emptyList()

        return stats
            .filter { trackedPackages.contains(it.packageName) && it.totalTimeInForeground > 0 }
            .map {
                AppUsageSummary(
                    packageName = it.packageName,
                    totalForegroundMinutes = it.totalTimeInForeground / 60_000L
                )
            }
            .sortedByDescending { it.totalForegroundMinutes }
    }
}

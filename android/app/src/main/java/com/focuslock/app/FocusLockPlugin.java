package com.focuslock.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;

@CapacitorPlugin(name = "FocusLock")
public class FocusLockPlugin extends Plugin {

    @PluginMethod
    public void syncPolicy(PluginCall call) {
        boolean isEnabled = Boolean.TRUE.equals(call.getBoolean("isEnabled", false));
        boolean lockActive = Boolean.TRUE.equals(call.getBoolean("lockActive", false));
        JSArray appsArray = call.getArray("blockedApps");
        Set<String> appNames = new HashSet<>();
        if (appsArray != null) {
            for (int i = 0; i < appsArray.length(); i++) {
                try {
                    appNames.add(appsArray.getString(i));
                } catch (JSONException ignored) {
                }
            }
        }
        Set<String> packages = FocusLockAccessibilityService.resolvePackageNames(appNames);
        SharedPreferences prefs = getContext().getSharedPreferences(
            FocusLockAccessibilityService.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs.edit()
            .putBoolean(FocusLockAccessibilityService.KEY_ENABLED, isEnabled)
            .putBoolean(FocusLockAccessibilityService.KEY_LOCK_ACTIVE, lockActive)
            .putStringSet(FocusLockAccessibilityService.KEY_BLOCKED_PACKAGES, packages)
            .apply();

        JSObject ret = new JSObject();
        ret.put("synced", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getPermissionsStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("accessibilityEnabled", FocusLockAccessibilityService.isServiceEnabled(getContext()));
        ret.put("usageStatsGranted", UsageStatsMonitor.hasUsageStatsPermission(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(fallback);
        }
        call.resolve();
    }
}

package com.focuslock.app;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.accessibility.AccessibilityEvent;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

public class FocusLockAccessibilityService extends AccessibilityService {
    public static final String PREFS_NAME = "focuslock_native_policy";
    public static final String KEY_ENABLED = "is_enabled";
    public static final String KEY_LOCK_ACTIVE = "lock_active";
    public static final String KEY_BLOCKED_PACKAGES = "blocked_packages";

    private static final Set<String> ESSENTIAL_PACKAGES = new HashSet<>(Arrays.asList(
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.phone",
        "com.android.mms",
        "com.google.android.apps.messaging",
        "com.android.camera",
        "com.android.camera2",
        "com.google.android.GoogleCamera",
        "com.google.android.apps.maps",
        "com.android.calculator2",
        "com.google.android.calculator",
        "com.android.settings",
        "com.android.systemui"
    ));

    private static final Map<String, String> APP_NAME_TO_PACKAGE = new HashMap<>();
    static {
        APP_NAME_TO_PACKAGE.put("Instagram", "com.instagram.android");
        APP_NAME_TO_PACKAGE.put("YouTube", "com.google.android.youtube");
        APP_NAME_TO_PACKAGE.put("TikTok", "com.zhiliaoapp.musically");
        APP_NAME_TO_PACKAGE.put("Snapchat", "com.snapchat.android");
        APP_NAME_TO_PACKAGE.put("Reddit", "com.reddit.frontpage");
        APP_NAME_TO_PACKAGE.put("X / Twitter", "com.twitter.android");
        APP_NAME_TO_PACKAGE.put("Discord", "com.discord");
        APP_NAME_TO_PACKAGE.put("Netflix", "com.netflix.mediaclient");
    }

    public static Set<String> resolvePackageNames(Set<String> appNames) {
        Set<String> packages = new HashSet<>();
        for (String name : appNames) {
            String mapped = APP_NAME_TO_PACKAGE.get(name);
            if (mapped != null) {
                packages.add(mapped);
            } else if (name.contains(".")) {
                packages.add(name);
            }
        }
        return packages;
    }

    public static boolean isServiceEnabled(Context context) {
        String expected = context.getPackageName() + "/" + FocusLockAccessibilityService.class.getName();
        String enabled = Settings.Secure.getString(
            context.getContentResolver(),
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        );
        if (TextUtils.isEmpty(enabled)) return false;
        TextUtils.SimpleStringSplitter splitter = new TextUtils.SimpleStringSplitter(':');
        splitter.setString(enabled);
        while (splitter.hasNext()) {
            if (splitter.next().equalsIgnoreCase(expected)) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return;
        }
        CharSequence pkgChar = event.getPackageName();
        if (pkgChar == null) return;
        String pkg = pkgChar.toString();

        if (pkg.equals(getPackageName()) || ESSENTIAL_PACKAGES.contains(pkg)) {
            return;
        }

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean isEnabled = prefs.getBoolean(KEY_ENABLED, false);
        boolean lockActive = prefs.getBoolean(KEY_LOCK_ACTIVE, false);
        if (!isEnabled || !lockActive) return;

        Set<String> blocked = prefs.getStringSet(KEY_BLOCKED_PACKAGES, new HashSet<>());
        if (blocked != null && blocked.contains(pkg)) {
            Intent intent = new Intent(this, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            intent.putExtra("focuslock_blocked_package", pkg);
            startActivity(intent);
        }
    }

    @Override
    public void onInterrupt() {
        // Required override
    }
}

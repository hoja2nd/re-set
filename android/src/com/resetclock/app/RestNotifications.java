package com.resetclock.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.service.notification.StatusBarNotification;
import org.json.JSONException;
import org.json.JSONObject;

/** The OS owns the status chip and completion alarm; no background polling is needed. */
final class RestNotifications {
    private static final String PROGRESS_CHANNEL = "rest-progress";
    private static final String COMPLETE_CHANNEL = "rest-complete";
    static final String ACTION_COMPLETE = "com.resetclock.app.REST_COMPLETE";
    static final String ACTION_DISMISS = "com.resetclock.app.REST_DISMISS";
    static final String ACTION_OPEN_CLOCK = "com.resetclock.app.OPEN_CLOCK";
    private static final int NOTIFICATION_ID = 10;
    private static boolean foreground;

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences("rest-notification", Context.MODE_PRIVATE);
    }

    // WebView's bridge runs off the main thread. Serialize it with the receiver
    // and lifecycle callbacks so only one path can consume an active rest.
    static synchronized boolean sync(Context context, String json, boolean userStarted) {
        try {
            JSONObject data = new JSONObject(json);
            long end = data.getLong("end");
            int digit = data.getInt("digit");
            String language = data.getString("language");
            String color = data.getString("color");
            int total = data.getInt("setCount");
            int done = data.getInt("setsCompleted");
            boolean sets = data.getBoolean("setsEnabled");
            if (end < 0 || end > System.currentTimeMillis() + 10 * 60_000L
                    || digit < 0 || digit > 9 || total < 1 || total > 12 || done < 0 || done > total
                    || !color.matches("#[0-9a-fA-F]{6}")
                    || !(language.equals("ko") || language.equals("en") || language.equals("ja"))) return false;
            SharedPreferences prefs = store(context);
            long oldEnd = prefs.getLong("end", 0);
            boolean stopped = data.optBoolean("stopped", false);
            boolean due = end <= System.currentTimeMillis();
            boolean active = !stopped && data.getBoolean("active") && !due;
            boolean wasActive = prefs.getBoolean("active", false);
            boolean starting = active && (userStarted || !wasActive || oldEnd != end);
            if (wasActive && !stopped && oldEnd == end && due) {
                complete(context, end);
            } else if (stopped || starting || oldEnd != end || (wasActive && !active)) {
                cancel(context, oldEnd);
            }
            SharedPreferences.Editor editor = prefs.edit().putLong("end", end).putBoolean("active", active)
                .putInt("digit", digit).putString("language", language).putString("color", color)
                .putInt("total", total).putInt("done", done)
                .putBoolean("sets", sets);
            if (starting) editor.remove("dismissed");
            editor.apply();
            if (starting) {
                channels(context, language);
                schedule(context, end);
            }
            if (active && !foreground) showProgress(context);
            return active;
        } catch (JSONException | IllegalArgumentException exception) {
            return false;
        }
    }

    static synchronized void setForeground(Context context, boolean visible) {
        foreground = visible;
        if (visible) {
            // Read the system's decision before returning to the app removes the card.
            auditPosted(context);
            manager(context).cancel(NOTIFICATION_ID);
            // Revoking exact alarm access can remove the system's reservation.
            SharedPreferences prefs = store(context);
            long end = prefs.getLong("end", 0);
            if (prefs.getBoolean("active", false) && end > System.currentTimeMillis()) {
                schedule(context, end);
            }
        }
        else showProgress(context);
    }

    private static NotificationManager manager(Context context) {
        return (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private static AlarmManager alarms(Context context) {
        return (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    }

    private static PendingIntent alarmIntent(Context context, long end) {
        Intent intent = new Intent(context, RestAlarmReceiver.class).setAction(ACTION_COMPLETE)
            .setData(Uri.parse("reset-clock://complete/" + end));
        intent.putExtra("end", end);
        return PendingIntent.getBroadcast(context, 1, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void cancel(Context context, long end) {
        if (end > 0) alarms(context).cancel(alarmIntent(context, end));
        manager(context).cancel(NOTIFICATION_ID);
        Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator != null) vibrator.cancel();
    }

    private static boolean canScheduleExact(Context context) {
        return Build.VERSION.SDK_INT < 31 || alarms(context).canScheduleExactAlarms();
    }

    private static void schedule(Context context, long end) {
        AlarmManager alarms = alarms(context);
        PendingIntent pending = alarmIntent(context, end);
        try {
            if (canScheduleExact(context)) {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, pending);
            } else {
                // Android 12 users may revoke Alarms & reminders access.
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, pending);
            }
        } catch (SecurityException exception) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, pending);
        }
    }

    private static boolean allowed(Context context) {
        return (Build.VERSION.SDK_INT < 33
                || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
            && manager(context).areNotificationsEnabled();
    }

    private static void channels(Context context, String language) {
        NotificationChannel progress = new NotificationChannel(PROGRESS_CHANNEL,
            text(language, "휴식 진행", "Rest in progress", "休憩中"), NotificationManager.IMPORTANCE_LOW);
        progress.setSound(null, null);
        progress.enableVibration(false);
        NotificationChannel complete = new NotificationChannel(COMPLETE_CHANNEL,
            text(language, "휴식 완료", "Rest complete", "休憩終了"), NotificationManager.IMPORTANCE_DEFAULT);
        complete.setSound(null, null);
        complete.enableVibration(true);
        complete.setVibrationPattern(new long[] {0, 40});
        manager(context).createNotificationChannel(progress);
        manager(context).createNotificationChannel(complete);
    }

    private static PendingIntent openClockIntent(Context context) {
        Intent open = new Intent(context, MainActivity.class)
            .setAction(ACTION_OPEN_CLOCK)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, 2, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static Notification.Builder builder(Context context, SharedPreferences prefs, String channel) {
        int icon = context.getResources().getIdentifier("ic_target_" + prefs.getInt("digit", 0),
            "drawable", context.getPackageName());
        Notification.Builder builder = new Notification.Builder(context, channel).setSmallIcon(icon)
            .setContentIntent(openClockIntent(context)).setColor(Color.parseColor(prefs.getString("color", "#a9cbd2")))
            .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_STOPWATCH);
        return builder;
    }

    private static boolean isSamsung() {
        return "samsung".equalsIgnoreCase(Build.MANUFACTURER);
    }

    private static void samsungChip(Context context, SharedPreferences prefs, Notification.Builder notification) {
        if (!isSamsung()) return;
        // Observed One UI extras, separate from Android's promotion flag.
        // Samsung can ignore them or restrict the app list; these do not bypass that gate.
        String digit = String.valueOf(prefs.getInt("digit", 0));
        String language = prefs.getString("language", "ko");
        int mark = context.getResources().getIdentifier("ic_chip_mark", "drawable", context.getPackageName());
        Bundle extras = new Bundle();
        extras.putInt("android.ongoingActivityNoti.style", 1);
        extras.putString("android.ongoingActivityNoti.primaryInfo", text(language, "휴식 중", "Rest in progress", "休憩中"));
        extras.putString("android.ongoingActivityNoti.secondaryInfo", "TARGET " + digit);
        extras.putString("android.ongoingActivityNoti.chipExpandedText", digit);
        extras.putInt("android.ongoingActivityNoti.chipBgColor", Color.parseColor(prefs.getString("color", "#a9cbd2")));
        extras.putParcelable("android.ongoingActivityNoti.chipIcon", Icon.createWithResource(context, mark));
        extras.putString("android.ongoingActivityNoti.nowbarPrimaryInfo", "TARGET " + digit);
        extras.putString("android.ongoingActivityNoti.nowbarSecondaryInfo", text(language, "휴식 중", "Rest in progress", "休憩中"));
        notification.addExtras(extras);
    }

    private static String requestPromotion(Notification.Builder notification, int digit) {
        if (Build.VERSION.SDK_INT < 36) return "unsupported";
        String request = "extra";
        try {
            // This public method was added in API 36.1. The app also runs on base 36.
            Notification.Builder.class.getMethod("setRequestPromotedOngoing", Boolean.TYPE)
                .invoke(notification, true);
            request = "public-api";
        } catch (ReflectiveOperationException exception) {
            Bundle extras = new Bundle();
            extras.putBoolean("android.requestPromotedOngoing", true);
            notification.addExtras(extras);
        }
        // Request explicit text for One UI instead of an icon-only chip. The Samsung icon is decorative,
        // while the ordinary status-bar icon remains TARGET if no pebble is rendered.
        notification.setShortCriticalText(isSamsung() ? String.valueOf(digit) : "").setShowWhen(false);
        if (!notification.build().hasPromotableCharacteristics()) {
            // Base Android 16 used colorized for eligibility. Later versions forbid it.
            notification.setColorized(true);
            if (notification.build().hasPromotableCharacteristics()) request += "+base16-colorized";
            else notification.setColorized(false);
        }
        return request;
    }

    private static void post(Context context, Notification notification, String request, long end) {
        SharedPreferences prefs = store(context);
        try {
            JSONObject record = new JSONObject();
            record.put("createdAt", System.currentTimeMillis());
            record.put("end", end);
            record.put("digit", prefs.getInt("digit", 0));
            record.put("icon", "ic_target_" + prefs.getInt("digit", 0));
            record.put("request", request);
            record.put("channel", notification.getChannelId());
            record.put("candidate", Build.VERSION.SDK_INT >= 36 && notification.hasPromotableCharacteristics());
            record.put("promotionAllowedAtPost", Build.VERSION.SDK_INT >= 36 && manager(context).canPostPromotedNotifications());
            record.put("colorized", notification.extras.getBoolean(Notification.EXTRA_COLORIZED, false));
            record.put("shortCriticalText", Build.VERSION.SDK_INT >= 36
                ? notification.getShortCriticalText() : JSONObject.NULL);
            record.put("samsungChipRequested", notification.extras.containsKey("android.ongoingActivityNoti.style"));
            record.put("samsungChipText", notification.extras.getString("android.ongoingActivityNoti.chipExpandedText", ""));
            record.put("contentOpensClock", notification.contentIntent != null);
            record.put("posted", false);
            record.put("promoted", JSONObject.NULL);
            String key = PROGRESS_CHANNEL.equals(notification.getChannelId()) ? "last-progress" : "last-complete";
            prefs.edit().putString(key, record.toString()).apply();
        } catch (JSONException exception) { /* Notification delivery still proceeds. */ }
        manager(context).notify(NOTIFICATION_ID, notification);
        auditPosted(context);
        final Context application = context.getApplicationContext();
        Handler handler = new Handler(Looper.getMainLooper());
        for (long delay : new long[] {300, 1200}) {
            handler.postDelayed(new Runnable() {
                @Override public void run() { auditPosted(application); }
            }, delay);
        }
    }

    private static void auditPosted(Context context) {
        try {
            for (StatusBarNotification posted : manager(context).getActiveNotifications()) {
                if (posted.getId() != NOTIFICATION_ID) continue;
                Notification notification = posted.getNotification();
                String key = PROGRESS_CHANNEL.equals(notification.getChannelId()) ? "last-progress" : "last-complete";
                JSONObject record = new JSONObject(store(context).getString(key, "{}"));
                if (record.optLong("end") != notification.when) continue;
                record.put("posted", true);
                record.put("checkedAt", System.currentTimeMillis());
                record.put("flags", notification.flags);
                record.put("promoted", Build.VERSION.SDK_INT >= 36
                    && (notification.flags & Notification.FLAG_PROMOTED_ONGOING) != 0);
                record.put("systemIcon", notification.getSmallIcon().toString());
                record.put("systemShortCriticalText", Build.VERSION.SDK_INT >= 36
                    ? notification.getShortCriticalText() : JSONObject.NULL);
                store(context).edit().putString(key, record.toString()).apply();
            }
        } catch (JSONException | SecurityException exception) { /* Preserve the previous observation. */ }
    }

    static JSONObject diagnostics(Context context) {
        JSONObject result = new JSONObject();
        try {
            result.put("appVersion", context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName);
            result.put("android", Build.VERSION.RELEASE);
            result.put("sdk", Build.VERSION.SDK_INT);
            result.put("device", Build.MANUFACTURER + " " + Build.MODEL);
            result.put("samsung", isSamsung());
            result.put("notificationsAllowed", allowed(context));
            result.put("exactAlarmsAllowed", canScheduleExact(context));
            NotificationChannel completion = manager(context).getNotificationChannel(COMPLETE_CHANNEL);
            result.put("completeChannelImportance", completion == null ? JSONObject.NULL : completion.getImportance());
            result.put("completeChannelVibration", completion == null ? JSONObject.NULL : completion.shouldVibrate());
            result.put("promotionSupported", Build.VERSION.SDK_INT >= 36);
            result.put("promotionAllowed", Build.VERSION.SDK_INT >= 36 && manager(context).canPostPromotedNotifications());
            NotificationChannel channel = manager(context).getNotificationChannel(PROGRESS_CHANNEL);
            result.put("channelImportance", channel == null ? JSONObject.NULL : channel.getImportance());
            result.put("progress", new JSONObject(store(context).getString("last-progress", "{}")));
            result.put("complete", new JSONObject(store(context).getString("last-complete", "{}")));
        } catch (JSONException | PackageManager.NameNotFoundException exception) { /* Return available fields. */ }
        return result;
    }

    private static void showProgress(Context context) {
        SharedPreferences prefs = store(context);
        long end = prefs.getLong("end", 0);
        if (foreground || !prefs.getBoolean("active", false) || end <= System.currentTimeMillis()
                || prefs.getLong("dismissed", 0) == end || !allowed(context)) return;
        String language = prefs.getString("language", "ko");
        channels(context, language);
        Intent dismiss = new Intent(context, RestAlarmReceiver.class).setAction(ACTION_DISMISS)
            .setData(Uri.parse("reset-clock://dismiss/" + end)).putExtra("end", end);
        PendingIntent deleted = PendingIntent.getBroadcast(context, 3, dismiss,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder notification = builder(context, prefs, PROGRESS_CHANNEL)
            .setContentTitle(text(language, "휴식 중", "Rest in progress", "休憩中"))
            .setContentText("TARGET " + prefs.getInt("digit", 0))
            .setOngoing(true).setOnlyAlertOnce(true).setWhen(end)
            .setShowWhen(false)
            .setTimeoutAfter(Math.max(1, end - System.currentTimeMillis()))
            .setDeleteIntent(deleted);
        if (prefs.getBoolean("sets", false)) {
            notification.setSubText(prefs.getInt("done", 0) + " / " + prefs.getInt("total", 4));
        }
        samsungChip(context, prefs, notification);
        String request = requestPromotion(notification, prefs.getInt("digit", 0));
        post(context, notification.build(), request, end);
    }

    static synchronized void receive(Context context, Intent intent) {
        SharedPreferences prefs = store(context);
        long end = intent.getLongExtra("end", 0);
        if (end == 0 || end != prefs.getLong("end", 0)) return;
        if (ACTION_DISMISS.equals(intent.getAction())) {
            prefs.edit().putLong("dismissed", end).apply();
            return;
        }
        if (ACTION_COMPLETE.equals(intent.getAction())) complete(context, end);
    }

    private static void complete(Context context, long end) {
        SharedPreferences prefs = store(context);
        if (!prefs.getBoolean("active", false) || System.currentTimeMillis() < end) return;
        prefs.edit().putBoolean("active", false).apply();
        alarms(context).cancel(alarmIntent(context, end));
        manager(context).cancel(NOTIFICATION_ID);
        if (!allowed(context)) return;
        String language = prefs.getString("language", "ko");
        channels(context, language);
        NotificationChannel channel = manager(context).getNotificationChannel(COMPLETE_CHANNEL);
        if (channel == null || channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return;
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        KeyguardManager keyguard = (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE);
        if (foreground && power.isInteractive() && !keyguard.isKeyguardLocked()) {
            vibrateInForeground(context, channel);
            return;
        }
        if (prefs.getLong("dismissed", 0) == end) return;
        // The notification channel owns background vibration, including DND.
        Notification notification = builder(context, prefs, COMPLETE_CHANNEL)
            .setContentTitle(text(language, "휴식 완료", "Rest complete", "休憩終了"))
            .setContentText("TARGET " + prefs.getInt("digit", 0))
            .setWhen(end).setAutoCancel(true).setTimeoutAfter(15 * 60_000L).build();
        post(context, notification, "completion-standard", end);
    }

    private static void vibrateInForeground(Context context, NotificationChannel channel) {
        AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (!channel.shouldVibrate() || channel.getImportance() < NotificationManager.IMPORTANCE_DEFAULT
                || audio.getRingerMode() == AudioManager.RINGER_MODE_SILENT
                || manager(context).getCurrentInterruptionFilter() != NotificationManager.INTERRUPTION_FILTER_ALL) return;
        Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            AudioAttributes attributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION).build();
            vibrator.vibrate(VibrationEffect.createOneShot(24, VibrationEffect.DEFAULT_AMPLITUDE), attributes);
        }
    }

    private static String text(String language, String ko, String en, String ja) {
        return language.equals("en") ? en : language.equals("ja") ? ja : ko;
    }
}

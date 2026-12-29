package com.resetclock.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class RestAlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        RestNotifications.receive(context, intent);
    }
}

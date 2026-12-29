package com.resetclock.app;

import android.app.Activity;
import android.Manifest;
import android.content.SharedPreferences;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/assets/index.html";
    private static final Map<String, String> ASSETS;
    static {
        Map<String, String> assets = new HashMap<>();
        assets.put("index.html", "text/html");
        assets.put("src/app.js", "application/javascript");
        assets.put("src/time.js", "application/javascript");
        assets.put("src/styles.css", "text/css");
        assets.put("manifest.webmanifest", "application/manifest+json");
        assets.put("assets/icon.svg", "image/svg+xml");
        assets.put("assets/icon-192.png", "image/png");
        assets.put("assets/icon-512.png", "image/png");
        assets.put("assets/fonts/InterDisplay-ExtraLight.woff2", "font/woff2");
        assets.put("assets/fonts/Inter-LICENSE.txt", "text/plain");
        ASSETS = Collections.unmodifiableMap(assets);
    }

    private WebView webView;
    private FrameLayout surface;
    private SharedPreferences appearance;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        appearance = getSharedPreferences("appearance", MODE_PRIVATE);
        surface = new FrameLayout(this);
        surface.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= 30) {
                    int types = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout();
                    Insets edges = insets.getInsets(types);
                    view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                    // The parent already protects the WebView from system UI.
                    // Forward zeroed insets so web content does not add them twice.
                    return new WindowInsets.Builder(insets)
                        .setInsets(types, Insets.NONE)
                        .setInsetsIgnoringVisibility(types, Insets.NONE)
                        .setDisplayCutout(null)
                        .build();
                } else {
                    view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
                }
                WindowInsets handled = insets.consumeSystemWindowInsets();
                return Build.VERSION.SDK_INT >= 28 ? handled.consumeDisplayCutout() : handled;
            }
        });

        webView = new WebView(this);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setTextZoom(100);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new LocalContentClient());
        webView.addJavascriptInterface(new AndroidClock(), "AndroidClock");
        surface.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(surface);
        applyTheme(appearance.getString("color", "#1d2020"), appearance.getBoolean("light", false));
        surface.requestApplyInsets();

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, new OnBackInvokedCallback() {
                    @Override public void onBackInvoked() { handleBack(); }
                });
        }
        webView.loadUrl(START_URL);
    }

    private static boolean isLocalAsset(Uri uri) {
        return "https".equals(uri.getScheme()) && ASSET_HOST.equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443)
            && uri.getPath() != null && uri.getPath().startsWith("/assets/")
            && ASSETS.containsKey(uri.getPath().substring("/assets/".length()));
    }

    private final class LocalContentClient extends WebViewClient {
        @Override public void onPageFinished(WebView view, String url) {
            if (RestNotifications.ACTION_OPEN_CLOCK.equals(getIntent().getAction())) showClockFromNotification();
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !isLocalAsset(request.getUrl());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!isLocalAsset(uri) || !"GET".equals(request.getMethod())) return missing();
            String asset = uri.getPath().substring("/assets/".length());
            try {
                InputStream content = getAssets().open("www/" + asset);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-store");
                headers.put("X-Content-Type-Options", "nosniff");
                return new WebResourceResponse(ASSETS.get(asset), "UTF-8", 200, "OK", headers, content);
            } catch (IOException exception) {
                return missing();
            }
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private void applyTheme(String hex, boolean light) {
        int color = Color.parseColor(hex);
        surface.setBackgroundColor(color);
        webView.setBackgroundColor(color);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        if (light) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        getWindow().getDecorView().setSystemUiVisibility(flags);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(light ? mask : 0, mask);
            }
        }
    }

    public final class AndroidClock {
        @JavascriptInterface public void vibrate(int milliseconds) {
            if (milliseconds <= 0 || milliseconds > 2000) return;
            final Vibrator vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(VibrationEffect.createOneShot(milliseconds, VibrationEffect.DEFAULT_AMPLITUDE));
            }
        }

        @JavascriptInterface public boolean wasRestNotified(long end) {
            return RestNotifications.wasNotified(MainActivity.this, end);
        }

        @JavascriptInterface public String getNotificationDiagnostics() {
            return RestNotifications.diagnostics(MainActivity.this).toString();
        }

        @JavascriptInterface public void copyNotificationDiagnostics() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    ClipboardManager clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    String report = RestNotifications.diagnostics(MainActivity.this).toString();
                    clipboard.setPrimaryClip(ClipData.newPlainText("RE:SET notification diagnostics", report));
                    String language = getSharedPreferences("rest-notification", MODE_PRIVATE).getString("language", "ko");
                    Toast.makeText(MainActivity.this, language.equals("en") ? "Diagnostics copied"
                        : language.equals("ja") ? "診断をコピーしました" : "진단을 복사했습니다", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface public void openNotificationSettings(final boolean promotion) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (promotion && Build.VERSION.SDK_INT >= 36) {
                        try {
                            String action = (String) Settings.class.getField("ACTION_MANAGE_APP_PROMOTED_NOTIFICATIONS").get(null);
                            if (openSystemSettings(action)) return;
                        } catch (ReflectiveOperationException exception) { /* Base Android 16 action below. */ }
                        if (openSystemSettings(Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS)) return;
                    }
                    if (openSystemSettings(Settings.ACTION_APP_NOTIFICATION_SETTINGS)) return;
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName())));
                }
            });
        }

        @JavascriptInterface public void openLiveDisplaySettings() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    // Android cannot enable Samsung's global developer option for the user.
                    if (!openSystemSettings(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)) {
                        openSystemSettings(Settings.ACTION_DEVICE_INFO_SETTINGS);
                    }
                }
            });
        }

        @JavascriptInterface public void setThemeColor(final String hex, final boolean light) {
            if (hex == null || !hex.matches("#[0-9a-fA-F]{6}")) return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    applyTheme(hex, light);
                    appearance.edit().putString("color", hex).putBoolean("light", light).apply();
                }
            });
        }

        @JavascriptInterface public void syncRest(final String json, final boolean userStarted) {
            if (json == null || json.length() > 2048) return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    boolean active = RestNotifications.sync(MainActivity.this, json, userStarted);
                    if (active && userStarted && Build.VERSION.SDK_INT >= 33
                            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                            && !appearance.getBoolean("notification-requested", false)) {
                        appearance.edit().putBoolean("notification-requested", true).apply();
                        requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 10);
                    }
                }
            });
        }
    }

    private boolean openSystemSettings(String action) {
        try {
            Intent intent = new Intent(action).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            if (intent.resolveActivity(getPackageManager()) == null) return false;
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException | SecurityException exception) { return false; }
    }

    private void handleBack() {
        webView.evaluateJavascript("(() => { const dialog = document.getElementById('settings-dialog');"
            + " if (dialog && dialog.open) { dialog.close(); return true; } return false; })()",
            new ValueCallback<String>() {
                @Override public void onReceiveValue(String closedSettings) {
                    if (!"true".equals(closedSettings)) finish();
                }
            });
    }

    @Override public void onBackPressed() { handleBack(); }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (RestNotifications.ACTION_OPEN_CLOCK.equals(intent.getAction())) showClockFromNotification();
    }

    private void showClockFromNotification() {
        if (webView == null) return;
        webView.evaluateJavascript("(() => { const dialog = document.getElementById('settings-dialog');"
            + " if (dialog && dialog.open) dialog.close(); window.dispatchEvent(new Event('focus')); })()", null);
    }

    @Override protected void onResume() {
        super.onResume();
        RestNotifications.setForeground(this, true);
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript("window.dispatchEvent(new Event('focus'))", null);
        }
    }

    @Override protected void onPause() {
        RestNotifications.setForeground(this, false);
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        if (webView != null) {
            surface.removeView(webView);
            webView.removeJavascriptInterface("AndroidClock");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}

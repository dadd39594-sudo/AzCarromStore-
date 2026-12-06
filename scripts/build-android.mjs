import fs from 'fs';
import path from 'path';

const WEB_CLIENT_ID = '329574371848-rtjk8o9geqe3d9uupa8c99cbi7htlr7p.apps.googleusercontent.com';
const versionName = (process.env.APP_VERSION_NAME || '14.1').trim();
const versionCode = Number(String(process.env.APP_VERSION_CODE || '141').replace(/[^0-9]/g, '')) || 141;

const dirs = [
  'android-build/app/src/main/java/com/azcarromstore/app',
  'android-build/app/src/main/res/values',
  'android-build/app/src/main/res/xml',
  'android-build/app/src/main/res/drawable',
  'android-build/app/src/main/res/mipmap-xxhdpi',
  'android-build/app/src/main/res/mipmap-xxxhdpi',
  'android-build/app/src/main/assets'
];
for (const d of dirs) fs.mkdirSync(d, { recursive: true });

fs.copyFileSync('android-keys/release.keystore', 'android-build/app/release.keystore');
fs.copyFileSync('favicon-512.png', 'android-build/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png');
fs.copyFileSync('favicon-192.png', 'android-build/app/src/main/res/mipmap-xxhdpi/ic_launcher.png');
fs.copyFileSync('favicon-512.png', 'android-build/app/src/main/res/drawable/splash_logo.png');

const assetFiles = [
  'index.html', 'giveaway.html', 'earn.html', 'admin.html',
  'privacy.html', 'terms.html', 'refund.html',
  'style.css', 'app.js', 'manifest.json', 'robots.txt', 'version.json'
];
for (const f of assetFiles) {
  if (fs.existsSync(f)) {
    fs.copyFileSync(f, path.join('android-build/app/src/main/assets', f));
  }
}
if (fs.existsSync('images')) {
  fs.cpSync('images', 'android-build/app/src/main/assets/images', { recursive: true });
}

fs.writeFileSync('android-build/settings.gradle', `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "AZCarromStore"
include ':app'
`, 'utf8');

fs.writeFileSync('android-build/build.gradle', `plugins {
    id 'com.android.application' version '8.5.2' apply false
}
`, 'utf8');

fs.writeFileSync('android-build/gradle.properties', `org.gradle.jvmargs=-Xmx2048m
android.useAndroidX=true
android.enableJetifier=false
`, 'utf8');

fs.writeFileSync('android-build/app/build.gradle', `plugins {
    id 'com.android.application'
}
android {
    namespace 'com.azcarromstore.app'
    compileSdk 34

    defaultConfig {
        applicationId 'com.azcarromstore.app'
        minSdk 23
        targetSdk 34
        versionCode ${versionCode}
        versionName '${versionName}'
    }

    signingConfigs {
        release {
            storeFile file('release.keystore')
            storePassword 'azcarromstorekey'
            keyAlias 'azcarrom'
            keyPassword 'azcarromstorekey'
        }
    }

    buildTypes {
        release {
            minifyEnabled false
            signingConfig signingConfigs.release
        }
    }

    lint {
        checkReleaseBuilds false
        abortOnError false
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation 'androidx.core:core:1.1.0'
    implementation 'androidx.webkit:webkit:1.11.0'
    implementation 'com.google.android.gms:play-services-auth:21.2.0'
}
`, 'utf8');

fs.writeFileSync('android-build/app/src/main/res/values/strings.xml', `<resources>
    <string name="app_name">AZ Carrom Store</string>
</resources>
`, 'utf8');

fs.writeFileSync('android-build/app/src/main/res/values/colors.xml', `<resources>
    <color name="bg_dark">#0b1020</color>
</resources>
`, 'utf8');

fs.writeFileSync('android-build/app/src/main/res/xml/file_paths.xml', `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <cache-path name="apk_updates" path="." />
</paths>
`, 'utf8');

fs.writeFileSync('android-build/app/src/main/res/drawable/splash_screen.xml', `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/bg_dark" />
    <item
        android:width="168dp"
        android:height="168dp"
        android:gravity="center">
        <bitmap
            android:src="@drawable/splash_logo"
            android:gravity="fill" />
    </item>
</layer-list>
`, 'utf8');

fs.writeFileSync('android-build/app/src/main/res/values/styles.xml', `<resources>
    <style name="AppTheme" parent="@android:style/Theme.NoTitleBar">
        <item name="android:windowBackground">@drawable/splash_screen</item>
        <item name="android:statusBarColor">@color/bg_dark</item>
        <item name="android:navigationBarColor">@color/bg_dark</item>
    </style>
</resources>
`, 'utf8');

fs.writeFileSync('android-build/app/src/main/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />

    <queries>
        <package android:name="com.miniclip.carrom" />
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="whatsapp" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="tg" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="upi" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:hardwareAccelerated="true"
        android:usesCleartextTraffic="true"
        android:theme="@style/AppTheme">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:screenOrientation="portrait"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".ScreenRecordService"
            android:exported="false"
            android:foregroundServiceType="mediaProjection|microphone" />

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="com.azcarromstore.app.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>
`, 'utf8');

fs.writeFileSync('android-build/app/src/main/java/com/azcarromstore/app/MainActivity.java', `package com.azcarromstore.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.projection.MediaProjectionManager;
import android.os.Environment;
import android.widget.Toast;
import java.lang.ref.WeakReference;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String CHANNEL_ID = "az_carrom_native_alerts";
    private static final String VIRTUAL_HOST = "azcarromstore.onrender.com";
    private static final String UPDATE_META_URL = "https://azcarromstore.onrender.com/version.json";
    private static final String DEFAULT_APK_URL = "https://azcarromstore.onrender.com/AZ-Carrom-Store.apk";
    private static final String WEB_CLIENT_ID = "${WEB_CLIENT_ID}";
    private static final int RC_GOOGLE_SIGN_IN = 9001;
    private static final int RC_UNKNOWN_SOURCES = 9002;
    private static final int RC_SCREEN_CAPTURE = 9003;
    private static final int RC_AUDIO_PERM = 9004;
    private static WeakReference<MainActivity> activeActivityRef;
    private String pendMatchCode = "ARENA";
    private String pendTourneyId = "";
    private int pendRIdx = 0;
    private int pendMIdx = 0;
    private boolean pendTestMode = false;

    private WebView webView;
    private ImageView splashOverlay;
    private ValueCallback<Uri[]> fileUploadCallback;
    private GoogleSignInClient googleSignInClient;

    private Dialog forceUpdateDialog;
    private ProgressBar updateProgressBar;
    private TextView updateStatusText;
    private Button updateActionBtn;
    private File pendingUpdateApkFile;
    private boolean isCheckingUpdate = false;
    private boolean isDownloadingUpdate = false;
    private boolean waitingForInstallPermission = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeActivityRef = new WeakReference<>(this);

        Window win = getWindow();
        win.setStatusBarColor(Color.parseColor("#0b1020"));
        win.setNavigationBarColor(Color.parseColor("#0b1020"));

        createNotificationChannel();
        requestNativeNotifPermission();

        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(WEB_CLIENT_ID)
            .requestEmail()
            .build();
        googleSignInClient = GoogleSignIn.getClient(this, gso);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0b1020"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0b1020"));
        webView.setAlpha(0f);
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        splashOverlay = new ImageView(this);
        splashOverlay.setImageResource(R.drawable.splash_logo);
        splashOverlay.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int sizePx = dp(168);
        FrameLayout.LayoutParams splashLp = new FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER);
        root.addView(splashOverlay, splashLp);

        setContentView(root);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setJavaScriptCanOpenWindowsAutomatically(true);
        ws.setSupportMultipleWindows(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        String cleanUa = ws.getUserAgentString().replace("; wv", "").replace("Version/4.0 ", "");
        ws.setUserAgentString(cleanUa);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
            .setDomain(VIRTUAL_HOST)
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();

        webView.addJavascriptInterface(new AndroidBridge(), "AZAndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url != null && VIRTUAL_HOST.equalsIgnoreCase(url.getHost())) {
                    String path = url.getPath();
                    if (path == null || path.isEmpty() || "/".equals(path)) {
                        url = url.buildUpon().path("/index.html").build();
                    }
                    WebResourceResponse res = assetLoader.shouldInterceptRequest(url);
                    if (res != null) return res;
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleExternalUri(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (splashOverlay != null && splashOverlay.getVisibility() == View.VISIBLE) {
                    webView.animate().alpha(1f).setDuration(220).start();
                    splashOverlay.animate().alpha(0f).setDuration(220).withEndAction(() -> {
                        splashOverlay.setVisibility(View.GONE);
                    }).start();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                final Dialog popupDialog = new Dialog(MainActivity.this, android.R.style.Theme_DeviceDefault_NoActionBar);
                final WebView popupWeb = new WebView(MainActivity.this);
                WebSettings pws = popupWeb.getSettings();
                pws.setJavaScriptEnabled(true);
                pws.setDomStorageEnabled(true);
                pws.setUserAgentString(cleanUa);
                CookieManager.getInstance().setAcceptThirdPartyCookies(popupWeb, true);

                popupWeb.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        Uri u = req != null ? req.getUrl() : null;
                        if (u != null) {
                            if (VIRTUAL_HOST.equalsIgnoreCase(u.getHost())) {
                                try { popupDialog.dismiss(); } catch (Exception ignored) {}
                                return true;
                            }
                            if (handleExternalUri(u)) {
                                try { popupDialog.dismiss(); } catch (Exception ignored) {}
                                return true;
                            }
                        }
                        return false;
                    }
                });
                popupWeb.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public void onCloseWindow(WebView window) {
                        try { popupDialog.dismiss(); } catch (Exception ignored) {}
                    }
                });

                popupDialog.setContentView(popupWeb);
                popupDialog.show();
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popupWeb);
                resultMsg.sendToTarget();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                fileUploadCallback = filePathCallback;
                try {
                    Intent intent = fileChooserParams.createIntent();
                    startActivityForResult(intent, 202);
                    return true;
                } catch (Exception e) {
                    fileUploadCallback = null;
                    return false;
                }
            }
        });

        String startRoute = getRouteFromIntent(getIntent());
        webView.loadUrl("https://" + VIRTUAL_HOST + "/" + startRoute);

        checkForServerUpdate();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (waitingForInstallPermission && pendingUpdateApkFile != null && pendingUpdateApkFile.exists()) {
            waitingForInstallPermission = false;
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                launchApkInstaller(pendingUpdateApkFile);
                return;
            }
        }
        checkForServerUpdate();
    }

    private int dp(int val) {
        return Math.round(val * getResources().getDisplayMetrics().density);
    }

    private String getInstalledVersionName() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (pi != null && pi.versionName != null) return pi.versionName.trim();
        } catch (Exception ignored) {}
        return "0";
    }

    private boolean isRemoteVersionNewer(String remoteVer, String localVer) {
        if (remoteVer == null || remoteVer.trim().isEmpty()) return false;
        String[] rParts = remoteVer.replaceAll("[^0-9.]", "").split("[.]");
        String[] lParts = (localVer != null ? localVer : "0").replaceAll("[^0-9.]", "").split("[.]");
        int max = Math.max(rParts.length, lParts.length);
        for (int i = 0; i < max; i++) {
            int r = (i < rParts.length && !rParts[i].isEmpty()) ? Integer.parseInt(rParts[i]) : 0;
            int l = (i < lParts.length && !lParts[i].isEmpty()) ? Integer.parseInt(lParts[i]) : 0;
            if (r > l) return true;
            if (r < l) return false;
        }
        return false;
    }

    private void checkForServerUpdate() {
        if (isCheckingUpdate) return;
        if (forceUpdateDialog != null && forceUpdateDialog.isShowing()) return;
        isCheckingUpdate = true;

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(UPDATE_META_URL + "?_t=" + System.currentTimeMillis());
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Cache-Control", "no-cache");
                conn.setRequestProperty("Pragma", "no-cache");
                conn.setRequestProperty("User-Agent", "AZCarromStore-Android");
                conn.setUseCaches(false);
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(15000);

                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();

                    JSONObject obj = new JSONObject(sb.toString());
                    String remoteVer = obj.optString("v", "").trim();
                    String apkUrl = obj.optString("apkUrl", DEFAULT_APK_URL).trim();
                    if (apkUrl.isEmpty()) apkUrl = DEFAULT_APK_URL;
                    String notes = obj.optString("notes", "A new version of AZ Carrom Store is ready. Please update to continue.").trim();
                    if (notes.isEmpty()) notes = "A new version of AZ Carrom Store is ready. Please update to continue.";

                    String localVer = getInstalledVersionName();
                    if (isRemoteVersionNewer(remoteVer, localVer)) {
                        final String fLocal = localVer;
                        final String fRemote = remoteVer;
                        final String fUrl = apkUrl;
                        final String fNotes = notes;
                        runOnUiThread(() -> showForceUpdateDialog(fLocal, fRemote, fUrl, fNotes));
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
                isCheckingUpdate = false;
            }
        }).start();
    }

    private void showForceUpdateDialog(String localVer, String remoteVer, String apkUrl, String notes) {
        if (isFinishing() || isDestroyed()) return;
        if (forceUpdateDialog != null && forceUpdateDialog.isShowing()) return;

        forceUpdateDialog = new Dialog(this);
        forceUpdateDialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        forceUpdateDialog.setCancelable(false);
        forceUpdateDialog.setCanceledOnTouchOutside(false);
        forceUpdateDialog.setOnKeyListener((d, keyCode, event) -> keyCode == KeyEvent.KEYCODE_BACK);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(22), dp(24), dp(22), dp(22));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.parseColor("#0f172a"));
        cardBg.setCornerRadius(dp(22));
        cardBg.setStroke(dp(1), Color.parseColor("#38bdf8"));
        card.setBackground(cardBg);

        TextView badge = new TextView(this);
        badge.setText("UPDATE REQUIRED");
        badge.setTextColor(Color.parseColor("#38bdf8"));
        badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setPadding(dp(12), dp(4), dp(12), dp(4));
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setColor(Color.parseColor("#162c46"));
        badgeBg.setCornerRadius(dp(50));
        badge.setBackground(badgeBg);
        card.addView(badge);

        TextView title = new TextView(this);
        title.setText("New Version Available");
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        );
        titleLp.topMargin = dp(14);
        card.addView(title, titleLp);

        TextView verText = new TextView(this);
        verText.setText("v" + localVer + "  ->  v" + remoteVer);
        verText.setTextColor(Color.parseColor("#7dd3fc"));
        verText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        verText.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams verLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
        );
        verLp.topMargin = dp(6);
        card.addView(verText, verLp);

        TextView notesView = new TextView(this);
        notesView.setText(notes);
        notesView.setTextColor(Color.parseColor("#cbd5e1"));
        notesView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        notesView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams notesLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        );
        notesLp.topMargin = dp(14);
        card.addView(notesView, notesLp);

        updateProgressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        updateProgressBar.setMax(100);
        updateProgressBar.setProgress(0);
        updateProgressBar.setVisibility(View.GONE);
        LinearLayout.LayoutParams progLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(8)
        );
        progLp.topMargin = dp(18);
        card.addView(updateProgressBar, progLp);

        updateStatusText = new TextView(this);
        updateStatusText.setTextColor(Color.parseColor("#94a3b8"));
        updateStatusText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        updateStatusText.setGravity(Gravity.CENTER);
        updateStatusText.setVisibility(View.GONE);
        LinearLayout.LayoutParams statusLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        );
        statusLp.topMargin = dp(8);
        card.addView(updateStatusText, statusLp);

        updateActionBtn = new Button(this);
        updateActionBtn.setText("Update Now");
        updateActionBtn.setAllCaps(false);
        updateActionBtn.setTextColor(Color.WHITE);
        updateActionBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        updateActionBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable btnBg = new GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT,
            new int[]{Color.parseColor("#0284c7"), Color.parseColor("#0ea5e9")}
        );
        btnBg.setCornerRadius(dp(14));
        updateActionBtn.setBackground(btnBg);
        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(48)
        );
        btnLp.topMargin = dp(20);
        card.addView(updateActionBtn, btnLp);

        updateActionBtn.setOnClickListener(v -> {
            if (isDownloadingUpdate) return;
            if (pendingUpdateApkFile != null && pendingUpdateApkFile.exists() && pendingUpdateApkFile.length() > 50000L) {
                launchApkInstaller(pendingUpdateApkFile);
            } else {
                startInAppApkDownload(apkUrl);
            }
        });

        forceUpdateDialog.setContentView(card);
        Window dWin = forceUpdateDialog.getWindow();
        if (dWin != null) {
            dWin.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            int dialogWidth = Math.round(getResources().getDisplayMetrics().widthPixels * 0.88f);
            dWin.setLayout(dialogWidth, ViewGroup.LayoutParams.WRAP_CONTENT);
            WindowManager.LayoutParams lp = dWin.getAttributes();
            lp.dimAmount = 0.85f;
            dWin.setAttributes(lp);
            dWin.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        }
        forceUpdateDialog.show();
    }

    private void startInAppApkDownload(String apkUrl) {
        isDownloadingUpdate = true;
        updateActionBtn.setEnabled(false);
        updateActionBtn.setText("Downloading...");
        updateProgressBar.setVisibility(View.VISIBLE);
        updateProgressBar.setIndeterminate(true);
        updateStatusText.setVisibility(View.VISIBLE);
        updateStatusText.setText("Connecting to server...");

        new Thread(() -> {
            HttpURLConnection conn = null;
            InputStream in = null;
            FileOutputStream out = null;
            try {
                String currentUrl = apkUrl + (apkUrl.contains("?") ? "&" : "?") + "_t=" + System.currentTimeMillis();
                for (int hops = 0; hops < 5; hops++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("Cache-Control", "no-cache");
                    conn.setRequestProperty("User-Agent", "AZCarromStore-Android");
                    conn.setUseCaches(false);
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    int code = conn.getResponseCode();
                    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (loc == null || loc.isEmpty()) throw new Exception("Invalid redirect");
                        currentUrl = loc;
                        continue;
                    }
                    if (code != 200) throw new Exception("Server HTTP " + code);
                    break;
                }

                long parsedBytes = -1L;
                try {
                    String clHeader = conn.getHeaderField("Content-Length");
                    if (clHeader != null && !clHeader.trim().isEmpty()) {
                        parsedBytes = Long.parseLong(clHeader.trim());
                    }
                } catch (Exception ignored) {}
                final long totalBytes = parsedBytes;
                File apkFile = new File(getCacheDir(), "az_carrom_update.apk");
                if (apkFile.exists()) apkFile.delete();

                in = conn.getInputStream();
                out = new FileOutputStream(apkFile);
                byte[] buffer = new byte[8192];
                long downloaded = 0;
                long lastUiUpdate = 0;
                int read;

                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    downloaded += read;
                    long now = System.currentTimeMillis();
                    if (now - lastUiUpdate >= 100) {
                        lastUiUpdate = now;
                        final long dNow = downloaded;
                        runOnUiThread(() -> {
                            if (totalBytes > 0) {
                                int pct = (int) Math.min(100, (dNow * 100L) / totalBytes);
                                updateProgressBar.setIndeterminate(false);
                                updateProgressBar.setProgress(pct);
                                updateStatusText.setText(String.format(
                                    Locale.US,
                                    "Downloading update... %d%% (%.1f / %.1f MB)",
                                    pct,
                                    dNow / 1048576.0,
                                    totalBytes / 1048576.0
                                ));
                            } else {
                                updateProgressBar.setIndeterminate(true);
                                updateStatusText.setText(String.format(
                                    Locale.US,
                                    "Downloading update... %.1f MB",
                                    dNow / 1048576.0
                                ));
                            }
                        });
                    }
                }
                out.flush();

                if (apkFile.length() < 50000L) {
                    throw new Exception("Incomplete APK received");
                }

                pendingUpdateApkFile = apkFile;
                runOnUiThread(() -> {
                    isDownloadingUpdate = false;
                    updateProgressBar.setIndeterminate(false);
                    updateProgressBar.setProgress(100);
                    updateStatusText.setText("Download complete! Opening installer...");
                    updateActionBtn.setEnabled(true);
                    updateActionBtn.setText("Install Update");
                    launchApkInstaller(apkFile);
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    isDownloadingUpdate = false;
                    updateProgressBar.setVisibility(View.GONE);
                    updateStatusText.setText("Update failed (" + e.getMessage() + "). Tap Retry.");
                    updateActionBtn.setEnabled(true);
                    updateActionBtn.setText("Retry Update");
                });
            } finally {
                try { if (out != null) out.close(); } catch (Exception ignored) {}
                try { if (in != null) in.close(); } catch (Exception ignored) {}
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void launchApkInstaller(File apkFile) {
        if (apkFile == null || !apkFile.exists()) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            waitingForInstallPermission = true;
            if (updateStatusText != null) {
                updateStatusText.setVisibility(View.VISIBLE);
                updateStatusText.setText("Allow 'Install unknown apps' for AZ Carrom Store, then come back.");
            }
            Intent permIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getPackageName())
            );
            startActivityForResult(permIntent, RC_UNKNOWN_SOURCES);
            return;
        }

        try {
            Uri apkUri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apkFile);
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(installIntent);
        } catch (Exception e) {
            if (updateStatusText != null) {
                updateStatusText.setText("Could not open installer: " + e.getMessage());
            }
        }
    }

    private void deliverGoogleResultToJs(String idToken, String errMsg) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String tokArg = idToken != null ? JSONObject.quote(idToken) : "null";
            String errArg = errMsg != null ? JSONObject.quote(errMsg) : "null";
            webView.evaluateJavascript("window.__azOnNativeGoogleToken(" + tokArg + "," + errArg + ");", null);
        });
    }

    private String getRouteFromIntent(Intent intent) {
        if (intent != null && intent.hasExtra("open_route")) {
            String r = intent.getStringExtra("open_route");
            if (r != null && !r.isEmpty()) return r.replaceAll("^/+", "");
        }
        return "index.html";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String r = getRouteFromIntent(intent);
        if (webView != null && !"index.html".equals(r)) {
            webView.loadUrl("https://" + VIRTUAL_HOST + "/" + r);
        }
    }

    private boolean handleExternalUri(Uri uri) {
        if (uri == null) return false;
        String urlStr = uri.toString();
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";

        if (VIRTUAL_HOST.equals(host)) return false;
        if (host.contains("accounts.google.com") || host.contains("firebaseapp.com") || host.contains("googleapis.com")) {
            return false;
        }

        if ("intent".equals(scheme)) {
            try {
                Intent parsed = Intent.parseUri(urlStr, Intent.URI_INTENT_SCHEME);
                if (parsed != null) {
                    parsed.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        startActivity(parsed);
                        return true;
                    } catch (Exception e) {
                        String fallbackUrl = parsed.getStringExtra("browser_fallback_url");
                        if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                            return true;
                        }
                    }
                }
            } catch (Exception ignored) {}
            return true;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception e) {
            if ("whatsapp".equals(scheme)) {
                try {
                    String query = uri.getEncodedQuery();
                    String webWa = "https://api.whatsapp.com/send" + (query != null ? "?" + query : "");
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(webWa)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) {}
                return true;
            }
            if ("tg".equals(scheme)) {
                try {
                    String query = uri.getEncodedQuery();
                    String webTg = "https://t.me/share/url" + (query != null ? "?" + query : "");
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(webTg)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) {}
                return true;
            }
            return !"http".equals(scheme) && !"https".equals(scheme);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == RC_SCREEN_CAPTURE) {
            if (resultCode == RESULT_OK && data != null) {
                Intent svc = new Intent(this, ScreenRecordService.class);
                svc.setAction(ScreenRecordService.ACTION_START);
                svc.putExtra("resultCode", resultCode);
                svc.putExtra("resultData", data);
                svc.putExtra("matchCode", pendMatchCode);
                svc.putExtra("tourneyId", pendTourneyId);
                svc.putExtra("rIdx", pendRIdx);
                svc.putExtra("mIdx", pendMIdx);
                svc.putExtra("isTestMode", pendTestMode);
                svc.putExtra("settingsJson", loadRecPrefsJson());
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);
                else startService(svc);
            } else {
                Toast.makeText(this, "Screen recording cancelled", Toast.LENGTH_SHORT).show();
            }
            return;
        }
        if (requestCode == RC_UNKNOWN_SOURCES) {
            if (pendingUpdateApkFile != null && pendingUpdateApkFile.exists()) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                    waitingForInstallPermission = false;
                    launchApkInstaller(pendingUpdateApkFile);
                }
            }
            return;
        }
        if (requestCode == RC_GOOGLE_SIGN_IN) {
            try {
                Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
                GoogleSignInAccount account = task.getResult(ApiException.class);
                if (account != null && account.getIdToken() != null) {
                    deliverGoogleResultToJs(account.getIdToken(), null);
                } else {
                    deliverGoogleResultToJs(null, "No ID token returned");
                }
            } catch (ApiException e) {
                deliverGoogleResultToJs(null, "Sign-In failed (code " + e.getStatusCode() + ")");
            }
            return;
        }
        if (requestCode == 202 && fileUploadCallback != null) {
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            fileUploadCallback.onReceiveValue(results);
            fileUploadCallback = null;
        }
    }

    private String loadRecPrefsJson() {
        SharedPreferences sp = getSharedPreferences("az_recorder_prefs", MODE_PRIVATE);
        String saved = sp.getString("cfg", "");
        if (saved != null && !saved.trim().isEmpty()) return saved;
        try {
            JSONObject d = new JSONObject();
            d.put("resolution", "1080p");
            d.put("fps", 60);
            d.put("bitrate", "auto");
            d.put("audio", "internal");
            d.put("hideInRec", false);
            d.put("storage", "internal");
            d.put("countdown", 3);
            d.put("autoLaunch", true);
            return d.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private void beginScreenCaptureRequest() {
        boolean wantsMic = true;
        try {
            wantsMic = !"mute".equalsIgnoreCase(new JSONObject(loadRecPrefsJson()).optString("audio", "internal")) && Build.VERSION.SDK_INT >= 29;
        } catch (Exception ignored) {}
        if (wantsMic && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{ Manifest.permission.RECORD_AUDIO }, RC_AUDIO_PERM);
            return;
        }
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm != null) {
            startActivityForResult(mpm.createScreenCaptureIntent(), RC_SCREEN_CAPTURE);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == RC_AUDIO_PERM) {
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (mpm != null) {
                startActivityForResult(mpm.createScreenCaptureIntent(), RC_SCREEN_CAPTURE);
            }
        }
    }

    public static void notifyJsFairPlayReport(String json) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || act.webView == null) return;
        act.runOnUiThread(() -> {
            if (act.webView != null) {
                act.webView.evaluateJavascript("if(window.__azOnFairPlayReport)window.__azOnFairPlayReport(" + JSONObject.quote(json) + ");", null);
            }
        });
    }

    public static void notifyJsRecorderState(boolean running, String msg) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || act.webView == null) return;
        act.runOnUiThread(() -> {
            if (act.webView != null) {
                act.webView.evaluateJavascript("if(window.__azOnRecorderState)window.__azOnRecorderState(" + running + "," + JSONObject.quote(msg != null ? msg : "") + ");", null);
            }
        });
    }

    @Override
    public void onBackPressed() {
        if (forceUpdateDialog != null && forceUpdateDialog.isShowing()) {
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "AZ Carrom Store Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Live drops, products, tasks and key delivery alerts");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }

    private void requestNativeNotifPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
            }
        }
    }

    private long probeCloudflareTrace() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://www.cloudflare.com/cdn-cgi/trace");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "Mozilla/5.0");
            conn.setConnectTimeout(4500);
            conn.setReadTimeout(4500);
            conn.connect();
            long dateMs = conn.getDate();
            if (dateMs > 1700000000000L) return dateMs;
            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
            String line;
            while ((line = br.readLine()) != null) {
                if (line.startsWith("ts=")) {
                    double sec = Double.parseDouble(line.substring(3).trim());
                    long ms = (long) (sec * 1000.0);
                    if (ms > 1700000000000L) {
                        br.close();
                        return ms;
                    }
                }
            }
            br.close();
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return 0L;
    }

    private long probeHttpDate(String targetUrl) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(targetUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "Mozilla/5.0");
            conn.setConnectTimeout(4500);
            conn.setReadTimeout(4500);
            conn.connect();
            long dateMs = conn.getDate();
            if (dateMs > 1700000000000L) return dateMs;
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return 0L;
    }

    public class AndroidBridge {
        @JavascriptInterface
        public String getServerTimeMs() {
            long t = probeCloudflareTrace();
            if (t > 1700000000000L) return String.valueOf(t);
            t = probeHttpDate("https://www.google.com/generate_204");
            if (t > 1700000000000L) return String.valueOf(t);
            t = probeHttpDate("https://dns.google/");
            if (t > 1700000000000L) return String.valueOf(t);
            t = probeHttpDate("https://azcarromstore.onrender.com/robots.txt");
            if (t > 1700000000000L) return String.valueOf(t);
            return "0";
        }

        @JavascriptInterface
        public boolean hasOverlayPermission() {
            return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                }
            });
        }

        @JavascriptInterface
        public boolean hasSdCard() {
            try {
                File[] dirs = getExternalFilesDirs(Environment.DIRECTORY_MOVIES);
                return dirs != null && dirs.length > 1 && dirs[1] != null;
            } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public boolean isRecordingActive() {
            return ScreenRecordService.isRunning;
        }

        @JavascriptInterface
        public String getRecorderSettingsJson() {
            return loadRecPrefsJson();
        }

        @JavascriptInterface
        public void saveRecorderSettingsJson(String json) {
            if (json == null) return;
            getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).edit().putString("cfg", json).apply();
        }

        @JavascriptInterface
        public void startFairPlayMatch(String matchCode, String tourneyId, int rIdx, int mIdx) {
            runOnUiThread(() -> {
                pendMatchCode = (matchCode != null && !matchCode.isEmpty()) ? matchCode : "MATCH";
                pendTourneyId = tourneyId != null ? tourneyId : "";
                pendRIdx = rIdx;
                pendMIdx = mIdx;
                pendTestMode = false;
                beginScreenCaptureRequest();
            });
        }

        @JavascriptInterface
        public void startQuickTestRecording() {
            runOnUiThread(() -> {
                pendMatchCode = "TEST";
                pendTourneyId = "";
                pendRIdx = 0;
                pendMIdx = 0;
                pendTestMode = true;
                beginScreenCaptureRequest();
            });
        }

        @JavascriptInterface
        public void stopRecordingNow() {
            Intent stop = new Intent(MainActivity.this, ScreenRecordService.class);
            stop.setAction(ScreenRecordService.ACTION_STOP);
            startService(stop);
        }

        @JavascriptInterface
        public void checkForUpdates() {
            runOnUiThread(() -> checkForServerUpdate());
        }

        @JavascriptInterface
        public void startGoogleSignIn() {
            runOnUiThread(() -> {
                if (googleSignInClient == null) {
                    deliverGoogleResultToJs(null, "Google Sign-In unavailable");
                    return;
                }
                googleSignInClient.signOut().addOnCompleteListener(task -> {
                    Intent signInIntent = googleSignInClient.getSignInIntent();
                    startActivityForResult(signInIntent, RC_GOOGLE_SIGN_IN);
                });
            });
        }

        @JavascriptInterface
        public boolean hasPermission() {
            if (Build.VERSION.SDK_INT >= 33) {
                return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
            }
            return true;
        }

        @JavascriptInterface
        public void requestPermission() {
            runOnUiThread(() -> requestNativeNotifPermission());
        }

        @JavascriptInterface
        public void notify(String title, String body, String route) {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return;
            }

            Intent tapIntent = new Intent(MainActivity.this, MainActivity.class);
            tapIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            tapIntent.putExtra("open_route", route != null ? route : "index.html");

            PendingIntent pi = PendingIntent.getActivity(
                MainActivity.this,
                (int) (System.currentTimeMillis() & 0x7fffffff),
                tapIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            Notification.Builder builder = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                ? new Notification.Builder(MainActivity.this, CHANNEL_ID)
                : new Notification.Builder(MainActivity.this);

            builder.setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title != null ? title : "AZ Carrom Store")
                .setContentText(body != null ? body : "")
                .setAutoCancel(true)
                .setContentIntent(pi);

            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
            }
        }
    }
}
`, 'utf8');



// AZ_SCREEN_RECORDER_SERVICE_WRITE_START
const SCREEN_RECORD_SERVICE_SRC = "package com.azcarromstore.app;\n\nimport android.Manifest;\nimport android.animation.ValueAnimator;\nimport android.app.Notification;\nimport android.app.NotificationChannel;\nimport android.app.NotificationManager;\nimport android.app.PendingIntent;\nimport android.app.Service;\nimport android.content.ContentResolver;\nimport android.content.ContentValues;\nimport android.content.Context;\nimport android.content.Intent;\nimport android.content.SharedPreferences;\nimport android.content.pm.ApplicationInfo;\nimport android.content.pm.PackageManager;\nimport android.content.pm.ServiceInfo;\nimport android.graphics.Canvas;\nimport android.graphics.Color;\nimport android.graphics.Paint;\nimport android.graphics.Path;\nimport android.graphics.PixelFormat;\nimport android.graphics.RectF;\nimport android.graphics.Typeface;\nimport android.graphics.drawable.GradientDrawable;\nimport android.hardware.display.DisplayManager;\nimport android.hardware.display.VirtualDisplay;\nimport android.media.AudioAttributes;\nimport android.media.AudioFormat;\nimport android.media.AudioPlaybackCaptureConfiguration;\nimport android.media.AudioRecord;\nimport android.media.MediaCodec;\nimport android.media.MediaCodecInfo;\nimport android.media.MediaFormat;\nimport android.media.MediaMuxer;\nimport android.media.MediaScannerConnection;\nimport android.media.projection.MediaProjection;\nimport android.media.projection.MediaProjectionManager;\nimport android.net.Uri;\nimport android.os.Build;\nimport android.os.Environment;\nimport android.os.Handler;\nimport android.os.IBinder;\nimport android.os.Looper;\nimport android.provider.MediaStore;\nimport android.provider.Settings;\nimport android.util.DisplayMetrics;\nimport android.util.TypedValue;\nimport android.view.Gravity;\nimport android.view.MotionEvent;\nimport android.view.Surface;\nimport android.view.View;\nimport android.view.ViewGroup;\nimport android.view.WindowManager;\nimport android.view.animation.DecelerateInterpolator;\nimport android.widget.FrameLayout;\nimport android.widget.LinearLayout;\nimport android.widget.TextView;\nimport android.widget.Toast;\nimport java.io.File;\nimport java.io.FileInputStream;\nimport java.io.FileOutputStream;\nimport java.io.InputStream;\nimport java.io.OutputStream;\nimport java.nio.ByteBuffer;\nimport java.text.SimpleDateFormat;\nimport java.util.ArrayList;\nimport java.util.Date;\nimport java.util.List;\nimport java.util.Locale;\nimport java.util.Set;\nimport org.json.JSONArray;\nimport org.json.JSONObject;\n\npublic class ScreenRecordService extends Service {\n    public static final String ACTION_START = \"com.azcarromstore.app.REC_START\";\n    public static final String ACTION_STOP = \"com.azcarromstore.app.REC_STOP\";\n    public static final String ACTION_TOGGLE_PAUSE = \"com.azcarromstore.app.REC_PAUSE\";\n    public static final String ACTION_OPEN_BRUSH = \"com.azcarromstore.app.REC_BRUSH\";\n\n    private static final String REC_CHANNEL_ID = \"az_carrom_recorder_ch\";\n    private static final int REC_NOTIF_ID = 7071;\n    private static final int AUDIO_SAMPLE_RATE = 44100;\n    private static final int AUDIO_CHANNEL_COUNT = 2;\n\n    public static volatile boolean isRunning = false;\n\n    private final Handler handler = new Handler(Looper.getMainLooper());\n    private WindowManager windowManager;\n\n    // MediaProjection + Hardware MediaCodec + MediaMuxer + Internal AudioCapture\n    private MediaProjection mediaProjection;\n    private VirtualDisplay virtualDisplay;\n    private Surface videoInputSurface;\n    private MediaCodec videoCodec;\n    private MediaCodec audioCodec;\n    private AudioRecord internalAudioRecord;\n    private MediaMuxer mediaMuxer;\n    private final Object muxerLock = new Object();\n    private volatile boolean muxerStarted = false;\n    private volatile boolean stopRequested = false;\n    private volatile boolean audioTrackEnabled = false;\n    private int videoTrackIndex = -1;\n    private int audioTrackIndex = -1;\n    private Thread videoDrainThread;\n    private Thread audioCaptureThread;\n\n    // Floating Circular Ball + Radial Arc Menu + Quick Settings + Brush\n    private FloatingBallView ballView;\n    private WindowManager.LayoutParams ballParams;\n    private FrameLayout radialMenuRoot;\n    private FrameLayout quickSettingsRoot;\n    private FrameLayout brushRoot;\n    private BrushCanvasView brushCanvas;\n    private TextView countdownView;\n\n    private boolean isBallDockedLeft = true;\n    private boolean isBallTucked = false;\n    private ValueAnimator ballSnapAnim;\n\n    // Session & Settings State\n    private File tempOutputFile;\n    private String finalFileName = \"AZCarrom_Match.mp4\";\n    private String matchCode = \"ARENA\";\n    private String tourneyId = \"\";\n    private int roundIdx = 0;\n    private int matchIdx = 0;\n    private boolean isTestMode = false;\n\n    private String resPref = \"1080p\";\n    private int fpsPref = 60;\n    private String bitratePref = \"auto\";\n    private String audioPref = \"internal\";\n    private String storagePref = \"internal\";\n    private int countdownPref = 3;\n    private boolean autoLaunchGame = true;\n    private boolean hideInRecPref = false;\n\n    private volatile boolean isPaused = false;\n    private boolean isFinalizing = false;\n    private long startWallMs = 0L;\n    private long pauseStartMs = 0L;\n    private long totalPausedMs = 0L;\n    private volatile long baseMonoUs = 0L;\n    private volatile long pauseStartUs = 0L;\n    private volatile long totalPausedUs = 0L;\n    private int pauseCount = 0;\n    private int actualShortSide = 1080;\n    private final List<String> detectedFlags = new ArrayList<>();\n\n    private final Runnable timerRunnable = new Runnable() {\n        @Override\n        public void run() {\n            if (!isRunning) return;\n            long sec = getElapsedRecordingSeconds();\n            if (ballView != null) {\n                ballView.updateState(sec, isPaused);\n            }\n            handler.postDelayed(this, 500);\n        }\n    };\n\n    private final Runnable autoHideBallRunnable = new Runnable() {\n        @Override\n        public void run() {\n            if (!isRunning || ballView == null || radialMenuRoot != null || quickSettingsRoot != null) return;\n            tuckBallToEdge();\n        }\n    };\n\n    @Override\n    public IBinder onBind(Intent intent) {\n        return null;\n    }\n\n    @Override\n    public void onCreate() {\n        super.onCreate();\n        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);\n        createRecChannel();\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    @Override\n    public int onStartCommand(Intent intent, int flags, int startId) {\n        if (intent == null) {\n            stopSelf();\n            return START_NOT_STICKY;\n        }\n\n        String action = intent.getAction();\n        if (ACTION_STOP.equals(action)) {\n            stopAndFinalize(true);\n            return START_NOT_STICKY;\n        }\n        if (ACTION_TOGGLE_PAUSE.equals(action)) {\n            if (isRunning) togglePauseResume();\n            return START_NOT_STICKY;\n        }\n        if (ACTION_OPEN_BRUSH.equals(action)) {\n            if (isRunning && canDrawOverlay()) openBrushOverlay();\n            return START_NOT_STICKY;\n        }\n\n        if (ACTION_START.equals(action)) {\n            if (isRunning) {\n                Toast.makeText(this, \"Recorder is already running\", Toast.LENGTH_SHORT).show();\n                return START_NOT_STICKY;\n            }\n\n            parseSettings(intent.getStringExtra(\"settingsJson\"));\n\n            Notification notif = buildRecNotification();\n            boolean hasAudioPerm = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;\n            if (Build.VERSION.SDK_INT >= 30 && hasAudioPerm && !\"mute\".equals(audioPref)) {\n                startForeground(\n                    REC_NOTIF_ID,\n                    notif,\n                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION | ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE\n                );\n            } else if (Build.VERSION.SDK_INT >= 29) {\n                startForeground(REC_NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);\n            } else {\n                startForeground(REC_NOTIF_ID, notif);\n            }\n\n            int resultCode = intent.getIntExtra(\"resultCode\", 0);\n            Intent resultData = intent.getParcelableExtra(\"resultData\");\n            matchCode = safeStr(intent.getStringExtra(\"matchCode\"), \"ARENA\");\n            tourneyId = safeStr(intent.getStringExtra(\"tourneyId\"), \"\");\n            roundIdx = intent.getIntExtra(\"rIdx\", 0);\n            matchIdx = intent.getIntExtra(\"mIdx\", 0);\n            isTestMode = intent.getBooleanExtra(\"isTestMode\", false);\n\n            if (resultData == null) {\n                Toast.makeText(this, \"Screen capture permission missing\", Toast.LENGTH_SHORT).show();\n                stopSelf();\n                return START_NOT_STICKY;\n            }\n\n            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);\n            if (mpm == null) {\n                stopSelf();\n                return START_NOT_STICKY;\n            }\n\n            mediaProjection = mpm.getMediaProjection(resultCode, resultData);\n            if (mediaProjection == null) {\n                Toast.makeText(this, \"Could not start screen projection\", Toast.LENGTH_SHORT).show();\n                stopSelf();\n                return START_NOT_STICKY;\n            }\n\n            mediaProjection.registerCallback(new MediaProjection.Callback() {\n                @Override\n                public void onStop() {\n                    handler.post(() -> stopAndFinalize(false));\n                }\n            }, handler);\n\n            scanInstalledCheatToolsAsync();\n\n            if (autoLaunchGame) {\n                launchCarromOrHome();\n            }\n\n            if (countdownPref > 0 && canDrawOverlay()) {\n                runCountdownThenRecord(countdownPref);\n            } else {\n                handler.postDelayed(this::startRecordingSession, 400);\n            }\n        }\n\n        return START_NOT_STICKY;\n    }\n\n    private void parseSettings(String json) {\n        if (json == null || json.trim().isEmpty()) return;\n        try {\n            JSONObject o = new JSONObject(json);\n            resPref = o.optString(\"resolution\", \"1080p\").toLowerCase(Locale.US);\n            fpsPref = o.optInt(\"fps\", 60);\n            bitratePref = o.optString(\"bitrate\", \"auto\").toLowerCase(Locale.US);\n            String a = o.optString(\"audio\", \"internal\").toLowerCase(Locale.US);\n            audioPref = \"mute\".equals(a) ? \"mute\" : \"internal\";\n            storagePref = o.optString(\"storage\", \"internal\").toLowerCase(Locale.US);\n            countdownPref = o.optInt(\"countdown\", 3);\n            autoLaunchGame = o.optBoolean(\"autoLaunch\", true);\n            hideInRecPref = o.optBoolean(\"hideInRec\", false);\n        } catch (Exception ignored) {}\n    }\n\n    private void persistSettings() {\n        try {\n            JSONObject o = new JSONObject();\n            o.put(\"resolution\", resPref);\n            o.put(\"fps\", fpsPref);\n            o.put(\"bitrate\", bitratePref);\n            o.put(\"audio\", audioPref);\n            o.put(\"storage\", storagePref);\n            o.put(\"countdown\", countdownPref);\n            o.put(\"autoLaunch\", autoLaunchGame);\n            o.put(\"hideInRec\", hideInRecPref);\n            SharedPreferences sp = getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE);\n            sp.edit().putString(\"cfg\", o.toString()).apply();\n        } catch (Exception ignored) {}\n    }\n\n    private void scanInstalledCheatToolsAsync() {\n        detectedFlags.clear();\n        new Thread(() -> {\n            try {\n                PackageManager pm = getPackageManager();\n                List<ApplicationInfo> apps = pm.getInstalledApplications(0);\n                String[] badWords = new String[]{\n                    \"aimpool\", \"bitaim\", \"sharkaim\", \"aimking\", \"lulubox\",\n                    \"carromhack\", \"autopool\", \"parallel.intl\", \"virtualxposed\",\n                    \"gameguardian\", \"dualspace\", \"carrommod\"\n                };\n                for (ApplicationInfo ai : apps) {\n                    String pkg = ai.packageName != null ? ai.packageName.toLowerCase(Locale.US) : \"\";\n                    if (pkg.equals(getPackageName()) || pkg.equals(\"com.miniclip.carrom\")) continue;\n                    for (String bw : badWords) {\n                        if (pkg.contains(bw)) {\n                            synchronized (detectedFlags) {\n                                detectedFlags.add(\"Tool detected: \" + bw);\n                            }\n                            break;\n                        }\n                    }\n                }\n            } catch (Exception ignored) {}\n        }).start();\n    }\n\n    private void launchCarromOrHome() {\n        try {\n            Intent launch = getPackageManager().getLaunchIntentForPackage(\"com.miniclip.carrom\");\n            if (launch != null) {\n                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n                startActivity(launch);\n                return;\n            }\n        } catch (Exception ignored) {}\n        try {\n            Intent home = new Intent(Intent.ACTION_MAIN);\n            home.addCategory(Intent.CATEGORY_HOME);\n            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n            startActivity(home);\n        } catch (Exception ignored) {}\n    }\n\n    private void runCountdownThenRecord(int seconds) {\n        if (!canDrawOverlay() || windowManager == null) {\n            startRecordingSession();\n            return;\n        }\n        countdownView = new TextView(this);\n        countdownView.setText(String.valueOf(seconds));\n        countdownView.setTextColor(Color.WHITE);\n        countdownView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 48);\n        countdownView.setTypeface(Typeface.DEFAULT_BOLD);\n        countdownView.setGravity(Gravity.CENTER);\n        GradientDrawable bg = new GradientDrawable();\n        bg.setColor(Color.parseColor(\"#D90B1020\"));\n        bg.setShape(GradientDrawable.OVAL);\n        bg.setStroke(dp(3), Color.parseColor(\"#00F3FF\"));\n        countdownView.setBackground(bg);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            dp(106), dp(106),\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,\n            PixelFormat.TRANSLUCENT\n        );\n        lp.gravity = Gravity.CENTER;\n        try {\n            windowManager.addView(countdownView, lp);\n        } catch (Exception e) {\n            countdownView = null;\n            startRecordingSession();\n            return;\n        }\n\n        final int[] left = new int[]{ seconds };\n        Runnable tick = new Runnable() {\n            @Override\n            public void run() {\n                left[0] -= 1;\n                if (left[0] > 0) {\n                    if (countdownView != null) countdownView.setText(String.valueOf(left[0]));\n                    handler.postDelayed(this, 850);\n                } else {\n                    removeCountdownView();\n                    startRecordingSession();\n                }\n            }\n        };\n        handler.postDelayed(tick, 850);\n    }\n\n    private void removeCountdownView() {\n        if (countdownView != null && windowManager != null) {\n            try { windowManager.removeView(countdownView); } catch (Exception ignored) {}\n            countdownView = null;\n        }\n    }\n\n    // ================= HARDWARE MEDIACODEC + TRUE INTERNAL AUDIO ENGINE =================\n    private void startRecordingSession() {\n        if (mediaProjection == null || isRunning) return;\n\n        String stamp = new SimpleDateFormat(\"yyyyMMdd_HHmmss\", Locale.US).format(new Date());\n        finalFileName = \"AZCarrom_\" + matchCode.replaceAll(\"[^A-Za-z0-9_-]\", \"\") + \"_\" + stamp + \".mp4\";\n        tempOutputFile = new File(getCacheDir(), finalFileName);\n        if (tempOutputFile.exists()) tempOutputFile.delete();\n\n        int reqShort = 1080;\n        if (\"8k\".equals(resPref)) reqShort = 4320;\n        else if (\"4k\".equals(resPref)) reqShort = 2160;\n        else if (\"2k\".equals(resPref)) reqShort = 1440;\n        else if (\"720p\".equals(resPref)) reqShort = 720;\n\n        int[] ladder = new int[]{ reqShort, 2160, 1440, 1080, 720 };\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int devW = Math.max(360, dm.widthPixels);\n        int devH = Math.max(360, dm.heightPixels);\n        int dpi = dm.densityDpi;\n        boolean portrait = devH >= devW;\n        double ratio = (double) Math.max(devW, devH) / (double) Math.min(devW, devH);\n\n        boolean started = false;\n        int lastTried = -1;\n        for (int cand : ladder) {\n            if (cand > reqShort || cand == lastTried) continue;\n            lastTried = cand;\n\n            int shortSide = round16(cand);\n            int longSide = round16((int) Math.round(shortSide * ratio));\n            int recW = portrait ? shortSide : longSide;\n            int recH = portrait ? longSide : shortSide;\n            int bitRate = computeBitrate(shortSide);\n            int useFps = (fpsPref >= 60 && shortSide <= 2160) ? 60 : 30;\n\n            if (tryStartCodecPipeline(recW, recH, dpi, bitRate, useFps)) {\n                actualShortSide = shortSide;\n                started = true;\n                break;\n            }\n        }\n\n        if (!started) {\n            Toast.makeText(this, \"Could not initialize video encoder on this device.\", Toast.LENGTH_LONG).show();\n            MainActivity.notifyJsRecorderState(false, \"Recorder failed to start\");\n            stopSelf();\n            return;\n        }\n\n        isRunning = true;\n        isPaused = false;\n        isFinalizing = false;\n        startWallMs = System.currentTimeMillis();\n        totalPausedMs = 0L;\n        pauseCount = 0;\n\n        updateNotificationState();\n\n        if (canDrawOverlay() && !hideInRecPref) {\n            showFloatingBall();\n        } else if (hideInRecPref) {\n            Toast.makeText(this, \"\ud83d\udc7b Ball hidden for clean video! Use Notification Bar to Pause/Stop.\", Toast.LENGTH_LONG).show();\n        }\n\n        handler.post(timerRunnable);\n\n        String qLabel = actualShortSide >= 4000 ? \"8K\" : actualShortSide >= 2000 ? \"4K\" : actualShortSide >= 1400 ? \"2K\" : (actualShortSide + \"p\");\n        String audTag = audioTrackEnabled ? \"Internal Audio\" : \"Muted\";\n        MainActivity.notifyJsRecorderState(true, \"Recording (\" + qLabel + \" \u2022 \" + audTag + \")\");\n    }\n\n    private boolean tryStartCodecPipeline(int w, int h, int dpi, int bitRate, int fps) {\n        try {\n            stopRequested = false;\n            muxerStarted = false;\n            videoTrackIndex = -1;\n            audioTrackIndex = -1;\n            totalPausedUs = 0L;\n            pauseStartUs = 0L;\n\n            mediaMuxer = new MediaMuxer(tempOutputFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);\n\n            // 1. Setup Hardware H.264 Video Encoder\n            MediaFormat vf = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, w, h);\n            vf.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);\n            vf.setInteger(MediaFormat.KEY_BIT_RATE, bitRate);\n            vf.setInteger(MediaFormat.KEY_FRAME_RATE, fps);\n            vf.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);\n\n            videoCodec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);\n            videoCodec.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);\n            videoInputSurface = videoCodec.createInputSurface();\n            videoCodec.start();\n\n            virtualDisplay = mediaProjection.createVirtualDisplay(\n                \"AZCarromRecorder\",\n                w, h, dpi,\n                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,\n                videoInputSurface,\n                null, null\n            );\n\n            // 2. Setup Android 10+ Internal Game Audio Capture (ZERO Microphone!)\n            audioTrackEnabled = false;\n            if (!\"mute\".equals(audioPref)\n                    && Build.VERSION.SDK_INT >= 29\n                    && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {\n                audioTrackEnabled = trySetupInternalAudioCapture();\n            }\n\n            baseMonoUs = System.nanoTime() / 1000L;\n\n            // 3. Start Video Drain Thread\n            videoDrainThread = new Thread(this::runVideoDrainLoop, \"AZVideoDrain\");\n            videoDrainThread.start();\n\n            // 4. Start Internal Audio Capture & Encode Thread\n            if (audioTrackEnabled) {\n                audioCaptureThread = new Thread(this::runInternalAudioLoop, \"AZInternalAudio\");\n                audioCaptureThread.start();\n            }\n            return true;\n        } catch (Exception e) {\n            releaseCodecPipeline();\n            return false;\n        }\n    }\n\n    private boolean trySetupInternalAudioCapture() {\n        if (Build.VERSION.SDK_INT < 29 || mediaProjection == null) return false;\n        try {\n            AudioPlaybackCaptureConfiguration cfg = new AudioPlaybackCaptureConfiguration.Builder(mediaProjection)\n                .addMatchingUsage(AudioAttributes.USAGE_GAME)\n                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)\n                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)\n                .build();\n\n            AudioFormat afmt = new AudioFormat.Builder()\n                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)\n                .setSampleRate(AUDIO_SAMPLE_RATE)\n                .setChannelMask(AudioFormat.CHANNEL_IN_STEREO)\n                .build();\n\n            int minBuf = AudioRecord.getMinBufferSize(\n                AUDIO_SAMPLE_RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT\n            );\n            int bufBytes = Math.max(minBuf * 2, 8192);\n\n            internalAudioRecord = new AudioRecord.Builder()\n                .setAudioFormat(afmt)\n                .setBufferSizeInBytes(bufBytes)\n                .setAudioPlaybackCaptureConfig(cfg)\n                .build();\n\n            if (internalAudioRecord.getState() != AudioRecord.STATE_INITIALIZED) {\n                internalAudioRecord.release();\n                internalAudioRecord = null;\n                return false;\n            }\n\n            MediaFormat encFmt = MediaFormat.createAudioFormat(\n                MediaFormat.MIMETYPE_AUDIO_AAC, AUDIO_SAMPLE_RATE, AUDIO_CHANNEL_COUNT\n            );\n            encFmt.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);\n            encFmt.setInteger(MediaFormat.KEY_BIT_RATE, 128000);\n            encFmt.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);\n\n            audioCodec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);\n            audioCodec.configure(encFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);\n            audioCodec.start();\n            internalAudioRecord.startRecording();\n            return true;\n        } catch (Exception e) {\n            try { if (internalAudioRecord != null) internalAudioRecord.release(); } catch (Exception ignored) {}\n            try { if (audioCodec != null) audioCodec.release(); } catch (Exception ignored) {}\n            internalAudioRecord = null;\n            audioCodec = null;\n            return false;\n        }\n    }\n\n    private void tryStartMuxerLocked() {\n        if (muxerStarted || mediaMuxer == null) return;\n        if (videoTrackIndex >= 0 && (!audioTrackEnabled || audioTrackIndex >= 0)) {\n            mediaMuxer.start();\n            muxerStarted = true;\n        }\n    }\n\n    private void runVideoDrainLoop() {\n        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();\n        long lastVideoPtsUs = -1L;\n        boolean eosSent = false;\n        long stopDeadline = 0L;\n\n        while (true) {\n            if (stopRequested && !eosSent) {\n                eosSent = true;\n                stopDeadline = System.currentTimeMillis() + 700L;\n                try { if (videoCodec != null) videoCodec.signalEndOfInputStream(); } catch (Exception ignored) {}\n            }\n            if (eosSent && System.currentTimeMillis() > stopDeadline) break;\n\n            int outIdx;\n            try {\n                outIdx = videoCodec.dequeueOutputBuffer(info, 10000);\n            } catch (Exception e) {\n                break;\n            }\n\n            if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {\n                if (eosSent) continue;\n            } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {\n                synchronized (muxerLock) {\n                    if (videoTrackIndex < 0 && mediaMuxer != null) {\n                        videoTrackIndex = mediaMuxer.addTrack(videoCodec.getOutputFormat());\n                        tryStartMuxerLocked();\n                    }\n                }\n            } else if (outIdx >= 0) {\n                ByteBuffer buf = videoCodec.getOutputBuffer(outIdx);\n                if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {\n                    info.size = 0;\n                }\n                if (info.size > 0 && buf != null && !isPaused) {\n                    synchronized (muxerLock) {\n                        if (muxerStarted && mediaMuxer != null && videoTrackIndex >= 0) {\n                            long ptsUs = Math.max(0L, (System.nanoTime() / 1000L) - baseMonoUs - totalPausedUs);\n                            if (ptsUs <= lastVideoPtsUs) ptsUs = lastVideoPtsUs + 1000L;\n                            lastVideoPtsUs = ptsUs;\n                            info.presentationTimeUs = ptsUs;\n                            buf.position(info.offset);\n                            buf.limit(info.offset + info.size);\n                            try {\n                                mediaMuxer.writeSampleData(videoTrackIndex, buf, info);\n                            } catch (Exception ignored) {}\n                        }\n                    }\n                }\n                try { videoCodec.releaseOutputBuffer(outIdx, false); } catch (Exception ignored) {}\n                if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {\n                    break;\n                }\n            }\n        }\n    }\n\n    private void runInternalAudioLoop() {\n        byte[] pcmBuf = new byte[4096];\n        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();\n        long totalFrames = 0L;\n        long lastAudioPtsUs = -1L;\n\n        while (!stopRequested) {\n            int read = 0;\n            try {\n                read = internalAudioRecord.read(pcmBuf, 0, pcmBuf.length);\n            } catch (Exception e) {\n                break;\n            }\n\n            if (read > 0 && !isPaused) {\n                int inIdx = -1;\n                try { inIdx = audioCodec.dequeueInputBuffer(10000); } catch (Exception ignored) {}\n                if (inIdx >= 0) {\n                    ByteBuffer inBuf = audioCodec.getInputBuffer(inIdx);\n                    if (inBuf != null) {\n                        inBuf.clear();\n                        int toCopy = Math.min(read, inBuf.capacity());\n                        inBuf.put(pcmBuf, 0, toCopy);\n                        long ptsUs = (totalFrames * 1_000_000L) / AUDIO_SAMPLE_RATE;\n                        totalFrames += (toCopy / (AUDIO_CHANNEL_COUNT * 2L));\n                        try {\n                            audioCodec.queueInputBuffer(inIdx, 0, toCopy, ptsUs, 0);\n                        } catch (Exception ignored) {}\n                    }\n                }\n            }\n\n            lastAudioPtsUs = drainAudioEncoder(info, lastAudioPtsUs, false);\n        }\n\n        // Queue EOS to audio encoder and flush\n        try {\n            int inIdx = audioCodec.dequeueInputBuffer(10000);\n            if (inIdx >= 0) {\n                long ptsUs = (totalFrames * 1_000_000L) / AUDIO_SAMPLE_RATE;\n                audioCodec.queueInputBuffer(inIdx, 0, 0, ptsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM);\n            }\n            drainAudioEncoder(info, lastAudioPtsUs, true);\n        } catch (Exception ignored) {}\n    }\n\n    private long drainAudioEncoder(MediaCodec.BufferInfo info, long lastPtsUs, boolean untilEos) {\n        long deadline = System.currentTimeMillis() + 400L;\n        while (true) {\n            int outIdx;\n            try {\n                outIdx = audioCodec.dequeueOutputBuffer(info, untilEos ? 10000 : 0);\n            } catch (Exception e) {\n                break;\n            }\n\n            if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {\n                if (!untilEos || System.currentTimeMillis() > deadline) break;\n            } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {\n                synchronized (muxerLock) {\n                    if (audioTrackIndex < 0 && mediaMuxer != null) {\n                        audioTrackIndex = mediaMuxer.addTrack(audioCodec.getOutputFormat());\n                        tryStartMuxerLocked();\n                    }\n                }\n            } else if (outIdx >= 0) {\n                ByteBuffer buf = audioCodec.getOutputBuffer(outIdx);\n                if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) {\n                    info.size = 0;\n                }\n                if (info.size > 0 && buf != null && !isPaused) {\n                    synchronized (muxerLock) {\n                        if (muxerStarted && mediaMuxer != null && audioTrackIndex >= 0) {\n                            long ptsUs = info.presentationTimeUs;\n                            if (ptsUs <= lastPtsUs) ptsUs = lastPtsUs + 1000L;\n                            lastPtsUs = ptsUs;\n                            info.presentationTimeUs = ptsUs;\n                            buf.position(info.offset);\n                            buf.limit(info.offset + info.size);\n                            try {\n                                mediaMuxer.writeSampleData(audioTrackIndex, buf, info);\n                            } catch (Exception ignored) {}\n                        }\n                    }\n                }\n                try { audioCodec.releaseOutputBuffer(outIdx, false); } catch (Exception ignored) {}\n                if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;\n            }\n        }\n        return lastPtsUs;\n    }\n\n    private void releaseCodecPipeline() {\n        stopRequested = true;\n        if (videoDrainThread != null) {\n            try { videoDrainThread.join(1500); } catch (Exception ignored) {}\n            videoDrainThread = null;\n        }\n        if (audioCaptureThread != null) {\n            try { audioCaptureThread.join(1200); } catch (Exception ignored) {}\n            audioCaptureThread = null;\n        }\n        if (virtualDisplay != null) {\n            try { virtualDisplay.release(); } catch (Exception ignored) {}\n            virtualDisplay = null;\n        }\n        if (videoCodec != null) {\n            try { videoCodec.stop(); } catch (Exception ignored) {}\n            try { videoCodec.release(); } catch (Exception ignored) {}\n            videoCodec = null;\n        }\n        if (videoInputSurface != null) {\n            try { videoInputSurface.release(); } catch (Exception ignored) {}\n            videoInputSurface = null;\n        }\n        if (internalAudioRecord != null) {\n            try { internalAudioRecord.stop(); } catch (Exception ignored) {}\n            try { internalAudioRecord.release(); } catch (Exception ignored) {}\n            internalAudioRecord = null;\n        }\n        if (audioCodec != null) {\n            try { audioCodec.stop(); } catch (Exception ignored) {}\n            try { audioCodec.release(); } catch (Exception ignored) {}\n            audioCodec = null;\n        }\n        synchronized (muxerLock) {\n            if (mediaMuxer != null) {\n                if (muxerStarted) {\n                    try { mediaMuxer.stop(); } catch (Exception ignored) {}\n                }\n                try { mediaMuxer.release(); } catch (Exception ignored) {}\n                mediaMuxer = null;\n                muxerStarted = false;\n            }\n        }\n    }\n\n    private int computeBitrate(int shortSide) {\n        if (\"12\".equals(bitratePref)) return 12_000_000;\n        if (\"24\".equals(bitratePref)) return 24_000_000;\n        if (\"40\".equals(bitratePref)) return 40_000_000;\n        if (shortSide >= 4000) return 48_000_000;\n        if (shortSide >= 2000) return 28_000_000;\n        if (shortSide >= 1400) return 18_000_000;\n        if (shortSide >= 1000) return 12_000_000;\n        return 7_000_000;\n    }\n\n    private int round16(int val) {\n        return Math.max(320, ((val + 8) / 16) * 16);\n    }\n\n    // ================= XRECORDER-STYLE CIRCULAR BALL + EDGE-TUCK + RADIAL ARC MENU =================\n    private void showFloatingBall() {\n        if (windowManager == null) return;\n        removeFloatingBall();\n\n        final int ballSize = dp(48);\n        ballView = new FloatingBallView(this);\n        ballView.updateState(getElapsedRecordingSeconds(), isPaused);\n\n        ballParams = new WindowManager.LayoutParams(\n            ballSize,\n            ballSize,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE\n                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN\n                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,\n            PixelFormat.TRANSLUCENT\n        );\n        ballParams.gravity = Gravity.TOP | Gravity.START;\n        isBallDockedLeft = true;\n        isBallTucked = false;\n        ballParams.x = dp(8);\n        ballParams.y = dp(180);\n\n        ballView.setOnTouchListener(new View.OnTouchListener() {\n            private int startX, startY;\n            private float downX, downY;\n            private boolean dragged;\n            private long lastMoveUpdateMs = 0L;\n\n            @Override\n            public boolean onTouch(View v, MotionEvent ev) {\n                switch (ev.getActionMasked()) {\n                    case MotionEvent.ACTION_DOWN:\n                        cancelBallIdleTimer();\n                        if (ballSnapAnim != null) ballSnapAnim.cancel();\n                        closeRadialMenu();\n                        wakeBallOpacity();\n                        startX = ballParams.x;\n                        startY = ballParams.y;\n                        downX = ev.getRawX();\n                        downY = ev.getRawY();\n                        dragged = false;\n                        return true;\n\n                    case MotionEvent.ACTION_MOVE:\n                        int dx = Math.round(ev.getRawX() - downX);\n                        int dy = Math.round(ev.getRawY() - downY);\n                        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) dragged = true;\n                        if (dragged) {\n                            long now = System.currentTimeMillis();\n                            if (now - lastMoveUpdateMs < 14L) return true; // Smooth 60fps cap, zero lag\n                            lastMoveUpdateMs = now;\n\n                            DisplayMetrics dm = getResources().getDisplayMetrics();\n                            ballParams.x = clamp(startX + dx, -ballSize / 3, dm.widthPixels - (ballSize * 2) / 3);\n                            ballParams.y = clamp(startY + dy, dp(36), dm.heightPixels - ballSize - dp(36));\n                            isBallTucked = false;\n                            try { windowManager.updateViewLayout(ballView, ballParams); } catch (Exception ignored) {}\n                        }\n                        return true;\n\n                    case MotionEvent.ACTION_UP:\n                    case MotionEvent.ACTION_CANCEL:\n                        if (!dragged) {\n                            if (isBallTucked) {\n                                untuckBallAndOpenMenu();\n                            } else {\n                                toggleRadialMenu();\n                            }\n                        } else {\n                            snapBallToNearestEdge();\n                        }\n                        return true;\n                }\n                return false;\n            }\n        });\n\n        try {\n            windowManager.addView(ballView, ballParams);\n            scheduleBallIdleHide();\n        } catch (Exception ignored) {}\n    }\n\n    private void wakeBallOpacity() {\n        if (ballView != null) {\n            ballView.animate().alpha(1f).setDuration(140).start();\n        }\n    }\n\n    private void cancelBallIdleTimer() {\n        handler.removeCallbacks(autoHideBallRunnable);\n    }\n\n    private void scheduleBallIdleHide() {\n        cancelBallIdleTimer();\n        handler.postDelayed(autoHideBallRunnable, 2600);\n    }\n\n    private void snapBallToNearestEdge() {\n        if (ballView == null || ballParams == null || windowManager == null) return;\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int ballSize = ballParams.width;\n        isBallDockedLeft = (ballParams.x + ballSize / 2) < (dm.widthPixels / 2);\n        int targetX = isBallDockedLeft ? dp(8) : (dm.widthPixels - ballSize - dp(8));\n        isBallTucked = false;\n        animateBallX(targetX, 200, this::scheduleBallIdleHide);\n    }\n\n    private void tuckBallToEdge() {\n        if (ballView == null || ballParams == null || windowManager == null) return;\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int ballSize = ballParams.width;\n        int targetX = isBallDockedLeft ? (-ballSize / 2) : (dm.widthPixels - ballSize / 2);\n        isBallTucked = true;\n        ballView.animate().alpha(0.32f).setDuration(260).start();\n        animateBallX(targetX, 260, null);\n    }\n\n    private void untuckBallAndOpenMenu() {\n        if (ballView == null || ballParams == null) return;\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int ballSize = ballParams.width;\n        int targetX = isBallDockedLeft ? dp(10) : (dm.widthPixels - ballSize - dp(10));\n        isBallTucked = false;\n        wakeBallOpacity();\n        animateBallX(targetX, 170, this::openRadialMenu);\n    }\n\n    private void animateBallX(int targetX, int durationMs, Runnable onEnd) {\n        if (ballSnapAnim != null) ballSnapAnim.cancel();\n        final int fromX = ballParams.x;\n        ballSnapAnim = ValueAnimator.ofInt(fromX, targetX);\n        ballSnapAnim.setDuration(durationMs);\n        ballSnapAnim.setInterpolator(new DecelerateInterpolator());\n        ballSnapAnim.addUpdateListener(anim -> {\n            if (ballView == null || ballParams == null || windowManager == null) return;\n            ballParams.x = (Integer) anim.getAnimatedValue();\n            try { windowManager.updateViewLayout(ballView, ballParams); } catch (Exception ignored) {}\n        });\n        ballSnapAnim.start();\n        if (onEnd != null) {\n            handler.postDelayed(onEnd, durationMs + 10);\n        }\n    }\n\n    private void toggleRadialMenu() {\n        if (radialMenuRoot != null) {\n            closeRadialMenu();\n            scheduleBallIdleHide();\n        } else {\n            openRadialMenu();\n        }\n    }\n\n    private void openRadialMenu() {\n        if (!canDrawOverlay() || windowManager == null || ballParams == null) return;\n        closeRadialMenu();\n        cancelBallIdleTimer();\n        wakeBallOpacity();\n\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int ballSize = ballParams.width;\n        int btnSize = dp(44);\n        int radius = dp(74);\n\n        float cx = ballParams.x + ballSize / 2f;\n        float cy = ballParams.y + ballSize / 2f;\n        // Clamp center vertically so all 4 arc buttons stay comfortably on screen\n        cy = clamp((int) cy, radius + btnSize, dm.heightPixels - radius - btnSize);\n\n        radialMenuRoot = new FrameLayout(this);\n        radialMenuRoot.setBackgroundColor(Color.parseColor(\"#24000000\"));\n        radialMenuRoot.setOnClickListener(v -> {\n            closeRadialMenu();\n            scheduleBallIdleHide();\n        });\n\n        // 4 Radial Arc Buttons: Top = Pause/Resume, Upper-Side = Stop, Lower-Side = Brush, Bottom = Quick Settings\n        int[] types = new int[]{\n            isPaused ? VectorCircleButton.ICON_PLAY : VectorCircleButton.ICON_PAUSE,\n            VectorCircleButton.ICON_STOP,\n            VectorCircleButton.ICON_BRUSH,\n            VectorCircleButton.ICON_SETTINGS\n        };\n        double[] anglesDeg = isBallDockedLeft\n            ? new double[]{ -66, -22, 22, 66 }\n            : new double[]{ 246, 202, 158, 114 };\n\n        for (int i = 0; i < 4; i++) {\n            final int iconType = types[i];\n            VectorCircleButton btn = new VectorCircleButton(this, iconType);\n\n            double rad = Math.toRadians(anglesDeg[i]);\n            int bx = Math.round((float) (cx + radius * Math.cos(rad) - btnSize / 2f));\n            int by = Math.round((float) (cy + radius * Math.sin(rad) - btnSize / 2f));\n            bx = clamp(bx, dp(8), dm.widthPixels - btnSize - dp(8));\n            by = clamp(by, dp(24), dm.heightPixels - btnSize - dp(24));\n\n            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(btnSize, btnSize);\n            lp.leftMargin = bx;\n            lp.topMargin = by;\n\n            btn.setScaleX(0.35f);\n            btn.setScaleY(0.35f);\n            btn.setAlpha(0f);\n            btn.animate()\n                .scaleX(1f).scaleY(1f).alpha(1f)\n                .setStartDelay(i * 22L)\n                .setDuration(170)\n                .setInterpolator(new DecelerateInterpolator())\n                .start();\n\n            btn.setOnClickListener(v -> {\n                closeRadialMenu();\n                if (iconType == VectorCircleButton.ICON_PAUSE || iconType == VectorCircleButton.ICON_PLAY) {\n                    togglePauseResume();\n                    scheduleBallIdleHide();\n                } else if (iconType == VectorCircleButton.ICON_STOP) {\n                    stopAndFinalize(true);\n                } else if (iconType == VectorCircleButton.ICON_BRUSH) {\n                    openBrushOverlay();\n                } else if (iconType == VectorCircleButton.ICON_SETTINGS) {\n                    openQuickSettingsOverlay();\n                }\n            });\n            radialMenuRoot.addView(btn, lp);\n        }\n\n        WindowManager.LayoutParams menuLp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        try {\n            windowManager.addView(radialMenuRoot, menuLp);\n        } catch (Exception ignored) {\n            radialMenuRoot = null;\n        }\n    }\n\n    private void closeRadialMenu() {\n        if (radialMenuRoot != null && windowManager != null) {\n            try { windowManager.removeView(radialMenuRoot); } catch (Exception ignored) {}\n            radialMenuRoot = null;\n        }\n    }\n\n    // ================= IN-POPUP QUICK SETTINGS OVERLAY =================\n    private void openQuickSettingsOverlay() {\n        if (!canDrawOverlay() || windowManager == null) return;\n        closeQuickSettingsOverlay();\n        cancelBallIdleTimer();\n\n        quickSettingsRoot = new FrameLayout(this);\n        quickSettingsRoot.setBackgroundColor(Color.parseColor(\"#B3050812\"));\n        quickSettingsRoot.setOnClickListener(v -> {\n            closeQuickSettingsOverlay();\n            scheduleBallIdleHide();\n        });\n\n        LinearLayout card = new LinearLayout(this);\n        card.setOrientation(LinearLayout.VERTICAL);\n        card.setPadding(dp(16), dp(16), dp(16), dp(14));\n        card.setClickable(true);\n        GradientDrawable cardBg = new GradientDrawable();\n        cardBg.setColor(Color.parseColor(\"#0F172A\"));\n        cardBg.setCornerRadius(dp(20));\n        cardBg.setStroke(dp(1), Color.parseColor(\"#38BDF8\"));\n        card.setBackground(cardBg);\n\n        TextView head = new TextView(this);\n        head.setText(\"Recorder Quick Settings\");\n        head.setTextColor(Color.WHITE);\n        head.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);\n        head.setTypeface(Typeface.DEFAULT_BOLD);\n        card.addView(head);\n\n        TextView note = new TextView(this);\n        note.setText(\"Storage & Hide Ball apply now \u2022 Quality/FPS/Audio apply next rec\");\n        note.setTextColor(Color.parseColor(\"#94A3B8\"));\n        note.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);\n        LinearLayout.LayoutParams noteLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        noteLp.topMargin = dp(2);\n        noteLp.bottomMargin = dp(10);\n        card.addView(note, noteLp);\n\n        // 1. Resolution\n        addQuickSettingGroup(card, \"Resolution\",\n            new String[]{ \"720p\", \"1080p\", \"2K\", \"4K\", \"8K\" },\n            new String[]{ \"720p\", \"1080p\", \"2k\", \"4k\", \"8k\" },\n            resPref, val -> resPref = val);\n\n        // 2. Frame Rate (FPS)\n        addQuickSettingGroup(card, \"Frame Rate (FPS)\",\n            new String[]{ \"30 FPS\", \"60 FPS\" },\n            new String[]{ \"30\", \"60\" },\n            String.valueOf(fpsPref), val -> fpsPref = Integer.parseInt(val));\n\n        // 3. Audio (Internal Game Audio / Mute)\n        addQuickSettingGroup(card, \"Sound (No Mic)\",\n            new String[]{ \"Internal Game\", \"Mute\" },\n            new String[]{ \"internal\", \"mute\" },\n            audioPref, val -> audioPref = val);\n\n        // 4. Save Storage Location\n        addQuickSettingGroup(card, \"Save Location\",\n            new String[]{ \"Gallery (Internal)\", \"SD Card\" },\n            new String[]{ \"internal\", \"sd\" },\n            storagePref, val -> storagePref = val);\n\n        // 5. Hide Floating Ball During Recording (100% Clean Video)\n        addQuickSettingGroup(card, \"Hide Ball in Video (Clean YouTube)\",\n            new String[]{ \"Show (Auto-Fade)\", \"Hide Completely\" },\n            new String[]{ \"false\", \"true\" },\n            String.valueOf(hideInRecPref), val -> hideInRecPref = \"true\".equals(val));\n\n        TextView doneBtn = new TextView(this);\n        doneBtn.setText(\"Save & Apply\");\n        doneBtn.setTextColor(Color.WHITE);\n        doneBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);\n        doneBtn.setTypeface(Typeface.DEFAULT_BOLD);\n        doneBtn.setGravity(Gravity.CENTER);\n        doneBtn.setPadding(dp(12), dp(10), dp(12), dp(10));\n        GradientDrawable doneBg = new GradientDrawable(\n            GradientDrawable.Orientation.LEFT_RIGHT,\n            new int[]{ Color.parseColor(\"#0284C7\"), Color.parseColor(\"#0EA5E9\") }\n        );\n        doneBg.setCornerRadius(dp(12));\n        doneBtn.setBackground(doneBg);\n        LinearLayout.LayoutParams doneLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        doneLp.topMargin = dp(12);\n        card.addView(doneBtn, doneLp);\n\n        doneBtn.setOnClickListener(v -> {\n            persistSettings();\n            closeQuickSettingsOverlay();\n            if (hideInRecPref) {\n                removeFloatingBall();\n                Toast.makeText(this, \"\ud83d\udc7b Ball hidden! Control Pause/Stop from Notification Bar.\", Toast.LENGTH_LONG).show();\n            } else {\n                if (ballView == null && isRunning) showFloatingBall();\n                else scheduleBallIdleHide();\n                Toast.makeText(this, \"Settings saved (\" + resPref.toUpperCase(Locale.US) + \" \u2022 \" + fpsPref + \" FPS)\", Toast.LENGTH_SHORT).show();\n            }\n        });\n\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int cardW = Math.min(dp(320), Math.round(dm.widthPixels * 0.88f));\n        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(\n            cardW, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER\n        );\n        quickSettingsRoot.addView(card, cardLp);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        try {\n            windowManager.addView(quickSettingsRoot, lp);\n        } catch (Exception ignored) {\n            quickSettingsRoot = null;\n        }\n    }\n\n    private interface StrPickListener { void onPick(String val); }\n\n    private void addQuickSettingGroup(LinearLayout parent, String title, String[] labels, String[] vals, String currentVal, StrPickListener listener) {\n        TextView lbl = new TextView(this);\n        lbl.setText(title);\n        lbl.setTextColor(Color.parseColor(\"#CBD5E1\"));\n        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);\n        lbl.setTypeface(Typeface.DEFAULT_BOLD);\n        LinearLayout.LayoutParams lblLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        lblLp.topMargin = dp(6);\n        lblLp.bottomMargin = dp(4);\n        parent.addView(lbl, lblLp);\n\n        LinearLayout row = new LinearLayout(this);\n        row.setOrientation(LinearLayout.HORIZONTAL);\n        final TextView[] pills = new TextView[labels.length];\n\n        for (int i = 0; i < labels.length; i++) {\n            final int idx = i;\n            TextView pill = new TextView(this);\n            pill.setText(labels[i]);\n            pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);\n            pill.setTypeface(Typeface.DEFAULT_BOLD);\n            pill.setGravity(Gravity.CENTER);\n            pill.setPadding(dp(6), dp(7), dp(6), dp(7));\n            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);\n            if (i > 0) plp.leftMargin = dp(5);\n            pill.setLayoutParams(plp);\n            styleQuickPill(pill, vals[i].equals(currentVal));\n            pills[i] = pill;\n\n            pill.setOnClickListener(v -> {\n                for (int j = 0; j < pills.length; j++) {\n                    styleQuickPill(pills[j], j == idx);\n                }\n                listener.onPick(vals[idx]);\n            });\n            row.addView(pill);\n        }\n        parent.addView(row);\n    }\n\n    private void styleQuickPill(TextView tv, boolean active) {\n        GradientDrawable bg = new GradientDrawable();\n        bg.setCornerRadius(dp(9));\n        if (active) {\n            bg.setColor(Color.parseColor(\"#16324A\"));\n            bg.setStroke(dp(1), Color.parseColor(\"#00F3FF\"));\n            tv.setTextColor(Color.parseColor(\"#00F3FF\"));\n        } else {\n            bg.setColor(Color.parseColor(\"#1E293B\"));\n            bg.setStroke(dp(1), Color.parseColor(\"#334155\"));\n            tv.setTextColor(Color.parseColor(\"#94A3B8\"));\n        }\n        tv.setBackground(bg);\n    }\n\n    private void closeQuickSettingsOverlay() {\n        if (quickSettingsRoot != null && windowManager != null) {\n            try { windowManager.removeView(quickSettingsRoot); } catch (Exception ignored) {}\n            quickSettingsRoot = null;\n        }\n    }\n\n    private void togglePauseResume() {\n        if (!isRunning) return;\n        if (!isPaused) {\n            isPaused = true;\n            pauseStartMs = System.currentTimeMillis();\n            pauseStartUs = System.nanoTime() / 1000L;\n            pauseCount++;\n            Toast.makeText(this, \"Recording Paused\", Toast.LENGTH_SHORT).show();\n        } else {\n            if (pauseStartMs > 0) {\n                totalPausedMs += (System.currentTimeMillis() - pauseStartMs);\n                pauseStartMs = 0L;\n            }\n            if (pauseStartUs > 0) {\n                totalPausedUs += ((System.nanoTime() / 1000L) - pauseStartUs);\n                pauseStartUs = 0L;\n            }\n            isPaused = false;\n            Toast.makeText(this, \"Recording Resumed\", Toast.LENGTH_SHORT).show();\n        }\n        if (ballView != null) ballView.updateState(getElapsedRecordingSeconds(), isPaused);\n        updateNotificationState();\n    }\n\n    // ================= BRUSH TOOL OVERLAY =================\n    private void openBrushOverlay() {\n        if (!canDrawOverlay() || windowManager == null) return;\n        closeBrushOverlay();\n        cancelBallIdleTimer();\n\n        brushRoot = new FrameLayout(this);\n        brushCanvas = new BrushCanvasView(this);\n        brushRoot.addView(brushCanvas, new FrameLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT\n        ));\n\n        LinearLayout palette = new LinearLayout(this);\n        palette.setOrientation(LinearLayout.HORIZONTAL);\n        palette.setGravity(Gravity.CENTER);\n        palette.setPadding(dp(10), dp(8), dp(10), dp(8));\n        GradientDrawable pBg = new GradientDrawable();\n        pBg.setColor(Color.parseColor(\"#F00B1020\"));\n        pBg.setCornerRadius(dp(99));\n        pBg.setStroke(dp(1), Color.parseColor(\"#00F3FF\"));\n        palette.setBackground(pBg);\n\n        int[] colors = new int[]{\n            Color.parseColor(\"#FF3B6B\"),\n            Color.parseColor(\"#00F3FF\"),\n            Color.parseColor(\"#FBBF24\"),\n            Color.parseColor(\"#10B981\"),\n            Color.WHITE\n        };\n        for (int col : colors) {\n            View dot = new View(this);\n            GradientDrawable dbg = new GradientDrawable();\n            dbg.setShape(GradientDrawable.OVAL);\n            dbg.setColor(col);\n            dbg.setStroke(dp(2), Color.parseColor(\"#334155\"));\n            dot.setBackground(dbg);\n            LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(dp(26), dp(26));\n            dlp.leftMargin = dp(4);\n            dlp.rightMargin = dp(4);\n            dot.setLayoutParams(dlp);\n            dot.setOnClickListener(v -> brushCanvas.setBrushColor(col));\n            palette.addView(dot);\n        }\n\n        palette.addView(makeBrushActionPill(\"Undo\", \"#94A3B8\", v -> brushCanvas.undo()));\n        palette.addView(makeBrushActionPill(\"Clear\", \"#F59E0B\", v -> brushCanvas.clearAll()));\n        palette.addView(makeBrushActionPill(\"Done\", \"#EF4444\", v -> {\n            closeBrushOverlay();\n            scheduleBallIdleHide();\n        }));\n\n        FrameLayout.LayoutParams palLp = new FrameLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,\n            Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL\n        );\n        palLp.bottomMargin = dp(42);\n        brushRoot.addView(palette, palLp);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        try {\n            windowManager.addView(brushRoot, lp);\n        } catch (Exception ignored) {}\n    }\n\n    private TextView makeBrushActionPill(String label, String strokeHex, View.OnClickListener listener) {\n        TextView tv = new TextView(this);\n        tv.setText(label);\n        tv.setTextColor(Color.WHITE);\n        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);\n        tv.setTypeface(Typeface.DEFAULT_BOLD);\n        tv.setPadding(dp(9), dp(6), dp(9), dp(6));\n        GradientDrawable bg = new GradientDrawable();\n        bg.setColor(Color.parseColor(\"#1E293B\"));\n        bg.setCornerRadius(dp(99));\n        bg.setStroke(dp(1), Color.parseColor(strokeHex));\n        tv.setBackground(bg);\n        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        lp.leftMargin = dp(5);\n        tv.setLayoutParams(lp);\n        tv.setOnClickListener(listener);\n        return tv;\n    }\n\n    private void closeBrushOverlay() {\n        if (brushRoot != null && windowManager != null) {\n            try { windowManager.removeView(brushRoot); } catch (Exception ignored) {}\n            brushRoot = null;\n            brushCanvas = null;\n        }\n    }\n\n    private void removeFloatingBall() {\n        cancelBallIdleTimer();\n        if (ballSnapAnim != null) {\n            ballSnapAnim.cancel();\n            ballSnapAnim = null;\n        }\n        if (ballView != null && windowManager != null) {\n            try { windowManager.removeView(ballView); } catch (Exception ignored) {}\n            ballView = null;\n        }\n    }\n\n    private long getElapsedRecordingSeconds() {\n        if (startWallMs <= 0L) return 0L;\n        long now = isPaused && pauseStartMs > 0 ? pauseStartMs : System.currentTimeMillis();\n        return Math.max(0L, (now - startWallMs - totalPausedMs) / 1000L);\n    }\n\n    private void stopAndFinalize(boolean reopenApp) {\n        if (isFinalizing) return;\n        isFinalizing = true;\n        isRunning = false;\n        handler.removeCallbacks(timerRunnable);\n        removeCountdownView();\n        closeRadialMenu();\n        closeQuickSettingsOverlay();\n        closeBrushOverlay();\n        removeFloatingBall();\n\n        final long durationSec = getElapsedRecordingSeconds();\n        final File recordedTmp = tempOutputFile;\n\n        new Thread(() -> {\n            releaseCodecPipeline();\n            if (mediaProjection != null) {\n                try { mediaProjection.stop(); } catch (Exception ignored) {}\n                mediaProjection = null;\n            }\n            String savedLoc = saveVideoToGalleryOrSd(recordedTmp, finalFileName, storagePref);\n            String reportJson = buildAntiCheatReportJson(durationSec, savedLoc);\n            handler.post(() -> {\n                Toast.makeText(ScreenRecordService.this, \"Saved: \" + savedLoc, Toast.LENGTH_LONG).show();\n                MainActivity.notifyJsRecorderState(false, \"Saved to \" + savedLoc);\n                if (!isTestMode && tourneyId != null && !tourneyId.isEmpty()) {\n                    MainActivity.notifyJsFairPlayReport(reportJson);\n                }\n                if (reopenApp) {\n                    try {\n                        Intent back = new Intent(ScreenRecordService.this, MainActivity.class);\n                        back.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);\n                        back.putExtra(\"open_route\", \"earn.html\");\n                        startActivity(back);\n                    } catch (Exception ignored) {}\n                }\n                stopForeground(true);\n                stopSelf();\n            });\n        }).start();\n    }\n\n    private String saveVideoToGalleryOrSd(File srcFile, String displayName, String pref) {\n        if (srcFile == null || !srcFile.exists() || srcFile.length() < 1024L) {\n            return \"Recording too short\";\n        }\n\n        if (\"sd\".equals(pref)) {\n            if (Build.VERSION.SDK_INT >= 29) {\n                try {\n                    Set<String> vols = MediaStore.getExternalVolumeNames(this);\n                    for (String vol : vols) {\n                        if (!MediaStore.VOLUME_EXTERNAL_PRIMARY.equals(vol)) {\n                            Uri col = MediaStore.Video.Media.getContentUri(vol);\n                            if (insertIntoMediaStore(srcFile, displayName, col)) {\n                                srcFile.delete();\n                                return \"SD Card/Movies/AZCarromArena/\" + displayName;\n                            }\n                        }\n                    }\n                } catch (Exception ignored) {}\n            }\n            try {\n                File[] dirs = getExternalFilesDirs(Environment.DIRECTORY_MOVIES);\n                if (dirs != null && dirs.length > 1 && dirs[1] != null) {\n                    File sdDir = new File(dirs[1], \"AZCarromArena\");\n                    if (!sdDir.exists()) sdDir.mkdirs();\n                    File dest = new File(sdDir, displayName);\n                    copyFile(srcFile, dest);\n                    MediaScannerConnection.scanFile(this, new String[]{ dest.getAbsolutePath() }, new String[]{ \"video/mp4\" }, null);\n                    srcFile.delete();\n                    return \"SD Card/Movies/AZCarromArena/\" + displayName;\n                }\n            } catch (Exception ignored) {}\n        }\n\n        if (Build.VERSION.SDK_INT >= 29) {\n            if (insertIntoMediaStore(srcFile, displayName, MediaStore.Video.Media.EXTERNAL_CONTENT_URI)) {\n                srcFile.delete();\n                return \"Gallery/Movies/AZCarromArena/\" + displayName;\n            }\n        }\n\n        try {\n            File pubDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), \"AZCarromArena\");\n            if (!pubDir.exists()) pubDir.mkdirs();\n            File dest = new File(pubDir, displayName);\n            copyFile(srcFile, dest);\n            MediaScannerConnection.scanFile(this, new String[]{ dest.getAbsolutePath() }, new String[]{ \"video/mp4\" }, null);\n            srcFile.delete();\n            return \"Gallery/Movies/AZCarromArena/\" + displayName;\n        } catch (Exception e) {\n            return \"App Storage/\" + displayName;\n        }\n    }\n\n    private boolean insertIntoMediaStore(File srcFile, String displayName, Uri collectionUri) {\n        try {\n            ContentResolver cr = getContentResolver();\n            ContentValues cv = new ContentValues();\n            cv.put(MediaStore.Video.Media.DISPLAY_NAME, displayName);\n            cv.put(MediaStore.Video.Media.MIME_TYPE, \"video/mp4\");\n            if (Build.VERSION.SDK_INT >= 29) {\n                cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + \"/AZCarromArena\");\n                cv.put(MediaStore.Video.Media.IS_PENDING, 1);\n            }\n            Uri itemUri = cr.insert(collectionUri, cv);\n            if (itemUri == null) return false;\n            try (InputStream in = new FileInputStream(srcFile);\n                 OutputStream out = cr.openOutputStream(itemUri)) {\n                if (out == null) return false;\n                byte[] buf = new byte[16384];\n                int n;\n                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);\n                out.flush();\n            }\n            if (Build.VERSION.SDK_INT >= 29) {\n                ContentValues done = new ContentValues();\n                done.put(MediaStore.Video.Media.IS_PENDING, 0);\n                cr.update(itemUri, done, null, null);\n            }\n            return true;\n        } catch (Exception e) {\n            return false;\n        }\n    }\n\n    private void copyFile(File src, File dst) throws Exception {\n        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {\n            byte[] buf = new byte[16384];\n            int n;\n            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);\n            out.flush();\n        }\n    }\n\n    private String buildAntiCheatReportJson(long durationSec, String savedLoc) {\n        try {\n            JSONObject obj = new JSONObject();\n            obj.put(\"tourneyId\", tourneyId);\n            obj.put(\"rIdx\", roundIdx);\n            obj.put(\"mIdx\", matchIdx);\n            obj.put(\"durationSec\", durationSec);\n            obj.put(\"switches\", pauseCount);\n            obj.put(\"savedFile\", savedLoc);\n            JSONArray flagsArr = new JSONArray();\n            synchronized (detectedFlags) {\n                for (String fl : detectedFlags) flagsArr.put(fl);\n            }\n            if (pauseCount > 2) flagsArr.put(\"Paused \" + pauseCount + \" times\");\n            obj.put(\"flags\", flagsArr);\n            obj.put(\"status\", flagsArr.length() == 0 ? \"fair\" : \"flagged\");\n            return obj.toString();\n        } catch (Exception e) {\n            return \"{}\";\n        }\n    }\n\n    @Override\n    public void onDestroy() {\n        isRunning = false;\n        handler.removeCallbacks(timerRunnable);\n        removeCountdownView();\n        closeRadialMenu();\n        closeQuickSettingsOverlay();\n        closeBrushOverlay();\n        removeFloatingBall();\n        releaseCodecPipeline();\n        super.onDestroy();\n    }\n\n    private boolean canDrawOverlay() {\n        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private int getOverlayType() {\n        return (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)\n            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY\n            : WindowManager.LayoutParams.TYPE_PHONE;\n    }\n\n    private int dp(int v) {\n        return Math.round(v * getResources().getDisplayMetrics().density);\n    }\n\n    private int clamp(int v, int min, int max) {\n        return Math.max(min, Math.min(max, v));\n    }\n\n    private String safeStr(String s, String def) {\n        return (s != null && !s.trim().isEmpty()) ? s.trim() : def;\n    }\n\n    private void createRecChannel() {\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {\n            NotificationChannel ch = new NotificationChannel(\n                REC_CHANNEL_ID, \"AZ Screen Recorder\", NotificationManager.IMPORTANCE_LOW\n            );\n            NotificationManager nm = getSystemService(NotificationManager.class);\n            if (nm != null) nm.createNotificationChannel(ch);\n        }\n    }\n\n    private void updateNotificationState() {\n        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);\n        if (nm != null) nm.notify(REC_NOTIF_ID, buildRecNotification());\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private Notification buildRecNotification() {\n        Intent pauseI = new Intent(this, ScreenRecordService.class).setAction(ACTION_TOGGLE_PAUSE);\n        PendingIntent pausePi = PendingIntent.getService(this, 7073, pauseI, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n\n        Intent stopI = new Intent(this, ScreenRecordService.class).setAction(ACTION_STOP);\n        PendingIntent stopPi = PendingIntent.getService(this, 7072, stopI, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n\n        Intent brushI = new Intent(this, ScreenRecordService.class).setAction(ACTION_OPEN_BRUSH);\n        PendingIntent brushPi = PendingIntent.getService(this, 7074, brushI, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n\n        String title = isPaused ? \"Recording Paused\" : \"AZ Pro Recorder Active\";\n        String body = hideInRecPref ? \"Clean Video Mode (Ball Hidden) \u2022 Control here\" : \"Internal Game Audio \u2022 Saved to Gallery on Stop\";\n\n        Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)\n            ? new Notification.Builder(this, REC_CHANNEL_ID)\n            : new Notification.Builder(this);\n        b.setSmallIcon(R.mipmap.ic_launcher)\n            .setContentTitle(title)\n            .setContentText(body)\n            .setOngoing(true)\n            .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, isPaused ? \"Resume\" : \"Pause\", pausePi).build())\n            .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, \"Stop\", stopPi).build())\n            .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, \"Brush\", brushPi).build());\n        return b.build();\n    }\n\n    // ================= CUSTOM VECTOR FLOATING BALL VIEW (ZERO EMOJIS!) =================\n    private static class FloatingBallView extends View {\n        private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint ringPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private String timeText = \"00:00\";\n        private boolean paused = false;\n\n        FloatingBallView(Context ctx) {\n            super(ctx);\n            fillPaint.setColor(Color.parseColor(\"#EB0B1224\"));\n            fillPaint.setStyle(Paint.Style.FILL);\n\n            ringPaint.setStyle(Paint.Style.STROKE);\n            ringPaint.setStrokeWidth(ctx.getResources().getDisplayMetrics().density * 2.2f);\n            ringPaint.setColor(Color.parseColor(\"#FF3B6B\"));\n\n            dotPaint.setStyle(Paint.Style.FILL);\n            dotPaint.setColor(Color.parseColor(\"#FF3B6B\"));\n\n            textPaint.setColor(Color.WHITE);\n            textPaint.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));\n            textPaint.setTextAlign(Paint.Align.CENTER);\n            textPaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 10.5f, ctx.getResources().getDisplayMetrics()));\n        }\n\n        void updateState(long sec, boolean isPausedNow) {\n            timeText = String.format(Locale.US, \"%02d:%02d\", sec / 60, sec % 60);\n            paused = isPausedNow;\n            int accent = paused ? Color.parseColor(\"#FBBF24\") : Color.parseColor(\"#FF3B6B\");\n            ringPaint.setColor(accent);\n            dotPaint.setColor(accent);\n            invalidate();\n        }\n\n        @Override\n        protected void onDraw(Canvas canvas) {\n            float cx = getWidth() / 2f;\n            float cy = getHeight() / 2f;\n            float r = Math.min(cx, cy) - ringPaint.getStrokeWidth();\n            canvas.drawCircle(cx, cy, r, fillPaint);\n            canvas.drawCircle(cx, cy, r, ringPaint);\n\n            // Top recording status dot (or tiny pause bars when paused)\n            if (paused) {\n                float bw = r * 0.12f;\n                float bh = r * 0.30f;\n                float topY = cy - r * 0.56f;\n                canvas.drawRoundRect(new RectF(cx - bw * 1.6f, topY, cx - bw * 0.4f, topY + bh), 2f, 2f, dotPaint);\n                canvas.drawRoundRect(new RectF(cx + bw * 0.4f, topY, cx + bw * 1.6f, topY + bh), 2f, 2f, dotPaint);\n            } else {\n                canvas.drawCircle(cx, cy - r * 0.42f, r * 0.14f, dotPaint);\n            }\n\n            Paint.FontMetrics fm = textPaint.getFontMetrics();\n            float textY = cy + r * 0.28f - (fm.ascent + fm.descent) / 2f;\n            canvas.drawText(timeText, cx, textY, textPaint);\n        }\n    }\n\n    // ================= CUSTOM VECTOR RADIAL BUTTONS (CRISP XRECORDER ICONS) =================\n    private static class VectorCircleButton extends View {\n        static final int ICON_PAUSE = 1;\n        static final int ICON_PLAY = 2;\n        static final int ICON_STOP = 3;\n        static final int ICON_BRUSH = 4;\n        static final int ICON_SETTINGS = 5;\n\n        private final int iconType;\n        private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint iconPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n\n        VectorCircleButton(Context ctx, int type) {\n            super(ctx);\n            this.iconType = type;\n            float d = ctx.getResources().getDisplayMetrics().density;\n\n            bgPaint.setStyle(Paint.Style.FILL);\n            strokePaint.setStyle(Paint.Style.STROKE);\n            strokePaint.setStrokeWidth(d * 1.8f);\n            iconPaint.setColor(Color.WHITE);\n            iconPaint.setStyle(Paint.Style.FILL);\n\n            if (type == ICON_STOP) {\n                bgPaint.setColor(Color.parseColor(\"#EF4444\"));\n                strokePaint.setColor(Color.parseColor(\"#FCA5A5\"));\n            } else if (type == ICON_PAUSE) {\n                bgPaint.setColor(Color.parseColor(\"#EB0F172A\"));\n                strokePaint.setColor(Color.parseColor(\"#F59E0B\"));\n                iconPaint.setColor(Color.parseColor(\"#FBBF24\"));\n            } else if (type == ICON_PLAY) {\n                bgPaint.setColor(Color.parseColor(\"#EB0F172A\"));\n                strokePaint.setColor(Color.parseColor(\"#10B981\"));\n                iconPaint.setColor(Color.parseColor(\"#34D399\"));\n            } else if (type == ICON_BRUSH) {\n                bgPaint.setColor(Color.parseColor(\"#EB0F172A\"));\n                strokePaint.setColor(Color.parseColor(\"#00F3FF\"));\n                iconPaint.setColor(Color.parseColor(\"#00F3FF\"));\n            } else {\n                bgPaint.setColor(Color.parseColor(\"#EB0F172A\"));\n                strokePaint.setColor(Color.parseColor(\"#94A3B8\"));\n                iconPaint.setColor(Color.parseColor(\"#E2E8F0\"));\n            }\n        }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float cx = getWidth() / 2f;\n            float cy = getHeight() / 2f;\n            float r = Math.min(cx, cy) - strokePaint.getStrokeWidth();\n            c.drawCircle(cx, cy, r, bgPaint);\n            c.drawCircle(cx, cy, r, strokePaint);\n\n            float u = r * 0.45f;\n            if (iconType == ICON_PAUSE) {\n                float bw = u * 0.48f;\n                float gap = u * 0.24f;\n                c.drawRoundRect(new RectF(cx - gap - bw, cy - u, cx - gap, cy + u), 4f, 4f, iconPaint);\n                c.drawRoundRect(new RectF(cx + gap, cy - u, cx + gap + bw, cy + u), 4f, 4f, iconPaint);\n            } else if (iconType == ICON_PLAY) {\n                Path p = new Path();\n                p.moveTo(cx - u * 0.65f, cy - u);\n                p.lineTo(cx + u * 1.05f, cy);\n                p.lineTo(cx - u * 0.65f, cy + u);\n                p.close();\n                c.drawPath(p, iconPaint);\n            } else if (iconType == ICON_STOP) {\n                float s = u * 0.88f;\n                c.drawRoundRect(new RectF(cx - s, cy - s, cx + s, cy + s), 5f, 5f, iconPaint);\n            } else if (iconType == ICON_BRUSH) {\n                Paint bp = new Paint(iconPaint);\n                bp.setStyle(Paint.Style.STROKE);\n                bp.setStrokeWidth(r * 0.18f);\n                bp.setStrokeCap(Paint.Cap.ROUND);\n                c.drawLine(cx - u * 0.75f, cy + u * 0.75f, cx + u * 0.75f, cy - u * 0.75f, bp);\n                c.drawCircle(cx - u * 0.82f, cy + u * 0.82f, r * 0.13f, iconPaint);\n            } else if (iconType == ICON_SETTINGS) {\n                Paint gp = new Paint(iconPaint);\n                gp.setStyle(Paint.Style.STROKE);\n                gp.setStrokeWidth(r * 0.15f);\n                c.drawCircle(cx, cy, u * 0.62f, gp);\n                for (int i = 0; i < 6; i++) {\n                    double a = Math.toRadians(i * 60);\n                    float x1 = cx + (float) (u * 0.65f * Math.cos(a));\n                    float y1 = cy + (float) (u * 0.65f * Math.sin(a));\n                    float x2 = cx + (float) (u * 1.05f * Math.cos(a));\n                    float y2 = cy + (float) (u * 1.05f * Math.sin(a));\n                    gp.setStrokeCap(Paint.Cap.ROUND);\n                    c.drawLine(x1, y1, x2, y2, gp);\n                }\n            }\n        }\n    }\n\n    private static class BrushCanvasView extends View {\n        private static class Stroke {\n            final Path path;\n            final Paint paint;\n            Stroke(Path p, Paint pt) { path = p; paint = pt; }\n        }\n\n        private final List<Stroke> strokes = new ArrayList<>();\n        private Path activePath;\n        private int activeColor = Color.parseColor(\"#FF3B6B\");\n\n        BrushCanvasView(Context ctx) {\n            super(ctx);\n            setBackgroundColor(Color.TRANSPARENT);\n        }\n\n        void setBrushColor(int c) { activeColor = c; }\n        void undo() { if (!strokes.isEmpty()) { strokes.remove(strokes.size() - 1); invalidate(); } }\n        void clearAll() { strokes.clear(); invalidate(); }\n\n        @Override\n        protected void onDraw(Canvas canvas) {\n            super.onDraw(canvas);\n            for (Stroke s : strokes) canvas.drawPath(s.path, s.paint);\n        }\n\n        @Override\n        public boolean onTouchEvent(MotionEvent ev) {\n            float x = ev.getX(), y = ev.getY();\n            switch (ev.getAction()) {\n                case MotionEvent.ACTION_DOWN:\n                    activePath = new Path();\n                    activePath.moveTo(x, y);\n                    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);\n                    p.setColor(activeColor);\n                    p.setStyle(Paint.Style.STROKE);\n                    p.setStrokeWidth(10f);\n                    p.setStrokeCap(Paint.Cap.ROUND);\n                    p.setStrokeJoin(Paint.Join.ROUND);\n                    strokes.add(new Stroke(activePath, p));\n                    invalidate();\n                    return true;\n                case MotionEvent.ACTION_MOVE:\n                    if (activePath != null) { activePath.lineTo(x, y); invalidate(); }\n                    return true;\n                case MotionEvent.ACTION_UP:\n                    activePath = null;\n                    return true;\n            }\n            return false;\n        }\n    }\n}\n";
fs.writeFileSync('android-build/app/src/main/java/com/azcarromstore/app/ScreenRecordService.java', SCREEN_RECORD_SERVICE_SRC, 'utf8');
// AZ_SCREEN_RECORDER_SERVICE_WRITE_END

console.log('Generated Android project successfully for v' + versionName + ' (' + versionCode + ')');
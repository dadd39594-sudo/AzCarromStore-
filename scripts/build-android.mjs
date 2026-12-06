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
            d.put("audio", "mic");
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
            wantsMic = "mic".equalsIgnoreCase(new JSONObject(loadRecPrefsJson()).optString("audio", "mic"));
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
const SCREEN_RECORD_SERVICE_SRC = "package com.azcarromstore.app;\n\nimport android.Manifest;\nimport android.app.Notification;\nimport android.app.NotificationChannel;\nimport android.app.NotificationManager;\nimport android.app.PendingIntent;\nimport android.app.Service;\nimport android.content.ContentResolver;\nimport android.content.ContentValues;\nimport android.content.Context;\nimport android.content.Intent;\nimport android.content.pm.ApplicationInfo;\nimport android.content.pm.PackageManager;\nimport android.content.pm.ServiceInfo;\nimport android.graphics.Canvas;\nimport android.graphics.Color;\nimport android.graphics.Paint;\nimport android.graphics.Path;\nimport android.graphics.PixelFormat;\nimport android.graphics.Typeface;\nimport android.graphics.drawable.GradientDrawable;\nimport android.hardware.display.DisplayManager;\nimport android.hardware.display.VirtualDisplay;\nimport android.media.MediaRecorder;\nimport android.media.MediaScannerConnection;\nimport android.media.projection.MediaProjection;\nimport android.media.projection.MediaProjectionManager;\nimport android.net.Uri;\nimport android.os.Build;\nimport android.os.Environment;\nimport android.os.Handler;\nimport android.os.IBinder;\nimport android.os.Looper;\nimport android.provider.MediaStore;\nimport android.provider.Settings;\nimport android.util.DisplayMetrics;\nimport android.util.TypedValue;\nimport android.view.Gravity;\nimport android.view.MotionEvent;\nimport android.view.View;\nimport android.view.ViewGroup;\nimport android.view.WindowManager;\nimport android.widget.FrameLayout;\nimport android.widget.LinearLayout;\nimport android.widget.TextView;\nimport android.widget.Toast;\nimport java.io.File;\nimport java.io.FileInputStream;\nimport java.io.FileOutputStream;\nimport java.io.InputStream;\nimport java.io.OutputStream;\nimport java.text.SimpleDateFormat;\nimport java.util.ArrayList;\nimport java.util.Date;\nimport java.util.List;\nimport java.util.Locale;\nimport java.util.Set;\nimport org.json.JSONArray;\nimport org.json.JSONObject;\n\npublic class ScreenRecordService extends Service {\n    public static final String ACTION_START = \"com.azcarromstore.app.REC_START\";\n    public static final String ACTION_STOP = \"com.azcarromstore.app.REC_STOP\";\n    private static final String REC_CHANNEL_ID = \"az_carrom_recorder_ch\";\n    private static final int REC_NOTIF_ID = 7071;\n\n    public static volatile boolean isRunning = false;\n\n    private final Handler handler = new Handler(Looper.getMainLooper());\n    private MediaProjection mediaProjection;\n    private VirtualDisplay virtualDisplay;\n    private MediaRecorder mediaRecorder;\n    private WindowManager windowManager;\n\n    private LinearLayout floatingRoot;\n    private TextView bubbleTimerView;\n    private LinearLayout expandedToolsBar;\n    private TextView pauseResumeBtn;\n    private TextView countdownView;\n\n    private FrameLayout brushRoot;\n    private BrushCanvasView brushCanvas;\n\n    private File tempOutputFile;\n    private String finalFileName = \"AZCarrom_Match.mp4\";\n    private String matchCode = \"ARENA\";\n    private String tourneyId = \"\";\n    private int roundIdx = 0;\n    private int matchIdx = 0;\n    private boolean isTestMode = false;\n\n    private String resPref = \"1080p\";\n    private int fpsPref = 60;\n    private String bitratePref = \"auto\";\n    private String audioPref = \"mic\";\n    private String storagePref = \"internal\";\n    private int countdownPref = 3;\n    private boolean autoLaunchGame = true;\n\n    private boolean isPaused = false;\n    private boolean isFinalizing = false;\n    private long startWallMs = 0L;\n    private long pauseStartMs = 0L;\n    private long totalPausedMs = 0L;\n    private int pauseCount = 0;\n    private int actualShortSide = 1080;\n    private final List<String> detectedFlags = new ArrayList<>();\n\n    private final Runnable timerRunnable = new Runnable() {\n        @Override\n        public void run() {\n            if (!isRunning) return;\n            long elapsedSec = getElapsedRecordingSeconds();\n            String fmt = String.format(Locale.US, \"%02d:%02d\", elapsedSec / 60, elapsedSec % 60);\n            if (bubbleTimerView != null) {\n                bubbleTimerView.setText((isPaused ? \"\u23f8 \" : \"\ud83d\udd34 \") + fmt);\n            }\n            handler.postDelayed(this, 500);\n        }\n    };\n\n    @Override\n    public IBinder onBind(Intent intent) {\n        return null;\n    }\n\n    @Override\n    public void onCreate() {\n        super.onCreate();\n        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);\n        createRecChannel();\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    @Override\n    public int onStartCommand(Intent intent, int flags, int startId) {\n        if (intent == null) {\n            stopSelf();\n            return START_NOT_STICKY;\n        }\n\n        String action = intent.getAction();\n        if (ACTION_STOP.equals(action)) {\n            stopAndFinalize(true);\n            return START_NOT_STICKY;\n        }\n\n        if (ACTION_START.equals(action)) {\n            if (isRunning) {\n                Toast.makeText(this, \"Recorder is already running\", Toast.LENGTH_SHORT).show();\n                return START_NOT_STICKY;\n            }\n\n            Notification notif = buildRecNotification(\"AZ Fair-Play Recorder Active\", \"Tap Stop to save video to Gallery\");\n            if (Build.VERSION.SDK_INT >= 29) {\n                startForeground(REC_NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);\n            } else {\n                startForeground(REC_NOTIF_ID, notif);\n            }\n\n            int resultCode = intent.getIntExtra(\"resultCode\", 0);\n            Intent resultData = intent.getParcelableExtra(\"resultData\");\n            matchCode = safeStr(intent.getStringExtra(\"matchCode\"), \"ARENA\");\n            tourneyId = safeStr(intent.getStringExtra(\"tourneyId\"), \"\");\n            roundIdx = intent.getIntExtra(\"rIdx\", 0);\n            matchIdx = intent.getIntExtra(\"mIdx\", 0);\n            isTestMode = intent.getBooleanExtra(\"isTestMode\", false);\n            parseSettings(intent.getStringExtra(\"settingsJson\"));\n\n            if (resultData == null) {\n                Toast.makeText(this, \"Screen capture permission missing\", Toast.LENGTH_SHORT).show();\n                stopSelf();\n                return START_NOT_STICKY;\n            }\n\n            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);\n            if (mpm == null) {\n                stopSelf();\n                return START_NOT_STICKY;\n            }\n\n            mediaProjection = mpm.getMediaProjection(resultCode, resultData);\n            if (mediaProjection == null) {\n                Toast.makeText(this, \"Could not start screen projection\", Toast.LENGTH_SHORT).show();\n                stopSelf();\n                return START_NOT_STICKY;\n            }\n\n            mediaProjection.registerCallback(new MediaProjection.Callback() {\n                @Override\n                public void onStop() {\n                    handler.post(() -> stopAndFinalize(false));\n                }\n            }, handler);\n\n            scanInstalledCheatToolsAsync();\n\n            if (autoLaunchGame) {\n                launchCarromOrHome();\n            }\n\n            if (countdownPref > 0 && canDrawOverlay()) {\n                runCountdownThenRecord(countdownPref);\n            } else {\n                handler.postDelayed(this::startRecordingSession, 450);\n            }\n        }\n\n        return START_NOT_STICKY;\n    }\n\n    private void parseSettings(String json) {\n        if (json == null || json.trim().isEmpty()) return;\n        try {\n            JSONObject o = new JSONObject(json);\n            resPref = o.optString(\"resolution\", \"1080p\").toLowerCase(Locale.US);\n            fpsPref = o.optInt(\"fps\", 60);\n            bitratePref = o.optString(\"bitrate\", \"auto\").toLowerCase(Locale.US);\n            audioPref = o.optString(\"audio\", \"mic\").toLowerCase(Locale.US);\n            storagePref = o.optString(\"storage\", \"internal\").toLowerCase(Locale.US);\n            countdownPref = o.optInt(\"countdown\", 3);\n            autoLaunchGame = o.optBoolean(\"autoLaunch\", true);\n        } catch (Exception ignored) {}\n    }\n\n    private void scanInstalledCheatToolsAsync() {\n        detectedFlags.clear();\n        new Thread(() -> {\n            try {\n                PackageManager pm = getPackageManager();\n                List<ApplicationInfo> apps = pm.getInstalledApplications(0);\n                String[] badWords = new String[]{\n                    \"aimpool\", \"bitaim\", \"sharkaim\", \"aimking\", \"lulubox\",\n                    \"carromhack\", \"autopool\", \"parallel.intl\", \"virtualxposed\",\n                    \"gameguardian\", \"dualspace\", \"carrommod\"\n                };\n                for (ApplicationInfo ai : apps) {\n                    String pkg = ai.packageName != null ? ai.packageName.toLowerCase(Locale.US) : \"\";\n                    if (pkg.equals(getPackageName()) || pkg.equals(\"com.miniclip.carrom\")) continue;\n                    for (String bw : badWords) {\n                        if (pkg.contains(bw)) {\n                            synchronized (detectedFlags) {\n                                detectedFlags.add(\"Tool detected: \" + bw);\n                            }\n                            break;\n                        }\n                    }\n                }\n            } catch (Exception ignored) {}\n        }).start();\n    }\n\n    private void launchCarromOrHome() {\n        try {\n            Intent launch = getPackageManager().getLaunchIntentForPackage(\"com.miniclip.carrom\");\n            if (launch != null) {\n                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n                startActivity(launch);\n                return;\n            }\n        } catch (Exception ignored) {}\n        try {\n            Intent home = new Intent(Intent.ACTION_MAIN);\n            home.addCategory(Intent.CATEGORY_HOME);\n            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n            startActivity(home);\n        } catch (Exception ignored) {}\n    }\n\n    private void runCountdownThenRecord(int seconds) {\n        if (!canDrawOverlay() || windowManager == null) {\n            startRecordingSession();\n            return;\n        }\n        countdownView = new TextView(this);\n        countdownView.setText(String.valueOf(seconds));\n        countdownView.setTextColor(Color.WHITE);\n        countdownView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 52);\n        countdownView.setTypeface(Typeface.DEFAULT_BOLD);\n        countdownView.setGravity(Gravity.CENTER);\n        GradientDrawable bg = new GradientDrawable();\n        bg.setColor(Color.parseColor(\"#CC0B1020\"));\n        bg.setShape(GradientDrawable.OVAL);\n        bg.setStroke(dp(3), Color.parseColor(\"#00F3FF\"));\n        countdownView.setBackground(bg);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            dp(116), dp(116),\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,\n            PixelFormat.TRANSLUCENT\n        );\n        lp.gravity = Gravity.CENTER;\n        try {\n            windowManager.addView(countdownView, lp);\n        } catch (Exception e) {\n            countdownView = null;\n            startRecordingSession();\n            return;\n        }\n\n        final int[] left = new int[]{ seconds };\n        Runnable tick = new Runnable() {\n            @Override\n            public void run() {\n                left[0] -= 1;\n                if (left[0] > 0) {\n                    if (countdownView != null) countdownView.setText(String.valueOf(left[0]));\n                    handler.postDelayed(this, 900);\n                } else {\n                    removeCountdownView();\n                    startRecordingSession();\n                }\n            }\n        };\n        handler.postDelayed(tick, 900);\n    }\n\n    private void removeCountdownView() {\n        if (countdownView != null && windowManager != null) {\n            try { windowManager.removeView(countdownView); } catch (Exception ignored) {}\n            countdownView = null;\n        }\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private void startRecordingSession() {\n        if (mediaProjection == null || isRunning) return;\n\n        String stamp = new SimpleDateFormat(\"yyyyMMdd_HHmmss\", Locale.US).format(new Date());\n        finalFileName = \"AZCarrom_\" + matchCode.replaceAll(\"[^A-Za-z0-9_-]\", \"\") + \"_\" + stamp + \".mp4\";\n        tempOutputFile = new File(getCacheDir(), finalFileName);\n        if (tempOutputFile.exists()) tempOutputFile.delete();\n\n        int reqShort = 1080;\n        if (\"8k\".equals(resPref)) reqShort = 4320;\n        else if (\"4k\".equals(resPref)) reqShort = 2160;\n        else if (\"2k\".equals(resPref)) reqShort = 1440;\n        else if (\"720p\".equals(resPref)) reqShort = 720;\n\n        int[] baseLadder = new int[]{ reqShort, 2160, 1440, 1080, 720 };\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int devW = Math.max(360, dm.widthPixels);\n        int devH = Math.max(360, dm.heightPixels);\n        int dpi = dm.densityDpi;\n        boolean portrait = devH >= devW;\n        double ratio = (double) Math.max(devW, devH) / (double) Math.min(devW, devH);\n\n        boolean allowAudio = \"mic\".equals(audioPref) &&\n            checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;\n\n        boolean started = false;\n        int lastTried = -1;\n        for (int candidate : baseLadder) {\n            if (candidate > reqShort || candidate == lastTried) continue;\n            lastTried = candidate;\n\n            int shortSide = round16(candidate);\n            int longSide = round16((int) Math.round(shortSide * ratio));\n            int recW = portrait ? shortSide : longSide;\n            int recH = portrait ? longSide : shortSide;\n            int bitRate = computeBitrate(shortSide);\n            int useFps = (fpsPref >= 60 && shortSide <= 2160) ? 60 : 30;\n\n            if (tryStartRecorder(recW, recH, dpi, bitRate, useFps, allowAudio)) {\n                actualShortSide = shortSide;\n                started = true;\n                break;\n            }\n        }\n\n        if (!started) {\n            Toast.makeText(this, \"Could not start screen recorder on this device.\", Toast.LENGTH_LONG).show();\n            MainActivity.notifyJsRecorderState(false, \"Recorder failed to initialize\");\n            stopSelf();\n            return;\n        }\n\n        isRunning = true;\n        isPaused = false;\n        isFinalizing = false;\n        startWallMs = System.currentTimeMillis();\n        totalPausedMs = 0L;\n        pauseCount = 0;\n\n        if (canDrawOverlay()) {\n            showFloatingController();\n        }\n        handler.post(timerRunnable);\n\n        String qLabel = actualShortSide >= 4000 ? \"8K\" : actualShortSide >= 2000 ? \"4K\" : actualShortSide >= 1400 ? \"2K\" : (actualShortSide + \"p\");\n        Toast.makeText(this, \"\ud83c\udfac Recording Started (\" + qLabel + \")\", Toast.LENGTH_SHORT).show();\n        MainActivity.notifyJsRecorderState(true, \"Recording (\" + qLabel + \") \u2022 Saved locally on stop\");\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private boolean tryStartRecorder(int w, int h, int dpi, int bitRate, int fps, boolean withAudio) {\n        try {\n            mediaRecorder = (Build.VERSION.SDK_INT >= 31) ? new MediaRecorder(this) : new MediaRecorder();\n            if (withAudio) {\n                mediaRecorder.setAudioSource(MediaRecorder.AudioSource.MIC);\n            }\n            mediaRecorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);\n            mediaRecorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);\n            mediaRecorder.setOutputFile(tempOutputFile.getAbsolutePath());\n            mediaRecorder.setVideoSize(w, h);\n            mediaRecorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);\n            if (withAudio) {\n                mediaRecorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);\n                mediaRecorder.setAudioEncodingBitRate(128000);\n                mediaRecorder.setAudioSamplingRate(44100);\n            }\n            mediaRecorder.setVideoEncodingBitRate(bitRate);\n            mediaRecorder.setVideoFrameRate(fps);\n            mediaRecorder.prepare();\n\n            virtualDisplay = mediaProjection.createVirtualDisplay(\n                \"AZCarromRecorder\",\n                w, h, dpi,\n                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,\n                mediaRecorder.getSurface(),\n                null, null\n            );\n            mediaRecorder.start();\n            return true;\n        } catch (Exception e) {\n            releaseRecorderOnly();\n            return false;\n        }\n    }\n\n    private int computeBitrate(int shortSide) {\n        if (\"12\".equals(bitratePref)) return 12_000_000;\n        if (\"24\".equals(bitratePref)) return 24_000_000;\n        if (\"40\".equals(bitratePref)) return 40_000_000;\n        if (shortSide >= 4000) return 52_000_000;\n        if (shortSide >= 2000) return 32_000_000;\n        if (shortSide >= 1400) return 20_000_000;\n        if (shortSide >= 1000) return 14_000_000;\n        return 8_000_000;\n    }\n\n    private int round16(int val) {\n        return Math.max(320, ((val + 8) / 16) * 16);\n    }\n\n    private void showFloatingController() {\n        if (windowManager == null) return;\n        removeFloatingController();\n\n        floatingRoot = new LinearLayout(this);\n        floatingRoot.setOrientation(LinearLayout.HORIZONTAL);\n        floatingRoot.setGravity(Gravity.CENTER_VERTICAL);\n\n        bubbleTimerView = new TextView(this);\n        bubbleTimerView.setText(\"\ud83d\udd34 00:00\");\n        bubbleTimerView.setTextColor(Color.WHITE);\n        bubbleTimerView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);\n        bubbleTimerView.setTypeface(Typeface.DEFAULT_BOLD);\n        bubbleTimerView.setPadding(dp(11), dp(8), dp(11), dp(8));\n        GradientDrawable bubbleBg = new GradientDrawable();\n        bubbleBg.setColor(Color.parseColor(\"#E60F172A\"));\n        bubbleBg.setCornerRadius(dp(99));\n        bubbleBg.setStroke(dp(1), Color.parseColor(\"#00F3FF\"));\n        bubbleTimerView.setBackground(bubbleBg);\n        floatingRoot.addView(bubbleTimerView);\n\n        expandedToolsBar = new LinearLayout(this);\n        expandedToolsBar.setOrientation(LinearLayout.HORIZONTAL);\n        expandedToolsBar.setGravity(Gravity.CENTER_VERTICAL);\n        expandedToolsBar.setPadding(dp(6), dp(4), dp(6), dp(4));\n        expandedToolsBar.setVisibility(View.GONE);\n        GradientDrawable barBg = new GradientDrawable();\n        barBg.setColor(Color.parseColor(\"#EE0F172A\"));\n        barBg.setCornerRadius(dp(99));\n        barBg.setStroke(dp(1), Color.parseColor(\"#38BDF8\"));\n        expandedToolsBar.setBackground(barBg);\n\n        LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        barLp.leftMargin = dp(6);\n\n        pauseResumeBtn = makeFloatToolBtn(\"\u23f8\", \"#F59E0B\", v -> togglePauseResume());\n        TextView stopBtn = makeFloatToolBtn(\"\u23f9\", \"#EF4444\", v -> stopAndFinalize(true));\n        TextView brushBtn = makeFloatToolBtn(\"\ud83d\udd8c\ufe0f\", \"#00F3FF\", v -> {\n            expandedToolsBar.setVisibility(View.GONE);\n            openBrushOverlay();\n        });\n        TextView hideBtn = makeFloatToolBtn(\"\u2715\", \"#64748B\", v -> expandedToolsBar.setVisibility(View.GONE));\n\n        expandedToolsBar.addView(pauseResumeBtn);\n        expandedToolsBar.addView(stopBtn);\n        expandedToolsBar.addView(brushBtn);\n        expandedToolsBar.addView(hideBtn);\n        floatingRoot.addView(expandedToolsBar, barLp);\n\n        final WindowManager.LayoutParams params = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT,\n            ViewGroup.LayoutParams.WRAP_CONTENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        params.gravity = Gravity.TOP | Gravity.START;\n        params.x = dp(12);\n        params.y = dp(110);\n\n        bubbleTimerView.setOnTouchListener(new View.OnTouchListener() {\n            private int initialX, initialY;\n            private float downX, downY;\n            private boolean dragged;\n\n            @Override\n            public boolean onTouch(View v, MotionEvent ev) {\n                switch (ev.getAction()) {\n                    case MotionEvent.ACTION_DOWN:\n                        initialX = params.x;\n                        initialY = params.y;\n                        downX = ev.getRawX();\n                        downY = ev.getRawY();\n                        dragged = false;\n                        return true;\n                    case MotionEvent.ACTION_MOVE:\n                        int dx = (int) (ev.getRawX() - downX);\n                        int dy = (int) (ev.getRawY() - downY);\n                        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) dragged = true;\n                        params.x = initialX + dx;\n                        params.y = initialY + dy;\n                        try { windowManager.updateViewLayout(floatingRoot, params); } catch (Exception ignored) {}\n                        return true;\n                    case MotionEvent.ACTION_UP:\n                        if (!dragged && expandedToolsBar != null) {\n                            expandedToolsBar.setVisibility(\n                                expandedToolsBar.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE\n                            );\n                        }\n                        return true;\n                }\n                return false;\n            }\n        });\n\n        try {\n            windowManager.addView(floatingRoot, params);\n        } catch (Exception ignored) {}\n    }\n\n    private TextView makeFloatToolBtn(String label, String strokeHex, View.OnClickListener listener) {\n        TextView tv = new TextView(this);\n        tv.setText(label);\n        tv.setTextColor(Color.WHITE);\n        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);\n        tv.setGravity(Gravity.CENTER);\n        GradientDrawable bg = new GradientDrawable();\n        bg.setColor(Color.parseColor(\"#1E293B\"));\n        bg.setShape(GradientDrawable.OVAL);\n        bg.setStroke(dp(1), Color.parseColor(strokeHex));\n        tv.setBackground(bg);\n        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(34), dp(34));\n        lp.leftMargin = dp(4);\n        lp.rightMargin = dp(4);\n        tv.setLayoutParams(lp);\n        tv.setOnClickListener(listener);\n        return tv;\n    }\n\n    private void togglePauseResume() {\n        if (!isRunning || mediaRecorder == null) return;\n        if (Build.VERSION.SDK_INT < 24) {\n            Toast.makeText(this, \"Pause requires Android 7+\", Toast.LENGTH_SHORT).show();\n            return;\n        }\n        try {\n            if (!isPaused) {\n                mediaRecorder.pause();\n                isPaused = true;\n                pauseStartMs = System.currentTimeMillis();\n                pauseCount++;\n                if (pauseResumeBtn != null) pauseResumeBtn.setText(\"\u25b6\");\n            } else {\n                mediaRecorder.resume();\n                isPaused = false;\n                if (pauseStartMs > 0) {\n                    totalPausedMs += (System.currentTimeMillis() - pauseStartMs);\n                    pauseStartMs = 0L;\n                }\n                if (pauseResumeBtn != null) pauseResumeBtn.setText(\"\u23f8\");\n            }\n        } catch (Exception ignored) {}\n    }\n\n    private void openBrushOverlay() {\n        if (!canDrawOverlay() || windowManager == null) return;\n        closeBrushOverlay();\n\n        brushRoot = new FrameLayout(this);\n        brushCanvas = new BrushCanvasView(this);\n        brushRoot.addView(brushCanvas, new FrameLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT\n        ));\n\n        LinearLayout palette = new LinearLayout(this);\n        palette.setOrientation(LinearLayout.HORIZONTAL);\n        palette.setGravity(Gravity.CENTER);\n        palette.setPadding(dp(10), dp(8), dp(10), dp(8));\n        GradientDrawable pBg = new GradientDrawable();\n        pBg.setColor(Color.parseColor(\"#EE0B1020\"));\n        pBg.setCornerRadius(dp(99));\n        pBg.setStroke(dp(1), Color.parseColor(\"#00F3FF\"));\n        palette.setBackground(pBg);\n\n        int[] colors = new int[]{\n            Color.parseColor(\"#FF3B6B\"),\n            Color.parseColor(\"#00F3FF\"),\n            Color.parseColor(\"#FBBF24\"),\n            Color.parseColor(\"#10B981\"),\n            Color.WHITE\n        };\n        for (int col : colors) {\n            View dot = new View(this);\n            GradientDrawable dbg = new GradientDrawable();\n            dbg.setShape(GradientDrawable.OVAL);\n            dbg.setColor(col);\n            dbg.setStroke(dp(2), Color.parseColor(\"#334155\"));\n            dot.setBackground(dbg);\n            LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(dp(26), dp(26));\n            dlp.leftMargin = dp(4);\n            dlp.rightMargin = dp(4);\n            dot.setLayoutParams(dlp);\n            dot.setOnClickListener(v -> brushCanvas.setBrushColor(col));\n            palette.addView(dot);\n        }\n\n        palette.addView(makeFloatToolBtn(\"\u21a9\", \"#94A3B8\", v -> brushCanvas.undo()));\n        palette.addView(makeFloatToolBtn(\"\ud83d\uddd1\", \"#F59E0B\", v -> brushCanvas.clearAll()));\n        palette.addView(makeFloatToolBtn(\"\u2715\", \"#EF4444\", v -> closeBrushOverlay()));\n\n        FrameLayout.LayoutParams palLp = new FrameLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,\n            Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL\n        );\n        palLp.bottomMargin = dp(42);\n        brushRoot.addView(palette, palLp);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        try {\n            windowManager.addView(brushRoot, lp);\n        } catch (Exception ignored) {}\n    }\n\n    private void closeBrushOverlay() {\n        if (brushRoot != null && windowManager != null) {\n            try { windowManager.removeView(brushRoot); } catch (Exception ignored) {}\n            brushRoot = null;\n            brushCanvas = null;\n        }\n    }\n\n    private void removeFloatingController() {\n        if (floatingRoot != null && windowManager != null) {\n            try { windowManager.removeView(floatingRoot); } catch (Exception ignored) {}\n            floatingRoot = null;\n            bubbleTimerView = null;\n            expandedToolsBar = null;\n            pauseResumeBtn = null;\n        }\n    }\n\n    private long getElapsedRecordingSeconds() {\n        if (startWallMs <= 0L) return 0L;\n        long now = isPaused && pauseStartMs > 0 ? pauseStartMs : System.currentTimeMillis();\n        return Math.max(0L, (now - startWallMs - totalPausedMs) / 1000L);\n    }\n\n    private void stopAndFinalize(boolean reopenApp) {\n        if (isFinalizing) return;\n        isFinalizing = true;\n        isRunning = false;\n        handler.removeCallbacks(timerRunnable);\n        removeCountdownView();\n        closeBrushOverlay();\n        removeFloatingController();\n\n        final long durationSec = getElapsedRecordingSeconds();\n\n        try {\n            if (mediaRecorder != null) {\n                mediaRecorder.stop();\n            }\n        } catch (Exception ignored) {}\n        releaseRecorderOnly();\n        if (mediaProjection != null) {\n            try { mediaProjection.stop(); } catch (Exception ignored) {}\n            mediaProjection = null;\n        }\n\n        final File recordedTmp = tempOutputFile;\n        new Thread(() -> {\n            String savedLoc = saveVideoToGalleryOrSd(recordedTmp, finalFileName, storagePref);\n            String reportJson = buildAntiCheatReportJson(durationSec, savedLoc);\n            handler.post(() -> {\n                Toast.makeText(ScreenRecordService.this, \"\u2705 Saved: \" + savedLoc, Toast.LENGTH_LONG).show();\n                MainActivity.notifyJsRecorderState(false, \"Saved to \" + savedLoc);\n                if (!isTestMode && tourneyId != null && !tourneyId.isEmpty()) {\n                    MainActivity.notifyJsFairPlayReport(reportJson);\n                }\n                if (reopenApp) {\n                    try {\n                        Intent back = new Intent(ScreenRecordService.this, MainActivity.class);\n                        back.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);\n                        back.putExtra(\"open_route\", \"earn.html\");\n                        startActivity(back);\n                    } catch (Exception ignored) {}\n                }\n                stopForeground(true);\n                stopSelf();\n            });\n        }).start();\n    }\n\n    private String saveVideoToGalleryOrSd(File srcFile, String displayName, String pref) {\n        if (srcFile == null || !srcFile.exists() || srcFile.length() < 1024L) {\n            return \"Recording too short\";\n        }\n\n        // 1. Try SD Card if selected\n        if (\"sd\".equals(pref)) {\n            if (Build.VERSION.SDK_INT >= 29) {\n                try {\n                    Set<String> vols = MediaStore.getExternalVolumeNames(this);\n                    for (String vol : vols) {\n                        if (!MediaStore.VOLUME_EXTERNAL_PRIMARY.equals(vol)) {\n                            Uri col = MediaStore.Video.Media.getContentUri(vol);\n                            if (insertIntoMediaStore(srcFile, displayName, col)) {\n                                srcFile.delete();\n                                return \"SD Card/Movies/AZCarromArena/\" + displayName;\n                            }\n                        }\n                    }\n                } catch (Exception ignored) {}\n            }\n            try {\n                File[] dirs = getExternalFilesDirs(Environment.DIRECTORY_MOVIES);\n                if (dirs != null && dirs.length > 1 && dirs[1] != null) {\n                    File sdDir = new File(dirs[1], \"AZCarromArena\");\n                    if (!sdDir.exists()) sdDir.mkdirs();\n                    File dest = new File(sdDir, displayName);\n                    copyFile(srcFile, dest);\n                    MediaScannerConnection.scanFile(this, new String[]{ dest.getAbsolutePath() }, new String[]{ \"video/mp4\" }, null);\n                    srcFile.delete();\n                    return \"SD Card/Movies/AZCarromArena/\" + displayName;\n                }\n            } catch (Exception ignored) {}\n        }\n\n        // 2. Internal Storage Gallery (Android 10+ Scoped MediaStore)\n        if (Build.VERSION.SDK_INT >= 29) {\n            if (insertIntoMediaStore(srcFile, displayName, MediaStore.Video.Media.EXTERNAL_CONTENT_URI)) {\n                srcFile.delete();\n                return \"Gallery/Movies/AZCarromArena/\" + displayName;\n            }\n        }\n\n        // 3. Legacy Android 6-9 Fallback\n        try {\n            File pubDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), \"AZCarromArena\");\n            if (!pubDir.exists()) pubDir.mkdirs();\n            File dest = new File(pubDir, displayName);\n            copyFile(srcFile, dest);\n            MediaScannerConnection.scanFile(this, new String[]{ dest.getAbsolutePath() }, new String[]{ \"video/mp4\" }, null);\n            srcFile.delete();\n            return \"Gallery/Movies/AZCarromArena/\" + displayName;\n        } catch (Exception e) {\n            return \"App Storage/\" + displayName;\n        }\n    }\n\n    private boolean insertIntoMediaStore(File srcFile, String displayName, Uri collectionUri) {\n        try {\n            ContentResolver cr = getContentResolver();\n            ContentValues cv = new ContentValues();\n            cv.put(MediaStore.Video.Media.DISPLAY_NAME, displayName);\n            cv.put(MediaStore.Video.Media.MIME_TYPE, \"video/mp4\");\n            if (Build.VERSION.SDK_INT >= 29) {\n                cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + \"/AZCarromArena\");\n                cv.put(MediaStore.Video.Media.IS_PENDING, 1);\n            }\n            Uri itemUri = cr.insert(collectionUri, cv);\n            if (itemUri == null) return false;\n            try (InputStream in = new FileInputStream(srcFile);\n                 OutputStream out = cr.openOutputStream(itemUri)) {\n                if (out == null) return false;\n                byte[] buf = new byte[16384];\n                int n;\n                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);\n                out.flush();\n            }\n            if (Build.VERSION.SDK_INT >= 29) {\n                ContentValues done = new ContentValues();\n                done.put(MediaStore.Video.Media.IS_PENDING, 0);\n                cr.update(itemUri, done, null, null);\n            }\n            return true;\n        } catch (Exception e) {\n            return false;\n        }\n    }\n\n    private void copyFile(File src, File dst) throws Exception {\n        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {\n            byte[] buf = new byte[16384];\n            int n;\n            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);\n            out.flush();\n        }\n    }\n\n    private String buildAntiCheatReportJson(long durationSec, String savedLoc) {\n        try {\n            JSONObject obj = new JSONObject();\n            obj.put(\"tourneyId\", tourneyId);\n            obj.put(\"rIdx\", roundIdx);\n            obj.put(\"mIdx\", matchIdx);\n            obj.put(\"durationSec\", durationSec);\n            obj.put(\"switches\", pauseCount);\n            obj.put(\"savedFile\", savedLoc);\n            JSONArray flagsArr = new JSONArray();\n            synchronized (detectedFlags) {\n                for (String fl : detectedFlags) flagsArr.put(fl);\n            }\n            if (pauseCount > 2) flagsArr.put(\"Paused \" + pauseCount + \" times\");\n            obj.put(\"flags\", flagsArr);\n            obj.put(\"status\", flagsArr.length() == 0 ? \"fair\" : \"flagged\");\n            return obj.toString();\n        } catch (Exception e) {\n            return \"{}\";\n        }\n    }\n\n    private void releaseRecorderOnly() {\n        if (virtualDisplay != null) {\n            try { virtualDisplay.release(); } catch (Exception ignored) {}\n            virtualDisplay = null;\n        }\n        if (mediaRecorder != null) {\n            try { mediaRecorder.reset(); } catch (Exception ignored) {}\n            try { mediaRecorder.release(); } catch (Exception ignored) {}\n            mediaRecorder = null;\n        }\n    }\n\n    @Override\n    public void onDestroy() {\n        isRunning = false;\n        handler.removeCallbacks(timerRunnable);\n        removeCountdownView();\n        closeBrushOverlay();\n        removeFloatingController();\n        releaseRecorderOnly();\n        super.onDestroy();\n    }\n\n    private boolean canDrawOverlay() {\n        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private int getOverlayType() {\n        return (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)\n            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY\n            : WindowManager.LayoutParams.TYPE_PHONE;\n    }\n\n    private int dp(int v) {\n        return Math.round(v * getResources().getDisplayMetrics().density);\n    }\n\n    private String safeStr(String s, String def) {\n        return (s != null && !s.trim().isEmpty()) ? s.trim() : def;\n    }\n\n    private void createRecChannel() {\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {\n            NotificationChannel ch = new NotificationChannel(\n                REC_CHANNEL_ID, \"AZ Screen Recorder\", NotificationManager.IMPORTANCE_LOW\n            );\n            NotificationManager nm = getSystemService(NotificationManager.class);\n            if (nm != null) nm.createNotificationChannel(ch);\n        }\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private Notification buildRecNotification(String title, String body) {\n        Intent stopIntent = new Intent(this, ScreenRecordService.class);\n        stopIntent.setAction(ACTION_STOP);\n        PendingIntent stopPi = PendingIntent.getService(\n            this, 7072, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE\n        );\n        Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)\n            ? new Notification.Builder(this, REC_CHANNEL_ID)\n            : new Notification.Builder(this);\n        b.setSmallIcon(R.mipmap.ic_launcher)\n            .setContentTitle(title)\n            .setContentText(body)\n            .setOngoing(true)\n            .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, \"\u23f9 Stop & Save\", stopPi).build());\n        return b.build();\n    }\n\n    private static class BrushCanvasView extends View {\n        private static class Stroke {\n            final Path path;\n            final Paint paint;\n            Stroke(Path p, Paint pt) { path = p; paint = pt; }\n        }\n\n        private final List<Stroke> strokes = new ArrayList<>();\n        private Path activePath;\n        private int activeColor = Color.parseColor(\"#FF3B6B\");\n\n        BrushCanvasView(Context ctx) {\n            super(ctx);\n            setBackgroundColor(Color.TRANSPARENT);\n        }\n\n        void setBrushColor(int c) { activeColor = c; }\n\n        void undo() {\n            if (!strokes.isEmpty()) {\n                strokes.remove(strokes.size() - 1);\n                invalidate();\n            }\n        }\n\n        void clearAll() {\n            strokes.clear();\n            invalidate();\n        }\n\n        @Override\n        protected void onDraw(Canvas canvas) {\n            super.onDraw(canvas);\n            for (Stroke s : strokes) {\n                canvas.drawPath(s.path, s.paint);\n            }\n        }\n\n        @Override\n        public boolean onTouchEvent(MotionEvent ev) {\n            float x = ev.getX();\n            float y = ev.getY();\n            switch (ev.getAction()) {\n                case MotionEvent.ACTION_DOWN:\n                    activePath = new Path();\n                    activePath.moveTo(x, y);\n                    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);\n                    p.setColor(activeColor);\n                    p.setStyle(Paint.Style.STROKE);\n                    p.setStrokeWidth(10f);\n                    p.setStrokeCap(Paint.Cap.ROUND);\n                    p.setStrokeJoin(Paint.Join.ROUND);\n                    strokes.add(new Stroke(activePath, p));\n                    invalidate();\n                    return true;\n                case MotionEvent.ACTION_MOVE:\n                    if (activePath != null) {\n                        activePath.lineTo(x, y);\n                        invalidate();\n                    }\n                    return true;\n                case MotionEvent.ACTION_UP:\n                    activePath = null;\n                    return true;\n            }\n            return false;\n        }\n    }\n}\n";
fs.writeFileSync('android-build/app/src/main/java/com/azcarromstore/app/ScreenRecordService.java', SCREEN_RECORD_SERVICE_SRC, 'utf8');
// AZ_SCREEN_RECORDER_SERVICE_WRITE_END

console.log('Generated Android project successfully for v' + versionName + ' (' + versionCode + ')');
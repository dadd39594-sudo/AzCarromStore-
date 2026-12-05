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

    <queries>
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

console.log('Generated Android project successfully for v' + versionName + ' (' + versionCode + ')');

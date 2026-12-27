import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const WEB_CLIENT_ID = '329574371848-rtjk8o9geqe3d9uupa8c99cbi7htlr7p.apps.googleusercontent.com';
const EXPECTED_CERT_SHA256 = String(process.env.AZ_EXPECTED_CERT_SHA256 || '').trim().toUpperCase();
let azPlayVerMeta = {};
try {
  azPlayVerMeta = JSON.parse(fs.readFileSync('play-version.json', 'utf8'));
} catch (e) {}
const versionName = String(process.env.APP_VERSION_NAME || azPlayVerMeta.version || azPlayVerMeta.v || '2.2.6').trim();
const versionCode = Number(String(process.env.APP_VERSION_CODE || azPlayVerMeta.versionCode || '2260').replace(/[^0-9]/g, '')) || 2260;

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

if (fs.existsSync('android-keys/release.keystore')) {
  fs.copyFileSync('android-keys/release.keystore', 'android-build/app/release.keystore');
}
if (process.env.GITHUB_ACTIONS === 'true' && (!fs.existsSync('android-keys/release.keystore') || !process.env.AZ_KEYSTORE_PASSWORD || !process.env.AZ_KEY_ALIAS || !process.env.AZ_KEY_PASSWORD)) {
  console.error('Signing secrets missing. Configure AZ_KEYSTORE_BASE64, AZ_KEYSTORE_PASSWORD, AZ_KEY_ALIAS, and AZ_KEY_PASSWORD in GitHub Actions Secrets.');
  process.exit(1);
}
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
const builtStandaloneAppJs = path.join('android-build/app/src/main/assets', 'app.js');
if (fs.existsSync(builtStandaloneAppJs)) {
  execFileSync(process.execPath, ['scripts/obfuscate-client.mjs', builtStandaloneAppJs], { stdio: 'inherit' });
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
            storePassword System.getenv('AZ_KEYSTORE_PASSWORD')
            keyAlias System.getenv('AZ_KEY_ALIAS')
            keyPassword System.getenv('AZ_KEY_PASSWORD')
        }
    }

    buildTypes {
        release {
            debuggable false
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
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

fs.writeFileSync('android-build/app/proguard-rules.pro', `# Keep WebView JS Bridges & App Entry Classes
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep public class com.azcarromstore.app.MainActivity { *; }
-keep public class com.azcarromstore.app.MainActivity$* { *; }
-keep public class com.azcarromstore.app.ScreenRecordService { *; }
-keep public class com.azcarromstore.app.ScreenRecordService$* { *; }
-keep public class com.azcarromstore.app.RecPermissionActivity { *; }
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.android.gms.**
-dontwarn androidx.**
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
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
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
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:hardwareAccelerated="true"
        android:usesCleartextTraffic="false"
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

        <activity
            android:name=".RecPermissionActivity"
            android:exported="false"
            android:excludeFromRecents="true"
            android:taskAffinity=""
            android:launchMode="singleInstance"
            android:finishOnTaskLaunch="true"
            android:theme="@android:style/Theme.Translucent.NoTitleBar" />

        <service
            android:name=".ScreenRecordService"
            android:exported="false"
            android:foregroundServiceType="mediaProjection|microphone|specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="floating_recorder_controls" />
        </service>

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
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import java.security.MessageDigest;
import android.animation.ValueAnimator;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.view.animation.DecelerateInterpolator;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.DocumentsContract;
import android.provider.Settings;
import java.util.List;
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
    private static final String EXPECTED_CERT_SHA256 = "${EXPECTED_CERT_SHA256}";
    private static final int RC_GOOGLE_SIGN_IN = 9001;
    private static final int RC_UNKNOWN_SOURCES = 9002;
    private static final int RC_SCREEN_CAPTURE = 9003;
    private static final int RC_AUDIO_PERM = 9004;
    private static final int RC_SD_TREE = 9005;
    private static WeakReference<MainActivity> activeActivityRef;
    private String pendMatchCode = "ARENA";
    private String pendTourneyId = "";
    private int pendRIdx = 0;
    private int pendMIdx = 0;
    private boolean pendTestMode = false;
    private String cachedRecPrefsJson = null;

    private WebView webView;
    private FrameLayout splashContainer;
    private ImageView splashOverlay;
    private SplashRingView splashRing;
    private boolean splashDismissed = false;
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

    private boolean isDebugBuild() {
        return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private boolean verifyAppIntegrity() {
        if (!"com.azcarromstore.app".equals(getPackageName())) {
            return false;
        }
        if (isDebugBuild() || EXPECTED_CERT_SHA256.isEmpty()) {
            return true;
        }
        try {
            Signature[] sigs;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                sigs = pi.signingInfo != null ? pi.signingInfo.getApkContentsSigners() : null;
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES);
                sigs = pi.signatures;
            }
            if (sigs == null || sigs.length == 0) return false;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (Signature sig : sigs) {
                byte[] digest = md.digest(sig.toByteArray());
                StringBuilder hex = new StringBuilder();
                for (int i = 0; i < digest.length; i++) {
                    if (i > 0) hex.append(':');
                    hex.append(String.format(Locale.US, "%02X", digest[i]));
                }
                if (EXPECTED_CERT_SHA256.equals(hex.toString())) return true;
                md.reset();
            }
            return false;
        } catch (Throwable t) {
            return true;
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!isDebugBuild()) {
            WebView.setWebContentsDebuggingEnabled(false);
        }
        if (!verifyAppIntegrity()) {
            Toast.makeText(this, "App integrity verification failed. Please install the official release.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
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
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setLongClickable(true);
        webView.setHapticFeedbackEnabled(true);
        webView.setAlpha(0f);
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));

        splashContainer = new FrameLayout(this);
        splashContainer.setBackgroundColor(Color.parseColor("#0b1020"));

        int ringPx = dp(204);
        splashRing = new SplashRingView(this);
        splashContainer.addView(splashRing, new FrameLayout.LayoutParams(ringPx, ringPx, Gravity.CENTER));

        splashOverlay = new ImageView(this);
        splashOverlay.setImageResource(R.drawable.splash_logo);
        splashOverlay.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int sizePx = dp(148);
        splashContainer.addView(splashOverlay, new FrameLayout.LayoutParams(sizePx, sizePx, Gravity.CENTER));

        root.addView(splashContainer, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        splashRing.animateTo(72f, 950L, null);
        splashContainer.postDelayed(() -> finishSplashGracefully(), 4500L);

        setContentView(root);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowFileAccessFromFileURLs(false);
        ws.setAllowUniversalAccessFromFileURLs(false);
        ws.setAllowContentAccess(true);
        ws.setJavaScriptCanOpenWindowsAutomatically(true);
        ws.setSupportMultipleWindows(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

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
                    if (path != null && path.startsWith("/api/")) {
                        return super.shouldInterceptRequest(view, request);
                    }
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
                finishSplashGracefully();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                super.onProgressChanged(view, newProgress);
                if (!splashDismissed && splashRing != null && newProgress > 15) {
                    float target = Math.min(94f, newProgress * 0.94f);
                    if (target > splashRing.getTargetProgress()) {
                        splashRing.animateTo(target, 260L, null);
                    }
                }
            }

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
                if (fileUploadCallback != null) {
                    try { fileUploadCallback.onReceiveValue(null); } catch (Exception ignored) {}
                    fileUploadCallback = null;
                }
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

        cleanStaleCacheAsync();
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

    private void finishSplashGracefully() {
        if (splashDismissed) return;
        splashDismissed = true;
        Runnable revealApp = () -> {
            if (webView != null) webView.animate().alpha(1f).setDuration(220).start();
            if (splashContainer != null && splashContainer.getVisibility() == View.VISIBLE) {
                splashContainer.animate().alpha(0f).setDuration(240).withEndAction(() -> {
                    splashContainer.setVisibility(View.GONE);
                }).start();
            }
        };
        if (splashRing != null) {
            splashRing.animateTo(100f, 300L, revealApp);
        } else {
            revealApp.run();
        }
    }

    private static class SplashRingView extends View {
        private final Paint trackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint glowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint arcPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint headDotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF bounds = new RectF();
        private float progress = 0f;
        private float targetProgress = 0f;
        private ValueAnimator animator;

        SplashRingView(Context ctx) {
            super(ctx);
            float d = ctx.getResources().getDisplayMetrics().density;
            trackPaint.setStyle(Paint.Style.STROKE);
            trackPaint.setStrokeWidth(d * 4.5f);
            trackPaint.setColor(Color.parseColor("#2438BDF8"));

            glowPaint.setStyle(Paint.Style.STROKE);
            glowPaint.setStrokeWidth(d * 9.5f);
            glowPaint.setStrokeCap(Paint.Cap.ROUND);
            glowPaint.setColor(Color.parseColor("#3800F3FF"));

            arcPaint.setStyle(Paint.Style.STROKE);
            arcPaint.setStrokeWidth(d * 4.5f);
            arcPaint.setStrokeCap(Paint.Cap.ROUND);
            arcPaint.setColor(Color.parseColor("#00F3FF"));

            headDotPaint.setStyle(Paint.Style.FILL);
            headDotPaint.setColor(Color.WHITE);
        }

        float getTargetProgress() { return targetProgress; }

        void animateTo(float target, long durationMs, Runnable onDone) {
            targetProgress = Math.max(0f, Math.min(100f, target));
            if (animator != null) animator.cancel();
            animator = ValueAnimator.ofFloat(progress, targetProgress);
            animator.setDuration(durationMs);
            animator.setInterpolator(new DecelerateInterpolator());
            animator.addUpdateListener(a -> {
                progress = (Float) a.getAnimatedValue();
                invalidate();
            });
            animator.start();
            if (onDone != null) postDelayed(onDone, durationMs + 30L);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float pad = glowPaint.getStrokeWidth();
            bounds.set(pad, pad, getWidth() - pad, getHeight() - pad);
            canvas.drawOval(bounds, trackPaint);
            float sweep = (progress / 100f) * 360f;
            if (sweep > 1f) {
                canvas.drawArc(bounds, -90f, sweep, false, glowPaint);
                canvas.drawArc(bounds, -90f, sweep, false, arcPaint);
                double rad = Math.toRadians(-90f + sweep);
                float cx = bounds.centerX() + (float) (bounds.width() / 2f * Math.cos(rad));
                float cy = bounds.centerY() + (float) (bounds.height() / 2f * Math.sin(rad));
                canvas.drawCircle(cx, cy, arcPaint.getStrokeWidth() * 0.65f, headDotPaint);
            }
        }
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
        if (intent != null && intent.hasExtra("open_route") && webView != null) {
            String r = getRouteFromIntent(intent);
            webView.evaluateJavascript(
                "(function(){if(window.switchSpaRoute){window.switchSpaRoute(" + JSONObject.quote(r) + ",true);}else{window.location.href=" + JSONObject.quote("/" + r) + ";}})();",
                null
            );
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
        if (requestCode == RC_SD_TREE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri treeUri = data.getData();
                try {
                    int takeFlags = data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    if (takeFlags == 0) takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                    getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
                } catch (Throwable ignored) {}

                String label = "SD Card";
                try {
                    String docId = DocumentsContract.getTreeDocumentId(treeUri);
                    if (docId != null && !docId.isEmpty()) {
                        int slash = docId.lastIndexOf('/');
                        int colon = docId.lastIndexOf(':');
                        int cut = Math.max(slash, colon);
                        String tail = (cut >= 0 && cut + 1 < docId.length()) ? docId.substring(cut + 1) : docId;
                        if (!tail.isEmpty()) label = tail;
                    }
                } catch (Throwable ignored) {}

                getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).edit()
                    .putString("sd_tree_uri", treeUri.toString())
                    .putString("sd_tree_label", label)
                    .apply();

                final String fLabel = label;
                runOnUiThread(() -> {
                    Toast.makeText(MainActivity.this, "SD Folder Set: " + fLabel, Toast.LENGTH_SHORT).show();
                    if (webView != null) {
                        webView.evaluateJavascript("if(window.__azOnSdFolderPicked)window.__azOnSdFolderPicked(" + JSONObject.quote(fLabel) + ");", null);
                    }
                });
            }
            return;
        }
        if (requestCode == RC_SCREEN_CAPTURE) {
            if (resultCode == RESULT_OK && data != null) {
                Intent svc = new Intent(this, ScreenRecordService.class);
                svc.setAction(ScreenRecordService.ACTION_BEGIN_RECORD);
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

    private long dirSizeBytes(File f) {
        if (f == null || !f.exists()) return 0L;
        if (f.isFile()) return f.length();
        long sum = 0L;
        File[] list = f.listFiles();
        if (list != null) {
            for (File child : list) sum += dirSizeBytes(child);
        }
        return sum;
    }

    private void deleteFileTree(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] list = f.listFiles();
            if (list != null) {
                for (File c : list) deleteFileTree(c);
            }
        }
        try { f.delete(); } catch (Throwable ignored) {}
    }

    private void cleanStaleCacheAsync() {
        new Thread(() -> {
            try {
                File cache = getCacheDir();
                if (cache != null && cache.exists()) {
                    File[] files = cache.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            String n = f.getName();
                            if ("az_carrom_update.apk".equals(n) && !isDownloadingUpdate) {
                                deleteFileTree(f);
                            } else if (n.startsWith("AZCarrom_") && n.endsWith(".mp4") && !ScreenRecordService.isRunning) {
                                deleteFileTree(f);
                            }
                        }
                    }
                    // Keep WebView HTTP cache lean (< 6 MB) without touching user login or localStorage
                    long totalBytes = dirSizeBytes(cache);
                    if (totalBytes > 6L * 1024L * 1024L) {
                        runOnUiThread(() -> {
                            try { if (webView != null) webView.clearCache(true); } catch (Throwable ignored) {}
                        });
                    }
                }
                File extCache = getExternalCacheDir();
                if (extCache != null && extCache.exists()) {
                    File[] ef = extCache.listFiles();
                    if (ef != null) {
                        for (File f : ef) deleteFileTree(f);
                    }
                }
            } catch (Throwable ignored) {}
        }, "AZCachePrune").start();
    }

    private boolean detectRemovableSdCard() {
        try {
            if (Build.VERSION.SDK_INT >= 24) {
                StorageManager sm = (StorageManager) getSystemService(STORAGE_SERVICE);
                if (sm != null) {
                    List<StorageVolume> vols = sm.getStorageVolumes();
                    for (StorageVolume v : vols) {
                        if (v != null && v.isRemovable() && Environment.MEDIA_MOUNTED.equals(v.getState())) {
                            return true;
                        }
                    }
                }
            }
        } catch (Throwable ignored) {}
        try {
            File[] dirs = getExternalFilesDirs(Environment.DIRECTORY_MOVIES);
            if (dirs != null && dirs.length > 1 && dirs[1] != null) {
                return Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState(dirs[1]));
            }
        } catch (Throwable ignored) {}
        return false;
    }

    private String loadRecPrefsJson() {
        if (cachedRecPrefsJson != null && !cachedRecPrefsJson.isEmpty()) return cachedRecPrefsJson;
        SharedPreferences sp = getSharedPreferences("az_recorder_prefs", MODE_PRIVATE);
        String saved = sp.getString("cfg", "");
        if (saved != null && !saved.trim().isEmpty()) { cachedRecPrefsJson = saved; return saved; }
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

    private void launchCarromFromForeground() {
        boolean shouldOpen = true;
        try {
            shouldOpen = new JSONObject(loadRecPrefsJson()).optBoolean("autoLaunch", true);
        } catch (Exception ignored) {}
        if (!shouldOpen) return;
        try {
            Intent launch = getPackageManager().getLaunchIntentForPackage("com.miniclip.carrom");
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(launch);
                return;
            }
        } catch (Exception ignored) {}
        Toast.makeText(this, "Floating Ball Ready! Open Carrom Pool to play.", Toast.LENGTH_SHORT).show();
    }

    private void beginScreenCaptureRequest() {
        Intent svc = new Intent(this, ScreenRecordService.class);
        svc.setAction(ScreenRecordService.ACTION_LAUNCH_STANDBY);
        svc.putExtra("matchCode", pendMatchCode);
        svc.putExtra("tourneyId", pendTourneyId);
        svc.putExtra("rIdx", pendRIdx);
        svc.putExtra("mIdx", pendMIdx);
        svc.putExtra("isTestMode", pendTestMode);
        svc.putExtra("skipServiceGameLaunch", true);
        svc.putExtra("settingsJson", loadRecPrefsJson());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);
        else startService(svc);
        launchCarromFromForeground();
    }

    public static void notifyJsCheatAlert(String json) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || act.webView == null) return;
        act.runOnUiThread(() -> {
            if (act.webView != null) {
                act.webView.evaluateJavascript("if(window.__azOnCheatDetected)window.__azOnCheatDetected(" + JSONObject.quote(json) + ");", null);
            }
        });
    }

    public static void syncCachedRecPrefsFromService(String json) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || json == null || json.isEmpty()) return;
        act.cachedRecPrefsJson = json;
        act.runOnUiThread(() -> {
            if (act.webView != null) {
                act.webView.evaluateJavascript("if(window.__azOnNativeRecPrefsChanged)window.__azOnNativeRecPrefsChanged(" + JSONObject.quote(json) + ");", null);
            }
        });
    }

    public static void notifyJsThemeChange(String mode) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || act.webView == null) return;
        act.runOnUiThread(() -> {
            if (act.webView != null) {
                act.webView.evaluateJavascript("if(window.__azOnNativeThemeChange)window.__azOnNativeThemeChange(" + JSONObject.quote(mode) + ");", null);
            }
        });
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
        if (webView != null) {
            webView.evaluateJavascript(
                "(function(){try{return window.__azHandleHardwareBack?window.__azHandleHardwareBack():false;}catch(e){return false;}})()",
                val -> {
                    if (!"true".equals(val)) {
                        runOnUiThread(() -> MainActivity.super.onBackPressed());
                    }
                }
            );
            return;
        }
        super.onBackPressed();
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
            return detectRemovableSdCard();
        }

        @JavascriptInterface
        public String getSdCardFolderLabel() {
            return getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).getString("sd_tree_label", "");
        }

        @JavascriptInterface
        public void pickSdCardFolder() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                    i.addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
                    );
                    if (Build.VERSION.SDK_INT >= 26) {
                        i.putExtra("android.content.extra.SHOW_ADVANCED", true);
                    }
                    startActivityForResult(i, RC_SD_TREE);
                } catch (Throwable e) {
                    Toast.makeText(MainActivity.this, "Folder picker unavailable on this device", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void saveProfileAvatarForBall(String avatarSrc) {
            if (avatarSrc == null || avatarSrc.trim().isEmpty()) return;
            getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).edit().putString("ball_avatar_src", avatarSrc.trim()).apply();
            if (ScreenRecordService.isOverlayActive) {
                try {
                    Intent upd = new Intent(MainActivity.this, ScreenRecordService.class);
                    upd.setAction(ScreenRecordService.ACTION_UPDATE_AVATAR);
                    upd.putExtra("avatarSrc", avatarSrc.trim());
                    startService(upd);
                } catch (Throwable ignored) {}
            }
        }

        @JavascriptInterface
        public String getCacheSizeLabel() {
            long bytes = dirSizeBytes(getCacheDir()) + dirSizeBytes(getExternalCacheDir());
            return String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0));
        }

        @JavascriptInterface
        public String clearAppCacheNow() {
            try {
                File cache = getCacheDir();
                if (cache != null && cache.exists()) {
                    File[] files = cache.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            String n = f.getName();
                            if (n.startsWith("AZCarrom_") && n.endsWith(".mp4") && ScreenRecordService.isRunning) continue;
                            if ("az_carrom_update.apk".equals(n) && isDownloadingUpdate) continue;
                            deleteFileTree(f);
                        }
                    }
                }
                File ext = getExternalCacheDir();
                if (ext != null && ext.exists()) {
                    File[] ef = ext.listFiles();
                    if (ef != null) {
                        for (File f : ef) deleteFileTree(f);
                    }
                }
                runOnUiThread(() -> {
                    try { if (webView != null) webView.clearCache(true); } catch (Throwable ignored) {}
                });
            } catch (Throwable ignored) {}
            long rem = dirSizeBytes(getCacheDir()) + dirSizeBytes(getExternalCacheDir());
            return String.format(Locale.US, "%.1f MB", rem / (1024.0 * 1024.0));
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
            cachedRecPrefsJson = json;
            getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).edit().putString("cfg", json).apply();
        }

        @JavascriptInterface
        public void openFloatingBallStandby(String matchCode, String tourneyId, int rIdx, int mIdx) {
            runOnUiThread(() -> {
                Intent svc = new Intent(MainActivity.this, ScreenRecordService.class);
                svc.setAction(ScreenRecordService.ACTION_LAUNCH_STANDBY);
                svc.putExtra("matchCode", (matchCode != null && !matchCode.isEmpty()) ? matchCode : "ARENA");
                svc.putExtra("tourneyId", tourneyId != null ? tourneyId : "");
                svc.putExtra("rIdx", rIdx);
                svc.putExtra("mIdx", mIdx);
                svc.putExtra("isTestMode", tourneyId == null || tourneyId.isEmpty());
                svc.putExtra("skipServiceGameLaunch", true);
                svc.putExtra("settingsJson", loadRecPrefsJson());
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);
                else startService(svc);
            });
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
        public String consumePendingCheatAlerts() {
            SharedPreferences sp = getSharedPreferences("az_recorder_prefs", MODE_PRIVATE);
            String raw = sp.getString("pending_cheats", "");
            if (raw != null && !raw.isEmpty() && !"[]".equals(raw)) {
                sp.edit().remove("pending_cheats").apply();
                return raw;
            }
            return "";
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
const SCREEN_RECORD_SERVICE_SRC = "package com.azcarromstore.app;\n\nimport android.Manifest;\nimport android.animation.ValueAnimator;\nimport android.app.ActivityManager;\nimport android.app.Notification;\nimport android.app.NotificationChannel;\nimport android.app.NotificationManager;\nimport android.app.PendingIntent;\nimport android.app.Service;\nimport android.content.ContentResolver;\nimport android.content.ContentValues;\nimport android.content.Context;\nimport android.content.Intent;\nimport android.content.SharedPreferences;\nimport android.content.pm.ApplicationInfo;\nimport android.content.pm.PackageManager;\nimport android.content.pm.ServiceInfo;\nimport android.graphics.Bitmap;\nimport android.graphics.BitmapFactory;\nimport android.graphics.BitmapShader;\nimport android.graphics.Canvas;\nimport android.graphics.Matrix;\nimport android.graphics.Shader;\nimport android.graphics.Color;\nimport android.graphics.LinearGradient;\nimport android.graphics.Paint;\nimport android.graphics.Path;\nimport android.graphics.PixelFormat;\nimport android.graphics.RectF;\nimport android.graphics.Typeface;\nimport android.graphics.drawable.GradientDrawable;\nimport android.hardware.Sensor;\nimport android.hardware.SensorEvent;\nimport android.hardware.SensorEventListener;\nimport android.hardware.SensorManager;\nimport android.hardware.display.DisplayManager;\nimport android.hardware.display.VirtualDisplay;\nimport android.media.AudioAttributes;\nimport android.media.AudioFormat;\nimport android.media.AudioPlaybackCaptureConfiguration;\nimport android.media.AudioRecord;\nimport android.media.MediaCodec;\nimport android.media.MediaCodecInfo;\nimport android.media.MediaCodecList;\nimport java.util.concurrent.CountDownLatch;\nimport java.util.concurrent.TimeUnit;\nimport android.media.MediaFormat;\nimport android.media.MediaMuxer;\nimport android.media.MediaScannerConnection;\nimport android.media.projection.MediaProjection;\nimport android.media.projection.MediaProjectionManager;\nimport android.net.Uri;\nimport android.os.Build;\nimport android.os.Bundle;\nimport android.os.Environment;\nimport android.os.ParcelFileDescriptor;\nimport android.os.PowerManager;\nimport android.os.StatFs;\nimport android.view.ViewConfiguration;\nimport android.os.Handler;\nimport android.os.HandlerThread;\nimport android.os.Process;\nimport android.os.SystemClock;\nimport android.os.IBinder;\nimport android.os.Looper;\nimport android.provider.DocumentsContract;\nimport android.provider.MediaStore;\nimport android.provider.Settings;\nimport android.util.DisplayMetrics;\nimport android.util.TypedValue;\nimport android.view.Gravity;\nimport android.view.MotionEvent;\nimport android.view.Surface;\nimport android.view.View;\nimport android.view.ViewGroup;\nimport android.view.WindowManager;\nimport android.view.animation.DecelerateInterpolator;\nimport android.widget.FrameLayout;\nimport android.widget.LinearLayout;\nimport android.widget.TextView;\nimport android.widget.Toast;\nimport java.io.File;\nimport java.io.FileInputStream;\nimport java.io.FileOutputStream;\nimport java.io.InputStream;\nimport java.io.OutputStream;\nimport java.net.HttpURLConnection;\nimport java.net.URL;\nimport java.nio.ByteBuffer;\nimport java.text.SimpleDateFormat;\nimport java.util.ArrayList;\nimport java.util.Date;\nimport java.util.List;\nimport java.util.Locale;\nimport java.util.Set;\nimport org.json.JSONArray;\nimport org.json.JSONObject;\n\npublic class ScreenRecordService extends Service implements SensorEventListener {\n    public static final String ACTION_LAUNCH_STANDBY = \"com.azcarromstore.app.REC_STANDBY\";\n    public static final String ACTION_BEGIN_RECORD = \"com.azcarromstore.app.REC_BEGIN\";\n    public static final String ACTION_CAPTURE_CANCELLED = \"com.azcarromstore.app.REC_CANCELLED\";\n    public static final String ACTION_STOP = \"com.azcarromstore.app.REC_STOP\";\n    public static final String ACTION_TOGGLE_PAUSE = \"com.azcarromstore.app.REC_PAUSE\";\n    public static final String ACTION_OPEN_BRUSH = \"com.azcarromstore.app.REC_BRUSH\";\n    public static final String ACTION_CLOSE_ALL = \"com.azcarromstore.app.REC_CLOSE_ALL\";\n    public static final String ACTION_UPDATE_AVATAR = \"com.azcarromstore.app.REC_UPDATE_AVATAR\";\n\n    private static final String REC_CHANNEL_ID = \"az_carrom_recorder_ch\";\n    private static final int REC_NOTIF_ID = 7071;\n    private static final int AUDIO_SAMPLE_RATE = 44100;\n    private static final int AUDIO_CHANNEL_COUNT = 2;\n\n    public static volatile boolean isRunning = false;\n    public static volatile boolean isOverlayActive = false;\n\n    private final Handler handler = new Handler(Looper.getMainLooper());\n    private HandlerThread recControlThread;\n    private Handler recControlHandler;\n    private PowerManager.WakeLock recWakeLock;\n    private volatile long muxerInitAtMs = 0L;\n    private HandlerThread videoCodecThread;\n    private Handler videoCodecHandler;\n    private volatile boolean prewarmReady = false;\n    private volatile boolean recordingGateOpen = false;\n    private volatile boolean waitingFirstKeyframe = false;\n    private volatile long gateOpenedAtMs = 0L;\n    private volatile boolean countdownFinished = false;\n    private volatile boolean isAudioCodecStarted = false;\n    private volatile MediaCodecInfo cachedHwAvcInfo = null;\n    private volatile boolean hwProbeDone = false;\n    private volatile Bitmap ballAvatarBitmap = null;\n    private volatile String loadedAvatarKey = \"\";\n    private volatile boolean isVideoCodecStarted = false;\n    private volatile CountDownLatch videoEosLatch;\n    private long lastVideoPtsUs = -1L;\n    private long lastRenderedTimerSec = -1L;\n    private boolean lastRenderedPaused = false;\n    private int activeRecW = 0;\n    private int activeRecH = 0;\n    private int activeRecDpi = 320;\n    private int activeRecFps = 60;\n    private WindowManager windowManager;\n    private SensorManager sensorManager;\n    private long lastShakeMs = 0L;\n    private int shakeHits = 0;\n\n    // MediaProjection + MediaCodec + MediaMuxer + Internal AudioCapture\n    private MediaProjection mediaProjection;\n    private VirtualDisplay virtualDisplay;\n    private Surface videoInputSurface;\n    private MediaCodec videoCodec;\n    private MediaCodec audioCodec;\n    private AudioRecord internalAudioRecord;\n    private MediaMuxer mediaMuxer;\n    private final Object muxerLock = new Object();\n    private volatile boolean muxerStarted = false;\n    private volatile boolean stopRequested = false;\n    private volatile boolean audioTrackEnabled = false;\n    private int videoTrackIndex = -1;\n    private int audioTrackIndex = -1;\n    private Thread videoDrainThread;\n    private Thread audioCaptureThread;\n\n    // UI Overlays\n    private FloatingBallView ballView;\n    private WindowManager.LayoutParams ballParams;\n    private FrameLayout radialMenuRoot;\n    private FrameLayout quickSettingsRoot;\n    private FrameLayout brushRoot;\n    private BrushCanvasView brushCanvas;\n    private TextView countdownView;\n    private TextView watermarkView;\n    private int currentVideoBitrate = 12_000_000;\n    private int adaptiveSafetyLevel = 0;\n    private volatile int recentSlowFrames = 0;\n    private long lastRecordTapMs = 0L;\n\n    private boolean isBallDockedLeft = true;\n    private boolean isBallTucked = false;\n    private ValueAnimator ballSnapAnim;\n\n    // Session & Preferences\n    private File tempOutputFile;\n    private Uri directMediaUri = null;\n    private ParcelFileDescriptor directMediaPfd = null;\n    private volatile boolean directMediaSavedOk = false;\n    private String finalFileName = \"AZCarrom_Match.mp4\";\n    private String matchCode = \"ARENA\";\n    private String tourneyId = \"\";\n    private int roundIdx = 0;\n    private int matchIdx = 0;\n    private boolean isTestMode = false;\n\n    private String resPref = \"1080p\";\n    private int fpsPref = 60;\n    private String bitratePref = \"auto\";\n    private String audioPref = \"internal\";\n    private String storagePref = \"internal\";\n    private int countdownPref = 3;\n    private boolean autoLaunchGame = true;\n    private boolean hideInRecPref = false;\n    private boolean shakeStopPref = true;\n    private String themeModePref = \"dark\";\n    private String accentColorPref = \"blue\";\n\n    private volatile boolean isPaused = false;\n    private boolean isFinalizing = false;\n    private long startWallMs = 0L;\n    private long pauseStartMs = 0L;\n    private long totalPausedMs = 0L;\n    private volatile long baseMonoUs = 0L;\n    private volatile long pauseStartUs = 0L;\n    private volatile long totalPausedUs = 0L;\n    private int pauseCount = 0;\n    private int actualShortSide = 1080;\n\n    private final Runnable timerRunnable = new Runnable() {\n        @Override\n        public void run() {\n            if (!isRunning) return;\n            long sec = getElapsedRecordingSeconds();\n            if (ballView != null && (sec != lastRenderedTimerSec || isPaused != lastRenderedPaused)) {\n                lastRenderedTimerSec = sec;\n                lastRenderedPaused = isPaused;\n                ballView.updateState(true, sec, isPaused, getThemeColors());\n            }\n            handler.postDelayed(this, 1000);\n        }\n    };\n\n    private final Runnable autoHideBallRunnable = new Runnable() {\n        @Override\n        public void run() {\n            if (!isOverlayActive || ballView == null || radialMenuRoot != null || quickSettingsRoot != null || brushRoot != null) return;\n            tuckBallToEdge();\n        }\n    };\n\n    private final Runnable healthWatchdogRunnable = new Runnable() {\n        @Override\n        public void run() {\n            if (!isRunning) return;\n            if (recControlHandler != null) {\n                recControlHandler.post(this::checkHealthBg);\n            }\n            handler.postDelayed(this, 5000);\n        }\n\n        private void checkHealthBg() {\n            if (!isRunning) return;\n            try {\n                StatFs sf = new StatFs(getCacheDir().getAbsolutePath());\n                long freeMb = sf.getAvailableBytes() / (1024L * 1024L);\n                if (freeMb < 120L) {\n                    handler.post(() -> {\n                        Toast.makeText(ScreenRecordService.this, \"Low storage\", Toast.LENGTH_SHORT).show();\n                        stopRecordingReturnToStandby();\n                    });\n                    return;\n                }\n\n                long availMb = 1024L;\n                boolean lowMem = false;\n                ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);\n                if (am != null) {\n                    ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();\n                    am.getMemoryInfo(mi);\n                    availMb = mi.availMem / (1024L * 1024L);\n                    lowMem = mi.lowMemory;\n                }\n                int thermal = 0;\n                if (Build.VERSION.SDK_INT >= 29) {\n                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);\n                    if (pm != null) thermal = pm.getCurrentThermalStatus();\n                }\n                int slow = recentSlowFrames;\n                recentSlowFrames = 0;\n\n                if ((lowMem || availMb < 260L || thermal >= 3 || slow >= 18) && adaptiveSafetyLevel < 2) {\n                    stepDownBitrateSafely(Math.min(currentVideoBitrate, Math.max(2_200_000, currentVideoBitrate / 2)), 2);\n                } else if ((availMb < 420L || thermal >= 2 || slow >= 8) && adaptiveSafetyLevel < 1) {\n                    stepDownBitrateSafely(Math.min(currentVideoBitrate, Math.max(3_000_000, currentVideoBitrate / 4 * 3)), 1);\n                }\n            } catch (Exception ignored) {}\n        }\n    };\n\n    private void stepDownBitrateSafely(int newBitrate, int newLevel) {\n        adaptiveSafetyLevel = newLevel;\n        currentVideoBitrate = newBitrate;\n        if (videoCodec != null) {\n            try {\n                Bundle params = new Bundle();\n                params.putInt(MediaCodec.PARAMETER_KEY_VIDEO_BITRATE, newBitrate);\n                videoCodec.setParameters(params);\n            } catch (Exception ignored) {}\n        }\n    }\n\n    private void showWatermarkOverlay() {\n        if (!canDrawOverlay() || windowManager == null) return;\n        removeWatermarkOverlay();\n        watermarkView = new TextView(this);\n        watermarkView.setText(\"AZ Carrom Store\");\n        watermarkView.setTextColor(Color.parseColor(\"#5CFFFFFF\"));\n        watermarkView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 9.5f);\n        watermarkView.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);\n        watermarkView.setShadowLayer(2.5f, 1f, 1f, Color.parseColor(\"#55000000\"));\n        watermarkView.setPadding(dp(6), dp(2), dp(6), dp(2));\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT,\n            ViewGroup.LayoutParams.WRAP_CONTENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE\n                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE\n                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        lp.gravity = Gravity.BOTTOM | Gravity.END;\n        lp.x = dp(10);\n        lp.y = dp(10);\n        try {\n            windowManager.addView(watermarkView, lp);\n        } catch (Exception e) {\n            watermarkView = null;\n        }\n    }\n\n    private void removeWatermarkOverlay() {\n        if (watermarkView != null && windowManager != null) {\n            try { windowManager.removeView(watermarkView); } catch (Exception ignored) {}\n            watermarkView = null;\n        }\n    }\n\n    @Override\n    public IBinder onBind(Intent intent) { return null; }\n\n    @Override\n    public void onCreate() {\n        super.onCreate();\n        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);\n        sensorManager = (SensorManager) getSystemService(SENSOR_SERVICE);\n        recControlThread = new HandlerThread(\"AZRecControl\", Process.THREAD_PRIORITY_DEFAULT);\n        recControlThread.start();\n        recControlHandler = new Handler(recControlThread.getLooper());\n        recControlHandler.post(() -> {\n            probeHardwareAvcOnce();\n            cleanupStaleTempMp4s();\n            loadBallAvatarAsync(getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE).getString(\"ball_avatar_src\", \"images/Logo.png\"));\n        });\n        videoCodecThread = new HandlerThread(\"AZHwVideoCodec\", Process.THREAD_PRIORITY_BACKGROUND);\n        videoCodecThread.start();\n        videoCodecHandler = new Handler(videoCodecThread.getLooper());\n        createRecChannel();\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    @Override\n    public int onStartCommand(Intent intent, int flags, int startId) {\n        if (intent == null) {\n            stopSelf();\n            return START_NOT_STICKY;\n        }\n        String action = intent.getAction();\n\n        if (ACTION_UPDATE_AVATAR.equals(action)) {\n            loadBallAvatarAsync(intent.getStringExtra(\"avatarSrc\"));\n            return START_NOT_STICKY;\n        }\n        if (ACTION_CLOSE_ALL.equals(action)) {\n            closeEverythingAndStopService();\n            return START_NOT_STICKY;\n        }\n        if (ACTION_STOP.equals(action)) {\n            if (isRunning) stopRecordingReturnToStandby();\n            return START_NOT_STICKY;\n        }\n        if (ACTION_TOGGLE_PAUSE.equals(action)) {\n            if (isRunning) togglePauseResume();\n            return START_NOT_STICKY;\n        }\n        if (ACTION_OPEN_BRUSH.equals(action)) {\n            if (isOverlayActive && canDrawOverlay()) openBrushOverlay();\n            return START_NOT_STICKY;\n        }\n        if (ACTION_CAPTURE_CANCELLED.equals(action)) {\n            Toast.makeText(this, \"Recording cancelled\", Toast.LENGTH_SHORT).show();\n            scheduleBallIdleHide();\n            return START_NOT_STICKY;\n        }\n\n        // STEP 1: Launch Standby Floating Ball + Open Carrom Pool (DOES NOT auto-record!)\n        if (ACTION_LAUNCH_STANDBY.equals(action)) {\n            matchCode = safeStr(intent.getStringExtra(\"matchCode\"), \"ARENA\");\n            tourneyId = safeStr(intent.getStringExtra(\"tourneyId\"), \"\");\n            roundIdx = intent.getIntExtra(\"rIdx\", 0);\n            matchIdx = intent.getIntExtra(\"mIdx\", 0);\n            isTestMode = intent.getBooleanExtra(\"isTestMode\", false);\n            parseSettings(intent.getStringExtra(\"settingsJson\"));\n            loadBallAvatarAsync(getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE).getString(\"ball_avatar_src\", \"images/Logo.png\"));\n\n            startStandbyForeground();\n            isOverlayActive = true;\n\n            if (canDrawOverlay()) {\n                if (ballView == null) {\n                    showFloatingBall();\n                } else {\n                    ballView.updateState(isRunning, getElapsedRecordingSeconds(), isPaused, getThemeColors());\n                }\n            } else {\n                Toast.makeText(this, \"Enable Display Over Other Apps permission first\", Toast.LENGTH_LONG).show();\n            }\n\n            boolean skipSvcLaunch = intent.getBooleanExtra(\"skipServiceGameLaunch\", false);\n            if (autoLaunchGame && !isRunning && !skipSvcLaunch) {\n                launchCarromOrHome();\n            }\n            if (!isRunning) {\n                Toast.makeText(this, \"Ball Ready\", Toast.LENGTH_SHORT).show();\n            }\n            return START_NOT_STICKY;\n        }\n\n        // STEP 2: Start & warm up FULL hardware pipeline DURING 3..2..1 countdown (0.01s instant start!)\n        if (ACTION_BEGIN_RECORD.equals(action)) {\n            if (isRunning) return START_NOT_STICKY;\n            int resultCode = intent.getIntExtra(\"resultCode\", 0);\n            Intent resultData = intent.getParcelableExtra(\"resultData\");\n            if (resultData == null) return START_NOT_STICKY;\n\n            promoteToRecordingForeground();\n\n            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);\n            if (mpm == null) return START_NOT_STICKY;\n            mediaProjection = mpm.getMediaProjection(resultCode, resultData);\n            if (mediaProjection == null) {\n                Toast.makeText(this, \"Could not start screen capture\", Toast.LENGTH_SHORT).show();\n                startStandbyForeground();\n                return START_NOT_STICKY;\n            }\n            mediaProjection.registerCallback(new MediaProjection.Callback() {\n                @Override\n                public void onStop() {\n                    handler.post(() -> {\n                        if (isRunning) {\n                            stopRecordingReturnToStandby();\n                        } else {\n                            stopRequested = true;\n                            recordingGateOpen = false;\n                            removeCountdownView();\n                            if (recControlHandler != null) recControlHandler.post(() -> releaseCodecPipeline());\n                        }\n                    });\n                }\n            }, handler);\n\n            stopRequested = false;\n            prewarmReady = false;\n            recordingGateOpen = false;\n            waitingFirstKeyframe = false;\n            countdownFinished = (countdownPref <= 0 || !canDrawOverlay());\n\n            // Arm & START hardware encoder + audio + muxer in background WHILE countdown ticks!\n            if (recControlHandler != null) {\n                recControlHandler.removeCallbacksAndMessages(null);\n                recControlHandler.post(this::armAndStartPrewarmedPipeline);\n            } else {\n                new Thread(this::armAndStartPrewarmedPipeline, \"AZPrewarm\").start();\n            }\n\n            if (!countdownFinished) {\n                runCountdownThenRecord(countdownPref);\n            }\n            return START_NOT_STICKY;\n        }\n\n        return START_NOT_STICKY;\n    }\n\n    private void startStandbyForeground() {\n        Notification notif = buildRecNotification();\n        try {\n            if (Build.VERSION.SDK_INT >= 34) {\n                startForeground(REC_NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);\n            } else {\n                startForeground(REC_NOTIF_ID, notif);\n            }\n        } catch (Throwable t) {\n            try { startForeground(REC_NOTIF_ID, notif); } catch (Throwable ignored) {}\n        }\n    }\n\n    private void promoteToRecordingForeground() {\n        Notification notif = buildRecNotification();\n        if (Build.VERSION.SDK_INT >= 29) {\n            try {\n                // MediaProjection type alone covers Screen + AudioPlaybackCapture safely on Android 10-15\n                startForeground(REC_NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);\n                return;\n            } catch (Throwable ignored) {}\n        }\n        try {\n            startForeground(REC_NOTIF_ID, notif);\n        } catch (Throwable ignored) {}\n    }\n\n    private void parseSettings(String json) {\n        String raw = json;\n        if (raw == null || raw.trim().isEmpty()) {\n            SharedPreferences sp = getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE);\n            raw = sp.getString(\"cfg\", \"\");\n        }\n        if (raw == null || raw.trim().isEmpty()) return;\n        try {\n            JSONObject o = new JSONObject(raw);\n            resPref = o.optString(\"resolution\", \"1080p\").toLowerCase(Locale.US);\n            fpsPref = o.optInt(\"fps\", 60);\n            bitratePref = o.optString(\"bitrate\", \"auto\").toLowerCase(Locale.US);\n            String a = o.optString(\"audio\", \"internal\").toLowerCase(Locale.US);\n            audioPref = \"mute\".equals(a) ? \"mute\" : \"internal\";\n            storagePref = o.optString(\"storage\", \"internal\").toLowerCase(Locale.US);\n            countdownPref = o.optInt(\"countdown\", 3);\n            autoLaunchGame = o.optBoolean(\"autoLaunch\", true);\n            hideInRecPref = o.optBoolean(\"hideInRec\", false);\n            shakeStopPref = o.optBoolean(\"shakeStop\", true);\n            themeModePref = o.optString(\"themeMode\", \"dark\").toLowerCase(Locale.US);\n            accentColorPref = o.optString(\"accentColor\", \"blue\").toLowerCase(Locale.US);\n        } catch (Exception ignored) {}\n    }\n\n    private void persistSettings() {\n        try {\n            JSONObject o = new JSONObject();\n            o.put(\"resolution\", resPref);\n            o.put(\"fps\", fpsPref);\n            o.put(\"bitrate\", bitratePref);\n            o.put(\"audio\", audioPref);\n            o.put(\"storage\", storagePref);\n            o.put(\"countdown\", countdownPref);\n            o.put(\"autoLaunch\", autoLaunchGame);\n            o.put(\"hideInRec\", hideInRecPref);\n            o.put(\"shakeStop\", shakeStopPref);\n            o.put(\"themeMode\", themeModePref);\n            o.put(\"accentColor\", accentColorPref);\n            String savedJson = o.toString();\n            getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE).edit().putString(\"cfg\", savedJson).apply();\n            MainActivity.syncCachedRecPrefsFromService(savedJson);\n        } catch (Exception ignored) {}\n    }\n\n    // ================= THEME ENGINE (MATCHES APP DARK/LIGHT + ACCENT COLOR) =================\n    private static class ThemeColors {\n        int bgCard;\n        int bgSurface;\n        int textPrimary;\n        int textSecondary;\n        int accent;\n        int borderSubtle;\n        boolean isLight;\n    }\n\n    private ThemeColors getThemeColors() {\n        ThemeColors tc = new ThemeColors();\n        tc.isLight = \"light\".equals(themeModePref);\n        int accentHex = Color.parseColor(\"#00F3FF\");\n        if (\"red\".equals(accentColorPref)) accentHex = Color.parseColor(\"#FF3B6B\");\n        else if (\"yellow\".equals(accentColorPref)) accentHex = Color.parseColor(\"#FBBF24\");\n        else if (\"green\".equals(accentColorPref)) accentHex = Color.parseColor(\"#10B981\");\n        else if (\"purple\".equals(accentColorPref)) accentHex = Color.parseColor(\"#C084FC\");\n        else if (\"orange\".equals(accentColorPref)) accentHex = Color.parseColor(\"#FB923C\");\n        tc.accent = accentHex;\n\n        if (tc.isLight) {\n            tc.bgCard = Color.parseColor(\"#F4F7FC\");\n            tc.bgSurface = Color.parseColor(\"#E4E9F2\");\n            tc.textPrimary = Color.parseColor(\"#0F172A\");\n            tc.textSecondary = Color.parseColor(\"#475569\");\n            tc.borderSubtle = Color.parseColor(\"#CBD5E1\");\n        } else {\n            tc.bgCard = Color.parseColor(\"#EE0F172A\");\n            tc.bgSurface = Color.parseColor(\"#1E293B\");\n            tc.textPrimary = Color.WHITE;\n            tc.textSecondary = Color.parseColor(\"#94A3B8\");\n            tc.borderSubtle = Color.parseColor(\"#334155\");\n        }\n        return tc;\n    }\n\n    // ================= THIRD-PARTY CHEAT BLOCKER + TIMESTAMPED ADMIN ALERT =================\n    private static class CheatFinding {\n        final String appName;\n        final String packageName;\n        CheatFinding(String name, String pkg) { appName = name; packageName = pkg; }\n    }\n\n    private CheatFinding detectInstalledCheatApp() {\n        try {\n            PackageManager pm = getPackageManager();\n            List<ApplicationInfo> apps = pm.getInstalledApplications(0);\n            String[] badWords = new String[]{\n                \"aimpool\", \"bitaim\", \"sharkaim\", \"aimking\", \"lulubox\",\n                \"carromhack\", \"autopool\", \"parallel.intl\", \"virtualxposed\",\n                \"gameguardian\", \"dualspace\", \"carrommod\", \"aimcarrom\"\n            };\n            for (ApplicationInfo ai : apps) {\n                String pkg = ai.packageName != null ? ai.packageName.toLowerCase(Locale.US) : \"\";\n                if (pkg.equals(getPackageName()) || pkg.equals(\"com.miniclip.carrom\")) continue;\n                for (String bw : badWords) {\n                    if (pkg.contains(bw)) {\n                        CharSequence lblSeq = pm.getApplicationLabel(ai);\n                        String lbl = lblSeq != null ? lblSeq.toString() : pkg;\n                        return new CheatFinding(lbl, ai.packageName);\n                    }\n                }\n            }\n        } catch (Exception ignored) {}\n        return null;\n    }\n\n    private void recordAndNotifyCheatBlock(CheatFinding found) {\n        long now = System.currentTimeMillis();\n        String fmtTime = new SimpleDateFormat(\"dd MMM yyyy, hh:mm:ss a\", Locale.US).format(new Date(now));\n        try {\n            JSONObject obj = new JSONObject();\n            obj.put(\"appName\", found.appName);\n            obj.put(\"packageName\", found.packageName);\n            obj.put(\"detectedAt\", now);\n            obj.put(\"formattedTime\", fmtTime);\n            obj.put(\"matchCode\", matchCode);\n            obj.put(\"tourneyId\", tourneyId);\n\n            // Persist locally so even if app opens 1 day later, Admin receives exact time & app name\n            SharedPreferences sp = getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE);\n            String existingRaw = sp.getString(\"pending_cheats\", \"[]\");\n            JSONArray arr = new JSONArray(existingRaw);\n            arr.put(obj);\n            sp.edit().putString(\"pending_cheats\", arr.toString()).apply();\n\n            MainActivity.notifyJsCheatAlert(obj.toString());\n        } catch (Exception ignored) {}\n    }\n\n    private void requestRecordStartFromBall() {\n        long nowTap = System.currentTimeMillis();\n        if (nowTap - lastRecordTapMs < 900L || isRunning || isFinalizing || countdownView != null) return;\n        lastRecordTapMs = nowTap;\n        // Check third-party cheat tools BEFORE starting recording\n        new Thread(() -> {\n            CheatFinding cheat = detectInstalledCheatApp();\n            handler.post(() -> {\n                if (cheat != null) {\n                    recordAndNotifyCheatBlock(cheat);\n                    Toast.makeText(\n                        ScreenRecordService.this,\n                        \"Blocked! Third-party app detected: \" + cheat.appName + \" (Reported to Admin)\",\n                        Toast.LENGTH_LONG\n                    ).show();\n                    scheduleBallIdleHide();\n                    return;\n                }\n                // Launch invisible transparent Activity over Carrom Pool for MediaProjection permission\n                Intent perm = new Intent(ScreenRecordService.this, RecPermissionActivity.class);\n                perm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS | Intent.FLAG_ACTIVITY_NO_ANIMATION);\n                perm.putExtra(\"wantsInternalAudio\", !\"mute\".equals(audioPref));\n                startActivity(perm);\n            });\n        }).start();\n    }\n\n    private void launchCarromOrHome() {\n        try {\n            Intent launch = getPackageManager().getLaunchIntentForPackage(\"com.miniclip.carrom\");\n            if (launch != null) {\n                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n                startActivity(launch);\n                return;\n            }\n        } catch (Exception ignored) {}\n        try {\n            Intent home = new Intent(Intent.ACTION_MAIN);\n            home.addCategory(Intent.CATEGORY_HOME);\n            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n            startActivity(home);\n        } catch (Exception ignored) {}\n    }\n\n    private void runCountdownThenRecord(int seconds) {\n        if (!canDrawOverlay() || windowManager == null) {\n            onCountdownZeroInstantOpen();\n            return;\n        }\n        ThemeColors tc = getThemeColors();\n        countdownView = new TextView(this);\n        countdownView.setText(String.valueOf(seconds));\n        countdownView.setTextColor(tc.textPrimary);\n        countdownView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 48);\n        countdownView.setTypeface(Typeface.DEFAULT_BOLD);\n        countdownView.setGravity(Gravity.CENTER);\n        GradientDrawable bg = new GradientDrawable();\n        bg.setColor(tc.bgCard);\n        bg.setShape(GradientDrawable.OVAL);\n        bg.setStroke(dp(3), tc.accent);\n        countdownView.setBackground(bg);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            dp(102), dp(102),\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,\n            PixelFormat.TRANSLUCENT\n        );\n        lp.gravity = Gravity.CENTER;\n        try {\n            windowManager.addView(countdownView, lp);\n        } catch (Exception e) {\n            countdownView = null;\n            onCountdownZeroInstantOpen();\n            return;\n        }\n\n        final long startClock = SystemClock.elapsedRealtime();\n        final int totalSec = seconds;\n        Runnable tick = new Runnable() {\n            @Override\n            public void run() {\n                long elapsed = SystemClock.elapsedRealtime() - startClock;\n                int rem = totalSec - (int) (elapsed / 1000L);\n                if (rem > 0) {\n                    if (countdownView != null) countdownView.setText(String.valueOf(rem));\n                    long nextTickAt = startClock + ((totalSec - rem + 1) * 1000L);\n                    long delay = Math.max(50L, nextTickAt - SystemClock.elapsedRealtime());\n                    handler.postDelayed(this, delay);\n                } else {\n                    if (countdownView != null) countdownView.setVisibility(View.GONE);\n                    removeCountdownView();\n                    // Start heavy codec init on background worker so \"1\" NEVER freezes!\n                    onCountdownZeroInstantOpen();\n                }\n            }\n        };\n        handler.postDelayed(tick, 1000L);\n    }\n\n    private void removeCountdownView() {\n        if (countdownView != null && windowManager != null) {\n            try { windowManager.removeView(countdownView); } catch (Exception ignored) {}\n            countdownView = null;\n        }\n    }\n\n    // ================= HARDWARE MEDIACODEC + INTERNAL AUDIO ENGINE =================\n    private void acquireRecWakeLock() {\n        try {\n            if (recWakeLock != null && recWakeLock.isHeld()) return;\n            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);\n            if (pm != null) {\n                recWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, \"AZCarromStore::ProRecorder\");\n                recWakeLock.setReferenceCounted(false);\n                recWakeLock.acquire(4L * 60L * 60L * 1000L);\n            }\n        } catch (Exception ignored) {}\n    }\n\n    private void releaseRecWakeLock() {\n        try {\n            if (recWakeLock != null && recWakeLock.isHeld()) recWakeLock.release();\n            recWakeLock = null;\n        } catch (Exception ignored) {}\n    }\n\n    private void cleanupStaleTempMp4s() {\n        try {\n            File cache = getCacheDir();\n            if (cache == null || !cache.exists()) return;\n            File[] files = cache.listFiles();\n            if (files == null) return;\n            for (File f : files) {\n                if (f != null && f.isFile() && f.getName().startsWith(\"AZCarrom_\") && f.getName().endsWith(\".mp4\")) {\n                    if (!isRunning) f.delete();\n                }\n            }\n        } catch (Throwable ignored) {}\n    }\n\n    private void loadBallAvatarAsync(String rawSrc) {\n        final String src = (rawSrc == null || rawSrc.trim().isEmpty() || rawSrc.startsWith(\"data:image/svg\"))\n            ? \"images/Logo.png\"\n            : rawSrc.trim();\n        if (src.equals(loadedAvatarKey) && ballAvatarBitmap != null) return;\n\n        new Thread(() -> {\n            Bitmap bmp = null;\n            try {\n                if (src.startsWith(\"http://\") || src.startsWith(\"https://\")) {\n                    HttpURLConnection conn = null;\n                    try {\n                        conn = (HttpURLConnection) new URL(src).openConnection();\n                        conn.setConnectTimeout(4500);\n                        conn.setReadTimeout(4500);\n                        conn.setInstanceFollowRedirects(true);\n                        if (conn.getResponseCode() == 200) {\n                            try (InputStream is = conn.getInputStream()) {\n                                Bitmap raw = BitmapFactory.decodeStream(is);\n                                if (raw != null) {\n                                    bmp = Bitmap.createScaledBitmap(raw, 128, 128, true);\n                                    if (bmp != raw) raw.recycle();\n                                }\n                            }\n                        }\n                    } finally {\n                        if (conn != null) conn.disconnect();\n                    }\n                } else {\n                    String assetPath = src.replaceFirst(\"^/+\", \"\");\n                    int qIdx = assetPath.indexOf('?');\n                    if (qIdx != -1) assetPath = assetPath.substring(0, qIdx);\n                    try (InputStream is = getAssets().open(assetPath)) {\n                        Bitmap raw = BitmapFactory.decodeStream(is);\n                        if (raw != null) {\n                            bmp = Bitmap.createScaledBitmap(raw, 128, 128, true);\n                            if (bmp != raw) raw.recycle();\n                        }\n                    }\n                }\n            } catch (Throwable ignored) {}\n\n            // Fallback to built-in Logo.png from assets if remote load failed\n            if (bmp == null) {\n                try (InputStream is = getAssets().open(\"images/Logo.png\")) {\n                    Bitmap raw = BitmapFactory.decodeStream(is);\n                    if (raw != null) {\n                        bmp = Bitmap.createScaledBitmap(raw, 128, 128, true);\n                        if (bmp != raw) raw.recycle();\n                    }\n                } catch (Throwable ignored) {}\n            }\n\n            if (bmp != null) {\n                final Bitmap finalBmp = bmp;\n                loadedAvatarKey = src;\n                ballAvatarBitmap = finalBmp;\n                handler.post(() -> {\n                    if (ballView != null) ballView.setAvatarBitmap(finalBmp);\n                });\n            }\n        }, \"AZBallAvatar\").start();\n    }\n\n    private void probeHardwareAvcOnce() {\n        if (hwProbeDone) return;\n        MediaCodecInfo bestInfo = null;\n        int bestScore = -1;\n        try {\n            MediaCodecInfo[] infos = new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos();\n            for (MediaCodecInfo info : infos) {\n                if (!info.isEncoder()) continue;\n                boolean supportsAvc = false;\n                for (String t : info.getSupportedTypes()) {\n                    if (MediaFormat.MIMETYPE_VIDEO_AVC.equalsIgnoreCase(t)) {\n                        supportsAvc = true;\n                        break;\n                    }\n                }\n                if (!supportsAvc) continue;\n                String name = info.getName() != null ? info.getName().toLowerCase(Locale.US) : \"\";\n                int score = 10;\n                if (Build.VERSION.SDK_INT >= 29) {\n                    if (info.isHardwareAccelerated() && !info.isSoftwareOnly()) score = 100;\n                    else if (!info.isSoftwareOnly()) score = 60;\n                    if (info.isAlias()) score -= 5;\n                } else {\n                    if (!name.startsWith(\"omx.google.\") && !name.startsWith(\"c2.android.\")) score = 100;\n                }\n                if (score > bestScore) {\n                    bestScore = score;\n                    bestInfo = info;\n                }\n            }\n        } catch (Throwable ignored) {}\n        cachedHwAvcInfo = bestInfo;\n        hwProbeDone = true;\n    }\n\n    private static class HwEncoderChoice {\n        final String codecName;\n        final int width;\n        final int height;\n        final int fps;\n        final int shortSide;\n        HwEncoderChoice(String name, int w, int h, int f, int s) {\n            codecName = name; width = w; height = h; fps = f; shortSide = s;\n        }\n    }\n\n    private int alignTo(int val, int align) {\n        int a = Math.max(16, align);\n        return Math.max(320, ((val + (a / 2)) / a) * a);\n    }\n\n    private HwEncoderChoice pickBestHardwareAvcEncoder(int reqShort, int reqFps, boolean portrait, double ratio) {\n        if (!hwProbeDone) probeHardwareAvcOnce();\n        MediaCodecInfo bestInfo = cachedHwAvcInfo;\n\n        int[][] candidates = new int[][]{\n            { reqShort, (reqFps >= 60 && reqShort <= 2160) ? 60 : 30 },\n            { reqShort, 30 },\n            { Math.min(reqShort, 1080), 60 },\n            { Math.min(reqShort, 1080), 30 },\n            { Math.min(reqShort, 720), 60 },\n            { 720, 30 },\n            { 540, 30 }\n        };\n\n        if (bestInfo != null) {\n            try {\n                MediaCodecInfo.CodecCapabilities caps = bestInfo.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC);\n                MediaCodecInfo.VideoCapabilities vCaps = caps != null ? caps.getVideoCapabilities() : null;\n                if (vCaps != null) {\n                    int wAlign = Math.max(16, vCaps.getWidthAlignment());\n                    int hAlign = Math.max(16, vCaps.getHeightAlignment());\n                    for (int[] c : candidates) {\n                        int candShort = c[0];\n                        int candFps = c[1];\n                        int sSide = alignTo(candShort, portrait ? wAlign : hAlign);\n                        int lSide = alignTo((int) Math.round(sSide * ratio), portrait ? hAlign : wAlign);\n                        int w = portrait ? sSide : lSide;\n                        int h = portrait ? lSide : sSide;\n                        if (vCaps.isSizeSupported(w, h) && vCaps.areSizeAndRateSupported(w, h, candFps)) {\n                            return new HwEncoderChoice(bestInfo.getName(), w, h, candFps, sSide);\n                        }\n                        if (candShort <= 1080 && lSide > 1920) {\n                            int cappedL = alignTo(1920, portrait ? hAlign : wAlign);\n                            int cappedS = alignTo((int) Math.round(cappedL / ratio), portrait ? wAlign : hAlign);\n                            int cw = portrait ? cappedS : cappedL;\n                            int ch = portrait ? cappedL : cappedS;\n                            if (vCaps.isSizeSupported(cw, ch) && vCaps.areSizeAndRateSupported(cw, ch, candFps)) {\n                                return new HwEncoderChoice(bestInfo.getName(), cw, ch, candFps, cappedS);\n                            }\n                        }\n                    }\n                }\n            } catch (Throwable ignored) {}\n        }\n\n        int sSide = round16(Math.min(reqShort, 720));\n        int lSide = round16((int) Math.round(sSide * ratio));\n        return new HwEncoderChoice(null, portrait ? sSide : lSide, portrait ? lSide : sSide, 30, sSide);\n    }\n\n    // Called on MAIN THREAD the exact millisecond countdown hits 0 -> ZERO blocking!\n    private void onCountdownZeroInstantOpen() {\n        countdownFinished = true;\n        if (stopRequested || isRunning) return;\n        if (prewarmReady && isVideoCodecStarted) {\n            // Hardware encoder + audio + muxer are ALREADY running! Open gate in < 1 millisecond!\n            openRecordingGateOnMainThread();\n        }\n        // If device was extra slow and prewarm is still finishing, armAndStartPrewarmedPipeline() will call openRecordingGateOnMainThread() the instant it finishes.\n    }\n\n    // Runs in parallel DURING 3..2..1 countdown so 100% of MediaCodec, VirtualDisplay, AudioRecord & MediaMuxer boot completes BEFORE \"1\" ends!\n    private void armAndStartPrewarmedPipeline() {\n        try {\n            if (mediaProjection == null || isRunning || stopRequested || prewarmReady) return;\n\n            String stamp = new SimpleDateFormat(\"yyyyMMdd_HHmmss\", Locale.US).format(new Date());\n            finalFileName = \"AZCarrom_\" + matchCode.replaceAll(\"[^A-Za-z0-9_-]\", \"\") + \"_\" + stamp + \".mp4\";\n            tempOutputFile = new File(getCacheDir(), finalFileName);\n            if (tempOutputFile.exists()) tempOutputFile.delete();\n\n            int reqShort = 1080;\n            int effFps = fpsPref;\n            if (\"8k\".equals(resPref)) reqShort = 4320;\n            else if (\"4k\".equals(resPref)) reqShort = 2160;\n            else if (\"2k\".equals(resPref)) reqShort = 1440;\n            else if (\"720p\".equals(resPref)) reqShort = 720;\n\n            try {\n                ActivityManager amInit = (ActivityManager) getSystemService(ACTIVITY_SERVICE);\n                if (amInit != null) {\n                    ActivityManager.MemoryInfo miInit = new ActivityManager.MemoryInfo();\n                    amInit.getMemoryInfo(miInit);\n                    if (miInit.totalMem < 4_800_000_000L) {\n                        if (\"auto\".equals(bitratePref) && reqShort > 720) reqShort = 720;\n                        else if (reqShort > 1080) reqShort = 1080;\n                        if (effFps > 30) effFps = 30;\n                    }\n                    if (miInit.availMem < 550_000_000L && reqShort > 720) reqShort = 720;\n                }\n            } catch (Throwable ignored) {}\n\n            DisplayMetrics dm = getResources().getDisplayMetrics();\n            int devW = Math.max(360, dm.widthPixels);\n            int devH = Math.max(360, dm.heightPixels);\n            int dpi = dm.densityDpi;\n            boolean portrait = devH >= devW;\n            double ratio = (double) Math.max(devW, devH) / (double) Math.min(devW, devH);\n\n            HwEncoderChoice choice = pickBestHardwareAvcEncoder(reqShort, effFps, portrait, ratio);\n            int bitRate = computeBitrate(choice.shortSide);\n\n            boolean armed = tryStartPrewarmedHardwarePipeline(choice.codecName, choice.width, choice.height, dpi, bitRate, choice.fps);\n            if (armed) {\n                currentVideoBitrate = bitRate;\n                adaptiveSafetyLevel = 0;\n                recentSlowFrames = 0;\n                actualShortSide = choice.shortSide;\n                activeRecW = choice.width;\n                activeRecH = choice.height;\n                activeRecDpi = dpi;\n                activeRecFps = choice.fps;\n            } else {\n                // Single ultra-fast 720p@30fps fallback\n                int fbS = round16(720);\n                int fbL = round16((int) Math.round(fbS * ratio));\n                int fbW = portrait ? fbS : fbL;\n                int fbH = portrait ? fbL : fbS;\n                armed = tryStartPrewarmedHardwarePipeline(null, fbW, fbH, dpi, 7_000_000, 30);\n                if (armed) {\n                    currentVideoBitrate = 7_000_000;\n                    adaptiveSafetyLevel = 0;\n                    recentSlowFrames = 0;\n                    actualShortSide = fbS;\n                    activeRecW = fbW;\n                    activeRecH = fbH;\n                    activeRecDpi = dpi;\n                    activeRecFps = 30;\n                }\n            }\n\n            if (!armed || stopRequested) {\n                releaseCodecPipeline();\n                if (mediaProjection != null) {\n                    try { mediaProjection.stop(); } catch (Throwable ignored) {}\n                    mediaProjection = null;\n                }\n                handler.post(() -> {\n                    removeCountdownView();\n                    Toast.makeText(ScreenRecordService.this, \"Encoder busy. Tap Record again.\", Toast.LENGTH_SHORT).show();\n                    startStandbyForeground();\n                    if (canDrawOverlay()) {\n                        if (ballView == null) showFloatingBall();\n                        else {\n                            ballView.updateState(false, 0L, false, getThemeColors());\n                            wakeBallOpacity();\n                            scheduleBallIdleHide();\n                        }\n                    }\n                });\n                return;\n            }\n\n            prewarmReady = true;\n            if (countdownFinished && !isRunning && !stopRequested) {\n                handler.post(this::openRecordingGateOnMainThread);\n            }\n        } catch (Throwable fatal) {\n            prewarmReady = false;\n            releaseCodecPipeline();\n            handler.post(() -> {\n                removeCountdownView();\n                Toast.makeText(ScreenRecordService.this, \"Rec start failed. Retry.\", Toast.LENGTH_SHORT).show();\n                startStandbyForeground();\n                if (canDrawOverlay() && ballView == null) showFloatingBall();\n            });\n        }\n    }\n\n    // Executes in < 1ms on Main Thread! Zero blocking calls — flips recording gate & starts timer IMMEDIATELY!\n    private void openRecordingGateOnMainThread() {\n        if (isRunning || stopRequested || !prewarmReady || videoCodec == null) return;\n\n        isPaused = false;\n        isFinalizing = false;\n        lastVideoPtsUs = -1L;\n        totalPausedMs = 0L;\n        totalPausedUs = 0L;\n        pauseStartMs = 0L;\n        pauseStartUs = 0L;\n        pauseCount = 0;\n\n        long nowMs = System.currentTimeMillis();\n        startWallMs = nowMs;\n        gateOpenedAtMs = nowMs;\n        baseMonoUs = System.nanoTime() / 1000L;\n        waitingFirstKeyframe = true;\n        recordingGateOpen = true;\n        isRunning = true;\n\n        // Request an instant H.264 sync keyframe so video starts cleanly on the very next frame (~16ms)\n        try {\n            Bundle syncBundle = new Bundle();\n            syncBundle.putInt(MediaCodec.PARAMETER_KEY_REQUEST_SYNC_FRAME, 0);\n            videoCodec.setParameters(syncBundle);\n        } catch (Throwable ignored) {}\n\n        acquireRecWakeLock();\n        registerShakeSensorIfEnabled();\n        showWatermarkOverlay();\n        handler.removeCallbacks(healthWatchdogRunnable);\n        handler.postDelayed(healthWatchdogRunnable, 2500);\n        updateNotificationState();\n\n        lastRenderedTimerSec = -1L;\n        if (hideInRecPref) {\n            removeFloatingBall();\n        } else if (canDrawOverlay()) {\n            if (ballView == null) showFloatingBall();\n            if (ballView != null) {\n                ballView.updateState(true, 0L, false, getThemeColors());\n                wakeBallOpacity();\n                scheduleBallIdleHide();\n            }\n        }\n\n        handler.removeCallbacks(timerRunnable);\n        handler.post(timerRunnable);\n\n        String qLabel = actualShortSide >= 4000 ? \"8K\" : actualShortSide >= 2000 ? \"4K\" : actualShortSide >= 1400 ? \"2K\" : (actualShortSide + \"p\");\n        String audInfo = audioTrackEnabled ? \"Game Audio\" : \"Muted\";\n        Toast.makeText(ScreenRecordService.this, \"Recording started\", Toast.LENGTH_SHORT).show();\n        MainActivity.notifyJsRecorderState(true, qLabel + \" • \" + audInfo);\n    }\n    private void registerShakeSensorIfEnabled() {\n        unregisterShakeSensor();\n        if (!shakeStopPref || sensorManager == null) return;\n        Sensor accel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);\n        if (accel != null) {\n            shakeHits = 0;\n            lastShakeMs = 0L;\n            sensorManager.registerListener(this, accel, SensorManager.SENSOR_DELAY_UI);\n        }\n    }\n\n    private void unregisterShakeSensor() {\n        if (sensorManager != null) {\n            try { sensorManager.unregisterListener(this); } catch (Exception ignored) {}\n        }\n    }\n\n    @Override\n    public void onSensorChanged(SensorEvent event) {\n        if (!isRunning || !shakeStopPref || event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;\n        float gx = event.values[0] / SensorManager.GRAVITY_EARTH;\n        float gy = event.values[1] / SensorManager.GRAVITY_EARTH;\n        float gz = event.values[2] / SensorManager.GRAVITY_EARTH;\n        double gForce = Math.sqrt(gx * gx + gy * gy + gz * gz);\n        if (gForce > 2.65) {\n            long now = System.currentTimeMillis();\n            if (now - lastShakeMs > 220) {\n                if (now - lastShakeMs < 1100) shakeHits++;\n                else shakeHits = 1;\n                lastShakeMs = now;\n                if (shakeHits >= 2) {\n                    shakeHits = 0;\n                    handler.post(this::stopRecordingReturnToStandby);\n                }\n            }\n        }\n    }\n\n    @Override\n    public void onAccuracyChanged(Sensor sensor, int accuracy) {}\n\n    private boolean tryStartPrewarmedHardwarePipeline(String hwCodecName, int w, int h, int dpi, int bitRate, int fps) {\n        try {\n            stopRequested = false;\n            muxerStarted = false;\n            isVideoCodecStarted = false;\n            isAudioCodecStarted = false;\n            videoTrackIndex = -1;\n            audioTrackIndex = -1;\n            totalPausedUs = 0L;\n            pauseStartUs = 0L;\n            muxerInitAtMs = System.currentTimeMillis();\n            videoEosLatch = new CountDownLatch(1);\n\n            directMediaUri = null;\n            directMediaPfd = null;\n            directMediaSavedOk = false;\n            mediaMuxer = null;\n            if (!\"sd\".equals(storagePref) && Build.VERSION.SDK_INT >= 29) {\n                try {\n                    ContentValues cv = new ContentValues();\n                    cv.put(MediaStore.Video.Media.DISPLAY_NAME, finalFileName);\n                    cv.put(MediaStore.Video.Media.MIME_TYPE, \"video/mp4\");\n                    cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + \"/AZCarromArena\");\n                    cv.put(MediaStore.Video.Media.IS_PENDING, 1);\n                    Uri u = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv);\n                    if (u != null) {\n                        ParcelFileDescriptor pfd = getContentResolver().openFileDescriptor(u, \"rw\");\n                        if (pfd != null) {\n                            directMediaUri = u;\n                            directMediaPfd = pfd;\n                            mediaMuxer = new MediaMuxer(pfd.getFileDescriptor(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);\n                        } else {\n                            try { getContentResolver().delete(u, null, null); } catch (Throwable ignored) {}\n                        }\n                    }\n                } catch (Throwable directErr) {\n                    if (directMediaPfd != null) { try { directMediaPfd.close(); } catch (Throwable ignored) {} directMediaPfd = null; }\n                    if (directMediaUri != null) { try { getContentResolver().delete(directMediaUri, null, null); } catch (Throwable ignored) {} directMediaUri = null; }\n                    mediaMuxer = null;\n                }\n            }\n            if (mediaMuxer == null) {\n                mediaMuxer = new MediaMuxer(tempOutputFile.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);\n            }\n\n            MediaFormat vf = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, w, h);\n            vf.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);\n            vf.setInteger(MediaFormat.KEY_BIT_RATE, bitRate);\n            vf.setInteger(MediaFormat.KEY_FRAME_RATE, fps);\n            vf.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 3);\n            vf.setLong(MediaFormat.KEY_REPEAT_PREVIOUS_FRAME_AFTER, 500_000L);\n\n            videoCodec = (hwCodecName != null && !hwCodecName.isEmpty())\n                ? MediaCodec.createByCodecName(hwCodecName)\n                : MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC);\n\n            videoCodec.setCallback(new MediaCodec.Callback() {\n                @Override\n                public void onInputBufferAvailable(MediaCodec codec, int index) {}\n\n                @Override\n                public void onOutputBufferAvailable(MediaCodec codec, int outIdx, MediaCodec.BufferInfo info) {\n                    try {\n                        if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;\n                        // Write ONLY after countdown ends (recordingGateOpen == true) and starting on a clean Keyframe!\n                        if (info.size > 0 && recordingGateOpen && !isPaused && !stopRequested) {\n                            if (waitingFirstKeyframe) {\n                                boolean isKey = (info.flags & MediaCodec.BUFFER_FLAG_KEY_FRAME) != 0;\n                                boolean keyWaitExpired = (System.currentTimeMillis() - gateOpenedAtMs) > 550L;\n                                if (!isKey && !keyWaitExpired) {\n                                    return; // Drop non-keyframe (finally block releases buffer)\n                                }\n                                waitingFirstKeyframe = false;\n                            }\n                            ByteBuffer buf = null;\n                            try { buf = codec.getOutputBuffer(outIdx); } catch (Throwable ignored) {}\n                            if (buf != null) {\n                                synchronized (muxerLock) {\n                                    if (!muxerStarted) tryStartMuxerLocked();\n                                    if (muxerStarted && mediaMuxer != null && videoTrackIndex >= 0) {\n                                        long ptsUs = Math.max(0L, (System.nanoTime() / 1000L) - baseMonoUs - totalPausedUs);\n                                        if (ptsUs <= lastVideoPtsUs) ptsUs = lastVideoPtsUs + 1000L;\n                                        lastVideoPtsUs = ptsUs;\n                                        info.presentationTimeUs = ptsUs;\n                                        buf.position(info.offset);\n                                        buf.limit(info.offset + info.size);\n                                        long w0 = System.currentTimeMillis();\n                                        try { mediaMuxer.writeSampleData(videoTrackIndex, buf, info); } catch (Throwable ignored) {}\n                                        if (System.currentTimeMillis() - w0 > 45L) recentSlowFrames++;\n                                    }\n                                }\n                            }\n                        }\n                    } catch (Throwable ignored) {\n                    } finally {\n                        try { codec.releaseOutputBuffer(outIdx, false); } catch (Throwable ignored) {}\n                        if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {\n                            CountDownLatch latch = videoEosLatch;\n                            if (latch != null) latch.countDown();\n                        }\n                    }\n                }\n\n                @Override\n                public void onError(MediaCodec codec, MediaCodec.CodecException e) {\n                    CountDownLatch latch = videoEosLatch;\n                    if (latch != null) latch.countDown();\n                }\n\n                @Override\n                public void onOutputFormatChanged(MediaCodec codec, MediaFormat format) {\n                    synchronized (muxerLock) {\n                        if (!muxerStarted && videoTrackIndex < 0 && mediaMuxer != null) {\n                            try {\n                                videoTrackIndex = mediaMuxer.addTrack(format);\n                                tryStartMuxerLocked();\n                            } catch (Throwable ignored) {}\n                        }\n                    }\n                }\n            }, videoCodecHandler);\n\n            videoCodec.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);\n            videoInputSurface = videoCodec.createInputSurface();\n\n            // Setup & START Internal Audio during prewarm so audio track registers BEFORE countdown ends!\n            audioTrackEnabled = false;\n            if (!\"mute\".equals(audioPref)\n                    && Build.VERSION.SDK_INT >= 29\n                    && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {\n                audioTrackEnabled = trySetupInternalAudioCapture();\n            }\n\n            videoCodec.start();\n            isVideoCodecStarted = true;\n            virtualDisplay = mediaProjection.createVirtualDisplay(\n                \"AZCarromRecorder\",\n                w, h, dpi,\n                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,\n                videoInputSurface,\n                null, null\n            );\n\n            if (audioTrackEnabled && audioCodec != null && internalAudioRecord != null) {\n                try {\n                    audioCodec.start();\n                    isAudioCodecStarted = true;\n                    internalAudioRecord.startRecording();\n                    audioCaptureThread = new Thread(this::runInternalAudioLoop, \"AZInternalAudio\");\n                    audioCaptureThread.start();\n                } catch (Throwable ae) {\n                    audioTrackEnabled = false;\n                }\n            }\n            return true;\n        } catch (Throwable e) {\n            releaseCodecPipeline();\n            return false;\n        }\n    }\n    private boolean trySetupInternalAudioCapture() {\n        if (Build.VERSION.SDK_INT < 29 || mediaProjection == null) return false;\n        try {\n            AudioPlaybackCaptureConfiguration cfg = new AudioPlaybackCaptureConfiguration.Builder(mediaProjection)\n                .addMatchingUsage(AudioAttributes.USAGE_GAME)\n                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)\n                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)\n                .build();\n\n            AudioFormat afmt = new AudioFormat.Builder()\n                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)\n                .setSampleRate(AUDIO_SAMPLE_RATE)\n                .setChannelMask(AudioFormat.CHANNEL_IN_STEREO)\n                .build();\n\n            int minBuf = AudioRecord.getMinBufferSize(\n                AUDIO_SAMPLE_RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT\n            );\n            int bufBytes = Math.max(minBuf * 2, 8192);\n\n            internalAudioRecord = new AudioRecord.Builder()\n                .setAudioFormat(afmt)\n                .setBufferSizeInBytes(bufBytes)\n                .setAudioPlaybackCaptureConfig(cfg)\n                .build();\n\n            if (internalAudioRecord.getState() != AudioRecord.STATE_INITIALIZED) {\n                internalAudioRecord.release();\n                internalAudioRecord = null;\n                return false;\n            }\n\n            MediaFormat encFmt = MediaFormat.createAudioFormat(\n                MediaFormat.MIMETYPE_AUDIO_AAC, AUDIO_SAMPLE_RATE, AUDIO_CHANNEL_COUNT\n            );\n            encFmt.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);\n            encFmt.setInteger(MediaFormat.KEY_BIT_RATE, 128000);\n            encFmt.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);\n\n            audioCodec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);\n            audioCodec.configure(encFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);\n            return true;\n        } catch (Exception e) {\n            try { if (internalAudioRecord != null) internalAudioRecord.release(); } catch (Exception ignored) {}\n            try { if (audioCodec != null) audioCodec.release(); } catch (Exception ignored) {}\n            internalAudioRecord = null;\n            audioCodec = null;\n            return false;\n        }\n    }\n\n    private void tryStartMuxerLocked() {\n        if (muxerStarted || mediaMuxer == null) return;\n        boolean audioWaitExpired = audioTrackEnabled && audioTrackIndex < 0 && muxerInitAtMs > 0L\n            && (System.currentTimeMillis() - muxerInitAtMs > 1600L);\n        if (audioWaitExpired) audioTrackEnabled = false;\n        if (videoTrackIndex >= 0 && (!audioTrackEnabled || audioTrackIndex >= 0)) {\n            try {\n                mediaMuxer.start();\n                muxerStarted = true;\n            } catch (Throwable ignored) {}\n        }\n    }\n\n    private void runInternalAudioLoop() {\n        try {\n            try { Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO); } catch (Throwable ignored) {}\n            byte[] pcmBuf = new byte[4096];\n            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();\n            long totalFrames = 0L;\n            long lastAudioPtsUs = -1L;\n            boolean formatPrimed = false;\n\n            while (!stopRequested && audioTrackEnabled) {\n                AudioRecord ar = internalAudioRecord;\n                MediaCodec ac = audioCodec;\n                if (ar == null || ac == null) break;\n\n                int read = 0;\n                try { read = ar.read(pcmBuf, 0, pcmBuf.length); } catch (Throwable e) { break; }\n                if (read > 0) {\n                    boolean shouldFeed = (recordingGateOpen && !isPaused) || !formatPrimed;\n                    if (shouldFeed) {\n                        int inIdx = -1;\n                        try { inIdx = ac.dequeueInputBuffer(10000); } catch (Throwable ignored) {}\n                        if (inIdx >= 0) {\n                            ByteBuffer inBuf = null;\n                            try { inBuf = ac.getInputBuffer(inIdx); } catch (Throwable ignored) {}\n                            if (inBuf != null) {\n                                inBuf.clear();\n                                int toCopy = Math.min(read, inBuf.capacity());\n                                inBuf.put(pcmBuf, 0, toCopy);\n                                long ptsUs = recordingGateOpen ? ((totalFrames * 1_000_000L) / AUDIO_SAMPLE_RATE) : 0L;\n                                if (!recordingGateOpen) formatPrimed = true;\n                                try { ac.queueInputBuffer(inIdx, 0, toCopy, ptsUs, 0); } catch (Throwable ignored) {}\n                            }\n                        }\n                    }\n                    if (recordingGateOpen && !isPaused) totalFrames += (read / (AUDIO_CHANNEL_COUNT * 2L));\n                }\n                lastAudioPtsUs = drainAudioEncoder(info, lastAudioPtsUs, false);\n            }\n            try {\n                MediaCodec ac = audioCodec;\n                if (ac != null && audioTrackEnabled && isAudioCodecStarted) {\n                    int inIdx = ac.dequeueInputBuffer(10000);\n                    if (inIdx >= 0) {\n                        long ptsUs = (totalFrames * 1_000_000L) / AUDIO_SAMPLE_RATE;\n                        ac.queueInputBuffer(inIdx, 0, 0, ptsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM);\n                    }\n                    drainAudioEncoder(info, lastAudioPtsUs, true);\n                }\n            } catch (Throwable ignored) {}\n        } catch (Throwable ignored) {}\n    }\n\n    private long drainAudioEncoder(MediaCodec.BufferInfo info, long lastPtsUs, boolean untilEos) {\n        long deadline = System.currentTimeMillis() + 150L;\n        while (true) {\n            MediaCodec ac = audioCodec;\n            if (ac == null) break;\n            int outIdx;\n            try { outIdx = ac.dequeueOutputBuffer(info, untilEos ? 10000 : 0); } catch (Throwable e) { break; }\n            if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {\n                if (!untilEos || System.currentTimeMillis() > deadline) break;\n            } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {\n                synchronized (muxerLock) {\n                    if (muxerStarted) {\n                        audioTrackEnabled = false;\n                    } else if (audioTrackIndex < 0 && mediaMuxer != null) {\n                        try {\n                            audioTrackIndex = mediaMuxer.addTrack(ac.getOutputFormat());\n                            tryStartMuxerLocked();\n                        } catch (Throwable e) {\n                            audioTrackEnabled = false;\n                        }\n                    }\n                }\n            } else if (outIdx >= 0) {\n                ByteBuffer buf = null;\n                try { buf = ac.getOutputBuffer(outIdx); } catch (Throwable ignored) {}\n                if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;\n                if (info.size > 0 && buf != null && recordingGateOpen && !isPaused) {\n                    synchronized (muxerLock) {\n                        if (muxerStarted && mediaMuxer != null && audioTrackIndex >= 0) {\n                            long ptsUs = info.presentationTimeUs;\n                            if (ptsUs <= lastPtsUs) ptsUs = lastPtsUs + 1000L;\n                            lastPtsUs = ptsUs;\n                            info.presentationTimeUs = ptsUs;\n                            buf.position(info.offset);\n                            buf.limit(info.offset + info.size);\n                            try { mediaMuxer.writeSampleData(audioTrackIndex, buf, info); } catch (Throwable ignored) {}\n                        }\n                    }\n                }\n                try { ac.releaseOutputBuffer(outIdx, false); } catch (Throwable ignored) {}\n                if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;\n            }\n        }\n        return lastPtsUs;\n    }\n    private synchronized void releaseCodecPipeline() {\n        stopRequested = true;\n        recordingGateOpen = false;\n        prewarmReady = false;\n        isAudioCodecStarted = false;\n\n        // Stop AudioRecord FIRST so blocking ar.read() exits in 0ms instead of hanging 1000ms!\n        if (internalAudioRecord != null) {\n            try { internalAudioRecord.stop(); } catch (Throwable ignored) {}\n        }\n        if (videoCodec != null && isVideoCodecStarted) {\n            try { videoCodec.signalEndOfInputStream(); } catch (Throwable ignored) {}\n            CountDownLatch latch = videoEosLatch;\n            if (latch != null) {\n                try { latch.await(320, TimeUnit.MILLISECONDS); } catch (Throwable ignored) {}\n            }\n        }\n        if (audioCaptureThread != null) {\n            try { audioCaptureThread.join(350); } catch (Throwable ignored) {}\n            audioCaptureThread = null;\n        }\n        if (virtualDisplay != null) {\n            try { virtualDisplay.release(); } catch (Throwable ignored) {}\n            virtualDisplay = null;\n        }\n        if (videoCodec != null) {\n            if (isVideoCodecStarted) {\n                try { videoCodec.stop(); } catch (Throwable ignored) {}\n            }\n            try { videoCodec.release(); } catch (Throwable ignored) {}\n            videoCodec = null;\n        }\n        isVideoCodecStarted = false;\n        videoEosLatch = null;\n        if (videoInputSurface != null) {\n            try { videoInputSurface.release(); } catch (Throwable ignored) {}\n            videoInputSurface = null;\n        }\n        if (internalAudioRecord != null) {\n            try { internalAudioRecord.stop(); } catch (Throwable ignored) {}\n            try { internalAudioRecord.release(); } catch (Throwable ignored) {}\n            internalAudioRecord = null;\n        }\n        if (audioCodec != null) {\n            try { audioCodec.stop(); } catch (Throwable ignored) {}\n            try { audioCodec.release(); } catch (Throwable ignored) {}\n            audioCodec = null;\n        }\n        boolean hadWrittenVideo = false;\n        synchronized (muxerLock) {\n            if (mediaMuxer != null) {\n                if (muxerStarted) {\n                    try { mediaMuxer.stop(); hadWrittenVideo = true; } catch (Throwable ignored) {}\n                }\n                try { mediaMuxer.release(); } catch (Throwable ignored) {}\n                mediaMuxer = null;\n                muxerStarted = false;\n            }\n        }\n        if (directMediaPfd != null) {\n            try { directMediaPfd.close(); } catch (Throwable ignored) {}\n            directMediaPfd = null;\n        }\n        if (directMediaUri != null) {\n            Uri finishedUri = directMediaUri;\n            directMediaUri = null;\n            if (hadWrittenVideo && Build.VERSION.SDK_INT >= 29) {\n                try {\n                    ContentValues doneCv = new ContentValues();\n                    doneCv.put(MediaStore.Video.Media.IS_PENDING, 0);\n                    getContentResolver().update(finishedUri, doneCv, null, null);\n                    directMediaSavedOk = true;\n                } catch (Throwable ignored) {}\n            } else {\n                try { getContentResolver().delete(finishedUri, null, null); } catch (Throwable ignored) {}\n            }\n        }\n    }\n    private int computeBitrate(int shortSide) {\n        if (\"12\".equals(bitratePref)) return 10_000_000;\n        if (\"24\".equals(bitratePref)) return 18_000_000;\n        if (\"40\".equals(bitratePref)) return 28_000_000;\n        if (shortSide >= 4000) return 32_000_000;\n        if (shortSide >= 2000) return 20_000_000;\n        if (shortSide >= 1400) return 12_000_000;\n        if (shortSide >= 1000) return 5_500_000;\n        return 3_800_000;\n    }\n\n    private int round16(int val) { return Math.max(320, ((val + 8) / 16) * 16); }\n\n    // ================= FLOATING BALL + PIXEL-PERFECT SYMMETRIC RADIAL ARC =================\n    private void showFloatingBall() {\n        if (windowManager == null) return;\n        removeFloatingBall();\n\n        final int ballSize = dp(48);\n        ballView = new FloatingBallView(this);\n        if (ballAvatarBitmap != null) ballView.setAvatarBitmap(ballAvatarBitmap);\n        ballView.updateState(isRunning, getElapsedRecordingSeconds(), isPaused, getThemeColors());\n\n        ballParams = new WindowManager.LayoutParams(\n            ballSize,\n            ballSize,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE\n                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN\n                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,\n            PixelFormat.TRANSLUCENT\n        );\n        ballParams.gravity = Gravity.TOP | Gravity.START;\n        isBallDockedLeft = true;\n        isBallTucked = false;\n        ballParams.x = dp(8);\n        ballParams.y = dp(220);\n\n        ballView.setOnTouchListener(new View.OnTouchListener() {\n            private int startX, startY;\n            private float downX, downY;\n            private boolean dragged;\n            private long lastMoveUpdateMs = 0L;\n\n            @Override\n            public boolean onTouch(View v, MotionEvent ev) {\n                switch (ev.getActionMasked()) {\n                    case MotionEvent.ACTION_DOWN:\n                        cancelBallIdleTimer();\n                        if (ballSnapAnim != null) ballSnapAnim.cancel();\n                        closeRadialMenu();\n                        wakeBallOpacity();\n                        startX = ballParams.x;\n                        startY = ballParams.y;\n                        downX = ev.getRawX();\n                        downY = ev.getRawY();\n                        dragged = false;\n                        return true;\n\n                    case MotionEvent.ACTION_MOVE:\n                        int dx = Math.round(ev.getRawX() - downX);\n                        int dy = Math.round(ev.getRawY() - downY);\n                        int slop = Math.max(dp(14), ViewConfiguration.get(ScreenRecordService.this).getScaledTouchSlop());\n                        if (Math.abs(dx) > slop || Math.abs(dy) > slop) dragged = true;\n                        if (dragged) {\n                            long now = System.currentTimeMillis();\n                            if (now - lastMoveUpdateMs < 14L) return true;\n                            lastMoveUpdateMs = now;\n                            DisplayMetrics dm = getResources().getDisplayMetrics();\n                            ballParams.x = clamp(startX + dx, -ballSize / 3, dm.widthPixels - (ballSize * 2) / 3);\n                            ballParams.y = clamp(startY + dy, dp(48), dm.heightPixels - ballSize - dp(48));\n                            isBallTucked = false;\n                            try { windowManager.updateViewLayout(ballView, ballParams); } catch (Exception ignored) {}\n                        }\n                        return true;\n\n                    case MotionEvent.ACTION_UP:\n                    case MotionEvent.ACTION_CANCEL:\n                        if (!dragged) {\n                            if (isBallTucked) untuckBallAndOpenMenu();\n                            else toggleRadialMenu();\n                        } else {\n                            snapBallToNearestEdge();\n                        }\n                        return true;\n                }\n                return false;\n            }\n        });\n\n        try {\n            windowManager.addView(ballView, ballParams);\n            scheduleBallIdleHide();\n        } catch (Exception ignored) {}\n    }\n\n    private void wakeBallOpacity() {\n        if (ballView != null) ballView.animate().alpha(1f).setDuration(140).start();\n    }\n\n    private void cancelBallIdleTimer() { handler.removeCallbacks(autoHideBallRunnable); }\n\n    private void scheduleBallIdleHide() {\n        cancelBallIdleTimer();\n        handler.postDelayed(autoHideBallRunnable, 2600);\n    }\n\n    private void snapBallToNearestEdge() {\n        if (ballView == null || ballParams == null || windowManager == null) return;\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int ballSize = ballParams.width;\n        isBallDockedLeft = (ballParams.x + ballSize / 2) < (dm.widthPixels / 2);\n        int targetX = isBallDockedLeft ? dp(8) : (dm.widthPixels - ballSize - dp(8));\n        isBallTucked = false;\n        animateBallX(targetX, 190, this::scheduleBallIdleHide);\n    }\n\n    private void tuckBallToEdge() {\n        if (ballView == null || ballParams == null || windowManager == null) return;\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int ballSize = ballParams.width;\n        int tuckHide = Math.round(ballSize * 0.36f);\n        int targetX = isBallDockedLeft ? (-tuckHide) : (dm.widthPixels - ballSize + tuckHide);\n        isBallTucked = true;\n        ballView.animate().alpha(0.32f).setDuration(260).start();\n        animateBallX(targetX, 260, null);\n    }\n\n    private void untuckBallAndOpenMenu() {\n        if (ballView == null || ballParams == null) return;\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int ballSize = ballParams.width;\n        int targetX = isBallDockedLeft ? dp(10) : (dm.widthPixels - ballSize - dp(10));\n        isBallTucked = false;\n        wakeBallOpacity();\n        animateBallX(targetX, 160, this::openRadialMenu);\n    }\n\n    private void animateBallX(int targetX, int durationMs, Runnable onEnd) {\n        if (ballSnapAnim != null) ballSnapAnim.cancel();\n        final int fromX = ballParams.x;\n        ballSnapAnim = ValueAnimator.ofInt(fromX, targetX);\n        ballSnapAnim.setDuration(durationMs);\n        ballSnapAnim.setInterpolator(new DecelerateInterpolator());\n        ballSnapAnim.addUpdateListener(anim -> {\n            if (ballView == null || ballParams == null || windowManager == null) return;\n            ballParams.x = (Integer) anim.getAnimatedValue();\n            try { windowManager.updateViewLayout(ballView, ballParams); } catch (Exception ignored) {}\n        });\n        ballSnapAnim.start();\n        if (onEnd != null) handler.postDelayed(onEnd, durationMs + 10);\n    }\n\n    private void toggleRadialMenu() {\n        if (radialMenuRoot != null) {\n            closeRadialMenu();\n            scheduleBallIdleHide();\n        } else {\n            openRadialMenu();\n        }\n    }\n\n    private void openRadialMenu() {\n        if (!canDrawOverlay() || windowManager == null || ballView == null || ballParams == null) return;\n        closeRadialMenu();\n        cancelBallIdleTimer();\n        wakeBallOpacity();\n\n        final ThemeColors tc = getThemeColors();\n        final int btnSize = dp(44);\n        final int radius = dp(76);\n\n        // Standby Menu (5 Symmetric Icons): Record, Open Carrom Game, Brush, Settings, Close Ball\n        // Recording Menu (4 Symmetric Icons): Pause/Resume, Stop, Brush, Settings\n        final int[] types = isRunning\n            ? new int[]{\n                isPaused ? VectorCircleButton.ICON_PLAY : VectorCircleButton.ICON_PAUSE,\n                VectorCircleButton.ICON_STOP,\n                VectorCircleButton.ICON_BRUSH,\n                VectorCircleButton.ICON_SETTINGS\n            }\n            : new int[]{\n                VectorCircleButton.ICON_RECORD,\n                VectorCircleButton.ICON_GAME,\n                VectorCircleButton.ICON_BRUSH,\n                VectorCircleButton.ICON_SETTINGS,\n                VectorCircleButton.ICON_CLOSE\n            };\n\n        final double[] anglesDeg = isRunning\n            ? (isBallDockedLeft ? new double[]{ -69.0, -23.0, 23.0, 69.0 } : new double[]{ -111.0, -157.0, 157.0, 111.0 })\n            : (isBallDockedLeft ? new double[]{ -78.0, -39.0, 0.0, 39.0, 78.0 } : new double[]{ -102.0, -141.0, 180.0, 141.0, 102.0 });\n\n        radialMenuRoot = new FrameLayout(this);\n        radialMenuRoot.setBackgroundColor(Color.parseColor(\"#22000000\"));\n        radialMenuRoot.setOnClickListener(v -> {\n            closeRadialMenu();\n            scheduleBallIdleHide();\n        });\n\n        WindowManager.LayoutParams menuLp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE\n                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN\n                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,\n            PixelFormat.TRANSLUCENT\n        );\n        try {\n            windowManager.addView(radialMenuRoot, menuLp);\n        } catch (Exception ignored) {\n            radialMenuRoot = null;\n            return;\n        }\n\n        // Measure exact screen coordinates of BOTH ball and menu root so status-bar offset is 0px!\n        radialMenuRoot.post(() -> {\n            if (radialMenuRoot == null || ballView == null) return;\n            int[] ballLoc = new int[2];\n            int[] rootLoc = new int[2];\n            ballView.getLocationOnScreen(ballLoc);\n            radialMenuRoot.getLocationOnScreen(rootLoc);\n\n            float cx = (ballLoc[0] - rootLoc[0]) + ballView.getWidth() / 2f;\n            float cy = (ballLoc[1] - rootLoc[1]) + ballView.getHeight() / 2f;\n            int rootW = radialMenuRoot.getWidth();\n            int rootH = radialMenuRoot.getHeight();\n            cy = clamp(Math.round(cy), radius + btnSize, Math.max(radius + btnSize, rootH - radius - btnSize));\n\n            for (int i = 0; i < types.length; i++) {\n                final int iconType = types[i];\n                VectorCircleButton btn = new VectorCircleButton(ScreenRecordService.this, iconType, tc);\n\n                double rad = Math.toRadians(anglesDeg[i]);\n                int bx = Math.round((float) (cx + radius * Math.cos(rad) - btnSize / 2f));\n                int by = Math.round((float) (cy + radius * Math.sin(rad) - btnSize / 2f));\n                bx = clamp(bx, dp(6), Math.max(dp(6), rootW - btnSize - dp(6)));\n                by = clamp(by, dp(24), Math.max(dp(24), rootH - btnSize - dp(24)));\n\n                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(btnSize, btnSize);\n                lp.leftMargin = bx;\n                lp.topMargin = by;\n\n                btn.setScaleX(0.3f);\n                btn.setScaleY(0.3f);\n                btn.setAlpha(0f);\n                btn.animate()\n                    .scaleX(1f).scaleY(1f).alpha(1f)\n                    .setStartDelay(i * 20L)\n                    .setDuration(165)\n                    .setInterpolator(new DecelerateInterpolator())\n                    .start();\n\n                btn.setOnClickListener(v -> {\n                    closeRadialMenu();\n                    if (iconType == VectorCircleButton.ICON_RECORD) {\n                        requestRecordStartFromBall();\n                    } else if (iconType == VectorCircleButton.ICON_GAME) {\n                        launchCarromOrHome();\n                        scheduleBallIdleHide();\n                    } else if (iconType == VectorCircleButton.ICON_PAUSE || iconType == VectorCircleButton.ICON_PLAY) {\n                        togglePauseResume();\n                        scheduleBallIdleHide();\n                    } else if (iconType == VectorCircleButton.ICON_STOP) {\n                        stopRecordingReturnToStandby();\n                    } else if (iconType == VectorCircleButton.ICON_BRUSH) {\n                        openBrushOverlay();\n                    } else if (iconType == VectorCircleButton.ICON_SETTINGS) {\n                        openQuickSettingsOverlay();\n                    } else if (iconType == VectorCircleButton.ICON_CLOSE) {\n                        closeEverythingAndStopService();\n                    }\n                });\n                radialMenuRoot.addView(btn, lp);\n            }\n        });\n    }\n\n    private void closeRadialMenu() {\n        if (radialMenuRoot != null && windowManager != null) {\n            try { windowManager.removeView(radialMenuRoot); } catch (Exception ignored) {}\n            radialMenuRoot = null;\n        }\n    }\n\n    // ================= THEME-SYNCED IN-POPUP QUICK SETTINGS (DARK + LIGHT MODE) =================\n    private void openQuickSettingsOverlay() {\n        if (!canDrawOverlay() || windowManager == null) return;\n        closeQuickSettingsOverlay();\n        cancelBallIdleTimer();\n\n        final ThemeColors tc = getThemeColors();\n\n        quickSettingsRoot = new FrameLayout(this);\n        quickSettingsRoot.setBackgroundColor(Color.parseColor(\"#A8050812\"));\n        quickSettingsRoot.setOnClickListener(v -> {\n            closeQuickSettingsOverlay();\n            scheduleBallIdleHide();\n        });\n\n        LinearLayout card = new LinearLayout(this);\n        card.setOrientation(LinearLayout.VERTICAL);\n        card.setPadding(dp(16), dp(15), dp(16), dp(14));\n        card.setClickable(true);\n        GradientDrawable cardBg = new GradientDrawable();\n        cardBg.setColor(tc.bgCard);\n        cardBg.setCornerRadius(dp(20));\n        cardBg.setStroke(dp(1), tc.accent);\n        card.setBackground(cardBg);\n\n        TextView head = new TextView(this);\n        head.setText(\"Recorder Settings\");\n        head.setTextColor(tc.textPrimary);\n        head.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);\n        head.setTypeface(Typeface.DEFAULT_BOLD);\n        card.addView(head);\n\n        // 1. Dark / Light Theme Switch\n        addQuickSettingGroup(card, tc, \"Theme Mode\",\n            new String[]{ \"Dark Mode\", \"Light Mode\" },\n            new String[]{ \"dark\", \"light\" },\n            themeModePref, val -> {\n                themeModePref = val;\n                persistSettings();\n                MainActivity.notifyJsThemeChange(val);\n                if (ballView != null) ballView.updateState(isRunning, getElapsedRecordingSeconds(), isPaused, getThemeColors());\n                openQuickSettingsOverlay(); // Instantly repaint settings dialog in chosen theme!\n            });\n\n        // 2. Resolution\n        addQuickSettingGroup(card, tc, \"Resolution\",\n            new String[]{ \"720p\", \"1080p\", \"2K\", \"4K\", \"8K\" },\n            new String[]{ \"720p\", \"1080p\", \"2k\", \"4k\", \"8k\" },\n            resPref, val -> resPref = val);\n\n        // 3. FPS\n        addQuickSettingGroup(card, tc, \"Frame Rate (FPS)\",\n            new String[]{ \"30 FPS\", \"60 FPS\" },\n            new String[]{ \"30\", \"60\" },\n            String.valueOf(fpsPref), val -> fpsPref = Integer.parseInt(val));\n\n        // 4. Sound (Internal Game / Mute)\n        addQuickSettingGroup(card, tc, \"Sound (Zero Mic)\",\n            new String[]{ \"Internal Game\", \"Mute\" },\n            new String[]{ \"internal\", \"mute\" },\n            audioPref, val -> audioPref = val);\n\n        // 5. Storage\n        addQuickSettingGroup(card, tc, \"Save Location\",\n            new String[]{ \"Internal Gallery\", \"SD Card\" },\n            new String[]{ \"internal\", \"sd\" },\n            storagePref, val -> storagePref = val);\n\n        // 6. Hide Ball in Video + Shake-to-Stop\n        addQuickSettingGroup(card, tc, \"Recording Ball Visibility\",\n            new String[]{ \"Auto-Fade Edge\", \"Hide (Clean Video)\" },\n            new String[]{ \"false\", \"true\" },\n            String.valueOf(hideInRecPref), val -> hideInRecPref = \"true\".equals(val));\n\n        addQuickSettingGroup(card, tc, \"Shake Phone to Stop\",\n            new String[]{ \"ON\", \"OFF\" },\n            new String[]{ \"true\", \"false\" },\n            String.valueOf(shakeStopPref), val -> shakeStopPref = \"true\".equals(val));\n\n        TextView doneBtn = new TextView(this);\n        doneBtn.setText(\"Save & Close\");\n        doneBtn.setTextColor(Color.WHITE);\n        doneBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);\n        doneBtn.setTypeface(Typeface.DEFAULT_BOLD);\n        doneBtn.setGravity(Gravity.CENTER);\n        doneBtn.setPadding(dp(12), dp(10), dp(12), dp(10));\n        GradientDrawable doneBg = new GradientDrawable();\n        doneBg.setColor(tc.accent);\n        doneBg.setCornerRadius(dp(12));\n        doneBtn.setBackground(doneBg);\n        LinearLayout.LayoutParams doneLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        doneLp.topMargin = dp(12);\n        card.addView(doneBtn, doneLp);\n\n        doneBtn.setOnClickListener(v -> {\n            persistSettings();\n            closeQuickSettingsOverlay();\n            if (isRunning) {\n                registerShakeSensorIfEnabled();\n                if (hideInRecPref) {\n                    removeFloatingBall();\n                    Toast.makeText(this, \"Ball hidden • Shake phone or use Notification to Stop\", Toast.LENGTH_LONG).show();\n                } else if (ballView == null) {\n                    showFloatingBall();\n                } else {\n                    scheduleBallIdleHide();\n                }\n            } else {\n                if (ballView != null) ballView.updateState(false, 0L, false, getThemeColors());\n                scheduleBallIdleHide();\n            }\n        });\n\n        DisplayMetrics dm = getResources().getDisplayMetrics();\n        int cardW = Math.min(dp(325), Math.round(dm.widthPixels * 0.90f));\n        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(\n            cardW, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER\n        );\n        quickSettingsRoot.addView(card, cardLp);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        try { windowManager.addView(quickSettingsRoot, lp); } catch (Exception ignored) { quickSettingsRoot = null; }\n    }\n\n    private interface StrPickListener { void onPick(String val); }\n\n    private void addQuickSettingGroup(LinearLayout parent, ThemeColors tc, String title, String[] labels, String[] vals, String currentVal, StrPickListener listener) {\n        TextView lbl = new TextView(this);\n        lbl.setText(title);\n        lbl.setTextColor(tc.textSecondary);\n        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);\n        lbl.setTypeface(Typeface.DEFAULT_BOLD);\n        LinearLayout.LayoutParams lblLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        lblLp.topMargin = dp(7);\n        lblLp.bottomMargin = dp(4);\n        parent.addView(lbl, lblLp);\n\n        LinearLayout row = new LinearLayout(this);\n        row.setOrientation(LinearLayout.HORIZONTAL);\n        final TextView[] pills = new TextView[labels.length];\n\n        for (int i = 0; i < labels.length; i++) {\n            final int idx = i;\n            TextView pill = new TextView(this);\n            pill.setText(labels[i]);\n            pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f);\n            pill.setTypeface(Typeface.DEFAULT_BOLD);\n            pill.setGravity(Gravity.CENTER);\n            pill.setPadding(dp(5), dp(7), dp(5), dp(7));\n            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);\n            if (i > 0) plp.leftMargin = dp(5);\n            pill.setLayoutParams(plp);\n            styleQuickPill(pill, tc, vals[i].equals(currentVal));\n            pills[i] = pill;\n\n            pill.setOnClickListener(v -> {\n                for (int j = 0; j < pills.length; j++) styleQuickPill(pills[j], tc, j == idx);\n                listener.onPick(vals[idx]);\n            });\n            row.addView(pill);\n        }\n        parent.addView(row);\n    }\n\n    private void styleQuickPill(TextView tv, ThemeColors tc, boolean active) {\n        GradientDrawable bg = new GradientDrawable();\n        bg.setCornerRadius(dp(9));\n        if (active) {\n            int tintBg = Color.argb(46, Color.red(tc.accent), Color.green(tc.accent), Color.blue(tc.accent));\n            bg.setColor(tintBg);\n            bg.setStroke(dp(1), tc.accent);\n            tv.setTextColor(tc.isLight ? tc.textPrimary : tc.accent);\n        } else {\n            bg.setColor(tc.bgSurface);\n            bg.setStroke(dp(1), tc.borderSubtle);\n            tv.setTextColor(tc.textSecondary);\n        }\n        tv.setBackground(bg);\n    }\n\n    private void closeQuickSettingsOverlay() {\n        if (quickSettingsRoot != null && windowManager != null) {\n            try { windowManager.removeView(quickSettingsRoot); } catch (Exception ignored) {}\n            quickSettingsRoot = null;\n        }\n    }\n\n    private void togglePauseResume() {\n        if (!isRunning) return;\n        if (!isPaused) {\n            isPaused = true;\n            pauseStartMs = System.currentTimeMillis();\n            pauseStartUs = System.nanoTime() / 1000L;\n            pauseCount++;\n            Toast.makeText(this, \"Paused\", Toast.LENGTH_SHORT).show();\n        } else {\n            if (pauseStartMs > 0) { totalPausedMs += (System.currentTimeMillis() - pauseStartMs); pauseStartMs = 0L; }\n            if (pauseStartUs > 0) { totalPausedUs += ((System.nanoTime() / 1000L) - pauseStartUs); pauseStartUs = 0L; }\n            isPaused = false;\n            Toast.makeText(this, \"Resumed\", Toast.LENGTH_SHORT).show();\n        }\n        if (ballView != null) ballView.updateState(true, getElapsedRecordingSeconds(), isPaused, getThemeColors());\n        updateNotificationState();\n    }\n\n    // ================= XRECORDER PRO FLOATING DRAGGABLE BRUSH (SHAPES + CUSTOM COLOR) =================\n    private void openBrushOverlay() {\n        if (!canDrawOverlay() || windowManager == null) return;\n        closeBrushOverlay();\n        cancelBallIdleTimer();\n\n        final ThemeColors tc = getThemeColors();\n        final DisplayMetrics dm = getResources().getDisplayMetrics();\n\n        brushRoot = new FrameLayout(this);\n        brushCanvas = new BrushCanvasView(this);\n        brushRoot.addView(brushCanvas, new FrameLayout.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT\n        ));\n\n        // Floating draggable container (holds expandable Custom Color/Size panel + main toolbar pill)\n        final LinearLayout floatingWrapper = new LinearLayout(this);\n        floatingWrapper.setOrientation(LinearLayout.VERTICAL);\n        floatingWrapper.setGravity(Gravity.CENTER_HORIZONTAL);\n\n        // ---- Expandable Color & Stroke Size Panel (Hidden until Color Dot is tapped) ----\n        final LinearLayout colorPanel = new LinearLayout(this);\n        colorPanel.setOrientation(LinearLayout.VERTICAL);\n        colorPanel.setPadding(dp(10), dp(9), dp(10), dp(9));\n        colorPanel.setVisibility(View.GONE);\n        GradientDrawable cpBg = new GradientDrawable();\n        cpBg.setColor(tc.bgCard);\n        cpBg.setCornerRadius(dp(18));\n        cpBg.setStroke(dp(1), tc.accent);\n        colorPanel.setBackground(cpBg);\n\n        // Row 1: 8 Crisp Preset Color Swatches\n        LinearLayout swatchRow = new LinearLayout(this);\n        swatchRow.setOrientation(LinearLayout.HORIZONTAL);\n        swatchRow.setGravity(Gravity.CENTER);\n        int[] presetColors = new int[]{\n            Color.parseColor(\"#FF3B6B\"),\n            Color.parseColor(\"#00F3FF\"),\n            Color.parseColor(\"#FBBF24\"),\n            Color.parseColor(\"#10B981\"),\n            Color.parseColor(\"#A855F7\"),\n            Color.parseColor(\"#FB923C\"),\n            Color.WHITE,\n            Color.parseColor(\"#111827\")\n        };\n        final ColorSwatchView[] swatches = new ColorSwatchView[presetColors.length];\n        final ColorTriggerView colorTriggerBtn = new ColorTriggerView(this, presetColors[0], tc);\n        final SizeDotButton[] sizeBtns = new SizeDotButton[4];\n        final float[] strokeSizes = new float[]{ 6f, 11f, 17f, 24f };\n\n        for (int i = 0; i < presetColors.length; i++) {\n            final int idx = i;\n            final int col = presetColors[i];\n            ColorSwatchView sw = new ColorSwatchView(this, col, tc.isLight);\n            sw.setSelectedState(i == 0);\n            LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(dp(26), dp(26));\n            slp.leftMargin = dp(3);\n            slp.rightMargin = dp(3);\n            sw.setLayoutParams(slp);\n            swatches[i] = sw;\n\n            sw.setOnClickListener(v -> {\n                for (int j = 0; j < swatches.length; j++) swatches[j].setSelectedState(j == idx);\n                brushCanvas.setBrushColor(col);\n                colorTriggerBtn.setCurrentColor(col);\n                for (SizeDotButton sb : sizeBtns) {\n                    if (sb != null) sb.setPreviewColor(col);\n                }\n            });\n            swatchRow.addView(sw);\n        }\n        colorPanel.addView(swatchRow);\n\n        // Row 2: Custom Rainbow Spectrum Color Picker Bar (Pick ANY color!)\n        final HueColorBarView hueBar = new HueColorBarView(this, presetColors[0], pickedColor -> {\n            for (ColorSwatchView sw : swatches) sw.setSelectedState(false);\n            brushCanvas.setBrushColor(pickedColor);\n            colorTriggerBtn.setCurrentColor(pickedColor);\n            for (SizeDotButton sb : sizeBtns) {\n                if (sb != null) sb.setPreviewColor(pickedColor);\n            }\n        });\n        LinearLayout.LayoutParams hueLp = new LinearLayout.LayoutParams(\n            Math.min(dp(256), dm.widthPixels - dp(64)), dp(26)\n        );\n        hueLp.topMargin = dp(8);\n        hueLp.gravity = Gravity.CENTER_HORIZONTAL;\n        colorPanel.addView(hueBar, hueLp);\n\n        // Row 3: 4 Visual Stroke Size Dots\n        LinearLayout sizeRow = new LinearLayout(this);\n        sizeRow.setOrientation(LinearLayout.HORIZONTAL);\n        sizeRow.setGravity(Gravity.CENTER);\n        LinearLayout.LayoutParams sizeRowLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        sizeRowLp.topMargin = dp(7);\n        sizeRowLp.gravity = Gravity.CENTER_HORIZONTAL;\n\n        for (int i = 0; i < strokeSizes.length; i++) {\n            final int sIdx = i;\n            final float wVal = strokeSizes[i];\n            SizeDotButton sBtn = new SizeDotButton(this, i, presetColors[0], tc);\n            sBtn.setActiveState(i == 1);\n            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(dp(30), dp(30));\n            blp.leftMargin = dp(6);\n            blp.rightMargin = dp(6);\n            sizeBtns[i] = sBtn;\n\n            sBtn.setOnClickListener(v -> {\n                for (int j = 0; j < sizeBtns.length; j++) sizeBtns[j].setActiveState(j == sIdx);\n                brushCanvas.setStrokeWidthPx(wVal);\n            });\n            sizeRow.addView(sBtn, blp);\n        }\n        colorPanel.addView(sizeRow, sizeRowLp);\n\n        LinearLayout.LayoutParams cpLp = new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        );\n        cpLp.bottomMargin = dp(8);\n        floatingWrapper.addView(colorPanel, cpLp);\n\n        // ---- Main XRecorder Draggable Floating Toolbar Pill ----\n        LinearLayout mainBar = new LinearLayout(this);\n        mainBar.setOrientation(LinearLayout.HORIZONTAL);\n        mainBar.setGravity(Gravity.CENTER_VERTICAL);\n        mainBar.setPadding(dp(7), dp(6), dp(8), dp(6));\n        GradientDrawable barBg = new GradientDrawable();\n        barBg.setColor(tc.bgCard);\n        barBg.setCornerRadius(dp(99));\n        barBg.setStroke(dp(1), tc.accent);\n        mainBar.setBackground(barBg);\n\n        // Auto-fit button size cleanly on every screen width (portrait & landscape)\n        int btnPx = Math.min(dp(33), Math.max(dp(26), (dm.widthPixels - dp(72)) / 8));\n        int btnMargin = dp(2);\n\n        // 1. Dedicated Drag Grip Handle (6 dots)\n        BrushDragHandleView dragHandle = new BrushDragHandleView(this, tc);\n        LinearLayout.LayoutParams gripLp = new LinearLayout.LayoutParams(dp(20), btnPx);\n        gripLp.rightMargin = dp(2);\n        mainBar.addView(dragHandle, gripLp);\n\n        // 2. Shape / Draw Mode Buttons: Freehand Pen, Arrow, Rectangle, Circle/Oval\n        final BrushToolIconView penBtn = new BrushToolIconView(this, BrushToolIconView.TOOL_PEN, tc);\n        final BrushToolIconView arrowBtn = new BrushToolIconView(this, BrushToolIconView.TOOL_ARROW, tc);\n        final BrushToolIconView rectBtn = new BrushToolIconView(this, BrushToolIconView.TOOL_RECT, tc);\n        final BrushToolIconView ovalBtn = new BrushToolIconView(this, BrushToolIconView.TOOL_OVAL, tc);\n        final BrushToolIconView[] modeBtns = new BrushToolIconView[]{ penBtn, arrowBtn, rectBtn, ovalBtn };\n        final int[] modeIds = new int[]{\n            BrushCanvasView.MODE_PEN,\n            BrushCanvasView.MODE_ARROW,\n            BrushCanvasView.MODE_RECT,\n            BrushCanvasView.MODE_OVAL\n        };\n\n        penBtn.setSelectedState(true);\n        for (int i = 0; i < modeBtns.length; i++) {\n            final int idx = i;\n            LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(btnPx, btnPx);\n            mlp.leftMargin = btnMargin;\n            mlp.rightMargin = btnMargin;\n            modeBtns[i].setOnClickListener(v -> {\n                for (int j = 0; j < modeBtns.length; j++) modeBtns[j].setSelectedState(j == idx);\n                brushCanvas.setDrawMode(modeIds[idx]);\n                colorPanel.setVisibility(View.GONE);\n            });\n            mainBar.addView(modeBtns[i], mlp);\n        }\n\n        // 3. Color & Stroke Size Picker Toggle Button\n        LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(btnPx, btnPx);\n        colLp.leftMargin = btnMargin;\n        colLp.rightMargin = btnMargin;\n        colorTriggerBtn.setOnClickListener(v -> {\n            boolean openNow = (colorPanel.getVisibility() != View.VISIBLE);\n            colorPanel.setVisibility(openNow ? View.VISIBLE : View.GONE);\n            colorTriggerBtn.setExpandedState(openNow);\n            if (openNow) {\n                floatingWrapper.post(() -> {\n                    if (brushRoot == null) return;\n                    int rw = brushRoot.getWidth();\n                    int rh = brushRoot.getHeight();\n                    int fw = floatingWrapper.getWidth();\n                    int fh = floatingWrapper.getHeight();\n                    float nx = Math.max(dp(6), Math.min(floatingWrapper.getX(), Math.max(dp(6), rw - fw - dp(6))));\n                    float ny = Math.max(dp(36), Math.min(floatingWrapper.getY(), Math.max(dp(36), rh - fh - dp(16))));\n                    floatingWrapper.setX(nx);\n                    floatingWrapper.setY(ny);\n                });\n            }\n        });\n        mainBar.addView(colorTriggerBtn, colLp);\n\n        // 4. Undo, Clear & Close Vector Icons\n        BrushToolIconView undoBtn = new BrushToolIconView(this, BrushToolIconView.TOOL_UNDO, tc);\n        BrushToolIconView clearBtn = new BrushToolIconView(this, BrushToolIconView.TOOL_CLEAR, tc);\n        BrushToolIconView closeBtn = new BrushToolIconView(this, BrushToolIconView.TOOL_CLOSE, tc);\n\n        undoBtn.setOnClickListener(v -> brushCanvas.undo());\n        clearBtn.setOnClickListener(v -> brushCanvas.clearAll());\n        closeBtn.setOnClickListener(v -> {\n            closeBrushOverlay();\n            scheduleBallIdleHide();\n        });\n\n        BrushToolIconView[] actBtns = new BrushToolIconView[]{ undoBtn, clearBtn, closeBtn };\n        for (BrushToolIconView ab : actBtns) {\n            LinearLayout.LayoutParams alp = new LinearLayout.LayoutParams(btnPx, btnPx);\n            alp.leftMargin = btnMargin;\n            alp.rightMargin = btnMargin;\n            mainBar.addView(ab, alp);\n        }\n\n        floatingWrapper.addView(mainBar, new LinearLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT\n        ));\n\n        // Auto-collapse color drawer when user starts drawing on canvas\n        brushCanvas.setOnDrawStartListener(() -> {\n            if (colorPanel.getVisibility() == View.VISIBLE) {\n                colorPanel.setVisibility(View.GONE);\n                colorTriggerBtn.setExpandedState(false);\n            }\n        });\n\n        // Smooth 120fps Touch Drag Listener on Drag Handle & Main Bar background\n        View.OnTouchListener dragToolbarListener = new View.OnTouchListener() {\n            private float downRawX, downRawY, startX, startY;\n            private boolean moving;\n\n            @Override\n            public boolean onTouch(View v, MotionEvent ev) {\n                switch (ev.getActionMasked()) {\n                    case MotionEvent.ACTION_DOWN:\n                        downRawX = ev.getRawX();\n                        downRawY = ev.getRawY();\n                        startX = floatingWrapper.getX();\n                        startY = floatingWrapper.getY();\n                        moving = false;\n                        return true;\n                    case MotionEvent.ACTION_MOVE:\n                        float dx = ev.getRawX() - downRawX;\n                        float dy = ev.getRawY() - downRawY;\n                        if (Math.abs(dx) > 4f || Math.abs(dy) > 4f) moving = true;\n                        if (moving && brushRoot != null) {\n                            int rw = brushRoot.getWidth();\n                            int rh = brushRoot.getHeight();\n                            int fw = floatingWrapper.getWidth();\n                            int fh = floatingWrapper.getHeight();\n                            float nx = Math.max(dp(6), Math.min(startX + dx, Math.max(dp(6), rw - fw - dp(6))));\n                            float ny = Math.max(dp(36), Math.min(startY + dy, Math.max(dp(36), rh - fh - dp(16))));\n                            floatingWrapper.setX(nx);\n                            floatingWrapper.setY(ny);\n                        }\n                        return true;\n                    case MotionEvent.ACTION_UP:\n                    case MotionEvent.ACTION_CANCEL:\n                        return true;\n                }\n                return false;\n            }\n        };\n        dragHandle.setOnTouchListener(dragToolbarListener);\n        mainBar.setOnTouchListener(dragToolbarListener);\n\n        FrameLayout.LayoutParams wrapLp = new FrameLayout.LayoutParams(\n            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,\n            Gravity.TOP | Gravity.START\n        );\n        brushRoot.addView(floatingWrapper, wrapLp);\n\n        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            ViewGroup.LayoutParams.MATCH_PARENT,\n            getOverlayType(),\n            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,\n            PixelFormat.TRANSLUCENT\n        );\n        try {\n            windowManager.addView(brushRoot, lp);\n            // Position centered near bottom once measured so user can immediately drag it anywhere\n            brushRoot.post(() -> {\n                if (brushRoot == null) return;\n                int rw = brushRoot.getWidth();\n                int rh = brushRoot.getHeight();\n                int fw = floatingWrapper.getWidth();\n                int fh = floatingWrapper.getHeight();\n                floatingWrapper.setX(Math.max(dp(6), (rw - fw) / 2f));\n                floatingWrapper.setY(Math.max(dp(36), rh - fh - dp(44)));\n            });\n        } catch (Exception ignored) {}\n    }\n    private void closeBrushOverlay() {\n        if (brushRoot != null && windowManager != null) {\n            try { windowManager.removeView(brushRoot); } catch (Exception ignored) {}\n            brushRoot = null;\n            brushCanvas = null;\n        }\n    }\n\n    private void removeFloatingBall() {\n        cancelBallIdleTimer();\n        if (ballSnapAnim != null) { ballSnapAnim.cancel(); ballSnapAnim = null; }\n        if (ballView != null && windowManager != null) {\n            try { windowManager.removeView(ballView); } catch (Exception ignored) {}\n            ballView = null;\n        }\n    }\n\n    private long getElapsedRecordingSeconds() {\n        if (!isRunning || startWallMs <= 0L) return 0L;\n        long now = isPaused && pauseStartMs > 0 ? pauseStartMs : System.currentTimeMillis();\n        return Math.max(0L, (now - startWallMs - totalPausedMs) / 1000L);\n    }\n\n    // STOP RECORDING WITHOUT EXITING CARROM POOL -> RETURN BALL TO STANDBY READY MODE!\n    private void stopRecordingReturnToStandby() {\n        if (!isRunning || isFinalizing) return;\n        final long durationSec = getElapsedRecordingSeconds();\n        isFinalizing = true;\n        isRunning = false;\n        recordingGateOpen = false;\n        isPaused = false;\n        releaseRecWakeLock();\n        unregisterShakeSensor();\n        handler.removeCallbacks(healthWatchdogRunnable);\n        removeWatermarkOverlay();\n        handler.removeCallbacks(timerRunnable);\n        removeCountdownView();\n        closeRadialMenu();\n        closeQuickSettingsOverlay();\n        closeBrushOverlay();\n        // Instantly restore profile photo on Floating Ball (0ms delay!)\n        if (isOverlayActive) {\n            startStandbyForeground();\n            if (canDrawOverlay()) {\n                if (ballView == null) showFloatingBall();\n                else {\n                    ballView.updateState(false, 0L, false, getThemeColors());\n                    wakeBallOpacity();\n                    scheduleBallIdleHide();\n                }\n            }\n        }\n\n        final File recordedTmp = tempOutputFile;\n\n        new Thread(() -> {\n            releaseCodecPipeline();\n            if (mediaProjection != null) {\n                try { mediaProjection.stop(); } catch (Exception ignored) {}\n                mediaProjection = null;\n            }\n            final boolean isDirectOk = directMediaSavedOk;\n            directMediaSavedOk = false;\n            String savedLoc = isDirectOk\n                ? (\"Gallery/Movies/AZCarromArena/\" + finalFileName)\n                : saveVideoToGalleryOrSd(recordedTmp, finalFileName, storagePref);\n            if (isDirectOk && recordedTmp != null && recordedTmp.exists()) {\n                try { recordedTmp.delete(); } catch (Throwable ignored) {}\n            }\n            final boolean savedOk = isDirectOk || (savedLoc != null && !savedLoc.startsWith(\"Save error\") && !savedLoc.startsWith(\"Recording too short\"));\n            String reportJson = buildFairPlayReportJson(durationSec, savedLoc);\n\n            handler.post(() -> {\n                isFinalizing = false;\n                Toast.makeText(ScreenRecordService.this, savedOk ? \"Video saved\" : \"Save failed\", Toast.LENGTH_SHORT).show();\n                MainActivity.notifyJsRecorderState(false, savedOk ? \"Video saved\" : \"Save failed\");\n                if (!isTestMode && tourneyId != null && !tourneyId.isEmpty()) {\n                    MainActivity.notifyJsFairPlayReport(reportJson);\n                }\n                if (!isOverlayActive) {\n                    stopForeground(true);\n                    stopSelf();\n                }\n            });\n        }).start();\n    }\n\n    private void closeEverythingAndStopService() {\n        isOverlayActive = false;\n        stopRequested = true;\n        recordingGateOpen = false;\n        prewarmReady = false;\n        releaseRecWakeLock();\n        unregisterShakeSensor();\n        handler.removeCallbacks(healthWatchdogRunnable);\n        removeWatermarkOverlay();\n        handler.removeCallbacks(timerRunnable);\n        removeCountdownView();\n        closeRadialMenu();\n        closeQuickSettingsOverlay();\n        closeBrushOverlay();\n        removeFloatingBall();\n\n        if (isFinalizing) {\n            return;\n        }\n\n        if (isRunning) {\n            isFinalizing = true;\n            isRunning = false;\n            final File recordedTmp = tempOutputFile;\n            new Thread(() -> {\n                releaseCodecPipeline();\n                if (mediaProjection != null) {\n                    try { mediaProjection.stop(); } catch (Throwable ignored) {}\n                    mediaProjection = null;\n                }\n                if (!directMediaSavedOk && recordedTmp != null && recordedTmp.exists()) {\n                    saveVideoToGalleryOrSd(recordedTmp, finalFileName, storagePref);\n                }\n                directMediaSavedOk = false;\n                handler.post(() -> {\n                    isFinalizing = false;\n                    stopForeground(true);\n                    stopSelf();\n                });\n            }).start();\n        } else {\n            new Thread(() -> {\n                releaseCodecPipeline();\n                if (mediaProjection != null) {\n                    try { mediaProjection.stop(); } catch (Throwable ignored) {}\n                    mediaProjection = null;\n                }\n                handler.post(() -> {\n                    stopForeground(true);\n                    stopSelf();\n                });\n            }).start();\n        }\n    }\n\n    private String saveVideoToGalleryOrSd(File srcFile, String displayName, String pref) {\n        if (srcFile == null || !srcFile.exists() || srcFile.length() < 1024L) {\n            if (srcFile != null && srcFile.exists()) { try { srcFile.delete(); } catch (Throwable ignored) {} }\n            return \"Recording too short\";\n        }\n\n        try {\n            if (\"sd\".equals(pref)) {\n                // TIER 1: Official Android SAF SD Card Folder (100% works on ALL Android 7-15 SD cards!)\n                SharedPreferences sp = getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE);\n                String sdTreeUriStr = sp.getString(\"sd_tree_uri\", \"\");\n                String sdTreeLabel = sp.getString(\"sd_tree_label\", \"SD Card\");\n                if (sdTreeUriStr != null && !sdTreeUriStr.isEmpty()) {\n                    try {\n                        Uri treeUri = Uri.parse(sdTreeUriStr);\n                        String docId = DocumentsContract.getTreeDocumentId(treeUri);\n                        Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);\n                        Uri newFileUri = DocumentsContract.createDocument(getContentResolver(), parentDocUri, \"video/mp4\", displayName);\n                        if (newFileUri != null) {\n                            try (InputStream in = new FileInputStream(srcFile);\n                                 OutputStream out = getContentResolver().openOutputStream(newFileUri)) {\n                                if (out != null) {\n                                    byte[] buf = new byte[262144];\n                                    int n;\n                                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);\n                                    out.flush();\n                                    return \"SD Card/\" + sdTreeLabel + \"/\" + displayName;\n                                }\n                            }\n                        }\n                    } catch (Throwable ignored) {}\n                }\n\n                // TIER 2: MediaStore Removable SD Volume (try subfolder first, then plain Movies root for OEM compatibility)\n                if (Build.VERSION.SDK_INT >= 29) {\n                    try {\n                        Set<String> vols = MediaStore.getExternalVolumeNames(this);\n                        for (String vol : vols) {\n                            if (!MediaStore.VOLUME_EXTERNAL_PRIMARY.equals(vol)) {\n                                Uri col = MediaStore.Video.Media.getContentUri(vol);\n                                if (insertIntoMediaStore(srcFile, displayName, col, Environment.DIRECTORY_MOVIES + \"/AZCarromArena\")) {\n                                    return \"SD Card/Movies/AZCarromArena/\" + displayName;\n                                }\n                                if (insertIntoMediaStore(srcFile, displayName, col, Environment.DIRECTORY_MOVIES)) {\n                                    return \"SD Card/Movies/\" + displayName;\n                                }\n                            }\n                        }\n                    } catch (Throwable ignored) {}\n                }\n\n                // TIER 3: Removable SD App External Movies Dir\n                try {\n                    File[] dirs = getExternalFilesDirs(Environment.DIRECTORY_MOVIES);\n                    if (dirs != null && dirs.length > 1 && dirs[1] != null\n                            && Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState(dirs[1]))) {\n                        File sdDir = new File(dirs[1], \"AZCarromArena\");\n                        if (!sdDir.exists()) sdDir.mkdirs();\n                        File dest = new File(sdDir, displayName);\n                        copyFile(srcFile, dest);\n                        MediaScannerConnection.scanFile(this, new String[]{ dest.getAbsolutePath() }, new String[]{ \"video/mp4\" }, null);\n                        return \"SD Card/AZCarromArena/\" + displayName;\n                    }\n                } catch (Throwable ignored) {}\n            }\n\n            // Internal Storage Gallery (Android 10+ Scoped MediaStore)\n            if (Build.VERSION.SDK_INT >= 29) {\n                if (insertIntoMediaStore(srcFile, displayName, MediaStore.Video.Media.EXTERNAL_CONTENT_URI, Environment.DIRECTORY_MOVIES + \"/AZCarromArena\")) {\n                    return (\"sd\".equals(pref) ? \"Internal (Pick SD folder in Settings): \" : \"Gallery/Movies/AZCarromArena/\") + displayName;\n                }\n            }\n\n            File pubDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), \"AZCarromArena\");\n            if (!pubDir.exists()) pubDir.mkdirs();\n            File dest = new File(pubDir, displayName);\n            copyFile(srcFile, dest);\n            MediaScannerConnection.scanFile(this, new String[]{ dest.getAbsolutePath() }, new String[]{ \"video/mp4\" }, null);\n            return (\"sd\".equals(pref) ? \"Internal (Pick SD folder in Settings): \" : \"Gallery/Movies/AZCarromArena/\") + displayName;\n        } catch (Throwable e) {\n            return \"Save error\";\n        } finally {\n            // Always clean temp cache file so app cache NEVER bloats!\n            try { if (srcFile.exists()) srcFile.delete(); } catch (Throwable ignored) {}\n        }\n    }\n\n    private boolean insertIntoMediaStore(File srcFile, String displayName, Uri collectionUri, String relPath) {\n        try {\n            ContentResolver cr = getContentResolver();\n            ContentValues cv = new ContentValues();\n            cv.put(MediaStore.Video.Media.DISPLAY_NAME, displayName);\n            cv.put(MediaStore.Video.Media.MIME_TYPE, \"video/mp4\");\n            if (Build.VERSION.SDK_INT >= 29) {\n                cv.put(MediaStore.Video.Media.RELATIVE_PATH, relPath);\n                cv.put(MediaStore.Video.Media.IS_PENDING, 1);\n            }\n            Uri itemUri = cr.insert(collectionUri, cv);\n            if (itemUri == null) return false;\n            try (InputStream in = new FileInputStream(srcFile); OutputStream out = cr.openOutputStream(itemUri)) {\n                if (out == null) return false;\n                byte[] buf = new byte[262144];\n                int n;\n                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);\n                out.flush();\n            }\n            if (Build.VERSION.SDK_INT >= 29) {\n                ContentValues done = new ContentValues();\n                done.put(MediaStore.Video.Media.IS_PENDING, 0);\n                cr.update(itemUri, done, null, null);\n            }\n            return true;\n        } catch (Throwable e) {\n            return false;\n        }\n    }\n    private void copyFile(File src, File dst) throws Exception {\n        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {\n            byte[] buf = new byte[262144];\n            int n;\n            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);\n            out.flush();\n        }\n    }\n\n    private String buildFairPlayReportJson(long durationSec, String savedLoc) {\n        try {\n            JSONObject obj = new JSONObject();\n            obj.put(\"tourneyId\", tourneyId);\n            obj.put(\"rIdx\", roundIdx);\n            obj.put(\"mIdx\", matchIdx);\n            obj.put(\"durationSec\", durationSec);\n            obj.put(\"switches\", pauseCount);\n            obj.put(\"savedFile\", savedLoc);\n            JSONArray flagsArr = new JSONArray();\n            if (pauseCount > 2) flagsArr.put(\"Paused \" + pauseCount + \" times\");\n            obj.put(\"flags\", flagsArr);\n            obj.put(\"status\", flagsArr.length() == 0 ? \"fair\" : \"flagged\");\n            return obj.toString();\n        } catch (Exception e) {\n            return \"{}\";\n        }\n    }\n\n    @Override\n    public void onDestroy() {\n        isRunning = false;\n        isOverlayActive = false;\n        releaseRecWakeLock();\n        unregisterShakeSensor();\n        handler.removeCallbacks(healthWatchdogRunnable);\n        removeWatermarkOverlay();\n        handler.removeCallbacks(timerRunnable);\n        removeCountdownView();\n        closeRadialMenu();\n        closeQuickSettingsOverlay();\n        closeBrushOverlay();\n        removeFloatingBall();\n        recordingGateOpen = false;\n        releaseCodecPipeline();\n        if (mediaProjection != null) { try { mediaProjection.stop(); } catch (Throwable ignored) {} mediaProjection = null; }\n        if (recControlThread != null) { try { recControlThread.quitSafely(); } catch (Throwable ignored) {} recControlThread = null; }\n        if (videoCodecThread != null) { try { videoCodecThread.quitSafely(); } catch (Throwable ignored) {} videoCodecThread = null; }\n        super.onDestroy();\n    }\n\n    private boolean canDrawOverlay() {\n        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private int getOverlayType() {\n        return (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)\n            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY\n            : WindowManager.LayoutParams.TYPE_PHONE;\n    }\n\n    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }\n    private int clamp(int v, int min, int max) { return Math.max(min, Math.min(max, v)); }\n    private String safeStr(String s, String def) { return (s != null && !s.trim().isEmpty()) ? s.trim() : def; }\n\n    private void createRecChannel() {\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {\n            NotificationChannel ch = new NotificationChannel(REC_CHANNEL_ID, \"AZ Screen Recorder\", NotificationManager.IMPORTANCE_LOW);\n            NotificationManager nm = getSystemService(NotificationManager.class);\n            if (nm != null) nm.createNotificationChannel(ch);\n        }\n    }\n\n    private void updateNotificationState() {\n        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);\n        if (nm != null) nm.notify(REC_NOTIF_ID, buildRecNotification());\n    }\n\n    @SuppressWarnings(\"deprecation\")\n    private Notification buildRecNotification() {\n        Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)\n            ? new Notification.Builder(this, REC_CHANNEL_ID)\n            : new Notification.Builder(this);\n        b.setSmallIcon(R.mipmap.ic_launcher).setOngoing(true);\n\n        if (isRunning) {\n            PendingIntent pausePi = PendingIntent.getService(this, 7073, new Intent(this, ScreenRecordService.class).setAction(ACTION_TOGGLE_PAUSE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n            PendingIntent stopPi = PendingIntent.getService(this, 7072, new Intent(this, ScreenRecordService.class).setAction(ACTION_STOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n            PendingIntent brushPi = PendingIntent.getService(this, 7074, new Intent(this, ScreenRecordService.class).setAction(ACTION_OPEN_BRUSH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n            b.setContentTitle(isPaused ? \"Recording Paused\" : \"AZ Pro Recorder Active\")\n             .setContentText(hideInRecPref ? \"Clean Video Mode • Shake phone or tap Stop\" : \"Internal Game Audio • Tap Stop to save\")\n             .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, isPaused ? \"Resume\" : \"Pause\", pausePi).build())\n             .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, \"Stop\", stopPi).build())\n             .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, \"Brush\", brushPi).build());\n        } else {\n            PendingIntent closePi = PendingIntent.getService(this, 7075, new Intent(this, ScreenRecordService.class).setAction(ACTION_CLOSE_ALL), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n            PendingIntent brushPi = PendingIntent.getService(this, 7074, new Intent(this, ScreenRecordService.class).setAction(ACTION_OPEN_BRUSH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);\n            b.setContentTitle(\"AZ Recorder Ready\")\n             .setContentText(\"Tap floating ball over Carrom Pool to start recording\")\n             .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, \"Brush\", brushPi).build())\n             .addAction(new Notification.Action.Builder(R.mipmap.ic_launcher, \"Exit\", closePi).build());\n        }\n        return b.build();\n    }\n\n    // ================= FLOATING BALL: PROFILE PHOTO (STANDBY) -> LIVE TIMER (RECORDING) =================\n    private static class FloatingBallView extends View {\n        private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint ringPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint avatarPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);\n        private final Matrix shaderMatrix = new Matrix();\n        private Bitmap avatarBmp = null;\n        private BitmapShader avatarShader = null;\n        private boolean recording = false;\n        private boolean paused = false;\n        private String timeText = \"00:00\";\n\n        FloatingBallView(Context ctx) {\n            super(ctx);\n            fillPaint.setStyle(Paint.Style.FILL);\n            ringPaint.setStyle(Paint.Style.STROKE);\n            ringPaint.setStrokeWidth(ctx.getResources().getDisplayMetrics().density * 2.4f);\n            dotPaint.setStyle(Paint.Style.FILL);\n            textPaint.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));\n            textPaint.setTextAlign(Paint.Align.CENTER);\n            textPaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 10.5f, ctx.getResources().getDisplayMetrics()));\n        }\n\n        void setAvatarBitmap(Bitmap bmp) {\n            avatarBmp = bmp;\n            if (bmp != null) {\n                avatarShader = new BitmapShader(bmp, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);\n                avatarPaint.setShader(avatarShader);\n            } else {\n                avatarShader = null;\n                avatarPaint.setShader(null);\n            }\n            invalidate();\n        }\n\n        void updateState(boolean isRec, long sec, boolean isPausedNow, ThemeColors tc) {\n            recording = isRec;\n            paused = isPausedNow;\n            timeText = String.format(Locale.US, \"%02d:%02d\", sec / 60, sec % 60);\n            fillPaint.setColor(tc.bgCard);\n            textPaint.setColor(tc.textPrimary);\n            if (!recording) {\n                ringPaint.setColor(tc.accent);\n                dotPaint.setColor(Color.parseColor(\"#EF4444\"));\n            } else {\n                int c = paused ? Color.parseColor(\"#FBBF24\") : Color.parseColor(\"#FF3B6B\");\n                ringPaint.setColor(c);\n                dotPaint.setColor(c);\n            }\n            invalidate();\n        }\n\n        @Override\n        protected void onDraw(Canvas canvas) {\n            float cx = getWidth() / 2f;\n            float cy = getHeight() / 2f;\n            float strokeW = ringPaint.getStrokeWidth();\n            float r = Math.min(cx, cy) - strokeW;\n\n            if (!recording && avatarBmp != null && avatarShader != null) {\n                // Standby Mode: Crisp Circular User Profile Avatar inside Glowing Ring!\n                float innerR = Math.max(4f, r - strokeW * 0.35f);\n                float scale = Math.max((innerR * 2f) / avatarBmp.getWidth(), (innerR * 2f) / avatarBmp.getHeight());\n                float dx = cx - (avatarBmp.getWidth() * scale) / 2f;\n                float dy = cy - (avatarBmp.getHeight() * scale) / 2f;\n                shaderMatrix.reset();\n                shaderMatrix.setScale(scale, scale);\n                shaderMatrix.postTranslate(dx, dy);\n                avatarShader.setLocalMatrix(shaderMatrix);\n\n                canvas.drawCircle(cx, cy, r, fillPaint);\n                canvas.drawCircle(cx, cy, innerR, avatarPaint);\n                canvas.drawCircle(cx, cy, r, ringPaint);\n            } else if (!recording) {\n                canvas.drawCircle(cx, cy, r, fillPaint);\n                canvas.drawCircle(cx, cy, r, ringPaint);\n                Paint outerLens = new Paint(ringPaint);\n                outerLens.setStrokeWidth(r * 0.11f);\n                outerLens.setColor(dotPaint.getColor());\n                canvas.drawCircle(cx, cy, r * 0.56f, outerLens);\n                canvas.drawCircle(cx, cy, r * 0.34f, dotPaint);\n            } else {\n                // Recording Mode: Clean Live Timer replaces Logo!\n                canvas.drawCircle(cx, cy, r, fillPaint);\n                canvas.drawCircle(cx, cy, r, ringPaint);\n                if (paused) {\n                    float bw = r * 0.12f, bh = r * 0.30f, topY = cy - r * 0.56f;\n                    canvas.drawRoundRect(new RectF(cx - bw * 1.6f, topY, cx - bw * 0.4f, topY + bh), 2f, 2f, dotPaint);\n                    canvas.drawRoundRect(new RectF(cx + bw * 0.4f, topY, cx + bw * 1.6f, topY + bh), 2f, 2f, dotPaint);\n                } else {\n                    canvas.drawCircle(cx, cy - r * 0.42f, r * 0.14f, dotPaint);\n                }\n                Paint.FontMetrics fm = textPaint.getFontMetrics();\n                float textY = cy + r * 0.28f - (fm.ascent + fm.descent) / 2f;\n                canvas.drawText(timeText, cx, textY, textPaint);\n            }\n        }\n    }\n\n    // ================= VECTOR RADIAL ARC BUTTONS (STANDBY + RECORDING) =================\n    private static class VectorCircleButton extends View {\n        static final int ICON_RECORD = 0;\n        static final int ICON_PAUSE = 1;\n        static final int ICON_PLAY = 2;\n        static final int ICON_STOP = 3;\n        static final int ICON_BRUSH = 4;\n        static final int ICON_SETTINGS = 5;\n        static final int ICON_CLOSE = 6;\n        static final int ICON_GAME = 7;\n\n        private final int iconType;\n        private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint iconPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n\n        VectorCircleButton(Context ctx, int type, ThemeColors tc) {\n            super(ctx);\n            this.iconType = type;\n            float d = ctx.getResources().getDisplayMetrics().density;\n            bgPaint.setStyle(Paint.Style.FILL);\n            strokePaint.setStyle(Paint.Style.STROKE);\n            strokePaint.setStrokeWidth(d * 1.8f);\n            iconPaint.setStyle(Paint.Style.FILL);\n\n            if (type == ICON_RECORD || type == ICON_STOP) {\n                bgPaint.setColor(Color.parseColor(\"#EF4444\"));\n                strokePaint.setColor(Color.parseColor(\"#FCA5A5\"));\n                iconPaint.setColor(Color.WHITE);\n            } else if (type == ICON_PAUSE) {\n                bgPaint.setColor(tc.bgCard);\n                strokePaint.setColor(Color.parseColor(\"#F59E0B\"));\n                iconPaint.setColor(Color.parseColor(\"#F59E0B\"));\n            } else if (type == ICON_PLAY) {\n                bgPaint.setColor(tc.bgCard);\n                strokePaint.setColor(Color.parseColor(\"#10B981\"));\n                iconPaint.setColor(Color.parseColor(\"#10B981\"));\n            } else if (type == ICON_GAME) {\n                bgPaint.setColor(tc.bgCard);\n                strokePaint.setColor(Color.parseColor(\"#10B981\"));\n                iconPaint.setColor(Color.parseColor(\"#34D399\"));\n            } else if (type == ICON_BRUSH) {\n                bgPaint.setColor(tc.bgCard);\n                strokePaint.setColor(tc.accent);\n                iconPaint.setColor(tc.accent);\n            } else if (type == ICON_CLOSE) {\n                bgPaint.setColor(tc.bgCard);\n                strokePaint.setColor(Color.parseColor(\"#EF4444\"));\n                iconPaint.setColor(Color.parseColor(\"#EF4444\"));\n            } else {\n                bgPaint.setColor(tc.bgCard);\n                strokePaint.setColor(tc.textSecondary);\n                iconPaint.setColor(tc.textPrimary);\n            }\n        }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float cx = getWidth() / 2f, cy = getHeight() / 2f;\n            float r = Math.min(cx, cy) - strokePaint.getStrokeWidth();\n            c.drawCircle(cx, cy, r, bgPaint);\n            c.drawCircle(cx, cy, r, strokePaint);\n\n            float u = r * 0.44f;\n            if (iconType == ICON_RECORD) {\n                c.drawCircle(cx, cy, u * 0.85f, iconPaint);\n            } else if (iconType == ICON_PAUSE) {\n                float bw = u * 0.48f, gap = u * 0.24f;\n                c.drawRoundRect(new RectF(cx - gap - bw, cy - u, cx - gap, cy + u), 4f, 4f, iconPaint);\n                c.drawRoundRect(new RectF(cx + gap, cy - u, cx + gap + bw, cy + u), 4f, 4f, iconPaint);\n            } else if (iconType == ICON_PLAY) {\n                Path p = new Path();\n                p.moveTo(cx - u * 0.6f, cy - u);\n                p.lineTo(cx + u * 1.05f, cy);\n                p.lineTo(cx - u * 0.6f, cy + u);\n                p.close();\n                c.drawPath(p, iconPaint);\n            } else if (iconType == ICON_STOP) {\n                float s = u * 0.86f;\n                c.drawRoundRect(new RectF(cx - s, cy - s, cx + s, cy + s), 5f, 5f, iconPaint);\n            } else if (iconType == ICON_GAME) {\n                Paint gp = new Paint(iconPaint);\n                gp.setStyle(Paint.Style.STROKE);\n                gp.setStrokeWidth(r * 0.14f);\n                gp.setStrokeCap(Paint.Cap.ROUND);\n                c.drawRoundRect(new RectF(cx - u * 1.05f, cy - u * 0.62f, cx + u * 1.05f, cy + u * 0.62f), u * 0.42f, u * 0.42f, gp);\n                c.drawLine(cx - u * 0.65f, cy, cx - u * 0.25f, cy, gp);\n                c.drawLine(cx - u * 0.45f, cy - u * 0.20f, cx - u * 0.45f, cy + u * 0.20f, gp);\n                c.drawCircle(cx + u * 0.42f, cy - u * 0.14f, r * 0.10f, iconPaint);\n                c.drawCircle(cx + u * 0.64f, cy + u * 0.14f, r * 0.10f, iconPaint);\n            } else if (iconType == ICON_BRUSH) {\n                Paint bp = new Paint(iconPaint);\n                bp.setStyle(Paint.Style.STROKE);\n                bp.setStrokeWidth(r * 0.17f);\n                bp.setStrokeCap(Paint.Cap.ROUND);\n                c.drawLine(cx - u * 0.72f, cy + u * 0.72f, cx + u * 0.75f, cy - u * 0.75f, bp);\n                c.drawCircle(cx - u * 0.80f, cy + u * 0.80f, r * 0.13f, iconPaint);\n            } else if (iconType == ICON_CLOSE) {\n                Paint xp = new Paint(iconPaint);\n                xp.setStyle(Paint.Style.STROKE);\n                xp.setStrokeWidth(r * 0.17f);\n                xp.setStrokeCap(Paint.Cap.ROUND);\n                c.drawLine(cx - u * 0.7f, cy - u * 0.7f, cx + u * 0.7f, cy + u * 0.7f, xp);\n                c.drawLine(cx + u * 0.7f, cy - u * 0.7f, cx - u * 0.7f, cy + u * 0.7f, xp);\n            } else if (iconType == ICON_SETTINGS) {\n                Paint gp = new Paint(iconPaint);\n                gp.setStyle(Paint.Style.STROKE);\n                gp.setStrokeWidth(r * 0.15f);\n                gp.setStrokeCap(Paint.Cap.ROUND);\n                c.drawCircle(cx, cy, u * 0.6f, gp);\n                for (int i = 0; i < 6; i++) {\n                    double a = Math.toRadians(i * 60);\n                    c.drawLine(\n                        cx + (float) (u * 0.64f * Math.cos(a)), cy + (float) (u * 0.64f * Math.sin(a)),\n                        cx + (float) (u * 1.05f * Math.cos(a)), cy + (float) (u * 1.05f * Math.sin(a)), gp\n                    );\n                }\n            }\n        }\n    }\n\n    // ================= ACTIVE COLOR SWATCH WITH OUTER RING + CHECKMARK =================\n    private static class ColorSwatchView extends View {\n        private final boolean isLightTheme;\n        private boolean selected = false;\n        private final Paint fillP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint ringP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint checkP = new Paint(Paint.ANTI_ALIAS_FLAG);\n\n        ColorSwatchView(Context ctx, int color, boolean lightTheme) {\n            super(ctx);\n            isLightTheme = lightTheme;\n            float d = ctx.getResources().getDisplayMetrics().density;\n            fillP.setColor(color);\n            ringP.setStyle(Paint.Style.STROKE);\n            ringP.setStrokeWidth(d * 2.0f);\n            checkP.setStyle(Paint.Style.STROKE);\n            checkP.setStrokeWidth(d * 2.0f);\n            checkP.setStrokeCap(Paint.Cap.ROUND);\n            checkP.setStrokeJoin(Paint.Join.ROUND);\n            boolean bright = (color == Color.WHITE || color == Color.parseColor(\"#FBBF24\") || color == Color.parseColor(\"#00F3FF\"));\n            checkP.setColor(bright ? Color.parseColor(\"#0F172A\") : Color.WHITE);\n        }\n\n        void setSelectedState(boolean sel) {\n            selected = sel;\n            animate().scaleX(sel ? 1.14f : 1f).scaleY(sel ? 1.14f : 1f).setDuration(110).start();\n            invalidate();\n        }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float cx = getWidth() / 2f, cy = getHeight() / 2f;\n            float maxR = Math.min(cx, cy) - ringP.getStrokeWidth();\n            c.drawCircle(cx, cy, selected ? maxR * 0.78f : maxR * 0.85f, fillP);\n\n            if (selected) {\n                ringP.setColor(isLightTheme ? Color.parseColor(\"#0F172A\") : Color.WHITE);\n                c.drawCircle(cx, cy, maxR, ringP);\n                Path ck = new Path();\n                ck.moveTo(cx - maxR * 0.30f, cy + maxR * 0.02f);\n                ck.lineTo(cx - maxR * 0.06f, cy + maxR * 0.26f);\n                ck.lineTo(cx + maxR * 0.34f, cy - maxR * 0.22f);\n                c.drawPath(ck, checkP);\n            } else {\n                ringP.setColor(Color.parseColor(\"#7794A3B8\"));\n                c.drawCircle(cx, cy, maxR * 0.85f, ringP);\n            }\n        }\n    }\n\n    // ================= CUSTOM RAINBOW SPECTRUM COLOR PICKER BAR =================\n    private interface OnCustomColorPicked { void onPick(int color); }\n\n    private static class HueColorBarView extends View {\n        private static final int[] SPECTRUM = new int[]{\n            0xFFFF0000, 0xFFFFFF00, 0xFF00FF00, 0xFF00FFFF, 0xFF0000FF, 0xFFFF00FF, 0xFFFF0000\n        };\n        private final OnCustomColorPicked listener;\n        private final Paint barPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint thumbFill = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint thumbRing = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final RectF barRect = new RectF();\n        private float thumbFrac = 0.0f;\n        private int pickedColor;\n\n        HueColorBarView(Context ctx, int initialColor, OnCustomColorPicked l) {\n            super(ctx);\n            listener = l;\n            pickedColor = initialColor;\n            float d = ctx.getResources().getDisplayMetrics().density;\n            thumbFill.setStyle(Paint.Style.FILL);\n            thumbFill.setColor(initialColor);\n            thumbRing.setStyle(Paint.Style.STROKE);\n            thumbRing.setStrokeWidth(d * 2.4f);\n            thumbRing.setColor(Color.WHITE);\n        }\n\n        @Override\n        protected void onSizeChanged(int w, int h, int oldw, int oldh) {\n            super.onSizeChanged(w, h, oldw, oldh);\n            if (w > 0) {\n                float pad = h * 0.5f;\n                barPaint.setShader(new LinearGradient(pad, 0, Math.max(pad + 1f, w - pad), 0, SPECTRUM, null, Shader.TileMode.CLAMP));\n            }\n        }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float w = getWidth(), h = getHeight();\n            float pad = h * 0.5f;\n            float barH = h * 0.44f;\n            barRect.set(pad, (h - barH) / 2f, w - pad, (h + barH) / 2f);\n            c.drawRoundRect(barRect, barH / 2f, barH / 2f, barPaint);\n\n            float tx = pad + thumbFrac * Math.max(1f, (w - pad * 2f));\n            float tr = h * 0.38f;\n            thumbFill.setColor(pickedColor);\n            c.drawCircle(tx, h / 2f, tr, thumbFill);\n            c.drawCircle(tx, h / 2f, tr, thumbRing);\n        }\n\n        @Override\n        public boolean onTouchEvent(MotionEvent ev) {\n            if (ev.getActionMasked() == MotionEvent.ACTION_DOWN || ev.getActionMasked() == MotionEvent.ACTION_MOVE) {\n                float w = getWidth(), h = getHeight();\n                float pad = h * 0.5f;\n                float span = Math.max(1f, w - pad * 2f);\n                thumbFrac = Math.max(0f, Math.min(1f, (ev.getX() - pad) / span));\n                float hue = thumbFrac * 359.5f;\n                pickedColor = Color.HSVToColor(new float[]{ hue, 1f, 1f });\n                invalidate();\n                if (listener != null) listener.onPick(pickedColor);\n                return true;\n            }\n            return true;\n        }\n    }\n\n    // ================= STROKE SIZE DOT BUTTON =================\n    private static class SizeDotButton extends View {\n        private final int level;\n        private final ThemeColors tc;\n        private boolean active = false;\n        private int dotColor;\n        private final Paint bgP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint ringP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint dotP = new Paint(Paint.ANTI_ALIAS_FLAG);\n\n        SizeDotButton(Context ctx, int lvl, int color, ThemeColors theme) {\n            super(ctx);\n            level = lvl;\n            dotColor = color;\n            tc = theme;\n            float d = ctx.getResources().getDisplayMetrics().density;\n            bgP.setColor(tc.bgSurface);\n            ringP.setStyle(Paint.Style.STROKE);\n            ringP.setStrokeWidth(d * 1.6f);\n            dotP.setStyle(Paint.Style.FILL);\n        }\n\n        void setActiveState(boolean a) { active = a; invalidate(); }\n        void setPreviewColor(int c) { dotColor = c; invalidate(); }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float cx = getWidth() / 2f, cy = getHeight() / 2f;\n            float r = Math.min(cx, cy) - ringP.getStrokeWidth();\n            c.drawCircle(cx, cy, r, bgP);\n            ringP.setColor(active ? tc.accent : tc.borderSubtle);\n            c.drawCircle(cx, cy, r, ringP);\n\n            float frac = level == 0 ? 0.22f : (level == 1 ? 0.36f : (level == 2 ? 0.52f : 0.68f));\n            dotP.setColor(dotColor);\n            c.drawCircle(cx, cy, r * frac, dotP);\n        }\n    }\n\n    // ================= COLOR PICKER TRIGGER CIRCLE ON TOOLBAR =================\n    private static class ColorTriggerView extends View {\n        private final ThemeColors tc;\n        private int currentColor;\n        private boolean expanded = false;\n        private final Paint bgP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint ringP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint dotP = new Paint(Paint.ANTI_ALIAS_FLAG);\n\n        ColorTriggerView(Context ctx, int initialColor, ThemeColors theme) {\n            super(ctx);\n            currentColor = initialColor;\n            tc = theme;\n            float d = ctx.getResources().getDisplayMetrics().density;\n            bgP.setColor(tc.bgSurface);\n            ringP.setStyle(Paint.Style.STROKE);\n            ringP.setStrokeWidth(d * 1.8f);\n            dotP.setStyle(Paint.Style.FILL);\n        }\n\n        void setCurrentColor(int c) { currentColor = c; invalidate(); }\n        void setExpandedState(boolean e) { expanded = e; invalidate(); }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float cx = getWidth() / 2f, cy = getHeight() / 2f;\n            float r = Math.min(cx, cy) - ringP.getStrokeWidth();\n            c.drawCircle(cx, cy, r, bgP);\n            ringP.setColor(expanded ? tc.accent : Color.WHITE);\n            c.drawCircle(cx, cy, r, ringP);\n            dotP.setColor(currentColor);\n            c.drawCircle(cx, cy, r * 0.64f, dotP);\n        }\n    }\n\n    // ================= 6-DOT DRAG GRIP HANDLE FOR FLOATING TOOLBAR =================\n    private static class BrushDragHandleView extends View {\n        private final Paint dotP = new Paint(Paint.ANTI_ALIAS_FLAG);\n\n        BrushDragHandleView(Context ctx, ThemeColors tc) {\n            super(ctx);\n            dotP.setColor(tc.textSecondary);\n            dotP.setStyle(Paint.Style.FILL);\n        }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float cx = getWidth() / 2f, cy = getHeight() / 2f;\n            float r = Math.max(2f, getWidth() * 0.095f);\n            float dx = r * 2.2f;\n            float dy = r * 2.9f;\n            for (int row = -1; row <= 1; row++) {\n                c.drawCircle(cx - dx * 0.5f, cy + row * dy, r, dotP);\n                c.drawCircle(cx + dx * 0.5f, cy + row * dy, r, dotP);\n            }\n        }\n    }\n\n    // ================= VECTOR BRUSH TOOLBAR ICONS (PEN, ARROW, RECT, OVAL, UNDO, CLEAR, CLOSE) =================\n    private static class BrushToolIconView extends View {\n        static final int TOOL_PEN = 1;\n        static final int TOOL_ARROW = 2;\n        static final int TOOL_RECT = 3;\n        static final int TOOL_OVAL = 4;\n        static final int TOOL_UNDO = 5;\n        static final int TOOL_CLEAR = 6;\n        static final int TOOL_CLOSE = 7;\n\n        private final int toolType;\n        private final ThemeColors tc;\n        private boolean selected = false;\n        private final Paint bgP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint strokeP = new Paint(Paint.ANTI_ALIAS_FLAG);\n        private final Paint iconP = new Paint(Paint.ANTI_ALIAS_FLAG);\n\n        BrushToolIconView(Context ctx, int type, ThemeColors theme) {\n            super(ctx);\n            toolType = type;\n            tc = theme;\n            float d = ctx.getResources().getDisplayMetrics().density;\n            strokeP.setStyle(Paint.Style.STROKE);\n            strokeP.setStrokeWidth(d * 1.5f);\n            iconP.setStyle(Paint.Style.STROKE);\n            iconP.setStrokeWidth(d * 1.9f);\n            iconP.setStrokeCap(Paint.Cap.ROUND);\n            iconP.setStrokeJoin(Paint.Join.ROUND);\n            applyColors();\n        }\n\n        void setSelectedState(boolean sel) {\n            selected = sel;\n            applyColors();\n            invalidate();\n        }\n\n        private void applyColors() {\n            if (toolType == TOOL_CLOSE) {\n                bgP.setColor(Color.parseColor(\"#EF4444\"));\n                strokeP.setColor(Color.parseColor(\"#FCA5A5\"));\n                iconP.setColor(Color.WHITE);\n            } else if (selected) {\n                int tint = Color.argb(56, Color.red(tc.accent), Color.green(tc.accent), Color.blue(tc.accent));\n                bgP.setColor(tint);\n                strokeP.setColor(tc.accent);\n                iconP.setColor(tc.accent);\n            } else {\n                bgP.setColor(tc.bgSurface);\n                strokeP.setColor(tc.borderSubtle);\n                iconP.setColor(toolType == TOOL_CLEAR ? Color.parseColor(\"#F59E0B\") : tc.textPrimary);\n            }\n        }\n\n        @Override\n        protected void onDraw(Canvas c) {\n            float cx = getWidth() / 2f, cy = getHeight() / 2f;\n            float r = Math.min(cx, cy) - strokeP.getStrokeWidth();\n            c.drawCircle(cx, cy, r, bgP);\n            c.drawCircle(cx, cy, r, strokeP);\n\n            float u = r * 0.48f;\n            if (toolType == TOOL_PEN) {\n                // Vector Brush / Pencil icon\n                c.drawLine(cx - u * 0.65f, cy + u * 0.65f, cx + u * 0.68f, cy - u * 0.68f, iconP);\n                Paint tip = new Paint(iconP);\n                tip.setStyle(Paint.Style.FILL);\n                c.drawCircle(cx - u * 0.72f, cy + u * 0.72f, r * 0.13f, tip);\n            } else if (toolType == TOOL_ARROW) {\n                // Curved Flexible Vector Arrow icon\n                Path ap = new Path();\n                ap.moveTo(cx - u * 0.72f, cy + u * 0.66f);\n                ap.quadTo(cx - u * 0.25f, cy - u * 0.35f, cx + u * 0.68f, cy - u * 0.58f);\n                c.drawPath(ap, iconP);\n                c.drawLine(cx + u * 0.68f, cy - u * 0.58f, cx + u * 0.17f, cy - u * 0.78f, iconP);\n                c.drawLine(cx + u * 0.68f, cy - u * 0.58f, cx + u * 0.32f, cy - u * 0.17f, iconP);\n            } else if (toolType == TOOL_RECT) {\n                // Rectangle Box icon\n                c.drawRoundRect(new RectF(cx - u * 0.78f, cy - u * 0.62f, cx + u * 0.78f, cy + u * 0.62f), 4f, 4f, iconP);\n            } else if (toolType == TOOL_OVAL) {\n                // Circle / Oval icon\n                c.drawCircle(cx, cy, u * 0.76f, iconP);\n            } else if (toolType == TOOL_UNDO) {\n                Path p = new Path();\n                p.moveTo(cx - u * 0.72f, cy - u * 0.14f);\n                p.lineTo(cx + u * 0.24f, cy - u * 0.14f);\n                p.cubicTo(cx + u * 0.92f, cy - u * 0.14f, cx + u * 0.92f, cy + u * 0.72f, cx + u * 0.14f, cy + u * 0.72f);\n                p.lineTo(cx - u * 0.24f, cy + u * 0.72f);\n                c.drawPath(p, iconP);\n                Path ah = new Path();\n                ah.moveTo(cx - u * 0.26f, cy - u * 0.60f);\n                ah.lineTo(cx - u * 0.76f, cy - u * 0.14f);\n                ah.lineTo(cx - u * 0.26f, cy + u * 0.30f);\n                c.drawPath(ah, iconP);\n            } else if (toolType == TOOL_CLEAR) {\n                c.drawLine(cx - u * 0.72f, cy - u * 0.48f, cx + u * 0.72f, cy - u * 0.48f, iconP);\n                c.drawLine(cx - u * 0.26f, cy - u * 0.76f, cx + u * 0.26f, cy - u * 0.76f, iconP);\n                c.drawRoundRect(new RectF(cx - u * 0.54f, cy - u * 0.46f, cx + u * 0.54f, cy + u * 0.74f), 4f, 4f, iconP);\n                c.drawLine(cx - u * 0.18f, cy - u * 0.10f, cx - u * 0.18f, cy + u * 0.40f, iconP);\n                c.drawLine(cx + u * 0.18f, cy - u * 0.10f, cx + u * 0.18f, cy + u * 0.40f, iconP);\n            } else if (toolType == TOOL_CLOSE) {\n                c.drawLine(cx - u * 0.62f, cy - u * 0.62f, cx + u * 0.62f, cy + u * 0.62f, iconP);\n                c.drawLine(cx + u * 0.62f, cy - u * 0.62f, cx - u * 0.62f, cy + u * 0.62f, iconP);\n            }\n        }\n    }\n\n    // ================= XRECORDER CANVAS: FREEHAND + CURVED/STRAIGHT ARROW + RECT + CIRCLE =================\n    private static class BrushCanvasView extends View {\n        static final int MODE_PEN = 0;\n        static final int MODE_ARROW = 1;\n        static final int MODE_RECT = 2;\n        static final int MODE_OVAL = 3;\n\n        private static class DrawItem {\n            final int mode;\n            final int color;\n            final float strokeWidth;\n            final Paint strokePaint;\n            final Paint fillPaint;\n            Path path;\n            Path headPath;\n            float[] xs;\n            float[] ys;\n            int ptCount = 0;\n            boolean arrowReady = false;\n            float x1, y1, x2, y2;\n\n            DrawItem(int m, int col, float sw) {\n                mode = m;\n                color = col;\n                strokeWidth = sw;\n                strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n                strokePaint.setColor(col);\n                strokePaint.setStyle(Paint.Style.STROKE);\n                strokePaint.setStrokeWidth(sw);\n                strokePaint.setStrokeCap(Paint.Cap.ROUND);\n                strokePaint.setStrokeJoin(Paint.Join.ROUND);\n\n                fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);\n                fillPaint.setColor(col);\n                fillPaint.setStyle(Paint.Style.FILL);\n            }\n\n            void addPoint(float px, float py) {\n                if (xs == null) {\n                    xs = new float[64];\n                    ys = new float[64];\n                }\n                if (ptCount >= xs.length) {\n                    int newCap = xs.length * 2;\n                    float[] nxs = new float[newCap];\n                    float[] nys = new float[newCap];\n                    System.arraycopy(xs, 0, nxs, 0, ptCount);\n                    System.arraycopy(ys, 0, nys, 0, ptCount);\n                    xs = nxs;\n                    ys = nys;\n                }\n                xs[ptCount] = px;\n                ys[ptCount] = py;\n                ptCount++;\n            }\n\n            void rebuildArrowGeometry() {\n                if (ptCount < 2 || xs == null || ys == null) {\n                    arrowReady = false;\n                    return;\n                }\n                float totalLen = 0f;\n                for (int i = 1; i < ptCount; i++) {\n                    totalLen += (float) Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);\n                }\n                if (totalLen < 8f) {\n                    arrowReady = false;\n                    return;\n                }\n\n                float tipX = xs[ptCount - 1];\n                float tipY = ys[ptCount - 1];\n                float headLen = Math.max(26f, Math.min(64f, strokeWidth * 3.4f));\n                if (headLen > totalLen * 0.65f) headLen = totalLen * 0.65f;\n\n                // Walk backwards along curve arc-length for jitter-free tangent direction (works on curves, S-bends, loops & straight lines)\n                float targetBack = Math.max(24f, headLen * 0.85f);\n                float backDist = 0f;\n                float refX = xs[0];\n                float refY = ys[0];\n                for (int i = ptCount - 1; i > 0; i--) {\n                    float seg = (float) Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);\n                    if (backDist + seg >= targetBack && seg > 0.001f) {\n                        float need = targetBack - backDist;\n                        float t = need / seg;\n                        refX = xs[i] - (xs[i] - xs[i - 1]) * t;\n                        refY = ys[i] - (ys[i] - ys[i - 1]) * t;\n                        break;\n                    }\n                    backDist += seg;\n                    refX = xs[i - 1];\n                    refY = ys[i - 1];\n                }\n\n                double angle = Math.atan2(tipY - refY, tipX - refX);\n\n                // Trim shaft slightly before tip so round stroke cap never pokes past the sharp arrow apex\n                float rem = headLen * 0.55f;\n                int cutIdx = ptCount - 1;\n                float endX = tipX;\n                float endY = tipY;\n                while (cutIdx > 0 && rem > 0f) {\n                    float px = xs[cutIdx - 1];\n                    float py = ys[cutIdx - 1];\n                    float segLen = (float) Math.hypot(endX - px, endY - py);\n                    if (segLen >= rem && segLen > 0.001f) {\n                        float t = rem / segLen;\n                        endX = endX - (endX - px) * t;\n                        endY = endY - (endY - py) * t;\n                        rem = 0f;\n                        break;\n                    } else {\n                        rem -= segLen;\n                        endX = px;\n                        endY = py;\n                        cutIdx--;\n                    }\n                }\n\n                if (path == null) path = new Path();\n                path.reset();\n                path.moveTo(xs[0], ys[0]);\n                if (cutIdx <= 1) {\n                    path.lineTo(endX, endY);\n                } else {\n                    for (int i = 1; i < cutIdx; i++) {\n                        float mx = (xs[i - 1] + xs[i]) * 0.5f;\n                        float my = (ys[i - 1] + ys[i]) * 0.5f;\n                        if (i == 1) {\n                            path.lineTo(mx, my);\n                        } else {\n                            path.quadTo(xs[i - 1], ys[i - 1], mx, my);\n                        }\n                    }\n                    path.quadTo(xs[cutIdx - 1], ys[cutIdx - 1], endX, endY);\n                }\n\n                // Crisp filled arrowhead pointing along exact curve tangent\n                double wingAngle = Math.toRadians(28.0);\n                float wx1 = tipX - (float) (headLen * Math.cos(angle - wingAngle));\n                float wy1 = tipY - (float) (headLen * Math.sin(angle - wingAngle));\n                float wx2 = tipX - (float) (headLen * Math.cos(angle + wingAngle));\n                float wy2 = tipY - (float) (headLen * Math.sin(angle + wingAngle));\n\n                if (headPath == null) headPath = new Path();\n                headPath.reset();\n                headPath.moveTo(tipX, tipY);\n                headPath.lineTo(wx1, wy1);\n                headPath.lineTo(wx2, wy2);\n                headPath.close();\n                arrowReady = true;\n            }\n        }\n\n        private final List<DrawItem> items = new ArrayList<>();\n        private final RectF shapeRect = new RectF();\n        private DrawItem activeItem = null;\n        private float lastPenX = 0f, lastPenY = 0f;\n        private int drawMode = MODE_PEN;\n        private int activeColor = Color.parseColor(\"#FF3B6B\");\n        private float activeStrokeWidth = 11f;\n        private Runnable onDrawStartListener = null;\n\n        BrushCanvasView(Context ctx) {\n            super(ctx);\n            setBackgroundColor(Color.TRANSPARENT);\n        }\n\n        void setDrawMode(int m) { drawMode = m; }\n        void setBrushColor(int c) { activeColor = c; }\n        void setStrokeWidthPx(float sw) { activeStrokeWidth = sw; }\n        void setOnDrawStartListener(Runnable r) { onDrawStartListener = r; }\n        void undo() { if (!items.isEmpty()) { items.remove(items.size() - 1); invalidate(); } }\n        void clearAll() { items.clear(); activeItem = null; invalidate(); }\n\n        private void renderItem(Canvas c, DrawItem it) {\n            if (it == null) return;\n            if (it.mode == MODE_PEN) {\n                if (it.path != null) c.drawPath(it.path, it.strokePaint);\n            } else if (it.mode == MODE_ARROW) {\n                if (it.arrowReady && it.path != null && it.headPath != null) {\n                    c.drawPath(it.path, it.strokePaint);\n                    c.drawPath(it.headPath, it.fillPaint);\n                }\n            } else if (it.mode == MODE_RECT) {\n                shapeRect.set(\n                    Math.min(it.x1, it.x2), Math.min(it.y1, it.y2),\n                    Math.max(it.x1, it.x2), Math.max(it.y1, it.y2)\n                );\n                c.drawRoundRect(shapeRect, 8f, 8f, it.strokePaint);\n            } else if (it.mode == MODE_OVAL) {\n                shapeRect.set(\n                    Math.min(it.x1, it.x2), Math.min(it.y1, it.y2),\n                    Math.max(it.x1, it.x2), Math.max(it.y1, it.y2)\n                );\n                c.drawOval(shapeRect, it.strokePaint);\n            }\n        }\n\n        @Override\n        protected void onDraw(Canvas canvas) {\n            super.onDraw(canvas);\n            for (DrawItem it : items) renderItem(canvas, it);\n            if (activeItem != null) renderItem(canvas, activeItem);\n        }\n\n        @Override\n        public boolean onTouchEvent(MotionEvent ev) {\n            float x = ev.getX(), y = ev.getY();\n            switch (ev.getActionMasked()) {\n                case MotionEvent.ACTION_DOWN:\n                    if (onDrawStartListener != null) onDrawStartListener.run();\n                    activeItem = new DrawItem(drawMode, activeColor, activeStrokeWidth);\n                    activeItem.x1 = x;\n                    activeItem.y1 = y;\n                    activeItem.x2 = x;\n                    activeItem.y2 = y;\n                    if (drawMode == MODE_PEN) {\n                        activeItem.path = new Path();\n                        activeItem.path.moveTo(x, y);\n                        lastPenX = x;\n                        lastPenY = y;\n                    } else if (drawMode == MODE_ARROW) {\n                        activeItem.addPoint(x, y);\n                        lastPenX = x;\n                        lastPenY = y;\n                    }\n                    invalidate();\n                    return true;\n                case MotionEvent.ACTION_MOVE:\n                    if (activeItem != null) {\n                        if (activeItem.mode == MODE_PEN && activeItem.path != null) {\n                            float midX = (lastPenX + x) * 0.5f;\n                            float midY = (lastPenY + y) * 0.5f;\n                            activeItem.path.quadTo(lastPenX, lastPenY, midX, midY);\n                            lastPenX = x;\n                            lastPenY = y;\n                        } else if (activeItem.mode == MODE_ARROW) {\n                            if (Math.hypot(x - lastPenX, y - lastPenY) >= 5f) {\n                                activeItem.addPoint(x, y);\n                                activeItem.rebuildArrowGeometry();\n                                lastPenX = x;\n                                lastPenY = y;\n                            }\n                        } else {\n                            activeItem.x2 = x;\n                            activeItem.y2 = y;\n                        }\n                        invalidate();\n                    }\n                    return true;\n                case MotionEvent.ACTION_UP:\n                case MotionEvent.ACTION_CANCEL:\n                    if (activeItem != null) {\n                        if (activeItem.mode == MODE_PEN) {\n                            if (activeItem.path != null) activeItem.path.lineTo(x, y);\n                            items.add(activeItem);\n                        } else if (activeItem.mode == MODE_ARROW) {\n                            if (Math.hypot(x - lastPenX, y - lastPenY) >= 2f) {\n                                activeItem.addPoint(x, y);\n                            }\n                            activeItem.rebuildArrowGeometry();\n                            if (activeItem.arrowReady) {\n                                items.add(activeItem);\n                            }\n                        } else {\n                            activeItem.x2 = x;\n                            activeItem.y2 = y;\n                            if (Math.hypot(activeItem.x2 - activeItem.x1, activeItem.y2 - activeItem.y1) >= 6f) {\n                                items.add(activeItem);\n                            }\n                        }\n                        activeItem = null;\n                        invalidate();\n                    }\n                    return true;\n            }\n            return false;\n        }\n    }\n}";
fs.writeFileSync('android-build/app/src/main/java/com/azcarromstore/app/ScreenRecordService.java', SCREEN_RECORD_SERVICE_SRC, 'utf8');
const REC_PERMISSION_ACTIVITY_SRC = "package com.azcarromstore.app;\n\nimport android.Manifest;\nimport android.app.Activity;\nimport android.content.Context;\nimport android.content.Intent;\nimport android.content.pm.PackageManager;\nimport android.media.projection.MediaProjectionManager;\nimport android.os.Build;\nimport android.os.Bundle;\n\npublic class RecPermissionActivity extends Activity {\n    private static final int RC_AUDIO = 8101;\n    private static final int RC_CAPTURE = 8102;\n    private boolean wantsInternalAudio = true;\n\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        overridePendingTransition(0, 0);\n        wantsInternalAudio = getIntent().getBooleanExtra(\"wantsInternalAudio\", true);\n\n        if (wantsInternalAudio && Build.VERSION.SDK_INT >= 29\n                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {\n            requestPermissions(new String[]{ Manifest.permission.RECORD_AUDIO }, RC_AUDIO);\n            return;\n        }\n        launchCapturePrompt();\n    }\n\n    private void launchCapturePrompt() {\n        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);\n        if (mpm == null) {\n            finishClean();\n            return;\n        }\n        try {\n            startActivityForResult(mpm.createScreenCaptureIntent(), RC_CAPTURE);\n        } catch (Exception e) {\n            finishClean();\n        }\n    }\n\n    @Override\n    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {\n        super.onRequestPermissionsResult(requestCode, permissions, grantResults);\n        if (requestCode == RC_AUDIO) {\n            launchCapturePrompt();\n        }\n    }\n\n    @Override\n    protected void onActivityResult(int requestCode, int resultCode, Intent data) {\n        super.onActivityResult(requestCode, resultCode, data);\n        if (requestCode == RC_CAPTURE) {\n            Intent svc = new Intent(this, ScreenRecordService.class);\n            if (resultCode == RESULT_OK && data != null) {\n                svc.setAction(ScreenRecordService.ACTION_BEGIN_RECORD);\n                svc.putExtra(\"resultCode\", resultCode);\n                svc.putExtra(\"resultData\", data);\n                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);\n                else startService(svc);\n            } else {\n                svc.setAction(ScreenRecordService.ACTION_CAPTURE_CANCELLED);\n                startService(svc);\n            }\n        }\n        finishClean();\n    }\n\n    private void finishClean() {\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {\n            finishAndRemoveTask();\n        } else {\n            finish();\n        }\n        overridePendingTransition(0, 0);\n    }\n}\n";
fs.writeFileSync('android-build/app/src/main/java/com/azcarromstore/app/RecPermissionActivity.java', REC_PERMISSION_ACTIVITY_SRC, 'utf8');
// AZ_SCREEN_RECORDER_SERVICE_WRITE_END

console.log('Generated Android project successfully for v' + versionName + ' (' + versionCode + ')');
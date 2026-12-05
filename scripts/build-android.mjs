import fs from 'fs';
import path from 'path';

const WEB_CLIENT_ID = '329574371848-rtjk8o9geqe3d9uupa8c99cbi7htlr7p.apps.googleusercontent.com';
const versionName = (process.env.APP_VERSION_NAME || '13.9').trim();
const versionCode = Number(String(process.env.APP_VERSION_CODE || '139').replace(/[^0-9]/g, '')) || 139;

const dirs = [
  'android-build/app/src/main/java/com/azcarromstore/app',
  'android-build/app/src/main/res/values',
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

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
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
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.webkit.WebViewAssetLoader;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String CHANNEL_ID = "az_carrom_native_alerts";
    private static final String VIRTUAL_HOST = "azcarromstore.onrender.com";
    private static final String WEB_CLIENT_ID = "${WEB_CLIENT_ID}";
    private static final int RC_GOOGLE_SIGN_IN = 9001;

    private WebView webView;
    private ImageView splashOverlay;
    private ValueCallback<Uri[]> fileUploadCallback;
    private GoogleSignInClient googleSignInClient;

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
        int sizePx = Math.round(168 * getResources().getDisplayMetrics().density);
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
                        Uri u = req.getUrl();
                        if (u != null && VIRTUAL_HOST.equalsIgnoreCase(u.getHost())) {
                            popupDialog.dismiss();
                            return true;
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
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";

        if (VIRTUAL_HOST.equals(host)) return false;
        if (host.contains("accounts.google.com") || host.contains("firebaseapp.com") || host.contains("googleapis.com")) {
            return false;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
            return true;
        } catch (Exception e) {
            return !"http".equals(scheme) && !"https".equals(scheme);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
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
            java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(conn.getInputStream()));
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

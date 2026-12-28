import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const APP_ID = 'com.azcarromstore.app';
const APP_NAME = 'AZ Carrom Arena';
const WEB_CLIENT_ID = '329574371848-rtjk8o9geqe3d9uupa8c99cbi7htlr7p.apps.googleusercontent.com';
const EXPECTED_CERT_SHA256 = String(process.env.AZ_EXPECTED_CERT_SHA256 || '').trim().toUpperCase();

// Google Official Test IDs by default (Swap with your live AdMob IDs via env vars before production release!)
const ADMOB_APP_ID = (process.env.PLAY_ADMOB_APP_ID || 'ca-app-pub-3940256099942544~3347511713').trim();
const ADMOB_REWARDED_ID = (process.env.PLAY_ADMOB_REWARDED_ID || 'ca-app-pub-3940256099942544/5224354917').trim();
const ADMOB_INTERSTITIAL_ID = (process.env.PLAY_ADMOB_INTERSTITIAL_ID || 'ca-app-pub-3940256099942544/1033173712').trim();
const VIP_SUB_ID = (process.env.PLAY_VIP_SUB_ID || 'az_arena_vip_weekly').trim();

let azPlayVerMeta = {};
try {
  azPlayVerMeta = JSON.parse(fs.readFileSync('play-version.json', 'utf8'));
} catch (e) {}
const versionName = String(process.env.APP_VERSION_NAME || azPlayVerMeta.version || azPlayVerMeta.v || '2.2.6').trim();
const versionCode = Number(String(process.env.APP_VERSION_CODE || azPlayVerMeta.versionCode || '2260').replace(/[^0-9]/g, '')) || 2260;

// AZ_BUILD_FLAVOR_START
// AZ_BUILD_FLAVOR=play (default): Google Play bundle (AdMob + Play Billing VIP).
// AZ_BUILD_FLAVOR=indus_free    : Indus Appstore signed APK (zero ads, zero billing).
const AZ_BUILD_FLAVOR = (process.env.AZ_BUILD_FLAVOR || 'play').trim() || 'play';
if (AZ_BUILD_FLAVOR !== 'play' && AZ_BUILD_FLAVOR !== 'indus_free') {
  console.error('Unknown AZ_BUILD_FLAVOR "' + AZ_BUILD_FLAVOR + '" (use "play" or "indus_free").');
  process.exit(1);
}
const IS_INDUS_FREE = AZ_BUILD_FLAVOR === 'indus_free';

const PLAY_ONLY_GRADLE_DEPS = IS_INDUS_FREE ? "    implementation(platform('org.jetbrains.kotlin:kotlin-bom:1.8.22'))\n" : [
  "    implementation 'com.google.android.gms:play-services-ads:23.3.0'",
  "    implementation 'com.android.billingclient:billing:8.3.0'",
  "    implementation 'com.google.android.ump:user-messaging-platform:3.1.0'",
  ''
].join('\n');

const PLAY_ONLY_MANIFEST_META = IS_INDUS_FREE ? '' : [
  '        <meta-data',
  '            android:name="com.google.android.gms.ads.APPLICATION_ID"',
  '            android:value="' + ADMOB_APP_ID + '" />',
  '',
  ''
].join('\n');

function azCutBlock(src, startMarker, endMarker, label) {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker);
  if (a < 0 || b < 0 || b <= a) {
    console.error('AZ_INDUS_FREE: Java block not found: ' + label);
    process.exit(1);
  }
  return src.slice(0, a) + src.slice(b);
}

function azStripLines(src, re, expected, label) {
  let n = 0;
  const out = src.replace(re, () => { n++; return ''; });
  if (n !== expected) {
    console.error('AZ_INDUS_FREE: expected ' + expected + ' match(es) for "' + label + '" but found ' + n);
    process.exit(1);
  }
  return out;
}

// Removes every AdMob / UMP / Play Billing line from the generated MainActivity.java (indus_free only).
function azFinalizeMainJava(src) {
  if (!IS_INDUS_FREE) return src;
  let s = src;
  s = s.replace(/^import com\.(android\.billingclient|google\.android\.ump|google\.android\.gms\.ads)[\w.]*;\r?\n/gm, '');
  const decl = 'public class MainActivity extends Activity implements PurchasesUpdatedListener {';
  if (s.indexOf(decl) < 0) { console.error('AZ_INDUS_FREE: MainActivity declaration not found'); process.exit(1); }
  s = s.replace(decl, () => 'public class MainActivity extends Activity {');
  s = azStripLines(s, /^    private static final String (ADMOB_REWARDED_ID|ADMOB_INTERSTITIAL_ID|VIP_SUB_ID) = .*;\r?\n/gm, 3, 'ad/vip constants');
  s = azStripLines(s, /^    private (RewardedAd loadedRewardedAd|boolean isLoadingAd|InterstitialAd loadedInterstitialAd|boolean isLoadingInterstitial|boolean isInterstitialOnScreen|long interstitialShownAtMonoMs|BillingClient billingClient|boolean isBillingConnected)\b.*;\r?\n/gm, 8, 'ad/billing fields');
  s = azStripLines(s, /^\s*webView\.addJavascriptInterface\(new Play(Ads|Billing)Bridge\(\), "AZPlay(Ads|Billing)"\);\r?\n/gm, 2, 'JS bridges');
  s = azStripLines(s, /^\s*webView\.postDelayed\(this::initAdMobAndBilling, 1500L\);\r?\n/gm, 1, 'initAdMobAndBilling call');
  s = s.replace(/^\s*\/\/ AdMob & Billing init after WebView loads\r?\n/gm, '');
  s = azCutBlock(s,
    '    // ================= ADMOB REWARDED ADS & GOOGLE PLAY BILLING v7 =================',
    '    // ================= DISMISSIBLE PLAY STORE UPDATE POPUP',
    'AdMob/Billing methods');
  s = azCutBlock(s,
    '    public class PlayAdsBridge {',
    '    public class AndroidBridge {',
    'PlayAdsBridge/PlayBillingBridge');
  // Let the WebView read /play-version.json from the network (not from bundled assets) for the migration switch.
  const apiAnchor = 'if (path != null && path.startsWith("/api/")) {';
  if (s.indexOf(apiAnchor) < 0) { console.error('AZ_INDUS_FREE: shouldInterceptRequest anchor not found'); process.exit(1); }
  s = s.replace(apiAnchor, () => 'if (path != null && (path.startsWith("/api/") || "/play-version.json".equals(path))) {');
  const bad = /AZPlayAds|AZPlayBilling|PlayAdsBridge|PlayBillingBridge|billingclient|BillingClient|play-services-ads|APPLICATION_ID|loadedRewardedAd|loadedInterstitialAd|initAdMobAndBilling|UserMessagingPlatform|MobileAds|AdRequest|RewardedAd|InterstitialAd|deliverAdResultToJs|deliverBillingResultToJs|ADMOB_|VIP_SUB_ID/;
  const hit = s.match(bad);
  if (hit) { console.error('AZ_INDUS_FREE: leftover ad/billing symbol in MainActivity.java: ' + hit[0]); process.exit(1); }
  return s;
}
// AZ_BUILD_FLAVOR_END

const OUT = 'android-play-build';
const JAVA_DIR = `${OUT}/app/src/main/java/com/azcarromstore/app`;
const dirs = [
  JAVA_DIR,
  `${OUT}/app/src/main/res/values`,
  `${OUT}/app/src/main/res/xml`,
  `${OUT}/app/src/main/res/drawable`,
  `${OUT}/app/src/main/res/mipmap-mdpi`,
  `${OUT}/app/src/main/res/mipmap-hdpi`,
  `${OUT}/app/src/main/res/mipmap-xhdpi`,
  `${OUT}/app/src/main/res/mipmap-xxhdpi`,
  `${OUT}/app/src/main/res/mipmap-xxxhdpi`,
  `${OUT}/app/src/main/assets`
];
for (const d of dirs) fs.mkdirSync(d, { recursive: true });

if (fs.existsSync('android-keys/release.keystore')) {
  fs.copyFileSync('android-keys/release.keystore', `${OUT}/app/release.keystore`);
}
if (process.env.GITHUB_ACTIONS === 'true' && (!fs.existsSync('android-keys/release.keystore') || !process.env.AZ_KEYSTORE_PASSWORD || !process.env.AZ_KEY_ALIAS || !process.env.AZ_KEY_PASSWORD)) {
  console.error('Signing secrets missing. Add AZ_KEYSTORE_BASE64, AZ_KEYSTORE_PASSWORD, AZ_KEY_ALIAS and AZ_KEY_PASSWORD in GitHub > Settings > Secrets and variables > Actions.');
  process.exit(1);
}

const icon512 = fs.existsSync('play-app/icon-512.png') ? 'play-app/icon-512.png'
  : fs.existsSync('play-app/play-icon.png') ? 'play-app/play-icon.png' : 'favicon-512.png';
const icon192 = fs.existsSync('play-app/icon-192.png') ? 'play-app/icon-192.png' : icon512;

fs.copyFileSync(icon512, `${OUT}/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png`);
fs.copyFileSync(icon192, `${OUT}/app/src/main/res/mipmap-mdpi/ic_launcher.png`);
fs.copyFileSync(icon192, `${OUT}/app/src/main/res/mipmap-hdpi/ic_launcher.png`);
fs.copyFileSync(icon192, `${OUT}/app/src/main/res/mipmap-xhdpi/ic_launcher.png`);
fs.copyFileSync(icon192, `${OUT}/app/src/main/res/mipmap-xxhdpi/ic_launcher.png`);
fs.copyFileSync(icon512, `${OUT}/app/src/main/res/drawable/splash_logo.png`);

// Copy ONLY clean Play Store assets from play-app/
const playFiles = ['earn.html', 'admin.html', 'privacy.html', 'terms.html', 'delete-account.html', 'style.css', 'app.js', 'manifest.json', 'robots.txt'];
for (const f of playFiles) {
  const src = path.join('play-app', f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(`${OUT}/app/src/main/assets`, f));
}
// Minify & obfuscate ONLY the bundled asset copy (clean source stays in GitHub)
const builtAppJs = path.join(`${OUT}/app/src/main/assets`, 'app.js');
if (fs.existsSync(builtAppJs)) {
  execFileSync(process.execPath, ['scripts/obfuscate-client.mjs', builtAppJs], { stdio: 'inherit' });
}
// AZ_INDUS_FREE_HTML_FLAG_START
if (IS_INDUS_FREE) {
  const AZ_INDUS_HEAD_INJECT =
    '\n    <script>window.__AZ_INDUS_FREE=true;</script>' +
    '\n    <style id="azIndusFreeCss">#settingsVipPassCard,#btnBuyVipWeekly,#vipActiveBadge,#settingsVipSub,#tjPlayEntryGate,#tjWatchAdGateBtn,#tjVipSkipBtn,#azAdPrivacyBtn,.vip-pass-entry,.vip-buy-btn,.tj-play-gate,.tj-vip-btn{display:none!important}</style>';
  for (const f of ['earn.html', 'admin.html']) {
    const hp = path.join(`${OUT}/app/src/main/assets`, f);
    if (!fs.existsSync(hp)) { console.error('AZ_INDUS_FREE: missing asset ' + hp); process.exit(1); }
    let h = fs.readFileSync(hp, 'utf8');
    const i = h.indexOf('<head>');
    if (i < 0) { console.error('AZ_INDUS_FREE: <head> not found in ' + f); process.exit(1); }
    const j = i + '<head>'.length;
    h = h.slice(0, j) + AZ_INDUS_HEAD_INJECT + h.slice(j);
    fs.writeFileSync(hp, h, 'utf8');
  }
  // AZ_INDUS_LEGAL_SINGLE_PAGE_START
  const indusLegalBody = "<p class=\"az-upd\">Last updated: December 2026</p>\n<div class=\"card\">\n<p><strong>AZ Carrom Arena</strong> collects only your Google Sign-In name, email, profile photo, and optional game UID/stats to display tournament brackets and leaderboards.</p>\n<h2>100% Free &mdash; No Ads &amp; No Purchases</h2>\n<p>This edition of AZ Carrom Arena is completely free to use, with zero advertisements, zero ad tracking, and no in-app purchases or paid subscriptions.</p>\n<h2>Screenshots &amp; Screen Recordings</h2>\n<p>Profile screenshots uploaded for AI stat verification are processed ephemerally and deleted immediately (not permanently stored). Screen recordings remain 100% local on your device. Microphone permission is requested only to capture internal game sound during gameplay recording and is never uploaded to our servers.</p>\n<h2>Third-Party Processing</h2>\n<p>If you use AI profile verification, your screenshot is sent to our server hosted on Render and then to Google Gemini for analysis. We do not store the image. Account and tournament data is stored securely in Google Firebase.</p>\n<h2>What Other Users Can See</h2>\n<p>Your name, username, photo, game UID, stats, and the WhatsApp or Telegram contact you enter for matches may be visible to other users. Do not enter a contact you want to keep private.</p>\n<h2>Data Retention &amp; Contact</h2>\n<p>Account and profile data is kept until you delete your account. For any privacy or support questions, contact <strong>dadd39594@gmail.com</strong>.</p>\n</div>\n<h1 style=\"margin-top:24px;\">Terms of Service</h1>\n<div class=\"card\">\n<p><strong>AZ Carrom Arena</strong> is an independent community esports bracket and tournament organizer app. All tournaments in this app are free-entry community competitions with virtual leaderboards and trophies.</p>\n<p>We are not affiliated with, endorsed by, or connected to any third-party game publisher. Abusive behavior or unfair play may result in removal from brackets.</p>\n<h2>Profiles, Contacts &amp; AI Verification</h2>\n<p>Public profiles and match contact links are visible to other users. AI verification uses Google Gemini through our Render server and may be inaccurate. Abusive or fake profiles can be reported and removed.</p>\n</div>\n<h1 style=\"margin-top:24px;\">Account &amp; Data Deletion</h1>\n<div class=\"card\">\n<p>You can permanently delete your AZ Carrom Arena account and all associated Firestore profile data in 2 ways:</p>\n<ol>\n<li><strong>In-App (Instant):</strong> Open <strong>AZ Carrom Arena &rarr; Settings &rarr; Delete Account</strong> and confirm.</li>\n<li><strong>By Email:</strong> Send a deletion request from your registered email to <strong>dadd39594@gmail.com</strong> with subject <em>Delete My AZ Carrom Arena Account</em> (processed within 48 hours).</li>\n</ol>\n<h2>What is Deleted</h2>\n<p>Your sign-in account and profile: name, email, photo, game UID, stats, and the match contact links you entered.</p>\n<h2>What May Remain</h2>\n<p>Past tournament bracket entries that show your name or game UID may remain after deletion. Email us at <strong>dadd39594@gmail.com</strong> to have them removed.</p>\n</div>";
  if (!fs.existsSync('indus-privacy.html')) { console.error('AZ_INDUS_FREE: missing indus-privacy.html'); process.exit(1); }
  fs.copyFileSync('indus-privacy.html', path.join(`${OUT}/app/src/main/assets`, 'privacy.html'));
  for (const dropF of ['terms.html', 'delete-account.html']) {
    const dp = path.join(`${OUT}/app/src/main/assets`, dropF);
    if (fs.existsSync(dp)) fs.unlinkSync(dp);
  }
  const adminAsset = path.join(`${OUT}/app/src/main/assets`, 'admin.html');
  let adminH = fs.readFileSync(adminAsset, 'utf8');
  const oldLinks = '<div class="play-legal-links">\n                <a href="privacy.html">Privacy Policy</a> •\n                <a href="terms.html">Terms</a> •\n                <a href="delete-account.html">Account Deletion</a>\n            </div>';
  if (!adminH.includes(oldLinks)) { console.error('AZ_INDUS_FREE: play-legal-links anchor not found in admin.html'); process.exit(1); }
  adminH = adminH.replace(oldLinks, '<div class="play-legal-links">\n                <a href="privacy.html">Privacy Policy &amp; Terms</a>\n            </div>');
  fs.writeFileSync(adminAsset, adminH, 'utf8');
  const earnAsset = path.join(`${OUT}/app/src/main/assets`, 'earn.html');
  let earnH = fs.readFileSync(earnAsset, 'utf8');
  const oldFooter = '<div class="legal-footer minimal-legal-footer" style="display:none !important;">\n        <a href="privacy.html">Privacy</a> <span>•</span>\n        <a href="terms.html">Terms</a> <span>•</span>\n        <a href="delete-account.html">Delete Account</a>\n    </div>';
  if (earnH.includes(oldFooter)) {
    earnH = earnH.replace(oldFooter, '<div class="legal-footer minimal-legal-footer" style="display:none !important;">\n        <a href="privacy.html">Privacy Policy &amp; Terms</a>\n    </div>');
  }
  const lgIdx = earnH.indexOf('<div id="azLegalView"');
  const updIdx = earnH.indexOf('<p class="az-upd">', lgIdx);
  const lgEndMarker = '</div></section></div></div>';
  const lgEndIdx = earnH.indexOf(lgEndMarker, updIdx);
  if (lgIdx < 0 || updIdx < 0 || lgEndIdx < 0) { console.error('AZ_INDUS_FREE: #azLegalView anchor not found in earn.html'); process.exit(1); }
  earnH = earnH.slice(0, updIdx) + indusLegalBody + '</section></div></div>' + earnH.slice(lgEndIdx + lgEndMarker.length);
  earnH = earnH.replace("'privacy':'Privacy Policy'", "'privacy':'Privacy Policy & Terms'");
  fs.writeFileSync(earnAsset, earnH, 'utf8');
  // AZ_INDUS_LEGAL_SINGLE_PAGE_END
}
// AZ_INDUS_FREE_HTML_FLAG_END
if (fs.existsSync('play-app/images')) {
  fs.cpSync('play-app/images', `${OUT}/app/src/main/assets/images`, { recursive: true });
}
if (fs.existsSync('play-app/fonts')) {
  fs.cpSync('play-app/fonts', `${OUT}/app/src/main/assets/fonts`, { recursive: true });
}

fs.writeFileSync(`${OUT}/settings.gradle`, `pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "AZCarromArena"
include ':app'
`, 'utf8');

fs.writeFileSync(`${OUT}/build.gradle`, `plugins {
    id 'com.android.application' version '8.9.1' apply false
}
`, 'utf8');

fs.writeFileSync(`${OUT}/gradle.properties`, `org.gradle.jvmargs=-Xmx2048m
android.useAndroidX=true
android.enableJetifier=false
`, 'utf8');

fs.writeFileSync(`${OUT}/app/build.gradle`, `plugins {
    id 'com.android.application'
}
android {
    namespace '${APP_ID}'
    compileSdk 36

    buildFeatures {
        buildConfig true
    }

    defaultConfig {
        applicationId '${APP_ID}'
        minSdk 23
        targetSdk 36
        versionCode ${versionCode}
        versionName '${versionName}'
        resourceConfigurations += ['en']
        buildConfigField 'String', 'EXPECTED_CERT_SHA256', '"${EXPECTED_CERT_SHA256.replace(/[^0-9A-F:]/g, '')}"'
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
    implementation 'androidx.core:core:1.13.1'
    implementation 'androidx.webkit:webkit:1.11.0'
    implementation 'com.google.android.gms:play-services-auth:21.2.0'
${PLAY_ONLY_GRADLE_DEPS}}
`, 'utf8');

fs.writeFileSync(`${OUT}/app/src/main/res/values/strings.xml`, `<resources>
    <string name="app_name">${APP_NAME}</string>
</resources>
`, 'utf8');

fs.writeFileSync(`${OUT}/app/src/main/res/values/colors.xml`, `<resources>
    <color name="bg_dark">#0b1020</color>
</resources>
`, 'utf8');

fs.writeFileSync(`${OUT}/app/src/main/res/drawable/splash_screen.xml`, `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/bg_dark" />
    <item android:width="168dp" android:height="168dp" android:gravity="center">
        <bitmap android:src="@drawable/splash_logo" android:gravity="fill" />
    </item>
</layer-list>
`, 'utf8');

fs.writeFileSync(`${OUT}/app/src/main/res/values/styles.xml`, `<resources>
    <style name="AppTheme" parent="@android:style/Theme.NoTitleBar">
        <item name="android:windowBackground">@drawable/splash_screen</item>
        <item name="android:statusBarColor">@color/bg_dark</item>
        <item name="android:navigationBarColor">@color/bg_dark</item>
    </style>
</resources>
`, 'utf8');

fs.writeFileSync(`${OUT}/app/src/main/res/xml/network_security_config.xml`, `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
</network-security-config>
`, 'utf8');

// Clean Play-Store-Compliant AndroidManifest.xml (NO REQUEST_INSTALL_PACKAGES, NO cleartext, strict network security config)
fs.writeFileSync(`${OUT}/app/src/main/AndroidManifest.xml`, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />

    <queries>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="market" /></intent>
    </queries>

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:hardwareAccelerated="true"
        android:usesCleartextTraffic="false"
        android:networkSecurityConfig="@xml/network_security_config"
        android:enableOnBackInvokedCallback="true"
        android:theme="@style/AppTheme">

${PLAY_ONLY_MANIFEST_META}        <activity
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
            android:foregroundServiceType="mediaProjection|specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="floating_recorder_controls" />
        </service>
    </application>
</manifest>
`, 'utf8');

// Write Play-Store MainActivity.java (Dismissible Play Store Update Dialog + AdMob Rewarded + Play Billing v7)
fs.writeFileSync(`${JAVA_DIR}/MainActivity.java`, azFinalizeMainJava(`package ${APP_ID};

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
import android.content.SharedPreferences;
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
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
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
import android.widget.TextView;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryProductDetailsResult;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import com.android.billingclient.api.QueryPurchasesParams;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.os.SystemClock;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends Activity implements PurchasesUpdatedListener {
    private static final String CHANNEL_ID = "az_arena_play_alerts";
    private static final String VIRTUAL_HOST = "azcarromstore.onrender.com";
    private static final String UPDATE_META_URL = "https://azcarromstore.onrender.com/play-version.json";
    private static final String PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=${APP_ID}";
    private static final String WEB_CLIENT_ID = "${WEB_CLIENT_ID}";
    private static final String EXPECTED_CERT_SHA256 = BuildConfig.EXPECTED_CERT_SHA256;
    private static final String ADMOB_REWARDED_ID = "${ADMOB_REWARDED_ID}";
    private static final String ADMOB_INTERSTITIAL_ID = "${ADMOB_INTERSTITIAL_ID}";
    private static final String VIP_SUB_ID = "${VIP_SUB_ID}";

    private static final int RC_GOOGLE_SIGN_IN = 9001;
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

    private Dialog updateNoticeDialog;
    private boolean isCheckingUpdate = false;
    private RewardedAd loadedRewardedAd;
    private boolean isLoadingAd = false;
    private InterstitialAd loadedInterstitialAd;
    private boolean isLoadingInterstitial = false;
    private boolean isInterstitialOnScreen = false;
    private long interstitialShownAtMonoMs = 0L;
    private BillingClient billingClient;
    private boolean isBillingConnected = false;

    private boolean isDebugBuild() {
        return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private boolean verifyAppIntegrity() {
        // Check package name matches official app ID (works identically on Play & Indus Free)
        if (!"${APP_ID}".equals(getPackageName())) {
            return false;
        }
        // Skip cert pin check on debug builds or when BuildConfig.EXPECTED_CERT_SHA256 is unset
        if (isDebugBuild() || EXPECTED_CERT_SHA256 == null || EXPECTED_CERT_SHA256.isEmpty()) {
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
            return false;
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
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> handleAzBack());
        }

        Window win = getWindow();
        win.setStatusBarColor(Color.parseColor("#0b1020"));
        win.setNavigationBarColor(Color.parseColor("#0b1020"));

        createNotificationChannel();
        requestNativeNotifPermission();
        // AdMob & Billing init after WebView loads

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
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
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
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ));
        splashRing.animateTo(72f, 950L, null);
        splashContainer.postDelayed(this::finishSplashGracefully, 4200L);
        setContentView(root);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l = 0, t = 0, r = 0, b = 0;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets sys = insets.getInsets(
                    android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout()
                    | android.view.WindowInsets.Type.ime()
                );
                l = sys.left; t = sys.top; r = sys.right; b = sys.bottom;
            } else {
                l = insets.getSystemWindowInsetLeft();
                t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight();
                b = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b);
            if (Build.VERSION.SDK_INT >= 30) return android.view.WindowInsets.CONSUMED;
            return insets.consumeSystemWindowInsets();
        });
        root.requestApplyInsets();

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
        webView.addJavascriptInterface(new PlayAdsBridge(), "AZPlayAds");
        webView.addJavascriptInterface(new PlayBillingBridge(), "AZPlayBilling");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url != null && VIRTUAL_HOST.equalsIgnoreCase(url.getHost())) {
                    String path = url.getPath();
                    if (path != null && path.startsWith("/api/")) {
                        return super.shouldInterceptRequest(view, request);
                    }
                    if (path == null || path.isEmpty() || "/".equals(path) || "/index.html".equals(path) || "/giveaway.html".equals(path)) {
                        url = url.buildUpon().path("/earn.html").build();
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
                    if (target > splashRing.getTargetProgress()) splashRing.animateTo(target, 260L, null);
                }
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                final Dialog popupDialog = new Dialog(MainActivity.this, android.R.style.Theme_DeviceDefault_NoActionBar);
                final WebView popupWeb = new WebView(MainActivity.this);
                final boolean[] handled = new boolean[]{ false };
                final boolean[] destroyed = new boolean[]{ false };
                WebSettings pws = popupWeb.getSettings();
                pws.setJavaScriptEnabled(true);
                pws.setDomStorageEnabled(true);
                pws.setAllowFileAccess(false);
                pws.setAllowFileAccessFromFileURLs(false);
                pws.setAllowUniversalAccessFromFileURLs(false);
                pws.setAllowContentAccess(false);
                pws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
                pws.setUserAgentString(cleanUa);
                CookieManager.getInstance().setAcceptThirdPartyCookies(popupWeb, true);
                final Runnable cleanupPopup = () -> {
                    if (destroyed[0]) return;
                    destroyed[0] = true;
                    try { if (popupDialog.isShowing()) popupDialog.dismiss(); } catch (Exception ignored) {}
                    try { popupWeb.stopLoading(); popupWeb.destroy(); } catch (Exception ignored) {}
                };
                popupWeb.setWebViewClient(new WebViewClient() {
                    private boolean interceptPopupUri(WebView v, Uri u) {
                        if (u == null) return false;
                        if (handled[0]) return true;
                        String scheme = u.getScheme() != null ? u.getScheme().toLowerCase(Locale.US) : "";
                        if ("about".equals(scheme)) return false;
                        if (VIRTUAL_HOST.equalsIgnoreCase(u.getHost()) || handleExternalUri(u)) {
                            handled[0] = true;
                            try { v.stopLoading(); } catch (Exception ignored) {}
                            view.post(cleanupPopup);
                            return true;
                        }
                        if (!isFinishing() && !isDestroyed() && !popupDialog.isShowing()) {
                            try { popupDialog.show(); } catch (Exception ignored) {}
                        }
                        return false;
                    }
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        return interceptPopupUri(v, req != null ? req.getUrl() : null);
                    }
                    @Override
                    public void onPageStarted(WebView v, String url, android.graphics.Bitmap favicon) {
                        if (url != null && interceptPopupUri(v, Uri.parse(url))) return;
                        super.onPageStarted(v, url, favicon);
                    }
                });
                popupDialog.setContentView(popupWeb);
                popupDialog.setOnDismissListener(azPopupIgnored -> {
                    handled[0] = true;
                    cleanupPopup.run();
                });
                view.postDelayed(() -> {
                    if (!handled[0] && !popupDialog.isShowing()) {
                        handled[0] = true;
                        cleanupPopup.run();
                    }
                }, 10000L);
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(popupWeb);
                resultMsg.sendToTarget();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (fileUploadCallback != null) {
                    try { fileUploadCallback.onReceiveValue(null); } catch (Exception ignored) {}
                }
                fileUploadCallback = filePathCallback;
                try {
                    startActivityForResult(fileChooserParams.createIntent(), 202);
                    return true;
                } catch (Exception e) {
                    fileUploadCallback = null;
                    return false;
                }
            }
        });

        String startRoute = getRouteFromIntent(getIntent());
        webView.loadUrl("https://" + VIRTUAL_HOST + "/" + startRoute);
        webView.postDelayed(this::initAdMobAndBilling, 1500L);
        checkForPlayStoreUpdate();
    }

    // ================= ADMOB REWARDED ADS & GOOGLE PLAY BILLING v7 =================
    private void initAdMobAndBilling() {
        gatherConsentThenStartAds();

        try {
            billingClient = BillingClient.newBuilder(this)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
            connectBillingClient(null);
        } catch (Throwable ignored) {}
    }

    private boolean adsStarted = false;
    private ConsentInformation consentInfo;

    private void gatherConsentThenStartAds() {
        try {
            consentInfo = UserMessagingPlatform.getConsentInformation(this);
            ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
            consentInfo.requestConsentInfoUpdate(this, params,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(this, formError -> startAdsIfAllowed()),
                requestError -> startAdsIfAllowed());
            startAdsIfAllowed();
        } catch (Throwable ignored) {}
    }

    private void startAdsIfAllowed() {
        if (adsStarted || consentInfo == null || !consentInfo.canRequestAds()) return;
        adsStarted = true;
        try {
            MobileAds.initialize(this, status -> runOnUiThread(() -> { preloadRewardedAd(); preloadInterstitialAd(); }));
        } catch (Throwable ignored) {}
    }

    private void preloadRewardedAd() {
        if (!adsStarted) return;
        if (isLoadingAd || loadedRewardedAd != null) return;
        isLoadingAd = true;
        AdRequest req = new AdRequest.Builder().build();
        RewardedAd.load(this, ADMOB_REWARDED_ID, req, new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(RewardedAd ad) {
                loadedRewardedAd = ad;
                isLoadingAd = false;
            }
            @Override
            public void onAdFailedToLoad(LoadAdError err) {
                loadedRewardedAd = null;
                isLoadingAd = false;
            }
        });
    }

    private void preloadInterstitialAd() {
        if (!adsStarted) return;
        if (isLoadingInterstitial || loadedInterstitialAd != null) return;
        isLoadingInterstitial = true;
        AdRequest req = new AdRequest.Builder().build();
        InterstitialAd.load(this, ADMOB_INTERSTITIAL_ID, req, new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(InterstitialAd ad) {
                loadedInterstitialAd = ad;
                isLoadingInterstitial = false;
            }
            @Override
            public void onAdFailedToLoad(LoadAdError err) {
                loadedInterstitialAd = null;
                isLoadingInterstitial = false;
            }
        });
    }

    private void deliverInterstitialResultToJs(boolean completed, long elapsedMs) {
        runOnUiThread(() -> {
            if (webView == null) return;
            webView.evaluateJavascript(
                "if(window.__azOnPlayInterstitialDone)window.__azOnPlayInterstitialDone(" + completed + "," + elapsedMs + ");",
                null
            );
        });
    }

    private boolean isDeviceOnlineNative() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            if (Build.VERSION.SDK_INT >= 23) {
                android.net.Network nw = cm.getActiveNetwork();
                if (nw == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(nw);
                return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            } else {
                NetworkInfo ni = cm.getActiveNetworkInfo();
                return ni != null && ni.isConnected();
            }
        } catch (Throwable e) {
            return true;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (loadedInterstitialAd == null) preloadInterstitialAd();
        if (loadedRewardedAd == null) preloadRewardedAd();
        if (webView != null && !isInterstitialOnScreen) {
            webView.postDelayed(() -> {
                if (webView != null && !isInterstitialOnScreen) {
                    webView.evaluateJavascript("if(window.__azOnAppResumedForAdCheck)window.__azOnAppResumedForAdCheck();", null);
                }
            }, 650L);
        }
    }

    private void deliverAdResultToJs(boolean earned, String msg) {
        runOnUiThread(() -> {
            if (webView == null) return;
            webView.evaluateJavascript(
                "if(window.__azOnPlayAdRewarded)window.__azOnPlayAdRewarded(" + earned + "," + JSONObject.quote(msg != null ? msg : "") + ");",
                null
            );
        });
    }

    private void connectBillingClient(Runnable onReady) {
        if (billingClient == null) return;
        if (isBillingConnected && billingClient.isReady()) {
            if (onReady != null) onReady.run();
            return;
        }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult res) {
                isBillingConnected = (res.getResponseCode() == BillingClient.BillingResponseCode.OK);
                if (isBillingConnected) {
                    queryExistingSubscriptions();
                    if (onReady != null) runOnUiThread(onReady);
                }
            }
            @Override
            public void onBillingServiceDisconnected() {
                isBillingConnected = false;
                if (webView != null) webView.postDelayed(() -> { try { connectBillingClient(null); } catch (Throwable ignored) {} }, 4000L);
            }
        });
    }

    private void queryExistingSubscriptions() {
        if (billingClient == null || !billingClient.isReady()) return;
        QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.SUBS)
            .build();
        billingClient.queryPurchasesAsync(params, (res, purchases) -> {
            if (res.getResponseCode() != BillingClient.BillingResponseCode.OK || purchases == null) return;
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED && p.getProducts().contains(VIP_SUB_ID)) {
                    acknowledgeAndNotifyPurchase(p);
                }
            }
        });
    }

    private void launchVipSubscriptionFlow() {
        connectBillingClient(() -> {
            if (billingClient == null || !billingClient.isReady()) {
                deliverBillingResultToJs(false, VIP_SUB_ID, "", "Google Play Billing unavailable on this device.");
                return;
            }
            QueryProductDetailsParams.Product prod = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(VIP_SUB_ID)
                .setProductType(BillingClient.ProductType.SUBS)
                .build();
            QueryProductDetailsParams qParams = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(prod))
                .build();
            billingClient.queryProductDetailsAsync(qParams, (br, pdResult) -> {
                List<ProductDetails> list = pdResult.getProductDetailsList();
                if (br.getResponseCode() != BillingClient.BillingResponseCode.OK || list == null || list.isEmpty()) {
                    deliverBillingResultToJs(false, VIP_SUB_ID, "", "VIP Pass subscription (" + VIP_SUB_ID + ") is not live on Play Console yet.");
                    return;
                }
                ProductDetails details = list.get(0);
                List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
                if (offers == null || offers.isEmpty()) {
                    deliverBillingResultToJs(false, VIP_SUB_ID, "", "No active subscription offer found.");
                    return;
                }
                BillingFlowParams.ProductDetailsParams pdp = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(details)
                    .setOfferToken(offers.get(0).getOfferToken())
                    .build();
                BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Collections.singletonList(pdp))
                    .build();
                runOnUiThread(() -> billingClient.launchBillingFlow(MainActivity.this, flowParams));
            });
        });
    }

    @Override
    public void onPurchasesUpdated(BillingResult res, List<Purchase> purchases) {
        if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    acknowledgeAndNotifyPurchase(p);
                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    deliverBillingResultToJs(false, VIP_SUB_ID, "", "Payment is pending. VIP unlocks automatically once Google Play confirms it.");
                }
            }
        } else if (res.getResponseCode() != BillingClient.BillingResponseCode.USER_CANCELED) {
            deliverBillingResultToJs(false, VIP_SUB_ID, "", "Purchase failed: " + res.getDebugMessage());
        }
    }

    private void acknowledgeAndNotifyPurchase(Purchase p) {
        if (!p.isAcknowledged() && billingClient != null) {
            AcknowledgePurchaseParams ack = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(p.getPurchaseToken())
                .build();
            billingClient.acknowledgePurchase(ack, br -> {
                if (br.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    deliverBillingResultToJs(true, VIP_SUB_ID, p.getPurchaseToken(), "");
                } else {
                    deliverBillingResultToJs(false, VIP_SUB_ID, "", "Could not confirm the purchase with Google Play. Reopen the app to retry.");
                }
            });
            return;
        }
        deliverBillingResultToJs(true, VIP_SUB_ID, p.getPurchaseToken(), "");
    }

    private void deliverBillingResultToJs(boolean ok, String productId, String token, String err) {
        runOnUiThread(() -> {
            if (webView == null) return;
            webView.evaluateJavascript(
                "if(window.__azOnPlayBillingResult)window.__azOnPlayBillingResult(" + ok + "," + JSONObject.quote(productId) + "," + JSONObject.quote(token) + "," + JSONObject.quote(err) + ");",
                null
            );
        });
    }

    // ================= DISMISSIBLE PLAY STORE UPDATE POPUP (NEVER FORCED, ZERO APK DOWNLOAD) =================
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

    private void checkForPlayStoreUpdate() {
        if (isCheckingUpdate) return;
        if (updateNoticeDialog != null && updateNoticeDialog.isShowing()) return;
        isCheckingUpdate = true;

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(UPDATE_META_URL + "?_t=" + System.currentTimeMillis());
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setUseCaches(false);
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(10000);
                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();
                    JSONObject obj = new JSONObject(sb.toString());
                    String remoteVer = obj.optString("v", "").trim();
                    String storeUrl = obj.optString("playStoreUrl", PLAY_STORE_URL).trim();
                    String notes = obj.optString("notes", "A newer version of AZ Carrom Arena is available on Google Play.").trim();
                    String localVer = getInstalledVersionName();
                    String dismissedVer = getSharedPreferences("az_play_upd", MODE_PRIVATE).getString("dismissed_v", "");
                    if (isRemoteVersionNewer(remoteVer, localVer) && !remoteVer.equals(dismissedVer)) {
                        runOnUiThread(() -> showDismissiblePlayUpdateDialog(localVer, remoteVer, storeUrl, notes));
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
                isCheckingUpdate = false;
            }
        }).start();
    }

    private void showDismissiblePlayUpdateDialog(String localVer, String remoteVer, String storeUrl, String notes) {
        if (isFinishing() || isDestroyed()) return;
        if (updateNoticeDialog != null && updateNoticeDialog.isShowing()) return;

        updateNoticeDialog = new Dialog(this);
        updateNoticeDialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        updateNoticeDialog.setCancelable(true);
        updateNoticeDialog.setCanceledOnTouchOutside(true);

        FrameLayout wrapper = new FrameLayout(this);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(20), dp(22), dp(20), dp(18));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.parseColor("#0f172a"));
        cardBg.setCornerRadius(dp(22));
        cardBg.setStroke(dp(1), Color.parseColor("#38bdf8"));
        card.setBackground(cardBg);

        TextView closeX = new TextView(this);
        closeX.setText("✕");
        closeX.setTextColor(Color.WHITE);
        closeX.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        closeX.setTypeface(Typeface.DEFAULT_BOLD);
        closeX.setGravity(Gravity.CENTER);
        GradientDrawable xBg = new GradientDrawable();
        xBg.setColor(Color.parseColor("#334155"));
        xBg.setShape(GradientDrawable.OVAL);
        closeX.setBackground(xBg);
        closeX.setOnClickListener(v -> {
            getSharedPreferences("az_play_upd", MODE_PRIVATE).edit().putString("dismissed_v", remoteVer).apply();
            updateNoticeDialog.dismiss();
        });

        TextView title = new TextView(this);
        title.setText("Update Available");
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        card.addView(title);

        TextView verText = new TextView(this);
        verText.setText("v" + localVer + " → v" + remoteVer);
        verText.setTextColor(Color.parseColor("#38bdf8"));
        verText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        verText.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams vLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        vLp.topMargin = dp(4);
        card.addView(verText, vLp);

        TextView notesView = new TextView(this);
        notesView.setText(notes);
        notesView.setTextColor(Color.parseColor("#cbd5e1"));
        notesView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        notesView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams nLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nLp.topMargin = dp(12);
        card.addView(notesView, nLp);

        Button playBtn = new Button(this);
        playBtn.setText("Update on Play Store");
        playBtn.setAllCaps(false);
        playBtn.setTextColor(Color.WHITE);
        playBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bBg = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[]{Color.parseColor("#0284c7"), Color.parseColor("#0ea5e9")});
        bBg.setCornerRadius(dp(14));
        playBtn.setBackground(bBg);
        LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46));
        bLp.topMargin = dp(18);
        card.addView(playBtn, bLp);

        Button laterBtn = new Button(this);
        laterBtn.setText("Later");
        laterBtn.setAllCaps(false);
        laterBtn.setTextColor(Color.parseColor("#94a3b8"));
        laterBtn.setBackgroundColor(Color.TRANSPARENT);
        LinearLayout.LayoutParams lLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(40));
        lLp.topMargin = dp(6);
        card.addView(laterBtn, lLp);

        playBtn.setOnClickListener(v -> {
            updateNoticeDialog.dismiss();
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception e) {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(storeUrl.isEmpty() ? PLAY_STORE_URL : storeUrl)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            }
        });
        laterBtn.setOnClickListener(v -> {
            getSharedPreferences("az_play_upd", MODE_PRIVATE).edit().putString("dismissed_v", remoteVer).apply();
            updateNoticeDialog.dismiss();
        });

        wrapper.addView(card, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        FrameLayout.LayoutParams xLp = new FrameLayout.LayoutParams(dp(30), dp(30), Gravity.TOP | Gravity.END);
        xLp.topMargin = dp(12);
        xLp.rightMargin = dp(12);
        wrapper.addView(closeX, xLp);

        updateNoticeDialog.setContentView(wrapper);
        Window dWin = updateNoticeDialog.getWindow();
        if (dWin != null) {
            dWin.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            dWin.setLayout(Math.round(getResources().getDisplayMetrics().widthPixels * 0.88f), ViewGroup.LayoutParams.WRAP_CONTENT);
            WindowManager.LayoutParams lp = dWin.getAttributes();
            lp.dimAmount = 0.78f;
            dWin.setAttributes(lp);
            dWin.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        }
        updateNoticeDialog.show();
    }

    // ================= SPLASH, ROUTING, RECORDER & NATIVE BRIDGES =================
    private void finishSplashGracefully() {
        if (splashDismissed) return;
        splashDismissed = true;
        Runnable reveal = () -> {
            if (webView != null) webView.animate().alpha(1f).setDuration(220).start();
            if (splashContainer != null && splashContainer.getVisibility() == View.VISIBLE) {
                splashContainer.animate().alpha(0f).setDuration(240).withEndAction(() -> splashContainer.setVisibility(View.GONE)).start();
            }
        };
        if (splashRing != null) splashRing.animateTo(100f, 300L, reveal);
        else reveal.run();
    }

    private static class SplashRingView extends View {
        private final Paint trackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint arcPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF bounds = new RectF();
        private float progress = 0f, targetProgress = 0f;
        private ValueAnimator animator;
        SplashRingView(Context ctx) {
            super(ctx);
            float d = ctx.getResources().getDisplayMetrics().density;
            trackPaint.setStyle(Paint.Style.STROKE); trackPaint.setStrokeWidth(d * 4.5f); trackPaint.setColor(Color.parseColor("#2438BDF8"));
            arcPaint.setStyle(Paint.Style.STROKE); arcPaint.setStrokeWidth(d * 4.5f); arcPaint.setStrokeCap(Paint.Cap.ROUND); arcPaint.setColor(Color.parseColor("#00F3FF"));
        }
        float getTargetProgress() { return targetProgress; }
        void animateTo(float target, long durationMs, Runnable onDone) {
            targetProgress = Math.max(0f, Math.min(100f, target));
            if (animator != null) animator.cancel();
            animator = ValueAnimator.ofFloat(progress, targetProgress);
            animator.setDuration(durationMs);
            animator.setInterpolator(new DecelerateInterpolator());
            animator.addUpdateListener(a -> { progress = (Float) a.getAnimatedValue(); invalidate(); });
            animator.start();
            if (onDone != null) postDelayed(onDone, durationMs + 30L);
        }
        @Override protected void onDraw(Canvas canvas) {
            float pad = arcPaint.getStrokeWidth() * 2f;
            bounds.set(pad, pad, getWidth() - pad, getHeight() - pad);
            canvas.drawOval(bounds, trackPaint);
            float sweep = (progress / 100f) * 360f;
            if (sweep > 1f) canvas.drawArc(bounds, -90f, sweep, false, arcPaint);
        }
    }

    private int dp(int val) { return Math.round(val * getResources().getDisplayMetrics().density); }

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

    private String getRouteFromIntent(Intent intent) {
        if (intent != null && intent.hasExtra("open_route")) {
            String r = intent.getStringExtra("open_route");
            if ("admin.html".equalsIgnoreCase(r)) return "admin.html";
        }
        return "earn.html";
    }

    private boolean handleExternalUri(Uri uri) {
        if (uri == null) return false;
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        if (!"http".equals(scheme) && !"https".equals(scheme) && !"mailto".equals(scheme) && !"tel".equals(scheme) && !"market".equals(scheme) && !"tg".equals(scheme) && !"whatsapp".equals(scheme)) {
            return true; // Block file://, content://, javascript:, data:, intent:// redirects inside WebView
        }
        if ("https".equals(scheme) && (
            VIRTUAL_HOST.equals(host) ||
            host.equals("accounts.google.com") ||
            host.equals("firebaseapp.com") || host.endsWith(".firebaseapp.com") ||
            host.equals("googleapis.com") || host.endsWith(".googleapis.com") ||
            host.equals("gstatic.com") || host.endsWith(".gstatic.com")
        )) {
            return false;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (Exception e) {
            return true;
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

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == RC_GOOGLE_SIGN_IN) {
            try {
                Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
                GoogleSignInAccount account = task.getResult(ApiException.class);
                if (account != null && account.getIdToken() != null) { deliverGoogleResultToJs(account.getIdToken(), null); } else { deliverGoogleResultToJs(null, "No ID token returned"); }
            } catch (ApiException e) {
                deliverGoogleResultToJs(null, "Sign-In failed (code " + e.getStatusCode() + ")");
            }
            return;
        }
        if (requestCode == RC_SD_TREE && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri treeUri = data.getData();
            try { getContentResolver().takePersistableUriPermission(treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Throwable ignored) {}
            String label = "SD Card";
            getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).edit().putString("sd_tree_uri", treeUri.toString()).putString("sd_tree_label", label).apply();
            if (webView != null) webView.evaluateJavascript("if(window.__azOnSdFolderPicked)window.__azOnSdFolderPicked(" + JSONObject.quote(label) + ");", null);
            return;
        }
        if (requestCode == RC_SCREEN_CAPTURE && resultCode == RESULT_OK && data != null) {
            Intent svc = new Intent(this, ScreenRecordService.class);
            svc.setAction(ScreenRecordService.ACTION_BEGIN_RECORD);
            svc.putExtra("resultCode", resultCode); svc.putExtra("resultData", data);
            svc.putExtra("matchCode", pendMatchCode); svc.putExtra("tourneyId", pendTourneyId);
            svc.putExtra("rIdx", pendRIdx); svc.putExtra("mIdx", pendMIdx);
            svc.putExtra("isTestMode", pendTestMode); svc.putExtra("settingsJson", loadRecPrefsJson());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc); else startService(svc);
            return;
        }
        if (requestCode == 202 && fileUploadCallback != null) {
            fileUploadCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileUploadCallback = null;
        }
    }

    private String loadRecPrefsJson() {
        if (cachedRecPrefsJson != null && !cachedRecPrefsJson.isEmpty()) return cachedRecPrefsJson;
        String saved = getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).getString("cfg", "");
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
        } catch (Exception e) { return "{}"; }
    }

    private boolean detectRemovableSdCard() {
        try {
            File[] dirs = getExternalFilesDirs(Environment.DIRECTORY_MOVIES);
            if (dirs != null && dirs.length > 1 && dirs[1] != null) return Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState(dirs[1]));
        } catch (Throwable ignored) {}
        return false;
    }

    private void beginScreenCaptureRequest() {
        Intent svc = new Intent(this, ScreenRecordService.class);
        svc.setAction(ScreenRecordService.ACTION_LAUNCH_STANDBY);
        svc.putExtra("matchCode", pendMatchCode); svc.putExtra("tourneyId", pendTourneyId);
        svc.putExtra("rIdx", pendRIdx); svc.putExtra("mIdx", pendMIdx);
        svc.putExtra("isTestMode", pendTestMode); svc.putExtra("skipServiceGameLaunch", true);
        svc.putExtra("settingsJson", loadRecPrefsJson());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc); else startService(svc);
    }

    public static void notifyJsCheatAlert(String json) {}
    public static void syncCachedRecPrefsFromService(String json) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || json == null) return;
        act.cachedRecPrefsJson = json;
        act.runOnUiThread(() -> { if (act.webView != null) act.webView.evaluateJavascript("if(window.__azOnNativeRecPrefsChanged)window.__azOnNativeRecPrefsChanged(" + JSONObject.quote(json) + ");", null); });
    }
    public static void notifyJsThemeChange(String mode) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || act.webView == null) return;
        act.runOnUiThread(() -> { if (act.webView != null) act.webView.evaluateJavascript("if(window.__azOnNativeThemeChange)window.__azOnNativeThemeChange(" + JSONObject.quote(mode) + ");", null); });
    }
    public static void notifyJsFairPlayReport(String json) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || act.webView == null) return;
        act.runOnUiThread(() -> { if (act.webView != null) act.webView.evaluateJavascript("if(window.__azOnFairPlayReport)window.__azOnFairPlayReport(" + JSONObject.quote(json) + ");", null); });
    }
    public static void notifyJsRecorderState(boolean running, String msg) {
        MainActivity act = activeActivityRef != null ? activeActivityRef.get() : null;
        if (act == null || act.webView == null) return;
        act.runOnUiThread(() -> { if (act.webView != null) act.webView.evaluateJavascript("if(window.__azOnRecorderState)window.__azOnRecorderState(" + running + "," + JSONObject.quote(msg != null ? msg : "") + ");", null); });
    }

    private void handleAzBack() {
        if (webView == null) { moveTaskToBack(true); return; }
        webView.evaluateJavascript("(function(){try{return window.__azHandleHardwareBack?window.__azHandleHardwareBack():false;}catch(e){return false;}})()", val -> {
            if ("true".equals(val)) return;
            // AZ_V223: legal pages have no JS back handler - navigate back instead of minimizing the app
            String azUrl = webView != null ? webView.getUrl() : null;
            String azPath = "";
            try {
                if (azUrl != null) {
                    String azPp = Uri.parse(azUrl).getPath();
                    if (azPp != null) azPath = azPp;
                }
            } catch (Exception ignored) {}
            if (webView != null && (azPath.endsWith("/privacy.html") || azPath.endsWith("/terms.html") || azPath.endsWith("/delete-account.html"))) {
                if (webView.canGoBack()) webView.goBack();
                else webView.loadUrl("https://" + VIRTUAL_HOST + "/earn.html");
                return;
            }
            moveTaskToBack(true);
        });
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleAzBack();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "AZ Carrom Arena Alerts", NotificationManager.IMPORTANCE_HIGH);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }
    private void requestNativeNotifPermission() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
        }
    }

    public class PlayAdsBridge {
        @JavascriptInterface
        public void showPrivacyOptions() {
            runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(MainActivity.this, formError -> {
                if (formError != null) Toast.makeText(MainActivity.this, "Privacy options are not available right now", Toast.LENGTH_SHORT).show();
            }));
        }

        @JavascriptInterface
        public boolean isPrivacyOptionsRequired() {
            return consentInfo != null && consentInfo.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        }

        @JavascriptInterface
        public boolean isRewardedAdReady() { return loadedRewardedAd != null; }

        @JavascriptInterface
        public boolean isInterstitialReady() { return loadedInterstitialAd != null; }

        @JavascriptInterface
        public void preloadInterstitialIfNeeded() { runOnUiThread(MainActivity.this::preloadInterstitialAd); }

        @JavascriptInterface
        public long getMonotonicMs() { return SystemClock.elapsedRealtime(); }

        @JavascriptInterface
        public boolean isNetworkConnected() { return isDeviceOnlineNative(); }

        @JavascriptInterface
        public void setPendingAdFlag(boolean pending) {
            getSharedPreferences("az_ad_guard", MODE_PRIVATE).edit().putBoolean("pending_interstitial", pending).apply();
        }

        @JavascriptInterface
        public boolean getPendingAdFlag() {
            return getSharedPreferences("az_ad_guard", MODE_PRIVATE).getBoolean("pending_interstitial", false);
        }

        @JavascriptInterface
        public void showInterstitialAd() {
            runOnUiThread(() -> {
                if (loadedInterstitialAd == null) {
                    preloadInterstitialAd();
                    deliverInterstitialResultToJs(false, 0L);
                    return;
                }
                final InterstitialAd ad = loadedInterstitialAd;
                loadedInterstitialAd = null;
                isInterstitialOnScreen = true;
                interstitialShownAtMonoMs = SystemClock.elapsedRealtime();
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override public void onAdDismissedFullScreenContent() {
                        isInterstitialOnScreen = false;
                        long elapsed = Math.max(0L, SystemClock.elapsedRealtime() - interstitialShownAtMonoMs);
                        boolean validView = elapsed >= 4000L;
                        if (validView) {
                            getSharedPreferences("az_ad_guard", MODE_PRIVATE).edit().putBoolean("pending_interstitial", false).apply();
                        }
                        preloadInterstitialAd();
                        deliverInterstitialResultToJs(validView, elapsed);
                    }
                    @Override public void onAdFailedToShowFullScreenContent(AdError adError) {
                        isInterstitialOnScreen = false;
                        preloadInterstitialAd();
                        deliverInterstitialResultToJs(false, 0L);
                    }
                });
                ad.show(MainActivity.this);
            });
        }

        @JavascriptInterface
        public void showRewardedAd() {
            runOnUiThread(() -> {
                if (loadedRewardedAd == null) {
                    preloadRewardedAd();
                    deliverAdResultToJs(false, "Ad is still loading. Please tap Watch Ad again in 2 seconds.");
                    return;
                }
                final RewardedAd ad = loadedRewardedAd;
                loadedRewardedAd = null;
                final boolean[] earned = new boolean[]{ false };
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override public void onAdDismissedFullScreenContent() {
                        preloadRewardedAd();
                        deliverAdResultToJs(earned[0], earned[0] ? "Ad completed!" : "Watch the full ad to unlock entry.");
                    }
                    @Override public void onAdFailedToShowFullScreenContent(AdError adError) {
                        preloadRewardedAd();
                        deliverAdResultToJs(false, "Could not show ad. Please retry.");
                    }
                });
                ad.show(MainActivity.this, rewardItem -> earned[0] = true);
            });
        }
    }

    public class PlayBillingBridge {
        @JavascriptInterface
        public boolean isBillingReady() { return isBillingConnected; }

        @JavascriptInterface
        public void subscribeVipWeekly() { runOnUiThread(() -> launchVipSubscriptionFlow()); }

        @JavascriptInterface
        public void queryActiveVip() { runOnUiThread(() -> queryExistingSubscriptions()); }
    }

    public class AndroidBridge {
        @JavascriptInterface public String getServerTimeMs() { return String.valueOf(System.currentTimeMillis()); }
        @JavascriptInterface public boolean hasOverlayPermission() { return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(MainActivity.this); }
        @JavascriptInterface public void requestOverlayPermission() { runOnUiThread(() -> { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }); }
        @JavascriptInterface public boolean hasSdCard() { return detectRemovableSdCard(); }
        @JavascriptInterface public String getSdCardFolderLabel() { return getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).getString("sd_tree_label", ""); }
        @JavascriptInterface public void pickSdCardFolder() { runOnUiThread(() -> { try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), RC_SD_TREE); } catch (Throwable ignored) {} }); }
        @JavascriptInterface public void saveProfileAvatarForBall(String src) {
            if (src == null || src.trim().isEmpty()) return;
            getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).edit().putString("ball_avatar_src", src.trim()).apply();
            if (ScreenRecordService.isOverlayActive) {
                try {
                    Intent upd = new Intent(MainActivity.this, ScreenRecordService.class);
                    upd.setAction(ScreenRecordService.ACTION_UPDATE_AVATAR);
                    upd.putExtra("avatarSrc", src.trim());
                    startService(upd);
                } catch (Throwable ignored) {}
            }
        }
        @JavascriptInterface public String getCacheSizeLabel() { return "0.0 MB"; }
        @JavascriptInterface public String clearAppCacheNow() { runOnUiThread(() -> { try { if (webView != null) webView.clearCache(true); } catch (Throwable ignored) {} }); return "0.0 MB"; }
        @JavascriptInterface public boolean isRecordingActive() { return ScreenRecordService.isRunning; }
        @JavascriptInterface public String getRecorderSettingsJson() { return loadRecPrefsJson(); }
        @JavascriptInterface public void saveRecorderSettingsJson(String json) { if (json != null) { cachedRecPrefsJson = json; getSharedPreferences("az_recorder_prefs", MODE_PRIVATE).edit().putString("cfg", json).apply(); } }
        @JavascriptInterface public void openFloatingBallStandby(String mc, String tid, int r, int m) { runOnUiThread(() -> { pendMatchCode = mc; pendTourneyId = tid; pendRIdx = r; pendMIdx = m; pendTestMode = (tid == null || tid.isEmpty()); beginScreenCaptureRequest(); }); }
        @JavascriptInterface public void startFairPlayMatch(String mc, String tid, int r, int m) { openFloatingBallStandby(mc, tid, r, m); }
        @JavascriptInterface public void startQuickTestRecording() { openFloatingBallStandby("TEST", "", 0, 0); }
        @JavascriptInterface public String consumePendingCheatAlerts() { return ""; }
        @JavascriptInterface public void stopRecordingNow() { startService(new Intent(MainActivity.this, ScreenRecordService.class).setAction(ScreenRecordService.ACTION_STOP)); }
        @JavascriptInterface public void checkForUpdates() { runOnUiThread(() -> checkForPlayStoreUpdate()); }
        @JavascriptInterface public void startGoogleSignIn() {
            runOnUiThread(() -> {
                if (googleSignInClient == null) { deliverGoogleResultToJs(null, "Google Sign-In unavailable"); return; }
                googleSignInClient.signOut().addOnCompleteListener(t -> startActivityForResult(googleSignInClient.getSignInIntent(), RC_GOOGLE_SIGN_IN));
            });
        }
        @JavascriptInterface public boolean hasPermission() { return Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED; }
        @JavascriptInterface public void requestPermission() { runOnUiThread(() -> requestNativeNotifPermission()); }
        @JavascriptInterface public void notify(String title, String body, String route) {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
            Intent tap = new Intent(MainActivity.this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            tap.putExtra("open_route", route != null ? route : "earn.html");
            PendingIntent pi = PendingIntent.getActivity(MainActivity.this, (int)(System.currentTimeMillis() & 0x7fffffff), tap, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(MainActivity.this, CHANNEL_ID) : new Notification.Builder(MainActivity.this);
            b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle(title != null ? title : "${APP_NAME}").setContentText(body != null ? body : "").setAutoCancel(true).setContentIntent(pi);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify((int)(System.currentTimeMillis() & 0x7fffffff), b.build());
        }
    }
}
`), 'utf8');

// Extract & sanitize ScreenRecordService.java & RecPermissionActivity.java directly from scripts/build-android.mjs
const origBuild = fs.readFileSync('scripts/build-android.mjs', 'utf8');
const mSvc = origBuild.match(/const SCREEN_RECORD_SERVICE_SRC = ("(?:[^"\\]|\\.)*");/);
const mPerm = origBuild.match(/const REC_PERMISSION_ACTIVITY_SRC = ("(?:[^"\\]|\\.)*");/);
if (!mSvc || !mPerm) throw new Error('Could not extract recorder sources from scripts/build-android.mjs');

let svcJava = JSON.parse(mSvc[1]);
let permJava = JSON.parse(mPerm[1]);

// Rename package & clean all Play Store red-flag APIs (NO getInstalledApplications, NO hack package list, NO Miniclip package query)
svcJava = svcJava.replaceAll('com.azcarromstore.app', APP_ID);
svcJava = svcJava.replaceAll('AZ Carrom Store', APP_NAME);
svcJava = svcJava.replaceAll('Carrom Pool', 'Game');
svcJava = svcJava.replace(
  /private CheatFinding detectInstalledCheatApp\(\)[\s\S]*?return null;\n    \}/,
  'private CheatFinding detectInstalledCheatApp() {\n        return null;\n    }'
);
svcJava = svcJava.replace(
  /private void launchCarromOrHome\(\) \{[\s\S]*?private void runCountdownThenRecord\(/,
  'private void launchCarromOrHome() {\n        try {\n            Intent home = new Intent(Intent.ACTION_MAIN);\n            home.addCategory(Intent.CATEGORY_HOME);\n            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);\n            startActivity(home);\n        } catch (Exception ignored) {}\n    }\n\n    private void runCountdownThenRecord('
);
permJava = permJava.replaceAll('com.azcarromstore.app', APP_ID);

// AZ_V222_FULLSCREEN_CAPTURE_START
// Android 14+ : record the entire screen by default (no "Share one app" confusion)
function azWrapCaptureIntent(src) {
  const re = /\.\s*createScreenCaptureIntent\s*\(\s*\)/g;
  let out = '';
  let last = 0;
  let n = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    let i = m.index - 1;
    while (i >= 0 && /\s/.test(src[i])) i--;
    const end = i + 1;
    while (i >= 0) {
      const c = src[i];
      if (/[\w.$]/.test(c)) { i--; continue; }
      if (c === ')' || c === ']') {
        const open = c === ')' ? '(' : '[';
        let depth = 0;
        for (; i >= 0; i--) {
          if (src[i] === c) depth++;
          else if (src[i] === open) { depth--; if (depth === 0) break; }
        }
        i--;
        continue;
      }
      break;
    }
    const start = i + 1;
    out += src.slice(last, start) + 'azCaptureIntent(' + src.slice(start, end) + ')';
    last = m.index + m[0].length;
    n++;
  }
  out += src.slice(last);
  if (n > 0) {
    const helper = [
      '',
      '    private static android.content.Intent azCaptureIntent(android.media.projection.MediaProjectionManager m) {',
      '        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {',
      '            try { return m.createScreenCaptureIntent(android.media.projection.MediaProjectionConfig.createConfigForDefaultDisplay()); } catch (Throwable ignored) {}',
      '        }',
      '        return m.createScreenCaptureIntent();',
      '    }',
      ''
    ].join('\n');
    const lb = out.lastIndexOf('}');
    out = out.slice(0, lb) + helper + out.slice(lb);
  }
  return { src: out, n: n };
}
{
  const r1 = azWrapCaptureIntent(permJava);
  const r2 = azWrapCaptureIntent(svcJava);
  permJava = r1.src;
  svcJava = r2.src;
  if (r1.n + r2.n === 0) {
    console.error('AZ_V222: createScreenCaptureIntent() not found in recorder sources.');
    process.exit(1);
  }
  console.log('AZ_V222: full-screen default capture config applied to ' + (r1.n + r2.n) + ' call site(s).');
}
// AZ_V222_FULLSCREEN_CAPTURE_END


// AZ_V224_LINT_AUDIO_FIX_START
{
  const audioAnchor = 'if (Build.VERSION.SDK_INT < 29 || mediaProjection == null) return false;';
  if (!svcJava.includes(audioAnchor)) throw new Error('Missing trySetupInternalAudioCapture anchor');
  if (!svcJava.includes('if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return false;')) {
    svcJava = svcJava.replace(
      audioAnchor,
      audioAnchor + '\n        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return false;'
    );
  }
  permJava = "package __APP_ID__;\n\nimport android.Manifest;\nimport android.app.Activity;\nimport android.app.Dialog;\nimport android.content.Context;\nimport android.content.Intent;\nimport android.content.SharedPreferences;\nimport android.content.pm.PackageManager;\nimport android.graphics.Color;\nimport android.graphics.Typeface;\nimport android.graphics.drawable.ColorDrawable;\nimport android.graphics.drawable.GradientDrawable;\nimport android.media.projection.MediaProjectionManager;\nimport android.net.Uri;\nimport android.os.Build;\nimport android.os.Bundle;\nimport android.provider.Settings;\nimport android.util.TypedValue;\nimport android.view.Gravity;\nimport android.view.ViewGroup;\nimport android.view.Window;\nimport android.view.WindowManager;\nimport android.widget.Button;\nimport android.widget.LinearLayout;\nimport android.widget.TextView;\nimport android.widget.Toast;\n\npublic class RecPermissionActivity extends Activity {\n    private static final int RC_AUDIO = 8101;\n    private static final int RC_CAPTURE = 8102;\n    private boolean wantsInternalAudio = true;\n    private boolean waitingForSettingsReturn = false;\n    private boolean captureLaunched = false;\n    private Dialog audioDialog = null;\n\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        overridePendingTransition(0, 0);\n        wantsInternalAudio = getIntent().getBooleanExtra(\"wantsInternalAudio\", true);\n\n        if (wantsInternalAudio && Build.VERSION.SDK_INT >= 29\n                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {\n            SharedPreferences sp = getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE);\n            boolean askedBefore = sp.getBoolean(\"audio_perm_asked\", false);\n            if (askedBefore && !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) {\n                showAudioPermissionDialog(false);\n            } else {\n                sp.edit().putBoolean(\"audio_perm_asked\", true).apply();\n                requestPermissions(new String[]{ Manifest.permission.RECORD_AUDIO }, RC_AUDIO);\n            }\n            return;\n        }\n        launchCapturePrompt();\n    }\n\n    @Override\n    protected void onResume() {\n        super.onResume();\n        if (waitingForSettingsReturn) {\n            waitingForSettingsReturn = false;\n            if (Build.VERSION.SDK_INT < 29 || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {\n                Toast.makeText(this, \"Game Audio Enabled\", Toast.LENGTH_SHORT).show();\n                launchCapturePrompt();\n            } else {\n                boolean canAsk = shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO);\n                showAudioPermissionDialog(canAsk);\n            }\n        }\n    }\n\n    private void showAudioPermissionDialog(final boolean canAskAgain) {\n        if (isFinishing() || isDestroyed()) return;\n        dismissAudioDialog();\n\n        final boolean[] actionTaken = new boolean[]{ false };\n        audioDialog = new Dialog(this);\n        audioDialog.requestWindowFeature(Window.FEATURE_NO_TITLE);\n        audioDialog.setCancelable(true);\n        audioDialog.setCanceledOnTouchOutside(false);\n\n        LinearLayout card = new LinearLayout(this);\n        card.setOrientation(LinearLayout.VERTICAL);\n        card.setGravity(Gravity.CENTER_HORIZONTAL);\n        card.setPadding(dp(20), dp(22), dp(20), dp(16));\n        GradientDrawable cardBg = new GradientDrawable();\n        cardBg.setColor(Color.parseColor(\"#0f172a\"));\n        cardBg.setCornerRadius(dp(20));\n        cardBg.setStroke(dp(1), Color.parseColor(\"#38bdf8\"));\n        card.setBackground(cardBg);\n\n        TextView title = new TextView(this);\n        title.setText(canAskAgain ? \"Game Audio Permission Needed\" : \"Enable Microphone in Settings\");\n        title.setTextColor(Color.WHITE);\n        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17.5f);\n        title.setTypeface(Typeface.DEFAULT_BOLD);\n        title.setGravity(Gravity.CENTER);\n        card.addView(title);\n\n        TextView msg = new TextView(this);\n        msg.setText(canAskAgain\n            ? \"To record gameplay with internal game sound, please allow Microphone permission. Without it, the video will be muted.\"\n            : \"Microphone permission is blocked. Tap Open App Settings -> Permissions -> Microphone -> Allow, then press Back to start recording with sound.\");\n        msg.setTextColor(Color.parseColor(\"#cbd5e1\"));\n        msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);\n        msg.setGravity(Gravity.CENTER);\n        LinearLayout.LayoutParams mLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);\n        mLp.topMargin = dp(10);\n        card.addView(msg, mLp);\n\n        Button primaryBtn = new Button(this);\n        primaryBtn.setText(canAskAgain ? \"Allow Microphone\" : \"Open App Settings\");\n        primaryBtn.setAllCaps(false);\n        primaryBtn.setTextColor(Color.WHITE);\n        primaryBtn.setTypeface(Typeface.DEFAULT_BOLD);\n        GradientDrawable pBg = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[]{ Color.parseColor(\"#0284c7\"), Color.parseColor(\"#0ea5e9\") });\n        pBg.setCornerRadius(dp(12));\n        primaryBtn.setBackground(pBg);\n        LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(44));\n        pLp.topMargin = dp(18);\n        card.addView(primaryBtn, pLp);\n\n        Button muteBtn = new Button(this);\n        muteBtn.setText(\"Record Without Sound\");\n        muteBtn.setAllCaps(false);\n        muteBtn.setTextColor(Color.parseColor(\"#cbd5e1\"));\n        GradientDrawable sBg = new GradientDrawable();\n        sBg.setColor(Color.parseColor(\"#1e293b\"));\n        sBg.setCornerRadius(dp(12));\n        sBg.setStroke(dp(1), Color.parseColor(\"#334155\"));\n        muteBtn.setBackground(sBg);\n        LinearLayout.LayoutParams sLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(42));\n        sLp.topMargin = dp(8);\n        card.addView(muteBtn, sLp);\n\n        Button cancelBtn = new Button(this);\n        cancelBtn.setText(\"Cancel\");\n        cancelBtn.setAllCaps(false);\n        cancelBtn.setTextColor(Color.parseColor(\"#94a3b8\"));\n        cancelBtn.setBackgroundColor(Color.TRANSPARENT);\n        LinearLayout.LayoutParams cLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(38));\n        cLp.topMargin = dp(4);\n        card.addView(cancelBtn, cLp);\n\n        primaryBtn.setOnClickListener(v -> {\n            actionTaken[0] = true;\n            dismissAudioDialog();\n            if (canAskAgain) {\n                getSharedPreferences(\"az_recorder_prefs\", MODE_PRIVATE).edit().putBoolean(\"audio_perm_asked\", true).apply();\n                requestPermissions(new String[]{ Manifest.permission.RECORD_AUDIO }, RC_AUDIO);\n            } else {\n                waitingForSettingsReturn = true;\n                try {\n                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts(\"package\", getPackageName(), null));\n                    startActivity(i);\n                } catch (Exception e) {\n                    waitingForSettingsReturn = false;\n                    Toast.makeText(RecPermissionActivity.this, \"Open phone Settings -> Apps -> Permissions -> Microphone\", Toast.LENGTH_LONG).show();\n                    cancelAndFinish();\n                }\n            }\n        });\n\n        muteBtn.setOnClickListener(v -> {\n            actionTaken[0] = true;\n            dismissAudioDialog();\n            launchCapturePrompt();\n        });\n\n        cancelBtn.setOnClickListener(v -> {\n            actionTaken[0] = true;\n            dismissAudioDialog();\n            cancelAndFinish();\n        });\n\n        audioDialog.setOnCancelListener(d -> {\n            if (!actionTaken[0]) cancelAndFinish();\n        });\n\n        audioDialog.setContentView(card);\n        Window w = audioDialog.getWindow();\n        if (w != null) {\n            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));\n            w.setLayout(Math.round(getResources().getDisplayMetrics().widthPixels * 0.88f), ViewGroup.LayoutParams.WRAP_CONTENT);\n            WindowManager.LayoutParams lp = w.getAttributes();\n            lp.dimAmount = 0.78f;\n            w.setAttributes(lp);\n            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);\n        }\n        audioDialog.show();\n    }\n\n    private void dismissAudioDialog() {\n        if (audioDialog != null) {\n            try { if (audioDialog.isShowing()) audioDialog.dismiss(); } catch (Exception ignored) {}\n            audioDialog = null;\n        }\n    }\n\n    private void cancelAndFinish() {\n        try {\n            Intent svc = new Intent(this, ScreenRecordService.class);\n            svc.setAction(ScreenRecordService.ACTION_CAPTURE_CANCELLED);\n            startService(svc);\n        } catch (Exception ignored) {}\n        finishClean();\n    }\n\n    private int dp(int v) {\n        return Math.round(v * getResources().getDisplayMetrics().density);\n    }\n\n    private void launchCapturePrompt() {\n        if (captureLaunched) return;\n        captureLaunched = true;\n        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);\n        if (mpm == null) {\n            finishClean();\n            return;\n        }\n        try {\n            startActivityForResult(azCaptureIntent(mpm), RC_CAPTURE);\n        } catch (Exception e) {\n            finishClean();\n        }\n    }\n\n    @Override\n    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {\n        super.onRequestPermissionsResult(requestCode, permissions, grantResults);\n        if (requestCode == RC_AUDIO) {\n            boolean granted = (grantResults != null && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED)\n                || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;\n            if (granted) {\n                launchCapturePrompt();\n            } else {\n                boolean canAsk = shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO);\n                showAudioPermissionDialog(canAsk);\n            }\n        }\n    }\n\n    @Override\n    protected void onActivityResult(int requestCode, int resultCode, Intent data) {\n        super.onActivityResult(requestCode, resultCode, data);\n        if (requestCode == RC_CAPTURE) {\n            Intent svc = new Intent(this, ScreenRecordService.class);\n            if (resultCode == RESULT_OK && data != null) {\n                svc.setAction(ScreenRecordService.ACTION_BEGIN_RECORD);\n                svc.putExtra(\"resultCode\", resultCode);\n                svc.putExtra(\"resultData\", data);\n                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);\n                else startService(svc);\n            } else {\n                svc.setAction(ScreenRecordService.ACTION_CAPTURE_CANCELLED);\n                startService(svc);\n            }\n        }\n        finishClean();\n    }\n\n    @Override\n    protected void onDestroy() {\n        dismissAudioDialog();\n        super.onDestroy();\n    }\n\n    private void finishClean() {\n        dismissAudioDialog();\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {\n            finishAndRemoveTask();\n        } else {\n            finish();\n        }\n        overridePendingTransition(0, 0);\n    }\n\n    private static android.content.Intent azCaptureIntent(android.media.projection.MediaProjectionManager m) {\n        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {\n            try { return m.createScreenCaptureIntent(android.media.projection.MediaProjectionConfig.createConfigForDefaultDisplay()); } catch (Throwable ignored) {}\n        }\n        return m.createScreenCaptureIntent();\n    }\n}\n".replaceAll('__APP_ID__', APP_ID);
}
// AZ_V224_LINT_AUDIO_FIX_END
fs.writeFileSync(`${JAVA_DIR}/ScreenRecordService.java`, svcJava, 'utf8');
fs.writeFileSync(`${JAVA_DIR}/RecPermissionActivity.java`, permJava, 'utf8');


// AZ_V2_1_ADAPTIVE_ICONS_AND_PROGUARD_START
fs.mkdirSync(`${OUT}/app/src/main/res/mipmap-anydpi-v26`, { recursive: true });
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  fs.mkdirSync(`${OUT}/app/src/main/res/mipmap-${d}`, { recursive: true });
  const cPath = `play-app/icons/ic_${d}.png`;
  const srcIcon = fs.existsSync(cPath) ? cPath : icon192;
  fs.copyFileSync(srcIcon, `${OUT}/app/src/main/res/mipmap-${d}/ic_launcher.png`);
  fs.copyFileSync(srcIcon, `${OUT}/app/src/main/res/mipmap-${d}/ic_launcher_round.png`);
}
if (fs.existsSync('play-app/icons/splash_logo.png')) {
  fs.copyFileSync('play-app/icons/splash_logo.png', `${OUT}/app/src/main/res/drawable/splash_logo.png`);
}
const fgSrc = fs.existsSync('play-app/icons/ic_launcher_foreground.png') ? 'play-app/icons/ic_launcher_foreground.png' : icon512;
fs.copyFileSync(fgSrc, `${OUT}/app/src/main/res/drawable/ic_launcher_foreground.png`);

const ADAPTIVE_XML = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/bg_dark" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;
fs.writeFileSync(`${OUT}/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`, ADAPTIVE_XML, 'utf8');
fs.writeFileSync(`${OUT}/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml`, ADAPTIVE_XML, 'utf8');

fs.writeFileSync(`${OUT}/app/proguard-rules.pro`, `# Keep WebView JS Bridges & App Entry Classes
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep public class ${APP_ID}.MainActivity { *; }
-keep public class ${APP_ID}.MainActivity$* { *; }
-keep public class ${APP_ID}.ScreenRecordService { *; }
-keep public class ${APP_ID}.ScreenRecordService$* { *; }
-keep public class ${APP_ID}.RecPermissionActivity { *; }
-keep class com.google.android.gms.** { *; }
-keep class com.android.billingclient.** { *; }
-dontwarn com.google.android.gms.**
-dontwarn com.android.billingclient.**
-dontwarn androidx.**

# Strip verbose/debug/info logs from release builds
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
    public static int i(...);
    public static boolean isLoggable(java.lang.String, int);
}
`, 'utf8');
if (IS_INDUS_FREE) {
  const azPg = `${OUT}/app/proguard-rules.pro`;
  fs.writeFileSync(azPg, fs.readFileSync(azPg, 'utf8').split('\n').filter((l) => !/billingclient/.test(l)).join('\n'), 'utf8');
}
console.log('AZ build flavor: ' + AZ_BUILD_FLAVOR);
// AZ_V2_1_ADAPTIVE_ICONS_AND_PROGUARD_END

console.log(`Generated Play Store project (${APP_ID}) at ./${OUT} for v${versionName} (${versionCode})`);

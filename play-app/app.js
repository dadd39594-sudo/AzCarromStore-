import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import {
    getFirestore,
    collection,
    doc, 
    getDoc,
    getDocs,
    setDoc, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    onSnapshot,
    query,
    where,
    increment,
    deleteField
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { 
    getAuth, 
    GoogleAuthProvider, signInWithCredential, 
    signInWithPopup, 
    onAuthStateChanged, 
    signOut 
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";

// Strict Super Admin Owner Email
const ALLOWED_ADMIN_EMAIL = "dadd39594@gmail.com";

// Read from window.__ENV__ first, with fallback strings
const env = window.__ENV__ || {};
const firebaseConfig = {
    apiKey: env.FIREBASE_API_KEY || "AIzaSyCv4-biAITAmfacVLYkZ4l6e3TTD1_WoGA",
    authDomain: env.FIREBASE_AUTH_DOMAIN || "az-carrom-store.firebaseapp.com",
    databaseURL: env.FIREBASE_DATABASE_URL || "https://az-carrom-store-default-rtdb.firebaseio.com",
    projectId: env.FIREBASE_PROJECT_ID || "az-carrom-store",
    storageBucket: env.FIREBASE_STORAGE_BUCKET || "az-carrom-store.firebasestorage.app",
    messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID || "329574371848",
    appId: env.FIREBASE_APP_ID || "1:329574371848:web:89a9130c36293c62efb7bd"
};

// Initialize Firebase, Firestore & Auth
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// =========================================================================
// 🔴 GLOBAL STATE
// =========================================================================
let storeSettings = {
    whatsapp: "919876543210",
    telegram: "@AZCarromAdmin",
    emailWebhookUrl: "",
    adTitle: "AZ Carrom VIP Sponsor",
    adPoints: 10,
    adCooldownSec: 30,
    adDailyLimit: 25,
    socialBarEnabled: false,
    socialBarScript: "",
    adMediaUrl: "",
    adScriptCode: "",
    adCtaUrl: "https://t.me/AZCarromAdmin",
    upiEnabled: false,
    upiId: "",
    upiName: "AZ Carrom Store",
    upiQrUrl: "",
    autoPayEnabled: false,
    autoPayApiUrl: "",
    autoPayVerifyUrl: "",
    autoPayApiKey: "",
    autoPaySecret: ""
};
let products = [];
let giveaways = [];
let rewards = [];
let tasks = [];
let myTaskSubs = [];
let adminTaskSubs = [];
let myTaskSubsUnsub = null;
let adminTaskSubsUnsub = null;
let socialLinks = [];
let allUsers = [];
let orders = [];
let keyStock = [];
let myOrders = [];
let keyStockUnsubscribe = null;
let myOrdersUnsubscribe = null;
let activeOrderWatchUnsub = null;
let ordersUnsubscribe = null;
let upiQrTimerInterval = null;
let upiQrExpired = false;
let publicStockMap = { counts: {}, countsByName: {}, byProduct: {}, byProductName: {} };
let __azLastSyncedStockJson = "";
let __azHistoryFilter = "all";

// Current Logged-In User Profile State
let currentUserProfile = null;
let isAuthResolved = false;
let __azCurrentSpaRoute = "earn.html";
let userProfileUnsubscribe = null;

// Search Filter & Loading Flags
let currentSearchQuery = "";
let currentStoreFilter = "all";
let isProductsLoaded = false;
let productsLoadError = null;
let productLoadTimeoutId = null;
let isGiveawaysLoaded = false;
let isRewardsLoaded = false;
let isLiveUsersLoaded = false;
const __azPrevSessionRanks = new Map();
let __azRankUpShowing = false;

// Synchronous local cache keeps page-to-page navigation populated while Firestore connects.
function saveCache(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch (error) { console.warn(`Unable to save ${key} cache:`, error); }
}

function loadCache(key) {
    try {
        const value = localStorage.getItem(key);
        return value === null ? null : JSON.parse(value);
    } catch (error) {
        console.warn(`Unable to read ${key} cache:`, error);
        return null;
    }
}

function hydrateCachedState() {
    const cachedProducts = loadCache('az_cache_products');
    const cachedGiveaways = loadCache('az_cache_giveaways');
    const cachedRewards = loadCache('az_cache_rewards');
    const cachedTasks = loadCache('az_cache_tasks');
    const cachedUsers = loadCache('az_cache_users');
    const cachedSocials = loadCache('az_cache_socials');
    const cachedSettings = loadCache('az_cache_settings');
    const cachedStock = loadCache('az_cache_stock');
    if (cachedStock && typeof cachedStock === 'object') publicStockMap = { counts: {}, countsByName: {}, byProduct: {}, byProductName: {}, ...cachedStock };
    const cachedProfile = loadCache('az_cache_user_profile');
    if (Array.isArray(cachedProducts)) { products = cachedProducts; isProductsLoaded = true; }
    if (Array.isArray(cachedGiveaways)) { giveaways = cachedGiveaways; isGiveawaysLoaded = true; }
    if (Array.isArray(cachedRewards)) { rewards = cachedRewards; isRewardsLoaded = true; }
    if (Array.isArray(cachedTasks)) { tasks = cachedTasks; }
    if (Array.isArray(cachedUsers)) allUsers = cachedUsers;
    if (Array.isArray(cachedSocials)) socialLinks = cachedSocials;
    if (cachedSettings && typeof cachedSettings === 'object') storeSettings = { ...storeSettings, ...cachedSettings };
    if (cachedProfile && typeof cachedProfile === 'object') currentUserProfile = cachedProfile;
    renderProductsHome();
    renderGiveawaysUser();
    renderEarnTasks();
    renderEarnRewards();
    renderLeaderboard();
    renderFloatingSocials();
    updateAllUserUI();
}

// 15-Second Ad & Anti-Auto-Clicker State
let adCountdownInterval = null;
let adSecondsLeft = 15;
let adScreenTapCount = 0;
let isAdCompleted = false;
let adLoadTimeoutId = null;
let activeAdToken = null;
let activeAdMessageHandler = null;
let adCooldownUntil = Number(localStorage.getItem('az_ad_cooldown_until') || '0');

let __azServerOffsetMs = 0;
let __azServerTimeSynced = false;
let activeAdStartedServerMs = 0;

function getISTDateStrFromMs(ms) {
    const istMs = ms + (330 * 60 * 1000);
    const d = new Date(istMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
}

function getTodayDateStr() {
    const baseMs = __azServerTimeSynced ? (Date.now() + __azServerOffsetMs) : Date.now();
    return getISTDateStrFromMs(baseMs);
}

async function fetchRealServerTimeMs() {
    if (isNativeAndroidApp() && typeof window.AZAndroidBridge.getServerTimeMs === 'function') {
        try {
            const nativeMs = Number(window.AZAndroidBridge.getServerTimeMs());
            if (Number.isFinite(nativeMs) && nativeMs > 1700000000000) {
                __azServerOffsetMs = nativeMs - Date.now();
                __azServerTimeSynced = true;
                return nativeMs;
            }
        } catch (err) {}
    }
    const bust = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const timeProbeUrl = isNativeAndroidApp()
        ? ('https://www.google.com/generate_204?_t=' + bust)
        : (window.location.origin + '/robots.txt?_t=' + bust);
    const res = await __azSafeTimeFetch(timeProbeUrl, {
        method: 'GET',
        cache: 'no-store'
    });
    const dateHeader = res.headers.get('date');
    if (!dateHeader) throw new Error('Missing server Date header');
    const serverMs = Date.parse(dateHeader);
    if (!Number.isFinite(serverMs)) throw new Error('Invalid server Date');
    __azServerOffsetMs = serverMs - Date.now();
    __azServerTimeSynced = true;
    return serverMs;
}

async function verifyServerTimeGuard() {
    try {
        const serverMs = await fetchRealServerTimeMs();
        const driftMs = Math.abs(Date.now() - serverMs);
        const isTampered = driftMs > 120000; // > 2 min difference = Time Jump
        return { ok: !isTampered, serverMs, driftMs, offline: false };
    } catch (err) {
        return { ok: false, serverMs: null, driftMs: 0, offline: true };
    }
}

function recordTimeJumpWarning(reasonText) {
    if (auth.currentUser) {
        updateDoc(doc(db, "users", auth.currentUser.uid), {
            timeJumpWarnings: increment(1),
            suspiciousClicks: increment(1),
            lastTimeJumpAt: Date.now()
        }).catch(() => {});
    }
    const overlay = ensureCustomDialogModal();
    const box = document.getElementById('azCustomDialogBox');
    closeCustomDialogModal();
    box.innerHTML =
        '<div class="az-dialog-icon az-warn-icon">⚠️</div>' +
        '<h3 class="az-dialog-title az-warn-title">Warning: Time Jump!</h3>' +
        '<p class="az-dialog-msg">' + escapeHtml(reasonText || 'Device date or time tampering detected. Enable Automatic Date & Time in your phone settings to earn points.') + '</p>' +
        '<div class="az-dialog-actions">' +
            '<button type="button" id="azDialogOkBtn" class="cyber-btn az-dialog-danger-btn">OK</button>' +
        '</div>';
    overlay.classList.remove('hidden');
    document.getElementById('azDialogOkBtn')?.addEventListener('click', closeCustomDialogModal);
    overlay.onclick = (e) => {
        if (e.target === overlay) closeCustomDialogModal();
    };
}

let activeAdRewardItem = null;

// Track notified item IDs in current session so we don't spam system notifications
const notifiedItemIds = new Set();
const FORTY_EIGHT_HOURS_MS = 172800000; // 48 hours in milliseconds

// Helper to verify if current user is the Super Admin
function isSuperAdmin(user = auth.currentUser) {
    return Boolean(user && user.email && user.email.toLowerCase() === ALLOWED_ADMIN_EMAIL.toLowerCase());
}

// =========================================================================
// 0. ANTI-INSPECT & CODE PROTECTION SHIELD
// =========================================================================
function initNativeAppFeel() {
    document.addEventListener('click', (e) => {
        if (!navigator.vibrate) return;
        if (e.target.closest('.nav-item, .cyber-btn, .filter-chip, .plan-chip, .adm-tab-btn, .ph-del-card-btn, .home-history-pill')) {
            try { navigator.vibrate(8); } catch (err) {}
        }
    }, { passive: true });
}

function initSecurityShield() {
    // Native contextmenu enabled so Copy/Paste/Select All works cleanly on Web & Android

    window.addEventListener('keydown', (e) => {
        const key = (e.key || '').toUpperCase();
        const isCtrlOrCmd = e.ctrlKey || e.metaKey;

        if (e.key === 'F12' || e.keyCode === 123) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        }
        if (isCtrlOrCmd && e.shiftKey && (key === 'I' || key === 'J' || key === 'C')) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        }
        if (isCtrlOrCmd && (key === 'U' || key === 'S')) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        }
    });
}

// =========================================================================
// 1. THEME MANAGEMENT & REFERRAL URL TRACKER
// =========================================================================
const AZ_COLOR_THEMES = {
    blue:   { label: 'Blue Navy',    dot: '#00f3ff' },
    red:    { label: 'Crimson Red',  dot: '#ff3b6b' },
    yellow: { label: 'Cyber Gold',   dot: '#fbbf24' },
    green:  { label: 'Emerald Neon', dot: '#10b981' },
    purple: { label: 'Royal Purple', dot: '#c084fc' },
    orange: { label: 'Sunset Fire',  dot: '#fb923c' }
};

function applyColorTheme(accentKey, save = false) {
    const key = AZ_COLOR_THEMES[accentKey] ? accentKey : 'blue';
    document.documentElement.setAttribute('data-accent', key);
    if (save) {
        try { localStorage.setItem('az_color_theme', key); } catch (e) {}
    }

    const meta = AZ_COLOR_THEMES[key];
    const dotEl = document.getElementById('activePaletteDot');
    const labelEl = document.getElementById('activePaletteLabel');
    if (dotEl) dotEl.style.background = meta.dot;
    if (labelEl) labelEl.textContent = meta.label;

    document.querySelectorAll('.theme-swatch-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.accent === key);
    });
}

function initThemeAndReferralCapture() {
    // 1. Apply saved Light/Dark theme & Color Palette (Stored 100% locally on user device)
    const savedTheme = localStorage.getItem('az_theme_mode');
    if (savedTheme === 'light') {
        document.body.classList.add('light-mode');
        document.documentElement.classList.add('light-mode');
    } else {
        document.body.classList.remove('light-mode');
        document.documentElement.classList.remove('light-mode');
    }
    applyColorTheme(localStorage.getItem('az_color_theme') || 'blue', false);
    if (localStorage.getItem('az_icon_anim') === '0') {
        document.documentElement.classList.add('az-no-icon-anim');
    }

    // 2. Capture ?ref=USERNAME from URL parameters
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref');
    if (refParam && refParam.trim() !== '') {
        const cleanRef = refParam.trim().startsWith('@') ? refParam.trim().toLowerCase() : '@' + refParam.trim().toLowerCase();
        localStorage.setItem('az_referred_by', cleanRef);
    }
}

// =========================================================================
// 1B. STRICT ONLINE APP GUARD (NON-DISMISSIBLE OFFLINE LOCK)
// =========================================================================
function initOnlineGuard() {
    if (document.getElementById('azOfflineLockOverlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'azOfflineLockOverlay';
    overlay.className = 'az-offline-overlay hidden';
    overlay.innerHTML =
        '<div class="az-offline-card">' +
            '<div class="az-offline-icon">' +
                '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
                    '<line x1="1" y1="1" x2="23" y2="23"></line>' +
                    '<path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>' +
                    '<path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>' +
                    '<path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>' +
                    '<path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>' +
                    '<path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>' +
                    '<line x1="12" y1="20" x2="12.01" y2="20"></line>' +
                '</svg>' +
            '</div>' +
            '<h3 class="az-offline-title">No Internet</h3>' +
            '<p class="az-offline-sub">Turn on internet to continue</p>' +
            '<button type="button" id="azOfflineRetryBtn" class="cyber-btn az-offline-retry">Retry</button>' +
        '</div>';
    document.body.appendChild(overlay);

    const syncOnlineStatus = () => {
        if (navigator.onLine) {
            overlay.classList.add('hidden');
            document.body.classList.remove('offline-locked');
        } else {
            overlay.classList.remove('hidden');
            document.body.classList.add('offline-locked');
        }
    };

    window.addEventListener('online', syncOnlineStatus);
    window.addEventListener('offline', syncOnlineStatus);
    document.getElementById('azOfflineRetryBtn')?.addEventListener('click', syncOnlineStatus);
    syncOnlineStatus();
}

// =========================================================================
// 2. UNIVERSAL GOOGLE LOGIN, AUTO-USERNAME, +10 WELCOME BONUS & REFERRALS
// =========================================================================
function generateCleanUsername(user) {
    const rawBase = (user.displayName || (user.email ? user.email.split('@')[0] : 'player'))
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 10) || 'player';
    const randomDigits = Math.floor(100 + Math.random() * 900);
    return `@${rawBase}_${randomDigits}`;
}

async function ensureUserProfileInFirestore(user) {
    if (!user) return;
    const userRef = doc(db, "users", user.uid);

    try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
            // First-Time Login -> Auto-generate @username + 10 Welcome Points
            const generatedUsername = generateCleanUsername(user);
            const newProfile = {
                uid: user.uid,
                name: user.displayName || "AZ Player",
                username: generatedUsername,
                email: user.email || "",
                photoURL: user.photoURL || "images/Logo.png",
                points: 10, // +10 Welcome Bonus
                adsWatched: 0,
                referralsCount: 0,
                suspiciousClicks: 0,
                claimedRewards: [],
                createdAt: Date.now()
            };

            // Check if referred by another user via ?ref=USERNAME
            const referredByUsername = localStorage.getItem('az_referred_by');
            if (referredByUsername && referredByUsername.toLowerCase() !== generatedUsername.toLowerCase()) {
                try {
                    const q = query(collection(db, "users"), where("username", "==", referredByUsername));
                    const refSnap = await getDocs(q);
                    if (!refSnap.empty) {
                        const referrerDoc = refSnap.docs[0];
                        if (referrerDoc.id !== user.uid) {
                            await updateDoc(doc(db, "users", referrerDoc.id), {
                                points: increment(20),
                                referralsCount: increment(1)
                            });
                            newProfile.referredBy = referredByUsername;
                        }
                    }
                } catch (refErr) {
                    console.warn("Referral credit check skipped:", refErr);
                }
                localStorage.removeItem('az_referred_by');
            }

            await setDoc(userRef, newProfile);
            currentUserProfile = newProfile;
            saveCache('az_cache_user_profile', currentUserProfile);
        } else {
            const existingData = snap.data() || {};
            if (user.photoURL && user.photoURL !== existingData.photoURL) {
                existingData.photoURL = user.photoURL;
                updateDoc(userRef, { photoURL: user.photoURL }).catch(() => {});
            }
            currentUserProfile = { id: snap.id, ...existingData };
            saveCache('az_cache_user_profile', currentUserProfile);
        }
    } catch (err) {
        console.error("Error syncing user profile:", err);
    }

    // Real-time listener on current user's profile document
    if (userProfileUnsubscribe) userProfileUnsubscribe();
    userProfileUnsubscribe = onSnapshot(userRef, (docSnap) => {
        if (docSnap.exists()) {
            currentUserProfile = { id: docSnap.id, ...docSnap.data() };
            saveCache('az_cache_user_profile', currentUserProfile);
            updateAllUserUI();
        }
    });
}

function getReferralUrlForCurrentUser() {
    const cleanUsername = (currentUserProfile && currentUserProfile.username)
        ? currentUserProfile.username.replace(/^@/, '')
        : 'player';
    return `https://azcarromstore.onrender.com/?ref=${encodeURIComponent(cleanUsername)}`;
}

/* AZ_AVATAR_ENGINE_V12_5_START */
function makeSvgUri(svg) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const AZ_DEFAULT_AVATAR_URI = makeSvgUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs>' +
    '<rect width="120" height="120" rx="60" fill="url(#g)"/>' +
    '<circle cx="60" cy="46" r="21" fill="#38bdf8"/>' +
    '<path d="M26 102c5-20 19-30 34-30s29 10 34 30" fill="#0284c7"/>' +
    '</svg>'
);

const AZ_CUSTOM_AVATARS = [
    {
        "id": "av1",
        "label": "Avatar 1",
        "src": "images/avatars/av1.webp"
    },
    {
        "id": "av2",
        "label": "Avatar 2",
        "src": "images/avatars/av2.webp"
    },
    {
        "id": "av3",
        "label": "Avatar 3",
        "src": "images/avatars/av3.webp"
    },
    {
        "id": "av4",
        "label": "Avatar 4",
        "src": "images/avatars/av4.webp"
    },
    {
        "id": "av5",
        "label": "Avatar 5",
        "src": "images/avatars/av5.webp"
    },
    {
        "id": "av6",
        "label": "Avatar 6",
        "src": "images/avatars/av6.webp"
    },
    {
        "id": "av7",
        "label": "Avatar 7",
        "src": "images/avatars/av7.webp"
    },
    {
        "id": "av8",
        "label": "Avatar 8",
        "src": "images/avatars/av8.webp"
    },
    {
        "id": "av9",
        "label": "Avatar 9",
        "src": "images/avatars/av9.webp"
    },
    {
        "id": "av10",
        "label": "Avatar 10",
        "src": "images/avatars/av10.webp"
    },
    {
        "id": "av11",
        "label": "Avatar 11",
        "src": "images/avatars/av11.webp"
    }
];

const AZ_CUSTOM_FRAMES = [
    {
        "id": "fr1",
        "label": "Frame 1",
        "src": "images/frames/fr1.webp"
    },
    {
        "id": "fr2",
        "label": "Frame 2",
        "src": "images/frames/fr2.webp"
    },
    {
        "id": "fr3",
        "label": "Frame 3",
        "src": "images/frames/fr3.webp"
    },
    {
        "id": "fr4",
        "label": "Frame 4",
        "src": "images/frames/fr4.webp"
    },
    {
        "id": "fr5",
        "label": "Frame 5",
        "src": "images/frames/fr5.webp"
    },
    {
        "id": "fr6",
        "label": "Frame 6",
        "src": "images/frames/fr6.webp"
    },
    {
        "id": "fr7",
        "label": "Frame 7",
        "src": "images/frames/fr7.webp"
    },
    {
        "id": "fr8",
        "label": "Frame 8",
        "src": "images/frames/fr8.webp"
    },
    {
        "id": "fr9",
        "label": "Frame 9",
        "src": "images/frames/fr9.webp"
    },
    {
        "id": "fr10",
        "label": "Frame 10",
        "src": "images/frames/fr10.webp"
    },
    {
        "id": "fr11",
        "label": "Frame 11",
        "src": "images/frames/fr11.webp"
    },
    {
        "id": "fr12",
        "label": "Frame 12",
        "src": "images/frames/fr12.webp"
    },
    {
        "id": "fr13",
        "label": "Frame 13",
        "src": "images/frames/fr13.webp"
    },
    {
        "id": "fr14",
        "label": "Frame 14",
        "src": "images/frames/fr14.webp"
    },
    {
        "id": "fr15",
        "label": "Frame 15",
        "src": "images/frames/fr15.webp"
    },
    {
        "id": "fr16",
        "label": "Frame 16",
        "src": "images/frames/fr16.webp"
    },
    {
        "id": "fr17",
        "label": "Frame 17",
        "src": "images/frames/fr17.webp"
    },
    {
        "id": "fr18",
        "label": "Frame 18",
        "src": "images/frames/fr18.webp"
    },
    {
        "id": "fr19",
        "label": "Frame 19",
        "src": "images/frames/fr19.webp"
    },
    {
        "id": "fr20",
        "label": "Frame 20",
        "src": "images/frames/fr20.webp"
    },
    {
        "id": "fr21",
        "label": "Frame 21",
        "src": "images/frames/fr21.webp"
    }
];

let dynamicCustomAvatars = [];
let dynamicCustomFrames = [];

function getAllCustomAvatars() {
    const map = new Map();
    AZ_CUSTOM_AVATARS.forEach(a => map.set(a.id, a));
    dynamicCustomAvatars.forEach(a => { if (a && a.id && a.src) map.set(a.id, a); });
    return Array.from(map.values());
}

function getAllCustomFrames() {
    const map = new Map();
    AZ_CUSTOM_FRAMES.forEach(f => map.set(f.id, f));
    dynamicCustomFrames.forEach(f => { if (f && f.id && f.src) map.set(f.id, f); });
    return Array.from(map.values());
}

function hydrateCachedCosmetics() {
    const c = loadCache('az_cache_cosmetics');
    if (c && typeof c === 'object') {
        if (Array.isArray(c.avatars)) dynamicCustomAvatars = c.avatars;
        if (Array.isArray(c.frames)) dynamicCustomFrames = c.frames;
    }
}
hydrateCachedCosmetics();

function resolveUserAvatar(userObj) {
    if (!userObj) return AZ_DEFAULT_AVATAR_URI;
    const aid = String(userObj.avatarId || '').trim();
    if (aid === 'default') return AZ_DEFAULT_AVATAR_URI;
    if (aid) {
        const match = getAllCustomAvatars().find(a => a.id === aid);
        if (match) return match.src;
    }
    return userObj.photoURL || AZ_DEFAULT_AVATAR_URI;
}

function resolveUserFrameSrc(userObj) {
    if (!userObj) return '';
    const fid = String(userObj.frameId || '').trim();
    if (!fid || fid === 'default' || fid === 'none') return '';
    const match = getAllCustomFrames().find(f => f.id === fid);
    return match ? match.src : '';
}

function buildAvatarBoxHtml(avatarSrc, frameSrc, sizeClass = 'az-av-row') {
    const hasFrame = Boolean(frameSrc);
    return (
        '<span class="az-av-box ' + sizeClass + (hasFrame ? ' has-frame' : '') + '">' +
            '<img src="' + escapeHtml(avatarSrc || AZ_DEFAULT_AVATAR_URI) + '" class="az-av-photo" alt="" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=\'images/Logo.png\';">' +
            (hasFrame ? '<img src="' + escapeHtml(frameSrc) + '" class="az-av-frame-img" alt="">' : '') +
        '</span>'
    );
}

function getUserDisplayGameId(userObj) {
    if (!userObj) return '@guest';
    const cuid = String(userObj.carromUid || '').trim();
    if (cuid) return cuid;
    return String(userObj.username || '@player').trim();
}

let __azLastSyncedBallAvatar = '';
function syncProfileAvatarToNativeBall(avatarSrc) {
    if (!window.AZAndroidBridge || typeof window.AZAndroidBridge.saveProfileAvatarForBall !== 'function') return;
    let src = String(avatarSrc || '').trim();
    if (!src || src.startsWith('data:image/svg')) src = 'images/Logo.png';
    if (src === __azLastSyncedBallAvatar) return;
    __azLastSyncedBallAvatar = src;
    try { window.AZAndroidBridge.saveProfileAvatarForBall(src); } catch (e) {}
}

function syncHeaderInstantCache(userObj, isLoggedIn) {
    try {
        if (!isLoggedIn || !userObj) {
            syncProfileAvatarToNativeBall('images/Logo.png');
            localStorage.setItem('az_hdr_cache', JSON.stringify({
                src: AZ_DEFAULT_AVATAR_URI,
                frameSrc: '',
                name: '',
                username: '',
                isAdmin: false,
                loggedIn: false
            }));
            return;
        }
        syncProfileAvatarToNativeBall(resolveUserAvatar(userObj));
        const emailLower = String(userObj.email || (auth.currentUser && auth.currentUser.email) || '').toLowerCase();
        localStorage.setItem('az_hdr_cache', JSON.stringify({
            src: resolveUserAvatar(userObj),
            frameSrc: resolveUserFrameSrc(userObj),
            name: userObj.name || 'AZ Player',
            username: getUserDisplayGameId(userObj),
            isAdmin: emailLower === ALLOWED_ADMIN_EMAIL.toLowerCase(),
            loggedIn: true
        }));
    } catch (e) {}
}

function getSortedTournamentChampions() {
    return allUsers
        .filter(u =>
            (Number(u.tourneyPoints) || 0) > 0 ||
            (Number(u.tournamentWins) || 0) > 0 ||
            (Number(u.tournamentsPlayed) || 0) > 0
        )
        .sort((a, b) => {
            const ptsDiff = (Number(b.tourneyPoints) || 0) - (Number(a.tourneyPoints) || 0);
            if (ptsDiff !== 0) return ptsDiff;
            const winsDiff = (Number(b.tournamentWins) || 0) - (Number(a.tournamentWins) || 0);
            if (winsDiff !== 0) return winsDiff;
            const playedDiff = (Number(b.tournamentsPlayed) || 0) - (Number(a.tournamentsPlayed) || 0);
            if (playedDiff !== 0) return playedDiff;
            // Earlier champion/player stays above newer tied player
            const aTime = Number(a.firstWinAt || a.firstTourneyAt || a.createdAt || Number.MAX_SAFE_INTEGER);
            const bTime = Number(b.firstWinAt || b.firstTourneyAt || b.createdAt || Number.MAX_SAFE_INTEGER);
            return aTime - bTime;
        });
}

function getMyLiveRank() {
    const myUid = auth.currentUser ? auth.currentUser.uid : null;
    if (!myUid) return 0;
    const sorted = getSortedTournamentChampions();
    const idx = sorted.findIndex(u => (u.uid || u.id) === myUid);
    return idx !== -1 ? (idx + 1) : 0;
}

function openUniversalLoginModal() {
    const existingGate = document.getElementById('loginGateModal');
    if (existingGate) {
        existingGate.classList.remove('hidden');
        return;
    }

    let overlay = document.getElementById('azUniversalLoginOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azUniversalLoginOverlay';
        overlay.className = 'az-pprof-overlay hidden';
        document.body.appendChild(overlay);
    }

    overlay.innerHTML =
        '<div class="az-pprof-card" style="text-align:center; max-width:340px;">' +
            '<button type="button" id="azUniLoginClose" class="az-rankup-close-red" aria-label="Close">✕</button>' +
            '<div style="font-size:2.3rem; margin-bottom:8px;">🎮</div>' +
            '<h3 class="pprof-name" style="font-size:1.15rem; margin-bottom:6px;">Sign In</h3>' +
            '<p style="font-size:0.82rem; color:var(--text-secondary); margin-bottom:18px; line-height:1.5;">Sign in to sync profile, points &amp; orders.</p>' +
            '<button type="button" id="azUniGoogleBtn" class="cyber-btn" style="background:#ffffff; color:#0f172a; font-weight:700;">' +
                '<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>' +
                'Sign in with Google' +
            '</button>' +
        '</div>';

    const closeModal = () => overlay.classList.add('hidden');
    document.getElementById('azUniLoginClose')?.addEventListener('click', closeModal);
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };
    document.getElementById('azUniGoogleBtn')?.addEventListener('click', async () => {
        try {
            await signInWithGoogleSmart(azCreateGoogleProvider());
            closeModal();
        } catch (err) {
            console.error('Google Sign-In error:', err); showCustomAlert('Google Sign-In Error: ' + (err && err.message ? err.message : 'Failed'));
        }
    });
    overlay.classList.remove('hidden');
}

function formatCountryRankDisplay(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s) return '—';
    const m = s.match(/(\d+)/);
    if (!m) return s;
    const n = parseInt(m[1], 10);
    if (n === 1) return '🥇 1st (#1)';
    if (n === 2) return '🥈 2nd (#2)';
    if (n === 3) return '🥉 3rd (#3)';
    return '🏅 #' + n;
}

function formatWorldRankDisplay(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s) return '—';
    const m = s.match(/(\d+)/);
    return m ? ('🌍 #' + m[1]) : ('🌍 ' + s);
}

function buildCleanCarromCareerHtml(aiObj, userObj = null, includeEmptyHint = false) {
    const ai = aiObj || {};
    const fmtNum = (n) => {
        const num = Number(n);
        return Number.isFinite(num) ? num.toLocaleString('en-US') : '—';
    };

    const hasStats = Boolean(
        (ai.rankName && ai.rankName !== 'Unranked') ||
        Number(ai.level) > 0 ||
        Number(ai.totalWinningsNumeric) > 0 ||
        ai.totalWinningsRaw ||
        ai.gamesPlayed != null ||
        ai.gamesWon != null ||
        ai.worldRankRecord ||
        ai.countryRankRecord
    );

    const winRaw = ai.totalWinningsRaw || (Number(ai.totalWinningsNumeric) > 0 ? formatWinningsShort(ai.totalWinningsNumeric) : '—');
    const gamesLine = (ai.gamesWon != null && ai.gamesPlayed != null)
        ? (fmtNum(ai.gamesWon) + ' / ' + fmtNum(ai.gamesPlayed))
        : (ai.gamesWon != null ? fmtNum(ai.gamesWon) : '—');
    const winRateLine = ai.winPercentage != null ? (Number(ai.winPercentage) + '%') : '—';
    const curStreakLine = ai.currentWinStreak != null ? String(ai.currentWinStreak) : '—';
    const bestStreakLine = ai.bestWinStreak != null ? String(ai.bestWinStreak) : '—';
    const worldRankLine = formatWorldRankDisplay(ai.worldRankRecord);
    const countryRankLine = formatCountryRankDisplay(ai.countryRankRecord);

    const winsCount = Number(userObj && userObj.tournamentWins) || 0;
    const playedCount = Number(userObj && userObj.tournamentsPlayed) || 0;
    const ptsCount = Number(userObj && userObj.tourneyPoints) || 0;
    const wonCups = Array.isArray(userObj && userObj.wonCups) ? userObj.wonCups : [];

    const statsBlock = hasStats
        ? '<div class="pe-highlight-row">' +
              '<div class="pe-hl-box">' +
                  '<span class="pe-hl-lbl">Total Winnings</span>' +
                  '<span class="pe-hl-val gold">🪙 ' + escapeHtml(winRaw) + '</span>' +
              '</div>' +
              '<div class="pe-hl-box">' +
                  '<span class="pe-hl-lbl">Country Rank</span>' +
                  '<span class="pe-hl-val medal">' + escapeHtml(countryRankLine) + '</span>' +
              '</div>' +
          '</div>' +
          '<div class="pe-career-box">' +
              '<div class="pe-career-row"><span>Games Won</span><strong>' + escapeHtml(gamesLine) + '</strong></div>' +
              '<div class="pe-career-row"><span>Win Rate</span><strong class="accent">' + escapeHtml(winRateLine) + '</strong></div>' +
              '<div class="pe-career-row"><span>Current Win Streak</span><strong>' + escapeHtml(curStreakLine) + '</strong></div>' +
              '<div class="pe-career-row"><span>Best Win Streak</span><strong>' + escapeHtml(bestStreakLine) + '</strong></div>' +
              '<div class="pe-career-row"><span>World Rank Record</span><strong class="gold">' + escapeHtml(worldRankLine) + '</strong></div>' +
              '<div class="pe-career-row"><span>Country Rank Record</span><strong class="gold">' + escapeHtml(countryRankLine) + '</strong></div>' +
          '</div>'
        : (includeEmptyHint
            ? '<div class="pe-scan-empty-note">' +
                  '🎮 Scan your Game Profile screenshot above to auto-fill Rank, Level, Winnings, Win Rate, World &amp; Country Rank! (Screenshot is deleted automatically after scan — 0 KB stored).' +
              '</div>'
            : '');

    const cupsShelfHtml = (winsCount > 0 || wonCups.length > 0)
        ? '<div class="pe-cups-shelf">' +
              '<div class="pe-cups-head"><span>🏆 Champion Cups</span><strong>' + Math.max(winsCount, wonCups.length) + ' Cup' + (Math.max(winsCount, wonCups.length) > 1 ? 's' : '') + '</strong></div>' +
              (wonCups.length > 0
                  ? '<div class="pe-cups-pills">' +
                        wonCups.slice(0, 6).map(c => '<span class="pe-cup-pill">🏆 ' + escapeHtml(c.title || 'Champion Cup') + '</span>').join('') +
                    '</div>'
                  : '') +
          '</div>'
        : '';

    const arenaStripHtml =
        '<div class="pe-arena-strip">' +
            '<div class="pe-arena-cell"><span>🏆 Cups</span><strong>' + winsCount + '</strong></div>' +
            '<div class="pe-arena-cell"><span>⚔️ Played</span><strong>' + playedCount + '</strong></div>' +
            '<div class="pe-arena-cell"><span>⭐ Points</span><strong>' + ptsCount + '</strong></div>' +
        '</div>';

    return statsBlock + cupsShelfHtml + arenaStripHtml;
}

const __azPublicUserDocCache = new Map();

function syncLocalUserInDirectory(userObj) {
    if (!userObj) return;
    const uid = String(userObj.uid || userObj.id || '').trim();
    if (!uid) return;
    __azPublicUserDocCache.set(uid, { doc: { ...userObj, uid, id: uid }, at: Date.now() });
    const idx = allUsers.findIndex(u => (u.uid || u.id) === uid);
    if (idx !== -1) {
        allUsers[idx] = { ...allUsers[idx], ...userObj, uid, id: uid };
    } else if ((Number(userObj.tournamentsPlayed) || 0) > 0 || (Number(userObj.tournamentWins) || 0) > 0) {
        allUsers.push({ ...userObj, uid, id: uid });
    }
    saveCache('az_cache_users', allUsers);
}

function resolveLivePlayerVisuals(playerObj, overrideUserDoc = null) {
    const p = playerObj || {};
    const uid = String(p.uid || p.id || '').trim();
    const myUid = auth.currentUser ? auth.currentUser.uid : '';
    let liveUser = overrideUserDoc || null;

    if (!liveUser && uid && myUid && uid === myUid && currentUserProfile) {
        liveUser = currentUserProfile;
    }
    if (!liveUser && uid) {
        const cachedEntry = __azPublicUserDocCache.get(uid);
        if (cachedEntry && cachedEntry.doc) liveUser = cachedEntry.doc;
    }
    if (!liveUser && uid && Array.isArray(allUsers)) {
        liveUser = allUsers.find(u => (u.uid || u.id) === uid) || null;
    }

    const name = String((liveUser && liveUser.name) || p.name || 'Player').trim();
    const username = String((liveUser && liveUser.username) || p.username || '@player').trim();
    const carromUid = String((liveUser && liveUser.carromUid) || p.carromUid || '').trim();
    const avatarSrc = liveUser
        ? resolveUserAvatar(liveUser)
        : String(p.logo || p.photoURL || AZ_DEFAULT_AVATAR_URI);
    const frameSrc = liveUser ? resolveUserFrameSrc(liveUser) : '';

    const snapAi = (p.aiProfile && typeof p.aiProfile === 'object') ? p.aiProfile : {};
    const liveAi = (liveUser && liveUser.aiProfile && typeof liveUser.aiProfile === 'object') ? liveUser.aiProfile : {};
    const mergedAi = { ...snapAi };
    Object.keys(liveAi).forEach(k => {
        if (liveAi[k] !== null && liveAi[k] !== undefined && liveAi[k] !== '') {
            mergedAi[k] = liveAi[k];
        }
    });

    const dmPlatform = String((liveUser && liveUser.dmPlatform) || p.dmPlatform || 'whatsapp').toLowerCase();
    const dmContactRaw = String((liveUser && liveUser.dmContactRaw) || p.dmContactRaw || '').trim();
    let dmLink = String((liveUser && liveUser.dmLink) || p.dmLink || '').trim();
    if (!dmLink && dmContactRaw && typeof normalizeDmContactLink === 'function') {
        dmLink = normalizeDmContactLink(dmPlatform, dmContactRaw);
    }

    return {
        uid,
        name,
        username,
        carromUid,
        avatarSrc,
        frameSrc,
        aiProfile: mergedAi,
        dmPlatform,
        dmContactRaw,
        dmLink,
        winsCount: Number(liveUser && liveUser.tournamentWins) || 0,
        playedCount: Number(liveUser && liveUser.tournamentsPlayed) || 0,
        tourneyPoints: Number(liveUser && liveUser.tourneyPoints) || 0,
        wonCups: Array.isArray(liveUser && liveUser.wonCups) ? liveUser.wonCups : [],
        userDoc: liveUser
    };
}

function openProfileEditorModal(initialTab = 'info') {
    if (!auth.currentUser || !currentUserProfile) {
        openUniversalLoginModal();
        return;
    }

    let overlay = document.getElementById('azProfileEditorOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azProfileEditorOverlay';
        overlay.className = 'az-pprof-overlay hidden';
        document.body.appendChild(overlay);
    }

    let activeTab = (initialTab === 'avatars' || initialTab === 'frames') ? initialTab : 'info';
    let draftName = String(currentUserProfile.name || 'AZ Player').trim() || 'AZ Player';
    let draftCarromUid = String(currentUserProfile.carromUid || '').trim();
    let draftAvatarId = String(currentUserProfile.avatarId || '');
    let draftFrameId = String(currentUserProfile.frameId || 'none');
    if (!getAllCustomFrames().some(f => f.id === draftFrameId)) draftFrameId = 'none';
    const googlePhoto = (auth.currentUser && auth.currentUser.photoURL) || currentUserProfile.photoURL || AZ_DEFAULT_AVATAR_URI;

    let saveDebounceTimer = null;
    let isDirtyText = false;
    let saveSeq = 0;

    const getPreviewAvatarSrc = () => {
        if (draftAvatarId === 'default') return AZ_DEFAULT_AVATAR_URI;
        if (draftAvatarId) {
            const found = getAllCustomAvatars().find(a => a.id === draftAvatarId);
            if (found) return found.src;
        }
        return googlePhoto;
    };

    const getPreviewFrameSrc = () => {
        if (!draftFrameId || draftFrameId === 'none' || draftFrameId === 'default') return '';
        const found = getAllCustomFrames().find(f => f.id === draftFrameId);
        return found ? found.src : '';
    };

    const setSavePillState = (state, text) => {
        const pill = document.getElementById('peSavePill');
        if (!pill) return;
        pill.className = 'pe-autosave-pill ' + state;
        pill.textContent = text;
    };

    const refreshAppProfileUi = () => {
        try {
            saveCache('az_cache_user_profile', currentUserProfile);
            syncLocalUserInDirectory(currentUserProfile);
            syncHeaderInstantCache(currentUserProfile, true);
            syncCarromUidPill();
            if (typeof updateAllUserUI === 'function') updateAllUserUI();
            if (typeof renderTournamentHub === 'function' && document.getElementById('tourneyCardsList')) {
                renderTournamentHub();
            }
            if (typeof renderLeaderboard === 'function') renderLeaderboard(false);
        } catch (e) {}
    };

    const updateTopHeroPreview = () => {
        const avSrc = getPreviewAvatarSrc();
        const frSrc = getPreviewFrameSrc();
        const box = document.getElementById('pePreviewBox');
        const img = document.getElementById('pePreviewImg');
        const frImg = document.getElementById('pePreviewFrameImg');
        const nameEl = document.getElementById('pePreviewName');
        const idEl = document.getElementById('pePreviewUser');
        const rankEl = document.getElementById('pePreviewRank');
        const lvlEl = document.getElementById('pePreviewLvl');

        if (img) img.src = avSrc;
        if (box) box.classList.toggle('has-frame', Boolean(frSrc));
        if (frImg) {
            frImg.src = frSrc || '';
            frImg.classList.toggle('hidden', !frSrc);
        }
        if (nameEl) nameEl.textContent = draftName || 'AZ Player';
        if (idEl) idEl.textContent = 'ID: ' + (draftCarromUid || currentUserProfile.username || 'Not Set');

        const ai = currentUserProfile.aiProfile || {};
        if (rankEl) rankEl.textContent = 'Rank: ' + (ai.rankName || 'Unranked');
        if (lvlEl) {
            if (Number(ai.level) > 0) {
                lvlEl.textContent = '★ ' + Number(ai.level);
                lvlEl.classList.remove('hidden');
            } else {
                lvlEl.classList.add('hidden');
            }
        }
    };

    const persistProfileChanges = async (extraPatch = null) => {
        if (!auth.currentUser || !currentUserProfile) return;
        const cleanName = (draftName || 'AZ Player').trim().slice(0, 24) || 'AZ Player';
        const cleanUid = (draftCarromUid || '').trim().slice(0, 32);
        const cleanFrame = (draftFrameId && draftFrameId !== 'none') ? draftFrameId : 'none';

        const localPatch = {
            name: cleanName,
            carromUid: cleanUid,
            avatarId: draftAvatarId,
            frameId: cleanFrame,
            ...(extraPatch || {})
        };

        const dbPatch = {
            ...localPatch,
            carromProfileScreenshot: deleteField(),
            tourneyLogo: deleteField()
        };

        Object.assign(currentUserProfile, localPatch);
        delete currentUserProfile.carromProfileScreenshot;
        delete currentUserProfile.tourneyLogo;

        refreshAppProfileUi();
        updateTopHeroPreview();

        const mySeq = ++saveSeq;
        setSavePillState('saving', 'Saving...');
        try {
            await updateDoc(doc(db, "users", auth.currentUser.uid), dbPatch);
            if (mySeq === saveSeq) {
                setSavePillState('saved', 'Saved ✓');
            }
        } catch (err) {
            console.error('Auto-save profile error:', err);
            if (mySeq === saveSeq) {
                setSavePillState('error', 'Retry');
            }
        }
    };

    const scheduleTextAutoSave = () => {
        isDirtyText = true;
        setSavePillState('saving', 'Saving...');
        if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
        saveDebounceTimer = setTimeout(() => {
            saveDebounceTimer = null;
            isDirtyText = false;
            persistProfileChanges();
        }, 420);
    };

    const renderInfoStatsSection = () => {
        const container = document.getElementById('peGameInfoStatsWrap');
        if (!container) return;
        container.innerHTML = buildCleanCarromCareerHtml(currentUserProfile.aiProfile || {}, currentUserProfile, true);
    };

    const avatarGridHtml = getAllCustomAvatars().map(av =>
        '<button type="button" class="pe-avatar-item' + (draftAvatarId === av.id ? ' selected' : '') + '" data-avatar-id="' + av.id + '">' +
            '<img src="' + av.src + '" alt="' + av.label + '" loading="lazy">' +
        '</button>'
    ).join('');

    const frameGridHtml =
        '<button type="button" class="pe-frame-tile' + (draftFrameId === 'none' ? ' selected' : '') + '" data-frame-id="none">' +
            '<span class="pe-no-frame-badge">None</span>' +
        '</button>' +
        getAllCustomFrames().map(fr =>
            '<button type="button" class="pe-frame-tile' + (draftFrameId === fr.id ? ' selected' : '') + '" data-frame-id="' + fr.id + '">' +
                '<img src="' + fr.src + '" alt="' + fr.label + '" loading="lazy">' +
            '</button>'
        ).join('');

    const initialFrameSrc = getPreviewFrameSrc();
    const initAi = currentUserProfile.aiProfile || {};

    overlay.innerHTML =
        '<div class="az-pprof-card az-pe-card az-pe-game-modal">' +
            '<div class="pe-fixed-top">' +
                '<div class="pe-top-bar">' +
                    '<span class="pe-top-title">Profile</span>' +
                    '<div class="pe-top-right">' +
                        '<span id="peSavePill" class="pe-autosave-pill saved">Auto-Save ✓</span>' +
                        '<button type="button" id="azPeCloseBtn" class="az-rankup-close-red pe-close-inline" aria-label="Close">✕</button>' +
                    '</div>' +
                '</div>' +
                '<div class="pe-game-hero">' +
                    '<div id="pePreviewBox" class="az-av-box az-av-editor pe-hero-av' + (initialFrameSrc ? ' has-frame' : '') + '" title="Tap to zoom avatar">' +
                        '<img id="pePreviewImg" src="' + getPreviewAvatarSrc() + '" class="az-av-photo" alt="Preview" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=\'images/Logo.png\';">' +
                        '<img id="pePreviewFrameImg" src="' + initialFrameSrc + '" class="az-av-frame-img' + (initialFrameSrc ? '' : ' hidden') + '" alt="">' +
                    '</div>' +
                    '<div class="pe-hero-info">' +
                        '<div class="pe-hero-name-row">' +
                            '<div id="pePreviewName" class="pe-preview-name">' + escapeHtml(draftName) + '</div>' +
                            '<button type="button" id="peQuickEditBtn" class="pe-pencil-btn" title="Edit Name &amp; UID">✏️</button>' +
                        '</div>' +
                        '<div id="pePreviewUser" class="pe-preview-user">ID: ' + escapeHtml(draftCarromUid || currentUserProfile.username || 'Not Set') + '</div>' +
                        '<div class="pe-hero-meta-row">' +
                            '<span id="pePreviewRank" class="pe-rank-chip">Rank: ' + escapeHtml(initAi.rankName || 'Unranked') + '</span>' +
                            '<span id="pePreviewLvl" class="pe-lvl-star' + (Number(initAi.level) > 0 ? '' : ' hidden') + '">★ ' + (Number(initAi.level) || '') + '</span>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="pe-tabs-bar" role="tablist">' +
                    '<button type="button" class="pe-tab-btn' + (activeTab === 'info' ? ' active' : '') + '" data-pe-tab="info" role="tab">Info</button>' +
                    '<button type="button" class="pe-tab-btn' + (activeTab === 'avatars' ? ' active' : '') + '" data-pe-tab="avatars" role="tab">Avatars</button>' +
                    '<button type="button" class="pe-tab-btn' + (activeTab === 'frames' ? ' active' : '') + '" data-pe-tab="frames" role="tab">Frames</button>' +
                '</div>' +
            '</div>' +

            '<div class="pe-tab-body">' +
                '<div id="pePanelInfo" class="pe-tab-panel' + (activeTab === 'info' ? '' : ' hidden') + '">' +
                    '<div class="pe-edit-inputs-card">' +
                        '<div class="pe-row-2">' +
                            '<div class="pe-field-compact">' +
                                '<label class="pe-label" for="peNameInput">Display Name</label>' +
                                '<input type="text" id="peNameInput" class="cyber-input pe-name-input" maxlength="24" value="' + escapeHtml(draftName) + '" placeholder="Enter name...">' +
                            '</div>' +
                            '<div class="pe-field-compact">' +
                                '<label class="pe-label" for="peCarromUidInput">Carrom UID</label>' +
                                '<input type="text" id="peCarromUidInput" class="cyber-input pe-name-input" maxlength="32" value="' + escapeHtml(draftCarromUid) + '" placeholder="e.g. Rakesh_198923">' +
                            '</div>' +
                        '</div>' +
                        '<label class="pe-scan-sync-btn" for="peSyncCarromFile">' +
                            '<span id="peScanSyncText">📷 Scan Game Profile (Stats Only)</span>' +
                            '<input type="file" id="peSyncCarromFile" accept="image/*" style="display:none;">' +
                        '</label>' +
                    '</div>' +
                    '<div id="peGameInfoStatsWrap" class="pe-game-info-wrap"></div>' +
                '</div>' +

                '<div id="pePanelAvatars" class="pe-tab-panel' + (activeTab === 'avatars' ? '' : ' hidden') + '">' +
                    '<div class="pe-sub-toolbar">' +
                        '<span class="pe-label" style="margin:0;">Avatars (' + getAllCustomAvatars().length + ')</span>' +
                        '<div class="pe-reset-pills">' +
                            '<button type="button" id="peUseGoogleBtn" class="pe-mini-pill' + (draftAvatarId === '' ? ' selected' : '') + '">Google</button>' +
                            '<button type="button" id="peUseDefaultBtn" class="pe-mini-pill' + (draftAvatarId === 'default' ? ' selected' : '') + '">Default</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="pe-avatar-grid-4 pe-grid-full">' + avatarGridHtml + '</div>' +
                '</div>' +

                '<div id="pePanelFrames" class="pe-tab-panel' + (activeTab === 'frames' ? '' : ' hidden') + '">' +
                    '<div class="pe-sub-toolbar">' +
                        '<span class="pe-label" style="margin:0;">Frames (' + getAllCustomFrames().length + ')</span>' +
                        '<span class="pe-tap-hint">Tap to apply instantly</span>' +
                    '</div>' +
                    '<div class="pe-frame-grid-4 pe-grid-full">' + frameGridHtml + '</div>' +
                '</div>' +
            '</div>' +
        '</div>';

    renderInfoStatsSection();
    if (typeof warmUpAiServerSilent === 'function') warmUpAiServerSilent();

    const switchTab = (tabName) => {
        activeTab = tabName;
        overlay.querySelectorAll('.pe-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.peTab === tabName));
        document.getElementById('pePanelInfo')?.classList.toggle('hidden', tabName !== 'info');
        document.getElementById('pePanelAvatars')?.classList.toggle('hidden', tabName !== 'avatars');
        document.getElementById('pePanelFrames')?.classList.toggle('hidden', tabName !== 'frames');
        const bodyEl = overlay.querySelector('.pe-tab-body');
        if (bodyEl) bodyEl.scrollTop = 0;
    };

    const closeModal = () => {
        if (saveDebounceTimer) {
            clearTimeout(saveDebounceTimer);
            saveDebounceTimer = null;
        }
        if (isDirtyText) {
            isDirtyText = false;
            persistProfileChanges();
        }
        overlay.classList.add('hidden');
    };

    overlay.querySelectorAll('.pe-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.peTab || 'info'));
    });

    document.getElementById('azPeCloseBtn')?.addEventListener('click', closeModal);
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };

    document.getElementById('peQuickEditBtn')?.addEventListener('click', () => {
        switchTab('info');
        const inp = document.getElementById('peNameInput');
        if (inp) { inp.focus(); inp.select(); }
    });

    document.getElementById('pePreviewBox')?.addEventListener('click', () => {
        if (typeof openAvatarLightbox === 'function') {
            openAvatarLightbox(getPreviewAvatarSrc(), draftName, getPreviewFrameSrc());
        }
    });

    const nameInput = document.getElementById('peNameInput');
    const uidInput = document.getElementById('peCarromUidInput');
    nameInput?.addEventListener('input', () => {
        draftName = nameInput.value.trim() || 'AZ Player';
        updateTopHeroPreview();
        scheduleTextAutoSave();
    });
    nameInput?.addEventListener('blur', () => {
        if (isDirtyText) {
            if (saveDebounceTimer) { clearTimeout(saveDebounceTimer); saveDebounceTimer = null; }
            isDirtyText = false;
            persistProfileChanges();
        }
    });
    uidInput?.addEventListener('input', () => {
        draftCarromUid = uidInput.value.trim();
        updateTopHeroPreview();
        scheduleTextAutoSave();
    });
    uidInput?.addEventListener('blur', () => {
        if (isDirtyText) {
            if (saveDebounceTimer) { clearTimeout(saveDebounceTimer); saveDebounceTimer = null; }
            isDirtyText = false;
            persistProfileChanges();
        }
    });

    const updateAvatarSelectionUi = () => {
        overlay.querySelectorAll('.pe-avatar-item').forEach(b => b.classList.toggle('selected', b.dataset.avatarId === draftAvatarId));
        document.getElementById('peUseGoogleBtn')?.classList.toggle('selected', draftAvatarId === '');
        document.getElementById('peUseDefaultBtn')?.classList.toggle('selected', draftAvatarId === 'default');
    };

    overlay.querySelectorAll('.pe-avatar-item').forEach(btn => {
        btn.addEventListener('click', () => {
            draftAvatarId = btn.dataset.avatarId || '';
            updateAvatarSelectionUi();
            if (typeof window.azPlaySound === 'function') window.azPlaySound('click');
            persistProfileChanges();
        });
    });

    document.getElementById('peUseGoogleBtn')?.addEventListener('click', () => {
        draftAvatarId = '';
        updateAvatarSelectionUi();
        persistProfileChanges();
    });

    document.getElementById('peUseDefaultBtn')?.addEventListener('click', () => {
        draftAvatarId = 'default';
        updateAvatarSelectionUi();
        persistProfileChanges();
    });

    overlay.querySelectorAll('.pe-frame-tile').forEach(btn => {
        btn.addEventListener('click', () => {
            draftFrameId = btn.dataset.frameId || 'none';
            overlay.querySelectorAll('.pe-frame-tile').forEach(b => b.classList.toggle('selected', b.dataset.frameId === draftFrameId));
            if (typeof window.azPlaySound === 'function') window.azPlaySound('click');
            persistProfileChanges();
        });
    });

    const syncFileInput = document.getElementById('peSyncCarromFile');
    const syncTextEl = document.getElementById('peScanSyncText');
    syncFileInput?.addEventListener('change', async () => {
        const f = syncFileInput.files && syncFileInput.files[0];
        if (!f) return;
        if (syncTextEl) syncTextEl.textContent = '🔍 AI Scanning Stats...';
        setSavePillState('saving', 'Scanning...');
        let tempShotData = null;
        try {
            tempShotData = await compressProfileScreenshotToDataUrl(f);
            const prof = await scanCarromProfileWithAi(tempShotData);
            tempShotData = null;
            if (!prof || !prof.isCarromProfile) {
                showCustomAlert({
                    icon: '🤖',
                    title: 'Invalid Screenshot',
                    message: (prof && prof.rejectionReason) || 'Please upload a clear Carrom in-game Profile screenshot.'
                });
                setSavePillState('saved', 'Auto-Save ✓');
                return;
            }
            if (prof.gameUid) {
                draftCarromUid = String(prof.gameUid).trim();
                if (uidInput) uidInput.value = draftCarromUid;
            }
            const cleanAi = {
                rankName: prof.rankName || 'Unranked',
                rankTierScore: Number(prof.rankTierScore) || 1,
                level: Number(prof.level) || 0,
                totalWinningsRaw: prof.totalWinningsRaw || (Number(prof.totalWinningsNumeric) > 0 ? formatWinningsShort(prof.totalWinningsNumeric) : null),
                totalWinningsNumeric: Number(prof.totalWinningsNumeric) || 0,
                gamesWon: prof.gamesWon != null ? Number(prof.gamesWon) : null,
                gamesPlayed: prof.gamesPlayed != null ? Number(prof.gamesPlayed) : null,
                winPercentage: prof.winPercentage != null ? Number(prof.winPercentage) : null,
                currentWinStreak: prof.currentWinStreak != null ? Number(prof.currentWinStreak) : null,
                bestWinStreak: prof.bestWinStreak != null ? Number(prof.bestWinStreak) : null,
                worldRankRecord: prof.worldRankRecord || null,
                countryRankRecord: prof.countryRankRecord || null,
                scannedUid: prof.gameUid || null,
                syncedAt: Date.now()
            };
            await persistProfileChanges({ aiProfile: cleanAi });
            renderInfoStatsSection();
            setSavePillState('saved', 'Synced ✓');
            if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
        } catch (err) {
            showCustomAlert((err && err.message) ? err.message : 'AI scan failed. Please try again.');
            setSavePillState('saved', 'Auto-Save ✓');
        } finally {
            tempShotData = null;
            syncFileInput.value = '';
            if (syncTextEl) syncTextEl.textContent = '📷 Scan Game Profile (Stats Only)';
        }
    });

    overlay.classList.remove('hidden');
}

function setupHeaderProfileButton() {
    const headerBtn = document.getElementById('headerProfileBtn');
    if (headerBtn) {
        headerBtn.addEventListener('click', () => {
            if (!auth.currentUser || !currentUserProfile) {
                openUniversalLoginModal();
                return;
            }
            openPlayerProfilePopup(currentUserProfile, getMyLiveRank());
        });
    }

    // #btnOpenProfileEditor is bound per-route inside initRouteOnce('admin.html')
}
/* AZ_AVATAR_ENGINE_V12_5_END */

function updateAllUserUI() {
    const loginCard = document.getElementById('adminLogin');
    const profileCard = document.getElementById('userProfileCard');
    const ownerAdminCard = document.getElementById('ownerAdminEntryCard');
    const adminDashboard = document.getElementById('adminDashboard');
    const toggleAdminBtn = document.getElementById('btnToggleAdminConsole');

    // Optimistic 0ms signed-in state from cache until Firebase Auth explicitly confirms logout
    const isSignedIn = Boolean((auth.currentUser || !isAuthResolved) && currentUserProfile);
    const activeProfile = isSignedIn ? currentUserProfile : null;
    const isOwner = Boolean(
        isSuperAdmin(auth.currentUser) ||
        (!isAuthResolved && currentUserProfile && String(currentUserProfile.email || '').toLowerCase() === ALLOWED_ADMIN_EMAIL.toLowerCase())
    );

    // Sync Top-Right Header Avatar & Transparent Frame
    const headerBox = document.getElementById('headerAvatarBox');
    const headerImg = document.getElementById('headerProfileImg');
    const headerFrame = document.getElementById('headerProfileFrame');
    const headerDot = document.getElementById('headerProfileDot');

    if (headerBox && headerImg) {
        if (activeProfile) {
            const avSrc = resolveUserAvatar(activeProfile);
            const frSrc = resolveUserFrameSrc(activeProfile);
            if (headerImg.getAttribute('src') !== avSrc) headerImg.src = avSrc;
            if (headerFrame) {
                if (frSrc) {
                    if (headerFrame.getAttribute('src') !== frSrc) headerFrame.src = frSrc;
                    headerFrame.classList.remove('hidden');
                    headerBox.classList.add('has-frame');
                } else {
                    headerFrame.src = '';
                    headerFrame.classList.add('hidden');
                    headerBox.classList.remove('has-frame');
                }
            }
            if (headerDot) headerDot.classList.remove('hidden');
            if (auth.currentUser) syncHeaderInstantCache(activeProfile, true);
        } else if (isAuthResolved) {
            headerImg.src = AZ_DEFAULT_AVATAR_URI;
            if (headerFrame) {
                headerFrame.src = '';
                headerFrame.classList.add('hidden');
            }
            headerBox.classList.remove('has-frame');
            if (headerDot) headerDot.classList.add('hidden');
            syncHeaderInstantCache(null, false);
        }
    }

    if (isSignedIn) {
        if (loginCard) loginCard.classList.add('hidden');
        if (profileCard) {
            profileCard.classList.remove('hidden');
            const avatarEl = document.getElementById('profileAvatar');
            const frameEl = document.getElementById('profileFrameImg');
            const boxEl = document.getElementById('settingsAvatarBox');
            const nameEl = document.getElementById('profileName');
            const userEl = document.getElementById('profileUsername');

            const avSrc = resolveUserAvatar(currentUserProfile);
            const frSrc = resolveUserFrameSrc(currentUserProfile);
            if (avatarEl && avatarEl.getAttribute('src') !== avSrc) avatarEl.src = avSrc;
            if (frameEl && boxEl) {
                if (frSrc) {
                    if (frameEl.getAttribute('src') !== frSrc) frameEl.src = frSrc;
                    frameEl.classList.remove('hidden');
                    boxEl.classList.add('has-frame');
                } else {
                    frameEl.src = '';
                    frameEl.classList.add('hidden');
                    boxEl.classList.remove('has-frame');
                }
            }
            if (nameEl) nameEl.textContent = currentUserProfile.name || 'AZ Player';
            if (userEl) userEl.textContent = getUserDisplayGameId(currentUserProfile);
        }

        if (ownerAdminCard) {
            if (isOwner) {
                ownerAdminCard.classList.remove('hidden');
                if (adminDashboard && !adminDashboard.classList.contains('hidden')) {
                    renderAdminData();
                }
            } else {
                ownerAdminCard.classList.add('hidden');
                if (adminDashboard) adminDashboard.classList.add('hidden');
            }
        }
    } else if (isAuthResolved) {
        if (loginCard) loginCard.classList.remove('hidden');
        if (profileCard) profileCard.classList.add('hidden');
        if (ownerAdminCard) ownerAdminCard.classList.add('hidden');
        if (adminDashboard) adminDashboard.classList.add('hidden');
        if (toggleAdminBtn) toggleAdminBtn.textContent = 'Open';
    }

    const earnUserBadge = document.getElementById('earnUsernameBadge');
    const earnPointsCount = document.getElementById('earnPointsCount');
    if (earnUserBadge) {
        earnUserBadge.textContent = currentUserProfile ? getUserDisplayGameId(currentUserProfile) : '@guest';
    }
    if (earnPointsCount) {
        earnPointsCount.textContent = currentUserProfile ? String(currentUserProfile.points || 0) : '0';
    }
    const earnDailyBadge = document.getElementById('earnDailyAdBadge');
    if (earnDailyBadge) {
        const dailyLimit = Math.max(1, Number(storeSettings.adDailyLimit) || 25);
        const today = getTodayDateStr();
        const usedToday = (currentUserProfile && currentUserProfile.dailyAdDate === today) ? (Number(currentUserProfile.dailyAdsWatched) || 0) : 0;
        earnDailyBadge.textContent = usedToday + ' / ' + dailyLimit + ' Ads';
    }
    if (document.getElementById('earnRewardsList') && isRewardsLoaded) {
        renderEarnRewards();
    }
    updatePurchaseHistoryBadges();
    if (isLiveUsersLoaded) renderLeaderboard(true);
}

// =========================================================================
// 3. AUTOMATED TWO-WAY "NO-REPLY" EMAIL WEBHOOK SYSTEM
// =========================================================================
async function triggerEmailWebhook(payload) {
    const webhookUrl = (storeSettings.emailWebhookUrl || "").trim();
    if (!webhookUrl) return;

    try {
        await fetch(webhookUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify({
                ...payload,
                noReply: true,
                adminEmail: ALLOWED_ADMIN_EMAIL,
                storeName: "AZ Carrom Store",
                timestamp: new Date().toISOString()
            })
        });
    } catch (err) {
        console.warn("Email webhook dispatch warning:", err);
    }
}

function dispatchNewPostEmailAlert(category, itemTitle, itemDesc) {
    const recipientEmails = allUsers
        .map(u => u.email)
        .filter(email => Boolean(email && email.includes('@')));

    if (recipientEmails.length === 0) return;

    triggerEmailWebhook({
        type: "NEW_POST_ALERT",
        noReply: true,
        category,
        title: itemTitle,
        description: itemDesc,
        recipients: recipientEmails,
        subject: `🔥 New ${category} Added on AZ Carrom Store: ${itemTitle}`,
        message: `Hello AZ Carrom Community! A new ${category} ("${itemTitle}") is now live on AZ Carrom Store. Visit https://azcarromstore.onrender.com to check it out! (Automated No-Reply Alert)`
    });
}

// =========================================================================
// 4. TELEGRAM USERNAME PARSER
// =========================================================================
function extractTelegramUsername(rawInput) {
    if (!rawInput) return "AZCarromAdmin";
    let input = rawInput.trim();
    input = input.split('?')[0].replace(/\/+$/, '');
    
    const urlMatch = input.match(/(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]+)/i);
    if (urlMatch && urlMatch[1]) {
        return urlMatch[1];
    }
    
    const cleanUsername = input.replace(/^[@/]+/, '').trim();
    return cleanUsername || "AZCarromAdmin";
}

// =========================================================================
// 5. SKELETON LOADERS (Store, Rewards & Giveaway Drops)
// =========================================================================
function renderSkeletons(container) {
    if (!container) return;
    if (container.id === 'productList') {
        container.innerHTML = '<div class="home-prod-card skeleton-card"><div class="skeleton hpc-skel-img"></div><div class="skeleton hpc-skel-title"></div><div class="skeleton hpc-skel-price"></div></div>'.repeat(4);
        return;
    }
    container.innerHTML = '<div class="skeleton-card"><div class="skeleton-img skeleton"></div><div class="skeleton-title skeleton"></div><div class="skeleton-desc skeleton" style="width: 90%;"></div><div class="skeleton-desc skeleton" style="width: 60%;"></div><div class="skeleton-btn skeleton"></div></div>'.repeat(3);
}
// =========================================================================
// 6. HISTORY API MODAL CLOSE & HARDWARE BACK BUTTON HANDLER
// =========================================================================
function closeProductModal(isFromPopState = false) {
    stopUpiQrTimer();
    if (activeOrderWatchUnsub) { activeOrderWatchUnsub(); activeOrderWatchUnsub = null; }
    const buySheet = document.getElementById('buyCheckoutSheet');
    if (buySheet) buySheet.classList.add('hidden');

    const modal = document.getElementById('productModal');
    if (!modal || modal.classList.contains('hidden')) return;

    modal.classList.add('hidden');
    document.body.classList.remove('modal-open-lock');

    if (!isFromPopState && window.location.hash === '#modal_open') {
        history.back();
    }
}

window.addEventListener('popstate', () => {
    const prodModal = document.getElementById('productModal');
    if (prodModal && !prodModal.classList.contains('hidden')) {
        closeProductModal(true);
        return;
    }
    const lbModal = document.getElementById('leaderboardModal');
    if (lbModal && !lbModal.classList.contains('hidden')) {
        closeLeaderboardModal(true);
        return;
    }
    const admModal = document.getElementById('adminDashboard');
    if (admModal && !admModal.classList.contains('hidden')) {
        closeAdminPanelModal(true);
        return;
    }
    const histModal = document.getElementById('azPurchaseHistoryModal');
    if (histModal && !histModal.classList.contains('hidden')) {
        closePurchaseHistoryModal(true);
        return;
    }
    if (typeof window.__azCloseTopSheetOnly === 'function' && window.__azCloseTopSheetOnly()) {
        return;
    }
    const targetRoute = normalizeSpaRoute(window.location.pathname);
    if (targetRoute && targetRoute !== __azCurrentSpaRoute) {
        switchSpaRoute(targetRoute, false);
    }
});

// =========================================================================
// 7. REAL-TIME PUSH NOTIFICATIONS, HEADER BELL & "NEW" BADGE HELPERS
// =========================================================================
let __azSeenIdsCache = null;
let __azLatestFeedItems = [];
let __azRouteSeenTimer = null;

function getSeenItemIdsSet() {
    if (__azSeenIdsCache) return __azSeenIdsCache;
    try {
        const raw = JSON.parse(localStorage.getItem('az_seen_item_ids') || '[]');
        __azSeenIdsCache = new Set(Array.isArray(raw) ? raw.map(String) : []);
    } catch (e) {
        __azSeenIdsCache = new Set();
    }
    return __azSeenIdsCache;
}

function hasSeenItemId(itemKey) {
    if (!itemKey) return false;
    return getSeenItemIdsSet().has(String(itemKey));
}

function markItemsSeen(keys, refreshPageBadges = false) {
    const list = Array.isArray(keys) ? keys : [keys];
    const set = getSeenItemIdsSet();
    let changed = false;
    list.forEach(k => {
        const s = String(k || '').trim();
        if (s && !set.has(s)) {
            set.add(s);
            changed = true;
        }
    });
    if (!changed) return false;
    try {
        localStorage.setItem('az_seen_item_ids', JSON.stringify(Array.from(set).slice(-300)));
    } catch (e) {}
    if (typeof evaluateNotificationsAndFeed === 'function') {
        evaluateNotificationsAndFeed();
    }
    if (refreshPageBadges) {
        if (typeof renderProductsHome === 'function' && document.getElementById('productList')) renderProductsHome();
        if (typeof renderGiveawaysUser === 'function' && document.getElementById('giveawayList')) renderGiveawaysUser();
    }
    return true;
}

function getRouteItemKeys(route) {
    const keys = [];
    if (route === 'index.html') {
        (Array.isArray(products) ? products : []).forEach(p => { if (p && p.id) keys.push('prod_' + p.id); });
        if (typeof limitedOffers !== 'undefined' && Array.isArray(limitedOffers)) {
            limitedOffers.forEach(o => { if (o && o.id) keys.push('offer_' + o.id); });
        }
    } else if (route === 'giveaway.html') {
        (Array.isArray(giveaways) ? giveaways : []).forEach(g => { if (g && g.id) keys.push('give_' + g.id); });
    } else if (route === 'earn.html') {
        if (typeof tournaments !== 'undefined' && Array.isArray(tournaments)) {
            tournaments.forEach(t => { if (t && t.id) keys.push('tourney_' + t.id); });
        }
    }
    return keys;
}

function scheduleMarkRouteItemsSeen(route, delayMs = 1500) {
    const targetRoute = route || __azCurrentSpaRoute;
    const keys = getRouteItemKeys(targetRoute);
    if (keys.length === 0) return;
    if (__azRouteSeenTimer) clearTimeout(__azRouteSeenTimer);
    __azRouteSeenTimer = setTimeout(() => {
        __azRouteSeenTimer = null;
        if (__azCurrentSpaRoute !== targetRoute) return;
        markItemsSeen(getRouteItemKeys(targetRoute), false);
    }, delayMs);
}

function isItemNew(createdAt, itemKey = '') {
    if (!createdAt || typeof createdAt !== 'number') return false;
    if ((Date.now() - createdAt) >= FORTY_EIGHT_HOURS_MS) return false;
    if (itemKey && hasSeenItemId(itemKey)) return false;
    return true;
}

function formatRelativeTime(timestamp) {
    if (!timestamp) return "Recently added";
    const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (diffSec < 60) return "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHrs = Math.floor(diffMin / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    return `${diffDays}d ago`;
}

function setupNotificationBell() {
    const bellBtn = document.getElementById('notifBellBtn');
    const dropdown = document.getElementById('notifDropdown');
    const badge = document.getElementById('notifBadge');
    if (!bellBtn || !dropdown) return;

    bellBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = dropdown.classList.contains('hidden');
        dropdown.classList.toggle('hidden');

        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
        }

        const maxItemTs = __azLatestFeedItems.reduce((mx, it) => Math.max(mx, Number(it.createdAt) || 0), 0);
        localStorage.setItem('az_last_seen_time', String(Math.max(Date.now(), maxItemTs)));
        if (badge) {
            badge.textContent = '0';
            badge.classList.add('hidden');
        }
        if (willOpen && __azLatestFeedItems.length > 0) {
            markItemsSeen(__azLatestFeedItems.map(it => it.id), true);
        }
    });

    document.addEventListener('click', (e) => {
        if (!dropdown.classList.contains('hidden') && !dropdown.contains(e.target) && e.target !== bellBtn) {
            dropdown.classList.add('hidden');
        }
    });
}

/* AZ_NOTIF_PRO_V13_1_START */
let __azInitialNotifHydrated = false;
let __azLiveToastTimer = null;

function showInAppNotifToast(title, body, iconSrc, href) {
    let toast = document.getElementById('azLiveNotifToast');
    if (!toast) {
        toast = document.createElement('a');
        toast.id = 'azLiveNotifToast';
        toast.className = 'az-live-notif-toast hidden';
        document.body.appendChild(toast);
    }

    toast.href = href || 'index.html';
    toast.innerHTML =
        '<img src="' + escapeHtml(iconSrc || 'images/Logo.png') + '" class="alnt-img" alt="" onerror="this.src=\'images/Logo.png\'">' +
        '<div class="alnt-body">' +
            '<div class="alnt-title">' + escapeHtml(title) + '</div>' +
            '<div class="alnt-sub">' + escapeHtml(body) + '</div>' +
        '</div>' +
        '<span class="alnt-go">→</span>';

    toast.classList.remove('hidden');
    requestAnimationFrame(() => toast.classList.add('show'));

    if (__azLiveToastTimer) clearTimeout(__azLiveToastTimer);
    __azLiveToastTimer = setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.classList.add('hidden'), 260);
    }, 5000);
}


let __azNativeGoogleResolve = null;
let __azNativeGoogleReject = null;

window.__azOnNativeGoogleToken = async function(idToken, errMsg) {
    const res = __azNativeGoogleResolve;
    const rej = __azNativeGoogleReject;
    __azNativeGoogleResolve = null;
    __azNativeGoogleReject = null;

    if (!idToken) {
        if (rej) rej(new Error(errMsg || 'Google Sign-In cancelled'));
        return;
    }
    try {
        const cred = GoogleAuthProvider.credential(idToken);
        const userCred = await signInWithCredential(auth, cred);
        if (res) res(userCred);
    } catch (e) {
        if (rej) rej(e);
    }
};

function signInWithGoogleSmart(provider) {
    if (isNativeAndroidApp() && typeof window.AZAndroidBridge.startGoogleSignIn === 'function') {
        return new Promise((resolve, reject) => {
            __azNativeGoogleResolve = resolve;
            __azNativeGoogleReject = reject;
            try {
                window.AZAndroidBridge.startGoogleSignIn();
            } catch (err) {
                __azNativeGoogleResolve = null;
                __azNativeGoogleReject = null;
                reject(err);
            }
        });
    }
    return signInWithPopup(auth, provider);
}


async function __azSafeTimeFetch(url, opts) {
    if (isNativeAndroidApp() && typeof window.AZAndroidBridge.getServerTimeMs === 'function') {
        try {
            const raw = window.AZAndroidBridge.getServerTimeMs();
            const nativeMs = Number(raw);
            if (Number.isFinite(nativeMs) && nativeMs > 1700000000000) {
                return {
                    ok: true,
                    status: 200,
                    headers: new Headers({ Date: new Date(nativeMs).toUTCString() }),
                    text: async () => ''
                };
            }
        } catch (err) {}
    }
    return fetch(url, opts);
}

function isNativeAndroidApp() {
    return Boolean(window.AZAndroidBridge && typeof window.AZAndroidBridge.notify === 'function');
}

function isPushAlertsEnabled() {
    return localStorage.getItem('az_push_enabled') !== '0';
}

function dispatchStoreNotification(title, body, iconSrc, href, tagId) {
    if (!isPushAlertsEnabled()) return;
    // 1. Always show sleek in-app live banner when user is active
    showInAppNotifToast(title, body, iconSrc, href);

    // 2. If running inside Standalone Android APK, fire native OS notification directly
    if (isNativeAndroidApp()) {
        try {
            window.AZAndroidBridge.notify(String(title || 'AZ Carrom Store'), String(body || ''), String(href || 'index.html'));
        } catch (err) {}
        return;
    }

    // 3. Fallback for web browsers
    if ('Notification' in window && Notification.permission === 'granted') {
        try {
            const n = new Notification(title, {
                body: body,
                icon: iconSrc || 'favicon-192.png',
                badge: 'favicon-96.png',
                tag: tagId || 'az_carrom_alert'
            });
            n.onclick = () => {
                window.focus();
                if (href) window.location.href = href;
                n.close();
            };
        } catch (err) {
            console.warn('System notification skipped:', err);
        }
    }
}

function initNotificationPrompt() {
    if (isNativeAndroidApp()) return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    if (localStorage.getItem('az_notif_prompt_dismissed') === '1') return;

    setTimeout(() => {
        if (Notification.permission !== 'default') return;
        if (document.getElementById('azNotifPromptSheet')) return;

        const sheet = document.createElement('div');
        sheet.id = 'azNotifPromptSheet';
        sheet.className = 'az-notif-prompt-sheet';
        sheet.innerHTML =
            '<div class="az-notif-prompt-card">' +
                '<div class="anp-top">' +
                    '<div class="anp-icon">🔔</div>' +
                    '<div class="anp-text">' +
                        '<div class="anp-title">Enable Live Alerts?</div>' +
                        '<div class="anp-sub">New products, drops &amp; keys.</div>' +
                    '</div>' +
                '</div>' +
                '<div class="anp-actions">' +
                    '<button type="button" id="anpDismissBtn" class="cyber-btn anp-later-btn">Not Now</button>' +
                    '<button type="button" id="anpAllowBtn" class="cyber-btn anp-allow-btn">Allow</button>' +
                '</div>' +
            '</div>';
        document.body.appendChild(sheet);

        const closeSheet = (remember) => {
            if (remember) localStorage.setItem('az_notif_prompt_dismissed', '1');
            sheet.classList.add('closing');
            setTimeout(() => sheet.remove(), 220);
        };

        document.getElementById('anpDismissBtn')?.addEventListener('click', () => closeSheet(true));
        document.getElementById('anpAllowBtn')?.addEventListener('click', async () => {
            try {
                const perm = await Notification.requestPermission();
                const pushSwitch = document.getElementById('togglePushSwitch');
                if (pushSwitch) pushSwitch.checked = (perm === 'granted');
                if (perm === 'granted') {
                    showInAppNotifToast('Notifications Enabled ✓', 'You will now receive instant store & drop alerts.', 'images/Logo.png', window.location.pathname);
                }
            } catch (e) {}
            closeSheet(true);
        });
    }, 3200);
}
/* AZ_NOTIF_PRO_V13_1_END */

function evaluateNotificationsAndFeed() {
    const badge = document.getElementById('notifBadge');
    const notifList = document.getElementById('notifList');
    const lastSeenTime = parseInt(localStorage.getItem('az_last_seen_time') || '0', 10);

    const combinedItems = [
        ...products.map(p => ({
            id: `prod_${p.id}`,
            rawId: p.id,
            type: 'Product',
            title: p.name || 'New Product',
            img: p.img || 'images/Logo.png',
            createdAt: p.createdAt || 0,
            href: 'index.html'
        })),
        ...(typeof limitedOffers !== 'undefined' && Array.isArray(limitedOffers) ? limitedOffers.filter(o => (Number(o.expiresAt) || 0) > Date.now()) : []).map(o => ({
            id: `offer_${o.id}`,
            rawId: o.id,
            type: 'Offer',
            title: (o.name || 'Limited Offer') + (o.price ? (' • ' + o.price) : ''),
            img: o.img || 'images/Logo.png',
            createdAt: o.createdAt || 0,
            href: 'index.html'
        })),
        ...giveaways.map(g => ({
            id: `give_${g.id}`,
            rawId: g.id,
            type: 'Giveaway',
            title: g.title || 'New Giveaway Drop',
            img: g.img || 'images/Logo.png',
            createdAt: g.createdAt || 0,
            href: 'giveaway.html'
        })),
        ...(typeof tournaments !== 'undefined' && Array.isArray(tournaments) ? tournaments : []).map(t => ({
            id: `tourney_${t.id}`,
            rawId: t.id,
            type: 'Tournament',
            title: t.title || 'Carrom Tournament',
            img: t.bannerUrl || t.sponsorLogo || 'images/Logo.png',
            createdAt: t.createdAt || 0,
            href: 'earn.html'
        }))
    ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    __azLatestFeedItems = combinedItems;

    const unseenItems = combinedItems.filter(item =>
        isItemNew(item.createdAt, item.id) && item.createdAt > lastSeenTime
    );

    if (badge) {
        if (unseenItems.length > 0) {
            badge.textContent = unseenItems.length > 99 ? '99+' : String(unseenItems.length);
            badge.classList.remove('hidden');
        } else {
            badge.textContent = '0';
            badge.classList.add('hidden');
        }
    }

    if (!__azInitialNotifHydrated) {
        combinedItems.forEach(item => notifiedItemIds.add(item.id));
        __azInitialNotifHydrated = true;
    } else {
        unseenItems.forEach(item => {
            if (!notifiedItemIds.has(item.id)) {
                notifiedItemIds.add(item.id);
                if (item.type === 'Tournament') return;
                const heading = item.type === 'Product'
                    ? '🛒 New Product Added!'
                    : item.type === 'Offer'
                        ? '🔥 Limited Offer Live!'
                        : '🎁 New Giveaway Drop!';
                dispatchStoreNotification(heading, item.title, item.img, item.href, item.id);
            }
        });
    }

    if (notifList) {
        const recentItems = combinedItems.slice(0, 8);
        if (recentItems.length === 0) {
            notifList.innerHTML = `<p class="notif-empty">No recent drops or products yet.</p>`;
        } else {
            notifList.innerHTML = '';
            recentItems.forEach(item => {
                const a = document.createElement('a');
                a.href = item.href;
                a.className = 'notif-item';
                const badgeHtml = isItemNew(item.createdAt, item.id) ? `<span class="new-badge">NEW 🔥</span>` : '';
                a.innerHTML = `
                    <img src="${escapeHtml(item.img)}" class="notif-item-img" alt="${escapeHtml(item.title)}" onerror="this.src='https://placehold.co/60x60/0f1526/00f3ff?text=AZ'">
                    <div class="notif-item-info">
                        <div class="notif-item-title">${escapeHtml(item.title)} ${badgeHtml}</div>
                        <div class="notif-item-meta">${escapeHtml(item.type)} • ${formatRelativeTime(item.createdAt)}</div>
                    </div>
                `;
                a.addEventListener('click', () => {
                    markItemsSeen(item.id, true);
                });
                notifList.appendChild(a);
            });
        }
    }
}

// =========================================================================
// FIREBASE: FETCH DATA (READ VIA REAL-TIME SNAPSHOTS)
// =========================================================================
let usersLeaderboardUnsub = null;
let __azUsersListenerMode = '';

function startUsersListener(ownerMode = false) {
    const mode = ownerMode ? 'admin' : 'public';
    if (__azUsersListenerMode === mode && usersLeaderboardUnsub) return;
    if (usersLeaderboardUnsub) {
        try { usersLeaderboardUnsub(); } catch (e) {}
        usersLeaderboardUnsub = null;
    }
    __azUsersListenerMode = mode;

    const usersRef = ownerMode
        ? collection(db, "users")
        : query(collection(db, "users"), where("tournamentsPlayed", ">", 0));

    usersLeaderboardUnsub = onSnapshot(usersRef, (snapshot) => {
        const loaded = [];
        snapshot.forEach(d => {
            const data = d.data() || {};
            if (ownerMode) {
                loaded.push({ id: d.id, uid: data.uid || d.id, ...data });
            } else {
                loaded.push({
                    id: d.id,
                    uid: data.uid || d.id,
                    name: data.name || 'Player',
                    username: data.username || '@player',
                    carromUid: data.carromUid || '',
                    photoURL: data.photoURL || '',
                    avatarId: data.avatarId || '',
                    frameId: data.frameId || '',
                    aiProfile: data.aiProfile || null,
                    dmLink: data.dmLink || '',
                    dmPlatform: data.dmPlatform || 'whatsapp',
                    dmContactRaw: data.dmContactRaw || '',
                    wonCups: Array.isArray(data.wonCups) ? data.wonCups : [],
                    tourneyPoints: Number(data.tourneyPoints) || 0,
                    tournamentWins: Number(data.tournamentWins) || 0,
                    tournamentsPlayed: Number(data.tournamentsPlayed) || 0,
                    firstTourneyAt: Number(data.firstTourneyAt) || 0,
                    firstWinAt: Number(data.firstWinAt) || 0,
                    createdAt: Number(data.createdAt) || 0
                });
            }
        });
        allUsers = loaded;
        isLiveUsersLoaded = true;
        saveCache('az_cache_users', allUsers);
        renderLeaderboard(true);
        if (typeof renderTournamentHub === 'function' && document.getElementById('tourneyCardsList')) {
            renderTournamentHub();
        }
        if (ownerMode && typeof renderAdminCheatAlerts === 'function' && document.getElementById('adminCheatAlertsList')) {
            renderAdminCheatAlerts();
        }
    }, (error) => console.warn("Users leaderboard listener warning:", error.code || error.message));
}

function loadDataFromFirestore() {
    // 1. Listen to Store & Ad Settings
    onSnapshot(doc(db, "settings", "global"), (docSnap) => {
        if (docSnap.exists()) {
            storeSettings = { ...storeSettings, ...docSnap.data() };
            saveCache('az_cache_settings', storeSettings);
            injectSocialBarIfAllowed();
            syncPaymentGatewayInputs();
        } else if (isSuperAdmin()) {
            setDoc(doc(db, "settings", "global"), storeSettings).catch(e => console.error(e));
        }
        
        if (document.getElementById('setWhatsapp')) {
            document.getElementById('setWhatsapp').value = storeSettings.whatsapp || '';
        }
        if (document.getElementById('setTelegram')) {
            document.getElementById('setTelegram').value = storeSettings.telegram || '';
        }
        if (document.getElementById('setEmailWebhook')) {
            document.getElementById('setEmailWebhook').value = storeSettings.emailWebhookUrl || '';
        }
        if (document.getElementById('setAdTitle') && !document.getElementById('rewEditId')?.value) {
            document.getElementById('setAdTitle').value = storeSettings.adTitle || 'AZ Carrom VIP Sponsor';
        }
        if (document.getElementById('setAdPoints') && !document.getElementById('rewEditId')?.value) {
            document.getElementById('setAdPoints').value = storeSettings.adPoints || 10;
        }
        if (document.getElementById('setAdMediaUrl') && !document.getElementById('rewEditId')?.value) {
            document.getElementById('setAdMediaUrl').value = storeSettings.adMediaUrl || '';
            if (document.getElementById('setAdScriptCode')) {
                document.getElementById('setAdScriptCode').value = storeSettings.adScriptCode || '';
            if (document.getElementById('setAdCooldown')) document.getElementById('setAdCooldown').value = storeSettings.adCooldownSec || 30;
            if (document.getElementById('setAdDailyLimit')) document.getElementById('setAdDailyLimit').value = storeSettings.adDailyLimit || 25;
            if (document.getElementById('setSocialBarEnabled')) document.getElementById('setSocialBarEnabled').checked = Boolean(storeSettings.socialBarEnabled);
            if (document.getElementById('setSocialBarScript')) document.getElementById('setSocialBarScript').value = storeSettings.socialBarScript || '';
            updateAdRotationCountUI();
            }
        }
        if (document.getElementById('setAdCtaUrl')) {
            document.getElementById('setAdCtaUrl').value = storeSettings.adCtaUrl || '';
        }
        if (document.getElementById('adPointsBtnLabel')) {
            document.getElementById('adPointsBtnLabel').textContent = String(storeSettings.adPoints || 10);
        }
    }, (error) => console.error("Error fetching settings snapshot:", error));

    // 1A. Listen to Live Custom Avatars & Frames (settings/cosmetics)
    onSnapshot(doc(db, "settings", "cosmetics"), (docSnap) => {
        if (docSnap.exists()) {
            const d = docSnap.data() || {};
            dynamicCustomAvatars = Array.isArray(d.avatars) ? d.avatars : [];
            dynamicCustomFrames = Array.isArray(d.frames) ? d.frames : [];
            saveCache('az_cache_cosmetics', { avatars: dynamicCustomAvatars, frames: dynamicCustomFrames });
            updateAllUserUI();
            if (typeof renderAdminCosmeticsList === 'function') renderAdminCosmeticsList();
        }
    }, (error) => console.warn("Cosmetics listener skipped:", error.code || error.message));

    // 1B. Listen to Public Stock Counts (Zero Key Exposure, Instant Live Stock)
    onSnapshot(doc(db, "settings", "stockCounts"), (docSnap) => {
        if (docSnap.exists()) {
            const d = docSnap.data() || {};
            publicStockMap = {
                counts: d.counts || {},
                countsByName: d.countsByName || {},
                byProduct: d.byProduct || {},
                byProductName: d.byProductName || {}
            };
            saveCache('az_cache_stock', publicStockMap);
            if (document.getElementById('productList')) renderProductsHome();
        }
    }, (error) => console.warn("Stock counts listener skipped:", error.code || error.message));

    // 2. Listen to Products
    if (!isProductsLoaded) renderSkeletons(document.getElementById('productList'));
    productLoadTimeoutId = window.setTimeout(() => {
        if (!isProductsLoaded) {
            productsLoadError = products.length ? null : { code: "timeout" };
            isProductsLoaded = true;
            if (document.getElementById("productList")) renderProductsHome();
            if (document.getElementById("adminProductList")) renderAdminProducts();
        }
    }, 12000);
    onSnapshot(collection(db, "products"), (snapshot) => {
        isProductsLoaded = true;
        window.clearTimeout(productLoadTimeoutId);
        productsLoadError = null;
        const loaded = [];
        snapshot.forEach(document => {
            loaded.push({ id: document.id, ...document.data() });
        });
        products = loaded;
        saveCache('az_cache_products', products);
        
        if (document.getElementById('productList')) {
            renderProductsHome();
        }
        if (document.getElementById('adminProductList')) {
            renderAdminProducts();
        }
        if (document.getElementById('keyProdSelect')) {
            syncKeyStockDropdowns();
        }
        evaluateNotificationsAndFeed();
    }, (error) => {
        console.error("Error fetching products snapshot:", error);
        window.clearTimeout(productLoadTimeoutId);
        productsLoadError = products.length ? null : error;
        isProductsLoaded = true;
        if (document.getElementById('adminProductList')) renderAdminProducts();
        if (document.getElementById('productList')) {
            renderProductsHome();
        }
    });

    // 3. Listen to Giveaways
    if (!isGiveawaysLoaded) renderSkeletons(document.getElementById('giveawayList'));
    onSnapshot(collection(db, "giveaways"), (snapshot) => {
        isGiveawaysLoaded = true;
        const loaded = [];
        snapshot.forEach(document => {
            loaded.push({ id: document.id, ...document.data() });
        });
        giveaways = loaded;
        saveCache('az_cache_giveaways', giveaways);
        
        if (document.getElementById('giveawayList')) {
            renderGiveawaysUser();
        }
        if (document.getElementById('adminGiveawayList')) {
            renderAdminGiveaways();
        }
        evaluateNotificationsAndFeed();
    }, (error) => {
        console.error("Error fetching giveaways snapshot:", error);
        isGiveawaysLoaded = true;
        if (document.getElementById('giveawayList')) {
            renderGiveawaysUser();
        }
    });

    // 4. Legacy Earn Rewards & Tasks listeners removed (saves Firestore reads & RAM)
    isRewardsLoaded = true;

    // 5. Smart Role-Aware Users Listener (Public: tournament players only | Owner: full directory)
    startUsersListener(isSuperAdmin(auth.currentUser));

    initTournamentFirestoreListeners();
    initOffersFirestoreListener();

    // 6. Listen to Social Links
    onSnapshot(collection(db, "socials"), (snapshot) => {
        socialLinks = [];
        snapshot.forEach(document => {
            socialLinks.push({ id: document.id, ...document.data() });
        });
        
        saveCache('az_cache_socials', socialLinks);
        renderFloatingSocials();
        if (document.getElementById('adminSocialList')) {
            renderAdminSocials();
    renderAdminCosmeticsList();
        }
    }, (error) => console.error("Error fetching socials snapshot:", error));
}

// =========================================================================
// 0.000s NATIVE SCROLL-SNAP SPA ENGINE (ADMIN-STYLE BUTTER SWIPE + FADE)
// =========================================================================
const AZ_APP_VERSION = '2.1.0';
function azCreateGoogleProvider() {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    return p;
}

const __azSpaRoutes = ['earn.html', 'admin.html'];
const __azMountedRoutes = new Set();
const __azInitializedRoutes = new Set();
const __azPrefetchPromises = new Map();
let __azAdminPageIdx = 0;

const __azRouteMeta = {
    'index.html':    { title: 'AZ Carrom Store', header: 'AZ Carrom Store', tick: true,  socials: true  },
    'giveaway.html': { title: 'AZ Carrom Store | Drops', header: 'AZ Carrom Store', tick: true, socials: true },
    'earn.html':     { title: 'AZ Carrom Store | Tournament', header: 'AZ Carrom Arena', tick: true, socials: true },
    'admin.html':    { title: 'AZ Carrom Store | Settings', header: 'Settings & Profile', tick: false, socials: false }
};

function isEditableElement(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function hasActiveTextSelection() {
    try {
        const s = window.getSelection();
        return Boolean(s && s.toString().trim().length > 0);
    } catch (e) {
        return false;
    }
}

function isAnyBlockingModalOpen() {
    const ids = [
        'adminDashboard', 'productModal', 'leaderboardModal', 'azPurchaseHistoryModal',
        'azRecorderSettingsModal', 'tourneyMatchModal', 'tourneyJoinModal',
        'tourneyRosterModal', 'azProfileEditorOverlay', 'azPlayerProfileOverlay',
        'azCustomDialogOverlay', 'azAvatarLightbox', 'azScreenshotLightbox', 'azPlayerScoutModal', 'refShareSheet', 'loginGateModal',
        'azUniversalLoginOverlay', 'azRecLaunchCountdownOverlay'
    ];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) return true;
    }
    return false;
}

// Universal Strict 1-Page-Per-Swipe Locked Pager (Impossible to skip 2+ pages or slide while copying!)
/* AZ_V12_MOTION_ENGINE_START */
// Engine 1: Deferred Render & Task Isolation Scheduler (Cancels stale work on rapid flicks)
const AZRenderScheduler = (() => {
    const timers = new Map();
    return {
        schedule(key, fn, delayMs = 200) {
            this.cancel(key);
            const id = setTimeout(() => {
                timers.delete(key);
                requestAnimationFrame(() => {
                    try { fn(); } catch (e) { console.warn('AZRenderScheduler task warn:', e); }
                });
            }, Math.max(0, Number(delayMs) || 0));
            timers.set(key, id);
        },
        cancel(key) {
            if (timers.has(key)) {
                clearTimeout(timers.get(key));
                timers.delete(key);
            }
        }
    };
})();

// Engine 2: GPU Layer & Blur-Shield Engine (Prevents 22 backdrop-filter repaints during motion)
const AZGpuLayerEngine = (() => {
    let activeCount = 0;
    let releaseTimer = null;
    return {
        enterMotion() {
            if (releaseTimer) { clearTimeout(releaseTimer); releaseTimer = null; }
            activeCount++;
            if (document.body && !document.body.classList.contains('az-in-motion')) {
                document.body.classList.add('az-in-motion');
            }
        },
        exitMotion(delayMs = 0) {
            activeCount = Math.max(0, activeCount - 1);
            if (activeCount > 0) return;
            if (releaseTimer) clearTimeout(releaseTimer);
            const clearNow = () => {
                releaseTimer = null;
                if (activeCount === 0 && document.body) {
                    document.body.classList.remove('az-in-motion');
                }
            };
            if (delayMs > 0) releaseTimer = setTimeout(clearNow, delayMs);
            else clearNow();
        }
    };
})();

// Engine 3: 60/120Hz Velocity-Scaled Compositor Physics Engine (Zero Sync Reflow)
const AZPhysicsEngine = (() => {
    const stateMap = new WeakMap();
    const SPRING_CURVE = 'cubic-bezier(0.2, 0.9, 0.25, 1)';

    const getState = (el) => {
        let st = stateMap.get(el);
        if (!st) {
            st = { animTimer: null, animating: false, targetIdx: -1, inMotionHeld: false };
            stateMap.set(el, st);
        }
        return st;
    };

    return {
        readVisualPct(el, viewportWidth, fallbackIdx) {
            try {
                const cs = window.getComputedStyle(el);
                const tr = cs && cs.transform;
                if (tr && tr !== 'none' && viewportWidth > 0) {
                    const m = new DOMMatrixReadOnly(tr);
                    if (Number.isFinite(m.m41)) {
                        return (m.m41 / viewportWidth) * 100;
                    }
                }
            } catch (e) {}
            return -(Number(fallbackIdx) || 0) * 100;
        },
        beginDrag(el) {
            const st = getState(el);
            if (st.animTimer) { clearTimeout(st.animTimer); st.animTimer = null; }
            st.animating = false;
            if (!st.inMotionHeld) {
                st.inMotionHeld = true;
                AZGpuLayerEngine.enterMotion();
            }
            el.classList.remove('is-animating');
            el.classList.add('is-dragging');
            el.style.transition = 'none';
        },
        setDragPct(el, pct) {
            el.style.transform = 'translate3d(' + pct.toFixed(3) + '%, 0, 0)';
        },
        computeDurationMs(currentPct, targetIdx, velocityPxPerMs, viewportWidth) {
            const targetPct = -targetIdx * 100;
            const remFrac = Math.min(1.5, Math.abs(targetPct - currentPct) / 100);
            const v = Math.abs(Number(velocityPxPerMs) || 0);
            if (v >= 0.85) return Math.round(125 + remFrac * 35);
            if (v >= 0.45) return Math.round(145 + remFrac * 45);
            return Math.round(165 + remFrac * 55);
        },
        animateTo(el, targetIdx, opts = {}) {
            const st = getState(el);
            const instant = Boolean(opts.instant);
            const durationMs = Math.max(120, Math.min(240, Number(opts.durationMs) || 195));

            if (st.animTimer) { clearTimeout(st.animTimer); st.animTimer = null; }
            el.classList.remove('is-dragging');
            st.targetIdx = targetIdx;

            if (instant) {
                st.animating = false;
                el.classList.remove('is-animating');
                el.style.transition = 'none';
                el.style.transform = 'translate3d(' + (-targetIdx * 100) + '%, 0, 0)';
                if (st.inMotionHeld) {
                    st.inMotionHeld = false;
                    AZGpuLayerEngine.exitMotion(0);
                }
                requestAnimationFrame(() => {
                    if (!el.classList.contains('is-dragging')) el.style.transition = '';
                });
                return 0;
            }

            if (!st.inMotionHeld) {
                st.inMotionHeld = true;
                AZGpuLayerEngine.enterMotion();
            }
            st.animating = true;
            el.classList.add('is-animating');
            el.style.transition = 'transform ' + durationMs + 'ms ' + SPRING_CURVE;
            el.style.transform = 'translate3d(' + (-targetIdx * 100) + '%, 0, 0)';

            st.animTimer = setTimeout(() => {
                st.animTimer = null;
                st.animating = false;
                el.classList.remove('is-animating');
                if (!el.classList.contains('is-dragging')) {
                    el.style.transition = '';
                }
                if (st.inMotionHeld) {
                    st.inMotionHeld = false;
                    AZGpuLayerEngine.exitMotion(0);
                }
            }, durationMs + 35);

            return durationMs;
        },
        isAnimating(el) {
            const st = stateMap.get(el);
            return Boolean(st && st.animating);
        }
    };
})();

window.AZV12Engine = {
    scheduler: AZRenderScheduler,
    gpu: AZGpuLayerEngine,
    physics: AZPhysicsEngine
};

// Engine 4: Telegram/WhatsApp-Grade Diagonal & Rapid-Flick Gesture Engine
function attachLockedOnePagePager({ viewportEl, innerEl, pageCount, getIndex, onCommitIndex, extraBlockCheck }) {
    if (!viewportEl || !innerEl || viewportEl.dataset.lockedPager === '1') return;
    viewportEl.dataset.lockedPager = '1';

    viewportEl.addEventListener('scroll', () => {
        if (viewportEl.scrollLeft !== 0) viewportEl.scrollLeft = 0;
    }, { passive: true });

    let activeTouchId = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let startTime = 0;
    let startIdx = 0;
    let dragOriginPct = 0;
    let currentPct = 0;
    let dragRafId = 0;
    let mode = 'idle'; // idle | undecided | horizontal | vertical | blocked
    const samples = []; // Rolling 75ms velocity tracker

    const clampIdx = (i) => Math.max(0, Math.min(pageCount - 1, Number(i) || 0));
    const getPageWidth = () => Math.max(1, viewportEl.clientWidth || window.innerWidth || 1);

    const cancelDragRaf = () => {
        if (dragRafId) {
            cancelAnimationFrame(dragRafId);
            dragRafId = 0;
        }
    };

    const pushSample = (x, now) => {
        samples.push({ x, t: now });
        const cutoff = now - 75;
        while (samples.length > 2 && samples[0].t < cutoff) {
            samples.shift();
        }
    };

    const computeRecentVelocity = (now) => {
        if (samples.length < 2) {
            const dt = Math.max(1, now - startTime);
            return (lastX - startX) / dt;
        }
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = Math.max(8, last.t - first.t);
        return (last.x - first.x) / dt; // signed px/ms
    };

    const shouldBlockStart = (target) => {
        if (typeof extraBlockCheck === 'function' && extraBlockCheck()) return true;
        if (isEditableElement(document.activeElement)) return true;
        if (hasActiveTextSelection()) return true;
        if (target && target.closest(
            'input, textarea, select, [contenteditable="true"], ' +
            '.prod-color-slider, .palette-slider-track, .filter-chips-bar, .offer-tag-presets, ' +
            '.tb-stage-wrap, .adm-sub-tabs, .tourney-mode-tabs, .pe-frame-slider, .pe-avatar-grid-4, .pe-frame-grid-4, ' +
            '.az-scout-overlay, .az-shot-lightbox'
        )) return true;
        return false;
    };

    const findTrackedTouch = (touchList) => {
        if (!touchList) return null;
        for (let i = 0; i < touchList.length; i++) {
            if (touchList[i].identifier === activeTouchId) return touchList[i];
        }
        return null;
    };

    const commitTo = (nextIdx, velocityPxPerMs) => {
        const safeIdx = clampIdx(nextIdx);
        const changed = safeIdx !== startIdx;
        const w = getPageWidth();
        const durationMs = AZPhysicsEngine.computeDurationMs(currentPct, safeIdx, velocityPxPerMs, w);
        AZPhysicsEngine.animateTo(innerEl, safeIdx, { durationMs });
        if (typeof onCommitIndex === 'function') {
            onCommitIndex(safeIdx, changed, { durationMs, handledTransform: true });
        }
    };

    const finishDrag = (e, cancelled = false) => {
        cancelDragRaf();
        const now = Date.now();
        const endTouch = e && e.changedTouches ? findTrackedTouch(e.changedTouches) : null;
        if (endTouch) {
            lastX = endTouch.clientX;
            lastY = endTouch.clientY;
            pushSample(lastX, now);
        }

        const totalDx = lastX - startX;
        const totalDy = lastY - startY;
        const absDx = Math.abs(totalDx);
        const absDy = Math.abs(totalDy);
        const dt = Math.max(1, now - startTime);
        const prevMode = mode;

        mode = 'idle';
        activeTouchId = null;

        // Fast-Flick Rescue: If user flicked super fast ("ফট করে") before touchmove even locked
        if (!cancelled && prevMode === 'undecided') {
            if (dt < 260 && absDx >= 26 && absDx >= absDy * 0.78) {
                const w = getPageWidth();
                currentPct = AZPhysicsEngine.readVisualPct(innerEl, w, startIdx);
                const step = totalDx < 0 ? 1 : -1;
                commitTo(startIdx + step, totalDx / dt);
            }
            return;
        }

        if (prevMode !== 'horizontal') return;

        const w = getPageWidth();
        const vel = computeRecentVelocity(now); // signed px/ms
        const absVel = Math.abs(vel);
        let nextIdx = startIdx;

        if (!cancelled) {
            const distRatio = absDx / w;
            const fastFlick = absVel >= 0.28 && absDx >= 22;
            const medFlick = absVel >= 0.16 && absDx >= 42;
            const pulledFar = distRatio >= 0.18;

            if (fastFlick || medFlick || pulledFar) {
                // Use release velocity direction for snappy flicks, or drag direction for slow pulls
                const dir = absVel >= 0.24 ? (vel < 0 ? 1 : -1) : (totalDx < 0 ? 1 : -1);
                nextIdx = clampIdx(startIdx + dir);
            }
        }

        commitTo(nextIdx, vel);
    };

    viewportEl.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) {
            if (mode === 'horizontal') finishDrag(e, true);
            mode = 'blocked';
            return;
        }
        if (shouldBlockStart(e.target)) {
            mode = 'blocked';
            return;
        }
        cancelDragRaf();
        const t = e.touches[0];
        const now = Date.now();
        activeTouchId = t.identifier;
        startX = lastX = t.clientX;
        startY = lastY = t.clientY;
        startTime = now;
        startIdx = clampIdx(getIndex());
        currentPct = -startIdx * 100;
        samples.length = 0;
        pushSample(startX, now);
        mode = 'undecided';
    }, { passive: true });

    // Non-passive ONLY to lock out vertical scroll once diagonal/horizontal swipe wins at 6px
    viewportEl.addEventListener('touchmove', (e) => {
        if (mode === 'blocked' || mode === 'idle' || mode === 'vertical') return;
        const t = findTrackedTouch(e.touches);
        if (!t) return;

        const now = Date.now();
        lastX = t.clientX;
        lastY = t.clientY;
        const dx = lastX - startX;
        const dy = lastY - startY;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        if (mode === 'undecided') {
            if (absDx < 6 && absDy < 6) return;
            if (hasActiveTextSelection() || isEditableElement(document.activeElement)) {
                mode = 'blocked';
                return;
            }
            // Natural thumb-arc diagonal unlock: up to ~52 degrees locks horizontal cleanly;
            // steeper vertical pulls immediately hand off to native 120Hz vertical scroll.
            if (absDx >= absDy * 0.78) {
                const w = getPageWidth();
                mode = 'horizontal';
                // Seamless mid-flight interruption: catch live visual position right under finger
                dragOriginPct = AZPhysicsEngine.isAnimating(innerEl)
                    ? AZPhysicsEngine.readVisualPct(innerEl, w, startIdx)
                    : (-startIdx * 100);
                currentPct = dragOriginPct;
                AZPhysicsEngine.beginDrag(innerEl);
            } else {
                mode = 'vertical';
                return;
            }
        }

        if (mode === 'horizontal') {
            if (e.cancelable) e.preventDefault();
            pushSample(lastX, now);
            const w = getPageWidth();
            let adjDx = Math.max(-w, Math.min(w, dx));
            // Rubber-band edge damping at first & last page
            const rawTargetPct = dragOriginPct + ((adjDx / w) * 100);
            const minPct = -(pageCount - 1) * 100;
            if (rawTargetPct > 0) {
                currentPct = rawTargetPct * 0.24;
            } else if (rawTargetPct < minPct) {
                currentPct = minPct + ((rawTargetPct - minPct) * 0.24);
            } else {
                currentPct = rawTargetPct;
            }

            if (!dragRafId) {
                dragRafId = requestAnimationFrame(() => {
                    dragRafId = 0;
                    if (mode === 'horizontal') {
                        AZPhysicsEngine.setDragPct(innerEl, currentPct);
                    }
                });
            }
        }
    }, { passive: false });

    viewportEl.addEventListener('touchend', (e) => {
        if (activeTouchId !== null && findTrackedTouch(e.touches)) return;
        finishDrag(e, false);
    }, { passive: true });

    viewportEl.addEventListener('touchcancel', (e) => finishDrag(e, true), { passive: true });

    window.addEventListener('blur', () => {
        if (mode === 'horizontal') finishDrag(null, true);
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && mode === 'horizontal') finishDrag(null, true);
    });
}
/* AZ_V12_MOTION_ENGINE_END */

function normalizeSpaRoute(pathOrHref) {
    if (!pathOrHref) return null;
    try {
        const u = new URL(pathOrHref, window.location.origin);
        if (u.origin !== window.location.origin) return null;
        const clean = u.pathname.replace(/^\/+/, '').toLowerCase();
        if (clean === 'admin.html') return 'admin.html';
        if (clean === '' || clean === 'index.html' || clean === 'giveaway.html' || clean === 'earn.html') return 'earn.html';
        return null;
    } catch (e) {
        return null;
    }
}

function hoistAdminModalToBody(rootEl) {
    if (!rootEl) return;
    const adm = rootEl.querySelector('#adminDashboard');
    if (adm && adm.parentElement !== document.body) {
        document.body.appendChild(adm);
    }
}

function applySpaTransform(targetIdx, instant = false, durationMs = 0) {
    const host = document.getElementById('azSpaHost');
    if (!host) return;
    const inner = host.querySelector(':scope > .az-spa-inner');
    if (!inner) return;
    if (host.scrollLeft !== 0) host.scrollLeft = 0;
    AZPhysicsEngine.animateTo(inner, targetIdx, { instant, durationMs: durationMs || 195 });
}

function onSpaRouteSettled(route) {
    const notifDd = document.getElementById('notifDropdown');
    if (notifDd) notifDd.classList.add('hidden');

    if (route === 'giveaway.html' || route === 'earn.html') {
        injectSocialBarIfAllowed();
    } else if (route === 'admin.html') {
        syncPaymentGatewayInputs();
        syncKeyStockDropdowns();
    }
    if (route === 'giveaway.html' && document.getElementById('giveawayList')) {
        renderGiveawaysUser();
    } else if (route === 'index.html' && document.getElementById('productList')) {
        renderProductsHome();
    }
    scheduleMarkRouteItemsSeen(route, 1400);
    updatePurchaseHistoryBadges();
}

function getSpaHost() {
    let host = document.getElementById('azSpaHost');
    if (host) return host;
    const currentMain = document.querySelector('main.main-content');
    if (!currentMain || !currentMain.parentNode) return null;

    document.body.classList.add('az-spa-shell');
    hoistAdminModalToBody(currentMain);

    host = document.createElement('div');
    host.id = 'azSpaHost';
    host.className = 'az-spa-track';

    const inner = document.createElement('div');
    inner.className = 'az-spa-inner';
    host.appendChild(inner);

    const existingFooter = document.querySelector('body > .legal-footer');

    __azSpaRoutes.forEach((route, idx) => {
        const view = document.createElement('section');
        view.className = 'az-spa-view';
        view.dataset.route = route;
        view.dataset.pageIndex = String(idx);

        if (route === __azCurrentSpaRoute) {
            view.appendChild(currentMain);
            if (existingFooter) view.appendChild(existingFooter);
        } else {
            view.innerHTML =
                '<div class="az-spa-placeholder">' +
                    '<div class="skeleton" style="height:26px;width:45%;margin-bottom:14px;border-radius:10px;"></div>' +
                    '<div class="skeleton" style="height:120px;width:100%;margin-bottom:12px;border-radius:18px;"></div>' +
                    '<div class="skeleton" style="height:120px;width:100%;border-radius:18px;"></div>' +
                '</div>';
        }
        inner.appendChild(view);
    });

    const topHeader = document.querySelector('header.top-header');
    if (topHeader && topHeader.parentNode) {
        topHeader.parentNode.insertBefore(host, topHeader.nextSibling);
    } else {
        document.body.insertBefore(host, document.body.firstChild);
    }

    if (!document.getElementById('floatingSocialsContainer')) {
        const socDiv = document.createElement('div');
        socDiv.id = 'floatingSocialsContainer';
        socDiv.className = 'social-floating hidden';
        const nav = document.querySelector('nav.bottom-nav');
        if (nav && nav.parentNode) nav.parentNode.insertBefore(socDiv, nav);
        else document.body.appendChild(socDiv);
    }

    const startIdx = Math.max(0, __azSpaRoutes.indexOf(__azCurrentSpaRoute));
    applySpaTransform(startIdx, true);

    attachLockedOnePagePager({
        viewportEl: host,
        innerEl: inner,
        pageCount: __azSpaRoutes.length,
        getIndex: () => Math.max(0, __azSpaRoutes.indexOf(__azCurrentSpaRoute)),
        extraBlockCheck: () => isAnyBlockingModalOpen(),
        onCommitIndex: (nextIdx, changed, meta) => {
            const nextRoute = __azSpaRoutes[nextIdx] || 'index.html';
            const dur = (meta && meta.durationMs) ? meta.durationMs : 195;
            if (!meta || !meta.handledTransform) {
                applySpaTransform(nextIdx, false, dur);
            }
            if (changed) {
                __azCurrentSpaRoute = nextRoute;
                syncHeaderAndNavForRoute(nextRoute);
                const newUrl = nextRoute === 'index.html' ? '/' : '/' + nextRoute;
                try { history.replaceState({ spaRoute: nextRoute }, '', newUrl); } catch (e) {}
                if (navigator.vibrate) { try { navigator.vibrate(6); } catch (err) {} }
                if (!__azMountedRoutes.has(nextRoute)) ensureRouteMounted(nextRoute);
                AZRenderScheduler.schedule('spa_route_settle', () => {
                    onSpaRouteSettled(nextRoute);
                }, dur + 20);
            }
        }
    });

    __azMountedRoutes.add(__azCurrentSpaRoute);
    return host;
}

function initRouteOnce(route) {
    if (__azInitializedRoutes.has(route)) return;
    __azInitializedRoutes.add(route);

    if (route === 'index.html') {
        const searchInput = document.getElementById('productSearch');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                currentSearchQuery = e.target.value || "";
                renderProductsHome();
            });
        }
        const filterChipsWrap = document.getElementById('storeFilterChips');
        if (filterChipsWrap) {
            filterChipsWrap.querySelectorAll('.filter-chip').forEach((chip) => {
                chip.addEventListener('click', () => {
                    filterChipsWrap.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
                    chip.classList.add('active');
                    currentStoreFilter = chip.dataset.filter || 'all';
                    renderProductsHome();
                });
            });
        }
        const closeBtn = document.getElementById('closeModal');
        if (closeBtn) closeBtn.addEventListener('click', () => closeProductModal(false));
        const modal = document.getElementById('productModal');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeProductModal(false);
            });
        }
        document.getElementById('btnOpenStoreHistory')?.addEventListener('click', () => openPurchaseHistoryModal(false));
        renderProductsHome();
        updatePurchaseHistoryBadges();
    } else if (route === 'giveaway.html') {
        renderGiveawaysUser();
    } else if (route === 'earn.html') {
        initEarnPage();
        initTournamentHubPage();
        renderLeaderboard(false);
        updateAllUserUI();
    } else if (route === 'admin.html') {
        initSettingsAndAdminPage();
        setupAppPreferencesToggles();
        if (typeof syncRecorderSettingsSubtitle === 'function') syncRecorderSettingsSubtitle();
        document.getElementById('btnOpenProfileEditor')?.addEventListener('click', () => openProfileEditorModal());
        document.getElementById('btnOpenSettingsHistory')?.addEventListener('click', () => openPurchaseHistoryModal(false));
        syncPaymentGatewayInputs();
        syncKeyStockDropdowns();
        if (isSuperAdmin()) renderAdminData();
        updateAllUserUI();
        updatePurchaseHistoryBadges();
    }
}

async function ensureRouteMounted(route) {
    if (!__azSpaRoutes.includes(route)) return false;
    if (__azMountedRoutes.has(route)) return true;

    if (__azPrefetchPromises.has(route)) {
        return __azPrefetchPromises.get(route);
    }

    const host = getSpaHost();
    if (!host) return false;
    const slot = host.querySelector('.az-spa-view[data-route="' + route + '"]');
    if (!slot) return false;

    const p = (async () => {
        try {
            const res = await fetch('/' + route + '?_v=' + encodeURIComponent(AZ_APP_VERSION) + '&_t=' + Date.now(), {
                cache: 'no-store'
            });
            if (!res.ok) return false;
            const htmlText = await res.text();
            const docParsed = new DOMParser().parseFromString(htmlText, 'text/html');
            const newMain = docParsed.querySelector('main.main-content');
            if (!newMain) return false;

            const prefetchedAdminDash = newMain.querySelector('#adminDashboard');
            if (prefetchedAdminDash && !document.getElementById('adminDashboard')) {
                document.body.appendChild(document.adoptNode(prefetchedAdminDash));
            } else if (prefetchedAdminDash) {
                prefetchedAdminDash.remove();
            }

            const modalIds = ['productModal', 'leaderboardModal', 'refShareSheet', 'loginGateModal', 'tourneyJoinModal', 'tourneyMatchModal', 'tourneyRosterModal'];
            modalIds.forEach((mid) => {
                if (document.getElementById(mid)) return;
                const mEl = docParsed.getElementById(mid);
                if (mEl) document.body.appendChild(document.adoptNode(mEl));
            });

            slot.innerHTML = '';
            slot.appendChild(document.adoptNode(newMain));

            const footerEl = docParsed.querySelector('.legal-footer');
            if (footerEl) {
                slot.appendChild(document.adoptNode(footerEl));
            }

            __azMountedRoutes.add(route);
            initRouteOnce(route);
            return true;
        } catch (err) {
            console.warn('SPA prefetch skipped for ' + route + ':', err);
            return false;
        } finally {
            __azPrefetchPromises.delete(route);
        }
    })();

    __azPrefetchPromises.set(route, p);
    return p;
}

function syncHeaderAndNavForRoute(route) {
    const meta = __azRouteMeta[route] || __azRouteMeta['index.html'];
    document.title = meta.title;

    const titleEl = document.querySelector('.top-header .store-title');
    if (titleEl) titleEl.textContent = meta.header;

    const headerLeft = document.querySelector('.top-header .header-left');
    if (headerLeft) {
        let tick = headerLeft.querySelector('.verified-tick');
        if (!tick && meta.tick) {
            const wrap = document.createElement('div');
            wrap.innerHTML = '<svg class="verified-tick" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Verified"><path d="M12.0 1.4L14.29 3.45L17.3 2.82L18.26 5.74L21.18 6.7L20.55 9.71L22.6 12.0L20.55 14.29L21.18 17.3L18.26 18.26L17.3 21.18L14.29 20.55L12.0 22.6L9.71 20.55L6.7 21.18L5.74 18.26L2.82 17.3L3.45 14.29L1.4 12.0L3.45 9.71L2.82 6.7L5.74 5.74L6.7 2.82L9.71 3.45Z" fill="#1d4ed8"/><path d="M8.3 12.2L10.8 14.7L15.9 9.5" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            tick = wrap.firstElementChild;
            if (tick) headerLeft.appendChild(tick);
        }
        if (tick) tick.classList.toggle('hidden', !meta.tick);
    }

    const socBar = document.getElementById('floatingSocialsContainer');
    if (socBar) {
        socBar.classList.toggle('hidden', !meta.socials);
        socBar.classList.remove('open');
        if (meta.socials && socBar.children.length === 0) renderFloatingSocials();
    }

    let recFab = document.getElementById('floatingRecFab');
    if (!recFab && route === 'earn.html') {
        recFab = document.createElement('button');
        recFab.type = 'button';
        recFab.id = 'floatingRecFab';
        recFab.className = 'rec-floating-fab';
        recFab.setAttribute('aria-label', 'Recorder');
        recFab.innerHTML =
            '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
                '<circle cx="12" cy="12" r="9"></circle>' +
                '<circle cx="12" cy="12" r="4.2" fill="#ff3b6b" stroke="none"></circle>' +
            '</svg>';
        document.body.appendChild(recFab);
    }
    if (recFab) {
        recFab.classList.toggle('hidden', route !== 'earn.html');
    }

    document.querySelectorAll('.bottom-nav .nav-item').forEach((link) => {
        const linkRoute = normalizeSpaRoute(link.getAttribute('href'));
        link.classList.toggle('active', linkRoute === route);
    });
}

async function switchSpaRoute(route, pushHistory = true) {
    if (!__azSpaRoutes.includes(route)) {
        window.location.href = route;
        return;
    }

    const host = getSpaHost();
    if (!host) {
        window.location.href = '/' + route;
        return;
    }

    const targetIdx = __azSpaRoutes.indexOf(route);
    if (targetIdx === -1) return;

    if (isEditableElement(document.activeElement)) {
        try { document.activeElement.blur(); } catch (e) {}
    }

    const notifDd = document.getElementById('notifDropdown');
    if (notifDd) notifDd.classList.add('hidden');

    if (route === __azCurrentSpaRoute) {
        const activeView = host.querySelector('.az-spa-view[data-route="' + route + '"]');
        if (activeView) activeView.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }

    if (!__azMountedRoutes.has(route)) {
        ensureRouteMounted(route);
    }

    __azCurrentSpaRoute = route;
    syncHeaderAndNavForRoute(route);

    if (pushHistory) {
        const newUrl = route === 'index.html' ? '/' : '/' + route;
        try { history.pushState({ spaRoute: route }, '', newUrl); } catch (e) {}
    }

    applySpaTransform(targetIdx, false);
    onSpaRouteSettled(route);
}

window.switchSpaRoute = switchSpaRoute;

function initInstantSpaRouter() {
    const detected = normalizeSpaRoute(window.location.pathname);
    if (!detected) return;
    __azCurrentSpaRoute = detected;
    getSpaHost();
    syncHeaderAndNavForRoute(__azCurrentSpaRoute);
    initRouteOnce(__azCurrentSpaRoute);

    document.addEventListener('click', (e) => {
        let link = e.target.closest('.bottom-nav a.nav-item, .notif-list a.notif-item');
        if (!link) {
            const navBar = e.target.closest('.bottom-nav');
            if (navBar) {
                const items = Array.from(navBar.querySelectorAll('a.nav-item'));
                if (items.length > 0) {
                    const tapX = Number.isFinite(e.clientX) ? e.clientX : 0;
                    let closest = items[0];
                    let minDist = Infinity;
                    items.forEach((it) => {
                        const rect = it.getBoundingClientRect();
                        const centerX = rect.left + (rect.width / 2);
                        const dist = Math.abs(tapX - centerX);
                        if (dist < minDist) {
                            minDist = dist;
                            closest = it;
                        }
                    });
                    link = closest;
                }
            }
        }
        if (!link) return;
        const targetRoute = normalizeSpaRoute(link.getAttribute('href'));
        if (!targetRoute) return;
        e.preventDefault();
        switchSpaRoute(targetRoute, true);
    });

    const prefetchAll = () => {
        __azSpaRoutes.forEach((r) => {
            if (r !== __azCurrentSpaRoute) ensureRouteMounted(r);
        });
    };
    setTimeout(prefetchAll, 80);
}

let __azCheckingUpdate = false;

async function checkLiveAppUpdate() {
    if (__azCheckingUpdate || !navigator.onLine) return;
    __azCheckingUpdate = true;
    try {
        const res = await fetch('/version.json?_t=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        const liveVer = data && data.v ? String(data.v).trim() : '';
        if (liveVer && liveVer !== AZ_APP_VERSION) {
            if (sessionStorage.getItem('az_reloaded_ver') === liveVer) return;
            sessionStorage.setItem('az_reloaded_ver', liveVer);
            if ('caches' in window) {
                const keys = await caches.keys().catch(() => []);
                await Promise.all(keys.map((k) => caches.delete(k))).catch(() => {});
            }
            window.location.reload();
        }
    } catch (e) {
    } finally {
        __azCheckingUpdate = false;
    }
}

function registerAppServiceWorker() {
    if (isNativeAndroidApp()) return;
    if ('caches' in window) {
        caches.keys()
            .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            .catch(() => {});
    }

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js?v=' + encodeURIComponent(AZ_APP_VERSION), {
            updateViaCache: 'none'
        }).then((reg) => {
            reg.update().catch(() => {});
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden) {
                    reg.update().catch(() => {});
                    checkLiveAppUpdate();
                }
            });
        }).catch(() => {});
    } else {
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) checkLiveAppUpdate();
        });
    }

    window.addEventListener('focus', () => checkLiveAppUpdate());
    setTimeout(() => checkLiveAppUpdate(), 1200);
}

// =========================================================================
// PAGE LOAD LOGIC (Executes on Every Page)
// =========================================================================
let __azMainAppBooted = false;
function __azRunMainAppBoot() {
    if (__azMainAppBooted) return;
    __azMainAppBooted = true;
    try {
    initSecurityShield();
    initNativeAppFeel();
    initThemeAndReferralCapture();
    initOnlineGuard();
    registerAppServiceWorker();
    // Non-blocking startup: server time is fetched only on demand
    hydrateCachedState();

    if (window.location.hash === '#modal_open') {
        history.replaceState(null, null, window.location.pathname);
    }

    setupNotificationBell();
    initNotificationPrompt();
    setupHeaderProfileButton();
    checkUrlCopyKeyParam();
    initInstantSpaRouter();

    if (window.location.hash === '#history_open') {
        openPurchaseHistoryModal(true);
    }

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeProductModal(false);
    });

    // Listen to Global Firebase Auth State Across All Pages
    onAuthStateChanged(auth, async (user) => {
    if (!user) {
        currentUserProfile = null;
        localStorage.removeItem('az_cache_user_profile');
    } else if (currentUserProfile && currentUserProfile.uid && currentUserProfile.uid !== user.uid) {
        currentUserProfile = null;
        localStorage.removeItem('az_cache_user_profile');
    }
    setTimeout(() => { if (typeof renderTournamentHub === 'function') renderTournamentHub(); }, 0);
        isAuthResolved = true;
        startUsersListener(isSuperAdmin(user));
        if (user) {
            await ensureUserProfileInFirestore(user);
            startUserAndAdminKeyListeners(user);
            const gateModal = document.getElementById('loginGateModal');
            if (gateModal) gateModal.classList.add('hidden');
        } else {
            currentUserProfile = null;
            localStorage.removeItem('az_cache_user_profile');
            syncHeaderInstantCache(null, false);
            if (userProfileUnsubscribe) {
                userProfileUnsubscribe();
                userProfileUnsubscribe = null;
            }
            stopUserAndAdminKeyListeners();
        }
        updateAllUserUI();
    });

    loadDataFromFirestore();

    } catch (bootErr) {
        console.error('AZ Arena boot error:', bootErr);
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(__azRunMainAppBoot, 0));
} else {
    setTimeout(__azRunMainAppBoot, 0);
}

// =========================================================================
// APP PREFERENCES TOGGLES (DARK/LIGHT MODE & PUSH NOTIFICATIONS)
// =========================================================================
function setupAppPreferencesToggles() {
    const themeSwitch = document.getElementById('toggleThemeSwitch');
    const pushSwitch = document.getElementById('togglePushSwitch');

    if (themeSwitch) {
        themeSwitch.checked = document.body.classList.contains('light-mode');
        themeSwitch.addEventListener('change', () => {
            if (themeSwitch.checked) {
                document.body.classList.add('light-mode');
                document.documentElement.classList.add('light-mode');
                localStorage.setItem('az_theme_mode', 'light');
            } else {
                document.body.classList.remove('light-mode');
                document.documentElement.classList.remove('light-mode');
                localStorage.setItem('az_theme_mode', 'dark');
            }
        });
    }

    // Color Theme Drawer Toggle & Horizontal Swatches
    const drawerTrigger = document.getElementById('btnTogglePaletteDrawer');
    const drawerBody = document.getElementById('colorPaletteDrawer');
    if (drawerTrigger && drawerBody) {
        drawerTrigger.addEventListener('click', () => {
            const isOpen = drawerBody.classList.toggle('open');
            drawerTrigger.setAttribute('aria-expanded', String(isOpen));
        });
    }

    document.querySelectorAll('.theme-swatch-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            applyColorTheme(btn.dataset.accent || 'blue', true);
        });
    });
    applyColorTheme(localStorage.getItem('az_color_theme') || 'blue', false);

    // Owner-Only Admin Panel Open/Close Button inside Settings
    const toggleAdminBtn = document.getElementById('btnToggleAdminConsole');
    const closeAdminBtn = document.getElementById('btnCloseAdminConsole');

    if (toggleAdminBtn) {
        toggleAdminBtn.addEventListener('click', () => {
            if (!isSuperAdmin(auth.currentUser)) return;
            openAdminPanelModal(false);
        });
    }

    if (closeAdminBtn) {
        closeAdminBtn.addEventListener('click', () => {
            closeAdminPanelModal(false);
        });
    }

    // Tap Settings Profile Strip -> View own Carrom-Style Profile Popup
    const profileTap = document.getElementById('settingsProfileTap');
    if (profileTap) {
        profileTap.addEventListener('click', () => {
            if (!currentUserProfile) return;
            openPlayerProfilePopup(currentUserProfile, getMyLiveRank() || 1);
        });
    }

    if (pushSwitch) {
        if (isNativeAndroidApp()) {
            const osAllowed = Boolean(window.AZAndroidBridge.hasPermission && window.AZAndroidBridge.hasPermission());
            pushSwitch.checked = isPushAlertsEnabled() && osAllowed;
            pushSwitch.addEventListener('change', () => {
                if (pushSwitch.checked) {
                    localStorage.setItem('az_push_enabled', '1');
                    if (window.AZAndroidBridge.requestPermission) {
                        window.AZAndroidBridge.requestPermission();
                    }
                } else {
                    localStorage.setItem('az_push_enabled', '0');
                }
            });
        } else {
            const webPerm = ('Notification' in window && Notification.permission === 'granted');
            pushSwitch.checked = isPushAlertsEnabled() && webPerm;
            pushSwitch.addEventListener('change', async () => {
                if (!pushSwitch.checked) {
                    localStorage.setItem('az_push_enabled', '0');
                    return;
                }
                if (!('Notification' in window)) {
                    showCustomAlert("Notifications not supported on this browser.");
                    pushSwitch.checked = false;
                    localStorage.setItem('az_push_enabled', '0');
                    return;
                }
                const perm = await Notification.requestPermission();
                const ok = (perm === 'granted');
                pushSwitch.checked = ok;
                localStorage.setItem('az_push_enabled', ok ? '1' : '0');
            });
        }
    }

    // Sound Toggle + Connected Collapsible Volume & Tap Preset Drawer
    const soundSwitch = document.getElementById('toggleSoundSwitch');
    const soundTrigger = document.getElementById('btnToggleSoundDrawer');
    const soundDrawer = document.getElementById('soundSettingsDrawer');
    const volSlider = document.getElementById('soundVolumeSlider');
    const volPct = document.getElementById('soundVolPct');
    const presetTrack = document.getElementById('soundPresetTrack');

    if (soundTrigger && soundDrawer) {
        soundTrigger.addEventListener('click', () => {
            const isOpen = soundDrawer.classList.toggle('open');
            soundTrigger.setAttribute('aria-expanded', String(isOpen));
        });
    }
    if (soundSwitch) {
        soundSwitch.checked = !isAzSoundMuted();
        soundSwitch.addEventListener('change', () => {
            const muted = !soundSwitch.checked;
            localStorage.setItem('az_sound_muted', muted ? '1' : '0');
            if (soundDrawer && soundTrigger) {
                soundDrawer.classList.toggle('open', !muted);
                soundTrigger.setAttribute('aria-expanded', String(!muted));
            }
            if (typeof syncSoundSettingsUI === 'function') syncSoundSettingsUI();
            if (!muted && typeof window.azPlaySound === 'function') window.azPlaySound('tap');
        });
    }
    if (volSlider) {
        const curVol = Math.round(getAzSoundVolume() * 100);
        volSlider.value = String(curVol);
        if (volPct) volPct.textContent = curVol + '%';
        volSlider.addEventListener('input', () => {
            const v = Math.max(10, Math.min(100, Number(volSlider.value) || 70));
            localStorage.setItem('az_sound_vol', String(v / 100));
            if (volPct) volPct.textContent = v + '%';
            if (typeof syncSoundSettingsUI === 'function') syncSoundSettingsUI();
        });
        volSlider.addEventListener('change', () => {
            if (typeof window.azPlaySound === 'function') window.azPlaySound('tap');
        });
        volSlider.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        volSlider.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
    }
    if (presetTrack) {
        presetTrack.querySelectorAll('.sound-preset-chip').forEach((chip) => {
            chip.addEventListener('click', () => {
                const p = chip.dataset.preset || 'pop';
                localStorage.setItem('az_sound_preset', p);
                if (typeof syncSoundSettingsUI === 'function') syncSoundSettingsUI();
                if (typeof window.azPlaySound === 'function') window.azPlaySound('tap');
            });
        });
    }
    const iconAnimSwitch = document.getElementById('toggleIconAnimSwitch');
    if (iconAnimSwitch) {
        iconAnimSwitch.checked = (localStorage.getItem('az_icon_anim') !== '0');
        iconAnimSwitch.addEventListener('change', () => {
            const enabled = iconAnimSwitch.checked;
            localStorage.setItem('az_icon_anim', enabled ? '1' : '0');
            document.documentElement.classList.toggle('az-no-icon-anim', !enabled);
            if (enabled && typeof window.azPlaySound === 'function') window.azPlaySound('tap');
        });
    }
    if (typeof syncSoundSettingsUI === 'function') syncSoundSettingsUI();
}

// =========================================================================
// EARN PAGE LOGIC: 15S ANTI-AUTO-CLICKER AD, REWARDS & LEADERBOARD
// =========================================================================
function initEarnPage() {
    const btnWatchAd = document.getElementById('btnWatchAd');
    const btnCopyRefEarn = document.getElementById('btnCopyRefEarn');
    const btnOpenLeaderboard = document.getElementById('btnOpenLeaderboard');
    const earnToast = document.getElementById('earnStatusToast');
    const loginGateModal = document.getElementById('loginGateModal');
    const closeLoginGate = document.getElementById('closeLoginGate');
    const gateGoogleBtn = document.getElementById('gateGoogleSignInBtn');
    const closeRewardClaimModal = document.getElementById('closeRewardClaimModal');

    const refShareSheet = document.getElementById('refShareSheet');
    const refSharePreview = document.getElementById('refSharePreview');
    const btnShareWhatsApp = document.getElementById('btnShareWhatsApp');
    const btnShareTelegram = document.getElementById('btnShareTelegram');
    const btnShareCopyLink = document.getElementById('btnShareCopyLink');
    const btnCloseRefShare = document.getElementById('btnCloseRefShare');

    if (closeLoginGate && loginGateModal) {
        closeLoginGate.addEventListener('click', () => loginGateModal.classList.add('hidden'));
    }
    if (closeRewardClaimModal) {
        closeRewardClaimModal.addEventListener('click', () => {
            document.getElementById('rewardClaimModal').classList.add('hidden');
        });
    }

    if (gateGoogleBtn) {
        gateGoogleBtn.addEventListener('click', async () => {
            try {
                await signInWithGoogleSmart(azCreateGoogleProvider());
            } catch (err) {
                console.error("Google sign-in error:", err);
            }
        });
    }

    const buildShareMessage = (url) => {
        const name = (currentUserProfile && currentUserProfile.name) ? currentUserProfile.name : 'Your friend';
        const arenaUrl = url.replace('/?ref=', '/earn.html?ref=');
        return '🏆 ' + name + ' invited you to AZ Carrom Arena!\n\n⚔️ Join live Carrom Tournaments with automated knockout brackets, Fair-Play protection & exciting prizes!\n\n👉 ' + arenaUrl;
    };

    const showEarnToast = (msg) => {
        if (!earnToast) return;
        earnToast.textContent = msg;
        earnToast.classList.remove('hidden');
        setTimeout(() => earnToast.classList.add('hidden'), 3500);
    };

    if (btnCopyRefEarn) {
        btnCopyRefEarn.addEventListener('click', () => {
            if (!auth.currentUser || !currentUserProfile) {
                if (loginGateModal) loginGateModal.classList.remove('hidden');
                return;
            }
            const url = getReferralUrlForCurrentUser();
            if (refShareSheet) {
                if (refSharePreview) refSharePreview.textContent = buildShareMessage(url);
                refShareSheet.classList.remove('hidden');
            } else {
                navigator.clipboard.writeText(url).catch(() => {});
                showEarnToast('✅ Referral link copied!');
            }
        });
    }

    if (btnCloseRefShare && refShareSheet) {
        btnCloseRefShare.addEventListener('click', () => refShareSheet.classList.add('hidden'));
        refShareSheet.addEventListener('click', (e) => {
            if (e.target === refShareSheet) refShareSheet.classList.add('hidden');
        });
    }

    if (btnShareWhatsApp) {
        btnShareWhatsApp.addEventListener('click', () => {
            const url = getReferralUrlForCurrentUser();
            const text = buildShareMessage(url);
            window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
            if (refShareSheet) refShareSheet.classList.add('hidden');
        });
    }

    if (btnShareTelegram) {
        btnShareTelegram.addEventListener('click', () => {
            const url = getReferralUrlForCurrentUser();
            const arenaUrl = url.replace('/?ref=', '/earn.html?ref=');
            const shortText = '🏆 Join AZ Carrom Arena! Play live Carrom Tournaments with automated knockout brackets & exciting prizes!';
            window.open('https://t.me/share/url?url=' + encodeURIComponent(arenaUrl) + '&text=' + encodeURIComponent(shortText), '_blank');
            if (refShareSheet) refShareSheet.classList.add('hidden');
        });
    }

    if (btnShareCopyLink) {
        btnShareCopyLink.addEventListener('click', () => {
            const url = getReferralUrlForCurrentUser();
            const text = buildShareMessage(url);
            navigator.clipboard.writeText(text).catch(() => navigator.clipboard.writeText(url).catch(() => {}));
            if (refShareSheet) refShareSheet.classList.add('hidden');
            showEarnToast('✅ Invite message & link copied!');
        });
    }

    if (btnOpenLeaderboard) {
        btnOpenLeaderboard.addEventListener('click', () => {
            openLeaderboardModal();
        });
    }

    const closeLbBtn = document.getElementById('closeLeaderboardModal');
    if (closeLbBtn) {
        closeLbBtn.addEventListener('click', () => closeLeaderboardModal(false));
    }

    if (window.location.hash === '#leaderboard_open') {
        openLeaderboardModal(true);
    }

    if (btnWatchAd) {
        btnWatchAd.addEventListener('click', () => {
            triggerWatchAdFlow(null);
        });
    }

    setupAdAntiAutoClickerListeners();
}

// =========================================================================
// DYNAMIC SOCIAL BAR INJECTOR (EARN & DROPS ONLY) & ROTATION COUNTER
// =========================================================================
let __azSocialBarInjected = false;
let activeSmartlinkVisHandler = null;
let activeSmartlinkBlurHandler = null;
let activeSmartlinkFocusHandler = null;

function injectSocialBarIfAllowed() {
    return; // Legacy ad social bar disabled
    const isEarnPage = (__azCurrentSpaRoute === 'earn.html');
    const isGiveawayPage = (__azCurrentSpaRoute === 'giveaway.html');
    if (!isEarnPage && !isGiveawayPage) return;

    if (!storeSettings.socialBarEnabled) return;
    const rawScript = String(storeSettings.socialBarScript || '').trim();
    if (!rawScript) return;

    __azSocialBarInjected = true;
    const normalized = rawScript
        .replace(/src\s*=\s*"\/\//gi, 'src="https://')
        .replace(/src\s*=\s*'\/\//gi, "src='https://");

    try {
        if (normalized.includes('<')) {
            const temp = document.createElement('div');
            temp.innerHTML = normalized;
            const scripts = Array.from(temp.querySelectorAll('script'));
            scripts.forEach((sourceScript) => {
                const liveScript = document.createElement('script');
                Array.from(sourceScript.attributes).forEach((attr) => {
                    liveScript.setAttribute(attr.name, attr.value);
                });
                if (!sourceScript.hasAttribute('src')) {
                    liveScript.textContent = sourceScript.textContent;
                }
                document.body.appendChild(liveScript);
            });
        } else if (/^https?:\/\//i.test(normalized)) {
            const liveScript = document.createElement('script');
            liveScript.src = normalized;
            liveScript.async = true;
            document.body.appendChild(liveScript);
        }
    } catch (err) {
        console.warn('Social Bar injection warning:', err);
    }
}

function updateAdRotationCountUI() {
    const textarea = document.getElementById('setAdScriptCode');
    const badge = document.getElementById('adRotationCountBadge');
    if (!textarea || !badge) return;

    const chunks = String(textarea.value || '')
        .split(/\r?\n\s*-{3,}\s*\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

    if (chunks.length === 0) {
        badge.textContent = '0 Units Active in Rotation';
        badge.classList.remove('has-units');
        return;
    }

    let banners = 0;
    let smartlinks = 0;
    chunks.forEach((chunk) => {
        if (chunk.includes('<')) banners += 1;
        else if (/^https?:\/\//i.test(chunk)) smartlinks += 1;
    });

    const parts = [];
    if (banners > 0) parts.push(banners + ' Banner');
    if (smartlinks > 0) parts.push(smartlinks + ' Smartlink');
    const detail = parts.length > 0 ? ' (' + parts.join(', ') + ')' : '';
    badge.textContent = chunks.length + (chunks.length === 1 ? ' Unit' : ' Units') + ' Active in Rotation' + detail;
    badge.classList.add('has-units');
}

// CUSTOM NEUMORPHIC POPUP ENGINE (COOLDOWN, ALERT & DELETE CONFIRM)
// =========================================================================
let activeCooldownModalTimer = null;

function ensureCustomDialogModal() {
    let overlay = document.getElementById('azCustomDialogOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azCustomDialogOverlay';
        overlay.className = 'modal az-dialog-overlay hidden';
        overlay.innerHTML = '<div id="azCustomDialogBox" class="modal-content glass-panel az-dialog-box"></div>';
        document.body.appendChild(overlay);
    }
    return overlay;
}

function closeCustomDialogModal() {
    if (activeCooldownModalTimer) {
        clearInterval(activeCooldownModalTimer);
        activeCooldownModalTimer = null;
    }
    const overlay = document.getElementById('azCustomDialogOverlay');
    if (overlay) overlay.classList.add('hidden');
}

function showCustomAlert(input) {
    const opts = typeof input === 'string'
        ? { icon: 'ℹ️', title: 'Notice', message: input, btnText: 'OK' }
        : {
            icon: input.icon || 'ℹ️',
            title: input.title || 'Notice',
            message: input.message || '',
            btnText: input.btnText || 'OK'
        };

    const overlay = ensureCustomDialogModal();
    const box = document.getElementById('azCustomDialogBox');
    closeCustomDialogModal();

    box.innerHTML = `
        <div class="az-dialog-icon">${opts.icon}</div>
        <h3 class="distinct-title az-dialog-title">${escapeHtml(opts.title)}</h3>
        <p class="az-dialog-msg">${escapeHtml(opts.message)}</p>
        <div class="az-dialog-actions">
            <button type="button" id="azDialogOkBtn" class="cyber-btn az-dialog-primary-btn">${escapeHtml(opts.btnText)}</button>
        </div>
    `;

    overlay.classList.remove('hidden');
    const okBtn = document.getElementById('azDialogOkBtn');
    const closeHandler = () => closeCustomDialogModal();
    if (okBtn) okBtn.addEventListener('click', closeHandler);
    overlay.onclick = (e) => {
        if (e.target === overlay) closeHandler();
    };
}

function showCustomConfirm(input) {
    const opts = typeof input === 'string'
        ? { icon: '🗑️', title: 'Confirm Action', message: input, confirmText: 'Delete', cancelText: 'Cancel', danger: true }
        : {
            icon: input.icon || '🗑️',
            title: input.title || 'Confirm Action',
            message: input.message || '',
            confirmText: input.confirmText || 'Confirm',
            cancelText: input.cancelText || 'Cancel',
            danger: input.danger !== false
        };

    return new Promise((resolve) => {
        const overlay = ensureCustomDialogModal();
        const box = document.getElementById('azCustomDialogBox');
        closeCustomDialogModal();

        box.innerHTML = `
            <div class="az-dialog-icon">${opts.icon}</div>
            <h3 class="distinct-title az-dialog-title">${escapeHtml(opts.title)}</h3>
            <p class="az-dialog-msg">${escapeHtml(opts.message)}</p>
            <div class="az-dialog-actions two-col">
                <button type="button" id="azDialogCancelBtn" class="cyber-btn az-dialog-cancel-btn">${escapeHtml(opts.cancelText)}</button>
                <button type="button" id="azDialogConfirmBtn" class="cyber-btn ${opts.danger ? 'az-dialog-danger-btn' : 'az-dialog-primary-btn'}">${escapeHtml(opts.confirmText)}</button>
            </div>
        `;

        overlay.classList.remove('hidden');

        const finish = (val) => {
            overlay.onclick = null;
            closeCustomDialogModal();
            resolve(val);
        };

        document.getElementById('azDialogCancelBtn')?.addEventListener('click', () => finish(false));
        document.getElementById('azDialogConfirmBtn')?.addEventListener('click', () => finish(true));
        overlay.onclick = (e) => {
            if (e.target === overlay) finish(false);
        };
    });
}

function showCooldownModal(targetUntilMs, rewardItem = null) {
    const overlay = ensureCustomDialogModal();
    const box = document.getElementById('azCustomDialogBox');
    closeCustomDialogModal();

    const totalCooldownSec = Math.max(5, Number(storeSettings.adCooldownSec) || 25);
    const initialLeft = Math.max(0, Math.ceil((targetUntilMs - Date.now()) / 1000));
    const denom = Math.max(totalCooldownSec, initialLeft, 1);

    box.innerHTML = `
        <div class="az-cooldown-ring-wrap">
            <div id="azCooldownTimerText" class="az-cooldown-seconds">${initialLeft}s</div>
        </div>
        <h3 id="azCooldownTitle" class="distinct-title az-dialog-title">Next Ad Cooldown</h3>
        <p id="azCooldownSub" class="az-dialog-msg">Wait for timer to finish.</p>
        <div class="az-cooldown-progress-track">
            <div id="azCooldownProgressFill" class="az-cooldown-progress-fill" style="width: 0%;"></div>
        </div>
        <div class="az-dialog-actions two-col">
            <button type="button" id="azCooldownCancelBtn" class="cyber-btn az-dialog-cancel-btn">Cancel</button>
            <button type="button" id="azCooldownWatchBtn" class="cyber-btn az-dialog-watch-btn" disabled>Wait ${initialLeft}s</button>
        </div>
    `;

    overlay.classList.remove('hidden');

    const timerText = document.getElementById('azCooldownTimerText');
    const titleEl = document.getElementById('azCooldownTitle');
    const subEl = document.getElementById('azCooldownSub');
    const progressFill = document.getElementById('azCooldownProgressFill');
    const cancelBtn = document.getElementById('azCooldownCancelBtn');
    const watchBtn = document.getElementById('azCooldownWatchBtn');

    const updateState = () => {
        const msLeft = targetUntilMs - Date.now();
        const secLeft = Math.max(0, Math.ceil(msLeft / 1000));
        const pct = Math.min(100, Math.max(0, ((denom - Math.max(0, msLeft / 1000)) / denom) * 100));

        if (progressFill) progressFill.style.width = pct.toFixed(1) + '%';

        if (secLeft > 0) {
            if (timerText) timerText.textContent = secLeft + 's';
            if (watchBtn) {
                watchBtn.disabled = true;
                watchBtn.textContent = 'Wait ' + secLeft + 's';
                watchBtn.classList.remove('ready');
            }
        } else {
            if (activeCooldownModalTimer) {
                clearInterval(activeCooldownModalTimer);
                activeCooldownModalTimer = null;
            }
            if (timerText) {
                timerText.textContent = '0s';
                timerText.classList.add('ready');
            }
            if (titleEl) titleEl.textContent = 'Ad Ready!';
            if (subEl) subEl.textContent = 'Ready to watch.';
            if (progressFill) progressFill.style.width = '100%';
            if (watchBtn) {
                watchBtn.disabled = false;
                watchBtn.textContent = '🎬 Watch Ad';
                watchBtn.classList.add('ready');
            }
        }
    };

    updateState();
    activeCooldownModalTimer = setInterval(updateState, 250);

    cancelBtn?.addEventListener('click', () => {
        overlay.onclick = null;
        closeCustomDialogModal();
    });

    watchBtn?.addEventListener('click', () => {
        if (watchBtn.disabled) return;
        overlay.onclick = null;
        closeCustomDialogModal();
        triggerWatchAdFlow(rewardItem);
    });

    overlay.onclick = (e) => {
        if (e.target === overlay) {
            overlay.onclick = null;
            closeCustomDialogModal();
        }
    };
}

// =========================================================================
// ADSTERRA MULTI-SIZE AD ENGINE (CLEAN TIMER + AUTO CLOSE BUTTON)
// =========================================================================
function closeAndCleanupAdModal() {
    if (adCountdownInterval) {
        clearInterval(adCountdownInterval);
        adCountdownInterval = null;
    }
    if (adLoadTimeoutId) {
        clearTimeout(adLoadTimeoutId);
        adLoadTimeoutId = null;
    }
    if (activeAdMessageHandler) {
        window.removeEventListener('message', activeAdMessageHandler);
        activeAdMessageHandler = null;
    }
    if (activeSmartlinkVisHandler) {
        document.removeEventListener('visibilitychange', activeSmartlinkVisHandler);
        activeSmartlinkVisHandler = null;
    }
    if (activeSmartlinkBlurHandler) {
        window.removeEventListener('blur', activeSmartlinkBlurHandler);
        activeSmartlinkBlurHandler = null;
    }
    if (activeSmartlinkFocusHandler) {
        window.removeEventListener('focus', activeSmartlinkFocusHandler);
        activeSmartlinkFocusHandler = null;
    }
    activeAdToken = null;
    isAdCompleted = false;

    const adModal = document.getElementById('adWatchModal');
    const closeBtn = document.getElementById('adCloseBtn');
    const countdownBadge = document.getElementById('adCountdownBadge');
    const abortBtn = document.getElementById('adAbortBtn');
    const mediaStage = document.getElementById('adMediaStage');
    if (mediaStage) mediaStage.innerHTML = '';
    if (closeBtn) closeBtn.className = 'ad-random-close-btn hidden';
    if (countdownBadge) countdownBadge.classList.remove('hidden');
    if (abortBtn) abortBtn.classList.remove('hidden');
    if (adModal) adModal.classList.add('hidden');
}

function getNextRotatedAdScript(rawText) {
    const chunks = String(rawText || '')
        .split(/\r?\n\s*-{3,}\s*\r?\n/)
        .map(s => s.trim())
        .filter(Boolean);
    if (chunks.length === 0) return '';
    if (chunks.length === 1) return chunks[0];
    const idx = Number(localStorage.getItem('az_ad_rotation_idx') || '0') % chunks.length;
    localStorage.setItem('az_ad_rotation_idx', String((idx + 1) % chunks.length));
    return chunks[idx];
}

function detectAdBannerSize(scriptHtml) {
    const str = String(scriptHtml || '');
    const wMatch = str.match(/['"]?width['"]?\s*:\s*(\d+)/i);
    const hMatch = str.match(/['"]?height['"]?\s*:\s*(\d+)/i);
    const width = wMatch ? Math.min(Math.max(Number(wMatch[1]), 120), 728) : 300;
    const height = hMatch ? Math.min(Math.max(Number(hMatch[1]), 50), 600) : 250;
    return { width, height };
}

function normalizeBannerScriptForSrcdoc(scriptHtml) {
    return String(scriptHtml || '')
        .replace(/src\s*=\s*"\/\//gi, 'src="https://')
        .replace(/src\s*=\s*'\/\//gi, "src='https://");
}

function buildAdsterraSrcdoc(normalizedScript, token, originUrl, width, height) {
    const w = Number(width) || 300;
    const h = Number(height) || 250;
    const minW = Math.max(80, Math.floor(w * 0.45));
    const minH = Math.max(30, Math.floor(h * 0.45));
    const closeScriptTag = '<' + '/script>';

    return [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
        '<base href="' + originUrl + '/">',
        '<style>html,body{margin:0;padding:0;width:' + w + 'px;height:' + h + 'px;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;}</style>',
        '<script>',
        'var __azToken = ' + JSON.stringify(token) + ';',
        'var __azSent = false;',
        'var __azBlocked = false;',
        'var __minW = ' + minW + ';',
        'var __minH = ' + minH + ';',
        'function __azNotify(status){ if(__azSent) return; __azSent = true; try{ window.parent.postMessage({ type: "AZ_AD_STATUS", token: __azToken, status: status }, "*"); }catch(e){} }',
        'window.addEventListener("error", function(e){ if(e && e.target && e.target.tagName === "SCRIPT"){ __azBlocked = true; __azNotify("blocked"); } }, true);',
        closeScriptTag,
        '</head>',
        '<body>',
        normalizedScript,
        '<script>',
        '(function(){',
        '  var tries = 0;',
        '  var timer = setInterval(function(){',
        '    if(__azBlocked || __azSent){ clearInterval(timer); return; }',
        '    tries++;',
        '    var adEl = document.querySelector("iframe, img, ins, object, embed, canvas, a");',
        '    if(adEl){',
        '      var r = adEl.getBoundingClientRect();',
        '      var elW = Math.max(r.width, Number(adEl.getAttribute("width") || 0));',
        '      var elH = Math.max(r.height, Number(adEl.getAttribute("height") || 0));',
        '      if(elW >= __minW && elH >= __minH){',
        '        clearInterval(timer);',
        '        setTimeout(function(){ if(!__azBlocked) __azNotify("loaded"); }, 500);',
        '        return;',
        '      }',
        '    }',
        '    if(tries >= 34){ clearInterval(timer); __azNotify("blocked"); }',
        '  }, 300);',
        '})();',
        closeScriptTag,
        '</body>',
        '</html>'
    ].join('\n');
}

async function triggerWatchAdFlow(rewardItem = null) {
    const loginGateModal = document.getElementById('loginGateModal');
    if (!auth.currentUser || !currentUserProfile) {
        if (loginGateModal) loginGateModal.classList.remove('hidden');
        return;
    }

    // 1. Verify Real Server Time (Anti Time-Jump Protection)
    const timeCheck = await verifyServerTimeGuard();
    if (timeCheck.offline) {
        showCustomAlert({
            icon: '📡',
            title: 'Connection Error',
            message: 'Could not verify server time. Please check your internet connection and try again.'
        });
        return;
    }
    if (!timeCheck.ok) {
        recordTimeJumpWarning('Device clock mismatch detected. Please enable Automatic Date & Time in your device settings to earn points.');
        return;
    }

    const serverNow = timeCheck.serverMs;
    const serverToday = getISTDateStrFromMs(serverNow);

    // 2. Check Server-Locked Cooldown (Immune to phone clock changes & cache clear)
    const serverCooldownUntil = Number(currentUserProfile.adCooldownUntilServer || 0);
    if (serverNow < serverCooldownUntil) {
        const remainMs = serverCooldownUntil - serverNow;
        showCooldownModal(Date.now() + remainMs, rewardItem);
        return;
    }

    // 3. Check Server-Locked Daily Ad Limit
    const dailyLimit = Math.max(1, Number(storeSettings.adDailyLimit) || 25);
    const usedToday = (currentUserProfile.dailyAdDate === serverToday) ? (Number(currentUserProfile.dailyAdsWatched) || 0) : 0;
    if (usedToday >= dailyLimit) {
        showCustomAlert({
            icon: '🎯',
            title: 'Daily Limit Reached',
            message: 'Daily limit reached (' + usedToday + '/' + dailyLimit + ' Ads). Please come back tomorrow!'
        });
        return;
    }

    activeAdStartedServerMs = serverNow;
    activeAdRewardItem = rewardItem || null;
    start15SecondAdPopup(activeAdRewardItem);
}

function start15SecondAdPopup(rewardItem = null) {
    closeAndCleanupAdModal();

    const adModal = document.getElementById('adWatchModal');
    const countdownBadge = document.getElementById('adCountdownBadge');
    const abortBtn = document.getElementById('adAbortBtn');
    const closeBtn = document.getElementById('adCloseBtn');
    const sponsorTitle = document.getElementById('adSponsorTitle');
    const mediaStage = document.getElementById('adMediaStage');
    if (!adModal || !countdownBadge || !closeBtn || !mediaStage) return;

    const effectiveAdTitle = (rewardItem && rewardItem.adTitle) ? rewardItem.adTitle : (storeSettings.adTitle || "AZ Carrom VIP Sponsor");
    const rawScriptOrLink = ((rewardItem && rewardItem.adScriptCode) ? rewardItem.adScriptCode : (storeSettings.adScriptCode || "")).trim();
    const selectedCode = getNextRotatedAdScript(rawScriptOrLink);
    const mediaUrl = ((rewardItem && rewardItem.adMediaUrl) ? rewardItem.adMediaUrl : (storeSettings.adMediaUrl || "")).trim();

    adSecondsLeft = 15;
    adScreenTapCount = 0;
    isAdCompleted = false;

    closeBtn.className = 'ad-random-close-btn hidden';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Close ad and claim reward');
    sponsorTitle.textContent = effectiveAdTitle;
    countdownBadge.classList.remove('hidden');
    countdownBadge.textContent = '...';
    if (abortBtn) abortBtn.classList.remove('hidden');

    const revealAutoCloseButton = () => {
        isAdCompleted = true;
        countdownBadge.classList.add('hidden');
        if (abortBtn) abortBtn.classList.add('hidden');

        const positions = ['pos-top-right', 'pos-top-left', 'pos-bottom-right', 'pos-bottom-left'];
        const randomPos = positions[Math.floor(Math.random() * positions.length)];
        closeBtn.className = `ad-random-close-btn ${randomPos}`;
    };

    const startCountdownTimer = () => {
        if (adCountdownInterval) return;
        countdownBadge.classList.remove('hidden');
        countdownBadge.textContent = `${adSecondsLeft}s`;

        adCountdownInterval = setInterval(() => {
            if (document.hidden) {
                countdownBadge.textContent = `⏸ ${adSecondsLeft}s`;
                return;
            }
            adSecondsLeft -= 1;
            if (adSecondsLeft > 0) {
                countdownBadge.textContent = `${adSecondsLeft}s`;
            } else {
                clearInterval(adCountdownInterval);
                adCountdownInterval = null;
                revealAutoCloseButton();
            }
        }, 1000);
    };

    const showAdBlockedError = (message) => {
        if (adCountdownInterval) {
            clearInterval(adCountdownInterval);
            adCountdownInterval = null;
        }
        if (adLoadTimeoutId) {
            clearTimeout(adLoadTimeoutId);
            adLoadTimeoutId = null;
        }
        isAdCompleted = false;
        countdownBadge.classList.add('hidden');
        mediaStage.innerHTML = `
            <div class="ad-error-box">
                <h3>⚠️ Sponsor Ad Not Loaded</h3>
                <p>${escapeHtml(message)}</p>
                <button type="button" id="adErrorCloseBtn" class="cyber-btn az-dialog-danger-btn">Close &amp; Try Again</button>
            </div>
        `;
        const errBtn = document.getElementById('adErrorCloseBtn');
        if (errBtn) errBtn.addEventListener('click', closeAndCleanupAdModal);
    };

    const isVideo = /\.(mp4|webm|ogg)(\?.*)?$/i.test(mediaUrl);
    const isImage = /\.(png|jpe?g|gif|webp|avif|svg|bmp)(\?.*)?$/i.test(mediaUrl) || /^(data:image\/|blob:)/i.test(mediaUrl);
    const smartlinkUrl = /^https?:\/\//i.test(selectedCode)
        ? selectedCode
        : ((!isVideo && !isImage && /^https?:\/\//i.test(mediaUrl)) ? mediaUrl : '');

    if (selectedCode.includes('<')) {
        activeAdToken = 'az_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        const normalizedScript = normalizeBannerScriptForSrcdoc(selectedCode);
        const bannerSize = detectAdBannerSize(normalizedScript);

        const stageInner = document.createElement('div');
        stageInner.className = 'ad-stage-inner';

        const loadingNotice = document.createElement('div');
        loadingNotice.id = 'adLoadingNotice';
        loadingNotice.className = 'ad-loading-notice';
        loadingNotice.innerHTML = '<span class="ad-spinner"></span><span>Loading...</span>';

        const bannerSlot = document.createElement('div');
        bannerSlot.id = 'adNetworkBannerSlot';
        bannerSlot.className = 'ad-banner-slot';
        bannerSlot.style.width = (bannerSize.width + 12) + 'px';
        bannerSlot.style.height = (bannerSize.height + 12) + 'px';
        bannerSlot.style.maxWidth = '100%';

        const iframe = document.createElement('iframe');
        iframe.className = 'ad-banner-sandbox-iframe';
        iframe.width = String(bannerSize.width);
        iframe.height = String(bannerSize.height);
        iframe.style.width = bannerSize.width + 'px';
        iframe.style.height = bannerSize.height + 'px';
        iframe.setAttribute('scrolling', 'no');
        iframe.setAttribute('frameborder', '0');
        iframe.referrerPolicy = 'strict-origin-when-cross-origin';
        iframe.title = 'Sponsor Banner Ad';
        iframe.srcdoc = buildAdsterraSrcdoc(normalizedScript, activeAdToken, window.location.origin, bannerSize.width, bannerSize.height);

        bannerSlot.appendChild(iframe);
        stageInner.appendChild(loadingNotice);
        stageInner.appendChild(bannerSlot);
        mediaStage.replaceChildren(stageInner);

        activeAdMessageHandler = (event) => {
            const data = event && event.data;
            if (!data || data.type !== 'AZ_AD_STATUS' || data.token !== activeAdToken) return;
            if (adLoadTimeoutId) {
                clearTimeout(adLoadTimeoutId);
                adLoadTimeoutId = null;
            }
            if (data.status === 'loaded') {
                const notice = document.getElementById('adLoadingNotice');
                if (notice) notice.classList.add('hidden');
                startCountdownTimer();
            } else {
                showAdBlockedError('AdBlocker, Brave Shields, or Private DNS (AdGuard) blocked the ad. Disable it and try again to earn points.');
            }
        };
        window.addEventListener('message', activeAdMessageHandler);

        adLoadTimeoutId = setTimeout(() => {
            if (!adCountdownInterval && !isAdCompleted) {
                showAdBlockedError('Ad failed to load within 12 seconds. Disable AdBlocker/Private DNS or check your internet connection.');
            }
        }, 12000);

    } else if (smartlinkUrl) {
        // Strict Smartlink Tab-Visit Verification (Counts only time spent on sponsor tab)
        let smartlinkRemainingMs = 15000;
        let smartlinkHasLaunched = false;
        let smartlinkIsAway = false;
        let smartlinkAwayStart = 0;

        countdownBadge.textContent = '15s';
        mediaStage.innerHTML =
            '<div class="glass-panel smartlink-card">' +
                '<div style="font-size: 2.3rem; margin-bottom: 10px;">🚀</div>' +
                '<h3 class="distinct-title" style="font-size: 1.12rem; margin-bottom: 8px;">' + escapeHtml(effectiveAdTitle) + '</h3>' +
                '<div id="smartlinkStatusPill" class="smartlink-status-pill waiting">Open sponsor page &amp; stay for 15s</div>' +
                '<p style="font-size: 0.83rem; color: var(--text-secondary); margin-bottom: 18px; line-height: 1.5;">' +
                    'Timer runs only while you are viewing the sponsor tab. Returning early pauses the countdown.' +
                '</p>' +
                '<a id="adSmartlinkLaunchBtn" href="' + escapeHtml(smartlinkUrl) + '" target="_blank" rel="noopener" class="cyber-btn reward-watch-btn">' +
                    '🔥 Open Sponsor Offer (15s)' +
                '</a>' +
            '</div>';

        const launchBtn = document.getElementById('adSmartlinkLaunchBtn');
        const statusPill = document.getElementById('smartlinkStatusPill');

        const cleanupSmartlinkListeners = () => {
            if (adCountdownInterval) {
                clearInterval(adCountdownInterval);
                adCountdownInterval = null;
            }
            if (activeSmartlinkVisHandler) {
                document.removeEventListener('visibilitychange', activeSmartlinkVisHandler);
                activeSmartlinkVisHandler = null;
            }
            if (activeSmartlinkBlurHandler) {
                window.removeEventListener('blur', activeSmartlinkBlurHandler);
                activeSmartlinkBlurHandler = null;
            }
            if (activeSmartlinkFocusHandler) {
                window.removeEventListener('focus', activeSmartlinkFocusHandler);
                activeSmartlinkFocusHandler = null;
            }
        };

        const completeSmartlinkVisit = () => {
            if (isAdCompleted) return;
            smartlinkRemainingMs = 0;
            smartlinkIsAway = false;
            smartlinkAwayStart = 0;
            cleanupSmartlinkListeners();
            if (statusPill) {
                statusPill.className = 'smartlink-status-pill done';
                statusPill.textContent = '✅ 15s visit verified!';
            }
            if (launchBtn) launchBtn.classList.add('hidden');
            revealAutoCloseButton();
        };

        const markAway = () => {
            if (!smartlinkHasLaunched || isAdCompleted || smartlinkIsAway) return;
            smartlinkIsAway = true;
            smartlinkAwayStart = Date.now();
        };

        const markReturned = () => {
            if (!smartlinkHasLaunched || isAdCompleted) return;
            if (smartlinkIsAway && smartlinkAwayStart > 0) {
                const elapsed = Math.max(0, Date.now() - smartlinkAwayStart);
                smartlinkRemainingMs = Math.max(0, smartlinkRemainingMs - elapsed);
            }
            smartlinkIsAway = false;
            smartlinkAwayStart = 0;

            if (smartlinkRemainingMs <= 0) {
                completeSmartlinkVisit();
            } else {
                const leftSec = Math.ceil(smartlinkRemainingMs / 1000);
                countdownBadge.textContent = '⏸ ' + leftSec + 's';
                if (statusPill) {
                    statusPill.className = 'smartlink-status-pill paused';
                    statusPill.textContent = '⏸ Paused — stay ' + leftSec + 's more on sponsor page';
                }
                if (launchBtn) {
                    launchBtn.textContent = '🔄 Re-open Sponsor Offer (' + leftSec + 's left)';
                }
            }
        };

        activeSmartlinkVisHandler = () => {
            if (document.hidden) markAway();
            else markReturned();
        };
        activeSmartlinkBlurHandler = () => markAway();
        activeSmartlinkFocusHandler = () => {
            if (!document.hidden) markReturned();
        };

        document.addEventListener('visibilitychange', activeSmartlinkVisHandler);
        window.addEventListener('blur', activeSmartlinkBlurHandler);
        window.addEventListener('focus', activeSmartlinkFocusHandler);

        if (launchBtn) {
            launchBtn.addEventListener('click', () => {
                smartlinkHasLaunched = true;
                if (statusPill) {
                    statusPill.className = 'smartlink-status-pill waiting';
                    statusPill.textContent = '⏳ Sponsor tab opened — stay ' + Math.ceil(smartlinkRemainingMs / 1000) + 's';
                }
                if (!adCountdownInterval) {
                    adCountdownInterval = setInterval(() => {
                        if (!smartlinkHasLaunched || isAdCompleted) return;
                        const liveLeftMs = (smartlinkIsAway && smartlinkAwayStart > 0)
                            ? Math.max(0, smartlinkRemainingMs - (Date.now() - smartlinkAwayStart))
                            : Math.max(0, smartlinkRemainingMs);

                        if (liveLeftMs <= 0) {
                            completeSmartlinkVisit();
                        } else if (smartlinkIsAway) {
                            countdownBadge.textContent = Math.ceil(liveLeftMs / 1000) + 's';
                        }
                    }, 250);
                }
            });
        }
    } else if (mediaUrl && isVideo) {
        mediaStage.innerHTML = `
            <div style="max-width: 640px; width: 100%; text-align: center;">
                <video id="inAppAdVideo" src="${escapeHtml(mediaUrl)}" autoplay loop muted playsinline style="width: 100%; max-height: 62vh; border-radius: 16px;"></video>
            </div>
        `;
        startCountdownTimer();
    } else if (mediaUrl && isImage) {
        mediaStage.innerHTML = `
            <div style="max-width: 540px; width: 100%; text-align: center;">
                <img src="${escapeHtml(mediaUrl)}" alt="Sponsor Ad" style="width: 100%; max-height: 60vh; object-fit: contain; border-radius: 16px;">
            </div>
        `;
        startCountdownTimer();
    } else {
        showAdBlockedError('No Adsterra script configured in Admin Panel yet.');
    }

    adModal.classList.remove('hidden');
}

function setupAdAntiAutoClickerListeners() {
    const adTouchArea = document.getElementById('adTouchArea');
    const closeBtn = document.getElementById('adCloseBtn');
    const abortBtn = document.getElementById('adAbortBtn');
    const adModal = document.getElementById('adWatchModal');
    const earnToast = document.getElementById('earnStatusToast');
    if (!adTouchArea || !closeBtn || !adModal) return;

    if (abortBtn) {
        abortBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAndCleanupAdModal();
        });
    }

    adTouchArea.addEventListener('click', async (e) => {
        if (
            e.target === closeBtn ||
            e.target === abortBtn ||
            e.target.closest('a') ||
            e.target.closest('#adNetworkBannerSlot') ||
            e.target.closest('.ad-error-box')
        ) return;

        if (!isAdCompleted && adCountdownInterval) {
            adScreenTapCount += 1;
            if (adScreenTapCount > 2) {
                closeAndCleanupAdModal();
                if (auth.currentUser) {
                    await updateDoc(doc(db, "users", auth.currentUser.uid), {
                        suspiciousClicks: increment(1)
                    }).catch(() => {});
                }
                showCustomAlert({
                    icon: '⚠️',
                    title: 'Auto-Clicker Detected',
                    message: 'Rapid tapping detected while watching the ad. Ad cancelled.'
                });
            }
        }
    });

    closeBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!e.isTrusted || !isAdCompleted) {
            showCustomAlert({
                icon: '⚠️',
                title: 'Security Alert',
                message: 'Untrusted synthetic click detected.'
            });
            return;
        }

        const ptsReward = Number((activeAdRewardItem && activeAdRewardItem.adPoints) || storeSettings.adPoints) || 10;
        const cooldownSec = Math.max(5, Number(storeSettings.adCooldownSec) || 25);
        const dailyLimit = Math.max(1, Number(storeSettings.adDailyLimit) || 25);
        const startedAtServer = activeAdStartedServerMs;

        closeAndCleanupAdModal();

        // Re-verify real server time right before crediting points (Anti Time-Jump)
        const verifyEnd = await verifyServerTimeGuard();
        if (verifyEnd.offline) {
            showCustomAlert({
                icon: '📡',
                title: 'Verification Failed',
                message: 'Points could not be credited due to a network error. Please try again.'
            });
            return;
        }

        const realElapsedMs = startedAtServer > 0 ? (verifyEnd.serverMs - startedAtServer) : 15000;
        if (!verifyEnd.ok || realElapsedMs < 12000) {
            recordTimeJumpWarning('Time Jump detected! No points were awarded for this ad. Please set your device clock to automatic.');
            return;
        }

        const serverNow = verifyEnd.serverMs;
        const serverToday = getISTDateStrFromMs(serverNow);
        const isSameDay = Boolean(currentUserProfile && currentUserProfile.dailyAdDate === serverToday);
        const usedToday = isSameDay ? (Number(currentUserProfile.dailyAdsWatched) || 0) : 0;

        if (usedToday >= dailyLimit || serverNow < Number((currentUserProfile && currentUserProfile.adCooldownUntilServer) || 0)) {
            recordTimeJumpWarning('Daily limit or cooldown bypass attempt detected. No points were awarded.');
            return;
        }

        const nextServerCooldown = serverNow + (cooldownSec * 1000);
        adCooldownUntil = Date.now() + (cooldownSec * 1000);
        localStorage.setItem('az_ad_cooldown_until', String(adCooldownUntil));

        if (auth.currentUser) {
            try {
                await updateDoc(doc(db, "users", auth.currentUser.uid), {
                    points: increment(ptsReward),
                    adsWatched: increment(1),
                    dailyAdDate: serverToday,
                    dailyAdsWatched: isSameDay ? increment(1) : 1,
                    adCooldownUntilServer: nextServerCooldown
                });
                if (earnToast) {
                    earnToast.textContent = '🎉 +' + ptsReward + ' Points added!';
                    earnToast.classList.remove('hidden');
                    setTimeout(() => earnToast.classList.add('hidden'), 3200);
                }
            } catch (err) {
                console.error("Error crediting ad points:", err);
            }
        }
    });
}

function renderEarnRewards() {
    const list = document.getElementById('earnRewardsList');
    if (!list) return;
    list.innerHTML = '';

    if (rewards.length === 0) {
        list.innerHTML =
            '<div class="glass-panel" style="padding: 28px 18px; text-align: center; border-radius: 18px;">' +
                '<p style="color: var(--title-accent); font-weight: 700; font-size: 0.94rem;">No Rewards</p>' +
            '</div>';
        return;
    }

    const userPoints = (currentUserProfile && currentUserProfile.points) ? Number(currentUserProfile.points) : 0;
    const claimedList = (currentUserProfile && Array.isArray(currentUserProfile.claimedRewards)) ? currentUserProfile.claimedRewards : [];

    rewards.forEach(rew => {
        const cost = Number(rew.pointsCost) || 100;
        const perAdPts = Number(rew.adPoints || storeSettings.adPoints) || 10;
        const isAlreadyClaimed = claimedList.includes(rew.id);
        const canUnlock = isAlreadyClaimed || (userPoints >= cost);
        const progressPct = isAlreadyClaimed ? 100 : Math.min(100, Math.floor((userPoints / cost) * 100));
        const newTag = isItemNew(rew.createdAt) ? '<span class="ecc-new-tag">NEW</span>' : '';

        const card = document.createElement('div');
        card.className = 'earn-compact-card' + (canUnlock ? ' unlocked' : '');
        card.innerHTML =
            '<div class="ecc-top-row">' +
                '<img src="' + escapeHtml(rew.img || 'images/Logo.png') + '" class="ecc-thumb" alt="' + escapeHtml(rew.title) + '" onerror="this.src=\'https://placehold.co/96x96/0d1428/00f3ff?text=VIP\'">' +
                '<div class="ecc-info">' +
                    '<div class="ecc-title-row">' +
                        ((() => { const rc = getSafeNameColor(rew.titleColor); return '<h3 class="ecc-title' + (rc ? ' has-custom-color' : '') + '"' + (rc ? ' style="--prod-name-color:' + rc + ';"' : '') + '>' + escapeHtml(rew.title) + '</h3>'; })()) +
                        newTag +
                    '</div>' +
                    '<div class="ecc-meta-row">' +
                        '<span class="ecc-cost">💎 ' + cost + '</span>' +
                        '<span class="ecc-pct ' + (canUnlock ? 'ready' : '') + '">' + (isAlreadyClaimed ? 'Claimed ✓' : progressPct + '%') + '</span>' +
                    '</div>' +
                    '<div class="ecc-bar-track"><div class="ecc-bar-fill" style="width:' + progressPct + '%;"></div></div>' +
                '</div>' +
            '</div>' +
            '<div class="ecc-bottom-row">' +
                '<span class="ecc-sub-count">' + (isAlreadyClaimed ? 'Unlocked' : (userPoints + ' / ' + cost + ' Pts')) + '</span>' +
                '<button type="button" class="cyber-btn ecc-action-btn ' + (canUnlock ? 'claim-ready' : 'watch-ad') + '">' +
                    (canUnlock ? '🔓 Claim' : '▶ Watch +' + perAdPts) +
                '</button>' +
            '</div>';

        const btn = card.querySelector('.ecc-action-btn');
        btn.addEventListener('click', () => {
            if (canUnlock) {
                handleRewardClaimClick(rew, canUnlock, isAlreadyClaimed);
            } else {
                triggerWatchAdFlow(rew);
            }
        });
        list.appendChild(card);
    });
}

async function handleRewardClaimClick(rew, canUnlock, isAlreadyClaimed) {
    const loginGateModal = document.getElementById('loginGateModal');
    if (!auth.currentUser || !currentUserProfile) {
        if (loginGateModal) loginGateModal.classList.remove('hidden');
        return;
    }

    const cost = Number(rew.pointsCost) || 100;

    if (!canUnlock) {
        triggerWatchAdFlow(rew);
        return;
    }

    // Reset points to 0 on Claim while keeping user visible on Leaderboard
    if (!isAlreadyClaimed) {
        try {
            const updatedClaimed = [...(currentUserProfile.claimedRewards || []), rew.id];

            await updateDoc(doc(db, "users", auth.currentUser.uid), {
                points: 0,
                claimedRewards: updatedClaimed,
                totalClaims: increment(1),
                lastClaimedAt: Date.now()
            });

            triggerEmailWebhook({
                type: "REWARD_CLAIMED",
                noReply: true,
                userName: currentUserProfile.name,
                username: currentUserProfile.username,
                userEmail: currentUserProfile.email,
                rewardTitle: rew.title,
                pointsSpent: cost,
                remainingPoints: 0,
                adsWatched: currentUserProfile.adsWatched || 0,
                referralsCount: currentUserProfile.referralsCount || 0,
                suspiciousClicks: currentUserProfile.suspiciousClicks || 0,
                timeJumpWarnings: currentUserProfile.timeJumpWarnings || 0,
                legitStatus: ((currentUserProfile.suspiciousClicks || 0) === 0 && (currentUserProfile.timeJumpWarnings || 0) === 0) ? "Clean Legit User ✅" : "Flagged Activity ⚠️",
                userSubject: '🎉 Congratulations ' + currentUserProfile.name + '! You Unlocked ' + rew.title,
                userMessage: 'Thank you for using AZ Carrom Store! You unlocked "' + rew.title + '". Access link: ' + (rew.secretLink || '') + '. Your leaderboard points have been reset to 0 for the next round.'
            });
        } catch (err) {
            console.error("Error unlocking reward:", err);
            showCustomAlert("Could not unlock reward. Please try again.");
            return;
        }
    }

    const modal = document.getElementById('rewardClaimModal');
    if (!modal) return;

    document.getElementById('claimModalImg').src = rew.img || 'images/Logo.png';
    document.getElementById('claimModalTitle').textContent = rew.title;
    document.getElementById('claimModalDesc').textContent = rew.desc;

    const secretLinkBtn = document.getElementById('btnSecretRewardLink');
    if (secretLinkBtn) {
        secretLinkBtn.href = rew.secretLink || '#';
    }

    const verificationText = 'Hello AZ Carrom Store! I unlocked *' + (rew.title || '').trim() + '* (' + cost + ' Points). Username: *' + currentUserProfile.username + '*, Email: *' + currentUserProfile.email + '*, Ads Watched: *' + (currentUserProfile.adsWatched || 0) + '*.';
    const encodedMsg = encodeURIComponent(verificationText);

    document.getElementById('btnClaimWhatsApp').onclick = () => {
        const cleanPhone = (storeSettings.whatsapp || "").toString().trim().replace(/[^0-9]/g, '');
        window.open('https://api.whatsapp.com/send?phone=' + cleanPhone + '&text=' + encodedMsg, '_blank');
    };

    document.getElementById('btnClaimTelegram').onclick = () => {
        const extractedUsername = extractTelegramUsername(storeSettings.telegram);
        window.open('https://t.me/' + extractedUsername + '?text=' + encodedMsg, '_blank');
    };

    modal.classList.remove('hidden');
}

async function openLeaderboardModal(skipPush = false) {
    let modal = document.getElementById('leaderboardModal');
    if (!modal) {
        await ensureRouteMounted('earn.html');
        modal = document.getElementById('leaderboardModal');
        if (!modal) {
            window.location.href = 'earn.html#leaderboard_open';
            return;
        }
    }
    renderLeaderboard(false);
    document.body.classList.add('modal-open-lock');
    modal.classList.remove('hidden');
    const bodyScroll = modal.querySelector('.fsp-body');
    if (bodyScroll) bodyScroll.scrollTop = 0;

    if (!skipPush && window.location.hash !== '#leaderboard_open') {
        history.pushState({ leaderboardOpen: true }, null, '#leaderboard_open');
    }
}

function closeLeaderboardModal(isFromPopState = false) {
    const modal = document.getElementById('leaderboardModal');
    if (!modal || modal.classList.contains('hidden')) return;

    modal.classList.add('hidden');
    document.body.classList.remove('modal-open-lock');

    if (!isFromPopState && window.location.hash === '#leaderboard_open') {
        history.back();
    }
}

function showRankUpPopup(oldRank, newRank, meUser, overtakenUser) {
    if (__azRankUpShowing) return;
    __azRankUpShowing = true;
    if (typeof window.azPlaySound === 'function') window.azPlaySound('rankup');

    let overlay = document.getElementById('azRankUpOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azRankUpOverlay';
        overlay.className = 'az-rankup-overlay hidden';
        document.body.appendChild(overlay);
    }

    const jumpCount = Math.max(1, oldRank - newRank);
    const myName = escapeHtml((meUser && meUser.name) || 'You');
    const myPts = Number((meUser && meUser.tourneyPoints) || 0);
    const myImg = resolveUserAvatar(meUser);

    const oppName = escapeHtml((overtakenUser && overtakenUser.name) || 'Player #' + newRank);
    const oppPts = Number((overtakenUser && overtakenUser.tourneyPoints) || 0);
    const oppImg = resolveUserAvatar(overtakenUser);

    overlay.innerHTML =
        '<div class="az-rankup-card">' +
            '<button type="button" id="azRankUpCloseBtn" class="az-rankup-close-red" aria-label="Close">✕</button>' +
            '<div class="az-rankup-crown">🏆</div>' +
            '<h3 class="az-rankup-title">Champion Rank Up!</h3>' +
            '<div class="az-rankup-pill">' +
                '<span class="ru-old">#' + oldRank + '</span>' +
                '<span class="ru-arrow">→</span>' +
                '<span class="ru-new">#' + newRank + '</span>' +
                '<span class="ru-delta">▲ +' + jumpCount + '</span>' +
            '</div>' +
            '<div class="az-rankup-stage">' +
                '<div class="ru-row ru-row-down">' +
                    '<div class="ru-row-left">' +
                        '<span class="ru-pos down">#' + (newRank + 1) + ' ▼</span>' +
                        '<img src="' + oppImg + '" class="ru-avatar" alt="" onerror="this.src=\'images/Logo.png\'">' +
                        '<span class="ru-name">' + oppName + '</span>' +
                    '</div>' +
                    '<span class="ru-pts">🏆 ' + oppPts + '</span>' +
                '</div>' +
                '<div class="ru-row ru-row-up">' +
                    '<div class="ru-row-left">' +
                        '<span class="ru-pos up">#' + newRank + ' ▲</span>' +
                        '<img src="' + myImg + '" class="ru-avatar" alt="" onerror="this.src=\'images/Logo.png\'">' +
                        '<span class="ru-name">' + myName + '</span>' +
                    '</div>' +
                    '<span class="ru-pts up">🏆 ' + myPts + '</span>' +
                '</div>' +
            '</div>' +
            '<button type="button" id="azRankUpViewLbBtn" class="cyber-btn az-rankup-lb-btn">🏆 View Champions</button>' +
        '</div>';

    overlay.classList.remove('hidden');

    const closePopup = () => {
        overlay.classList.add('hidden');
        __azRankUpShowing = false;
    };

    document.getElementById('azRankUpCloseBtn')?.addEventListener('click', closePopup);
    document.getElementById('azRankUpViewLbBtn')?.addEventListener('click', () => {
        closePopup();
        openLeaderboardModal();
    });
    overlay.onclick = (e) => {
        if (e.target === overlay) closePopup();
    };
}

/* AZ_STOCK_HISTORY_V13_2_START */
function makeStockKey(idOrName, planStr) {
    return String(idOrName || '').trim().toLowerCase() + '__' + String(planStr || '').trim().toLowerCase();
}

function getPlanStockCount(prod, planStr) {
    if (!prod || !planStr) return 0;
    const byIdKey = makeStockKey(prod.id, planStr);
    if (publicStockMap.counts && typeof publicStockMap.counts[byIdKey] === 'number') {
        return publicStockMap.counts[byIdKey];
    }
    const byNameKey = makeStockKey(prod.name, planStr);
    if (publicStockMap.countsByName && typeof publicStockMap.countsByName[byNameKey] === 'number') {
        return publicStockMap.countsByName[byNameKey];
    }
    return 0;
}

function getProductTotalStock(prod) {
    if (!prod) return 0;
    if (publicStockMap.byProduct && typeof publicStockMap.byProduct[prod.id] === 'number') {
        return publicStockMap.byProduct[prod.id];
    }
    const nameKey = String(prod.name || '').trim().toLowerCase();
    if (publicStockMap.byProductName && typeof publicStockMap.byProductName[nameKey] === 'number') {
        return publicStockMap.byProductName[nameKey];
    }
    return 0;
}

async function syncPublicStockCountsToFirestore(stockList) {
    if (!isSuperAdmin()) return;
    const counts = {};
    const countsByName = {};
    const byProduct = {};
    const byProductName = {};

    (Array.isArray(stockList) ? stockList : []).forEach((k) => {
        if (k.used) return;
        const pid = String(k.productId || '').trim();
        const pname = String(k.productName || '').trim().toLowerCase();
        const plan = String(k.plan || '').trim().toLowerCase();

        if (pid && plan) {
            const k1 = pid.toLowerCase() + '__' + plan;
            counts[k1] = (counts[k1] || 0) + 1;
        }
        if (pname && plan) {
            const k2 = pname + '__' + plan;
            countsByName[k2] = (countsByName[k2] || 0) + 1;
        }
        if (pid) byProduct[pid] = (byProduct[pid] || 0) + 1;
        if (pname) byProductName[pname] = (byProductName[pname] || 0) + 1;
    });

    const payload = { counts, countsByName, byProduct, byProductName };
    const serialized = JSON.stringify(payload);
    if (serialized === __azLastSyncedStockJson) return;
    __azLastSyncedStockJson = serialized;

    publicStockMap = payload;
    saveCache('az_cache_stock', publicStockMap);
    if (document.getElementById('productList')) renderProductsHome();

    try {
        await setDoc(doc(db, "settings", "stockCounts"), {
            ...payload,
            updatedAt: Date.now()
        });
    } catch (err) {
        console.warn('Public stock count sync warning:', err.code || err.message);
    }
}

function getLocalSavedOrders() {
    const arr = loadCache('az_local_orders');
    return Array.isArray(arr) ? arr : [];
}

function getHiddenOrderIdsSet() {
    const localHidden = loadCache('az_hidden_orders');
    const profHidden = (currentUserProfile && Array.isArray(currentUserProfile.hiddenOrderIds))
        ? currentUserProfile.hiddenOrderIds
        : [];
    const set = new Set();
    if (Array.isArray(localHidden)) {
        localHidden.forEach(id => { if (id) set.add(String(id)); });
    }
    profHidden.forEach(id => { if (id) set.add(String(id)); });
    return set;
}

async function deletePurchaseHistoryItem(orderId, docId) {
    const idsToHide = [orderId, docId].map(v => String(v || '').trim()).filter(Boolean);
    if (idsToHide.length === 0) return;

    try {
        const remainingLocal = getLocalSavedOrders().filter((o) => {
            const oKey = String((o && o.orderId) || '').trim();
            const oDoc = String((o && o.id) || '').trim();
            return !idsToHide.includes(oKey) && !idsToHide.includes(oDoc);
        });
        saveCache('az_local_orders', remainingLocal);
    } catch (e) {}

    const hiddenSet = getHiddenOrderIdsSet();
    idsToHide.forEach(id => hiddenSet.add(id));
    const hiddenArr = Array.from(hiddenSet).slice(-200);
    saveCache('az_hidden_orders', hiddenArr);

    if (auth.currentUser) {
        if (currentUserProfile) {
            currentUserProfile = { ...currentUserProfile, hiddenOrderIds: hiddenArr };
            saveCache('az_cache_user_profile', currentUserProfile);
        }
        updateDoc(doc(db, "users", auth.currentUser.uid), {
            hiddenOrderIds: hiddenArr
        }).catch(() => {});
    }

    updatePurchaseHistoryBadges();
    renderPurchaseHistoryModal();
}

async function clearAllPurchaseHistory() {
    const allList = getCombinedUserPurchaseHistory();
    if (allList.length === 0) return;

    const hiddenSet = getHiddenOrderIdsSet();
    allList.forEach((o) => {
        if (o && o.orderId) hiddenSet.add(String(o.orderId).trim());
        if (o && o.id) hiddenSet.add(String(o.id).trim());
    });
    const hiddenArr = Array.from(hiddenSet).slice(-250);
    saveCache('az_local_orders', []);
    saveCache('az_hidden_orders', hiddenArr);

    if (auth.currentUser) {
        if (currentUserProfile) {
            currentUserProfile = { ...currentUserProfile, hiddenOrderIds: hiddenArr };
            saveCache('az_cache_user_profile', currentUserProfile);
        }
        updateDoc(doc(db, "users", auth.currentUser.uid), {
            hiddenOrderIds: hiddenArr
        }).catch(() => {});
    }

    updatePurchaseHistoryBadges();
    renderPurchaseHistoryModal();
}

function saveLocalOrderRecord(orderObj) {
    try {
        const list = getLocalSavedOrders();
        const filtered = list.filter(o => o.orderId !== orderObj.orderId);
        filtered.unshift(orderObj);
        saveCache('az_local_orders', filtered.slice(0, 40));
        updatePurchaseHistoryBadges();
    } catch (e) {}
}

function getCombinedUserPurchaseHistory() {
    const hiddenSet = getHiddenOrderIdsSet();
    const map = new Map();
    getLocalSavedOrders().forEach((o) => {
        if (o && o.orderId) map.set(o.orderId, o);
    });
    myOrders.forEach((o) => {
        const key = o.orderId || o.id;
        if (key) map.set(key, o);
    });
    return Array.from(map.values())
        .filter((o) => {
            const oid = String((o && o.orderId) || '').trim();
            const did = String((o && o.id) || '').trim();
            return (!oid || !hiddenSet.has(oid)) && (!did || !hiddenSet.has(did));
        })
        .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
}

function formatOrderDateTime(ts) {
    if (!ts) return 'Just now';
    try {
        return new Date(Number(ts)).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    } catch (e) {
        return 'Recent';
    }
}

function updatePurchaseHistoryBadges() {
    const total = getCombinedUserPurchaseHistory().length;
    const storeDot = document.getElementById('storeHistoryCount');
    if (storeDot) {
        if (total > 0) {
            storeDot.textContent = total > 99 ? '99+' : String(total);
            storeDot.classList.remove('hidden');
        } else {
            storeDot.classList.add('hidden');
        }
    }
    const settingsSub = document.getElementById('settingsHistorySub');
    if (settingsSub) {
        settingsSub.textContent = total > 0
            ? (total + (total === 1 ? ' order' : ' orders'))
            : 'Orders & keys';
    }
}

function ensurePurchaseHistoryModal() {
    let modal = document.getElementById('azPurchaseHistoryModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'azPurchaseHistoryModal';
    modal.className = 'modal fullscreen-product-view hidden';
    modal.innerHTML =
        '<div class="fsp-shell">' +
            '<div class="fsp-topbar">' +
                '<button type="button" id="closePurchaseHistoryBtn" class="fsp-back-btn" aria-label="Back">' +
                    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                        '<line x1="19" y1="12" x2="5" y2="12"></line>' +
                        '<polyline points="12 19 5 12 12 5"></polyline>' +
                    '</svg>' +
                '</button>' +
                '<span class="fsp-topbar-label">🧾 Purchase History</span>' +
                '<span id="phTotalPill" class="fsp-status-pill"><span class="live-dot"></span>0 Orders</span>' +
            '</div>' +
            '<div class="fsp-body ph-fsp-body">' +
                '<div id="phStatsStrip" class="ph-stats-strip"></div>' +
                '<div id="phFilterTabs" class="filter-chips-bar ph-filter-bar">' +
                    '<button type="button" class="filter-chip active" data-ph-filter="all">All</button>' +
                    '<button type="button" class="filter-chip" data-ph-filter="approved">Completed</button>' +
                    '<button type="button" class="filter-chip" data-ph-filter="pending">Pending</button>' +
                    '<button type="button" class="filter-chip" data-ph-filter="rejected">Rejected</button>' +
                '</div>' +
                '<div id="phActionRow" class="ph-action-row hidden">' +
                    '<span class="ph-action-hint">Tap ✕ to delete</span>' +
                    '<button type="button" id="phClearAllBtn" class="ph-clear-all-btn">Clear All</button>' +
                '</div>' +
                '<div id="phOrdersList" class="ph-orders-list"></div>' +
            '</div>' +
        '</div>';
    document.body.appendChild(modal);

    document.getElementById('closePurchaseHistoryBtn')?.addEventListener('click', () => closePurchaseHistoryModal(false));
    document.getElementById('phClearAllBtn')?.addEventListener('click', async () => {
        const ok = await showCustomConfirm({
            icon: '🗑️',
            title: 'Clear History',
            message: 'Remove all orders from Purchase History?',
            confirmText: 'Clear All',
            cancelText: 'Cancel',
            danger: true
        });
        if (!ok) return;
        await clearAllPurchaseHistory();
    });

    const filterWrap = document.getElementById('phFilterTabs');
    if (filterWrap) {
        filterWrap.querySelectorAll('.filter-chip').forEach((chip) => {
            chip.addEventListener('click', () => {
                filterWrap.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                __azHistoryFilter = chip.dataset.phFilter || 'all';
                renderPurchaseHistoryModal();
            });
        });
    }
    return modal;
}

function renderPurchaseHistoryModal() {
    const listEl = document.getElementById('phOrdersList');
    const statsEl = document.getElementById('phStatsStrip');
    const pillEl = document.getElementById('phTotalPill');
    const actRow = document.getElementById('phActionRow');
    if (!listEl) return;

    const allList = getCombinedUserPurchaseHistory();
    const completedCount = allList.filter(o => o.status === 'approved').length;
    const pendingCount = allList.filter(o => !o.status || o.status === 'pending').length;

    if (actRow) actRow.classList.toggle('hidden', allList.length === 0);

    if (pillEl) {
        pillEl.innerHTML = '<span class="live-dot"></span>' + allList.length + (allList.length === 1 ? ' Order' : ' Orders');
    }

    if (statsEl) {
        statsEl.innerHTML =
            '<div class="ph-stat-box"><span class="ph-stat-num cyan">' + allList.length + '</span><span class="ph-stat-lbl">Total</span></div>' +
            '<div class="ph-stat-box"><span class="ph-stat-num green">' + completedCount + '</span><span class="ph-stat-lbl">Completed</span></div>' +
            '<div class="ph-stat-box"><span class="ph-stat-num amber">' + pendingCount + '</span><span class="ph-stat-lbl">Pending</span></div>';
    }

    const filtered = allList.filter(o => {
        const st = (o.status || 'pending').toLowerCase();
        if (__azHistoryFilter === 'all') return true;
        return st === __azHistoryFilter;
    });

    if (filtered.length === 0) {
        const signInHint = !auth.currentUser
            ? '<button type="button" id="phSignInSyncBtn" class="cyber-btn adm-save-btn" style="margin-top:12px; max-width:210px;">Sign In</button>'
            : '';
        listEl.innerHTML =
            '<div class="ph-empty-card">' +
                '<div style="font-size:2rem; margin-bottom:6px;">🧾</div>' +
                '<div class="ph-empty-title">No Orders</div>' +
                '<div class="ph-empty-sub">' + (__azHistoryFilter === 'all' ? 'No orders yet.' : 'No orders here.') + '</div>' +
                signInHint +
            '</div>';
        document.getElementById('phSignInSyncBtn')?.addEventListener('click', () => openUniversalLoginModal());
        return;
    }

    listEl.innerHTML = '';
    filtered.forEach((ord) => {
        const st = (ord.status || 'pending').toLowerCase();
        const stLabel = st === 'approved' ? 'Completed ✓' : st === 'rejected' ? 'Rejected ✕' : 'Pending ⏳';
        const methodLabel = ord.method === 'auto_api' ? 'Auto Pay' : 'UPI';
        const ordId = ord.orderId || (ord.id ? ord.id.slice(0, 8) : 'AZ');
        const rawDocId = ord.id || '';

        const keySection = (st === 'approved' && ord.deliveredKey)
            ? '<div class="ph-key-box">' +
                  '<div class="ph-key-label">🔑 Key</div>' +
                  '<div class="ph-key-row">' +
                      '<code class="ph-key-code">' + escapeHtml(ord.deliveredKey) + '</code>' +
                      '<button type="button" class="upi-copy-btn ph-copy-key-btn" data-key="' + escapeHtml(ord.deliveredKey) + '">Copy</button>' +
                  '</div>' +
              '</div>'
            : '';

        const supportSection = (st !== 'approved')
            ? '<button type="button" class="cyber-btn ph-support-btn" data-ord-id="' + escapeHtml(ordId) + '" data-prod="' + escapeHtml(ord.productName || 'Order') + '" data-utr="' + escapeHtml(ord.utr || '') + '">💬 Support</button>'
            : '';

        const card = document.createElement('div');
        card.className = 'ph-order-card status-' + st;
        card.innerHTML =
            '<div class="ph-card-top">' +
                '<div class="ph-prod-wrap">' +
                    '<div class="ph-prod-name">' + escapeHtml(ord.productName || 'Order') + '</div>' +
                    '<div class="ph-prod-plan">' + escapeHtml(ord.plan || 'Plan') + ' • ' + escapeHtml(formatOrderDateTime(ord.createdAt)) + '</div>' +
                '</div>' +
                '<div class="ph-card-top-right">' +
                    '<span class="ph-status-badge ' + st + '">' + stLabel + '</span>' +
                    '<button type="button" class="ph-del-card-btn" data-ord-id="' + escapeHtml(ord.orderId || '') + '" data-doc-id="' + escapeHtml(rawDocId) + '" aria-label="Delete order" title="Delete">✕</button>' +
                '</div>' +
            '</div>' +
            '<div class="ph-meta-grid">' +
                '<div class="ph-meta-item"><span>Order ID</span><strong>#' + escapeHtml(ordId) + '</strong></div>' +
                '<div class="ph-meta-item"><span>Amount</span><strong class="cyan">' + escapeHtml(ord.price || (ord.amount ? ('₹' + ord.amount) : '---')) + '</strong></div>' +
                '<div class="ph-meta-item"><span>Method</span><strong>' + escapeHtml(methodLabel) + '</strong></div>' +
                '<div class="ph-meta-item"><span>UTR / Ref</span><strong>' + escapeHtml(ord.utr || 'N/A') + '</strong></div>' +
            '</div>' +
            keySection +
            supportSection;

        listEl.appendChild(card);
    });

    listEl.querySelectorAll('.ph-del-card-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const ok = await showCustomConfirm({
                icon: '🗑️',
                title: 'Delete Order',
                message: 'Remove this card from Purchase History?',
                confirmText: 'Delete',
                cancelText: 'Cancel',
                danger: true
            });
            if (!ok) return;
            await deletePurchaseHistoryItem(btn.dataset.ordId || '', btn.dataset.docId || '');
        });
    });

    listEl.querySelectorAll('.ph-copy-key-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const k = btn.dataset.key || '';
            navigator.clipboard.writeText(k).catch(() => {});
            btn.textContent = 'Copied ✓';
            setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
        });
    });

    listEl.querySelectorAll('.ph-support-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const msg = 'Hello AZ Carrom Store! Help with Order #' + (btn.dataset.ordId || '') + ' (' + (btn.dataset.prod || '') + ')' + (btn.dataset.utr ? (' | UTR: ' + btn.dataset.utr) : '') + '.';
            const cleanPhone = (storeSettings.whatsapp || '').toString().trim().replace(/[^0-9]/g, '');
            window.open('https://api.whatsapp.com/send?phone=' + cleanPhone + '&text=' + encodeURIComponent(msg), '_blank');
        });
    });
}

function openPurchaseHistoryModal(skipPush = false) {
    const modal = ensurePurchaseHistoryModal();
    renderPurchaseHistoryModal();
    document.body.classList.add('modal-open-lock');
    modal.classList.remove('hidden');
    const bodyScroll = modal.querySelector('.fsp-body');
    if (bodyScroll) bodyScroll.scrollTop = 0;

    if (!skipPush && window.location.hash !== '#history_open') {
        history.pushState({ historyOpen: true }, null, '#history_open');
    }
}

function closePurchaseHistoryModal(isFromPopState = false) {
    const modal = document.getElementById('azPurchaseHistoryModal');
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.add('hidden');
    document.body.classList.remove('modal-open-lock');

    if (!isFromPopState && window.location.hash === '#history_open') {
        history.back();
    }
}

function setupPurchaseHistoryButtons() {
    updatePurchaseHistoryBadges();
    document.getElementById('btnOpenStoreHistory')?.addEventListener('click', () => openPurchaseHistoryModal(false));
    document.getElementById('btnOpenSettingsHistory')?.addEventListener('click', () => openPurchaseHistoryModal(false));
    if (window.location.hash === '#history_open') {
        openPurchaseHistoryModal(true);
    }
}
/* AZ_STOCK_HISTORY_V13_2_END */

/* AZ_KEY_DELIVERY_V12_9_START */
function stopUpiQrTimer() {
    if (upiQrTimerInterval) {
        clearInterval(upiQrTimerInterval);
        upiQrTimerInterval = null;
    }
    upiQrExpired = false;
}

function stopUserAndAdminKeyListeners() {
    if (myOrdersUnsubscribe) { myOrdersUnsubscribe(); myOrdersUnsubscribe = null; }
    if (keyStockUnsubscribe) { keyStockUnsubscribe(); keyStockUnsubscribe = null; }
    if (ordersUnsubscribe) { ordersUnsubscribe(); ordersUnsubscribe = null; }
    if (myTaskSubsUnsub) { myTaskSubsUnsub(); myTaskSubsUnsub = null; }
    if (adminTaskSubsUnsub) { adminTaskSubsUnsub(); adminTaskSubsUnsub = null; }
    myTaskSubs = [];
    adminTaskSubs = [];
    myOrders = [];
    keyStock = [];
    orders = [];
}

function startUserAndAdminKeyListeners(user) {
    stopUserAndAdminKeyListeners();
    if (!user) return;

    // 1. Real-time listener for current user's own orders / delivered keys
    try {
        const q = query(collection(db, "orders"), where("uid", "==", user.uid));
        myOrdersUnsubscribe = onSnapshot(q, (snap) => {
            const list = [];
            snap.forEach(d => list.push({ id: d.id, ...d.data() }));
            myOrders = list.sort((a, b) => (Number(b.deliveredAt || b.createdAt) || 0) - (Number(a.deliveredAt || a.createdAt) || 0));
            updatePurchaseHistoryBadges();
            const phModal = document.getElementById('azPurchaseHistoryModal');
            if (phModal && !phModal.classList.contains('hidden')) renderPurchaseHistoryModal();
        }, (err) => console.warn('My orders listener skipped:', err.code || err.message));
    } catch (e) {}

    // Legacy myTaskSubs listener removed

    // 2. Owner-only listeners for private Key Stock & all incoming Orders
    if (isSuperAdmin(user)) {
        keyStockUnsubscribe = onSnapshot(collection(db, "keyStock"), (snap) => {
            const list = [];
            snap.forEach(d => list.push({ id: d.id, ...d.data() }));
            keyStock = list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
            syncPublicStockCountsToFirestore(keyStock);
            if (document.getElementById('adminKeyStockList')) renderAdminKeyStock();
            if (document.getElementById('adminOrdersList')) renderAdminOrders();
        }, (err) => console.warn('Key stock listener warning:', err.code || err.message));

        ordersUnsubscribe = onSnapshot(collection(db, "orders"), (snap) => {
            const list = [];
            snap.forEach(d => list.push({ id: d.id, ...d.data() }));
            orders = list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
            if (document.getElementById('adminOrdersList')) renderAdminOrders();
        }, (err) => console.warn('Admin orders listener warning:', err.code || err.message));

        // Legacy adminTaskSubs listener removed
    }
}

function checkUrlCopyKeyParam() {
    const params = new URLSearchParams(window.location.search);
    const keyVal = (params.get('copykey') || '').trim();
    if (!keyVal) return;
    const itemName = (params.get('item') || 'Auto-Play Key').trim();

    try {
        const cleanUrl = window.location.pathname + window.location.hash;
        history.replaceState(null, '', cleanUrl);
    } catch (e) {}

    const overlay = ensureCustomDialogModal();
    const box = document.getElementById('azCustomDialogBox');
    closeCustomDialogModal();
    box.innerHTML =
        '<div class="az-dialog-icon">🔑</div>' +
        '<h3 class="distinct-title az-dialog-title">' + escapeHtml(itemName) + '</h3>' +
        '<p class="az-dialog-msg">Tap below to copy your activation key.</p>' +
        '<div class="delivered-key-box" style="margin-bottom:14px;">' +
            '<code class="delivered-key-code">' + escapeHtml(keyVal) + '</code>' +
        '</div>' +
        '<div class="az-dialog-actions two-col">' +
            '<button type="button" id="azUrlKeyCloseBtn" class="cyber-btn az-dialog-cancel-btn">Close</button>' +
            '<button type="button" id="azUrlKeyCopyBtn" class="cyber-btn az-dialog-primary-btn">📋 Copy Key</button>' +
        '</div>';

    overlay.classList.remove('hidden');
    document.getElementById('azUrlKeyCloseBtn')?.addEventListener('click', closeCustomDialogModal);
    const copyBtn = document.getElementById('azUrlKeyCopyBtn');
    if (copyBtn) {
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(keyVal).catch(() => {});
            copyBtn.textContent = '✅ Copied!';
            setTimeout(() => { copyBtn.textContent = '📋 Copy Key'; }, 1800);
        });
    }
    overlay.onclick = (e) => { if (e.target === overlay) closeCustomDialogModal(); };
}

function dispatchKeyDeliveredEmail(orderObj, deliveredKey) {
    const toEmail = String(orderObj.buyerEmail || '').trim();
    if (!toEmail || !toEmail.includes('@')) return;

    const itemName = orderObj.productName || 'Auto-Play Key';
    const planName = orderObj.plan || 'Plan';
    const buyerName = orderObj.buyerName || 'Champion';
    const orderId = orderObj.orderId || 'AZ';
    const copyUrl = 'https://azcarromstore.onrender.com/?copykey=' + encodeURIComponent(deliveredKey) + '&item=' + encodeURIComponent(itemName);

    const htmlBody =
        '<div style="background:#0b1020;color:#f8fafc;font-family:Arial,sans-serif;padding:24px;border-radius:16px;max-width:500px;margin:auto;border:1px solid #1e3a5f;">' +
            '<h2 style="color:#00f3ff;margin:0 0 8px;">🎉 Congratulations, ' + escapeHtml(buyerName) + '!</h2>' +
            '<p style="color:#cbd5e1;font-size:14px;line-height:1.6;">Thank you for choosing <strong>AZ Carrom Store</strong>! Your order <strong>#' + escapeHtml(orderId) + '</strong> for <strong>' + escapeHtml(itemName) + ' (' + escapeHtml(planName) + ')</strong> has been verified and activated.</p>' +
            '<div style="background:#11182c;border:1px dashed #00f3ff;border-radius:12px;padding:16px;text-align:center;margin:18px 0;">' +
                '<div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Your Activation Key</div>' +
                '<div style="font-size:20px;font-weight:800;color:#00f3ff;letter-spacing:1px;word-break:break-all;">' + escapeHtml(deliveredKey) + '</div>' +
            '</div>' +
            '<div style="text-align:center;margin:20px 0;">' +
                '<a href="' + copyUrl + '" style="display:inline-block;background:#0284c7;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:10px;font-size:14px;">📋 Tap to Copy Key (1-Click)</a>' +
            '</div>' +
            '<p style="color:#64748b;font-size:12px;text-align:center;margin-top:16px;">View your key anytime inside Store → Orders on AZ Carrom Store.</p>' +
        '</div>';

    triggerEmailWebhook({
        type: 'KEY_DELIVERED',
        noReply: true,
        orderId,
        userName: buyerName,
        userEmail: toEmail,
        productName: itemName,
        plan: planName,
        price: orderObj.price || '',
        deliveredKey,
        copyUrl,
        userSubject: '🎉 Congratulations! Your ' + itemName + ' (' + planName + ') Key is Ready',
        userMessage: 'Congratulations ' + buyerName + '! Thank you for ordering from AZ Carrom Store.\n\nProduct: ' + itemName + ' (' + planName + ')\nOrder: #' + orderId + '\nYour Key: ' + deliveredKey + '\n\n1-Click Copy Link: ' + copyUrl,
        userHtml: htmlBody
    });
}

/* AZ_KEY_DELIVERY_V12_9_END */

/* AZ_PLAYER_PROFILE_POPUP_V12_3_2_START */
function openAvatarLightbox(imgSrc, playerName, frameSrc = '') {
    let lbOverlay = document.getElementById('azAvatarLightbox');
    if (!lbOverlay) {
        lbOverlay = document.createElement('div');
        lbOverlay.id = 'azAvatarLightbox';
        lbOverlay.className = 'az-avatar-lightbox hidden';
        document.body.appendChild(lbOverlay);
    }

    lbOverlay.innerHTML =
        '<div class="az-lightbox-inner">' +
            '<button type="button" id="azLightboxCloseBtn" class="az-rankup-close-red az-lb-close" aria-label="Close">✕</button>' +
            '<div class="az-av-box az-av-lightbox' + (frameSrc ? ' has-frame' : '') + '">' +
                '<img id="azLightboxImg" class="az-av-photo" alt="">' +
                (frameSrc ? '<img src="' + escapeHtml(frameSrc) + '" class="az-av-frame-img" alt="">' : '') +
            '</div>' +
            '<div class="az-lightbox-caption">' + escapeHtml(playerName || 'Player') + '</div>' +
        '</div>';

    const imgEl = document.getElementById('azLightboxImg');
    if (imgEl) {
        imgEl.src = imgSrc || AZ_DEFAULT_AVATAR_URI;
        imgEl.onerror = () => { imgEl.src = AZ_DEFAULT_AVATAR_URI; };
    }

    const closeLightbox = () => lbOverlay.classList.add('hidden');
    document.getElementById('azLightboxCloseBtn')?.addEventListener('click', closeLightbox);
    lbOverlay.onclick = (e) => {
        if (e.target === lbOverlay) closeLightbox();
    };

    lbOverlay.classList.remove('hidden');
}


function openScreenshotLightbox(imgSrc, playerName, carromUid = '', metaLine = '') {
    let overlay = document.getElementById('azScreenshotLightbox');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azScreenshotLightbox';
        overlay.className = 'az-shot-lightbox hidden';
        document.body.appendChild(overlay);
    }

    const cleanUid = String(carromUid || '').trim();
    const titleText = String(playerName || 'Carrom Profile Screenshot').trim();
    const metaText = String(metaLine || (cleanUid ? ('Game UID: ' + cleanUid) : 'Full-size uncropped screenshot')).trim();

    overlay.innerHTML =
        '<div class="az-shot-lb-shell">' +
            '<div class="az-shot-lb-topbar">' +
                '<div class="az-shot-lb-title">📸 ' + escapeHtml(titleText) + '</div>' +
                '<button type="button" id="azShotLbCloseBtn" class="az-rankup-close-red az-shot-lb-close" aria-label="Close">' +
                    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
                '</button>' +
            '</div>' +
            '<div class="az-shot-lb-stage">' +
                '<img id="azShotLbImg" class="az-shot-lb-img" alt="Carrom Profile Screenshot">' +
            '</div>' +
            '<div class="az-shot-lb-footer">' +
                '<div class="az-shot-lb-meta">' + escapeHtml(metaText) + '</div>' +
                (cleanUid ? '<button type="button" id="azShotLbCopyUidBtn" class="upi-copy-btn">📋 Copy UID</button>' : '') +
            '</div>' +
        '</div>';

    const imgEl = document.getElementById('azShotLbImg');
    if (imgEl) {
        imgEl.src = imgSrc || 'images/Logo.png';
        imgEl.onerror = () => { imgEl.onerror = null; imgEl.src = 'images/Logo.png'; };
    }

    const closeViewer = () => overlay.classList.add('hidden');
    document.getElementById('azShotLbCloseBtn')?.addEventListener('click', closeViewer);
    overlay.onclick = (e) => { if (e.target === overlay) closeViewer(); };

    const copyBtn = document.getElementById('azShotLbCopyUidBtn');
    if (copyBtn && cleanUid) {
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(cleanUid).catch(() => {});
            copyBtn.textContent = '✅ Copied';
            setTimeout(() => { copyBtn.textContent = '📋 Copy UID'; }, 1400);
        });
    }

    overlay.classList.remove('hidden');
}
window.openScreenshotLightbox = openScreenshotLightbox;

/* AZ_PLAYER_SCOUT_MODAL_V1_3_START */
function openTournamentPlayerProfile(playerObj, tourney = null) {
    if (!playerObj) return;
    let overlay = document.getElementById('azPlayerScoutModal');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azPlayerScoutModal';
        overlay.className = 'az-scout-overlay hidden';
        document.body.appendChild(overlay);
    }

    const uid = String(playerObj.uid || playerObj.id || '').trim();
    const myUid = auth.currentUser ? auth.currentUser.uid : '';
    const isOwn = Boolean(myUid && uid && uid === myUid);

    const renderModalBody = (overrideUserDoc = null) => {
        const vis = resolveLivePlayerVisuals(playerObj, overrideUserDoc);
        const ai = vis.aiProfile || {};
        const rankText = String(ai.rankName || 'Unranked');
        const levelText = Number(ai.level) > 0 ? ('Lv.' + Number(ai.level)) : '—';
        const winText = ai.totalWinningsRaw || (Number(ai.totalWinningsNumeric) > 0 ? formatWinningsShort(ai.totalWinningsNumeric) : '—');

        const isTg = vis.dmPlatform === 'telegram' || vis.dmLink.toLowerCase().includes('t.me/');
        let finalDmHref = vis.dmLink;
        if (finalDmHref && !isTg && finalDmHref.toLowerCase().startsWith('https://wa.me/') && !finalDmHref.includes('text=')) {
            const msg = 'Hi ' + vis.name + '! Ready for our ' + ((tourney && tourney.title) ? tourney.title : 'AZ Carrom Tournament') + ' match?';
            finalDmHref += (finalDmHref.includes('?') ? '&' : '?') + 'text=' + encodeURIComponent(msg);
        }

        const dmHtml = finalDmHref
            ? '<div class="az-scout-dm-box">' +
                  '<a href="' + escapeHtml(finalDmHref) + '" target="_blank" rel="noopener noreferrer" class="az-scout-dm-btn ' + (isTg ? 'telegram' : 'whatsapp') + '">' +
                      (isTg ? '✈️ Message on Telegram' : '💬 Message on WhatsApp') +
                  '</a>' +
                  (vis.dmContactRaw
                      ? '<div class="az-scout-dm-sub"><span>' + (isTg ? 'Telegram: ' : 'WhatsApp: ') + escapeHtml(vis.dmContactRaw) + '</span>' +
                        '<button type="button" id="azScoutCopyDmBtn" class="upi-copy-btn">Copy</button></div>'
                      : '') +
              '</div>'
            : '';

        const editSelfBtn = isOwn
            ? '<button type="button" id="azScoutEditSelfBtn" class="cyber-btn pe-save-btn">✏️ Edit My Profile</button>'
            : '';

        overlay.innerHTML =
            '<div class="az-scout-card">' +
                '<button type="button" id="azScoutCloseBtn" class="az-rankup-close-red az-scout-close" aria-label="Close">' +
                    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
                '</button>' +
                '<div class="az-scout-head">' +
                    '<div class="az-scout-av-wrap' + (vis.frameSrc ? ' has-frame' : '') + '" id="azScoutAvTrigger" title="Tap to zoom">' +
                        buildAvatarBoxHtml(vis.avatarSrc, vis.frameSrc, 'az-av-scout') +
                    '</div>' +
                    '<div class="az-scout-ident">' +
                        '<div class="az-scout-name">' + escapeHtml(vis.name) + '</div>' +
                        '<div class="az-scout-sub">' +
                            '<span>' + escapeHtml(vis.username) + '</span>' +
                            (vis.winsCount > 0 ? '<span class="az-scout-wins-pill">🏆 ' + vis.winsCount + ' Cup' + (vis.winsCount > 1 ? 's' : '') + '</span>' : '') +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="az-scout-uid-bar">' +
                    '<span class="az-scout-uid-val">🎯 ' + escapeHtml(vis.carromUid || 'UID Not Set') + '</span>' +
                    (vis.carromUid ? '<button type="button" id="azScoutCopyUidBtn" class="upi-copy-btn">📋 Copy UID</button>' : '') +
                '</div>' +
                '<div class="az-scout-stats-grid">' +
                    '<div class="az-scout-stat-box"><div class="az-scout-stat-lbl">🏅 Rank</div><div class="az-scout-stat-val">' + escapeHtml(rankText) + '</div></div>' +
                    '<div class="az-scout-stat-box"><div class="az-scout-stat-lbl">⚡ Level</div><div class="az-scout-stat-val">' + escapeHtml(levelText) + '</div></div>' +
                    '<div class="az-scout-stat-box"><div class="az-scout-stat-lbl">🪙 Winnings</div><div class="az-scout-stat-val">' + escapeHtml(winText) + '</div></div>' +
                '</div>' +
                buildCleanCarromCareerHtml(ai, vis.userDoc || { tournamentWins: vis.winsCount, tournamentsPlayed: vis.playedCount, tourneyPoints: vis.tourneyPoints, wonCups: vis.wonCups }, false) +
                dmHtml +
                editSelfBtn +
            '</div>';

        const closeScout = () => overlay.classList.add('hidden');
        document.getElementById('azScoutCloseBtn')?.addEventListener('click', closeScout);
        overlay.onclick = (e) => { if (e.target === overlay) closeScout(); };

        document.getElementById('azScoutAvTrigger')?.addEventListener('click', () => {
            if (typeof openAvatarLightbox === 'function') openAvatarLightbox(vis.avatarSrc, vis.name, vis.frameSrc || '');
        });

        document.getElementById('azScoutEditSelfBtn')?.addEventListener('click', () => {
            closeScout();
            openProfileEditorModal('info');
        });

        const copyUidBtn = document.getElementById('azScoutCopyUidBtn');
        if (copyUidBtn && vis.carromUid) {
            copyUidBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(vis.carromUid).catch(() => {});
                copyUidBtn.textContent = '✅ Copied';
                setTimeout(() => { copyUidBtn.textContent = '📋 Copy UID'; }, 1300);
            });
        }

        const copyDmBtn = document.getElementById('azScoutCopyDmBtn');
        if (copyDmBtn && vis.dmContactRaw) {
            copyDmBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(vis.dmContactRaw).catch(() => {});
                copyDmBtn.textContent = '✅';
                setTimeout(() => { copyDmBtn.textContent = 'Copy'; }, 1300);
            });
        }
    };

    renderModalBody(null);
    overlay.classList.remove('hidden');

    if (uid && !uid.startsWith('manual_')) {
        const cached = __azPublicUserDocCache.get(uid);
        const isFresh = Boolean(cached && (Date.now() - cached.at) < 10000);
        if (!isFresh) {
            getDoc(doc(db, "users", uid)).then((snap) => {
                if (snap.exists()) {
                    const liveDoc = { id: snap.id, uid: snap.id, ...snap.data() };
                    syncLocalUserInDirectory(liveDoc);
                    if (!overlay.classList.contains('hidden')) {
                        renderModalBody(liveDoc);
                    }
                }
            }).catch(() => {});
        }
    }
}
window.openTournamentPlayerProfile = openTournamentPlayerProfile;
/* AZ_PLAYER_SCOUT_MODAL_V1_3_END */


function getPlayerTierInfo(rank, points) {
    if (rank === 1) return { label: '👑 Champion', cls: 'tier-gold' };
    if (rank <= 3) return { label: '⚡ Top 3', cls: 'tier-silver' };
    if (points >= 200) return { label: '🔥 Pro', cls: 'tier-cyan' };
    return { label: '🎯 Player', cls: 'tier-base' };
}

function openPlayerProfilePopup(userObj, rank) {
    if (!userObj) return;

    let overlay = document.getElementById('azPlayerProfileOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azPlayerProfileOverlay';
        overlay.className = 'az-pprof-overlay hidden';
        document.body.appendChild(overlay);
    }

    const uid = String(userObj.uid || userObj.id || '').trim();
    const myUid = auth.currentUser ? auth.currentUser.uid : null;
    const isOwnProfile = Boolean(myUid && uid === myUid);

    const renderPopup = (liveOverride = null) => {
        const vis = resolveLivePlayerVisuals(userObj, liveOverride);
        const u = vis.userDoc || userObj;
        const pts = Number(u.tourneyPoints) || 0;
        const wins = Number(u.tournamentWins) || 0;
        const played = Number(u.tournamentsPlayed) || 0;
        const displayId = vis.carromUid || vis.username || '@player';
        const rankNum = Number(rank) || 0;
        const tier = getPlayerTierInfo(rankNum || 99, pts);
        const rankChipClass = rankNum === 1 ? 'frame-gold' : rankNum === 2 ? 'frame-silver' : rankNum === 3 ? 'frame-bronze' : 'frame-neon';

        const ai = vis.aiProfile || {};
        const rankText = String(ai.rankName || 'Unranked');
        const levelText = Number(ai.level) > 0 ? ('Lv.' + Number(ai.level)) : '—';
        const winText = ai.totalWinningsRaw || (Number(ai.totalWinningsNumeric) > 0 ? formatWinningsShort(ai.totalWinningsNumeric) : '—');

        const isTg = vis.dmPlatform === 'telegram' || vis.dmLink.toLowerCase().includes('t.me/');
        const dmHtml = (!isOwnProfile && vis.dmLink)
            ? '<div class="az-scout-dm-box" style="margin-top:10px;">' +
                  '<a href="' + escapeHtml(vis.dmLink) + '" target="_blank" rel="noopener noreferrer" class="az-scout-dm-btn ' + (isTg ? 'telegram' : 'whatsapp') + '">' +
                      (isTg ? '✈️ Message on Telegram' : '💬 Message on WhatsApp') +
                  '</a>' +
              '</div>'
            : '';

        const ownEditBtnHtml = isOwnProfile
            ? '<button type="button" id="azPprofEditSelfBtn" class="cyber-btn pe-save-btn" style="margin-top: 12px;">✏️ Edit Profile</button>'
            : '';

        overlay.innerHTML =
            '<div class="az-pprof-card">' +
                '<button type="button" id="azPprofCloseBtn" class="az-rankup-close-red" aria-label="Close">✕</button>' +
                '<div class="pprof-header">' +
                    '<button type="button" id="azPprofAvatarTrigger" class="pprof-avatar-trigger" aria-label="Zoom Photo">' +
                        buildAvatarBoxHtml(vis.avatarSrc, vis.frameSrc, 'az-av-popup') +
                        (rankNum > 0 ? '<span class="pprof-rank-chip ' + rankChipClass + '">#' + rankNum + '</span>' : '') +
                        '<span class="pprof-zoom-dot" aria-hidden="true">🔍</span>' +
                    '</button>' +
                    '<div class="pprof-identity">' +
                        '<h3 class="pprof-name">' + escapeHtml(vis.name) + '</h3>' +
                        '<div class="pprof-user-row">' +
                            '<button type="button" id="azPprofCopyUser" class="pprof-user-pill" title="Copy ID">' + escapeHtml(displayId) + ' 📋</button>' +
                        '</div>' +
                        '<span class="pprof-tier-badge ' + tier.cls + '">' + tier.label + '</span>' +
                    '</div>' +
                '</div>' +
                '<div class="az-scout-stats-grid" style="margin-bottom:10px;">' +
                    '<div class="az-scout-stat-box"><div class="az-scout-stat-lbl">🏅 Rank</div><div class="az-scout-stat-val">' + escapeHtml(rankText) + '</div></div>' +
                    '<div class="az-scout-stat-box"><div class="az-scout-stat-lbl">⚡ Level</div><div class="az-scout-stat-val">' + escapeHtml(levelText) + '</div></div>' +
                    '<div class="az-scout-stat-box"><div class="az-scout-stat-lbl">🪙 Winnings</div><div class="az-scout-stat-val">' + escapeHtml(winText) + '</div></div>' +
                '</div>' +
                '<div class="pe-game-info-wrap">' +
                    buildCleanCarromCareerHtml(ai, { ...u, tournamentWins: wins, tournamentsPlayed: played, tourneyPoints: pts }, false) +
                '</div>' +
                dmHtml +
                ownEditBtnHtml +
            '</div>';

        document.getElementById('azPprofAvatarTrigger')?.addEventListener('click', () => {
            openAvatarLightbox(vis.avatarSrc, vis.name, vis.frameSrc);
        });

        const copyBtn = document.getElementById('azPprofCopyUser');
        if (copyBtn) {
            copyBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(displayId).catch(() => {});
                const original = copyBtn.textContent;
                copyBtn.textContent = 'Copied ✓';
                setTimeout(() => { copyBtn.textContent = original; }, 1400);
            });
        }

        const closeProfile = () => overlay.classList.add('hidden');
        document.getElementById('azPprofCloseBtn')?.addEventListener('click', closeProfile);
        document.getElementById('azPprofEditSelfBtn')?.addEventListener('click', () => {
            closeProfile();
            openProfileEditorModal('info');
        });
        overlay.onclick = (e) => {
            if (e.target === overlay) closeProfile();
        };
    };

    renderPopup(null);
    overlay.classList.remove('hidden');

    if (uid && !isOwnProfile && !uid.startsWith('manual_')) {
        const cached = __azPublicUserDocCache.get(uid);
        if (!cached || (Date.now() - cached.at) >= 10000) {
            getDoc(doc(db, "users", uid)).then((snap) => {
                if (snap.exists()) {
                    const liveDoc = { id: snap.id, uid: snap.id, ...snap.data() };
                    syncLocalUserInDirectory(liveDoc);
                    if (!overlay.classList.contains('hidden')) renderPopup(liveDoc);
                }
            }).catch(() => {});
        }
    }
}
/* AZ_PLAYER_PROFILE_POPUP_V12_3_2_END */

function renderLeaderboard(checkRankUp = false) {
    const sortedAll = getSortedTournamentChampions();

    const myUid = auth.currentUser ? auth.currentUser.uid : null;
    const myRankIndex = myUid ? sortedAll.findIndex(u => (u.uid || u.id) === myUid) : -1;
    const myRank = myRankIndex !== -1 ? (myRankIndex + 1) : 0;

    const myRankBadge = document.getElementById('earnMyRankBadge');
    if (myRankBadge) {
        if (myRank > 0) {
            myRankBadge.textContent = '#' + myRank;
            myRankBadge.classList.remove('hidden');
        } else {
            myRankBadge.classList.add('hidden');
        }
    }

    const movementMap = new Map();
    sortedAll.forEach((u, idx) => {
        const uid = u.uid || u.id;
        const currRank = idx + 1;
        if (__azPrevSessionRanks.has(uid)) {
            const prevRank = __azPrevSessionRanks.get(uid);
            if (currRank < prevRank) movementMap.set(uid, { dir: 'up', diff: prevRank - currRank });
            else if (currRank > prevRank) movementMap.set(uid, { dir: 'down', diff: currRank - prevRank });
        }
        if (isLiveUsersLoaded) {
            __azPrevSessionRanks.set(uid, currRank);
        }
    });

    if (checkRankUp && isLiveUsersLoaded && myUid && myRank > 0 && sortedAll.length > 1) {
        const storageKey = 'az_last_trank_' + myUid;
        const savedRank = Number(localStorage.getItem(storageKey) || '0');
        if (savedRank === 0) {
            localStorage.setItem(storageKey, String(myRank));
        } else if (myRank < savedRank) {
            localStorage.setItem(storageKey, String(myRank));
            const meUser = sortedAll[myRankIndex];
            const overtakenUser = sortedAll[myRankIndex + 1] || null;
            setTimeout(() => {
                showRankUpPopup(savedRank, myRank, meUser, overtakenUser);
            }, 350);
        } else if (myRank > savedRank) {
            localStorage.setItem(storageKey, String(myRank));
        }
    }

    const listContainer = document.getElementById('leaderboardList');
    const podiumContainer = document.getElementById('lbPodiumContainer');
    const lbStatusPill = document.querySelector('#leaderboardModal .fsp-status-pill');
    if (lbStatusPill) {
        lbStatusPill.innerHTML = '<span class="live-dot"></span>' + sortedAll.length + ' Players';
    }
    if (!listContainer) return;

    if (sortedAll.length === 0) {
        if (podiumContainer) podiumContainer.innerHTML = '';
        listContainer.innerHTML =
            '<div class="glass-panel" style="padding:30px 18px; text-align:center; border-radius:18px;">' +
                '<div style="font-size:2.1rem; margin-bottom:6px;">🏆</div>' +
                '<div style="font-weight:800; color:var(--text-primary); margin-bottom:4px;">No Tournament Champions Yet</div>' +
                '<p style="color:var(--text-muted); font-size:0.78rem; line-height:1.5;">Join a tournament to enter the Leaderboard! Win the Final to earn <strong>+100 Pts</strong> and claim #1.</p>' +
            '</div>';
        return;
    }

    if (podiumContainer) {
        const top3 = sortedAll.slice(0, 3);
        const order = top3.length === 3 ? [1, 0, 2] : top3.map((_, i) => i);
        podiumContainer.innerHTML = '';

        order.forEach((idx) => {
            const u = top3[idx];
            if (!u) return;
            const rank = idx + 1;
            const uid = u.uid || u.id;
            const move = movementMap.get(uid);
            const moveHtml = move
                ? '<span class="lb-move-chip ' + move.dir + '">' + (move.dir === 'up' ? '▲' : '▼') + move.diff + '</span>'
                : '';
            const isMe = myUid && uid === myUid;
            const avatarSrc = resolveUserAvatar(u);
            const frameSrc = resolveUserFrameSrc(u);
            const podSize = rank === 1 ? 'az-av-podium-1' : 'az-av-podium';
            const tPts = Number(u.tourneyPoints) || 0;
            const tWins = Number(u.tournamentWins) || 0;
            const tPlayed = Number(u.tournamentsPlayed) || 0;
            const topTrophyHtml = rank === 1
                ? '<div class="podium-top-trophy rank-1">🏆</div>'
                : rank === 2
                    ? '<div class="podium-top-trophy rank-2">🥈</div>'
                    : '<div class="podium-top-trophy rank-3">🥉</div>';

            const card = document.createElement('div');
            card.className = 'lb-podium-card lb-clickable podium-rank-' + rank + (isMe ? ' is-me' : '') + (move ? ' rank-moved-' + move.dir : '');
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            card.innerHTML =
                moveHtml +
                topTrophyHtml +
                '<div class="podium-av-wrap">' +
                    buildAvatarBoxHtml(avatarSrc, frameSrc, podSize) +
                    '<span class="podium-num">#' + rank + '</span>' +
                '</div>' +
                '<div class="podium-name">' + escapeHtml(u.name || 'Player') + '</div>' +
                '<div class="podium-pts">🏆 ' + tPts + '</div>' +
                '<div class="podium-sub-stat">' + tWins + ' Cup' + (tWins === 1 ? '' : 's') + ' • ' + tPlayed + 'P</div>';

            card.addEventListener('click', () => openPlayerProfilePopup(u, rank));
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openPlayerProfilePopup(u, rank);
                }
            });
            podiumContainer.appendChild(card);
        });
    }

    const restList = sortedAll.slice(3, 100);
    if (myRankIndex >= 100) {
        restList.push(sortedAll[myRankIndex]);
    }

    listContainer.innerHTML = '';
    if (restList.length === 0) return;

    restList.forEach((u) => {
        const uid = u.uid || u.id;
        const rank = sortedAll.findIndex(x => (x.uid || x.id) === uid) + 1;
        const isMe = myUid && uid === myUid;
        const tPts = Number(u.tourneyPoints) || 0;
        const tWins = Number(u.tournamentWins) || 0;
        const tPlayed = Number(u.tournamentsPlayed) || 0;
        const move = movementMap.get(uid);
        const moveTag = move
            ? '<span class="lb-move-inline ' + move.dir + '">' + (move.dir === 'up' ? '▲' : '▼') + '</span>'
            : '';
        const avatarSrc = resolveUserAvatar(u);
        const frameSrc = resolveUserFrameSrc(u);

        const row = document.createElement('div');
        row.className = 'lb-live-row lb-clickable' + (isMe ? ' leader-row-me' : '') + (move ? ' rank-moved-' + move.dir : '');
        row.setAttribute('role', 'button');
        row.setAttribute('tabindex', '0');
        row.innerHTML =
            '<div class="lb-row-left">' +
                '<div class="lb-row-rank">#' + rank + '</div>' +
                buildAvatarBoxHtml(avatarSrc, frameSrc, 'az-av-row') +
                '<div class="lb-row-meta">' +
                    '<div class="lb-row-name-line">' +
                        '<span class="lb-row-name">' + escapeHtml(u.name || 'Player') + '</span>' +
                        moveTag +
                        (tWins > 0 ? '<span class="lb-wins-chip">🏆 ' + tWins + ' Cup' + (tWins > 1 ? 's' : '') + '</span>' : '') +
                    '</div>' +
                    '<span class="lb-row-user">' + escapeHtml(u.carromUid || u.username || '@player') + ' • ' + tPlayed + ' Played</span>' +
                '</div>' +
            '</div>' +
            '<div class="lb-row-pts">🏆 ' + tPts + '</div>';

        row.addEventListener('click', () => openPlayerProfilePopup(u, rank));
        row.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openPlayerProfilePopup(u, rank);
            }
        });
        listContainer.appendChild(row);
    });
}

// =========================================================================
// RENDER FLOATING SOCIAL LINKS (Minimalist Bento Icons)
// =========================================================================
let __azSocialOutsideBound = false;

function renderFloatingSocials() {
    const container = document.getElementById('floatingSocialsContainer');
    if (!container) return;

    container.innerHTML = '';
    container.classList.remove('open');
    if (!Array.isArray(socialLinks) || socialLinks.length === 0) return;

    const tray = document.createElement('div');
    tray.className = 'social-tray';

    socialLinks.forEach(link => {
        const a = document.createElement('a');
        a.href = link.url;
        a.className = 'social-icon';
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.innerHTML = '<img src="' + escapeHtml(link.img || 'images/Logo.png') + '" alt="Social" onerror="this.src=\'https://placehold.co/44x44/0d1428/00f3ff?text=AZ\'">';
        tray.appendChild(a);
    });

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'social-fab-toggle';
    toggleBtn.setAttribute('aria-label', 'Links');
    toggleBtn.innerHTML =
        '<svg class="fab-icon-open" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
            '<circle cx="18" cy="5" r="3"></circle>' +
            '<circle cx="6" cy="12" r="3"></circle>' +
            '<circle cx="18" cy="19" r="3"></circle>' +
            '<line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>' +
            '<line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>' +
        '</svg>' +
        '<svg class="fab-icon-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
            '<line x1="18" y1="6" x2="6" y2="18"></line>' +
            '<line x1="6" y1="6" x2="18" y2="18"></line>' +
        '</svg>';

    toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        container.classList.toggle('open');
    });

    container.appendChild(tray);
    container.appendChild(toggleBtn);

    if (!__azSocialOutsideBound) {
        __azSocialOutsideBound = true;
        document.addEventListener('click', (e) => {
            const c = document.getElementById('floatingSocialsContainer');
            if (c && c.classList.contains('open') && !c.contains(e.target)) {
                c.classList.remove('open');
            }
        });
    }
}

// =========================================================================
// HOME PAGE - RENDER PRODUCTS (BENTO GRID WITH LIVE SEARCH & "NEW" BADGE)
// =========================================================================
function matchesStoreFilter(prod, filter) {
    if (!filter || filter === 'all') return true;
    const text = (String(prod.name || '') + ' ' + String(prod.desc || '')).toLowerCase();
    if (filter === 'keys') return /key|auto|play|pass|day|week|month|license/.test(text);
    if (filter === 'tools') return /tool|script|aim|guide|mod|apk|helper|panel/.test(text);
    if (filter === 'vip') return /vip|pro|premium|ultra|elite|max/.test(text);
    return true;
}

function getCardBadge(prod) {
    if (isItemNew(prod.createdAt, 'prod_' + prod.id)) return { label: 'NEW', cls: 'new' };
    const name = String(prod.name || '').toLowerCase();
    if (/vip|pro|premium/.test(name)) return { label: 'VIP', cls: 'vip' };
    if (/auto|key/.test(name)) return { label: 'AUTO', cls: 'auto' };
    return { label: 'HOT', cls: 'hot' };
}

function getSafeNameColor(colorVal) {
    const c = String(colorVal || '').trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : '';
}

function renderProductsHome() {
    if (typeof syncWebApkDownloadBanner === 'function') syncWebApkDownloadBanner();
    if (typeof renderLimitedOffersHome === 'function') renderLimitedOffersHome();
    if (__azCurrentSpaRoute === 'index.html') scheduleMarkRouteItemsSeen('index.html', 1400);
    const list = document.getElementById('productList');
    if (!list) return;
    list.classList.add('home-grid');

    if (currentStoreFilter === 'offers') {
        list.innerHTML = '';
        return;
    }
    if (productsLoadError) {
        const code = escapeHtml(productsLoadError.code || "unknown");
        list.innerHTML = '<div class="glass-panel" role="alert" style="grid-column: 1 / -1; padding: 26px 18px; text-align: center; border-radius: 18px;"><p style="color: var(--accent-red); font-weight: 600;">Offline (' + code + ')</p></div>';
        return;
    }

    const queryStr = currentSearchQuery.trim().toLowerCase();
    const filteredProducts = products.filter(p => {
        const matchesQuery = !queryStr ||
            String(p.name || '').toLowerCase().includes(queryStr) ||
            String(p.desc || '').toLowerCase().includes(queryStr);
        return matchesQuery && matchesStoreFilter(p, currentStoreFilter);
    });

    list.innerHTML = '';

    if (filteredProducts.length === 0) {
        list.innerHTML =
            '<div class="glass-panel" style="grid-column: 1 / -1; padding: 36px 20px; text-align: center; border-radius: 18px;">' +
                '<p style="color: var(--title-accent); font-weight: 700; font-size: 0.96rem;">Empty</p>' +
                '<p style="color: var(--text-muted); font-size: 0.8rem; margin-top: 4px;">' + (queryStr ? 'No match' : 'No items') + '</p>' +
            '</div>';
        return;
    }

    const arrowSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>';

    filteredProducts.forEach(prod => {
        const startPrice = Array.isArray(prod.tiers) && prod.tiers.length > 0 ? prod.tiers[0].price : 'View';
        const badge = getCardBadge(prod);
        const customColor = getSafeNameColor(prod.nameColor);
        const titleStyleAttr = customColor ? ' style="--prod-name-color:' + customColor + ';"' : '';
        const titleClass = 'hpc-title' + (customColor ? ' has-custom-color' : '');

        const card = document.createElement('div');
        card.className = 'home-prod-card';
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.innerHTML =
            '<span class="hpc-badge ' + badge.cls + '">' + badge.label + '</span>' +
            '<div class="hpc-thumb-wrap">' +
                '<img src="' + escapeHtml(prod.img || 'images/Logo.png') + '" class="hpc-thumb" alt="' + escapeHtml(prod.name || 'Item') + '" onerror="this.src=\'https://placehold.co/120x120/0d1428/00f3ff?text=AZ\'">' +
            '</div>' +
            ((() => {
                const totStock = getProductTotalStock(prod);
                const stockHtml = totStock > 0
                    ? '<div class="hpc-stock in-stock"><span class="hpc-stock-dot"></span>' + totStock + ' In Stock</div>'
                    : '<div class="hpc-stock out-stock"><span class="hpc-stock-dot"></span>Out of Stock</div>';
                return '<div class="hpc-body">' +
                    '<h3 class="' + titleClass + '"' + titleStyleAttr + '>' + escapeHtml(prod.name || 'Item') + '</h3>' +
                    stockHtml +
                    '<div class="hpc-footer">' +
                        '<span class="hpc-price">' + escapeHtml(startPrice) + '</span>' +
                        '<span class="hpc-arrow" aria-hidden="true">' + arrowSvg + '</span>' +
                    '</div>' +
                '</div>';
            })());
        card.addEventListener('click', () => openProductModal(prod));
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openProductModal(prod);
            }
        });
        list.appendChild(card);
    });
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// =========================================================================
// PRODUCT MODAL WITH HISTORY API BACK BUTTON SUPPORT
// =========================================================================
function extractNumericAmount(priceStr) {
    const cleaned = String(priceStr || '').replace(/,/g, '');
    const m = cleaned.match(/\d+(?:\.\d+)?/);
    return m ? m[0] : '';
}

function downloadUpiQrCard(qrImgEl, qrUrl, storeName, upiId, priceLabel) {
    const safeName = ('AZ-Carrom-UPI-QR-' + String(priceLabel || 'Pay').replace(/[^a-zA-Z0-9]/g, '') + '.png');

    // Attempt to render a branded, scannable white-bordered QR PNG card via Canvas
    try {
        if (qrImgEl && qrImgEl.complete && qrImgEl.naturalWidth > 0) {
            const canvas = document.createElement('canvas');
            canvas.width = 420;
            canvas.height = 510;
            const ctx = canvas.getContext('2d');

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Header bar
            ctx.fillStyle = '#0b1020';
            ctx.fillRect(0, 0, canvas.width, 74);
            ctx.fillStyle = '#00f3ff';
            ctx.font = 'bold 22px Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(storeName || 'AZ Carrom Store', 210, 34);
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '600 13px Arial, sans-serif';
            ctx.fillText('Scan & Pay via PhonePe / GPay / Paytm / BHIM', 210, 56);

            // QR Image
            ctx.drawImage(qrImgEl, 70, 96, 280, 280);

            // Footer details
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 24px Arial, sans-serif';
            ctx.fillText('Amount: ' + (priceLabel || 'As per plan'), 210, 416);

            ctx.fillStyle = '#334155';
            ctx.font = '600 15px Arial, sans-serif';
            ctx.fillText('UPI ID: ' + (upiId || ''), 210, 448);

            ctx.fillStyle = '#dc2626';
            ctx.font = '600 12px Arial, sans-serif';
            ctx.fillText('Valid for 5 minutes • Save 12-digit UTR after payment', 210, 480);

            const dataUrl = canvas.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = safeName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            return true;
        }
    } catch (e) {
        // Canvas tainted by custom non-CORS QR image; fall back to blob/new tab
    }

    fetch(qrUrl)
        .then(r => r.blob())
        .then(blob => {
            const objUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = objUrl;
            a.download = safeName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
        })
        .catch(() => {
            window.open(qrUrl, '_blank', 'noopener,noreferrer');
        });
    return true;
}

function openProductModal(prod) {
    const modal = document.getElementById('productModal');
    if (!modal) return;

    stopUpiQrTimer();
    if (prod && prod.id) markItemsSeen(['prod_' + prod.id, 'offer_' + prod.id], true);
    const modalImgEl = document.getElementById('modalImg');
    if (modalImgEl) {
        modalImgEl.src = prod.img || 'images/Logo.png';
        modalImgEl.title = 'Tap to zoom';
        modalImgEl.onclick = () => {
            openScreenshotLightbox(
                prod.img || 'images/Logo.png',
                prod.name || 'Item',
                '',
                prod.isLimitedOffer ? '🔥 Limited Time Offer' : 'Product Preview'
            );
        };
    }
    const modalTitleEl = document.getElementById('modalTitle');
    if (modalTitleEl) {
        modalTitleEl.textContent = prod.name || 'Item';
        const customCol = getSafeNameColor(prod.nameColor);
        if (customCol) {
            modalTitleEl.style.setProperty('--prod-name-color', customCol);
            modalTitleEl.classList.add('has-custom-color');
        } else {
            modalTitleEl.style.removeProperty('--prod-name-color');
            modalTitleEl.classList.remove('has-custom-color');
        }
    }
    const descEl = document.getElementById('modalDesc');
    if (descEl) descEl.textContent = (prod.desc || '').trim() || 'Instant digital key delivery.';

    const tiersContainer = document.getElementById('modalTiersContainer');
    const selectedPriceEl = document.getElementById('modalSelectedPrice');
    const selectedDurEl = document.getElementById('modalSelectedDur');
    const buySheet = document.getElementById('buyCheckoutSheet');
    if (buySheet) buySheet.classList.add('hidden');
    tiersContainer.innerHTML = '';

    let selectedTier = null;
    const tiersList = Array.isArray(prod.tiers) ? prod.tiers : [];

    const fspStockPill = document.getElementById('fspStockStatusPill');
    const syncSelectedSummary = (tier) => {
        selectedTier = tier;
        if (selectedPriceEl) selectedPriceEl.textContent = tier ? (tier.price || '---') : '---';
        if (selectedDurEl) selectedDurEl.textContent = tier ? (tier.duration || '---') : '---';
        if (fspStockPill) {
            if (!tier) {
                fspStockPill.innerHTML = '<span class="live-dot out"></span>Unavailable';
                fspStockPill.classList.add('out-of-stock');
            } else if (prod.isLimitedOffer) {
                fspStockPill.innerHTML = '<span class="live-dot"></span>Limited Offer';
                fspStockPill.classList.remove('out-of-stock');
            } else {
                const cnt = getPlanStockCount(prod, tier.duration);
                if (cnt > 0) {
                    fspStockPill.innerHTML = '<span class="live-dot"></span>' + cnt + ' In Stock';
                    fspStockPill.classList.remove('out-of-stock');
                } else {
                    fspStockPill.innerHTML = '<span class="live-dot out"></span>Out of Stock';
                    fspStockPill.classList.add('out-of-stock');
                }
            }
        }
    };

    if (tiersList.length === 0) {
        tiersContainer.innerHTML = '<p style="grid-column: 1 / -1; color: var(--accent-red); font-size: 0.84rem; padding: 10px 0;">No plans available</p>';
        syncSelectedSummary(null);
    } else {
        tiersList.forEach((tier, index) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'plan-chip' + (index === 0 ? ' selected' : '');
            if (index === 0) syncSelectedSummary(tier);

            const tierStock = getPlanStockCount(prod, tier.duration);
            const stockLineHtml = prod.isLimitedOffer
                ? '<span class="plan-chip-stock in">🔥 Limited Time</span>'
                : ('<span class="plan-chip-stock ' + (tierStock > 0 ? 'in' : 'out') + '">' + (tierStock > 0 ? (tierStock + ' In Stock') : 'Out of Stock') + '</span>');
            chip.innerHTML =
                '<span class="plan-chip-dur">' + escapeHtml(tier.duration || 'Plan') + '</span>' +
                '<span class="plan-chip-pri">' + escapeHtml(tier.price || '') + '</span>' +
                stockLineHtml;

            chip.addEventListener('click', () => {
                tiersContainer.querySelectorAll('.plan-chip').forEach((c) => c.classList.remove('selected'));
                chip.classList.add('selected');
                syncSelectedSummary(tier);
            });

            tiersContainer.appendChild(chip);
        });
    }

    const methodsPanel = document.getElementById('buyMethodsPanel');
    const upiPanel = document.getElementById('buyUpiPanel');
    const successPanel = document.getElementById('buyOrderSuccessPanel');
    const btnAutoApi = document.getElementById('btnBuyAutoApi');
    const btnManualUpi = document.getElementById('btnBuyManualUpi');
    const btnOpenBuySheet = document.getElementById('btnOpenBuySheet');
    const btnCloseBuySheet = document.getElementById('btnCloseBuySheet');
    const btnBackToMethods = document.getElementById('btnBackToMethods');
    const btnDoneBuySheet = document.getElementById('btnDoneBuySheet');

    const closeBuySheetClean = () => {
        stopUpiQrTimer();
        if (buySheet) buySheet.classList.add('hidden');
    };

    const showSheetStep = (step) => {
        if (step !== 'upi') stopUpiQrTimer();
        if (methodsPanel) methodsPanel.classList.toggle('hidden', step !== 'methods');
        if (upiPanel) upiPanel.classList.toggle('hidden', step !== 'upi');
        if (successPanel) successPanel.classList.toggle('hidden', step !== 'success');
        const sheetCard = buySheet ? buySheet.querySelector('.fsp-buy-sheet-card') : null;
        if (sheetCard) sheetCard.scrollTop = 0;
    };

    if (btnOpenBuySheet && buySheet) {
        btnOpenBuySheet.onclick = () => {
            if (!selectedTier) return showCustomAlert('Please select a plan first.');
            const stTitle = document.getElementById('buySheetTitle');
            const stPlan = document.getElementById('buySheetPlan');
            const stPrice = document.getElementById('buySheetPrice');
            if (stTitle) stTitle.textContent = prod.name || 'Item';
            if (stPlan) {
                if (prod.isLimitedOffer) {
                    stPlan.textContent = (selectedTier.duration || 'Offer') + ' • 🔥 Limited Time';
                } else {
                    const sCnt = getPlanStockCount(prod, selectedTier.duration);
                    stPlan.textContent = (selectedTier.duration || 'Plan') + ' • ' + (sCnt > 0 ? (sCnt + ' In Stock') : 'Out of Stock');
                }
            }
            if (stPrice) stPrice.textContent = selectedTier.price || '---';

            if (btnAutoApi) {
                const autoOn = Boolean(storeSettings.autoPayEnabled && String(storeSettings.autoPayApiUrl || '').trim());
                btnAutoApi.classList.toggle('hidden', !autoOn);
            }
            if (btnManualUpi) {
                const upiOn = Boolean(storeSettings.upiEnabled && String(storeSettings.upiId || '').trim());
                btnManualUpi.classList.toggle('hidden', !upiOn);
            }
            showSheetStep('methods');
            buySheet.classList.remove('hidden');
        };
    }

    if (btnCloseBuySheet && buySheet) {
        btnCloseBuySheet.onclick = closeBuySheetClean;
        buySheet.onclick = (e) => {
            if (e.target === buySheet) closeBuySheetClean();
        };
    }
    if (btnBackToMethods) btnBackToMethods.onclick = () => showSheetStep('methods');
    if (btnDoneBuySheet) btnDoneBuySheet.onclick = closeBuySheetClean;
    const btnOpenHistSucc = document.getElementById('btnOpenHistoryFromSuccess');
    if (btnOpenHistSucc) {
        btnOpenHistSucc.onclick = () => {
            closeBuySheetClean();
            if (activeOrderWatchUnsub) { activeOrderWatchUnsub(); activeOrderWatchUnsub = null; }
            const prodModal = document.getElementById('productModal');
            if (prodModal) prodModal.classList.add('hidden');
            openPurchaseHistoryModal(true);
            try { history.replaceState({ historyOpen: true }, '', '#history_open'); } catch (e) {}
        };
    }

    // Auto Payment API Handler
    if (btnAutoApi) {
        btnAutoApi.onclick = async () => {
            if (!selectedTier) return;
            const rawApiUrl = String(storeSettings.autoPayApiUrl || '').trim();
            if (!rawApiUrl) return showCustomAlert('Auto Payment API is not configured yet.');

            const orderId = 'AZ' + Date.now().toString().slice(-8);
            const numAmt = extractNumericAmount(selectedTier.price) || '0';
            const buyerEmail = (currentUserProfile && currentUserProfile.email) || (auth.currentUser && auth.currentUser.email) || '';
            const buyerName = (currentUserProfile && currentUserProfile.name) || 'Customer';

            if (rawApiUrl.includes('{amount}') || rawApiUrl.includes('{order_id}')) {
                const resolvedUrl = rawApiUrl
                    .replace(/\{amount\}/g, encodeURIComponent(numAmt))
                    .replace(/\{order_id\}/g, encodeURIComponent(orderId))
                    .replace(/\{product\}/g, encodeURIComponent(prod.name || 'Item'))
                    .replace(/\{plan\}/g, encodeURIComponent(selectedTier.duration || 'Plan'))
                    .replace(/\{email\}/g, encodeURIComponent(buyerEmail));
                window.open(resolvedUrl, '_blank');
                return;
            }

            btnAutoApi.disabled = true;
            btnAutoApi.textContent = '⏳ Connecting...';
            try {
                const payload = {
                    order_id: orderId,
                    amount: numAmt,
                    product_name: prod.name || 'Item',
                    plan: selectedTier.duration || 'Plan',
                    customer_name: buyerName,
                    customer_email: buyerEmail,
                    api_key: String(storeSettings.autoPayApiKey || '').trim(),
                    merchant_id: String(storeSettings.autoPaySecret || '').trim(),
                    redirect_url: window.location.origin + '/?order=' + orderId
                };

                const res = await fetch(rawApiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(storeSettings.autoPayApiKey ? { 'Authorization': 'Bearer ' + String(storeSettings.autoPayApiKey).trim() } : {})
                    },
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => ({}));
                const payUrl = data.payment_url || data.url || data.checkout_url || (data.data && (data.data.payment_url || data.data.url));
                if (payUrl) {
                    const autoOrdObj = {
                        orderId,
                        method: 'auto_api',
                        status: 'pending',
                        productId: prod.id || '',
                        productName: prod.name || 'Item',
                        plan: selectedTier.duration || '',
                        price: selectedTier.price || '',
                        amount: numAmt,
                        buyerName,
                        buyerEmail,
                        uid: auth.currentUser ? auth.currentUser.uid : '',
                        createdAt: Date.now()
                    };
                    saveLocalOrderRecord(autoOrdObj);
                    addDoc(collection(db, "orders"), autoOrdObj).catch(() => {});
                    window.open(payUrl, '_blank');
                } else {
                    showCustomAlert('Gateway did not return a payment link. Check API URL & CORS settings in Admin Panel.');
                }
            } catch (err) {
                console.error('Auto Payment API error:', err);
                showCustomAlert('Could not connect to Auto Payment API. Please use Manual UPI instead.');
            } finally {
                btnAutoApi.disabled = false;
                btnAutoApi.textContent = '⚡ Pay Instantly (Auto)';
            }
        };
    }

    // Manual UPI Panel Handler (5-Min Live Timer, Expiry Lock, Download QR & Verification)
    if (btnManualUpi) {
        btnManualUpi.onclick = () => {
            if (!selectedTier) return;
            const upiId = String(storeSettings.upiId || '').trim();
            const upiName = String(storeSettings.upiName || 'AZ Carrom Store').trim();
            const customQr = String(storeSettings.upiQrUrl || '').trim();
            const numAmt = extractNumericAmount(selectedTier.price);
            const note = (prod.name || 'Order') + ' ' + (selectedTier.duration || '');

            const qrImg = document.getElementById('upiQrImg');
            const expiredMask = document.getElementById('upiQrExpiredMask');
            const timerPill = document.getElementById('upiTimerPill');
            const warnBanner = document.getElementById('upiWarningBanner');
            const idDisplay = document.getElementById('upiIdDisplay');
            const openUpiBtn = document.getElementById('btnOpenUpiApp');
            const dlQrBtn = document.getElementById('btnDownloadUpiQr');
            const refreshQrBtn = document.getElementById('btnRefreshUpiQr');
            const utrInput = document.getElementById('upiUtrInput');
            const contactInput = document.getElementById('upiBuyerContact');
            const submitBtn = document.getElementById('btnSubmitUpiOrder');

            let activeQrUrl = '';

            const startFreshUpiQrSession = () => {
                stopUpiQrTimer();
                upiQrExpired = false;
                const sessionRef = 'AZ' + Date.now().toString().slice(-8);

                const upiParams = new URLSearchParams({
                    pa: upiId,
                    pn: upiName,
                    cu: 'INR',
                    tr: sessionRef,
                    tn: note.slice(0, 40)
                });
                if (numAmt) upiParams.set('am', numAmt);
                const upiLink = 'upi://pay?' + upiParams.toString();

                activeQrUrl = customQr || ('https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=10&data=' + encodeURIComponent(upiLink));

                if (qrImg) {
                    if (!customQr) qrImg.crossOrigin = 'anonymous';
                    else qrImg.removeAttribute('crossorigin');
                    qrImg.src = activeQrUrl;
                    qrImg.classList.remove('expired');
                }
                if (expiredMask) expiredMask.classList.add('hidden');
                if (openUpiBtn) {
                    openUpiBtn.href = upiLink;
                    openUpiBtn.classList.remove('disabled-link');
                }
                if (dlQrBtn) dlQrBtn.disabled = false;
                if (submitBtn) submitBtn.disabled = false;

                if (warnBanner) {
                    warnBanner.className = 'upi-warning-banner';
                    warnBanner.textContent = '⚠️ Pay before timer ends';
                }

                const expiresAt = Date.now() + (5 * 60 * 1000);
                const tickTimer = () => {
                    const leftSec = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
                    const mins = String(Math.floor(leftSec / 60)).padStart(2, '0');
                    const secs = String(leftSec % 60).padStart(2, '0');

                    if (timerPill) {
                        timerPill.textContent = leftSec > 0 ? ('⏱️ ' + mins + ':' + secs) : '⛔ Expired';
                        timerPill.classList.toggle('warning', leftSec > 0 && leftSec <= 60);
                        timerPill.classList.toggle('expired', leftSec === 0);
                    }

                    if (leftSec > 0 && leftSec <= 60 && warnBanner) {
                        warnBanner.className = 'upi-warning-banner urgent';
                        warnBanner.textContent = '⏳ Expires in ' + leftSec + 's';
                    }

                    if (leftSec === 0) {
                        stopUpiQrTimer();
                        upiQrExpired = true;
                        if (qrImg) qrImg.classList.add('expired');
                        if (expiredMask) expiredMask.classList.remove('hidden');
                        if (dlQrBtn) dlQrBtn.disabled = true;
                        if (openUpiBtn) openUpiBtn.classList.add('disabled-link');
                        if (warnBanner) {
                            warnBanner.className = 'upi-warning-banner expired';
                            warnBanner.textContent = '❌ QR expired — Refresh to pay';
                        }
                    }
                };

                tickTimer();
                upiQrTimerInterval = setInterval(tickTimer, 1000);
            };

            if (idDisplay) idDisplay.textContent = upiId;
            if (utrInput) utrInput.value = '';
            if (contactInput) {
                contactInput.value = (currentUserProfile && currentUserProfile.email) || (auth.currentUser && auth.currentUser.email) || '';
            }

            if (refreshQrBtn) refreshQrBtn.onclick = startFreshUpiQrSession;

            if (dlQrBtn) {
                dlQrBtn.onclick = () => {
                    if (upiQrExpired) return showCustomAlert('This QR code has expired. Tap "Generate New QR" first.');
                    downloadUpiQrCard(qrImg, activeQrUrl, upiName, upiId, selectedTier.price || '');
                    const prev = dlQrBtn.textContent;
                    dlQrBtn.textContent = '✅ Saved QR';
                    setTimeout(() => { dlQrBtn.textContent = prev; }, 1600);
                };
            }

            const copyBtn = document.getElementById('btnCopyUpiId');
            if (copyBtn) {
                copyBtn.onclick = () => {
                    navigator.clipboard.writeText(upiId).catch(() => {});
                    copyBtn.textContent = 'Copied ✓';
                    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
                };
            }

            if (submitBtn) {
                submitBtn.onclick = async () => {
                    if (upiQrExpired) {
                        showCustomAlert('This payment session expired. Tap "Generate New QR" to start a fresh payment.');
                        return;
                    }
                    const utr = (utrInput ? utrInput.value : '').trim().replace(/\s+/g, '');
                    const contact = (contactInput ? contactInput.value : '').trim();
                    if (utr.length < 8) {
                        showCustomAlert('Please enter a valid 12-digit UPI UTR / Transaction Reference ID.');
                        return;
                    }
                    const orderId = 'AZ' + Date.now().toString().slice(-8);
                    const buyerEmailVal = (currentUserProfile && currentUserProfile.email) || (auth.currentUser && auth.currentUser.email) || (contact.includes('@') ? contact : '');
                    const orderObj = {
                        orderId,
                        method: 'manual_upi',
                        status: 'pending',
                        productId: prod.id || '',
                        productName: prod.name || 'Item',
                        plan: selectedTier.duration || '',
                        price: selectedTier.price || '',
                        amount: numAmt,
                        utr,
                        contact,
                        buyerName: (currentUserProfile && currentUserProfile.name) || 'Guest',
                        buyerEmail: buyerEmailVal,
                        uid: auth.currentUser ? auth.currentUser.uid : '',
                        createdAt: Date.now()
                    };

                    submitBtn.disabled = true;
                    submitBtn.textContent = '⏳ Submitting...';
                    saveLocalOrderRecord(orderObj);
                    let createdDocRef = null;
                    try {
                        createdDocRef = await addDoc(collection(db, "orders"), orderObj);
                    } catch (err) {
                        console.warn('Firestore orders write fallback:', err.code || err.message);
                    }

                    triggerEmailWebhook({
                        type: 'NEW_UPI_ORDER',
                        orderId,
                        productName: orderObj.productName,
                        plan: orderObj.plan,
                        price: orderObj.price,
                        utr,
                        buyerName: orderObj.buyerName,
                        buyerEmail: orderObj.buyerEmail,
                        subject: '💰 New UPI Order #' + orderId + ' - ' + orderObj.productName,
                        message: 'Order #' + orderId + ' | ' + orderObj.productName + ' (' + orderObj.plan + ') | Price: ' + orderObj.price + ' | UTR: ' + utr + ' | Buyer: ' + orderObj.buyerName + ' (' + orderObj.buyerEmail + ')'
                    });

                    const pendingView = document.getElementById('upiPendingView');
                    const deliveredView = document.getElementById('upiKeyDeliveredView');
                    if (pendingView) pendingView.classList.remove('hidden');
                    if (deliveredView) deliveredView.classList.add('hidden');

                    const summaryEl = document.getElementById('upiOrderSummaryText');
                    if (summaryEl) {
                        summaryEl.textContent = 'Order #' + orderId + ' • UTR: ' + utr + ' — Waiting for verification...';
                    }

                    const waProofBtn = document.getElementById('btnSendUtrWhatsApp');
                    if (waProofBtn) {
                        waProofBtn.onclick = () => {
                            const msg = 'Hello AZ Carrom Store! Payment Done ✅\nOrder: #' + orderId + '\nProduct: *' + orderObj.productName + '* (' + orderObj.plan + ')\nPrice: *' + orderObj.price + '*\nUTR: *' + utr + '*';
                            const cleanPhone = (storeSettings.whatsapp || "").toString().trim().replace(/[^0-9]/g, '');
                            window.open('https://api.whatsapp.com/send?phone=' + cleanPhone + '&text=' + encodeURIComponent(msg), '_blank');
                        };
                    }

                    if (activeOrderWatchUnsub) { activeOrderWatchUnsub(); activeOrderWatchUnsub = null; }
                    if (createdDocRef && auth.currentUser) {
                        activeOrderWatchUnsub = onSnapshot(createdDocRef, (snap) => {
                            if (!snap.exists()) return;
                            const d = snap.data();
                            if (d.status === 'approved' && d.deliveredKey) {
                                if (pendingView) pendingView.classList.add('hidden');
                                if (deliveredView) deliveredView.classList.remove('hidden');
                                const codeEl = document.getElementById('deliveredKeyText');
                                const metaEl = document.getElementById('deliveredKeyMeta');
                                const mailBadge = document.getElementById('deliveredEmailBadge');
                                const copyKeyBtn = document.getElementById('btnCopyDeliveredKey');
                                const doneDelBtn = document.getElementById('btnDoneDeliveredKey');

                                if (codeEl) codeEl.textContent = d.deliveredKey;
                                if (metaEl) metaEl.textContent = (d.productName || 'Key') + ' (' + (d.plan || '') + ') • Saved in Orders';
                                if (mailBadge) mailBadge.classList.toggle('hidden', !d.buyerEmail);
                                if (copyKeyBtn) {
                                    copyKeyBtn.onclick = () => {
                                        navigator.clipboard.writeText(d.deliveredKey).catch(() => {});
                                        copyKeyBtn.textContent = 'Copied ✓';
                                        setTimeout(() => { copyKeyBtn.textContent = 'Copy'; }, 1600);
                                    };
                                }
                                if (doneDelBtn) {
                                    doneDelBtn.onclick = closeBuySheetClean;
                                }
                                if (activeOrderWatchUnsub) { activeOrderWatchUnsub(); activeOrderWatchUnsub = null; }
                            } else if (d.status === 'rejected') {
                                if (summaryEl) summaryEl.textContent = '❌ Order #' + orderId + ' was rejected. Contact support on WhatsApp.';
                            }
                        }, () => {});
                    }

                    submitBtn.disabled = false;
                    submitBtn.textContent = '✅ Submit Payment & Verify';
                    showSheetStep('success');
                };
            }

            showSheetStep('upi');
            startFreshUpiQrSession();
        };
    }

    document.getElementById('btnBuyWhatsApp').onclick = () => {
        if (!selectedTier) return showCustomAlert('Please select a plan first.');
        const productName = (prod.name || '').trim();
        const tierDuration = (selectedTier.duration || '').trim();
        const tierPrice = (selectedTier.price || '').trim();

        const messageText = 'Hello AZ Carrom Store! I want to buy *' + productName + '* for *' + tierDuration + '*. Price: *' + tierPrice + '*.';
        const encodedMessage = encodeURIComponent(messageText);
        const cleanPhone = (storeSettings.whatsapp || "").toString().trim().replace(/[^0-9]/g, '');
        window.open('https://api.whatsapp.com/send?phone=' + cleanPhone + '&text=' + encodedMessage, '_blank');
    };

    document.getElementById('btnBuyTelegram').onclick = () => {
        if (!selectedTier) return showCustomAlert('Please select a plan first.');
        const productName = (prod.name || '').trim();
        const tierDuration = (selectedTier.duration || '').trim();
        const tierPrice = (selectedTier.price || '').trim();

        const messageText = 'Hello AZ Carrom Store! I want to buy *' + productName + '* for *' + tierDuration + '*. Price: *' + tierPrice + '*.';
        const encodedMessage = encodeURIComponent(messageText);
        const extractedUsername = extractTelegramUsername(storeSettings.telegram);
        window.open('https://t.me/' + extractedUsername + '?text=' + encodedMessage, '_blank');
    };

    const btnDownloadUpdate = document.getElementById('btnDownloadUpdate');
    if (btnDownloadUpdate) {
        if (prod.updateLink && prod.updateLink.trim() !== '') {
            btnDownloadUpdate.style.display = 'inline-flex';
            btnDownloadUpdate.onclick = () => window.open(prod.updateLink, '_blank');
        } else {
            btnDownloadUpdate.style.display = 'none';
        }
    }

    const bodyScroll = modal.querySelector('.fsp-body');
    if (bodyScroll) bodyScroll.scrollTop = 0;

    document.body.classList.add('modal-open-lock');
    modal.classList.remove('hidden');

    if (window.location.hash !== '#modal_open') {
        history.pushState({ modalOpen: true }, null, '#modal_open');
    }
}

// =========================================================================
// GIVEAWAY PAGE (Clean Bento Card Layout + "NEW 🔥" Badge)
// =========================================================================
function renderGiveawaysUser() {
    const list = document.getElementById('giveawayList');
    if (!list) return;
    list.innerHTML = '';

    if (giveaways.length === 0) {
        list.innerHTML = `
            <div class="glass-panel" style="padding: 40px 20px; text-align: center; border-radius: 14px;">
                <p style="color: var(--title-accent); font-weight: 600; font-size: 1rem; margin-bottom: 4px;">No Active Giveaways</p>
                <p style="color: var(--text-muted); font-size: 0.85rem;">No drops yet.</p>
            </div>
        `;
        return;
    }

    giveaways.forEach(give => {
        const giveKey = 'give_' + give.id;
        const newBadgeMarkup = isItemNew(give.createdAt, giveKey) ? `<span class="new-badge">NEW 🔥</span>` : '';
        const safeCol = getSafeNameColor(give.titleColor);
        const safeImg = escapeHtml(give.img || '');
        const safeLink = escapeHtml(give.link || '#');
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel';
        div.innerHTML = `
            ${safeImg ? `<img src="${safeImg}" class="tg-img" alt="Giveaway" onerror="this.style.display='none'">` : ''}
            <div class="tg-content">
                <h3 class="tg-title${safeCol ? ' has-custom-color' : ''}"${safeCol ? ` style="--prod-name-color:${safeCol};"` : ''}>${escapeHtml(give.title)}${newBadgeMarkup}</h3>
                <div class="az-neon-details-box" style="margin-bottom:14px;"><div class="az-neon-details-head">📋 Drop Details</div><div class="tg-desc az-neon-details-body" style="margin-bottom:0;">${escapeHtml(give.desc)}</div></div>
                <a href="${safeLink}" target="_blank" rel="noopener noreferrer" class="cyber-btn tg-btn" style="background: var(--accent-emerald); color: #fff; border: none;">Claim Drop</a>
            </div>
        `;
        div.querySelector('.tg-btn')?.addEventListener('click', () => {
            markItemsSeen(giveKey, false);
            div.querySelector('.new-badge')?.remove();
        });
        list.appendChild(div);
    });

    if (__azCurrentSpaRoute === 'giveaway.html') {
        scheduleMarkRouteItemsSeen('giveaway.html', 1400);
    }
}

// =========================================================================
// SETTINGS & DUAL-MODE SUPER ADMIN CONSOLE LOGIC
// =========================================================================
function openAdminPanelModal(skipPush = false) {
    if (!isSuperAdmin(auth.currentUser)) return;
    const modal = document.getElementById('adminDashboard');
    if (!modal) return;

    renderAdminData();
    document.body.classList.add('modal-open-lock');
    modal.classList.remove('hidden');

    if (!skipPush && window.location.hash !== '#admin_open') {
        history.pushState({ adminOpen: true }, null, '#admin_open');
    }
}

function closeAdminPanelModal(isFromPopState = false) {
    const modal = document.getElementById('adminDashboard');
    if (!modal || modal.classList.contains('hidden')) return;

    modal.classList.add('hidden');
    document.body.classList.remove('modal-open-lock');

    if (!isFromPopState && window.location.hash === '#admin_open') {
        history.back();
    }
}

function scrollAdminPageToTop(pageId) {
    const page = document.getElementById(pageId);
    if (page) page.scrollTo({ top: 0, behavior: 'smooth' });
}

function ensureAdminSwipeInner() {
    const track = document.getElementById('adminSwipeTrack');
    if (!track) return null;
    let inner = track.querySelector(':scope > .adm-swipe-inner');
    if (!inner) {
        inner = document.createElement('div');
        inner.className = 'adm-swipe-inner';
        const pages = Array.from(track.querySelectorAll(':scope > .adm-swipe-page'));
        pages.forEach(p => inner.appendChild(p));
        track.appendChild(inner);
    }
    return inner;
}

function goToAdminSwipePage(pageIdx, instant = false, durationMs = 0) {
    const track = document.getElementById('adminSwipeTrack');
    const inner = ensureAdminSwipeInner();
    const tabBtns = document.querySelectorAll('.adm-tab-btn');
    if (!track || !inner) return;
    const clamped = Math.max(0, Math.min(4, Number(pageIdx) || 0));
    __azAdminPageIdx = clamped;
    if (track.scrollLeft !== 0) track.scrollLeft = 0;
    AZPhysicsEngine.animateTo(inner, clamped, { instant, durationMs: durationMs || 190 });
    tabBtns.forEach((btn, idx) => btn.classList.toggle('active', idx === clamped));
}

function initSettingsAndAdminPage() {
    const loginError = document.getElementById('loginError');
    const googleSignInBtn = document.getElementById('googleSignInBtn');
    const userLogoutBtn = document.getElementById('userLogoutBtn');
    const btnCopyProfileRef = document.getElementById('btnCopyProfileRef');

    if (googleSignInBtn) {
        googleSignInBtn.addEventListener('click', async () => {
            if (loginError) loginError.classList.add('hidden');
            try {
                await signInWithGoogleSmart(azCreateGoogleProvider());
            } catch (error) {
                console.error("Google Sign-In Error:", error);
                if (loginError) {
                    loginError.textContent = 'Login Error (' + (error.code || 'Auth') + '): ' + error.message;
                    loginError.classList.remove('hidden');
                }
            }
        });
    }

    const handleSignOut = async () => {
        try {
            closeAdminPanelModal(true);
            { localStorage.removeItem('az_cache_user_profile'); currentUserProfile = null; await signOut(auth); if (typeof renderTournamentHub === 'function') renderTournamentHub(); }
        } catch (err) {
            console.error("Error signing out:", err);
        }
    };

    if (userLogoutBtn) userLogoutBtn.addEventListener('click', handleSignOut);

    if (btnCopyProfileRef) {
        btnCopyProfileRef.addEventListener('click', () => {
            const input = document.getElementById('profileRefInput');
            const toast = document.getElementById('refCopyToast');
            if (input) {
                navigator.clipboard.writeText(input.value).catch(() => {});
                if (toast) {
                    toast.classList.remove('hidden');
                    setTimeout(() => toast.classList.add('hidden'), 3000);
                }
            }
        });
    }

    const adminForm = document.getElementById('adminForm');
    if (adminForm) {
        adminForm.addEventListener('submit', (e) => e.preventDefault());
    }

    // 4-Page Locked 1-Step Transform Pager (Zero accidental slide while copying URLs!)
    const track = document.getElementById('adminSwipeTrack');
    const admInner = ensureAdminSwipeInner();
    const tabBtns = document.querySelectorAll('.adm-tab-btn');

    tabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            if (isEditableElement(document.activeElement)) {
                try { document.activeElement.blur(); } catch (e) {}
            }
            const idx = Number(btn.dataset.page || 0);
            goToAdminSwipePage(idx, false);
        });
    });

    if (track && admInner) {
        goToAdminSwipePage(__azAdminPageIdx, true);
        attachLockedOnePagePager({
            viewportEl: track,
            innerEl: admInner,
            pageCount: 5,
            getIndex: () => __azAdminPageIdx,
            onCommitIndex: (nextIdx, changed, meta) => {
                const clamped = Math.max(0, Math.min(4, Number(nextIdx) || 0));
                __azAdminPageIdx = clamped;
                if (!meta || !meta.handledTransform) {
                    goToAdminSwipePage(clamped, false, meta && meta.durationMs);
                } else {
                    document.querySelectorAll('.adm-tab-btn').forEach((btn, idx) => btn.classList.toggle('active', idx === clamped));
                }
            }
        });
    }

    setupProductForm();
    setupOfferForm();
    setupGiveawayForm();
    setupAdminTournamentManager();
    setupKeyStockForm();
    setupPaymentGatewayForm();
    setupSettingsForm();
    setupBackupAndRestore();
    setupSocialForm();
    setupAdminCosmeticsManager();
}

function renderAdminData() {
    if (!isSuperAdmin()) return;
    renderAdminProducts();
    renderAdminOffers();
    renderAdminGiveaways();
    renderAdminTournamentAll();
    renderAdminSocials(); 
    
    if (document.getElementById('setWhatsapp')) {
        document.getElementById('setWhatsapp').value = storeSettings.whatsapp || '';
    }
    if (document.getElementById('setTelegram')) {
        document.getElementById('setTelegram').value = storeSettings.telegram || '';
    }
    if (document.getElementById('setEmailWebhook')) {
        document.getElementById('setEmailWebhook').value = storeSettings.emailWebhookUrl || '';
    }
    if (document.getElementById('setAdTitle') && !document.getElementById('rewEditId')?.value) {
        document.getElementById('setAdTitle').value = storeSettings.adTitle || 'AZ Carrom VIP Sponsor';
    }
    if (document.getElementById('setAdPoints') && !document.getElementById('rewEditId')?.value) {
        document.getElementById('setAdPoints').value = storeSettings.adPoints || 10;
    }
    if (document.getElementById('setAdMediaUrl') && !document.getElementById('rewEditId')?.value) {
        document.getElementById('setAdMediaUrl').value = storeSettings.adMediaUrl || '';
            if (document.getElementById('setAdScriptCode')) {
                document.getElementById('setAdScriptCode').value = storeSettings.adScriptCode || '';
            if (document.getElementById('setAdCooldown')) document.getElementById('setAdCooldown').value = storeSettings.adCooldownSec || 30;
            if (document.getElementById('setAdDailyLimit')) document.getElementById('setAdDailyLimit').value = storeSettings.adDailyLimit || 25;
            if (document.getElementById('setSocialBarEnabled')) document.getElementById('setSocialBarEnabled').checked = Boolean(storeSettings.socialBarEnabled);
            if (document.getElementById('setSocialBarScript')) document.getElementById('setSocialBarScript').value = storeSettings.socialBarScript || '';
            updateAdRotationCountUI();
            }
    }
    if (document.getElementById('setAdCtaUrl')) {
        document.getElementById('setAdCtaUrl').value = storeSettings.adCtaUrl || '';
    }
}

// ================= ADMIN: PAYMENT GATEWAY (UPI & AUTO API) & ORDERS =================
function syncPaymentGatewayInputs() {
    const map = [
        ['setUpiId', storeSettings.upiId || ''],
        ['setUpiName', storeSettings.upiName || 'AZ Carrom Store'],
        ['setUpiQrUrl', storeSettings.upiQrUrl || ''],
        ['setAutoPayApiUrl', storeSettings.autoPayApiUrl || ''],
        ['setAutoPayVerifyUrl', storeSettings.autoPayVerifyUrl || ''],
        ['setAutoPayApiKey', storeSettings.autoPayApiKey || ''],
        ['setAutoPaySecret', storeSettings.autoPaySecret || '']
    ];
    map.forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
    });
    const upiToggle = document.getElementById('setUpiEnabled');
    if (upiToggle) upiToggle.checked = Boolean(storeSettings.upiEnabled);
    const autoToggle = document.getElementById('setAutoPayEnabled');
    if (autoToggle) autoToggle.checked = Boolean(storeSettings.autoPayEnabled);
}

function setupPaymentGatewayForm() {
    const form = document.getElementById('paymentGatewayForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!isSuperAdmin()) return;

        const updatedSettings = {
            ...storeSettings,
            upiEnabled: Boolean(document.getElementById('setUpiEnabled')?.checked),
            upiId: (document.getElementById('setUpiId')?.value || '').trim(),
            upiName: (document.getElementById('setUpiName')?.value || 'AZ Carrom Store').trim(),
            upiQrUrl: (document.getElementById('setUpiQrUrl')?.value || '').trim(),
            autoPayEnabled: Boolean(document.getElementById('setAutoPayEnabled')?.checked),
            autoPayApiUrl: (document.getElementById('setAutoPayApiUrl')?.value || '').trim(),
            autoPayVerifyUrl: (document.getElementById('setAutoPayVerifyUrl')?.value || '').trim(),
            autoPayApiKey: (document.getElementById('setAutoPayApiKey')?.value || '').trim(),
            autoPaySecret: (document.getElementById('setAutoPaySecret')?.value || '').trim()
        };

        try {
            await setDoc(doc(db, "settings", "global"), updatedSettings);
            storeSettings = updatedSettings;
            saveCache('az_cache_settings', storeSettings);
            const msg = document.getElementById('paymentGatewaySuccess');
            if (msg) {
                msg.classList.remove('hidden');
                setTimeout(() => msg.classList.add('hidden'), 3000);
            }
        } catch (err) {
            console.error('Error saving payment gateway:', err);
            showCustomAlert('Could not save Payment Gateway settings.');
        }
    });
}

// ================= ADMIN: KEY STOCK MANAGER & AUTO KEY DELIVERY =================
function syncKeyStockDropdowns() {
    const prodSelect = document.getElementById('keyProdSelect');
    const planSelect = document.getElementById('keyPlanSelect');
    if (!prodSelect || !planSelect) return;

    const prevProd = prodSelect.value;
    prodSelect.innerHTML = '';

    if (products.length === 0) {
        prodSelect.innerHTML = '<option value="">No products</option>';
        planSelect.innerHTML = '<option value="">No plans</option>';
        return;
    }

    products.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name || 'Product';
        prodSelect.appendChild(opt);
    });

    if (prevProd && products.some(p => p.id === prevProd)) {
        prodSelect.value = prevProd;
    }

    const populatePlans = () => {
        const selectedProd = products.find(p => p.id === prodSelect.value) || products[0];
        const prevPlan = planSelect.value;
        planSelect.innerHTML = '';
        const tiers = (selectedProd && Array.isArray(selectedProd.tiers) && selectedProd.tiers.length > 0)
            ? selectedProd.tiers
            : [{ duration: '1 Day' }, { duration: '7 Day' }, { duration: '15 Day' }, { duration: '30 Day' }];

        tiers.forEach((t) => {
            const opt = document.createElement('option');
            opt.value = String(t.duration || 'Plan').trim();
            opt.textContent = String(t.duration || 'Plan').trim() + (t.price ? (' (' + t.price + ')') : '');
            planSelect.appendChild(opt);
        });

        if (prevPlan && Array.from(planSelect.options).some(o => o.value === prevPlan)) {
            planSelect.value = prevPlan;
        }
    };

    prodSelect.onchange = populatePlans;
    populatePlans();
}

function setupKeyStockForm() {
    syncKeyStockDropdowns();
    const form = document.getElementById('keyStockForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!isSuperAdmin()) return;

        const prodId = document.getElementById('keyProdSelect')?.value || '';
        const planVal = (document.getElementById('keyPlanSelect')?.value || '').trim();
        const rawKeys = (document.getElementById('keyBulkInput')?.value || '');
        const prod = products.find(p => p.id === prodId);

        const lines = rawKeys.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (!prodId || !planVal || lines.length === 0) {
            showCustomAlert('Please select a product, plan, and enter at least 1 activation key.');
            return;
        }

        const btn = document.getElementById('btnAddKeysStock');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Saving...'; }

        try {
            const now = Date.now();
            for (const keyStr of lines) {
                await addDoc(collection(db, "keyStock"), {
                    productId: prodId,
                    productName: (prod && prod.name) || 'Product',
                    plan: planVal,
                    key: keyStr,
                    used: false,
                    createdAt: now
                });
            }
            const bulkEl = document.getElementById('keyBulkInput');
            if (bulkEl) bulkEl.value = '';
            const okEl = document.getElementById('keyStockSuccess');
            if (okEl) {
                okEl.textContent = '✅ ' + lines.length + ' Key(s) added to stock!';
                okEl.classList.remove('hidden');
                setTimeout(() => okEl.classList.add('hidden'), 3000);
            }
        } catch (err) {
            console.error('Error adding key stock:', err);
            showCustomAlert('Could not save keys! Please verify that keyStock rules are published in Firebase Firestore Rules.');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = '+ Add Keys to Stock'; }
        }
    });
}

function renderAdminKeyStock() {
    const totalEl = document.getElementById('admKeyStockTotal');
    const summaryEl = document.getElementById('adminKeyStockSummary');
    const listEl = document.getElementById('adminKeyStockList');

    const unusedKeys = keyStock.filter(k => !k.used);
    if (totalEl) totalEl.textContent = unusedKeys.length + ' Free';

    if (summaryEl) {
        if (unusedKeys.length === 0) {
            summaryEl.innerHTML = '<div class="adm-empty-note">No unused keys in stock</div>';
        } else {
            const counts = new Map();
            unusedKeys.forEach(k => {
                const label = (k.productName || 'Item') + ' • ' + (k.plan || 'Plan');
                counts.set(label, (counts.get(label) || 0) + 1);
            });
            summaryEl.innerHTML = Array.from(counts.entries()).map(([label, cnt]) =>
                '<span class="ks-chip">' + escapeHtml(label) + ' <strong>(' + cnt + ')</strong></span>'
            ).join('');
        }
    }

    if (!listEl) return;
    if (keyStock.length === 0) {
        listEl.innerHTML = '';
        return;
    }

    listEl.innerHTML = '';
    keyStock.slice(0, 40).forEach((k) => {
        const div = document.createElement('div');
        div.className = 'adm-order-card';
        div.innerHTML =
            '<div class="adm-order-top">' +
                '<span class="adm-order-id">' + escapeHtml(k.productName || 'Item') + ' • ' + escapeHtml(k.plan || '') + '</span>' +
                '<span class="adm-order-status ' + (k.used ? 'rejected' : 'approved') + '">' + (k.used ? 'Used' : 'Ready') + '</span>' +
            '</div>' +
            '<div class="ks-row-bottom">' +
                '<code class="ks-code-mini">' + escapeHtml(k.key || '') + '</code>' +
                '<button type="button" onclick="deleteKeyStockItem(\'' + k.id + '\')" class="adm-mini-btn del">Del</button>' +
            '</div>';
        listEl.appendChild(div);
    });
}

async function deleteKeyStockItem(keyDocId) {
    if (!isSuperAdmin()) return;
    try {
        await deleteDoc(doc(db, "keyStock", keyDocId));
    } catch (err) {
        console.error('Error deleting key:', err);
    }
}

function findMatchingUnusedKey(ord) {
    const targetProdId = String(ord.productId || '').trim();
    const targetProdName = String(ord.productName || '').trim().toLowerCase();
    const targetPlan = String(ord.plan || '').trim().toLowerCase();

    return keyStock.find(k => {
        if (k.used) return false;
        const planOk = String(k.plan || '').trim().toLowerCase() === targetPlan;
        if (!planOk) return false;
        if (targetProdId && k.productId === targetProdId) return true;
        return String(k.productName || '').trim().toLowerCase() === targetProdName;
    }) || null;
}

function promptManualKeyOnEmptyStock(ord) {
    return new Promise((resolve) => {
        const overlay = ensureCustomDialogModal();
        const box = document.getElementById('azCustomDialogBox');
        closeCustomDialogModal();

        box.innerHTML =
            '<div class="az-dialog-icon">🔑</div>' +
            '<h3 class="distinct-title az-dialog-title">Stock Empty</h3>' +
            '<p class="az-dialog-msg">No unused key in stock for "' + escapeHtml(ord.productName || '') + ' (' + escapeHtml(ord.plan || '') + ')". Enter a key below or leave blank to approve:</p>' +
            '<input type="text" id="azManualApproveKeyInput" class="cyber-input adm-input" placeholder="Paste activation key..." style="margin-bottom:14px;">' +
            '<div class="az-dialog-actions two-col">' +
                '<button type="button" id="azManKeyCancel" class="cyber-btn az-dialog-cancel-btn">Cancel</button>' +
                '<button type="button" id="azManKeySubmit" class="cyber-btn az-dialog-primary-btn">Deliver ✓</button>' +
            '</div>';

        overlay.classList.remove('hidden');
        const finish = (val) => {
            overlay.onclick = null;
            closeCustomDialogModal();
            resolve(val);
        };
        document.getElementById('azManKeyCancel')?.addEventListener('click', () => finish(null));
        document.getElementById('azManKeySubmit')?.addEventListener('click', () => {
            const val = (document.getElementById('azManualApproveKeyInput')?.value || '').trim();
            finish(val);
        });
        overlay.onclick = (e) => { if (e.target === overlay) finish(null); };
    });
}

function renderAdminOrders() {
    const list = document.getElementById('adminOrdersList');
    const countEl = document.getElementById('admOrdersCount');
    if (countEl) countEl.textContent = String(orders.length);
    if (!list) return;

    if (orders.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No orders yet</div>';
        return;
    }

    list.innerHTML = '';
    orders.slice(0, 30).forEach((ord) => {
        const st = ord.status || 'pending';
        const matchedKey = st === 'pending' ? findMatchingUnusedKey(ord) : null;
        const stockHint = st === 'pending'
            ? ('<div class="adm-item-sub" style="color:' + (matchedKey ? '#34d399' : '#fbbf24') + ';">' + (matchedKey ? '🔑 Key Ready' : '⚠️ Stock Empty') + '</div>')
            : '';
        const deliveredHtml = ord.deliveredKey
            ? '<div class="adm-item-sub" style="color:var(--accent-cyan);">🔑 ' + escapeHtml(ord.deliveredKey) + '</div>'
            : '';

        const div = document.createElement('div');
        div.className = 'adm-order-card';
        div.innerHTML =
            '<div class="adm-order-top">' +
                '<span class="adm-order-id">#' + escapeHtml(ord.orderId || ord.id.slice(0, 6)) + ' • ' + escapeHtml(ord.price || '') + '</span>' +
                '<span class="adm-order-status ' + escapeHtml(st) + '">' + escapeHtml(st) + '</span>' +
            '</div>' +
            '<div class="adm-item-title">' + escapeHtml(ord.productName || 'Order') + ' (' + escapeHtml(ord.plan || '') + ')</div>' +
            '<div class="adm-item-sub">UTR: ' + escapeHtml(ord.utr || 'API') + ' • ' + escapeHtml(ord.buyerName || 'Guest') + (ord.buyerEmail ? (' • ' + escapeHtml(ord.buyerEmail)) : '') + '</div>' +
            stockHint +
            deliveredHtml +
            '<div class="adm-order-actions">' +
                (st === 'pending'
                    ? '<button type="button" onclick="updateAdminOrderStatus(\'' + ord.id + '\', \'approved\')" class="adm-mini-btn approve">Approve ✓</button>' +
                      '<button type="button" onclick="updateAdminOrderStatus(\'' + ord.id + '\', \'rejected\')" class="adm-mini-btn del">Reject</button>'
                    : '') +
                '<button type="button" onclick="deleteAdminOrder(\'' + ord.id + '\')" class="adm-mini-btn del" style="margin-left:auto;">✕ Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

async function updateAdminOrderStatus(orderDocId, newStatus) {
    if (!isSuperAdmin()) return;
    const ord = orders.find(o => o.id === orderDocId);
    if (!ord) return;

    try {
        if (newStatus === 'approved') {
            let keyToSend = '';
            const stockItem = findMatchingUnusedKey(ord);

            if (stockItem) {
                keyToSend = stockItem.key;
                await updateDoc(doc(db, "keyStock", stockItem.id), {
                    used: true,
                    usedByOrderId: ord.orderId || orderDocId,
                    usedByEmail: ord.buyerEmail || '',
                    usedAt: Date.now()
                });
            } else {
                const manualKey = await promptManualKeyOnEmptyStock(ord);
                if (manualKey === null) return; // Admin cancelled
                keyToSend = manualKey;
            }

            await updateDoc(doc(db, "orders", orderDocId), {
                status: 'approved',
                deliveredKey: keyToSend,
                deliveredAt: Date.now(),
                reviewedAt: Date.now()
            });

            if (keyToSend) {
                dispatchKeyDeliveredEmail(ord, keyToSend);
                showCustomAlert({
                    icon: '🔑',
                    title: 'Key Delivered!',
                    message: 'Key "' + keyToSend + '" delivered to buyer Orders & email.'
                });
            }
        } else {
            await updateDoc(doc(db, "orders", orderDocId), {
                status: newStatus,
                reviewedAt: Date.now()
            });
        }
    } catch (err) {
        console.error('Error updating order status:', err);
        showCustomAlert('Could not update order status.');
    }
}

async function deleteAdminOrder(orderDocId) {
    if (!isSuperAdmin()) return;
    const ok = await showCustomConfirm({
        icon: '🗑️',
        title: 'Delete Order',
        message: 'Permanently delete this order?',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        danger: true
    });
    if (!ok) return;
    try {
        await deleteDoc(doc(db, "orders", orderDocId));
    } catch (err) {
        console.error('Error deleting order:', err);
        showCustomAlert('Could not delete order.');
    }
}

// Generic Title Color Picker Helper for Drops & Earn Forms
function bindColorSlider(prefix, hiddenId, inputId) {
    const slider = document.getElementById(prefix + 'ColorSlider');
    if (!slider) return;
    slider.querySelectorAll('.prod-color-swatch').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectAdminTitleColor(prefix, hiddenId, inputId, btn.dataset.color || '');
        });
    });
    slider.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    slider.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
}

function selectAdminTitleColor(prefix, hiddenId, inputId, colorVal) {
    const safeColor = getSafeNameColor(colorVal);
    const hiddenEl = document.getElementById(hiddenId);
    const labelEl = document.getElementById(prefix + 'ColorLabel');
    const titleInput = document.getElementById(inputId);
    if (hiddenEl) hiddenEl.value = safeColor;

    let matchedLabel = 'Default';
    document.querySelectorAll('#' + prefix + 'ColorSlider .prod-color-swatch').forEach((btn) => {
        const isMatch = (btn.dataset.color || '') === safeColor;
        btn.classList.toggle('active', isMatch);
        if (isMatch) matchedLabel = btn.dataset.label || 'Default';
    });

    if (labelEl) {
        labelEl.textContent = matchedLabel;
        labelEl.style.color = safeColor || 'var(--text-secondary)';
    }
    if (titleInput) {
        titleInput.style.color = safeColor || '';
    }
}

// ================= ADMIN: CHECKOUT & EMAIL WEBHOOK SETTINGS TAB =================
function setupSettingsForm() {
    const form = document.getElementById('settingsForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!isSuperAdmin()) return;
        
        const updatedSettings = {
            ...storeSettings,
            whatsapp: document.getElementById('setWhatsapp').value.trim(),
            telegram: document.getElementById('setTelegram').value.trim(),
            emailWebhookUrl: document.getElementById('setEmailWebhook').value.trim()
        };
        
        try {
            await setDoc(doc(db, "settings", "global"), updatedSettings);
            storeSettings = updatedSettings;
            
            const successMsg = document.getElementById('settingsSuccess');
            if (successMsg) {
                successMsg.classList.remove('hidden');
                setTimeout(() => successMsg.classList.add('hidden'), 3000);
            }
        } catch (error) {
            console.error("Error saving settings:", error);
            showCustomAlert("Error saving settings. Check console.");
        }
    });
}

// ================= ADMIN: UNIFIED EARN REWARDS & 15S ADS TAB =================
function setupRewardsAndAdForm() {
    bindColorSlider('rew', 'rewTitleColor', 'rewTitle');
    const adScriptInput = document.getElementById('setAdScriptCode');
    if (adScriptInput) {
        adScriptInput.addEventListener('input', updateAdRotationCountUI);
        updateAdRotationCountUI();
    }
    const rewForm = document.getElementById('rewardForm');
    if (rewForm) {
        rewForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            await saveRewardData();
        });
    }

    const cancelBtn = document.getElementById('rewCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetRewardForm);
}

function renderAdminRewards() {
    const list = document.getElementById('adminRewardList');
    const countEl = document.getElementById('admRewCount');
    if (countEl) countEl.textContent = String(rewards.length);
    if (!list) return;
    list.innerHTML = '';

    if (rewards.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No rewards</div>';
        return;
    }

    rewards.forEach(rew => {
        const div = document.createElement('div');
        div.className = 'adm-item-card';
        div.innerHTML =
            '<img src="' + escapeHtml(rew.img || 'images/Logo.png') + '" class="adm-item-thumb" alt="" onerror="this.src=\'https://placehold.co/80x80/0d1428/00f3ff?text=VIP\'">' +
            '<div class="adm-item-info">' +
                ((() => { const rc = getSafeNameColor(rew.titleColor); return '<div class="adm-item-title"' + (rc ? ' style="color:' + rc + ';"' : '') + '>' + escapeHtml(rew.title || 'Reward') + '</div>'; })()) +
                '<div class="adm-item-sub">💎 ' + (Number(rew.pointsCost) || 50) + ' • +' + (Number(rew.adPoints || storeSettings.adPoints) || 10) + '/ad</div>' +
            '</div>' +
            '<div class="adm-item-btns">' +
                '<button type="button" onclick="editReward(\'' + rew.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteReward(\'' + rew.id + '\')" class="adm-mini-btn del">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

async function saveRewardData() {
    if (!isSuperAdmin()) return;

    const editId = document.getElementById('rewEditId').value;
    const adTitleVal = (document.getElementById('setAdTitle')?.value || 'AZ Carrom VIP Sponsor').trim();
    const adPointsVal = Number(document.getElementById('setAdPoints')?.value) || 10;
    const adMediaUrlVal = (document.getElementById('setAdMediaUrl')?.value || '').trim();
    const adScriptCodeVal = (document.getElementById('setAdScriptCode')?.value || '').trim();
    const adCooldownVal = Math.max(5, Number(document.getElementById('setAdCooldown')?.value) || 30);
    const adDailyLimitVal = Math.max(1, Number(document.getElementById('setAdDailyLimit')?.value) || 25);
    const socialBarEnabledVal = Boolean(document.getElementById('setSocialBarEnabled')?.checked);
    const socialBarScriptVal = (document.getElementById('setSocialBarScript')?.value || '').trim();

    const rewData = {
        title: document.getElementById('rewTitle').value.trim(),
        titleColor: getSafeNameColor(document.getElementById('rewTitleColor')?.value || ''),
        pointsCost: Number(document.getElementById('rewPointsCost').value) || 50,
        img: document.getElementById('rewImageUrl').value.trim(),
        secretLink: document.getElementById('rewSecretLink').value.trim(),
        desc: document.getElementById('rewDesc').value.trim(),
        adTitle: adTitleVal,
        adPoints: adPointsVal,
        adMediaUrl: adMediaUrlVal,
        adScriptCode: adScriptCodeVal,
        adCooldownSec: adCooldownVal,
        adDailyLimit: adDailyLimitVal
    };

    const updatedGlobalSettings = {
        ...storeSettings,
        adTitle: adTitleVal,
        adPoints: adPointsVal,
        adMediaUrl: adMediaUrlVal,
        adScriptCode: adScriptCodeVal,
        adCooldownSec: adCooldownVal,
        adDailyLimit: adDailyLimitVal,
        socialBarEnabled: socialBarEnabledVal,
        socialBarScript: socialBarScriptVal
    };

    try {
        // Save global 15s Ad settings and Reward document simultaneously
        await setDoc(doc(db, "settings", "global"), updatedGlobalSettings);
        storeSettings = updatedGlobalSettings;
        saveCache('az_cache_settings', storeSettings);

        if (editId) {
            const existing = rewards.find(r => r.id === editId);
            rewData.createdAt = (existing && existing.createdAt) ? existing.createdAt : Date.now();
            await updateDoc(doc(db, "rewards", editId), rewData);
        } else {
            rewData.createdAt = Date.now();
            await addDoc(collection(db, "rewards"), rewData);
            dispatchNewPostEmailAlert("VIP Reward", rewData.title, rewData.desc);
        }

        const msg = document.getElementById('adConfigSuccess');
        if (msg) {
            msg.classList.remove('hidden');
            setTimeout(() => msg.classList.add('hidden'), 3000);
        }

        resetRewardForm();
    } catch (err) {
        console.error("Error saving reward & ad post:", err);
    }
}

function editReward(id) {
    const rew = rewards.find(r => r.id === id);
    if (!rew) return;

    document.getElementById('rewEditId').value = rew.id;
    document.getElementById('rewTitle').value = rew.title || '';
    selectAdminTitleColor('rew', 'rewTitleColor', 'rewTitle', rew.titleColor || '');
    document.getElementById('rewPointsCost').value = rew.pointsCost || 50;
    document.getElementById('rewImageUrl').value = rew.img || '';
    document.getElementById('rewSecretLink').value = rew.secretLink || '';
    document.getElementById('rewDesc').value = rew.desc || '';

    if (document.getElementById('setAdMediaUrl')) {
        document.getElementById('setAdMediaUrl').value = rew.adMediaUrl !== undefined ? rew.adMediaUrl : (storeSettings.adMediaUrl || '');
        if (document.getElementById('setAdScriptCode')) {
            document.getElementById('setAdScriptCode').value = rew.adScriptCode !== undefined ? rew.adScriptCode : (storeSettings.adScriptCode || '');
        }
    }
    if (document.getElementById('setAdTitle')) {
        document.getElementById('setAdTitle').value = rew.adTitle || storeSettings.adTitle || 'AZ Carrom VIP Sponsor';
    }
    if (document.getElementById('setAdPoints')) {
        document.getElementById('setAdPoints').value = rew.adPoints || storeSettings.adPoints || 10;
    }

    document.getElementById('rewardFormTitle').textContent = "Edit Reward";
    document.getElementById('rewSubmitBtn').textContent = "Update Reward";
    updateAdRotationCountUI();
    document.getElementById('rewCancelBtn').classList.remove('hidden');
    goToAdminSwipePage(3);
    switchAdminEarnSubTab('rewards');
    scrollAdminPageToTop('adminPageRewards');
}

async function deleteReward(id) {
    if (!isSuperAdmin()) return;
    if (await showCustomConfirm({ icon: '🗑️', title: 'Confirm Delete', message: "Delete this unlockable reward?", confirmText: 'Delete', cancelText: 'Cancel', danger: true })) {
        try {
            await deleteDoc(doc(db, "rewards", id));
        } catch (err) {
            console.error("Error deleting reward:", err);
        }
    }
}

function resetRewardForm() {
    const form = document.getElementById('rewardForm');
    if (form) form.reset();
    document.getElementById('rewEditId').value = '';
    selectAdminTitleColor('rew', 'rewTitleColor', 'rewTitle', '');
    if (document.getElementById('setAdTitle')) {
        document.getElementById('setAdTitle').value = storeSettings.adTitle || 'AZ Carrom VIP Sponsor';
    }
    if (document.getElementById('setAdPoints')) {
        document.getElementById('setAdPoints').value = storeSettings.adPoints || 10;
    }
    if (document.getElementById('setAdMediaUrl')) {
        document.getElementById('setAdMediaUrl').value = storeSettings.adMediaUrl || '';
            if (document.getElementById('setAdScriptCode')) {
                document.getElementById('setAdScriptCode').value = storeSettings.adScriptCode || '';
            if (document.getElementById('setAdCooldown')) document.getElementById('setAdCooldown').value = storeSettings.adCooldownSec || 30;
            if (document.getElementById('setAdDailyLimit')) document.getElementById('setAdDailyLimit').value = storeSettings.adDailyLimit || 25;
            if (document.getElementById('setSocialBarEnabled')) document.getElementById('setSocialBarEnabled').checked = Boolean(storeSettings.socialBarEnabled);
            if (document.getElementById('setSocialBarScript')) document.getElementById('setSocialBarScript').value = storeSettings.socialBarScript || '';
            updateAdRotationCountUI();
            }
    }
    document.getElementById('rewardFormTitle').textContent = "Add Reward";
    document.getElementById('rewSubmitBtn').textContent = "Publish Reward";
    document.getElementById('rewCancelBtn').classList.add('hidden');
}

// ================= ADMIN: 1-CLICK DATABASE BACKUP & RESTORE =================
function setupBackupAndRestore() {
    const btnExport = document.getElementById('btnExportBackup');
    const btnImport = document.getElementById('btnImportBackup');
    const fileInput = document.getElementById('backupFileInput');
    const statusMsg = document.getElementById('backupStatusMsg');

    if (btnExport) {
        btnExport.addEventListener('click', () => {
            if (!isSuperAdmin()) return;

            const backupPayload = {
                exportedAt: Date.now(),
                storeSettings,
                products,
                limitedOffers,
                giveaways,
                tournaments,
                tourneyRulesDoc,
                rewards,
                socialLinks
            };

            const jsonString = JSON.stringify(backupPayload, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = url;
            a.download = 'az_carrom_backup.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }

    if (btnImport && fileInput) {
        btnImport.addEventListener('click', async () => {
            if (!isSuperAdmin()) return;

            const file = fileInput.files && fileInput.files[0];
            if (!file) {
                showCustomAlert("Please select a backup .json file first!");
                return;
            }

            const reader = new FileReader();
            reader.onload = async (event) => {
                if (!isSuperAdmin()) return;
                try {
                    const backupData = JSON.parse(event.target.result);
                    btnImport.disabled = true;
                    btnImport.textContent = "⏳ Restoring Database...";

                    if (backupData.storeSettings && typeof backupData.storeSettings === 'object') {
                        await setDoc(doc(db, "settings", "global"), {
                            ...storeSettings,
                            ...backupData.storeSettings
                        });
                    }

                    if (Array.isArray(backupData.products)) {
                        for (const item of backupData.products) {
                            const { id, ...data } = item;
                            const payload = { ...data, createdAt: data.createdAt || Date.now() };
                            if (id) {
                                await setDoc(doc(db, "products", String(id)), payload);
                            } else {
                                await addDoc(collection(db, "products"), payload);
                            }
                        }
                    }

                    if (Array.isArray(backupData.limitedOffers)) {
                        for (const item of backupData.limitedOffers) {
                            const { id, ...data } = item;
                            const payload = { ...data, createdAt: data.createdAt || Date.now() };
                            if (id) await setDoc(doc(db, "offers", String(id)), payload);
                            else await addDoc(collection(db, "offers"), payload);
                        }
                    }

                    if (Array.isArray(backupData.giveaways)) {
                        for (const item of backupData.giveaways) {
                            const { id, ...data } = item;
                            const payload = { ...data, createdAt: data.createdAt || Date.now() };
                            if (id) {
                                await setDoc(doc(db, "giveaways", String(id)), payload);
                            } else {
                                await addDoc(collection(db, "giveaways"), payload);
                            }
                        }
                    }

                    if (Array.isArray(backupData.rewards)) {
                        for (const item of backupData.rewards) {
                            const { id, ...data } = item;
                            const payload = { ...data, createdAt: data.createdAt || Date.now() };
                            if (id) {
                                await setDoc(doc(db, "rewards", String(id)), payload);
                            } else {
                                await addDoc(collection(db, "rewards"), payload);
                            }
                        }
                    }

                    if (Array.isArray(backupData.socialLinks)) {
                        for (const item of backupData.socialLinks) {
                            const { id, ...data } = item;
                            if (id) {
                                await setDoc(doc(db, "socials", String(id)), data);
                            } else {
                                await addDoc(collection(db, "socials"), data);
                            }
                        }
                    }

                    if (Array.isArray(backupData.tournaments)) {
                        for (const item of backupData.tournaments) {
                            const { id, ...data } = item;
                            const payload = { ...data, createdAt: data.createdAt || Date.now() };
                            if (id) {
                                await setDoc(doc(db, "tournaments", String(id)), payload);
                            } else {
                                await addDoc(collection(db, "tournaments"), payload);
                            }
                        }
                    }

                    if (backupData.tourneyRulesDoc && typeof backupData.tourneyRulesDoc === 'object') {
                        await setDoc(doc(db, "settings", "tournamentRules"), backupData.tourneyRulesDoc);
                    }

                    fileInput.value = '';
                    if (statusMsg) {
                        statusMsg.textContent = "Database Restored Successfully!";
                        statusMsg.style.color = "var(--accent-emerald)";
                        statusMsg.classList.remove('hidden');
                        setTimeout(() => statusMsg.classList.add('hidden'), 4000);
                    }
                } catch (err) {
                    console.error("Error restoring database from backup:", err);
                    if (statusMsg) {
                        statusMsg.textContent = "Failed to restore backup. Invalid JSON or permission error.";
                        statusMsg.style.color = "var(--accent-red)";
                        statusMsg.classList.remove('hidden');
                    }
                } finally {
                    btnImport.disabled = false;
                    btnImport.textContent = "📤 Restore JSON";
                }
            };
            reader.readAsText(file);
        });
    }
}

// ================= ADMIN: FLOATING SOCIAL LINKS =================
function renderAdminSocials() {
    const list = document.getElementById('adminSocialList');
    if (!list) return;
    list.innerHTML = '';

    if (socialLinks.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No links</div>';
        return;
    }

    socialLinks.forEach(soc => {
        const div = document.createElement('div');
        div.className = 'adm-item-card';
        div.innerHTML =
            '<img src="' + escapeHtml(soc.img || 'images/Logo.png') + '" class="adm-item-thumb" alt="" onerror="this.src=\'https://placehold.co/80x80/0d1428/00f3ff?text=AZ\'">' +
            '<div class="adm-item-info">' +
                '<div class="adm-item-title">' + escapeHtml(soc.url) + '</div>' +
            '</div>' +
            '<div class="adm-item-btns">' +
                '<button type="button" onclick="editSocialLink(\'' + soc.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteSocialLink(\'' + soc.id + '\')" class="adm-mini-btn del">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

/* AZ_ADMIN_COSMETICS_V1_9_START */
function knockOutSolidFrameBackground(ctx, size) {
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    const total = size * size;
    const idxAt = (x, y) => (y * size + x) * 4;

    // 1. Check if outer border already has real transparency
    let borderTransparent = 0;
    let borderTotal = 0;
    for (let x = 0; x < size; x += 2) {
        if (d[idxAt(x, 1) + 3] < 200) borderTransparent++;
        if (d[idxAt(x, size - 2) + 3] < 200) borderTransparent++;
        borderTotal += 2;
    }
    const hasAlphaOuter = (borderTransparent / Math.max(1, borderTotal)) > 0.15;

    // Helper: BFS flood-fill starting from seed coordinates
    const floodClear = (seeds, matchFn, featherFn) => {
        const visited = new Uint8Array(total);
        const cleared = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0, tail = 0;

        for (let s = 0; s < seeds.length; s++) {
            const p = seeds[s];
            if (p < 0 || p >= total || visited[p]) continue;
            const o = p * 4;
            if (d[o + 3] < 20 || matchFn(d[o], d[o + 1], d[o + 2])) {
                visited[p] = 1;
                queue[tail++] = p;
            }
        }

        while (head < tail) {
            const p = queue[head++];
            const o = p * 4;
            d[o + 3] = 0;
            cleared[p] = 1;

            const x = p % size;
            const y = (p - x) / size;
            const nbs = [
                x > 0 ? p - 1 : -1,
                x < size - 1 ? p + 1 : -1,
                y > 0 ? p - size : -1,
                y < size - 1 ? p + size : -1
            ];
            for (let k = 0; k < 4; k++) {
                const np = nbs[k];
                if (np === -1 || visited[np]) continue;
                const no = np * 4;
                if (d[no + 3] < 20 || matchFn(d[no], d[no + 1], d[no + 2])) {
                    visited[np] = 1;
                    queue[tail++] = np;
                }
            }
        }

        // Smooth 1px anti-alias feathering along cleared edges
        if (featherFn) {
            for (let p = 0; p < total; p++) {
                if (cleared[p]) continue;
                const o = p * 4;
                if (d[o + 3] === 0) continue;
                const x = p % size;
                const y = (p - x) / size;
                const touchesCleared =
                    (x > 0 && cleared[p - 1]) ||
                    (x < size - 1 && cleared[p + 1]) ||
                    (y > 0 && cleared[p - size]) ||
                    (y < size - 1 && cleared[p + size]);
                if (touchesCleared && featherFn(d[o], d[o + 1], d[o + 2])) {
                    d[o + 3] = Math.round(d[o + 3] * 0.32);
                }
            }
        }
    };

    // 2. Clear solid outer background (black, white, or uniform corner color) if opaque
    if (!hasAlphaOuter) {
        const corners = [idxAt(2, 2), idxAt(size - 3, 2), idxAt(2, size - 3), idxAt(size - 3, size - 3)];
        let bgR = 0, bgG = 0, bgB = 0;
        corners.forEach(c => { bgR += d[c]; bgG += d[c + 1]; bgB += d[c + 2]; });
        bgR = Math.round(bgR / 4);
        bgG = Math.round(bgG / 4);
        bgB = Math.round(bgB / 4);

        const isDarkBg = Math.max(bgR, bgG, bgB) < 62;
        const isLightBg = Math.min(bgR, bgG, bgB) > 200;

        const outerSeeds = [];
        for (let x = 0; x < size; x++) {
            outerSeeds.push(x, (size - 1) * size + x);
        }
        for (let y = 1; y < size - 1; y++) {
            outerSeeds.push(y * size, y * size + (size - 1));
        }

        const outerMatch = (r, g, b) => {
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            const sat = mx - mn;
            if (isDarkBg) return mx < 56 && sat < 26;
            if (isLightBg) return mn > 200 && sat < 28;
            return (Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB)) < 75;
        };
        const outerFeather = (r, g, b) => {
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            if (isDarkBg) return mx < 92 && (mx - mn) < 32;
            if (isLightBg) return mn > 175 && (mx - mn) < 34;
            return (Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB)) < 120;
        };
        floodClear(outerSeeds, outerMatch, outerFeather);
    }

    // 3. Check & punch out solid opaque center hole (so avatar ALWAYS shows clearly inside the frame!)
    const cx = Math.floor(size / 2);
    const cy = Math.floor(size / 2);
    let cSumA = 0, cSumR = 0, cSumG = 0, cSumB = 0, cCnt = 0;
    for (let dy = -6; dy <= 6; dy += 2) {
        for (let dx = -6; dx <= 6; dx += 2) {
            const o = idxAt(cx + dx, cy + dy);
            cSumR += d[o]; cSumG += d[o + 1]; cSumB += d[o + 2]; cSumA += d[o + 3];
            cCnt++;
        }
    }
    const avgA = cSumA / Math.max(1, cCnt);
    if (avgA > 180) {
        const cR = cSumR / cCnt, cG = cSumG / cCnt, cB = cSumB / cCnt;
        const cMax = Math.max(cR, cG, cB), cMin = Math.min(cR, cG, cB);
        const isDarkCenter = cMax < 88 && (cMax - cMin) < 30;
        const isLightCenter = cMin > 195 && (cMax - cMin) < 30;

        if (isDarkCenter || isLightCenter) {
            const centerSeeds = [];
            for (let dy = -5; dy <= 5; dy++) {
                for (let dx = -5; dx <= 5; dx++) {
                    centerSeeds.push((cy + dy) * size + (cx + dx));
                }
            }
            const centerMatch = (r, g, b) => {
                const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
                const sat = mx - mn;
                // Wide neutral threshold cleans dark/white centers AND faint gray watermarks cleanly
                if (isDarkCenter) return mx < 96 && sat < 30;
                return mn > 192 && sat < 30;
            };
            const centerFeather = (r, g, b) => {
                const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
                if (isDarkCenter) return mx < 120 && (mx - mn) < 38;
                return mn > 170 && (mx - mn) < 38;
            };
            floodClear(centerSeeds, centerMatch, centerFeather);
        }
    }

    ctx.putImageData(imgData, 0, 0);
}

function renderCosmeticImgToDataUrl(img, isFrame = false, autoCutout = true) {
    const size = isFrame ? 220 : 150;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, size, size);

    if (isFrame) {
        const scale = Math.min(size / img.width, size / img.height);
        const dw = Math.round(img.width * scale);
        const dh = Math.round(img.height * scale);
        ctx.drawImage(img, Math.round((size - dw) / 2), Math.round((size - dh) / 2), dw, dh);
        if (autoCutout) {
            try { knockOutSolidFrameBackground(ctx, size); } catch (e) {}
        }
        let out = canvas.toDataURL('image/webp', 0.86);
        if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/png');
        return out;
    } else {
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        return canvas.toDataURL('image/jpeg', 0.80);
    }
}

function compressCosmeticFileToDataUrl(file, isFrame = false, autoCutout = true) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Read failed'));
        reader.onload = (ev) => {
            const img = new Image();
            img.onerror = () => reject(new Error('Invalid image'));
            img.onload = () => resolve(renderCosmeticImgToDataUrl(img, isFrame, autoCutout));
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function fixExistingCustomFrameBg(frameId) {
    if (!isSuperAdmin()) return;
    const target = dynamicCustomFrames.find(f => f && f.id === frameId);
    if (!target || !target.src) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => showCustomAlert('Could not process this image URL. Delete it and re-upload from your gallery.');
    img.onload = async () => {
        try {
            const fixedSrc = renderCosmeticImgToDataUrl(img, true, true);
            const nextFr = dynamicCustomFrames.map(f => (f && f.id === frameId) ? { ...f, src: fixedSrc } : f);
            await setDoc(doc(db, "settings", "cosmetics"), {
                avatars: dynamicCustomAvatars,
                frames: nextFr,
                updatedAt: Date.now()
            });
            if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
            showInAppNotifToast('✨ Frame Fixed!', 'Solid background removed — avatar will now show cleanly inside!', fixedSrc, 'admin.html');
        } catch (err) {
            showCustomAlert('Could not clean this external URL due to CORS. Please delete it and upload from your phone gallery.');
        }
    };
    img.src = target.src;
}

function renderAdminCosmeticsList() {
    const avGrid = document.getElementById('adminCustomAvatarsGrid');
    const frGrid = document.getElementById('adminCustomFramesGrid');
    const avCnt = document.getElementById('admCustomAvCnt');
    const frCnt = document.getElementById('admCustomFrCnt');
    const totalPill = document.getElementById('admCosmeticsCount');

    if (avCnt) avCnt.textContent = String(dynamicCustomAvatars.length);
    if (frCnt) frCnt.textContent = String(dynamicCustomFrames.length);
    if (totalPill) totalPill.textContent = (dynamicCustomAvatars.length + dynamicCustomFrames.length) + ' Custom';

    if (avGrid) {
        if (dynamicCustomAvatars.length === 0) {
            avGrid.innerHTML = '<div class="adm-empty-note" style="grid-column:1/-1;padding:10px;">No custom avatars yet</div>';
        } else {
            avGrid.innerHTML = dynamicCustomAvatars.map(a =>
                '<div class="adm-cosmetic-tile">' +
                    '<img src="' + escapeHtml(a.src) + '" alt="' + escapeHtml(a.label || 'Avatar') + '" style="border-radius:50%;object-fit:cover;">' +
                    '<button type="button" class="adm-cosmetic-del" data-ctype="avatar" data-cid="' + escapeHtml(a.id) + '" title="Delete">✕</button>' +
                '</div>'
            ).join('');
        }
    }

    if (frGrid) {
        if (dynamicCustomFrames.length === 0) {
            frGrid.innerHTML = '<div class="adm-empty-note" style="grid-column:1/-1;padding:10px;">No custom frames yet</div>';
        } else {
            frGrid.innerHTML = dynamicCustomFrames.map(f =>
                '<div class="adm-cosmetic-tile">' +
                    '<img src="' + escapeHtml(f.src) + '" alt="' + escapeHtml(f.label || 'Frame') + '">' +
                    '<button type="button" class="adm-cosmetic-fix" data-cid="' + escapeHtml(f.id) + '" title="Auto-Remove Solid BG">🪄</button>' +
                    '<button type="button" class="adm-cosmetic-del" data-ctype="frame" data-cid="' + escapeHtml(f.id) + '" title="Delete">✕</button>' +
                '</div>'
            ).join('');
        }
    }

    document.querySelectorAll('.adm-cosmetic-fix').forEach(btn => {
        btn.onclick = () => fixExistingCustomFrameBg(btn.dataset.cid || '');
    });

    document.querySelectorAll('.adm-cosmetic-del').forEach(btn => {
        btn.onclick = async () => {
            if (!isSuperAdmin()) return;
            const cType = btn.dataset.ctype;
            const cId = btn.dataset.cid;
            const ok = await showCustomConfirm({
                icon: '🗑️',
                title: 'Delete ' + (cType === 'frame' ? 'Frame' : 'Avatar'),
                message: 'Remove this custom ' + cType + ' from all user profiles?',
                confirmText: 'Delete',
                cancelText: 'Cancel',
                danger: true
            });
            if (!ok) return;
            const nextAv = cType === 'avatar' ? dynamicCustomAvatars.filter(x => x.id !== cId) : dynamicCustomAvatars;
            const nextFr = cType === 'frame' ? dynamicCustomFrames.filter(x => x.id !== cId) : dynamicCustomFrames;
            try {
                await setDoc(doc(db, "settings", "cosmetics"), {
                    avatars: nextAv,
                    frames: nextFr,
                    updatedAt: Date.now()
                });
            } catch (err) {
                showCustomAlert('Could not delete item.');
            }
        };
    });
}

function setupAdminCosmeticsManager() {
    renderAdminCosmeticsList();
    const form = document.getElementById('cosmeticsForm');
    if (!form) return;

    const typeSel = document.getElementById('cosmeticTypeSelect');
    const labelInp = document.getElementById('cosmeticLabelInput');
    const fileInp = document.getElementById('cosmeticFileInput');
    const urlInp = document.getElementById('cosmeticUrlInput');
    const cutoutWrap = document.getElementById('cosmeticCutoutWrap');
    const cutoutChk = document.getElementById('cosmeticAutoCutout');
    const sampleAv = document.getElementById('cosmeticSampleAv');
    const prevImg = document.getElementById('cosmeticPreviewImg');
    const saveBtn = document.getElementById('btnSaveCosmetic');
    const toastEl = document.getElementById('cosmeticSuccessToast');

    let pendingDataUrl = '';
    let selectedRawFile = null;

    const syncModePreviewUi = () => {
        const isFrame = (typeSel?.value === 'frame');
        if (cutoutWrap) cutoutWrap.classList.toggle('hidden', !isFrame);
        if (sampleAv) sampleAv.classList.toggle('hidden', !isFrame);
    };

    const reprocessSelectedFile = async () => {
        if (!selectedRawFile) return;
        try {
            const isFrame = (typeSel?.value === 'frame');
            const autoCut = Boolean(!cutoutChk || cutoutChk.checked);
            pendingDataUrl = await compressCosmeticFileToDataUrl(selectedRawFile, isFrame, autoCut);
            if (prevImg) prevImg.src = pendingDataUrl;
            if (urlInp) urlInp.value = '';
        } catch (err) {
            showCustomAlert('Could not read that image. Please try another file.');
        }
    };

    typeSel?.addEventListener('change', () => {
        syncModePreviewUi();
        if (selectedRawFile) reprocessSelectedFile();
    });
    cutoutChk?.addEventListener('change', () => {
        if (selectedRawFile) reprocessSelectedFile();
    });

    fileInp?.addEventListener('change', async () => {
        const f = fileInp.files && fileInp.files[0];
        if (!f) return;
        selectedRawFile = f;
        await reprocessSelectedFile();
    });

    urlInp?.addEventListener('input', () => {
        const u = urlInp.value.trim();
        if (u) {
            selectedRawFile = null;
            pendingDataUrl = '';
            if (fileInp) fileInp.value = '';
            if (prevImg) prevImg.src = u;
        }
    });

    syncModePreviewUi();

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!isSuperAdmin()) return;

        const cType = typeSel?.value === 'frame' ? 'frame' : 'avatar';
        const rawUrl = (urlInp?.value || '').trim();
        const finalSrc = pendingDataUrl || rawUrl;

        if (!finalSrc) {
            showCustomAlert('Please select a photo from your gallery or paste an image URL first.');
            return;
        }
        if ((dynamicCustomAvatars.length + dynamicCustomFrames.length) >= 55) {
            showCustomAlert('Maximum 55 custom items reached. Delete an unused item first.');
            return;
        }

        const customLabel = (labelInp?.value || '').trim() || (cType === 'frame' ? 'VIP Frame' : 'VIP Avatar');
        const newItem = {
            id: (cType === 'frame' ? 'cfr_' : 'cav_') + Date.now(),
            label: customLabel,
            src: finalSrc,
            createdAt: Date.now()
        };

        const nextAv = cType === 'avatar' ? [newItem, ...dynamicCustomAvatars] : dynamicCustomAvatars;
        const nextFr = cType === 'frame' ? [newItem, ...dynamicCustomFrames] : dynamicCustomFrames;

        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ Publishing...'; }
        try {
            await setDoc(doc(db, "settings", "cosmetics"), {
                avatars: nextAv,
                frames: nextFr,
                updatedAt: Date.now()
            });
            pendingDataUrl = '';
            selectedRawFile = null;
            form.reset();
            syncModePreviewUi();
            if (prevImg) prevImg.src = 'images/Logo.png';
            if (toastEl) {
                toastEl.classList.remove('hidden');
                setTimeout(() => toastEl.classList.add('hidden'), 2600);
            }
            if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
        } catch (err) {
            console.error('Error saving cosmetic:', err);
            showCustomAlert('Could not publish image. Try a smaller image or URL.');
        } finally {
            if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '+ Publish Avatar / Frame'; }
        }
    });
}
/* AZ_ADMIN_COSMETICS_V1_9_END */

function setupSocialForm() {
    const form = document.getElementById('socialForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const imgUrl = document.getElementById('socImageUrl').value;
        await saveSocialData(imgUrl);
    });

    const cancelBtn = document.getElementById('socCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetSocialForm);
}

async function saveSocialData(imgUrl) {
    if (!isSuperAdmin()) return;

    const editId = document.getElementById('socEditId').value;
    const socData = { 
        url: document.getElementById('socUrl').value,
        img: imgUrl || ''
    };

    try {
        if (editId) {
            await updateDoc(doc(db, "socials", editId), socData);
        } else {
            await addDoc(collection(db, "socials"), socData);
        }
        resetSocialForm();
    } catch (error) {
        console.error("Error saving social link:", error);
    }
}

function editSocialLink(id) {
    const soc = socialLinks.find(s => s.id === id);
    if (!soc) return;
    document.getElementById('socEditId').value = soc.id;
    document.getElementById('socUrl').value = soc.url;
    document.getElementById('socImageUrl').value = soc.img || '';
    
    document.getElementById('socialFormTitle').textContent = "Edit Link";
    document.getElementById('socSubmitBtn').textContent = "Update Link";
    document.getElementById('socCancelBtn').classList.remove('hidden');
    goToAdminSwipePage(4);
    scrollAdminPageToTop('adminPageMore');
}

async function deleteSocialLink(id) {
    if (!isSuperAdmin()) return;
    if (await showCustomConfirm({ icon: '🗑️', title: 'Confirm Delete', message: "Delete this floating social link?", confirmText: 'Delete', cancelText: 'Cancel', danger: true })) {
        try {
            await deleteDoc(doc(db, "socials", id));
        } catch (error) {
            console.error("Error deleting social link:", error);
        }
    }
}

function resetSocialForm() {
    document.getElementById('socialForm').reset();
    document.getElementById('socEditId').value = '';
    document.getElementById('socialFormTitle').textContent = "Social Links";
    document.getElementById('socSubmitBtn').textContent = "Save Link";
    document.getElementById('socCancelBtn').classList.add('hidden');
}

// ================= ADMIN: PRODUCTS TAB (WITH NAME COLOR PICKER) =================
function selectAdminProductColor(colorVal) {
    const safeColor = getSafeNameColor(colorVal);
    const hiddenInput = document.getElementById('prodNameColor');
    const labelEl = document.getElementById('prodColorLabel');
    const nameInput = document.getElementById('prodName');
    if (hiddenInput) hiddenInput.value = safeColor;

    let matchedLabel = 'Default';
    document.querySelectorAll('#prodColorSlider .prod-color-swatch').forEach((btn) => {
        const isMatch = (btn.dataset.color || '') === safeColor;
        btn.classList.toggle('active', isMatch);
        if (isMatch) matchedLabel = btn.dataset.label || 'Default';
    });

    if (labelEl) {
        labelEl.textContent = matchedLabel;
        labelEl.style.color = safeColor || 'var(--text-secondary)';
    }
    if (nameInput) {
        nameInput.style.color = safeColor || '';
    }
}

function renderAdminProducts() {
    const list = document.getElementById('adminProductList');
    const countEl = document.getElementById('admProdCount');
    if (countEl) countEl.textContent = String(products.length);
    if (!list) return;
    if (productsLoadError) {
        const code = escapeHtml(productsLoadError.code || "unknown");
        list.innerHTML = '<div class="adm-empty-note" style="color:var(--accent-red);">Load error (' + code + ')</div>';
        return;
    }
    list.innerHTML = '';

    if (products.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No products</div>';
        return;
    }

    products.forEach(prod => {
        const tierCount = Array.isArray(prod.tiers) ? prod.tiers.length : 0;
        const firstPrice = tierCount > 0 ? prod.tiers[0].price : '---';
        const customCol = getSafeNameColor(prod.nameColor);
        const titleStyle = customCol ? ' style="color:' + customCol + ';"' : '';

        const div = document.createElement('div');
        div.className = 'adm-item-card';
        div.innerHTML =
            '<img src="' + escapeHtml(prod.img || 'images/Logo.png') + '" class="adm-item-thumb" alt="" onerror="this.src=\'https://placehold.co/80x80/0d1428/00f3ff?text=AZ\'">' +
            '<div class="adm-item-info">' +
                '<div class="adm-item-title"' + titleStyle + '>' + escapeHtml(prod.name || 'Item') + '</div>' +
                '<div class="adm-item-sub">' + escapeHtml(firstPrice) + ' • ' + tierCount + ' Plans</div>' +
            '</div>' +
            '<div class="adm-item-btns">' +
                '<button type="button" onclick="editProduct(\'' + prod.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteProduct(\'' + prod.id + '\')" class="adm-mini-btn del">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

function appendAdminTierRow(dur = '', pri = '') {
    const container = document.getElementById('adminTiersContainer');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'adm-tier-row';
    row.innerHTML =
        '<input type="text" class="cyber-input adm-input admin-tier-dur" placeholder="7 Days" value="' + escapeHtml(dur) + '" required>' +
        '<input type="text" class="cyber-input adm-input admin-tier-pri" placeholder="₹199" value="' + escapeHtml(pri) + '" required>' +
        '<button type="button" class="remove-tier-btn" onclick="this.parentElement.remove()" title="Remove">&times;</button>';
    container.appendChild(row);
}

function setupProductForm() {
    const addTierBtn = document.getElementById('addTierBtn');
    if (addTierBtn) addTierBtn.addEventListener('click', () => appendAdminTierRow());

    const colorSlider = document.getElementById('prodColorSlider');
    if (colorSlider) {
        colorSlider.querySelectorAll('.prod-color-swatch').forEach((btn) => {
            btn.addEventListener('click', () => {
                selectAdminProductColor(btn.dataset.color || '');
            });
        });
        // Prevent horizontal swipe conflict with 4-page Admin Pager
        colorSlider.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        colorSlider.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
    }

    const form = document.getElementById('productForm');
    if (!form) return;

    if (document.getElementById('adminTiersContainer') && document.getElementById('adminTiersContainer').children.length === 0) {
        appendAdminTierRow();
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const imgUrl = document.getElementById('prodImageUrl').value;
        await saveProductData(imgUrl);
    });

    const cancelBtn = document.getElementById('prodCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetProductForm);
}

async function saveProductData(imgUrl) {
    if (!isSuperAdmin()) return;

    const editId = document.getElementById('prodEditId').value;
    const tierRows = document.querySelectorAll('#adminTiersContainer .adm-tier-row, #adminTiersContainer .tier-row');
    const extractedTiers = [];

    tierRows.forEach(row => {
        const dur = row.querySelector('.admin-tier-dur').value.trim();
        const pri = row.querySelector('.admin-tier-pri').value.trim();
        extractedTiers.push({ duration: dur, price: pri });
    });

    const prodData = {
        name: document.getElementById('prodName').value.trim(),
        nameColor: getSafeNameColor(document.getElementById('prodNameColor')?.value || ''),
        desc: document.getElementById('prodDesc').value.trim(),
        updateLink: document.getElementById('productUpdateLink').value.trim(),
        tiers: extractedTiers,
        img: imgUrl || ''
    };

    try {
        if (editId) {
            let existing = products.find(p => p.id === editId);
            prodData.createdAt = (existing && existing.createdAt) ? existing.createdAt : Date.now();
            await updateDoc(doc(db, "products", editId), prodData);
        } else {
            prodData.createdAt = Date.now();
            await addDoc(collection(db, "products"), prodData);
            dispatchNewPostEmailAlert("Product", prodData.name, prodData.desc);
        }
        resetProductForm();
    } catch (error) {
        console.error("Error saving product:", error);
    }
}

function editProduct(id) {
    const prod = products.find(p => p.id === id);
    if (!prod) return;

    document.getElementById('prodEditId').value = prod.id;
    document.getElementById('prodName').value = prod.name || '';
    document.getElementById('prodDesc').value = prod.desc || '';
    document.getElementById('productUpdateLink').value = prod.updateLink || '';
    document.getElementById('prodImageUrl').value = prod.img || '';
    selectAdminProductColor(prod.nameColor || '');

    const container = document.getElementById('adminTiersContainer');
    container.innerHTML = '';
    if (prod.tiers && prod.tiers.length > 0) {
        prod.tiers.forEach(t => appendAdminTierRow(t.duration, t.price));
    } else {
        appendAdminTierRow();
    }

    document.getElementById('productFormTitle').textContent = "Edit Product";
    document.getElementById('prodSubmitBtn').textContent = "Update Product";
    document.getElementById('prodCancelBtn').classList.remove('hidden');
    goToAdminSwipePage(0);
    scrollAdminPageToTop('adminPageProducts');
}

async function deleteProduct(id) {
    if (!isSuperAdmin()) return;

    if (await showCustomConfirm({ icon: '🗑️', title: 'Confirm Delete', message: "Delete this product from catalog?", confirmText: 'Delete', cancelText: 'Cancel', danger: true })) {
        try {
            await deleteDoc(doc(db, "products", id));
        } catch (error) {
            console.error("Error deleting product:", error);
        }
    }
}

function resetProductForm() {
    document.getElementById('productForm').reset();
    document.getElementById('prodEditId').value = '';
    selectAdminProductColor('');
    document.getElementById('adminTiersContainer').innerHTML = '';
    appendAdminTierRow();
    document.getElementById('productFormTitle').textContent = "Add Product";
    document.getElementById('prodSubmitBtn').textContent = "Save Product";
    document.getElementById('prodCancelBtn').classList.add('hidden');
}

// ================= ADMIN: GIVEAWAYS TAB =================
function renderAdminGiveaways() {
    const list = document.getElementById('adminGiveawayList');
    const countEl = document.getElementById('admGiveCount');
    if (countEl) countEl.textContent = String(giveaways.length);
    if (!list) return;
    list.innerHTML = '';

    if (giveaways.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No drops</div>';
        return;
    }

    giveaways.forEach(give => {
        const div = document.createElement('div');
        div.className = 'adm-item-card';
        div.innerHTML =
            '<img src="' + escapeHtml(give.img || 'images/Logo.png') + '" class="adm-item-thumb" alt="" onerror="this.src=\'https://placehold.co/80x80/0d1428/00f3ff?text=DROP\'">' +
            '<div class="adm-item-info">' +
                ((() => { const gc = getSafeNameColor(give.titleColor); return '<div class="adm-item-title"' + (gc ? ' style="color:' + gc + ';"' : '') + '>' + escapeHtml(give.title || 'Drop') + '</div>'; })()) +
                '<div class="adm-item-sub">' + escapeHtml((give.desc || '').slice(0, 40)) + '</div>' +
            '</div>' +
            '<div class="adm-item-btns">' +
                '<button type="button" onclick="editGiveaway(\'' + give.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteGiveaway(\'' + give.id + '\')" class="adm-mini-btn del">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

function setupGiveawayForm() {
    bindColorSlider('give', 'giveTitleColor', 'giveTitle');
    const form = document.getElementById('giveawayForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const imgUrl = document.getElementById('giveImageUrl').value;
        await saveGiveawayData(imgUrl);
    });
    
    const cancelBtn = document.getElementById('giveCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetGiveawayForm);
}

async function saveGiveawayData(imgUrl) {
    if (!isSuperAdmin()) return;

    const editId = document.getElementById('giveEditId').value;
    const giveData = {
        title: document.getElementById('giveTitle').value.trim(),
        titleColor: getSafeNameColor(document.getElementById('giveTitleColor')?.value || ''),
        desc: document.getElementById('giveDesc').value.trim(),
        link: document.getElementById('giveLink').value.trim(),
        img: imgUrl || ''
    };

    try {
        if (editId) {
            let existing = giveaways.find(g => g.id === editId);
            giveData.createdAt = (existing && existing.createdAt) ? existing.createdAt : Date.now();
            await updateDoc(doc(db, "giveaways", editId), giveData);
        } else {
            giveData.createdAt = Date.now();
            await addDoc(collection(db, "giveaways"), giveData);
            dispatchNewPostEmailAlert("Giveaway Drop", giveData.title, giveData.desc);
        }
        resetGiveawayForm();
    } catch (error) {
        console.error("Error saving giveaway:", error);
    }
}

function editGiveaway(id) {
    const give = giveaways.find(g => g.id === id);
    if (!give) return;
    document.getElementById('giveEditId').value = give.id;
    document.getElementById('giveTitle').value = give.title;
    selectAdminTitleColor('give', 'giveTitleColor', 'giveTitle', give.titleColor || '');
    document.getElementById('giveDesc').value = give.desc;
    document.getElementById('giveLink').value = give.link;
    document.getElementById('giveImageUrl').value = give.img || '';
    
    document.getElementById('giveawayFormTitle').textContent = "Edit Drop";
    document.getElementById('giveSubmitBtn').textContent = "Update Drop";
    document.getElementById('giveCancelBtn').classList.remove('hidden');
    goToAdminSwipePage(2);
    scrollAdminPageToTop('adminPageGiveaways');
}

async function deleteGiveaway(id) {
    if (!isSuperAdmin()) return;

    if (await showCustomConfirm({ icon: '🗑️', title: 'Confirm Delete', message: "Delete this giveaway drop?", confirmText: 'Delete', cancelText: 'Cancel', danger: true })) {
        try {
            await deleteDoc(doc(db, "giveaways", id));
        } catch (error) {
            console.error("Error deleting giveaway:", error);
        }
    }
}

function resetGiveawayForm() {
    document.getElementById('giveawayForm').reset();
    document.getElementById('giveEditId').value = '';
    selectAdminTitleColor('give', 'giveTitleColor', 'giveTitle', '');
    document.getElementById('giveawayFormTitle').textContent = "Add Drop";
    document.getElementById('giveSubmitBtn').textContent = "Publish Drop";
    document.getElementById('giveCancelBtn').classList.add('hidden');
}

/* AZ_TASKS_ENGINE_V13_5_START */
function getStartedTaskIdsSet() {
    const arr = loadCache('az_started_tasks');
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
}

function markTaskStartedLocal(taskId) {
    const set = getStartedTaskIdsSet();
    set.add(String(taskId));
    saveCache('az_started_tasks', Array.from(set).slice(-100));
}

function getLocalTaskSubsMap() {
    const obj = loadCache('az_my_task_subs');
    return (obj && typeof obj === 'object') ? obj : {};
}

function saveLocalTaskSub(taskId, subObj) {
    const map = getLocalTaskSubsMap();
    map[String(taskId)] = subObj;
    saveCache('az_my_task_subs', map);
}

function getUserSubForTask(taskId) {
    const live = myTaskSubs.find(s => s.taskId === taskId);
    if (live) return live;
    const localMap = getLocalTaskSubsMap();
    return localMap[String(taskId)] || null;
}

function setupEarnSubTabs() {
    const tabTasks = document.getElementById('earnTabTasks');
    const tabRewards = document.getElementById('earnTabRewards');
    const panelTasks = document.getElementById('earnTasksPanel');
    const panelRewards = document.getElementById('earnRewardsPanel');
    if (!tabTasks || !tabRewards || !panelTasks || !panelRewards) return;

    const activate = (mode) => {
        const isTasks = (mode === 'tasks');
        tabTasks.classList.toggle('active', isTasks);
        tabRewards.classList.toggle('active', !isTasks);
        panelTasks.classList.toggle('hidden', !isTasks);
        panelRewards.classList.toggle('hidden', isTasks);
    };

    tabTasks.onclick = () => activate('tasks');
    tabRewards.onclick = () => activate('rewards');
}

function renderEarnTasks() {
    const list = document.getElementById('earnTasksList');
    const countBadge = document.getElementById('earnTasksCountBadge');
    if (countBadge) {
        if (tasks.length > 0) {
            countBadge.textContent = String(tasks.length);
            countBadge.classList.remove('hidden');
        } else {
            countBadge.classList.add('hidden');
        }
    }
    if (!list) return;
    list.innerHTML = '';

    if (tasks.length === 0) {
        list.innerHTML =
            '<div class="glass-panel" style="padding: 28px 18px; text-align: center; border-radius: 18px;">' +
                '<p style="color: var(--title-accent); font-weight: 700; font-size: 0.94rem;">No Tasks Yet</p>' +
                '<p style="color: var(--text-muted); font-size: 0.78rem; margin-top: 4px;">Check back soon for new tasks.</p>' +
            '</div>';
        return;
    }

    const startedSet = getStartedTaskIdsSet();

    tasks.forEach((task) => {
        const sub = getUserSubForTask(task.id);
        const st = sub ? (sub.status || 'pending') : (startedSet.has(task.id) ? 'started' : 'new');
        const safeCol = getSafeNameColor(task.titleColor);
        const newTag = isItemNew(task.createdAt) ? '<span class="ecc-new-tag">NEW</span>' : '';
        const ptsText = Number(task.points) > 0 ? (' + ' + Number(task.points) + ' Pts') : '';

        let btnLabel = 'Start →';
        let btnCls = 'watch-ad';
        if (st === 'started') { btnLabel = '📩 Submit'; btnCls = 'claim-ready'; }
        else if (st === 'pending') { btnLabel = '⏳ Pending'; btnCls = 'task-pending'; }
        else if (st === 'approved') { btnLabel = '✅ Done'; btnCls = 'claim-ready'; }
        else if (st === 'rejected') { btnLabel = '↻ Retry'; btnCls = 'task-retry'; }

        const card = document.createElement('div');
        card.className = 'earn-compact-card task-compact-card' + (st === 'approved' ? ' unlocked' : '');
        card.innerHTML =
            '<div class="ecc-top-row">' +
                '<img src="' + escapeHtml(task.img || 'images/Logo.png') + '" class="ecc-thumb" alt="' + escapeHtml(task.title) + '" onerror="this.src=\'https://placehold.co/96x96/0d1428/00f3ff?text=TASK\'">' +
                '<div class="ecc-info">' +
                    '<div class="ecc-title-row">' +
                        '<h3 class="ecc-title' + (safeCol ? ' has-custom-color' : '') + '"' + (safeCol ? ' style="--prod-name-color:' + safeCol + ';"' : '') + '>' + escapeHtml(task.title || 'Task') + '</h3>' +
                        newTag +
                    '</div>' +
                    '<div class="tcc-desc-preview">' + escapeHtml((task.desc || '').slice(0, 68)) + '</div>' +
                '</div>' +
            '</div>' +
            '<div class="ecc-bottom-row">' +
                '<span class="tcc-reward-pill">💵 ' + escapeHtml(task.reward || '₹0') + ptsText + '</span>' +
                '<button type="button" class="cyber-btn ecc-action-btn ' + btnCls + '">' + btnLabel + '</button>' +
            '</div>';

        card.addEventListener('click', () => openTaskDetailModal(task));
        list.appendChild(card);
    });
}

function openTaskDetailModal(task) {
    if (!auth.currentUser || !currentUserProfile) {
        openUniversalLoginModal();
        return;
    }

    const modal = document.getElementById('taskDetailModal');
    if (!modal) return;

    const mainWrap = document.getElementById('tdMainWrap');
    const successWrap = document.getElementById('tdSuccessWrap');
    const imgEl = document.getElementById('tdImg');
    const titleEl = document.getElementById('tdTitle');
    const rewardEl = document.getElementById('tdRewardPill');
    const descEl = document.getElementById('tdDesc');
    const startWrap = document.getElementById('tdStartWrap');
    const submitWrap = document.getElementById('tdSubmitWrap');
    const startBtn = document.getElementById('tdStartBtn');
    const reopenBtn = document.getElementById('tdReopenBtn');
    const noteInput = document.getElementById('tdNoteInput');
    const submitBtn = document.getElementById('tdSubmitBtn');
    const successSub = document.getElementById('tdSuccessSub');
    const waBtn = document.getElementById('tdWaBtn');
    const tgBtn = document.getElementById('tdTgBtn');
    const doneBtn = document.getElementById('tdDoneBtn');
    const closeBtn = document.getElementById('tdCloseBtn');

    const closeModal = () => modal.classList.add('hidden');
    if (closeBtn) closeBtn.onclick = closeModal;
    if (doneBtn) doneBtn.onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    const bindContactButtons = (noteStr) => {
        const uName = currentUserProfile.name || 'Player';
        const uHandle = currentUserProfile.username || '@player';
        const uEmail = currentUserProfile.email || (auth.currentUser && auth.currentUser.email) || '';
        const msg = 'Hello AZ Carrom Store! I completed a task ✅\nTask: *' + (task.title || 'Task') + '* (' + (task.reward || '') + ')\nUsername: *' + uHandle + '* (' + uName + ')\nEmail: ' + uEmail + (noteStr ? ('\nNote: ' + noteStr) : '');
        const encoded = encodeURIComponent(msg);

        if (waBtn) {
            waBtn.onclick = () => {
                const cleanPhone = (storeSettings.whatsapp || '').toString().trim().replace(/[^0-9]/g, '');
                window.open('https://api.whatsapp.com/send?phone=' + cleanPhone + '&text=' + encoded, '_blank');
            };
        }
        if (tgBtn) {
            tgBtn.onclick = () => {
                const tgUser = extractTelegramUsername(storeSettings.telegram);
                window.open('https://t.me/' + tgUser + '?text=' + encoded, '_blank');
            };
        }
    };

    const existingSub = getUserSubForTask(task.id);
    if (existingSub && (existingSub.status === 'pending' || existingSub.status === 'approved')) {
        if (mainWrap) mainWrap.classList.add('hidden');
        if (successWrap) successWrap.classList.remove('hidden');
        if (successSub) {
            successSub.textContent = existingSub.status === 'approved'
                ? 'Verified ✓ This task has been approved by Admin.'
                : 'Your details were sent to Admin automatically. Message Admin for fast verification.';
        }
        bindContactButtons(existingSub.note || '');
        modal.classList.remove('hidden');
        return;
    }

    if (mainWrap) mainWrap.classList.remove('hidden');
    if (successWrap) successWrap.classList.add('hidden');

    if (imgEl) {
        if (task.img && task.img.trim()) {
            imgEl.src = task.img;
            imgEl.classList.remove('hidden');
        } else {
            imgEl.src = '';
            imgEl.classList.add('hidden');
        }
    }
    if (titleEl) {
        titleEl.textContent = task.title || 'Task';
        const c = getSafeNameColor(task.titleColor);
        if (c) {
            titleEl.style.setProperty('--prod-name-color', c);
            titleEl.classList.add('has-custom-color');
        } else {
            titleEl.style.removeProperty('--prod-name-color');
            titleEl.classList.remove('has-custom-color');
        }
    }
    if (rewardEl) {
        const ptsTxt = Number(task.points) > 0 ? (' + ' + Number(task.points) + ' Pts') : '';
        rewardEl.textContent = (task.reward || '₹0') + ptsTxt;
    }
    if (descEl) descEl.textContent = task.desc || 'Complete the task and tap Submit.';
    if (noteInput) noteInput.value = '';

    const startedAlready = getStartedTaskIdsSet().has(task.id);
    if (startWrap) startWrap.classList.toggle('hidden', startedAlready);
    if (submitWrap) submitWrap.classList.toggle('hidden', !startedAlready);

    const launchTaskUrl = () => {
        markTaskStartedLocal(task.id);
        if (startWrap) startWrap.classList.add('hidden');
        if (submitWrap) submitWrap.classList.remove('hidden');
        renderEarnTasks();
        if (task.link) window.open(task.link, '_blank', 'noopener,noreferrer');
    };

    if (startBtn) startBtn.onclick = launchTaskUrl;
    if (reopenBtn) reopenBtn.onclick = () => { if (task.link) window.open(task.link, '_blank', 'noopener,noreferrer'); };

    if (submitBtn) {
        submitBtn.onclick = async () => {
            const noteStr = (noteInput ? noteInput.value : '').trim().slice(0, 300);
            const uName = currentUserProfile.name || 'Player';
            const uHandle = currentUserProfile.username || '@player';
            const uEmail = currentUserProfile.email || (auth.currentUser && auth.currentUser.email) || '';

            const subPayload = {
                taskId: task.id,
                taskTitle: task.title || 'Task',
                taskReward: task.reward || '',
                taskPoints: Number(task.points) || 0,
                taskLink: task.link || '',
                uid: auth.currentUser.uid,
                userName: uName,
                username: uHandle,
                userEmail: uEmail,
                note: noteStr,
                status: 'pending',
                createdAt: Date.now()
            };

            submitBtn.disabled = true;
            submitBtn.textContent = '⏳ Sending...';

            try {
                await addDoc(collection(db, "taskSubmissions"), subPayload);
            } catch (err) {
                console.warn('Firestore taskSubmissions write warning:', err.code || err.message);
            }

            saveLocalTaskSub(task.id, subPayload);

            // Auto-send details to Admin Email via configured Email Webhook
            triggerEmailWebhook({
                type: 'TASK_SUBMITTED',
                taskId: task.id,
                taskTitle: subPayload.taskTitle,
                taskReward: subPayload.taskReward,
                taskLink: subPayload.taskLink,
                userName: uName,
                username: uHandle,
                userEmail: uEmail,
                note: noteStr,
                subject: '✅ Task Completed: ' + subPayload.taskTitle + ' by ' + uHandle,
                message: 'Task: ' + subPayload.taskTitle + ' (' + subPayload.taskReward + ')\nTask Link: ' + subPayload.taskLink + '\nUser: ' + uName + ' (' + uHandle + ')\nEmail: ' + uEmail + (noteStr ? ('\nUser Note: ' + noteStr) : '')
            });

            submitBtn.disabled = false;
            submitBtn.textContent = '📩 Submit Task';

            if (mainWrap) mainWrap.classList.add('hidden');
            if (successWrap) successWrap.classList.remove('hidden');
            if (successSub) {
                successSub.textContent = 'Your details were sent to Admin automatically. Message Admin for fast verification.';
            }
            bindContactButtons(noteStr);
            renderEarnTasks();
        };
    }

    modal.classList.remove('hidden');
}

// ================= ADMIN: TASKS & SUBMISSIONS MANAGER =================
function switchAdminEarnSubTab(tabKey) {
    const map = {
        tasks:   { btn: 'admSubTabTasks',   panel: 'admSubPanelTasks' },
        subs:    { btn: 'admSubTabSubs',    panel: 'admSubPanelSubs' },
        rewards: { btn: 'admSubTabRewards', panel: 'admSubPanelRewards' }
    };
    Object.entries(map).forEach(([k, ids]) => {
        document.getElementById(ids.btn)?.classList.toggle('active', k === tabKey);
        document.getElementById(ids.panel)?.classList.toggle('hidden', k !== tabKey);
    });
}

function setupTaskForm() {
    bindColorSlider('task', 'taskTitleColor', 'taskTitle');

    const subTabsWrap = document.getElementById('admEarnSubTabs');
    if (subTabsWrap) {
        subTabsWrap.querySelectorAll('.adm-sub-tab-btn').forEach((btn) => {
            btn.addEventListener('click', () => switchAdminEarnSubTab(btn.dataset.subtab || 'tasks'));
        });
    }

    const form = document.getElementById('taskForm');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            await saveTaskData();
        });
    }

    const cancelBtn = document.getElementById('taskCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetTaskForm);
}

async function saveTaskData() {
    if (!isSuperAdmin()) return;

    const editId = document.getElementById('taskEditId')?.value || '';
    const taskData = {
        title: (document.getElementById('taskTitle')?.value || '').trim(),
        titleColor: getSafeNameColor(document.getElementById('taskTitleColor')?.value || ''),
        reward: (document.getElementById('taskReward')?.value || '').trim(),
        points: Math.max(0, Number(document.getElementById('taskPoints')?.value) || 0),
        img: (document.getElementById('taskImageUrl')?.value || '').trim(),
        link: (document.getElementById('taskLink')?.value || '').trim(),
        desc: (document.getElementById('taskDesc')?.value || '').trim()
    };

    try {
        if (editId) {
            const existing = tasks.find(t => t.id === editId);
            taskData.createdAt = (existing && existing.createdAt) ? existing.createdAt : Date.now();
            await updateDoc(doc(db, "tasks", editId), taskData);
        } else {
            taskData.createdAt = Date.now();
            await addDoc(collection(db, "tasks"), taskData);
            dispatchNewPostEmailAlert("Task (" + taskData.reward + ")", taskData.title, taskData.desc);
        }
        const okEl = document.getElementById('taskSaveSuccess');
        if (okEl) {
            okEl.classList.remove('hidden');
            setTimeout(() => okEl.classList.add('hidden'), 2600);
        }
        resetTaskForm();
    } catch (err) {
        console.error('Error saving task:', err);
        showCustomAlert('Could not save task. Verify Firebase Rules for tasks collection.');
    }
}

function renderAdminTasks() {
    const list = document.getElementById('adminTaskList');
    const countEl = document.getElementById('admTaskCount');
    if (countEl) countEl.textContent = String(tasks.length);
    if (!list) return;
    list.innerHTML = '';

    if (tasks.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No tasks</div>';
        return;
    }

    tasks.forEach((t) => {
        const col = getSafeNameColor(t.titleColor);
        const ptsTxt = Number(t.points) > 0 ? (' • +' + Number(t.points) + ' Pts') : '';
        const div = document.createElement('div');
        div.className = 'adm-item-card';
        div.innerHTML =
            '<img src="' + escapeHtml(t.img || 'images/Logo.png') + '" class="adm-item-thumb" alt="" onerror="this.src=\'https://placehold.co/80x80/0d1428/00f3ff?text=TASK\'">' +
            '<div class="adm-item-info">' +
                '<div class="adm-item-title"' + (col ? ' style="color:' + col + ';"' : '') + '>' + escapeHtml(t.title || 'Task') + '</div>' +
                '<div class="adm-item-sub">💵 ' + escapeHtml(t.reward || '₹0') + ptsTxt + '</div>' +
            '</div>' +
            '<div class="adm-item-btns">' +
                '<button type="button" onclick="editTask(\'' + t.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteTask(\'' + t.id + '\')" class="adm-mini-btn del">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

function editTask(id) {
    const t = tasks.find(x => x.id === id);
    if (!t) return;

    document.getElementById('taskEditId').value = t.id;
    document.getElementById('taskTitle').value = t.title || '';
    selectAdminTitleColor('task', 'taskTitleColor', 'taskTitle', t.titleColor || '');
    document.getElementById('taskReward').value = t.reward || '';
    document.getElementById('taskPoints').value = Number(t.points) || 0;
    document.getElementById('taskImageUrl').value = t.img || '';
    document.getElementById('taskLink').value = t.link || '';
    document.getElementById('taskDesc').value = t.desc || '';

    document.getElementById('taskFormTitle').textContent = 'Edit Task';
    document.getElementById('taskSubmitBtn').textContent = 'Update Task';
    document.getElementById('taskCancelBtn').classList.remove('hidden');
    goToAdminSwipePage(3);
    switchAdminEarnSubTab('tasks');
    scrollAdminPageToTop('adminPageRewards');
}

async function deleteTask(id) {
    if (!isSuperAdmin()) return;
    if (await showCustomConfirm({ icon: '🗑️', title: 'Delete Task', message: 'Delete this task?', confirmText: 'Delete', cancelText: 'Cancel', danger: true })) {
        try {
            await deleteDoc(doc(db, "tasks", id));
        } catch (err) {
            console.error('Error deleting task:', err);
        }
    }
}

function resetTaskForm() {
    const f = document.getElementById('taskForm');
    if (f) f.reset();
    document.getElementById('taskEditId').value = '';
    selectAdminTitleColor('task', 'taskTitleColor', 'taskTitle', '');
    document.getElementById('taskPoints').value = '0';
    document.getElementById('taskFormTitle').textContent = 'Add Task';
    document.getElementById('taskSubmitBtn').textContent = 'Publish Task';
    document.getElementById('taskCancelBtn').classList.add('hidden');
}

function renderAdminTaskSubs() {
    const list = document.getElementById('adminTaskSubList');
    const countEl = document.getElementById('admTaskSubCount');
    const pendingDot = document.getElementById('admSubBadgePending');
    const pendingCount = adminTaskSubs.filter(s => (s.status || 'pending') === 'pending').length;

    if (countEl) countEl.textContent = String(adminTaskSubs.length);
    if (pendingDot) {
        if (pendingCount > 0) {
            pendingDot.textContent = String(pendingCount);
            pendingDot.classList.remove('hidden');
        } else {
            pendingDot.classList.add('hidden');
        }
    }
    if (!list) return;

    if (adminTaskSubs.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No submissions yet</div>';
        return;
    }

    list.innerHTML = '';
    adminTaskSubs.slice(0, 40).forEach((s) => {
        const st = s.status || 'pending';
        const div = document.createElement('div');
        div.className = 'adm-order-card';
        div.innerHTML =
            '<div class="adm-order-top">' +
                '<span class="adm-order-id">' + escapeHtml(s.username || '@user') + ' • ' + escapeHtml(s.taskReward || '') + '</span>' +
                '<span class="adm-order-status ' + escapeHtml(st) + '">' + escapeHtml(st) + '</span>' +
            '</div>' +
            '<div class="adm-item-title">' + escapeHtml(s.taskTitle || 'Task') + '</div>' +
            '<div class="adm-item-sub">' + escapeHtml(s.userName || 'Player') + (s.userEmail ? (' • ' + escapeHtml(s.userEmail)) : '') + '</div>' +
            (s.note ? ('<div class="adm-item-sub" style="color:var(--accent-cyan);">Note: ' + escapeHtml(s.note) + '</div>') : '') +
            '<div class="adm-order-actions">' +
                (st === 'pending'
                    ? '<button type="button" onclick="updateAdminTaskSubStatus(\'' + s.id + '\', \'approved\')" class="adm-mini-btn approve">Approve ✓</button>' +
                      '<button type="button" onclick="updateAdminTaskSubStatus(\'' + s.id + '\', \'rejected\')" class="adm-mini-btn del">Reject</button>'
                    : '') +
                '<button type="button" onclick="deleteAdminTaskSub(\'' + s.id + '\')" class="adm-mini-btn del" style="margin-left:auto;">✕ Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

async function updateAdminTaskSubStatus(subId, newStatus) {
    if (!isSuperAdmin()) return;
    const sub = adminTaskSubs.find(x => x.id === subId);
    if (!sub) return;

    try {
        await updateDoc(doc(db, "taskSubmissions", subId), {
            status: newStatus,
            reviewedAt: Date.now()
        });
        if (newStatus === 'approved' && Number(sub.taskPoints) > 0 && sub.uid) {
            await updateDoc(doc(db, "users", sub.uid), {
                points: increment(Number(sub.taskPoints))
            }).catch(() => {});
        }
    } catch (err) {
        console.error('Error updating task submission:', err);
        showCustomAlert('Could not update submission.');
    }
}

async function deleteAdminTaskSub(subId) {
    if (!isSuperAdmin()) return;
    const ok = await showCustomConfirm({ icon: '🗑️', title: 'Delete Submission', message: 'Delete this task submission?', confirmText: 'Delete', cancelText: 'Cancel', danger: true });
    if (!ok) return;
    try {
        await deleteDoc(doc(db, "taskSubmissions", subId));
    } catch (err) {
        console.error('Error deleting task submission:', err);
    }
}
/* AZ_TASKS_ENGINE_V13_5_END */

// =========================================================================
// MODULE COMPATIBILITY LAYER
// =========================================================================
window.editSocialLink = editSocialLink;
window.deleteSocialLink = deleteSocialLink;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.editGiveaway = editGiveaway;
window.deleteGiveaway = deleteGiveaway;
window.editReward = editReward;
window.deleteReward = deleteReward;
window.updateAdminOrderStatus = updateAdminOrderStatus;
window.deleteKeyStockItem = deleteKeyStockItem;
window.deleteAdminOrder = deleteAdminOrder;
window.editTask = editTask;
window.deleteTask = deleteTask;
window.updateAdminTaskSubStatus = updateAdminTaskSubStatus;
window.deleteAdminTaskSub = deleteAdminTaskSub;

/* AZ_TOURNAMENT_HUB_V14_3_START */
let tournaments = [];
let tourneyRulesDoc = { version: 0, rules: [], lastChangeSummary: '', updatedAt: 0 };
let arenaAnnouncementDoc = { message: '', version: 0, updatedAt: 0 };
let __azTourneyInitHydrated = false;
let __azRulesInitHydrated = false;
let __azAnnounceInitHydrated = false;
let __azActiveBracketTourneyId = '';
let __azActiveMatchCtx = null;

function parseTourneyEntryFee(rawVal) {
    const str = String(rawVal || '').trim();
    if (!str || /^free$/i.test(str) || str === '0' || str === '₹0') {
        return { isFree: true, amount: 0, display: 'Free', btnText: '⚡ Join Free' };
    }
    const numMatch = str.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    const num = numMatch ? Number(numMatch[0]) : 0;
    if (num <= 0) {
        return { isFree: true, amount: 0, display: 'Free', btnText: '⚡ Join Free' };
    }
    const disp = /[₹$€£]/.test(str) ? str : ('₹' + num);
    return { isFree: false, amount: num, display: disp, btnText: '⚡ Join • ' + disp };
}

function getNormalizedPrizes(t) {
    if (Array.isArray(t.prizes) && t.prizes.length > 0) {
        return t.prizes.filter(p => p && (p.rank || p.reward));
    }
    if (t.prizePool && String(t.prizePool).trim()) {
        return [{ rank: '1st Prize', reward: String(t.prizePool).trim() }];
    }
    return [];
}

function getPrizeMedal(idx) {
    if (idx === 0) return '🥇';
    if (idx === 1) return '🥈';
    if (idx === 2) return '🥉';
    return '🏅';
}

function getOrdinalLabel(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]) + ' Prize';
}

function getBracketCapacityForPlayers(maxPlayers) {
    const n = Number(maxPlayers) || 8;
    if (n <= 4) return 4;
    if (n <= 8) return 8;
    if (n <= 16) return 16;
    if (n <= 32) return 32;
    return 64;
}

function buildEmptyBracketRounds(maxPlayers, existingPlayers = []) {
    const size = getBracketCapacityForPlayers(maxPlayers);
    const totalRounds = Math.round(Math.log2(size));
    const r1MatchCount = size / 2;
    const list = Array.isArray(existingPlayers) ? existingPlayers.filter(Boolean) : [];
    const rounds = [];

    for (let r = 0; r < totalRounds; r++) {
        const matchCount = size / Math.pow(2, r + 1);
        const matches = [];
        for (let m = 0; m < matchCount; m++) {
            matches.push({ id: 'r' + r + '_m' + m, p1: null, p2: null, winnerUid: '', antiCheat: {} });
        }
        rounds.push({ matches });
    }

    if (list.length > 0 && rounds.length > 0) {
        const r0 = rounds[0].matches;
        const byeCount = Math.max(0, size - list.length);
        // Smart spread Auto-BYE seeding when players < power-of-2 bracket (e.g. 48 players -> 16 Auto-BYEs in 64-tree)
        if (byeCount > 0 && list.length >= 2 && Number(maxPlayers) === 48 || (byeCount > 0 && list.length >= Number(maxPlayers))) {
            const byPower = [...list].sort((a, b) => (typeof computePlayerPowerScore === 'function' ? computePlayerPowerScore(b) - computePlayerPowerScore(a) : 0));
            const byeSeeds = byPower.slice(0, Math.min(byeCount, r1MatchCount));
            const byeUidSet = new Set(byeSeeds.map(p => p.uid));
            const activePool = list.filter(p => !byeUidSet.has(p.uid));

            // Evenly distribute BYE indices across Round 1 matches
            const byeIdxSet = new Set();
            for (let k = 0; k < byeSeeds.length; k++) {
                const pos = Math.min(r1MatchCount - 1, Math.floor((k * r1MatchCount) / byeSeeds.length));
                let slot = pos;
                while (byeIdxSet.has(slot) && slot < r1MatchCount - 1) slot++;
                byeIdxSet.add(slot);
            }

            let bPtr = 0;
            let aPtr = 0;
            for (let m = 0; m < r1MatchCount; m++) {
                if (byeIdxSet.has(m) && bPtr < byeSeeds.length) {
                    const seed = byeSeeds[bPtr++];
                    r0[m].p1 = seed;
                    r0[m].p2 = null;
                    r0[m].isBye = true;
                } else {
                    if (aPtr < activePool.length) r0[m].p1 = activePool[aPtr++];
                    if (aPtr < activePool.length) r0[m].p2 = activePool[aPtr++];
                }
            }
        } else {
            for (let m = 0; m < r1MatchCount; m++) {
                r0[m].p1 = list[m * 2] || null;
                r0[m].p2 = list[m * 2 + 1] || null;
            }
        }
    }
    return rounds;
}

function seatPlayerIntoRounds(roundsInput, maxPlayers, playerObj) {
    const rounds = (Array.isArray(roundsInput) && roundsInput.length > 0)
        ? JSON.parse(JSON.stringify(roundsInput))
        : buildEmptyBracketRounds(maxPlayers, []);
    const r0 = rounds[0].matches;
    // Avoid duplicates
    for (const m of r0) {
        if ((m.p1 && m.p1.uid === playerObj.uid) || (m.p2 && m.p2.uid === playerObj.uid)) return rounds;
    }
    for (const m of r0) {
        if (!m.p1) { m.p1 = { ...playerObj, promotedAt: Date.now() }; return rounds; }
        if (!m.p2) { m.p2 = { ...playerObj, promotedAt: Date.now() }; return rounds; }
    }
    return rounds;
}

function compressLogoFileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Read failed'));
        reader.onload = (ev) => {
            const img = new Image();
            img.onerror = () => reject(new Error('Invalid image'));
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const size = 96;
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                const minSide = Math.min(img.width, img.height);
                const sx = (img.width - minSide) / 2;
                const sy = (img.height - minSide) / 2;
                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
                resolve(canvas.toDataURL('image/jpeg', 0.72));
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function initTournamentFirestoreListeners() {
    const cachedT = loadCache('az_cache_tournaments');
    if (Array.isArray(cachedT)) tournaments = cachedT;
    const cachedR = loadCache('az_cache_tourney_rules');
    if (cachedR && typeof cachedR === 'object') tourneyRulesDoc = cachedR;
    const cachedA = loadCache('az_cache_arena_announce');
    if (cachedA && typeof cachedA === 'object') arenaAnnouncementDoc = cachedA;

    // 1. Live Tournaments Listener
    onSnapshot(collection(db, "tournaments"), (snap) => {
        const list = [];
        snap.forEach(d => list.push({ id: d.id, ...d.data() }));
        const prevMap = new Map(tournaments.map(t => [t.id, t]));
        const myUid = auth.currentUser ? auth.currentUser.uid : '';
        tournaments = list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
        saveCache('az_cache_tournaments', tournaments);

        if (!__azTourneyInitHydrated) {
            __azTourneyInitHydrated = true;
        } else {
            tournaments.forEach(t => {
                const old = prevMap.get(t.id);
                if (!old) {
                    const p1 = getNormalizedPrizes(t)[0];
                    dispatchStoreNotification('🏆 New Tournament Open!', (t.title || 'Carrom Cup') + (p1 ? (' • 1st: ' + p1.reward) : ''), t.bannerUrl || t.sponsorLogo || 'images/Logo.png', 'earn.html', 'tourney_new_' + t.id);
                } else {
                    if (isSuperAdmin()) {
                        const oldReqIds = new Set((old.pendingRequests || []).map(r => r.reqId || r.uid));
                        const freshReqs = (t.pendingRequests || []).filter(r => !oldReqIds.has(r.reqId || r.uid));
                        freshReqs.forEach(nr => {
                            if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
                            dispatchStoreNotification(
                                '📥 New Tournament Registration!',
                                (nr.name || 'Player') + ' (' + (nr.carromUid || 'UID') + ') applied for ' + (t.title || 'Cup'),
                                nr.profileScreenshot || nr.logo || 'images/Logo.png',
                                'admin.html',
                                'treq_' + (nr.reqId || nr.uid)
                            );
                        });
                    }
                    if (myUid) {
                        const wasIn = (old.players || []).some(p => p.uid === myUid);
                        const nowIn = (t.players || []).some(p => p.uid === myUid);
                        if (!wasIn && nowIn) {
                            dispatchStoreNotification('✅ Slot Approved!', 'You are now seated in the ' + (t.title || 'Tournament') + ' Bracket!', t.bannerUrl || t.sponsorLogo || 'images/Logo.png', 'earn.html', 'tourney_approved_' + t.id);
                        }
                    }
                    const oldAdvAt = Number((old.lastAdvanceEvent && old.lastAdvanceEvent.at) || 0);
                    const newAdvAt = Number((t.lastAdvanceEvent && t.lastAdvanceEvent.at) || 0);
                    if (newAdvAt > oldAdvAt && t.lastAdvanceEvent) {
                        if (typeof window.azPlaySound === 'function') window.azPlaySound('advance');
                        dispatchStoreNotification('⚡ Next Round!', (t.lastAdvanceEvent.playerName || 'Player') + ' moved to ' + (t.lastAdvanceEvent.roundName || 'Next Round') + '!', t.bannerUrl || t.sponsorLogo || 'images/Logo.png', 'earn.html', 'tourney_adv_' + newAdvAt);
                    }
                    if (old.status !== 'live' && t.status === 'live') {
                        if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
                        dispatchStoreNotification('⚔️ Tournament Started!', (t.title || 'Tournament') + ' Round 1 is LIVE!', t.bannerUrl || t.sponsorLogo || 'images/Logo.png', 'earn.html', 'tourney_live_' + t.id);
                    } else if (old.status !== 'completed' && t.status === 'completed' && t.winner) {
                        if (typeof window.azPlaySound === 'function') window.azPlaySound('champion');
                        dispatchStoreNotification('👑 Champion Crowned! (+100 Pts)', (t.winner.name || 'Winner') + ' won ' + (t.title || 'Tournament') + '!', t.winner.logo || 'images/Logo.png', 'earn.html', 'tourney_win_' + t.id);
                    }
                }
            });
        }

        renderTournamentHub();
        renderAdminTournamentAll();
    }, (err) => console.warn('Tournaments listener warning:', err.code || err.message));

    // 2. Live Rules Listener
    onSnapshot(doc(db, "settings", "tournamentRules"), (snap) => {
        if (!snap.exists()) return;
        const nextDoc = snap.data() || { version: 0, rules: [] };
        const prevVer = Number(tourneyRulesDoc.version || 0);
        const nextVer = Number(nextDoc.version || 0);
        tourneyRulesDoc = {
            version: nextVer,
            rules: Array.isArray(nextDoc.rules) ? nextDoc.rules : [],
            lastChangeSummary: nextDoc.lastChangeSummary || 'Tournament rules updated',
            updatedAt: Number(nextDoc.updatedAt) || 0
        };
        saveCache('az_cache_tourney_rules', tourneyRulesDoc);

        const seenVer = Number(localStorage.getItem('az_seen_rules_ver') || '0');
        const rulesDot = document.getElementById('tRulesDot');
        if (rulesDot) rulesDot.classList.toggle('hidden', nextVer <= seenVer || nextVer === 0);

        if (!__azRulesInitHydrated) {
            __azRulesInitHydrated = true;
        } else if (nextVer > prevVer) {
            dispatchStoreNotification('📜 Tournament Rules Updated!', tourneyRulesDoc.lastChangeSummary || 'Check the latest rules.', 'images/Logo.png', 'earn.html', 'rules_v_' + nextVer);
        }

        renderTournamentRules();
        renderAdminRulesList();
    }, (err) => console.warn('Tournament rules listener warning:', err.code || err.message));

    // 3. Live Arena Announcement Listener
    onSnapshot(doc(db, "settings", "arenaAnnouncement"), (snap) => {
        if (!snap.exists()) return;
        const d = snap.data() || {};
        const prevV = Number(arenaAnnouncementDoc.version || 0);
        const nextV = Number(d.version || 0);
        arenaAnnouncementDoc = {
            message: String(d.message || '').trim(),
            version: nextV,
            updatedAt: Number(d.updatedAt) || 0
        };
        saveCache('az_cache_arena_announce', arenaAnnouncementDoc);
        renderArenaAnnouncement();
        if (!__azAnnounceInitHydrated) {
            __azAnnounceInitHydrated = true;
        } else if (nextV > prevV && arenaAnnouncementDoc.message) {
            dispatchStoreNotification('📢 Arena Announcement', arenaAnnouncementDoc.message, 'images/Logo.png', 'earn.html', 'arena_ann_' + nextV);
        }
    }, () => {});
}

function renderArenaAnnouncement() {
    const bar = document.getElementById('arenaAnnouncementBar');
    const txt = document.getElementById('arenaAnnouncementText');
    const inp = document.getElementById('arenaAnnounceInput');
    if (inp && document.activeElement !== inp) inp.value = arenaAnnouncementDoc.message || '';
    if (!bar || !txt) return;
    if (arenaAnnouncementDoc.message) {
        txt.textContent = arenaAnnouncementDoc.message;
        bar.classList.remove('hidden');
    } else {
        bar.classList.add('hidden');
    }
}

function initTournamentHubPage() {
    const tabBtns = document.querySelectorAll('.tourney-mode-tabs .earn-mode-btn');
    const panels = {
        list: document.getElementById('tourneyListPanel'),
        bracket: document.getElementById('tourneyBracketPanel'),
        rules: document.getElementById('tourneyRulesPanel')
    };

    window.switchTourneyTab = (key) => {
        tabBtns.forEach(b => b.classList.toggle('active', b.dataset.tTab === key));
        Object.entries(panels).forEach(([k, el]) => {
            if (el) el.classList.toggle('hidden', k !== key);
        });
        if (key === 'rules' && tourneyRulesDoc.version > 0) {
            localStorage.setItem('az_seen_rules_ver', String(tourneyRulesDoc.version));
            document.getElementById('tRulesDot')?.classList.add('hidden');
        }
        if (key === 'bracket') renderTournamentBracket();
    };

    tabBtns.forEach(btn => {
        btn.onclick = () => window.switchTourneyTab(btn.dataset.tTab || 'list');
    });

    document.getElementById('tourneyUidPill')?.addEventListener('click', promptSetCarromUid);
    document.getElementById('bracketTourneySelect')?.addEventListener('change', (e) => {
        __azActiveBracketTourneyId = e.target.value;
        renderTournamentBracket();
    });

    const closeJoin = () => document.getElementById('tourneyJoinModal')?.classList.add('hidden');
    document.getElementById('tjCloseBtn')?.addEventListener('click', closeJoin);
    document.getElementById('tjDoneBtn')?.addEventListener('click', closeJoin);
    document.getElementById('tourneyJoinModal')?.addEventListener('click', (e) => {
        if (e.target.id === 'tourneyJoinModal') closeJoin();
    });

    document.getElementById('tmCloseBtn')?.addEventListener('click', () => {
        document.getElementById('tourneyMatchModal')?.classList.add('hidden');
    });
    document.getElementById('trRosterCloseBtn')?.addEventListener('click', () => {
        document.getElementById('tourneyRosterModal')?.classList.add('hidden');
    });
    document.getElementById('tourneyRosterModal')?.addEventListener('click', (e) => {
        if (e.target.id === 'tourneyRosterModal') e.target.classList.add('hidden');
    });

    renderArenaAnnouncement();
    renderTournamentHub();
    renderTournamentRules();
}

function syncCarromUidPill() {
    const pill = document.getElementById('tourneyUidPill');
    if (!pill) return;
    const uid = (currentUserProfile && currentUserProfile.carromUid) ? currentUserProfile.carromUid : '';
    pill.textContent = uid ? ('🎯 ' + uid) : '🎯 Set Carrom UID';
}

function promptSetCarromUid() {
    if (!auth.currentUser || !currentUserProfile) {
        openUniversalLoginModal();
        return;
    }
    const overlay = ensureCustomDialogModal();
    const box = document.getElementById('azCustomDialogBox');
    closeCustomDialogModal();
    const existingUid = currentUserProfile.carromUid || '';
    box.innerHTML =
        '<div class="az-dialog-icon">🎯</div>' +
        '<h3 class="distinct-title az-dialog-title">Game UID</h3>' +
        '<p class="az-dialog-msg">Save your Game UID for instant tournament registration.</p>' +
        '<input type="text" id="azSetCarromUidInput" class="cyber-input adm-input" value="' + escapeHtml(existingUid) + '" placeholder="e.g. Rakesh_198923" maxlength="32" style="margin-bottom:14px;">' +
        '<div class="az-dialog-actions two-col">' +
            '<button type="button" id="azUidCancel" class="cyber-btn az-dialog-cancel-btn">Cancel</button>' +
            '<button type="button" id="azUidSave" class="cyber-btn az-dialog-primary-btn">Save UID</button>' +
        '</div>';
    overlay.classList.remove('hidden');
    document.getElementById('azUidCancel')?.addEventListener('click', closeCustomDialogModal);
    document.getElementById('azUidSave')?.addEventListener('click', async () => {
        const val = (document.getElementById('azSetCarromUidInput')?.value || '').trim();
        if (!val) return;
        try {
            await updateDoc(doc(db, "users", auth.currentUser.uid), { carromUid: val });
            currentUserProfile.carromUid = val;
            saveCache('az_cache_user_profile', currentUserProfile);
            syncCarromUidPill();
            closeCustomDialogModal();
        } catch (err) {
            showCustomAlert('Could not save UID. Try again.');
        }
    });
}

function shareSpecificTourney(t) {
    const fee = { isFree: true, amount: 0, display: 'Free', btnText: (typeof isCurrentUserVip === 'function' && isCurrentUserVip()) ? '👑 Join Free (VIP)' : '⚡ Join Free' };
    const prizes = getNormalizedPrizes(t);
    const prizeLines = prizes.map((p, i) => getPrizeMedal(i) + ' ' + (p.rank || getOrdinalLabel(i + 1)) + ': ' + (p.reward || '')).join('\n');
    const msg =
        '🏆 *' + (t.title || 'Carrom Tournament') + '* is OPEN on AZ Carrom Arena!\n\n' +
        (prizeLines ? (prizeLines + '\n\n') : '') +
        '🎟️ Entry: ' + fee.display + '\n' +
        '⚔️ Format: ' + (t.format || 'Best of 5') + ' (' + (t.maxPlayers || 8) + ' Players)\n' +
        (t.schedule ? ('🕒 Time: ' + t.schedule + '\n') : '') +
        '🛡️ Fair-Play Anti-Cheat Enabled\n\n' +
        '👉 Join Now: https://azcarromstore.onrender.com/earn.html';

    window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(msg), '_blank');
}

function openRosterModal(t) {
    const modal = document.getElementById('tourneyRosterModal');
    const titleEl = document.getElementById('trRosterTitle');
    const listEl = document.getElementById('trRosterList');
    if (!modal || !listEl) return;

    const players = Array.isArray(t.players) ? t.players : [];
    if (titleEl) titleEl.textContent = (t.title || 'Tournament') + ' (' + players.length + '/' + (t.maxPlayers || 8) + ')';

    if (players.length === 0) {
        listEl.innerHTML = '<div class="adm-empty-note">No approved players yet. Be the first to join!</div>';
    } else {
        listEl.innerHTML = '';
        players.forEach((p, idx) => {
            const vis = resolveLivePlayerVisuals(p);
            const ai = vis.aiProfile || {};
            const rankSub = ai.rankName && ai.rankName !== 'Unranked' ? (' • 🏅 ' + ai.rankName) : '';
            const cupSub = vis.winsCount > 0 ? (' • 🏆 ' + vis.winsCount) : '';
            const row = document.createElement('div');
            row.className = 'adm-item-card tr-roster-row';
            row.title = 'Tap to view Carrom ID & Message';
            row.innerHTML =
                buildAvatarBoxHtml(vis.avatarSrc, vis.frameSrc, 'az-av-row') +
                '<div class="adm-item-info">' +
                    '<div class="adm-item-title">#' + (idx + 1) + ' ' + escapeHtml(vis.name) + '</div>' +
                    '<div class="adm-item-sub" style="color:var(--accent-cyan);">🎯 ' + escapeHtml(vis.carromUid || '') + escapeHtml(rankSub + cupSub) + '</div>' +
                '</div>' +
                '<button type="button" class="upi-copy-btn">View ID</button>';

            row.addEventListener('click', () => openTournamentPlayerProfile(p, t));
            listEl.appendChild(row);
        });
    }
    modal.classList.remove('hidden');
}

function renderTournamentHub() {
    warmUpAiServerSilent();
    if (__azCurrentSpaRoute === 'earn.html') scheduleMarkRouteItemsSeen('earn.html', 1400);
    syncCarromUidPill();
    renderArenaAnnouncement();
    const listEl = document.getElementById('tourneyCardsList');
    const countBadge = document.getElementById('tCountBadge');
    if (countBadge) {
        if (tournaments.length > 0) {
            countBadge.textContent = String(tournaments.length);
            countBadge.classList.remove('hidden');
        } else {
            countBadge.classList.add('hidden');
        }
    }
    if (!listEl) return;

    if (tournaments.length === 0) {
        listEl.innerHTML =
            '<div class="glass-panel" style="padding:32px 18px; text-align:center; border-radius:18px;">' +
                '<div style="font-size:2rem; margin-bottom:6px;">🏆</div>' +
                '<p style="color:var(--title-accent); font-weight:800;">No Active Tournaments Yet</p>' +
                '<p style="color:var(--text-muted); font-size:0.78rem; margin-top:4px;">Next Arena Tournament is coming soon!</p>' +
            '</div>';
        renderTournamentBracket();
        return;
    }

    const myUid = auth.currentUser ? auth.currentUser.uid : '';
    const strikerRingSvg =
        '<svg class="ec-hero-bg-ring" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2.5">' +
            '<circle cx="60" cy="60" r="52" stroke-dasharray="6 6"/>' +
            '<circle cx="60" cy="60" r="34"/>' +
            '<circle cx="60" cy="60" r="14"/>' +
            '<line x1="60" y1="4" x2="60" y2="26"/>' +
            '<line x1="60" y1="94" x2="60" y2="116"/>' +
            '<line x1="4" y1="60" x2="26" y2="60"/>' +
            '<line x1="94" y1="60" x2="116" y2="60"/>' +
        '</svg>';

    listEl.innerHTML = '';

    tournaments.forEach((t) => {
        const players = Array.isArray(t.players) ? t.players : [];
        const pendingReqs = Array.isArray(t.pendingRequests) ? t.pendingRequests : [];
        const maxP = Number(t.maxPlayers) || 8;
        const filledPct = Math.min(100, Math.round((players.length / maxP) * 100));
        const isJoined = Boolean(myUid && players.some(p => p.uid === myUid));
        const myPendingReq = myUid ? pendingReqs.find(r => r.uid === myUid) : null;
        const isFull = players.length >= maxP;
        const rawSt = t.status || 'open';
        // Automatic Lifecycle: Open while slots remain, Live once full, Ended when Final is done
        const st = (rawSt === 'completed') ? 'completed' : (isFull ? 'live' : 'open');
        const fee = { isFree: true, amount: 0, display: 'Free', btnText: (typeof isCurrentUserVip === 'function' && isCurrentUserVip()) ? '👑 Join Free (VIP)' : '⚡ Join Free' };
        const prizes = getNormalizedPrizes(t);
        const topPrize = prizes[0] || { rank: '1st Prize', reward: t.prizePool || 'TBA' };
        const extraPrizes = prizes.slice(1);
        const rawDesc = String(t.desc || '').trim();
        const isLongDesc = rawDesc.length > 135 || rawDesc.split('\n').length > 3;

        const bannerImgUrl = String(t.bannerUrl || t.sponsorLogo || '').trim();
        const hasBanner = Boolean(bannerImgUrl);
        const cleanSponsorLink = String(t.sponsorLink || '').trim();
        const hasSponsorLink = /^https?:\/\//i.test(cleanSponsorLink);
        const sponsorInnerHtml =
            '<img src="images/Logo.png" alt="" onerror="this.src=\'https://placehold.co/40x40/0f1526/00f3ff?text=AZ\'">' +
            '<span>Sponsored by <strong>' + escapeHtml(t.sponsorName || 'Official Sponsor') + '</strong>' + (hasSponsorLink ? ' ↗' : '') + '</span>';
        const sponsorInlineHtml = (t.sponsorName || hasSponsorLink)
            ? (hasSponsorLink
                ? '<a class="ec-sponsor-inline" href="' + escapeHtml(cleanSponsorLink) + '" target="_blank" rel="noopener noreferrer">' + sponsorInnerHtml + '</a>'
                : '<div class="ec-sponsor-inline">' + sponsorInnerHtml + '</div>')
            : '';
        const topStatusControlsHtml =
            '<span class="ec-game-tag">🏆 AZ Arena Tournament</span>' +
            '<div class="tc-top-right">' +
                '<button type="button" class="tc-share-mini" title="Share Tournament">↗</button>' +
                '<span class="tc-status-pill ' + st + '">' + (st === 'open' ? '● Open' : st === 'live' ? '● Live' : 'Ended') + '</span>' +
            '</div>';
        const topBannerHtml = hasBanner
            ? '<div class="ec-banner-wrap">' +
                  '<img src="' + escapeHtml(bannerImgUrl) + '" class="ec-banner-img" alt="' + escapeHtml(t.title || 'Tournament Banner') + '" onerror="this.parentElement.style.display=\'none\'; this.parentElement.nextElementSibling && this.parentElement.nextElementSibling.classList.remove(\'has-banner\');">' +
                  '<div class="ec-banner-fade"></div>' +
                  '<div class="ec-banner-overlay-top">' + topStatusControlsHtml + '</div>' +
              '</div>'
            : '';

        const extraPrizesHtml = extraPrizes.length > 0
            ? '<div class="ec-extra-prizes">' +
                  extraPrizes.map((p, idx) =>
                      '<span class="ec-extra-pill">' + getPrizeMedal(idx + 1) + ' ' + escapeHtml(p.rank || getOrdinalLabel(idx + 2)) + ': <strong>' + escapeHtml(p.reward || 'TBA') + '</strong></span>'
                  ).join('') +
              '</div>'
            : '';

        const descHtml = rawDesc
            ? '<div class="ec-desc-wrap">' +
                  '<div class="ec-desc-head">📋 Details &amp; Organizer Info</div>' +
                  '<div class="tc-desc-body' + (isLongDesc ? ' clamped' : '') + '">' + escapeHtml(rawDesc) + '</div>' +
                  (isLongDesc ? '<button type="button" class="ec-desc-toggle">Read more ▾</button>' : '') +
              '</div>'
            : '';

        const avStackHtml = players.length > 0
            ? '<div class="ec-av-stack">' +
                  players.slice(0, 4).map(p => {
                      const vis = resolveLivePlayerVisuals(p);
                      return buildAvatarBoxHtml(vis.avatarSrc, vis.frameSrc, 'az-av-mini');
                  }).join('') +
              '</div>'
            : '<span>👥</span>';

        const champHtml = (st === 'completed' && t.winner)
            ? '<div class="tc-champ-banner">👑 Champion: ' + escapeHtml(t.winner.name || 'Winner') + ' (' + escapeHtml(t.winner.carromUid || '') + ')</div>'
            : '';

        let primaryBtn = '';
        if (st === 'open') {
            if (isJoined) {
                primaryBtn = '<button type="button" class="cyber-btn ecc-action-btn claim-ready t-open-bracket-btn" style="width:100%!important;">✅ Already Joined • Bracket</button>';
            } else if (myPendingReq) {
                primaryBtn = '<button type="button" class="cyber-btn ecc-action-btn task-pending t-pending-dm-btn" style="width:100%!important;">⏳ Pending • DM</button>';
            } else {
                primaryBtn = '<button type="button" class="cyber-btn ecc-action-btn watch-ad t-join-trigger" style="width:100%!important;">' + escapeHtml(fee.btnText) + '</button>';
            }
        } else if (st === 'live') {
            primaryBtn = '<button type="button" class="cyber-btn ecc-action-btn claim-ready t-open-bracket-btn" style="width:100%!important;">⚔️ Play Live</button>';
        } else {
            primaryBtn = '<button type="button" class="cyber-btn ecc-action-btn t-open-bracket-btn" style="width:100%!important;">🏆 Results</button>';
        }

        const card = document.createElement('div');
        card.className = 'tourney-card esports-card status-' + st;
        card.innerHTML =
            topBannerHtml +
            '<div class="ec-hero' + (hasBanner ? ' has-banner' : '') + '">' +
                strikerRingSvg +
                '<div class="ec-hero-top">' + topStatusControlsHtml + '</div>' +
                '<div class="ec-title">' + escapeHtml(t.title || 'Carrom Cup') + '</div>' +
                sponsorInlineHtml +
            '</div>' +
            '<div class="ec-body">' +
                '<div class="ec-spotlight">' +
                    '<div class="ec-prize-main">' +
                        '<span class="ec-spot-label">🥇 ' + escapeHtml(topPrize.rank || '1st Prize') + '</span>' +
                        '<span class="ec-prize-value">' + escapeHtml(topPrize.reward || 'TBA') + '</span>' +
                    '</div>' +
                    '<div class="ec-entry-box">' +
                        '<span class="ec-spot-label">Entry Fee</span>' +
                        '<span class="ec-entry-val' + (fee.isFree ? ' free' : '') + '">' + escapeHtml(fee.display) + '</span>' +
                    '</div>' +
                '</div>' +
                extraPrizesHtml +
                '<div class="ec-meta-ribbon">' +
                    '<span class="ec-meta-item">⚔️ ' + escapeHtml(t.format || 'Best of 5') + '</span>' +
                    '<span class="ec-meta-sep">•</span>' +
                    '<span class="ec-meta-item">🕒 ' + escapeHtml(t.schedule || 'Soon') + '</span>' +
                '</div>' +
                descHtml +
                '<div class="ec-roster-bar tc-slots-row" title="View Approved Players">' +
                    '<div class="ec-roster-top">' +
                        '<div class="ec-roster-left">' +
                            avStackHtml +
                            '<span class="ec-roster-count">' + players.length + ' / ' + maxP + ' Slots' + (pendingReqs.length > 0 ? (' • ' + pendingReqs.length + ' Req') : '') + '</span>' +
                        '</div>' +
                        '<span class="ec-roster-cta">Players ›</span>' +
                    '</div>' +
                    '<div class="ecc-bar-track"><div class="ecc-bar-fill" style="width:' + filledPct + '%;"></div></div>' +
                '</div>' +
                champHtml +
                '<div class="ec-actions">' +
                    primaryBtn +
                    '<button type="button" class="cyber-btn ecc-action-btn ec-btn-bracket t-view-bracket-btn" style="width:100%!important;">⚔️ Bracket</button>' +
                '</div>' +
            '</div>';

        const toggleBtn = card.querySelector('.ec-desc-toggle');
        const descBody = card.querySelector('.tc-desc-body');
        if (toggleBtn && descBody) {
            toggleBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                const isClamped = descBody.classList.toggle('clamped');
                toggleBtn.textContent = isClamped ? 'Read more ▾' : 'Show less ▴';
            });
        }

        card.querySelector('.tc-share-mini')?.addEventListener('click', () => shareSpecificTourney(t));
        card.querySelector('.tc-slots-row')?.addEventListener('click', () => openRosterModal(t));
        card.querySelector('.t-join-trigger')?.addEventListener('click', () => openJoinTournamentModal(t));
        card.querySelector('.t-pending-dm-btn')?.addEventListener('click', () => openJoinRequestSentView(t, myPendingReq));
        card.querySelectorAll('.t-view-bracket-btn, .t-open-bracket-btn').forEach(b => {
            b.addEventListener('click', () => {
                __azActiveBracketTourneyId = t.id;
                if (typeof window.switchTourneyTab === 'function') window.switchTourneyTab('bracket');
            });
        });

        listEl.appendChild(card);
    });

    renderTournamentBracket();
}

function buildJoinDmMessage(t, req) {
    const fee = { isFree: true, amount: 0, display: 'Free', btnText: (typeof isCurrentUserVip === 'function' && isCurrentUserVip()) ? '👑 Join Free (VIP)' : '⚡ Join Free' };
    return 'Hello Admin! 🏆 I sent a Join Request for *' + (t.title || 'Tournament') + '*\n' +
        '👤 Name: *' + (req.name || '') + '*\n' +
        '🎯 Carrom UID: *' + (req.carromUid || '') + '*\n' +
        '💳 Entry Fee: *' + fee.display + '*' +
        (req.utr ? ('\n🧾 UTR: *' + req.utr + '*') : '') +
        '\n\nPlease approve my slot in the Bracket!';
}

function openJoinRequestSentView(t, req) {
    const modal = document.getElementById('tourneyJoinModal');
    if (!modal || !req) return;
    document.getElementById('tjStepForm')?.classList.add('hidden');
    document.getElementById('tjStepSent')?.classList.remove('hidden');

    const fee = { isFree: true, amount: 0, display: 'Free', btnText: (typeof isCurrentUserVip === 'function' && isCurrentUserVip()) ? '👑 Join Free (VIP)' : '⚡ Join Free' };
    const subEl = document.getElementById('tjSentSub');
    if (subEl) {
        subEl.textContent = fee.isFree
            ? 'Your join request (' + req.carromUid + ') has been sent to Admin. Message Admin for fast approval into the Bracket!'
            : 'Entry Fee: ' + fee.display + ' • UID: ' + req.carromUid + '. Message Admin to confirm payment—once approved, your Logo, Name & UID will sit in the Bracket!';
    }

    const msg = buildJoinDmMessage(t, req);
    const enc = encodeURIComponent(msg);
    const waBtn = document.getElementById('tjMsgWaBtn');
    const tgBtn = document.getElementById('tjMsgTgBtn');
    if (waBtn) {
        waBtn.onclick = () => {
            const cleanPhone = (storeSettings.whatsapp || '').toString().trim().replace(/[^0-9]/g, '');
            window.open('https://api.whatsapp.com/send?phone=' + cleanPhone + '&text=' + enc, '_blank');
        };
    }
    if (tgBtn) {
        tgBtn.onclick = () => {
            const tgUser = extractTelegramUsername(storeSettings.telegram);
            window.open('https://t.me/' + tgUser + '?text=' + enc, '_blank');
        };
    }
    modal.classList.remove('hidden');
}

let __azLastAiWarmupAt = 0;
function warmUpAiServerSilent() {
    const now = Date.now();
    if (now - __azLastAiWarmupAt < 110000) return;
    __azLastAiWarmupAt = now;
    const ep = isNativeAndroidApp()
        ? 'https://azcarromstore.onrender.com/api/health'
        : '/api/health';
    fetch(ep, { method: 'GET', cache: 'no-store' }).catch(() => {});
}

function compressProfileScreenshotToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Read failed'));
        reader.onload = (ev) => {
            const img = new Image();
            img.onerror = () => reject(new Error('Invalid image'));
            img.onload = () => {
                const maxDim = 640;
                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                const w = Math.max(120, Math.round(img.width * scale));
                const h = Math.max(120, Math.round(img.height * scale));
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL('image/jpeg', 0.68));
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function normalizeDmContactLink(platform, rawInput) {
    const val = String(rawInput || '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) return val;
    if (platform === 'telegram') {
        const handle = extractTelegramUsername(val);
        return handle ? ('https://t.me/' + handle) : '';
    }
    const digits = val.replace(/[^0-9]/g, '');
    if (digits.length >= 10) {
        const full = digits.length === 10 ? ('91' + digits) : digits;
        return 'https://wa.me/' + full;
    }
    return '';
}

function formatWinningsShort(num) {
    const n = Number(num) || 0;
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(n);
}

async function scanCarromProfileWithAi(imageDataUrl) {
    const endpoint = isNativeAndroidApp()
        ? 'https://azcarromstore.onrender.com/api/scan-profile'
        : '/api/scan-profile';
    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.profile) {
        throw new Error(data.error || ('Server HTTP ' + res.status));
    }
    return data.profile;
}

function parseWinningStringClient(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
    const s = String(raw || '').trim().toUpperCase().replace(/,/g, '');
    const m = s.match(/(\d+(?:\.\d+)?)\s*([KMBT])?/);
    if (!m) return 0;
    const base = parseFloat(m[1]) || 0;
    const mult = m[2] === 'T' ? 1e12 : m[2] === 'B' ? 1e9 : m[2] === 'M' ? 1e6 : m[2] === 'K' ? 1e3 : 1;
    return Math.round(base * mult);
}

function inferRankScoreClient(rankName) {
    const r = String(rankName || '').toLowerCase();
    if (/godlike|legend|grand|immortal|champion/.test(r)) return 10;
    if (/master/.test(r)) return 8;
    if (/diamond/.test(r)) return 7;
    if (/platinum/.test(r)) return 6;
    if (/gold/.test(r)) return 5;
    if (/silver/.test(r)) return 3;
    if (/bronze/.test(r)) return 2;
    return 1;
}

function buildUpdatedTournamentWithPlayer(tourney, playerObj, nextPendingReqs = null) {
    const players = Array.isArray(tourney.players) ? [...tourney.players] : [];
    const maxP = Number(tourney.maxPlayers) || 8;
    if (!players.some(p => p.uid === playerObj.uid)) {
        players.push(playerObj);
    }

    const updates = { players };
    if (Array.isArray(nextPendingReqs)) {
        updates.pendingRequests = nextPendingReqs;
    }

    if (players.length >= maxP) {
        const { ordered } = buildSkillMatchedRound1Order(players);
        const rounds = buildEmptyBracketRounds(maxP, ordered);
        if (rounds.length > 1) {
            rounds[0].matches.forEach((m, idx) => {
                if (m.p1 && !m.p2) {
                    m.isBye = true;
                    m.winnerUid = m.p1.uid;
                    const nextM = rounds[1].matches[Math.floor(idx / 2)];
                    if (idx % 2 === 0) nextM.p1 = { ...m.p1, promotedAt: Date.now() };
                    else nextM.p2 = { ...m.p1, promotedAt: Date.now() };
                }
            });
        }
        updates.rounds = rounds;
        updates.status = 'live';
        updates.startedAt = Date.now();
        updates.matchmakingMode = 'ai_auto_v2_0';
        return { updates, wentLive: true };
    }

    updates.rounds = seatPlayerIntoRounds(tourney.rounds, maxP, playerObj);
    updates.status = 'open';
    return { updates, wentLive: false };
}

function openJoinTournamentModal(t) {
    if (!auth.currentUser) {
        openUniversalLoginModal();
        return;
    }
    if (!currentUserProfile || (currentUserProfile.uid && currentUserProfile.uid !== auth.currentUser.uid)) {
        currentUserProfile = {
            uid: auth.currentUser.uid,
            name: auth.currentUser.displayName || 'Player',
            email: auth.currentUser.email || '',
            photoURL: auth.currentUser.photoURL || 'images/Logo.png',
            username: '@' + String(auth.currentUser.displayName || 'player').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)
        };
    }
    warmUpAiServerSilent();
    const modal = document.getElementById('tourneyJoinModal');
    if (!modal) return;

    document.getElementById('tjStepForm')?.classList.remove('hidden');
    document.getElementById('tjStepSent')?.classList.add('hidden');

    const fee = { isFree: true, amount: 0, display: 'Free', btnText: (typeof isCurrentUserVip === 'function' && isCurrentUserVip()) ? '👑 Join Free (VIP)' : '⚡ Join Free' };
    const entryBadge = document.getElementById('tjEntryBadge');
    if (entryBadge) entryBadge.textContent = fee.isFree ? '🏆 FREE AUTO-JOIN' : ('🔒 PAID ENTRY • ' + fee.display);
    document.getElementById('tjTitle').textContent = t.title || 'Join Tournament';
    document.getElementById('tjMeta').textContent = (t.format || 'Best of 5') + ' • ' + (t.maxPlayers || 8) + ' Players • ' + (fee.isFree ? 'Instant Auto Seat' : 'Admin Payment Check');

    const ignInput = document.getElementById('tjIgnInput');
    const uidInput = document.getElementById('tjUidInput');
    const helpBtn = document.getElementById('tjUidHelpBtn');
    const helpDrawer = document.getElementById('tjUidHelpDrawer');
    const shotFile = document.getElementById('tjProfileShotFile');
    const shotPreview = document.getElementById('tjShotPreview');
    const aiStatusEl = document.getElementById('tjAiScanStatus');
    const aiStatsEl = document.getElementById('tjAiStatsPreview');
    const dmPlatSel = document.getElementById('tjDmPlatform');
    const dmInput = document.getElementById('tjDmContactInput');
    const utrInput = document.getElementById('tjUtrInput');
    const confirmBtn = document.getElementById('tjConfirmBtn');

    const defaultLogo = resolveUserAvatar(currentUserProfile);
    let uploadedShotData = '';
    let scannedAiProfile = null;
    let aiScanningNow = false;
    let aiVerifiedOk = false;
    let aiRejectedImage = false;
    let aiLastErrorMsg = '';
    let isSubmittingNow = false;
    let userManuallyTypedUid = false;

    const clearTempShotMemory = () => {
        uploadedShotData = '';
        if (shotFile) shotFile.value = '';
        if (shotPreview) {
            shotPreview.src = '';
            shotPreview.classList.add('hidden');
        }
    };

    if (ignInput) ignInput.value = currentUserProfile.name || '';
    if (uidInput) {
        uidInput.value = '';
        uidInput.oninput = () => { userManuallyTypedUid = uidInput.value.trim().length > 0; };
    }
    clearTempShotMemory();
    if (shotPreview) {
        shotPreview.onclick = () => {
            if (uploadedShotData) openScreenshotLightbox(uploadedShotData, (ignInput?.value || 'Your Carrom Profile').trim(), (uidInput?.value || '').trim(), 'Temporary Scan Preview (Auto-Deleted After Join)');
        };
    }
    if (aiStatusEl) {
        aiStatusEl.textContent = 'AI Required';
        aiStatusEl.className = 'tj-ai-pill';
    }
    if (aiStatsEl) {
        aiStatsEl.innerHTML = '';
        aiStatsEl.classList.add('hidden');
    }
    if (helpDrawer) helpDrawer.classList.remove('open');
    if (helpBtn) {
        helpBtn.setAttribute('aria-expanded', 'false');
        helpBtn.onclick = () => {
            const isOpen = helpDrawer ? helpDrawer.classList.toggle('open') : false;
            helpBtn.setAttribute('aria-expanded', String(isOpen));
        };
    }
    if (dmPlatSel) dmPlatSel.value = currentUserProfile.dmPlatform || 'whatsapp';
    if (dmInput) dmInput.value = currentUserProfile.dmContactRaw || '';
    if (utrInput) utrInput.value = '';

    const syncSubmitLockState = () => {
        if (!confirmBtn) return;
        const utrClean = (utrInput ? utrInput.value : '').trim().replace(/\s+/g, '');
        if (!uploadedShotData) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = '📷 Upload Carrom Profile Screenshot First';
            return;
        }
        if (aiScanningNow) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = '🔍 AI Verifying Carrom Profile...';
            return;
        }
        if (!aiVerifiedOk) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = aiRejectedImage ? '❌ Invalid Screenshot — Upload Carrom Profile' : '⚠️ AI Verification Required (Retry)';
            return;
        }
        if (!fee.isFree && utrClean.length < 10) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = '🔒 Pay ' + fee.display + ' & Enter UTR to Submit';
            return;
        }
        confirmBtn.disabled = false;
        confirmBtn.textContent = fee.isFree ? '⚡ Join & Seat Instantly' : ('✅ Submit Paid Registration (' + fee.display + ')');
    };

    const runAiVerification = async () => {
        if (!uploadedShotData) return;
        scannedAiProfile = null;
        aiVerifiedOk = false;
        aiRejectedImage = false;
        aiLastErrorMsg = '';
        aiScanningNow = true;

        if (aiStatusEl) {
            aiStatusEl.textContent = '🔍 AI Scanning...';
            aiStatusEl.className = 'tj-ai-pill scanning';
        }
        if (aiStatsEl) {
            aiStatsEl.innerHTML = '<span class="tj-stat-chip">⏳ Reading UID, Rank, Level &amp; Winnings...</span>';
            aiStatsEl.classList.remove('hidden');
        }
        syncSubmitLockState();

        try {
            const prof = await scanCarromProfileWithAi(uploadedShotData);
            if (!prof.isCarromProfile) {
                aiVerifiedOk = false;
                aiRejectedImage = true;
                aiLastErrorMsg = prof.rejectionReason || 'Not a valid Carrom in-game Profile screenshot.';
                if (aiStatusEl) {
                    aiStatusEl.textContent = '❌ Invalid Profile';
                    aiStatusEl.className = 'tj-ai-pill err';
                }
                if (aiStatsEl) {
                    aiStatsEl.innerHTML = '<span class="adm-ai-chip warn">❌ ' + escapeHtml(aiLastErrorMsg) + '</span>';
                    aiStatsEl.classList.remove('hidden');
                }
                showCustomAlert({
                    icon: '🤖',
                    title: 'Invalid Screenshot Rejected',
                    message: aiLastErrorMsg + ' Please upload your real Game Profile screenshot.'
                });
            } else {
                scannedAiProfile = prof;
                aiVerifiedOk = true;
                aiRejectedImage = false;

                if (uidInput && prof.gameUid && (!userManuallyTypedUid || !uidInput.value.trim())) {
                    uidInput.value = prof.gameUid;
                }
                if (ignInput && !ignInput.value.trim() && prof.playerName) {
                    ignInput.value = prof.playerName;
                }
                if (aiStatusEl) {
                    aiStatusEl.textContent = '✅ AI Verified';
                    aiStatusEl.className = 'tj-ai-pill ok';
                }
                if (aiStatsEl) {
                    const chips = [];
                    if (prof.gameUid) chips.push('<span class="tj-stat-chip">🎯 ' + escapeHtml(prof.gameUid) + '</span>');
                    if (prof.rankName) chips.push('<span class="tj-stat-chip">🏅 ' + escapeHtml(prof.rankName) + '</span>');
                    if (prof.level > 0) chips.push('<span class="tj-stat-chip">⚡ Lv.' + prof.level + '</span>');
                    if (prof.totalWinningsRaw || prof.totalWinningsNumeric > 0) {
                        chips.push('<span class="tj-stat-chip">🪙 ' + escapeHtml(prof.totalWinningsRaw || formatWinningsShort(prof.totalWinningsNumeric)) + '</span>');
                    }
                    if (prof.countryRankRecord) chips.push('<span class="tj-stat-chip">' + escapeHtml(formatCountryRankDisplay(prof.countryRankRecord)) + '</span>');
                    aiStatsEl.innerHTML = chips.join('');
                    aiStatsEl.classList.toggle('hidden', chips.length === 0);
                }
                if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
            }
        } catch (aiErr) {
            aiVerifiedOk = false;
            aiRejectedImage = false;
            aiLastErrorMsg = (aiErr && aiErr.message) ? aiErr.message : 'AI scanner unreachable';
            console.error('AI profile scan error:', aiLastErrorMsg);
            if (aiStatusEl) {
                aiStatusEl.textContent = '⚠️ Scan Failed';
                aiStatusEl.className = 'tj-ai-pill err';
            }
            if (aiStatsEl) {
                aiStatsEl.innerHTML =
                    '<span class="adm-ai-chip warn">⚠️ ' + escapeHtml(aiLastErrorMsg.slice(0, 95)) + '</span>' +
                    '<button type="button" id="tjRetryAiBtn" class="tj-help-trigger">🔄 Retry Scan</button>';
                aiStatsEl.classList.remove('hidden');
                document.getElementById('tjRetryAiBtn')?.addEventListener('click', () => runAiVerification());
            }
        } finally {
            aiScanningNow = false;
            syncSubmitLockState();
        }
    };

    const submitRegistrationNow = async (triggeredByAutoUtr = false) => {
        if (isSubmittingNow || aiScanningNow) return;
        const ign = (ignInput?.value || '').trim();
        let cuid = (uidInput?.value || '').trim();
        if (!cuid && scannedAiProfile && scannedAiProfile.gameUid) {
            cuid = String(scannedAiProfile.gameUid).trim();
            if (uidInput) uidInput.value = cuid;
        }
        const dmPlat = (dmPlatSel?.value || 'whatsapp');
        const dmRaw = (dmInput?.value || '').trim();
        const dmLink = normalizeDmContactLink(dmPlat, dmRaw);
        const utr = (utrInput?.value || '').trim().replace(/\s+/g, '');

        if (!uploadedShotData) {
            if (!triggeredByAutoUtr) showCustomAlert('Please upload your Game ID Screenshot first.');
            return;
        }
        if (!aiVerifiedOk || !scannedAiProfile || !scannedAiProfile.isCarromProfile) {
            if (!triggeredByAutoUtr) {
                showCustomAlert({
                    icon: '🤖',
                    title: 'AI Verification Required',
                    message: aiLastErrorMsg || 'Your screenshot must pass AI Game Profile verification before submitting.'
                });
            }
            return;
        }
        if (!ign || !cuid) {
            if (!triggeredByAutoUtr) showCustomAlert('Please enter your Player Name and Game UID.');
            return;
        }
        if (!dmLink) {
            if (!triggeredByAutoUtr) showCustomAlert('Please enter a valid WhatsApp link/number or Telegram link/@username for match DM.');
            return;
        }
        if (!fee.isFree && utr.length < 10) {
            if (!triggeredByAutoUtr) showCustomAlert('Payment Required! Complete ' + fee.display + ' UPI payment and enter your 12-digit UTR to submit.');
            return;
        }

        const latest = tournaments.find(x => x.id === t.id) || t;
        const curPlayers = Array.isArray(latest.players) ? latest.players : [];
        const curReqs = Array.isArray(latest.pendingRequests) ? [...latest.pendingRequests] : [];
        const maxP = Number(latest.maxPlayers) || 8;
        const cuidLower = cuid.toLowerCase();

        if (curPlayers.some(p => p.uid === auth.currentUser.uid)) {
            clearTempShotMemory();
            modal.classList.add('hidden');
            return;
        }
        if (curPlayers.some(p => String(p.carromUid || '').trim().toLowerCase() === cuidLower)) {
            showCustomAlert('This Game UID is already registered in this tournament.');
            return;
        }
        if (curPlayers.length >= maxP) {
            showCustomAlert('Sorry! All slots are full and the tournament is already LIVE.');
            clearTempShotMemory();
            modal.classList.add('hidden');
            return;
        }

        const aiUid = scannedAiProfile.gameUid ? String(scannedAiProfile.gameUid).trim() : '';
        const uidMismatch = Boolean(aiUid && aiUid.toLowerCase() !== cuidLower);
        const aiObj = {
            rankName: scannedAiProfile.rankName || 'Unranked',
            rankTierScore: Number(scannedAiProfile.rankTierScore) || 1,
            level: Number(scannedAiProfile.level) || 0,
            totalWinningsRaw: scannedAiProfile.totalWinningsRaw || formatWinningsShort(scannedAiProfile.totalWinningsNumeric || 0),
            totalWinningsNumeric: Number(scannedAiProfile.totalWinningsNumeric) || 0,
            gamesWon: scannedAiProfile.gamesWon != null ? Number(scannedAiProfile.gamesWon) : null,
            gamesPlayed: scannedAiProfile.gamesPlayed != null ? Number(scannedAiProfile.gamesPlayed) : null,
            winPercentage: scannedAiProfile.winPercentage != null ? Number(scannedAiProfile.winPercentage) : null,
            currentWinStreak: scannedAiProfile.currentWinStreak != null ? Number(scannedAiProfile.currentWinStreak) : null,
            bestWinStreak: scannedAiProfile.bestWinStreak != null ? Number(scannedAiProfile.bestWinStreak) : null,
            worldRankRecord: scannedAiProfile.worldRankRecord || null,
            countryRankRecord: scannedAiProfile.countryRankRecord || null,
            scannedUid: aiUid || null,
            uidMismatch: uidMismatch
        };

        isSubmittingNow = true;
        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = fee.isFree ? '⚡ Seating in Bracket...' : '⏳ Submitting Registration...';
        }

        const syncUserMeta = () => {
            const uUpd = {
                carromUid: cuid,
                dmPlatform: dmPlat,
                dmContactRaw: dmRaw,
                dmLink: dmLink,
                aiProfile: aiObj,
                carromProfileScreenshot: deleteField(),
                tourneyLogo: deleteField()
            };
            if (fee.isFree) {
                uUpd.tournamentsPlayed = increment(1);
                uUpd.lastTourneyAt = Date.now();
                if (!currentUserProfile.firstTourneyAt) uUpd.firstTourneyAt = Date.now();
            }
            updateDoc(doc(db, "users", auth.currentUser.uid), uUpd).catch(() => {});
            currentUserProfile.carromUid = cuid;
            currentUserProfile.dmPlatform = dmPlat;
            currentUserProfile.dmContactRaw = dmRaw;
            currentUserProfile.dmLink = dmLink;
            currentUserProfile.aiProfile = aiObj;
            delete currentUserProfile.carromProfileScreenshot;
            delete currentUserProfile.tourneyLogo;
            saveCache('az_cache_user_profile', currentUserProfile);
            syncLocalUserInDirectory(currentUserProfile);
            syncCarromUidPill();
        };

        try {
            if (fee.isFree) {
                const newPlayer = {
                    uid: auth.currentUser.uid,
                    name: ign,
                    username: currentUserProfile.username || '@player',
                    carromUid: cuid,
                    logo: defaultLogo,
                    dmLink: dmLink,
                    dmPlatform: dmPlat,
                    dmContactRaw: dmRaw,
                    aiProfile: aiObj,
                    joinedAt: Date.now()
                };
                const cleanedReqs = curReqs.filter(r => r.uid !== auth.currentUser.uid);
                const { updates, wentLive } = buildUpdatedTournamentWithPlayer(latest, newPlayer, cleanedReqs);

                try {
                    await updateDoc(doc(db, "tournaments", t.id), updates);
                    syncUserMeta();
                    clearTempShotMemory();
                    modal.classList.add('hidden');
                    if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
                    __azActiveBracketTourneyId = t.id;
                    if (typeof window.switchTourneyTab === 'function') window.switchTourneyTab('bracket');
                    showInAppNotifToast(
                        wentLive ? '⚔️ Slots Full — Match LIVE!' : '✅ Seated in Bracket!',
                        wentLive ? 'AI paired Round 1 automatically. Check your match now!' : (ign + ' (' + cuid + ') joined successfully!'),
                        defaultLogo,
                        'earn.html'
                    );
                } catch (permErr) {
                    const isPerm = permErr && (permErr.code === 'permission-denied' || String(permErr.message || '').toLowerCase().includes('permission'));
                    if (!isPerm) throw permErr;
                    const fallbackReq = {
                        reqId: 'req_' + Date.now(),
                        uid: auth.currentUser.uid,
                        name: ign,
                        username: currentUserProfile.username || '@player',
                        carromUid: cuid,
                        logo: defaultLogo,
                        dmPlatform: dmPlat,
                        dmContactRaw: dmRaw,
                        dmLink: dmLink,
                        aiProfile: aiObj,
                        feeDisplay: fee.display,
                        paidVerified: false,
                        utr: '',
                        createdAt: Date.now()
                    };
                    cleanedReqs.push(fallbackReq);
                    await updateDoc(doc(db, "tournaments", t.id), { pendingRequests: cleanedReqs });
                    syncUserMeta();
                    clearTempShotMemory();
                    openJoinRequestSentView(latest, fallbackReq);
                }
            } else {
                const newReq = {
                    reqId: 'req_' + Date.now(),
                    uid: auth.currentUser.uid,
                    name: ign,
                    username: currentUserProfile.username || '@player',
                    carromUid: cuid,
                    logo: defaultLogo,
                    dmPlatform: dmPlat,
                    dmContactRaw: dmRaw,
                    dmLink: dmLink,
                    aiProfile: aiObj,
                    feeDisplay: fee.display,
                    paidVerified: utr.length >= 10,
                    utr: utr,
                    createdAt: Date.now()
                };
                const nextReqs = curReqs.filter(r => r.uid !== auth.currentUser.uid);
                nextReqs.push(newReq);
                await updateDoc(doc(db, "tournaments", t.id), { pendingRequests: nextReqs });
                syncUserMeta();
                clearTempShotMemory();
                if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
                openJoinRequestSentView(latest, newReq);
            }
        } catch (err) {
            console.error('Join tournament error:', err);
            showCustomAlert('Could not complete registration. Please try again.');
        } finally {
            isSubmittingNow = false;
            syncSubmitLockState();
        }
    };

    if (shotFile) {
        shotFile.onchange = async () => {
            const f = shotFile.files && shotFile.files[0];
            if (!f) return;
            try {
                uploadedShotData = await compressProfileScreenshotToDataUrl(f);
                if (shotPreview) {
                    shotPreview.src = uploadedShotData;
                    shotPreview.classList.remove('hidden');
                }
                await runAiVerification();
            } catch (e) {
                showCustomAlert('Could not process that screenshot. Try another photo.');
                syncSubmitLockState();
            }
        };
    }

    const paySection = document.getElementById('tjPaySection');
    const payAmtEl = document.getElementById('tjPayAmountText');
    const autoPayBtn = document.getElementById('tjAutoPayBtn');
    const upiMiniBox = document.getElementById('tjUpiMiniBox');

    if (paySection) paySection.classList.toggle('hidden', fee.isFree);
    if (!fee.isFree) {
        if (payAmtEl) payAmtEl.textContent = fee.display;
        const autoOn = Boolean(storeSettings.autoPayEnabled && String(storeSettings.autoPayApiUrl || '').trim());
        const upiOn = Boolean(storeSettings.upiEnabled && String(storeSettings.upiId || '').trim());

        if (autoPayBtn) {
            autoPayBtn.classList.toggle('hidden', !autoOn);
            autoPayBtn.onclick = () => {
                const rawApiUrl = String(storeSettings.autoPayApiUrl || '').trim();
                const orderId = 'T' + Date.now().toString().slice(-7);
                if (rawApiUrl.includes('{amount}') || rawApiUrl.includes('{order_id}')) {
                    const resolved = rawApiUrl
                        .replace(/\{amount\}/g, encodeURIComponent(String(fee.amount)))
                        .replace(/\{order_id\}/g, encodeURIComponent(orderId))
                        .replace(/\{product\}/g, encodeURIComponent(t.title || 'Tournament'))
                        .replace(/\{plan\}/g, 'Entry')
                        .replace(/\{email\}/g, encodeURIComponent(currentUserProfile.email || ''));
                    window.open(resolved, '_blank');
                } else {
                    window.open(rawApiUrl, '_blank');
                }
            };
        }

        if (upiMiniBox) {
            upiMiniBox.classList.toggle('hidden', !upiOn);
            if (upiOn) {
                const upiId = String(storeSettings.upiId || '').trim();
                const upiName = String(storeSettings.upiName || 'AZ Carrom Store').trim();
                const upiParams = new URLSearchParams({ pa: upiId, pn: upiName, cu: 'INR', am: String(fee.amount), tn: (t.title || 'Tournament').slice(0, 35) });
                const upiLink = 'upi://pay?' + upiParams.toString();
                const qrUrl = String(storeSettings.upiQrUrl || '').trim() || ('https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=6&data=' + encodeURIComponent(upiLink));
                const qrImg = document.getElementById('tjUpiQrImg');
                const idTxt = document.getElementById('tjUpiIdText');
                const appBtn = document.getElementById('tjOpenUpiAppBtn');
                const cpyBtn = document.getElementById('tjCopyUpiBtn');
                if (qrImg) qrImg.src = qrUrl;
                if (idTxt) idTxt.textContent = upiId;
                if (appBtn) appBtn.href = upiLink;
                if (cpyBtn) {
                    cpyBtn.onclick = () => {
                        navigator.clipboard.writeText(upiId).catch(() => {});
                        cpyBtn.textContent = 'Copied ✓';
                        setTimeout(() => { cpyBtn.textContent = 'Copy'; }, 1400);
                    };
                }
            }
        }

        if (utrInput) {
            utrInput.oninput = () => {
                syncSubmitLockState();
                const cleanUtr = utrInput.value.trim().replace(/\s+/g, '');
                if (/^\d{12}$/.test(cleanUtr) && uploadedShotData && aiVerifiedOk && !aiScanningNow) {
                    const hasName = Boolean((ignInput?.value || '').trim());
                    const hasUid = Boolean((uidInput?.value || '').trim() || (scannedAiProfile && scannedAiProfile.gameUid));
                    const hasDm = Boolean(normalizeDmContactLink(dmPlatSel?.value || 'whatsapp', dmInput?.value || ''));
                    if (hasName && hasUid && hasDm) {
                        submitRegistrationNow(true);
                    }
                }
            };
        }
    }

    if (confirmBtn) {
        confirmBtn.onclick = () => submitRegistrationNow(false);
    }
    syncSubmitLockState();
    modal.classList.remove('hidden');
}

function getRoundName(roundIdx, totalRounds) {
    const remaining = totalRounds - roundIdx;
    if (remaining === 1) return '🏆 Final';
    if (remaining === 2) return '🔥 Semi-Finals';
    if (remaining === 3) return '⚔️ Quarter-Finals';
    if (remaining === 4) return 'Round of 16';
    if (remaining === 5) return 'Round of 32';
    if (remaining === 6) return 'Round of 64';
    return 'Round ' + (roundIdx + 1);
}

function renderTournamentBracket() {
    const sel = document.getElementById('bracketTourneySelect');
    const stage = document.getElementById('tourneyBracketStage');
    const metaBar = document.getElementById('bracketMetaBar');
    if (!sel || !stage) return;

    sel.innerHTML = '';
    if (tournaments.length === 0) {
        sel.innerHTML = '<option value="">No Tournaments</option>';
        if (metaBar) metaBar.classList.add('hidden');
        stage.innerHTML = '<div class="adm-empty-note">Create a tournament to preview its Esports Bracket Tree.</div>';
        return;
    }

    tournaments.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = (t.title || 'Tournament') + ' (' + (t.status || 'open').toUpperCase() + ')';
        sel.appendChild(opt);
    });

    if (!__azActiveBracketTourneyId || !tournaments.some(t => t.id === __azActiveBracketTourneyId)) {
        const liveOne = tournaments.find(t => t.status === 'live') || tournaments[0];
        __azActiveBracketTourneyId = liveOne.id;
    }
    sel.value = __azActiveBracketTourneyId;

    const tourney = tournaments.find(t => t.id === __azActiveBracketTourneyId);
    if (!tourney) return;

    const players = Array.isArray(tourney.players) ? tourney.players : [];
    const fee = parseTourneyEntryFee(tourney.entryFee);
    const firstPrize = getNormalizedPrizes(tourney)[0];

    if (metaBar) {
        metaBar.classList.remove('hidden');
        const hasFreeSlot = players.length < (Number(tourney.maxPlayers) || 8) && tourney.status !== 'completed';
        const adminAddBtn = (isSuperAdmin() && hasFreeSlot)
            ? '<button type="button" id="tbAdminAddPlayerBtn" class="upi-copy-btn" style="padding:4px 10px;">+ Add Player</button>'
            : '';
        metaBar.innerHTML =
            '<span>🥇 ' + escapeHtml(firstPrize ? firstPrize.reward : 'Prize') + '</span>' +
            '<div style="display:flex; align-items:center; gap:8px;">' +
                '<span>' + escapeHtml(fee.display) + ' • ' + players.length + '/' + (tourney.maxPlayers || 8) + '</span>' +
                adminAddBtn +
            '</div>';
        metaBar.querySelector('#tbAdminAddPlayerBtn')?.addEventListener('click', () => openAdminAddPlayerDialog(tourney.id));
    }

    const rounds = (Array.isArray(tourney.rounds) && tourney.rounds.length > 0)
        ? tourney.rounds
        : buildEmptyBracketRounds(tourney.maxPlayers || 8, players);

    const myUid = auth.currentUser ? auth.currentUser.uid : '';
    const isAdminUser = isSuperAdmin();
    const svgPrev = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>';
    const svgNext = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';
    const svgClose = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

    const tree = document.createElement('div');
    tree.className = 'tb-tree';

    rounds.forEach((round, rIdx) => {
        const isFinal = (rIdx === rounds.length - 1);
        const col = document.createElement('div');
        col.className = 'tb-round-col' + (isFinal ? ' is-final' : '');

        const head = document.createElement('div');
        head.className = 'tb-round-head';
        head.textContent = getRoundName(rIdx, rounds.length);
        col.appendChild(head);

        const matchesWrap = document.createElement('div');
        matchesWrap.className = 'tb-round-matches';

        const matches = Array.isArray(round.matches) ? round.matches : [];
        matches.forEach((m, mIdx) => {
            const isMine = Boolean(myUid && ((m.p1 && m.p1.uid === myUid) || (m.p2 && m.p2.uid === myUid)));
            const recentPromo1 = m.p1 && m.p1.promotedAt && (Date.now() - m.p1.promotedAt < 15000);
            const recentPromo2 = m.p2 && m.p2.promotedAt && (Date.now() - m.p2.promotedAt < 15000);
            const p1Win = Boolean(m.winnerUid && m.p1 && m.winnerUid === m.p1.uid);
            const p2Win = Boolean(m.winnerUid && m.p2 && m.winnerUid === m.p2.uid);

            const buildSlotHtml = (pObj, isWin, isPromo, slotNum, slotKey) => {
                if (!pObj) {
                    return '<div class="tb-slot empty">' +
                        '<img src="images/Logo.png" class="tb-slot-logo" alt="">' +
                        '<div class="tb-slot-meta">' +
                            '<span class="tb-slot-name">' + (rIdx === 0 ? ('Open Slot #' + slotNum) : 'Winner Advances') + '</span>' +
                            '<span class="tb-slot-uid">Waiting...</span>' +
                        '</div>' +
                    '</div>';
                }

                const vis = resolveLivePlayerVisuals(pObj);
                let adminBtnsHtml = '';
                if (isAdminUser && pObj.uid) {
                    const prevBtn = (rIdx > 0)
                        ? '<button type="button" class="tb-slot-ctrl-btn tb-slot-prev-btn" data-slot="' + slotKey + '" title="Move Back to Previous Round">' + svgPrev + '</button>'
                        : '';
                    const nextBtn = '<button type="button" class="tb-slot-ctrl-btn tb-slot-next-btn" data-slot="' + slotKey + '" title="' + (isFinal ? 'Crown Champion' : 'Advance to Next Round') + '">' + svgNext + '</button>';
                    const delBtn = '<button type="button" class="tb-slot-ctrl-btn tb-slot-del-btn" data-slot="' + slotKey + '" data-uid="' + escapeHtml(pObj.uid) + '" title="Remove from Bracket">' + svgClose + '</button>';
                    adminBtnsHtml = '<div class="tb-admin-ctrl-group">' + prevBtn + nextBtn + delBtn + '</div>';
                }

                return '<div class="tb-slot is-scoutable' + (isWin ? ' winner' : '') + (isPromo ? ' promoted' : '') + '" data-scout-slot="' + slotKey + '" title="Tap to view Carrom ID & DM">' +
                    buildAvatarBoxHtml(vis.avatarSrc, vis.frameSrc, 'az-av-slot') +
                    '<div class="tb-slot-meta">' +
                        '<span class="tb-slot-name">' + escapeHtml(vis.name) + '</span>' +
                        '<span class="tb-slot-uid">' + escapeHtml(vis.carromUid || 'UID') + '</span>' +
                    '</div>' +
                    (isWin ? '<span style="font-size:0.75rem;">👑</span>' : '') +
                    adminBtnsHtml +
                '</div>';
            };

            const mWrap = document.createElement('div');
            mWrap.className = 'tb-match-wrap';

            const mCard = document.createElement('div');
            mCard.className = 'tb-match-card' + (isMine ? ' my-match' : '');
            mCard.innerHTML =
                '<div class="tb-match-top"><span>Match #' + (mIdx + 1) + '</span><span>' + (m.winnerUid ? '✅ Done' : isMine ? '⚡ Your Match' : (m.p1 && m.p2 ? '⚔️ Live' : '⏳ Open')) + '</span></div>' +
                buildSlotHtml(m.p1, p1Win, recentPromo1, mIdx * 2 + 1, 'p1') +
                buildSlotHtml(m.p2, p2Win, recentPromo2, mIdx * 2 + 2, 'p2');

            mCard.querySelectorAll('.tb-slot[data-scout-slot]').forEach(slotEl => {
                slotEl.addEventListener('click', (ev) => {
                    if (ev.target.closest('.tb-admin-ctrl-group, .tb-slot-ctrl-btn')) return;
                    ev.stopPropagation();
                    const sk = slotEl.dataset.scoutSlot;
                    const targetP = sk === 'p1' ? m.p1 : m.p2;
                    if (targetP) openTournamentPlayerProfile(targetP, tourney);
                });
            });
            mCard.querySelectorAll('.tb-slot-prev-btn').forEach(btn => {
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    adminStepBackBracketPlayer(tourney.id, rIdx, mIdx, btn.dataset.slot, false);
                });
            });
            mCard.querySelectorAll('.tb-slot-next-btn').forEach(btn => {
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    const sk = btn.dataset.slot;
                    const targetP = sk === 'p1' ? m.p1 : m.p2;
                    if (targetP && targetP.uid) {
                        advanceMatchWinner(tourney.id, rIdx, mIdx, targetP.uid);
                    }
                });
            });
            mCard.querySelectorAll('.tb-slot-del-btn').forEach(delEl => {
                delEl.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    const sk = delEl.dataset.slot;
                    const targetP = sk === 'p1' ? m.p1 : m.p2;
                    adminRemovePlayerFromBracket(tourney.id, rIdx, mIdx, sk, targetP, false);
                });
            });

            mCard.addEventListener('click', () => {
                const slotsRemaining = players.length < (Number(tourney.maxPlayers) || 8) && tourney.status !== 'completed';
                if (!m.p1 && !m.p2) {
                    if (rIdx === 0 && slotsRemaining) {
                        if (isAdminUser) openAdminAddPlayerDialog(tourney.id);
                        else openJoinTournamentModal(tourney);
                    }
                    return;
                }
                openMatchRoomModal(tourney, rIdx, mIdx, m);
            });
            mWrap.appendChild(mCard);
            matchesWrap.appendChild(mWrap);
        });

        col.appendChild(matchesWrap);
        tree.appendChild(col);
    });

    const champCol = document.createElement('div');
    champCol.className = 'tb-champ-col';
    const champVis = tourney.winner ? resolveLivePlayerVisuals(tourney.winner) : null;
    const champBackBtnHtml = (isAdminUser && tourney.winner && tourney.winner.uid)
        ? '<button type="button" id="tbChampStepBackBtn" class="tb-champ-undo-btn" title="Move Champion Back to Final">' + svgPrev + '<span>Step Back</span></button>'
        : '';

    champCol.innerHTML =
        '<div class="tb-round-head tb-champ-head">👑 Champion</div>' +
        '<div class="tb-round-matches"><div class="tb-match-wrap">' +
            '<div class="tb-champ-card">' +
                '<div style="font-size:1.8rem; margin-bottom:4px;">🏆</div>' +
                (champVis ? ('<div style="display:flex; justify-content:center; margin:4px 0 8px;">' + buildAvatarBoxHtml(champVis.avatarSrc, champVis.frameSrc, 'az-av-champ') + '</div>') : '') +
                '<div style="font-size:0.9rem; font-weight:800; color:var(--text-primary); margin-top:4px;">' + escapeHtml(champVis ? champVis.name : 'Awaiting Final') + '</div>' +
                (champVis && champVis.carromUid ? '<div style="font-size:0.68rem; font-weight:700; color:var(--accent-cyan); margin-top:2px;">' + escapeHtml(champVis.carromUid) + '</div>' : '') +
                champBackBtnHtml +
            '</div>' +
        '</div></div>';

    if (tourney.winner) {
        const cCard = champCol.querySelector('.tb-champ-card');
        if (cCard) {
            cCard.style.cursor = 'pointer';
            cCard.addEventListener('click', (ev) => {
                if (ev.target.closest('#tbChampStepBackBtn')) return;
                openTournamentPlayerProfile(tourney.winner, tourney);
            });
        }
    }
    champCol.querySelector('#tbChampStepBackBtn')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        adminStepBackBracketPlayer(tourney.id, rounds.length, 0, 'champ', true);
    });

    tree.appendChild(champCol);
    stage.replaceChildren(tree);
}

function openMatchRoomModal(tourney, rIdx, mIdx, match) {
    const modal = document.getElementById('tourneyMatchModal');
    if (!modal) return;
    __azActiveMatchCtx = { tourneyId: tourney.id, rIdx, mIdx };

    const totalR = (tourney.rounds && tourney.rounds.length) ? tourney.rounds.length : Math.log2(Number(tourney.maxPlayers) || 8);
    document.getElementById('tmRoundLabel').textContent = getRoundName(rIdx, totalR) + ' • MATCH #' + (mIdx + 1);
    document.getElementById('tmTourneyTitle').textContent = tourney.title || 'Match Room';

    const p1 = match.p1 || { name: 'Waiting...', carromUid: 'TBD', uid: '', logo: 'images/Logo.png' };
    const p2 = match.p2 || { name: 'Waiting...', carromUid: 'TBD', uid: '', logo: 'images/Logo.png' };

    const vsBox = document.getElementById('tmVsBox');
    const ownerDel = isSuperAdmin();
    if (vsBox) {
        const p1Del = (ownerDel && p1.uid) ? '<button type="button" class="tm-admin-del-btn" data-slot="p1">✕ Remove</button>' : '';
        const p2Del = (ownerDel && p2.uid) ? '<button type="button" class="tm-admin-del-btn" data-slot="p2">✕ Remove</button>' : '';
        const v1 = p1.uid ? resolveLivePlayerVisuals(p1) : { name: p1.name, carromUid: p1.carromUid, avatarSrc: 'images/Logo.png', frameSrc: '' };
        const v2 = p2.uid ? resolveLivePlayerVisuals(p2) : { name: p2.name, carromUid: p2.carromUid, avatarSrc: 'images/Logo.png', frameSrc: '' };
        vsBox.innerHTML =
            '<div class="tm-player-box is-scoutable" title="Tap to view Carrom ID & DM">' +
                '<div style="display:flex; justify-content:center; margin-bottom:5px;">' + buildAvatarBoxHtml(v1.avatarSrc, v1.frameSrc, 'az-av-match') + '</div>' +
                '<div class="tm-p-name">' + escapeHtml(v1.name) + '</div>' +
                '<div class="tm-p-uid" data-copy="' + escapeHtml(v1.carromUid || '') + '">📋 ' + escapeHtml(v1.carromUid || 'TBD') + '</div>' +
                p1Del +
            '</div>' +
            '<div class="tm-vs-pill">VS</div>' +
            '<div class="tm-player-box is-scoutable" title="Tap to view Carrom ID & DM">' +
                '<div style="display:flex; justify-content:center; margin-bottom:5px;">' + buildAvatarBoxHtml(v2.avatarSrc, v2.frameSrc, 'az-av-match') + '</div>' +
                '<div class="tm-p-name">' + escapeHtml(v2.name) + '</div>' +
                '<div class="tm-p-uid" data-copy="' + escapeHtml(v2.carromUid || '') + '">📋 ' + escapeHtml(v2.carromUid || 'TBD') + '</div>' +
                p2Del +
            '</div>';
        vsBox.querySelectorAll('.tm-player-box').forEach((boxEl, bIdx) => {
            const targetP = bIdx === 0 ? p1 : p2;
            if (!targetP || !targetP.uid) return;
            boxEl.addEventListener('click', (ev) => {
                if (ev.target.closest('.tm-p-uid, .tm-admin-del-btn')) return;
                openTournamentPlayerProfile(targetP, tourney);
            });
        });
        vsBox.querySelectorAll('.tm-p-uid').forEach(el => {
            el.addEventListener('click', () => {
                const v = el.dataset.copy;
                if (v && v !== 'TBD') {
                    navigator.clipboard.writeText(v).catch(() => {});
                    const old = el.textContent;
                    el.textContent = '✅ Copied!';
                    setTimeout(() => { el.textContent = old; }, 1200);
                }
            });
        });
        vsBox.querySelectorAll('.tm-admin-del-btn').forEach(btn => {
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                const sk = btn.dataset.slot;
                const targetP = sk === 'p1' ? match.p1 : match.p2;
                adminRemovePlayerFromBracket(tourney.id, rIdx, mIdx, sk, targetP, true);
            });
        });
    }

    const myUid = auth.currentUser ? auth.currentUser.uid : '';
    const isParticipant = Boolean(myUid && (p1.uid === myUid || p2.uid === myUid));
    const fpStatus = document.getElementById('tmFpStatusBadge');
    const myReport = (match.antiCheat && myUid) ? match.antiCheat[myUid] : null;
    if (fpStatus) {
        if (myReport) {
            fpStatus.textContent = myReport.status === 'fair' ? '✅ Fair Verified' : '⚠️ Alert Flagged';
            fpStatus.classList.toggle('alert', myReport.status !== 'fair');
        } else {
            fpStatus.textContent = 'Ready';
            fpStatus.classList.remove('alert');
        }
    }

    const startFpBtn = document.getElementById('tmStartFairPlayBtn');
    if (startFpBtn) {
        startFpBtn.onclick = () => {
            if (!auth.currentUser) return openUniversalLoginModal();
            const matchCode = (tourney.id.slice(0, 5) + '-R' + (rIdx + 1) + 'M' + (mIdx + 1)).toUpperCase();
            modal.classList.add('hidden');
            launchNativeScreenRecorder(matchCode, tourney.id, rIdx, mIdx, false);
        };
    }

    const resultBox = document.getElementById('tmResultBox');
    const winSel = document.getElementById('tmWinnerSelect');
    const noteInp = document.getElementById('tmScoreNote');
    const submitBtn = document.getElementById('tmSubmitResultBtn');

    if (resultBox && winSel && submitBtn) {
        const hasLiveRounds = Array.isArray(tourney.rounds) && tourney.rounds.length > 0;
        const canSubmit = hasLiveRounds && isParticipant && !match.winnerUid && p1.uid && p2.uid;
        resultBox.classList.toggle('hidden', !canSubmit);
        if (canSubmit) {
            winSel.innerHTML =
                '<option value="' + escapeHtml(p1.uid) + '">Winner: ' + escapeHtml(p1.name) + '</option>' +
                '<option value="' + escapeHtml(p2.uid) + '">Winner: ' + escapeHtml(p2.name) + '</option>';
            if (noteInp) noteInp.value = '';
            submitBtn.onclick = async () => {
                submitBtn.disabled = true;
                submitBtn.textContent = '⏳ Submitting...';
                try {
                    const fresh = tournaments.find(x => x.id === tourney.id);
                    const roundsCopy = JSON.parse(JSON.stringify(fresh.rounds || []));
                    const targetM = roundsCopy[rIdx].matches[mIdx];
                    targetM.claimedWinnerUid = winSel.value;
                    targetM.claimedBy = currentUserProfile ? currentUserProfile.name : 'Player';
                    targetM.scoreNote = (noteInp?.value || '').trim();
                    targetM.claimedAt = Date.now();
                    await updateDoc(doc(db, "tournaments", tourney.id), { rounds: roundsCopy });
                    modal.classList.add('hidden');
                    showCustomAlert({ icon: '✅', title: 'Result Sent!', message: 'Admin will verify Fair-Play status and advance the winner automatically.' });
                } catch (err) {
                    showCustomAlert('Could not submit result. Try again.');
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.textContent = '📩 Submit Match Result';
                }
            };
        }
    }

    modal.classList.remove('hidden');
}

window.__azOnFairPlayReport = async function(reportJsonStr) {
    try {
        const rep = typeof reportJsonStr === 'string' ? JSON.parse(reportJsonStr) : reportJsonStr;
        if (!rep || !rep.tourneyId || !auth.currentUser) return;
        const fresh = tournaments.find(x => x.id === rep.tourneyId);
        if (!fresh || !Array.isArray(fresh.rounds)) return;
        const roundsCopy = JSON.parse(JSON.stringify(fresh.rounds));
        const m = roundsCopy[rep.rIdx] && roundsCopy[rep.rIdx].matches && roundsCopy[rep.rIdx].matches[rep.mIdx];
        if (!m) return;
        if (!m.antiCheat) m.antiCheat = {};
        m.antiCheat[auth.currentUser.uid] = {
            status: rep.status || 'fair',
            flags: Array.isArray(rep.flags) ? rep.flags : [],
            switches: Number(rep.switches) || 0,
            durationSec: Number(rep.durationSec) || 0,
            savedFile: rep.savedFile || '',
            updatedAt: Date.now()
        };
        await updateDoc(doc(db, "tournaments", rep.tourneyId), { rounds: roundsCopy });
        showInAppNotifToast('🛡️ Fair-Play Report Synced', rep.status === 'fair' ? 'Clean match verified locally!' : 'Warning flags logged for Admin review.', 'images/Logo.png', 'earn.html');
    } catch (e) {}
};

function renderTournamentRules() {
    const list = document.getElementById('tourneyRulesList');
    const meta = document.getElementById('rulesUpdatedMeta');
    if (meta && tourneyRulesDoc.updatedAt) {
        meta.textContent = 'Updated ' + formatRelativeTime(tourneyRulesDoc.updatedAt);
    }
    if (!list) return;
    const rules = Array.isArray(tourneyRulesDoc.rules) ? tourneyRulesDoc.rules : [];
    if (rules.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No tournament rules published yet.</div>';
        return;
    }
    list.innerHTML = '';
    rules.forEach((r, idx) => {
        const card = document.createElement('div');
        card.className = 'tr-rule-card';
        card.innerHTML =
            '<div class="tr-rule-head">' +
                '<span class="tr-rule-num">' + (idx + 1) + '</span>' +
                '<span class="tr-rule-title">' + escapeHtml(r.title || 'Rule') + '</span>' +
            '</div>' +
            '<div class="tr-rule-desc">' + escapeHtml(r.desc || '') + '</div>';
        list.appendChild(card);
    });
}

// ================= ADMIN TOURNAMENT MANAGER V2 =================
function appendTourneyPrizeRow(rankVal = '', rewardVal = '') {
    const container = document.getElementById('adminTourneyPrizesContainer');
    if (!container) return;
    const nextNum = container.children.length + 1;
    const row = document.createElement('div');
    row.className = 'adm-tier-row';
    row.innerHTML =
        '<input type="text" class="cyber-input adm-input t-prize-rank-in" placeholder="' + getOrdinalLabel(nextNum) + '" value="' + escapeHtml(rankVal || getOrdinalLabel(nextNum)) + '" required>' +
        '<input type="text" class="cyber-input adm-input t-prize-val-in" placeholder="e.g. Carrom Pass / ₹200" value="' + escapeHtml(rewardVal) + '" required>' +
        '<button type="button" class="remove-tier-btn" onclick="this.parentElement.remove()" title="Remove">&times;</button>';
    container.appendChild(row);
}

function resetDefaultPrizeRows() {
    const c = document.getElementById('adminTourneyPrizesContainer');
    if (!c) return;
    c.innerHTML = '';
    appendTourneyPrizeRow('1st Prize', '');
    appendTourneyPrizeRow('2nd Prize', '');
    appendTourneyPrizeRow('3rd Prize', '');
}

function switchAdminTourneySubTab(key) {
    const map = {
        tourneys: { btn: 'admTSubTourneys', panel: 'admTourneyPanelList' },
        requests: { btn: 'admTSubRequests', panel: 'admTourneyPanelRequests' },
        matches:  { btn: 'admTSubMatches',  panel: 'admTourneyPanelMatches' },
        rules:    { btn: 'admTSubRules',    panel: 'admTourneyPanelRules' }
    };
    Object.entries(map).forEach(([k, ids]) => {
        document.getElementById(ids.btn)?.classList.toggle('active', k === key);
        document.getElementById(ids.panel)?.classList.toggle('hidden', k !== key);
    });
    if (key === 'requests') renderAdminJoinRequests();
    if (key === 'matches') { renderAdminMatches(); if (typeof renderAdminCheatAlerts === 'function') renderAdminCheatAlerts(); }
    if (key === 'rules') renderAdminRulesList();
}

function setupAdminTournamentManager() {
    const subWrap = document.getElementById('admTourneySubTabs');
    if (subWrap) {
        subWrap.querySelectorAll('.adm-sub-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => switchAdminTourneySubTab(btn.dataset.tsub || 'tourneys'));
        });
    }

    document.getElementById('addTourneyPrizeBtn')?.addEventListener('click', () => appendTourneyPrizeRow('', ''));
    const prizeContainer = document.getElementById('adminTourneyPrizesContainer');
    if (prizeContainer && prizeContainer.children.length === 0) resetDefaultPrizeRows();

    const tForm = document.getElementById('tourneyForm');
    if (tForm) {
        tForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!isSuperAdmin()) return;
            const editId = document.getElementById('tEditId')?.value || '';
            const maxP = Number(document.getElementById('tMaxPlayers')?.value) || 8;
            const prizeRows = document.querySelectorAll('#adminTourneyPrizesContainer .adm-tier-row');
            const extractedPrizes = [];
            prizeRows.forEach((row, idx) => {
                const rk = (row.querySelector('.t-prize-rank-in')?.value || '').trim() || getOrdinalLabel(idx + 1);
                const rw = (row.querySelector('.t-prize-val-in')?.value || '').trim();
                if (rw) extractedPrizes.push({ rank: rk, reward: rw });
            });

            const payload = {
                title: (document.getElementById('tFormTitleInput')?.value || '').trim(),
                prizes: extractedPrizes,
                prizePool: extractedPrizes[0] ? extractedPrizes[0].reward : 'TBA',
                maxPlayers: maxP,
                format: (document.getElementById('tFormat')?.value || 'Best of 5').trim(),
                schedule: (document.getElementById('tSchedule')?.value || '').trim(),
                bannerUrl: (document.getElementById('tBannerUrl')?.value || '').trim(),
                sponsorName: (document.getElementById('tSponsorName')?.value || '').trim(),
                entryFee: (document.getElementById('tEntryFee')?.value || 'Free').trim(),
                sponsorLogo: '',
                sponsorLink: (document.getElementById('tSponsorLink')?.value || '').trim(),
                desc: (document.getElementById('tDesc')?.value || '').trim()
            };
            try {
                if (editId) {
                    const existingT = tournaments.find(x => x.id === editId);
                    if (existingT && (existingT.status || 'open') === 'open' && Number(existingT.maxPlayers) !== maxP) {
                        payload.rounds = buildEmptyBracketRounds(maxP, existingT.players || []);
                    }
                    await updateDoc(doc(db, "tournaments", editId), payload);
                } else {
                    payload.status = 'open';
                    payload.players = [];
                    payload.pendingRequests = [];
                    payload.rounds = buildEmptyBracketRounds(maxP, []);
                    payload.winner = null;
                    payload.createdAt = Date.now();
                    await addDoc(collection(db, "tournaments"), payload);
                }
                const toast = document.getElementById('tSaveToast');
                if (toast) { toast.classList.remove('hidden'); setTimeout(() => toast.classList.add('hidden'), 2600); }
                resetTourneyForm();
            } catch (err) {
                console.error('Save tournament error:', err);
                showCustomAlert('Could not save tournament.');
            }
        });
    }
    document.getElementById('tCancelBtn')?.addEventListener('click', resetTourneyForm);
    document.getElementById('admMatchTourneySelect')?.addEventListener('change', renderAdminMatches);

    // Live Announcement Form
    const annForm = document.getElementById('arenaAnnounceForm');
    if (annForm) {
        annForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!isSuperAdmin()) return;
            const msg = (document.getElementById('arenaAnnounceInput')?.value || '').trim();
            if (!msg) return;
            await setDoc(doc(db, "settings", "arenaAnnouncement"), {
                message: msg,
                version: (Number(arenaAnnouncementDoc.version) || 0) + 1,
                updatedAt: Date.now()
            }).catch(() => {});
            showCustomAlert({ icon: '📢', title: 'Broadcast Sent!', message: 'Live banner updated & all players notified.' });
        });
    }
    document.getElementById('arenaAnnounceClearBtn')?.addEventListener('click', async () => {
        if (!isSuperAdmin()) return;
        await setDoc(doc(db, "settings", "arenaAnnouncement"), {
            message: '',
            version: Number(arenaAnnouncementDoc.version) || 0,
            updatedAt: Date.now()
        }).catch(() => {});
        const inp = document.getElementById('arenaAnnounceInput');
        if (inp) inp.value = '';
    });

    // Live Rules Form
    const ruleForm = document.getElementById('tourneyRuleForm');
    if (ruleForm) {
        ruleForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!isSuperAdmin()) return;
            const editId = document.getElementById('trEditId')?.value || '';
            const rTitle = (document.getElementById('trTitle')?.value || '').trim();
            const rDesc = (document.getElementById('trDesc')?.value || '').trim();
            if (!rTitle || !rDesc) return;

            const rulesCopy = Array.isArray(tourneyRulesDoc.rules) ? [...tourneyRulesDoc.rules] : [];
            let summary = '';
            if (editId) {
                const idx = rulesCopy.findIndex(r => r.id === editId);
                if (idx !== -1) rulesCopy[idx] = { ...rulesCopy[idx], title: rTitle, desc: rDesc, updatedAt: Date.now() };
                summary = 'Rule updated: ' + rTitle;
            } else {
                rulesCopy.push({ id: 'r_' + Date.now(), title: rTitle, desc: rDesc, updatedAt: Date.now() });
                summary = 'New rule added: ' + rTitle;
            }
            try {
                await setDoc(doc(db, "settings", "tournamentRules"), {
                    version: (Number(tourneyRulesDoc.version) || 0) + 1,
                    rules: rulesCopy,
                    lastChangeSummary: summary,
                    updatedAt: Date.now()
                });
                const toast = document.getElementById('trSaveToast');
                if (toast) { toast.classList.remove('hidden'); setTimeout(() => toast.classList.add('hidden'), 2600); }
                resetRuleForm();
            } catch (err) {
                showCustomAlert('Could not save rule.');
            }
        });
    }
    document.getElementById('trCancelBtn')?.addEventListener('click', resetRuleForm);
    renderAdminTournamentAll();
}

function resetTourneyForm() {
    document.getElementById('tourneyForm')?.reset();
    if (document.getElementById('tEditId')) document.getElementById('tEditId').value = '';
    if (document.getElementById('tFormHeading')) document.getElementById('tFormHeading').textContent = 'Create Tournament';
    if (document.getElementById('tSubmitBtn')) document.getElementById('tSubmitBtn').textContent = '🏆 Publish Tournament';
    document.getElementById('tCancelBtn')?.classList.add('hidden');
    resetDefaultPrizeRows();
}

function resetRuleForm() {
    document.getElementById('tourneyRuleForm')?.reset();
    if (document.getElementById('trEditId')) document.getElementById('trEditId').value = '';
    if (document.getElementById('trFormHeading')) document.getElementById('trFormHeading').textContent = 'Add / Update Rule';
    if (document.getElementById('trSubmitBtn')) document.getElementById('trSubmitBtn').textContent = '🔔 Save Rule & Notify All';
    document.getElementById('trCancelBtn')?.classList.add('hidden');
}

function renderAdminTournamentAll() {
    if (!isSuperAdmin()) return;
    renderAdminTourneysList();
    renderAdminJoinRequests();
    renderAdminMatches();
    if (typeof renderAdminCheatAlerts === 'function') renderAdminCheatAlerts();
    renderAdminRulesList();
}

function renderAdminJoinRequests() {
    const list = document.getElementById('adminJoinRequestsList');
    const dot = document.getElementById('admReqPendingDot');
    const pill = document.getElementById('admReqCountPill');

    const flatReqs = [];
    tournaments.forEach(t => {
        (t.pendingRequests || []).forEach(r => {
            flatReqs.push({ tourney: t, req: r });
        });
    });

    if (dot) {
        dot.textContent = String(flatReqs.length);
        dot.classList.toggle('hidden', flatReqs.length === 0);
    }
    if (pill) pill.textContent = String(flatReqs.length);
    if (!list) return;

    if (flatReqs.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No pending join requests</div>';
        return;
    }

    list.innerHTML = '';
    flatReqs.forEach(({ tourney, req }) => {
        const ai = req.aiProfile || null;
        const shotSrc = req.profileScreenshot || req.logo || 'images/Logo.png';
        const aiChipsHtml = ai
            ? '<div class="adm-ai-chips">' +
                  '<span class="adm-ai-chip">🏅 ' + escapeHtml(ai.rankName || 'Unranked') + '</span>' +
                  (ai.level > 0 ? '<span class="adm-ai-chip">⚡ Lv.' + ai.level + '</span>' : '') +
                  (ai.totalWinningsRaw ? '<span class="adm-ai-chip">🪙 ' + escapeHtml(ai.totalWinningsRaw) + '</span>' : '') +
                  (ai.uidMismatch ? '<span class="adm-ai-chip warn">⚠️ UID Mismatch (' + escapeHtml(ai.scannedUid || '') + ')</span>' : '') +
              '</div>'
            : '';

        const dmBtnHtml = req.dmLink
            ? '<a href="' + escapeHtml(req.dmLink) + '" target="_blank" rel="noopener noreferrer" class="adm-mini-btn adm-dm-btn">💬 ' + (req.dmPlatform === 'telegram' ? 'TG DM' : 'WA DM') + '</a>'
            : '';

        const div = document.createElement('div');
        div.className = 'adm-order-card';
        div.innerHTML =
            '<div class="adm-order-top">' +
                '<span class="adm-order-id">' + escapeHtml(tourney.title || 'Cup') + ' • ' + escapeHtml(req.feeDisplay || 'Free') + '</span>' +
                '<span class="adm-order-status pending">' + (req.utr ? 'Paid ✓' : 'Pending') + '</span>' +
            '</div>' +
            '<div class="adm-req-proof-row">' +
                '<img src="' + escapeHtml(shotSrc) + '" class="adm-req-shot-thumb" alt="ID Proof" title="Tap to zoom" onerror="this.src=\'images/Logo.png\'">' +
                '<div style="min-width:0; flex:1;">' +
                    '<div class="adm-item-title">' + escapeHtml(req.name || 'Player') + '</div>' +
                    '<div class="adm-item-sub" style="color:var(--accent-cyan);">🎯 UID: ' + escapeHtml(req.carromUid || '') + (req.utr ? (' • UTR: ' + escapeHtml(req.utr)) : '') + '</div>' +
                    aiChipsHtml +
                '</div>' +
            '</div>' +
            '<div class="adm-order-actions">' +
                '<button type="button" onclick="approveJoinRequest(\'' + tourney.id + '\',\'' + req.uid + '\')" class="adm-mini-btn approve">✅ Approve</button>' +
                dmBtnHtml +
                '<button type="button" onclick="rejectJoinRequest(\'' + tourney.id + '\',\'' + req.uid + '\')" class="adm-mini-btn del" style="margin-left:auto;">✕ Reject</button>' +
            '</div>';

        const thumbEl = div.querySelector('.adm-req-shot-thumb');
        if (thumbEl) {
            thumbEl.addEventListener('click', () => {
                const aiMeta = ai ? ((ai.rankName || 'Unranked') + (ai.level > 0 ? (' • Lv.' + ai.level) : '') + (ai.totalWinningsRaw ? (' • 🪙 ' + ai.totalWinningsRaw) : '')) : ('UID: ' + (req.carromUid || ''));
                openScreenshotLightbox(shotSrc, req.name || 'Player', req.carromUid || '', aiMeta);
            });
        }
        list.appendChild(div);
    });
}

async function approveJoinRequest(tourneyId, playerUid) {
    if (!isSuperAdmin()) return;
    const t = tournaments.find(x => x.id === tourneyId);
    if (!t) return;
    const reqs = Array.isArray(t.pendingRequests) ? [...t.pendingRequests] : [];
    const targetReq = reqs.find(r => r.uid === playerUid);
    if (!targetReq) return;

    const players = Array.isArray(t.players) ? [...t.players] : [];
    const maxP = Number(t.maxPlayers) || 8;
    if (players.length >= maxP) {
        showCustomAlert('Tournament is already full (' + maxP + '/' + maxP + ').');
        return;
    }

    const approvedPlayer = {
        uid: targetReq.uid,
        name: targetReq.name,
        username: targetReq.username || '@player',
        carromUid: targetReq.carromUid,
        logo: targetReq.logo || 'images/Logo.png',
        dmLink: targetReq.dmLink || '',
        dmPlatform: targetReq.dmPlatform || 'whatsapp',
        dmContactRaw: targetReq.dmContactRaw || '',
        aiProfile: targetReq.aiProfile || null,
        joinedAt: Date.now()
    };

    const remainingReqs = reqs.filter(r => r.uid !== playerUid);
    const { updates, wentLive } = buildUpdatedTournamentWithPlayer(t, approvedPlayer, remainingReqs);

    try {
        await updateDoc(doc(db, "tournaments", tourneyId), updates);
        const existingUser = allUsers.find(u => (u.uid || u.id) === approvedPlayer.uid);
        const userUpdates = {
            tournamentsPlayed: increment(1),
            carromUid: approvedPlayer.carromUid,
            lastTourneyAt: Date.now()
        };
        userUpdates.carromProfileScreenshot = deleteField();
        userUpdates.tourneyLogo = deleteField();
        if (targetReq.dmLink) userUpdates.dmLink = targetReq.dmLink;
        if (targetReq.dmPlatform) userUpdates.dmPlatform = targetReq.dmPlatform;
        if (targetReq.dmContactRaw) userUpdates.dmContactRaw = targetReq.dmContactRaw;
        if (targetReq.aiProfile) userUpdates.aiProfile = targetReq.aiProfile;
        if (!existingUser || !existingUser.firstTourneyAt) userUpdates.firstTourneyAt = Date.now();
        updateDoc(doc(db, "users", approvedPlayer.uid), userUpdates).catch(() => {});
        if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
        showCustomAlert({
            icon: wentLive ? '⚔️' : '✅',
            title: wentLive ? 'Slots Full — LIVE!' : 'Player Seated!',
            message: wentLive
                ? (approvedPlayer.name + ' filled the final slot! AI automatically matched Round 1 and started the tournament LIVE.')
                : (approvedPlayer.name + ' (' + approvedPlayer.carromUid + ') has been seated in the Bracket!')
        });
    } catch (err) {
        console.error('Approve join request error:', err);
        showCustomAlert('Could not approve request.');
    }
}

async function rejectJoinRequest(tourneyId, playerUid) {
    if (!isSuperAdmin()) return;
    const t = tournaments.find(x => x.id === tourneyId);
    if (!t) return;
    const remainingReqs = (t.pendingRequests || []).filter(r => r.uid !== playerUid);
    await updateDoc(doc(db, "tournaments", tourneyId), { pendingRequests: remainingReqs }).catch(() => {});
}

function openAdminAddPlayerDialog(tourneyId) {
    if (!isSuperAdmin()) return;
    const t = tournaments.find(x => x.id === tourneyId);
    if (!t) return;
    const curPlayers = Array.isArray(t.players) ? t.players : [];
    const maxP = Number(t.maxPlayers) || 8;
    if (curPlayers.length >= maxP) {
        showCustomAlert('All ' + maxP + ' slots are already full!');
        return;
    }

    const overlay = ensureCustomDialogModal();
    const box = document.getElementById('azCustomDialogBox');
    closeCustomDialogModal();

    box.innerHTML =
        '<div class="az-dialog-icon">➕</div>' +
        '<h3 class="distinct-title az-dialog-title">Add Player (' + curPlayers.length + '/' + maxP + ')</h3>' +
        '<p class="az-dialog-msg" style="margin-bottom:12px;">Seat a player directly in the bracket. Auto-matches &amp; goes LIVE when slots fill.</p>' +
        '<div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px; text-align:left;">' +
            '<input type="text" id="azAddPName" class="cyber-input adm-input" placeholder="Player Name *" maxlength="26">' +
            '<input type="text" id="azAddPUid" class="cyber-input adm-input" placeholder="Carrom UID * (e.g. Rakesh_198923)" maxlength="32">' +
            '<div class="adm-row-2">' +
                '<input type="text" id="azAddPRank" class="cyber-input adm-input" placeholder="Rank (Optional)">' +
                '<input type="number" id="azAddPLvl" class="cyber-input adm-input" placeholder="Level (Optional)">' +
            '</div>' +
            '<input type="text" id="azAddPWin" class="cyber-input adm-input" placeholder="Total Winnings (Optional, e.g. 50M)">' +
        '</div>' +
        '<div class="az-dialog-actions two-col">' +
            '<button type="button" id="azAddPCancel" class="cyber-btn az-dialog-cancel-btn">Cancel</button>' +
            '<button type="button" id="azAddPSave" class="cyber-btn az-dialog-primary-btn">Seat Player</button>' +
        '</div>';

    overlay.classList.remove('hidden');
    document.getElementById('azAddPCancel')?.addEventListener('click', closeCustomDialogModal);
    overlay.onclick = (e) => { if (e.target === overlay) closeCustomDialogModal(); };

    document.getElementById('azAddPSave')?.addEventListener('click', async () => {
        const name = (document.getElementById('azAddPName')?.value || '').trim();
        const cuid = (document.getElementById('azAddPUid')?.value || '').trim();
        const rankName = (document.getElementById('azAddPRank')?.value || '').trim() || 'Unranked';
        const level = Math.max(0, Number(document.getElementById('azAddPLvl')?.value) || 0);
        const winRaw = (document.getElementById('azAddPWin')?.value || '').trim();
        if (!name || !cuid) {
            showCustomAlert('Please enter both Player Name and Carrom UID.');
            return;
        }

        const freshT = tournaments.find(x => x.id === tourneyId) || t;
        const freshPlayers = Array.isArray(freshT.players) ? freshT.players : [];
        if (freshPlayers.some(p => String(p.carromUid || '').trim().toLowerCase() === cuid.toLowerCase())) {
            showCustomAlert('This Carrom UID is already seated in this tournament.');
            return;
        }

        const newPlayer = {
            uid: 'manual_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            name,
            username: '@' + name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12),
            carromUid: cuid,
            logo: 'images/Logo.png',
            aiProfile: {
                rankName,
                rankTierScore: inferRankScoreClient(rankName),
                level,
                totalWinningsRaw: winRaw || '0',
                totalWinningsNumeric: parseWinningStringClient(winRaw)
            },
            joinedAt: Date.now()
        };

        const { updates, wentLive } = buildUpdatedTournamentWithPlayer(freshT, newPlayer, null);
        const saveBtn = document.getElementById('azAddPSave');
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Seating...'; }
        try {
            await updateDoc(doc(db, "tournaments", tourneyId), updates);
            closeCustomDialogModal();
            if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
            showInAppNotifToast(
                wentLive ? '⚔️ Slots Full — AI Match LIVE!' : '✅ Player Added',
                wentLive ? 'Final slot filled! Round 1 auto-paired by AI.' : (name + ' seated in the bracket.'),
                'images/Logo.png',
                'earn.html'
            );
        } catch (err) {
            showCustomAlert('Could not seat player.');
            if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Seat Player'; }
        }
    });
}
window.openAdminAddPlayerDialog = openAdminAddPlayerDialog;

function computePlayerPowerScore(p) {
    const ai = (p && p.aiProfile) || {};
    const rankScore = Math.max(1, Math.min(10, Number(ai.rankTierScore) || 1));
    const level = Math.max(0, Number(ai.level) || 0);
    const winnings = Math.max(0, Number(ai.totalWinningsNumeric) || 0);
    const normRank = (rankScore / 10) * 50;
    const normLevel = (Math.min(level, 150) / 150) * 25;
    const normWin = (Math.min(Math.log10(Math.max(1, winnings)), 11) / 11) * 25;
    return normRank + normLevel + normWin;
}

function buildSkillMatchedRound1Order(playersList) {
    const groups = new Map();
    const fallbackPool = [];

    playersList.forEach(p => {
        const ai = p && p.aiProfile;
        const rName = ai && ai.rankName ? String(ai.rankName).trim().toLowerCase() : '';
        if (rName && rName !== 'unranked') {
            if (!groups.has(rName)) groups.set(rName, []);
            groups.get(rName).push(p);
        } else {
            fallbackPool.push(p);
        }
    });

    const ordered = [];
    let sameRankPairs = 0;
    let skillMatchedPairs = 0;

    groups.forEach((arr) => {
        arr.sort((a, b) => computePlayerPowerScore(b) - computePlayerPowerScore(a));
        while (arr.length >= 2) {
            ordered.push(arr.shift(), arr.shift());
            sameRankPairs++;
        }
        if (arr.length === 1) {
            fallbackPool.push(arr[0]);
        }
    });

    fallbackPool.sort((a, b) => computePlayerPowerScore(b) - computePlayerPowerScore(a));
    while (fallbackPool.length >= 2) {
        ordered.push(fallbackPool.shift(), fallbackPool.shift());
        skillMatchedPairs++;
    }
    if (fallbackPool.length === 1) {
        ordered.push(fallbackPool[0]);
    }

    return { ordered, sameRankPairs, skillMatchedPairs };
}

function renderAdminTourneysList() {
    const list = document.getElementById('adminTourneyList');
    const countEl = document.getElementById('admTourneyCount');
    if (countEl) countEl.textContent = String(tournaments.length);
    if (!list) return;
    if (tournaments.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No tournaments created yet</div>';
        return;
    }
    list.innerHTML = '';
    tournaments.forEach(t => {
        const pCount = (t.players || []).length;
        const maxP = Number(t.maxPlayers) || 8;
        const rCount = (t.pendingRequests || []).length;
        const fee = { isFree: true, amount: 0, display: 'Free', btnText: (typeof isCurrentUserVip === 'function' && isCurrentUserVip()) ? '👑 Join Free (VIP)' : '⚡ Join Free' };
        const effSt = (t.status === 'completed') ? 'completed' : (pCount >= maxP ? 'live' : 'open');
        const div = document.createElement('div');
        div.className = 'adm-order-card';
        div.innerHTML =
            '<div class="adm-order-top">' +
                '<span class="adm-order-id">' + escapeHtml(fee.display) + ' • ' + pCount + '/' + maxP + ' Seated' + (rCount > 0 ? (' • ' + rCount + ' Req') : '') + '</span>' +
                '<span class="adm-order-status ' + (effSt === 'live' ? 'approved' : effSt === 'completed' ? 'rejected' : 'pending') + '">' + escapeHtml(effSt) + '</span>' +
            '</div>' +
            '<div class="adm-item-title">' + escapeHtml(t.title || 'Tournament') + '</div>' +
            '<div class="adm-item-sub">' + (effSt === 'open' ? ('Auto-Live at ' + maxP + '/' + maxP + ' slots') : (effSt === 'live' ? 'Auto AI Matchmaking LIVE' : 'Tournament Completed')) + ' • ' + escapeHtml(t.format || 'Best of 5') + '</div>' +
            '<div class="adm-order-actions" style="flex-wrap:wrap;">' +
                (effSt === 'open' ? ('<button type="button" onclick="openAdminAddPlayerDialog(\'' + t.id + '\')" class="adm-mini-btn approve">+ Add Player</button>') : '') +
                '<button type="button" onclick="editTournament(\'' + t.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteTournament(\'' + t.id + '\')" class="adm-mini-btn del" style="margin-left:auto;">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

function editTournament(id) {
    const t = tournaments.find(x => x.id === id);
    if (!t) return;
    document.getElementById('tEditId').value = t.id;
    document.getElementById('tFormTitleInput').value = t.title || '';
    document.getElementById('tEntryFee').value = t.entryFee || 'Free';
    document.getElementById('tMaxPlayers').value = String(t.maxPlayers || 8);
    document.getElementById('tFormat').value = t.format || 'Best of 5';
    document.getElementById('tSchedule').value = t.schedule || '';
    document.getElementById('tSponsorName').value = t.sponsorName || '';
    const bUrlEl = document.getElementById('tBannerUrl');
    if (bUrlEl) bUrlEl.value = t.bannerUrl || t.sponsorLogo || '';
    document.getElementById('tSponsorLink').value = t.sponsorLink || '';
    document.getElementById('tDesc').value = t.desc || '';

    const pc = document.getElementById('adminTourneyPrizesContainer');
    if (pc) {
        pc.innerHTML = '';
        const existingPrizes = getNormalizedPrizes(t);
        if (existingPrizes.length > 0) {
            existingPrizes.forEach(p => appendTourneyPrizeRow(p.rank, p.reward));
        } else {
            resetDefaultPrizeRows();
        }
    }

    document.getElementById('tFormHeading').textContent = 'Edit Tournament';
    document.getElementById('tSubmitBtn').textContent = 'Update Tournament';
    document.getElementById('tCancelBtn')?.classList.remove('hidden');
    scrollAdminPageToTop('adminPageRewards');
}

async function deleteTournament(id) {
    if (!isSuperAdmin()) return;
    const ok = await showCustomConfirm({
        icon: '🗑️',
        title: 'Delete Tournament',
        message: 'Permanently delete this tournament, its bracket, and all temporary registration data? (Leaderboard Cups & Points stay safe!)',
        confirmText: 'Delete',
        cancelText: 'Cancel',
        danger: true
    });
    if (!ok) return;

    const targetT = tournaments.find(x => x.id === id);
    if (targetT) {
        const uids = new Set();
        (targetT.players || []).forEach(p => { if (p && p.uid && !String(p.uid).startsWith('manual_')) uids.add(p.uid); });
        (targetT.pendingRequests || []).forEach(r => { if (r && r.uid && !String(r.uid).startsWith('manual_')) uids.add(r.uid); });
        uids.forEach(uid => {
            updateDoc(doc(db, "users", uid), {
                carromProfileScreenshot: deleteField(),
                tourneyLogo: deleteField()
            }).catch(() => {});
        });
    }

    await deleteDoc(doc(db, "tournaments", id)).catch(() => {});
}

async function generateTournamentBracket(id) {
    if (!isSuperAdmin()) return;
    const t = tournaments.find(x => x.id === id);
    if (!t) return;
    const players = Array.isArray(t.players) ? [...t.players] : [];
    if (players.length < 2) {
        showCustomAlert('Approve at least 2 players in the Requests tab before going LIVE!');
        return;
    }

    const maxP = Math.max(players.length, Number(t.maxPlayers) || 8);
    const { ordered } = buildSkillMatchedRound1Order(players);
    const rounds = buildEmptyBracketRounds(maxP, ordered);

    if (rounds.length > 1) {
        rounds[0].matches.forEach((m, idx) => {
            if (m.p1 && !m.p2) {
                m.isBye = true;
                m.winnerUid = m.p1.uid;
                const nextM = rounds[1].matches[Math.floor(idx / 2)];
                if (idx % 2 === 0) nextM.p1 = { ...m.p1, promotedAt: Date.now() };
                else nextM.p2 = { ...m.p1, promotedAt: Date.now() };
            }
        });
    }

    try {
        await updateDoc(doc(db, "tournaments", id), {
            status: 'live',
            rounds,
            winner: null,
            startedAt: Date.now()
        });
        showCustomAlert({ icon: '⚔️', title: 'Tournament LIVE!', message: 'All ' + players.length + ' players seated cleanly (with Auto-BYE where needed)!' });
        switchAdminTourneySubTab('matches');
    } catch (err) {
        showCustomAlert('Could not start bracket.');
    }
}

function renderAdminMatches() {
    const sel = document.getElementById('admMatchTourneySelect');
    const list = document.getElementById('adminMatchesList');
    const pendingDot = document.getElementById('admMatchPendingDot');
    if (!sel || !list) return;

    let pendingClaims = 0;
    tournaments.forEach(t => {
        (t.rounds || []).forEach(r => (r.matches || []).forEach(m => {
            if (m.claimedWinnerUid && !m.winnerUid) pendingClaims++;
        }));
    });
    if (pendingDot) {
        pendingDot.textContent = String(pendingClaims);
        pendingDot.classList.toggle('hidden', pendingClaims === 0);
    }

    const prevVal = sel.value;
    sel.innerHTML = '';
    tournaments.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = (t.title || 'Tournament') + ' (' + (t.status || 'open') + ')';
        sel.appendChild(opt);
    });
    if (prevVal && tournaments.some(t => t.id === prevVal)) sel.value = prevVal;

    const tourney = tournaments.find(t => t.id === sel.value) || tournaments[0];
    if (!tourney || !Array.isArray(tourney.rounds) || tourney.rounds.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No matches yet. Approve players first.</div>';
        return;
    }

    list.innerHTML = '';
    let renderedCount = 0;
    tourney.rounds.forEach((r, rIdx) => {
        const rName = getRoundName(rIdx, tourney.rounds.length);
        (r.matches || []).forEach((m, mIdx) => {
            if (!m.p1 && !m.p2) return;
            renderedCount++;
            const p1Name = m.p1 ? (m.p1.name + ' (' + (m.p1.carromUid || '') + ')') : 'Open Slot';
            const p2Name = m.p2 ? (m.p2.name + ' (' + (m.p2.carromUid || '') + ')') : 'Open Slot';
            const ac1 = (m.antiCheat && m.p1 && m.antiCheat[m.p1.uid]) ? m.antiCheat[m.p1.uid] : null;
            const ac2 = (m.antiCheat && m.p2 && m.antiCheat[m.p2.uid]) ? m.antiCheat[m.p2.uid] : null;
            const fpLine = 'Fair-Play: P1 ' + (ac1 ? (ac1.status === 'fair' ? '✅' : '⚠️(' + ac1.switches + ' sw)') : '⚪') +
                           ' | P2 ' + (ac2 ? (ac2.status === 'fair' ? '✅' : '⚠️(' + ac2.switches + ' sw)') : '⚪');
            const claimLine = m.claimedWinnerUid
                ? '<div class="adm-item-sub" style="color:#fbbf24;">📩 Claimed by ' + escapeHtml(m.claimedBy || 'Player') + (m.scoreNote ? (' — ' + escapeHtml(m.scoreNote)) : '') + '</div>'
                : '';

            const div = document.createElement('div');
            div.className = 'adm-order-card';
            div.innerHTML =
                '<div class="adm-order-top">' +
                    '<span class="adm-order-id">' + escapeHtml(rName) + ' • Match #' + (mIdx + 1) + '</span>' +
                    '<span class="adm-order-status ' + (m.winnerUid ? 'approved' : 'pending') + '">' + (m.winnerUid ? 'Done' : 'Active') + '</span>' +
                '</div>' +
                '<div class="adm-item-title">' + escapeHtml(p1Name) + ' vs ' + escapeHtml(p2Name) + '</div>' +
                '<div class="adm-item-sub">' + fpLine + '</div>' +
                claimLine +
                (!m.winnerUid && m.p1 && m.p2
                    ? '<div class="adm-order-actions">' +
                          '<button type="button" onclick="advanceMatchWinner(\'' + tourney.id + '\',' + rIdx + ',' + mIdx + ',\'' + m.p1.uid + '\')" class="adm-mini-btn approve">👑 ' + escapeHtml((m.p1.name || 'P1').slice(0, 12)) + ' ↑</button>' +
                          '<button type="button" onclick="advanceMatchWinner(\'' + tourney.id + '\',' + rIdx + ',' + mIdx + ',\'' + m.p2.uid + '\')" class="adm-mini-btn approve">👑 ' + escapeHtml((m.p2.name || 'P2').slice(0, 12)) + ' ↑</button>' +
                      '</div>'
                    : '');
            list.appendChild(div);
        });
    });

    if (renderedCount === 0) {
        list.innerHTML = '<div class="adm-empty-note">Waiting for approved players to sit in Round 1 slots.</div>';
    }
}

function rollbackChampionPointsSafely(champUid) {
    if (!champUid) return;
    const u = allUsers.find(x => (x.uid || x.id) === champUid);
    if (!u) return;
    const curPts = Math.max(0, Number(u.tourneyPoints) || 0);
    const curWins = Math.max(0, Number(u.tournamentWins) || 0);
    updateDoc(doc(db, "users", champUid), {
        tourneyPoints: Math.max(0, curPts - 100),
        tournamentWins: Math.max(0, curWins - 1)
    }).catch(() => {});
}

async function advanceMatchWinner(tourneyId, rIdx, mIdx, winnerUid) {
    if (!isSuperAdmin()) return;
    const t = tournaments.find(x => x.id === tourneyId);
    if (!t) return;

    const roundsCopy = (Array.isArray(t.rounds) && t.rounds.length > 0)
        ? JSON.parse(JSON.stringify(t.rounds))
        : buildEmptyBracketRounds(t.maxPlayers || 8, t.players || []);
    const match = roundsCopy[rIdx] && roundsCopy[rIdx].matches && roundsCopy[rIdx].matches[mIdx];
    if (!match) return;

    const winPlayer = (match.p1 && match.p1.uid === winnerUid) ? match.p1 : ((match.p2 && match.p2.uid === winnerUid) ? match.p2 : null);
    if (!winPlayer) return;

    const prevWinnerUid = match.winnerUid || '';
    match.winnerUid = winnerUid;
    const updates = { rounds: roundsCopy };

    const isFinalRound = (rIdx + 1 >= roundsCopy.length);
    if (!isFinalRound) {
        const nextM = roundsCopy[rIdx + 1].matches[Math.floor(mIdx / 2)];
        const nextSlotKey = (mIdx % 2 === 0) ? 'p1' : 'p2';
        const displacedUid = nextM[nextSlotKey] ? nextM[nextSlotKey].uid : '';

        // If replacing a different previous winner, clear them cleanly from any later rounds
        if (displacedUid && displacedUid !== winnerUid) {
            for (let nr = rIdx + 1; nr < roundsCopy.length; nr++) {
                (roundsCopy[nr].matches || []).forEach(nm => {
                    if (nr > rIdx + 1) {
                        if (nm.p1 && nm.p1.uid === displacedUid) nm.p1 = null;
                        if (nm.p2 && nm.p2.uid === displacedUid) nm.p2 = null;
                    }
                    if (nm.winnerUid === displacedUid) nm.winnerUid = '';
                });
            }
            if (t.winner && t.winner.uid === displacedUid) {
                rollbackChampionPointsSafely(displacedUid);
                updates.winner = null;
                updates.status = 'live';
            }
        }

        nextM[nextSlotKey] = { ...winPlayer, promotedAt: Date.now() };
        updates.lastAdvanceEvent = {
            playerName: winPlayer.name || 'Player',
            roundName: getRoundName(rIdx + 1, roundsCopy.length),
            at: Date.now()
        };
    } else {
        const oldChampUid = (t.winner && t.winner.uid) ? t.winner.uid : '';
        if (oldChampUid && oldChampUid !== winnerUid) {
            rollbackChampionPointsSafely(oldChampUid);
        }
        updates.status = 'completed';
        updates.winner = { ...winPlayer, promotedAt: Date.now() };
        updates.completedAt = Date.now();

        if (oldChampUid !== winnerUid) {
            const existingWinner = allUsers.find(u => (u.uid || u.id) === winnerUid);
            const prevCups = Array.isArray(existingWinner && existingWinner.wonCups) ? existingWinner.wonCups : [];
            const nextCups = [
                { tid: tourneyId, title: String(t.title || 'Champion Cup').slice(0, 42), at: Date.now() },
                ...prevCups.filter(c => c && c.tid !== tourneyId)
            ].slice(0, 20);
            const winUpdates = {
                tourneyPoints: increment(100),
                tournamentWins: increment(1),
                wonCups: nextCups,
                lastWinAt: Date.now()
            };
            if (!existingWinner || !existingWinner.firstWinAt) winUpdates.firstWinAt = Date.now();
            if (!existingWinner || !(Number(existingWinner.tournamentsPlayed) > 0)) {
                winUpdates.tournamentsPlayed = increment(1);
                winUpdates.firstTourneyAt = Date.now();
            }
            updateDoc(doc(db, "users", winnerUid), winUpdates).catch(() => {});
        }
    }

    try {
        await updateDoc(doc(db, "tournaments", tourneyId), updates);
        if (typeof window.azPlaySound === 'function') {
            window.azPlaySound(isFinalRound ? 'champion' : 'advance');
        }
    } catch (err) {
        showCustomAlert('Could not advance player.');
    }
}

async function adminStepBackBracketPlayer(tourneyId, rIdx, mIdx, slotKey, isChampion = false) {
    if (!isSuperAdmin()) return;
    const t = tournaments.find(x => x.id === tourneyId);
    if (!t || !Array.isArray(t.rounds) || t.rounds.length === 0) return;

    const roundsCopy = JSON.parse(JSON.stringify(t.rounds));
    const updates = { rounds: roundsCopy };

    if (isChampion) {
        const oldChamp = t.winner;
        if (!oldChamp || !oldChamp.uid) return;
        const finalMatch = roundsCopy[roundsCopy.length - 1].matches[0];
        if (finalMatch) finalMatch.winnerUid = '';
        updates.winner = null;
        updates.status = 'live';
        rollbackChampionPointsSafely(oldChamp.uid);
    } else {
        if (rIdx <= 0) return;
        const match = roundsCopy[rIdx] && roundsCopy[rIdx].matches && roundsCopy[rIdx].matches[mIdx];
        if (!match || !match[slotKey]) return;

        const targetUid = match[slotKey].uid;
        match[slotKey] = null;
        if (match.winnerUid === targetUid) match.winnerUid = '';
        if (match.claimedWinnerUid === targetUid) match.claimedWinnerUid = '';

        // Cascade remove player from any future rounds if they had moved even further
        for (let nr = rIdx + 1; nr < roundsCopy.length; nr++) {
            (roundsCopy[nr].matches || []).forEach(nm => {
                if (nm.p1 && nm.p1.uid === targetUid) nm.p1 = null;
                if (nm.p2 && nm.p2.uid === targetUid) nm.p2 = null;
                if (nm.winnerUid === targetUid) nm.winnerUid = '';
                if (nm.claimedWinnerUid === targetUid) nm.claimedWinnerUid = '';
            });
        }
        if (t.winner && t.winner.uid === targetUid) {
            rollbackChampionPointsSafely(targetUid);
            updates.winner = null;
            updates.status = 'live';
        }

        // Unlock the feeding match in previous round
        const prevMIdx = mIdx * 2 + (slotKey === 'p1' ? 0 : 1);
        const prevMatch = roundsCopy[rIdx - 1] && roundsCopy[rIdx - 1].matches && roundsCopy[rIdx - 1].matches[prevMIdx];
        if (prevMatch && prevMatch.winnerUid === targetUid) {
            prevMatch.winnerUid = '';
        }
    }

    try {
        await updateDoc(doc(db, "tournaments", tourneyId), updates);
        if (typeof window.azPlaySound === 'function') window.azPlaySound('tap');
    } catch (err) {
        console.error('Step back bracket error:', err);
        showCustomAlert('Could not move player back.');
    }
}
window.adminStepBackBracketPlayer = adminStepBackBracketPlayer;

function renderAdminRulesList() {
    const list = document.getElementById('adminRulesList');
    const countEl = document.getElementById('admRulesCount');
    const rules = Array.isArray(tourneyRulesDoc.rules) ? tourneyRulesDoc.rules : [];
    if (countEl) countEl.textContent = String(rules.length);
    if (!list) return;
    if (rules.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No rules added yet</div>';
        return;
    }
    list.innerHTML = '';
    rules.forEach((r, i) => {
        const div = document.createElement('div');
        div.className = 'adm-item-card';
        div.innerHTML =
            '<div class="adm-item-info">' +
                '<div class="adm-item-title">' + (i + 1) + '. ' + escapeHtml(r.title) + '</div>' +
                '<div class="adm-item-sub">' + escapeHtml((r.desc || '').slice(0, 50)) + '</div>' +
            '</div>' +
            '<div class="adm-item-btns">' +
                '<button type="button" onclick="editTourneyRule(\'' + r.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteTourneyRule(\'' + r.id + '\')" class="adm-mini-btn del">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

function editTourneyRule(ruleId) {
    const r = (tourneyRulesDoc.rules || []).find(x => x.id === ruleId);
    if (!r) return;
    document.getElementById('trEditId').value = r.id;
    document.getElementById('trTitle').value = r.title || '';
    document.getElementById('trDesc').value = r.desc || '';
    document.getElementById('trFormHeading').textContent = 'Edit Rule';
    document.getElementById('trSubmitBtn').textContent = '🔔 Update Rule & Notify All';
    document.getElementById('trCancelBtn')?.classList.remove('hidden');
    scrollAdminPageToTop('adminPageRewards');
}

async function deleteTourneyRule(ruleId) {
    if (!isSuperAdmin()) return;
    const ok = await showCustomConfirm({ icon: '🗑️', title: 'Delete Rule', message: 'Remove this rule and notify players?', confirmText: 'Delete', cancelText: 'Cancel', danger: true });
    if (!ok) return;
    const remaining = (tourneyRulesDoc.rules || []).filter(r => r.id !== ruleId);
    await setDoc(doc(db, "settings", "tournamentRules"), {
        version: (Number(tourneyRulesDoc.version) || 0) + 1,
        rules: remaining,
        lastChangeSummary: 'Tournament rules updated by Admin',
        updatedAt: Date.now()
    }).catch(() => {});
}

window.editTournament = editTournament;
window.deleteTournament = deleteTournament;
window.generateTournamentBracket = generateTournamentBracket;
window.advanceMatchWinner = advanceMatchWinner;
window.approveJoinRequest = approveJoinRequest;
window.rejectJoinRequest = rejectJoinRequest;
window.editTourneyRule = editTourneyRule;
window.deleteTourneyRule = deleteTourneyRule;
/* AZ_TOURNAMENT_HUB_V14_3_END */

/* AZ_PREMIUM_SOUND_ENGINE_V14_3_4_START */
let __azAudioCtx = null;
let __azLastSoundKey = '';
let __azLastSoundTime = 0;

function getAzAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!__azAudioCtx) __azAudioCtx = new AudioCtx();
    if (__azAudioCtx.state === 'suspended') {
        __azAudioCtx.resume().catch(() => {});
    }
    return __azAudioCtx;
}

document.addEventListener('pointerdown', () => {
    try { getAzAudioCtx(); } catch (e) {}
}, { once: true, passive: true });

function isAzSoundMuted() {
    return localStorage.getItem('az_sound_muted') === '1';
}

function getAzSoundVolume() {
    const raw = Number(localStorage.getItem('az_sound_vol'));
    return (Number.isFinite(raw) && raw >= 0.05 && raw <= 1) ? raw : 0.7;
}

function getAzSoundPreset() {
    const p = String(localStorage.getItem('az_sound_preset') || 'pop').toLowerCase();
    return ['pop', 'tick', 'glass', 'click', 'soft'].includes(p) ? p : 'pop';
}

function playToneNote(ctx, freq, startOffset, duration, type, peakGain) {
    const vol = getAzSoundVolume();
    const scaled = Math.max(0.0005, peakGain * vol);
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaled, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
}

window.azPlaySound = function(kind = 'tap') {
    if (isAzSoundMuted()) return;
    const nowMs = Date.now();
    const dedupeMs = kind === 'tap' ? 45 : 600;
    if (kind === __azLastSoundKey && (nowMs - __azLastSoundTime) < dedupeMs) return;
    __azLastSoundKey = kind;
    __azLastSoundTime = nowMs;

    const ctx = getAzAudioCtx();
    if (!ctx) return;

    try {
        if (kind === 'advance') {
            playToneNote(ctx, 523.25, 0.00, 0.20, 'triangle', 0.14);
            playToneNote(ctx, 659.25, 0.08, 0.22, 'triangle', 0.15);
            playToneNote(ctx, 783.99, 0.16, 0.26, 'sine',     0.16);
            playToneNote(ctx, 1046.5, 0.25, 0.42, 'sine',     0.18);
            playToneNote(ctx, 1567.9, 0.27, 0.36, 'sine',     0.07);
            if (navigator.vibrate) navigator.vibrate([18, 35, 25]);
        } else if (kind === 'champion') {
            playToneNote(ctx, 261.63, 0.00, 0.55, 'triangle', 0.12);
            playToneNote(ctx, 523.25, 0.00, 0.22, 'triangle', 0.15);
            playToneNote(ctx, 659.25, 0.11, 0.22, 'triangle', 0.15);
            playToneNote(ctx, 783.99, 0.22, 0.25, 'triangle', 0.16);
            playToneNote(ctx, 987.77, 0.34, 0.22, 'sine',     0.14);
            playToneNote(ctx, 1046.5, 0.44, 0.72, 'triangle', 0.19);
            playToneNote(ctx, 1318.5, 0.46, 0.68, 'sine',     0.11);
            playToneNote(ctx, 1567.9, 0.48, 0.68, 'sine',     0.09);
            if (navigator.vibrate) navigator.vibrate([30, 40, 30, 40, 60]);
        } else if (kind === 'rankup') {
            playToneNote(ctx, 587.33, 0.00, 0.18, 'triangle', 0.13);
            playToneNote(ctx, 739.99, 0.09, 0.20, 'triangle', 0.14);
            playToneNote(ctx, 880.00, 0.18, 0.24, 'sine',     0.15);
            playToneNote(ctx, 1174.6, 0.28, 0.44, 'sine',     0.17);
        } else if (kind === 'success') {
            playToneNote(ctx, 783.99, 0.00, 0.14, 'sine', 0.11);
            playToneNote(ctx, 1046.5, 0.09, 0.24, 'sine', 0.13);
        } else {
            // Selectable Tap Sounds across ALL pages
            const preset = getAzSoundPreset();
            if (preset === 'tick') {
                playToneNote(ctx, 1280, 0.00, 0.028, 'triangle', 0.08);
            } else if (preset === 'glass') {
                playToneNote(ctx, 1046.5, 0.00, 0.075, 'sine', 0.08);
                playToneNote(ctx, 1568.0, 0.01, 0.065, 'sine', 0.045);
            } else if (preset === 'click') {
                playToneNote(ctx, 420, 0.00, 0.032, 'square', 0.055);
            } else if (preset === 'soft') {
                playToneNote(ctx, 520, 0.00, 0.065, 'sine', 0.065);
            } else {
                // 'pop' default
                playToneNote(ctx, 640, 0.00, 0.045, 'sine', 0.085);
                playToneNote(ctx, 860, 0.015, 0.038, 'triangle', 0.055);
            }
        }
    } catch (e) {}
};

function syncSoundSettingsUI() {
    const muted = isAzSoundMuted();
    const volPctVal = Math.round(getAzSoundVolume() * 100);
    const preset = getAzSoundPreset();
    const labelMap = { pop: 'Pop', tick: 'Tick', glass: 'Glass', click: 'Click', soft: 'Soft' };

    const lbl = document.getElementById('activeSoundLabel');
    if (lbl) lbl.textContent = muted ? 'Off' : ((labelMap[preset] || 'Pop') + ' • ' + volPctVal + '%');

    const sw = document.getElementById('toggleSoundSwitch');
    if (sw) sw.checked = !muted;

    const slider = document.getElementById('soundVolumeSlider');
    if (slider) slider.value = String(volPctVal);

    const pctEl = document.getElementById('soundVolPct');
    if (pctEl) pctEl.textContent = volPctVal + '%';

    document.querySelectorAll('.sound-preset-chip').forEach(chip => {
        chip.classList.toggle('active', chip.dataset.preset === preset);
    });
}

// Global Tap Sound across ALL pages (Store, Drops, Tournament, Settings) + Season Reset
document.addEventListener('click', async (e) => {
    const resetBtn = e.target.closest('#btnResetTourneyLb');
    if (resetBtn) {
        if (!isSuperAdmin()) return;
        const ok = await showCustomConfirm({
            icon: '🧹',
            title: 'Reset Season Leaderboard',
            message: 'Reset all tournament points, wins & played counts to 0?',
            confirmText: 'Reset All',
            cancelText: 'Cancel',
            danger: true
        });
        if (!ok) return;
        resetBtn.disabled = true;
        resetBtn.textContent = '⏳ Resetting...';
        try {
            const participants = getSortedTournamentChampions();
            for (const u of participants) {
                const uid = u.uid || u.id;
                if (!uid) continue;
                await updateDoc(doc(db, "users", uid), {
                    tourneyPoints: 0,
                    tournamentWins: 0,
                    tournamentsPlayed: 0,
                    firstTourneyAt: 0,
                    firstWinAt: 0
                }).catch(() => {});
            }
            window.azPlaySound('success');
            showCustomAlert({ icon: '✅', title: 'Reset Done', message: 'Leaderboard cleared.' });
        } finally {
            resetBtn.disabled = false;
            resetBtn.textContent = '🧹 Reset All Tournament Points';
        }
        return;
    }

    if (e.target.closest('.sound-preset-chip')) return; // preset chip plays its own preview

    if (e.target.closest(
        'button, .cyber-btn, .nav-item, .home-prod-card, .filter-chip, .plan-chip, ' +
        '.theme-swatch-btn, .palette-drawer-trigger, .adm-tab-btn, .adm-sub-tab-btn, ' +
        '.earn-mode-btn, .tb-match-card, .rec-floating-fab, .social-fab-toggle, .switch'
    )) {
        window.azPlaySound('tap');
    }
}, { passive: true });
/* AZ_PREMIUM_SOUND_ENGINE_V14_3_4_END */

/* AZ_NATIVE_RECORDER_UI_V14_3_START */
const AZ_DEFAULT_REC_SETTINGS = {
    resolution: '1080p',
    fps: 60,
    bitrate: 'auto',
    audio: 'internal',
    storage: 'internal',
    countdown: 3,
    autoLaunch: true,
    hideInRec: false,
    shakeStop: true,
    themeMode: 'dark',
    accentColor: 'blue'
};

function getCurrentAppThemePair() {
    const isLight = document.body.classList.contains('light-mode') || localStorage.getItem('az_theme_mode') === 'light';
    const accent = localStorage.getItem('az_color_theme') || document.documentElement.getAttribute('data-accent') || 'blue';
    return { themeMode: isLight ? 'light' : 'dark', accentColor: accent };
}

let __azRecSettingsMem = null;

function getRecorderSettings(forceNative = false) {
    const appTheme = getCurrentAppThemePair();
    if (__azRecSettingsMem && !forceNative) {
        return { ...__azRecSettingsMem, ...appTheme };
    }
    let nativeCfg = null;
    if (window.AZAndroidBridge && typeof window.AZAndroidBridge.getRecorderSettingsJson === 'function') {
        try {
            const raw = window.AZAndroidBridge.getRecorderSettingsJson();
            if (raw) nativeCfg = JSON.parse(raw);
        } catch (e) {}
    }
    const local = loadCache('az_rec_settings');
    const merged = {
        ...AZ_DEFAULT_REC_SETTINGS,
        ...(local && typeof local === 'object' ? local : {}),
        ...(nativeCfg && typeof nativeCfg === 'object' ? nativeCfg : {}),
        ...appTheme
    };
    if (merged.audio === 'mic') merged.audio = 'internal';
    __azRecSettingsMem = merged;
    return merged;
}

function saveRecorderSettings(cfg) {
    const appTheme = getCurrentAppThemePair();
    const merged = { ...AZ_DEFAULT_REC_SETTINGS, ...(__azRecSettingsMem || {}), ...appTheme, ...cfg };
    if (merged.audio === 'mic') merged.audio = 'internal';
    __azRecSettingsMem = merged;
    saveCache('az_rec_settings', merged);
    if (window.AZAndroidBridge && typeof window.AZAndroidBridge.saveRecorderSettingsJson === 'function') {
        setTimeout(() => {
            try { window.AZAndroidBridge.saveRecorderSettingsJson(JSON.stringify(merged)); } catch (e) {}
        }, 80);
    }
    syncRecorderSettingsSubtitle();
    return merged;
}

function syncRecorderSettingsSubtitle() {
    const sub = document.getElementById('settingsRecorderSub');
    if (!sub) return;
    const cfg = getRecorderSettings();
    const resLbl = String(cfg.resolution || '1080p').toUpperCase();
    const audLbl = cfg.audio === 'mute' ? 'Mute' : 'Game Audio';
    const stoLbl = cfg.storage === 'sd' ? 'SD Card' : 'Gallery';
    sub.textContent = resLbl + ' • ' + cfg.fps + ' FPS • ' + audLbl + ' • ' + stoLbl;
}

function openFloatingBallStandbyOnly(matchCode = 'ARENA', tourneyId = '', rIdx = 0, mIdx = 0) {
    const cfg = getRecorderSettings();
    saveRecorderSettings(cfg);

    if (!window.AZAndroidBridge || typeof window.AZAndroidBridge.openFloatingBallStandby !== 'function') {
        showCustomAlert({
            icon: '📱',
            title: 'APK v15.2 Required',
            message: 'Update to APK v15.2 for the Floating Recorder Ball.'
        });
        return;
    }

    if (typeof window.AZAndroidBridge.hasOverlayPermission === 'function' && !window.AZAndroidBridge.hasOverlayPermission()) {
        showCustomConfirm({
            icon: '🪟',
            title: 'Overlay Permission',
            message: 'Allow "Display over other apps" to show the floating recorder ball.',
            confirmText: 'Allow',
            cancelText: 'Cancel',
            danger: false
        }).then((ok) => {
            if (ok && typeof window.AZAndroidBridge.requestOverlayPermission === 'function') {
                window.AZAndroidBridge.requestOverlayPermission();
            }
        });
        return;
    }

    window.AZAndroidBridge.openFloatingBallStandby(
        String(matchCode || 'ARENA'),
        String(tourneyId || ''),
        Number(rIdx) || 0,
        Number(mIdx) || 0
    );
}

function closeLaunchCountdownOverlay() {
    const ov = document.getElementById('azRecLaunchCountdownOverlay');
    if (ov) ov.classList.add('hidden');
}

function launchNativeScreenRecorder(matchCode, tourneyId, rIdx, mIdx, isTestMode = false) {
    openFloatingBallStandbyOnly(matchCode, tourneyId, rIdx, mIdx);
}

function openRecorderSettingsModal() {
    let overlay = document.getElementById('azRecorderSettingsModal');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azRecorderSettingsModal';
        overlay.className = 'fsp-buy-sheet hidden';
        document.body.appendChild(overlay);
    }

    const cfg = getRecorderSettings();
    const isApk = Boolean(window.AZAndroidBridge && typeof window.AZAndroidBridge.startFairPlayMatch === 'function');
    const hasOverlay = isApk && typeof window.AZAndroidBridge.hasOverlayPermission === 'function' ? Boolean(window.AZAndroidBridge.hasOverlayPermission()) : false;
    const hasSd = isApk && typeof window.AZAndroidBridge.hasSdCard === 'function' ? Boolean(window.AZAndroidBridge.hasSdCard()) : false;
    const isRecNow = isApk && typeof window.AZAndroidBridge.isRecordingActive === 'function' ? Boolean(window.AZAndroidBridge.isRecordingActive()) : false;
    const sdFolderLabel = isApk && typeof window.AZAndroidBridge.getSdCardFolderLabel === 'function' ? String(window.AZAndroidBridge.getSdCardFolderLabel() || '') : '';
    const cacheSizeText = isApk && typeof window.AZAndroidBridge.getCacheSizeLabel === 'function' ? String(window.AZAndroidBridge.getCacheSizeLabel() || '0 MB') : '';

    const draft = { ...cfg };

    const resOpts = [
        { v: '720p', label: '720p HD' },
        { v: '1080p', label: '1080p FHD' },
        { v: '2k', label: '2K QHD' },
        { v: '4k', label: '4K UHD' },
        { v: '8k', label: '8K Max*' }
    ];
    const fpsOpts = [
        { v: 30, label: '30 FPS' },
        { v: 60, label: '60 FPS' }
    ];
    const bitOpts = [
        { v: 'auto', label: 'Auto High' },
        { v: '12', label: '12 Mbps' },
        { v: '24', label: '24 Mbps' },
        { v: '40', label: '40 Mbps' }
    ];
    const audOpts = [
        { v: 'internal', label: '🎮 Internal Game' },
        { v: 'mute', label: '🔇 Mute' }
    ];
    const stoOpts = [
        { v: 'internal', label: '📱 Internal Gallery' },
        { v: 'sd', label: '💾 SD Card' }
    ];
    const cdOpts = [
        { v: 3, label: '3 Sec' },
        { v: 5, label: '5 Sec' },
        { v: 0, label: 'Off' }
    ];

    const renderChips = (group, items, currentVal) => items.map(it =>
        '<button type="button" class="rec-opt-chip' + (String(currentVal) === String(it.v) ? ' active' : '') + '" data-rec-grp="' + group + '" data-rec-val="' + it.v + '">' + it.label + '</button>'
    ).join('');

    overlay.innerHTML =
        '<div class="fsp-buy-sheet-card td-sheet-card">' +
            '<div class="fsp-sheet-handle"></div>' +
            '<button type="button" id="recSetCloseBtn" class="az-rankup-close-red td-close-btn" aria-label="Close">✕</button>' +
            '<div class="tj-badge">🎬 PRO X-RECORDER • INTERNAL AUDIO</div>' +
            '<h3 class="td-title" style="margin:6px 0 12px;">Screen Recorder Settings</h3>' +

            '<div class="rec-perm-box">' +
                '<div>' +
                    '<div class="rec-perm-title">🪟 Floating Ball &amp; Brush</div>' +
                    '<div class="rec-perm-sub">' + (isApk ? (hasOverlay ? 'Permission Allowed ✓' : 'Required for floating ball &amp; Brush') : 'Available in Android APK v14.5') + '</div>' +
                '</div>' +
                '<button type="button" id="recGrantOverlayBtn" class="upi-copy-btn" style="padding:7px 12px;">' + (hasOverlay ? 'Allowed ✓' : 'Allow') + '</button>' +
            '</div>' +

            '<div class="adm-field" style="margin-bottom:10px;">' +
                '<label class="adm-label">Video Resolution (*Auto-scales to max device codec)</label>' +
                '<div class="rec-chip-grid">' + renderChips('resolution', resOpts, draft.resolution) + '</div>' +
            '</div>' +

            '<div class="adm-row-2" style="margin-bottom:10px;">' +
                '<div class="adm-field">' +
                    '<label class="adm-label">Frame Rate</label>' +
                    '<div class="rec-chip-grid rec-chip-grid-2">' + renderChips('fps', fpsOpts, draft.fps) + '</div>' +
                '</div>' +
                '<div class="adm-field">' +
                    '<label class="adm-label">Countdown</label>' +
                    '<div class="rec-chip-grid">' + renderChips('countdown', cdOpts, draft.countdown) + '</div>' +
                '</div>' +
            '</div>' +

            '<div class="adm-field" style="margin-bottom:10px;">' +
                '<label class="adm-label">Bitrate Quality</label>' +
                '<div class="rec-chip-grid rec-chip-grid-2">' + renderChips('bitrate', bitOpts, draft.bitrate) + '</div>' +
            '</div>' +

            '<div class="adm-field" style="margin-bottom:10px;">' +
                '<label class="adm-label">Audio Source (Zero Mic / No Outside Noise)</label>' +
                '<div class="rec-chip-grid rec-chip-grid-2">' + renderChips('audio', audOpts, draft.audio) + '</div>' +
            '</div>' +

            '<div class="adm-field" style="margin-bottom:10px;">' +
                '<div class="adm-label-row" style="margin-bottom:5px;">' +
                    '<label class="adm-label" style="margin-bottom:0;">Save Location</label>' +
                    '<span id="recSdStatusLbl" class="rec-sd-status' + (hasSd ? '' : ' missing') + '">' + (isApk ? (hasSd ? (sdFolderLabel ? ('💾 ' + escapeHtml(sdFolderLabel)) : '💾 SD Ready') : 'Internal Only') : 'Gallery / SD') + '</span>' +
                '</div>' +
                '<div class="rec-chip-grid rec-chip-grid-2">' + renderChips('storage', stoOpts, draft.storage) + '</div>' +
                (isApk ? ('<button type="button" id="recPickSdFolderBtn" class="cyber-btn adm-outline-btn' + (draft.storage === 'sd' ? '' : ' hidden') + '" style="margin-top:7px; padding:8px 10px!important; font-size:0.74rem!important;">📂 ' + (sdFolderLabel ? ('SD Folder: ' + escapeHtml(sdFolderLabel) + ' (Change)') : 'Pick SD Card Folder (Required for SD)') + '</button>') : '') +
            '</div>' +

            '<div class="setting-row-item" style="padding:10px 12px; margin-bottom:8px;">' +
                '<div class="setting-text-col">' +
                    '<div class="setting-item-title" style="font-size:0.82rem;">👻 Hide Ball While Recording</div>' +
                    '<div class="setting-item-sub" style="font-size:0.7rem;">Clean YouTube video (Use Shake or Notification to Stop)</div>' +
                '</div>' +
                '<label class="switch">' +
                    '<input type="checkbox" id="recHideInRecChk"' + (draft.hideInRec ? ' checked' : '') + '>' +
                    '<span class="slider"></span>' +
                '</label>' +
            '</div>' +

            '<div class="setting-row-item" style="padding:10px 12px; margin-bottom:8px;">' +
                '<div class="setting-text-col">' +
                    '<div class="setting-item-title" style="font-size:0.82rem;">📳 Shake Phone to Stop</div>' +
                    '<div class="setting-item-sub" style="font-size:0.7rem;">Shake device twice to stop &amp; save recording</div>' +
                '</div>' +
                '<label class="switch">' +
                    '<input type="checkbox" id="recShakeStopChk"' + (draft.shakeStop ? ' checked' : '') + '>' +
                    '<span class="slider"></span>' +
                '</label>' +
            '</div>' +

            '<div class="setting-row-item" style="padding:10px 12px; margin-bottom:12px;">' +
                '<div class="setting-text-col">' +
                    '<div class="setting-item-title" style="font-size:0.82rem;">Auto-Open Carrom</div>' +
                    '<div class="setting-item-sub" style="font-size:0.7rem;">Open game with Standby Floating Ball</div>' +
                '</div>' +
                '<label class="switch">' +
                    '<input type="checkbox" id="recAutoLaunchChk"' + (draft.autoLaunch ? ' checked' : '') + '>' +
                    '<span class="slider"></span>' +
                '</label>' +
            '</div>' +

            (isApk ? (
                '<div class="rec-perm-box" style="margin-bottom:12px;">' +
                    '<div>' +
                        '<div class="rec-perm-title">🧹 App Cache</div>' +
                        '<div id="recCacheSizeLbl" class="rec-perm-sub">' + escapeHtml(cacheSizeText || 'Clean') + ' (Auto-cleaned)</div>' +
                    '</div>' +
                    '<button type="button" id="recClearCacheBtn" class="upi-copy-btn" style="padding:7px 12px;">Clear</button>' +
                '</div>'
            ) : '') +
            '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">' +
                '<button type="button" id="recSaveCfgBtn" class="cyber-btn adm-save-btn">💾 Save</button>' +
                (isRecNow
                    ? '<button type="button" id="recStopNowBtn" class="cyber-btn az-dialog-danger-btn">⏹ Stop Rec</button>'
                    : '<button type="button" id="recTestNowBtn" class="cyber-btn buy-upi-btn">🎬 Open Ball</button>') +
            '</div>' +
        '</div>';

    const closeModal = () => overlay.classList.add('hidden');
    document.getElementById('recSetCloseBtn')?.addEventListener('click', closeModal);
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };

    overlay.querySelectorAll('.rec-opt-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            const grp = chip.dataset.recGrp;
            const val = chip.dataset.recVal;
            overlay.querySelectorAll('.rec-opt-chip[data-rec-grp="' + grp + '"]').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            if (grp === 'fps' || grp === 'countdown') draft[grp] = Number(val);
            else draft[grp] = val;
            if (grp === 'storage') {
                const sdBtn = document.getElementById('recPickSdFolderBtn');
                if (sdBtn) sdBtn.classList.toggle('hidden', val !== 'sd');
            }
        });
    });

    document.getElementById('recPickSdFolderBtn')?.addEventListener('click', () => {
        draft.storage = 'sd';
        saveRecorderSettings(draft);
        if (window.AZAndroidBridge && typeof window.AZAndroidBridge.pickSdCardFolder === 'function') {
            window.AZAndroidBridge.pickSdCardFolder();
        }
    });

    document.getElementById('recClearCacheBtn')?.addEventListener('click', () => {
        if (window.AZAndroidBridge && typeof window.AZAndroidBridge.clearAppCacheNow === 'function') {
            const afterTxt = window.AZAndroidBridge.clearAppCacheNow();
            const lbl = document.getElementById('recCacheSizeLbl');
            if (lbl) lbl.textContent = (afterTxt || '0.1 MB') + ' (Cleaned ✓)';
            if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
        }
    });

    document.getElementById('recGrantOverlayBtn')?.addEventListener('click', () => {
        if (window.AZAndroidBridge && typeof window.AZAndroidBridge.requestOverlayPermission === 'function') {
            window.AZAndroidBridge.requestOverlayPermission();
        } else {
            showCustomAlert('Overlay permission works inside Android APK v14.5.');
        }
    });

    const collectSwitches = () => {
        draft.autoLaunch = Boolean(document.getElementById('recAutoLaunchChk')?.checked);
        draft.hideInRec = Boolean(document.getElementById('recHideInRecChk')?.checked);
        draft.shakeStop = Boolean(document.getElementById('recShakeStopChk')?.checked);
    };

    document.getElementById('recSaveCfgBtn')?.addEventListener('click', () => {
        collectSwitches();
        saveRecorderSettings(draft);
        if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
        closeModal();
        showInAppNotifToast('🎬 Recorder Settings Saved', String(draft.resolution).toUpperCase() + ' • ' + draft.fps + ' FPS • ' + (draft.audio === 'mute' ? 'Mute' : 'Game Audio'), 'images/Logo.png', 'admin.html');
    });

    document.getElementById('recTestNowBtn')?.addEventListener('click', () => {
        collectSwitches();
        saveRecorderSettings(draft);
        closeModal();
        launchNativeScreenRecorder('ARENA-BALL', '', 0, 0, true);
    });

    document.getElementById('recStopNowBtn')?.addEventListener('click', () => {
        if (window.AZAndroidBridge && typeof window.AZAndroidBridge.stopRecordingNow === 'function') {
            window.AZAndroidBridge.stopRecordingNow();
        }
        closeModal();
    });

    overlay.classList.remove('hidden');
}

window.__azOnSdFolderPicked = function(folderName) {
    const btn = document.getElementById('recPickSdFolderBtn');
    const st = document.getElementById('recSdStatusLbl');
    if (folderName) {
        saveRecorderSettings({ storage: 'sd' });
        if (btn) btn.textContent = '📂 SD Folder: ' + folderName + ' (Change)';
        if (st) { st.textContent = '💾 ' + folderName; st.classList.remove('missing'); }
        showInAppNotifToast('💾 SD Card Linked', 'Recordings will save directly to ' + folderName, 'images/Logo.png', 'admin.html');
    }
};

window.__azOnRecorderState = function(isRunning, infoText) {
    if (infoText) {
        showInAppNotifToast(isRunning ? '🔴 Recording Active' : '🎬 Recorder Update', String(infoText), 'images/Logo.png', 'earn.html');
    }
};

// Sync Light/Dark mode chosen inside Native Quick Settings back to Web UI
window.__azOnNativeThemeChange = function(modeStr) {
    const isLight = modeStr === 'light';
    document.body.classList.toggle('light-mode', isLight);
    document.documentElement.classList.toggle('light-mode', isLight);
    localStorage.setItem('az_theme_mode', isLight ? 'light' : 'dark');
    const sw = document.getElementById('toggleThemeSwitch');
    if (sw) sw.checked = isLight;
};

// Anti-Cheat Alert Pipeline (Saves to User Profile -> Instantly Visible in Admin Panel + Email Webhook)
async function syncCheatAlertToFirestore(alertObj) {
    if (!alertObj || !auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const existingLogs = (currentUserProfile && Array.isArray(currentUserProfile.cheatLogs))
        ? [...currentUserProfile.cheatLogs]
        : [];
    const ts = Number(alertObj.detectedAt) || Date.now();
    if (existingLogs.some(x => Number(x.detectedAt) === ts)) return;

    const entry = {
        appName: String(alertObj.appName || 'Unknown Hack Tool'),
        packageName: String(alertObj.packageName || ''),
        formattedTime: String(alertObj.formattedTime || new Date(ts).toLocaleString('en-IN')),
        detectedAt: ts,
        matchCode: String(alertObj.matchCode || 'ARENA'),
        tourneyId: String(alertObj.tourneyId || '')
    };
    existingLogs.unshift(entry);
    const trimmed = existingLogs.slice(0, 20);
    try {
        await updateDoc(doc(db, "users", uid), {
            cheatLogs: trimmed,
            lastCheatAlert: entry
        });
        if (currentUserProfile) currentUserProfile.cheatLogs = trimmed;
        triggerEmailWebhook({
            type: 'ANTI_CHEAT_ALERT',
            userName: (currentUserProfile && currentUserProfile.name) || 'Player',
            username: (currentUserProfile && currentUserProfile.username) || '@player',
            carromUid: (currentUserProfile && currentUserProfile.carromUid) || 'N/A',
            detectedApp: entry.appName,
            packageName: entry.packageName,
            detectedTime: entry.formattedTime,
            subject: '🚨 Anti-Cheat Blocked: ' + entry.appName + ' (' + ((currentUserProfile && currentUserProfile.name) || 'Player') + ')',
            message: 'Third-party tool blocked!\nPlayer: ' + ((currentUserProfile && currentUserProfile.name) || 'Player') + '\nCarrom UID: ' + ((currentUserProfile && currentUserProfile.carromUid) || 'N/A') + '\nApp Detected: ' + entry.appName + ' (' + entry.packageName + ')\nTime: ' + entry.formattedTime
        });
    } catch (e) {}
}

window.__azOnCheatDetected = function(jsonStr) {
    try {
        const obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        syncCheatAlertToFirestore(obj);
    } catch (e) {}
};

function flushQueuedNativeCheatAlerts() {
    if (!auth.currentUser || !window.AZAndroidBridge || typeof window.AZAndroidBridge.consumePendingCheatAlerts !== 'function') return;
    try {
        const raw = window.AZAndroidBridge.consumePendingCheatAlerts();
        if (!raw) return;
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
            arr.forEach(item => syncCheatAlertToFirestore(item));
        }
    } catch (e) {}
}

function renderAdminCheatAlerts() {
    const list = document.getElementById('adminCheatAlertsList');
    const countEl = document.getElementById('admCheatAlertCount');
    if (!list) return;

    const alerts = [];
    allUsers.forEach(u => {
        if (Array.isArray(u.cheatLogs)) {
            u.cheatLogs.forEach(log => {
                alerts.push({
                    uid: u.uid || u.id,
                    playerName: u.name || 'Player',
                    carromUid: u.carromUid || u.username || '',
                    ...log
                });
            });
        }
    });
    alerts.sort((a, b) => (Number(b.detectedAt) || 0) - (Number(a.detectedAt) || 0));

    if (countEl) countEl.textContent = String(alerts.length);
    if (alerts.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No third-party cheat alerts</div>';
        return;
    }

    list.innerHTML = '';
    alerts.slice(0, 25).forEach(al => {
        const div = document.createElement('div');
        div.className = 'adm-order-card';
        div.innerHTML =
            '<div class="adm-order-top">' +
                '<span class="adm-order-id" style="color:#f87171;">🚨 ' + escapeHtml(al.appName || 'Cheat Tool') + '</span>' +
                '<span class="adm-order-status rejected">Blocked</span>' +
            '</div>' +
            '<div class="adm-item-title">' + escapeHtml(al.playerName) + (al.carromUid ? (' (' + escapeHtml(al.carromUid) + ')') : '') + '</div>' +
            '<div class="adm-item-sub">🕒 ' + escapeHtml(al.formattedTime || formatOrderDateTime(al.detectedAt)) + '</div>' +
            (al.packageName ? '<div class="adm-item-sub" style="color:var(--text-muted);">Pkg: ' + escapeHtml(al.packageName) + '</div>' : '');
        list.appendChild(div);
    });
}

// Keep native recorder synced with Dark/Light mode & Color Theme changes
document.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'toggleThemeSwitch') {
        setTimeout(() => saveRecorderSettings(getCurrentAppThemePair()), 180);
    }
});

document.addEventListener('click', (e) => {
    if (e.target.closest('.theme-swatch-btn')) {
        setTimeout(() => saveRecorderSettings(getCurrentAppThemePair()), 180);
    }

    if (e.target.closest('#btnOpenRecorderSettings') || e.target.closest('#tmRecSettingsBtn')) {
        openRecorderSettingsModal();
        return;
    }

    const recFab = e.target.closest('#floatingRecFab');
    if (recFab) {
        openFloatingBallStandbyOnly('ARENA', '', 0, 0);
        return;
    }

    const cardRecBtn = e.target.closest('.t-card-rec-btn');
    if (cardRecBtn) {
        const tid = cardRecBtn.dataset.tid || '';
        const t = tournaments.find(x => x.id === tid);
        const myUid = auth.currentUser ? auth.currentUser.uid : '';
        if (t && myUid && Array.isArray(t.rounds)) {
            for (let r = 0; r < t.rounds.length; r++) {
                const ms = t.rounds[r].matches || [];
                for (let m = 0; m < ms.length; m++) {
                    const match = ms[m];
                    if (!match.winnerUid && ((match.p1 && match.p1.uid === myUid) || (match.p2 && match.p2.uid === myUid))) {
                        const code = (t.id.slice(0, 5) + '-R' + (r + 1) + 'M' + (m + 1)).toUpperCase();
                        launchNativeScreenRecorder(code, t.id, r, m, false);
                        return;
                    }
                }
            }
        }
        launchNativeScreenRecorder((tid ? tid.slice(0, 5).toUpperCase() : 'ARENA') + '-REC', tid, 0, 0, true);
    }
});

// Event-driven sync instead of laggy 2s polling intervals!
setTimeout(() => {
    syncRecorderSettingsSubtitle();
    flushQueuedNativeCheatAlerts();
}, 1200);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        flushQueuedNativeCheatAlerts();
    }
});
/* AZ_NATIVE_RECORDER_UI_V14_3_END */

/* AZ_V14_6_ADMIN_BACK_START */
async function adminRemovePlayerFromBracket(tourneyId, rIdx, mIdx, slotKey, playerObj, closeMatchRoom = false) {
    if (!isSuperAdmin() || !playerObj || !playerObj.uid) return;
    const ok = await showCustomConfirm({
        icon: '🗑️',
        title: 'Remove Player',
        message: 'Remove ' + (playerObj.name || 'this player') + ' (' + (playerObj.carromUid || '') + ') from the bracket? They can join again later if they want.',
        confirmText: 'Remove',
        cancelText: 'Cancel',
        danger: true
    });
    if (!ok) return;

    const t = tournaments.find(x => x.id === tourneyId);
    if (!t) return;

    const targetUid = playerObj.uid;
    const roundsCopy = (Array.isArray(t.rounds) && t.rounds.length > 0)
        ? JSON.parse(JSON.stringify(t.rounds))
        : buildEmptyBracketRounds(t.maxPlayers || 8, t.players || []);

    // Clear player from all bracket slots cleanly
    roundsCopy.forEach(round => {
        (round.matches || []).forEach(m => {
            if (m.p1 && m.p1.uid === targetUid) m.p1 = null;
            if (m.p2 && m.p2.uid === targetUid) m.p2 = null;
            if (m.winnerUid === targetUid) m.winnerUid = '';
            if (m.claimedWinnerUid === targetUid) m.claimedWinnerUid = '';
        });
    });

    // Also remove from players & pendingRequests so player can re-join if desired
    const remainingPlayers = (Array.isArray(t.players) ? t.players : []).filter(p => p.uid !== targetUid);
    const remainingReqs = (Array.isArray(t.pendingRequests) ? t.pendingRequests : []).filter(r => r.uid !== targetUid);
    const maxP = Number(t.maxPlayers) || 8;
    const updates = {
        rounds: roundsCopy,
        players: remainingPlayers,
        pendingRequests: remainingReqs
    };
    if (t.winner && t.winner.uid === targetUid) {
        updates.winner = null;
    }
    if (remainingPlayers.length < maxP && (t.status !== 'completed' || (t.winner && t.winner.uid === targetUid))) {
        updates.status = 'open';
    }

    try {
        await updateDoc(doc(db, "tournaments", tourneyId), updates);
        if (closeMatchRoom) {
            document.getElementById('tourneyMatchModal')?.classList.add('hidden');
        }
        if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
        showInAppNotifToast('🗑️ Removed from Bracket', (playerObj.name || 'Player') + ' removed. Slot is now open.', 'images/Logo.png', 'earn.html');
    } catch (err) {
        console.error('Error removing player from bracket:', err);
        showCustomAlert('Could not remove player. Please try again.');
    }
}
window.adminRemovePlayerFromBracket = adminRemovePlayerFromBracket;

// Closes ONLY top-level floating sheets/overlays (returns true if one was closed)
window.__azCloseTopSheetOnly = function() {
    const simpleIds = [
        'azScreenshotLightbox',
        'azPlayerScoutModal',
        'azAvatarLightbox',
        'azRecLaunchCountdownOverlay',
        'azCustomDialogOverlay',
        'azProfileEditorOverlay',
        'azPlayerProfileOverlay',
        'azUniversalLoginOverlay',
        'azRecorderSettingsModal',
        'tourneyMatchModal',
        'tourneyJoinModal',
        'tourneyRosterModal',
        'refShareSheet',
        'loginGateModal'
    ];
    for (const id of simpleIds) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) {
            if (id === 'azRecLaunchCountdownOverlay') closeLaunchCountdownOverlay();
            else if (id === 'azCustomDialogOverlay') closeCustomDialogModal();
            else el.classList.add('hidden');
            return true;
        }
    }

    const buySheet = document.getElementById('buyCheckoutSheet');
    if (buySheet && !buySheet.classList.contains('hidden')) {
        stopUpiQrTimer();
        buySheet.classList.add('hidden');
        return true;
    }

    const notifDd = document.getElementById('notifDropdown');
    if (notifDd && !notifDd.classList.contains('hidden')) {
        notifDd.classList.add('hidden');
        return true;
    }

    const colDrawer = document.getElementById('colorPaletteDrawer');
    if (colDrawer && colDrawer.classList.contains('open')) {
        colDrawer.classList.remove('open');
        document.getElementById('btnTogglePaletteDrawer')?.setAttribute('aria-expanded', 'false');
        return true;
    }

    const sndDrawer = document.getElementById('soundSettingsDrawer');
    if (sndDrawer && sndDrawer.classList.contains('open')) {
        sndDrawer.classList.remove('open');
        document.getElementById('btnToggleSoundDrawer')?.setAttribute('aria-expanded', 'false');
        return true;
    }

    return false;
};

// Master Hardware Phone Back Button Handler (Called natively by MainActivity.onBackPressed)
window.__azHandleHardwareBack = function() {
    // 1. Close topmost sheet / dialog / popup first
    if (window.__azCloseTopSheetOnly()) return true;

    // 2. Close full-screen views without jumping back to Home unexpectedly
    const histModal = document.getElementById('azPurchaseHistoryModal');
    if (histModal && !histModal.classList.contains('hidden')) {
        closePurchaseHistoryModal(true);
        try { if (window.location.hash === '#history_open') history.replaceState(null, '', window.location.pathname); } catch (e) {}
        return true;
    }

    const lbModal = document.getElementById('leaderboardModal');
    if (lbModal && !lbModal.classList.contains('hidden')) {
        closeLeaderboardModal(true);
        try { if (window.location.hash === '#leaderboard_open') history.replaceState(null, '', window.location.pathname); } catch (e) {}
        return true;
    }

    const admModal = document.getElementById('adminDashboard');
    if (admModal && !admModal.classList.contains('hidden')) {
        closeAdminPanelModal(true);
        try { if (window.location.hash === '#admin_open') history.replaceState(null, '', window.location.pathname); } catch (e) {}
        return true;
    }

    const prodModal = document.getElementById('productModal');
    if (prodModal && !prodModal.classList.contains('hidden')) {
        closeProductModal(true);
        try { if (window.location.hash === '#modal_open') history.replaceState(null, '', window.location.pathname); } catch (e) {}
        return true;
    }

    // 3. No popup open: if on another tab, return smoothly to Store tab; if already on Store, exit app
    if (__azCurrentSpaRoute && __azCurrentSpaRoute !== 'earn.html') {
        switchSpaRoute('earn.html', false);
        return true;
    }
    return false;
};

// For Web Chrome users (non-APK), push a lightweight hash when opening sheets so phone Back closes the sheet
if (!isNativeAndroidApp()) {
    const watchSheetIds = ['azRecorderSettingsModal', 'tourneyMatchModal', 'tourneyJoinModal', 'tourneyRosterModal'];
    const obs = new MutationObserver((muts) => {
        muts.forEach(m => {
            const el = m.target;
            if (el && watchSheetIds.includes(el.id) && !el.classList.contains('hidden')) {
                if (window.location.hash !== '#sheet_open') {
                    try { history.pushState({ sheetOpen: true }, '', '#sheet_open'); } catch (e) {}
                }
            }
        });
    });
    const bindObservers = () => {
        watchSheetIds.forEach(id => {
            const el = document.getElementById(id);
            if (el && !el.dataset.backWatched) {
                el.dataset.backWatched = '1';
                obs.observe(el, { attributes: true, attributeFilter: ['class'] });
            }
        });
    };
    setTimeout(bindObservers, 1200);
}
/* AZ_V14_6_ADMIN_BACK_END */

/* AZ_UID_BADGE_TAP_V15_0_START */
document.addEventListener('click', (e) => {
    if (e.target.closest('#earnUsernameBadge')) {
        openProfileEditorModal();
    }
}, true);
/* AZ_UID_BADGE_TAP_V15_0_END */

/* AZ_ATOMIC_THEME_SWAP_V15_4_START */
(function initAtomicThemeSwap() {
    let swapTimer = null;
    function lockThemeTransitionsForOneFrame() {
        const root = document.documentElement;
        root.classList.add('az-theme-switching');
        if (swapTimer) clearTimeout(swapTimer);
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                root.classList.remove('az-theme-switching');
            });
        });
        swapTimer = setTimeout(() => root.classList.remove('az-theme-switching'), 160);
    }

    // Capture phase runs BEFORE the Light Mode or Color Swatch handler flips CSS variables!
    document.addEventListener('change', (e) => {
        if (e.target && e.target.id === 'toggleThemeSwitch') {
            lockThemeTransitionsForOneFrame();
        }
    }, true);

    document.addEventListener('click', (e) => {
        if (e.target && e.target.closest('.theme-swatch-btn')) {
            lockThemeTransitionsForOneFrame();
        }
    }, true);
})();
/* AZ_ATOMIC_THEME_SWAP_V15_4_END */

/* AZ_NATIVE_PREFS_SYNC_V16_0_START */
window.__azOnNativeRecPrefsChanged = function(jsonStr) {
    try {
        const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        if (parsed && typeof parsed === 'object') {
            __azRecSettingsMem = { ...AZ_DEFAULT_REC_SETTINGS, ...(__azRecSettingsMem || {}), ...parsed };
            saveCache('az_rec_settings', __azRecSettingsMem);
            if (typeof syncRecorderSettingsSubtitle === 'function') syncRecorderSettingsSubtitle();
        }
    } catch (e) {}
};
/* AZ_NATIVE_PREFS_SYNC_V16_0_END */


/* AZ_LIMITED_OFFERS_V1_0_START */
let limitedOffers = [];
let __azOfferTimerInterval = null;

function syncWebApkDownloadBanner() {
    const banner = document.getElementById('webApkDownloadBanner');
    if (!banner) return;
    const isStandalonePwa = Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    const hideBanner = isNativeAndroidApp() || isStandalonePwa;
    banner.classList.toggle('hidden', hideBanner);
}

function getOfferDisplayTag(offer) {
    if (!offer) return '';
    if (offer.tag !== undefined && offer.tag !== null) {
        return String(offer.tag).trim();
    }
    if (offer.category === 'trail') return 'Trail';
    if (offer.category === 'striker') return 'Striker';
    return '';
}

function formatOfferCountdown(expiresAt) {
    const diffMs = Math.max(0, Number(expiresAt) - Date.now());
    if (diffMs <= 0) return { expired: true, urgent: false, text: 'Expired' };
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    const text = days > 0
        ? (days + 'd ' + pad(hrs) + 'h ' + pad(mins) + 'm ' + pad(secs) + 's')
        : (pad(hrs) + 'h ' + pad(mins) + 'm ' + pad(secs) + 's');
    return { expired: false, urgent: totalSec < 21600, text };
}

function calcDiscountPercent(origStr, offerStr) {
    const orig = Number(extractNumericAmount(origStr)) || 0;
    const curr = Number(extractNumericAmount(offerStr)) || 0;
    if (orig > 0 && curr > 0 && orig > curr) {
        return Math.round(((orig - curr) / orig) * 100);
    }
    return 0;
}

function startOfferCountdownTicker() {
    if (__azOfferTimerInterval) return;
    __azOfferTimerInterval = setInterval(() => {
        const nodes = document.querySelectorAll('[data-offer-exp]');
        if (nodes.length === 0) return;
        let needRerenderHome = false;
        nodes.forEach(el => {
            const exp = Number(el.dataset.offerExp) || 0;
            const st = formatOfferCountdown(exp);
            if (st.expired) {
                el.textContent = 'Expired';
                if (el.dataset.offerScope === 'home') needRerenderHome = true;
            } else {
                el.textContent = '⏱️ ' + st.text;
                el.classList.toggle('urgent', st.urgent);
            }
        });
        if (needRerenderHome) {
            renderLimitedOffersHome();
            if (isSuperAdmin() && document.getElementById('adminOfferList')) renderAdminOffers();
        }
    }, 1000);
}

function initOffersFirestoreListener() {
    const cached = loadCache('az_cache_offers');
    if (Array.isArray(cached)) {
        limitedOffers = cached;
        renderLimitedOffersHome();
    }
    startOfferCountdownTicker();

    onSnapshot(collection(db, "offers"), (snap) => {
        const loaded = [];
        snap.forEach(d => loaded.push({ id: d.id, ...d.data() }));
        limitedOffers = loaded.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
        saveCache('az_cache_offers', limitedOffers);
        renderLimitedOffersHome();
        if (document.getElementById('adminOfferList')) renderAdminOffers();
        evaluateNotificationsAndFeed();
    }, (err) => console.warn('Offers listener warning:', err.code || err.message));
}

function openLimitedOfferModal(offer) {
    const tagLabel = getOfferDisplayTag(offer) || 'Limited Offer';
    const rem = formatOfferCountdown(offer.expiresAt);
    const pct = calcDiscountPercent(offer.originalPrice, offer.price);
    const headerNote =
        '[' + tagLabel.toUpperCase() + (pct > 0 ? (' • ' + pct + '% OFF') : '') + ' | Ends in ' + rem.text + ']\n\n' +
        (offer.desc || 'Time-limited Carrom offer.');

    openProductModal({
        id: 'offer_' + offer.id,
        isLimitedOffer: true,
        name: offer.name || 'Limited Offer',
        nameColor: offer.nameColor || '',
        img: offer.img || 'images/Logo.png',
        desc: headerNote,
        tiers: [{
            duration: tagLabel + (pct > 0 ? (' (' + pct + '% OFF)') : ''),
            price: offer.price || 'View'
        }]
    });
}

function renderLimitedOffersHome() {
    const sec = document.getElementById('limitedOffersSection');
    const list = document.getElementById('limitedOffersList');
    const countPill = document.getElementById('limitedOffersCountPill');
    if (!sec || !list) return;

    const now = Date.now();
    const q = currentSearchQuery.trim().toLowerCase();
    const active = limitedOffers.filter(o => {
        if ((Number(o.expiresAt) || 0) <= now) return false;
        if (currentStoreFilter !== 'all' && currentStoreFilter !== 'offers') return false;
        if (!q) return true;
        return String(o.name || '').toLowerCase().includes(q)
            || getOfferDisplayTag(o).toLowerCase().includes(q)
            || String(o.desc || '').toLowerCase().includes(q);
    });

    if (active.length === 0) {
        if (currentStoreFilter === 'offers') {
            sec.classList.remove('hidden');
            if (countPill) countPill.textContent = '0 Live';
            list.innerHTML =
                '<div class="glass-panel" style="grid-column: 1 / -1; padding: 32px 18px; text-align: center; border-radius: 18px;">' +
                    '<p style="color: var(--title-accent); font-weight: 800;">No Active Limited Offers</p>' +
                    '<p style="color: var(--text-muted); font-size: 0.78rem; margin-top: 4px;">New Carrom Pass, Striker &amp; Event offers drop soon!</p>' +
                '</div>';
        } else {
            sec.classList.add('hidden');
        }
        return;
    }

    sec.classList.remove('hidden');
    if (countPill) countPill.textContent = active.length + ' Live';
    list.innerHTML = '';

    const arrowSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>';

    active.forEach(offer => {
        const tagText = getOfferDisplayTag(offer);
        const pct = calcDiscountPercent(offer.originalPrice, offer.price);
        const customCol = getSafeNameColor(offer.nameColor);
        const rem = formatOfferCountdown(offer.expiresAt);

        const card = document.createElement('div');
        card.className = 'home-prod-card limited-offer-card' + (customCol ? ' has-offer-theme' : '');
        if (customCol) card.style.setProperty('--offer-theme', customCol);
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');

        const tagBadgeHtml = tagText
            ? '<span class="lo-cat-badge lo-custom-tag">' + escapeHtml(tagText) + '</span>'
            : '';

        card.innerHTML =
            tagBadgeHtml +
            (pct > 0 ? '<span class="lo-off-badge">' + pct + '% OFF</span>' : '') +
            '<div class="hpc-thumb-wrap">' +
                '<img src="' + escapeHtml(offer.img || 'images/Logo.png') + '" class="hpc-thumb" alt="' + escapeHtml(offer.name || 'Offer') + '" onerror="this.src=\'https://placehold.co/120x120/0d1428/00f3ff?text=OFFER\'">' +
            '</div>' +
            '<div class="hpc-body">' +
                '<h3 class="hpc-title' + (customCol ? ' has-custom-color' : '') + '"' + (customCol ? ' style="--prod-name-color:' + customCol + ';"' : '') + '>' + escapeHtml(offer.name || 'Limited Offer') + '</h3>' +
                '<div class="lo-timer-pill' + (rem.urgent ? ' urgent' : '') + '" data-offer-scope="home" data-offer-exp="' + Number(offer.expiresAt) + '">⏱️ ' + escapeHtml(rem.text) + '</div>' +
                '<div class="hpc-footer">' +
                    '<div class="lo-price-stack">' +
                        '<span class="hpc-price">' + escapeHtml(offer.price || 'View') + '</span>' +
                        (pct > 0 ? '<span class="lo-orig-price">' + escapeHtml(offer.originalPrice) + '</span>' : '') +
                    '</div>' +
                    '<span class="hpc-arrow" aria-hidden="true">' + arrowSvg + '</span>' +
                '</div>' +
            '</div>';

        card.addEventListener('click', () => openLimitedOfferModal(offer));
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openLimitedOfferModal(offer);
            }
        });
        list.appendChild(card);
    });
}

function selectOfferThemeColor(colorVal) {
    const safeColor = getSafeNameColor(colorVal);
    const hiddenEl = document.getElementById('offerNameColor');
    const labelEl = document.getElementById('offerColorLabel');
    const nameInput = document.getElementById('offerName');
    const customSwatch = document.getElementById('offerCustomSwatch');
    const customDot = document.getElementById('offerCustomDot');
    const customInput = document.getElementById('offerCustomColorInput');
    if (hiddenEl) hiddenEl.value = safeColor;

    let matchedPreset = false;
    let matchedLabel = 'Default';
    document.querySelectorAll('#offerColorSlider button.prod-color-swatch').forEach((btn) => {
        const isMatch = (btn.dataset.color || '').toLowerCase() === safeColor.toLowerCase();
        btn.classList.toggle('active', isMatch);
        if (isMatch) {
            matchedPreset = true;
            matchedLabel = btn.dataset.label || 'Default';
        }
    });

    if (customSwatch) {
        const isCustom = Boolean(safeColor && !matchedPreset);
        customSwatch.classList.toggle('active', isCustom);
        if (isCustom) {
            matchedLabel = safeColor.toUpperCase();
            if (customDot) customDot.style.background = safeColor;
            if (customInput) customInput.value = safeColor;
        } else if (customDot) {
            customDot.style.background = '';
        }
    }

    if (labelEl) {
        labelEl.textContent = matchedLabel;
        labelEl.style.color = safeColor || 'var(--text-secondary)';
    }
    if (nameInput) {
        nameInput.style.color = safeColor || '';
    }
}

function setupOfferForm() {
    const slider = document.getElementById('offerColorSlider');
    if (slider) {
        slider.querySelectorAll('button.prod-color-swatch').forEach((btn) => {
            btn.addEventListener('click', () => selectOfferThemeColor(btn.dataset.color || ''));
        });
        slider.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        slider.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
    }

    const customInput = document.getElementById('offerCustomColorInput');
    if (customInput) {
        customInput.addEventListener('input', () => selectOfferThemeColor(customInput.value));
        customInput.addEventListener('change', () => selectOfferThemeColor(customInput.value));
    }

    const presetsWrap = document.getElementById('offerTagPresets');
    const tagInput = document.getElementById('offerTag');
    if (presetsWrap && tagInput) {
        presetsWrap.querySelectorAll('.offer-tag-chip').forEach((chip) => {
            chip.addEventListener('click', () => {
                tagInput.value = chip.dataset.tag || '';
                presetsWrap.querySelectorAll('.offer-tag-chip').forEach(c => c.classList.toggle('active', c === chip));
            });
        });
        tagInput.addEventListener('input', () => {
            const cur = tagInput.value.trim().toLowerCase();
            presetsWrap.querySelectorAll('.offer-tag-chip').forEach(c => {
                c.classList.toggle('active', (c.dataset.tag || '').toLowerCase() === cur);
            });
        });
        presetsWrap.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
        presetsWrap.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
    }

    const form = document.getElementById('offerForm');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!isSuperAdmin()) return;

            const editId = (document.getElementById('offerEditId')?.value || '').trim();
            const tag = (document.getElementById('offerTag')?.value || '').trim();
            const days = Math.max(0, Number(document.getElementById('offerDays')?.value) || 0);
            const hours = Math.max(0, Number(document.getElementById('offerHours')?.value) || 0);
            const totalDurationMs = ((days * 24) + hours) * 3600 * 1000;
            if (totalDurationMs <= 0) {
                showCustomAlert('Please set at least 1 hour or 1 day for the offer timer.');
                return;
            }

            const payload = {
                tag,
                name: (document.getElementById('offerName')?.value || '').trim(),
                nameColor: getSafeNameColor(document.getElementById('offerNameColor')?.value || ''),
                img: (document.getElementById('offerImageUrl')?.value || '').trim(),
                price: (document.getElementById('offerPrice')?.value || '').trim(),
                originalPrice: (document.getElementById('offerOriginalPrice')?.value || '').trim(),
                durationDays: days,
                durationHours: hours,
                expiresAt: Date.now() + totalDurationMs,
                desc: (document.getElementById('offerDesc')?.value || '').trim()
            };

            try {
                if (editId) {
                    const ex = limitedOffers.find(x => x.id === editId);
                    payload.createdAt = (ex && ex.createdAt) ? ex.createdAt : Date.now();
                    await updateDoc(doc(db, "offers", editId), payload);
                } else {
                    payload.createdAt = Date.now();
                    await addDoc(collection(db, "offers"), payload);
                    dispatchNewPostEmailAlert("Limited Offer", payload.name, payload.desc);
                }
                const toast = document.getElementById('offerSaveToast');
                if (toast) { toast.classList.remove('hidden'); setTimeout(() => toast.classList.add('hidden'), 2600); }
                resetOfferForm();
            } catch (err) {
                console.error('Error saving offer:', err);
                showCustomAlert('Could not save offer. Please make sure the "offers" collection rule is published in Firebase Firestore Rules.');
            }
        });
    }

    document.getElementById('offerCancelBtn')?.addEventListener('click', resetOfferForm);
}

function resetOfferForm() {
    document.getElementById('offerForm')?.reset();
    if (document.getElementById('offerEditId')) document.getElementById('offerEditId').value = '';
    if (document.getElementById('offerDays')) document.getElementById('offerDays').value = '3';
    if (document.getElementById('offerHours')) document.getElementById('offerHours').value = '0';
    selectOfferThemeColor('');
    document.querySelectorAll('#offerTagPresets .offer-tag-chip').forEach(c => c.classList.remove('active'));
    if (document.getElementById('offerFormTitle')) document.getElementById('offerFormTitle').textContent = 'Add Limited Offer';
    if (document.getElementById('offerSubmitBtn')) document.getElementById('offerSubmitBtn').textContent = '🔥 Publish Limited Offer';
    document.getElementById('offerCancelBtn')?.classList.add('hidden');
}

function renderAdminOffers() {
    const list = document.getElementById('adminOfferList');
    const countEl = document.getElementById('admOfferCount');
    if (countEl) countEl.textContent = String(limitedOffers.length);
    if (!list) return;

    if (limitedOffers.length === 0) {
        list.innerHTML = '<div class="adm-empty-note">No limited offers yet</div>';
        return;
    }

    list.innerHTML = '';
    limitedOffers.forEach(o => {
        const rem = formatOfferCountdown(o.expiresAt);
        const col = getSafeNameColor(o.nameColor);
        const tagLabel = getOfferDisplayTag(o) || 'Limited Offer';
        const div = document.createElement('div');
        div.className = 'adm-order-card';
        div.innerHTML =
            '<div class="adm-order-top">' +
                '<span class="adm-order-id">' + escapeHtml(tagLabel) + ' • ' + escapeHtml(o.price || '') + '</span>' +
                '<span class="adm-order-status ' + (rem.expired ? 'rejected' : 'approved') + '" data-offer-exp="' + Number(o.expiresAt) + '">' + (rem.expired ? 'Expired' : ('⏱️ ' + rem.text)) + '</span>' +
            '</div>' +
            '<div style="display:flex; align-items:center; gap:9px; margin:4px 0;">' +
                '<img src="' + escapeHtml(o.img || 'images/Logo.png') + '" class="adm-item-thumb" alt="" onerror="this.src=\'images/Logo.png\'">' +
                '<div class="adm-item-info">' +
                    '<div class="adm-item-title"' + (col ? ' style="color:' + col + ';"' : '') + '>' + escapeHtml(o.name || 'Offer') + '</div>' +
                    '<div class="adm-item-sub">' + escapeHtml((o.desc || '').slice(0, 52)) + '</div>' +
                '</div>' +
            '</div>' +
            '<div class="adm-order-actions">' +
                '<button type="button" onclick="editLimitedOffer(\'' + o.id + '\')" class="adm-mini-btn edit">Edit</button>' +
                '<button type="button" onclick="deleteLimitedOffer(\'' + o.id + '\')" class="adm-mini-btn del" style="margin-left:auto;">Del</button>' +
            '</div>';
        list.appendChild(div);
    });
}

function editLimitedOffer(id) {
    const o = limitedOffers.find(x => x.id === id);
    if (!o) return;
    document.getElementById('offerEditId').value = o.id;
    const tagEl = document.getElementById('offerTag');
    if (tagEl) {
        tagEl.value = getOfferDisplayTag(o);
        tagEl.dispatchEvent(new Event('input'));
    }
    document.getElementById('offerName').value = o.name || '';
    selectOfferThemeColor(o.nameColor || '');
    document.getElementById('offerImageUrl').value = o.img || '';
    document.getElementById('offerPrice').value = o.price || '';
    document.getElementById('offerOriginalPrice').value = o.originalPrice || '';
    document.getElementById('offerDays').value = String(Number(o.durationDays) || 3);
    document.getElementById('offerHours').value = String(Number(o.durationHours) || 0);
    document.getElementById('offerDesc').value = o.desc || '';

    document.getElementById('offerFormTitle').textContent = 'Edit Limited Offer';
    document.getElementById('offerSubmitBtn').textContent = 'Update Offer & Reset Timer';
    document.getElementById('offerCancelBtn')?.classList.remove('hidden');
    goToAdminSwipePage(1);
    scrollAdminPageToTop('adminPageOffers');
}

async function deleteLimitedOffer(id) {
    if (!isSuperAdmin()) return;
    if (await showCustomConfirm({ icon: '🗑️', title: 'Delete Offer', message: 'Permanently delete this limited-time offer?', confirmText: 'Delete', cancelText: 'Cancel', danger: true })) {
        await deleteDoc(doc(db, "offers", id)).catch(() => {});
    }
}

window.editLimitedOffer = editLimitedOffer;
window.deleteLimitedOffer = deleteLimitedOffer;
/* AZ_LIMITED_OFFERS_V1_0_END */


/* AZ_PLAY_STORE_ENGINE_V2_0_START */
const AZ_PLAY_VIP_PRODUCT_ID = 'az_arena_vip_weekly';
const AZ_PLAY_REQUIRED_ADS = 2;
let __azJoinAdsWatched = 0;
let __azPendingAdCallback = null;
let __azPendingBillingCallback = null;

function isCurrentUserVip() {
    if (!currentUserProfile) return false;
    if (isSuperAdmin()) return true;
    const until = Number(currentUserProfile.vipUntil) || 0;
    return until > Date.now();
}

function getVipDaysLeftLabel() {
    if (isSuperAdmin()) return 'Owner Unlimited';
    const until = Number((currentUserProfile && currentUserProfile.vipUntil) || 0);
    const diff = until - Date.now();
    if (diff <= 0) return '';
    const days = Math.max(1, Math.ceil(diff / 86400000));
    return days + (days === 1 ? ' day left' : ' days left');
}

function syncPlayVipAndDeleteUi() {
    const isSignedIn = Boolean(auth.currentUser && currentUserProfile);
    const delCard = document.getElementById('playDeleteAccountCard');
    if (delCard && delCard.classList.contains('hidden') !== !isSignedIn) {
        delCard.classList.toggle('hidden', !isSignedIn);
    }

    const vipActive = isCurrentUserVip();
    const vipBadge = document.getElementById('vipActiveBadge');
    const vipSub = document.getElementById('settingsVipSub');
    const vipBtn = document.getElementById('btnBuyVipWeekly');
    if (vipBadge && vipBadge.classList.contains('hidden') !== !vipActive) {
        vipBadge.classList.toggle('hidden', !vipActive);
    }
    const nextSub = vipActive
        ? ('Zero Ads Active • ' + getVipDaysLeftLabel())
        : '₹29/Week • Zero Ads + VIP Badge';
    if (vipSub && vipSub.textContent !== nextSub) {
        vipSub.textContent = nextSub;
    }
    const nextBtn = vipActive ? 'Active ✓' : '₹29/wk';
    if (vipBtn) {
        if (vipBtn.textContent !== nextBtn) vipBtn.textContent = nextBtn;
        if (vipBtn.disabled !== vipActive) vipBtn.disabled = vipActive;
    }
}

window.__azOnPlayAdRewarded = function(earned, msg) {
    const cb = __azPendingAdCallback;
    __azPendingAdCallback = null;
    if (cb) cb(Boolean(earned), String(msg || ''));
};

function requestPlayRewardedAd() {
    return new Promise((resolve) => {
        if (window.AZPlayAds && typeof window.AZPlayAds.showRewardedAd === 'function') {
            __azPendingAdCallback = (ok, msg) => resolve({ ok, msg });
            try {
                window.AZPlayAds.showRewardedAd();
            } catch (e) {
                __azPendingAdCallback = null;
                resolve({ ok: false, msg: 'Ad not ready yet. Please try again in a moment.' });
            }
            return;
        }
        let left = 3;
        const ov = ensureCustomDialogModal();
        const box = document.getElementById('azCustomDialogBox');
        closeCustomDialogModal();
        box.innerHTML =
            '<div class="az-dialog-icon">🎬</div>' +
            '<h3 class="distinct-title az-dialog-title">Sponsor Preview</h3>' +
            '<p id="azWebAdCdText" class="az-dialog-msg">Unlocking free entry in 3s...</p>';
        ov.classList.remove('hidden');
        const iv = setInterval(() => {
            left--;
            const el = document.getElementById('azWebAdCdText');
            if (el) el.textContent = left > 0 ? ('Unlocking free entry in ' + left + 's...') : 'Unlocked ✓';
            if (left <= 0) {
                clearInterval(iv);
                closeCustomDialogModal();
                resolve({ ok: true, msg: 'Preview completed' });
            }
        }, 1000);
    });
}

window.__azOnPlayBillingResult = async function(ok, productId, purchaseToken, errMsg) {
    if (ok && auth.currentUser) {
        const nextVipUntil = Math.max(Date.now(), Number((currentUserProfile && currentUserProfile.vipUntil) || 0)) + (7 * 86400000);
        try {
            await updateDoc(doc(db, "users", auth.currentUser.uid), {
                vipPass: true,
                vipPlan: 'weekly',
                vipUntil: nextVipUntil,
                vipPurchaseToken: String(purchaseToken || '').slice(0, 120),
                vipUpdatedAt: Date.now()
            });
            if (currentUserProfile) {
                currentUserProfile.vipPass = true;
                currentUserProfile.vipUntil = nextVipUntil;
                saveCache('az_cache_user_profile', currentUserProfile);
            }
            syncPlayVipAndDeleteUi();
            syncJoinModalPlayGateUi();
            if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
            showCustomAlert({ icon: '👑', title: 'VIP Pass Activated!', message: 'You now have Zero-Ad instant tournament entry for 7 days!' });
        } catch (e) {
            showCustomAlert('Purchase verified! Restart app if VIP badge does not appear immediately.');
        }
    } else if (errMsg) {
        showCustomAlert({ icon: '💳', title: 'Google Play Billing', message: String(errMsg) });
    }
    const cb = __azPendingBillingCallback;
    __azPendingBillingCallback = null;
    if (cb) cb(Boolean(ok));
};

function startVipWeeklyPurchase() {
    if (!auth.currentUser) {
        openUniversalLoginModal();
        return;
    }
    if (isCurrentUserVip()) {
        showCustomAlert({ icon: '👑', title: 'VIP Active', message: 'Your Arena VIP Pass is already active (' + getVipDaysLeftLabel() + ').' });
        return;
    }
    if (window.AZPlayBilling && typeof window.AZPlayBilling.subscribeVipWeekly === 'function') {
        try {
            window.AZPlayBilling.subscribeVipWeekly();
            return;
        } catch (e) {}
    }
    showCustomAlert({
        icon: '👑',
        title: 'Google Play Billing Required',
        message: 'Install AZ Carrom Arena from Google Play Store to subscribe to the ₹29/week VIP Pass.'
    });
}

function syncJoinModalPlayGateUi() {
    const gate = document.getElementById('tjPlayEntryGate');
    const titleEl = document.getElementById('tjGateTitle');
    const pillEl = document.getElementById('tjGatePill');
    const descEl = document.getElementById('tjGateDesc');
    const watchBtn = document.getElementById('tjWatchAdGateBtn');
    const vipBtn = document.getElementById('tjVipSkipBtn');
    const confirmBtn = document.getElementById('tjConfirmBtn');
    if (!gate) return;

    const vip = isCurrentUserVip();
    const unlocked = vip || (__azJoinAdsWatched >= AZ_PLAY_REQUIRED_ADS);

    if (vip) {
        if (titleEl) titleEl.textContent = '👑 VIP Pass Active';
        if (pillEl) { pillEl.textContent = 'ZERO ADS ✓'; pillEl.className = 'tj-gate-pill unlocked'; }
        if (descEl) descEl.textContent = 'Instant free tournament entry unlocked — no ads required!';
        if (watchBtn) watchBtn.classList.add('hidden');
        if (vipBtn) vipBtn.classList.add('hidden');
    } else if (unlocked) {
        if (titleEl) titleEl.textContent = '✅ Free Entry Unlocked!';
        if (pillEl) { pillEl.textContent = AZ_PLAY_REQUIRED_ADS + ' / ' + AZ_PLAY_REQUIRED_ADS + ' Ads ✓'; pillEl.className = 'tj-gate-pill unlocked'; }
        if (descEl) descEl.textContent = 'Upload your profile screenshot & tap Join to sit in the bracket!';
        if (watchBtn) watchBtn.classList.add('hidden');
        if (vipBtn) vipBtn.classList.remove('hidden');
    } else {
        if (titleEl) titleEl.textContent = '🎬 Free Entry Unlock';
        if (pillEl) { pillEl.textContent = __azJoinAdsWatched + ' / ' + AZ_PLAY_REQUIRED_ADS + ' Ads'; pillEl.className = 'tj-gate-pill'; }
        if (descEl) descEl.textContent = 'Watch ' + (AZ_PLAY_REQUIRED_ADS - __azJoinAdsWatched) + ' short sponsor ad(s) to unlock free entry, or get VIP Pass.';
        if (watchBtn) {
            watchBtn.classList.remove('hidden');
            watchBtn.disabled = false;
            watchBtn.textContent = '🎬 Watch Ad (' + __azJoinAdsWatched + '/' + AZ_PLAY_REQUIRED_ADS + ')';
        }
        if (vipBtn) vipBtn.classList.remove('hidden');
    }

    if (confirmBtn && !confirmBtn.dataset.playGateBound) {
        confirmBtn.dataset.playGateBound = '1';
        confirmBtn.addEventListener('click', (e) => {
            if (!isCurrentUserVip() && __azJoinAdsWatched < AZ_PLAY_REQUIRED_ADS) {
                e.preventDefault();
                e.stopImmediatePropagation();
                showCustomAlert({
                    icon: '🎬',
                    title: 'Unlock Free Entry First',
                    message: 'Watch ' + (AZ_PLAY_REQUIRED_ADS - __azJoinAdsWatched) + ' short sponsor ad(s) above (or activate ₹29/wk VIP Pass) to unlock free tournament entry.'
                });
            }
        }, true);
    }
}

function renderBracketQuickNavBar() {
    const navEl = document.getElementById('bracketQuickNav');
    const stageEl = document.getElementById('tourneyBracketStage');
    if (!navEl || !stageEl) return;

    const cols = Array.from(stageEl.querySelectorAll('.tb-round-col, .tb-champ-col'));
    if (cols.length <= 2) {
        navEl.classList.add('hidden');
        navEl.innerHTML = '';
        return;
    }

    const myMatchEl = stageEl.querySelector('.tb-match-card.my-match');
    navEl.innerHTML = '';

    if (myMatchEl) {
        const myBtn = document.createElement('button');
        myBtn.type = 'button';
        myBtn.className = 'tb-qnav-pill my-match-pill';
        myBtn.textContent = '🎯 My Match';
        myBtn.onclick = () => {
            myMatchEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        };
        navEl.appendChild(myBtn);
    }

    cols.forEach((col) => {
        const head = col.querySelector('.tb-round-head');
        const label = head ? head.textContent.replace(/^[^\w]+/, '').trim() : 'Round';
        const shortLbl = label
            .replace('Round of ', 'R')
            .replace('Quarter-Finals', 'QF')
            .replace('Semi-Finals', 'SF');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tb-qnav-pill';
        btn.textContent = shortLbl;
        btn.onclick = () => {
            col.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
        };
        navEl.appendChild(btn);
    });

    navEl.classList.remove('hidden');
}

async function handleDeleteMyAccountFlow() {
    if (!auth.currentUser) return;
    const ok = await showCustomConfirm({
        icon: '⚠️',
        title: 'Delete Account Permanently?',
        message: 'This will permanently delete your profile, stats, and account data from AZ Carrom Arena. This action cannot be undone.',
        confirmText: 'Delete Forever',
        cancelText: 'Cancel',
        danger: true
    });
    if (!ok) return;

    const uid = auth.currentUser.uid;
    try { await deleteDoc(doc(db, "users", uid)); } catch (e) {}
    try {
        localStorage.removeItem('az_cache_user_profile');
        localStorage.removeItem('az_hdr_cache');
        currentUserProfile = null;
        await signOut(auth);
        syncPlayVipAndDeleteUi();
        showCustomAlert({ icon: '✅', title: 'Account Deleted', message: 'Your AZ Carrom Arena profile data has been permanently removed.' });
    } catch (e) {
        showCustomAlert('Could not finish sign-out. Please restart the app.');
    }
}

async function submitPlayerReport(targetUid, targetName) {
    if (!auth.currentUser) {
        openUniversalLoginModal();
        return;
    }
    const ok = await showCustomConfirm({
        icon: '🚩',
        title: 'Report ' + (targetName || 'Player') + '?',
        message: 'Report abusive behavior, fake profile, or unfair play to tournament moderators for review.',
        confirmText: 'Submit Report',
        cancelText: 'Cancel',
        danger: true
    });
    if (!ok) return;
    try {
        await addDoc(collection(db, "playerReports"), {
            reporterUid: auth.currentUser.uid,
            reporterName: (currentUserProfile && currentUserProfile.name) || 'Player',
            reportedUid: String(targetUid || ''),
            reportedName: String(targetName || 'Player'),
            createdAt: Date.now(),
            status: 'pending'
        });
        showCustomAlert({ icon: '✅', title: 'Report Submitted', message: 'Thank you. Our moderators will review this player shortly.' });
    } catch (e) {
        showCustomAlert({ icon: '✅', title: 'Report Logged', message: 'Thank you for helping keep AZ Carrom Arena fair and safe.' });
    }
}

function initPlayStoreExtensions() {
    document.addEventListener('click', async (e) => {
        if (e.target.closest('#btnBuyVipWeekly') || e.target.closest('#tjVipSkipBtn')) {
            startVipWeeklyPurchase();
            return;
        }
        if (e.target.closest('#btnDeleteMyAccount')) {
            handleDeleteMyAccountFlow();
            return;
        }
        if (e.target.closest('#tjWatchAdGateBtn')) {
            const btn = document.getElementById('tjWatchAdGateBtn');
            if (btn) { btn.disabled = true; btn.textContent = '⏳ Loading Ad...'; }
            const res = await requestPlayRewardedAd();
            if (res && res.ok) {
                __azJoinAdsWatched = Math.min(AZ_PLAY_REQUIRED_ADS, __azJoinAdsWatched + 1);
                if (typeof window.azPlaySound === 'function') window.azPlaySound('success');
            } else if (res && res.msg) {
                showCustomAlert(res.msg);
            }
            syncJoinModalPlayGateUi();
            return;
        }
    });

    let lastJoinOpen = false;
    let lastBracketKey = '';
    setInterval(() => {
        syncPlayVipAndDeleteUi();

        const jm = document.getElementById('tourneyJoinModal');
        const isOpen = Boolean(jm && !jm.classList.contains('hidden'));
        if (isOpen && !lastJoinOpen) {
            __azJoinAdsWatched = 0;
            syncJoinModalPlayGateUi();
        }
        lastJoinOpen = isOpen;

        const stage = document.getElementById('tourneyBracketStage');
        if (stage) {
            const cols = stage.querySelectorAll('.tb-round-col').length;
            const bKey = String(__azActiveBracketTourneyId || '') + '_' + cols;
            if (cols > 0 && bKey !== lastBracketKey) {
                lastBracketKey = bKey;
                renderBracketQuickNavBar();
            }
        }

        const scoutCard = document.querySelector('#azPlayerScoutModal:not(.hidden) .az-scout-card');
        if (scoutCard && !scoutCard.querySelector('#azScoutEditSelfBtn') && !scoutCard.querySelector('.az-report-player-btn')) {
            const pName = scoutCard.querySelector('.az-scout-name')?.textContent || 'Player';
            const repBtn = document.createElement('button');
            repBtn.type = 'button';
            repBtn.className = 'cyber-btn az-report-player-btn';
            repBtn.textContent = '🚩 Report Player';
            repBtn.onclick = () => submitPlayerReport('', pName);
            scoutCard.appendChild(repBtn);
        }
    }, 350);

    if (window.AZPlayBilling && typeof window.AZPlayBilling.queryActiveVip === 'function') {
        setTimeout(() => { try { window.AZPlayBilling.queryActiveVip(); } catch (e) {} }, 1800);
    }
    syncPlayVipAndDeleteUi();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPlayStoreExtensions);
} else {
    initPlayStoreExtensions();
}
/* AZ_PLAY_STORE_ENGINE_V2_0_END */

/* AZ_PLAY_PRIZES_VAULT_V2_1_START */
let __azActivePrizesTourneyId = '';

function getTournamentSkillProfile(maxPlayers, formatStr) {
    const n = Number(maxPlayers) || 8;
    const cap = (typeof getBracketCapacityForPlayers === 'function') ? getBracketCapacityForPlayers(n) : (n <= 4 ? 4 : n <= 8 ? 8 : n <= 16 ? 16 : n <= 32 ? 32 : 64);
    const totalRounds = Math.round(Math.log2(cap));
    const hasBye = (n === 48);
    if (n >= 48) {
        return {
            tier: 'PRO LEGEND',
            tierCls: 'legend',
            pct: n >= 64 ? 98 : 92,
            rounds: totalRounds,
            summary: n + ' Players • ' + totalRounds + ' Knockout Rounds' + (hasBye ? ' (Top 16 AI Auto-BYE)' : '') + ' • ' + (formatStr || 'Best of 5') + ' • Elite Precision Required'
        };
    }
    if (n >= 32) {
        return {
            tier: 'MASTER TIER',
            tierCls: 'legend',
            pct: 82,
            rounds: totalRounds,
            summary: '32 Players • 5 Knockout Rounds • ' + (formatStr || 'Best of 5') + ' • High Consistency Needed'
        };
    }
    if (n >= 16) {
        return {
            tier: 'PRO TIER',
            tierCls: '',
            pct: 68,
            rounds: totalRounds,
            summary: '16 Players • 4 Knockout Rounds • ' + (formatStr || 'Best of 5') + ' • Sharp Striker Control'
        };
    }
    return {
        tier: 'CHALLENGER',
        tierCls: '',
        pct: n >= 8 ? 52 : 38,
        rounds: totalRounds,
        summary: n + ' Players • ' + totalRounds + ' Fast Knockout Rounds • ' + (formatStr || 'Best of 5') + ' • Great for Rising Players'
    };
}

function getPrizeSkillHint(idx, totalRounds) {
    if (idx === 0) return { badge: 'Win ' + totalRounds + ' Rounds', line: '👑 Defeat every rival undefeated to claim the Champion Crown!' };
    if (idx === 1) return { badge: 'Finalist • Top 2', line: '⚡ Reach the Grand Final match (' + Math.max(1, totalRounds - 1) + ' consecutive wins).' };
    if (idx === 2) return { badge: 'Semi-Final • Top 3', line: '🔥 Battle through to the Semi-Finals to lock this reward.' };
    if (idx === 3) return { badge: 'Semi-Final • Top 4', line: '⚔️ Finish inside the Top 4 bracket standings.' };
    return { badge: 'Top ' + (idx + 1) + ' Finisher', line: '🎯 Prove your skill & climb into the Top ' + (idx + 1) + ' ranks.' };
}

function getPrizeIconEmoji(idx) {
    if (idx === 0) return '🏆';
    if (idx === 1) return '🥈';
    if (idx === 2) return '🥉';
    if (idx === 3) return '💎';
    return '🎖️';
}

function renderTournamentPrizesVault() {
    const sel = document.getElementById('prizesTourneySelect');
    const stage = document.getElementById('prizesVaultStage');
    if (!sel || !stage) return;

    sel.innerHTML = '';
    if (!Array.isArray(tournaments) || tournaments.length === 0) {
        sel.innerHTML = '<option value="">No Tournaments</option>';
        stage.innerHTML =
            '<div class="glass-panel" style="padding:32px 18px; text-align:center; border-radius:20px;">' +
                '<div style="font-size:2.3rem; margin-bottom:6px;">🎁</div>' +
                '<div style="font-weight:800; color:var(--title-accent);">Prize Vault Opening Soon</div>' +
                '<p style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">Upcoming tournament prizes will float right here!</p>' +
            '</div>';
        return;
    }

    tournaments.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = (t.title || 'Tournament') + ' (' + (Number(t.maxPlayers) || 8) + 'P)';
        sel.appendChild(opt);
    });

    if (!__azActivePrizesTourneyId || !tournaments.some(t => t.id === __azActivePrizesTourneyId)) {
        const preferred = tournaments.find(t => t.id === __azActiveBracketTourneyId) || tournaments.find(t => t.status === 'live') || tournaments[0];
        __azActivePrizesTourneyId = preferred.id;
    }
    sel.value = __azActivePrizesTourneyId;

    const tourney = tournaments.find(t => t.id === __azActivePrizesTourneyId) || tournaments[0];
    if (!tourney) return;

    const prizes = getNormalizedPrizes(tourney);
    const maxP = Number(tourney.maxPlayers) || 8;
    const players = Array.isArray(tourney.players) ? tourney.players : [];
    const skill = getTournamentSkillProfile(maxP, tourney.format);

    const myUid = auth.currentUser ? auth.currentUser.uid : '';
    const isJoined = Boolean(myUid && players.some(p => p.uid === myUid));
    const isFull = players.length >= maxP;
    const isEnded = tourney.status === 'completed';

    const prizeCardsHtml = prizes.length > 0
        ? prizes.map((p, idx) => {
            const tierCls = idx === 0 ? 'tier-1' : idx === 1 ? 'tier-2' : idx === 2 ? 'tier-3' : 'tier-extra';
            const req = getPrizeSkillHint(idx, skill.rounds);
            const delaySec = (idx * 0.35).toFixed(2);
            return (
                '<div class="pv-prize-card ' + tierCls + '" style="animation-delay:' + delaySec + 's;">' +
                    '<div class="pv-medal-orb">' + getPrizeIconEmoji(idx) + '</div>' +
                    '<div class="pv-prize-info">' +
                        '<div class="pv-rank-row">' +
                            '<span class="pv-rank-label">' + escapeHtml(p.rank || getOrdinalLabel(idx + 1)) + '</span>' +
                            '<span class="pv-req-chip">' + escapeHtml(req.badge) + '</span>' +
                        '</div>' +
                        '<div class="pv-reward-text">' + escapeHtml(p.reward || 'TBA') + '</div>' +
                        '<div class="pv-skill-req-line">' + escapeHtml(req.line) + '</div>' +
                    '</div>' +
                '</div>'
            );
        }).join('')
        : '<div class="adm-empty-note">Prizes will be announced soon!</div>';

    const pathNames = [];
    for (let r = 0; r < skill.rounds; r++) {
        const rn = getRoundName(r, skill.rounds).replace(/^[^\w]+/, '').trim();
        pathNames.push(rn.replace('Round of ', 'R').replace('Quarter-Finals', 'QF').replace('Semi-Finals', 'SF'));
    }
    const pathHtml = pathNames.map((nm, i) =>
        '<span class="pv-step-pill' + (i === pathNames.length - 1 ? ' final' : '') + '">' + escapeHtml(nm) + '</span>' +
        (i < pathNames.length - 1 ? '<span class="pv-step-arrow">→</span>' : '')
    ).join('');

    const joinBtnText = isEnded ? '👑 View Champion' : isJoined ? '✅ Joined • Bracket' : isFull ? '🔥 Live Bracket' : '⚡ Join Free Now';

    stage.innerHTML =
        '<div class="pv-hero-card">' +
            '<div class="pv-hero-trophy">🏆</div>' +
            '<div class="pv-hero-kicker">OFFICIAL PRIZE VAULT</div>' +
            '<div class="pv-hero-title">' + escapeHtml(tourney.title || 'Arena Tournament') + '</div>' +
            '<div class="pv-hero-pills">' +
                '<span class="pv-mini-pill gold">🎁 ' + prizes.length + (prizes.length === 1 ? ' Prize' : ' Prizes') + '</span>' +
                '<span class="pv-mini-pill">👥 ' + players.length + '/' + maxP + ' Players</span>' +
                '<span class="pv-mini-pill">⚔️ ' + escapeHtml(tourney.format || 'Best of 5') + '</span>' +
            '</div>' +
            '<div class="pv-skill-meter-box">' +
                '<div class="pv-skill-top">' +
                    '<span class="pv-skill-lbl">🎯 Skill &amp; Competition Level</span>' +
                    '<span class="pv-skill-tier ' + skill.tierCls + '">' + escapeHtml(skill.tier) + '</span>' +
                '</div>' +
                '<div class="pv-skill-bar-track"><div class="pv-skill-bar-fill" style="width:' + skill.pct + '%;"></div></div>' +
                '<div class="pv-skill-sub">' + escapeHtml(skill.summary) + '</div>' +
            '</div>' +
        '</div>' +
        '<div class="pv-prizes-stack">' + prizeCardsHtml + '</div>' +
        '<div class="pv-path-card">' +
            '<div class="pv-path-head">🗺️ Road to Champion (' + skill.rounds + ' Rounds)</div>' +
            '<div class="pv-path-steps">' + pathHtml + '</div>' +
        '</div>' +
        '<div class="pv-cta-row">' +
            '<button type="button" id="pvPrimaryActionBtn" class="cyber-btn ecc-action-btn ' + (isJoined || isFull ? 'claim-ready' : 'watch-ad') + '" style="width:100%!important; padding:11px!important;">' + joinBtnText + '</button>' +
            '<button type="button" id="pvOpenBracketBtn" class="cyber-btn ec-btn-bracket" style="width:100%!important; padding:11px!important;">⚔️ Bracket</button>' +
        '</div>';

    document.getElementById('pvOpenBracketBtn')?.addEventListener('click', () => {
        __azActiveBracketTourneyId = tourney.id;
        if (typeof window.switchTourneyTab === 'function') window.switchTourneyTab('bracket');
    });
    document.getElementById('pvPrimaryActionBtn')?.addEventListener('click', () => {
        if (!isEnded && !isJoined && !isFull) {
            openJoinTournamentModal(tourney);
        } else {
            __azActiveBracketTourneyId = tourney.id;
            if (typeof window.switchTourneyTab === 'function') window.switchTourneyTab('bracket');
        }
    });
}

function openPrizesVaultForTourney(tourneyId) {
    if (tourneyId) __azActivePrizesTourneyId = tourneyId;
    if (typeof window.switchTourneyTab === 'function') window.switchTourneyTab('prizes');
}

function initPrizesVaultWiring() {
    const sel = document.getElementById('prizesTourneySelect');
    if (sel && !sel.dataset.pvBound) {
        sel.dataset.pvBound = '1';
        sel.addEventListener('change', (e) => {
            __azActivePrizesTourneyId = e.target.value;
            renderTournamentPrizesVault();
        });
    }

    const tabBtns = document.querySelectorAll('.tourney-mode-tabs .earn-mode-btn');
    if (tabBtns.length > 0 && !document.body.dataset.pvTabsPatched) {
        document.body.dataset.pvTabsPatched = '1';
        const getPanels = () => ({
            list: document.getElementById('tourneyListPanel'),
            prizes: document.getElementById('tourneyPrizesPanel'),
            bracket: document.getElementById('tourneyBracketPanel'),
            rules: document.getElementById('tourneyRulesPanel')
        });
        window.switchTourneyTab = (key) => {
            const btns = document.querySelectorAll('.tourney-mode-tabs .earn-mode-btn');
            btns.forEach(b => b.classList.toggle('active', b.dataset.tTab === key));
            Object.entries(getPanels()).forEach(([k, el]) => {
                if (el) el.classList.toggle('hidden', k !== key);
            });
            if (key === 'rules' && tourneyRulesDoc.version > 0) {
                localStorage.setItem('az_seen_rules_ver', String(tourneyRulesDoc.version));
                document.getElementById('tRulesDot')?.classList.add('hidden');
            }
            if (key === 'bracket') renderTournamentBracket();
            if (key === 'prizes') renderTournamentPrizesVault();
        };
        tabBtns.forEach(btn => {
            btn.onclick = () => window.switchTourneyTab(btn.dataset.tTab || 'list');
        });
    }

    if (!document.body.dataset.pvCardClickBound) {
        document.body.dataset.pvCardClickBound = '1';
        document.addEventListener('click', (e) => {
            const prizeBox = e.target.closest('.ec-prize-main');
            if (!prizeBox) return;
            const card = prizeBox.closest('.tourney-card');
            if (!card) return;
            const allCards = Array.from(document.querySelectorAll('#tourneyCardsList .tourney-card'));
            const idx = allCards.indexOf(card);
            const t = (idx >= 0 && tournaments[idx]) ? tournaments[idx] : tournaments[0];
            if (t) openPrizesVaultForTourney(t.id);
        });
    }
}

setInterval(() => {
    if (document.getElementById('tTabPrizes')) initPrizesVaultWiring();
    const pPanel = document.getElementById('tourneyPrizesPanel');
    if (pPanel && !pPanel.classList.contains('hidden')) {
        const sig = tournaments.map(t => t.id + ':' + (t.players || []).length + ':' + getNormalizedPrizes(t).length).join('|');
        if (pPanel.dataset.lastSig !== sig) {
            pPanel.dataset.lastSig = sig;
            renderTournamentPrizesVault();
        }
    }
}, 500);
/* AZ_PLAY_PRIZES_VAULT_V2_1_END */


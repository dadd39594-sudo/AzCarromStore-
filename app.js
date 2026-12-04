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
    increment
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { 
    getAuth, 
    GoogleAuthProvider, 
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
    adCtaUrl: "https://t.me/AZCarromAdmin"
};
let products = [];
let giveaways = [];
let rewards = [];
let socialLinks = [];
let allUsers = [];

// Current Logged-In User Profile State
let currentUserProfile = null;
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
    const cachedUsers = loadCache('az_cache_users');
    const cachedSocials = loadCache('az_cache_socials');
    const cachedSettings = loadCache('az_cache_settings');
    const cachedProfile = loadCache('az_cache_user_profile');
    if (Array.isArray(cachedProducts)) { products = cachedProducts; isProductsLoaded = true; }
    if (Array.isArray(cachedGiveaways)) { giveaways = cachedGiveaways; isGiveawaysLoaded = true; }
    if (Array.isArray(cachedRewards)) { rewards = cachedRewards; isRewardsLoaded = true; }
    if (Array.isArray(cachedUsers)) allUsers = cachedUsers;
    if (Array.isArray(cachedSocials)) socialLinks = cachedSocials;
    if (cachedSettings && typeof cachedSettings === 'object') storeSettings = { ...storeSettings, ...cachedSettings };
    if (cachedProfile && typeof cachedProfile === 'object') currentUserProfile = cachedProfile;
    renderProductsHome();
    renderGiveawaysUser();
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
    const bust = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const res = await fetch(window.location.origin + '/robots.txt?_t=' + bust, {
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
        '<p class="az-dialog-msg">' + escapeHtml(reasonText || 'ফোনের তারিখ বা সময় পরিবর্তন ধরা পড়েছে। Automatic Date & Time চালু না করলে অ্যাড দেখলেও কোনো পয়েন্ট পাবেন না।') + '</p>' +
        '<div class="az-dialog-actions">' +
            '<button type="button" id="azDialogOkBtn" class="cyber-btn az-dialog-danger-btn">ঠিক আছে</button>' +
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
function initSecurityShield() {
    document.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        return false;
    });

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
            currentUserProfile = { id: snap.id, ...snap.data() };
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

const AZ_CARTOON_AVATARS = [
    {
        id: 'striker',
        label: 'Striker',
        src: makeSvgUri(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
            '<defs><linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#06283d"/><stop offset="100%" stop-color="#00b4d8"/></linearGradient></defs>' +
            '<rect width="120" height="120" fill="url(#bg1)"/>' +
            '<circle cx="60" cy="64" r="34" fill="#ffe0bd"/>' +
            '<path d="M26 56c0-22 15-36 34-36s34 14 34 36c-8-10-20-14-34-14s-26 4-34 14z" fill="#0f172a"/>' +
            '<rect x="33" y="54" width="54" height="16" rx="8" fill="#00f3ff" stroke="#0f172a" stroke-width="3"/>' +
            '<circle cx="48" cy="62" r="3.5" fill="#0f172a"/><circle cx="72" cy="62" r="3.5" fill="#0f172a"/>' +
            '<path d="M48 80q12 9 24 0" fill="none" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>' +
            '</svg>'
        )
    },
    {
        id: 'ninja',
        label: 'Ninja',
        src: makeSvgUri(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
            '<defs><linearGradient id="bg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#111827"/><stop offset="100%" stop-color="#312e81"/></linearGradient></defs>' +
            '<rect width="120" height="120" fill="url(#bg2)"/>' +
            '<circle cx="60" cy="62" r="36" fill="#0b1020"/>' +
            '<rect x="28" y="47" width="64" height="22" rx="11" fill="#ffe0bd"/>' +
            '<rect x="22" y="34" width="76" height="11" rx="5" fill="#ef4444"/>' +
            '<polygon points="94,39 112,31 107,46" fill="#ef4444"/>' +
            '<ellipse cx="47" cy="58" rx="6" ry="4" fill="#00f3ff"/><ellipse cx="73" cy="58" rx="6" ry="4" fill="#00f3ff"/>' +
            '<circle cx="47" cy="58" r="2" fill="#0b1020"/><circle cx="73" cy="58" r="2" fill="#0b1020"/>' +
            '</svg>'
        )
    },
    {
        id: 'king',
        label: 'King',
        src: makeSvgUri(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
            '<defs><linearGradient id="bg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#451a03"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>' +
            '<rect width="120" height="120" fill="url(#bg3)"/>' +
            '<circle cx="60" cy="68" r="32" fill="#fed7aa"/>' +
            '<polygon points="30,44 38,18 52,32 60,14 68,32 82,18 90,44" fill="#fbbf24" stroke="#78350f" stroke-width="3" stroke-linejoin="round"/>' +
            '<rect x="36" y="57" width="20" height="12" rx="4" fill="#0f172a"/><rect x="64" y="57" width="20" height="12" rx="4" fill="#0f172a"/>' +
            '<line x1="56" y1="62" x2="64" y2="62" stroke="#0f172a" stroke-width="3"/>' +
            '<path d="M46 82q14 10 28 0" fill="none" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>' +
            '</svg>'
        )
    },
    {
        id: 'bot',
        label: 'Bot',
        src: makeSvgUri(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
            '<defs><linearGradient id="bg4" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#052e16"/><stop offset="100%" stop-color="#10b981"/></linearGradient></defs>' +
            '<rect width="120" height="120" fill="url(#bg4)"/>' +
            '<line x1="60" y1="16" x2="60" y2="32" stroke="#6ee7b7" stroke-width="4"/>' +
            '<circle cx="60" cy="14" r="6" fill="#00f3ff"/>' +
            '<rect x="26" y="32" width="68" height="62" rx="18" fill="#1e293b" stroke="#6ee7b7" stroke-width="3"/>' +
            '<rect x="36" y="48" width="48" height="20" rx="10" fill="#0b1020"/>' +
            '<circle cx="49" cy="58" r="6" fill="#34d399"/><circle cx="71" cy="58" r="6" fill="#34d399"/>' +
            '<rect x="46" y="76" width="28" height="6" rx="3" fill="#6ee7b7"/>' +
            '</svg>'
        )
    },
    {
        id: 'fox',
        label: 'Fox',
        src: makeSvgUri(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
            '<defs><linearGradient id="bg5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b0764"/><stop offset="100%" stop-color="#ea580c"/></linearGradient></defs>' +
            '<rect width="120" height="120" fill="url(#bg5)"/>' +
            '<polygon points="24,24 50,42 28,62" fill="#f97316"/><polygon points="96,24 70,42 92,62" fill="#f97316"/>' +
            '<polygon points="30,31 44,43 32,54" fill="#fed7aa"/><polygon points="90,31 76,43 88,54" fill="#fed7aa"/>' +
            '<polygon points="24,56 60,34 96,56 84,92 60,102 36,92" fill="#f97316"/>' +
            '<polygon points="36,74 60,102 84,74 60,82" fill="#fff7ed"/>' +
            '<circle cx="46" cy="64" r="5" fill="#0f172a"/><circle cx="74" cy="64" r="5" fill="#0f172a"/>' +
            '<circle cx="47" cy="62" r="1.8" fill="#ffffff"/><circle cx="75" cy="62" r="1.8" fill="#ffffff"/>' +
            '<polygon points="55,80 65,80 60,87" fill="#0f172a"/>' +
            '</svg>'
        )
    },
    {
        id: 'gamer',
        label: 'Gamer',
        src: makeSvgUri(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
            '<defs><linearGradient id="bg6" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#a855f7"/></linearGradient></defs>' +
            '<rect width="120" height="120" fill="url(#bg6)"/>' +
            '<path d="M24 62a36 36 0 0 1 72 0" fill="none" stroke="#00f3ff" stroke-width="8" stroke-linecap="round"/>' +
            '<rect x="18" y="54" width="12" height="24" rx="6" fill="#00f3ff"/><rect x="90" y="54" width="12" height="24" rx="6" fill="#00f3ff"/>' +
            '<circle cx="60" cy="66" r="30" fill="#fde68a"/>' +
            '<path d="M32 54c8-16 48-16 56 0-12-6-44-6-56 0z" fill="#1e293b"/>' +
            '<circle cx="49" cy="65" r="4" fill="#0f172a"/><circle cx="71" cy="65" r="4" fill="#0f172a"/>' +
            '<path d="M49 78q11 8 22 0" fill="none" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>' +
            '</svg>'
        )
    }
];

const AZ_AVATAR_FRAMES = [
    { id: 'default', label: 'Default', preview: 'linear-gradient(135deg, #38bdf8, #0284c7)' },
    { id: 'neon',    label: 'Neon',    preview: 'linear-gradient(135deg, #00f3ff, #38bdf8)' },
    { id: 'gold',    label: 'Gold',    preview: 'linear-gradient(135deg, #fde047, #d97706)' },
    { id: 'crimson', label: 'Crimson', preview: 'linear-gradient(135deg, #ff3b6b, #be123c)' },
    { id: 'emerald', label: 'Emerald', preview: 'linear-gradient(135deg, #34d399, #059669)' },
    { id: 'royal',   label: 'Royal',   preview: 'linear-gradient(135deg, #c084fc, #7c3aed)' }
];

function resolveUserAvatar(userObj) {
    if (!userObj) return AZ_DEFAULT_AVATAR_URI;
    const aid = String(userObj.avatarId || '').trim();
    if (aid === 'default') return AZ_DEFAULT_AVATAR_URI;
    if (aid) {
        const match = AZ_CARTOON_AVATARS.find(a => a.id === aid);
        if (match) return match.src;
    }
    return userObj.photoURL || AZ_DEFAULT_AVATAR_URI;
}

function getUserFrameClass(userObj, fallbackRank = 0) {
    const fid = userObj && userObj.frameId ? String(userObj.frameId) : '';
    if (fid && AZ_AVATAR_FRAMES.some(f => f.id === fid)) {
        return 'az-frame-' + fid;
    }
    if (fallbackRank === 1) return 'az-frame-gold';
    if (fallbackRank === 2) return 'az-frame-neon';
    if (fallbackRank === 3) return 'az-frame-crimson';
    return 'az-frame-default';
}

function getMyLiveRank() {
    const myUid = auth.currentUser ? auth.currentUser.uid : null;
    if (!myUid) return 1;
    const sorted = [...allUsers].sort((a, b) => {
        const diff = (Number(b.points) || 0) - (Number(a.points) || 0);
        if (diff !== 0) return diff;
        return (Number(b.adsWatched) || 0) - (Number(a.adsWatched) || 0);
    });
    const idx = sorted.findIndex(u => (u.uid || u.id) === myUid);
    return idx !== -1 ? (idx + 1) : 1;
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
            '<p style="font-size:0.82rem; color:var(--text-secondary); margin-bottom:18px; line-height:1.5;">Sign in with Google to customize your profile, avatar, frame &amp; claim +10 Bonus Points.</p>' +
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
            await signInWithPopup(auth, new GoogleAuthProvider());
            closeModal();
        } catch (err) {
            console.error('Google Sign-In error:', err);
        }
    });
    overlay.classList.remove('hidden');
}

function openProfileEditorModal() {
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

    let draftName = String(currentUserProfile.name || 'AZ Player');
    let draftAvatarId = String(currentUserProfile.avatarId || '');
    let draftFrameId = String(currentUserProfile.frameId || 'default');
    const googlePhoto = (auth.currentUser && auth.currentUser.photoURL) || currentUserProfile.photoURL || AZ_DEFAULT_AVATAR_URI;

    const getPreviewAvatarSrc = () => {
        if (draftAvatarId === 'default') return AZ_DEFAULT_AVATAR_URI;
        if (draftAvatarId) {
            const found = AZ_CARTOON_AVATARS.find(a => a.id === draftAvatarId);
            if (found) return found.src;
        }
        return googlePhoto;
    };

    const avatarGridHtml = AZ_CARTOON_AVATARS.map(av =>
        '<button type="button" class="pe-avatar-item' + (draftAvatarId === av.id ? ' selected' : '') + '" data-avatar-id="' + av.id + '">' +
            '<img src="' + av.src + '" alt="' + av.label + '">' +
            '<span>' + av.label + '</span>' +
        '</button>'
    ).join('');

    const frameRowHtml = AZ_AVATAR_FRAMES.map(fr =>
        '<button type="button" class="pe-frame-item' + (draftFrameId === fr.id ? ' selected' : '') + '" data-frame-id="' + fr.id + '">' +
            '<span class="pe-frame-dot" style="background:' + fr.preview + ';"></span>' +
            '<span>' + fr.label + '</span>' +
        '</button>'
    ).join('');

    overlay.innerHTML =
        '<div class="az-pprof-card az-pe-card">' +
            '<button type="button" id="azPeCloseBtn" class="az-rankup-close-red" aria-label="Close">✕</button>' +
            '<h3 class="pe-heading">Edit Profile</h3>' +
            '<div class="pe-preview-box">' +
                '<div id="pePreviewFrame" class="pe-preview-ring az-frame-' + escapeHtml(draftFrameId) + '">' +
                    '<img id="pePreviewImg" src="' + getPreviewAvatarSrc() + '" alt="Preview">' +
                '</div>' +
                '<div id="pePreviewName" class="pe-preview-name">' + escapeHtml(draftName) + '</div>' +
                '<div class="pe-preview-user">' + escapeHtml(currentUserProfile.username || '@player') + '</div>' +
            '</div>' +
            '<div class="pe-field">' +
                '<label class="pe-label" for="peNameInput">Display Name</label>' +
                '<input type="text" id="peNameInput" class="cyber-input pe-name-input" maxlength="24" value="' + escapeHtml(draftName) + '" placeholder="Enter name...">' +
            '</div>' +
            '<div class="pe-field">' +
                '<div class="pe-label-row">' +
                    '<span class="pe-label">Avatar</span>' +
                    '<div class="pe-reset-pills">' +
                        '<button type="button" id="peUseGoogleBtn" class="pe-mini-pill' + (draftAvatarId === '' ? ' selected' : '') + '">Google</button>' +
                        '<button type="button" id="peUseDefaultBtn" class="pe-mini-pill' + (draftAvatarId === 'default' ? ' selected' : '') + '">Default</button>' +
                    '</div>' +
                '</div>' +
                '<div class="pe-avatar-grid">' + avatarGridHtml + '</div>' +
            '</div>' +
            '<div class="pe-field">' +
                '<span class="pe-label">Avatar Frame</span>' +
                '<div class="pe-frame-slider">' + frameRowHtml + '</div>' +
            '</div>' +
            '<div class="pe-footer-actions">' +
                '<button type="button" id="azPeCancelBtn" class="cyber-btn fsp-sheet-cancel">Cancel</button>' +
                '<button type="button" id="azPeSaveBtn" class="cyber-btn pe-save-btn">Save</button>' +
            '</div>' +
        '</div>';

    const previewImg = document.getElementById('pePreviewImg');
    const previewFrame = document.getElementById('pePreviewFrame');
    const previewName = document.getElementById('pePreviewName');
    const nameInput = document.getElementById('peNameInput');
    const btnGoogle = document.getElementById('peUseGoogleBtn');
    const btnDefault = document.getElementById('peUseDefaultBtn');

    const syncAvatarSelectionUI = () => {
        if (previewImg) previewImg.src = getPreviewAvatarSrc();
        overlay.querySelectorAll('.pe-avatar-item').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.avatarId === draftAvatarId);
        });
        if (btnGoogle) btnGoogle.classList.toggle('selected', draftAvatarId === '');
        if (btnDefault) btnDefault.classList.toggle('selected', draftAvatarId === 'default');
    };

    const syncFrameSelectionUI = () => {
        if (previewFrame) previewFrame.className = 'pe-preview-ring az-frame-' + draftFrameId;
        overlay.querySelectorAll('.pe-frame-item').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.frameId === draftFrameId);
        });
    };

    nameInput?.addEventListener('input', () => {
        draftName = nameInput.value;
        if (previewName) previewName.textContent = draftName.trim() || 'AZ Player';
    });

    overlay.querySelectorAll('.pe-avatar-item').forEach(btn => {
        btn.addEventListener('click', () => {
            draftAvatarId = btn.dataset.avatarId || '';
            syncAvatarSelectionUI();
        });
    });

    btnGoogle?.addEventListener('click', () => {
        draftAvatarId = '';
        syncAvatarSelectionUI();
    });

    btnDefault?.addEventListener('click', () => {
        draftAvatarId = 'default';
        syncAvatarSelectionUI();
    });

    overlay.querySelectorAll('.pe-frame-item').forEach(btn => {
        btn.addEventListener('click', () => {
            draftFrameId = btn.dataset.frameId || 'default';
            syncFrameSelectionUI();
        });
    });

    const closeEditor = () => overlay.classList.add('hidden');
    document.getElementById('azPeCloseBtn')?.addEventListener('click', closeEditor);
    document.getElementById('azPeCancelBtn')?.addEventListener('click', closeEditor);
    overlay.onclick = (e) => { if (e.target === overlay) closeEditor(); };

    document.getElementById('azPeSaveBtn')?.addEventListener('click', async () => {
        const cleanName = (nameInput ? nameInput.value : draftName).trim().slice(0, 24) || 'AZ Player';
        const saveBtn = document.getElementById('azPeSaveBtn');
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';
        }
        try {
            await updateDoc(doc(db, "users", auth.currentUser.uid), {
                name: cleanName,
                avatarId: draftAvatarId,
                frameId: draftFrameId
            });
            currentUserProfile = {
                ...currentUserProfile,
                name: cleanName,
                avatarId: draftAvatarId,
                frameId: draftFrameId
            };
            saveCache('az_cache_user_profile', currentUserProfile);
            updateAllUserUI();
            closeEditor();
        } catch (err) {
            console.error('Error updating profile:', err);
            showCustomAlert('Could not save profile. Please try again.');
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save';
            }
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

    const editBtn = document.getElementById('btnOpenProfileEditor');
    if (editBtn) {
        editBtn.addEventListener('click', () => {
            openProfileEditorModal();
        });
    }
}
/* AZ_AVATAR_ENGINE_V12_5_END */

function updateAllUserUI() {
    const loginCard = document.getElementById('adminLogin');
    const profileCard = document.getElementById('userProfileCard');
    const ownerAdminCard = document.getElementById('ownerAdminEntryCard');
    const adminDashboard = document.getElementById('adminDashboard');
    const toggleAdminBtn = document.getElementById('btnToggleAdminConsole');

    // Sync Top-Right Header Profile Icon across ALL pages
    const headerBtn = document.getElementById('headerProfileBtn');
    const headerImg = document.getElementById('headerProfileImg');
    const headerDot = document.getElementById('headerProfileDot');
    if (headerBtn && headerImg) {
        if (auth.currentUser && currentUserProfile) {
            headerImg.src = resolveUserAvatar(currentUserProfile);
            headerBtn.className = 'header-profile-btn ' + getUserFrameClass(currentUserProfile, 0);
            if (headerDot) headerDot.classList.remove('hidden');
        } else {
            headerImg.src = AZ_DEFAULT_AVATAR_URI;
            headerBtn.className = 'header-profile-btn az-frame-default guest';
            if (headerDot) headerDot.classList.add('hidden');
        }
    }

    if (auth.currentUser && currentUserProfile) {
        if (loginCard) loginCard.classList.add('hidden');
        if (profileCard) {
            profileCard.classList.remove('hidden');
            const avatarEl = document.getElementById('profileAvatar');
            const avatarWrap = profileCard.querySelector('.sps-avatar-wrap');
            const nameEl = document.getElementById('profileName');
            const userEl = document.getElementById('profileUsername');

            if (avatarEl) avatarEl.src = resolveUserAvatar(currentUserProfile);
            if (avatarWrap) avatarWrap.className = 'sps-avatar-wrap ' + getUserFrameClass(currentUserProfile, 0);
            if (nameEl) nameEl.textContent = currentUserProfile.name || 'AZ Player';
            if (userEl) userEl.textContent = currentUserProfile.username || '@player';
        }

        // Show Owner-Only Admin Panel Button ONLY in Settings (Never auto-open Dashboard)
        if (ownerAdminCard) {
            if (isSuperAdmin(auth.currentUser)) {
                ownerAdminCard.classList.remove('hidden');
                if (adminDashboard && !adminDashboard.classList.contains('hidden')) {
                    renderAdminData();
                }
            } else {
                ownerAdminCard.classList.add('hidden');
                if (adminDashboard) adminDashboard.classList.add('hidden');
            }
        }
    } else {
        if (loginCard) loginCard.classList.remove('hidden');
        if (profileCard) profileCard.classList.add('hidden');
        if (ownerAdminCard) ownerAdminCard.classList.add('hidden');
        if (adminDashboard) adminDashboard.classList.add('hidden');
        if (toggleAdminBtn) toggleAdminBtn.textContent = 'Open';
    }

    // Update Earn Page Header & Rewards Grid (earn.html)
    const earnUserBadge = document.getElementById('earnUsernameBadge');
    const earnPointsCount = document.getElementById('earnPointsCount');
    if (earnUserBadge) {
        earnUserBadge.textContent = currentUserProfile ? currentUserProfile.username : '@guest';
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
    }
    const lbModal = document.getElementById('leaderboardModal');
    if (lbModal && !lbModal.classList.contains('hidden')) {
        closeLeaderboardModal(true);
    }
});

// =========================================================================
// 7. REAL-TIME PUSH NOTIFICATIONS, HEADER BELL & "NEW" BADGE HELPERS
// =========================================================================
function isItemNew(createdAt) {
    if (!createdAt || typeof createdAt !== 'number') return false;
    return (Date.now() - createdAt) < FORTY_EIGHT_HOURS_MS;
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
        dropdown.classList.toggle('hidden');

        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
        }

        localStorage.setItem('az_last_seen_time', String(Date.now()));
        if (badge) {
            badge.textContent = '0';
            badge.classList.add('hidden');
        }
    });

    document.addEventListener('click', (e) => {
        if (!dropdown.classList.contains('hidden') && !dropdown.contains(e.target) && e.target !== bellBtn) {
            dropdown.classList.add('hidden');
        }
    });
}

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
        ...giveaways.map(g => ({
            id: `give_${g.id}`,
            rawId: g.id,
            type: 'Giveaway',
            title: g.title || 'New Giveaway Drop',
            img: g.img || 'images/Logo.png',
            createdAt: g.createdAt || 0,
            href: 'giveaway.html'
        })),
        ...rewards.map(r => ({
            id: `rew_${r.id}`,
            rawId: r.id,
            type: 'Reward',
            title: r.title || 'New VIP Reward',
            img: r.img || 'images/Logo.png',
            createdAt: r.createdAt || 0,
            href: 'earn.html'
        }))
    ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const unseenItems = combinedItems.filter(item => item.createdAt > lastSeenTime);

    if (badge) {
        if (unseenItems.length > 0) {
            badge.textContent = unseenItems.length > 99 ? '99+' : String(unseenItems.length);
            badge.classList.remove('hidden');
        } else {
            badge.textContent = '0';
            badge.classList.add('hidden');
        }
    }

    if ('Notification' in window && Notification.permission === 'granted') {
        unseenItems.forEach(item => {
            if (!notifiedItemIds.has(item.id)) {
                notifiedItemIds.add(item.id);
                try {
                    new Notification("AZ Carrom Store - New Drop! 🔥", {
                        body: item.title,
                        icon: "images/Logo.png"
                    });
                } catch (err) {
                    console.warn("System notification blocked:", err);
                }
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
                const badgeHtml = isItemNew(item.createdAt) ? `<span class="new-badge">NEW 🔥</span>` : '';
                a.innerHTML = `
                    <img src="${escapeHtml(item.img)}" class="notif-item-img" alt="${escapeHtml(item.title)}" onerror="this.src='https://placehold.co/60x60/0f1526/00f3ff?text=AZ'">
                    <div class="notif-item-info">
                        <div class="notif-item-title">${escapeHtml(item.title)} ${badgeHtml}</div>
                        <div class="notif-item-meta">${escapeHtml(item.type)} • ${formatRelativeTime(item.createdAt)}</div>
                    </div>
                `;
                notifList.appendChild(a);
            });
        }
    }
}

// =========================================================================
// FIREBASE: FETCH DATA (READ VIA REAL-TIME SNAPSHOTS)
// =========================================================================
function loadDataFromFirestore() {
    // 1. Listen to Store & Ad Settings
    onSnapshot(doc(db, "settings", "global"), (docSnap) => {
        if (docSnap.exists()) {
            storeSettings = { ...storeSettings, ...docSnap.data() };
            saveCache('az_cache_settings', storeSettings);
            injectSocialBarIfAllowed();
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
        
        if (document.getElementById('giveawayList') && !document.getElementById('giveawayForm')) {
            renderGiveawaysUser();
        }
        if (document.getElementById('adminGiveawayList')) {
            renderAdminGiveaways();
        }
        evaluateNotificationsAndFeed();
    }, (error) => {
        console.error("Error fetching giveaways snapshot:", error);
        isGiveawaysLoaded = true;
        if (document.getElementById('giveawayList') && !document.getElementById('giveawayForm')) {
            renderGiveawaysUser();
        }
    });

    // 4. Listen to Unlockable Rewards
    if (!isRewardsLoaded) renderSkeletons(document.getElementById('earnRewardsList'));
    onSnapshot(collection(db, "rewards"), (snapshot) => {
        isRewardsLoaded = true;
        const loaded = [];
        snapshot.forEach(document => {
            loaded.push({ id: document.id, ...document.data() });
        });
        rewards = loaded;
        saveCache('az_cache_rewards', rewards);

        if (document.getElementById('earnRewardsList')) {
            renderEarnRewards();
        }
        if (document.getElementById('adminRewardList')) {
            renderAdminRewards();
        }
        evaluateNotificationsAndFeed();
    }, (error) => {
        console.error("Error fetching rewards snapshot:", error);
        isRewardsLoaded = true;
        if (document.getElementById('earnRewardsList')) {
            renderEarnRewards();
        }
    });

    // 5. Listen to Users Collection (For Live Leaderboard, Rank-Up Alerts & Email Broadcasts)
    onSnapshot(collection(db, "users"), (snapshot) => {
        const loaded = [];
        snapshot.forEach(document => {
            loaded.push({ id: document.id, ...document.data() });
        });
        allUsers = loaded;
        isLiveUsersLoaded = true;
        saveCache('az_cache_users', allUsers);
        renderLeaderboard(true);
    }, (error) => console.error("Error fetching users leaderboard:", error));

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
        }
    }, (error) => console.error("Error fetching socials snapshot:", error));
}

// =========================================================================
// PAGE LOAD LOGIC (Executes on Every Page)
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
    initSecurityShield();
    initThemeAndReferralCapture();
    initOnlineGuard();
    fetchRealServerTimeMs().then(() => updateAllUserUI()).catch(() => {});
    hydrateCachedState();

    if (window.location.hash === '#modal_open') {
        history.replaceState(null, null, window.location.pathname);
    }


    setupNotificationBell();
    setupHeaderProfileButton();
    setupAppPreferencesToggles();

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

    // Listen to Global Firebase Auth State Across All Pages
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            await ensureUserProfileInFirestore(user);
            const gateModal = document.getElementById('loginGateModal');
            if (gateModal) gateModal.classList.add('hidden');
        } else {
            currentUserProfile = null;
            localStorage.removeItem('az_cache_user_profile');
            if (userProfileUnsubscribe) {
                userProfileUnsubscribe();
                userProfileUnsubscribe = null;
            }
        }
        updateAllUserUI();
    });

    loadDataFromFirestore();

    if (document.getElementById('productList')) {
        const closeBtn = document.getElementById('closeModal');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => closeProductModal(false));
        }

        const modal = document.getElementById('productModal');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) closeProductModal(false);
            });
        }

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeProductModal(false);
        });
    }

    if (document.getElementById('earnPageMain')) {
        initEarnPage();
    }

    if (document.getElementById('adminForm') || document.getElementById('userProfileCard')) {
        initSettingsAndAdminPage();
    }
});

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
    const adminDashboard = document.getElementById('adminDashboard');

    if (toggleAdminBtn && adminDashboard) {
        toggleAdminBtn.addEventListener('click', () => {
            if (!isSuperAdmin(auth.currentUser)) return;
            const willOpen = adminDashboard.classList.contains('hidden');
            if (willOpen) {
                adminDashboard.classList.remove('hidden');
                toggleAdminBtn.textContent = 'Close';
                renderAdminData();
                adminDashboard.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                adminDashboard.classList.add('hidden');
                toggleAdminBtn.textContent = 'Open';
            }
        });
    }

    if (closeAdminBtn && adminDashboard) {
        closeAdminBtn.addEventListener('click', () => {
            adminDashboard.classList.add('hidden');
            if (toggleAdminBtn) toggleAdminBtn.textContent = 'Open';
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    // Tap Settings Profile Strip -> View own Carrom-Style Profile Popup
    const profileTap = document.getElementById('settingsProfileTap');
    if (profileTap) {
        profileTap.addEventListener('click', () => {
            if (!currentUserProfile) return;
            const sortedAll = [...allUsers].sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0));
            const myUid = auth.currentUser ? auth.currentUser.uid : null;
            const rankIdx = myUid ? sortedAll.findIndex(u => (u.uid || u.id) === myUid) : -1;
            openPlayerProfilePopup(currentUserProfile, rankIdx !== -1 ? (rankIdx + 1) : 1);
        });
    }

    if (pushSwitch) {
        pushSwitch.checked = ('Notification' in window && Notification.permission === 'granted');
        pushSwitch.addEventListener('change', async () => {
            if (!('Notification' in window)) {
                showCustomAlert("Browser notifications are not supported on this device.");
                pushSwitch.checked = false;
                return;
            }
            if (pushSwitch.checked) {
                const perm = await Notification.requestPermission();
                pushSwitch.checked = (perm === 'granted');
            }
        });
    }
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
                await signInWithPopup(auth, new GoogleAuthProvider());
            } catch (err) {
                console.error("Google sign-in error:", err);
            }
        });
    }

    const buildShareMessage = (url) => {
        const name = (currentUserProfile && currentUserProfile.name) ? currentUserProfile.name : 'Your friend';
        return '🔥 ' + name + ' invited you to AZ Carrom Store!\n\n🎁 Join now & get +10 FREE Bonus Points to unlock VIP Carrom tools, Auto Play keys & giveaways!\n\n👉 ' + url;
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
            const shortText = '🔥 Join AZ Carrom Store & get +10 FREE Bonus Points to unlock VIP Carrom tools & giveaways!';
            window.open('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(shortText), '_blank');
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
    if (__azSocialBarInjected) return;
    const isEarnPage = Boolean(document.getElementById('earnPageMain'));
    const isGiveawayPage = Boolean(document.getElementById('giveawayList') && !document.getElementById('giveawayForm'));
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
        <p id="azCooldownSub" class="az-dialog-msg">Wait for the timer to finish to watch the next ad.</p>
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
            if (subEl) subEl.textContent = 'Cooldown finished. Tap below to watch the next ad.';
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
            message: 'সার্ভারের সাথে সময় যাচাই করা যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।'
        });
        return;
    }
    if (!timeCheck.ok) {
        recordTimeJumpWarning('আপনার ফোনের তারিখ বা সময় পরিবর্তন ধরা পড়েছে। ফোনের Settings থেকে Automatic Date & Time চালু না করলে কোনো পয়েন্ট পাবেন না।');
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
            message: 'আজকের লিমিট (' + usedToday + '/' + dailyLimit + ' Ads) পূর্ণ হয়ে গেছে। আগামীকাল আবার চেষ্টা করুন!'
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
                message: 'ইন্টারনেট সমস্যার কারণে পয়েন্ট যোগ করা যায়নি।'
            });
            return;
        }

        const realElapsedMs = startedAtServer > 0 ? (verifyEnd.serverMs - startedAtServer) : 15000;
        if (!verifyEnd.ok || realElapsedMs < 12000) {
            recordTimeJumpWarning('Time Jump ধরা পড়েছে! অ্যাড দেখলেও কোনো পয়েন্ট দেওয়া হলো না। ফোনের সময় ঠিক করুন।');
            return;
        }

        const serverNow = verifyEnd.serverMs;
        const serverToday = getISTDateStrFromMs(serverNow);
        const isSameDay = Boolean(currentUserProfile && currentUserProfile.dailyAdDate === serverToday);
        const usedToday = isSameDay ? (Number(currentUserProfile.dailyAdsWatched) || 0) : 0;

        if (usedToday >= dailyLimit || serverNow < Number((currentUserProfile && currentUserProfile.adCooldownUntilServer) || 0)) {
            recordTimeJumpWarning('ডেইলি লিমিট বা কুলডাউন বাইপাস করার চেষ্টা ধরা পড়েছে। কোনো পয়েন্ট যোগ হয়নি।');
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
                        '<h3 class="ecc-title">' + escapeHtml(rew.title) + '</h3>' +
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

function openLeaderboardModal(skipPush = false) {
    const modal = document.getElementById('leaderboardModal');
    if (!modal) {
        window.location.href = 'earn.html#leaderboard_open';
        return;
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
    const adModal = document.getElementById('adWatchModal');
    if (adModal && !adModal.classList.contains('hidden')) return;

    __azRankUpShowing = true;
    let overlay = document.getElementById('azRankUpOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'azRankUpOverlay';
        overlay.className = 'az-rankup-overlay hidden';
        document.body.appendChild(overlay);
    }

    const jumpCount = Math.max(1, oldRank - newRank);
    const myName = escapeHtml((meUser && meUser.name) || 'You');
    const myPts = Number((meUser && meUser.points) || 0);
    const myImg = resolveUserAvatar(meUser);

    const oppName = escapeHtml((overtakenUser && overtakenUser.name) || 'Player #' + newRank);
    const oppPts = Number((overtakenUser && overtakenUser.points) || Math.max(0, myPts - 10));
    const oppImg = resolveUserAvatar(overtakenUser);

    overlay.innerHTML =
        '<div class="az-rankup-card">' +
            '<button type="button" id="azRankUpCloseBtn" class="az-rankup-close-red" aria-label="Close">✕</button>' +
            '<div class="az-rankup-crown">🏆</div>' +
            '<h3 class="az-rankup-title">Rank Up!</h3>' +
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
                        '<img src="' + oppImg + '" class="ru-avatar" alt="" onerror="this.src=\'https://placehold.co/60x60/0d1428/94a3b8?text=P\'">' +
                        '<span class="ru-name">' + oppName + '</span>' +
                    '</div>' +
                    '<span class="ru-pts">💎 ' + oppPts + '</span>' +
                '</div>' +
                '<div class="ru-row ru-row-up">' +
                    '<div class="ru-row-left">' +
                        '<span class="ru-pos up">#' + newRank + ' ▲</span>' +
                        '<img src="' + myImg + '" class="ru-avatar" alt="" onerror="this.src=\'https://placehold.co/60x60/0d1428/00f3ff?text=AZ\'">' +
                        '<span class="ru-name">' + myName + '</span>' +
                    '</div>' +
                    '<span class="ru-pts up">💎 ' + myPts + '</span>' +
                '</div>' +
            '</div>' +
            '<button type="button" id="azRankUpViewLbBtn" class="cyber-btn az-rankup-lb-btn">🏆 View Leaderboard</button>' +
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

/* AZ_PLAYER_PROFILE_POPUP_V12_3_2_START */
function openAvatarLightbox(imgSrc, playerName, frameCls = 'az-frame-default') {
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
            '<div class="az-lightbox-frame ' + escapeHtml(frameCls) + '">' +
                '<img id="azLightboxImg" class="az-lightbox-img" alt="">' +
            '</div>' +
            '<div class="az-lightbox-caption">' + escapeHtml(playerName || 'Player') + '</div>' +
        '</div>';

    const imgEl = document.getElementById('azLightboxImg');
    if (imgEl) {
        imgEl.src = imgSrc || AZ_DEFAULT_AVATAR_URI;
        imgEl.onerror = () => {
            imgEl.src = AZ_DEFAULT_AVATAR_URI;
        };
    }

    const closeLightbox = () => lbOverlay.classList.add('hidden');
    document.getElementById('azLightboxCloseBtn')?.addEventListener('click', closeLightbox);
    lbOverlay.onclick = (e) => {
        if (e.target === lbOverlay) closeLightbox();
    };

    lbOverlay.classList.remove('hidden');
}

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

    const myUid = auth.currentUser ? auth.currentUser.uid : null;
    const isOwnProfile = Boolean(myUid && (userObj.uid || userObj.id) === myUid);

    const name = userObj.name || 'Player';
    const username = userObj.username || '@player';
    const pts = Number(userObj.points) || 0;
    const ads = Number(userObj.adsWatched) || 0;
    const refs = Number(userObj.referralsCount) || 0;
    const photoUrl = resolveUserAvatar(userObj);
    const claimedIds = Array.isArray(userObj.claimedRewards) ? userObj.claimedRewards : [];
    const tier = getPlayerTierInfo(rank, pts);
    const customFrameClass = getUserFrameClass(userObj, rank);
    const rankChipClass = rank === 1 ? 'frame-gold' : rank === 2 ? 'frame-silver' : rank === 3 ? 'frame-bronze' : 'frame-neon';

    const sortedRewards = [...rewards].sort((a, b) => {
        const aCol = claimedIds.includes(a.id) ? 1 : 0;
        const bCol = claimedIds.includes(b.id) ? 1 : 0;
        if (bCol !== aCol) return bCol - aCol;
        return (Number(a.pointsCost) || 0) - (Number(b.pointsCost) || 0);
    });

    const collectedCount = sortedRewards.filter(r => claimedIds.includes(r.id)).length;
    const totalRewardsCount = sortedRewards.length;

    let rewardsHtml = '';
    if (totalRewardsCount === 0) {
        const fallbackClaims = Math.max(claimedIds.length, Number(userObj.totalClaims || 0));
        rewardsHtml =
            '<div class="pprof-empty-rewards">' +
                (fallbackClaims > 0 ? ('🏆 ' + fallbackClaims + ' Reward(s) Collected') : 'No active rewards yet') +
            '</div>';
    } else {
        rewardsHtml = sortedRewards.map((rew) => {
            const isCollected = claimedIds.includes(rew.id);
            const rTitle = escapeHtml(rew.title || 'VIP Reward');
            const rCost = Number(rew.pointsCost) || 0;
            const rImg = escapeHtml(rew.img || 'images/Logo.png');
            return (
                '<div class="pprof-rew-item ' + (isCollected ? 'collected' : 'pending') + '">' +
                    '<img src="' + rImg + '" class="pprof-rew-img" alt="" onerror="this.src=\'https://placehold.co/80x80/0d1428/00f3ff?text=VIP\'">' +
                    '<div class="pprof-rew-meta">' +
                        '<div class="pprof-rew-title">' + rTitle + '</div>' +
                        '<div class="pprof-rew-cost">💎 ' + rCost + ' Pts</div>' +
                    '</div>' +
                    '<span class="pprof-rew-status ' + (isCollected ? 'collected' : 'pending') + '">' +
                        (isCollected ? 'Collected ✓' : 'Pending') +
                    '</span>' +
                '</div>'
            );
        }).join('');
    }

    const ownEditBtnHtml = isOwnProfile
        ? '<button type="button" id="azPprofEditSelfBtn" class="cyber-btn pe-save-btn" style="margin-top: 14px;">✏️ Edit Profile &amp; Frame</button>'
        : '';

    overlay.innerHTML =
        '<div class="az-pprof-card">' +
            '<button type="button" id="azPprofCloseBtn" class="az-rankup-close-red" aria-label="Close">✕</button>' +
            '<div class="pprof-header">' +
                '<button type="button" id="azPprofAvatarTrigger" class="pprof-avatar-btn ' + customFrameClass + '" aria-label="Zoom Photo">' +
                    '<img id="azPprofAvatarImg" class="pprof-avatar-img" alt="">' +
                    '<span class="pprof-rank-chip ' + rankChipClass + '">#' + rank + '</span>' +
                    '<span class="pprof-zoom-dot" aria-hidden="true">🔍</span>' +
                '</button>' +
                '<div class="pprof-identity">' +
                    '<h3 class="pprof-name">' + escapeHtml(name) + '</h3>' +
                    '<div class="pprof-user-row">' +
                        '<button type="button" id="azPprofCopyUser" class="pprof-user-pill" title="Copy username">' + escapeHtml(username) + ' 📋</button>' +
                    '</div>' +
                    '<span class="pprof-tier-badge ' + tier.cls + '">' + tier.label + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="pprof-stats-grid">' +
                '<div class="pprof-stat-box">' +
                    '<span class="pprof-stat-label">Rank</span>' +
                    '<span class="pprof-stat-val cyan">#' + rank + '</span>' +
                '</div>' +
                '<div class="pprof-stat-box">' +
                    '<span class="pprof-stat-label">Points</span>' +
                    '<span class="pprof-stat-val cyan">💎 ' + pts + '</span>' +
                '</div>' +
                '<div class="pprof-stat-box">' +
                    '<span class="pprof-stat-label">Ads</span>' +
                    '<span class="pprof-stat-val green">' + ads + '</span>' +
                '</div>' +
                '<div class="pprof-stat-box">' +
                    '<span class="pprof-stat-label">Refs</span>' +
                    '<span class="pprof-stat-val">' + refs + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="pprof-rewards-section">' +
                '<div class="pprof-rew-head">' +
                    '<span>🏆 Rewards</span>' +
                    '<span class="pprof-rew-count">' + collectedCount + ' / ' + totalRewardsCount + ' Collected</span>' +
                '</div>' +
                '<div class="pprof-rew-list">' + rewardsHtml + '</div>' +
            '</div>' +
            ownEditBtnHtml +
        '</div>';

    const avatarImg = document.getElementById('azPprofAvatarImg');
    if (avatarImg) {
        avatarImg.src = photoUrl;
        avatarImg.onerror = () => {
            avatarImg.src = AZ_DEFAULT_AVATAR_URI;
        };
    }

    document.getElementById('azPprofAvatarTrigger')?.addEventListener('click', () => {
        const liveSrc = (avatarImg && (avatarImg.currentSrc || avatarImg.src)) || photoUrl;
        openAvatarLightbox(liveSrc, name, customFrameClass);
    });

    const copyBtn = document.getElementById('azPprofCopyUser');
    if (copyBtn) {
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(username).catch(() => {});
            const original = copyBtn.textContent;
            copyBtn.textContent = 'Copied ✓';
            setTimeout(() => { copyBtn.textContent = original; }, 1400);
        });
    }

    const closeProfile = () => overlay.classList.add('hidden');
    document.getElementById('azPprofCloseBtn')?.addEventListener('click', closeProfile);
    document.getElementById('azPprofEditSelfBtn')?.addEventListener('click', () => {
        closeProfile();
        openProfileEditorModal();
    });
    overlay.onclick = (e) => {
        if (e.target === overlay) closeProfile();
    };

    overlay.classList.remove('hidden');
}
/* AZ_PLAYER_PROFILE_POPUP_V12_3_2_END */

function renderLeaderboard(checkRankUp = false) {
    const sortedAll = [...allUsers].sort((a, b) => {
        const diff = (Number(b.points) || 0) - (Number(a.points) || 0);
        if (diff !== 0) return diff;
        const adsDiff = (Number(b.adsWatched) || 0) - (Number(a.adsWatched) || 0);
        if (adsDiff !== 0) return adsDiff;
        return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
    });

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
        const storageKey = 'az_last_rank_' + myUid;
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
    if (!listContainer) return;

    if (sortedAll.length === 0) {
        if (podiumContainer) podiumContainer.innerHTML = '';
        listContainer.innerHTML = '<p style="text-align: center; color: var(--text-muted); font-size: 0.84rem; padding: 24px;">No players yet</p>';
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
            const frameCls = getUserFrameClass(u, rank);

            const card = document.createElement('div');
            card.className = 'lb-podium-card lb-clickable podium-rank-' + rank + (isMe ? ' is-me' : '') + (move ? ' rank-moved-' + move.dir : '');
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            card.innerHTML =
                (rank === 1 ? '<div class="podium-crown">👑</div>' : '') +
                moveHtml +
                '<div class="podium-avatar-ring">' +
                    '<img src="' + avatarSrc + '" class="podium-avatar ' + frameCls + '" alt="" onerror="this.src=\'images/Logo.png\'">' +
                    '<span class="podium-num">#' + rank + '</span>' +
                '</div>' +
                '<div class="podium-name">' + escapeHtml(u.name || 'Player') + '</div>' +
                '<div class="podium-pts">💎 ' + (Number(u.points) || 0) + '</div>';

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

    const restList = sortedAll.slice(3, 50);
    if (myRankIndex >= 50) {
        restList.push(sortedAll[myRankIndex]);
    }

    listContainer.innerHTML = '';
    if (restList.length === 0) return;

    restList.forEach((u) => {
        const uid = u.uid || u.id;
        const rank = sortedAll.findIndex(x => (x.uid || x.id) === uid) + 1;
        const isMe = myUid && uid === myUid;
        const hasClaimed = (Array.isArray(u.claimedRewards) && u.claimedRewards.length > 0) || Number(u.totalClaims || 0) > 0;
        const move = movementMap.get(uid);
        const moveTag = move
            ? '<span class="lb-move-inline ' + move.dir + '">' + (move.dir === 'up' ? '▲' : '▼') + '</span>'
            : '';
        const avatarSrc = resolveUserAvatar(u);
        const frameCls = getUserFrameClass(u, 0);

        const row = document.createElement('div');
        row.className = 'lb-live-row lb-clickable' + (isMe ? ' leader-row-me' : '') + (move ? ' rank-moved-' + move.dir : '');
        row.setAttribute('role', 'button');
        row.setAttribute('tabindex', '0');
        row.innerHTML =
            '<div class="lb-row-left">' +
                '<div class="lb-row-rank">#' + rank + '</div>' +
                '<img src="' + avatarSrc + '" class="lb-row-avatar ' + frameCls + '" alt="" onerror="this.src=\'images/Logo.png\'">' +
                '<div class="lb-row-meta">' +
                    '<div class="lb-row-name-line">' +
                        '<span class="lb-row-name">' + escapeHtml(u.name || 'Player') + '</span>' +
                        moveTag +
                        (hasClaimed ? '<span class="lb-claimed-tag">Claimed</span>' : '') +
                    '</div>' +
                    '<span class="lb-row-user">' + escapeHtml(u.username || '@player') + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="lb-row-pts">💎 ' + (Number(u.points) || 0) + '</div>';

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
    if (isItemNew(prod.createdAt)) return { label: 'NEW', cls: 'new' };
    const name = String(prod.name || '').toLowerCase();
    if (/vip|pro|premium/.test(name)) return { label: 'VIP', cls: 'vip' };
    if (/auto|key/.test(name)) return { label: 'AUTO', cls: 'auto' };
    return { label: 'HOT', cls: 'hot' };
}

function renderProductsHome() {
    const list = document.getElementById('productList');
    if (!list) return;
    list.classList.add('home-grid');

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

        const card = document.createElement('div');
        card.className = 'home-prod-card';
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.innerHTML =
            '<span class="hpc-badge ' + badge.cls + '">' + badge.label + '</span>' +
            '<div class="hpc-thumb-wrap">' +
                '<img src="' + escapeHtml(prod.img || 'images/Logo.png') + '" class="hpc-thumb" alt="' + escapeHtml(prod.name || 'Item') + '" onerror="this.src=\'https://placehold.co/120x120/0d1428/00f3ff?text=AZ\'">' +
            '</div>' +
            '<div class="hpc-body">' +
                '<h3 class="hpc-title">' + escapeHtml(prod.name || 'Item') + '</h3>' +
                '<div class="hpc-footer">' +
                    '<span class="hpc-price">' + escapeHtml(startPrice) + '</span>' +
                    '<span class="hpc-arrow" aria-hidden="true">' + arrowSvg + '</span>' +
                '</div>' +
            '</div>';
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
function openProductModal(prod) {
    const modal = document.getElementById('productModal');
    if (!modal) return;

    document.getElementById('modalImg').src = prod.img || 'images/Logo.png';
    document.getElementById('modalTitle').textContent = prod.name || 'Item';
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

    const syncSelectedSummary = (tier) => {
        selectedTier = tier;
        if (selectedPriceEl) selectedPriceEl.textContent = tier ? (tier.price || '---') : '---';
        if (selectedDurEl) selectedDurEl.textContent = tier ? (tier.duration || '---') : '---';
    };

    if (tiersList.length === 0) {
        tiersContainer.innerHTML = '<p style="grid-column: 1 / -1; color: var(--accent-red); font-size: 0.84rem; padding: 10px 0;">No plans</p>';
        syncSelectedSummary(null);
    } else {
        tiersList.forEach((tier, index) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'plan-chip' + (index === 0 ? ' selected' : '');
            if (index === 0) syncSelectedSummary(tier);

            chip.innerHTML =
                '<span class="plan-chip-dur">' + escapeHtml(tier.duration || 'Plan') + '</span>' +
                '<span class="plan-chip-pri">' + escapeHtml(tier.price || '') + '</span>';

            chip.addEventListener('click', () => {
                tiersContainer.querySelectorAll('.plan-chip').forEach((c) => c.classList.remove('selected'));
                chip.classList.add('selected');
                syncSelectedSummary(tier);
            });

            tiersContainer.appendChild(chip);
        });
    }

    const btnOpenBuySheet = document.getElementById('btnOpenBuySheet');
    const btnCloseBuySheet = document.getElementById('btnCloseBuySheet');

    if (btnOpenBuySheet && buySheet) {
        btnOpenBuySheet.onclick = () => {
            if (!selectedTier) return showCustomAlert('Select a plan');
            const stTitle = document.getElementById('buySheetTitle');
            const stPlan = document.getElementById('buySheetPlan');
            const stPrice = document.getElementById('buySheetPrice');
            if (stTitle) stTitle.textContent = prod.name || 'Item';
            if (stPlan) stPlan.textContent = selectedTier.duration || 'Plan';
            if (stPrice) stPrice.textContent = selectedTier.price || '---';
            buySheet.classList.remove('hidden');
        };
    }

    if (btnCloseBuySheet && buySheet) {
        btnCloseBuySheet.onclick = () => buySheet.classList.add('hidden');
        buySheet.onclick = (e) => {
            if (e.target === buySheet) buySheet.classList.add('hidden');
        };
    }

    document.getElementById('btnBuyWhatsApp').onclick = () => {
        if (!selectedTier) return showCustomAlert('Select a plan');
        const productName = (prod.name || '').trim();
        const tierDuration = (selectedTier.duration || '').trim();
        const tierPrice = (selectedTier.price || '').trim();

        const messageText = 'Hello AZ Carrom Store! I want to buy *' + productName + '* for *' + tierDuration + '*. Price: *' + tierPrice + '*.';
        const encodedMessage = encodeURIComponent(messageText);
        const cleanPhone = (storeSettings.whatsapp || "").toString().trim().replace(/[^0-9]/g, '');
        window.open('https://api.whatsapp.com/send?phone=' + cleanPhone + '&text=' + encodedMessage, '_blank');
    };

    document.getElementById('btnBuyTelegram').onclick = () => {
        if (!selectedTier) return showCustomAlert('Select a plan');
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
                <p style="color: var(--text-muted); font-size: 0.85rem;">New trial keys and VIP drops will appear here shortly.</p>
            </div>
        `;
        return;
    }

    giveaways.forEach(give => {
        const newBadgeMarkup = isItemNew(give.createdAt) ? `<span class="new-badge">NEW 🔥</span>` : '';
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel';
        div.innerHTML = `
            ${give.img ? `<img src="${give.img}" class="tg-img" alt="Giveaway">` : ''}
            <div class="tg-content">
                <h3 class="tg-title">${escapeHtml(give.title)}${newBadgeMarkup}</h3>
                <div class="tg-desc">${escapeHtml(give.desc)}</div>
                <a href="${give.link}" target="_blank" rel="noopener noreferrer" class="cyber-btn tg-btn" style="background: var(--accent-emerald); color: #fff; border: none;">Claim Drop</a>
            </div>
        `;
        list.appendChild(div);
    });
}

// =========================================================================
// SETTINGS & DUAL-MODE SUPER ADMIN CONSOLE LOGIC
// =========================================================================
function initSettingsAndAdminPage() {
    const loginError = document.getElementById('loginError');
    const googleSignInBtn = document.getElementById('googleSignInBtn');
    const userLogoutBtn = document.getElementById('userLogoutBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const btnCopyProfileRef = document.getElementById('btnCopyProfileRef');

    if (googleSignInBtn) {
        googleSignInBtn.addEventListener('click', async () => {
            if (loginError) loginError.classList.add('hidden');
            try {
                await signInWithPopup(auth, new GoogleAuthProvider());
            } catch (error) {
                console.error("Google Sign-In Error:", error);
                if (loginError) {
                    loginError.textContent = `Login Error (${error.code || 'Auth'}): ${error.message}`;
                    loginError.classList.remove('hidden');
                }
            }
        });
    }

    const handleSignOut = async () => {
        try {
            await signOut(auth);
        } catch (err) {
            console.error("Error signing out:", err);
        }
    };

    if (userLogoutBtn) userLogoutBtn.addEventListener('click', handleSignOut);
    if (logoutBtn) logoutBtn.addEventListener('click', handleSignOut);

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

    const tabs = [
        { btn: document.getElementById('tabProducts'), sec: document.getElementById('sectionProducts') },
        { btn: document.getElementById('tabGiveaways'), sec: document.getElementById('sectionGiveaways') },
        { btn: document.getElementById('tabRewards'), sec: document.getElementById('sectionRewards') },
        { btn: document.getElementById('tabSettings'), sec: document.getElementById('sectionSettings') },
        { btn: document.getElementById('tabSocials'), sec: document.getElementById('sectionSocials') } 
    ];

    tabs.forEach(tab => {
        if (!tab.btn || !tab.sec) return;
        tab.btn.addEventListener('click', () => {
            tabs.forEach(t => { 
                if (t.btn) t.btn.classList.remove('active'); 
                if (t.sec) t.sec.classList.add('hidden'); 
            });
            tab.btn.classList.add('active'); 
            tab.sec.classList.remove('hidden');
        });
    });

    setupProductForm();
    setupGiveawayForm();
    setupRewardsAndAdForm();
    setupSettingsForm();
    setupBackupAndRestore();
    setupSocialForm(); 
}

function renderAdminData() {
    if (!isSuperAdmin()) return;
    renderAdminProducts();
    renderAdminGiveaways();
    renderAdminRewards();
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
    if (!list) return;
    list.innerHTML = '';

    rewards.forEach(rew => {
        const newBadgeMarkup = isItemNew(rew.createdAt) ? `<span class="new-badge">NEW 🔥</span>` : '';
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel';
        div.innerHTML = `
            ${rew.img ? `<img src="${escapeHtml(rew.img)}" class="tg-img reward-banner-img" alt="Reward">` : ''}
            <div class="tg-content">
                <div class="reward-top-meta">
                    <span class="reward-cost-pill">💎 ${Number(rew.pointsCost) || 50} Points Target</span>
                    <span class="reward-status-tag">🎬 +${Number(rew.adPoints || storeSettings.adPoints) || 10} Pts / 15s Ad</span>
                </div>
                <h3 class="tg-title">${escapeHtml(rew.title)}${newBadgeMarkup}</h3>
                <div class="tg-desc">${escapeHtml(rew.desc)}</div>
                <div class="admin-list-actions" style="margin-top: 12px;">
                    <button onclick="editReward('${rew.id}')" class="cyber-btn small-btn">Edit</button>
                    <button onclick="deleteReward('${rew.id}')" class="cyber-btn small-btn" style="color: var(--accent-red); border-color: rgba(239, 68, 68, 0.3);">Delete</button>
                </div>
            </div>
        `;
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

    document.getElementById('rewardFormTitle').textContent = "Edit Earn Reward & Ad Post";
    document.getElementById('rewSubmitBtn').textContent = "Update Earn Reward";
    updateAdRotationCountUI();
    document.getElementById('rewCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    document.getElementById('rewardFormTitle').textContent = "Upload New Earn Reward & Ad Post";
    document.getElementById('rewSubmitBtn').textContent = "Publish Earn Reward";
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
                giveaways,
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
                    btnImport.textContent = "📤 Restore Database from Backup";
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
    
    socialLinks.forEach(soc => {
        const div = document.createElement('div');
        div.className = 'product-item glass-panel'; 
        div.innerHTML = `
            <img src="${soc.img || 'images/Logo.png'}" class="product-icon" alt="Icon" onerror="this.src='https://placehold.co/80x80/0f1526/00f3ff?text=AZ'">
            <div class="product-info">
                <h3 class="product-title" style="font-size: 0.88rem;">${escapeHtml(soc.url)}</h3>
                <div class="admin-list-actions">
                    <button onclick="editSocialLink('${soc.id}')" class="cyber-btn small-btn">Edit</button>
                    <button onclick="deleteSocialLink('${soc.id}')" class="cyber-btn small-btn" style="color: var(--accent-red); border-color: rgba(239, 68, 68, 0.3);">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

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
    
    document.getElementById('socialFormTitle').textContent = "Edit Social Link";
    document.getElementById('socSubmitBtn').textContent = "Update Link";
    document.getElementById('socCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    document.getElementById('socialFormTitle').textContent = "Add New Social Link";
    document.getElementById('socSubmitBtn').textContent = "Save Social Link";
    document.getElementById('socCancelBtn').classList.add('hidden');
}

// ================= ADMIN: PRODUCTS TAB =================
function renderAdminProducts() {
    const list = document.getElementById('adminProductList');
    if (!list) return;
    if (productsLoadError) {
        const code = escapeHtml(productsLoadError.code || "unknown");
        list.innerHTML = `<p class="error-msg" role="alert">Products could not be loaded (${code}). Check Firestore read permissions and the Firebase connection.</p>`;
        return;
    }
    list.innerHTML = '';
    
    products.forEach(prod => {
        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        const tierCount = prod.tiers ? prod.tiers.length : 0;
        const newBadgeMarkup = isItemNew(prod.createdAt) ? `<span class="new-badge">NEW 🔥</span>` : '';
        
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon" alt="Product" onerror="this.src='https://placehold.co/80x80/0f1526/00f3ff?text=AZ'">
            <div class="product-info">
                <h3 class="product-title">${escapeHtml(prod.name)}${newBadgeMarkup}</h3>
                <p class="product-status" style="color: var(--text-muted); font-size: 0.8rem;">${tierCount} Pricing Tiers configured</p>
                <div class="admin-list-actions">
                    <button onclick="editProduct('${prod.id}')" class="cyber-btn small-btn">Edit</button>
                    <button onclick="deleteProduct('${prod.id}')" class="cyber-btn small-btn" style="color: var(--accent-red); border-color: rgba(239, 68, 68, 0.3);">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function appendAdminTierRow(dur = '', pri = '') {
    const container = document.getElementById('adminTiersContainer');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'tier-row';
    row.innerHTML = `
        <input type="text" class="cyber-input admin-tier-dur" placeholder="Duration (e.g. 7 Days)" value="${escapeHtml(dur)}" required>
        <input type="text" class="cyber-input admin-tier-pri" placeholder="Price (e.g. $10)" value="${escapeHtml(pri)}" required>
        <button type="button" class="remove-tier-btn" onclick="this.parentElement.remove()" title="Remove tier">&times;</button>
    `;
    container.appendChild(row);
}

function setupProductForm() {
    const addTierBtn = document.getElementById('addTierBtn');
    if (addTierBtn) addTierBtn.addEventListener('click', () => appendAdminTierRow());
    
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
    const tierRows = document.querySelectorAll('#adminTiersContainer .tier-row');
    const extractedTiers = [];
    
    tierRows.forEach(row => {
        const dur = row.querySelector('.admin-tier-dur').value.trim();
        const pri = row.querySelector('.admin-tier-pri').value.trim();
        extractedTiers.push({ duration: dur, price: pri });
    });

    const prodData = {
        name: document.getElementById('prodName').value.trim(),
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
    document.getElementById('prodName').value = prod.name;
    document.getElementById('prodDesc').value = prod.desc;
    document.getElementById('productUpdateLink').value = prod.updateLink || '';
    document.getElementById('prodImageUrl').value = prod.img || '';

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    document.getElementById('adminTiersContainer').innerHTML = ''; 
    appendAdminTierRow(); 
    document.getElementById('productFormTitle').textContent = "Add New Product";
    document.getElementById('prodSubmitBtn').textContent = "Save Product";
    document.getElementById('prodCancelBtn').classList.add('hidden');
}

// ================= ADMIN: GIVEAWAYS TAB =================
function renderAdminGiveaways() {
    const list = document.getElementById('adminGiveawayList');
    if (!list) return;
    list.innerHTML = '';
    
    giveaways.forEach(give => {
        const newBadgeMarkup = isItemNew(give.createdAt) ? `<span class="new-badge">NEW 🔥</span>` : '';
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel';
        div.innerHTML = `
            ${give.img ? `<img src="${give.img}" class="tg-img" alt="Giveaway">` : ''}
            <div class="tg-content">
                <h3 class="tg-title">${escapeHtml(give.title)}${newBadgeMarkup}</h3>
                <div class="tg-desc">${escapeHtml(give.desc)}</div>
                <div class="admin-list-actions" style="margin-top: 12px;">
                    <button onclick="editGiveaway('${give.id}')" class="cyber-btn small-btn">Edit</button>
                    <button onclick="deleteGiveaway('${give.id}')" class="cyber-btn small-btn" style="color: var(--accent-red); border-color: rgba(239, 68, 68, 0.3);">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function setupGiveawayForm() {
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
    document.getElementById('giveDesc').value = give.desc;
    document.getElementById('giveLink').value = give.link;
    document.getElementById('giveImageUrl').value = give.img || '';
    
    document.getElementById('giveawayFormTitle').textContent = "Edit Post";
    document.getElementById('giveSubmitBtn').textContent = "Update Drop";
    document.getElementById('giveCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    document.getElementById('giveawayFormTitle').textContent = "Create New Giveaway Drop";
    document.getElementById('giveSubmitBtn').textContent = "Publish Giveaway Drop";
    document.getElementById('giveCancelBtn').classList.add('hidden');
}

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

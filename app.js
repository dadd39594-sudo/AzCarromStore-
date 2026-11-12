// =========================================================================
// 🔴 FIREBASE CONFIGURATION (v9.23.0 Modular SDK)
// =========================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { 
    getFirestore, 
    collection, 
    doc, 
    setDoc, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    onSnapshot 
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { 
    getAuth, 
    GoogleAuthProvider, 
    signInWithPopup, 
    onAuthStateChanged, 
    signOut, 
    deleteUser 
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";

// Strict Owner Email Whitelist
const ALLOWED_ADMIN_EMAIL = "dadd39594@gmail.com";

// Read from window.__ENV__ first, with fallback strings
const env = window.__ENV__ || {};
const firebaseConfig = {
    apiKey: env.FIREBASE_API_KEY || "PASTE_YOUR_REAL_API_KEY_HERE",
    authDomain: env.FIREBASE_AUTH_DOMAIN || "az-carrom-store.firebaseapp.com",
    projectId: env.FIREBASE_PROJECT_ID || "az-carrom-store",
    storageBucket: env.FIREBASE_STORAGE_BUCKET || "az-carrom-store.appspot.com",
    messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID || "PASTE_YOUR_REAL_SENDER_ID_HERE",
    appId: env.FIREBASE_APP_ID || "PASTE_YOUR_REAL_APP_ID_HERE"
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
    telegram: "@AZCarromAdmin"
};
let products = [];
let giveaways = [];
let socialLinks = [];

// Search Filter & Loading Flags
let currentSearchQuery = "";
let isProductsLoaded = false;
let isGiveawaysLoaded = false;

// Track notified item IDs in current session so we don't spam system notifications
const notifiedItemIds = new Set();
const FORTY_EIGHT_HOURS_MS = 172800000; // 48 hours in milliseconds

// =========================================================================
// 0. ANTI-INSPECT & CODE PROTECTION SHIELD
// =========================================================================
function initSecurityShield() {
    // 1. Disable Right-Click Context Menu
    document.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        return false;
    });

    // 2. Block DevTools & Source Inspection Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
        const key = (e.key || '').toUpperCase();
        const isCtrlOrCmd = e.ctrlKey || e.metaKey;

        // Block F12
        if (e.key === 'F12' || e.keyCode === 123) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        }

        // Block Ctrl+Shift+I (Inspect), Ctrl+Shift+J (Console), Ctrl+Shift+C (Element Inspector)
        if (isCtrlOrCmd && e.shiftKey && (key === 'I' || key === 'J' || key === 'C')) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        }

        // Block Ctrl+U (View Source) and Ctrl+S (Save Page)
        if (isCtrlOrCmd && (key === 'U' || key === 'S')) {
            e.preventDefault();
            e.stopPropagation();
            return false;
        }
    });
}

// =========================================================================
// 1. TELEGRAM USERNAME PARSER
// =========================================================================
function extractTelegramUsername(rawInput) {
    if (!rawInput) return "AZCarromAdmin";
    let input = rawInput.trim();
    
    // Strip trailing slashes or queries
    input = input.split('?')[0].replace(/\/+$/, '');
    
    // Check if input is a URL format
    const urlMatch = input.match(/(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]+)/i);
    if (urlMatch && urlMatch[1]) {
        return urlMatch[1];
    }
    
    // Remove leading @ or / if passed as handle
    const cleanUsername = input.replace(/^[@/]+/, '').trim();
    return cleanUsername || "AZCarromAdmin";
}

// =========================================================================
// 2. SKELETON LOADERS (Home Products & Giveaway Drops)
// =========================================================================
function renderSkeleton(count = 4) {
    const list = document.getElementById('productList');
    if (!list) return;

    list.innerHTML = '';
    for (let i = 0; i < count; i++) {
        const div = document.createElement('div');
        div.className = 'product-item glass-panel skeleton-card';
        div.innerHTML = `
            <div class="skeleton product-icon skeleton-icon"></div>
            <div class="product-info">
                <div class="skeleton skeleton-title"></div>
                <div class="skeleton skeleton-status"></div>
            </div>
        `;
        list.appendChild(div);
    }
}

function renderGiveawaySkeleton(count = 2) {
    const list = document.getElementById('giveawayList');
    if (!list) return;

    list.innerHTML = '';
    for (let i = 0; i < count; i++) {
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel skeleton-card';
        div.innerHTML = `
            <div class="skeleton skeleton-tg-img"></div>
            <div class="tg-content">
                <div class="skeleton skeleton-tg-title"></div>
                <div class="skeleton skeleton-tg-desc"></div>
                <div class="skeleton skeleton-tg-desc" style="width: 70%; margin-bottom: 16px;"></div>
                <div class="skeleton skeleton-tg-btn"></div>
            </div>
        `;
        list.appendChild(div);
    }
}

// =========================================================================
// 3. HISTORY API MODAL CLOSE & HARDWARE BACK BUTTON HANDLER
// =========================================================================
function closeProductModal(isFromPopState = false) {
    const modal = document.getElementById('productModal');
    if (!modal || modal.classList.contains('hidden')) return;

    // Hide modal
    modal.classList.add('hidden');

    // If close action came from UI (Close button or backdrop click),
    // pop the state from history to keep history clean and avoid extra back presses
    if (!isFromPopState && window.location.hash === '#modal_open') {
        history.back();
    }
}

// Listen to History popstate event (Hardware Back button on Android/iOS/Browsers)
window.addEventListener('popstate', () => {
    const modal = document.getElementById('productModal');
    if (modal && !modal.classList.contains('hidden')) {
        // User pressed the back button: ONLY close the modal without navigating away
        closeProductModal(true);
    }
});

// =========================================================================
// 4. REAL-TIME PUSH NOTIFICATIONS, HEADER BELL & "NEW" BADGE HELPERS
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

        // Request Web Notification permission if not granted yet
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
        }

        // Mark all current notifications as seen
        localStorage.setItem('az_last_seen_time', String(Date.now()));
        if (badge) {
            badge.textContent = '0';
            badge.classList.add('hidden');
        }
    });

    // Close notification dropdown when clicking outside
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

    // Combine products and giveaways into a unified feed sorted newest first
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
        }))
    ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    // Count items newer than az_last_seen_time
    const unseenItems = combinedItems.filter(item => item.createdAt > lastSeenTime);

    // 1. Update Unread Counter Badge
    if (badge) {
        if (unseenItems.length > 0) {
            badge.textContent = unseenItems.length > 99 ? '99+' : String(unseenItems.length);
            badge.classList.remove('hidden');
        } else {
            badge.textContent = '0';
            badge.classList.add('hidden');
        }
    }

    // 2. Trigger Browser System Notification for newly arrived unseen items if permission granted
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
                    console.warn("System notification blocked or unsupported in this context:", err);
                }
            }
        });
    }

    // 3. Render Frosted-Glass Dropdown List (top 8 recent items)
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
    // 1. Listen to Store Settings
    onSnapshot(doc(db, "settings", "global"), (docSnap) => {
        if (docSnap.exists()) {
            storeSettings = { ...storeSettings, ...docSnap.data() };
        } else {
            if (!auth.currentUser || !auth.currentUser.email || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;
            setDoc(doc(db, "settings", "global"), storeSettings).catch(e => console.error(e));
        }
        
        // Update Admin UI immediately if inputs exist
        if (document.getElementById('setWhatsapp')) {
            document.getElementById('setWhatsapp').value = storeSettings.whatsapp || '';
        }
        if (document.getElementById('setTelegram')) {
            document.getElementById('setTelegram').value = storeSettings.telegram || '';
        }
    }, (error) => console.error("Error fetching settings snapshot:", error));

    // 2. Listen to Products
    onSnapshot(collection(db, "products"), (snapshot) => {
        isProductsLoaded = true;
        const loaded = [];
        snapshot.forEach(document => {
            loaded.push({ id: document.id, ...document.data() });
        });
        
        products = loaded;
        
        // Instantly render UI if containers exist on current page
        if (document.getElementById('productList')) {
            renderProductsHome();
        }
        if (document.getElementById('adminProductList')) {
            renderAdminProducts();
        }
        evaluateNotificationsAndFeed();
    }, (error) => {
        console.error("Error fetching products snapshot:", error);
        isProductsLoaded = true;
        if (document.getElementById('productList')) {
            renderProductsHome();
        }
    });

    // 3. Listen to Giveaways
    onSnapshot(collection(db, "giveaways"), (snapshot) => {
        isGiveawaysLoaded = true;
        const loaded = [];
        snapshot.forEach(document => {
            loaded.push({ id: document.id, ...document.data() });
        });
        giveaways = loaded;
        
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

    // 4. Listen to Social Links
    onSnapshot(collection(db, "socials"), (snapshot) => {
        socialLinks = [];
        snapshot.forEach(document => {
            socialLinks.push({ id: document.id, ...document.data() });
        });
        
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
    // Activate Anti-Inspect & Code Protection Shield across all pages
    initSecurityShield();

    // Clean hash on initial load if no modal is active
    if (window.location.hash === '#modal_open') {
        history.replaceState(null, null, window.location.pathname);
    }

    // 1. Initial Skeleton Display on Home Page & Giveaway Page
    if (document.getElementById('productList') && !isProductsLoaded) {
        renderSkeleton(4);
    }
    if (document.getElementById('giveawayList') && !document.getElementById('giveawayForm') && !isGiveawaysLoaded) {
        renderGiveawaySkeleton(2);
    }

    // 2. Setup Header Notification Bell
    setupNotificationBell();

    // 3. Minimalist Search Bar Live Filter Listener
    const searchInput = document.getElementById('productSearch');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            currentSearchQuery = e.target.value || "";
            renderProductsHome();
        });
    }

    // Start Real-Time Listeners
    loadDataFromFirestore();

    // Setup modal dismiss events
    if (document.getElementById('productList')) {
        const closeBtn = document.getElementById('closeModal');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                closeProductModal(false);
            });
        }

        // Close modal when clicking outside modal-content
        const modal = document.getElementById('productModal');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    closeProductModal(false);
                }
            });
        }

        // Close modal with Escape key
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeProductModal(false);
            }
        });
    }

    if (document.getElementById('adminForm')) {
        initAdminPanel();
    }
});

// =========================================================================
// RENDER FLOATING SOCIAL LINKS (Minimalist Bento Icons)
// =========================================================================
function renderFloatingSocials() {
    const container = document.getElementById('floatingSocialsContainer');
    if (!container) return; 
    
    container.innerHTML = '';
    
    socialLinks.forEach(link => {
        const a = document.createElement('a');
        a.href = link.url;
        a.className = 'social-icon glass-panel';
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.innerHTML = `<img src="${link.img || 'images/Logo.png'}" alt="Social Icon" onerror="this.src='https://placehold.co/44x44/0f1526/00f3ff?text=AZ'">`;
        container.appendChild(a);
    });
}

// =========================================================================
// HOME PAGE - RENDER PRODUCTS (BENTO GRID WITH LIVE SEARCH & "NEW" BADGE)
// =========================================================================
function renderProductsHome() {
    const list = document.getElementById('productList');
    if (!list) return;

    // Filter products array as user types without reloading page
    const query = currentSearchQuery.trim().toLowerCase();
    const filteredProducts = query 
        ? products.filter(p => {
            const nameMatch = p.name && p.name.toLowerCase().includes(query);
            const descMatch = p.desc && p.desc.toLowerCase().includes(query);
            return nameMatch || descMatch;
        })
        : products;

    list.innerHTML = '';

    // Empty state when search produces no results or store is empty
    if (filteredProducts.length === 0) {
        if (query) {
            list.innerHTML = `
                <div class="glass-panel" style="grid-column: 1 / -1; padding: 40px 20px; text-align: center; border-radius: 14px;">
                    <p style="color: var(--title-accent); font-weight: 600; font-size: 1rem; margin-bottom: 4px;">No Products Found</p>
                    <p style="color: var(--text-muted); font-size: 0.85rem;">No results matching "${escapeHtml(query)}". Try another keyword.</p>
                </div>
            `;
        } else {
            list.innerHTML = `
                <div class="glass-panel" style="grid-column: 1 / -1; padding: 40px 20px; text-align: center; border-radius: 14px;">
                    <p style="color: var(--title-accent); font-weight: 600; font-size: 1rem; margin-bottom: 4px;">No Products Available Yet</p>
                    <p style="color: var(--text-muted); font-size: 0.85rem;">Add products in the Admin Dashboard to start selling.</p>
                </div>
            `;
        }
        return;
    }
    
    filteredProducts.forEach(prod => {
        const displayPrice = prod.tiers && prod.tiers.length > 0 ? `Starts at ${prod.tiers[0].price}` : 'Check Pricing';
        const newBadgeMarkup = isItemNew(prod.createdAt) ? `<span class="new-badge">NEW 🔥</span>` : '';

        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon" alt="${escapeHtml(prod.name || 'Product')}" onerror="this.src='https://placehold.co/80x80/0f1526/00f3ff?text=AZ'">
            <div class="product-info">
                <h3 class="product-title">${escapeHtml(prod.name || '')}${newBadgeMarkup}</h3>
                <p class="product-status">${escapeHtml(displayPrice)}</p>
            </div>
        `;
        div.addEventListener('click', () => openProductModal(prod));
        list.appendChild(div);
    });
}

// Utility helper to safely escape strings for HTML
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
    document.getElementById('modalTitle').innerHTML = `${escapeHtml(prod.name || '')}${isItemNew(prod.createdAt) ? `<span class="new-badge">NEW 🔥</span>` : ''}`;
    document.getElementById('modalDesc').textContent = prod.desc;

    const tiersContainer = document.getElementById('modalTiersContainer');
    tiersContainer.innerHTML = '';
    
    let selectedTier = null;
    const tiersList = prod.tiers || [];

    if (tiersList.length === 0) {
        tiersContainer.innerHTML = `<p style="color: var(--accent-red); font-size: 0.85rem; padding: 10px 0;">No pricing tiers available for this product.</p>`;
    } else {
        tiersList.forEach((tier, index) => {
            const label = document.createElement('label');
            label.className = `tier-label ${index === 0 ? 'selected' : ''}`;
            if (index === 0) selectedTier = tier;

            label.innerHTML = `
                <input type="radio" name="modal_tier" value="${index}" ${index === 0 ? 'checked' : ''}>
                <span class="tier-dur-text">${escapeHtml(tier.duration)}</span>
                <span class="tier-pri-text">${escapeHtml(tier.price)}</span>
            `;
            
            label.addEventListener('click', () => {
                document.querySelectorAll('.tier-label').forEach(l => l.classList.remove('selected'));
                label.classList.add('selected');
                selectedTier = tier;
            });

            tiersContainer.appendChild(label);
        });
    }

    // --- WHATSAPP & TELEGRAM AUTO-TEXT CHECKOUT ---
    
    // 1. WhatsApp Checkout
    document.getElementById('btnBuyWhatsApp').onclick = () => {
        if (!selectedTier) return alert('Please select a pricing tier!');
        
        const productName = (prod.name || '').trim();
        const tierDuration = (selectedTier.duration || '').trim();
        const tierPrice = (selectedTier.price || '').trim();
        
        const messageText = `Hello AZ Carrom Store! I want to buy *${productName}* for *${tierDuration}*. Listed Price: *${tierPrice}*.`;
        const encodedMessage = encodeURIComponent(messageText);
        
        const cleanPhone = (storeSettings.whatsapp || "").toString().trim().replace(/[^0-9]/g, '');
        const whatsappUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedMessage}`;
        window.open(whatsappUrl, '_blank');
    };

    // 2. Telegram Checkout
    document.getElementById('btnBuyTelegram').onclick = () => {
        if (!selectedTier) return alert('Please select a pricing tier!');
        
        const productName = (prod.name || '').trim();
        const tierDuration = (selectedTier.duration || '').trim();
        const tierPrice = (selectedTier.price || '').trim();
        
        const messageText = `Hello AZ Carrom Store! I want to buy *${productName}* for *${tierDuration}*. Listed Price: *${tierPrice}*.`;
        const encodedMessage = encodeURIComponent(messageText);
        
        const extractedUsername = extractTelegramUsername(storeSettings.telegram);
        const telegramUrl = `https://t.me/${extractedUsername}?text=${encodedMessage}`;
        window.open(telegramUrl, '_blank');
    };

    // Dynamic Download / Update button logic
    const btnDownloadUpdate = document.getElementById('btnDownloadUpdate');
    if (btnDownloadUpdate) {
        if (prod.updateLink && prod.updateLink.trim() !== '') {
            btnDownloadUpdate.style.display = 'flex';
            btnDownloadUpdate.onclick = () => window.open(prod.updateLink, '_blank');
        } else {
            btnDownloadUpdate.style.display = 'none';
        }
    }

    // Show modal
    modal.classList.remove('hidden');

    // History API: Push state so mobile back button only closes the modal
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
// ADMIN PANEL LOGIC (Strict Google Authentication + Backup & Restore)
// =========================================================================
function initAdminPanel() {
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = document.getElementById('adminDashboard');
    const loginError = document.getElementById('loginError');
    const googleSignInBtn = document.getElementById('googleSignInBtn');
    if (!loginSection || !dashboardSection) return;
    
    // Listen to Firebase Auth session state and enforce strict owner email check
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            if (user.email && user.email.toLowerCase() === ALLOWED_ADMIN_EMAIL.toLowerCase()) {
                loginSection.classList.add('hidden');
                dashboardSection.classList.remove('hidden');
                if (loginError) loginError.classList.add('hidden');
                renderAdminData();
            } else {
                // Unauthorized Google account: delete user record and sign out immediately
                await deleteUser(user).catch(() => {});
                await signOut(auth);
                dashboardSection.classList.add('hidden');
                loginSection.classList.remove('hidden');
                if (loginError) {
                    loginError.textContent = "Access Denied: Only the authorized owner Gmail can access this console.";
                    loginError.classList.remove('hidden');
                }
            }
        } else {
            dashboardSection.classList.add('hidden');
            loginSection.classList.remove('hidden');
        }
    });

    // Sign in with Google Popup when #googleSignInBtn is clicked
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

    // Prevent default submit on #adminForm if triggered
    const adminForm = document.getElementById('adminForm');
    if (adminForm) {
        adminForm.addEventListener('submit', (e) => e.preventDefault());
    }

    // Logout via Firebase signOut(auth)
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await signOut(auth);
            } catch (error) {
                console.error("Error signing out:", error);
            }
        });
    }

    const tabs = [
        { btn: document.getElementById('tabProducts'), sec: document.getElementById('sectionProducts') },
        { btn: document.getElementById('tabGiveaways'), sec: document.getElementById('sectionGiveaways') },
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
    setupSettingsForm();
    setupBackupAndRestore();
    setupSocialForm(); 
}

function renderAdminData() {
    renderAdminProducts();
    renderAdminGiveaways();
    renderAdminSocials(); 
    
    if (document.getElementById('setWhatsapp')) {
        document.getElementById('setWhatsapp').value = storeSettings.whatsapp || '';
    }
    if (document.getElementById('setTelegram')) {
        document.getElementById('setTelegram').value = storeSettings.telegram || '';
    }
}

// ================= ADMIN: CHECKOUT SETTINGS TAB =================
function setupSettingsForm() {
    const form = document.getElementById('settingsForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;
        
        const newSettings = {
            whatsapp: document.getElementById('setWhatsapp').value,
            telegram: document.getElementById('setTelegram').value
        };
        
        try {
            await setDoc(doc(db, "settings", "global"), newSettings);
            storeSettings = newSettings;
            
            const successMsg = document.getElementById('settingsSuccess');
            if (successMsg) {
                successMsg.classList.remove('hidden');
                setTimeout(() => successMsg.classList.add('hidden'), 3000);
            }
        } catch (error) {
            console.error("Error saving settings:", error);
            alert("Error saving settings. Check console.");
        }
    });
}

// ================= ADMIN: 1-CLICK DATABASE BACKUP & RESTORE =================
function setupBackupAndRestore() {
    const btnExport = document.getElementById('btnExportBackup');
    const btnImport = document.getElementById('btnImportBackup');
    const fileInput = document.getElementById('backupFileInput');
    const statusMsg = document.getElementById('backupStatusMsg');

    // 1. Export Full Backup (.json)
    if (btnExport) {
        btnExport.addEventListener('click', () => {
            if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

            const backupPayload = {
                exportedAt: Date.now(),
                storeSettings,
                products,
                giveaways,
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

    // 2. Restore Database from Backup (.json)
    if (btnImport && fileInput) {
        btnImport.addEventListener('click', async () => {
            if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

            const file = fileInput.files && fileInput.files[0];
            if (!file) {
                alert("Please select a backup .json file first!");
                return;
            }

            const reader = new FileReader();
            reader.onload = async (event) => {
                if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;
                try {
                    const backupData = JSON.parse(event.target.result);
                    btnImport.disabled = true;
                    btnImport.textContent = "⏳ Restoring Database...";

                    // Restore Settings
                    if (backupData.storeSettings && typeof backupData.storeSettings === 'object') {
                        await setDoc(doc(db, "settings", "global"), {
                            whatsapp: backupData.storeSettings.whatsapp || "919876543210",
                            telegram: backupData.storeSettings.telegram || "@AZCarromAdmin"
                        });
                    }

                    // Restore Products
                    if (Array.isArray(backupData.products)) {
                        for (const item of backupData.products) {
                            const { id, ...data } = item;
                            const payload = {
                                ...data,
                                createdAt: data.createdAt || Date.now()
                            };
                            if (id) {
                                await setDoc(doc(db, "products", String(id)), payload);
                            } else {
                                await addDoc(collection(db, "products"), payload);
                            }
                        }
                    }

                    // Restore Giveaways
                    if (Array.isArray(backupData.giveaways)) {
                        for (const item of backupData.giveaways) {
                            const { id, ...data } = item;
                            const payload = {
                                ...data,
                                createdAt: data.createdAt || Date.now()
                            };
                            if (id) {
                                await setDoc(doc(db, "giveaways", String(id)), payload);
                            } else {
                                await addDoc(collection(db, "giveaways"), payload);
                            }
                        }
                    }

                    // Restore Social Links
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
    if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

    const editId = document.getElementById('socEditId').value;
    const socData = { 
        url: document.getElementById('socUrl').value,
        img: imgUrl || ''
    };

    try {
        if (editId) {
            let existing = socialLinks.find(s => s.id === editId);
            if (existing) {
                existing.url = socData.url;
                existing.img = socData.img;
            }
            await updateDoc(doc(db, "socials", editId), socData);
        } else {
            const docRef = await addDoc(collection(db, "socials"), socData);
            socialLinks.push({ id: docRef.id, ...socData });
        }

        renderAdminSocials();
        resetSocialForm();
        renderFloatingSocials(); 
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
    if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

    if (confirm("Delete this floating social link?")) {
        try {
            await deleteDoc(doc(db, "socials", id));
            socialLinks = socialLinks.filter(s => s.id !== id);
            renderAdminSocials();
            renderFloatingSocials();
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
    
    // Ensure at least 1 default tier input row is shown on load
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
    if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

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
            // Keep existing createdAt when editing
            prodData.createdAt = (existing && existing.createdAt) ? existing.createdAt : Date.now();
            if (existing) {
                existing.name = prodData.name;
                existing.desc = prodData.desc;
                existing.updateLink = prodData.updateLink;
                existing.tiers = prodData.tiers;
                existing.img = prodData.img;
                existing.createdAt = prodData.createdAt;
            }
            await updateDoc(doc(db, "products", editId), prodData);
        } else {
            // Automatically save createdAt: Date.now() when creating a new Product
            prodData.createdAt = Date.now();
            const docRef = await addDoc(collection(db, "products"), prodData);
            products.push({ id: docRef.id, ...prodData });
        }

        renderAdminProducts();
        resetProductForm();
        if (document.getElementById('productList')) {
            renderProductsHome();
        }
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
    if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

    if (confirm("Delete this product from catalog?")) {
        try {
            await deleteDoc(doc(db, "products", id));
            products = products.filter(p => p.id !== id);
            renderAdminProducts();
            if (document.getElementById('productList')) {
                renderProductsHome();
            }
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
    if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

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
            // Keep existing createdAt when editing
            giveData.createdAt = (existing && existing.createdAt) ? existing.createdAt : Date.now();
            if (existing) {
                existing.title = giveData.title;
                existing.desc = giveData.desc;
                existing.link = giveData.link;
                existing.img = giveData.img;
                existing.createdAt = giveData.createdAt;
            }
            await updateDoc(doc(db, "giveaways", editId), giveData);
        } else {
            // Automatically save createdAt: Date.now() when creating a new Giveaway
            giveData.createdAt = Date.now();
            const docRef = await addDoc(collection(db, "giveaways"), giveData);
            giveaways.push({ id: docRef.id, ...giveData });
        }

        renderAdminGiveaways();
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
    if (!auth.currentUser || auth.currentUser.email.toLowerCase() !== ALLOWED_ADMIN_EMAIL.toLowerCase()) return;

    if (confirm("Delete this giveaway drop?")) {
        try {
            await deleteDoc(doc(db, "giveaways", id));
            giveaways = giveaways.filter(g => g.id !== id);
            renderAdminGiveaways();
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
// =========================================================================
// 🔴 FIREBASE CONFIGURATION
// =========================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getFirestore, 
    collection, 
    doc, 
    setDoc, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    onSnapshot 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDummyKey_ReplaceWithYourOwnIfChanged",
    authDomain: "az-carrom-store.firebaseapp.com",
    projectId: "az-carrom-store",
    storageBucket: "az-carrom-store.appspot.com",
    messagingSenderId: "123456789",
    appId: "1:123456789:web:abcdef"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// =========================================================================
// 🔴 CONSTANTS & HARDCODED CREDENTIALS
// =========================================================================
const ADMIN_PASSWORD = "AZDAS_YTGMAIL_PASSWORD";

// Default Store Data State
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
// 2. SKELETON LOADER GENERATOR (High-Contrast Frosted Pulse)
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
// FIREBASE: FETCH DATA (READ VIA REAL-TIME SNAPSHOTS)
// =========================================================================
function loadDataFromFirestore() {
    // 1. Listen to Store Settings
    onSnapshot(doc(db, "settings", "global"), (docSnap) => {
        if (docSnap.exists()) {
            storeSettings = { ...storeSettings, ...docSnap.data() };
        } else {
            // Create default if empty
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
    }, (error) => {
        console.error("Error fetching products snapshot:", error);
        isProductsLoaded = true;
        if (document.getElementById('productList')) {
            renderProductsHome();
        }
    });

    // 3. Listen to Giveaways
    onSnapshot(collection(db, "giveaways"), (snapshot) => {
        giveaways = [];
        snapshot.forEach(document => {
            giveaways.push({ id: document.id, ...document.data() });
        });
        
        if (document.getElementById('giveawayList') && !document.getElementById('giveawayForm')) {
            renderGiveawaysUser();
        }
        if (document.getElementById('adminGiveawayList')) {
            renderAdminGiveaways();
        }
    }, (error) => console.error("Error fetching giveaways snapshot:", error));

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
    
    // Clean hash on initial load if no modal is active
    if (window.location.hash === '#modal_open') {
        history.replaceState(null, null, window.location.pathname);
    }

    // 1. Initial Skeleton Display on Home Page
    if (document.getElementById('productList') && !isProductsLoaded) {
        renderSkeleton(4);
    }

    // 2. Minimalist Search Bar Live Filter Listener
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
        a.innerHTML = `<img src="${link.img || 'images/Logo.png'}" alt="Social Icon">`;
        container.appendChild(a);
    });
}

// =========================================================================
// HOME PAGE - RENDER PRODUCTS (BENTO GRID WITH LIVE SEARCH FILTER)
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

        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon" alt="${escapeHtml(prod.name || 'Product')}">
            <div class="product-info">
                <h3 class="product-title">${escapeHtml(prod.name || '')}</h3>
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
    document.getElementById('modalTitle').textContent = prod.name;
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
    
    // 1. WhatsApp Checkout:
    // Format strictly without internal spaces inside asterisks: *${productName}*, *${tierDuration}*, *${tierPrice}*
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

    // 2. Telegram Checkout:
    // Extract clean username and route to https://t.me/${extractedUsername}?text=${encodedMessage}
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
// GIVEAWAY PAGE (Clean Bento Card Layout)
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
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel';
        div.innerHTML = `
            ${give.img ? `<img src="${give.img}" class="tg-img" alt="Giveaway">` : ''}
            <div class="tg-content">
                <h3 class="tg-title">${escapeHtml(give.title)}</h3>
                <div class="tg-desc">${escapeHtml(give.desc)}</div>
                <a href="${give.link}" target="_blank" rel="noopener noreferrer" class="cyber-btn tg-btn" style="background: var(--accent-emerald); color: #fff; border: none;">Claim Drop</a>
            </div>
        `;
        list.appendChild(div);
    });
}

// =========================================================================
// ADMIN PANEL LOGIC (Login preserved with ADMIN_PASSWORD)
// =========================================================================
function initAdminPanel() {
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = document.getElementById('adminDashboard');
    if (!loginSection || !dashboardSection) return;
    
    if (sessionStorage.getItem('az_admin_logged_in') === 'true') {
        loginSection.classList.add('hidden');
        dashboardSection.classList.remove('hidden');
        renderAdminData();
    }

    document.getElementById('adminForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const pass = document.getElementById('adminPass').value;
        if (pass === ADMIN_PASSWORD) {
            sessionStorage.setItem('az_admin_logged_in', 'true');
            document.getElementById('adminPass').value = '';
            document.getElementById('loginError').classList.add('hidden');
            loginSection.classList.add('hidden');
            dashboardSection.classList.remove('hidden');
            renderAdminData();
        } else {
            document.getElementById('loginError').classList.remove('hidden');
        }
    });

    document.getElementById('logoutBtn').addEventListener('click', () => {
        sessionStorage.removeItem('az_admin_logged_in');
        dashboardSection.classList.add('hidden');
        loginSection.classList.remove('hidden');
    });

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

// ================= ADMIN: FLOATING SOCIAL LINKS =================
function renderAdminSocials() {
    const list = document.getElementById('adminSocialList');
    if (!list) return;
    list.innerHTML = '';
    
    socialLinks.forEach(soc => {
        const div = document.createElement('div');
        div.className = 'product-item glass-panel'; 
        div.innerHTML = `
            <img src="${soc.img || 'images/Logo.png'}" class="product-icon" alt="Icon">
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
        
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon" alt="Product">
            <div class="product-info">
                <h3 class="product-title">${escapeHtml(prod.name)}</h3>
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
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const imgUrl = document.getElementById('prodImageUrl').value;
        await saveProductData(imgUrl);
    });
    
    const cancelBtn = document.getElementById('prodCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', resetProductForm);
}

async function saveProductData(imgUrl) {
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
            if (existing) {
                existing.name = prodData.name;
                existing.desc = prodData.desc;
                existing.updateLink = prodData.updateLink;
                existing.tiers = prodData.tiers;
                existing.img = prodData.img;
            }
            await updateDoc(doc(db, "products", editId), prodData);
        } else {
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
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel';
        div.innerHTML = `
            ${give.img ? `<img src="${give.img}" class="tg-img" alt="Giveaway">` : ''}
            <div class="tg-content">
                <h3 class="tg-title">${escapeHtml(give.title)}</h3>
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
            if (existing) {
                existing.title = giveData.title;
                existing.desc = giveData.desc;
                existing.link = giveData.link;
                existing.img = giveData.img;
            }
            await updateDoc(doc(db, "giveaways", editId), giveData);
        } else {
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
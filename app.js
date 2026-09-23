// =========================================================================
// 🔴 SYSTEM CONSTANT
// =========================================================================
const ADMIN_PASSWORD = "AZDAS_YTGMAIL_PASSWORD"; 

// =========================================================================
// DATABASE INITIALIZATION (LocalStorage)
// =========================================================================
// 1. Store Settings (Dynamic Global Links)
let storeSettings = JSON.parse(localStorage.getItem('az_settings')) || {
    whatsapp: "1234567890",
    telegram: "https://t.me/AZCarromAdmin",
    youtube: "https://youtube.com"
};

// 2. Products (Now supports dynamic pricing arrays)
let products = JSON.parse(localStorage.getItem('az_products')) || [
    { 
        id: 1, name: 'AZ AimBot Pro', desc: '100% Accuracy, Safe & Undetected.\n- No Ban\n- Easy Setup', 
        img: 'images/Logo.png',
        tiers: [
            { duration: "1 Day", price: "$5.00" },
            { duration: "7 Days", price: "$15.00" },
            { duration: "Lifetime", price: "$50.00" }
        ]
    }
];

// 3. Giveaways
let giveaways = JSON.parse(localStorage.getItem('az_giveaways')) || [
    { id: 1, title: '🎉 FREE PREMIUM KEYS', desc: 'Join our Telegram channel now!', link: 'https://t.me/yourchannel', img: '' }
];

// Data Savers
function saveSettings() { localStorage.setItem('az_settings', JSON.stringify(storeSettings)); }
function saveProducts() { localStorage.setItem('az_products', JSON.stringify(products)); }
function saveGiveaways() { localStorage.setItem('az_giveaways', JSON.stringify(giveaways)); }

// Base64 Image Converter
function getBase64(file, callback) {
    if (!file) return callback("");
    const reader = new FileReader();
    reader.onload = () => callback(reader.result);
    reader.readAsDataURL(file);
}

// =========================================================================
// PAGE LOAD LOGIC (Executes on Every Page)
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
    
    // Inject Dynamic Social Links Globally
    applyGlobalSettings();

    // 1. HOME PAGE
    if (document.getElementById('productList')) {
        renderProductsHome();
        document.getElementById('closeModal').addEventListener('click', () => {
            document.getElementById('productModal').classList.add('hidden');
        });
    }

    // 2. GIVEAWAY PAGE
    if (document.getElementById('giveawayList') && !document.getElementById('giveawayForm')) {
        renderGiveawaysUser();
    }

    // 3. ADMIN PAGE
    if (document.getElementById('adminForm')) {
        initAdminPanel();
    }
});

// =========================================================================
// GLOBAL SETTINGS INJECTION (Social Icons)
// =========================================================================
function applyGlobalSettings() {
    const yt = document.getElementById('socialYT');
    const wa = document.getElementById('socialWA');
    const tg = document.getElementById('socialTG');
    
    // Inject links dynamically if elements exist on the current page
    if(yt) yt.href = storeSettings.youtube;
    // Format WA link correctly from number
    if(wa) wa.href = `https://wa.me/${storeSettings.whatsapp}`; 
    if(tg) tg.href = storeSettings.telegram;
}

// =========================================================================
// HOME PAGE - RENDER PRODUCTS & MODAL
// =========================================================================
function renderProductsHome() {
    const list = document.getElementById('productList');
    list.innerHTML = '';
    
    products.forEach(prod => {
        // Fallback for old data without tiers
        const displayPrice = prod.tiers && prod.tiers.length > 0 ? `Starts at ${prod.tiers[0].price}` : 'Check Pricing';

        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon" alt="Tool">
            <div class="product-info">
                <h3 class="product-title">${prod.name}</h3>
                <p class="product-status neon-text-green">${displayPrice}</p>
            </div>
        `;
        div.addEventListener('click', () => openProductModal(prod));
        list.appendChild(div);
    });
}

function openProductModal(prod) {
    const modal = document.getElementById('productModal');
    
    // Fill text
    document.getElementById('modalImg').src = prod.img || 'images/Logo.png';
    document.getElementById('modalTitle').textContent = prod.name;
    document.getElementById('modalDesc').textContent = prod.desc;

    // 🔴 Render Dynamic Pricing Tiers 🔴
    const tiersContainer = document.getElementById('modalTiersContainer');
    tiersContainer.innerHTML = '';
    
    let selectedTier = null;
    const tiersList = prod.tiers || [];

    if(tiersList.length === 0) {
        tiersContainer.innerHTML = `<p class="neon-text-red">No pricing available.</p>`;
    } else {
        tiersList.forEach((tier, index) => {
            const label = document.createElement('label');
            label.className = `tier-label ${index === 0 ? 'selected' : ''}`; // Auto-select first tier
            if(index === 0) selectedTier = tier; // Set default variable

            label.innerHTML = `
                <input type="radio" name="modal_tier" value="${index}" ${index === 0 ? 'checked' : ''}>
                <span class="tier-dur-text">${tier.duration}</span>
                <span class="tier-pri-text">${tier.price}</span>
            `;
            
            // Handle Selection Visuals and Data
            label.addEventListener('click', () => {
                document.querySelectorAll('.tier-label').forEach(l => l.classList.remove('selected'));
                label.classList.add('selected');
                selectedTier = tier;
            });

            tiersContainer.appendChild(label);
        });
    }

    // 🔴 DYNAMIC CHECKOUT BUTTONS 🔴
    document.getElementById('btnBuyTelegram').onclick = () => {
        if(!selectedTier) return alert('Please select a pricing tier!');
        // Basic redirect to TG Link (Telegram API doesn't easily support pre-filled DMs via simple URL without bots)
        window.open(storeSettings.telegram, '_blank');
    };
    
    document.getElementById('btnBuyWhatsApp').onclick = () => {
        if(!selectedTier) return alert('Please select a pricing tier!');
        // Dynamic WhatsApp Message Generation
        const textMsg = encodeURIComponent(`Hello AZ Carrom Store! I want to buy *${prod.name}* for *${selectedTier.duration}*. Listed Price: ${selectedTier.price}.`);
        window.open(`https://wa.me/${storeSettings.whatsapp}?text=${textMsg}`, '_blank');
    };

    modal.classList.remove('hidden');
}

// =========================================================================
// GIVEAWAY PAGE
// =========================================================================
function renderGiveawaysUser() {
    const list = document.getElementById('giveawayList');
    list.innerHTML = '';
    giveaways.forEach(give => {
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel neon-glow-green';
        div.innerHTML = `
            ${give.img ? `<img src="${give.img}" class="tg-img">` : ''}
            <div class="tg-content">
                <h3 class="tg-title neon-text-green">${give.title}</h3>
                <div class="tg-desc">${give.desc}</div>
                <a href="${give.link}" target="_blank" class="cyber-btn neon-border-green tg-btn">Claim Now</a>
            </div>
        `;
        list.appendChild(div);
    });
}

// =========================================================================
// ADMIN PANEL LOGIC
// =========================================================================
function initAdminPanel() {
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = document.getElementById('adminDashboard');
    
    // Auto Login check
    if (sessionStorage.getItem('az_admin_logged_in') === 'true') {
        loginSection.classList.add('hidden');
        dashboardSection.classList.remove('hidden');
        renderAdminData();
    }

    // Login Form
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

    // Logout
    document.getElementById('logoutBtn').addEventListener('click', () => {
        sessionStorage.removeItem('az_admin_logged_in');
        dashboardSection.classList.add('hidden');
        loginSection.classList.remove('hidden');
    });

    // Tabs Toggle Logic (3 Tabs)
    const tabs = [
        { btn: document.getElementById('tabProducts'), sec: document.getElementById('sectionProducts') },
        { btn: document.getElementById('tabGiveaways'), sec: document.getElementById('sectionGiveaways') },
        { btn: document.getElementById('tabSettings'), sec: document.getElementById('sectionSettings') }
    ];

    tabs.forEach(tab => {
        tab.btn.addEventListener('click', () => {
            tabs.forEach(t => { t.btn.classList.remove('active'); t.sec.classList.add('hidden'); });
            tab.btn.classList.add('active'); tab.sec.classList.remove('hidden');
        });
    });

    // Sub-Systems Init
    setupProductForm();
    setupGiveawayForm();
    setupSettingsForm();
}

function renderAdminData() {
    renderAdminProducts();
    renderAdminGiveaways();
    
    // Fill Settings Form
    document.getElementById('setWhatsapp').value = storeSettings.whatsapp;
    document.getElementById('setTelegram').value = storeSettings.telegram;
    document.getElementById('setYoutube').value = storeSettings.youtube;
}

// ================= ADMIN: SETTINGS TAB =================
function setupSettingsForm() {
    document.getElementById('settingsForm').addEventListener('submit', (e) => {
        e.preventDefault();
        storeSettings.whatsapp = document.getElementById('setWhatsapp').value;
        storeSettings.telegram = document.getElementById('setTelegram').value;
        storeSettings.youtube = document.getElementById('setYoutube').value;
        
        saveSettings();
        
        const successMsg = document.getElementById('settingsSuccess');
        successMsg.classList.remove('hidden');
        setTimeout(() => successMsg.classList.add('hidden'), 3000);
        
        // Update current page DOM immediately
        applyGlobalSettings();
    });
}

// ================= ADMIN: PRODUCTS TAB =================
function renderAdminProducts() {
    const list = document.getElementById('adminProductList');
    list.innerHTML = '';
    products.forEach(prod => {
        const tierCount = prod.tiers ? prod.tiers.length : 0;
        
        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon">
            <div class="product-info">
                <h3 class="product-title">${prod.name}</h3>
                <p class="product-status">${tierCount} Pricing Tiers setup</p>
                <div class="admin-list-actions">
                    <button onclick="editProduct(${prod.id})" class="cyber-btn small-btn neon-border-blue">Edit</button>
                    <button onclick="deleteProduct(${prod.id})" class="cyber-btn small-btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

// 🔴 ADMIN DYNAMIC TIERS LOGIC 🔴
function appendAdminTierRow(dur = '', pri = '') {
    const container = document.getElementById('adminTiersContainer');
    const row = document.createElement('div');
    row.className = 'tier-row';
    row.innerHTML = `
        <input type="text" class="cyber-input glass-panel admin-tier-dur" placeholder="Duration (e.g. 7 Days)" value="${dur}" required>
        <input type="text" class="cyber-input glass-panel admin-tier-pri" placeholder="Price (e.g. $10)" value="${pri}" required>
        <button type="button" class="remove-tier-btn" onclick="this.parentElement.remove()">&times;</button>
    `;
    container.appendChild(row);
}

function setupProductForm() {
    // Add Tier Button
    document.getElementById('addTierBtn').addEventListener('click', () => appendAdminTierRow());

    // Submit Form
    const form = document.getElementById('productForm');
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const file = document.getElementById('prodImage').files[0];
        
        if (file) {
            getBase64(file, (base64Img) => saveProductData(base64Img));
        } else {
            saveProductData(null);
        }
    });

    document.getElementById('prodCancelBtn').addEventListener('click', resetProductForm);
}

function saveProductData(newImgData) {
    const editId = document.getElementById('prodEditId').value;
    
    // Extract dynamic tiers
    const tierRows = document.querySelectorAll('#adminTiersContainer .tier-row');
    const extractedTiers = [];
    tierRows.forEach(row => {
        const dur = row.querySelector('.admin-tier-dur').value;
        const pri = row.querySelector('.admin-tier-pri').value;
        extractedTiers.push({ duration: dur, price: pri });
    });

    const prodData = {
        name: document.getElementById('prodName').value,
        desc: document.getElementById('prodDesc').value,
        tiers: extractedTiers
    };

    if (editId) {
        let existing = products.find(p => p.id == editId);
        existing.name = prodData.name;
        existing.desc = prodData.desc;
        existing.tiers = prodData.tiers;
        if (newImgData !== null) existing.img = newImgData;
    } else {
        products.push({ id: Date.now(), ...prodData, img: newImgData || '' });
    }

    saveProducts();
    renderAdminProducts();
    resetProductForm();
}

function editProduct(id) {
    const prod = products.find(p => p.id === id);
    document.getElementById('prodEditId').value = prod.id;
    document.getElementById('prodName').value = prod.name;
    document.getElementById('prodDesc').value = prod.desc;
    
    // Clear and repopulate tiers
    const tContainer = document.getElementById('adminTiersContainer');
    tContainer.innerHTML = '';
    const tiersToLoad = prod.tiers || [];
    tiersToLoad.forEach(t => appendAdminTierRow(t.duration, t.price));
    
    document.getElementById('productFormTitle').textContent = "Edit Product";
    document.getElementById('prodSubmitBtn').textContent = "Update Product";
    document.getElementById('prodCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteProduct(id) {
    if (confirm("Delete this product?")) {
        products = products.filter(p => p.id !== id);
        saveProducts();
        renderAdminProducts();
    }
}

function resetProductForm() {
    document.getElementById('productForm').reset();
    document.getElementById('prodEditId').value = '';
    document.getElementById('adminTiersContainer').innerHTML = ''; // Clear tiers
    appendAdminTierRow(); // Add one blank row by default
    document.getElementById('productFormTitle').textContent = "Add New Product";
    document.getElementById('prodSubmitBtn').textContent = "Save Product";
    document.getElementById('prodCancelBtn').classList.add('hidden');
}

// ================= ADMIN: GIVEAWAYS TAB =================
function renderAdminGiveaways() {
    const list = document.getElementById('adminGiveawayList');
    list.innerHTML = '';
    giveaways.forEach(give => {
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel neon-glow-green';
        div.innerHTML = `
            ${give.img ? `<img src="${give.img}" class="tg-img">` : ''}
            <div class="tg-content">
                <h3 class="tg-title neon-text-green">${give.title}</h3>
                <div class="admin-list-actions">
                    <button onclick="editGiveaway(${give.id})" class="cyber-btn small-btn neon-border-green">Edit</button>
                    <button onclick="deleteGiveaway(${give.id})" class="cyber-btn small-btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function setupGiveawayForm() {
    document.getElementById('giveawayForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const file = document.getElementById('giveImage').files[0];
        if (file) {
            getBase64(file, (base64Img) => saveGiveawayData(base64Img));
        } else {
            saveGiveawayData(null);
        }
    });
    document.getElementById('giveCancelBtn').addEventListener('click', resetGiveawayForm);
}

function saveGiveawayData(newImgData) {
    const editId = document.getElementById('giveEditId').value;
    const giveData = {
        title: document.getElementById('giveTitle').value,
        desc: document.getElementById('giveDesc').value,
        link: document.getElementById('giveLink').value
    };

    if (editId) {
        let existing = giveaways.find(g => g.id == editId);
        existing.title = giveData.title;
        existing.desc = giveData.desc;
        existing.link = giveData.link;
        if (newImgData !== null) existing.img = newImgData;
    } else {
        giveaways.push({ id: Date.now(), ...giveData, img: newImgData || '' });
    }

    saveGiveaways();
    renderAdminGiveaways();
    resetGiveawayForm();
}

function editGiveaway(id) {
    const give = giveaways.find(g => g.id === id);
    document.getElementById('giveEditId').value = give.id;
    document.getElementById('giveTitle').value = give.title;
    document.getElementById('giveDesc').value = give.desc;
    document.getElementById('giveLink').value = give.link;
    
    document.getElementById('giveawayFormTitle').textContent = "Edit Post";
    document.getElementById('giveSubmitBtn').textContent = "Update Post";
    document.getElementById('giveCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteGiveaway(id) {
    if (confirm("Delete this giveaway post?")) {
        giveaways = giveaways.filter(g => g.id !== id);
        saveGiveaways();
        renderAdminGiveaways();
    }
}

function resetGiveawayForm() {
    document.getElementById('giveawayForm').reset();
    document.getElementById('giveEditId').value = '';
    document.getElementById('giveawayFormTitle').textContent = "Create New Post";
    document.getElementById('giveSubmitBtn').textContent = "Publish Post";
    document.getElementById('giveCancelBtn').classList.add('hidden');
}

// Initial Admin Tiers Setup Trigger (so it shows one blank input by default)
if(document.getElementById('adminTiersContainer') && document.getElementById('adminTiersContainer').innerHTML === '') {
    appendAdminTierRow();
}

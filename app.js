// =========================================================================
// 🔴 USER CONFIGURATION - PUT YOUR CONTACT INFO HERE 🔴
// =========================================================================
const MY_TELEGRAM_USERNAME = "YourTelegramUsername"; // e.g. AZCarromAdmin
const MY_WHATSAPP_NUMBER = "1234567890"; // Include country code, no + or spaces. e.g. 919876543210
const ADMIN_PASSWORD = "AZDAS_YTGMAIL_PASSWORD"; // The exact password for Admin Panel

// =========================================================================
// DATABASE INITIALIZATION (LocalStorage)
// =========================================================================
let products = JSON.parse(localStorage.getItem('az_products')) || [
    // Dummy Data to start with
    { id: 1, name: 'AZ AimBot Pro', desc: '100% Accuracy, Safe & Undetected.\n- No Ban\n- Easy Setup', duration: '7 Days', price: '$15.00', img: 'images/Logo.png' }
];

let giveaways = JSON.parse(localStorage.getItem('az_giveaways')) || [
    // Dummy Data
    { id: 1, title: '🎉 FREE 10 PREMIUM KEYS', desc: 'Join our Telegram channel now and claim your free 1-Day VIP key for AZ Carrom!', link: 'https://t.me/yourchannel', img: '' }
];

// Helper: Save data
function saveProducts() { localStorage.setItem('az_products', JSON.stringify(products)); }
function saveGiveaways() { localStorage.setItem('az_giveaways', JSON.stringify(giveaways)); }

// Helper: Convert Image File to Base64 (Text format so we can save it in LocalStorage)
function getBase64(file, callback) {
    if (!file) return callback("");
    const reader = new FileReader();
    reader.onload = () => callback(reader.result);
    reader.readAsDataURL(file);
}

// =========================================================================
// PAGE LOAD LOGIC (Checks which page is open and runs correct code)
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
    
    // 1. HOME PAGE
    if (document.getElementById('productList')) {
        renderProductsHome();
        
        // Modal Close Button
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
// HOME PAGE - RENDER PRODUCTS
// =========================================================================
function renderProductsHome() {
    const list = document.getElementById('productList');
    list.innerHTML = '';
    
    products.forEach(prod => {
        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon" alt="Tool">
            <div class="product-info">
                <h3 class="product-title">${prod.name}</h3>
                <p class="product-status">Tap to view details...</p>
            </div>
        `;
        div.addEventListener('click', () => openProductModal(prod));
        list.appendChild(div);
    });
}

function openProductModal(prod) {
    const modal = document.getElementById('productModal');
    
    // Fill Text
    document.getElementById('modalImg').src = prod.img || 'images/Logo.png';
    document.getElementById('modalTitle').textContent = prod.name;
    document.getElementById('modalDesc').textContent = prod.desc;
    document.getElementById('modalDuration').textContent = prod.duration;
    document.getElementById('modalPrice').textContent = prod.price;

    // Checkout Buttons Setup
    const textMsg = encodeURIComponent(`Hello AZ Carrom Store! I want to buy *${prod.name}* for *${prod.duration}*. Price: ${prod.price}`);
    
    // Telegram Button
    document.getElementById('btnBuyTelegram').onclick = () => {
        window.open(`https://t.me/${MY_TELEGRAM_USERNAME}`, '_blank');
    };
    
    // WhatsApp Button
    document.getElementById('btnBuyWhatsApp').onclick = () => {
        window.open(`https://wa.me/${MY_WHATSAPP_NUMBER}?text=${textMsg}`, '_blank');
    };

    modal.classList.remove('hidden');
}

// =========================================================================
// GIVEAWAY PAGE - RENDER POSTS
// =========================================================================
function renderGiveawaysUser() {
    const list = document.getElementById('giveawayList');
    list.innerHTML = '';

    giveaways.forEach(give => {
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel neon-glow-green';
        
        let imgHtml = give.img ? `<img src="${give.img}" class="tg-img" alt="Giveaway Image">` : '';
        
        div.innerHTML = `
            ${imgHtml}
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
// ADMIN PANEL LOGIC (LOGIN, TABS, CRUD)
// =========================================================================
function initAdminPanel() {
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = document.getElementById('adminDashboard');
    
    // Check if session exists
    if (sessionStorage.getItem('az_admin_logged_in') === 'true') {
        loginSection.classList.add('hidden');
        dashboardSection.classList.remove('hidden');
        renderAdminData();
    }

    // Login Form Submit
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

    // Tabs Toggle Logic
    const tabProd = document.getElementById('tabProducts');
    const tabGive = document.getElementById('tabGiveaways');
    const secProd = document.getElementById('sectionProducts');
    const secGive = document.getElementById('sectionGiveaways');

    tabProd.addEventListener('click', () => {
        tabProd.classList.add('active'); tabGive.classList.remove('active');
        secProd.classList.remove('hidden'); secGive.classList.add('hidden');
    });

    tabGive.addEventListener('click', () => {
        tabGive.classList.add('active'); tabProd.classList.remove('active');
        secGive.classList.remove('hidden'); secProd.classList.add('hidden');
    });

    // Setup Admin Forms
    setupProductForm();
    setupGiveawayForm();
}

function renderAdminData() {
    renderAdminProducts();
    renderAdminGiveaways();
}

// ================= ADMIN: MANAGE PRODUCTS =================
function renderAdminProducts() {
    const list = document.getElementById('adminProductList');
    list.innerHTML = '';
    products.forEach(prod => {
        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon">
            <div class="product-info">
                <h3 class="product-title">${prod.name}</h3>
                <p class="product-status">${prod.duration} | ${prod.price}</p>
                <div class="admin-list-actions">
                    <button onclick="editProduct(${prod.id})" class="cyber-btn small-btn neon-border-blue">Edit</button>
                    <button onclick="deleteProduct(${prod.id})" class="cyber-btn small-btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function setupProductForm() {
    const form = document.getElementById('productForm');
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const file = document.getElementById('prodImage').files[0];
        
        // If file exists, convert to Base64, otherwise save empty string (or keep old if editing)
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
    const prodData = {
        name: document.getElementById('prodName').value,
        desc: document.getElementById('prodDesc').value,
        duration: document.getElementById('prodDuration').value,
        price: document.getElementById('prodPrice').value
    };

    if (editId) {
        // Update Existing
        let existing = products.find(p => p.id == editId);
        existing.name = prodData.name;
        existing.desc = prodData.desc;
        existing.duration = prodData.duration;
        existing.price = prodData.price;
        if (newImgData !== null) existing.img = newImgData; // Only update img if new one uploaded
    } else {
        // Create New
        products.push({
            id: Date.now(),
            ...prodData,
            img: newImgData || ''
        });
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
    document.getElementById('prodDuration').value = prod.duration;
    document.getElementById('prodPrice').value = prod.price;
    
    document.getElementById('productFormTitle').textContent = "Edit Product";
    document.getElementById('prodSubmitBtn').textContent = "Update Product";
    document.getElementById('prodCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteProduct(id) {
    if (confirm("Are you sure you want to delete this product?")) {
        products = products.filter(p => p.id !== id);
        saveProducts();
        renderAdminProducts();
    }
}

function resetProductForm() {
    document.getElementById('productForm').reset();
    document.getElementById('prodEditId').value = '';
    document.getElementById('productFormTitle').textContent = "Add New Product";
    document.getElementById('prodSubmitBtn').textContent = "Save Product";
    document.getElementById('prodCancelBtn').classList.add('hidden');
}

// ================= ADMIN: MANAGE GIVEAWAYS =================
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
    const form = document.getElementById('giveawayForm');
    form.addEventListener('submit', (e) => {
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
    if (confirm("Are you sure you want to delete this giveaway post?")) {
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

// =========================================================================
// 🔴 FIREBASE CONFIGURATION
// =========================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc, getDoc, setDoc, enableIndexedDbPersistence, onSnapshot } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyCv4-biAITAmfacVLYkZ4l6e3TTD1_WoGA",
    authDomain: "az-carrom-store.firebaseapp.com",
    projectId: "az-carrom-store",
    storageBucket: "az-carrom-store.firebasestorage.app",
    messagingSenderId: "329574371848",
    appId: "1:329574371848:web:89a9130c36293c62efb7bd"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Enable Offline Persistence for instant loading
enableIndexedDbPersistence(db).catch((err) => {
    if (err.code == 'failed-precondition') {
        console.warn("Persistence failed: Multiple tabs open.");
    } else if (err.code == 'unimplemented') {
        console.warn("Persistence is not available in this browser.");
    } else {
        console.error("Firebase persistence error:", err);
    }
});

console.log("Firebase Database Connected Successfully!");

// =========================================================================
// 🔴 SYSTEM CONSTANT
// =========================================================================
const ADMIN_PASSWORD = "AZDAS_YTGMAIL_PASSWORD"; 

// =========================================================================
// GLOBAL DATA ARRAYS (Populated from Firestore)
// =========================================================================
let storeSettings = { whatsapp: "1234567890", telegram: "https://t.me/AZCarromAdmin" };
let products = [];
let giveaways = [];
let socialLinks = [];

// =========================================================================
// FIREBASE: FETCH DATA (READ VIA REAL-TIME SNAPSHOTS)
// =========================================================================
function loadDataFromFirestore() {
    // 1. Listen to Store Settings
    onSnapshot(doc(db, "settings", "global"), (docSnap) => {
        if (docSnap.exists()) {
            storeSettings = docSnap.data();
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
        products = [];
        snapshot.forEach(document => {
            products.push({ id: document.id, ...document.data() });
        });
        
        // Instantly render UI if containers exist on current page
        if (document.getElementById('productList')) renderProductsHome();
        if (document.getElementById('adminProductList')) renderAdminProducts();
    }, (error) => console.error("Error fetching products snapshot:", error));

    // 3. Listen to Giveaways
    onSnapshot(collection(db, "giveaways"), (snapshot) => {
        giveaways = [];
        snapshot.forEach(document => {
            giveaways.push({ id: document.id, ...document.data() });
        });
        
        // Instantly render UI if containers exist on current page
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
        
        // Instantly render UI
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
    
    // Start Real-Time Listeners (Instantly loads cached data & syncs in background)
    loadDataFromFirestore();

    // Setup static DOM events
    if (document.getElementById('productList')) {
        document.getElementById('closeModal').addEventListener('click', () => {
            document.getElementById('productModal').classList.add('hidden');
        });
    }

    if (document.getElementById('adminForm')) {
        initAdminPanel();
    }
});

// =========================================================================
// RENDER FLOATING SOCIAL LINKS (Frontend Injection)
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
        a.innerHTML = `<img src="${link.img || 'images/Logo.png'}" alt="Social Icon">`;
        container.appendChild(a);
    });
}

// =========================================================================
// HOME PAGE - RENDER PRODUCTS & MODAL
// =========================================================================
function renderProductsHome() {
    const list = document.getElementById('productList');
    list.innerHTML = '';
    
    products.forEach(prod => {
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
    
    document.getElementById('modalImg').src = prod.img || 'images/Logo.png';
    document.getElementById('modalTitle').textContent = prod.name;
    document.getElementById('modalDesc').textContent = prod.desc;

    const tiersContainer = document.getElementById('modalTiersContainer');
    tiersContainer.innerHTML = '';
    
    let selectedTier = null;
    const tiersList = prod.tiers || [];

    if(tiersList.length === 0) {
        tiersContainer.innerHTML = `<p class="neon-text-red">No pricing available.</p>`;
    } else {
        tiersList.forEach((tier, index) => {
            const label = document.createElement('label');
            label.className = `tier-label ${index === 0 ? 'selected' : ''}`;
            if(index === 0) selectedTier = tier;

            label.innerHTML = `
                <input type="radio" name="modal_tier" value="${index}" ${index === 0 ? 'checked' : ''}>
                <span class="tier-dur-text">${tier.duration}</span>
                <span class="tier-pri-text">${tier.price}</span>
            `;
            
            label.addEventListener('click', () => {
                document.querySelectorAll('.tier-label').forEach(l => l.classList.remove('selected'));
                label.classList.add('selected');
                selectedTier = tier;
            });

            tiersContainer.appendChild(label);
        });
    }

    document.getElementById('btnBuyTelegram').onclick = () => {
        if(!selectedTier) return alert('Please select a pricing tier!');
        window.open(storeSettings.telegram, '_blank');
    };
    
    document.getElementById('btnBuyWhatsApp').onclick = () => {
        if(!selectedTier) return alert('Please select a pricing tier!');
        const textMsg = encodeURIComponent(`Hello AZ Carrom Store! I want to buy *${prod.name}* for *${selectedTier.duration}*. Listed Price: ${selectedTier.price}.`);
        window.open(`https://wa.me/${storeSettings.whatsapp}?text=${textMsg}`, '_blank');
    };

    // 🔴 DYNAMIC DOWNLOAD/UPDATE BUTTON LOGIC 🔴
    const btnDownloadUpdate = document.getElementById('btnDownloadUpdate');
    if (btnDownloadUpdate) {
        if (prod.updateLink && prod.updateLink.trim() !== '') {
            btnDownloadUpdate.style.display = 'flex'; // Show button
            btnDownloadUpdate.onclick = () => window.open(prod.updateLink, '_blank');
        } else {
            btnDownloadUpdate.style.display = 'none'; // Hide button if no link
        }
    }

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
        tab.btn.addEventListener('click', () => {
            tabs.forEach(t => { t.btn.classList.remove('active'); t.sec.classList.add('hidden'); });
            tab.btn.classList.add('active'); tab.sec.classList.remove('hidden');
        });
    });

    setupProductForm();
    setupGiveawayForm();
    setupSettingsForm();
    setupSocialForm(); 
}

function renderAdminData() {
    // Initial renders; will instantly be overwritten/populated by onSnapshot data
    renderAdminProducts();
    renderAdminGiveaways();
    renderAdminSocials(); 
    
    document.getElementById('setWhatsapp').value = storeSettings.whatsapp || '';
    document.getElementById('setTelegram').value = storeSettings.telegram || '';
}

// ================= ADMIN: CHECKOUT SETTINGS TAB =================
function setupSettingsForm() {
    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const newSettings = {
            whatsapp: document.getElementById('setWhatsapp').value,
            telegram: document.getElementById('setTelegram').value
        };
        
        try {
            await setDoc(doc(db, "settings", "global"), newSettings);
            storeSettings = newSettings;
            
            const successMsg = document.getElementById('settingsSuccess');
            successMsg.classList.remove('hidden');
            setTimeout(() => successMsg.classList.add('hidden'), 3000);
        } catch (error) {
            console.error("Error saving settings:", error);
            alert("Error saving settings. Check console.");
        }
    });
}

// ================= ADMIN: FLOATING SOCIAL LINKS =================
function renderAdminSocials() {
    const list = document.getElementById('adminSocialList');
    list.innerHTML = '';
    
    socialLinks.forEach(soc => {
        const div = document.createElement('div');
        div.className = 'product-item glass-panel'; 
        div.innerHTML = `
            <img src="${soc.img || 'images/Logo.png'}" class="product-icon" alt="Icon">
            <div class="product-info">
                <h3 class="product-title" style="font-size: 0.9rem;">${soc.url}</h3>
                <div class="admin-list-actions">
                    <button onclick="editSocialLink('${soc.id}')" class="cyber-btn small-btn neon-border-blue">Edit</button>
                    <button onclick="deleteSocialLink('${soc.id}')" class="cyber-btn small-btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function setupSocialForm() {
    document.getElementById('socialForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const imgUrl = document.getElementById('socImageUrl').value;
        await saveSocialData(imgUrl);
    });

    document.getElementById('socCancelBtn').addEventListener('click', resetSocialForm);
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
            existing.url = socData.url;
            existing.img = socData.img;
            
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
                    <button onclick="editProduct('${prod.id}')" class="cyber-btn small-btn neon-border-blue">Edit</button>
                    <button onclick="deleteProduct('${prod.id}')" class="cyber-btn small-btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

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
    document.getElementById('addTierBtn').addEventListener('click', () => appendAdminTierRow());
    const form = document.getElementById('productForm');
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const imgUrl = document.getElementById('prodImageUrl').value;
        await saveProductData(imgUrl);
    });
    
    document.getElementById('prodCancelBtn').addEventListener('click', resetProductForm);
}

async function saveProductData(imgUrl) {
    const editId = document.getElementById('prodEditId').value;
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
        updateLink: document.getElementById('productUpdateLink').value, // 🔴 READ NEW FIELD 🔴
        tiers: extractedTiers,
        img: imgUrl || ''
    };

    try {
        if (editId) {
            let existing = products.find(p => p.id === editId);
            existing.name = prodData.name;
            existing.desc = prodData.desc;
            existing.updateLink = prodData.updateLink; // 🔴 UPDATE NEW FIELD 🔴
            existing.tiers = prodData.tiers;
            existing.img = prodData.img;
            
            await updateDoc(doc(db, "products", editId), prodData);
        } else {
            const docRef = await addDoc(collection(db, "products"), prodData);
            products.push({ id: docRef.id, ...prodData });
        }

        renderAdminProducts();
        resetProductForm();
    } catch (error) {
        console.error("Error saving product:", error);
    }
}

function editProduct(id) {
    const prod = products.find(p => p.id === id);
    document.getElementById('prodEditId').value = prod.id;
    document.getElementById('prodName').value = prod.name;
    document.getElementById('prodDesc').value = prod.desc;
    document.getElementById('productUpdateLink').value = prod.updateLink || ''; // 🔴 POPULATE NEW FIELD 🔴
    document.getElementById('prodImageUrl').value = prod.img || '';
    
    const tContainer = document.getElementById('adminTiersContainer');
    tContainer.innerHTML = '';
    const tiersToLoad = prod.tiers || [];
    tiersToLoad.forEach(t => appendAdminTierRow(t.duration, t.price));
    
    document.getElementById('productFormTitle').textContent = "Edit Product";
    document.getElementById('prodSubmitBtn').textContent = "Update Product";
    document.getElementById('prodCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteProduct(id) {
    if (confirm("Delete this product?")) {
        try {
            await deleteDoc(doc(db, "products", id));
            products = products.filter(p => p.id !== id);
            renderAdminProducts();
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
    list.innerHTML = '';
    
    giveaways.forEach(give => {
        const div = document.createElement('div');
        div.className = 'tg-post glass-panel neon-glow-green';
        div.innerHTML = `
            ${give.img ? `<img src="${give.img}" class="tg-img">` : ''}
            <div class="tg-content">
                <h3 class="tg-title neon-text-green">${give.title}</h3>
                <div class="tg-desc">${give.desc}</div>
                <div class="admin-list-actions" style="margin-top:15px;">
                    <button onclick="editGiveaway('${give.id}')" class="cyber-btn small-btn neon-border-green">Edit</button>
                    <button onclick="deleteGiveaway('${give.id}')" class="cyber-btn small-btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function setupGiveawayForm() {
    document.getElementById('giveawayForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const imgUrl = document.getElementById('giveImageUrl').value;
        await saveGiveawayData(imgUrl);
    });
    document.getElementById('giveCancelBtn').addEventListener('click', resetGiveawayForm);
}

async function saveGiveawayData(imgUrl) {
    const editId = document.getElementById('giveEditId').value;
    const giveData = {
        title: document.getElementById('giveTitle').value,
        desc: document.getElementById('giveDesc').value,
        link: document.getElementById('giveLink').value,
        img: imgUrl || ''
    };

    try {
        if (editId) {
            let existing = giveaways.find(g => g.id === editId);
            existing.title = giveData.title;
            existing.desc = giveData.desc;
            existing.link = giveData.link;
            existing.img = giveData.img;
            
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
    document.getElementById('giveEditId').value = give.id;
    document.getElementById('giveTitle').value = give.title;
    document.getElementById('giveDesc').value = give.desc;
    document.getElementById('giveLink').value = give.link;
    document.getElementById('giveImageUrl').value = give.img || '';
    
    document.getElementById('giveawayFormTitle').textContent = "Edit Post";
    document.getElementById('giveSubmitBtn').textContent = "Update Post";
    document.getElementById('giveCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteGiveaway(id) {
    if (confirm("Delete this giveaway post?")) {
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
    document.getElementById('giveawayFormTitle').textContent = "Create New Post";
    document.getElementById('giveSubmitBtn').textContent = "Publish Post";
    document.getElementById('giveCancelBtn').classList.add('hidden');
}

// Initial Admin Tiers Setup Trigger
if(document.getElementById('adminTiersContainer') && document.getElementById('adminTiersContainer').innerHTML === '') {
    appendAdminTierRow();
}

// =========================================================================
// 🔴 MODULE COMPATIBILITY LAYER 
// Since type="module" isolates functions, we must attach inline HTML 
// string functions to the global window object so buttons keep working.
// =========================================================================
window.editSocialLink = editSocialLink;
window.deleteSocialLink = deleteSocialLink;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.editGiveaway = editGiveaway;
window.deleteGiveaway = deleteGiveaway;

// =========================================================================
click', () => {
        sessionStorage.removeItem('az_admin_logged_in');
        dashboardSection// 🔴 FIREBASE CONFIGURATION
// =========================================================================
import { initializeApp } from "https://www.classList.add('hidden');
        loginSection.classList.remove('hidden');
    });

    const tabs =.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc, getDoc, setDoc [
        { btn: document.getElementById('tabProducts'), sec: document.getElementById('sectionProducts') },
        { btn: document.getElementById('tabGiveaways'), sec: document.getElementById('sectionGiveaways') } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore },
        { btn: document.getElementById('tabSettings'), sec: document.getElementById('sectionSettings') },
.js";

const firebaseConfig = {
  apiKey: "AIzaSyCv4-biAITAm        { btn: document.getElementById('tabSocials'), sec: document.getElementById('sectionSocials') } 
    ];

    tabs.forEach(tab => {
        tab.btn.addEventListener('click', () =>facVLYkZ4l6e3TTD1_WoGA",
  authDomain: "az {
            tabs.forEach(t => { t.btn.classList.remove('active'); t.sec.-carrom-store.firebaseapp.com",
  projectId: "az-carrom-store",
classList.add('hidden'); });
            tab.btn.classList.add('active'); tab.sec.classList  storageBucket: "az-carrom-store.firebasestorage.app",
  messagingSenderId.remove('hidden');
        });
    });

    setupProductForm();
    setupGiveawayForm();: "329574371848",
  appId: "1:3
    setupSettingsForm();
    setupSocialForm(); 
}

function renderAdminData() {
    29574371848:web:89a9130c36renderAdminProducts();
    renderAdminGiveaways();
    renderAdminSocials(); 
    
    document293c62efb7bd"
};

const app = initializeApp(firebaseConfig);
.getElementById('setWhatsapp').value = storeSettings.whatsapp || '';
    document.getElementById('setTelegram').value =const db = getFirestore(app);
console.log("Firebase Database Connected Successfully!");

// ================================================= storeSettings.telegram || '';
}

// ================= ADMIN: CHECKOUT SETTINGS TAB =================
function setup========================
// 🔴 SYSTEM CONSTANT
// =========================================================================
const ADMIN_PASSWORD = "SettingsForm() {
    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
"AZDAS_YTGMAIL_PASSWORD"; 

// =========================================================================
// GLOBAL DATA ARRAYS (Pop        e.preventDefault();
        const newSettings = {
            whatsapp: document.getElementById('setWhatsapp').value,
ulated from Firestore)
// =========================================================================
let storeSettings = { whatsapp: "", telegram: "" };
            telegram: document.getElementById('setTelegram').value
        };
        
        try {
            if (settingsId)let products = [];
let giveaways = [];
let socialLinks = [];

// =========================================================================
 {
                // Update existing settings doc
                await updateDoc(doc(db, "settings", settingsId),// FIREBASE: FETCH DATA (READ)
// =========================================================================
async function loadDataFromFirestore() {
     newSettings);
            } else {
                // Create new settings doc if none existed
                const docRef =try {
        // 1. Fetch Store Settings
        const settingsSnap = await getDoc(doc(db await addDoc(collection(db, "settings"), newSettings);
                settingsId = docRef.id;, "settings", "global"));
        if (settingsSnap.exists()) {
            storeSettings = settingsSnap
            }
            
            storeSettings = newSettings;
            
            const successMsg = document.getElementById('settingsSuccess');
.data();
        } else {
            storeSettings = { whatsapp: "1234567            successMsg.classList.remove('hidden');
            setTimeout(() => successMsg.classList.add('hidden'),890", telegram: "https://t.me/AZCarromAdmin" };
            await setDoc 3000);
        } catch (error) {
            console.error("Error saving settings:",(doc(db, "settings", "global"), storeSettings); // Create default if empty
        }

         error);
            alert("Error saving settings. Check console.");
        }
    });
}

// =// 2. Fetch Products
        products = [];
        const prodSnap = await getDocs(collection(db================ ADMIN: FLOATING SOCIAL LINKS =================
function renderAdminSocials() {
    const list = document., "products"));
        prodSnap.forEach(document => {
            products.push({ id: document.id, ...document.getElementById('adminSocialList');
    list.innerHTML = '';
    
    socialLinks.forEach(soc =>data() });
        });

        // 3. Fetch Giveaways
        giveaways = [];
        const {
        const div = document.createElement('div');
        div.className = 'product-item glass- giveSnap = await getDocs(collection(db, "giveaways"));
        giveSnap.forEach(document =>panel'; 
        // Wrapped IDs in single quotes for Firestore string ID compatibility
        div.innerHTML = `
            < {
            giveaways.push({ id: document.id, ...document.data() });
        });

img src="${soc.img || 'images/Logo.png'}" class="product-icon" alt="Icon        // 4. Fetch Social Links
        socialLinks = [];
        const socSnap = await getDocs(">
            <div class="product-info">
                <h3 class="product-title" style="collection(db, "socials"));
        socSnap.forEach(document => {
            socialLinks.pushfont-size: 0.9rem;">${soc.url}</h3>
                <div class="admin-({ id: document.id, ...document.data() });
        });

    } catch (error) {list-actions">
                    <button onclick="editSocialLink('${soc.id}')" class="cyber-btn small-btn neon-border-blue">Edit</button>
                    <button onclick="deleteSocialLink('${soc
        console.error("Error fetching data from Firestore:", error);
    }
}

// Save Settings to Firestore
async function.id}')" class="cyber-btn small-btn neon-border-red">Delete</button>
                 saveSettings() { 
    await setDoc(doc(db, "settings", "global"), storeSettings); 
}

// Convert image to Base64 String
function getBase64(file, callback) {
    if (!file)</div>
            </div>
        `;
        list.appendChild(div);
    });
}

function setupSocialForm() {
    document.getElementById('socialForm').addEventListener('submit', (e) => {
        e return callback("");
    const reader = new FileReader();
    reader.onload = () => callback(reader.result);
    reader.readAsDataURL(file);
}

// =========================================================================
//.preventDefault();
        const file = document.getElementById('socImage').files[0];
        
        if (file) {
            getBase64(file, async (base64Img) => await saveSocialData PAGE LOAD LOGIC (Executes on Every Page)
// =========================================================================
document.addEventListener('(base64Img));
        } else {
            saveSocialData(null);
        }
    });

    document.getElementById('socCancelBtn').addEventListener('click', resetSocialForm);
}

async functionDOMContentLoaded', async () => {
    
    // Fetch everything from Firebase BEFORE rendering the UI
    await loadData saveSocialData(newImgData) {
    const editId = document.getElementById('socEditId').value;
    const socData = { url: document.getElementById('socUrl').value };

    try {
FromFirestore();
    
    renderFloatingSocials();

    if (document.getElementById('productList')) {
        renderProductsHome        if (editId) {
            let existing = socialLinks.find(s => s.id === edit();
        document.getElementById('closeModal').addEventListener('click', () => {
            document.getElementById('productId);
            existing.url = socData.url;
            if (newImgData !== null) {Modal').classList.add('hidden');
        });
    }

    if (document.getElementById('giveaway
                existing.img = newImgData;
                socData.img = newImgData;
            }List') && !document.getElementById('giveawayForm')) {
        renderGiveawaysUser();
    }


            await updateDoc(doc(db, "socials", editId), socData);
        } else {
            socData.img = newImgData || '';
            const docRef = await addDoc(collection    if (document.getElementById('adminForm')) {
        initAdminPanel();
    }
});

// =========================================================================
// RENDER FLOATING SOCIAL LINKS (Frontend Injection)
// =================================================(db, "socials"), socData);
            socialLinks.push({ id: docRef.id,========================
function renderFloatingSocials() {
    const container = document.getElementById('floatingSocialsContainer'); ...socData });
        }

        renderAdminSocials();
        resetSocialForm();
        renderFloatingSocials(); 

    if (!container) return; 
    
    container.innerHTML = '';
    
    socialLinks    } catch (error) {
        console.error("Error saving social link:", error);
    }
.forEach(link => {
        const a = document.createElement('a');
        a.href = link.url;
        a.className = 'social-icon glass-panel';
        a.target = '_}

function editSocialLink(id) {
    const soc = socialLinks.find(s => s.blank';
        a.innerHTML = `<img src="${link.img || 'images/Logo.png'}"id === id);
    document.getElementById('socEditId').value = soc.id;
    document.getElementById('socUrl').value = soc.url;
    
    document.getElementById('socialFormTitle').textContent alt="Social Icon">`;
        container.appendChild(a);
    });
}

// =========================================================================
// HOME PAGE - RENDER PRODUCTS & MODAL
// =========================================================================
function = "Edit Social Link";
    document.getElementById('socSubmitBtn').textContent = "Update Link";
     renderProductsHome() {
    const list = document.getElementById('productList');
    list.innerHTML = '';
document.getElementById('socCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0    
    products.forEach(prod => {
        const displayPrice = prod.tiers && prod.tiers., behavior: 'smooth' });
}

async function deleteSocialLink(id) {
    if (confirmlength > 0 ? `Starts at ${prod.tiers[0].price}` : 'Check Pricing';

        ("Delete this floating social link?")) {
        try {
            await deleteDoc(doc(db, "const div = document.createElement('div');
        div.className = 'product-item glass-panel';
socials", id));
            socialLinks = socialLinks.filter(s => s.id !== id);
        div.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}"            renderAdminSocials();
            renderFloatingSocials(); 
        } catch (error) {
             class="product-icon" alt="Tool">
            <div class="product-info">
                <hconsole.error("Error deleting social link:", error);
        }
    }
}

function resetSocialForm3 class="product-title">${prod.name}</h3>
                <p class="product-status neon-text() {
    document.getElementById('socialForm').reset();
    document.getElementById('socEditId').value-green">${displayPrice}</p>
            </div>
        `;
        div.addEventListener('click', () => = '';
    document.getElementById('socialFormTitle').textContent = "Add New Social Link";
    document. openProductModal(prod));
        list.appendChild(div);
    });
}

function openProductModalgetElementById('socSubmitBtn').textContent = "Save Social Link";
    document.getElementById('socCancelBtn').classList(prod) {
    const modal = document.getElementById('productModal');
    
    document.getElementById('.add('hidden');
}


// ================= ADMIN: PRODUCTS TAB =================
function renderAdminProducts() {modalImg').src = prod.img || 'images/Logo.png';
    document.getElementById('modalTitle
    const list = document.getElementById('adminProductList');
    list.innerHTML = '';
    products.').textContent = prod.name;
    document.getElementById('modalDesc').textContent = prod.desc;

    forEach(prod => {
        const tierCount = prod.tiers ? prod.tiers.length : 0;const tiersContainer = document.getElementById('modalTiersContainer');
    tiersContainer.innerHTML = '';
    

        const div = document.createElement('div');
        div.className = 'product-item glass-panel    let selectedTier = null;
    const tiersList = prod.tiers || [];

    if(tiersList';
        // Wrapped IDs in single quotes for Firestore string ID compatibility
        div.innerHTML = `
            <.length === 0) {
        tiersContainer.innerHTML = `<p class="neon-text-red">img src="${prod.img || 'images/Logo.png'}" class="product-icon">
            <No pricing available.</p>`;
    } else {
        tiersList.forEach((tier, index) => {div class="product-info">
                <h3 class="product-title">${prod.name}</h3>

            const label = document.createElement('label');
            label.className = `tier-label ${index ===                <p class="product-status">${tierCount} Pricing Tiers setup</p>
                <div class 0 ? 'selected' : ''}`;
            if(index === 0) selectedTier = tier;

="admin-list-actions">
                    <button onclick="editProduct('${prod.id}')" class="cyber            label.innerHTML = `
                <input type="radio" name="modal_tier" value="${index}"-btn small-btn neon-border-blue">Edit</button>
                    <button onclick="deleteProduct('${ ${index === 0 ? 'checked' : ''}>
                <span class="tier-dur-text">${tier.duration}</span>
                <span class="tier-pri-text">${tier.price}</span>
            prod.id}')" class="cyber-btn small-btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function append`;
            
            label.addEventListener('click', () => {
                document.querySelectorAll('.tier-label').AdminTierRow(dur = '', pri = '') {
    const container = document.getElementById('adminTiersContainerforEach(l => l.classList.remove('selected'));
                label.classList.add('selected');
                ');
    const row = document.createElement('div');
    row.className = 'tier-row';
selectedTier = tier;
            });

            tiersContainer.appendChild(label);
        });
    }

    row.innerHTML = `
        <input type="text" class="cyber-input glass-panel admin-    document.getElementById('btnBuyTelegram').onclick = () => {
        if(!selectedTier) return alert('tier-dur" placeholder="Duration (e.g. 7 Days)" value="${dur}" required>
        Please select a pricing tier!');
        window.open(storeSettings.telegram, '_blank');
    };
<input type="text" class="cyber-input glass-panel admin-tier-pri" placeholder="Price (    
    document.getElementById('btnBuyWhatsApp').onclick = () => {
        if(!selectedTier) returne.g. $10)" value="${pri}" required>
        <button type="button" class=" alert('Please select a pricing tier!');
        const textMsg = encodeURIComponent(`Hello AZ Carrom Store! Iremove-tier-btn" onclick="this.parentElement.remove()">&times;</button>
    `;
     want to buy *${prod.name}* for *${selectedTier.duration}*. Listed Price: ${selectedcontainer.appendChild(row);
}

function setupProductForm() {
    document.getElementById('addTierBtnTier.price}.`);
        window.open(`https://wa.me/${storeSettings.whatsapp}?text=${').addEventListener('click', () => appendAdminTierRow());
    const form = document.getElementById('productForm');textMsg}`, '_blank');
    };

    modal.classList.remove('hidden');
}

// =
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const file =========================================================================
// GIVEAWAY PAGE
// =========================================================================
function renderGiveaways document.getElementById('prodImage').files[0];
        if (file) {
            getBase64(User() {
    const list = document.getElementById('giveawayList');
    list.innerHTML = '';
file, async (base64Img) => await saveProductData(base64Img));
        } else    giveaways.forEach(give => {
        const div = document.createElement('div');
        div. {
            saveProductData(null);
        }
    });
    document.getElementById('prodCancelBtnclassName = 'tg-post glass-panel neon-glow-green';
        div.innerHTML = `
            ').addEventListener('click', resetProductForm);
}

async function saveProductData(newImgData) {
${give.img ? `<img src="${give.img}" class="tg-img">` : ''}
    const editId = document.getElementById('prodEditId').value;
    const tierRows = document.querySelectorAll            <div class="tg-content">
                <h3 class="tg-title neon-text-green('#adminTiersContainer .tier-row');
    const extractedTiers = [];
    tierRows.forEach">${give.title}</h3>
                <div class="tg-desc">${give.desc}</div>
                <(row => {
        const dur = row.querySelector('.admin-tier-dur').value;
        consta href="${give.link}" target="_blank" class="cyber-btn neon-border-green tg-btn pri = row.querySelector('.admin-tier-pri').value;
        extractedTiers.push({ duration:">Claim Now</a>
            </div>
        `;
        list.appendChild(div);
    });
}

 dur, price: pri });
    });

    const prodData = {
        name: document.getElementById('// =========================================================================
// ADMIN PANEL LOGIC
// =========================================================================
function initprodName').value,
        desc: document.getElementById('prodDesc').value,
        tiers: extractedTAdminPanel() {
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = documentiers
    };

    try {
        if (editId) {
            let existing = products.find.getElementById('adminDashboard');
    
    if (sessionStorage.getItem('az_admin_logged_in(p => p.id === editId);
            existing.name = prodData.name;
            existing') === 'true') {
        loginSection.classList.add('hidden');
        dashboardSection.classList..desc = prodData.desc;
            existing.tiers = prodData.tiers;
            if (newremove('hidden');
        renderAdminData();
    }

    document.getElementById('adminForm').addEventListener('ImgData !== null) {
                existing.img = newImgData;
                prodData.img = newsubmit', (e) => {
        e.preventDefault();
        const pass = document.getElementById('adminPassImgData;
            }
            await updateDoc(doc(db, "products", editId), prodData').value;
        if (pass === ADMIN_PASSWORD) {
            sessionStorage.setItem('az_admin_logged_in', 'true');
            document.getElementById('adminPass').value = '';
            document.);
        } else {
            prodData.img = newImgData || '';
            const docRef = await addDoc(collectiongetElementById('loginError').classList.add('hidden');
            loginSection.classList.add('hidden');
            (db, "products"), prodData);
            products.push({ id: docRef.id, ...proddashboardSection.classList.remove('hidden');
            renderAdminData();
        } else {
            document.Data });
        }

        renderAdminProducts();
        resetProductForm();
    } catch (error)getElementById('loginError').classList.remove('hidden');
        }
    });

    document.getElementById('logout {
        console.error("Error saving product:", error);
    }
}

function editProduct(idBtn').addEventListener('click', () => {
        sessionStorage.removeItem('az_admin_logged_in');) {
    const prod = products.find(p => p.id === id);
    document.getElementById('prodEditId').value = prod.id;
    document.getElementById('prodName').value = prod.
        dashboardSection.classList.add('hidden');
        loginSection.classList.remove('hidden');
    name;
    document.getElementById('prodDesc').value = prod.desc;
    
    const tContainer = document.getElementById('adminTiersContainer');
    tContainer.innerHTML = '';
    const tiersToLoad});

    const tabs = = prod.tiers || [];
    tiersToLoad.forEach(t => appendAdminTierRow(t.duration [
        { btn: document.getElementById('tabProducts'), sec: document.getElementById('sectionProducts') },
        { btn: document.getElementById('tabGiveaways'), sec: document.getElementById('sectionGiveaways') },
        { btn: document.getElementById('tabSettings'), sec: document.getElementById('sectionSettings') },
        { btn: document.getElementById('tabSocials'), sec: document.getElementById('sectionSocial, t.price));
    
    document.getElementById('productFormTitle').textContent = "Edit Product";
s') } 
    ];

    tabs.forEach(tab => {
        tab.btn.addEventListener('    document.getElementById('prodSubmitBtn').textContent = "Update Product";
    document.getElementById('prodCancelBtnclick', () => {
            tabs.forEach(t => { t.btn.classList.remove('active');').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' }); t.sec.classList.add('hidden'); });
            tab.btn.classList.add('active'); tab
}

async function deleteProduct(id) {
    if (confirm("Delete this product?")) {
.sec.classList.remove('hidden');
        });
    });

    setupProductForm();
    setup        try {
            await deleteDoc(doc(db, "products", id));
            products = products.GiveawayForm();
    setupSettingsForm();
    setupSocialForm(); 
}

function renderAdminDatafilter(p => p.id !== id);
            renderAdminProducts();
        } catch (error) {() {
    renderAdminProducts();
    renderAdminGiveaways();
    renderAdminSocials(); 

            console.error("Error deleting product:", error);
        }
    }
}

function resetProduct    
    document.getElementById('setWhatsapp').value = storeSettings.whatsapp;
    document.getElementById('setForm() {
    document.getElementById('productForm').reset();
    document.getElementById('prodEditId').value = '';
    document.getElementById('adminTiersContainer').innerHTML = ''; 
    appendAdminTierRow(); 
    document.getElementById('productFormTitle').textContent = "Add New Product";
    document.getElementByIdTelegram').value = storeSettings.telegram;
}

// ================= ADMIN: CHECKOUT SETTINGS TAB =================('prodSubmitBtn').textContent = "Save Product";
    document.getElementById('prodCancelBtn').classList.add
function setupSettingsForm() {
    document.getElementById('settingsForm').addEventListener('submit', async (e)('hidden');
}

// ================= ADMIN: GIVEAWAYS TAB =================
function renderAdminGiveaways() => {
        e.preventDefault();
        storeSettings.whatsapp = document.getElementById('setWhatsapp').value;
        storeSettings.telegram = document.getElementById('setTelegram').value;
        
        await saveSettings(); {
    const list = document.getElementById('adminGiveawayList');
    list.innerHTML = '';
    
        
        const successMsg = document.getElementById('settingsSuccess');
        successMsg.classList.remove('giveaways.forEach(give => {
        const div = document.createElement('div');
        div.classNamehidden');
        setTimeout(() => successMsg.classList.add('hidden'), 3000);
     = 'tg-post glass-panel neon-glow-green';
        // Wrapped IDs in single quotes for Firestore});
}

// ================= ADMIN: FLOATING SOCIAL LINKS =================
function renderAdminSocials() {
 string ID compatibility
        div.innerHTML = `
            ${give.img ? `<img src="${give.img    const list = document.getElementById('adminSocialList');
    list.innerHTML = '';
    
    socialLinks.forEach(soc => {
        const div = document.createElement('div');
        div.className =}" class="tg-img">` : ''}
            <div class="tg-content">
                < 'product-item glass-panel'; 
        // Note: single quotes used around ${soc.id} forh3 class="tg-title neon-text-green">${give.title}</h3>
                <div class=" Firebase string IDs
        div.innerHTML = `
            <img src="${soc.img || 'images/Logoadmin-list-actions">
                    <button onclick="editGiveaway('${give.id}')" class="cyber.png'}" class="product-icon" alt="Icon">
            <div class="product-info">-btn small-btn neon-border-green">Edit</button>
                    <button onclick="deleteGiveaway
                <h3 class="product-title" style="font-size: 0.9rem;">${('${give.id}')" class="cyber-btn small-btn neon-border-red">Delete</button>soc.url}</h3>
                <div class="admin-list-actions">
                    <button onclick="edit
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

functionSocialLink('${soc.id}')" class="cyber-btn small-btn neon-border-blue">Edit</ setupGiveawayForm() {
    document.getElementById('giveawayForm').addEventListener('submit', (e) =>button>
                    <button onclick="deleteSocialLink('${soc.id}')" class="cyber-btn small- {
        e.preventDefault();
        const file = document.getElementById('giveImage').files[0];
btn neon-border-red">Delete</button>
                </div>
            </div>
        `;
        list.        if (file) {
            getBase64(file, async (base64Img) => await saveappendChild(div);
    });
}

function setupSocialForm() {
    document.getElementById('socialFormGiveawayData(base64Img));
        } else {
            saveGiveawayData(null);
').addEventListener('submit', (e) => {
        e.preventDefault();
        const file = document.getElementById        }
    });
    document.getElementById('giveCancelBtn').addEventListener('click', resetGiveawayForm);('socImage').files[0];
        
        if (file) {
            getBase64(file
}

async function saveGiveawayData(newImgData) {
    const editId = document.getElementById, async (base64Img) => { await saveSocialData(base64Img); });
        } else {
            ('giveEditId').value;
    const giveData = {
        title: document.getElementById('giveTitle').value,
        desc: document.getElementById('giveDesc').value,
        link: document.getElementById('saveSocialData(null);
        }
    });

    document.getElementById('socCancelBtn').addEventListener('clickgiveLink').value
    };

    try {
        if (editId) {
            let existing =', resetSocialForm);
}

async function saveSocialData(newImgData) {
    const editId = document. giveaways.find(g => g.id === editId);
            existing.title = giveData.title;getElementById('socEditId').value;
    const socData = { url: document.getElementById('socUrl').
            existing.desc = giveData.desc;
            existing.link = giveData.link;
            value };

    if (editId) {
        // Update Local Array
        let existing = socialLinks.if (newImgData !== null) {
                existing.img = newImgData;
                giveData.find(s => s.id === editId);
        existing.url = socData.url;
        img = newImgData;
            }
            await updateDoc(doc(db, "giveaways", editif (newImgData !== null) existing.img = newImgData;
        
        // Update Firestore
Id), giveData);
        } else {
            giveData.img = newImgData || '';
                    const updatePayload = { url: socData.url };
        if (newImgData !== null) updateconst docRef = await addDoc(collection(db, "giveaways"), giveData);
            giveaways.Payload.img = newImgData;
        await updateDoc(doc(db, "socials", editId), updatePayload);
push({ id: docRef.id, ...giveData });
        }

        renderAdminGiveaways();
    } else {
        // Add New to Firestore
        const newSoc = { url: socData.url,        resetGiveawayForm();
    } catch (error) {
        console.error("Error saving giveaway:", img: newImgData || '' };
        const docRef = await addDoc(collection(db, "socials"), newSoc);
        socialLinks.push({ id: docRef.id, ...newSoc }); // Update Local Array
    }

    renderAdminSocials();
    resetSocialForm();
    renderFloatingSocials error);
    }
}

function editGiveaway(id) {
    const give = giveaways.find(g => g.id === id);
    document.getElementById('giveEditId').value = give.id(); 
}

function editSocialLink(id) {
    const soc = socialLinks.find(s;
    document.getElementById('giveTitle').value = give.title;
    document.getElementById('giveDesc').value = give.desc;
    document.getElementById('giveLink').value = give.link;
    
    document.getElementById('giveawayFormTitle').textContent = "Edit Post";
    document.getElementById('give => s.id === id);
    document.getElementById('socEditId').value = soc.id;
    document.getElementById('socUrl').value = soc.url;
    
    document.getElementById('socialFormSubmitBtn').textContent = "Update Post";
    document.getElementById('giveCancelBtn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteTitle').textContent = "Edit Social Link";
    document.getElementById('socSubmitBtn').textContent = "Update Link";
    document.getElementById('socCancelBtn').classList.remove('hidden');
    window.scrollTo({ topGiveaway(id) {
    if (confirm("Delete this giveaway post?")) {
        try {
: 0, behavior: 'smooth' });
}

async function deleteSocialLink(id) {
                await deleteDoc(doc(db, "giveaways", id));
            giveaways = giveaways.filter(g => g.id !== id);
            renderAdminGiveaways();
        } catch (error) {
if (confirm("Delete this floating social link?")) {
        await deleteDoc(doc(db, "socials", id            console.error("Error deleting giveaway:", error);
        }
    }
}

function resetGiveaway));
        socialLinks = socialLinks.filter(s => s.id !== id);
        renderAdminSocialForm() {
    document.getElementById('giveawayForm').reset();
    document.getElementById('giveEditIds();
        renderFloatingSocials(); 
    }
}

function resetSocialForm() {
    ').value = '';
    document.getElementById('giveawayFormTitle').textContent = "Create New Post";
    document.getElementById('socialForm').reset();
    document.getElementById('socEditId').value = '';
    document.getElementById('socialFormTitle').textContent = "Add New Social Link";
    document.getElementById('socSubmitdocument.getElementById('giveSubmitBtn').textContent = "Publish Post";
    document.getElementById('giveCancelBtn').Btn').textContent = "Save Social Link";
    document.getElementById('socCancelBtn').classList.add('hiddenclassList.add('hidden');
}

if(document.getElementById('adminTiersContainer') && document.getElementById');
}


// ================= ADMIN: PRODUCTS TAB =================
function renderAdminProducts() {
    const list('adminTiersContainer').innerHTML === '') {
    appendAdminTierRow();
}

// =========================================================================
// 🔴 MODULE COMPATIBILITY LAYER 
// Since type="module" isolates functions, we = document.getElementById('adminProductList');
    list.innerHTML = '';
    products.forEach(prod => must attach inline HTML 
// string functions to the global window object so buttons keep working.
// =========================================================================
window.editSocialLink = editSocialLink;
window.deleteSocialLink = deleteSocialLink {
        const tierCount = prod.tiers ? prod.tiers.length : 0;
        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.editGive.innerHTML = `
            <img src="${prod.img || 'images/Logo.png'}" class="product-icon">
            <div class="product-info">
                <h3 class="product-titleaway = editGiveaway;
window.deleteGiveaway = deleteGiveaway;
```">${prod.name}</h3>
                <p class="product-status">${tierCount} Pricing Tiers setup</

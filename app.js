// --- CENTRAL DATA MANAGEMENT ---
// Fallback default products
const defaultProducts = [
    { id: 1, name: 'AZ AimBot Pro v1', desc: '100% Accuracy, Safe & Undetected.', duration: '7 Days', price: '$15.00', img: 'images/Logo2.png' },
    { id: 2, name: 'Coin Magnet Script', desc: 'Auto-collect maximum coins per match.', duration: '30 Days', price: '$35.00', img: 'images/Logo3.png' }
];

// Use LocalStorage so Admin updates persist across the site (simulating a DB)
let products = JSON.parse(localStorage.getItem('az_products'));
if (!products || products.length === 0) {
    products = defaultProducts;
    localStorage.setItem('az_products', JSON.stringify(products));
}

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    // 1. Home Page Initialization
    const productListEl = document.getElementById('productList');
    if (productListEl) renderProducts(productListEl, 'user');

    // 2. Admin Page Initialization
    const adminLoginForm = document.getElementById('adminForm');
    if (adminLoginForm) setupAdminLogic();

    // 3. Modal Listeners (Global Setup)
    setupModalListeners();
});

// --- RENDER PRODUCTS ---
function renderProducts(container, mode) {
    container.innerHTML = '';
    
    products.forEach(product => {
        // Create WhatsApp-style card
        const div = document.createElement('div');
        div.className = 'product-item glass-panel';
        div.dataset.id = product.id; // Store ID for click events
        
        div.innerHTML = `
            <img src="${product.img}" class="product-icon" alt="Tool" onerror="this.src='images/Logo.png'">
            <div class="product-info">
                <h3 class="product-title">${product.name}</h3>
                <p class="product-status">${mode === 'admin' ? `${product.duration} | ${product.price}` : product.desc}</p>
            </div>
        `;
        
        // Add click listener
        if (mode === 'user') {
            div.addEventListener('click', () => openProductModal(product));
        }
        
        container.appendChild(div);
    });
}

// --- MODAL & CHECKOUT LOGIC (HOME PAGE) ---
function openProductModal(product) {
    const modal = document.getElementById('productModal');
    if (!modal) return;

    // Populate data
    document.getElementById('modalImg').src = product.img;
    document.getElementById('modalTitle').textContent = product.name;
    document.getElementById('modalDesc').textContent = product.desc;
    document.getElementById('modalDuration').textContent = product.duration;
    document.getElementById('modalPrice').textContent = product.price;

    // Attach Buy Now Event
    const buyBtn = document.getElementById('buyNowBtn');
    buyBtn.onclick = () => {
        // WhatsApp redirection logic
        const adminWhatsAppNumber = "1234567890"; // Replace with actual number
        const message = `Hello AZ Carrom Store! I want to buy *${product.name}* for *${product.duration}*. The price listed is ${product.price}. Please provide payment details.`;
        const waUrl = `https://wa.me/${adminWhatsAppNumber}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
    };

    modal.classList.remove('hidden');
}

function setupModalListeners() {
    // Close Main Product Modal
    const closeBtn = document.getElementById('closeModal');
    if (closeBtn) closeBtn.addEventListener('click', () => document.getElementById('productModal').classList.add('hidden'));

    // Close Admin Add Product Modal
    const closeAddBtn = document.getElementById('closeAddForm');
    if (closeAddBtn) closeAddBtn.addEventListener('click', () => document.getElementById('addProductModal').classList.add('hidden'));
}

// --- ADMIN PANEL LOGIC ---
function setupAdminLogic() {
    const loginForm = document.getElementById('adminForm');
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = document.getElementById('adminDashboard');
    const errorMsg = document.getElementById('loginError');

    // Authentication
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const pass = document.getElementById('adminPass').value;

        if (pass === "AZDAS_YTGMAIL_PASSWORD") {
            // Success
            loginSection.classList.add('hidden');
            dashboardSection.classList.remove('hidden');
            
            // Render Admin List
            const adminList = document.getElementById('adminProductList');
            renderProducts(adminList, 'admin');
        } else {
            errorMsg.classList.remove('hidden');
        }
    });

    // Open Add New Modal
    document.getElementById('openAddFormBtn').addEventListener('click', () => {
        document.getElementById('addProductModal').classList.remove('hidden');
    });

    // Handle Add New Product Form Submit
    document.getElementById('newProductForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        // Build new product object
        const newProduct = {
            id: Date.now(), // Generate unique ID
            img: document.getElementById('newImg').value,
            name: document.getElementById('newName').value,
            desc: document.getElementById('newDesc').value,
            duration: document.getElementById('newDuration').value,
            price: document.getElementById('newPrice').value
        };

        // Add to array & save to localStorage
        products.push(newProduct);
        localStorage.setItem('az_products', JSON.stringify(products));

        // Re-render admin list & close modal
        const adminList = document.getElementById('adminProductList');
        renderProducts(adminList, 'admin');
        document.getElementById('addProductModal').classList.add('hidden');
        
        // Reset form
        e.target.reset();
    });
}

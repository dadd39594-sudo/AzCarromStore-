// ====== HOME PAGE: MODAL LOGIC ======
function openModal(productName, productPrice, productDesc) {
    const modal = document.getElementById('pricingModal');
    if (!modal) return; // Prevent errors if not on index.html

    // Populate Data
    document.getElementById('modalTitle').innerText = productName;
    document.getElementById('modalPrice').innerText = productPrice;
    document.getElementById('modalDesc').innerText = productDesc;

    // Show Modal
    modal.classList.remove('hidden');
}

function closeModal() {
    const modal = document.getElementById('pricingModal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// Close modal if user clicks outside of the modal content
window.onclick = function(event) {
    const modal = document.getElementById('pricingModal');
    if (event.target === modal) {
        closeModal();
    }
}

// ====== ADMIN PAGE: LOGIN LOGIC ======
function verifyAdmin(event) {
    event.preventDefault(); // Prevent page reload on form submit
    
    const passwordInput = document.getElementById('adminPassword').value;
    const errorMsg = document.getElementById('adminError');
    
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = document.getElementById('adminDashboard');

    // Hardcoded demo password: "cyber"
    if (passwordInput === 'cyber') {
        errorMsg.classList.add('hidden');
        loginSection.classList.add('hidden');
        dashboardSection.classList.remove('hidden');
        
        // Clear input
        document.getElementById('adminPassword').value = '';
    } else {
        errorMsg.classList.remove('hidden');
    }
}

function logoutAdmin() {
    const loginSection = document.getElementById('adminLogin');
    const dashboardSection = document.getElementById('adminDashboard');

    dashboardSection.classList.add('hidden');
    loginSection.classList.remove('hidden');
}

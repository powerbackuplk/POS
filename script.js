// --- Configuration & Utilities ---
// --- Configuration & Utilities ---
const firebaseConfig = {
    apiKey: "AIzaSyCdk7NuN0NT-n7V3ABxaaNvyCL0BLFstVs",
    authDomain: "stunnpos.firebaseapp.com",
    projectId: "stunnpos",
    storageBucket: "stunnpos.firebasestorage.app",
    messagingSenderId: "661456323563",
    appId: "1:661456323563:web:37f673028221a1ca1d8fae",
    measurementId: "G-X8CKW47QXC"
};

// Initialize Firebase
if (typeof firebase !== 'undefined') {
    firebase.initializeApp(firebaseConfig);
    var firestore = firebase.firestore();
    try {
        firestore.enablePersistence().catch(err => {
            if (err.code == 'failed-precondition') {
                console.warn('Persistence failed: Multiple tabs open');
            } else if (err.code == 'unimplemented') {
                console.warn('Persistence not supported');
            }
        });
    } catch (e) { console.warn('Persistence init error', e); }
} else {
    console.error('Firebase SDK not loaded!');
}

// Dexie-compatible Wrapper for Firestore
function createCollection(name) {
    const col = firestore.collection(name);
    return {
        toArray: async () => {
            const snap = await col.get();
            return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        },
        add: async (data) => {
            const ref = await col.add(data);
            return ref.id;
        },
        update: async (id, data) => {
            await col.doc(id).update(data);
            return 1;
        },
        delete: async (id) => {
            await col.doc(id).delete();
            return 1;
        },
        get: async (idOrQuery) => {
            if (typeof idOrQuery === 'object') {
                let query = col;
                for (const key in idOrQuery) {
                    query = query.where(key, '==', idOrQuery[key]);
                }
                const snap = await query.limit(1).get();
                if (snap.empty) return undefined;
                return { id: snap.docs[0].id, ...snap.docs[0].data() };
            }
            if (!idOrQuery) return undefined;
            const doc = await col.doc(idOrQuery).get();
            return doc.exists ? { id: doc.id, ...doc.data() } : undefined;
        },
        count: async () => {
            const snap = await col.get();
            return snap.size;
        },
        orderBy: (field) => ({
            toArray: async () => {
                const snap = await col.orderBy(field).get();
                return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            }
        }),
        where: (field) => ({
            equals: (val) => ({
                first: async () => {
                    const snap = await col.where(field, '==', val).limit(1).get();
                    if (snap.empty) return undefined;
                    return { id: snap.docs[0].id, ...snap.docs[0].data() };
                },
                count: async () => {
                    const snap = await col.where(field, '==', val).get();
                    return snap.size;
                },
                toArray: async () => {
                    const snap = await col.where(field, '==', val).get();
                    return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                }
            }),
            equalsIgnoreCase: (val) => ({
                first: async () => {
                    const snap = await col.get();
                    const doc = snap.docs.find(d => {
                        const v = d.data()[field];
                        return v && typeof v === 'string' && v.toLowerCase() === val.toLowerCase();
                    });
                    return doc ? { id: doc.id, ...doc.data() } : undefined;
                }
            })
        })
    };
}

const db = {
    products: createCollection('products'),
    sales: createCollection('sales'),
    users: createCollection('users'),
    vouchers: createCollection('vouchers'),
    categories: createCollection('categories')
};

const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' }).format(amount);
};

const showToast = (message, type = 'info') => {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    const colors = {
        success: 'bg-green-500 text-white',
        error: 'bg-red-500 text-white',
        info: 'bg-slate-800 text-white'
    };

    toast.className = `${colors[type]} px-6 py-3 rounded-xl shadow-lg transform transition-all translate-y-10 opacity-0 flex items-center gap-3 min-w-[300px] z-50`;
    toast.innerHTML = `
        <i data-lucide="${type === 'success' ? 'check-circle' : type === 'error' ? 'alert-circle' : 'info'}" class="w-5 h-5"></i>
        <span class="font-medium">${message}</span>
    `;

    container.appendChild(toast);
    lucide.createIcons();

    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-10', 'opacity-0');
    });

    setTimeout(() => {
        toast.classList.add('translate-y-10', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

// --- State Management ---
const state = {
    cart: [],
    priceType: 'retail',
    currentView: 'dashboard',
    currentUser: null,
    version: '1.0.4',
    latestVersion: localStorage.getItem('latest_version') || '1.0.4',
    releaseDate: 'Feb 08, 2026',
    developer: 'powerbackup.lk',
    lastBackup: localStorage.getItem('last_backup_time') || 'Never',
    appliedVoucher: null,
    selectedCategory: 'All'
};

// --- Auth System ---
async function checkAuth() {
    const session = sessionStorage.getItem('stunnwood_user');
    if (!session) {
        showLogin();
        return false;
    }
    state.currentUser = JSON.parse(session);
    updateUserUI();
    return true;
}

function updateUserUI() {
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.getElementById('main-content');

    if (state.currentUser) {
        document.getElementById('current-user-name').textContent = state.currentUser.name;
        document.getElementById('current-user-initials').textContent = state.currentUser.name.substring(0, 2).toUpperCase();

        if (state.currentUser.role === 'admin') {
            document.getElementById('nav-users').classList.remove('hidden');
        } else {
            document.getElementById('nav-users').classList.add('hidden');
        }

        // Show UI
        if (sidebar) {
            sidebar.classList.remove('hidden');
            sidebar.classList.add('md:flex');
        }
        if (mainContent) {
            mainContent.classList.remove('hidden');
        }
    } else {
        // Hide UI
        if (sidebar) {
            sidebar.classList.add('hidden');
            sidebar.classList.remove('md:flex');
        }
        if (mainContent) {
            mainContent.classList.add('hidden');
        }
    }
}

async function login(pin) {
    const userCount = await db.users.count();
    if (userCount === 0) {
        await db.users.add({ username: 'admin', pin: '1234', role: 'admin', name: 'Admin User' });
        showToast('Default Admin Created (PIN: 1234)', 'info');
    }

    const user = await db.users.where('pin').equals(pin).first();

    if (user) {
        state.currentUser = user;
        sessionStorage.setItem('stunnwood_user', JSON.stringify(user));
        document.getElementById('login-overlay')?.remove();
        updateUserUI();
        router.navigate('dashboard');
        showToast(`Welcome back, ${user.name}!`, 'success');
    } else {
        showToast('Invalid PIN', 'error');
        const pinInput = document.getElementById('login-pin');
        if (pinInput) {
            pinInput.value = '';
            pinInput.focus();
            pinInput.classList.add('animate-pulse', 'ring-2', 'ring-red-500');
            setTimeout(() => pinInput.classList.remove('animate-pulse', 'ring-2', 'ring-red-500'), 500);
        }
    }
}

function logout() {
    state.currentUser = null;
    sessionStorage.removeItem('stunnwood_user');
    updateUserUI(); // Clear the UI
    showLogin();
}

function showLogin() {
    updateUserUI(); // Ensure sidebar/main are hidden explicitly
    document.getElementById('login-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'login-overlay';
    overlay.className = 'fixed inset-0 z-[100] bg-slate-900 flex items-center justify-center p-4 animate-fade-in';

    overlay.innerHTML = `
        <div class="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden p-8 text-center animate-slide-up">
            <div class="w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                <img src="logo.png" class="max-w-full max-h-full object-contain" onerror="this.src=''; this.parentElement.innerHTML='<div class=\'w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center text-primary\'><i data-lucide=\'package\' class=\'w-8 h-8\'></i></div>'">
            </div>
            
            <h1 class="font-bold text-2xl text-slate-800 mb-1">STUNNWOOD</h1>
            <p class="text-slate-400 text-xs mb-1 uppercase tracking-widest font-bold">Premium Gift Collection</p>
            <p class="text-slate-500 text-[10px] mb-8">No 123, Main Street, Colombo</p>
            
            <form onsubmit="event.preventDefault(); login(document.getElementById('login-pin').value)" class="space-y-4">
                <div class="relative">
                    <input type="password" id="login-pin" autocomplete="off" autofocus placeholder="****" maxlength="4"
                        class="w-full text-center text-3xl tracking-[1em] font-bold py-4 rounded-xl border-2 border-slate-200 focus:border-primary focus:outline-none transition-all placeholder:tracking-normal placeholder:font-normal placeholder:text-sm text-slate-800">
                </div>
                
                <button type="submit" class="w-full bg-primary hover:bg-amber-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-amber-200 transition-all active:scale-[0.98]">
                    Sign In
                </button>
            </form>

            <div class="mt-4 flex items-center gap-4 py-2">
                <div class="h-px flex-1 bg-slate-100"></div>
                <span class="text-[10px] text-slate-400 font-bold">OR</span>
                <div class="h-px flex-1 bg-slate-100"></div>
            </div>

            <button onclick="loginWithGoogle()" class="mt-4 w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium py-3 rounded-xl transition-all flex items-center justify-center gap-3 active:scale-[0.98]">
                <svg class="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Sign in with Google
            </button>
            
            <p class="mt-8 text-[10px] text-slate-400 uppercase tracking-tighter">Authorized Access Only</p>
        </div>
    `;

    document.body.appendChild(overlay);
    lucide.createIcons();
    setTimeout(() => document.getElementById('login-pin')?.focus(), 100);
}

async function loginWithGoogle() {
    showToast('Connecting to Google...', 'info');

    // Simulate Google Auth
    setTimeout(async () => {
        const userCount = await db.users.count();
        let user = await db.users.where('username').equals('google_user').first();

        if (!user) {
            const id = await db.users.add({
                username: 'google_user',
                pin: '0000',
                role: 'admin',
                name: 'Google User'
            });
            user = await db.users.get(id);
        }

        state.currentUser = user;
        sessionStorage.setItem('stunnwood_user', JSON.stringify(user));
        document.getElementById('login-overlay')?.remove();
        updateUserUI();
        router.navigate('dashboard');
        showToast(`Signed in as ${user.name}`, 'success');
    }, 1500);
}

// --- Router & View Rendering ---
const router = {
    navigate: async (viewName) => {
        if (!state.currentUser) {
            const authed = await checkAuth();
            if (!authed) return;
        }

        if (viewName === 'users' && state.currentUser.role !== 'admin') {
            showToast('Access Denied', 'error');
            return;
        }

        state.currentView = viewName;
        document.querySelectorAll('.nav-item').forEach(el => {
            el.classList.remove('bg-slate-50', 'text-primary');
            if (el.getAttribute('onclick')?.includes(viewName)) {
                el.classList.add('bg-slate-50', 'text-primary');
            }
        });

        const app = document.getElementById('app-view');
        app.innerHTML = '<div class="h-full w-full flex items-center justify-center"><div class="loader w-10 h-10 rounded-full border-4 border-slate-200"></div></div>';

        setTimeout(() => {
            switch (viewName) {
                case 'dashboard': renderDashboard(); break;
                case 'pos': renderPOS(); break;
                case 'inventory': renderInventory(); break;
                case 'categories': renderCategories(); break;
                case 'reports': renderReports(); break;
                case 'users': renderUsers(); break;
                case 'vouchers': renderVouchers(); break;
                case 'settings': renderSettings(); break;
            }
            lucide.createIcons();
        }, 100);
    }
};

// --- Dashboard ---
async function renderDashboard() {
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    const todayString = today.toLocaleDateString();

    const products = await db.products.toArray();
    const sales = await db.sales.toArray();

    const todaysSales = sales.filter(s => new Date(s.date).toLocaleDateString() === todayString);
    const monthlySales = sales.filter(s => {
        const d = new Date(s.date);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    });

    const revenue = todaysSales.reduce((sum, s) => sum + s.total, 0);
    const monthlyRevenue = monthlySales.reduce((sum, s) => sum + s.total, 0);
    const lowStock = products.filter(p => p.stock < 5);

    const html = `
        <div class="h-full overflow-y-auto bg-slate-50/50 p-6 animate-fade-in">
            <header class="mb-8 flex justify-between items-start">
                <div>
                    <h2 class="text-2xl font-bold text-slate-800">Dashboard</h2>
                    <p class="text-slate-500">Welcome back, ${state.currentUser.name}</p>
                </div>
                <div class="text-right bg-white px-6 py-3 rounded-2xl border border-slate-100 shadow-sm">
                    <p id="dashboard-date" class="text-sm font-bold text-primary uppercase tracking-widest">${today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                    <p id="dashboard-time" class="text-2xl font-black text-slate-800 tabular-nums">${today.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
                </div>
            </header>

            <div class="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
                    <div>
                        <p class="text-sm font-medium text-slate-400 mb-1">Today's Revenue</p>
                        <h3 class="text-2xl font-bold text-slate-800">${formatCurrency(revenue)}</h3>
                    </div>
                    <div class="w-10 h-10 bg-green-50 text-green-600 rounded-xl flex items-center justify-center">
                        <i data-lucide="sun" class="w-5 h-5"></i>
                    </div>
                </div>

                 <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
                    <div>
                        <p class="text-sm font-medium text-slate-400 mb-1">Monthly Revenue</p>
                        <h3 class="text-2xl font-bold text-slate-800">${formatCurrency(monthlyRevenue)}</h3>
                    </div>
                    <div class="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
                        <i data-lucide="calendar" class="w-5 h-5"></i>
                    </div>
                </div>

                <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
                    <div>
                        <p class="text-sm font-medium text-slate-400 mb-1">Transactions</p>
                        <h3 class="text-2xl font-bold text-slate-800">${todaysSales.length}</h3>
                    </div>
                    <div class="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
                        <i data-lucide="receipt" class="w-5 h-5"></i>
                    </div>
                </div>

                <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
                    <div>
                        <p class="text-sm font-medium text-slate-400 mb-1">Low Stock Items</p>
                        <h3 class="text-2xl font-bold ${lowStock.length > 0 ? 'text-red-500' : 'text-slate-800'}">${lowStock.length}</h3>
                    </div>
                    <div class="w-10 h-10 bg-red-50 text-red-600 rounded-xl flex items-center justify-center">
                        <i data-lucide="alert-triangle" class="w-5 h-5"></i>
                    </div>
                </div>
            </div>

            <div class="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div class="p-6 border-b border-slate-100 flex justify-between items-center">
                    <h3 class="font-bold text-slate-800">Low Stock Alerts</h3>
                    <button onclick="router.navigate('inventory')" class="text-sm text-primary font-medium hover:underline">Manage Inventory</button>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left text-sm text-slate-600">
                        <thead class="bg-slate-50 text-slate-400 font-medium uppercase text-xs">
                            <tr>
                                <th class="px-6 py-4">Product Name</th>
                                <th class="px-6 py-4">Code</th>
                                <th class="px-6 py-4">Stock</th>
                                <th class="px-6 py-4 text-right">Status</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            ${lowStock.length === 0 ? `
                                <tr>
                                    <td colspan="4" class="px-6 py-8 text-center text-slate-400">All stock levels are healthy!</td>
                                </tr>
                            ` : lowStock.map(p => `
                                <tr class="hover:bg-slate-50/50 transition-colors">
                                    <td class="px-6 py-4 font-medium text-slate-800">${p.name}</td>
                                    <td class="px-6 py-4">${p.code}</td>
                                    <td class="px-6 py-4 text-red-600 font-bold">${p.stock}</td>
                                    <td class="px-6 py-4 text-right">
                                        <span class="inline-flex px-2 py-1 bg-red-100 text-red-700 text-xs font-bold rounded-md">Restock Needed</span>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
    document.getElementById('app-view').innerHTML = html;

    // Start Real-time Clock for Dashboard
    if (window.dashboardClock) clearInterval(window.dashboardClock);
    window.dashboardClock = setInterval(() => {
        const now = new Date();
        const timeEl = document.getElementById('dashboard-time');
        const dateEl = document.getElementById('dashboard-date');
        if (timeEl) timeEl.innerText = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (dateEl) dateEl.innerText = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        if (!timeEl) clearInterval(window.dashboardClock);
    }, 1000);
}

// --- Inventory ---
async function renderInventory() {
    const products = await db.products.orderBy('name').toArray();

    const html = `
        <div class="h-full flex flex-col bg-slate-50 animate-fade-in">
            <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shrink-0 z-10">
                <div>
                    <h2 class="text-xl font-bold text-slate-800">Inventory</h2>
                    <p class="text-xs text-slate-500">Manage your product catalog</p>
                </div>
                <button onclick="openProductModal()" class="bg-primary hover:bg-amber-700 text-white px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium shadow-md shadow-amber-200 transition-all active:scale-95">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Add Product
                </button>
            </header>

            <div class="p-6 flex-1 overflow-hidden flex flex-col">
                <div class="bg-white rounded-2xl border border-slate-100 shadow-sm flex flex-col basis-full overflow-hidden">
                    <div class="p-4 border-b border-slate-100">
                        <div class="relative max-w-sm">
                            <i data-lucide="search" class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"></i>
                            <input type="text" id="inventory-search" placeholder="Search by name or code..." 
                                class="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                                onkeyup="filterInventory(this.value)">
                        </div>
                    </div>
                    
                    <div class="overflow-auto flex-1 relative">
                        <table class="w-full text-left text-sm text-slate-600">
                            <thead class="bg-slate-50 text-slate-400 font-medium uppercase text-xs sticky top-0 bg-slate-50 z-10 shadow-sm">
                                <tr>
                                    <th class="px-6 py-3">Image</th>
                                    <th class="px-6 py-3">Code</th>
                                    <th class="px-6 py-3">Name</th>
                                    <th class="px-6 py-3">Category</th>
                                    <th class="px-6 py-3 text-right">Retail Price</th>
                                    <th class="px-6 py-3 text-right">Wholesale</th>
                                    <th class="px-6 py-3 text-center">Stock</th>
                                    <th class="px-6 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody id="inventory-list" class="divide-y divide-slate-100">
                                ${generateInventoryRows(products)}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.getElementById('app-view').innerHTML = html;
}

function generateInventoryRows(products) {
    if (products.length === 0) return `<tr><td colspan="6" class="px-6 py-12 text-center text-slate-400">No products found. Start by adding one.</td></tr>`;

    return products.map(p => `
        <tr class="hover:bg-amber-50/30 transition-colors group">
            <td class="px-6 py-4">
                <div class="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden">
                    ${p.image ? `<img src="${p.image}" class="w-full h-full object-cover">` : `<i data-lucide="image" class="w-4 h-4 text-slate-400"></i>`}
                </div>
            </td>
            <td class="px-6 py-4 font-mono text-xs text-slate-500 bg-slate-50/50">${p.code}</td>
            <td class="px-6 py-4 font-medium text-slate-800">${p.name}</td>
            <td class="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">${p.category || 'Uncategorized'}</td>
            <td class="px-6 py-4 text-right">${formatCurrency(p.retailPrice)}</td>
            <td class="px-6 py-4 text-right text-slate-500">${formatCurrency(p.wholesalePrice)}</td>
            <td class="px-6 py-4 text-center">
                <span class="inline-flex px-2.5 py-1 rounded-md text-xs font-bold ${p.stock < 5 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-700'}">
                    ${p.stock}
                </span>
            </td>
            <td class="px-6 py-4 text-right">
                <div class="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onclick="editProduct(${p.id})" class="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Edit">
                        <i data-lucide="edit-3" class="w-4 h-4"></i>
                    </button>
                    <button onclick='printLabel(${JSON.stringify(p).replace(/'/g, "&#39;")})' class="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors" title="Print Label">
                        <i data-lucide="printer" class="w-4 h-4"></i>
                    </button>
                    <button onclick="deleteProduct(${p.id})" class="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

async function filterInventory(query) {
    const all = await db.products.toArray();
    const filtered = all.filter(p => p.name.toLowerCase().includes(query.toLowerCase()) || p.code.toLowerCase().includes(query.toLowerCase()));
    document.getElementById('inventory-list').innerHTML = generateInventoryRows(filtered);
    lucide.createIcons();
}

// --- Users Section ---
async function renderUsers() {
    const users = await db.users.toArray();

    const html = `
        <div class="h-full flex flex-col bg-slate-50 animate-fade-in">
             <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shrink-0 z-10">
                <div>
                    <h2 class="text-xl font-bold text-slate-800">Operating Accounts</h2>
                    <p class="text-xs text-slate-500">Manage cashier and admin accounts</p>
                </div>
                <button onclick="openUserModal()" class="bg-primary hover:bg-amber-700 text-white px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium shadow-md shadow-amber-200 transition-all active:scale-95">
                    <i data-lucide="user-plus" class="w-4 h-4"></i>
                    Add User
                </button>
            </header>
            
             <div class="p-6 overflow-y-auto">
                 <div class="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                    <table class="w-full text-left text-sm text-slate-600">
                        <thead class="bg-slate-50 text-slate-400 font-medium uppercase text-xs">
                            <tr>
                                <th class="px-6 py-4">Name</th>
                                <th class="px-6 py-4">Username</th>
                                <th class="px-6 py-4">Role</th>
                                <th class="px-6 py-4">PIN</th>
                                <th class="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                             ${users.map(u => `
                                <tr class="hover:bg-slate-50 transition-colors group">
                                    <td class="px-6 py-4 font-bold text-slate-800">${u.name}</td>
                                    <td class="px-6 py-4 text-slate-500">${u.username}</td>
                                    <td class="px-6 py-4">
                                        <span class="px-2 py-1 rounded text-xs font-bold ${u.role === 'admin' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'} uppercase">${u.role}</span>
                                    </td>
                                    <td class="px-6 py-4 font-mono">****</td>
                                    <td class="px-6 py-4 text-right">
                                         <div class="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onclick="editUser(${u.id})" class="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Edit">
                                                <i data-lucide="edit-3" class="w-4 h-4"></i>
                                            </button>
                                            <button onclick="deleteUser(${u.id})" class="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors ${u.username === 'admin' ? 'hidden' : ''}" title="Delete">
                                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                             `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
    document.getElementById('app-view').innerHTML = html;
}

function openUserModal(id = null) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in';
    modal.id = 'active-modal';

    (async () => {
        let data = { name: '', username: '', role: 'cashier', pin: '' };
        if (id) {
            data = await db.users.get(id);
        }

        modal.innerHTML = `
            <div class="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden pointer-events-auto">
                <div class="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <h3 class="font-bold text-lg text-slate-800">${id ? 'Edit User' : 'Add New User'}</h3>
                    <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
                </div>
                
                <form onsubmit="saveUser(event, ${id})" class="p-6 space-y-4">
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Full Name</label>
                        <input type="text" name="name" required value="${data.name}" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Username</label>
                        <input type="text" name="username" required value="${data.username}" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Role</label>
                        <select name="role" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                            <option value="cashier" ${data.role === 'cashier' ? 'selected' : ''}>Cashier</option>
                            <option value="admin" ${data.role === 'admin' ? 'selected' : ''}>Admin</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">${id ? 'New PIN (Leave empty to keep current)' : 'PIN Code (4 Digits)'}</label>
                        <input type="number" name="pin" ${id ? '' : 'required'} maxlength="4" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all font-mono text-center tracking-widest">
                    </div>

                    <div class="pt-2">
                        <button type="submit" class="w-full bg-slate-900 text-white font-bold py-3 rounded-xl hover:bg-slate-800 transition-all">
                            ${id ? 'Update User' : 'Create User'}
                        </button>
                    </div>
                </form>
            </div>
        `;
        document.getElementById('modal-container').appendChild(modal);
        lucide.createIcons();
    })();
}

function editUser(id) {
    openUserModal(id);
}

async function saveUser(e, id) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const pin = formData.get('pin');

    if (!id && pin.length < 4) {
        showToast('PIN must be 4 digits', 'error');
        return;
    }
    if (pin && pin.length < 4) {
        showToast('PIN must be 4 digits', 'error');
        return;
    }

    try {
        const userData = {
            name: formData.get('name'),
            username: formData.get('username'),
            role: formData.get('role')
        };

        if (pin) {
            userData.pin = pin;
        }

        if (id) {
            await db.users.update(id, userData);
            showToast('User updated successfully', 'success');
        } else {
            await db.users.add({ ...userData, pin: pin });
            showToast('User created successfully', 'success');
        }

        closeModal();
        renderUsers();
    } catch (err) {
        showToast('Error saving user', 'error');
    }
}

async function deleteUser(id) {
    if (confirm('Delete this user?')) {
        await db.users.delete(id);
        renderUsers();
        showToast('User deleted', 'info');
    }
}

// --- POS Section ---
async function renderPOS() {
    state.cart = [];
    state.priceType = 'retail';
    const products = await db.products.toArray();

    const html = `
        <div class="h-full flex flex-col md:flex-row bg-slate-100 animate-slide-in">
            <div class="flex-1 flex flex-col h-full bg-slate-50/50 overflow-hidden relative">
                <div class="p-4 bg-white border-b border-slate-200 shadow-sm z-10">
                    <div class="relative">
                        <i data-lucide="search" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400"></i>
                        <input type="text" id="pos-search-input" placeholder="Scan barcode or search products..." 
                            class="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all shadow-inner"
                            onkeyup="handlePOSSearch(this, event)">
                    </div>
                </div>
                
                <div id="pos-category-filter" class="px-4 py-2 bg-white border-b border-slate-200 flex gap-2 overflow-x-auto no-scrollbar">
                    ${await generateCategoryFilters(products)}
                </div>
                
                <div id="pos-product-list" class="flex-1 overflow-y-auto p-4 content-start">
                    <div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        ${generateProductCards(products)}
                    </div>
                </div>
            </div>

            <!-- Right Side: Cart -->
            <div class="w-full md:w-[400px] bg-white border-l border-slate-200 flex flex-col shadow-xl z-20">
                <div class="p-5 border-b border-slate-100 flex items-center justify-between">
                    <h2 class="font-bold text-lg flex items-center gap-2">
                        <i data-lucide="shopping-cart" class="w-5 h-5 text-primary"></i>
                        Current Sale
                    </h2>
                    <div class="bg-slate-100 p-1 rounded-lg flex text-xs font-semibold">
                        <button onclick="setPriceType('retail')" id="btn-retail" class="px-3 py-1.5 rounded-md text-white bg-primary shadow-sm transition-all">Retail</button>
                        <button onclick="setPriceType('wholesale')" id="btn-wholesale" class="px-3 py-1.5 rounded-md text-slate-500 hover:text-slate-800 transition-all">Wholesale</button>
                    </div>
                </div>

                <div id="cart-items" class="flex-1 overflow-y-auto p-4 space-y-3">
                    <div class="h-full flex flex-col items-center justify-center text-slate-400 space-y-3 opacity-60">
                        <i data-lucide="shopping-bag" class="w-12 h-12"></i>
                        <p>Cart is empty</p>
                    </div>
                </div>

                <div class="p-5 bg-slate-50 border-t border-slate-200">
                     <div class="flex justify-between mb-2 text-sm text-slate-500">
                        <span>Subtotal</span>
                        <span id="cart-subtotal" class="font-medium text-slate-800">LKR 0.00</span>
                    </div>

                    <!-- Voucher -->
                    <div class="mb-4 bg-white p-2 rounded-xl border border-slate-200">
                         <div class="flex gap-2">
                             <input type="text" id="voucher-input" placeholder="Voucher Code" class="flex-1 px-3 py-1 text-sm border-none outline-none uppercase font-black tracking-widest text-primary">
                             <button onclick="applyVoucher()" class="px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-bold transition-all">Apply</button>
                         </div>
                         <div id="voucher-status" class="text-[10px] mt-1 px-1 hidden font-bold"></div>
                    </div>
                    <div class="flex justify-between mb-4 items-center">
                        <span class="text-sm text-slate-500">Discount</span>
                        <div class="flex items-center gap-2">
                            <input type="number" id="discount-input" placeholder="0" class="w-20 px-2 py-1 text-right text-sm border border-slate-300 rounded focus:border-primary focus:outline-none" oninput="updateCartUI()">
                            <span class="text-xs font-bold text-slate-400">LKR</span>
                        </div>
                    </div>

                    <!-- Payment Method Toggle -->
                     <div class="flex justify-between mb-4 items-center">
                        <span class="text-sm text-slate-500">Payment</span>
                        <div class="bg-white border border-slate-200 p-0.5 rounded-lg flex text-xs font-medium shadow-sm">
                            <button onclick="setPaymentMethod('cash')" id="btn-pay-cash" class="px-3 py-1.5 rounded-md text-white bg-green-600 shadow-sm transition-all flex items-center gap-1">
                                <i data-lucide="banknote" class="w-3 h-3"></i> Cash
                            </button>
                            <button onclick="setPaymentMethod('card')" id="btn-pay-card" class="px-3 py-1.5 rounded-md text-slate-500 hover:text-slate-800 transition-all flex items-center gap-1">
                                <i data-lucide="credit-card" class="w-3 h-3"></i> Card
                            </button>
                        </div>
                    </div>
                    <div class="flex justify-between mb-6 pt-4 border-t border-slate-200 border-dashed">
                        <span class="font-bold text-lg text-slate-800">Total</span>
                        <span id="cart-total" class="font-bold text-2xl text-primary">LKR 0.00</span>
                    </div>
                    
                    <button onclick="processCheckout()" class="w-full bg-slate-900 text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-slate-300 hover:bg-slate-800 hover:scale-[1.02] active:scale-[0.98] transition-all">
                        <i data-lucide="check" class="w-5 h-5"></i>
                        Complete Sale
                    </button>
                </div>
            </div>
        </div>
        
        <div id="receipt-print-area" class="hidden"></div>
    `;
    document.getElementById('app-view').innerHTML = html;
    setPaymentMethod(state.paymentMethod || 'cash');
    setTimeout(() => document.getElementById('pos-search-input')?.focus(), 100);
}

async function handlePOSSearch(input, event) {
    const query = input.value.trim();

    // If Enter is pressed, try to exact match first
    if (event.key === 'Enter' && query) {
        const product = await db.products.get({ code: query });
        if (product) {
            addToCart(product.id, 1);
            input.value = '';
            showToast('Item scanned: ' + product.name, 'success');
            filterPOSProducts(''); // Reset filter
            return;
        }
    }

    // Normal filtering
    filterPOSProducts(query);
}

async function filterPOSProducts(query) {
    const products = await db.products.toArray();
    const q = query.toLowerCase();
    const filtered = products.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q)
    );

    // Update the grid
    const container = document.getElementById('pos-product-list');
    if (container) {
        container.innerHTML = `
            <div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                ${generateProductCards(filtered)}
            </div>
        `;
    }
}

function generateProductCards(products) {
    if (products.length === 0) return `<div class="col-span-full text-center py-10 text-slate-400">No products found.</div>`;

    return products.map(p => `
        <button onclick="addToCart(${p.id})" class="bg-white p-4 rounded-xl border border-slate-100 shadow-sm hover:shadow-md hover:border-primary/30 text-left transition-all group flex flex-col h-full relative overflow-hidden">
            <div class="absolute top-2 right-2 flex flex-col items-end gap-1 z-10">
                 <span class="text-[10px] font-bold bg-white/90 backdrop-blur-sm text-slate-500 px-1.5 py-0.5 rounded shadow-sm uppercase tracking-wider border border-slate-100">${p.code}</span>
            </div>
           
            <div class="w-full h-32 mb-3 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center overflow-hidden group-hover:scale-[1.02] transition-transform duration-300">
                ${p.image ?
            `<img src="${p.image}" class="w-full h-full object-cover">` :
            `<i data-lucide="box" class="w-8 h-8"></i>`
        }
            </div>
            
            <h3 class="font-bold text-slate-800 text-sm mb-1 leading-snug line-clamp-2">${p.name}</h3>
            <div class="mt-auto pt-2 flex items-end justify-between w-full">
                <div class="flex flex-col">
                    <span class="text-[10px] text-slate-400">Stock: ${p.stock}</span>
                    <span class="font-bold text-primary">${formatCurrency(p.retailPrice)}</span>
                </div>
                 <div class="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity translate-y-2 group-hover:translate-y-0">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                </div>
            </div>
        </button>
    `).join('');
}

async function filterPOSProducts(query) {
    const all = await db.products.toArray();
    const q = query.toLowerCase();

    let filtered = all.filter(p => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));

    if (state.selectedCategory !== 'All') {
        filtered = filtered.filter(p => p.category === state.selectedCategory);
    }

    const container = document.querySelector('#pos-product-list > div');
    if (container) {
        container.innerHTML = generateProductCards(filtered);
        lucide.createIcons();
    }
}

async function generateCategoryFilters(products) {
    const categories = ['All', ...new Set(products.map(p => p.category).filter(c => c))];
    return categories.map(cat => `
        <button onclick="setPOSCategory('${cat}')" 
            class="px-4 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap
            ${state.selectedCategory === cat ? 'bg-primary text-white shadow-md' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}">
            ${cat}
        </button>
    `).join('');
}

async function setPOSCategory(cat) {
    state.selectedCategory = cat;
    const products = await db.products.toArray();

    // Update Filter UI
    const filterContainer = document.getElementById('pos-category-filter');
    if (filterContainer) {
        filterContainer.innerHTML = await generateCategoryFilters(products);
    }

    filterPOSProducts(document.getElementById('pos-search-input').value);
}

async function addToCart(id) {
    const product = await db.products.get(id);
    if (!product) return;

    if (product.stock <= 0) {
        showToast(`"${product.name}" is out of stock!`, 'error');
        return;
    }

    const existing = state.cart.find(item => item.id === id);
    if (existing) {
        if (existing.qty + 1 > product.stock) {
            showToast('Cannot add more than available stock', 'error');
            return;
        }
        existing.qty++;
    } else {
        state.cart.push({ ...product, qty: 1 });
    }
    updateCartUI();
}

function removeFromCart(id) {
    state.cart = state.cart.filter(item => item.id !== id);
    updateCartUI();
}

function updateCartQty(id, delta) {
    const item = state.cart.find(i => i.id === id);
    if (item) {
        const newQty = item.qty + delta;
        if (newQty <= 0) {
            removeFromCart(id);
        } else if (newQty > item.stock) {
            showToast('Stock limit reached', 'error');
        } else {
            item.qty = newQty;
            updateCartUI();
        }
    }
}

function setPaymentMethod(method) {
    state.paymentMethod = method;
    const cashBtn = document.getElementById('btn-pay-cash');
    const cardBtn = document.getElementById('btn-pay-card');

    if (!cashBtn || !cardBtn) return;

    if (method === 'cash') {
        cashBtn.className = 'px-3 py-1.5 rounded-md text-white bg-green-600 shadow-sm transition-all flex items-center gap-1';
        cardBtn.className = 'px-3 py-1.5 rounded-md text-slate-500 hover:text-slate-800 transition-all flex items-center gap-1';
    } else {
        cashBtn.className = 'px-3 py-1.5 rounded-md text-slate-500 hover:text-slate-800 transition-all flex items-center gap-1';
        cardBtn.className = 'px-3 py-1.5 rounded-md text-white bg-blue-600 shadow-sm transition-all flex items-center gap-1';
    }
}

function setPriceType(type) {
    state.priceType = type;

    const retailBtn = document.getElementById('btn-retail');
    const wholesaleBtn = document.getElementById('btn-wholesale');

    if (type === 'retail') {
        retailBtn.className = 'px-3 py-1.5 rounded-md text-white bg-primary shadow-sm transition-all';
        wholesaleBtn.className = 'px-3 py-1.5 rounded-md text-slate-500 hover:text-slate-800 transition-all';
    } else {
        retailBtn.className = 'px-3 py-1.5 rounded-md text-slate-500 hover:text-slate-800 transition-all';
        wholesaleBtn.className = 'px-3 py-1.5 rounded-md text-white bg-slate-800 shadow-sm transition-all';
    }

    updateCartUI();
    showToast(`Switched to ${type} pricing`, 'info');
}

async function applyVoucher() {
    const input = document.getElementById('voucher-input');
    const code = input.value.trim().toUpperCase();
    const statusEl = document.getElementById('voucher-status');

    if (!code) {
        state.appliedVoucher = null;
        if (statusEl) statusEl.classList.add('hidden');
        updateCartUI();
        return;
    }

    const voucher = await db.vouchers.where('code').equalsIgnoreCase(code).first();

    if (voucher && voucher.isActive) {
        state.appliedVoucher = voucher;
        statusEl.innerText = `APPLIED: ${voucher.amount}${voucher.type === 'percent' ? '%' : ' LKR'} OFF`;
        statusEl.className = "text-[10px] mt-1 px-1 font-bold text-green-600 uppercase";
        statusEl.classList.remove('hidden');
        showToast('Voucher applied!', 'success');
        updateCartUI();
    } else {
        state.appliedVoucher = null;
        statusEl.innerText = "INVALID CODE";
        statusEl.className = "text-[10px] mt-1 px-1 font-bold text-red-600 uppercase";
        statusEl.classList.remove('hidden');
        showToast('Invalid or inactive voucher', 'error');
        updateCartUI();
    }
}

function updateCartUI() {
    const container = document.getElementById('cart-items');

    if (state.cart.length === 0) {
        container.innerHTML = `
            <div class="h-full flex flex-col items-center justify-center text-slate-400 space-y-3 opacity-60">
                <i data-lucide="shopping-bag" class="w-12 h-12"></i>
                <p>Cart is empty</p>
            </div>
        `;
        document.getElementById('cart-subtotal').innerText = formatCurrency(0);
        document.getElementById('cart-total').innerText = formatCurrency(0);
        state.appliedVoucher = null;
        lucide.createIcons();
        return;
    }

    let subtotal = 0;

    container.innerHTML = state.cart.map(item => {
        const price = state.priceType === 'retail' ? item.retailPrice : item.wholesalePrice;
        const total = price * item.qty;
        subtotal += total;

        return `
            <div class="flex items-center gap-3 bg-slate-50 p-3 rounded-lg border border-slate-100 group transition-all">
                 <div class="flex-1 min-w-0">
                    <h4 class="font-semibold text-sm text-slate-800 truncate uppercase">${item.name}</h4>
                    <p class="text-xs text-slate-500">${formatCurrency(price)} x ${item.qty}</p>
                </div>
                <div class="text-right">
                    <p class="font-bold text-sm text-slate-800">${formatCurrency(total)}</p>
                    <div class="flex items-center gap-2 mt-1">
                        <button onclick="updateCartQty(${item.id}, -1)" class="w-5 h-5 flex items-center justify-center rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors">
                             <i data-lucide="minus" class="w-3 h-3"></i>
                        </button>
                        <span class="text-xs font-bold w-4 text-center">${item.qty}</span>
                        <button onclick="updateCartQty(${item.id}, 1)" class="w-5 h-5 flex items-center justify-center rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors">
                             <i data-lucide="plus" class="w-3 h-3"></i>
                        </button>
                    </div>
                </div>
                 <button onclick="removeFromCart(${item.id})" class="text-slate-300 hover:text-red-500 transition-colors">
                    <i data-lucide="x" class="w-4 h-4"></i>
                </button>
            </div>
        `;
    }).join('');

    const discountInput = document.getElementById('discount-input');
    const manualDiscount = parseFloat(discountInput?.value) || 0;

    let voucherDiscount = 0;
    if (state.appliedVoucher) {
        if (state.appliedVoucher.type === 'percent') {
            voucherDiscount = (subtotal * state.appliedVoucher.amount) / 100;
        } else {
            voucherDiscount = state.appliedVoucher.amount;
        }
    }

    const totalDiscount = manualDiscount + voucherDiscount;
    const finalTotal = Math.max(0, subtotal - totalDiscount);

    document.getElementById('cart-subtotal').innerText = formatCurrency(subtotal);
    document.getElementById('cart-total').innerText = formatCurrency(finalTotal);

    lucide.createIcons();
}

async function processCheckout() {
    if (state.cart.length === 0) {
        showToast('Cart is empty', 'error');
        return;
    }

    const manualDiscount = parseFloat(document.getElementById('discount-input')?.value) || 0;
    let subtotal = 0;
    const itemsRecord = state.cart.map(i => {
        const price = state.priceType === 'retail' ? i.retailPrice : i.wholesalePrice;
        subtotal += price * i.qty;
        return {
            productId: i.id,
            name: i.name,
            qty: i.qty,
            price: price,
            total: price * i.qty
        };
    });

    let voucherDiscount = 0;
    if (state.appliedVoucher) {
        if (state.appliedVoucher.type === 'percent') {
            voucherDiscount = (subtotal * state.appliedVoucher.amount) / 100;
        } else {
            voucherDiscount = state.appliedVoucher.amount;
        }
    }
    const discount = manualDiscount + voucherDiscount;
    const total = Math.max(0, subtotal - discount);

    const sale = {
        date: new Date(),
        items: itemsRecord,
        subtotal: subtotal,
        discount: discount,
        total: total,
        type: state.priceType,
        paymentMethod: state.paymentMethod || 'cash',
        cashier: state.currentUser ? state.currentUser.name : 'Unknown',
        voucherCode: state.appliedVoucher ? state.appliedVoucher.code : null
    };

    try {
        await db.transaction('rw', db.products, db.sales, async () => {
            for (const item of state.cart) {
                const product = await db.products.get(item.id);
                if (product.stock < item.qty) throw new Error(`${product.name} has insufficient stock.`);
                await db.products.update(item.id, { stock: product.stock - item.qty });
            }
            const saleId = await db.sales.add(sale);
            printReceipt({ id: saleId, ...sale });
            state.cart = [];
            state.appliedVoucher = null;
            if (document.getElementById('discount-input')) document.getElementById('discount-input').value = '';
            setPriceType('retail'); // Reset
            setPaymentMethod('cash'); // Reset
            showToast('Transaction successful!', 'success');

            const currentSearch = document.querySelector('input[placeholder="Search products..."]')?.value || "";
            filterPOSProducts(currentSearch);
        });
    } catch (err) {
        console.error(err);
        showToast(err.message, 'error');
    }
}

function printReceipt(sale) {
    const receiptHTML = `
        <div style="font-family: 'Courier New', Courier, monospace; width: 300px; margin: 0 auto; padding: 20px 10px; text-align: center; color: black; background: white;">
            <!-- Logo Section -->
            <div style="display: flex; justify-content: center; margin-bottom: 10px;">
                <img src="logo.png" style="width: 80px; height: auto;" onerror="this.style.display='none'">
            </div>
            
            <h2 style="margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -1px;">STUNNWOOD</h2>
            <p style="font-size: 10px; margin: 2px 0 15px 0; text-transform: uppercase;">Quality Is Trademark</p>
            
            <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 5px;">
                <span>Bill #: ${sale.id}</span>
                <span>${new Date(sale.date).toLocaleDateString()}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 10px;">
                <span>Cashier: ${sale.cashier}</span>
                <span>${new Date(sale.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
             <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 10px;">
                <span>Method: ${sale.paymentMethod ? sale.paymentMethod.toUpperCase() : 'CASH'}</span>
            </div>
            
            <hr style="border-top: 1px dashed black; margin: 5px 0;">
            
            <table style="width: 100%; font-size: 12px; text-align: left; border-collapse: collapse;">
                <tr style="font-size: 10px; font-weight: bold; border-bottom: 1px dashed #ccc;">
                    <td style="padding: 5px 0;">ITEM</td>
                    <td style="text-align: right; padding: 5px 0;">TOTAL</td>
                </tr>
                ${sale.items.map(i => `
                    <tr>
                        <td colspan="2" style="padding-top: 5px; font-weight: 600;">${i.name}</td>
                    </tr>
                    <tr>
                        <td style="padding-bottom: 5px; font-size: 11px; padding-left: 10px;">
                            ${i.qty} x ${i.price.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                        </td>
                        <td style="text-align: right; padding-bottom: 5px; font-weight: 600;">${i.total.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</td>
                    </tr>
                `).join('')}
            </table>
            
            <hr style="border-top: 1px dashed black; margin: 10px 0;">
            
            <div style="font-size: 12px; display: flex; justify-content: space-between; margin-bottom: 3px;">
                <span>Subtotal:</span>
                <span>${sale.subtotal.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
            </div>
            ${sale.discount > 0 ? `
            <div style="font-size: 12px; display: flex; justify-content: space-between; margin-bottom: 3px; color: black;">
                <span>Discount:</span>
                <span>-${sale.discount.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
            </div>
            ` : ''}
            
            <div style="font-size: 18px; font-weight: 800; margin-top: 10px; display: flex; justify-content: space-between; border-top: 2px solid black; border-bottom: 2px solid black; padding: 5px 0;">
                <span>TOTAL:</span>
                <span>LKR ${sale.total.toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
            </div>
            
            <div style="margin-top: 20px; font-size: 10px; text-align: center;">
                <p>Thank you for shopping with us!</p>
                <p>No Returns or Refunds.</p>
                <p style="margin-top: 5px;">Powered by powerbackup.lk</p>
            </div>
        </div>
    `;

    const printArea = document.getElementById('receipt-print-area');
    printArea.innerHTML = receiptHTML;
    setTimeout(() => window.print(), 500);
}

// --- Reports ---
async function renderReports() {
    const sales = await db.sales.reverse().toArray();

    const html = `
        <div class="h-full flex flex-col bg-slate-50 animate-fade-in">
             <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shrink-0">
                <div>
                    <h2 class="text-xl font-bold text-slate-800">Sales History</h2>
                    <p class="text-xs text-slate-500">View past transactions</p>
                </div>
                <div class="flex gap-2">
                    <button onclick="exportReports('excel')" class="flex items-center gap-2 px-3 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 transition-all">
                        <i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Export Excel
                    </button>
                    <button onclick="exportReports('pdf')" class="flex items-center gap-2 px-3 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition-all">
                        <i data-lucide="file-text" class="w-4 h-4"></i> Export PDF
                    </button>
                </div>
            </header>
            
            <div class="p-6 overflow-y-auto">
                 <div class="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                    <table class="w-full text-left text-sm text-slate-600">
                        <thead class="bg-slate-50 text-slate-400 font-medium uppercase text-xs">
                            <tr>
                                <th class="px-6 py-4">Date</th>
                                <th class="px-6 py-4">Cashier</th>
                                <th class="px-6 py-4">Items</th>
                                <th class="px-6 py-4">Type</th>
                                <th class="px-6 py-4">Method</th>
                                <th class="px-6 py-4 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                             ${sales.length === 0 ? `<tr><td colspan="6" class="px-6 py-12 text-center text-slate-400">No sales recorded yet.</td></tr>` :
            sales.map(s => `
                                <tr class="hover:bg-slate-50 transition-colors">
                                    <td class="px-6 py-4">
                                        <div class="font-medium text-slate-800">${new Date(s.date).toLocaleDateString()}</div>
                                        <div class="text-xs text-slate-400">${new Date(s.date).toLocaleTimeString()}</div>
                                    </td>
                                    <td class="px-6 py-4 text-slate-500">${s.cashier || 'Unknown'}</td>
                                    <td class="px-6 py-4">${s.items.length} items</td>
                                    <td class="px-6 py-4">
                                        <span class="px-2 py-1 rounded text-xs font-bold ${s.type === 'retail' ? 'bg-blue-50 text-blue-600' : 'bg-purple-50 text-purple-600'} uppercase">${s.type}</span>
                                    </td>
                                    <td class="px-6 py-4">
                                        <span class="px-2 py-1 rounded text-xs font-bold ${s.paymentMethod === 'card' ? 'bg-indigo-50 text-indigo-600' : 'bg-green-50 text-green-600'} uppercase">${s.paymentMethod || 'cash'}</span>
                                    </td>
                                    <td class="px-6 py-4 text-right font-bold text-slate-800">${formatCurrency(s.total)}</td>
                                </tr>
                             `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
    document.getElementById('app-view').innerHTML = html;
}

// --- Modals & Data Management (Existing logic reused) --
// All existing modal logic retained below...

function openProductModal(id = null) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in';
    modal.id = 'active-modal';

    (async () => {
        let data = { name: '', code: '', retailPrice: '', wholesalePrice: '', stock: '', image: '' };
        if (id) {
            data = await db.products.get(id);
        }

        modal.innerHTML = `
            <div class="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden transform scale-100 transition-all pointer-events-auto max-h-[90vh] overflow-y-auto">
                <div class="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <h3 class="font-bold text-lg text-slate-800">${id ? 'Edit Product' : 'Add New Product'}</h3>
                    <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
                </div>
                
                <form id="product-form" onsubmit="saveProduct(event, ${id})" class="p-6 space-y-4">
                    <!-- Image Upload -->
                    <div class="flex justify-center mb-4">
                        <div class="relative w-32 h-32 rounded-xl bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden group hover:border-primary transition-colors cursor-pointer" onclick="document.getElementById('product-image-input').click()">
                            <img id="image-preview" src="${data.image || ''}" class="w-full h-full object-cover ${data.image ? '' : 'hidden'}">
                            <div id="image-placeholder" class="flex flex-col items-center text-slate-400 ${data.image ? 'hidden' : ''}">
                                <i data-lucide="image-plus" class="w-8 h-8 mb-1"></i>
                                <span class="text-[10px] uppercase font-bold">Add Photo</span>
                            </div>
                            <input type="file" id="product-image-input" name="image" accept="image/*" class="hidden" onchange="previewImage(this)">
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Product Name</label>
                        <input type="text" name="name" required value="${data.name}" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                    </div>
                    
                    <div class="grid grid-cols-2 gap-4">
                         <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Code/SKU</label>
                            <div class="flex gap-2">
                                <input type="text" name="code" id="product-code" required value="${data.code}" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                                <button type="button" onclick="generateBarcode()" class="bg-slate-100 hover:bg-slate-200 text-slate-600 px-3 rounded-xl transition-colors" title="Generate Barcode">
                                    <i data-lucide="scan-barcode" class="w-5 h-5"></i>
                                </button>
                            </div>
                        </div>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Stock Qty</label>
                            <input type="number" name="stock" required value="${data.stock}" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Category</label>
                            <select name="category" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                                <option value="">Select Category</option>
                                ${(await db.categories.toArray()).map(c => `<option value="${c.name}" ${data.category === c.name ? 'selected' : ''}>${c.name}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    
                     <div class="grid grid-cols-2 gap-4">
                         <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Retail Price</label>
                            <input type="number" name="retailPrice" step="0.01" required value="${data.retailPrice}" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                        </div>
                         <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Wholesale Price</label>
                            <input type="number" name="wholesalePrice" step="0.01" required value="${data.wholesalePrice}" class="w-full px-4 py-2 rounded-xl border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all">
                        </div>
                    </div>

                    <div class="pt-4">
                        <button type="submit" class="w-full bg-slate-900 text-white font-bold py-3 rounded-xl hover:bg-slate-800 transform active:scale-[0.98] transition-all">
                            Save Product
                        </button>
                    </div>
                </form>
            </div>
        `;
        document.getElementById('modal-container').appendChild(modal);
        lucide.createIcons();
    })();
}

function previewImage(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = function (e) {
            document.getElementById('image-preview').src = e.target.result;
            document.getElementById('image-preview').classList.remove('hidden');
            document.getElementById('image-placeholder').classList.add('hidden');
        }
        reader.readAsDataURL(input.files[0]);
    }
}

function generateBarcode() {
    const random = Math.floor(Math.random() * 90000000) + 10000000;
    document.getElementById('product-code').value = random;
}

function printLabel(product) {
    const labelHTML = `
        <div class="print-label-area" onclick="this.remove()">
            <div class="bg-white p-8 rounded-2xl shadow-2xl flex flex-col items-center animate-fade-in" onclick="event.stopPropagation()">
                <div id="printable-label" class="border border-slate-300 p-4 rounded text-center w-[300px]">
                    <h3 class="font-bold text-lg mb-1">STUNNWOOD</h3>
                    <p class="text-sm truncate mb-2 px-2">${product.name}</p>
                    <svg id="barcode-${product.id}"></svg>
                    <p class="font-bold text-lg mt-1">${formatCurrency(product.retailPrice)}</p>
                </div>
                <div class="mt-6 flex gap-4 w-full">
                    <button onclick="document.querySelector('.print-label-area').remove()" class="flex-1 px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-50">Cancel</button>
                    <button onclick="window.print()" class="flex-1 bg-primary text-white px-4 py-2 rounded-xl hover:bg-amber-700 shadow-lg shadow-amber-200">Print Label</button>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', labelHTML);
    JsBarcode(`#barcode-${product.id}`, product.code, {
        format: "CODE128",
        lineColor: "#000",
        width: 2,
        height: 50,
        displayValue: true
    });
}

function editProduct(id) {
    openProductModal(id);
}

function closeModal() {
    const modal = document.getElementById('active-modal');
    if (modal) {
        modal.classList.add('opacity-0');
        setTimeout(() => modal.remove(), 200);
    }
}

async function saveProduct(e, id) {
    e.preventDefault();
    const formData = new FormData(e.target);

    // Handle Image
    let imageData = null;
    const imageFile = document.getElementById('product-image-input').files[0];

    if (imageFile) {
        imageData = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(imageFile);
        });
    } else {
        // Keep existing image if editing and no new one selected
        if (id) {
            const existing = await db.products.get(id);
            imageData = existing.image;
        }
    }

    const data = {
        name: formData.get('name'),
        code: formData.get('code'),
        retailPrice: parseFloat(formData.get('retailPrice')),
        wholesalePrice: parseFloat(formData.get('wholesalePrice')),
        stock: parseInt(formData.get('stock')),
        category: formData.get('category') || 'Uncategorized',
        image: imageData
    };

    try {
        if (id) {
            await db.products.update(id, data);
            showToast('Product updated successfully', 'success');
        } else {
            await db.products.add(data);
            showToast('Product added successfully', 'success');
        }
        closeModal();
        renderInventory();
    } catch (err) {
        showToast('Error saving product: ' + err.message, 'error');
    }
}

async function deleteProduct(id) {
    if (confirm('Are you sure you want to delete this product?')) {
        await db.products.delete(id);
        renderInventory();
        showToast('Product deleted', 'info');
    }
}

function updateBackupUI() {
    state.lastBackup = localStorage.getItem('last_backup_time') || 'Never';
    const el = document.getElementById('last-backup-text');
    if (el) el.innerText = state.lastBackup;
}

async function backupData() {
    const products = await db.products.toArray();
    const sales = await db.sales.toArray();
    const users = await db.users.toArray();
    const vouchers = await db.vouchers.toArray();
    const categories = await db.categories.toArray();
    const data = { products, sales, users, vouchers, categories, exportDate: new Date() };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `STUNNWOOD_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();

    // Update last backup time
    const now = new Date().toLocaleString();
    localStorage.setItem('last_backup_time', now);
    updateBackupUI();
    showToast('Backup downloaded', 'success');
}

async function restoreData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';

    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!confirm('WARNING: This will replace all current data with the backup! Are you sure?')) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const data = JSON.parse(event.target.result);

                await db.transaction('rw', db.products, db.sales, db.users, db.vouchers, async () => {
                    await db.products.clear();
                    await db.sales.clear();
                    await db.users.clear();
                    await db.vouchers.clear();
                    await db.categories.clear();

                    if (data.products) await db.products.bulkAdd(data.products);
                    if (data.sales) await db.sales.bulkAdd(data.sales);
                    if (data.users) await db.users.bulkAdd(data.users);
                    if (data.vouchers) await db.vouchers.bulkAdd(data.vouchers);
                    if (data.categories) await db.categories.bulkAdd(data.categories);
                });

                showToast('Data restored successfully!', 'success');
                setTimeout(() => window.location.reload(), 1500);
            } catch (err) {
                console.error(err);
                showToast('Invalid backup file', 'error');
            }
        };
        reader.readAsText(file);
    };

    input.click();
}

// --- Vouchers Logic ---
async function renderVouchers() {
    const vouchers = await db.vouchers.toArray();
    const html = `
        <div class="h-full flex flex-col bg-slate-50 animate-fade-in">
            <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shrink-0">
                <div>
                    <h2 class="text-xl font-bold text-slate-800">Vouchers & Coupons</h2>
                    <p class="text-xs text-slate-500">Manage discounts for customers</p>
                </div>
                <button onclick="openVoucherModal()" class="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl font-bold hover:bg-amber-700 transition-all shadow-lg shadow-amber-200">
                    <i data-lucide="plus" class="w-5 h-5"></i> Add Voucher
                </button>
            </header>
            <div class="p-6 overflow-y-auto">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                    ${vouchers.length === 0 ? '<div class="col-span-full text-center py-20 text-slate-400 italic">No vouchers created yet.</div>' :
            vouchers.map(v => `
                            <div class="bg-white p-6 rounded-2xl border-2 border-dashed ${v.isActive ? 'border-amber-200' : 'border-slate-200 opacity-60'} relative group cursor-default">
                                <div class="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onclick="deleteVoucher(${v.id})" class="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                                    </button>
                                </div>
                                <div class="flex items-center gap-4 mb-4">
                                    <div class="w-12 h-12 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center">
                                        <i data-lucide="ticket" class="w-6 h-6"></i>
                                    </div>
                                    <div>
                                        <h3 class="font-bold text-lg text-slate-800 tracking-wider">${v.code}</h3>
                                        <span class="text-xs font-bold ${v.isActive ? 'text-green-500' : 'text-slate-400'} underline uppercase">${v.isActive ? 'Active' : 'Inactive'}</span>
                                    </div>
                                </div>
                                <div class="flex justify-between items-end">
                                    <div class="text-2xl font-black text-slate-800">
                                        ${v.amount}${v.type === 'percent' ? '%' : ' LKR'}
                                        <p class="text-[10px] text-slate-400 font-medium uppercase mt-1">Discount Value</p>
                                    </div>
                                </div>
                            </div>
                        `).join('')
        }
                </div>
            </div>
        </div>
    `;
    document.getElementById('app-view').innerHTML = html;
    lucide.createIcons();
}

function openVoucherModal() {
    const modal = document.createElement('div');
    modal.id = 'active-modal';
    modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity duration-300';
    modal.innerHTML = `
        <div class="bg-white rounded-3xl w-full max-w-md shadow-2xl animate-fade-in overflow-hidden">
            <div class="bg-slate-900 px-6 py-6 text-white flex justify-between items-center">
                <h3 class="text-lg font-bold">New Voucher</h3>
                <button onclick="closeModal()" class="text-slate-400 hover:text-white transition-colors">
                    <i data-lucide="x" class="w-6 h-6"></i>
                </button>
            </div>
            <form onsubmit="saveVoucher(event)" class="p-6 space-y-4">
                <div>
                    <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Voucher Code</label>
                    <input type="text" name="code" placeholder="e.g. SAVE10" required class="w-full px-4 py-2 rounded-xl border border-slate-200 uppercase font-black tracking-widest outline-none focus:border-primary">
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Discount Type</label>
                        <select name="type" class="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:border-primary">
                            <option value="amount">Fixed LKR</option>
                            <option value="percent">Percentage %</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Amount/Value</label>
                        <input type="number" name="amount" step="0.01" required class="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:border-primary">
                    </div>
                </div>
                <button type="submit" class="w-full bg-slate-900 text-white font-bold py-3 rounded-xl transform active:scale-95 transition-all mt-4">Create Voucher</button>
            </form>
        </div>
    `;
    document.getElementById('modal-container').appendChild(modal);
    lucide.createIcons();
}

async function saveVoucher(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = {
        code: formData.get('code').toUpperCase(),
        type: formData.get('type'),
        amount: parseFloat(formData.get('amount')),
        isActive: true
    };
    await db.vouchers.add(data);
    closeModal();
    renderVouchers();
    showToast('Voucher created successfully', 'success');
}

async function deleteVoucher(id) {
    if (confirm('Delete this voucher?')) {
        await db.vouchers.delete(id);
        renderVouchers();
        showToast('Voucher deleted', 'info');
    }
}

// --- Categories Logic ---
async function renderCategories() {
    const categories = await db.categories.toArray();
    const html = `
        <div class="h-full flex flex-col bg-slate-50 animate-fade-in">
            <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shrink-0">
                <div>
                    <h2 class="text-xl font-bold text-slate-800">Categories</h2>
                    <p class="text-xs text-slate-500">Organize your products by type</p>
                </div>
                <button onclick="openCategoryModal()" class="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl font-bold hover:bg-amber-700 transition-all shadow-lg shadow-amber-200">
                    <i data-lucide="plus" class="w-5 h-5"></i> Add Category
                </button>
            </header>
            <div class="p-6 overflow-y-auto">
                <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
                    ${categories.length === 0 ? '<div class="col-span-full text-center py-20 text-slate-400 italic">No categories created yet.</div>' :
            categories.map(c => `
                            <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm group hover:shadow-md transition-all relative">
                                <div class="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onclick="deleteCategory(${c.id})" class="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                                    </button>
                                </div>
                                <div class="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center mb-4">
                                    <i data-lucide="tag" class="w-6 h-6"></i>
                                </div>
                                <h3 class="font-bold text-lg text-slate-800 capitalize">${c.name}</h3>
                            </div>
                        `).join('')
        }
                </div>
            </div>
        </div>
    `;
    document.getElementById('app-view').innerHTML = html;
    lucide.createIcons();
}

function openCategoryModal() {
    const modal = document.createElement('div');
    modal.id = 'active-modal';
    modal.className = 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity duration-300';
    modal.innerHTML = `
        <div class="bg-white rounded-3xl w-full max-w-sm shadow-2xl animate-fade-in overflow-hidden">
            <div class="bg-slate-900 px-6 py-6 text-white flex justify-between items-center">
                <h3 class="text-lg font-bold">New Category</h3>
                <button onclick="closeModal()" class="text-slate-400 hover:text-white transition-colors">
                    <i data-lucide="x" class="w-6 h-6"></i>
                </button>
            </div>
            <form onsubmit="saveCategory(event)" class="p-6 space-y-4">
                <div>
                    <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Category Name</label>
                    <input type="text" name="name" placeholder="e.g. Toys" required class="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:border-primary font-bold">
                </div>
                <button type="submit" class="w-full bg-slate-900 text-white font-bold py-3 rounded-xl transform active:scale-95 transition-all mt-4">Save Category</button>
            </form>
        </div>
    `;
    document.getElementById('modal-container').appendChild(modal);
    lucide.createIcons();
}

async function saveCategory(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = {
        name: formData.get('name').trim()
    };

    const existing = await db.categories.where('name').equalsIgnoreCase(data.name).first();
    if (existing) {
        showToast('Category already exists', 'error');
        return;
    }

    await db.categories.add(data);
    closeModal();
    renderCategories();
    showToast('Category created successfully', 'success');
}

async function deleteCategory(id) {
    if (confirm('Delete this category? This will NOT delete products in this category.')) {
        await db.categories.delete(id);
        renderCategories();
        showToast('Category deleted', 'info');
    }
}

// --- Settings Logic ---
function checkUpdatesManually() {
    showToast('Checking for updates...', 'info');
    if (window.electronAPI) {
        window.electronAPI.checkForUpdates();
    } else {
        setTimeout(() => showToast('Update system not available in browser mode', 'error'), 1000);
    }
}

function applyOfflineUpdate() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.js';
    input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const code = event.target.result;
            if (code.length < 100) {
                showToast('Invalid patch file (too small)', 'error');
                return;
            }
            localStorage.setItem('system_patch_code', code);
            showToast('Offline patch applied! Restarting...', 'success');
            setTimeout(() => window.location.reload(), 2000);
        };
        reader.readAsText(file);
    };
    input.click();
}

function resetUpdate() {
    if (confirm('Are you sure you want to remove all patches and reset to factory version?')) {
        localStorage.removeItem('system_patch_code');
        showToast('System reset success! Restarting...', 'info');
        setTimeout(() => window.location.reload(), 2000);
    }
}

function renderSettings() {
    const html = `
        <div class="h-full flex flex-col bg-slate-50 animate-fade-in">
            <header class="bg-white border-b border-slate-200 px-6 py-4 shrink-0">
                <h2 class="text-xl font-bold text-slate-800">System Settings</h2>
                <p class="text-xs text-slate-500">Configure your POS experience</p>
            </header>
            <div class="p-8 max-w-4xl mx-auto w-full space-y-8 overflow-y-auto">
                <div class="bg-white p-8 rounded-3xl border border-slate-100 shadow-xl overflow-hidden relative">
                    <div class="relative flex items-center gap-6 mb-8">
                         <div class="w-16 h-16 bg-primary text-white rounded-2xl flex items-center justify-center shadow-lg shadow-amber-200">
                            <i data-lucide="cpu" class="w-8 h-8"></i>
                        </div>
                        <div>
                            <h3 class="text-2xl font-black text-slate-800">STUNNWOOD POS</h3>
                            <div class="flex flex-col gap-0.5 mt-1">
                                <p class="text-slate-500 font-bold uppercase tracking-widest text-[10px]">Current Version: <span class="text-slate-800">${state.version}</span></p>
                                <p class="text-slate-500 font-bold uppercase tracking-widest text-[10px]">Latest Version: <span class="${state.version === state.latestVersion ? 'text-green-600' : 'text-primary animate-pulse'}">${state.latestVersion || 'Checking...'}</span></p>
                            </div>
                            <p class="text-slate-400 text-[10px] uppercase tracking-widest mt-2">Released: ${state.releaseDate}</p>
                            <p class="text-primary font-black text-[10px] uppercase tracking-widest mt-1">Developer: ${state.developer}</p>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                         <div class="space-y-4">
                            <div class="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
                                <span class="text-sm font-bold text-slate-500 uppercase tracking-wider">Language</span>
                                <select class="bg-transparent font-bold text-slate-800 outline-none cursor-pointer">
                                    <option>English (US)</option>
                                    <option>Sinhala (SI)</option>
                                </select>
                            </div>
                            <div class="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
                                <div class="flex flex-col">
                                    <span class="text-sm font-bold text-slate-500 uppercase tracking-wider">System Update</span>
                                    <span class="text-[10px] text-slate-400">Check for the latest version</span>
                                </div>
                                <button onclick="checkUpdatesManually()" class="bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-amber-700 transition-all flex items-center gap-2">
                                    <i data-lucide="refresh-cw" class="w-3 h-3"></i> Online Update
                                </button>
                            </div>
                            <div class="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
                                <div class="flex flex-col">
                                    <span class="text-sm font-bold text-slate-500 uppercase tracking-wider">Offline Patch</span>
                                    <span class="text-[10px] text-slate-400">Upload a .js file to update</span>
                                </div>
                                <div class="flex gap-2">
                                    <button onclick="applyOfflineUpdate()" class="p-2 bg-slate-200 text-slate-600 rounded-xl hover:bg-slate-300 transition-all" title="Upload Patch">
                                        <i data-lucide="upload" class="w-4 h-4"></i>
                                    </button>
                                    ${localStorage.getItem('system_patch_code') ? `
                                        <button onclick="resetUpdate()" class="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 transition-all" title="Reset to Default">
                                            <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
                                        </button>
                                    ` : ''}
                                </div>
                            </div>
                         </div>
                         <div class="p-6 bg-slate-900 rounded-3xl text-white flex flex-col justify-between">
                            <div>
                                <p class="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Last Data Backup</p>
                                <h4 class="text-lg font-bold">${state.lastBackup}</h4>
                            </div>
                            <button onclick="backupData(); setTimeout(renderSettings, 100);" class="mt-4 w-full bg-white text-slate-900 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-100 transition-all">
                                <i data-lucide="save" class="w-4 h-4"></i> Backup Now
                            </button>
                         </div>
                    </div>
                </div>
                <div class="bg-red-50 p-6 rounded-2xl border border-red-100">
                    <h4 class="text-red-600 font-bold mb-2 flex items-center gap-2">
                        <i data-lucide="alert-octagon" class="w-4 h-4"></i> Danger Zone
                    </h4>
                    <button onclick="restoreData()" class="flex items-center gap-2 bg-white text-red-600 border border-red-200 px-4 py-2 rounded-xl text-xs font-bold hover:bg-red-50 transition-all">
                        <i data-lucide="upload-cloud" class="w-4 h-4"></i> Restore From File
                    </button>
                </div>
            </div>
        </div>
    `;
    document.getElementById('app-view').innerHTML = html;
    lucide.createIcons();
}

// --- Export Functionality ---
async function exportReports(format) {
    const sales = await db.sales.toArray();
    if (sales.length === 0) {
        showToast('No sales data to export', 'error');
        return;
    }
    const data = sales.map(s => ({
        Date: new Date(s.date).toLocaleString(),
        Cashier: s.cashier || 'Unknown',
        Items: s.items.length,
        Type: s.type.toUpperCase(),
        Method: (s.paymentMethod || 'cash').toUpperCase(),
        Subtotal: s.subtotal,
        Discount: s.discount,
        Total: s.total
    }));
    if (format === 'excel') {
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Sales");
        XLSX.writeFile(wb, `StunnWood_Sales_${new Date().toISOString().split('T')[0]}.xlsx`);
        showToast('Excel report downloaded', 'success');
    } else if (format === 'pdf') {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        doc.setFontSize(18);
        doc.text("STUNNWOOD Sales Report", 14, 20);
        doc.setFontSize(10);
        doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 28);
        const tableColumn = ["Date", "Cashier", "Type", "Method", "Subtotal", "Discount", "Total"];
        const tableRows = data.map(s => [
            s.Date, s.Cashier, s.Type, s.Method, s.Subtotal.toFixed(2), s.Discount.toFixed(2), s.Total.toFixed(2)
        ]);
        doc.autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: 35,
            theme: 'grid',
            styles: { fontSize: 8 },
            headStyles: { fillColor: [217, 119, 6] }
        });
        doc.save(`StunnWood_Sales_${new Date().toISOString().split('T')[0]}.pdf`);
        showToast('PDF report downloaded', 'success');
    }
}

// --- Initialization ---
async function initApp() {
    // Remove Loading Screen
    const loader = document.getElementById('loading-screen');
    if (loader) {
        loader.style.opacity = '0';
        setTimeout(() => loader.remove(), 500);
    }

    // Register Service Worker for PWA
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(err => console.log('SW Error:', err));
    }

    updateBackupUI();

    // Auth Check
    const authed = await checkAuth();
    if (authed) {
        router.navigate('dashboard');
    } else {
        showLogin();
    }

    // Set Window Title with Version
    document.title = `STUNNWOOD POS - Version ${state.version}`;

    // Auto-update Listeners
    if (window.electronAPI) {
        window.electronAPI.onCheckingForUpdate(() => {
            console.log('Checking for updates...');
        });

        window.electronAPI.onUpdateAvailable((info) => {
            state.latestVersion = info.version;
            localStorage.setItem('latest_version', info.version);
            showToast(`New version ${info.version} available!`, 'success');
            if (state.currentView === 'settings') renderSettings();
        });

        window.electronAPI.onUpdateNotAvailable((info) => {
            state.latestVersion = info.version;
            localStorage.setItem('latest_version', info.version);
            if (state.currentView === 'settings') renderSettings();
        });

        window.electronAPI.onUpdateDownloaded((info) => {
            state.latestVersion = info.version;
            localStorage.setItem('latest_version', info.version);
            if (confirm(`Version ${info.version} downloaded! Restart now?`)) {
                window.electronAPI.restartApp();
            }
        });

        window.electronAPI.onUpdateError((err) => {
            console.error('Update error encountered:', err);
            state.latestVersion = 'Error';
            // showToast(`Update failed: ${err}`, 'error'); // Suppress toast on startup
        });

        // Trigger an initial check
        // window.electronAPI.checkForUpdates();
    }

    window.toggleSidebar = () => {
        const sb = document.getElementById('sidebar');
        sb.classList.toggle('hidden');
        sb.classList.toggle('absolute');
        sb.classList.toggle('h-full');
        sb.classList.toggle('w-64');
    }
}

// Run Init
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

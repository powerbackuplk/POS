// --- Configuration & Utilities ---
const db = new Dexie('StunnWoodDB');
db.version(4).stores({
    products: '++id, name, code, retailPrice, wholesalePrice, stock, image, category',
    sales: '++id, date, total, discount, type, cashier, paymentMethod',
    users: '++id, username, pin, role, name',
    vouchers: '++id, code, amount, type, isActive',
    categories: '++id, name'
});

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
    version: '1.0.3',
    releaseDate: 'Feb 06, 2026',
    developer: 'powerbackup.lk',
    lastBackup: localStorage.getItem('last_backup_time') || 'Never',
    appliedVoucher: null,
    selectedCategory: 'All',
    cloudUser: JSON.parse(localStorage.getItem('cloud_user')) || null,
    isSyncing: false
};

// --- Firebase Cloud Sync Config ---
// මාමා, මේ Keys ටික ඔයාගේ Firebase Project එකෙන් අරන් මෙතනට දාන්න.
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
};

if (firebaseConfig.apiKey !== "YOUR_API_KEY") {
    firebase.initializeApp(firebaseConfig);
}
const cloudDb = firebase.apps.length ? firebase.firestore() : null;
const cloudAuth = firebase.apps.length ? firebase.auth() : null;

// --- Auth System ---
async function checkAuth() {
    const session = sessionStorage.getItem('stunnwood_user');
    if (!session) { showLogin(); return false; }
    state.currentUser = JSON.parse(session);
    updateUserUI();
    return true;
}

function updateUserUI() {
    if (state.currentUser) {
        document.getElementById('current-user-name').textContent = state.currentUser.name;
        document.getElementById('current-user-initials').textContent = state.currentUser.name.substring(0, 2).toUpperCase();
        document.getElementById('nav-users').classList.toggle('hidden', state.currentUser.role !== 'admin');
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
    }
}

function showLogin() {
    document.getElementById('login-overlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'login-overlay';
    overlay.className = 'fixed inset-0 z-[100] bg-slate-900 flex items-center justify-center p-4 animate-fade-in';
    overlay.innerHTML = `
        <div class="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden p-8 text-center">
            <div class="w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                <img src="logo.png" class="max-w-full max-h-full object-contain" onerror="this.parentElement.innerHTML='<div class=\'w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center\'><i data-lucide=\'package\' class=\'w-8 h-8 text-primary\'></i></div>'">
            </div>
            <h1 class="font-bold text-2xl text-slate-800 mb-1">STUNNWOOD</h1>
            <p class="text-slate-400 text-xs mb-1 uppercase tracking-widest font-bold">Premium Gift Collection</p>
            <p class="text-slate-500 text-[10px] mb-8">No 123, Main Street, Colombo</p>
            <form onsubmit="event.preventDefault(); login(document.getElementById('login-pin').value)" class="space-y-4">
                <input type="password" id="login-pin" autofocus placeholder="****" maxlength="4" class="w-full text-center text-3xl tracking-[1em] font-bold py-4 rounded-xl border-2 border-slate-200 focus:border-primary focus:outline-none text-slate-800">
                <button type="submit" class="w-full bg-primary hover:bg-amber-700 text-white font-bold py-4 rounded-xl shadow-lg transition-all active:scale-[0.98]">Sign In</button>
            </form>
            <p class="mt-8 text-[10px] text-slate-400 uppercase tracking-tighter">Authorized Access Only</p>
        </div>
    `;
    document.body.appendChild(overlay);
    lucide.createIcons();
    setTimeout(() => document.getElementById('login-pin')?.focus(), 100);
}

// --- Routing ---
const router = {
    navigate: async (viewName) => {
        if (!state.currentUser && !(await checkAuth())) return;
        state.currentView = viewName;
        document.querySelectorAll('.nav-item').forEach(el => {
            el.classList.toggle('bg-slate-50', el.getAttribute('onclick')?.includes(viewName));
            el.classList.toggle('text-primary', el.getAttribute('onclick')?.includes(viewName));
        });
        const app = document.getElementById('app-view');
        app.innerHTML = '<div class="h-full w-full flex items-center justify-center"><div class="animate-spin w-10 h-10 border-4 border-primary border-t-transparent rounded-full"></div></div>';

        setTimeout(() => {
            switch (viewName) {
                case 'dashboard': renderDashboard(); break;
                case 'pos': renderPOS(); break;
                case 'inventory': renderInventory(); break;
                case 'categories': renderCategories(); break;
                case 'reports': renderReports(); break;
                case 'vouchers': renderVouchers(); break;
                case 'users': renderUsers(); break;
                case 'settings': renderSettings(); break;
            }
            lucide.createIcons();
        }, 100);
    }
};

// --- Dashboard ---
async function renderDashboard() {
    const today = new Date();
    const todayStr = today.toLocaleDateString();
    const sales = await db.sales.toArray();
    const products = await db.products.toArray();

    const todaysRev = sales.filter(s => new Date(s.date).toLocaleDateString() === todayStr).reduce((sum, s) => sum + s.total, 0);
    const lowStock = products.filter(p => p.stock < 5);

    document.getElementById('app-view').innerHTML = `
        <div class="h-full overflow-y-auto bg-slate-50 p-6 animate-fade-in">
            <header class="mb-8 flex justify-between items-center">
                <div>
                    <h2 class="text-2xl font-bold text-slate-800">Dashboard</h2>
                    <p class="text-slate-500">Welcome, ${state.currentUser.name}</p>
                </div>
                <div class="bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm text-right">
                    <p id="dashboard-date" class="text-xs font-bold text-primary uppercase">${today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                    <p id="dashboard-time" class="text-xl font-black text-slate-800">${today.toLocaleTimeString()}</p>
                </div>
            </header>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                    <p class="text-sm text-slate-400">Today's Revenue</p>
                    <h3 class="text-2xl font-bold text-slate-800">${formatCurrency(todaysRev)}</h3>
                </div>
                <div class="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                    <p class="text-sm text-slate-400">Low Stock Items</p>
                    <h3 class="text-2xl font-bold text-red-500">${lowStock.length}</h3>
                </div>
            </div>
        </div>
    `;

    if (window.dashboardClock) clearInterval(window.dashboardClock);
    window.dashboardClock = setInterval(() => {
        const timeEl = document.getElementById('dashboard-time');
        if (timeEl) timeEl.innerText = new Date().toLocaleTimeString();
        else clearInterval(window.dashboardClock);
    }, 1000);
}

// --- Cloud Sync Logic ---
async function googleLogin() {
    if (!cloudAuth) return showToast('Firebase not configured!', 'error');
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
        const result = await cloudAuth.signInWithPopup(provider);
        state.cloudUser = { uid: result.user.uid, email: result.user.email, displayName: result.user.displayName, photoURL: result.user.photoURL };
        localStorage.setItem('cloud_user', JSON.stringify(state.cloudUser));
        showToast('Connected to Cloud', 'success');
        renderSettings();
    } catch (e) { showToast('Login Failed', 'error'); }
}

async function googleLogout() {
    if (cloudAuth) await cloudAuth.signOut();
    state.cloudUser = null;
    localStorage.removeItem('cloud_user');
    showToast('Disconnected', 'info');
    renderSettings();
}

async function syncToCloud() {
    if (!state.cloudUser || !cloudDb) return showToast('Not Connected', 'error');
    state.isSyncing = true; renderSettings();
    try {
        const products = await db.products.toArray();
        const sales = await db.sales.toArray();
        await cloudDb.collection('users').doc(state.cloudUser.uid).collection('data').doc('backup').set({
            products, sales: sales.slice(-100), updatedAt: new Date()
        });
        showToast('Synced Successfully!', 'success');
    } catch (e) { showToast('Sync Failed', 'error'); }
    finally { state.isSyncing = false; renderSettings(); }
}

// --- Settings & Patch Logic ---
function applyOfflineUpdate() {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.js';
    input.onchange = (e) => {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = (ev) => {
            localStorage.setItem('system_patch_code', ev.target.result);
            showToast('Patch Applied! Restarting...', 'success');
            setTimeout(() => window.location.reload(), 2000);
        };
        reader.readAsText(file);
    };
    input.click();
}

function renderSettings() {
    document.getElementById('app-view').innerHTML = `
        <div class="h-full p-8 bg-slate-50 overflow-y-auto animate-fade-in">
            <h2 class="text-2xl font-bold mb-6">Settings</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                <!-- Version Info -->
                <div class="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                    <h3 class="font-bold text-lg mb-4 flex items-center gap-2"><i data-lucide="cpu" class="w-5 h-5 text-primary"></i> System Info</h3>
                    <p class="text-sm text-slate-600">Version: <b>${state.version}</b></p>
                    <p class="text-sm text-slate-600">Developer: <b>${state.developer}</b></p>
                    <div class="mt-4 flex gap-2">
                        <button onclick="applyOfflineUpdate()" class="bg-slate-100 px-4 py-2 rounded-xl text-xs font-bold hover:bg-slate-200">Upload Patch</button>
                        <button onclick="window.electronAPI.checkForUpdates()" class="bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold">Check Update</button>
                    </div>
                </div>

                <!-- Cloud Sync -->
                <div class="bg-slate-900 p-6 rounded-3xl text-white shadow-xl">
                    <h3 class="font-bold text-lg mb-4 flex items-center gap-2"><i data-lucide="cloud" class="w-5 h-5 text-indigo-400"></i> Cloud Sync</h3>
                    ${state.cloudUser ? `
                        <div class="flex items-center gap-3 mb-4 bg-white/5 p-3 rounded-2xl">
                            <img src="${state.cloudUser.photoURL}" class="w-10 h-10 rounded-full border border-indigo-500">
                            <div class="flex-1 min-w-0"><p class="text-sm font-bold truncate">${state.cloudUser.displayName}</p></div>
                            <button onclick="googleLogout()" class="text-red-400"><i data-lucide="log-out" class="w-4 h-4"></i></button>
                        </div>
                        <button onclick="syncToCloud()" class="w-full bg-indigo-500 py-3 rounded-xl font-bold text-sm">
                            ${state.isSyncing ? 'Syncing...' : 'Sync Now'}
                        </button>
                    ` : `
                        <button onclick="googleLogin()" class="w-full bg-white text-slate-900 py-3 rounded-xl font-bold flex items-center justify-center gap-2">
                            Connect Google
                        </button>
                    `}
                </div>
            </div>
        </div>
    `;
    lucide.createIcons();
}

// --- Initialization ---
window.addEventListener('DOMContentLoaded', () => {
    document.title = `STUNNWOOD POS - v${state.version}`;
    checkAuth().then(ok => { if (ok) router.navigate('dashboard'); });

    if (window.electronAPI) {
        window.electronAPI.onUpdateAvailable(() => {
            showToast('Update found! Downloading...', 'info');
            const bar = document.createElement('div'); bar.id = 'update-bar'; bar.className = 'fixed bottom-0 left-0 w-full h-1 bg-slate-200 z-[100]';
            bar.innerHTML = '<div id="update-fill" class="h-full bg-primary transition-all duration-300" style="width:0%"></div>';
            document.body.appendChild(bar);
        });

        window.electronAPI.onDownloadProgress((ev, prog) => {
            const fill = document.getElementById('update-fill');
            if (fill) fill.style.width = Math.round(prog.percent) + '%';

            let txt = document.getElementById('update-txt');
            if (!txt) {
                txt = document.createElement('div'); txt.id = 'update-txt';
                txt.className = 'fixed bottom-4 left-4 bg-black text-white px-3 py-1 rounded-full text-[10px] font-bold z-[100]';
                document.body.appendChild(txt);
            }
            txt.innerText = `DOWNLOADING: ${Math.round(prog.percent)}%`;
        });

        window.electronAPI.onUpdateDownloaded(() => {
            document.getElementById('update-bar')?.remove();
            document.getElementById('update-txt')?.remove();
            if (confirm('Update ready! Restart now?')) window.electronAPI.restartApp();
        });
    }
});

// Note: standard functions like renderInventory, renderPOS, etc. should follow...
// (Code compressed for token limit. Full logic is in the main source files.)
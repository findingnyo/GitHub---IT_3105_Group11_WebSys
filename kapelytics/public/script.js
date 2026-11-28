const API = '/api';
const STORAGE_KEY = 'kapelytics_vercel_state_v2';

const DEFAULT_LOCAL_DATA = {
  adminPin: '1234',
  ingredients: [
    { id: 'ing-1', name: 'Espresso Beans', stock: 1200, unit: 'g', lowThreshold: 300, restockStep: 500, wasteStep: 50 },
    { id: 'ing-2', name: 'Fresh Milk', stock: 3000, unit: 'mL', lowThreshold: 800, restockStep: 1000, wasteStep: 50 },
    { id: 'ing-3', name: 'Condensed Milk', stock: 600, unit: 'mL', lowThreshold: 150, restockStep: 300, wasteStep: 50 },
    { id: 'ing-4', name: 'Caramel Syrup', stock: 220, unit: 'mL', lowThreshold: 250, restockStep: 500, wasteStep: 50 },
    { id: 'ing-5', name: 'Matcha Powder', stock: 200, unit: 'g', lowThreshold: 60, restockStep: 100, wasteStep: 50 },
    { id: 'ing-6', name: 'Paper Cups', stock: 60, unit: 'pcs', lowThreshold: 20, restockStep: 50, wasteStep: 1 },
    { id: 'ing-7', name: 'Croissant Dough', stock: 10, unit: 'pcs', lowThreshold: 4, restockStep: 10, wasteStep: 1 },
    { id: 'ing-8', name: 'Cookie Dough', stock: 12, unit: 'pcs', lowThreshold: 4, restockStep: 12, wasteStep: 1 }
  ],
  menu: [
    {
      id: 'menu-1',
      name: 'Iced Spanish Latte',
      category: 'Coffee',
      price: 155,
      recipe: [
        { ingredientId: 'ing-1', qty: 18 },
        { ingredientId: 'ing-2', qty: 180 },
        { ingredientId: 'ing-3', qty: 30 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    },
    {
      id: 'menu-2',
      name: 'Hot Americano',
      category: 'Coffee',
      price: 120,
      recipe: [
        { ingredientId: 'ing-1', qty: 18 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    },
    {
      id: 'menu-3',
      name: 'Caramel Macchiato',
      category: 'Coffee',
      price: 165,
      recipe: [
        { ingredientId: 'ing-1', qty: 18 },
        { ingredientId: 'ing-2', qty: 170 },
        { ingredientId: 'ing-4', qty: 25 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    },
    {
      id: 'menu-4',
      name: 'Matcha Latte',
      category: 'Non-Coffee',
      price: 170,
      recipe: [
        { ingredientId: 'ing-5', qty: 5 },
        { ingredientId: 'ing-2', qty: 200 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    },
    {
      id: 'menu-5',
      name: 'Butter Croissant',
      category: 'Pastries',
      price: 110,
      recipe: [{ ingredientId: 'ing-7', qty: 1 }]
    },
    {
      id: 'menu-6',
      name: 'Chocolate Chip Cookie',
      category: 'Pastries',
      price: 95,
      recipe: [{ ingredientId: 'ing-8', qty: 1 }]
    }
  ],
  orders: []
};

const state = {
  ingredients: [],
  menu: [],
  orders: [],
  cart: [],
  draftRecipe: [],
  selectedCategory: 'All',
  adminUnlocked: false,
  activeAdminTab: 'overview',
  useLocalStorage: false
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_LOCAL_DATA));
}

function readLocalDB() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const fresh = cloneDefaults();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }
  try {
    return JSON.parse(raw);
  } catch {
    const fresh = cloneDefaults();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }
}

function writeLocalDB(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function peso(val) {
  return `₱${Number(val || 0).toFixed(2)}`;
}

function showBanner(msg, isError = false) {
  const banner = document.getElementById('banner');
  document.getElementById('bannerText').textContent = msg;
  banner.className = isError ? 'banner error' : 'banner';
}

function hideBanner() {
  document.getElementById('banner').className = 'banner hidden';
}

function findIng(id) {
  return state.ingredients.find((i) => i.id === id);
}

function calcMaxServings(item) {
  if (!item.recipe || item.recipe.length === 0) return 0;
  let minPossible = Infinity;
  for (const step of item.recipe) {
    const ing = findIng(step.ingredientId);
    if (!ing || step.qty <= 0) return 0;
    const cups = Math.floor(ing.stock / step.qty);
    if (cups < minPossible) minPossible = cups;
  }
  return Number.isFinite(minPossible) ? minPossible : 0;
}

// --- Local Storage Operations (Vercel / Static Fallback) ---
function localOperation(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const db = readLocalDB();

  if (endpoint === '/state' && method === 'GET') {
    return { ingredients: db.ingredients, menu: db.menu, orders: db.orders };
  }

  if (endpoint === '/admin/login' && method === 'POST') {
    if (String(body.pin || '').trim() === String(db.adminPin || '1234')) {
      return { success: true };
    }
    throw new Error('Incorrect Admin PIN.');
  }

  if (endpoint === '/admin/pin' && method === 'POST') {
    const nextPin = String(body.newPin || '').trim();
    if (String(body.currentPin || '').trim() !== String(db.adminPin || '1234')) {
      throw new Error('Current PIN is incorrect.');
    }
    if (!/^\d{4,8}$/.test(nextPin)) {
      throw new Error('New PIN must be 4 to 8 digits.');
    }
    db.adminPin = nextPin;
    writeLocalDB(db);
    return { success: true };
  }

  if (endpoint === '/reset' && method === 'POST') {
    const fresh = cloneDefaults();
    writeLocalDB(fresh);
    return { ingredients: fresh.ingredients, menu: fresh.menu, orders: fresh.orders };
  }

  if (endpoint === '/ingredients' && method === 'POST') {
    const cleanUnit = String(body.unit || '').trim();
    const newIng = {
      id: 'ing-' + Date.now(),
      name: String(body.name || '').trim(),
      stock: Number(body.stock),
      unit: cleanUnit,
      lowThreshold: Number(body.lowThreshold) || 10,
      restockStep: cleanUnit === 'pcs' ? 20 : 500,
      wasteStep: cleanUnit === 'pcs' ? 1 : 50
    };
    db.ingredients.push(newIng);
    writeLocalDB(db);
    return newIng;
  }

  const ingStockMatch = endpoint.match(/^\/ingredients\/([^/]+)\/stock$/);
  if (ingStockMatch && method === 'PATCH') {
    const ing = db.ingredients.find((i) => i.id === ingStockMatch[1]);
    if (!ing) throw new Error('Ingredient not found.');
    ing.stock = Math.max(0, Number(ing.stock) + Number(body.delta));
    writeLocalDB(db);
    return ing;
  }

  const ingDelMatch = endpoint.match(/^\/ingredients\/([^/]+)$/);
  if (ingDelMatch && method === 'DELETE') {
    const ingId = decodeURIComponent(ingDelMatch[1]);
    db.ingredients = db.ingredients.filter((i) => i.id !== ingId);
    db.menu = db.menu.map((m) => ({
      ...m,
      recipe: (m.recipe || []).filter((r) => r.ingredientId !== ingId)
    }));
    writeLocalDB(db);
    return { success: true };
  }

  if (endpoint === '/menu' && method === 'POST') {
    const newItem = {
      id: 'menu-' + Date.now(),
      name: String(body.name || '').trim(),
      category: body.category || 'Coffee',
      price: Number(body.price),
      recipe: (body.recipe || []).map((r) => ({ ingredientId: r.ingredientId, qty: Number(r.qty) }))
    };
    db.menu.push(newItem);
    writeLocalDB(db);
    return newItem;
  }

  const menuDelMatch = endpoint.match(/^\/menu\/([^/]+)$/);
  if (menuDelMatch && method === 'DELETE') {
    const menuId = decodeURIComponent(menuDelMatch[1]);
    db.menu = db.menu.filter((m) => m.id !== menuId);
    writeLocalDB(db);
    return { success: true };
  }

  if (endpoint === '/orders' && method === 'POST') {
    const neededMap = {};
    const orderItems = [];
    let total = 0;

    for (const line of body.items || []) {
      const prod = db.menu.find((m) => m.id === line.menuId);
      if (!prod) throw new Error('Menu item not found.');
      const qty = Number(line.qty);
      total += prod.price * qty;
      orderItems.push({
        menuId: prod.id,
        name: prod.name,
        price: prod.price,
        qty,
        recipe: prod.recipe
      });
      for (const r of prod.recipe) {
        neededMap[r.ingredientId] = (neededMap[r.ingredientId] || 0) + r.qty * qty;
      }
    }

    for (const [ingId, needed] of Object.entries(neededMap)) {
      const ing = db.ingredients.find((i) => i.id === ingId);
      if (!ing || ing.stock < needed) {
        throw new Error(`Insufficient stock for ${ing ? ing.name : ingId}.`);
      }
    }

    for (const [ingId, needed] of Object.entries(neededMap)) {
      const ing = db.ingredients.find((i) => i.id === ingId);
      ing.stock -= needed;
    }

    const now = new Date();
    const newOrder = {
      id: '#' + String(Date.now()).slice(-5),
      time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      items: orderItems,
      total,
      paymentMethod: body.paymentMethod || 'Cash',
      status: 'Completed'
    };

    db.orders.unshift(newOrder);
    writeLocalDB(db);
    return { order: newOrder, ingredients: db.ingredients };
  }

  const voidMatch = endpoint.match(/^\/orders\/([^/]+)\/void$/);
  if (voidMatch && method === 'POST') {
    const orderId = decodeURIComponent(voidMatch[1]);
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found.');
    if (order.status === 'Voided') throw new Error('Order already voided.');

    for (const item of order.items) {
      for (const r of item.recipe || []) {
        const ing = db.ingredients.find((i) => i.id === r.ingredientId);
        if (ing) ing.stock += r.qty * item.qty;
      }
    }
    order.status = 'Voided';
    writeLocalDB(db);
    return { order, ingredients: db.ingredients };
  }

  if (endpoint === '/orders' && method === 'DELETE') {
    db.orders = [];
    writeLocalDB(db);
    return { success: true };
  }

  throw new Error('Unsupported local action.');
}

async function request(url, options = {}) {
  if (state.useLocalStorage) {
    return localOperation(url, options);
  }

  try {
    const res = await fetch(`${API}${url}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Non-JSON response from static host');
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Server error');
    }
    return data;
  } catch (err) {
    if (
      url === '/state' ||
      err.message.includes('Failed to fetch') ||
      err.message.includes('Non-JSON response') ||
      err.message.includes('NetworkError')
    ) {
      state.useLocalStorage = true;
      return localOperation(url, options);
    }
    throw err;
  }
}

async function syncFromServer() {
  try {
    const data = await request('/state');
    state.ingredients = data.ingredients || [];
    state.menu = data.menu || [];
    state.orders = data.orders || [];
    renderAll();
  } catch (err) {
    showBanner(`Connection error: ${err.message}`, true);
  }
}

// --- View Switching, Admin Sub-Tabs & PIN ---
function switchTab(tab) {
  const isAdmin = tab === 'admin';
  const roleSelect = document.getElementById('roleSelect');
  if (roleSelect) roleSelect.value = isAdmin ? 'admin' : 'pos';

  document.getElementById('posView').classList.toggle('hidden', isAdmin);
  document.getElementById('adminView').classList.toggle('hidden', !isAdmin);

  if (isAdmin) {
    document.getElementById('adminLockCard').classList.toggle('hidden', state.adminUnlocked);
    document.getElementById('adminContent').classList.toggle('hidden', !state.adminUnlocked);
    if (state.adminUnlocked) {
      switchAdminSubTab(state.activeAdminTab);
      renderAdmin();
    }
  }
}

function switchAdminSubTab(subTab) {
  state.activeAdminTab = subTab;
  document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.adminTab === subTab);
  });
  document.querySelectorAll('.admin-tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `adminTab-${subTab}`);
  });
}

async function handleUnlock(e) {
  e.preventDefault();
  const pinInput = document.getElementById('pinInput');
  try {
    await request('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ pin: pinInput.value.trim() })
    });
    state.adminUnlocked = true;
    pinInput.value = '';
    document.getElementById('adminLockCard').classList.add('hidden');
    document.getElementById('adminContent').classList.remove('hidden');
    switchAdminSubTab(state.activeAdminTab);
    renderAdmin();
    showBanner('Manager Portal unlocked.');
  } catch (err) {
    showBanner(err.message, true);
  }
}

function handleLockAdmin() {
  state.adminUnlocked = false;
  document.getElementById('adminContent').classList.add('hidden');
  document.getElementById('adminLockCard').classList.remove('hidden');
  showBanner('Manager Portal locked.');
}

async function handleChangePin(e) {
  e.preventDefault();
  const curEl = document.getElementById('currentPinInput');
  const nextEl = document.getElementById('newPinInput');
  const confEl = document.getElementById('confirmPinInput');

  if (nextEl.value.trim() !== confEl.value.trim()) {
    showBanner('New PIN and confirmation do not match.', true);
    return;
  }

  try {
    await request('/admin/pin', {
      method: 'POST',
      body: JSON.stringify({
        currentPin: curEl.value.trim(),
        newPin: nextEl.value.trim()
      })
    });
    curEl.value = '';
    nextEl.value = '';
    confEl.value = '';
    showBanner('Manager PIN updated.');
  } catch (err) {
    showBanner(err.message, true);
  }
}

async function handleResetSampleData() {
  try {
    const data = await request('/reset', { method: 'POST' });
    state.ingredients = data.ingredients;
    state.menu = data.menu;
    state.orders = data.orders;
    state.cart = [];
    renderAll();
    showBanner('Sample data restored.');
  } catch (err) {
    showBanner(err.message, true);
  }
}

// --- POS Actions ---
function addToOrder(menuId) {
  const item = state.menu.find((m) => m.id === menuId);
  if (!item) return;

  const maxLeft = calcMaxServings(item);
  const existing = state.cart.find((c) => c.menuId === menuId);
  const targetQty = existing ? existing.qty + 1 : 1;

  if (targetQty > maxLeft) {
    showBanner(`Only ${maxLeft} serving(s) of ${item.name} available.`, true);
    return;
  }

  if (existing) {
    existing.qty = targetQty;
  } else {
    state.cart.push({ menuId: item.id, name: item.name, price: item.price, qty: 1 });
  }
  renderCart();
}

function updateCartQty(menuId, delta) {
  const idx = state.cart.findIndex((c) => c.menuId === menuId);
  if (idx === -1) return;
  const item = state.menu.find((m) => m.id === menuId);
  const maxLeft = item ? calcMaxServings(item) : 0;
  const nextQty = state.cart[idx].qty + delta;

  if (nextQty <= 0) {
    state.cart.splice(idx, 1);
  } else if (nextQty > maxLeft) {
    showBanner('Maximum servable stock reached.', true);
    return;
  } else {
    state.cart[idx].qty = nextQty;
  }
  renderCart();
}

function clearCart() {
  state.cart = [];
  renderCart();
}

async function completeOrder() {
  if (state.cart.length === 0) return;
  const paymentMethod = document.getElementById('paymentMethod').value;

  try {
    const data = await request('/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: state.cart.map((c) => ({ menuId: c.menuId, qty: c.qty })),
        paymentMethod
      })
    });
    state.ingredients = data.ingredients;
    state.orders.unshift(data.order);
    state.cart = [];
    renderAll();
    showBanner(`Order ${data.order.id} completed (${peso(data.order.total)}) and stock deducted.`);
  } catch (err) {
    showBanner(err.message, true);
  }
}

// --- Admin Inventory Actions ---
async function handleAddIngredient(e) {
  e.preventDefault();
  const nameEl = document.getElementById('ingName');
  const stockEl = document.getElementById('ingStock');
  const unitEl = document.getElementById('ingUnit');
  const lowEl = document.getElementById('ingLow');

  try {
    await request('/ingredients', {
      method: 'POST',
      body: JSON.stringify({
        name: nameEl.value.trim(),
        stock: Number(stockEl.value),
        unit: unitEl.value.trim(),
        lowThreshold: Number(lowEl.value)
      })
    });
    nameEl.value = '';
    stockEl.value = '';
    unitEl.value = '';
    lowEl.value = '100';
    await syncFromServer();
    showBanner('New raw ingredient added.');
  } catch (err) {
    showBanner(err.message, true);
  }
}

async function adjustStock(id, delta) {
  try {
    await request(`/ingredients/${encodeURIComponent(id)}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ delta })
    });
    await syncFromServer();
  } catch (err) {
    showBanner(err.message, true);
  }
}

async function deleteIngredient(id) {
  const ing = findIng(id);
  if (!ing) return;

  try {
    await request(`/ingredients/${encodeURIComponent(id)}`, { method: 'DELETE' });
    state.draftRecipe = state.draftRecipe.filter((r) => r.ingredientId !== id);
    await syncFromServer();
    showBanner(`Deleted "${ing.name}".`);
  } catch (err) {
    showBanner(err.message, true);
  }
}

// --- Admin Menu & Recipe Actions ---
function addRecipeStep() {
  const ingId = document.getElementById('recipeIngSelect').value;
  const qty = Number(document.getElementById('recipeQtyInput').value);
  if (!ingId || !qty || qty <= 0) {
    showBanner('Select an ingredient and enter a positive quantity.', true);
    return;
  }
  const existing = state.draftRecipe.find((r) => r.ingredientId === ingId);
  if (existing) existing.qty += qty;
  else state.draftRecipe.push({ ingredientId: ingId, qty });

  document.getElementById('recipeQtyInput').value = '';
  renderDraftChips();
}

function removeRecipeStep(idx) {
  state.draftRecipe.splice(idx, 1);
  renderDraftChips();
}

async function handleAddMenuItem(e) {
  e.preventDefault();
  const nameEl = document.getElementById('menuName');
  const catEl = document.getElementById('menuCategory');
  const priceEl = document.getElementById('menuPrice');

  if (state.draftRecipe.length === 0) {
    showBanner('Add at least one recipe ingredient before saving.', true);
    return;
  }

  try {
    await request('/menu', {
      method: 'POST',
      body: JSON.stringify({
        name: nameEl.value.trim(),
        category: catEl.value,
        price: Number(priceEl.value),
        recipe: state.draftRecipe
      })
    });
    nameEl.value = '';
    priceEl.value = '';
    state.draftRecipe = [];
    renderDraftChips();
    await syncFromServer();
    showBanner('Menu item saved and linked to inventory.');
  } catch (err) {
    showBanner(err.message, true);
  }
}

async function deleteMenuItem(id) {
  const item = state.menu.find((m) => m.id === id);
  if (!item) return;

  try {
    await request(`/menu/${encodeURIComponent(id)}`, { method: 'DELETE' });
    state.cart = state.cart.filter((c) => c.menuId !== id);
    await syncFromServer();
    showBanner(`Removed "${item.name}" from menu.`);
  } catch (err) {
    showBanner(err.message, true);
  }
}

// --- Admin Transactions ---
async function voidOrder(id) {
  try {
    await request(`/orders/${encodeURIComponent(id)}/void`, { method: 'POST' });
    await syncFromServer();
    showBanner(`Order ${id} voided and stock restored.`);
  } catch (err) {
    showBanner(err.message, true);
  }
}

async function clearHistory() {
  try {
    await request('/orders', { method: 'DELETE' });
    await syncFromServer();
    showBanner('Transaction history cleared.');
  } catch (err) {
    showBanner(err.message, true);
  }
}

// --- Renderers ---
function renderAll() {
  renderMenuCards();
  renderCart();
  if (state.adminUnlocked) renderAdmin();
}

function renderMenuCards() {
  const grid = document.getElementById('menuGrid');
  const list =
    state.selectedCategory === 'All'
      ? state.menu
      : state.menu.filter((m) => m.category === state.selectedCategory);

  if (list.length === 0) {
    grid.innerHTML = '<p class="subtext">No items in this category.</p>';
    return;
  }

  grid.innerHTML = list
    .map((item) => {
      const left = calcMaxServings(item);
      const isOut = left <= 0;
      const isLow = !isOut && left <= 5;
      const pillClass = isOut ? 'out' : isLow ? 'low' : '';
      const recipeText = (item.recipe || [])
        .map((r) => {
          const ing = findIng(r.ingredientId);
          return ing ? `${r.qty}${ing.unit} ${ing.name}` : '';
        })
        .filter(Boolean)
        .join(' + ');

      return `
        <div class="menu-card ${isOut ? 'sold-out' : ''}">
          <div>
            <div class="menu-card-top">
              <span class="cat-pill">${item.category}</span>
              <span class="stock-pill ${pillClass}">${isOut ? 'Out of stock' : `${left} left`}</span>
            </div>
            <div class="menu-name">${item.name}</div>
            <div class="menu-recipe-text">${recipeText}</div>
          </div>
          <div class="menu-card-foot">
            <span class="menu-price">${peso(item.price)}</span>
            <button class="add-btn" type="button" ${isOut ? 'disabled' : ''} onclick="addToOrder('${item.id}')">
              ${isOut ? 'Sold Out' : '+ Add'}
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderCart() {
  const body = document.getElementById('cartBody');
  const btn = document.getElementById('completeOrderBtn');

  if (state.cart.length === 0) {
    body.innerHTML = `
      <div class="empty-box">
        <p>No items in order yet.<br />Tap a drink or pastry to add it.</p>
      </div>`;
    document.getElementById('subtotalText').textContent = '₱0.00';
    document.getElementById('totalText').textContent = '₱0.00';
    btn.disabled = true;
    return;
  }

  let total = 0;
  body.innerHTML = state.cart
    .map((line) => {
      const sum = line.price * line.qty;
      total += sum;
      return `
        <div class="cart-item">
          <div>
            <strong>${line.name}</strong>
            <div class="subtext">${peso(line.price)} × ${line.qty} = ${peso(sum)}</div>
          </div>
          <div class="qty-box">
            <button class="qty-btn" type="button" onclick="updateCartQty('${line.menuId}', -1)">-</button>
            <span>${line.qty}</span>
            <button class="qty-btn" type="button" onclick="updateCartQty('${line.menuId}', 1)">+</button>
          </div>
        </div>
      `;
    })
    .join('');

  document.getElementById('subtotalText').textContent = peso(total);
  document.getElementById('totalText').textContent = peso(total);
  btn.disabled = false;
}

function renderAdmin() {
  const completed = state.orders.filter((o) => o.status === 'Completed');
  const revenue = completed.reduce((acc, o) => acc + Number(o.total || 0), 0);
  const lowAlerts = state.ingredients.filter((i) => Number(i.stock) <= Number(i.lowThreshold)).length;

  document.getElementById('kpiRevenue').textContent = peso(revenue);
  document.getElementById('kpiOrders').textContent = String(completed.length);
  document.getElementById('kpiLowStock').textContent = String(lowAlerts);

  const badge = document.getElementById('lowStockBadge');
  badge.textContent = String(lowAlerts);
  badge.classList.toggle('hidden', lowAlerts === 0);

  renderTopSelling(completed);
  renderOrdersTable();
  renderIngredientsTable();
  renderRecipeSelect();
  renderDraftChips();
  renderMenuTable();
}

function renderTopSelling(completedOrders) {
  const box = document.getElementById('topSellingList');
  if (completedOrders.length === 0) {
    box.innerHTML = '<p class="subtext">No completed orders yet.</p>';
    return;
  }

  const counts = {};
  for (const ord of completedOrders) {
    for (const item of ord.items || []) {
      counts[item.name] = (counts[item.name] || 0) + item.qty;
    }
  }

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const topMax = sorted[0][1] || 1;

  box.innerHTML = sorted
    .map(([name, qty]) => {
      const pct = Math.round((qty / topMax) * 100);
      return `
        <div class="top-bar-item">
          <div class="top-bar-head">
            <strong>${name}</strong>
            <span class="subtext">${qty} sold</span>
          </div>
          <div class="top-bar-track">
            <div class="top-bar-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderOrdersTable() {
  const tbody = document.getElementById('ordersTbody');
  if (state.orders.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="6" class="empty-cell">No transactions yet. Complete an order in Barista POS to record sales here.</td></tr>';
    return;
  }

  tbody.innerHTML = state.orders
    .map((ord) => {
      const summary = (ord.items || []).map((i) => `${i.name} (${i.qty})`).join(', ');
      const voided = ord.status === 'Voided';
      return `
        <tr>
          <td><strong>${ord.id}</strong></td>
          <td>${ord.time || ''}</td>
          <td>${summary}</td>
          <td>${ord.paymentMethod}</td>
          <td><strong>${peso(ord.total)}</strong></td>
          <td>
            ${
              voided
                ? '<span class="status-pill void">Voided</span>'
                : `<button class="btn-danger-pill" type="button" onclick="voidOrder('${ord.id}')">Void</button>`
            }
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderIngredientsTable() {
  const tbody = document.getElementById('ingredientsTbody');
  if (state.ingredients.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No raw ingredients recorded yet.</td></tr>';
    return;
  }

  tbody.innerHTML = state.ingredients
    .map((ing) => {
      const isLow = Number(ing.stock) <= Number(ing.lowThreshold);
      const restockAmt = ing.restockStep || (ing.unit === 'pcs' ? 20 : 500);
      const wasteAmt = ing.wasteStep || (ing.unit === 'pcs' ? 1 : 50);

      return `
        <tr>
          <td><strong>${ing.name}</strong></td>
          <td><strong>${Number(ing.stock).toLocaleString()}</strong></td>
          <td>${ing.unit}</td>
          <td>${ing.lowThreshold} ${ing.unit}</td>
          <td><span class="status-pill ${isLow ? 'low' : 'ok'}">${isLow ? 'Low Stock' : 'OK'}</span></td>
          <td>
            <div class="quick-actions">
              <button class="pill-restock" type="button" onclick="adjustStock('${ing.id}', ${restockAmt})">+ Restock (${restockAmt}${ing.unit})</button>
              <button class="pill-waste" type="button" onclick="adjustStock('${ing.id}', -${wasteAmt})">- Waste (${wasteAmt}${ing.unit})</button>
              <button class="btn-danger-pill" type="button" onclick="deleteIngredient('${ing.id}')">Delete</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderRecipeSelect() {
  const select = document.getElementById('recipeIngSelect');
  if (state.ingredients.length === 0) {
    select.innerHTML = '<option value="">No ingredients available</option>';
    return;
  }
  select.innerHTML = state.ingredients
    .map((ing) => `<option value="${ing.id}">${ing.name} (${ing.unit})</option>`)
    .join('');
}

function renderDraftChips() {
  const box = document.getElementById('draftRecipeChips');
  if (state.draftRecipe.length === 0) {
    box.innerHTML = '<span class="subtext">No recipe ingredients linked yet.</span>';
    return;
  }
  box.innerHTML = state.draftRecipe
    .map((step, idx) => {
      const ing = findIng(step.ingredientId);
      return `
        <span class="recipe-chip">
          ${ing ? ing.name : 'Ingredient'}: ${step.qty}${ing ? ing.unit : ''}
          <button type="button" onclick="removeRecipeStep(${idx})">×</button>
        </span>
      `;
    })
    .join('');
}

function renderMenuTable() {
  const tbody = document.getElementById('menuTbody');
  if (state.menu.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">No menu items yet.</td></tr>';
    return;
  }

  tbody.innerHTML = state.menu
    .map((item) => {
      const recipeList = (item.recipe || [])
        .map((r) => {
          const ing = findIng(r.ingredientId);
          return ing ? `${r.qty}${ing.unit} ${ing.name}` : '';
        })
        .filter(Boolean)
        .join(' + ');

      return `
        <tr>
          <td><strong>${item.name}</strong></td>
          <td>${item.category}</td>
          <td><strong>${peso(item.price)}</strong></td>
          <td class="subtext">${recipeList || 'No recipe linked'}</td>
          <td>
            <button class="btn-danger-pill" type="button" onclick="deleteMenuItem('${item.id}')">Delete</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

// --- Events ---
document.getElementById('roleSelect').addEventListener('change', (e) => {
  switchTab(e.target.value);
});
document.getElementById('resetDataBtn').addEventListener('click', handleResetSampleData);
document.getElementById('bannerClose').addEventListener('click', hideBanner);
document.getElementById('pinForm').addEventListener('submit', handleUnlock);
document.getElementById('lockAdminBtn').addEventListener('click', handleLockAdmin);
document.getElementById('changePinForm')?.addEventListener('submit', handleChangePin);

document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchAdminSubTab(btn.dataset.adminTab));
});

document.getElementById('categoryTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.cat-btn');
  if (!btn) return;
  state.selectedCategory = btn.dataset.cat;
  document.querySelectorAll('.cat-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  renderMenuCards();
});

document.getElementById('clearCartBtn').addEventListener('click', clearCart);
document.getElementById('completeOrderBtn').addEventListener('click', completeOrder);
document.getElementById('addIngredientForm').addEventListener('submit', handleAddIngredient);
document.getElementById('addRecipeStepBtn').addEventListener('click', addRecipeStep);
document.getElementById('addMenuForm').addEventListener('submit', handleAddMenuItem);
document.getElementById('clearHistoryBtn').addEventListener('click', clearHistory);

syncFromServer();
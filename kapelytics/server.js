const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- Default Seed Data ---
const defaultData = {
  adminPin: '1234',
  ingredients: [
    { id: 'ing-1', name: 'Espresso Beans', stock: 2500, unit: 'g', lowThreshold: 500 },
    { id: 'ing-2', name: 'Fresh Whole Milk', stock: 5000, unit: 'mL', lowThreshold: 1000 },
    { id: 'ing-3', name: 'Vanilla Syrup', stock: 1200, unit: 'mL', lowThreshold: 250 },
    { id: 'ing-4', name: 'Caramel Drizzle', stock: 900, unit: 'mL', lowThreshold: 200 },
    { id: 'ing-5', name: 'Matcha Powder', stock: 600, unit: 'g', lowThreshold: 150 },
    { id: 'ing-6', name: '12oz Paper Cups', stock: 120, unit: 'pcs', lowThreshold: 30 }
  ],
  menu: [
    {
      id: 'menu-1',
      name: 'Iced Spanish Latte',
      category: 'Coffee',
      price: 135,
      recipe: [
        { ingredientId: 'ing-1', qty: 18 },
        { ingredientId: 'ing-2', qty: 180 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    },
    {
      id: 'menu-2',
      name: 'Americano',
      category: 'Coffee',
      price: 105,
      recipe: [
        { ingredientId: 'ing-1', qty: 18 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    },
    {
      id: 'menu-3',
      name: 'Caramel Macchiato',
      category: 'Coffee',
      price: 150,
      recipe: [
        { ingredientId: 'ing-1', qty: 18 },
        { ingredientId: 'ing-2', qty: 160 },
        { ingredientId: 'ing-3', qty: 15 },
        { ingredientId: 'ing-4', qty: 15 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    },
    {
      id: 'menu-4',
      name: 'Iced Matcha Latte',
      category: 'Non-Coffee',
      price: 145,
      recipe: [
        { ingredientId: 'ing-5', qty: 10 },
        { ingredientId: 'ing-2', qty: 200 },
        { ingredientId: 'ing-6', qty: 1 }
      ]
    }
  ],
  orders: []
};

// --- JSON Storage Helpers ---
function readDB() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultData, null, 2));
    return JSON.parse(JSON.stringify(defaultData));
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// --- 1. GET Full Portal State ---
app.get('/api/state', (req, res) => {
  const db = readDB();
  res.json({
    ingredients: db.ingredients,
    menu: db.menu,
    orders: db.orders
  });
});

// --- 2. POST Admin PIN Verification ---
app.post('/api/admin/login', (req, res) => {
  const { pin } = req.body;
  const db = readDB();
  if (String(pin) === db.adminPin) {
    return res.json({ success: true });
  }
  return res.status(401).json({ success: false, message: 'Invalid Admin PIN' });
});

// 

app.post('/api/admin/pin', (req, res) => {
  const { currentPin, newPin } = req.body;
  const db = readDB();
  const cleanNew = String(newPin || '').trim();

  if (String(currentPin || '').trim() !== db.adminPin) {
    return res.status(401).json({ error: 'Current PIN is incorrect.' });
  }
  if (!/^\d{4,8}$/.test(cleanNew)) {
    return res.status(400).json({ error: 'New PIN must be 4 to 8 digits.' });
  }

  db.adminPin = cleanNew;
  writeDB(db);
  res.json({ success: true });
});

// --- 3. INGREDIENTS CRUD ---
app.post('/api/ingredients', (req, res) => {
  const { name, stock, unit, lowThreshold } = req.body;
  if (!name || stock == null || !unit) {
    return res.status(400).json({ error: 'Name, stock, and unit are required.' });
  }
  const db = readDB();
  const newIng = {
    id: 'ing-' + Date.now(),
    name: name.trim(),
    stock: Number(stock),
    unit: unit.trim(),
    lowThreshold: Number(lowThreshold) || 10
  };
  db.ingredients.push(newIng);
  writeDB(db);
  res.status(201).json(newIng);
});

app.patch('/api/ingredients/:id/stock', (req, res) => {
  const { delta } = req.body; // positive for restock, negative for wastage
  const db = readDB();
  const ing = db.ingredients.find(i => i.id === req.params.id);
  if (!ing) return res.status(404).json({ error: 'Ingredient not found.' });

  ing.stock = Math.max(0, Number(ing.stock) + Number(delta));
  writeDB(db);
  res.json(ing);
});

app.delete('/api/ingredients/:id', (req, res) => {
  const db = readDB();
  const inUseBy = db.menu.filter(m =>
    m.recipe.some(r => r.ingredientId === req.params.id)
  );
  if (inUseBy.length > 0) {
    return res.status(400).json({
      error: `Cannot delete: used in ${inUseBy.map(m => m.name).join(', ')}`
    });
  }
  db.ingredients = db.ingredients.filter(i => i.id !== req.params.id);
  writeDB(db);
  res.json({ success: true });
});

// --- 4. MENU ITEMS CRUD ---
app.post('/api/menu', (req, res) => {
  const { name, category, price, recipe } = req.body;
  if (!name || price == null || !Array.isArray(recipe) || recipe.length === 0) {
    return res.status(400).json({ error: 'Name, price, and at least 1 ingredient are required.' });
  }
  const db = readDB();
  const newItem = {
    id: 'menu-' + Date.now(),
    name: name.trim(),
    category: category || 'Coffee',
    price: Number(price),
    recipe: recipe.map(r => ({
      ingredientId: r.ingredientId,
      qty: Number(r.qty)
    }))
  };
  db.menu.push(newItem);
  writeDB(db);
  res.status(201).json(newItem);
});

app.delete('/api/menu/:id', (req, res) => {
  const db = readDB();
  db.menu = db.menu.filter(m => m.id !== req.params.id);
  writeDB(db);
  res.json({ success: true });
});

// --- 5. POS CHECKOUT (Links Sales Directly to Raw Stock) ---
app.post('/api/orders', (req, res) => {
  const { items, paymentMethod } = req.body; // items: [{ menuId, qty }]
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty.' });
  }

  const db = readDB();
  const requiredStock = {};
  const orderItems = [];
  let total = 0;

  // Validate items and calculate total raw ingredient requirements
  for (const cartItem of items) {
    const product = db.menu.find(m => m.id === cartItem.menuId);
    if (!product) {
      return res.status(404).json({ error: `Menu item not found: ${cartItem.menuId}` });
    }
    const qty = Number(cartItem.qty);
    total += product.price * qty;
    orderItems.push({
      menuId: product.id,
      name: product.name,
      price: product.price,
      qty,
      recipe: product.recipe
    });

    for (const r of product.recipe) {
      requiredStock[r.ingredientId] = (requiredStock[r.ingredientId] || 0) + r.qty * qty;
    }
  }

  // Verify sufficient stock before deducting
  for (const [ingId, needed] of Object.entries(requiredStock)) {
    const ing = db.ingredients.find(i => i.id === ingId);
    if (!ing || ing.stock < needed) {
      return res.status(400).json({
        error: `Insufficient stock for ${ing ? ing.name : ingId}`
      });
    }
  }

  // Deduct stock
  for (const [ingId, needed] of Object.entries(requiredStock)) {
    const ing = db.ingredients.find(i => i.id === ingId);
    ing.stock -= needed;
  }

  const newOrder = {
    id: 'ORD-' + String(Date.now()).slice(-6),
    timestamp: new Date().toISOString(),
    items: orderItems,
    total,
    paymentMethod: paymentMethod || 'Cash',
    status: 'Completed'
  };

  db.orders.unshift(newOrder);
  writeDB(db);
  res.status(201).json({ order: newOrder, ingredients: db.ingredients });
});

// --- 6. VOID ORDER (Restores Deducted Ingredients) ---
app.post('/api/orders/:id/void', (req, res) => {
  const db = readDB();
  const order = db.orders.find(o => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status === 'Voided') {
    return res.status(400).json({ error: 'Order is already voided.' });
  }

  // Restore ingredients from order snapshot
  for (const item of order.items) {
    for (const r of item.recipe || []) {
      const ing = db.ingredients.find(i => i.id === r.ingredientId);
      if (ing) ing.stock += r.qty * item.qty;
    }
  }

  order.status = 'Voided';
  writeDB(db);
  res.json({ order, ingredients: db.ingredients });
});

// --- 7. CLEAR ALL TRANSACTION HISTORY ---
app.delete('/api/orders', (req, res) => {
  const db = readDB();
  db.orders = [];
  writeDB(db);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Kapelytics server running at http://localhost:${PORT}`);
});
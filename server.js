// server.js
// Entry point aplikasi — mendaftarkan semua middleware dan route

const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;

// ============================================================
// MIDDLEWARE GLOBAL
// ============================================================

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Nonaktifkan cache browser khusus untuk file JavaScript
app.use('/js', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
});

// Sajikan semua file statis KECUALI index.html dan login.html
// Kedua file itu harus melewati route handler agar isGuest / authenticate bisa bekerja
app.use(express.static('public', {
    index: false  // ← Matikan auto-serve index.html dari static
}));


// ============================================================
// IMPORT MIDDLEWARE CUSTOM
// ============================================================

const errorHandler = require('./middleware/errorHandler');

const { authenticate, isGuest } = require('./middleware/auth');

const { forceChangePassword } = require('./middleware/forceChangePassword');


// ============================================================
// IMPORT ROUTES
// ============================================================

const authRoutes      = require('./routes/auth');
const itemRoutes      = require('./routes/items');
const inventoryRoutes = require('./routes/inventory');
const supplierRoutes  = require('./routes/suppliers');
const storeRoutes     = require('./routes/stores');
const warehouseRoutes = require('./routes/warehouses');
const orderRoutes     = require('./routes/orders');
const userRoutes      = require('./routes/users');
const menuRoutes      = require('./routes/menus');
const reportRoutes    = require('./routes/reports');
const stockOutRoutes  = require('./routes/stockOut');
const rolesRoutes     = require('./routes/roles');


// ============================================================
// API ROUTES
// ============================================================

app.use('/api/auth',      authRoutes);

app.use('/api/items',      authenticate, forceChangePassword, itemRoutes);
app.use('/api/inventory',  authenticate, forceChangePassword, inventoryRoutes);
app.use('/api/suppliers',  authenticate, forceChangePassword, supplierRoutes);
app.use('/api/stores',     authenticate, forceChangePassword, storeRoutes);
app.use('/api/warehouses', authenticate, forceChangePassword, warehouseRoutes);
app.use('/api/orders',     authenticate, forceChangePassword, orderRoutes);
app.use('/api/users',      authenticate, forceChangePassword, userRoutes);
app.use('/api/menus',      authenticate, forceChangePassword, menuRoutes);
app.use('/api/reports',    authenticate, forceChangePassword, reportRoutes);
app.use('/api/stock-out',  authenticate, forceChangePassword, stockOutRoutes);
app.use('/api/roles',      authenticate, forceChangePassword, rolesRoutes);


// ============================================================
// HTML PAGE ROUTES
// ============================================================

// Route '/' selalu tampilkan login melalui isGuest
// isGuest akan hapus token & reset is_login, lalu redirect ke login
app.get('/', isGuest, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/login.html', isGuest, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/change-password.html', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'change-password.html'));
});

app.get('/dashboard', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// index.html sekarang melewati authenticate dulu
app.get('/index.html', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const pages = [
    'items', 'inventory', 'suppliers', 'stores',
    'warehouses', 'orders', 'users', 'reports',
    'stock-out',
    'roles'
];

pages.forEach(page => {
    app.get(`/${page}`, authenticate, (req, res) => {
        res.sendFile(path.join(__dirname, 'public', 'pages', `${page}.html`));
    });
});

// Route untuk halaman di dalam folder /pages/
// Semua file .html di folder pages/ wajib sudah login
app.get('/pages/:page', authenticate, (req, res) => {
    const page = req.params.page;
    res.sendFile(path.join(__dirname, 'public', 'pages', page), err => {
        if (err) res.status(404).json({ success: false, message: 'Halaman tidak ditemukan' });
    });
});


// ============================================================
// ERROR HANDLING
// ============================================================

app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
});

app.use(errorHandler);


// ============================================================
// JALANKAN SERVER
// ============================================================

app.listen(PORT, () => {
    console.log(`✅ Server berjalan di http://localhost:${PORT}`);
});
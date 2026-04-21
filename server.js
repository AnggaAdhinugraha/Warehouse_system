const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');
require('dotenv').config(); // Memuat variabel environment dari file .env (PORT, DB credentials, dll)

const app = express(); // Membuat instance aplikasi Express
const PORT = process.env.PORT || 3000; // Mengambil port dari .env, jika tidak ada gunakan 3000

// ============================================================
// MIDDLEWARE GLOBAL
// ============================================================

// Mengizinkan request dari origin manapun dengan dukungan credentials (cookie/token)
app.use(cors({ origin: true, credentials: true }));

// Mengurai body request berformat JSON (untuk API yang menerima JSON)
app.use(express.json());

// Mengurai body request berformat URL-encoded (untuk form HTML biasa)
app.use(express.urlencoded({ extended: true }));

// Mengurai cookie dari header request agar bisa diakses via req.cookies
app.use(cookieParser());

// Menonaktifkan cache browser khusus untuk file JavaScript (/js)
// Harus dipasang SEBELUM express.static agar header Cache-Control diterapkan duluan
app.use('/js', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store'); // Paksa browser selalu ambil file JS terbaru
    next();
});

// Menyajikan file statis dari folder 'public' (HTML, CSS, JS, gambar, dll)
app.use(express.static('public'));


// ============================================================
// IMPORT MIDDLEWARE CUSTOM
// ============================================================

// Menangani error yang terjadi di seluruh aplikasi secara terpusat
const errorHandler                   = require('./middleware/errorHandler');

// authenticate : Memverifikasi token JWT di cookie, memastikan user sudah login
// isGuest      : Memastikan user BELUM login (untuk halaman login/register)
const { authenticate, isGuest }      = require('./middleware/auth');

// Memaksa user yang belum mengganti password default untuk ganti password dulu
const { forceChangePassword }        = require('./middleware/forceChangePassword');


// ============================================================
// IMPORT ROUTES
// ============================================================

const authRoutes      = require('./routes/auth');       // Login, logout, cek sesi
const itemRoutes      = require('./routes/items');       // CRUD master data barang
const inventoryRoutes = require('./routes/inventory');   // Kelola stok gudang
const supplierRoutes  = require('./routes/suppliers');   // CRUD data supplier
const storeRoutes     = require('./routes/stores');      // CRUD data toko/cabang
const warehouseRoutes = require('./routes/warehouses');  // CRUD data gudang
const orderRoutes     = require('./routes/orders');      // Kelola purchase order
const userRoutes      = require('./routes/users');       // CRUD data pengguna sistem
const menuRoutes      = require('./routes/menus');       // Ambil menu navigasi sesuai role
const reportRoutes    = require('./routes/reports');     // Laporan & rekap data


// ============================================================
// API ROUTES
// ============================================================

// Rute autentikasi — bebas diakses tanpa login (untuk proses login itu sendiri)
app.use('/api/auth', authRoutes);

// Semua rute API di bawah ini wajib melewati dua middleware:
//   1. authenticate       → pastikan user sudah login (token valid)
//   2. forceChangePassword → pastikan user sudah ganti password default
app.use('/api/items',      authenticate, forceChangePassword, itemRoutes);
app.use('/api/inventory',  authenticate, forceChangePassword, inventoryRoutes);
app.use('/api/suppliers',  authenticate, forceChangePassword, supplierRoutes);
app.use('/api/stores',     authenticate, forceChangePassword, storeRoutes);
app.use('/api/warehouses', authenticate, forceChangePassword, warehouseRoutes);
app.use('/api/orders',     authenticate, forceChangePassword, orderRoutes);
app.use('/api/users',      authenticate, forceChangePassword, userRoutes);
app.use('/api/menus',      authenticate, forceChangePassword, menuRoutes);
app.use('/api/reports',    authenticate, forceChangePassword, reportRoutes);


// ============================================================
// HTML PAGE ROUTES
// ============================================================

// Halaman login — hanya bisa diakses jika BELUM login (isGuest)
// Jika sudah login, middleware isGuest akan redirect ke dashboard
app.get('/', isGuest, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});
app.get('/login.html', isGuest, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// Halaman ganti password — hanya butuh authenticate (sudah login), TANPA forceChangePassword
// Sengaja tidak pakai forceChangePassword agar user yang wajib ganti password
// tetap bisa mengakses halaman ini (tidak terjadi redirect loop)
app.get('/change-password.html', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'change-password.html'));
});

// Halaman dashboard — wajib sudah login
app.get('/dashboard', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/index.html', authenticate, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Halaman-halaman fitur utama — semua wajib sudah login
// Dibuat dinamis menggunakan loop agar tidak perlu tulis satu per satu
// Masing-masing akan melayani: /items, /inventory, /suppliers, /stores,
//                               /warehouses, /orders, /users, /reports
const pages = ['items', 'inventory', 'suppliers', 'stores', 'warehouses', 'orders', 'users', 'reports'];
pages.forEach(page => {
    app.get(`/${page}`, authenticate, (req, res) => {
        // Kirim file HTML yang sesuai dari folder public/pages/
        res.sendFile(path.join(__dirname, 'public', 'pages', `${page}.html`));
    });
});


// ============================================================
// ERROR HANDLING
// ============================================================

// Menangkap semua request ke URL yang tidak terdaftar di atas (404 Not Found)
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
});

// Middleware penanganan error terpusat — menangkap error yang di-throw dari route/middleware manapun
app.use(errorHandler);


// ============================================================
// MENJALANKAN SERVER
// ============================================================

// Mulai mendengarkan koneksi masuk pada port yang sudah ditentukan
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
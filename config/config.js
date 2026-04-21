// Mengambil konfigurasi dari file .env ke dalam process.env
require('dotenv').config();

// Export konfigurasi aplikasi
module.exports = {

    // Konfigurasi Aplikasi
    app: {
        port: process.env.PORT || 3000, // Port server, default 3000 jika tidak ada di .env
        env: process.env.NODE_ENV || 'development', // Environment (development / production)
    },

    // Konfigurasi Database
    db: {
        host:     process.env.DB_HOST     || 'localhost', // Host database
        port:     parseInt(process.env.DB_PORT) || 3306,  // Port database (dibulatkan ke integer)
        user:     process.env.DB_USER     || 'root',      // Username database
        password: process.env.DB_PASSWORD || '',          // Password database
        database: process.env.DB_NAME     || 'warehouse', // Nama database (default: warehouse)

        // Pengaturan koneksi pool database
        waitForConnections: true, // Menunggu koneksi jika semua koneksi sedang dipakai
        connectionLimit:    10,   // Maksimal jumlah koneksi aktif
        queueLimit:         0,    // Antrian tidak dibatasi

        timezone: '+00:00', // Set timezone ke UTC agar konsisten
    },

    // Konfigurasi JWT (Authentication)
    jwt: {
        secret:    process.env.JWT_SECRET     || 'fallback_secret_change_this', // Secret key untuk token JWT
        expiresIn: process.env.JWT_EXPIRES_IN || '8h', // Masa berlaku token (default 8 jam)
    },

    // buat konfigurasi Pagination
    pagination: {
        defaultPage: 1,  // Halaman default jika tidak diberikan
        defaultLimit: 10, // Jumlah data per halaman default
        maxLimit: 100    // Batas maksimal data per request
    }
};
// database/db.js
const mysql = require('mysql2');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    timezone: '+07:00'
});

const promisePool = pool.promise();

// Test koneksi saat startup
pool.getConnection((err, connection) => {
    if (err) {
        console.error('❌ Database connection failed:', err.message);
        return;
    }
    console.log('✅ Berhasil tersambung dengan database');
    connection.release();
});

// Helper query — selalu return array rows
const query = async (sql, params = []) => {
    try {
        const [rows] = await promisePool.execute(sql, params);
        return rows;
    } catch (error) {
        console.error('❌ Query error:', {
            message: error.message,
            sql,
            params
        });
        throw error;
    }
};

/**
 * Helper untuk transaksi manual.
 * Caller WAJIB memanggil conn.release() setelah selesai,
 * baik di blok try maupun finally, agar koneksi dikembalikan ke pool.
 */
const getConnection = async () => {
    const conn = await promisePool.getConnection();
    return conn;
};

module.exports = {
    pool: promisePool,
    query,
    getConnection
};
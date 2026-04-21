const mysql = require('mysql2');
const config = require('../config/config');

// Create pool
const pool = mysql.createPool({
    ...config.db,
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

// Helper query (CONSISTENT RETURN: rows only)
const query = async (sql, params = []) => {
    try {
        const [rows] = await promisePool.execute(sql, params);
        return rows; // SELALU return array rows
    } catch (error) {
        console.error('❌ Query error:', {
            message: error.message,
            sql,
            params
        });
        throw error;
    }
};

// Helper untuk transaksi
const getConnection = async () => {
    const conn = await promisePool.getConnection();

    // Tambahan safety (optional tapi bagus)
    conn.on('error', (err) => {
        console.error('❌ koneksi error:', err.message);
    });

    return conn;
};

module.exports = {
    pool: promisePool,
    query,
    getConnection
};
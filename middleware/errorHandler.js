const errorHandler = (err, req, res, next) => {
    console.error('🔴 Ada Kesalahan:', err);

    // MySQL duplicate entry
    if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
            success: false,
            message: 'Data sudah ada (entri duplikat)',
        });
    }

    // MySQL foreign key constraint
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({
            success: false,
            message: 'Tidak dapat menghapus data, data pengguna ini masih digunakan oleh data lain',
        });
    }

    // JWT errors yang lolos dari middleware auth
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Token tidak valid atau kedaluwarsa' });
    }

    // Default 500
    return res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Internal Server Error',
    });
};

module.exports = errorHandler;
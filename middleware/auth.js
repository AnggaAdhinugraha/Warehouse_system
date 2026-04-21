const jwt = require('jsonwebtoken');
const config = require('../config/config');
const db = require('../database/db');
const response = require('../helpers/response');

const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        let token = authHeader && authHeader.startsWith('Bearer ')
            ? authHeader.split(' ')[1]
            : null;

        if (!token && req.cookies && req.cookies.token) {
            token = req.cookies.token;
        }

        if (!token) {
            if (req.accepts('html')) return res.redirect('/login.html');
            return response.unauthorized(res, 'Akses token diperlukan!');
        }

        const decoded = jwt.verify(token, config.jwt.secret);

        const rows = await db.query(
            `SELECT u.user_id, u.user_name, u.full_name, u.role_id,
                    u.is_active, u.is_login, u.must_change_password,
                    r.role_code, r.role_name
             FROM users u
             JOIN roles r ON u.role_id = r.role_id
             WHERE u.user_id = ?
             LIMIT 1`,
            [decoded.user_id]
        );

        if (rows.length === 0) {
            if (req.accepts('html')) return res.redirect('/login.html');
            return response.unauthorized(res, 'User tidak ditemukan!');
        }

        const user = rows[0];

        if (user.is_active !== 1) {
            if (req.accepts('html')) return res.redirect('/login.html?error=inactive');
            return response.forbidden(res, 'User tidak aktif');
        }

        // Fix: was (user.is_login = 0) — assignment bug
        if (user.is_login === 0) {
            if (req.accepts('html')) return res.redirect('/login.html?error=session_expired');
            return response.unauthorized(res, 'Sesi telah berakhir, silahkan login lagi!');
        }

        // Fix: parseInt agar semua controller dapat integer
        req.user = {
            user_id:              parseInt(user.user_id),
            user_name:            user.user_name,
            full_name:            user.full_name,
            role_id:              parseInt(user.role_id),
            role_code:            user.role_code,
            role_name:            user.role_name,
            must_change_password: user.must_change_password === 1
        };

        next();

    } catch (err) {
        if (req.accepts('html')) return res.redirect('/login.html?error=unauthorized');
        if (err.name === 'TokenExpiredError') {
            return response.unauthorized(res, 'Token telah berakhir, silahkan login lagi!');
        }
        return response.unauthorized(res, 'Token tidak valid');
    }
};

const isGuest = (req, res, next) => {
    try {
        let token = req.cookies && req.cookies.token;

        if (!token) {
            const authHeader = req.headers['authorization'];
            token = authHeader && authHeader.startsWith('Bearer ')
                ? authHeader.split(' ')[1]
                : null;
        }

        if (token) {
            jwt.verify(token, config.jwt.secret);
            return res.redirect('/dashboard');
        }

        next();
    } catch (err) {
        next();
    }
};

const checkMustChangePassword = (req, res, next) => {
    try {
        if (req.user && req.user.must_change_password === true) {
            if (req.originalUrl.startsWith('/api/auth/change-password')) return next();
            if (req.originalUrl.startsWith('/api/auth/logout')) return next();

            if (req.accepts('html')) return res.redirect('/change-password.html');
            return response.forbidden(res, 'Anda harus mengubah kata sandi Anda sebelum melanjutkan');
        }
        next();
    } catch (err) {
        next(err);
    }
};

module.exports = { authenticate, isGuest, checkMustChangePassword };
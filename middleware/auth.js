// middleware/auth.js
const jwt      = require('jsonwebtoken');
const db       = require('../database/db');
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

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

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

        if (user.is_login === 0) {
            if (req.accepts('html')) return res.redirect('/login.html?error=session_expired');
            return response.unauthorized(res, 'Sesi telah berakhir, silahkan login lagi!');
        }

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
        res.clearCookie('token');
        if (req.accepts('html')) return res.redirect('/login.html?error=unauthorized');

        // ── PERUBAHAN: reset is_login saat token expired ──
        if (err.name === 'TokenExpiredError') {
            try {
                const decoded = jwt.decode(token);
                if (decoded?.user_id) {
                    await db.query('UPDATE users SET is_login = 0 WHERE user_id = ?', [decoded.user_id]);
                }
            } catch (_) {}
            return response.unauthorized(res, 'Token telah berakhir, silahkan login lagi!');
        }
        // ─────────────────────────────────────────────────

        return response.unauthorized(res, 'Token tidak valid');
    }
};

const isGuest = async (req, res, next) => {
    try {
        let token = req.cookies && req.cookies.token;

        if (!token) {
            const authHeader = req.headers['authorization'];
            token = authHeader && authHeader.startsWith('Bearer ')
                ? authHeader.split(' ')[1]
                : null;
        }

        if (token) {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);

                if (decoded?.user_id) {
                    await db.query(
                        'UPDATE users SET is_login = 0 WHERE user_id = ?',
                        [decoded.user_id]
                    );
                }
            } catch (e) {
                // Token expired/invalid — tidak perlu reset DB, lanjut hapus cookie
            }

            res.clearCookie('token');
        }

        next();

    } catch (err) {
        res.clearCookie('token');
        next();
    }
};

module.exports = { authenticate, isGuest };
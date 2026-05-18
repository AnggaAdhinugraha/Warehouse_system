// controllers/authController.js
const bcrypt   = require('bcrypt');
const jwt      = require('jsonwebtoken');
const db       = require('../database/db');
const response = require('../helpers/response');

// ================= LOGIN =================
exports.login = async (req, res, next) => {
    try {
        const { user_name, password } = req.body;

        if (!user_name || !password) {
            return response.badRequest(res, 'Username dan Password diperlukan.');
        }

        const rows = await db.query(
            `SELECT u.user_id, u.user_name, u.full_name, u.password,
                    u.role_id, u.is_active, u.must_change_password,
                    r.role_code, r.role_name, r.is_active AS role_is_active
             FROM users u
             JOIN roles r ON u.role_id = r.role_id
             WHERE u.user_name = ?
             LIMIT 1`,
            [user_name]
        );

        if (rows.length === 0) {
            return response.unauthorized(res, 'Password yang anda masukan salah, silahkan coba lagi!');
        }

        const user = rows[0];

        if (user.is_active !== 1) {
            return response.forbidden(res, 'Akun pengguna tidak aktif, hubungi Administrator');
        }

        if (user.role_is_active !== 1) {
            return response.forbidden(res, 'Role pengguna tidak aktif, hubungi Administrator');
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return response.unauthorized(res, 'Password yang anda masukan salah, silahkan coba lagi!');
        }

        // Reset sesi lama, set sesi baru
        await db.query('UPDATE users SET is_login = 0 WHERE user_name = ?', [user_name]);
        await db.query('UPDATE users SET is_login = 1 WHERE user_id = ?', [user.user_id]);

        const payload = {
            user_id:   user.user_id,
            user_name: user.user_name,
            role_id:   user.role_id,
            role_code: user.role_code
        };

        // Ganti config.jwt.secret → process.env.JWT_SECRET
        // Ganti config.jwt.expiresIn → process.env.JWT_EXPIRES_IN
        const token = jwt.sign(payload, process.env.JWT_SECRET, {
            expiresIn: process.env.JWT_EXPIRES_IN || '8h'
        });

        res.cookie('token', token, {
            httpOnly: true,
            secure:   process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge:   8 * 60 * 60 * 1000
        });

        return response.success(res, {
            user: {
                user_id:              user.user_id,
                user_name:            user.user_name,
                full_name:            user.full_name,
                role_id:              user.role_id,
                role_code:            user.role_code,
                role_name:            user.role_name,
                must_change_password: user.must_change_password === 1
            }
        }, 'Berhasil login');

    } catch (error) {
        next(error);
    }
};

// ================= LOGOUT =================
exports.logout = async (req, res, next) => {
    try {
        const userId = req.user.user_id;

        await db.query('UPDATE users SET is_login = 0 WHERE user_id = ?', [userId]);

        res.clearCookie('token');

        return response.success(res, {}, 'Berhasil logout');

    } catch (error) {
        next(error);
    }
};

// ================= GET DATA USER =================
exports.me = async (req, res, next) => {
    try {
        return response.success(res, req.user, 'Data pengguna diambil');
    } catch (error) {
        next(error);
    }
};

// ================= CHANGE PASSWORD =================
exports.changePassword = async (req, res, next) => {
    try {
        const { old_password, new_password } = req.body;
        const userId = req.user.user_id;

        if (!old_password || !new_password) {
            return response.badRequest(res, 'Kata sandi lama dan kata sandi baru diperlukan.');
        }

        if (new_password.length < 6) {
            return response.badRequest(res, 'Kata sandi baru harus minimal 6 karakter.');
        }

        if (new_password === old_password) {
            return response.badRequest(res, 'Kata sandi baru tidak boleh sama dengan kata sandi lama.');
        }

        const rows = await db.query(
            'SELECT password FROM users WHERE user_id = ?',
            [userId]
        );

        if (rows.length === 0) {
            return response.notFound(res, 'User not found');
        }

        const isOldPasswordValid = await bcrypt.compare(old_password, rows[0].password);

        if (!isOldPasswordValid) {
            return response.unauthorized(res, 'Password yang anda masukan salah, silahkan coba lagi!');
        }

        // Ganti config.bcryptSaltRounds → hardcode 10
        const newPasswordHash = await bcrypt.hash(new_password, 10);

        await db.query(
            'UPDATE users SET password = ?, must_change_password = 0 WHERE user_id = ?',
            [newPasswordHash, userId]
        );

        return response.success(res, {}, 'Berhasil mengganti password');

    } catch (error) {
        next(error);
    }
};
// import library untuk hashing password
const bcrypt = require('bcryptjs');

// import library untuk membuat token JWT
const jwt = require('jsonwebtoken');

// import konfigurasi (secret key, dll)
const config = require('../config/config');

// import koneksi database
const db = require('../database/db');

// import helper untuk response (success, error, dll)
const response = require('../helpers/response');


// ================= LOGIN =================
exports.login = async (req, res, next) => {
    try {
        // ambil user_name dan password dari request body
        const { user_name, password } = req.body;

        // validasi jika user_name atau password kosong
        if (!user_name || !password) {
            return response.badRequest(res, 'Username dan Password diperlukan.');
        }

        // query untuk ambil data user + role dari database
        const rows = await db.query(
            `SELECT u.user_id, u.user_name, u.full_name, u.password,
                    u.role_id, u.is_active, u.must_change_password,
                    r.role_code, r.role_name
             FROM users u
             JOIN roles r ON u.role_id = r.role_id
             WHERE u.user_name = ?
             LIMIT 1`,
            [user_name]
        );

        // jika user tidak ditemukan
        if (rows.length === 0) {
            return response.unauthorized(res, 'Password yang anda masukan salah, silahkan coba lagi!');
        }

        // ambil data user pertama
        const user = rows[0];

        // cek apakah user aktif
        if (user.is_active !== 1) {
            return response.forbidden(res, 'Akun pengguna tidak aktif');
        }

        // cek apakah password cocok dengan hash di database
        const isPasswordValid = await bcrypt.compare(password, user.password);

        // jika password salah
        if (!isPasswordValid) {
            return response.unauthorized(res, 'Password yang anda masukan salah, silahkan coba lagi!');
        }

        // update status login menjadi 1 (user sedang login)
        await db.query(
            'UPDATE users SET is_login = 1 WHERE user_id = ?',
            [user.user_id]
        );

        // reset is_login dulu (antisipasi browser ditutup tanpa logout)
        await db.query(
            'UPDATE users SET is_login = 0 WHERE user_name = ?',
            [user_name]
        );

        // set kembali is_login menjadi 1 (login aktif)
        await db.query(
            'UPDATE users SET is_login = 1 WHERE user_id = ?',
        [user.user_id]
        );

        // payload data yang akan dimasukkan ke JWT
        const payload = {
            user_id:   user.user_id,
            user_name: user.user_name,
            role_id:   user.role_id,
            role_code: user.role_code
        };

        // generate token JWT
        const token = jwt.sign(payload, config.jwt.secret, {
            expiresIn: config.jwt.expiresIn // masa berlaku token
        });

        // simpan token ke cookie (httpOnly agar lebih aman)
        res.cookie('token', token, {
            httpOnly: true, // tidak bisa diakses JS (lebih aman)
            secure: process.env.NODE_ENV === 'production', // hanya https di production
            sameSite: 'lax' // proteksi CSRF dasar
        });

        // kirim response sukses beserta data user
        return response.success(res, {
            user: {
                user_id:              user.user_id,
                user_name:            user.user_name,
                full_name:            user.full_name,
                role_id:              user.role_id,
                role_code:            user.role_code,
                role_name:            user.role_name,
                must_change_password: user.must_change_password === 1 // convert ke boolean
            }
        }, 'Berhasil login');

    } catch (error) {
        // kirim error ke middleware error handler
        next(error);
    }
};


// ================= LOGOUT =================
exports.logout = async (req, res, next) => {
    try {
        // ambil user_id dari token (req.user)
        const userId = req.user.user_id;

        // update status login menjadi 0 (logout)
        await db.query(
            'UPDATE users SET is_login = 0 WHERE user_id = ?',
            [userId]
        );

        // hapus cookie token
        res.clearCookie('token');

        // kirim response sukses
        return response.success(res, {}, 'Berhasil login');

    } catch (error) {
        // kirim error ke middleware
        next(error);
    }
};


// ================= GET DATA USER =================
exports.me = async (req, res, next) => {
    try {
        // kirim data user dari middleware (JWT decode)
        return response.success(res, req.user, 'Data pengguna diambil');
    } catch (error) {
        next(error);
    }
};


// ================= CHANGE PASSWORD =================
exports.changePassword = async (req, res, next) => {
    try {
        // ambil password lama dan baru dari request
        const { old_password, new_password } = req.body;

        // ambil user_id dari token
        const userId = req.user.user_id;

        // validasi jika field kosong
        if (!old_password || !new_password) {
            return response.badRequest(res, 'Kata sandi lama dan kata sandi baru diperlukan.');
        }

        // validasi panjang password minimal 6 karakter
        if (new_password.length < 6) {
            return response.badRequest(res, 'Kata sandi baru harus minimal 6 karakter.');
        }

        // ambil password lama dari database
        const rows = await db.query(
            'SELECT password FROM users WHERE user_id = ?',
            [userId]
        );

        // jika user tidak ditemukan
        if (rows.length === 0) {
            return response.notFound(res, 'User not found');
        }

        // cek apakah password lama sesuai
        const isOldPasswordValid = await bcrypt.compare(old_password, rows[0].password);

        // jika password lama salah
        if (!isOldPasswordValid) {
            return response.unauthorized(res, 'Password yang anda masukan salah, silahkan coba lagi!');
        }

        // hash password baru
        const newPasswordHash = await bcrypt.hash(new_password, config.bcryptSaltRounds || 10);

        // update password + set must_change_password = 0
        await db.query(
            'UPDATE users SET password = ?, must_change_password = 0 WHERE user_id = ?',
            [newPasswordHash, userId]
        );

        // kirim response sukses
        return response.success(res, {}, 'Berhasil mengganti password');

    } catch (error) {
        // kirim error ke middleware
        next(error);
    }
};
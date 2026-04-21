// middleware/rbac.js

const db       = require('../database/db');
const response = require('../helpers/response');

// Endpoint yang sama sekali tidak boleh diakses oleh staff (GET maupun WRITE)
const STAFF_FULLY_BLOCKED = [
    '/users',
];

// Endpoint yang boleh di-WRITE oleh STAFF
const STAFF_WRITE_ALLOWED = [
    '/orders',
    '/inventory',
];

const authorize = (menuLink, isSubmenu = false) => {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return response.unauthorized(res, 'Unauthorized');
            }

            const role_code = req.user.role_code;

            // ADMIN & MGR: akses penuh tanpa cek apapun
            if (role_code === 'ADMIN' || role_code === 'MGR') {
                return next();
            }

            // STAFF: cek hak akses
            if (role_code === 'STAFF') {

                // Blokir penuh: GET maupun WRITE tidak diizinkan
                if (STAFF_FULLY_BLOCKED.includes(menuLink)) {
                    return response.forbidden(res, 'Anda tidak memiliki izin untuk mengakses fitur pengguna');
                }

                // GET (read) boleh di semua endpoint yang tidak diblokir di atas
                if (req.method === 'GET') {
                    return next();
                }

                // POST/PUT/PATCH/DELETE hanya boleh di endpoint tertentu
                if (STAFF_WRITE_ALLOWED.includes(menuLink)) {
                    return next();
                }

                return response.forbidden(res, 'Anda tidak memiliki izin untuk melakukan tindakan ini');
            }

            // Fallback untuk role lain basis database
            const role_id = req.user.role_id;
            if (!role_id) return next();

            let rows;
            if (!isSubmenu) {
                rows = await db.query(
                    `SELECT 1
                     FROM role_menus rm
                     JOIN menus m ON m.menu_id = rm.menu_id
                     WHERE rm.role_id = ?
                       AND m.menu_link = ?
                       AND m.is_active = 1
                     LIMIT 1`,
                    [role_id, menuLink]
                );
            } else {
                rows = await db.query(
                    `SELECT 1
                     FROM role_submenus rs
                     JOIN submenus s ON s.submenu_id = rs.submenu_id
                     WHERE rs.role_id = ?
                       AND s.submenu_link = ?
                       AND s.is_active = 1
                     LIMIT 1`,
                    [role_id, menuLink]
                );
            }

            if (rows.length === 0) {
                const checkTable = await db.query('SELECT COUNT(*) as total FROM role_menus');
                if (checkTable[0]?.total === 0) return next();
                return response.forbidden(res, 'Anda tidak memiliki izin untuk mengakses halaman ini');
            }

            next();

        } catch (err) {
            console.error('RBAC Error:', err.message);
            next();
        }
    };
};

module.exports = { authorize };
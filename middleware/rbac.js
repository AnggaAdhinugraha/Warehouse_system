// middleware/rbac.js
// Role-Based Access Control — mengatur hak akses berdasarkan role user

const db       = require('../database/db');
const response = require('../helpers/response');

const STAFF_FULLY_BLOCKED = [
    '/roles',
];

const STAFF_WRITE_ALLOWED = [
    '/orders',
    '/inventory',
    '/stock-out',
];

const ADMIN_ONLY = [
    '/roles',
];

const authorize = (menuLink, isSubmenu = false) => {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return response.unauthorized(res, 'Unauthorized');
            }

            const role_code = req.user.role_code;

            if (role_code === 'ADMIN') {
                return next();
            }

            if (ADMIN_ONLY.includes(menuLink)) {
                return response.forbidden(res, 'Hanya Administrator yang dapat mengakses fitur ini');
            }

            if (role_code === 'MGR') {
                return next();
            }

            if (role_code === 'STAFF') {
                if (STAFF_FULLY_BLOCKED.includes(menuLink)) {
                    return response.forbidden(res, 'Anda tidak memiliki izin untuk mengakses fitur ini');
                }

                if (req.method === 'GET') {
                    return next();
                }

                if (STAFF_WRITE_ALLOWED.includes(menuLink)) {
                    if (menuLink === '/stock-out' && req.path.endsWith('/approve')) {
                        return response.forbidden(res, 'Hanya Admin atau Manager yang dapat menyetujui pengeluaran barang');
                    }
                    return next();
                }

                return response.forbidden(res, 'Anda tidak memiliki izin untuk melakukan tindakan ini');
            }

            // Role selain ADMIN, MGR, STAFF (misal: Supervisor, Leader, dll)
            // dicek langsung ke DB role_menus / role_submenus
            // Jika tidak punya akses di tabel tersebut, tetap diblokir
            const role_id = req.user.role_id;

            if (!role_id) {
                return response.forbidden(res, 'Role tidak valid');
            }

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

                if (parseInt(checkTable[0]?.total) === 0) {
                    return next();
                }

                return response.forbidden(
                    res,
                    'Anda tidak memiliki izin untuk mengakses halaman ini'
                );
            }

            next();

        } catch (err) {
            console.error('RBAC Error:', err.message);
            return response.forbidden(
                res,
                'Terjadi kesalahan otorisasi akses'
            );
        }
    };
};

module.exports = { authorize };
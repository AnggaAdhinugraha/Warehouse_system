const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/usersController');
const { authorize } = require('../middleware/rbac');
const db       = require('../database/db');
const response = require('../helpers/response');

// /approvers → dipakai di form orders, STAFF boleh akses (untuk pilih approver)
router.get('/approvers', controller.getApprovers);

// Semua route /users lainnya hanya untuk ADMIN & MGR
router.get('/roles', authorize('/users', true), async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT role_id, role_code, role_name
             FROM roles
             WHERE is_active = 1
             ORDER BY role_id ASC`
        );
        return response.success(res, rows);
    } catch (err) { next(err); }
});

// Hak akses menu per user — GET & PUT
router.get('/:id/menus', authorize('/users', true), controller.getUserMenus);
router.put('/:id/menus', authorize('/users', true), controller.assignUserMenus);

router.get('/',    authorize('/users', true), controller.getAll);
router.get('/:id', authorize('/users', true), controller.getById);
router.post('/',                   authorize('/users', true), controller.create);
router.put('/:id',                 authorize('/users', true), controller.update);
router.post('/:id/reset-password', authorize('/users', true), controller.resetPassword);
router.delete('/:id',              authorize('/users', true), controller.remove);

module.exports = router;
// routes/roles.js
// Mendefinisikan semua endpoint API untuk fitur manajemen role

const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/rolesController');
const { authorize } = require('../middleware/rbac');

// Semua route roles hanya bisa diakses ADMIN
// GET /api/roles/menus — ambil semua menu untuk form assign
router.get('/menus', authorize('/roles'), controller.getAllMenus);

// GET /api/roles — daftar semua role
router.get('/', authorize('/roles'), controller.getAll);

// GET /api/roles/:id — detail role beserta menu yang dimiliki
router.get('/:id', authorize('/roles'), controller.getById);

// POST /api/roles — tambah role baru
router.post('/', authorize('/roles'), controller.create);

// PUT /api/roles/:id — perbarui data role
router.put('/:id', authorize('/roles'), controller.update);

// PUT /api/roles/:id/menus — assign menu dan submenu ke role
router.put('/:id/menus', authorize('/roles'), controller.assignMenus);

// DELETE /api/roles/:id — hapus role
router.delete('/:id', authorize('/roles'), controller.remove);

module.exports = router;
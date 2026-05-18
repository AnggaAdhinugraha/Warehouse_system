// routes/menus.js
const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/menusController');

// Tidak perlu authorize — semua user yang login boleh akses menus
router.get('/by-role', controller.getByRole);
router.get('/',        controller.getAll);
router.get('/:id',     controller.getById);


// Tambahkan route untuk createSubmenu dan assignRoleMenu yang sebelumnya tidak terdaftar
router.post('/',           controller.createMenu);
router.post('/submenu',    controller.createSubmenu);
router.post('/role-menus', controller.assignRoleMenu);

router.put('/:id',     controller.update);
router.delete('/:id',  controller.remove);

module.exports = router;
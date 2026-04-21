const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/menusController');

// Tidak perlu authorize — semua user yang login boleh akses menus
router.get('/by-role', controller.getByRole);
router.get('/',        controller.getAll);
router.get('/:id',     controller.getById);
router.post('/',       controller.create);
router.put('/:id',     controller.update);
router.delete('/:id',  controller.remove);

module.exports = router;
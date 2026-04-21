const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/itemsController');
const { authorize } = require('../middleware/rbac');

// ✅ Route tanpa auth untuk low-stock (internal use)
router.get('/low-stock', controller.getLowStock);

// ✅ GET tidak perlu authorize (semua role bisa lihat)
router.get('/',     controller.getAll);
router.get('/:id',  controller.getById);

// ✅ CREATE, UPDATE, DELETE butuh authorize
router.post('/',      authorize('/items', false), controller.create);
router.put('/:id',    authorize('/items', false), controller.update);
router.delete('/:id', authorize('/items', false), controller.remove);

module.exports = router;
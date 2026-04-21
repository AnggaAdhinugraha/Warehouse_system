const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/inventoryController');
const { authorize } = require('../middleware/rbac');

router.get('/',              controller.getAll);
router.get('/:id',           controller.getById);
router.post('/',             authorize('/inventory', false), controller.create);
router.patch('/adjust',       authorize('/inventory', false), controller.adjust); // ✅ tambah ini
router.put('/:id',           authorize('/inventory', false), controller.update);
router.delete('/:id',        authorize('/inventory', false), controller.remove);

module.exports = router;
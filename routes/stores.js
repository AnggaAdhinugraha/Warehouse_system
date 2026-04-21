const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/storesController');
const { authorize } = require('../middleware/rbac');

router.get('/',       controller.getAll);
router.get('/:id',    controller.getById);
router.post('/',      authorize('/stores', true), controller.create);
router.put('/:id',    authorize('/stores', true), controller.update);
router.delete('/:id', authorize('/stores', true), controller.remove);

module.exports = router;
const express = require('express');
const { requireAuth } = require('../middleware/authmiddleware');
const tasks = require('../controllers/taskcontroller');

const router = express.Router();

router.use(requireAuth); // every task route needs a logged-in user

router.get('/', tasks.listTasks);
router.post('/', tasks.createTask);
router.get('/:id', tasks.getTask);
router.put('/:id', tasks.updateTask);
router.patch('/:id/status', tasks.updateTaskStatus);
router.delete('/:id', tasks.deleteTask);

module.exports = router;

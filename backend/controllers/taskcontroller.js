// Task CRUD. Controllers: read the request → validate → call the service →
// send the right status code. No SQL here.
const AppError = require('../utils/AppError');
const taskService = require('../services/taskservice');
const { validateTask, validateStatus, validateTaskQuery, parseId } = require('../utils/validators');

// 404 (not 403) for someone else's task: we don't even confirm that it exists.
const notFound = () => new AppError(404, 'Task not found', undefined, 'TASK_NOT_FOUND');

// GET /api/tasks?status=&priority=&due=&search=&sort=&order=&page=&limit=
async function listTasks(req, res) {
  const filters = validateTaskQuery(req.query);
  res.json(await taskService.listTasks(req.user.id, filters));
}

// GET /api/tasks/:id
async function getTask(req, res) {
  const task = await taskService.getTask(req.user.id, parseId(req.params.id));
  if (!task) throw notFound();
  res.json({ task });
}

// POST /api/tasks
async function createTask(req, res) {
  const task = await taskService.createTask(req.user.id, validateTask(req.body));
  res.status(201).location(`/api/tasks/${task.id}`).json({ task });
}

// PUT /api/tasks/:id  (replace all editable fields)
async function updateTask(req, res) {
  const task = await taskService.updateTask(req.user.id, parseId(req.params.id), validateTask(req.body));
  if (!task) throw notFound();
  res.json({ task });
}

// PATCH /api/tasks/:id/status  (change only the status)
async function updateTaskStatus(req, res) {
  const task = await taskService.updateStatus(req.user.id, parseId(req.params.id), validateStatus(req.body));
  if (!task) throw notFound();
  res.json({ task });
}

// DELETE /api/tasks/:id
async function deleteTask(req, res) {
  const deleted = await taskService.deleteTask(req.user.id, parseId(req.params.id));
  if (!deleted) throw notFound();
  res.status(204).end();
}

module.exports = { listTasks, getTask, createTask, updateTask, updateTaskStatus, deleteTask };

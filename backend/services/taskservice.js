// All SQL for tasks lives here. Controllers deal with HTTP; this file deals
// with the database. Every query includes `user_id = ?` so a user can only
// ever read or change their own rows (authorization at the data layer).
const pool = require('../config/db');

const TASK_COLUMNS = `
  id, title, description, priority, status, due_date, completed_at, created_at, updated_at,
  (status <> 'Completed' AND due_date IS NOT NULL AND due_date < CURDATE()) AS is_overdue`;

// Column names / ORDER BY cannot be sent as "?" parameters, so they must come
// from a fixed whitelist – never from user input directly.
const ORDER_BY = {
  due_date: (dir) => `due_date IS NULL, due_date ${dir}, id DESC`, // tasks without a date go last
  priority: (dir) => `FIELD(priority, 'High', 'Medium', 'Low') ${dir}, due_date IS NULL, due_date ASC`,
  created_at: (dir) => `created_at ${dir}, id ${dir}`,
  updated_at: (dir) => `updated_at ${dir}, id ${dir}`,
  title: (dir) => `title ${dir}, id ASC`,
};

function toTask(row) {
  return { ...row, is_overdue: Boolean(row.is_overdue) };
}

// Escape LIKE wildcards so searching for "100%" means a literal percent sign.
function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function buildWhere(userId, filters) {
  const clauses = ['user_id = ?'];
  const params = [userId];

  if (filters.status) {
    clauses.push('status = ?');
    params.push(filters.status);
  }
  if (filters.priority) {
    clauses.push('priority = ?');
    params.push(filters.priority);
  }
  if (filters.search) {
    clauses.push('(title LIKE ? OR description LIKE ?)');
    const pattern = likePattern(filters.search);
    params.push(pattern, pattern);
  }
  switch (filters.due) {
    case 'overdue':
      clauses.push("status <> 'Completed' AND due_date < CURDATE()");
      break;
    case 'today':
      clauses.push('due_date = CURDATE()');
      break;
    case 'week':
      clauses.push('due_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 7 DAY');
      break;
    case 'none':
      clauses.push('due_date IS NULL');
      break;
    default:
      break;
  }
  return { where: clauses.join(' AND '), params };
}

async function listTasks(userId, filters) {
  const { where, params } = buildWhere(userId, filters);
  const orderBy = ORDER_BY[filters.sort](filters.order === 'asc' ? 'ASC' : 'DESC');
  const offset = (filters.page - 1) * filters.limit;

  const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM tasks WHERE ${where}`, params);
  // LIMIT/OFFSET are validated integers (see validateTaskQuery), so inlining
  // them is safe; MySQL prepared statements are picky about LIMIT parameters.
  const [rows] = await pool.execute(
    `SELECT ${TASK_COLUMNS} FROM tasks WHERE ${where} ORDER BY ${orderBy} LIMIT ${filters.limit} OFFSET ${offset}`,
    params,
  );

  return {
    tasks: rows.map(toTask),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

async function getTask(userId, taskId) {
  const [rows] = await pool.execute(`SELECT ${TASK_COLUMNS} FROM tasks WHERE id = ? AND user_id = ?`, [taskId, userId]);
  return rows.length ? toTask(rows[0]) : null;
}

async function createTask(userId, task) {
  const [result] = await pool.execute(
    `INSERT INTO tasks (user_id, title, description, priority, status, due_date, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, IF(? = 'Completed', NOW(), NULL))`,
    [userId, task.title, task.description, task.priority, task.status, task.dueDate, task.status],
  );
  return getTask(userId, result.insertId);
}

// completed_at: keep the original completion time if it was already completed,
// set it now if it is becoming completed, clear it if it is re-opened.
const COMPLETED_AT_SQL = "completed_at = IF(? = 'Completed', COALESCE(completed_at, NOW()), NULL)";

async function updateTask(userId, taskId, task) {
  const [result] = await pool.execute(
    `UPDATE tasks
     SET title = ?, description = ?, priority = ?, status = ?, due_date = ?, ${COMPLETED_AT_SQL}
     WHERE id = ? AND user_id = ?`,
    [task.title, task.description, task.priority, task.status, task.dueDate, task.status, taskId, userId],
  );
  return result.affectedRows ? getTask(userId, taskId) : null;
}

async function updateStatus(userId, taskId, status) {
  const [result] = await pool.execute(
    `UPDATE tasks SET status = ?, ${COMPLETED_AT_SQL} WHERE id = ? AND user_id = ?`,
    [status, status, taskId, userId],
  );
  return result.affectedRows ? getTask(userId, taskId) : null;
}

async function deleteTask(userId, taskId) {
  const [result] = await pool.execute('DELETE FROM tasks WHERE id = ? AND user_id = ?', [taskId, userId]);
  return result.affectedRows > 0;
}

module.exports = { listTasks, getTask, createTask, updateTask, updateStatus, deleteTask };

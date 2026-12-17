// SQL for the users table.
const pool = require('../config/db');

const WELCOME_TASKS = [
  {
    title: 'Explore your TaskFlow dashboard',
    description: 'See your totals, completion rate and upcoming deadlines at a glance.',
    priority: 'Low',
    dueInDays: 1,
  },
  {
    title: 'Create your first real task',
    description: 'Use the "New task" button. Give it a priority and a due date.',
    priority: 'Medium',
    dueInDays: 2,
  },
  {
    title: 'Try the task board',
    description: 'Drag a card from Pending to In Progress to change its status.',
    priority: 'High',
    dueInDays: 3,
  },
];

async function findByEmail(email) {
  const [rows] = await pool.execute(
    'SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?',
    [email],
  );
  return rows[0] || null;
}

async function findPasswordHash(userId) {
  const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [userId]);
  return rows.length ? rows[0].password_hash : null;
}

async function emailTakenByOther(email, userId) {
  const [rows] = await pool.execute('SELECT id FROM users WHERE email = ? AND id <> ?', [email, userId]);
  return rows.length > 0;
}

// Creates the user AND their welcome tasks atomically: if any insert fails,
// ROLLBACK undoes everything, so we never end up with half a registration.
async function createUserWithWelcomeTasks({ name, email, passwordHash }) {
  const connection = await pool.getConnection(); // a transaction must use ONE connection
  try {
    await connection.beginTransaction();

    const [result] = await connection.execute(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash],
    );
    const userId = result.insertId;

    const rowsSql = WELCOME_TASKS.map(() => '(?, ?, ?, ?, CURDATE() + INTERVAL ? DAY)').join(', ');
    const values = WELCOME_TASKS.flatMap((t) => [userId, t.title, t.description, t.priority, t.dueInDays]);
    await connection.execute(
      `INSERT INTO tasks (user_id, title, description, priority, due_date) VALUES ${rowsSql}`,
      values,
    );

    await connection.commit();
    return userId;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release(); // always give the connection back to the pool
  }
}

// JOIN + aggregates: the user's details plus their task counts in one query.
async function getProfile(userId) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.created_at,
            COUNT(t.id)                 AS task_count,
            SUM(t.status = 'Completed') AS completed_count
     FROM users u
     LEFT JOIN tasks t ON t.user_id = u.id
     WHERE u.id = ?
     GROUP BY u.id`,
    [userId],
  );
  if (!rows.length) return null;
  const row = rows[0];
  return { ...row, task_count: Number(row.task_count) || 0, completed_count: Number(row.completed_count) || 0 };
}

async function updateProfile(userId, { name, email }) {
  await pool.execute('UPDATE users SET name = ?, email = ? WHERE id = ?', [name, email, userId]);
}

async function updatePassword(userId, passwordHash) {
  await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
}

// ON DELETE CASCADE on tasks.user_id removes the user's tasks as well.
async function deleteUser(userId) {
  await pool.execute('DELETE FROM users WHERE id = ?', [userId]);
}

module.exports = {
  findByEmail,
  findPasswordHash,
  emailTakenByOther,
  createUserWithWelcomeTasks,
  getProfile,
  updateProfile,
  updatePassword,
  deleteUser,
};

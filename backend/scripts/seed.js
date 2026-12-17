// Creates a demo account with realistic tasks so the dashboard has data to show.
// Usage: npm run seed      →  demo@taskflow.dev / Demo@1234
require('../config/env');
const bcrypt = require('bcrypt');
const pool = require('../config/db');

const DEMO = { name: 'Demo User', email: 'demo@taskflow.dev', password: 'Demo@1234' };

// [title, description, priority, status, due in days (null = no date), completed days ago]
const TASKS = [
  ['Complete project documentation', 'Write the README: setup, API table, architecture diagram.', 'High', 'In Progress', 1, null],
  ['Prepare for technical interview', 'Revise Node event loop, SQL joins, JWT vs sessions.', 'High', 'Pending', 0, null],
  ['Review database schema', 'Check foreign keys, indexes and ON DELETE behaviour.', 'Medium', 'Completed', -2, 1],
  ['Update GitHub repository', 'Push latest changes and tidy up the commit history.', 'Low', 'Pending', 3, null],
  ['Fix overdue-date timezone bug', 'Dates were shifting by one day – use dateStrings in mysql2.', 'High', 'Pending', -1, null],
  ['Write API tests', 'Cover auth, ownership checks and validation errors.', 'Medium', 'Completed', -3, 2],
  ['Design dashboard cards', 'Totals, completion ring, deadlines list.', 'Medium', 'Completed', -5, 4],
  ['Add search and filters', 'Filter by status, priority and due date; search title/description.', 'Medium', 'Completed', -1, 0],
  ['Deploy to Render', 'Configure env vars and a managed MySQL instance.', 'High', 'Pending', 5, null],
  ['Plan next sprint', null, 'Low', 'Pending', null, null],
  ['Refactor task service', 'Move SQL out of controllers into services.', 'Medium', 'In Progress', 2, null],
  ['Read about database indexing', 'B+ trees, composite indexes, leftmost prefix rule.', 'Low', 'Completed', null, 6],
  ['Responsive layout for mobile', 'Collapse the sidebar below 900px.', 'Medium', 'Pending', 7, null],
  ['Set up error monitoring', 'Log 5xx errors with request context.', 'Low', 'Pending', 12, null],
];

async function main() {
  const passwordHash = await bcrypt.hash(DEMO.password, Number(process.env.BCRYPT_ROUNDS) || 10);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('DELETE FROM users WHERE email = ?', [DEMO.email]); // tasks cascade
    const [result] = await connection.execute(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [DEMO.name, DEMO.email, passwordHash],
    );
    for (const [title, description, priority, status, dueIn, doneAgo] of TASKS) {
      await connection.execute(
        `INSERT INTO tasks (user_id, title, description, priority, status, due_date, completed_at)
         VALUES (?, ?, ?, ?, ?,
                 IF(? IS NULL, NULL, CURDATE() + INTERVAL ? DAY),
                 IF(? IS NULL, NULL, NOW() - INTERVAL ? DAY))`,
        [result.insertId, title, description, priority, status, dueIn, dueIn, doneAgo, doneAgo],
      );
    }
    await connection.commit();
    console.log(`✓ Seeded ${TASKS.length} tasks. Log in with ${DEMO.email} / ${DEMO.password}`);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('✗ Seed failed:', err.message);
  process.exit(1);
});

// Dashboard statistics – every number is computed by MySQL, nothing is hardcoded.
const pool = require('../config/db');

const SUMMARY_SQL = `
  SELECT COUNT(*)                                                     AS total,
         SUM(status = 'Completed')                                    AS completed,
         SUM(status = 'Pending')                                      AS pending,
         SUM(status = 'In Progress')                                  AS in_progress,
         SUM(status <> 'Completed' AND due_date < CURDATE())          AS overdue,
         SUM(status <> 'Completed' AND due_date = CURDATE())          AS due_today,
         SUM(status <> 'Completed'
             AND due_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 7 DAY) AS due_this_week
  FROM tasks
  WHERE user_id = ?`;

const BY_PRIORITY_SQL = `
  SELECT priority, COUNT(*) AS total, SUM(status = 'Completed') AS completed
  FROM tasks
  WHERE user_id = ?
  GROUP BY priority`;

const RECENT_SQL = `
  SELECT id, title, priority, status, due_date, updated_at,
         (status <> 'Completed' AND due_date < CURDATE()) AS is_overdue
  FROM tasks
  WHERE user_id = ?
  ORDER BY updated_at DESC, id DESC
  LIMIT 5`;

// Overdue first (earliest date first), then the next deadlines.
const UPCOMING_SQL = `
  SELECT id, title, priority, status, due_date,
         (due_date < CURDATE()) AS is_overdue
  FROM tasks
  WHERE user_id = ? AND status <> 'Completed' AND due_date IS NOT NULL
  ORDER BY due_date ASC, FIELD(priority, 'High', 'Medium', 'Low')
  LIMIT 6`;

const LAST_7_DAYS_SQL = `
  SELECT DATE(completed_at) AS day, COUNT(*) AS completed
  FROM tasks
  WHERE user_id = ? AND completed_at >= CURDATE() - INTERVAL 6 DAY
  GROUP BY DATE(completed_at)`;

const TODAY_SQL = 'SELECT CURDATE() AS today';

// SUM() returns DECIMAL, which mysql2 gives back as a string ("3"), and NULL
// when the user has no rows – normalise both to numbers.
const num = (value) => Number(value) || 0;

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

async function getDashboardStats(userId) {
  // The five queries are independent, so run them in parallel on the pool.
  const [[[summary]], [priorityRows], [recent], [upcoming], [weekRows], [[{ today }]]] = await Promise.all([
    pool.execute(SUMMARY_SQL, [userId]),
    pool.execute(BY_PRIORITY_SQL, [userId]),
    pool.execute(RECENT_SQL, [userId]),
    pool.execute(UPCOMING_SQL, [userId]),
    pool.execute(LAST_7_DAYS_SQL, [userId]),
    pool.query(TODAY_SQL),
  ]);

  const total = num(summary.total);
  const completed = num(summary.completed);

  // Make sure all three priorities appear even when the user has none of one.
  const byPriority = ['High', 'Medium', 'Low'].map((priority) => {
    const row = priorityRows.find((r) => r.priority === priority);
    return { priority, total: row ? num(row.total) : 0, completed: row ? num(row.completed) : 0 };
  });

  // Fill in days with zero completions so the chart always has 7 bars.
  const counts = new Map(weekRows.map((r) => [r.day, num(r.completed)]));
  const [y, m, d] = today.split('-').map(Number);
  const completedLast7Days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = isoDate(new Date(Date.UTC(y, m - 1, d - i)));
    completedLast7Days.push({ date: day, completed: counts.get(day) || 0 });
  }

  const flag = (rows) => rows.map((r) => ({ ...r, is_overdue: Boolean(r.is_overdue) }));

  return {
    today,
    summary: {
      total,
      completed,
      pending: num(summary.pending),
      in_progress: num(summary.in_progress),
      overdue: num(summary.overdue),
      due_today: num(summary.due_today),
      due_this_week: num(summary.due_this_week),
      completion_rate: total ? Math.round((completed / total) * 100) : 0,
    },
    by_priority: byPriority,
    recent_tasks: flag(recent),
    upcoming_deadlines: flag(upcoming),
    completed_last_7_days: completedLast7Days,
  };
}

module.exports = { getDashboardStats };

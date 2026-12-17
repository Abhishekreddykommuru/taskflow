-- =====================================================================
-- TaskFlow – the important SQL queries, explained
-- Every query the backend runs is parameterised ("?" placeholders);
-- the values below (user_id = 1 etc.) are just examples.
-- =====================================================================

USE taskflow;

-- 1. Register (inside a transaction together with the welcome tasks)
INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?);

-- 2. Login – uses the UNIQUE index on email, so this is an index lookup, not a scan
SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?;

-- 3. Profile: JOIN + aggregates.
--    LEFT JOIN so a user with zero tasks still returns one row (COUNT(t.id) = 0).
--    GROUP BY u.id is legal under ONLY_FULL_GROUP_BY because u.name/u.email are
--    functionally dependent on the primary key.
SELECT u.id, u.name, u.email, u.created_at,
       COUNT(t.id)                 AS task_count,
       SUM(t.status = 'Completed') AS completed_count
FROM users u
LEFT JOIN tasks t ON t.user_id = u.id
WHERE u.id = 1
GROUP BY u.id;

-- 4. List tasks with filters (built dynamically, values always parameterised).
--    ORDER BY columns can NOT be parameterised, so they come from a whitelist.
SELECT id, title, priority, status, due_date,
       (status <> 'Completed' AND due_date < CURDATE()) AS is_overdue
FROM tasks
WHERE user_id = 1
  AND status = 'Pending'
  AND priority = 'High'
  AND (title LIKE '%report%' OR description LIKE '%report%')
ORDER BY due_date IS NULL, due_date ASC, id DESC   -- NULL due dates go last
LIMIT 10 OFFSET 0;

-- 5. Ownership check is part of the WHERE clause, so another user's id
--    simply matches 0 rows → the API answers 404.
SELECT * FROM tasks WHERE id = 42 AND user_id = 1;
UPDATE tasks SET status = 'Completed', completed_at = NOW() WHERE id = 42 AND user_id = 1;
DELETE FROM tasks WHERE id = 42 AND user_id = 1;

-- 6. Dashboard summary: one pass over the user's rows using conditional aggregation.
--    In MySQL a boolean expression is 1/0, so SUM(condition) counts matching rows.
SELECT COUNT(*)                                                          AS total,
       SUM(status = 'Completed')                                         AS completed,
       SUM(status = 'Pending')                                           AS pending,
       SUM(status = 'In Progress')                                       AS in_progress,
       SUM(status <> 'Completed' AND due_date < CURDATE())               AS overdue,
       SUM(status <> 'Completed' AND due_date = CURDATE())               AS due_today,
       SUM(status <> 'Completed'
           AND due_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 7 DAY) AS due_this_week
FROM tasks
WHERE user_id = 1;

-- 7. GROUP BY: tasks per priority
SELECT priority, COUNT(*) AS total, SUM(status = 'Completed') AS completed
FROM tasks
WHERE user_id = 1
GROUP BY priority;

-- 8. GROUP BY a date: completions per day for the last 7 days
SELECT DATE(completed_at) AS day, COUNT(*) AS completed
FROM tasks
WHERE user_id = 1 AND completed_at >= CURDATE() - INTERVAL 6 DAY
GROUP BY DATE(completed_at)
ORDER BY day;

-- 9. HAVING (filter on an aggregate): users with more than 5 overdue tasks (admin-style query)
SELECT u.id, u.name, COUNT(*) AS overdue_tasks
FROM users u
JOIN tasks t ON t.user_id = u.id
WHERE t.status <> 'Completed' AND t.due_date < CURDATE()
GROUP BY u.id
HAVING COUNT(*) > 5;

-- 10. Check that a query uses an index
EXPLAIN SELECT * FROM tasks WHERE user_id = 1 AND status = 'Pending';

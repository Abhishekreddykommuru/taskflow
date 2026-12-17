-- =====================================================================
-- TaskFlow – database schema (MySQL 8+)
--
-- Run with:   mysql -u root -p < database/schema.sql
-- or:         cd backend && npm run db:init      (no mysql CLI needed)
--
-- Relationship:   users (1) ──────< (N) tasks
--   One user owns many tasks; every task belongs to exactly one user.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS taskflow
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE taskflow;

-- ---------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100)  NOT NULL,
  email         VARCHAR(150)  NOT NULL,
  password_hash VARCHAR(255)  NOT NULL,              -- bcrypt hash, never the plain password
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT pk_users       PRIMARY KEY (id),
  CONSTRAINT uq_users_email UNIQUE (email)           -- also creates an index used by login
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  title        VARCHAR(200) NOT NULL,
  description  TEXT         NULL,
  priority     ENUM('Low', 'Medium', 'High')                 NOT NULL DEFAULT 'Medium',
  status       ENUM('Pending', 'In Progress', 'Completed')   NOT NULL DEFAULT 'Pending',
  due_date     DATE         NULL,                      -- a calendar date, no time part
  completed_at TIMESTAMP    NULL DEFAULT NULL,         -- set when status becomes Completed
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT pk_tasks PRIMARY KEY (id),

  -- Foreign key: a task cannot point at a user that does not exist.
  -- ON DELETE CASCADE: deleting a user deletes their tasks too.
  CONSTRAINT fk_tasks_user FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT chk_tasks_title_not_blank CHECK (CHAR_LENGTH(TRIM(title)) > 0),

  -- Every query filters by user_id first, so user_id is the leftmost column.
  -- (user_id, status)   → list/board filtered by status, dashboard counts
  -- (user_id, due_date) → overdue / upcoming deadline queries, sort by due date
  -- The FK on user_id reuses idx_tasks_user_status, so no extra index is needed.
  INDEX idx_tasks_user_status (user_id, status),
  INDEX idx_tasks_user_due    (user_id, due_date)
) ENGINE = InnoDB;

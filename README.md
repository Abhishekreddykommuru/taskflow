# TaskFlow – Personal Task Management System

A full-stack task manager built with **vanilla HTML, CSS and JavaScript**, a **Node.js + Express REST API**, and a **MySQL** database.
Users sign up, log in securely, create tasks with priorities and deadlines, move them across a drag-and-drop board, and see live productivity statistics that are computed by SQL.

> No frontend framework on purpose. The aim is to show clearly how the browser, the HTTP API, the server and the relational database work together.

![Dashboard](docs/screenshots/dashboard.png)

| Task list (search, filters, sort, pagination) | Kanban board (drag & drop) |
|---|---|
| ![Tasks](docs/screenshots/tasks.png) | ![Board](docs/screenshots/board.png) |
| **Login** | **Dark mode** |
| ![Login](docs/screenshots/login.png) | ![Dark](docs/screenshots/dashboard-dark.png) |

---

## Features

**Authentication**
- Register, log in and log out. Passwords are hashed with **bcrypt**.
- A **JWT** is stored in an **HttpOnly, SameSite=Strict cookie**, so page JavaScript can never read it.
- Expired sessions send the user back to login with a message, then return them to the page they were on.
- Duplicate emails return `409`.
- Login and register are rate-limited per IP.

**Tasks**
- Create, view, edit and delete tasks, each with a title, description, priority (Low/Medium/High), status (Pending/In Progress/Completed) and due date.
- Search title and description, filter by status, priority and deadline (overdue, today, next 7 days, none), sort, and paginate.
- Filter state is kept in the URL, so views can be shared and refreshed.
- Quick actions: tick a task to complete it, change its status inline, and confirm before delete.
- Kanban board with HTML5 drag and drop and optimistic updates. Each card also has a "Move to" select for keyboard and touch users.

**Dashboard (all numbers come from MySQL)**
- Total, completed, pending, in-progress and overdue counts, plus the completion percentage.
- Completion broken down by priority (`GROUP BY`).
- Completions per day for the last 7 days.
- Recent activity and upcoming deadlines, with overdue tasks listed first.

**Profile**
- Edit name and email, with a duplicate check.
- Change password, which requires the current password.
- Delete the account. The tasks are removed by `ON DELETE CASCADE`.
- Light and dark theme.

**Quality**
- Responsive down to 360px: the sidebar collapses into a drawer.
- Loading skeletons, empty states, toasts and inline field errors.
- Keyboard accessible: focus trap in dialogs, `/` focuses search.
- 20 automated API tests.

---

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Structure | HTML5 (semantic) | Accessible, crawlable markup |
| Styling | CSS3: custom properties, Flexbox, Grid, media queries | Themeable, responsive, no framework |
| Frontend logic | Vanilla JavaScript (ES2020+), `fetch`, DOM APIs | Shows DOM, events and async without hiding them behind React |
| Runtime | Node.js 20+ | Non-blocking I/O, same language on both sides |
| Framework | Express 5 | Routing and middleware. Async errors reach the error handler automatically |
| Database | MySQL 8 (InnoDB) | Relational data, foreign keys, transactions |
| DB driver | mysql2 (promise API, connection pool) | Prepared statements (`?` placeholders) |
| Auth | jsonwebtoken + bcrypt | Stateless sessions and slow, salted password hashes |
| Tests | `node:test` + `fetch` (built in) | No Jest or Supertest needed |

Runtime dependencies: **4** (`express`, `mysql2`, `bcrypt`, `jsonwebtoken`). `.env` loading, cookie parsing, security headers and rate limiting are each a few lines of our own code.

---

## Architecture

```
 Browser (HTML/CSS/JS)                Node.js + Express                         MySQL
┌──────────────────────┐  HTTP/JSON  ┌───────────────────────────────────┐  SQL  ┌──────────┐
│ login / dashboard /  │ ──────────▶ │ securityHeaders → express.json()   │ ────▶ │  users   │
│ tasks / board pages  │  + cookie   │   → router → requireAuth (JWT)     │       │  tasks   │
│ js/api.js (fetch)    │ ◀────────── │   → controller (validate, status)  │ ◀──── │          │
└──────────────────────┘             │   → service (parameterised SQL)    │       └──────────┘
                                     │ errorHandler (one JSON error shape)│
                                     └───────────────────────────────────┘
```

**What happens when a user creates a task**

1. The user fills in the "New task" dialog. `taskmodal.js` validates it in the browser for instant feedback.
2. `api.post('/tasks', data)` sends `POST /api/tasks` with a JSON body. The browser attaches the `tf_token` cookie automatically.
3. Express runs `securityHeaders`, then `express.json()`, which parses the body into `req.body`.
4. `taskroutes.js` → `requireAuth` verifies the JWT signature and expiry, then sets `req.user.id`.
5. `taskcontroller.createTask` calls `validateTask(req.body)` because the server never trusts the client.
6. `taskservice.createTask` runs `INSERT INTO tasks (...) VALUES (?, ?, ...)`, a parameterised query that rules out SQL injection.
7. MySQL checks the constraints (FK to `users`, ENUMs, NOT NULL) and stores the row.
8. The API responds `201 Created`, with a `Location: /api/tasks/:id` header and `{ "task": {...} }`.
9. The frontend closes the dialog, shows a toast and re-fetches the list.

If anything throws along the way, the central `errorHandler` turns it into a JSON error with the right status code (`400` / `401` / `404` / `409` / `429` / `500`).

---

## Database design

```
users (1) ─────────────< (N) tasks
```

```sql
CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE tasks (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  title        VARCHAR(200) NOT NULL,
  description  TEXT,
  priority     ENUM('Low','Medium','High') NOT NULL DEFAULT 'Medium',
  status       ENUM('Pending','In Progress','Completed') NOT NULL DEFAULT 'Pending',
  due_date     DATE,
  completed_at TIMESTAMP NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_tasks_user_status (user_id, status),
  INDEX idx_tasks_user_due    (user_id, due_date)
);
```

Concepts the schema demonstrates:
- **Primary and foreign keys**, and a one-to-many relationship.
- **UNIQUE** email, enforced by the database. This also covers the race between two simultaneous sign-ups.
- **ENUM and CHECK** constraints.
- **Composite indexes** with `user_id` as the leftmost column, because every query filters by user first.
- **Conditional aggregation** for the dashboard: `SUM(status = 'Completed')`.
- **GROUP BY / HAVING**, and a **LEFT JOIN** for the profile counts.
- A **transaction** in registration, which inserts the user and their welcome tasks atomically.

See [`database/schema.sql`](database/schema.sql) and the annotated [`database/queries.sql`](database/queries.sql).

---

## REST API

All task, dashboard and user routes require the auth cookie. Errors always look like `{ "error": { "message", "code?", "details?" } }`.

| Method | Endpoint | Description | Success |
|---|---|---|---|
| POST | `/api/auth/register` | Create an account and log in | 201 |
| POST | `/api/auth/login` | Log in, which sets the HttpOnly cookie | 200 |
| GET | `/api/auth/me` | Current user, with task counts (JOIN) | 200 |
| POST | `/api/auth/logout` | Clear the cookie | 200 |
| GET | `/api/tasks` | List with `status, priority, due, search, sort, order, page, limit` | 200 |
| POST | `/api/tasks` | Create a task | 201 |
| GET | `/api/tasks/:id` | Get one task (404 if it's not yours) | 200 |
| PUT | `/api/tasks/:id` | Replace a task | 200 |
| PATCH | `/api/tasks/:id/status` | Change only the status | 200 |
| DELETE | `/api/tasks/:id` | Delete a task | 204 |
| GET | `/api/dashboard/stats` | Summary, per-priority counts, last 7 days, recent and upcoming tasks | 200 |
| PUT | `/api/users/me` | Update name and email | 200 |
| PUT | `/api/users/me/password` | Change password | 200 |
| DELETE | `/api/users/me` | Delete the account (body: `{ password }`) | 204 |
| GET | `/api/health` | Liveness and DB check | 200 |

**Ownership.** Every task query includes `WHERE id = ? AND user_id = ?`. Changing the id in the URL to someone else's task therefore returns `404`. That is deliberate: a `403` would confirm the task exists.

A Postman collection is in [`docs/TaskFlow.postman_collection.json`](docs/TaskFlow.postman_collection.json).

---

## Security

| Concern | What TaskFlow does |
|---|---|
| Password storage | bcrypt with a per-password salt and a cost factor. The hash is never returned by the API |
| Session theft (XSS) | JWT in an `HttpOnly` cookie, so JS can't read it. All user text is escaped before going into `innerHTML`. A strict CSP blocks inline scripts |
| CSRF | `SameSite=Strict` cookie, and JSON-only API |
| SQL injection | Prepared statements for all values. `ORDER BY` columns come from a whitelist. `LIKE` wildcards are escaped |
| Broken access control | Ownership enforced in SQL (`AND user_id = ?`). Returns 404 for other users' tasks |
| Brute force | Rate limit on login and register. Identical error for unknown email and wrong password. Dummy bcrypt compare to equalise timing |
| Token tampering | Signature verified with a pinned algorithm (`HS256`). Expiry checked |
| Open redirect | `?next=` must be a same-site path |
| Info leakage | No `X-Powered-By`. 500 errors return a generic message (details only in server logs) |
| Secrets | `.env` (git-ignored). The server refuses to start without a 32+ character `JWT_SECRET` |

---

## Getting started

**Prerequisites:** Node.js 20.12+ and MySQL 8+.

```bash
git clone git@github.com:Abhishekreddykommuru/taskflow.git
cd taskflow/backend
npm install
cp .env.example .env          # then set DB_PASSWORD and JWT_SECRET
npm run db:init               # creates the database + tables from database/schema.sql
npm run seed                  # optional: demo@taskflow.dev / Demo@1234 with sample tasks
npm run dev                   # http://localhost:3000  (auto-restarts on changes)
```

To generate a JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

You can also create the schema with the MySQL CLI: `mysql -u root -p < database/schema.sql`.

The Express server serves both the API (`/api/...`) and the frontend (`/`, `/tasks`, `/board`, `/profile`, `/login`, `/register`). Because both come from the same origin, there is no CORS to configure.

### Tests

```bash
cd backend
npm test
```

There are 20 end-to-end tests. They start the app on a random port, hit the real MySQL database and clean up after themselves. They cover:
- validation and malformed JSON
- duplicate email, and generic login errors
- cookie flags
- ownership (user B can't touch user A's task)
- SQL-injection attempts
- `completed_at` handling
- dashboard aggregates
- password change, logout, and cascade delete

---

## Project structure

```
taskflow/
├── frontend/                 # static files served by Express
│   ├── index.html            # dashboard
│   ├── tasks.html            # task list
│   ├── board.html            # kanban board
│   ├── profile.html          # account settings
│   ├── login.html, register.html, 404.html
│   ├── css/  style.css (tokens, components) · auth.css · dashboard.css
│   ├── js/   api.js        – fetch wrapper, error handling, 401 → login
│   │         ui.js         – icons, escaping, dates, toasts, modals
│   │         layout.js     – auth check + sidebar for app pages
│   │         taskmodal.js  – shared create/edit dialog
│   │         auth.js · dashboard.js · tasks.js · board.js · profile.js · theme.js
│   └── assets/logo.svg
├── backend/
│   ├── server.js             # entry: check DB, listen, graceful shutdown
│   ├── app.js                # express app: middleware → routes → static → errors
│   ├── config/   env.js (loads .env) · db.js (mysql2 pool)
│   ├── routes/   authroutes · taskroutes · dashboardroutes · userroutes
│   ├── middleware/ authmiddleware (JWT) · errormiddleware · ratelimiter · security
│   ├── controllers/ authcontroller · taskcontroller · dashboardcontroller · usercontroller
│   ├── services/ taskservice · dashboardservice · userservice   (all SQL lives here)
│   ├── utils/    validators.js · AppError.js
│   ├── scripts/  initdb.js · seed.js
│   └── tests/    api.test.js
├── database/  schema.sql · queries.sql
└── docs/      screenshots · Postman collection
```

**Layering.** Each layer has one job:
- **Routes** decide which handler runs and which middleware guards it.
- **Controllers** speak HTTP: they read the request, validate, choose the status code and send JSON.
- **Services** speak SQL.

This is MVC with the HTML pages as the View.

---

## Deployment

Any Node host plus a managed MySQL instance works. For example, Render or Railway for the app, with Aiven, Railway MySQL or PlanetScale for the database.

1. Create the MySQL database and run `database/schema.sql` against it.
2. Create a web service from this repo with:
   - root directory `backend`
   - build command `npm install`
   - start command `npm start`
3. Set these environment variables:
   - `NODE_ENV=production`
   - `JWT_SECRET`
   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
   - `DB_SSL=true` (and `DB_SSL_CA` if the provider gives you a CA file)
   - `TZ=Asia/Kolkata`
4. With `NODE_ENV=production`, cookies are marked `Secure` (HTTPS only) and Express trusts the proxy's `X-Forwarded-For`, so rate limiting sees each client's real IP.

---

## Design decisions & trade-offs

- **JWT in a cookie, not localStorage.** localStorage is readable by any script on the page, so a single XSS bug would leak the token. An HttpOnly cookie isn't readable by scripts.
  - Trade-off: a stateless JWT can't be revoked before it expires. Logout clears the cookie. For forced logout you would add a token version column or a denylist.
- **Vanilla JS multi-page app.** Each page is plain HTML plus one script. Shared behaviour lives in `api.js`, `ui.js` and `layout.js`. With more pages, components or a framework would start to pay off.
- **`dateStrings: true`.** `due_date` is a calendar date, not an instant. Leaving it as `'YYYY-MM-DD'` avoids the classic "date shifts by one day" timezone bug.
- **Status change is its own `PATCH` route.** It is the most frequent update (checkbox, board, inline select) and needs only one field, while `PUT` replaces the whole task.
- **Offset pagination.** Simple and fine for personal task lists. For very large tables, keyset (cursor) pagination avoids scanning skipped rows.
- **In-memory rate limiter.** Correct for a single instance. With horizontal scaling, the counters would move to Redis.

## Possible next steps

- Refresh tokens with rotation, plus email verification and password reset.
- Tags or projects: a many-to-many `task_tags` table.
- Subtasks and recurring tasks.
- Notifications for due-today tasks.
- Docker Compose for one-command setup, and CI running `npm test` on every push.

---

## Resume summary

**TaskFlow – Full-Stack Task Management System** | HTML, CSS, JavaScript, Node.js, Express.js, MySQL
- Developed a full-stack task management application with a vanilla JavaScript frontend and a RESTful Express.js API (15 endpoints), enabling users to manage tasks, priorities, deadlines and status through a dashboard, filterable task list and drag-and-drop Kanban board.
- Implemented secure authentication with bcrypt password hashing and JWTs in HttpOnly, SameSite cookies, enforced per-user authorization at the query level, and prevented SQL injection with parameterized queries and whitelisted sorting.
- Designed a normalized MySQL schema with foreign keys, cascading deletes, unique and check constraints and composite indexes. Built dashboard statistics with SQL aggregation (conditional SUM, GROUP BY, JOIN) and used a transaction for registration.
- Wrote 20 automated end-to-end API tests with Node's built-in test runner, covering validation, ownership checks, injection attempts and cascade deletes.

## License

MIT

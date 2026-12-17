// Server-side validation. The frontend validates too, but that is only for UX:
// anyone can call the API directly (curl, Postman), so the server must re-check.
// Each validator returns clean, normalised values or throws a 400 AppError
// whose `details` maps field → message so the UI can show it under the input.
const AppError = require('./AppError');

const PRIORITIES = ['Low', 'Medium', 'High'];
const STATUSES = ['Pending', 'In Progress', 'Completed'];
const DUE_FILTERS = ['overdue', 'today', 'week', 'none'];
const SORT_FIELDS = ['due_date', 'priority', 'created_at', 'updated_at', 'title'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function fail(errors) {
  if (Object.keys(errors).length) {
    throw new AppError(400, 'Please fix the highlighted fields', errors, 'VALIDATION_ERROR');
  }
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');

function isRealDate(value) {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  // Rejects things like 2026-02-31 (JS would roll it over to March 3rd)
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && y >= 1970 && y <= 2999;
}

function checkPassword(password, errors, field = 'password') {
  if (typeof password !== 'string' || password.length < 8) {
    errors[field] = 'Password must be at least 8 characters';
  } else if (Buffer.byteLength(password) > 72) {
    // bcrypt only uses the first 72 bytes – longer input would be silently truncated
    errors[field] = 'Password must be at most 72 characters';
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors[field] = 'Password must contain at least one letter and one number';
  }
}

function checkName(name, errors) {
  if (name.length < 2) errors.name = 'Name must be at least 2 characters';
  else if (name.length > 100) errors.name = 'Name must be at most 100 characters';
}

function checkEmail(email, errors) {
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address';
  else if (email.length > 150) errors.email = 'Email must be at most 150 characters';
}

function validateRegistration(body = {}) {
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const errors = {};
  checkName(name, errors);
  checkEmail(email, errors);
  checkPassword(body.password, errors);
  fail(errors);
  return { name, email, password: body.password };
}

function validateLogin(body = {}) {
  const email = str(body.email).toLowerCase();
  const errors = {};
  if (!email) errors.email = 'Email is required';
  if (typeof body.password !== 'string' || !body.password) errors.password = 'Password is required';
  fail(errors);
  return { email, password: body.password };
}

function validateProfile(body = {}) {
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  const errors = {};
  checkName(name, errors);
  checkEmail(email, errors);
  fail(errors);
  return { name, email };
}

function validatePasswordChange(body = {}) {
  const errors = {};
  if (typeof body.currentPassword !== 'string' || !body.currentPassword) {
    errors.currentPassword = 'Current password is required';
  }
  checkPassword(body.newPassword, errors, 'newPassword');
  if (!errors.newPassword && body.newPassword === body.currentPassword) {
    errors.newPassword = 'New password must be different from the current one';
  }
  fail(errors);
  return { currentPassword: body.currentPassword, newPassword: body.newPassword };
}

// Used by POST (create) and PUT (full update): title is required, the rest have defaults.
function validateTask(body = {}) {
  const errors = {};
  const title = str(body.title);
  const description = str(body.description);
  const priority = body.priority === undefined ? 'Medium' : body.priority;
  const status = body.status === undefined ? 'Pending' : body.status;
  let dueDate = body.due_date === undefined || body.due_date === '' ? null : body.due_date;

  if (!title) errors.title = 'Title is required';
  else if (title.length > 200) errors.title = 'Title must be at most 200 characters';
  if (description.length > 5000) errors.description = 'Description must be at most 5000 characters';
  if (!PRIORITIES.includes(priority)) errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}`;
  if (!STATUSES.includes(status)) errors.status = `Status must be one of: ${STATUSES.join(', ')}`;
  if (dueDate !== null && (typeof dueDate !== 'string' || !isRealDate(dueDate))) {
    errors.due_date = 'Due date must be a valid date (YYYY-MM-DD)';
  }
  fail(errors);
  return { title, description: description || null, priority, status, dueDate };
}

function validateStatus(body = {}) {
  if (!STATUSES.includes(body.status)) {
    fail({ status: `Status must be one of: ${STATUSES.join(', ')}` });
  }
  return body.status;
}

// Query string for GET /api/tasks. Unknown values fall back to defaults
// instead of erroring, except where the value would be ambiguous.
function validateTaskQuery(query = {}) {
  const errors = {};
  const pick = (v) => (typeof v === 'string' ? v.trim() : '');

  const status = pick(query.status);
  const priority = pick(query.priority);
  const due = pick(query.due);
  const search = pick(query.search).slice(0, 100);
  const sort = SORT_FIELDS.includes(pick(query.sort)) ? pick(query.sort) : 'created_at';
  const order = pick(query.order).toLowerCase() === 'asc' ? 'asc' : 'desc';
  const page = Number.parseInt(query.page, 10);
  const limit = Number.parseInt(query.limit, 10);

  if (status && !STATUSES.includes(status)) errors.status = 'Unknown status filter';
  if (priority && !PRIORITIES.includes(priority)) errors.priority = 'Unknown priority filter';
  if (due && !DUE_FILTERS.includes(due)) errors.due = 'Unknown due-date filter';
  fail(errors);

  return {
    status: status || null,
    priority: priority || null,
    due: due || null,
    search: search || null,
    sort,
    order,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 200) : 20,
  };
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'Invalid id');
  return id;
}

module.exports = {
  PRIORITIES,
  STATUSES,
  validateRegistration,
  validateLogin,
  validateProfile,
  validatePasswordChange,
  validateTask,
  validateStatus,
  validateTaskQuery,
  parseId,
};

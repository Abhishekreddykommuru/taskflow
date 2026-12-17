// Centralised error handling. Controllers just `throw`; Express 5 forwards
// errors from async handlers here automatically (Express 4 needed a wrapper).
const AppError = require('../utils/AppError');

// 404 for unknown /api routes (registered after all API routers)
function apiNotFound(req, res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, undefined, 'NOT_FOUND'));
}

// Express recognises error middleware by its 4 arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Something went wrong on our side. Please try again.';
  let details;
  let code;

  if (err instanceof AppError) {
    ({ status, message, details, code } = err);
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
    code = 'INVALID_JSON';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large';
  } else if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    // FK violation: the user in the token no longer exists (account deleted)
    status = 401;
    message = 'Your account no longer exists. Please log in again.';
    code = 'INVALID_TOKEN';
  }

  if (status >= 500) {
    // Log the real error for us; never leak stack traces or SQL to the client.
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  }

  res.status(status).json({ error: { message, code, details } });
}

module.exports = { apiNotFound, errorHandler };

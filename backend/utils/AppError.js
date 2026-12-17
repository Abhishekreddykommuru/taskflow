// An error we throw on purpose, carrying the HTTP status to send.
// Anything that is NOT an AppError is treated as an unexpected 500.
class AppError extends Error {
  constructor(status, message, details, code) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.details = details; // e.g. { email: 'Already registered' } for field errors
    this.code = code;       // machine-readable, e.g. 'TOKEN_EXPIRED'
  }
}

module.exports = AppError;

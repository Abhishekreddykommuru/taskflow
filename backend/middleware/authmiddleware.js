// Authentication middleware.
// The JWT lives in an HttpOnly cookie, so the browser sends it automatically
// and JavaScript on the page can never read it (protects it from XSS theft).
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const AppError = require('../utils/AppError');

const COOKIE_NAME = 'tf_token';

// Tiny cookie parser: "a=1; tf_token=xyz" → { a: '1', tf_token: 'xyz' }
function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

function requireAuth(req, res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!token) {
    return next(new AppError(401, 'Please log in to continue', undefined, 'NOT_AUTHENTICATED'));
  }

  try {
    // verify() checks the signature AND the exp claim. Pinning the algorithm
    // prevents "alg: none" / algorithm-confusion attacks.
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    req.user = { id: Number(payload.sub) };
    return next();
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    return next(new AppError(
      401,
      expired ? 'Your session has expired. Please log in again.' : 'Invalid session. Please log in again.',
      undefined,
      expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
    ));
  }
}

module.exports = { requireAuth, parseCookies, COOKIE_NAME };

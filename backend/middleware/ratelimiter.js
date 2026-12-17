// Fixed-window, in-memory rate limiter for login/registration (slows down
// password guessing). In-memory means it is per process: with several
// server instances you would move the counters to Redis.
const AppError = require('../utils/AppError');

function rateLimit({ windowMs, max, message }) {
  const hits = new Map(); // ip → { count, resetAt }

  // Periodically forget expired windows so the Map can't grow forever.
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    let entry = hits.get(req.ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(req.ip, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return next(new AppError(429, message, undefined, 'RATE_LIMITED'));
    }
    return next();
  };
}

module.exports = rateLimit;

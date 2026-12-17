// A few security headers, set by hand instead of pulling in helmet.
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');           // don't guess MIME types
  res.setHeader('X-Frame-Options', 'DENY');                     // no clickjacking via iframes
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // CSP: only load scripts/styles/data from our own origin. Inline <script>
  // is blocked, which turns most XSS bugs into harmless text.
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
      "connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  );
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store'); // API data is per-user: never cache it
  }
  next();
}

module.exports = securityHeaders;

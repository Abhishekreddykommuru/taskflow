// Registration, login, current user, logout.
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const AppError = require('../utils/AppError');
const userService = require('../services/userservice');
const { validateRegistration, validateLogin } = require('../utils/validators');
const { COOKIE_NAME } = require('../middleware/authmiddleware');

const COOKIE_OPTIONS = {
  httpOnly: true,                 // JS can't read it → XSS can't steal the token
  secure: config.isProduction,    // HTTPS only in production
  sameSite: 'strict',             // not sent on cross-site requests → CSRF protection
  path: '/',
};

// Used when the email doesn't exist, so a failed login takes the same time
// either way and response timing doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', config.bcryptRounds);

function startSession(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: `${config.tokenTtlHours}h`,
  });
  res.cookie(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge: config.tokenTtlHours * 60 * 60 * 1000 });
}

function clearSession(res) {
  res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
}

const emailTaken = () =>
  new AppError(409, 'An account with this email already exists', { email: 'This email is already registered' }, 'EMAIL_TAKEN');

// POST /api/auth/register
async function register(req, res) {
  const { name, email, password } = validateRegistration(req.body);

  if (await userService.findByEmail(email)) throw emailTaken();

  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
  let userId;
  try {
    userId = await userService.createUserWithWelcomeTasks({ name, email, passwordHash });
  } catch (err) {
    // Two sign-ups with the same email at the same moment: both pass the check
    // above, but the UNIQUE constraint lets only one INSERT succeed.
    if (err.code === 'ER_DUP_ENTRY') throw emailTaken();
    throw err;
  }

  startSession(res, userId);
  res.status(201).json({ user: await userService.getProfile(userId) });
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = validateLogin(req.body);
  const user = await userService.findByEmail(email);
  const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  // Same message for "no such email" and "wrong password" (no user enumeration).
  if (!user || !passwordOk) throw new AppError(401, 'Invalid email or password', undefined, 'INVALID_CREDENTIALS');

  startSession(res, user.id);
  res.json({ user: await userService.getProfile(user.id) });
}

// GET /api/auth/me
async function me(req, res) {
  const user = await userService.getProfile(req.user.id);
  if (!user) {
    clearSession(res);
    throw new AppError(401, 'Your account no longer exists', undefined, 'INVALID_TOKEN');
  }
  res.json({ user });
}

// POST /api/auth/logout
// JWTs are stateless, so "logout" = delete the cookie from the browser.
function logout(req, res) {
  clearSession(res);
  res.json({ message: 'Logged out' });
}

module.exports = { register, login, me, logout, startSession, clearSession };

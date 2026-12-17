// Profile / account settings for the logged-in user.
const bcrypt = require('bcrypt');
const config = require('../config/env');
const AppError = require('../utils/AppError');
const userService = require('../services/userservice');
const { validateProfile, validatePasswordChange } = require('../utils/validators');
const { clearSession } = require('./authcontroller');

async function checkCurrentPassword(userId, password, field) {
  const hash = await userService.findPasswordHash(userId);
  if (!hash) throw new AppError(401, 'Your account no longer exists', undefined, 'INVALID_TOKEN');
  if (typeof password !== 'string' || !(await bcrypt.compare(password, hash))) {
    throw new AppError(400, 'Current password is incorrect', { [field]: 'Incorrect password' }, 'WRONG_PASSWORD');
  }
}

// PUT /api/users/me
async function updateProfile(req, res) {
  const { name, email } = validateProfile(req.body);
  if (await userService.emailTakenByOther(email, req.user.id)) {
    throw new AppError(409, 'That email is used by another account', { email: 'Already registered' }, 'EMAIL_TAKEN');
  }
  try {
    await userService.updateProfile(req.user.id, { name, email });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'That email is used by another account', { email: 'Already registered' }, 'EMAIL_TAKEN');
    }
    throw err;
  }
  res.json({ user: await userService.getProfile(req.user.id) });
}

// PUT /api/users/me/password
async function changePassword(req, res) {
  const { currentPassword, newPassword } = validatePasswordChange(req.body);
  await checkCurrentPassword(req.user.id, currentPassword, 'currentPassword');
  await userService.updatePassword(req.user.id, await bcrypt.hash(newPassword, config.bcryptRounds));
  res.json({ message: 'Password updated' });
}

// DELETE /api/users/me   (body: { password })
async function deleteAccount(req, res) {
  await checkCurrentPassword(req.user.id, req.body?.password, 'password');
  await userService.deleteUser(req.user.id);
  clearSession(res);
  res.status(204).end();
}

module.exports = { updateProfile, changePassword, deleteAccount };

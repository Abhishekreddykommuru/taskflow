// Loads backend/.env (if present) into process.env and exposes typed config.
// Uses Node's built-in process.loadEnvFile (Node 20.12+), so no dotenv dependency.
// Variables that are already set in the real environment win over the file.
const path = require('path');

try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err; // a missing .env is fine (e.g. in production)
}

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  tokenTtlHours: Number(process.env.TOKEN_TTL_HOURS) || 24,
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
  authRateLimit: Number(process.env.AUTH_RATE_LIMIT) || 20,
};
config.isProduction = config.env === 'production';

// Fail fast: running without a strong secret would make every token forgeable.
if (!config.jwtSecret || config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set and be at least 32 characters long (see backend/.env.example)');
}

module.exports = config;

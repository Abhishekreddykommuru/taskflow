// Entry point: load config, check the database, start listening.
const config = require('./config/env'); // must be first: loads .env
const pool = require('./config/db');
const app = require('./app');

async function start() {
  try {
    await pool.verifyConnection();
    console.log('✓ Connected to MySQL');
  } catch (err) {
    console.error('✗ Could not connect to MySQL:', err.message);
    console.error('  Check DB_HOST / DB_USER / DB_PASSWORD / DB_NAME in backend/.env and that MySQL is running.');
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(`✓ TaskFlow running at http://localhost:${config.port} (${config.env})`);
  });

  // Graceful shutdown: stop accepting requests, finish in-flight ones, close the pool.
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();

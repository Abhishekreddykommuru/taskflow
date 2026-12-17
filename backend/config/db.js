// MySQL connection pool (mysql2, promise API).
// A pool keeps up to `connectionLimit` open connections and lends them out
// per query, so we don't pay the TCP + auth handshake on every request.
const fs = require('fs');
const mysql = require('mysql2/promise');

// The MySQL session uses the same UTC offset as the Node process, so CURDATE()
// (used for "overdue" / "due today") agrees with the server's idea of today.
// Set TZ (e.g. TZ=Asia/Kolkata) in production to pin it.
function processUtcOffset() {
  const minutes = -new Date().getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

function sslOptions() {
  if (process.env.DB_SSL !== 'true') return undefined;
  const ca = process.env.DB_SSL_CA ? fs.readFileSync(process.env.DB_SSL_CA, 'utf8') : undefined;
  return { rejectUnauthorized: true, ca };
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'taskflow',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_SIZE) || 10,
  // Return DATE/TIMESTAMP as plain strings ('2026-12-18', '2026-12-18 09:30:00').
  // Otherwise mysql2 turns a DATE into a JS Date at local midnight, which shifts
  // by a day when serialised to UTC JSON – a classic off-by-one bug.
  dateStrings: true,
  ssl: sslOptions(),
});

const sessionOffset = processUtcOffset();
pool.on('connection', (connection) => {
  connection.query('SET time_zone = ?', [sessionOffset]);
});

async function verifyConnection() {
  await pool.query('SELECT 1');
}

module.exports = pool;
module.exports.verifyConnection = verifyConnection;

// Creates the database and tables from database/schema.sql – no mysql CLI needed.
// Usage: npm run db:init     (uses DB_* settings from backend/.env)
require('../config/env');
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function main() {
  const dbName = process.env.DB_NAME || 'taskflow';
  if (!/^\w+$/.test(dbName)) throw new Error(`Invalid DB_NAME: ${dbName}`);

  const schema = fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'schema.sql'), 'utf8')
    // the file creates/uses "taskflow"; we create/use DB_NAME ourselves instead
    .replace(/^\s*(CREATE DATABASE|USE)\b[^;]*;/gim, '');

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await connection.query(`USE \`${dbName}\``);
  await connection.query(schema);
  const [tables] = await connection.query('SHOW TABLES');
  console.log(`✓ Database "${dbName}" ready with tables: ${tables.map((t) => Object.values(t)[0]).join(', ')}`);
  await connection.end();
}

main().catch((err) => {
  console.error('✗ db:init failed:', err.message);
  process.exit(1);
});

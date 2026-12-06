const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 20 });

pool.on('error', (error) => {
  console.error(JSON.stringify({ level: 'error', msg: 'pg_pool_error', error: error.message }));
});

function query(sql, params) {
  return pool.query(sql, params);
}

async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query('SELECT pg_advisory_lock(424242)');
  try {
    await pool.query(sql);
  } finally {
    await pool.query('SELECT pg_advisory_unlock(424242)');
  }
}

module.exports = { pool, query, tx, migrate };

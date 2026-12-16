import mysql from 'mysql2/promise';
import { env } from './env.js';

let pool = null;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.name,
      waitForConnections: true,
      connectionLimit: env.db.connectionLimit,
      queueLimit: 0,
      charset: 'utf8mb4',
      namedPlaceholders: false,
      decimalNumbers: true,
      allowPublicKeyRetrieval: !env.db.ssl,
      ...(env.db.ssl
        ? {
            ssl: {
              minVersion: 'TLSv1.2',
              rejectUnauthorized: env.db.sslRejectUnauthorized,
            },
          }
        : {}),
    });
  }
  return pool;
}

export async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

export async function withTransaction(callback) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function testDatabaseConnection() {
  const row = await queryOne('SELECT 1 AS ok, VERSION() AS version');
  return row;
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

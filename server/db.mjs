import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

const { Pool } = pg;

function loadDotEnv() {
  const envPath = resolve('.env');
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadDotEnv();

let pool = null;
let dbReady = false;

export function isDbEnabled() {
  return dbReady;
}

export function slimStateForStorage(state) {
  return {
    ...state,
    npcs: state.npcs.map(({ path, targetKey, ...rest }) => rest),
  };
}

export async function initDb() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.warn('[DB] DATABASE_URL not set — running in memory-only mode.');
    return false;
  }

  const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/i.test(url) && !/sslmode=require/i.test(url);
  pool = new Pool({
    connectionString: url,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 6,
    idleTimeoutMillis: 30000,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      state JSONB NOT NULL,
      day INTEGER NOT NULL DEFAULT 1,
      shelter INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS incident_events (
      id BIGSERIAL PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      actor TEXT NOT NULL,
      kind TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  dbReady = true;
  console.log('[DB] PostgreSQL connected and schema verified.');
  return true;
}

export async function loadRoom(roomId) {
  if (!dbReady || !pool) return null;
  const res = await pool.query('SELECT state FROM rooms WHERE id = $1 LIMIT 1', [roomId]);
  return res.rows[0]?.state || null;
}

export async function saveRoom(roomId, state) {
  if (!dbReady || !pool) return false;
  const slim = JSON.stringify(slimStateForStorage(state));
  await pool.query(
    `INSERT INTO rooms (id, state, day, shelter, updated_at)
     VALUES ($1, $2::jsonb, $3, $4, NOW())
     ON CONFLICT (id) DO UPDATE SET
       state = EXCLUDED.state,
       day = EXCLUDED.day,
       shelter = EXCLUDED.shelter,
       updated_at = NOW()`,
    [roomId, slim, state.day || 1, Math.round(state.shelter || 0)]
  );
  return true;
}

export async function recordEvent(roomId, actor, kind, detail) {
  if (!dbReady || !pool) return;
  await pool.query(
    'INSERT INTO incident_events (room_id, actor, kind, detail) VALUES ($1, $2, $3, $4)',
    [roomId, String(actor || 'Người chơi').slice(0, 48), String(kind).slice(0, 48), String(detail).slice(0, 240)]
  );
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
    dbReady = false;
  }
}

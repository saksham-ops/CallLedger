import { Pool } from 'pg';
import { randomBytes } from 'crypto';
import { hashPassword } from './password';

const g = globalThis as unknown as { pool?: Pool; ready?: Promise<void> };

function pool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  if (!g.pool) g.pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  return g.pool;
}

const SCHEMA = `
create table if not exists analysts (
  id serial primary key,
  username text unique not null,
  pass_hash text not null,
  name text not null,
  sebi_reg text not null default '',
  disclosure text not null default '',
  email text not null default '',
  is_demo boolean not null default false,
  mcp_key text unique not null
);
create table if not exists calls (
  id serial primary key,
  analyst_id int not null references analysts(id),
  share_id text unique not null,
  symbol text not null,
  company text not null,
  side text not null check (side in ('BUY','SELL')),
  title text not null,
  thesis text not null,
  risks text not null,
  wrong_if text not null,
  entry double precision not null,
  target double precision not null,
  stop double precision not null,
  valid_until date not null,
  status text not null default 'draft',
  last_price double precision,
  last_checked timestamptz,
  levels_set_at timestamptz,
  published_at timestamptz,
  closed_at timestamptz,
  close_price double precision,
  close_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists history (
  id serial primary key,
  call_id int not null references calls(id) on delete cascade,
  at timestamptz not null default now(),
  actor text not null,
  is_public boolean not null default false,
  what text not null
);
create table if not exists clients (
  id serial primary key,
  analyst_id int not null references analysts(id),
  name text not null,
  email text not null,
  token text unique not null,
  active boolean not null default true,
  unique (analyst_id, email)
);
create table if not exists outbox (
  id serial primary key,
  analyst_id int not null references analysts(id),
  to_email text not null,
  subject text not null,
  body text not null,
  status text not null default 'queued',
  attempts int not null default 0,
  error text,
  touched_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);`;

async function setup() {
  const c = await pool().connect();
  try {
    await c.query('begin');
    await c.query('select pg_advisory_xact_lock(771204)');
    await c.query(SCHEMA);
    if (process.env.DEMO_PASSWORD) {
      await c.query(
        `insert into analysts (username, pass_hash, name, sebi_reg, disclosure, email, is_demo, mcp_key)
         values ('demo', $1, 'Demo Analyst', 'Demo account, not a SEBI registration', $2, $3, true, $4)
         on conflict (username) do update set pass_hash = excluded.pass_hash,
           email = case when excluded.email <> '' then excluded.email else analysts.email end`,
        [
          hashPassword(process.env.DEMO_PASSWORD),
          'This is a product demo. The analyst holds no position in this stock. Nothing here is investment advice.',
          process.env.SMTP_USER || '',
          randomBytes(24).toString('hex'),
        ],
      );
    }
    await c.query('commit');
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

export async function q<T = any>(sql: string, args: unknown[] = []): Promise<T[]> {
  if (!g.ready) {
    g.ready = setup().catch((e) => {
      g.ready = undefined;
      throw e;
    });
  }
  await g.ready;
  return (await pool().query(sql, args)).rows as T[];
}

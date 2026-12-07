---
name: sql-templates
description: Ready-to-use SQL templates for performance diagnosis, zero-downtime migrations, and common PostgreSQL operations
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
model: sonnet
---

# SQL Templates

SQL templates for PostgreSQL, ready to use in sensitive operations and
performance diagnosis. Every example assumes PostgreSQL 12+.

## When to activate

- Investigating a slow query or performance regression
- Creating a migration that alters tables in production (especially >1M rows)
- Renaming a column, adding `NOT NULL`, or changing a type without downtime
- Needing a health check or quick database diagnosis

## Principles

1. **Never block writes on large tables.** Any `ALTER` that does a
   rewrite is a production incident.
2. **Always `CONCURRENTLY` on indexes.** And validate that it did not end up `INVALID`.
3. **Backfill in batches with `SKIP LOCKED`.** A single transaction on 10M rows
   blows up the WAL and blocks replication.
4. **Expand-Migrate-Contract.** Add the new, migrate the data, remove the old
   — never everything in a single migration.

---

## Slow Query Diagnosis

```sql
-- 1. Execution plan (always include BUFFERS)
EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT TEXT)
SELECT ...;

-- 2. Most expensive queries (requires pg_stat_statements)
SELECT
  substring(query, 1, 120)     AS query_preview,
  calls,
  round(mean_exec_time::numeric, 2)   AS mean_ms,
  round(total_exec_time::numeric, 2)  AS total_ms,
  rows
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 20;

-- 3. Table statistics (scan ratio and bloat signal)
SELECT
  relname,
  seq_scan, idx_scan,
  n_live_tup, n_dead_tup,
  last_autovacuum, last_autoanalyze
FROM pg_stat_user_tables
WHERE relname = 'your_table';

-- 4. Existing indexes + size
SELECT
  i.indexname,
  pg_size_pretty(pg_relation_size(i.indexname::regclass)) AS size,
  i.indexdef
FROM pg_indexes i
WHERE i.tablename = 'your_table'
ORDER BY pg_relation_size(i.indexname::regclass) DESC;

-- 5. Active locks (who is blocking whom)
SELECT
  pid, usename, state,
  wait_event_type, wait_event,
  now() - query_start AS duration,
  substring(query, 1, 120) AS query_preview
FROM pg_stat_activity
WHERE state != 'idle'
ORDER BY query_start;

-- 6. Stale statistics (ANALYZE may be the solution)
SELECT
  relname,
  n_mod_since_analyze,
  last_analyze, last_autoanalyze
FROM pg_stat_user_tables
WHERE n_mod_since_analyze > 10000
ORDER BY n_mod_since_analyze DESC;
```

---

## Safe Index Creation

```sql
-- ALWAYS CONCURRENTLY in production (does not block writes)
-- NEVER inside an explicit transaction
CREATE INDEX CONCURRENTLY idx_users_email ON users (email);

-- Validate that the index ended up VALID (CONCURRENTLY can fail silently)
SELECT indexrelid::regclass, indisvalid, indisready
FROM pg_index
WHERE indrelid = 'users'::regclass
  AND indisvalid = false;
-- If there are rows: the index is invalid, DROP + recreate

-- If invalid, remove it and try again
DROP INDEX CONCURRENTLY IF EXISTS idx_users_email;

-- After creating, update statistics
ANALYZE users;

-- Partial index (drastically reduces size)
CREATE INDEX CONCURRENTLY idx_orders_pending
  ON orders (created_at)
  WHERE status = 'pending';

-- Composite index following the rule (equality, range, order by)
CREATE INDEX CONCURRENTLY idx_events_user_time
  ON events (user_id, created_at DESC);

-- BRIN for append-only time series (100x smaller than BTREE)
CREATE INDEX CONCURRENTLY idx_events_time_brin
  ON events USING BRIN (created_at)
  WITH (pages_per_range = 32);
```

---

## Zero-Downtime Migration: Add a Column with Backfill

Scenario: add `timezone` NOT NULL to `users` (10M rows), default `'UTC'`.

```sql
-- ============================================================
-- STEP 1 — EXPAND: add a NULL column (metadata only, instant)
-- ============================================================
ALTER TABLE users ADD COLUMN timezone TEXT;

-- Default applied ONLY to new records (does not rewrite the table)
ALTER TABLE users ALTER COLUMN timezone SET DEFAULT 'UTC';

-- ============================================================
-- STEP 2 — BACKFILL in batches (run as an external job)
-- ============================================================
-- Never UPDATE a whole table in one transaction: it blows up the WAL and
-- blocks replication. Use a loop with a small batch + pg_sleep.

-- Option A: PL/pgSQL loop (requires pg_background or an external script — COMMIT inside DO only on pg13+)
DO $$
DECLARE
  batch_size INT := 10000;
  affected INT;
BEGIN
  LOOP
    WITH batch AS (
      SELECT id FROM users
      WHERE timezone IS NULL
      ORDER BY id
      LIMIT batch_size
      FOR UPDATE SKIP LOCKED
    )
    UPDATE users u
    SET timezone = 'UTC'
    FROM batch b
    WHERE u.id = b.id;

    GET DIAGNOSTICS affected = ROW_COUNT;
    EXIT WHEN affected = 0;

    COMMIT;            -- only works in a procedure (pg11+) or external script
    PERFORM pg_sleep(0.1);   -- eases autovacuum and replication
  END LOOP;
END $$;

-- Option B: bash loop (more reliable in prod)
-- psql -c "UPDATE users SET timezone = 'UTC'
--          WHERE id IN (SELECT id FROM users WHERE timezone IS NULL LIMIT 10000 FOR UPDATE SKIP LOCKED)"
-- repeat until affected = 0

-- ============================================================
-- STEP 3 — VALIDATE: ensure 100% is filled
-- ============================================================
SELECT
  COUNT(*) FILTER (WHERE timezone IS NULL) AS pending,
  COUNT(*) AS total
FROM users;
-- pending MUST be 0 before proceeding

-- ============================================================
-- STEP 4 — CONTRACT: apply NOT NULL without a full scan
-- ============================================================
-- A direct SET NOT NULL does a full table scan (blocks reads).
-- Use CHECK NOT VALID + VALIDATE to avoid an exclusive scan.

ALTER TABLE users
  ADD CONSTRAINT users_timezone_not_null
  CHECK (timezone IS NOT NULL) NOT VALID;

-- VALIDATE scans without an exclusive lock (only ShareUpdateExclusive)
ALTER TABLE users VALIDATE CONSTRAINT users_timezone_not_null;

-- Optional: promote to "native" NOT NULL (pg12+ detects the CHECK and avoids a re-scan)
ALTER TABLE users ALTER COLUMN timezone SET NOT NULL;
ALTER TABLE users DROP CONSTRAINT users_timezone_not_null;

-- ============================================================
-- Emergency ROLLBACK (before STEP 4)
-- ============================================================
-- ALTER TABLE users DROP COLUMN timezone;
```

---

## Zero-Downtime Migration: Rename a Column

`ALTER TABLE ... RENAME COLUMN` is instant in the DB, but **breaks the application**
if not all instances are on the new version. Do a dual-write.

```sql
-- STEP 1 — add the new column
ALTER TABLE orders ADD COLUMN placed_at TIMESTAMPTZ;

-- STEP 2 — create a bidirectional sync trigger (app still writes to the old one)
CREATE OR REPLACE FUNCTION sync_orders_placed_at() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    NEW.placed_at := NEW.created_at;
  ELSIF NEW.placed_at IS DISTINCT FROM OLD.placed_at THEN
    NEW.created_at := NEW.placed_at;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_orders_placed_at
BEFORE INSERT OR UPDATE ON orders
FOR EACH ROW EXECUTE FUNCTION sync_orders_placed_at();

-- STEP 3 — backfill (in batches, as above)
UPDATE orders SET placed_at = created_at WHERE placed_at IS NULL;

-- STEP 4 — deploy the app reading `placed_at`, still writing to both
-- STEP 5 — deploy the app using only `placed_at` (ignores `created_at`)

-- STEP 6 — cleanup after a few weeks
DROP TRIGGER trg_sync_orders_placed_at ON orders;
DROP FUNCTION sync_orders_placed_at;
ALTER TABLE orders DROP COLUMN created_at;
```

---

## Zero-Downtime Migration: Change a Column Type

`ALTER COLUMN TYPE` rewrites the table. On a large table, use expand-contract.

```sql
-- Case: VARCHAR(50) → TEXT on a large table (technically free, but the rewrite blocks)
-- Better: add a new column, migrate, drop the old one.

ALTER TABLE products ADD COLUMN description_new TEXT;

-- Trigger copies changes from the old column to the new one
CREATE OR REPLACE FUNCTION sync_products_description() RETURNS TRIGGER AS $$
BEGIN
  NEW.description_new := NEW.description;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_products_description
BEFORE INSERT OR UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION sync_products_description();

-- Backfill (batches)
UPDATE products SET description_new = description WHERE description_new IS NULL;

-- After the app migrates to the new column:
ALTER TABLE products DROP COLUMN description;
ALTER TABLE products RENAME COLUMN description_new TO description;
```

---

## Add a Foreign Key without a Long Lock

```sql
-- An immediately validated FK scans the whole table with an exclusive lock. Avoid it.
-- Use NOT VALID + VALIDATE in 2 steps.

-- Step 1: add the FK without validating (fast, short lock)
ALTER TABLE orders
  ADD CONSTRAINT orders_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES customers (id) NOT VALID;

-- Step 2: validate in the background (ShareUpdateExclusive, does not block writes)
ALTER TABLE orders VALIDATE CONSTRAINT orders_customer_id_fkey;
```

---

## Reindex without Blocking

```sql
-- A traditional REINDEX locks the table. Use CONCURRENTLY (pg12+).
REINDEX INDEX CONCURRENTLY idx_orders_status;

-- Whole database (long, but does not block)
REINDEX DATABASE CONCURRENTLY mydb;

-- Pre-pg12 alternative: create a new index with a different name, drop the old one
CREATE INDEX CONCURRENTLY idx_orders_status_new ON orders (status);
DROP INDEX CONCURRENTLY idx_orders_status;
ALTER INDEX idx_orders_status_new RENAME TO idx_orders_status;
```

---

## Partitioning a Large Table

```sql
-- Scenario: events table (50M rows) getting slow
-- Strategy: partition by RANGE on created_at

-- New partitioned table
CREATE TABLE events_new (
  id BIGSERIAL,
  user_id BIGINT NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL
) PARTITION BY RANGE (created_at);

-- Monthly partitions
CREATE TABLE events_2026_04 PARTITION OF events_new
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');

CREATE TABLE events_2026_05 PARTITION OF events_new
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');

-- Default to catch dates outside the declared partitions
CREATE TABLE events_default PARTITION OF events_new DEFAULT;

-- Migration: INSERT with ON CONFLICT DO NOTHING, in batches
INSERT INTO events_new SELECT * FROM events
  WHERE created_at >= '2026-04-01' AND created_at < '2026-05-01'
  ON CONFLICT DO NOTHING;

-- Final swap (short downtime or via view/trigger during the transition)
BEGIN;
ALTER TABLE events RENAME TO events_old;
ALTER TABLE events_new RENAME TO events;
COMMIT;

-- For partition automation: use pg_partman
```

---

## Bloat Detection and Cleanup

```sql
-- Tables with the most bloat
SELECT
  relname,
  n_live_tup, n_dead_tup,
  ROUND(n_dead_tup::numeric / GREATEST(n_live_tup, 1) * 100, 2) AS dead_pct,
  pg_size_pretty(pg_total_relation_size(relid))               AS total_size,
  last_autovacuum
FROM pg_stat_user_tables
WHERE n_dead_tup > 10000
ORDER BY n_dead_tup DESC
LIMIT 20;

-- Tune autovacuum for specific hot tables
ALTER TABLE orders SET (
  autovacuum_vacuum_scale_factor = 0.05,
  autovacuum_analyze_scale_factor = 0.02,
  autovacuum_vacuum_cost_delay = 2
);

-- Manual VACUUM (more aggressive than autovacuum)
VACUUM (VERBOSE, ANALYZE) orders;

-- pg_repack: reorganizes a table without an exclusive lock (requires an extension)
-- $ pg_repack -d mydb -t orders
```

---

## Quick Health Check

```sql
-- Largest tables (disk)
SELECT
  relname,
  pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
  pg_size_pretty(pg_relation_size(relid))       AS table_size,
  pg_size_pretty(pg_total_relation_size(relid) - pg_relation_size(relid)) AS index_size
FROM pg_catalog.pg_statio_user_tables
ORDER BY pg_total_relation_size(relid) DESC
LIMIT 10;

-- Connections by state
SELECT state, COUNT(*) FROM pg_stat_activity GROUP BY state;

-- Cache hit ratio (should be > 99% in healthy OLTP)
SELECT ROUND(
  SUM(heap_blks_hit) / GREATEST(SUM(heap_blks_hit) + SUM(heap_blks_read), 1) * 100, 2
) AS cache_hit_ratio
FROM pg_statio_user_tables;

-- Long-running queries (kill candidates)
SELECT
  pid,
  now() - query_start AS duration,
  state,
  wait_event,
  substring(query, 1, 200) AS query_preview
FROM pg_stat_activity
WHERE state != 'idle' AND now() - query_start > interval '30 seconds'
ORDER BY duration DESC;

-- Kill a stuck query (CAREFUL)
-- SELECT pg_cancel_backend(PID);   -- gentle
-- SELECT pg_terminate_backend(PID); -- forced
```

---

## Anti-patterns to Avoid

| Anti-pattern | Problem | Solution |
|---|---|---|
| Direct `ALTER TABLE ... SET NOT NULL` | Full scan with an exclusive lock | `CHECK NOT VALID` + `VALIDATE` |
| `CREATE INDEX` without `CONCURRENTLY` | Blocks writes until done | Always `CONCURRENTLY` in prod |
| `UPDATE` on a whole table in one transaction | Blows up the WAL, blocks replication | Batches with `SKIP LOCKED` |
| `ALTER COLUMN TYPE` on a large table | Full rewrite, exclusive lock | Expand-contract with a new column |
| `SELECT COUNT(*)` on a large table as a check | Seq scan of 10M+ rows | `pg_class.reltuples` (approximate) |
| Schema + data migration together | Complex rollback | Separate: schema change → deploy → data migration |
| Mass `DELETE` without batching | WAL bloat + long lock | `DELETE ... WHERE id IN (SELECT id ... LIMIT N)` in a loop |

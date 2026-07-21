import type { SQLiteDatabase } from 'expo-sqlite';

const DATABASE_VERSION = 1;

export async function migrateDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion > DATABASE_VERSION) {
    throw new Error('이 앱보다 새로운 데이터베이스입니다. 앱을 업데이트해 주세요.');
  }

  if (currentVersion < 1) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(`
        CREATE TABLE IF NOT EXISTS inventory_items (
          id TEXT PRIMARY KEY NOT NULL,
          food_key TEXT NOT NULL,
          display_name TEXT NOT NULL,
          quantity INTEGER NOT NULL CHECK (quantity >= 0),
          unit_kind TEXT NOT NULL CHECK (unit_kind IN ('count', 'package')),
          storage_zone TEXT NOT NULL DEFAULT 'fridge' CHECK (storage_zone = 'fridge'),
          status TEXT NOT NULL CHECK (status IN ('active', 'depleted', 'archived')),
          version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS inventory_lookup_idx
          ON inventory_items(food_key, storage_zone, unit_kind, status);

        CREATE TABLE IF NOT EXISTS scan_sessions (
          id TEXT PRIMARY KEY NOT NULL,
          image_sha256 TEXT,
          photo_uri TEXT NOT NULL,
          state TEXT NOT NULL CHECK (state IN (
            'captured', 'analyzing', 'analysis_failed', 'awaiting_review',
            'applying', 'apply_failed', 'applied', 'discarded'
          )),
          schema_version INTEGER NOT NULL DEFAULT 1,
          model_version TEXT,
          detections_json TEXT NOT NULL DEFAULT '[]',
          proposals_json TEXT NOT NULL DEFAULT '[]',
          error_code TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS one_active_scan_idx
          ON scan_sessions((1))
          WHERE state NOT IN ('applied', 'discarded');

        CREATE TABLE IF NOT EXISTS applied_changes (
          id TEXT PRIMARY KEY NOT NULL,
          scan_id TEXT REFERENCES scan_sessions(id),
          proposal_id TEXT UNIQUE,
          source TEXT NOT NULL CHECK (source IN ('scan', 'user')),
          kind TEXT NOT NULL,
          before_json TEXT,
          after_json TEXT NOT NULL,
          applied_at TEXT NOT NULL
        );
      `);
      await txn.execAsync('PRAGMA user_version = 1');
    });
  }
}


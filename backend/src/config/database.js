const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const { AsyncLocalStorage } = require('node:async_hooks');
const { dbPath } = require('./paths');
const accessContext = new AsyncLocalStorage();

let db = null;
let writeQueue = Promise.resolve();

/**
 * Opens the single process-wide SQLite connection and brings its schema forward.
 *
 * Fresh installations are created from the base schema below. Every later
 * migration must remain idempotent because this function runs on every process
 * start and existing installations may already contain only some newer columns.
 */
async function initDatabase() {

  db = await open({
    filename: dbPath,
    driver: sqlite3.Database
  });

  await db.exec('PRAGMA foreign_keys = ON');
  await db.exec('PRAGMA busy_timeout = 30000');

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      dashboard_view TEXT DEFAULT 'grid',
      calendar_view TEXT DEFAULT 'dayGridMonth',
      dose_time_morning TEXT DEFAULT '08:00',
      dose_time_noon TEXT DEFAULT '12:00',
      dose_time_evening TEXT DEFAULT '20:00',
      notification_weekly_enabled INTEGER NOT NULL DEFAULT 0,
      notification_status_enabled INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login DATETIME
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

    CREATE TABLE IF NOT EXISTS medications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      dosage_morning REAL NOT NULL DEFAULT 0,
      dosage_noon REAL NOT NULL DEFAULT 0,
      dosage_evening REAL NOT NULL DEFAULT 0,
      tablets_per_package INTEGER NOT NULL,
      current_stock REAL NOT NULL DEFAULT 0,
      warning_threshold_days INTEGER NOT NULL DEFAULT 7,
      photo_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_stock_measured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      interval_days INTEGER NOT NULL DEFAULT 1,
      dosage_per_interval REAL NOT NULL DEFAULT 0,
      next_due_at DATETIME,
      last_notified_status TEXT,
      scheduler_anchor_at DATETIME,
      replenishment_stage TEXT CHECK (replenishment_stage IN ('planned', 'prescription_received', 'ordered')),
      replenishment_revision INTEGER NOT NULL DEFAULT 0,
      replenishment_dismissed_at_status TEXT CHECK (replenishment_dismissed_at_status IN ('warning', 'critical')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_medications_user ON medications(user_id);

    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medication_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      old_stock REAL,
      new_stock REAL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_history_medication ON history(medication_id);
    CREATE INDEX IF NOT EXISTS idx_history_user ON history(user_id);

    CREATE TABLE IF NOT EXISTS stock_deductions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medication_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      slot TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (medication_id, slot, scheduled_for),
      FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_stock_deductions_user_date
      ON stock_deductions(user_id, scheduled_for);

    CREATE TABLE IF NOT EXISTS stock_operations (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      operation_key TEXT NOT NULL,
      medication_id INTEGER NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
      payload TEXT NOT NULL,
      response TEXT NOT NULL,
      PRIMARY KEY (user_id, operation_key)
    );
    CREATE INDEX IF NOT EXISTS idx_stock_operations_medication ON stock_operations(medication_id);
  `);

  // Migration: Add last_stock_measured_at column if it doesn't exist
  try {
    const tableInfo = await db.all("PRAGMA table_info(medications)");
    const hasLastStockMeasured = tableInfo.some(col => col.name === 'last_stock_measured_at');

    if (!hasLastStockMeasured) {
      console.log('Führe Migration aus: Füge last_stock_measured_at Spalte hinzu');
      // SQLite doesn't allow DEFAULT CURRENT_TIMESTAMP in ALTER TABLE, use a fixed timestamp
      await db.exec(`
        ALTER TABLE medications ADD COLUMN last_stock_measured_at DATETIME;
      `);
      // Set initial timestamp for existing medications
      await db.exec(`
        UPDATE medications SET last_stock_measured_at = CURRENT_TIMESTAMP WHERE last_stock_measured_at IS NULL;
      `);
      console.log('Migration erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (last_stock_measured_at):', error);
    throw error;
  }

  // Migration: Add dosage_noon column if it doesn't exist
  try {
    const tableInfo = await db.all("PRAGMA table_info(medications)");
    const hasDosageNoon = tableInfo.some(col => col.name === 'dosage_noon');

    if (!hasDosageNoon) {
      console.log('Führe Migration aus: Füge dosage_noon Spalte hinzu');
      await db.exec(`
        ALTER TABLE medications ADD COLUMN dosage_noon REAL NOT NULL DEFAULT 0;
      `);
      console.log('Migration dosage_noon erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (dosage_noon):', error);
    throw error;
  }

  // Migration: Add photo_path column if it doesn't exist
  try {
    const tableInfo = await db.all("PRAGMA table_info(medications)");
    const hasPhotoPath = tableInfo.some(col => col.name === 'photo_path');

    if (!hasPhotoPath) {
      console.log('Führe Migration aus: Füge photo_path Spalte hinzu');
      await db.exec(`
        ALTER TABLE medications ADD COLUMN photo_path TEXT;
      `);
      console.log('Migration photo_path erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (photo_path):', error);
    throw error;
  }

  // Migration: Add user preference columns if they don't exist
  try {
    const userTableInfo = await db.all("PRAGMA table_info(users)");
    const hasDashboardView = userTableInfo.some(col => col.name === 'dashboard_view');
    const hasCalendarView = userTableInfo.some(col => col.name === 'calendar_view');

    if (!hasDashboardView) {
      console.log('Führe Migration aus: Füge dashboard_view Spalte hinzu');
      await db.exec(`
        ALTER TABLE users ADD COLUMN dashboard_view TEXT DEFAULT 'grid';
      `);
      console.log('Migration dashboard_view erfolgreich abgeschlossen');
    }

    if (!hasCalendarView) {
      console.log('Führe Migration aus: Füge calendar_view Spalte hinzu');
      await db.exec(`
        ALTER TABLE users ADD COLUMN calendar_view TEXT DEFAULT 'dayGridMonth';
      `);
      console.log('Migration calendar_view erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (user preferences):', error);
    throw error;
  }

  // Keep the three columns in separate checks: older installations may have
  // stopped between ALTER statements and must be repairable on the next start.
  // Existing daily dosages seed dosage_per_interval to preserve their meaning.
  try {
    const tableInfo = await db.all("PRAGMA table_info(medications)");
    const hasIntervalDays = tableInfo.some(col => col.name === 'interval_days');
    const hasDosagePerInterval = tableInfo.some(col => col.name === 'dosage_per_interval');
    const hasNextDueAt = tableInfo.some(col => col.name === 'next_due_at');

    if (!hasIntervalDays) {
      console.log('Führe Migration aus: Füge interval_days Spalte hinzu');
      await db.run(`ALTER TABLE medications ADD COLUMN interval_days INTEGER DEFAULT 1`);
      console.log('Migration interval_days erfolgreich abgeschlossen');
    }

    if (!hasDosagePerInterval) {
      console.log('Führe Migration aus: Füge dosage_per_interval Spalte hinzu');
      await db.run(`ALTER TABLE medications ADD COLUMN dosage_per_interval REAL DEFAULT 0`);
      // Migrate existing medications: dosage_per_interval = sum of daily dosages
      await db.run(`
        UPDATE medications
        SET dosage_per_interval = dosage_morning + dosage_noon + dosage_evening
        WHERE dosage_per_interval = 0
      `);
      console.log('Migration dosage_per_interval erfolgreich abgeschlossen');
    }

    if (!hasNextDueAt) {
      console.log('Führe Migration aus: Füge next_due_at Spalte hinzu');
      await db.run(`ALTER TABLE medications ADD COLUMN next_due_at DATETIME`);
      // Set next_due_at to tomorrow for existing daily medications
      await db.run(`
        UPDATE medications
        SET next_due_at = datetime('now', '+1 day', 'start of day')
        WHERE next_due_at IS NULL AND interval_days = 1
      `);
      console.log('Migration next_due_at erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (interval fields):', error);
    throw error;
  }

  // Dose times are stored as local HH:MM values. The scheduler interprets them
  // in its configured TZ; they must not be migrated as UTC timestamps.
  try {
    const userTableInfo = await db.all("PRAGMA table_info(users)");
    const hasDoseTimeMorning = userTableInfo.some(col => col.name === 'dose_time_morning');
    const hasDoseTimeNoon = userTableInfo.some(col => col.name === 'dose_time_noon');
    const hasDoseTimeEvening = userTableInfo.some(col => col.name === 'dose_time_evening');

    if (!hasDoseTimeMorning) {
      console.log('Führe Migration aus: Füge dose_time_morning Spalte hinzu');
      await db.run(`ALTER TABLE users ADD COLUMN dose_time_morning TEXT DEFAULT '08:00'`);
      console.log('Migration dose_time_morning erfolgreich abgeschlossen');
    }

    if (!hasDoseTimeNoon) {
      console.log('Führe Migration aus: Füge dose_time_noon Spalte hinzu');
      await db.run(`ALTER TABLE users ADD COLUMN dose_time_noon TEXT DEFAULT '12:00'`);
      console.log('Migration dose_time_noon erfolgreich abgeschlossen');
    }

    if (!hasDoseTimeEvening) {
      console.log('Führe Migration aus: Füge dose_time_evening Spalte hinzu');
      await db.run(`ALTER TABLE users ADD COLUMN dose_time_evening TEXT DEFAULT '20:00'`);
      console.log('Migration dose_time_evening erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (dose times):', error);
    throw error;
  }

  // Notification preferences default to off (Opt-in). Existing rows must
  // explicitly opt in; new users see the same defaults. The migration never
  // touches last_notified_status so the first real status change after an
  // upgrade can still trigger a mail.
  try {
    const userTableInfo = await db.all("PRAGMA table_info(users)");
    const hasWeeklyEnabled = userTableInfo.some(col => col.name === 'notification_weekly_enabled');
    const hasStatusEnabled = userTableInfo.some(col => col.name === 'notification_status_enabled');

    if (!hasWeeklyEnabled) {
      console.log('Führe Migration aus: Füge notification_weekly_enabled Spalte hinzu');
      await db.run(`ALTER TABLE users ADD COLUMN notification_weekly_enabled INTEGER NOT NULL DEFAULT 0`);
      console.log('Migration notification_weekly_enabled erfolgreich abgeschlossen');
    }

    if (!hasStatusEnabled) {
      console.log('Führe Migration aus: Füge notification_status_enabled Spalte hinzu');
      await db.run(`ALTER TABLE users ADD COLUMN notification_status_enabled INTEGER NOT NULL DEFAULT 0`);
      console.log('Migration notification_status_enabled erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (notification preferences):', error);
    throw error;
  }

  // last_notified_status is the idempotency key for status warnings: we only
  // mail when the new status is strictly worse than what was last reported.
  // Nullable on purpose: existing medications get a clean slate after upgrade.
  try {
    const medicationTableInfo = await db.all("PRAGMA table_info(medications)");
    const hasLastNotifiedStatus = medicationTableInfo.some(col => col.name === 'last_notified_status');

    if (!hasLastNotifiedStatus) {
      console.log('Führe Migration aus: Füge last_notified_status Spalte hinzu');
      await db.run(`ALTER TABLE medications ADD COLUMN last_notified_status TEXT`);
      console.log('Migration last_notified_status erfolgreich abgeschlossen');
    }
  } catch (error) {
    console.error('Fehler bei der Migration (last_notified_status):', error);
    throw error;
  }

  await db.exec('BEGIN IMMEDIATE');
  try {
    const medicationColumns = await db.all('PRAGMA table_info(medications)');
    if (!medicationColumns.some(column => column.name === 'notes')) {
      await db.exec("ALTER TABLE medications ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
    }
    if (!medicationColumns.some(column => column.name === 'scheduler_anchor_at')) {
      await db.exec('ALTER TABLE medications ADD COLUMN scheduler_anchor_at DATETIME');
      await db.run(`UPDATE medications SET scheduler_anchor_at = (SELECT h.timestamp FROM history h
        WHERE h.medication_id = medications.id AND h.user_id = medications.user_id AND h.action = 'set_stock'
        ORDER BY julianday(h.timestamp) DESC, h.id DESC LIMIT 1)`);
    }
    if (!medicationColumns.some(column => column.name === 'replenishment_stage')) {
      await db.exec("ALTER TABLE medications ADD COLUMN replenishment_stage TEXT CHECK (replenishment_stage IN ('planned', 'prescription_received', 'ordered'))");
    }
    if (!medicationColumns.some(column => column.name === 'replenishment_revision')) {
      await db.exec('ALTER TABLE medications ADD COLUMN replenishment_revision INTEGER NOT NULL DEFAULT 0');
    }
    if (!medicationColumns.some(column => column.name === 'replenishment_dismissed_at_status')) {
      await db.exec("ALTER TABLE medications ADD COLUMN replenishment_dismissed_at_status TEXT CHECK (replenishment_dismissed_at_status IN ('warning', 'critical'))");
    }
    await db.run(`UPDATE medications SET dosage_per_interval = dosage_morning + dosage_noon + dosage_evening,
      next_due_at = NULL WHERE interval_days = 1`);
    await db.exec('COMMIT');
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }

  console.log('Datenbank initialisiert');
  return db;
}

function getDatabase() {
  if (!db) {
    throw new Error('Datenbank nicht initialisiert');
  }
  return accessContext.getStore() || publicDatabase;
}

const publicDatabase = Object.fromEntries(['get', 'all', 'run', 'exec'].map(method => [method, (...args) =>
  enqueueWrite(database => database[method](...args))
]));

/**
 * Serializes reads and writes on the single connection. Async context keeps
 * helpers called inside one queued operation on that operation's connection.
 */
function enqueueWrite(work) {
  const active = accessContext.getStore();
  if (active) return Promise.resolve().then(() => work(active));
  const run = writeQueue.then(() => accessContext.run(db, () => work(db)));
  writeQueue = run.catch(() => {});
  return run;
}

function withTransaction(work) {
  return enqueueWrite(async database => {
    await database.exec('BEGIN IMMEDIATE');
    try {
      const result = await work(database);
      await database.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        await database.exec('ROLLBACK');
      } catch (rollbackError) {
        console.error('Rollback fehlgeschlagen:', rollbackError);
      }
      throw error;
    }
  });
}

async function closeDatabase() {
  await writeQueue.catch(() => {});
  if (db) {
    await db.close();
    db = null;
  }
}

module.exports = { initDatabase, getDatabase, enqueueWrite, withTransaction, closeDatabase };

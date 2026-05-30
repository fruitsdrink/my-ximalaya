import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  db = await SQLite.openDatabaseAsync('my-ximalaya.db');
  await initDatabase(db);
  return db;
}

async function initDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS audio (
      id TEXT PRIMARY KEY NOT NULL,
      filePath TEXT NOT NULL,
      fileName TEXT NOT NULL,
      duration REAL DEFAULT 0,
      createdAt INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS album (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      coverUri TEXT,
      createdAt INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS album_track (
      id TEXT PRIMARY KEY NOT NULL,
      albumId TEXT NOT NULL,
      audioId TEXT NOT NULL,
      "order" INTEGER NOT NULL,
      FOREIGN KEY (albumId) REFERENCES album(id) ON DELETE CASCADE,
      FOREIGN KEY (audioId) REFERENCES audio(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS playback_progress (
      audioId TEXT PRIMARY KEY NOT NULL,
      position REAL NOT NULL DEFAULT 0,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (audioId) REFERENCES audio(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS album_playback_state (
      albumId TEXT PRIMARY KEY NOT NULL,
      currentTrackId TEXT,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (albumId) REFERENCES album(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_album_track_album ON album_track(albumId);
    CREATE INDEX IF NOT EXISTS idx_album_track_order ON album_track("order");
  `);
}
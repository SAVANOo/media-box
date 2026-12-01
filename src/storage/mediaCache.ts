import { MediaInfoSchema, type MediaInfo } from "../domain/mediaTypes.ts";
import type { SqlExecutor } from "./historyDb.ts";

const CACHE_TTL_MS = 60 * 60 * 1000;

const CREATE_MEDIA_CACHE_SQL = `
CREATE TABLE IF NOT EXISTS media_cache (
  url TEXT PRIMARY KEY,
  payloadJson TEXT NOT NULL,
  expiresAt INTEGER NOT NULL
);
`;

export interface MediaCacheRepository {
  initSchema(): Promise<void>;
  get(url: string): Promise<MediaInfo | null>;
  set(url: string, info: MediaInfo): Promise<void>;
  pruneExpired(): Promise<void>;
}

/**
 * Cache persistente de metadados no SQLite (TTL 1h) para acelerar rebuscas após fechar o app.
 */
export function createMediaCacheRepository(
  db: SqlExecutor
): MediaCacheRepository {
  return {
    async initSchema(): Promise<void> {
      await db.execAsync(CREATE_MEDIA_CACHE_SQL);
    },

    async get(url: string): Promise<MediaInfo | null> {
      const row = await db.getFirstAsync<{
        payloadJson: string;
        expiresAt: number;
      }>("SELECT payloadJson, expiresAt FROM media_cache WHERE url = ?;", [
        url,
      ]);
      if (!row || row.expiresAt <= Date.now()) {
        return null;
      }
      try {
        return MediaInfoSchema.parse(JSON.parse(row.payloadJson));
      } catch {
        return null;
      }
    },

    async set(url: string, info: MediaInfo): Promise<void> {
      const expiresAt = Date.now() + CACHE_TTL_MS;
      await db.runAsync(
        `INSERT INTO media_cache (url, payloadJson, expiresAt)
         VALUES (?, ?, ?)
         ON CONFLICT(url) DO UPDATE SET
           payloadJson = excluded.payloadJson,
           expiresAt = excluded.expiresAt;`,
        [url, JSON.stringify(info), expiresAt]
      );
    },

    async pruneExpired(): Promise<void> {
      await db.runAsync("DELETE FROM media_cache WHERE expiresAt <= ?;", [
        Date.now(),
      ]);
    },
  };
}

/**
 * Abre o cache persistente de metadados no SQLite local (mediabox.db).
 */
export async function openAppMediaCache(): Promise<MediaCacheRepository> {
  const SQLite = await import("expo-sqlite");
  const db = await SQLite.openDatabaseAsync("mediabox.db");
  const cache = createMediaCacheRepository(db);
  await cache.initSchema();
  await cache.pruneExpired();
  return cache;
}

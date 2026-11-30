export type SqlBindValue = string | number | null;

export interface SqlRunResult {
  lastInsertRowId: number;
  changes: number;
}

/**
 * Minimal async SQL contract compatible with `expo-sqlite`'s `SQLiteDatabase`
 * and easy to back with `node:sqlite` or a mock in unit tests.
 */
export interface SqlExecutor {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlBindValue[]): Promise<SqlRunResult>;
  getFirstAsync<T>(source: string, params: SqlBindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: SqlBindValue[]): Promise<T[]>;
}

export type DownloadMode = "video" | "audio";

export type DownloadStatus =
  | "queued"
  | "downloading"
  | "completed"
  | "failed"
  | "pending_retry";

export interface DownloadRecord {
  id: number;
  url: string;
  platform: string;
  title: string;
  mode: DownloadMode;
  qualityLabel: string | null;
  fileUri: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  status: DownloadStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Sanitized projection for UI rendering without exposing raw database IDs (Rule 4.5).
 */
export interface DownloadDisplayItem {
  url: string;
  platform: string;
  title: string;
  mode: DownloadMode;
  qualityLabel: string | null;
  fileUri: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  status: DownloadStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecordDownloadInput {
  url: string;
  platform: string;
  title: string;
  mode: DownloadMode;
  qualityLabel?: string | null;
  fileUri?: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  status?: DownloadStatus;
  errorMessage?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateDownloadStatusDetails {
  fileUri?: string | null;
  errorMessage?: string | null;
  qualityLabel?: string | null;
  title?: string | null;
  thumbnailUrl?: string | null;
  updatedAt?: string;
}

export interface HistoryRepository {
  initSchema(): Promise<void>;
  recordDownload(input: RecordDownloadInput): Promise<DownloadRecord>;
  updateStatus(
    id: number,
    status: DownloadStatus,
    details?: UpdateDownloadStatusDetails,
  ): Promise<DownloadRecord | null>;
  listDownloads(limit?: number): Promise<DownloadRecord[]>;
  listPendingRetries(): Promise<DownloadRecord[]>;
  deleteDownload(id: number): Promise<boolean>;
  clearHistory(): Promise<number>;
}

const DEFAULT_LIST_LIMIT = 50;
const MAX_LIST_LIMIT = 500;

const CREATE_DOWNLOADS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS downloads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL,
  platform TEXT NOT NULL,
  title TEXT NOT NULL,
  mode TEXT NOT NULL,
  qualityLabel TEXT,
  fileUri TEXT,
  thumbnailUrl TEXT,
  durationSeconds REAL,
  status TEXT NOT NULL,
  errorMessage TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_downloads_status_created_at
  ON downloads (status, createdAt);
`;

const INSERT_DOWNLOAD_SQL = `
INSERT INTO downloads (
  url,
  platform,
  title,
  mode,
  qualityLabel,
  fileUri,
  thumbnailUrl,
  durationSeconds,
  status,
  errorMessage,
  createdAt,
  updatedAt
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
`;

const SELECT_DOWNLOAD_BY_ID_SQL = `
SELECT
  id,
  url,
  platform,
  title,
  mode,
  qualityLabel,
  fileUri,
  thumbnailUrl,
  durationSeconds,
  status,
  errorMessage,
  createdAt,
  updatedAt
FROM downloads
WHERE id = ?;
`;

const UPDATE_DOWNLOAD_STATUS_SQL = `
UPDATE downloads
SET
  status = ?,
  fileUri = ?,
  errorMessage = ?,
  qualityLabel = ?,
  title = ?,
  thumbnailUrl = ?,
  updatedAt = ?
WHERE id = ?;
`;

const LIST_DOWNLOADS_SQL = `
SELECT
  id,
  url,
  platform,
  title,
  mode,
  qualityLabel,
  fileUri,
  thumbnailUrl,
  durationSeconds,
  status,
  errorMessage,
  createdAt,
  updatedAt
FROM downloads
ORDER BY createdAt DESC, id DESC
LIMIT ?;
`;

const LIST_PENDING_RETRIES_SQL = `
SELECT
  id,
  url,
  platform,
  title,
  mode,
  qualityLabel,
  fileUri,
  thumbnailUrl,
  durationSeconds,
  status,
  errorMessage,
  createdAt,
  updatedAt
FROM downloads
WHERE status IN (?, ?)
ORDER BY updatedAt ASC, id ASC;
`;

const DELETE_DOWNLOAD_SQL = `DELETE FROM downloads WHERE id = ?;`;
const CLEAR_HISTORY_SQL = `DELETE FROM downloads;`;

function normalizeLimit(limit?: number): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return DEFAULT_LIST_LIMIT;
  }
  const integerLimit = Math.floor(limit);
  if (integerLimit <= 0) {
    return 0;
  }
  return Math.min(integerLimit, MAX_LIST_LIMIT);
}

/**
 * Strips the internal auto-increment `id` before passing records to UI components.
 */
export function toDownloadDisplayItem(record: DownloadRecord): DownloadDisplayItem {
  return {
    url: record.url,
    platform: record.platform,
    title: record.title,
    mode: record.mode,
    qualityLabel: record.qualityLabel,
    fileUri: record.fileUri,
    thumbnailUrl: record.thumbnailUrl ?? null,
    durationSeconds: record.durationSeconds ?? null,
    status: record.status,
    errorMessage: record.errorMessage,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/**
 * Creates a download history repository backed by parameterized SQLite queries.
 */
export function createHistoryRepository(db: SqlExecutor): HistoryRepository {
  return {
    async initSchema(): Promise<void> {
      await db.execAsync(CREATE_DOWNLOADS_TABLE_SQL);
      for (const alterSql of [
        "ALTER TABLE downloads ADD COLUMN thumbnailUrl TEXT;",
        "ALTER TABLE downloads ADD COLUMN durationSeconds REAL;",
      ]) {
        try {
          await db.execAsync(alterSql);
        } catch {
          // Coluna já existe em bancos atualizados
        }
      }
    },

    async recordDownload(input: RecordDownloadInput): Promise<DownloadRecord> {
      const now = new Date().toISOString();
      const createdAt = input.createdAt ?? now;
      const updatedAt = input.updatedAt ?? createdAt;
      const status: DownloadStatus = input.status ?? "queued";
      const qualityLabel = input.qualityLabel ?? null;
      const fileUri = input.fileUri ?? null;
      const thumbnailUrl = input.thumbnailUrl ?? null;
      const durationSeconds = input.durationSeconds ?? null;
      const errorMessage = input.errorMessage ?? null;

      const result = await db.runAsync(INSERT_DOWNLOAD_SQL, [
        input.url,
        input.platform,
        input.title,
        input.mode,
        qualityLabel,
        fileUri,
        thumbnailUrl,
        durationSeconds,
        status,
        errorMessage,
        createdAt,
        updatedAt,
      ]);

      const inserted = await db.getFirstAsync<DownloadRecord>(
        SELECT_DOWNLOAD_BY_ID_SQL,
        [result.lastInsertRowId],
      );

      if (inserted) {
        return inserted;
      }

      return {
        id: result.lastInsertRowId,
        url: input.url,
        platform: input.platform,
        title: input.title,
        mode: input.mode,
        qualityLabel,
        fileUri,
        status,
        errorMessage,
        createdAt,
        updatedAt,
      };
    },

    async updateStatus(
      id: number,
      status: DownloadStatus,
      details?: UpdateDownloadStatusDetails,
    ): Promise<DownloadRecord | null> {
      const existing = await db.getFirstAsync<DownloadRecord>(
        SELECT_DOWNLOAD_BY_ID_SQL,
        [id],
      );
      if (!existing) {
        return null;
      }

      const updatedAt = details?.updatedAt ?? new Date().toISOString();
      const nextFileUri =
        details?.fileUri !== undefined ? details.fileUri : existing.fileUri;
      const nextQualityLabel =
        details?.qualityLabel !== undefined
          ? details.qualityLabel
          : existing.qualityLabel;
      const nextErrorMessage =
        details?.errorMessage !== undefined
          ? details.errorMessage
          : status === "completed"
            ? null
            : existing.errorMessage;
      const nextTitle =
        details?.title !== undefined && details.title !== null && details.title.trim().length > 0
          ? details.title.trim()
          : existing.title;
      const nextThumbnailUrl =
        details?.thumbnailUrl !== undefined
          ? details.thumbnailUrl
          : (existing.thumbnailUrl ?? null);

      await db.runAsync(UPDATE_DOWNLOAD_STATUS_SQL, [
        status,
        nextFileUri,
        nextErrorMessage,
        nextQualityLabel,
        nextTitle,
        nextThumbnailUrl,
        updatedAt,
        id,
      ]);

      return db.getFirstAsync<DownloadRecord>(SELECT_DOWNLOAD_BY_ID_SQL, [id]);
    },

    async listDownloads(limit?: number): Promise<DownloadRecord[]> {
      const safeLimit = normalizeLimit(limit);
      if (safeLimit === 0) {
        return [];
      }
      return db.getAllAsync<DownloadRecord>(LIST_DOWNLOADS_SQL, [safeLimit]);
    },

    async listPendingRetries(): Promise<DownloadRecord[]> {
      return db.getAllAsync<DownloadRecord>(LIST_PENDING_RETRIES_SQL, [
        "pending_retry",
        "failed",
      ]);
    },

    async deleteDownload(id: number): Promise<boolean> {
      const result = await db.runAsync(DELETE_DOWNLOAD_SQL, [id]);
      return result.changes > 0;
    },

    async clearHistory(): Promise<number> {
      const result = await db.runAsync(CLEAR_HISTORY_SQL, []);
      return result.changes;
    },
  };
}

/**
 * Opens the local `mediabox.db` SQLite database in Expo and ensures the schema is ready.
 */
export async function openAppHistoryDb(): Promise<HistoryRepository> {
  const SQLite = await import("expo-sqlite");
  const db = await SQLite.openDatabaseAsync("mediabox.db");
  const repository = createHistoryRepository(db);
  await repository.initSchema();
  return repository;
}

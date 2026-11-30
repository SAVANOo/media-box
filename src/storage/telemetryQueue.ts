import type { SqlExecutor } from "./historyDb.ts";
import {
  TelemetryEventPayloadSchema,
  type TelemetryEventPayload,
} from "../observability/telemetryClient.ts";

export interface QueuedTelemetryItem {
  id: number;
  eventId: string;
  payload: TelemetryEventPayload;
  status: "pending" | "sent";
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

const MAX_QUEUE_SIZE = 100;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

const CREATE_TELEMETRY_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS telemetry_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  eventId TEXT NOT NULL UNIQUE,
  payloadJson TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_telemetry_status_created
  ON telemetry_queue (status, createdAt);
CREATE TABLE IF NOT EXISTS telemetry_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export interface TelemetryQueueRepository {
  initSchema(): Promise<void>;
  enqueue(payload: TelemetryEventPayload): Promise<void>;
  listPending(limit?: number): Promise<QueuedTelemetryItem[]>;
  markSent(eventIds: string[]): Promise<void>;
  markFailed(eventIds: string[]): Promise<void>;
  countPending(): Promise<number>;
  clearQueue(): Promise<void>;
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
}

/**
 * Fila offline parametrizada no SQLite para envio idempotente de telemetria sanitizada (Rule 4.5).
 */
export function createTelemetryQueueRepository(
  db: SqlExecutor
): TelemetryQueueRepository {
  async function pruneOldEntries(): Promise<void> {
    const cutoffIso = new Date(Date.now() - RETENTION_MS).toISOString();
    await db.runAsync("DELETE FROM telemetry_queue WHERE createdAt < ?;", [
      cutoffIso,
    ]);
    await db.runAsync(
      `DELETE FROM telemetry_queue
       WHERE id NOT IN (
         SELECT id FROM telemetry_queue ORDER BY id DESC LIMIT ?
       );`,
      [MAX_QUEUE_SIZE]
    );
  }

  return {
    async initSchema(): Promise<void> {
      await db.execAsync(CREATE_TELEMETRY_TABLE_SQL);
    },

    async enqueue(payload: TelemetryEventPayload): Promise<void> {
      const valid = TelemetryEventPayloadSchema.parse(payload);
      const nowIso = new Date().toISOString();
      await db.runAsync(
        `INSERT OR IGNORE INTO telemetry_queue (
          eventId, payloadJson, status, attempts, createdAt, updatedAt
        ) VALUES (?, ?, 'pending', 0, ?, ?);`,
        [valid.eventId, JSON.stringify(valid), nowIso, nowIso]
      );
      await pruneOldEntries();
    },

    async listPending(limit = 25): Promise<QueuedTelemetryItem[]> {
      const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
      const rows = await db.getAllAsync<{
        id: number;
        eventId: string;
        payloadJson: string;
        status: "pending" | "sent";
        attempts: number;
        createdAt: string;
        updatedAt: string;
      }>(
        `SELECT id, eventId, payloadJson, status, attempts, createdAt, updatedAt
         FROM telemetry_queue
         WHERE status = 'pending'
         ORDER BY id ASC
         LIMIT ?;`,
        [safeLimit]
      );

      const items: QueuedTelemetryItem[] = [];
      for (const row of rows) {
        try {
          const parsed = TelemetryEventPayloadSchema.parse(
            JSON.parse(row.payloadJson)
          );
          items.push({
            id: row.id,
            eventId: row.eventId,
            payload: parsed,
            status: row.status,
            attempts: row.attempts,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          });
        } catch {
          // Ignora registro corrompido
        }
      }
      return items;
    },

    async markSent(eventIds: string[]): Promise<void> {
      if (eventIds.length === 0) {
        return;
      }
      const nowIso = new Date().toISOString();
      for (const eventId of eventIds) {
        await db.runAsync(
          "UPDATE telemetry_queue SET status = 'sent', updatedAt = ? WHERE eventId = ?;",
          [nowIso, eventId]
        );
      }
    },

    async markFailed(eventIds: string[]): Promise<void> {
      if (eventIds.length === 0) {
        return;
      }
      const nowIso = new Date().toISOString();
      for (const eventId of eventIds) {
        await db.runAsync(
          "UPDATE telemetry_queue SET attempts = attempts + 1, updatedAt = ? WHERE eventId = ?;",
          [nowIso, eventId]
        );
      }
    },

    async countPending(): Promise<number> {
      const row = await db.getFirstAsync<{ total: number }>(
        "SELECT COUNT(*) AS total FROM telemetry_queue WHERE status = 'pending';",
        []
      );
      return row?.total ?? 0;
    },

    async clearQueue(): Promise<void> {
      await db.runAsync("DELETE FROM telemetry_queue;", []);
    },

    async getSetting(key: string): Promise<string | null> {
      const row = await db.getFirstAsync<{ value: string }>(
        "SELECT value FROM telemetry_settings WHERE key = ?;",
        [key]
      );
      return row?.value ?? null;
    },

    async setSetting(key: string, value: string): Promise<void> {
      await db.runAsync(
        `INSERT INTO telemetry_settings (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
        [key, value]
      );
    },
  };
}

/**
 * Abre o banco SQLite local para a fila offline de telemetria.
 */
export async function openAppTelemetryQueue(): Promise<TelemetryQueueRepository> {
  const SQLite = await import("expo-sqlite");
  const db = await SQLite.openDatabaseAsync("mediabox.db");
  const repo = createTelemetryQueueRepository(db);
  await repo.initSchema();
  return repo;
}

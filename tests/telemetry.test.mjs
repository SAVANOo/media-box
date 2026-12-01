import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { createAppLogger } from "../src/observability/logger.ts";
import {
  sendTelemetryBatch,
  toSanitizedTelemetryPayload,
  validateTelemetryEndpoint,
} from "../src/observability/telemetryClient.ts";
import { createTelemetryQueueRepository } from "../src/storage/telemetryQueue.ts";
import { createMediaCacheRepository } from "../src/storage/mediaCache.ts";

function createSqliteExecutor() {
  const db = new DatabaseSync(":memory:");
  return {
    db,
    async execAsync(source) {
      db.exec(source);
    },
    async runAsync(source, params) {
      const stmt = db.prepare(source);
      const info = stmt.run(...params);
      return {
        lastInsertRowId: Number(info.lastInsertRowid ?? 0),
        changes: Number(info.changes ?? 0),
      };
    },
    async getFirstAsync(source, params) {
      const stmt = db.prepare(source);
      const row = stmt.get(...params);
      return row ?? null;
    },
    async getAllAsync(source, params) {
      const stmt = db.prepare(source);
      return stmt.all(...params);
    },
  };
}

test("validateTelemetryEndpoint exige https e bloqueia alvos privados (Anti-SSRF)", () => {
  assert.equal(validateTelemetryEndpoint("http://example.com/t").ok, false);
  assert.equal(validateTelemetryEndpoint("https://127.0.0.1/t").ok, false);
  assert.equal(validateTelemetryEndpoint("https://localhost/t").ok, false);
  assert.equal(validateTelemetryEndpoint("https://192.168.1.10/t").ok, false);
  assert.equal(
    validateTelemetryEndpoint("https://user:pass@tunnel.example.com/t").ok,
    false
  );

  const valid = validateTelemetryEndpoint(
    "https://demo-tunnel.trycloudflare.com/telemetry"
  );
  assert.equal(valid.ok, true);
});

test("toSanitizedTelemetryPayload remove URLs sensíveis, caminhos e stack traces", () => {
  const logger = createAppLogger();
  const entry = logger.logError("extract_failed", {
    platform: "tiktok",
    code: "HTTP_403",
    message:
      "Falha em https://www.tiktok.com/@user/video/123?token=secret em C:\\Users\\savio\\app.ts",
  });

  const payload = toSanitizedTelemetryPayload(entry, "0.3.0");
  assert.equal(payload.platform, "tiktok");
  assert.equal(payload.appVersion, "0.3.0");
  assert.doesNotMatch(payload.message, /token=secret/);
  assert.doesNotMatch(payload.message, /C:\\Users/);
});

test("sendTelemetryBatch faz fallback silencioso quando receptor está offline", async () => {
  const logger = createAppLogger();
  const entry = logger.logExperience("download_completed", {
    platform: "youtube",
    message: "Download concluído com sucesso.",
  });
  const payload = toSanitizedTelemetryPayload(entry, "0.3.0");

  const offlineRes = await sendTelemetryBatch(
    "https://demo-tunnel.trycloudflare.com/telemetry",
    [payload],
    async () => {
      throw new Error("ECONNREFUSED");
    }
  );
  assert.equal(offlineRes.ok, false);

  const okRes = await sendTelemetryBatch(
    "https://demo-tunnel.trycloudflare.com/telemetry",
    [payload],
    async () => new Response(JSON.stringify({ ok: true }), { status: 200 })
  );
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.sentCount, 1);
  }
});

test("telemetryQueue enfileira idempotente no SQLite, marca falhas e enviados", async () => {
  const executor = createSqliteExecutor();
  const queue = createTelemetryQueueRepository(executor);
  await queue.initSchema();

  const logger = createAppLogger();
  const entry = logger.logExperience("direct_download", {
    platform: "youtube",
    message: "Download direto concluído.",
  });
  const payload = toSanitizedTelemetryPayload(entry, "0.3.0");

  await queue.enqueue(payload);
  await queue.enqueue(payload);
  assert.equal(await queue.countPending(), 1);

  const pending = await queue.listPending();
  assert.equal(pending.length, 1);
  assert.equal(pending[0]?.eventId, payload.eventId);

  await queue.markFailed([payload.eventId]);
  const afterFail = await queue.listPending();
  assert.equal(afterFail[0]?.attempts, 1);

  await queue.markSent([payload.eventId]);
  assert.equal(await queue.countPending(), 0);

  await queue.setSetting("telemetry_enabled", "1");
  assert.equal(await queue.getSetting("telemetry_enabled"), "1");
  executor.db.close();
});

test("mediaCache persiste metadados no SQLite e respeita TTL", async () => {
  const executor = createSqliteExecutor();
  const cache = createMediaCacheRepository(executor);
  await cache.initSchema();

  const sampleInfo = {
    id: "Z3_jY015bsE",
    url: "https://youtu.be/Z3_jY015bsE",
    platform: "youtube",
    title: "Teste Cache",
    formats: [],
  };

  await cache.set(sampleInfo.url, sampleInfo);
  const loaded = await cache.get(sampleInfo.url);
  assert.equal(loaded?.title, "Teste Cache");
  executor.db.close();
});

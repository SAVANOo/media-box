import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  createHistoryRepository,
  toDownloadDisplayItem,
} from "../src/storage/historyDb.ts";

function createInMemoryExecutor() {
  const db = new DatabaseSync(":memory:");
  const executed = [];

  return {
    db,
    executed,
    executor: {
      async execAsync(source) {
        executed.push({ method: "execAsync", source, params: [] });
        db.exec(source);
      },
      async runAsync(source, params) {
        executed.push({ method: "runAsync", source, params: [...params] });
        const stmt = db.prepare(source);
        const result = stmt.run(...params);
        return {
          lastInsertRowId: Number(result.lastInsertRowid),
          changes: Number(result.changes),
        };
      },
      async getFirstAsync(source, params) {
        executed.push({ method: "getFirstAsync", source, params: [...params] });
        const stmt = db.prepare(source);
        const row = stmt.get(...params);
        return row ?? null;
      },
      async getAllAsync(source, params) {
        executed.push({ method: "getAllAsync", source, params: [...params] });
        const stmt = db.prepare(source);
        return stmt.all(...params);
      },
    },
  };
}

test("initSchema cria tabela downloads com todas as colunas esperadas", async () => {
  const { db, executor } = createInMemoryExecutor();
  try {
    const repo = createHistoryRepository(executor);
    await repo.initSchema();

    const columns = db.prepare("PRAGMA table_info(downloads)").all();
    const columnNames = columns.map((col) => col.name);
    assert.deepEqual(columnNames, [
      "id",
      "url",
      "platform",
      "title",
      "mode",
      "qualityLabel",
      "fileUri",
      "thumbnailUrl",
      "durationSeconds",
      "status",
      "errorMessage",
      "createdAt",
      "updatedAt",
    ]);
  } finally {
    db.close();
  }
});

test("recordDownload e listDownloads bindam parâmetros com segurança contra SQL injection", async () => {
  const { db, executed, executor } = createInMemoryExecutor();
  try {
    const repo = createHistoryRepository(executor);
    await repo.initSchema();

    const maliciousTitle = "Video '; DROP TABLE downloads; --";
    const first = await repo.recordDownload({
      url: "https://www.tiktok.com/@savano/video/123456",
      platform: "tiktok",
      title: maliciousTitle,
      mode: "video",
      qualityLabel: "1080p",
      status: "completed",
      fileUri: "file:///storage/emulated/0/Movies/123456.mp4",
      createdAt: "2026-11-30T10:00:00.000Z",
    });

    const second = await repo.recordDownload({
      url: "https://youtube.com/watch?v=abc123",
      platform: "youtube",
      title: "Podcast Savano",
      mode: "audio",
      qualityLabel: "128kbps",
      status: "queued",
      createdAt: "2026-11-30T10:05:00.000Z",
    });

    assert.equal(first.title, maliciousTitle);
    assert.equal(second.mode, "audio");

    const all = await repo.listDownloads();
    assert.equal(all.length, 2);
    assert.equal(all[0].url, second.url);
    assert.equal(all[1].title, maliciousTitle);

    const limited = await repo.listDownloads(1);
    assert.equal(limited.length, 1);
    assert.equal(limited[0].url, second.url);

    const empty = await repo.listDownloads(0);
    assert.deepEqual(empty, []);

    const insertCall = executed.find(
      (entry) =>
        entry.method === "runAsync" &&
        entry.source.includes("INSERT INTO downloads"),
    );
    assert.ok(insertCall);
    assert.ok(!insertCall.source.includes(maliciousTitle));
    assert.equal(insertCall.params[2], maliciousTitle);
  } finally {
    db.close();
  }
});

test("updateStatus e listPendingRetries suportam fluxo offline e retry", async () => {
  const { db, executor } = createInMemoryExecutor();
  try {
    const repo = createHistoryRepository(executor);
    await repo.initSchema();

    const item = await repo.recordDownload({
      url: "https://x.com/savano/status/999",
      platform: "twitter",
      title: "Clipe offline",
      mode: "video",
      qualityLabel: "720p",
      status: "queued",
      createdAt: "2026-11-30T11:00:00.000Z",
    });

    const failedOffline = await repo.updateStatus(item.id, "pending_retry", {
      errorMessage: "Sem conexão com a internet",
      updatedAt: "2026-11-30T11:01:00.000Z",
    });
    assert.ok(failedOffline);
    assert.equal(failedOffline.status, "pending_retry");
    assert.equal(failedOffline.errorMessage, "Sem conexão com a internet");

    const hardFailed = await repo.recordDownload({
      url: "https://www.tiktok.com/@savano/video/888",
      platform: "tiktok",
      title: "Erro temporário",
      mode: "audio",
      status: "failed",
      errorMessage: "Timeout",
      createdAt: "2026-11-30T11:02:00.000Z",
    });

    const retries = await repo.listPendingRetries();
    assert.equal(retries.length, 2);
    assert.deepEqual(
      retries.map((r) => r.id),
      [item.id, hardFailed.id],
    );

    const retrying = await repo.updateStatus(item.id, "downloading", {
      updatedAt: "2026-11-30T11:03:00.000Z",
    });
    assert.equal(retrying?.status, "downloading");

    const completed = await repo.updateStatus(item.id, "completed", {
      fileUri: "file:///storage/emulated/0/Movies/clip.mp4",
      updatedAt: "2026-11-30T11:04:00.000Z",
    });
    assert.equal(completed?.status, "completed");
    assert.equal(
      completed?.fileUri,
      "file:///storage/emulated/0/Movies/clip.mp4",
    );
    assert.equal(completed?.errorMessage, null);

    const remainingRetries = await repo.listPendingRetries();
    assert.equal(remainingRetries.length, 1);
    assert.equal(remainingRetries[0].id, hardFailed.id);

    const missing = await repo.updateStatus(999999, "completed");
    assert.equal(missing, null);
  } finally {
    db.close();
  }
});

test("deleteDownload, clearHistory e toDownloadDisplayItem funcionam corretamente", async () => {
  const { db, executor } = createInMemoryExecutor();
  try {
    const repo = createHistoryRepository(executor);
    await repo.initSchema();

    const a = await repo.recordDownload({
      url: "https://youtube.com/watch?v=1",
      platform: "youtube",
      title: "Item A",
      mode: "video",
    });
    const b = await repo.recordDownload({
      url: "https://youtube.com/watch?v=2",
      platform: "youtube",
      title: "Item B",
      mode: "audio",
    });

    const displayItem = toDownloadDisplayItem(a);
    assert.equal("id" in displayItem, false);
    assert.equal(displayItem.title, "Item A");

    const deletedA = await repo.deleteDownload(a.id);
    assert.equal(deletedA, true);
    assert.equal(await repo.deleteDownload(a.id), false);

    const remaining = await repo.listDownloads();
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, b.id);

    const clearedCount = await repo.clearHistory();
    assert.equal(clearedCount, 1);
    assert.deepEqual(await repo.listDownloads(), []);
  } finally {
    db.close();
  }
});

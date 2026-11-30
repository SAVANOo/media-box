import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { after } from "node:test";
import {
  extractFirstUrlFromText,
  validateMediaUrl,
} from "../src/domain/urlValidator.ts";
import { NativeMediaExtractor } from "../src/services/mediaExtractor.ts";
import {
  createHistoryRepository,
  toDownloadDisplayItem,
} from "../src/storage/historyDb.ts";

function createIsolatedFileExecutor(dbFilePath) {
  const db = new DatabaseSync(dbFilePath);

  return {
    db,
    executor: {
      async execAsync(source) {
        db.exec(source);
      },
      async runAsync(source, params) {
        const stmt = db.prepare(source);
        const result = stmt.run(...params);
        return {
          lastInsertRowId: Number(result.lastInsertRowid),
          changes: Number(result.changes),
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
    },
  };
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "media-box-e2e-"));
const dbPath = path.join(tempDir, "mediabox-e2e.sqlite");

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("E2E isolado: texto compartilhado -> extração/download mockado -> historyDb -> exibição segura -> falha e retry", async () => {
  const { db, executor } = createIsolatedFileExecutor(dbPath);

  try {
    const repo = createHistoryRepository(executor);
    await repo.initSchema();

    // 1) Extração de URL de texto compartilhado + validateMediaUrl
    const sharedText =
      "Confira esse vídeo incrível: (https://www.youtube.com/watch?v=jNQXAC9IVRw)!";
    const extractedUrl = extractFirstUrlFromText(sharedText);
    assert.equal(
      extractedUrl,
      "https://www.youtube.com/watch?v=jNQXAC9IVRw"
    );

    const validation = validateMediaUrl(extractedUrl);
    assert.equal(validation.ok, true);
    if (!validation.ok) {
      assert.fail("URL válida deveria passar em validateMediaUrl");
    }
    assert.equal(validation.platform, "youtube");

    // 2) NativeMediaExtractor (módulo nativo mockado) -> getMediaInfo + downloadMedia com progresso
    let capturedListener = null;
    let listenerRemoved = false;

    const extractor = new NativeMediaExtractor(
      {
        async getMediaInfo(url) {
          return {
            id: "jNQXAC9IVRw",
            url,
            platform: "youtube",
            title: "Me at the zoo",
            author: "jawed",
            durationSeconds: 19,
            thumbnailUrl: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
            formats: [
              {
                formatId: "18",
                ext: "mp4",
                label: "360p (mp4)",
                resolution: "640x360",
                fps: 25,
                fileSizeBytes: 790000,
                hasVideo: true,
                hasAudio: true,
                abrKbps: 96,
              },
            ],
          };
        },
        async downloadMedia(options) {
          capturedListener?.({
            progress: 25,
            etaSeconds: 3,
            speedText: "1.2MiB/s",
            status: "downloading",
          });
          capturedListener?.({
            progress: 100,
            etaSeconds: 0,
            speedText: "1.8MiB/s",
            status: "completed",
          });
          return {
            filePath: "/storage/emulated/0/Movies/MediaBox/me-at-the-zoo.mp4",
            fileName: "me-at-the-zoo.mp4",
            mimeType: "video/mp4",
            mode: options.mode,
            fileSizeBytes: 790000,
            title: "Me at the zoo",
          };
        },
        async updateYtDlp() {
          return {
            updated: false,
            version: "2026.11.01",
            message: "Já está na versão mais recente.",
          };
        },
      },
      {
        addListener(_eventType, listener) {
          capturedListener = listener;
          return {
            remove() {
              listenerRemoved = true;
            },
          };
        },
      }
    );

    const info = await extractor.getMediaInfo(validation.url);
    assert.equal(info.id, "jNQXAC9IVRw");
    assert.equal(info.title, "Me at the zoo");

    // 3) Persistência no historyDb (inserção -> downloading -> completed -> listDownloads -> toDownloadDisplayItem sem id)
    const created = await repo.recordDownload({
      url: validation.url,
      platform: validation.platform,
      title: info.title,
      mode: "video",
      qualityLabel: info.formats[0]?.label ?? "360p",
      status: "queued",
      createdAt: "2026-11-30T14:00:00.000Z",
    });

    const downloadingRecord = await repo.updateStatus(
      created.id,
      "downloading",
      { updatedAt: "2026-11-30T14:00:05.000Z" }
    );
    assert.equal(downloadingRecord?.status, "downloading");

    const progressUpdates = [];
    const downloadResult = await extractor.downloadMedia({
      url: validation.url,
      mode: "video",
      formatId: info.formats[0]?.formatId,
      onProgress: (event) => progressUpdates.push(event),
    });

    assert.equal(progressUpdates.length, 2);
    assert.equal(progressUpdates[0]?.progress, 25);
    assert.equal(progressUpdates[1]?.status, "completed");
    assert.equal(listenerRemoved, true);

    const completedRecord = await repo.updateStatus(created.id, "completed", {
      fileUri: `file://${downloadResult.filePath}`,
      updatedAt: "2026-11-30T14:00:10.000Z",
    });
    assert.equal(completedRecord?.status, "completed");

    const allDownloads = await repo.listDownloads();
    assert.equal(allDownloads.length, 1);

    const displayItem = toDownloadDisplayItem(allDownloads[0]);
    assert.equal("id" in displayItem, false);
    assert.equal(displayItem.title, "Me at the zoo");
    assert.equal(displayItem.status, "completed");

    // 4) Fluxo de falha + listPendingRetries
    const failedInserted = await repo.recordDownload({
      url: "https://vm.tiktok.com/ZM999999/",
      platform: "tiktok",
      title: "Clipe TikTok Teste",
      mode: "audio",
      status: "downloading",
      createdAt: "2026-11-30T14:01:00.000Z",
    });

    const failedRecord = await repo.updateStatus(failedInserted.id, "failed", {
      errorMessage:
        "Sem conexão com a internet ou o servidor demorou para responder. Tente novamente.",
      updatedAt: "2026-11-30T14:01:05.000Z",
    });
    assert.equal(failedRecord?.status, "failed");

    const pendingRetries = await repo.listPendingRetries();
    assert.equal(pendingRetries.length, 1);
    assert.equal(pendingRetries[0]?.url, "https://vm.tiktok.com/ZM999999/");
    assert.equal(pendingRetries[0]?.status, "failed");
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  }
});

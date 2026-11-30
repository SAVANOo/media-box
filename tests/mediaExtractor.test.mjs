import assert from "node:assert/strict";
import test from "node:test";
import {
  buildYtDlpOptions,
  mapExtractorError,
  NativeMediaExtractor,
} from "../src/services/mediaExtractor.ts";

test("buildYtDlpOptions gera opções corretas para vídeo e áudio", () => {
  const videoOpts = buildYtDlpOptions(
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "video"
  );
  assert.equal(videoOpts.mode, "video");
  assert.equal(videoOpts.extractAudio, false);
  assert.equal(videoOpts.mergeOutputFormat, "mp4");
  assert.equal(videoOpts.noPlaylist, true);

  const audioOpts = buildYtDlpOptions(
    "https://vm.tiktok.com/ZM123/",
    "audio",
    "140"
  );
  assert.equal(audioOpts.mode, "audio");
  assert.equal(audioOpts.extractAudio, true);
  assert.equal(audioOpts.audioFormat, "m4a");
  assert.equal(audioOpts.format, "140");
});

test("buildYtDlpOptions rejeita URL inválida ou formatId malicioso", () => {
  assert.throws(() =>
    buildYtDlpOptions("http://youtube.com/watch?v=123", "video")
  );
  assert.throws(() =>
    buildYtDlpOptions(
      "https://www.youtube.com/watch?v=123",
      "video",
      "137 --exec rm"
    )
  );
});

test("NativeMediaExtractor.getMediaInfo valida retorno estrito com Zod", async () => {
  const extractor = new NativeMediaExtractor({
    async getMediaInfo(url) {
      return {
        id: "dQw4w9WgXcQ",
        url,
        platform: "youtube",
        title: "Vídeo de Teste",
        author: "Canal Teste",
        durationSeconds: 120,
        thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
        formats: [
          {
            formatId: "18",
            ext: "mp4",
            label: "360p (mp4)",
            resolution: "640x360",
            fps: 30,
            fileSizeBytes: 1024000,
            hasVideo: true,
            hasAudio: true,
            abrKbps: 96,
          },
        ],
      };
    },
    async downloadMedia() {
      throw new Error("not used");
    },
    async updateYtDlp() {
      throw new Error("not used");
    },
  });

  const info = await extractor.getMediaInfo(
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
  );
  assert.equal(info.id, "dQw4w9WgXcQ");
  assert.equal(info.platform, "youtube");
  assert.equal(info.formats.length, 1);
});

test("NativeMediaExtractor.getMediaInfo rejeita campos extras (z.strictObject) sem vazar detalhes", async () => {
  const extractor = new NativeMediaExtractor({
    async getMediaInfo(url) {
      return {
        id: "123",
        url,
        platform: "tiktok",
        title: "Teste",
        formats: [],
        unexpectedSecretField: "leak",
      };
    },
    async downloadMedia() {
      throw new Error("not used");
    },
    async updateYtDlp() {
      throw new Error("not used");
    },
  });

  await assert.rejects(
    () => extractor.getMediaInfo("https://www.tiktok.com/@u/video/123"),
    (err) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /formato inesperado/i);
      assert.doesNotMatch(err.message, /unexpectedSecretField/);
      return true;
    }
  );
});

test("NativeMediaExtractor.downloadMedia propaga progresso e valida resultado", async () => {
  let listenerRemoved = false;
  let capturedListener = null;

  const extractor = new NativeMediaExtractor(
    {
      async getMediaInfo() {
        throw new Error("not used");
      },
      async downloadMedia() {
        capturedListener?.({
          progress: 55,
          etaSeconds: 4,
          speedText: "2.1MiB/s",
          status: "downloading",
        });
        return {
          filePath: "/data/user/0/com.savano.mediabox/cache/video.mp4",
          fileName: "video.mp4",
          mimeType: "video/mp4",
          mode: "video",
          fileSizeBytes: 2048000,
          title: "Vídeo Baixado",
        };
      },
      async updateYtDlp() {
        throw new Error("not used");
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

  const progressEvents = [];
  const result = await extractor.downloadMedia({
    url: "https://x.com/user/status/123456",
    mode: "video",
    onProgress: (p) => progressEvents.push(p),
  });

  assert.equal(progressEvents.length, 1);
  assert.equal(progressEvents[0].progress, 55);
  assert.equal(result.fileName, "video.mp4");
  assert.equal(listenerRemoved, true);
});

test("NativeMediaExtractor.updateYtDlp valida resposta", async () => {
  const extractor = new NativeMediaExtractor({
    async getMediaInfo() {
      throw new Error("not used");
    },
    async downloadMedia() {
      throw new Error("not used");
    },
    async updateYtDlp() {
      return {
        updated: true,
        version: "2026.11.01",
        message: "Extrator yt-dlp atualizado com sucesso.",
      };
    },
  });

  const updateRes = await extractor.updateYtDlp();
  assert.equal(updateRes.updated, true);
  assert.equal(updateRes.version, "2026.11.01");
});

test("mapExtractorError oculta caminhos internos e stack traces (Rule 4.6)", () => {
  const msg = mapExtractorError(
    new Error("java.lang.RuntimeException at C:\\Users\\savio\\secret\\file.kt:42")
  );
  assert.doesNotMatch(msg, /C:\\Users/);
  assert.doesNotMatch(msg, /RuntimeException/);
  assert.match(msg, /Não foi possível processar/i);

  const networkMsg = mapExtractorError(new Error("Socket timeout occurred"));
  assert.match(networkMsg, /Sem conexão com a internet/i);
});

test("NativeMediaExtractor deduplica chamadas simultâneas e usa cache de metadados", async () => {
  let calls = 0;
  const extractor = new NativeMediaExtractor({
    async getMediaInfo(url) {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return {
        id: "vid-dedup",
        url,
        platform: "youtube",
        title: "Dedup Video",
        author: null,
        durationSeconds: 30,
        thumbnailUrl: null,
        formats: [],
      };
    },
    async downloadMedia() {
      throw new Error("not used");
    },
    async updateYtDlp() {
      throw new Error("not used");
    },
  });

  const [a, b] = await Promise.all([
    extractor.getMediaInfo("https://youtu.be/dQw4w9WgXcQ"),
    extractor.getMediaInfo("https://youtu.be/dQw4w9WgXcQ"),
  ]);
  assert.equal(a.id, "vid-dedup");
  assert.equal(b.id, "vid-dedup");
  assert.equal(calls, 1);

  const c = await extractor.getMediaInfo("https://youtu.be/dQw4w9WgXcQ");
  assert.equal(c.id, "vid-dedup");
  assert.equal(calls, 1);
});

test("NativeMediaExtractor.cancelActiveDownload delega ao módulo nativo", async () => {
  let cancelledCalled = false;
  const extractor = new NativeMediaExtractor({
    async getMediaInfo() {
      throw new Error("not used");
    },
    async downloadMedia() {
      throw new Error("not used");
    },
    async updateYtDlp() {
      throw new Error("not used");
    },
    async cancelActiveDownload() {
      cancelledCalled = true;
      return true;
    },
  });

  const res = await extractor.cancelActiveDownload();
  assert.equal(res, true);
  assert.equal(cancelledCalled, true);
});

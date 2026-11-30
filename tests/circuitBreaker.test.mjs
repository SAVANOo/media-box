import assert from "node:assert/strict";
import test from "node:test";
import { createAppLogger } from "../src/observability/logger.ts";
import {
  createPlatformCircuitBreaker,
  DEFAULT_COOLDOWN_MS,
  DEFAULT_FAILURE_THRESHOLD,
} from "../src/services/circuitBreaker.ts";
import {
  MediaExtractorError,
  NativeMediaExtractor,
} from "../src/services/mediaExtractor.ts";

test("circuit breaker inicia fechado para todas as plataformas", () => {
  const cb = createPlatformCircuitBreaker();

  assert.equal(DEFAULT_FAILURE_THRESHOLD, 3);
  assert.equal(DEFAULT_COOLDOWN_MS, 60_000);
  assert.deepEqual(cb.getAllStates(), {
    tiktok: "closed",
    twitter: "closed",
    youtube: "closed",
    instagram: "closed",
  });
  assert.equal(cb.canExecute("tiktok"), true);
  assert.equal(cb.canExecute("twitter"), true);
  assert.equal(cb.canExecute("youtube"), true);
  assert.equal(cb.canExecute("instagram"), true);
});

test("abre circuito após 3 falhas consecutivas apenas para a plataforma afetada", () => {
  let currentTime = 1_000;
  const cb = createPlatformCircuitBreaker({
    failureThreshold: 3,
    cooldownMs: 60_000,
    now: () => currentTime,
  });

  cb.recordFailure("tiktok");
  assert.equal(cb.getState("tiktok"), "closed");
  assert.equal(cb.canExecute("tiktok"), true);

  cb.recordFailure("tiktok");
  assert.equal(cb.getState("tiktok"), "closed");
  assert.equal(cb.canExecute("tiktok"), true);

  cb.recordFailure("tiktok");
  assert.equal(cb.getState("tiktok"), "open");
  assert.equal(cb.canExecute("tiktok"), false);

  // Outras plataformas permanecem fechadas
  assert.equal(cb.getState("youtube"), "closed");
  assert.equal(cb.canExecute("youtube"), true);
  assert.equal(cb.getState("twitter"), "closed");
});

test("transita para half-open após cooldown e fecha após sucesso", () => {
  let currentTime = 10_000;
  const cb = createPlatformCircuitBreaker({
    failureThreshold: 3,
    cooldownMs: 60_000,
    now: () => currentTime,
  });

  cb.recordFailure("youtube");
  cb.recordFailure("youtube");
  cb.recordFailure("youtube");
  assert.equal(cb.getState("youtube"), "open");
  assert.equal(cb.canExecute("youtube"), false);

  // Antes do cooldown terminar, permanece open
  currentTime += 59_999;
  assert.equal(cb.getState("youtube"), "open");
  assert.equal(cb.canExecute("youtube"), false);

  // Após cooldownMs, transita para half-open
  currentTime += 1;
  assert.equal(cb.getState("youtube"), "half-open");
  assert.equal(cb.canExecute("youtube"), true);

  // Sucesso em half-open fecha o circuito
  cb.recordSuccess("youtube");
  assert.equal(cb.getState("youtube"), "closed");
  assert.equal(cb.canExecute("youtube"), true);
});

test("falha em half-open reabre o circuito imediatamente", () => {
  let currentTime = 10_000;
  const cb = createPlatformCircuitBreaker({
    failureThreshold: 3,
    cooldownMs: 60_000,
    now: () => currentTime,
  });

  cb.recordFailure("twitter");
  cb.recordFailure("twitter");
  cb.recordFailure("twitter");
  assert.equal(cb.getState("twitter"), "open");

  currentTime += 60_000;
  assert.equal(cb.getState("twitter"), "half-open");

  cb.recordFailure("twitter");
  assert.equal(cb.getState("twitter"), "open");
  assert.equal(cb.canExecute("twitter"), false);
});

test("reset restaura plataforma específica ou todas", () => {
  const cb = createPlatformCircuitBreaker({ failureThreshold: 2 });

  cb.recordFailure("tiktok");
  cb.recordFailure("tiktok");
  cb.recordFailure("youtube");
  cb.recordFailure("youtube");

  assert.equal(cb.getState("tiktok"), "open");
  assert.equal(cb.getState("youtube"), "open");

  cb.reset("tiktok");
  assert.equal(cb.getState("tiktok"), "closed");
  assert.equal(cb.getState("youtube"), "open");

  cb.reset();
  assert.equal(cb.getState("youtube"), "closed");
});

test("NativeMediaExtractor integra circuitBreaker e logger em falhas e sucessos", async () => {
  let currentTime = 1_000;
  let nativeCalls = 0;
  const cb = createPlatformCircuitBreaker({
    failureThreshold: 3,
    cooldownMs: 60_000,
    now: () => currentTime,
  });
  const logger = createAppLogger(50);

  const extractor = new NativeMediaExtractor(
    {
      async getMediaInfo(url) {
        nativeCalls += 1;
        if (nativeCalls <= 3) {
          throw new Error("Socket timeout");
        }
        return {
          id: "vid1",
          url,
          platform: "tiktok",
          title: "Vídeo recuperado",
          formats: [],
        };
      },
      async downloadMedia() {
        throw new Error("not used");
      },
      async updateYtDlp() {
        throw new Error("not used");
      },
    },
    undefined,
    { circuitBreaker: cb, logger }
  );

  // 3 falhas consecutivas abrem o circuito do TikTok
  for (let i = 0; i < 3; i += 1) {
    await assert.rejects(() =>
      extractor.getMediaInfo("https://www.tiktok.com/@u/video/123")
    );
  }
  assert.equal(nativeCalls, 3);
  assert.equal(cb.getState("tiktok"), "open");

  // 4ª chamada é bloqueada sem chamar o módulo nativo
  await assert.rejects(
    () => extractor.getMediaInfo("https://www.tiktok.com/@u/video/123"),
    (err) => {
      assert.ok(err instanceof MediaExtractorError);
      assert.match(err.message, /temporariamente indisponível/i);
      return true;
    }
  );
  assert.equal(nativeCalls, 3);

  // Após cooldown, half-open permite tentativa e fecha o circuito no sucesso
  currentTime += 60_000;
  const info = await extractor.getMediaInfo(
    "https://www.tiktok.com/@u/video/123"
  );
  assert.equal(info.id, "vid1");
  assert.equal(nativeCalls, 4);
  assert.equal(cb.getState("tiktok"), "closed");

  const summary = logger.getAnalyticsSummary();
  assert.equal(summary.byPlatform.tiktok.errors, 4);
  assert.equal(summary.byPlatform.tiktok.successes, 1);
});

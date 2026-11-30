import assert from "node:assert/strict";
import test from "node:test";
import {
  appLogger,
  createAppLogger,
  MAX_LOG_ENTRIES,
  sanitizeLogText,
} from "../src/observability/logger.ts";

test("createAppLogger separa explicitamente kind experience e error", () => {
  const logger = createAppLogger(10);

  const exp = logger.logExperience("link_pasted", {
    platform: "youtube",
    action: "paste",
    message: "Link colado pelo usuário.",
  });
  const err = logger.logError("network_failure", {
    platform: "tiktok",
    code: "NETWORK_TIMEOUT",
    error: new Error("Socket timeout"),
    message: "Falha de rede ao buscar metadados.",
  });

  assert.equal(exp.kind, "experience");
  assert.equal(exp.platform, "youtube");
  assert.equal(exp.action, "paste");

  assert.equal(err.kind, "error");
  assert.equal(err.platform, "tiktok");
  assert.equal(err.code, "NETWORK_TIMEOUT");

  const events = logger.getEvents();
  assert.equal(events.length, 2);
  assert.equal(events[0]?.kind, "experience");
  assert.equal(events[1]?.kind, "error");
});

test("ring-buffer respeita limite máximo de entradas", () => {
  assert.equal(MAX_LOG_ENTRIES, 200);
  const logger = createAppLogger(3);

  logger.logExperience("e1", { message: "primeiro" });
  logger.logExperience("e2", { message: "segundo" });
  logger.logExperience("e3", { message: "terceiro" });
  logger.logExperience("e4", { message: "quarto" });

  const events = logger.getEvents();
  assert.equal(events.length, 3);
  assert.deepEqual(
    events.map((e) => e.event),
    ["e2", "e3", "e4"]
  );
});

test("sanitizeLogText redige caminhos locais, URLs com query/tokens e stack traces (Rule 4.6, 4.7)", () => {
  const raw = [
    "Erro em C:\\Users\\savio\\secret\\file.kt",
    "e /Users/dev/project/private.key",
    "e /data/user/0/com.savano.mediabox/cache/video.mp4",
    "URL https://cdn.example.com/media/123?token=abc123&sig=xyz",
    "Authorization: Bearer super_secret_token_99",
    "\n    at NativeMediaExtractor.getMediaInfo (/Users/dev/app.ts:42:10)",
    "\n    at async main (C:\\repo\\index.ts:10:2)",
  ].join(" ");

  const sanitized = sanitizeLogText(raw);

  assert.doesNotMatch(sanitized, /C:\\Users/i);
  assert.doesNotMatch(sanitized, /\/Users\/dev/i);
  assert.doesNotMatch(sanitized, /\/data\/user\/0/i);
  assert.doesNotMatch(sanitized, /token=abc123/i);
  assert.doesNotMatch(sanitized, /sig=xyz/i);
  assert.doesNotMatch(sanitized, /super_secret_token_99/i);
  assert.doesNotMatch(sanitized, /NativeMediaExtractor\.getMediaInfo/i);
  assert.match(sanitized, /\[path\]/);
  assert.match(sanitized, /https:\/\/cdn\.example\.com\/media\/123\?\[redacted\]/);
  assert.match(sanitized, /Bearer \[redacted\]/);
});

test("logError nunca armazena stack traces crus mesmo quando error.stack existe", () => {
  const logger = createAppLogger();
  const err = new Error(
    "Falha em /Users/savio/app.ts?token=123\n    at boom (/Users/savio/app.ts:12:3)"
  );

  const entry = logger.logError("extractor_crash", {
    platform: "twitter",
    code: "CRASH",
    error: err,
    message: err.message,
  });

  assert.equal("stack" in entry, false);
  assert.equal("error" in entry, false);
  assert.doesNotMatch(entry.message, /\/Users\/savio/);
  assert.doesNotMatch(entry.message, /at boom/);
});

test("getAnalyticsSummary agrega experiências e erros por plataforma e clear zera tudo", () => {
  const logger = createAppLogger();

  logger.logExperience("loaded", { platform: "youtube", message: "ok" });
  logger.logExperience("downloaded", { platform: "youtube", message: "ok" });
  logger.logError("failed", { platform: "youtube", message: "erro" });
  logger.logError("failed", { platform: "tiktok", message: "erro" });
  logger.logExperience("pasted", { message: "sem plataforma" });

  const summary = logger.getAnalyticsSummary();
  assert.equal(summary.totalExperiences, 3);
  assert.equal(summary.totalErrors, 2);
  assert.deepEqual(summary.byPlatform, {
    tiktok: { successes: 0, errors: 1 },
    twitter: { successes: 0, errors: 0 },
    youtube: { successes: 2, errors: 1 },
    instagram: { successes: 0, errors: 0 },
  });

  logger.clear();
  assert.equal(logger.getEvents().length, 0);
  assert.deepEqual(logger.getAnalyticsSummary(), {
    totalExperiences: 0,
    totalErrors: 0,
    byPlatform: {
      tiktok: { successes: 0, errors: 0 },
      twitter: { successes: 0, errors: 0 },
      youtube: { successes: 0, errors: 0 },
      instagram: { successes: 0, errors: 0 },
    },
  });
});

test("appLogger singleton está disponível e funcional", () => {
  appLogger.clear();
  appLogger.logExperience("app_started", { message: "App inicializado" });
  assert.equal(appLogger.getEvents().length, 1);
  appLogger.clear();
});

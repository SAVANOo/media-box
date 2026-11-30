import assert from "node:assert/strict";
import test from "node:test";
import { checkAppHealth } from "../src/services/healthcheck.ts";

test("checkAppHealth retorna healthy quando motor, banco e plataformas estão operacionais", () => {
  const report = checkAppHealth({
    nativeModuleAvailable: true,
    dbReady: true,
    platformStates: {
      tiktok: "closed",
      twitter: "closed",
      youtube: "closed",
      instagram: "closed",
    },
  });

  assert.equal(report.status, "healthy");
  assert.deepEqual(
    report.checks.map((item) => item.name),
    ["Motor yt-dlp", "Banco SQLite", "TikTok", "Twitter/X", "YouTube", "Instagram"]
  );
  assert.ok(report.checks.every((item) => item.status === "ok"));
});

test("checkAppHealth retorna degraded quando uma plataforma está half-open ou módulo nativo ausente", () => {
  const report = checkAppHealth({
    nativeModuleAvailable: false,
    dbReady: true,
    platformStates: {
      tiktok: "half-open",
    },
  });

  assert.equal(report.status, "degraded");
  assert.equal(report.checks[0]?.status, "down");
  assert.equal(report.checks[2]?.status, "degraded");
});

test("checkAppHealth retorna offline quando motor e banco falham ou todas plataformas estão abertas", () => {
  const bothDown = checkAppHealth({
    nativeModuleAvailable: false,
    dbReady: false,
  });
  assert.equal(bothDown.status, "offline");

  const allPlatformsOpen = checkAppHealth({
    nativeModuleAvailable: true,
    dbReady: true,
    platformStates: {
      tiktok: "open",
      twitter: "open",
      youtube: "open",
      instagram: "open",
    },
  });
  assert.equal(allPlatformsOpen.status, "offline");
});

import assert from "node:assert/strict";
import test from "node:test";
import { buildQualityOptions } from "../src/domain/formatPresets.ts";
import {
  formatDownloadProgress,
  validateDownloadSections,
} from "../src/utils/progressFormatter.ts";

test("formatDownloadProgress converte speedText bruto do yt-dlp para PT-BR", () => {
  const result = formatDownloadProgress({
    progress: 42.3,
    etaSeconds: 5,
    speedText: "[download]  42.3% of ~50.00MiB at  3.20MiB/s ETA 00:05",
    status: "downloading",
  });
  assert.equal(result, "42% · 3,2 MB/s · 00:05");
});

test("formatDownloadProgress extrai ETA do texto quando etaSeconds é nulo e converte KiB/s", () => {
  const result = formatDownloadProgress({
    progress: 18,
    etaSeconds: null,
    speedText: "18.0% of 10.00MiB at 512.00KiB/s ETA 00:12",
    status: "downloading",
  });
  assert.equal(result, "18% · 512 KB/s · 00:12");
});

test("formatDownloadProgress retorna 'Finalizando arquivo...' quando status === 'muxing'", () => {
  const result = formatDownloadProgress({
    progress: 100,
    etaSeconds: 0,
    speedText: "100% of 50.00MiB",
    status: "muxing",
  });
  assert.equal(result, "Finalizando arquivo...");
});

test("validateDownloadSections valida intervalos mm:ss-mm:ss e hh:mm:ss-hh:mm:ss", () => {
  assert.deepEqual(validateDownloadSections(""), { ok: true, value: undefined });
  assert.deepEqual(validateDownloadSections("  00:30-01:15 "), {
    ok: true,
    value: "00:30-01:15",
  });
  assert.deepEqual(validateDownloadSections("1:02:03-1:05:10"), {
    ok: true,
    value: "1:02:03-1:05:10",
  });

  const invalid = validateDownloadSections("30s-90s");
  assert.equal(invalid.ok, false);
});

test("buildQualityOptions reflete audioFormat MP3 e inclui fps >= 48 no rótulo de vídeo", () => {
  const audioOptions = buildQualityOptions(
    [
      {
        formatId: "140",
        ext: "m4a",
        label: "Áudio",
        hasVideo: false,
        hasAudio: true,
        abrKbps: 128,
        fileSizeBytes: 2_500_000,
      },
    ],
    "audio",
    "mp3"
  );
  assert.equal(audioOptions[0]?.subtitle.startsWith("MP3"), true);

  const videoOptions = buildQualityOptions(
    [
      {
        formatId: "299",
        ext: "mp4",
        label: "1080p60",
        hasVideo: true,
        hasAudio: false,
        resolution: "1920x1080",
        fps: 60,
        fileSizeBytes: 60_000_000,
      },
    ],
    "video"
  );
  assert.equal(videoOptions[0]?.tierLabel, "Máxima (1080p60)");
});

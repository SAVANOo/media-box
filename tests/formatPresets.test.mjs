import assert from "node:assert/strict";
import test from "node:test";
import { buildQualityOptions } from "../src/domain/formatPresets.ts";

const SAMPLE_FORMATS = [
  {
    formatId: "sb0",
    ext: "mhtml",
    label: "180p (mhtml)",
    hasVideo: false,
    hasAudio: false,
    resolution: "320x180",
    fps: null,
    fileSizeBytes: null,
    abrKbps: null,
  },
  {
    formatId: "140",
    ext: "m4a",
    label: "Áudio (m4a)",
    hasVideo: false,
    hasAudio: true,
    resolution: null,
    fps: null,
    fileSizeBytes: 3_600_000,
    abrKbps: 128,
  },
  {
    formatId: "139",
    ext: "m4a",
    label: "Áudio (m4a)",
    hasVideo: false,
    hasAudio: true,
    resolution: null,
    fps: null,
    fileSizeBytes: 1_400_000,
    abrKbps: 48,
  },
  {
    formatId: "137",
    ext: "mp4",
    label: "1080p (mp4)",
    hasVideo: true,
    hasAudio: false,
    resolution: "1920x1080",
    fps: 30,
    fileSizeBytes: 54_000_000,
    abrKbps: null,
  },
  {
    formatId: "248",
    ext: "webm",
    label: "1080p (webm)",
    hasVideo: true,
    hasAudio: false,
    resolution: "1920x1080",
    fps: 30,
    fileSizeBytes: 69_000_000,
    abrKbps: null,
  },
  {
    formatId: "136",
    ext: "mp4",
    label: "720p (mp4)",
    hasVideo: true,
    hasAudio: false,
    resolution: "1280x720",
    fps: 30,
    fileSizeBytes: 31_000_000,
    abrKbps: null,
  },
  {
    formatId: "18",
    ext: "mp4",
    label: "360p (mp4)",
    hasVideo: true,
    hasAudio: true,
    resolution: "640x360",
    fps: 30,
    fileSizeBytes: 18_000_000,
    abrKbps: 96,
  },
];

test("buildQualityOptions remove mhtml e deduplica resoluções de vídeo", () => {
  const options = buildQualityOptions(SAMPLE_FORMATS, "video");
  assert.equal(options.length, 3);
  assert.equal(options[0].tierLabel, "Máxima (1080p)");
  assert.equal(options[0].formatId, "137");
  assert.equal(options[0].recommended, true);
  assert.equal(options[1].tierLabel, "Boa (720p)");
  assert.equal(options[2].tierLabel, "Leve (360p)");
});

test("buildQualityOptions remove mhtml/vídeo no modo áudio e exibe opções limpas", () => {
  const options = buildQualityOptions(SAMPLE_FORMATS, "audio");
  assert.equal(options.length, 2);
  assert.equal(options[0].tierLabel, "Melhor qualidade");
  assert.equal(options[0].formatId, "140");
  assert.equal(options[1].tierLabel, "Arquivo leve");
  assert.equal(options[1].formatId, "139");
});

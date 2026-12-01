import assert from "node:assert/strict";
import test from "node:test";
import { checkSavanoStoreUpdate } from "../src/services/storeUpdateCheck.ts";
import { buildYtDlpOptions } from "../src/services/mediaExtractor.ts";

test("checkSavanoStoreUpdate detecta nova versão na Savano Store", async () => {
  const res = await checkSavanoStoreUpdate(106, async () => {
    return new Response(
      JSON.stringify({
        apps: [
          {
            packageId: "com.savano.mediabox",
            versionName: "0.4.0",
            versionCode: 110,
          },
        ],
      }),
      { status: 200 }
    );
  });

  assert.equal(res.status, "update_available");
  if (res.status === "update_available") {
    assert.equal(res.latestVersionName, "0.4.0");
    assert.equal(res.latestVersionCode, 110);
  }
});

test("checkSavanoStoreUpdate retorna up_to_date e trata falha de rede", async () => {
  const same = await checkSavanoStoreUpdate(106, async () => {
    return new Response(
      JSON.stringify({
        apps: [
          {
            packageId: "com.savano.mediabox",
            versionName: "0.3.1",
            versionCode: 106,
          },
        ],
      }),
      { status: 200 }
    );
  });
  assert.equal(same.status, "up_to_date");

  const offline = await checkSavanoStoreUpdate(106, async () => {
    throw new Error("ECONNREFUSED");
  });
  assert.equal(offline.status, "error");
});

test("buildYtDlpOptions suporta áudio MP3 além de M4A", () => {
  const mp3 = buildYtDlpOptions(
    "https://youtu.be/Z3_jY015bsE",
    "audio",
    undefined,
    "mp3"
  );
  assert.equal(mp3.extractAudio, true);
  assert.equal(mp3.audioFormat, "mp3");
});

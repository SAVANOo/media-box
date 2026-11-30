import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("app.json define packageId e versionCode válidos", () => {
  const raw = fs.readFileSync(path.join(process.cwd(), "app.json"), "utf8");
  const parsed = JSON.parse(raw);
  assert.equal(parsed.expo.android.package, "com.savano.mediabox");
  assert.equal(typeof parsed.expo.android.versionCode, "number");
  assert.ok(parsed.expo.android.versionCode >= 100);
});

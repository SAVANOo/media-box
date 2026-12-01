import assert from "node:assert/strict";
import test from "node:test";
import {
  extractFirstUrlFromText,
  validateMediaUrl,
} from "../src/domain/urlValidator.ts";

test("extractFirstUrlFromText extrai URL de texto compartilhado com pontuação", () => {
  const shared =
    "Olha esse vídeo incrível! https://vm.tiktok.com/ZM123456/ Confira agora.";
  assert.equal(
    extractFirstUrlFromText(shared),
    "https://vm.tiktok.com/ZM123456/"
  );

  const withPunctuation = "Assista: (https://youtu.be/dQw4w9WgXcQ?si=abc).";
  assert.equal(
    extractFirstUrlFromText(withPunctuation),
    "https://youtu.be/dQw4w9WgXcQ?si=abc"
  );

  assert.equal(extractFirstUrlFromText("texto sem link nenhum"), null);
});

test("validateMediaUrl aceita hosts oficiais de TikTok, Twitter/X e YouTube", () => {
  const validCases = [
    ["https://tiktok.com/@user/video/123", "tiktok"],
    ["https://vm.tiktok.com/ZM999/", "tiktok"],
    ["https://vt.tiktok.com/ZS999/", "tiktok"],
    ["https://m.tiktok.com/v/123", "tiktok"],
    ["https://www.tiktok.com/@user/video/123", "tiktok"],
    ["https://x.com/user/status/123", "twitter"],
    ["https://www.x.com/user/status/123", "twitter"],
    ["https://mobile.x.com/user/status/123", "twitter"],
    ["https://twitter.com/user/status/123", "twitter"],
    ["https://www.twitter.com/user/status/123", "twitter"],
    ["https://mobile.twitter.com/user/status/123", "twitter"],
    ["https://t.co/abc123", "twitter"],
    ["https://youtube.com/watch?v=dQw4w9WgXcQ", "youtube"],
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "youtube"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "youtube"],
    ["https://music.youtube.com/watch?v=dQw4w9WgXcQ", "youtube"],
    ["https://youtu.be/dQw4w9WgXcQ", "youtube"],
  ];

  for (const [url, expectedPlatform] of validCases) {
    const res = validateMediaUrl(url);
    assert.equal(res.ok, true, `Deveria aceitar ${url}`);
    if (res.ok) {
      assert.equal(res.platform, expectedPlatform);
    }
  }
});

test("validateMediaUrl extrai e valida link dentro de texto compartilhado", () => {
  const res = validateMediaUrl(
    "Compartilhado do X: https://x.com/savano/status/987654321"
  );
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.platform, "twitter");
    assert.equal(res.url, "https://x.com/savano/status/987654321");
  }
});

test("validateMediaUrl rejeita esquemas inseguros e credenciais na URL", () => {
  const rejected = [
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://token@x.com/user/status/1",
  ];

  for (const input of rejected) {
    const res = validateMediaUrl(input);
    assert.equal(res.ok, false, `Deveria rejeitar ${input}`);
  }
});

test("validateMediaUrl bloqueia IPs privados, loopback e link-local (Anti-SSRF)", () => {
  const ssrfInputs = [
    "https://127.0.0.1/video",
    "https://localhost/video",
    "https://10.0.0.5/video",
    "https://172.16.0.1/video",
    "https://172.31.255.254/video",
    "https://192.168.1.10/video",
    "https://169.254.169.254/latest/meta-data/",
    "https://[::1]/video",
    "https://[fc00::1]/video",
    "https://[fd12:3456:789a::1]/video",
  ];

  for (const input of ssrfInputs) {
    const res = validateMediaUrl(input);
    assert.equal(res.ok, false, `Deveria bloquear SSRF em ${input}`);
  }
});

test("validateMediaUrl rejeita domínios não suportados ou falsificados", () => {
  const invalidDomains = [
    "",
    "   ",
    "https://evil-tiktok.com/@user/video/123",
    "https://tiktok.com.evil.com/@user/video/123",
    "https://vimeo.com/123456",
    "https://google.com",
  ];

  for (const input of invalidDomains) {
    const res = validateMediaUrl(input);
    assert.equal(res.ok, false, `Deveria rejeitar ${input}`);
  }
});

test("validateMediaUrl aceita links oficiais do Instagram (Reels/Posts)", () => {
  const validUrls = [
    "https://instagram.com/reel/abc123",
    "https://www.instagram.com/p/xyz987/",
    "https://m.instagram.com/tv/def456/",
    "https://instagr.am/reel/ghi789",
  ];

  for (const input of validUrls) {
    const res = validateMediaUrl(input);
    assert.equal(res.ok, true, `Deveria aceitar ${input}`);
    if (res.ok) {
      assert.equal(res.platform, "instagram");
    }
  }
});

test("validateMediaUrl remove parâmetros de rastreamento (si, igsh, utm_*)", () => {
  const yt = validateMediaUrl(
    "https://youtu.be/Z3_jY015bsE?si=tracking123&utm_source=share"
  );
  assert.equal(yt.ok, true);
  if (yt.ok) {
    assert.equal(yt.url, "https://youtu.be/Z3_jY015bsE");
  }

  const ig = validateMediaUrl(
    "https://www.instagram.com/reel/abc123/?igsh=xyz999"
  );
  assert.equal(ig.ok, true);
  if (ig.ok) {
    assert.equal(ig.url, "https://www.instagram.com/reel/abc123/");
  }
});

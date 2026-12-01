import { z } from "zod";

export type MediaPlatform = "tiktok" | "twitter" | "youtube" | "instagram";

export type UrlValidationResult =
  | { ok: true; url: string; platform: MediaPlatform }
  | { ok: false; error: string };

const MAX_INPUT_LENGTH = 4096;
const MAX_URL_LENGTH = 2048;

const HOST_PLATFORM_MAP: Readonly<Record<string, MediaPlatform>> = {
  "tiktok.com": "tiktok",
  "vm.tiktok.com": "tiktok",
  "vt.tiktok.com": "tiktok",
  "m.tiktok.com": "tiktok",
  "www.tiktok.com": "tiktok",
  "x.com": "twitter",
  "www.x.com": "twitter",
  "mobile.x.com": "twitter",
  "twitter.com": "twitter",
  "www.twitter.com": "twitter",
  "mobile.twitter.com": "twitter",
  "t.co": "twitter",
  "youtube.com": "youtube",
  "www.youtube.com": "youtube",
  "m.youtube.com": "youtube",
  "music.youtube.com": "youtube",
  "youtu.be": "youtube",
  "instagram.com": "instagram",
  "www.instagram.com": "instagram",
  "m.instagram.com": "instagram",
  "instagr.am": "instagram",
};

const URL_IN_TEXT_REGEX = /\b(?:https?|file|javascript):[^\s<>"'`]+/i;
const TRAILING_PUNCTUATION_REGEX = /[.,;:!?)\]}>'"]+$/;

function normalizeHostname(rawHostname: string): string {
  return rawHostname
    .trim()
    .toLowerCase()
    .replace(/^\[/, "")
    .replace(/\]$/, "")
    .replace(/\.+$/, "");
}

function isPrivateOrReservedIpv4(hostname: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) {
    return false;
  }

  const octets = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
  ];

  if (octets.some((octet) => Number.isNaN(octet) || octet < 0 || octet > 255)) {
    return true;
  }

  const [a = 0, b = 0] = octets;

  // 0.0.0.0/8 (unspecified), 10.0.0.0/8 (private), 127.0.0.0/8 (loopback)
  if (a === 0 || a === 10 || a === 127) {
    return true;
  }
  // 169.254.0.0/16 (link-local)
  if (a === 169 && b === 254) {
    return true;
  }
  // 172.16.0.0/12 (private)
  if (a === 172 && b >= 16 && b <= 31) {
    return true;
  }
  // 192.168.0.0/16 (private)
  if (a === 192 && b === 168) {
    return true;
  }
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) {
    return true;
  }

  return false;
}

function isPrivateOrLoopbackHost(rawHostname: string): boolean {
  const host = normalizeHostname(rawHostname);

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    host === "0:0:0:0:0:0:0:1" ||
    host === "::"
  ) {
    return true;
  }

  // IPv6 ULA (fc00::/7 -> fc.. or fd..), link-local (fe80::/10), IPv4-mapped (::ffff:)
  if (host.includes(":")) {
    if (
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:") ||
      host.startsWith("::ffff:")
    ) {
      return true;
    }
    return true;
  }

  return isPrivateOrReservedIpv4(host);
}

/**
 * Extrai a primeira URL presente em um texto compartilhado (ex.: título + link do TikTok/X/YouTube).
 */
export function extractFirstUrlFromText(input: string): string | null {
  if (typeof input !== "string") {
    return null;
  }

  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_INPUT_LENGTH) {
    return null;
  }

  const match = URL_IN_TEXT_REGEX.exec(trimmed);
  if (!match) {
    return null;
  }

  const cleaned = match[0].replace(TRAILING_PUNCTUATION_REGEX, "");
  return cleaned.length > 0 ? cleaned : null;
}

const MediaUrlSchema = z
  .string()
  .trim()
  .min(1, "Cole um link do TikTok, Twitter/X, YouTube ou Instagram para continuar.")
  .max(MAX_URL_LENGTH, "O link informado é longo demais.")
  .superRefine((candidate, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "O texto informado não contém um link válido.",
      });
      return;
    }

    if (parsed.protocol !== "https:") {
      ctx.addIssue({
        code: "custom",
        message: "Por segurança, apenas links com https:// são aceitos.",
      });
      return;
    }

    if (parsed.username !== "" || parsed.password !== "") {
      ctx.addIssue({
        code: "custom",
        message: "Links com usuário ou senha embutidos não são permitidos.",
      });
      return;
    }

    const host = normalizeHostname(parsed.hostname);
    if (host.length === 0 || isPrivateOrLoopbackHost(host)) {
      ctx.addIssue({
        code: "custom",
        message: "Endereços locais ou privados não são permitidos.",
      });
      return;
    }

    if (!Object.hasOwn(HOST_PLATFORM_MAP, host)) {
      ctx.addIssue({
        code: "custom",
        message:
          "Plataforma não suportada. Use links oficiais do TikTok, Twitter/X, YouTube ou Instagram.",
      });
    }
  });

const TRACKING_QUERY_PARAMS = new Set([
  "si",
  "is",
  "igsh",
  "igshid",
  "fbclid",
  "feature",
  "pp",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
]);

function stripTrackingParams(parsedUrl: URL): URL {
  const cleaned = new URL(parsedUrl.toString());
  for (const key of Array.from(cleaned.searchParams.keys())) {
    if (TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
      cleaned.searchParams.delete(key);
    }
  }
  return cleaned;
}

/**
 * Valida e sanitiza uma URL colada ou compartilhada, garantindo HTTPS,
 * bloqueio anti-SSRF (Rule 4.3) e restrição às plataformas suportadas.
 */
export function validateMediaUrl(rawInput: string): UrlValidationResult {
  if (typeof rawInput !== "string") {
    return {
      ok: false,
      error: "Cole um link do TikTok, Twitter/X, YouTube ou Instagram para continuar.",
    };
  }

  const trimmed = rawInput.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: "Cole um link do TikTok, Twitter/X, YouTube ou Instagram para continuar.",
    };
  }

  const extracted = extractFirstUrlFromText(trimmed) ?? trimmed;
  const parsedResult = MediaUrlSchema.safeParse(extracted);

  if (!parsedResult.success) {
    const firstIssue = parsedResult.error.issues[0];
    return {
      ok: false,
      error:
        firstIssue?.message ??
        "Não foi possível validar o link informado. Verifique e tente novamente.",
    };
  }

  const parsedUrl = new URL(parsedResult.data);
  const normalizedHost = normalizeHostname(parsedUrl.hostname);
  const platform = HOST_PLATFORM_MAP[normalizedHost];

  if (!platform) {
    return {
      ok: false,
      error:
        "Plataforma não suportada. Use links oficiais do TikTok, Twitter/X, YouTube ou Instagram.",
    };
  }

  const cleanedUrl = stripTrackingParams(parsedUrl);

  return {
    ok: true,
    url: cleanedUrl.toString(),
    platform,
  };
}

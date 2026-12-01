import { z } from "zod";
import { MediaPlatformSchema } from "../domain/mediaTypes.ts";
import { sanitizeLogText, type LogEntry } from "./logger.ts";

export const TELEMETRY_TIMEOUT_MS = 3000;

export const TelemetryEventPayloadSchema = z.strictObject({
  eventId: z.string().min(4).max(64),
  timestamp: z.string().min(10).max(40),
  appVersion: z.string().min(1).max(32),
  kind: z.enum(["experience", "error"]),
  event: z.string().min(1).max(64),
  platform: MediaPlatformSchema.optional(),
  code: z.string().max(48).optional(),
  message: z.string().min(1).max(240),
});
export type TelemetryEventPayload = z.infer<typeof TelemetryEventPayloadSchema>;

export const TelemetryBatchSchema = z.strictObject({
  events: z.array(TelemetryEventPayloadSchema).min(1).max(50),
});

function isPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    host.includes(":")
  ) {
    return true;
  }
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) {
    return false;
  }
  const [a = 0, b = 0] = [Number(match[1]), Number(match[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/**
 * Valida URL do receptor de telemetria exigindo HTTPS e bloqueio anti-SSRF (Rule 4.3).
 */
export function validateTelemetryEndpoint(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "Informe a URL https:// do receptor." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "URL do receptor inválida." };
  }
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      error: "Por segurança, o receptor exige conexão https://.",
    };
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return {
      ok: false,
      error: "Credenciais embutidas na URL não são permitidas.",
    };
  }
  if (isPrivateHost(parsed.hostname)) {
    return {
      ok: false,
      error: "Endereços locais ou privados não são permitidos.",
    };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Converte um evento interno em payload mínimo sanitizado (Rule 4.6, Rule 4.7).
 */
export function toSanitizedTelemetryPayload(
  entry: LogEntry,
  appVersion: string
): TelemetryEventPayload {
  return TelemetryEventPayloadSchema.parse({
    eventId: entry.id,
    timestamp: entry.timestamp,
    appVersion: appVersion.slice(0, 32),
    kind: entry.kind,
    event: sanitizeLogText(entry.event).slice(0, 64) || "event",
    ...(entry.platform ? { platform: entry.platform } : {}),
    ...(entry.code ? { code: sanitizeLogText(entry.code).slice(0, 48) } : {}),
    message: sanitizeLogText(entry.message).slice(0, 240) || "Evento registrado",
  });
}

export type TelemetrySendResult =
  | { ok: true; sentCount: number }
  | { ok: false; reason: string };

/**
 * Envia lote sanitizado com timeout curto e fallback silencioso offline (Rule 4.5).
 */
export async function sendTelemetryBatch(
  endpointUrl: string,
  events: TelemetryEventPayload[],
  fetchImpl: typeof fetch = fetch,
  apiKey?: string
): Promise<TelemetrySendResult> {
  if (events.length === 0) {
    return { ok: true, sentCount: 0 };
  }
  const urlCheck = validateTelemetryEndpoint(endpointUrl);
  if (!urlCheck.ok) {
    return { ok: false, reason: urlCheck.error };
  }
  const batchCheck = TelemetryBatchSchema.safeParse({ events });
  if (!batchCheck.success) {
    return { ok: false, reason: "Payload de telemetria inválido." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TELEMETRY_TIMEOUT_MS);

  try {
    const response = await fetchImpl(urlCheck.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { "X-MediaBox-Key": apiKey } : {}),
      },
      body: JSON.stringify(batchCheck.data),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, reason: `HTTP ${response.status}` };
    }
    return { ok: true, sentCount: batchCheck.data.events.length };
  } catch {
    return { ok: false, reason: "Receptor indisponível ou offline." };
  } finally {
    clearTimeout(timer);
  }
}

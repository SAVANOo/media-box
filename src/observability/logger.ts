import type { MediaPlatform } from "../domain/mediaTypes.ts";

export const MAX_LOG_ENTRIES = 200;

export type LogKind = "error" | "experience";

export interface ExperienceLogInput {
  platform?: MediaPlatform;
  action?: string;
  message: string;
}

export interface ErrorLogInput {
  platform?: MediaPlatform;
  code?: string;
  error?: unknown;
  message: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  kind: LogKind;
  event: string;
  platform?: MediaPlatform;
  action?: string;
  code?: string;
  message: string;
}

export interface PlatformAnalytics {
  successes: number;
  errors: number;
}

export interface AnalyticsSummary {
  totalExperiences: number;
  totalErrors: number;
  byPlatform: Record<MediaPlatform, PlatformAnalytics>;
}

export interface AppLogger {
  logExperience(event: string, input: ExperienceLogInput): LogEntry;
  logError(event: string, input: ErrorLogInput): LogEntry;
  getEvents(): LogEntry[];
  clear(): void;
  getAnalyticsSummary(): AnalyticsSummary;
  subscribe(listener: (entry: LogEntry) => void): () => void;
}

const STACK_TRACE_LINE_REGEX = /\r?\n\s*at\s+[^\r\n]*/g;
const INLINE_STACK_FRAME_REGEX = /\bat\s+[A-Za-z0-9_.$<>]+\s*\([^)]+\)/g;
const WINDOWS_PATH_REGEX =
  /[A-Za-z]:\\(?:[^\\\s"'`<>|*?]+\\)*[^\\\s"'`<>|*?]*|[A-Za-z]:\/(?:[^/\s"'`<>|*?]+\/)*[^/\s"'`<>|*?]+/g;
const UNIX_SENSITIVE_PATH_REGEX =
  /(?:file:\/\/)?\/(?:Users|home|data\/user|data\/data|storage\/emulated|sdcard|var\/mobile|private\/var|tmp)\/[^\s"'`<>|)]+/gi;
const URL_REGEX = /https?:\/\/[^\s"'`<>|)]+/gi;
const BEARER_REGEX = /Bearer\s+[A-Za-z0-9._-]+/gi;
const SENSITIVE_KV_REGEX =
  /\b(token|access_token|refresh_token|api_key|apikey|secret|password|auth|sig|signature)=([^\s&"'`]+)/gi;

function sanitizeUrlMatch(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const hasQuery = parsed.search.length > 0;
    const hasHash = parsed.hash.length > 0;
    const suffix = hasQuery || hasHash ? "?[redacted]" : "";
    return `${parsed.origin}${parsed.pathname}${suffix}`;
  } catch {
    return "[url-redacted]";
  }
}

/**
 * Redige caminhos locais, URLs com query/tokens sensíveis e stack traces (Rule 4.6, Rule 4.7).
 */
export function sanitizeLogText(input: string): string {
  if (typeof input !== "string") {
    return "";
  }

  return input
    .replace(STACK_TRACE_LINE_REGEX, "")
    .replace(INLINE_STACK_FRAME_REGEX, "[stack-redacted]")
    .replace(URL_REGEX, (match) => sanitizeUrlMatch(match))
    .replace(WINDOWS_PATH_REGEX, "[path]")
    .replace(UNIX_SENSITIVE_PATH_REGEX, "[path]")
    .replace(BEARER_REGEX, "Bearer [redacted]")
    .replace(SENSITIVE_KV_REGEX, "$1=[redacted]")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeMaxEntries(maxEntries?: number): number {
  if (
    typeof maxEntries !== "number" ||
    !Number.isFinite(maxEntries) ||
    maxEntries < 1
  ) {
    return MAX_LOG_ENTRIES;
  }
  return Math.floor(maxEntries);
}

/**
 * Cria um logger local em ring-buffer com separação explícita entre experiência e erro.
 */
export function createAppLogger(maxEntries = MAX_LOG_ENTRIES): AppLogger {
  const capacity = normalizeMaxEntries(maxEntries);
  const buffer: LogEntry[] = [];
  const listeners = new Set<(entry: LogEntry) => void>();
  let sequence = 0;

  function appendEntry(entry: LogEntry): LogEntry {
    if (buffer.length >= capacity) {
      buffer.shift();
    }
    buffer.push(entry);
    for (const listener of listeners) {
      try {
        listener(entry);
      } catch {
        // Listener não deve quebrar o logger
      }
    }
    return entry;
  }

  function nextId(): string {
    sequence += 1;
    return `log_${sequence}`;
  }

  return {
    logExperience(event: string, input: ExperienceLogInput): LogEntry {
      const entry: LogEntry = {
        id: nextId(),
        timestamp: new Date().toISOString(),
        kind: "experience",
        event: sanitizeLogText(event),
        message: sanitizeLogText(input.message),
        ...(input.platform ? { platform: input.platform } : {}),
        ...(input.action ? { action: sanitizeLogText(input.action) } : {}),
      };
      return appendEntry(entry);
    },

    logError(event: string, input: ErrorLogInput): LogEntry {
      // Nunca armazena o objeto `error` bruto nem stack traces; sanitiza apenas a mensagem segura.
      const fallbackErrorText =
        typeof input.error === "string"
          ? input.error
          : input.error instanceof Error
            ? input.error.message
            : "";
      const rawMessage =
        input.message.trim().length > 0 ? input.message : fallbackErrorText;

      const entry: LogEntry = {
        id: nextId(),
        timestamp: new Date().toISOString(),
        kind: "error",
        event: sanitizeLogText(event),
        message: sanitizeLogText(rawMessage),
        ...(input.platform ? { platform: input.platform } : {}),
        ...(input.code ? { code: sanitizeLogText(input.code) } : {}),
      };
      return appendEntry(entry);
    },

    getEvents(): LogEntry[] {
      return buffer.map((entry) => ({ ...entry }));
    },

    clear(): void {
      buffer.length = 0;
    },

    getAnalyticsSummary(): AnalyticsSummary {
      const summary: AnalyticsSummary = {
        totalExperiences: 0,
        totalErrors: 0,
        byPlatform: {
          tiktok: { successes: 0, errors: 0 },
          twitter: { successes: 0, errors: 0 },
          youtube: { successes: 0, errors: 0 },
          instagram: { successes: 0, errors: 0 },
        },
      };

      for (const entry of buffer) {
        if (entry.kind === "experience") {
          summary.totalExperiences += 1;
          if (entry.platform) {
            summary.byPlatform[entry.platform].successes += 1;
          }
        } else {
          summary.totalErrors += 1;
          if (entry.platform) {
            summary.byPlatform[entry.platform].errors += 1;
          }
        }
      }

      return summary;
    },

    subscribe(listener: (entry: LogEntry) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const appLogger: AppLogger = createAppLogger();

import type { MediaPlatform } from "../domain/mediaTypes.ts";

export type CircuitState = "closed" | "open" | "half-open";

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  cooldownMs?: number;
  now?: () => number;
}

export interface PlatformCircuitBreaker {
  canExecute(platform: MediaPlatform): boolean;
  recordSuccess(platform: MediaPlatform): void;
  recordFailure(platform: MediaPlatform): void;
  getState(platform: MediaPlatform): CircuitState;
  getAllStates(): Record<MediaPlatform, CircuitState>;
  reset(platform?: MediaPlatform): void;
}

export const DEFAULT_FAILURE_THRESHOLD = 3;
export const DEFAULT_COOLDOWN_MS = 60_000;

interface PlatformCircuitRecord {
  state: CircuitState;
  failureCount: number;
  openedAt: number | null;
}

const PLATFORMS: readonly MediaPlatform[] = ["tiktok", "twitter", "youtube", "instagram"];

function createInitialRecord(): PlatformCircuitRecord {
  return {
    state: "closed",
    failureCount: 0,
    openedAt: null,
  };
}

function normalizePositiveInt(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1) {
    return fallback;
  }
  return Math.floor(value);
}

/**
 * Cria um Circuit Breaker por plataforma para evitar retentativas em cascata quando um extrator falha repetidamente.
 */
export function createPlatformCircuitBreaker(
  options?: CircuitBreakerOptions
): PlatformCircuitBreaker {
  const failureThreshold = normalizePositiveInt(
    options?.failureThreshold,
    DEFAULT_FAILURE_THRESHOLD
  );
  const cooldownMs = normalizePositiveInt(options?.cooldownMs, DEFAULT_COOLDOWN_MS);
  const now = options?.now ?? (() => Date.now());

  const records: Record<MediaPlatform, PlatformCircuitRecord> = {
    tiktok: createInitialRecord(),
    twitter: createInitialRecord(),
    youtube: createInitialRecord(),
    instagram: createInitialRecord(),
  };

  function getState(platform: MediaPlatform): CircuitState {
    const record = records[platform];
    if (record.state === "open" && record.openedAt !== null) {
      if (now() - record.openedAt >= cooldownMs) {
        record.state = "half-open";
      }
    }
    return record.state;
  }

  return {
    canExecute(platform: MediaPlatform): boolean {
      const state = getState(platform);
      return state === "closed" || state === "half-open";
    },

    recordSuccess(platform: MediaPlatform): void {
      records[platform] = createInitialRecord();
    },

    recordFailure(platform: MediaPlatform): void {
      const currentState = getState(platform);
      const record = records[platform];

      if (currentState === "half-open") {
        record.state = "open";
        record.failureCount = failureThreshold;
        record.openedAt = now();
        return;
      }

      record.failureCount += 1;
      if (currentState === "closed" && record.failureCount >= failureThreshold) {
        record.state = "open";
        record.openedAt = now();
      } else if (currentState === "open") {
        record.openedAt = now();
      }
    },

    getState,

    getAllStates(): Record<MediaPlatform, CircuitState> {
      return {
        tiktok: getState("tiktok"),
        twitter: getState("twitter"),
        youtube: getState("youtube"),
        instagram: getState("instagram"),
      };
    },

    reset(platform?: MediaPlatform): void {
      if (platform) {
        records[platform] = createInitialRecord();
        return;
      }
      for (const item of PLATFORMS) {
        records[item] = createInitialRecord();
      }
    },
  };
}

export const platformCircuitBreaker: PlatformCircuitBreaker =
  createPlatformCircuitBreaker();

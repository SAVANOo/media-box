import type { MediaPlatform } from "../domain/mediaTypes.ts";

export type HealthOverallStatus = "healthy" | "degraded" | "offline";
export type HealthCheckStatus = "ok" | "degraded" | "down";

export type PlatformHealthState =
  | "closed"
  | "open"
  | "half-open"
  | "ok"
  | "degraded"
  | "offline";

export interface AppHealthInput {
  nativeModuleAvailable: boolean;
  dbReady: boolean;
  platformStates?: Partial<Record<MediaPlatform, PlatformHealthState>>;
}

export interface HealthCheckItem {
  name: string;
  status: HealthCheckStatus;
  detail: string;
}

export interface AppHealthReport {
  status: HealthOverallStatus;
  checkedAt: string;
  checks: HealthCheckItem[];
}

const PLATFORM_LABELS: ReadonlyArray<{ key: MediaPlatform; label: string }> = [
  { key: "tiktok", label: "TikTok" },
  { key: "twitter", label: "Twitter/X" },
  { key: "youtube", label: "YouTube" },
  { key: "instagram", label: "Instagram" },
];

function evaluatePlatformCheck(
  label: string,
  state: PlatformHealthState | undefined
): HealthCheckItem {
  const normalized = state ?? "closed";

  if (normalized === "closed" || normalized === "ok") {
    return {
      name: label,
      status: "ok",
      detail: "Extração operacional.",
    };
  }

  if (normalized === "half-open" || normalized === "degraded") {
    return {
      name: label,
      status: "degraded",
      detail: "Instabilidade detectada; tentativa de recuperação em andamento.",
    };
  }

  return {
    name: label,
    status: "down",
    detail: "Circuito aberto por falhas recentes; aguarde antes de tentar novamente.",
  };
}

/**
 * Consolida a saúde interna do Media Box (motor nativo yt-dlp, SQLite local e plataformas).
 */
export function checkAppHealth(input: AppHealthInput): AppHealthReport {
  const platformStates = input.platformStates ?? {};

  const nativeCheck: HealthCheckItem = input.nativeModuleAvailable
    ? {
        name: "Motor yt-dlp",
        status: "ok",
        detail: "Módulo nativo Android disponível.",
      }
    : {
        name: "Motor yt-dlp",
        status: "down",
        detail: "Módulo nativo indisponível neste ambiente.",
      };

  const dbCheck: HealthCheckItem = input.dbReady
    ? {
        name: "Banco SQLite",
        status: "ok",
        detail: "Histórico local pronto para leitura e escrita.",
      }
    : {
        name: "Banco SQLite",
        status: "down",
        detail: "Banco local não inicializado ou inacessível.",
      };

  const platformChecks = PLATFORM_LABELS.map(({ key, label }) =>
    evaluatePlatformCheck(label, platformStates[key])
  );

  const checks: HealthCheckItem[] = [nativeCheck, dbCheck, ...platformChecks];

  const allPlatformsDown = platformChecks.every((item) => item.status === "down");
  const anyDownOrDegraded = checks.some((item) => item.status !== "ok");

  let status: HealthOverallStatus = "healthy";
  if ((!input.nativeModuleAvailable && !input.dbReady) || allPlatformsDown) {
    status = "offline";
  } else if (anyDownOrDegraded) {
    status = "degraded";
  }

  return {
    status,
    checkedAt: new Date().toISOString(),
    checks,
  };
}

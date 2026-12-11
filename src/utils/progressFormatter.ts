import type { DownloadProgress } from "../domain/mediaTypes.ts";

export const DOWNLOAD_SECTIONS_REGEX =
  /^\d{1,2}:\d{2}(:\d{2})?-\d{1,2}:\d{2}(:\d{2})?$/;

function formatEtaSeconds(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours.toString().padStart(2, "0")}:${mins
      .toString()
      .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins.toString().padStart(2, "0")}:${secs
    .toString()
    .padStart(2, "0")}`;
}

function parseSpeedPtBr(speedText: string | null | undefined): string | null {
  if (!speedText) {
    return null;
  }
  const match = speedText.match(
    /(\d+(?:[.,]\d+)?)\s*(KiB|MiB|GiB|KB|MB|GB|B)\/s/i
  );
  if (!match || !match[1] || !match[2]) {
    return null;
  }

  const numeric = Number.parseFloat(match[1].replace(",", "."));
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }

  const rawUnit = match[2].toUpperCase();
  let unit = rawUnit;
  if (rawUnit === "KIB") {
    unit = "KB";
  } else if (rawUnit === "MIB") {
    unit = "MB";
  } else if (rawUnit === "GIB") {
    unit = "GB";
  }

  const formattedNum =
    unit === "KB" || unit === "B" || numeric >= 100
      ? Math.round(numeric).toString()
      : numeric.toFixed(1).replace(".", ",");

  return `${formattedNum} ${unit}/s`;
}

function parseEtaFromText(speedText: string | null | undefined): string | null {
  if (!speedText) {
    return null;
  }
  const match = speedText.match(/ETA\s+(\d{1,2}:\d{2}(?::\d{2})?)/i);
  return match?.[1] ?? null;
}

/**
 * Converte o progresso bruto do yt-dlp em texto limpo em PT-BR (ex: "42% · 3,2 MB/s · 00:05").
 */
export function formatDownloadProgress(progress: DownloadProgress): string {
  if (progress.status === "muxing") {
    return "Finalizando arquivo...";
  }
  if (progress.status === "preparing") {
    return "Preparando download...";
  }
  if (progress.status === "completed") {
    return "100% · Concluído";
  }

  const pct = Math.round(Math.min(100, Math.max(0, progress.progress)));
  const parts: string[] = [`${pct}%`];

  const speed = parseSpeedPtBr(progress.speedText);
  if (speed) {
    parts.push(speed);
  }

  if (
    progress.etaSeconds !== null &&
    progress.etaSeconds !== undefined &&
    progress.etaSeconds >= 0
  ) {
    parts.push(formatEtaSeconds(progress.etaSeconds));
  } else {
    const etaText = parseEtaFromText(progress.speedText);
    if (etaText) {
      parts.push(etaText);
    }
  }

  return parts.join(" · ");
}

/**
 * Valida intervalo de corte de trecho no formato mm:ss-mm:ss ou hh:mm:ss-hh:mm:ss.
 */
export function validateDownloadSections(
  raw: string
): { ok: true; value?: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }
  if (!DOWNLOAD_SECTIONS_REGEX.test(trimmed)) {
    return {
      ok: false,
      error:
        "Formato de corte inválido. Use mm:ss-mm:ss (ex: 00:30-01:15).",
    };
  }
  return { ok: true, value: trimmed };
}

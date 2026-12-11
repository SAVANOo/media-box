import type { DownloadMode, MediaFormat } from "./mediaTypes.ts";

export interface QualityOption {
  id: string;
  tierLabel: string;
  subtitle: string;
  formatId?: string;
  sizeBytes?: number | null;
  recommended?: boolean;
}

const IGNORED_EXTS = new Set(["mhtml", "none", "jpg", "jpeg", "png", "webp"]);

function formatSizeMb(bytes: number | null | undefined): string | null {
  if (bytes === null || bytes === undefined || bytes <= 0) {
    return null;
  }
  const mb = bytes / (1024 * 1024);
  return `~${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

function extractHeight(resolution: string | null | undefined, label: string): number {
  const fromRes = resolution?.match(/(\d{3,4})[x×](\d{3,4})/);
  if (fromRes && fromRes[2]) {
    return Number(fromRes[2]);
  }
  const fromLabel = label.match(/(\d{3,4})p/);
  if (fromLabel && fromLabel[1]) {
    return Number(fromLabel[1]);
  }
  return 0;
}

function buildSubtitle(parts: (string | null | undefined)[]): string {
  return parts.filter((p) => Boolean(p && p.trim().length > 0)).join(" • ");
}

/**
 * Organiza formatos brutos do yt-dlp em opções limpas por nível de qualidade,
 * removendo storyboards (mhtml) e duplicatas por resolução/codec.
 */
export function buildQualityOptions(
  formats: MediaFormat[],
  mode: DownloadMode,
  audioFormat: "m4a" | "mp3" = "m4a"
): QualityOption[] {
  const cleanFormats = formats.filter(
    (fmt) => !IGNORED_EXTS.has(fmt.ext.toLowerCase())
  );

  if (mode === "audio") {
    const audioLabel = audioFormat.toUpperCase();
    // Hermes não suporta ES2023 Array#toSorted() em produção
    // oxlint-disable-next-line unicorn/no-array-sort
    const audioOnly = cleanFormats
      .filter((fmt) => fmt.hasAudio && !fmt.hasVideo)
      .sort((a, b) => (b.abrKbps ?? 0) - (a.abrKbps ?? 0));

    if (audioOnly.length === 0) {
      return [
        {
          id: "audio-best",
          tierLabel: "Melhor qualidade",
          subtitle: `${audioLabel} automático`,
          recommended: true,
        },
      ];
    }

    const best = audioOnly[0]!;
    const options: QualityOption[] = [
      {
        id: `audio-${best.formatId}`,
        tierLabel: "Melhor qualidade",
        subtitle: buildSubtitle([
          audioLabel,
          best.abrKbps ? `${Math.round(best.abrKbps)} kbps` : null,
          formatSizeMb(best.fileSizeBytes),
        ]),
        formatId: best.formatId,
        sizeBytes: best.fileSizeBytes,
        recommended: true,
      },
    ];

    if (audioOnly.length >= 2) {
      const compact = audioOnly[audioOnly.length - 1]!;
      if (compact.formatId !== best.formatId) {
        options.push({
          id: `audio-${compact.formatId}`,
          tierLabel: "Arquivo leve",
          subtitle: buildSubtitle([
            audioLabel,
            compact.abrKbps ? `${Math.round(compact.abrKbps)} kbps` : null,
            formatSizeMb(compact.fileSizeBytes),
          ]),
          formatId: compact.formatId,
          sizeBytes: compact.fileSizeBytes,
        });
      }
    }

    return options;
  }

  // Modo Vídeo: deduplica por resolução (altura), priorizando MP4 e tamanho conhecido
  const videoFormats = cleanFormats.filter((fmt) => fmt.hasVideo);
  const byHeight = new Map<number, MediaFormat>();

  for (const fmt of videoFormats) {
    const height = extractHeight(fmt.resolution, fmt.label);
    if (height <= 0) {
      continue;
    }
    const existing = byHeight.get(height);
    if (!existing) {
      byHeight.set(height, fmt);
      continue;
    }

    const fmtIsMp4 = fmt.ext.toLowerCase() === "mp4";
    const existingIsMp4 = existing.ext.toLowerCase() === "mp4";
    const fmtHasSize = (fmt.fileSizeBytes ?? 0) > 0;
    const existingHasSize = (existing.fileSizeBytes ?? 0) > 0;

    if ((fmtIsMp4 && !existingIsMp4) || (fmtIsMp4 === existingIsMp4 && fmtHasSize && !existingHasSize)) {
      byHeight.set(height, fmt);
    }
  }

  // Hermes não suporta ES2023 Array#toSorted() em produção
  // oxlint-disable-next-line unicorn/no-array-sort
  const sortedHeights = [...byHeight.keys()].sort((a, b) => b - a);
  if (sortedHeights.length === 0) {
    return [
      {
        id: "video-auto",
        tierLabel: "Melhor qualidade",
        subtitle: "MP4 automático",
        recommended: true,
      },
    ];
  }

  return sortedHeights.map((height, index) => {
    const fmt = byHeight.get(height)!;
    const fpsSuffix =
      fmt.fps && fmt.fps >= 48 ? `${Math.round(fmt.fps)}` : "";
    const resTag = `${height}p${fpsSuffix}`;
    let tierLabel = resTag;
    let recommended = false;

    if (index === 0 && height >= 1080) {
      tierLabel = `Máxima (${resTag})`;
      recommended = !sortedHeights.includes(1080) || height === 1080;
    } else if (height === 1080) {
      tierLabel = `Ótima (${resTag})`;
      recommended = true;
    } else if (height === 720) {
      tierLabel = `Boa (${resTag})`;
      recommended = !sortedHeights.includes(1080);
    } else if (height <= 480) {
      tierLabel = `Leve (${resTag})`;
    }

    if (index === 0 && !sortedHeights.includes(1080) && !sortedHeights.includes(720)) {
      recommended = true;
    }

    return {
      id: `video-${height}`,
      tierLabel,
      subtitle: buildSubtitle(["MP4", formatSizeMb(fmt.fileSizeBytes)]),
      formatId: fmt.formatId,
      sizeBytes: fmt.fileSizeBytes,
      recommended,
    };
  });
}

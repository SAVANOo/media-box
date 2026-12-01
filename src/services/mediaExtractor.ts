import { ZodError } from "zod";
import {
  DownloadModeSchema,
  DownloadProgressSchema,
  DownloadResultSchema,
  MediaInfoSchema,
  YtDlpUpdateResultSchema,
  type DownloadMediaParams,
  type DownloadMode,
  type DownloadProgress,
  type DownloadResult,
  type MediaExtractorProvider,
  type MediaInfo,
  type YtDlpUpdateResult,
} from "../domain/mediaTypes.ts";
import { validateMediaUrl } from "../domain/urlValidator.ts";
import { appLogger, type AppLogger } from "../observability/logger.ts";
import type { MediaCacheRepository } from "../storage/mediaCache.ts";
import {
  platformCircuitBreaker,
  type PlatformCircuitBreaker,
} from "./circuitBreaker.ts";

const SAFE_FORMAT_ID_REGEX = /^[a-zA-Z0-9._+-]{1,64}$/;

export interface YtDlpOptions {
  url: string;
  mode: DownloadMode;
  format: string;
  extractAudio: boolean;
  audioFormat?: "m4a" | "mp3";
  mergeOutputFormat?: "mp4";
  noPlaylist: boolean;
  noWarnings: boolean;
}

export interface NativeMediaBoxYtDlpModule {
  getMediaInfo(url: string): Promise<unknown>;
  downloadMedia(
    options: YtDlpOptions & {
      outputDir?: string;
      title?: string;
      downloadSections?: string;
    }
  ): Promise<unknown>;
  updateYtDlp(): Promise<unknown>;
  cancelActiveDownload?: () => Promise<boolean>;
}

export interface NativeEventEmitterLike {
  addListener(
    eventType: string,
    listener: (event: unknown) => void
  ): { remove(): void };
}

export class MediaExtractorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaExtractorError";
  }
}

/**
 * Monta as opções sanitizadas do yt-dlp para extração de vídeo ou áudio.
 */
export function buildYtDlpOptions(
  url: string,
  mode: DownloadMode,
  formatId?: string,
  audioFormat: "m4a" | "mp3" = "m4a"
): YtDlpOptions {
  const urlCheck = validateMediaUrl(url);
  if (!urlCheck.ok) {
    throw new MediaExtractorError(urlCheck.error);
  }

  const parsedMode = DownloadModeSchema.safeParse(mode);
  if (!parsedMode.success) {
    throw new MediaExtractorError("Modo de download inválido. Escolha vídeo ou áudio.");
  }

  let sanitizedFormatId: string | undefined;
  if (formatId !== undefined && formatId.trim().length > 0) {
    const trimmedFormat = formatId.trim();
    if (!SAFE_FORMAT_ID_REGEX.test(trimmedFormat)) {
      throw new MediaExtractorError("Identificador de formato inválido.");
    }
    sanitizedFormatId = trimmedFormat;
  }

  if (parsedMode.data === "audio") {
    return {
      url: urlCheck.url,
      mode: "audio",
      format: sanitizedFormatId ?? "bestaudio/best",
      extractAudio: true,
      audioFormat,
      noPlaylist: true,
      noWarnings: true,
    };
  }

  return {
    url: urlCheck.url,
    mode: "video",
    format: sanitizedFormatId
      ? `${sanitizedFormatId}+bestaudio[ext=m4a]/${sanitizedFormatId}+bestaudio/${sanitizedFormatId}/best`
      : "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
    extractAudio: false,
    mergeOutputFormat: "mp4",
    noPlaylist: true,
    noWarnings: true,
  };
}

/**
 * Converte erros técnicos em mensagens amigáveis em PT-BR sem vazar stack trace ou caminhos internos (Rule 4.6).
 */
export function mapExtractorError(error: unknown): string {
  if (error instanceof MediaExtractorError) {
    return error.message;
  }

  if (error instanceof ZodError) {
    return "Os dados retornados pelo extrator estão em formato inesperado. Tente novamente.";
  }

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const normalized = rawMessage.toLowerCase();

  if (
    normalized.includes("network") ||
    normalized.includes("timeout") ||
    normalized.includes("timed out") ||
    normalized.includes("unable to resolve") ||
    normalized.includes("enotfound") ||
    normalized.includes("econnrefused")
  ) {
    return "Sem conexão com a internet ou o servidor demorou para responder. Tente novamente.";
  }

  if (
    normalized.includes("private") ||
    normalized.includes("unavailable") ||
    normalized.includes("removed") ||
    normalized.includes("deleted") ||
    normalized.includes("not found") ||
    normalized.includes("copyright") ||
    normalized.includes("geo")
  ) {
    return "Este conteúdo está indisponível, privado ou foi removido da plataforma.";
  }

  if (
    normalized.includes("sign in") ||
    normalized.includes("login") ||
    normalized.includes("age") ||
    normalized.includes("cookies") ||
    normalized.includes("403") ||
    normalized.includes("401")
  ) {
    return "Este conteúdo exige login ou confirmação de idade e não pode ser baixado.";
  }

  if (
    normalized.includes("permission") ||
    normalized.includes("enospc") ||
    normalized.includes("eacces") ||
    normalized.includes("storage")
  ) {
    return "Sem permissão ou espaço insuficiente no armazenamento do dispositivo.";
  }

  if (normalized.includes("native_module_unavailable")) {
    return "O motor de download nativo não está disponível nesta compilação.";
  }

  return "Não foi possível processar este link agora. Tente novamente em instantes.";
}

async function loadReactNativeBridge(): Promise<{
  nativeModule: NativeMediaBoxYtDlpModule;
  eventEmitter?: NativeEventEmitterLike;
}> {
  const rn = await import("react-native");
  const nativeModule = rn.NativeModules?.MediaBoxYtDlp as
    | NativeMediaBoxYtDlpModule
    | undefined;

  if (!nativeModule) {
    throw new MediaExtractorError(
      "O motor de download nativo não está disponível nesta compilação."
    );
  }

  const eventEmitter = rn.NativeEventEmitter
    ? (new rn.NativeEventEmitter(
        rn.NativeModules.MediaBoxYtDlp
      ) as unknown as NativeEventEmitterLike)
    : undefined;

  return { nativeModule, eventEmitter };
}

export interface NativeMediaExtractorDeps {
  circuitBreaker?: PlatformCircuitBreaker;
  logger?: AppLogger;
  persistentCache?: MediaCacheRepository;
}

const CIRCUIT_OPEN_MESSAGE =
  "O serviço desta plataforma está temporariamente indisponível após várias falhas. Tente novamente em instantes.";

/**
 * Wrapper seguro sobre o módulo nativo Android `MediaBoxYtDlp`.
 */
const GET_INFO_TIMEOUT_MS = 25_000;
const DOWNLOAD_TIMEOUT_MS = 300_000;
const UPDATE_TIMEOUT_MS = 30_000;
const INFO_CACHE_TTL_MS = 10 * 60 * 1000;

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new MediaExtractorError(timeoutMessage));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export class NativeMediaExtractor implements MediaExtractorProvider {
  private readonly injectedModule?: NativeMediaBoxYtDlpModule;
  private readonly injectedEmitter?: NativeEventEmitterLike;
  private readonly circuitBreaker: PlatformCircuitBreaker;
  private readonly logger: AppLogger;
  private persistentCache?: MediaCacheRepository;
  private readonly infoCache = new Map<
    string,
    { info: MediaInfo; expiresAt: number }
  >();
  private readonly inFlightGetInfo = new Map<string, Promise<MediaInfo>>();

  constructor(
    nativeModule?: NativeMediaBoxYtDlpModule,
    eventEmitter?: NativeEventEmitterLike,
    deps?: NativeMediaExtractorDeps
  ) {
    this.injectedModule = nativeModule;
    this.injectedEmitter = eventEmitter;
    this.circuitBreaker = deps?.circuitBreaker ?? platformCircuitBreaker;
    this.logger = deps?.logger ?? appLogger;
    this.persistentCache = deps?.persistentCache;
  }

  setPersistentCache(cache: MediaCacheRepository): void {
    this.persistentCache = cache;
  }

  private async getBridge(): Promise<{
    nativeModule: NativeMediaBoxYtDlpModule;
    eventEmitter?: NativeEventEmitterLike;
  }> {
    if (this.injectedModule) {
      return {
        nativeModule: this.injectedModule,
        eventEmitter: this.injectedEmitter,
      };
    }

    return loadReactNativeBridge();
  }

  async getMediaInfo(url: string): Promise<MediaInfo> {
    const urlCheck = validateMediaUrl(url);
    if (!urlCheck.ok) {
      throw new MediaExtractorError(urlCheck.error);
    }

    if (!this.circuitBreaker.canExecute(urlCheck.platform)) {
      this.logger.logError("circuit_breaker_open", {
        platform: urlCheck.platform,
        code: "CIRCUIT_OPEN",
        message: CIRCUIT_OPEN_MESSAGE,
      });
      throw new MediaExtractorError(CIRCUIT_OPEN_MESSAGE);
    }

    const cached = this.infoCache.get(urlCheck.url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.info;
    }

    if (this.persistentCache) {
      const persisted = await this.persistentCache.get(urlCheck.url).catch(() => null);
      if (persisted) {
        this.infoCache.set(urlCheck.url, {
          info: persisted,
          expiresAt: Date.now() + INFO_CACHE_TTL_MS,
        });
        return persisted;
      }
    }

    const inFlight = this.inFlightGetInfo.get(urlCheck.url);
    if (inFlight) {
      return inFlight;
    }

    const requestPromise = (async (): Promise<MediaInfo> => {
      try {
        const { nativeModule } = await this.getBridge();
        const rawInfo = await withTimeout(
          nativeModule.getMediaInfo(urlCheck.url),
          GET_INFO_TIMEOUT_MS,
          "A busca demorou mais que o esperado. Tente novamente."
        );
        const parsed = MediaInfoSchema.parse(rawInfo);
        this.infoCache.set(urlCheck.url, {
          info: parsed,
          expiresAt: Date.now() + INFO_CACHE_TTL_MS,
        });
        if (this.persistentCache) {
          void this.persistentCache.set(urlCheck.url, parsed).catch(() => {});
        }
        this.circuitBreaker.recordSuccess(urlCheck.platform);
        this.logger.logExperience("media_info_loaded", {
          platform: urlCheck.platform,
          action: "getMediaInfo",
          message: "Metadados da mídia carregados com sucesso.",
        });
        return parsed;
      } catch (error) {
        this.circuitBreaker.recordFailure(urlCheck.platform);
        const friendlyMessage = mapExtractorError(error);
        this.logger.logError("media_info_failed", {
          platform: urlCheck.platform,
          code: error instanceof ZodError ? "SCHEMA_ERROR" : "EXTRACTOR_ERROR",
          error,
          message: friendlyMessage,
        });
        throw new MediaExtractorError(friendlyMessage);
      } finally {
        this.inFlightGetInfo.delete(urlCheck.url);
      }
    })();

    this.inFlightGetInfo.set(urlCheck.url, requestPromise);
    return requestPromise;
  }

  async downloadMedia(params: DownloadMediaParams): Promise<DownloadResult> {
    const urlCheck = validateMediaUrl(params.url);
    if (!urlCheck.ok) {
      throw new MediaExtractorError(urlCheck.error);
    }

    const options = buildYtDlpOptions(
      urlCheck.url,
      params.mode,
      params.formatId,
      params.audioFormat
    );

    if (!this.circuitBreaker.canExecute(urlCheck.platform)) {
      this.logger.logError("circuit_breaker_open", {
        platform: urlCheck.platform,
        code: "CIRCUIT_OPEN",
        message: CIRCUIT_OPEN_MESSAGE,
      });
      throw new MediaExtractorError(CIRCUIT_OPEN_MESSAGE);
    }

    let subscription: { remove(): void } | undefined;

    try {
      const { nativeModule, eventEmitter } = await this.getBridge();
      subscription =
        params.onProgress && eventEmitter
          ? eventEmitter.addListener("MediaBoxDownloadProgress", (rawEvent) => {
              const parsed = DownloadProgressSchema.safeParse(rawEvent);
              if (parsed.success) {
                params.onProgress?.(parsed.data as DownloadProgress);
              }
            })
          : undefined;

      const cachedTitle =
        params.title ?? this.infoCache.get(urlCheck.url)?.info.title;

      const rawResult = await withTimeout(
        nativeModule.downloadMedia({
          ...options,
          ...(params.outputDir ? { outputDir: params.outputDir } : {}),
          ...(cachedTitle ? { title: cachedTitle } : {}),
          ...(params.downloadSections?.trim()
            ? { downloadSections: params.downloadSections.trim() }
            : {}),
        }),
        DOWNLOAD_TIMEOUT_MS,
        "O download demorou mais que o limite esperado. Tente novamente."
      );
      const parsed = DownloadResultSchema.parse(rawResult);
      this.circuitBreaker.recordSuccess(urlCheck.platform);
      this.logger.logExperience("download_completed", {
        platform: urlCheck.platform,
        action: `downloadMedia:${options.mode}`,
        message: "Download concluído com sucesso.",
      });
      return parsed;
    } catch (error) {
      this.circuitBreaker.recordFailure(urlCheck.platform);
      const friendlyMessage = mapExtractorError(error);
      this.logger.logError("download_failed", {
        platform: urlCheck.platform,
        code: error instanceof ZodError ? "SCHEMA_ERROR" : "DOWNLOAD_ERROR",
        error,
        message: friendlyMessage,
      });
      throw new MediaExtractorError(friendlyMessage);
    } finally {
      subscription?.remove();
    }
  }

  async updateYtDlp(): Promise<YtDlpUpdateResult> {
    try {
      const { nativeModule } = await this.getBridge();
      const rawUpdate = await withTimeout(
        nativeModule.updateYtDlp(),
        UPDATE_TIMEOUT_MS,
        "A atualização do extrator demorou mais que o esperado. Tente novamente."
      );
      return YtDlpUpdateResultSchema.parse(rawUpdate);
    } catch (error) {
      throw new MediaExtractorError(mapExtractorError(error));
    }
  }

  async cancelActiveDownload(): Promise<boolean> {
    try {
      const { nativeModule } = await this.getBridge();
      if (!nativeModule.cancelActiveDownload) {
        return false;
      }
      const cancelled = await nativeModule.cancelActiveDownload();
      if (cancelled) {
        this.logger.logExperience("download_cancelled", {
          action: "cancelActiveDownload",
          message: "Download cancelado pelo usuário.",
        });
      }
      return cancelled;
    } catch {
      return false;
    }
  }
}

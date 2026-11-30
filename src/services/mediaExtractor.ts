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
  downloadMedia(options: YtDlpOptions & { outputDir?: string }): Promise<unknown>;
  updateYtDlp(): Promise<unknown>;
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
  formatId?: string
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
      audioFormat: "m4a",
      noPlaylist: true,
      noWarnings: true,
    };
  }

  return {
    url: urlCheck.url,
    mode: "video",
    format:
      sanitizedFormatId ??
      "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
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

/**
 * Wrapper seguro sobre o módulo nativo Android `MediaBoxYtDlp`.
 */
export class NativeMediaExtractor implements MediaExtractorProvider {
  private readonly injectedModule?: NativeMediaBoxYtDlpModule;
  private readonly injectedEmitter?: NativeEventEmitterLike;

  constructor(
    nativeModule?: NativeMediaBoxYtDlpModule,
    eventEmitter?: NativeEventEmitterLike
  ) {
    this.injectedModule = nativeModule;
    this.injectedEmitter = eventEmitter;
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

    try {
      const { nativeModule } = await this.getBridge();
      const rawInfo = await nativeModule.getMediaInfo(urlCheck.url);
      return MediaInfoSchema.parse(rawInfo);
    } catch (error) {
      throw new MediaExtractorError(mapExtractorError(error));
    }
  }

  async downloadMedia(params: DownloadMediaParams): Promise<DownloadResult> {
    const options = buildYtDlpOptions(params.url, params.mode, params.formatId);

    const { nativeModule, eventEmitter } = await this.getBridge();
    const subscription =
      params.onProgress && eventEmitter
        ? eventEmitter.addListener("MediaBoxDownloadProgress", (rawEvent) => {
            const parsed = DownloadProgressSchema.safeParse(rawEvent);
            if (parsed.success) {
              params.onProgress?.(parsed.data as DownloadProgress);
            }
          })
        : undefined;

    try {
      const rawResult = await nativeModule.downloadMedia({
        ...options,
        ...(params.outputDir ? { outputDir: params.outputDir } : {}),
      });
      return DownloadResultSchema.parse(rawResult);
    } catch (error) {
      throw new MediaExtractorError(mapExtractorError(error));
    } finally {
      subscription?.remove();
    }
  }

  async updateYtDlp(): Promise<YtDlpUpdateResult> {
    try {
      const { nativeModule } = await this.getBridge();
      const rawUpdate = await nativeModule.updateYtDlp();
      return YtDlpUpdateResultSchema.parse(rawUpdate);
    } catch (error) {
      throw new MediaExtractorError(mapExtractorError(error));
    }
  }
}

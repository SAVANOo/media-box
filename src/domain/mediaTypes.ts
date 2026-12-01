import { z } from "zod";

export const MediaPlatformSchema = z.enum(["tiktok", "twitter", "youtube", "instagram"]);
export type MediaPlatform = z.infer<typeof MediaPlatformSchema>;

export const DownloadModeSchema = z.enum(["video", "audio"]);
export type DownloadMode = z.infer<typeof DownloadModeSchema>;

export const MediaFormatSchema = z.strictObject({
  formatId: z.string().min(1),
  ext: z.string().min(1),
  label: z.string().min(1),
  resolution: z.string().nullable().optional(),
  fps: z.number().finite().nonnegative().nullable().optional(),
  fileSizeBytes: z.number().finite().nonnegative().nullable().optional(),
  hasVideo: z.boolean(),
  hasAudio: z.boolean(),
  abrKbps: z.number().finite().nonnegative().nullable().optional(),
});
export type MediaFormat = z.infer<typeof MediaFormatSchema>;

export const MediaInfoSchema = z.strictObject({
  id: z.string().min(1),
  url: z.string().url(),
  platform: MediaPlatformSchema,
  title: z.string().min(1),
  author: z.string().nullable().optional(),
  durationSeconds: z.number().finite().nonnegative().nullable().optional(),
  thumbnailUrl: z.string().url().nullable().optional(),
  formats: z.array(MediaFormatSchema),
});
export type MediaInfo = z.infer<typeof MediaInfoSchema>;

export const DownloadProgressSchema = z.strictObject({
  progress: z.number().finite().min(0).max(100),
  etaSeconds: z.number().finite().nonnegative().nullable().optional(),
  speedText: z.string().nullable().optional(),
  status: z.enum(["preparing", "downloading", "muxing", "completed"]),
});
export type DownloadProgress = z.infer<typeof DownloadProgressSchema>;

export const DownloadResultSchema = z.strictObject({
  filePath: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  mode: DownloadModeSchema,
  fileSizeBytes: z.number().finite().nonnegative().nullable().optional(),
  title: z.string().min(1),
  thumbnailUrl: z.string().url().nullable().optional(),
});
export type DownloadResult = z.infer<typeof DownloadResultSchema>;

export const YtDlpUpdateResultSchema = z.strictObject({
  updated: z.boolean(),
  version: z.string().min(1),
  message: z.string().min(1),
});
export type YtDlpUpdateResult = z.infer<typeof YtDlpUpdateResultSchema>;

export interface DownloadMediaParams {
  url: string;
  mode: DownloadMode;
  formatId?: string;
  audioFormat?: "m4a" | "mp3";
  downloadSections?: string;
  title?: string;
  outputDir?: string;
  onProgress?: (progress: DownloadProgress) => void;
}

export interface MediaExtractorProvider {
  getMediaInfo(url: string): Promise<MediaInfo>;
  downloadMedia(params: DownloadMediaParams): Promise<DownloadResult>;
  updateYtDlp(): Promise<YtDlpUpdateResult>;
}

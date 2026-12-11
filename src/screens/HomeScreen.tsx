import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { AnimatedBrandLogo } from "../components/AnimatedBrandLogo.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { SeasonalHeaderAccent } from "../components/SeasonalAccent.tsx";
import { SkeletonCard } from "../components/SkeletonCard.tsx";
import {
  buildQualityOptions,
  type QualityOption,
} from "../domain/formatPresets.ts";
import type {
  DownloadMode,
  DownloadProgress,
  MediaInfo,
} from "../domain/mediaTypes.ts";
import { validateMediaUrl } from "../domain/urlValidator.ts";
import { useShareIntent } from "../hooks/useShareIntent.ts";
import {
  NativeMediaExtractor,
  mapExtractorError,
} from "../services/mediaExtractor.ts";
import type {
  DownloadRecord,
  HistoryRepository,
} from "../storage/historyDb.ts";
import { saveMediaToDeviceLibrary } from "../storage/mediaStorage.ts";
import { colors, fonts, radii, spacing, tabularNums } from "../theme/tokens.ts";
import {
  formatDownloadProgress,
  validateDownloadSections,
} from "../utils/progressFormatter.ts";
import { getActiveSeason } from "../utils/seasonal.ts";

const PLATFORM_LABELS: Record<string, string> = {
  tiktok: "TikTok",
  twitter: "Twitter / X",
  youtube: "YouTube",
  instagram: "Instagram",
};

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds <= 0) {
    return "";
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatFileSize(bytes: number | null | undefined): string | null {
  if (bytes === null || bytes === undefined || bytes <= 0) {
    return null;
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `~${(mb / 1024).toFixed(1).replace(".", ",")} GB`;
  }
  return `~${(mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)).replace(".", ",")} MB`;
}

interface QueuedDownloadRequest {
  url: string;
  mode: DownloadMode;
  audioFormat: "m4a" | "mp3";
  downloadSections?: string;
}

export interface RetryDownloadRequest {
  record: DownloadRecord;
  nonce: number;
}

interface HomeScreenProps {
  extractor?: NativeMediaExtractor;
  historyRepo?: HistoryRepository | null;
  onHistoryUpdated?: () => Promise<void>;
  onDownloadingChange?: (downloading: boolean) => void;
  onShareFile?: (fileUri: string, mode?: DownloadMode) => Promise<void>;
  onGoToDownloads?: () => void;
  retryRequest?: RetryDownloadRequest | null;
  onRetryHandled?: () => void;
}

export function HomeScreen({
  extractor: externalExtractor,
  historyRepo = null,
  onHistoryUpdated,
  onDownloadingChange,
  onShareFile,
  onGoToDownloads,
  retryRequest = null,
  onRetryHandled,
}: HomeScreenProps) {
  const defaultExtractor = useMemo(() => new NativeMediaExtractor(), []);
  const extractor = externalExtractor ?? defaultExtractor;

  const urlInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const latestUrlInputRef = useRef("");
  const cancelRequestedRef = useRef(false);

  const [urlInput, setUrlInput] = useState("");
  const [urlFocused, setUrlFocused] = useState(false);
  const [trimFocused, setTrimFocused] = useState(false);
  const [mode, setMode] = useState<DownloadMode>("video");
  const [audioFormat, setAudioFormat] = useState<"m4a" | "mp3">("m4a");
  const [showSectionInput, setShowSectionInput] = useState(false);
  const [downloadSections, setDownloadSections] = useState("");
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [selectedFormatId, setSelectedFormatId] = useState<string | undefined>(
    undefined
  );
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const progressAnim = useRef(new Animated.Value(0)).current;

  const [completedModal, setCompletedModal] = useState<{
    title: string;
    savedUri: string;
    albumName: string;
    thumbnailUrl: string | null;
    mode: DownloadMode;
    modeLabel: string;
    fileSizeBytes: number | null;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clipboardBanner, setClipboardBanner] = useState<{
    url: string;
    platform: string;
  } | null>(null);
  const [showAllQualities, setShowAllQualities] = useState(false);
  const [queuedDownloads, setQueuedDownloads] = useState<
    QueuedDownloadRequest[]
  >([]);

  useEffect(() => {
    latestUrlInputRef.current = urlInput;
  }, [urlInput]);

  useEffect(() => {
    setThumbFailed(false);
  }, [mediaInfo?.thumbnailUrl]);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => setReduceMotion(enabled)
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!downloading || !progress) {
      progressAnim.setValue(0);
      return;
    }
    const ratio = Math.min(1, Math.max(0.04, progress.progress / 100));
    if (reduceMotion) {
      progressAnim.setValue(ratio);
      return;
    }
    Animated.timing(progressAnim, {
      toValue: ratio,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [downloading, progress, progressAnim, reduceMotion]);

  const updateDownloading = useCallback(
    (value: boolean) => {
      setDownloading(value);
      onDownloadingChange?.(value);
    },
    [onDownloadingChange]
  );

  const handleFetchInfo = useCallback(
    async (rawUrl?: string) => {
      Keyboard.dismiss();
      const targetUrl = rawUrl ?? urlInput;
      setErrorMessage(null);
      setCompletedModal(null);

      const validation = validateMediaUrl(targetUrl);
      if (!validation.ok) {
        setErrorMessage(validation.error);
        return;
      }

      setUrlInput(validation.url);
      setLoadingInfo(true);
      setMediaInfo(null);
      setSelectedFormatId(undefined);

      try {
        const info = await extractor.getMediaInfo(validation.url);
        setMediaInfo(info);
        const options = buildQualityOptions(info.formats, mode, audioFormat);
        const preferred = options.find((o) => o.recommended) ?? options[0];
        setSelectedFormatId(preferred?.formatId);
      } catch (error) {
        setErrorMessage(mapExtractorError(error));
      } finally {
        setLoadingInfo(false);
      }
    },
    [audioFormat, extractor, mode, urlInput]
  );

  const handleSharedUrl = useCallback(
    (sharedUrl: string) => {
      setUrlInput(sharedUrl);
      void handleFetchInfo(sharedUrl);
    },
    [handleFetchInfo]
  );

  useShareIntent(handleSharedUrl);

  // Lê clipboard apenas no mount e quando o app volta ao primeiro plano
  useEffect(() => {
    let active = true;
    async function checkClipboardBanner() {
      try {
        const text = await Clipboard.getStringAsync();
        if (!active || !text) {
          return;
        }
        const check = validateMediaUrl(text);
        if (check.ok && check.url !== latestUrlInputRef.current.trim()) {
          setClipboardBanner({ url: check.url, platform: check.platform });
        } else if (!check.ok) {
          setClipboardBanner(null);
        }
      } catch {
        // Ignora erro silencioso ao ler clipboard
      }
    }
    void checkClipboardBanner();
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void checkClipboardBanner();
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const handlePasteClipboard = useCallback(async () => {
    Keyboard.dismiss();
    setErrorMessage(null);
    setClipboardBanner(null);
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        setErrorMessage("A área de transferência está vazia.");
        return;
      }
      setUrlInput(text.trim());
    } catch {
      setErrorMessage("Não foi possível ler a área de transferência.");
    }
  }, []);

  const handleCancelDownload = useCallback(() => {
    cancelRequestedRef.current = true;
    updateDownloading(false);
    setProgress(null);
    setErrorMessage("Download cancelado.");
    void extractor.cancelActiveDownload();
  }, [extractor, updateDownloading]);

  const qualityOptions: QualityOption[] = useMemo(() => {
    if (!mediaInfo) {
      return [];
    }
    return buildQualityOptions(mediaInfo.formats, mode, audioFormat);
  }, [audioFormat, mediaInfo, mode]);

  useEffect(() => {
    if (!mediaInfo) {
      return;
    }
    const stillValid = qualityOptions.some(
      (opt) => opt.formatId === selectedFormatId
    );
    if (!stillValid) {
      const preferred =
        qualityOptions.find((opt) => opt.recommended) ?? qualityOptions[0];
      setSelectedFormatId(preferred?.formatId);
    }
  }, [mediaInfo, qualityOptions, selectedFormatId]);

  const handleDownload = useCallback(
    async (
      retryRecord?: DownloadRecord,
      directMode = false,
      queuedItem?: QueuedDownloadRequest,
      overrideUrl?: string
    ) => {
      Keyboard.dismiss();
      const targetUrl =
        overrideUrl ??
        queuedItem?.url ??
        retryRecord?.url ??
        (directMode ? urlInput : (mediaInfo?.url ?? urlInput));
      const targetMode = queuedItem?.mode ?? retryRecord?.mode ?? mode;
      const targetAudioFormat = queuedItem?.audioFormat ?? audioFormat;

      let validatedSections: string | undefined;
      if (queuedItem) {
        validatedSections = queuedItem.downloadSections;
      } else if (showSectionInput && downloadSections.trim().length > 0) {
        const secCheck = validateDownloadSections(downloadSections);
        if (!secCheck.ok) {
          setErrorMessage(secCheck.error);
          return;
        }
        validatedSections = secCheck.value;
      }

      const validation = validateMediaUrl(targetUrl);
      if (!validation.ok) {
        setErrorMessage(validation.error);
        return;
      }

      if (downloading && !queuedItem && !retryRecord) {
        setQueuedDownloads((prev) => {
          if (prev.length >= 5 || prev.some((q) => q.url === validation.url)) {
            return prev;
          }
          return [
            ...prev,
            {
              url: validation.url,
              mode: targetMode,
              audioFormat: targetAudioFormat,
              downloadSections: validatedSections,
            },
          ];
        });
        return;
      }

      if (directMode) {
        setMediaInfo(null);
        setSelectedFormatId(undefined);
      }

      cancelRequestedRef.current = false;
      setErrorMessage(null);
      setCompletedModal(null);
      updateDownloading(true);
      setProgress({
        progress: 0,
        etaSeconds: null,
        speedText: null,
        status: "downloading",
      });

      const activeOption = directMode
        ? undefined
        : qualityOptions.find((opt) => opt.formatId === selectedFormatId);

      let recordId = retryRecord?.id;
      if (historyRepo) {
        try {
          if (recordId === undefined) {
            const created = await historyRepo.recordDownload({
              url: validation.url,
              platform:
                (!directMode ? mediaInfo?.platform : undefined) ??
                validation.platform,
              title: (!directMode ? mediaInfo?.title : undefined) ?? "Mídia",
              mode: targetMode,
              qualityLabel: directMode
                ? "Melhor qualidade (direto)"
                : (activeOption?.tierLabel ?? null),
              thumbnailUrl: !directMode ? (mediaInfo?.thumbnailUrl ?? null) : null,
              durationSeconds: !directMode
                ? (mediaInfo?.durationSeconds ?? null)
                : null,
              status: "downloading",
            });
            recordId = created.id;
          } else {
            await historyRepo.updateStatus(recordId, "downloading");
          }
          await onHistoryUpdated?.();
        } catch {
          // Segue o download mesmo se o histórico falhar
        }
      }

      try {
        const result = await extractor.downloadMedia({
          url: validation.url,
          mode: targetMode,
          formatId: retryRecord || directMode ? undefined : selectedFormatId,
          audioFormat: targetMode === "audio" ? targetAudioFormat : undefined,
          downloadSections: validatedSections,
          onProgress: (prog: DownloadProgress) => {
            if (!cancelRequestedRef.current) {
              setProgress(prog);
            }
          },
        });

        if (cancelRequestedRef.current) {
          return;
        }

        const saved = await saveMediaToDeviceLibrary(
          result.filePath,
          result.mode
        );

        if (historyRepo && recordId !== undefined) {
          await historyRepo.updateStatus(recordId, "completed", {
            fileUri: saved.savedUri,
            errorMessage: null,
            title: result.title,
            thumbnailUrl: result.thumbnailUrl ?? undefined,
          });
          await onHistoryUpdated?.();
        }

        setCompletedModal({
          title: result.title,
          savedUri: saved.savedUri,
          albumName: saved.albumName,
          thumbnailUrl: result.thumbnailUrl ?? mediaInfo?.thumbnailUrl ?? null,
          mode: result.mode,
          modeLabel: result.mode === "audio" ? "Áudio" : "Vídeo",
          fileSizeBytes: result.fileSizeBytes ?? null,
        });
      } catch (error) {
        if (cancelRequestedRef.current) {
          setErrorMessage("Download cancelado.");
          if (historyRepo && recordId !== undefined) {
            try {
              await historyRepo.updateStatus(recordId, "failed", {
                errorMessage: "Download cancelado pelo usuário.",
              });
              await onHistoryUpdated?.();
            } catch {
              // Ignora
            }
          }
          return;
        }
        const friendlyError = mapExtractorError(error);
        setErrorMessage(friendlyError);
        if (historyRepo && recordId !== undefined) {
          try {
            await historyRepo.updateStatus(recordId, "failed", {
              errorMessage: friendlyError,
            });
            await onHistoryUpdated?.();
          } catch {
            // Ignora falha secundária de SQLite
          }
        }
      } finally {
        updateDownloading(false);
        setProgress(null);
      }
    },
    [
      audioFormat,
      downloadSections,
      downloading,
      extractor,
      historyRepo,
      mediaInfo,
      mode,
      onHistoryUpdated,
      qualityOptions,
      selectedFormatId,
      showSectionInput,
      updateDownloading,
      urlInput,
    ]
  );

  useEffect(() => {
    if (!retryRequest) {
      return;
    }
    const targetRecord = retryRequest.record;
    setUrlInput(targetRecord.url);
    setMode(targetRecord.mode);
    onRetryHandled?.();
    void handleDownload(targetRecord);
  }, [retryRequest, handleDownload, onRetryHandled]);

  useEffect(() => {
    if (!downloading && queuedDownloads.length > 0) {
      const [nextItem, ...rest] = queuedDownloads;
      if (nextItem) {
        setQueuedDownloads(rest);
        void handleDownload(undefined, true, nextItem);
      }
    }
  }, [downloading, handleDownload, queuedDownloads]);

  const progressScaleTranslate =
    trackWidth > 0
      ? progressAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [-trackWidth / 2, 0],
        })
      : 0;

  const formattedProgressText = progress
    ? formatDownloadProgress(progress)
    : null;
  const directPct = progress
    ? Math.round(Math.min(100, Math.max(0, progress.progress)))
    : 0;

  const completedSizeLabel = completedModal
    ? formatFileSize(completedModal.fileSizeBytes)
    : null;
  const activeSeason = getActiveSeason();

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <AnimatedBrandLogo
            active={loadingInfo || downloading}
            size={46}
            showSeasonal={activeSeason !== null}
            season={activeSeason}
          />
          <View style={styles.flex}>
            <Text style={styles.title}>Media Box</Text>
          </View>
          {activeSeason ? <SeasonalHeaderAccent season={activeSeason} /> : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Cole o link do vídeo</Text>
          <View style={styles.inputRow}>
            <TextInput
              ref={urlInputRef}
              style={[
                styles.input,
                styles.flex,
                { minWidth: 0 },
                urlFocused && styles.inputFocused,
              ]}
              placeholder="URL do YouTube, TikTok, Instagram ou X/Twitter"
              placeholderTextColor={colors.muted}
              value={urlInput}
              onChangeText={setUrlInput}
              onFocus={() => setUrlFocused(true)}
              onBlur={() => setUrlFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="search"
              onSubmitEditing={() => void handleFetchInfo()}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Colar link da área de transferência"
              hitSlop={4}
              onPress={() => void handlePasteClipboard()}
              style={({ pressed }) => [
                styles.iconActionBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="clipboard-outline" size={18} color={colors.text} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar campo de link"
              hitSlop={4}
              onPress={() => {
                Keyboard.dismiss();
                urlInputRef.current?.clear();
                setUrlInput("");
                setMediaInfo(null);
                setSelectedFormatId(undefined);
                setErrorMessage(null);
                setCompletedModal(null);
              }}
              style={({ pressed }) => [
                styles.iconActionBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          {clipboardBanner ? (
            <View style={styles.clipboardCard}>
              <View style={styles.clipboardHeader}>
                <View style={styles.flex}>
                  <Text style={styles.clipboardTitle} numberOfLines={1}>
                    Link do{" "}
                    {PLATFORM_LABELS[clipboardBanner.platform] ??
                      clipboardBanner.platform}{" "}
                    detectado
                  </Text>
                  <Text style={styles.clipboardUrl} numberOfLines={1}>
                    {clipboardBanner.url}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dispensar link detectado"
                  onPress={() => setClipboardBanner(null)}
                  style={({ pressed }) => [
                    styles.clipboardDismissBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="close"
                    size={18}
                    color={colors.chipActiveText}
                  />
                </Pressable>
              </View>

              <View style={styles.clipboardActionsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Baixar agora link detectado"
                  onPress={() => {
                    const detectedUrl = clipboardBanner.url;
                    setUrlInput(detectedUrl);
                    setClipboardBanner(null);
                    void handleDownload(undefined, true, undefined, detectedUrl);
                  }}
                  style={({ pressed }) => [
                    styles.clipboardPrimaryBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="flash-outline"
                    size={15}
                    color={colors.primaryText}
                  />
                  <Text style={styles.clipboardPrimaryText}>Baixar agora</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Escolher qualidade do link detectado"
                  onPress={() => {
                    const detectedUrl = clipboardBanner.url;
                    setUrlInput(detectedUrl);
                    setClipboardBanner(null);
                    void handleFetchInfo(detectedUrl);
                  }}
                  style={({ pressed }) => [
                    styles.clipboardSecondaryBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.clipboardSecondaryText}>Escolher</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.modeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Selecionar formato vídeo MP4"
              onPress={() => {
                setMode("video");
                setSelectedFormatId(undefined);
              }}
              style={({ pressed }) => [
                styles.modeChip,
                mode === "video" && styles.modeChipActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  mode === "video" && styles.modeChipTextActive,
                ]}
              >
                Vídeo (MP4)
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Selecionar formato áudio M4A ou MP3"
              onPress={() => {
                setMode("audio");
                setSelectedFormatId(undefined);
              }}
              style={({ pressed }) => [
                styles.modeChip,
                mode === "audio" && styles.modeChipActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.modeChipText,
                  mode === "audio" && styles.modeChipTextActive,
                ]}
              >
                Áudio (M4A/MP3)
              </Text>
            </Pressable>
          </View>

          {mode === "audio" ? (
            <View style={styles.subOptionsRow}>
              {(["m4a", "mp3"] as const).map((fmt) => {
                const active = audioFormat === fmt;
                return (
                  <Pressable
                    key={fmt}
                    accessibilityRole="button"
                    onPress={() => setAudioFormat(fmt)}
                    style={({ pressed }) => [
                      styles.subOptionChip,
                      active && styles.subOptionChipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.subOptionText,
                        active && styles.subOptionTextActive,
                      ]}
                    >
                      {fmt === "m4a" ? "M4A (original)" : "MP3 (compatível)"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => setShowSectionInput((prev) => !prev)}
            style={({ pressed }) => [
              styles.trimToggleRow,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="cut-outline"
              size={15}
              color={showSectionInput ? colors.primaryOnTint : colors.muted}
            />
            <Text style={styles.trimToggleText}>
              {showSectionInput
                ? "Ocultar corte de trecho"
                : "Cortar trecho (opcional)"}
            </Text>
          </Pressable>

          {showSectionInput ? (
            <TextInput
              style={[styles.trimInput, trimFocused && styles.inputFocused]}
              placeholder="Ex: 00:30-01:15"
              placeholderTextColor={colors.muted}
              value={downloadSections}
              onChangeText={setDownloadSections}
              onFocus={() => setTrimFocused(true)}
              onBlur={() => setTrimFocused(false)}
              autoCapitalize="none"
              autoCorrect={false}
            />
          ) : null}

          <View style={styles.actionButtonsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buscar informações da mídia"
              disabled={loadingInfo || downloading}
              onPress={() => void handleFetchInfo()}
              style={({ pressed }) => [
                styles.primaryBtn,
                styles.flex,
                (loadingInfo || downloading) && styles.btnDisabled,
                pressed && styles.pressed,
              ]}
            >
              {loadingInfo ? (
                <AnimatedBrandLogo variant="inline" size={18} loop />
              ) : (
                <View style={styles.btnContent}>
                  <Ionicons
                    name="search-outline"
                    size={18}
                    color={colors.primaryText}
                  />
                  <Text style={styles.primaryBtnText}>Buscar mídia</Text>
                </View>
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                downloading
                  ? "Adicionar link na fila de download"
                  : "Baixar direto na melhor qualidade"
              }
              onPress={() => void handleDownload(undefined, true)}
              style={({ pressed }) => [
                styles.directBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={downloading ? "add-circle-outline" : "flash-outline"}
                size={18}
                color={colors.primaryOnTint}
              />
              <Text style={styles.directBtnText}>
                {downloading
                  ? "Na fila"
                  : "Direto"}
              </Text>
            </Pressable>
          </View>

          {queuedDownloads.length > 0 ? (
            <View style={styles.queuePill}>
              <Ionicons
                name="layers-outline"
                size={14}
                color={colors.primaryOnTint}
              />
              <Text style={[styles.queuePillText, tabularNums]}>
                Na fila: {queuedDownloads.length}{" "}
                {queuedDownloads.length === 1 ? "download" : "downloads"}
              </Text>
            </View>
          ) : null}

          {!mediaInfo && downloading && progress ? (
            <View style={styles.progressSection}>
              <View style={styles.progressHeaderRow}>
                <Text style={styles.progressDirectLabel}>
                  Baixando no modo direto
                </Text>
                <Text style={[styles.progressPctText, tabularNums]}>
                  {directPct}%
                </Text>
              </View>
              <View
                style={styles.progressTrack}
                onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
              >
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      transform: [
                        { translateX: progressScaleTranslate },
                        { scaleX: progressAnim },
                      ],
                    },
                  ]}
                />
              </View>
              {formattedProgressText ? (
                <Text
                  style={[styles.progressMeta, tabularNums]}
                  numberOfLines={1}
                >
                  {formattedProgressText}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar download em andamento"
                onPress={handleCancelDownload}
                style={({ pressed }) => [
                  styles.cancelBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="stop-circle-outline"
                  size={16}
                  color={colors.dangerText}
                />
                <Text style={styles.cancelBtnText}>Cancelar download</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {!mediaInfo && !loadingInfo && !downloading ? (
          <View style={styles.emptyHintCard}>
            <Ionicons
              name="share-social-outline"
              size={18}
              color={colors.primaryOnTint}
            />
            <Text style={styles.emptyHintText}>
              Dica: você também pode compartilhar um vídeo direto do YouTube,
              TikTok, Instagram ou X para o Media Box.
            </Text>
          </View>
        ) : null}

        {loadingInfo ? <SkeletonCard variant="preview" /> : null}

        {mediaInfo ? (
          <View style={styles.card}>
            <View style={styles.mediaHeader}>
              {mediaInfo.thumbnailUrl && !thumbFailed ? (
                <Image
                  source={{ uri: mediaInfo.thumbnailUrl }}
                  style={styles.thumbnail}
                  onError={() => setThumbFailed(true)}
                />
              ) : (
                <View style={styles.thumbnailFallback}>
                  <Ionicons
                    name="film-outline"
                    size={22}
                    color={colors.primaryOnTint}
                  />
                </View>
              )}
              <View style={styles.flex}>
                <Text style={[styles.badge, tabularNums]}>
                  {PLATFORM_LABELS[mediaInfo.platform] ?? mediaInfo.platform}
                  {mediaInfo.durationSeconds
                    ? ` • ${formatDuration(mediaInfo.durationSeconds)}`
                    : ""}
                </Text>
                <Text style={styles.mediaTitle} numberOfLines={2}>
                  {mediaInfo.title}
                </Text>
              </View>
            </View>

            {qualityOptions.length > 0 ? (
              <View style={styles.qualitySection}>
                <View style={styles.qualityHeaderRow}>
                  <Text style={styles.qualityHeading}>Escolha a qualidade</Text>
                  {qualityOptions.length > 4 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setShowAllQualities((prev) => !prev)}
                      style={({ pressed }) => [
                        styles.toggleQualitiesBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.toggleQualitiesText}>
                        {showAllQualities
                          ? "Mostrar menos"
                          : `Ver todas (${qualityOptions.length})`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <View style={styles.qualityList}>
                  {(showAllQualities
                    ? qualityOptions
                    : qualityOptions.slice(0, 4)
                  ).map((opt) => {
                    const active = selectedFormatId === opt.formatId;
                    return (
                      <Pressable
                        key={opt.id}
                        accessibilityRole="button"
                        onPress={() => setSelectedFormatId(opt.formatId)}
                        style={({ pressed }) => [
                          styles.qualityChip,
                          active && styles.qualityChipActive,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.qualityTitleRow}>
                          <Text
                            style={[
                              styles.qualityChipText,
                              tabularNums,
                              active && styles.qualityChipTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            {opt.tierLabel}
                          </Text>
                          {opt.recommended ? (
                            <Text style={styles.recommendedTag}>Rec</Text>
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.qualitySubText,
                            tabularNums,
                            active && styles.qualityChipTextActive,
                          ]}
                          numberOfLines={1}
                        >
                          {opt.subtitle}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Baixar mídia selecionada"
              disabled={downloading}
              onPress={() => void handleDownload()}
              style={({ pressed }) => [
                styles.primaryBtn,
                downloading && styles.btnDisabled,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.btnContent}>
                <Ionicons
                  name="download-outline"
                  size={18}
                  color={colors.primaryText}
                />
                <Text style={[styles.primaryBtnText, tabularNums]}>
                  {downloading
                    ? `Baixando... ${Math.round(progress?.progress ?? 0)}%`
                    : (() => {
                        const selected = qualityOptions.find(
                          (o) => o.formatId === selectedFormatId
                        );
                        const mb = selected?.sizeBytes
                          ? formatFileSize(selected.sizeBytes)
                          : null;
                        return `Baixar ${mode === "audio" ? "Áudio" : "Vídeo"}${
                          mb ? ` • ${mb}` : ""
                        }`;
                      })()}
                </Text>
              </View>
            </Pressable>

            {downloading && progress ? (
              <View style={styles.progressSection}>
                <View
                  style={styles.progressTrack}
                  onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
                >
                  <Animated.View
                    style={[
                      styles.progressFill,
                      {
                        transform: [
                          { translateX: progressScaleTranslate },
                          { scaleX: progressAnim },
                        ],
                      },
                    ]}
                  />
                </View>
                {formattedProgressText ? (
                  <Text
                    style={[styles.progressMeta, tabularNums]}
                    numberOfLines={1}
                  >
                    {formattedProgressText}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar download em andamento"
                  onPress={handleCancelDownload}
                  style={({ pressed }) => [
                    styles.cancelBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="stop-circle-outline"
                    size={16}
                    color={colors.dangerText}
                  />
                  <Text style={styles.cancelBtnText}>Cancelar download</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={completedModal !== null}
        title="Download concluído"
        preview={
          completedModal
            ? {
                title: completedModal.title,
                subtitle: `Salvo em ${completedModal.albumName}`,
                badge: completedSizeLabel
                  ? `${completedModal.modeLabel} · ${completedSizeLabel}`
                  : completedModal.modeLabel,
                thumbnailUrl: completedModal.thumbnailUrl,
              }
            : undefined
        }
        message="Já está disponível na sua aba Downloads."
        actions={
          completedModal
            ? [
                ...(onShareFile
                  ? [
                      {
                        label: "Abrir / Compartilhar",
                        variant: "primary" as const,
                        onPress: () =>
                          void onShareFile(
                            completedModal.savedUri,
                            completedModal.mode
                          ),
                      },
                    ]
                  : []),
                ...(onGoToDownloads
                  ? [
                      {
                        label: "Ver em Downloads",
                        variant: "default" as const,
                        onPress: onGoToDownloads,
                      },
                    ]
                  : []),
                {
                  label: "Fechar",
                  variant: "default" as const,
                },
              ]
            : []
        }
        onClose={() => setCompletedModal(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.78,
  },
  scrollContent: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 26,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: radii.cardPadding,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  iconActionBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderInput,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBg,
    color: colors.text,
    fontFamily: fonts.mono,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderInput,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
  },
  inputFocused: {
    borderColor: colors.borderFocus,
  },
  clipboardCard: {
    padding: 10,
    borderRadius: radii.preview,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
    gap: spacing.sm,
  },
  clipboardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  clipboardTitle: {
    color: colors.chipActiveText,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  clipboardUrl: {
    color: colors.primaryOnTint,
    fontFamily: fonts.mono,
    fontSize: 11,
    marginTop: 2,
  },
  clipboardDismissBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radii.inner,
    backgroundColor: "rgba(9, 9, 11, 0.35)",
    borderWidth: 1,
    borderColor: "rgba(110, 231, 183, 0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  clipboardActionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  clipboardPrimaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.inner,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  clipboardPrimaryText: {
    color: colors.primaryText,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  clipboardSecondaryBtn: {
    minHeight: 44,
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderInput,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  clipboardSecondaryText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  modeRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  modeChip: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: radii.inner,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderInput,
    alignItems: "center",
    justifyContent: "center",
  },
  modeChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
  },
  modeChipText: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  modeChipTextActive: {
    color: colors.chipActiveText,
  },
  primaryBtn: {
    minHeight: 44,
    backgroundColor: colors.primary,
    borderRadius: radii.inner,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "stretch",
  },
  directBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
  },
  directBtnText: {
    color: colors.chipActiveText,
    fontFamily: fonts.bodyBold,
    fontSize: 14,
  },
  btnContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryBtnText: {
    color: colors.primaryText,
    fontFamily: fonts.bodyBold,
    fontSize: 15,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radii.card,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.dangerText,
    fontFamily: fonts.body,
    fontSize: 14,
  },
  mediaHeader: {
    flexDirection: "row",
    gap: spacing.md,
    alignItems: "center",
  },
  thumbnail: {
    width: 84,
    height: 60,
    borderRadius: radii.thumb,
    backgroundColor: colors.inputBg,
  },
  thumbnailFallback: {
    width: 84,
    height: 60,
    borderRadius: radii.thumb,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    color: colors.primaryOnTint,
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    marginBottom: 4,
  },
  mediaTitle: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
  },
  qualitySection: {
    gap: spacing.sm,
  },
  qualityHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggleQualitiesBtn: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  toggleQualitiesText: {
    color: colors.primaryOnTint,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  qualityTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  recommendedTag: {
    color: colors.primaryOnTint,
    fontFamily: fonts.bodyBold,
    fontSize: 10,
  },
  qualityHeading: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  qualityList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  qualityChip: {
    flexBasis: "48%",
    flexGrow: 1,
    minHeight: 54,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.inner,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderInput,
    justifyContent: "center",
  },
  qualityChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
  },
  qualityChipText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    flexShrink: 1,
  },
  qualityChipTextActive: {
    color: colors.chipActiveText,
  },
  qualitySubText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 11,
    marginTop: 2,
  },
  progressSection: {
    gap: 8,
  },
  progressHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressDirectLabel: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  progressPctText: {
    color: colors.primaryOnTint,
    fontFamily: fonts.bodyBold,
    fontSize: 12,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.inputBg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
  },
  progressFill: {
    width: "100%",
    height: "100%",
    backgroundColor: colors.primary,
  },
  cancelBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerBg,
  },
  cancelBtnText: {
    color: colors.dangerText,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  progressMeta: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 11,
  },
  subOptionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  subOptionChip: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  subOptionChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
  },
  subOptionText: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  subOptionTextActive: {
    color: colors.chipActiveText,
  },
  trimToggleRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingVertical: 6,
  },
  trimToggleText: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  trimInput: {
    minHeight: 44,
    backgroundColor: colors.inputBg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderInput,
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  emptyHintCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  emptyHintText: {
    flex: 1,
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
  },
  queuePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.chipActiveBg,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  queuePillText: {
    color: colors.chipActiveText,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
});

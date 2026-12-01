import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  ActivityIndicator,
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
import { colors, fonts, radii } from "../theme/tokens.ts";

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
  onShareFile?: (fileUri: string) => Promise<void>;
  retryRequest?: RetryDownloadRequest | null;
}

export function HomeScreen({
  extractor: externalExtractor,
  historyRepo = null,
  onHistoryUpdated,
  onDownloadingChange,
  onShareFile,
  retryRequest = null,
}: HomeScreenProps) {
  const defaultExtractor = useMemo(() => new NativeMediaExtractor(), []);
  const extractor = externalExtractor ?? defaultExtractor;

  const urlInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const cancelRequestedRef = useRef(false);
  const [urlInput, setUrlInput] = useState("");
  const [mode, setMode] = useState<DownloadMode>("video");
  const [audioFormat, setAudioFormat] = useState<"m4a" | "mp3">("m4a");
  const [showSectionInput, setShowSectionInput] = useState(false);
  const [downloadSections, setDownloadSections] = useState("");
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [selectedFormatId, setSelectedFormatId] = useState<string | undefined>(
    undefined
  );
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [completedModal, setCompletedModal] = useState<{
    title: string;
    savedUri: string;
    albumName: string;
    thumbnailUrl: string | null;
    modeLabel: string;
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
        const options = buildQualityOptions(info.formats, mode);
        const preferred = options.find((o) => o.recommended) ?? options[0];
        setSelectedFormatId(preferred?.formatId);
      } catch (error) {
        setErrorMessage(mapExtractorError(error));
      } finally {
        setLoadingInfo(false);
      }
    },
    [extractor, mode, urlInput]
  );

  const handleSharedUrl = useCallback(
    (sharedUrl: string) => {
      setUrlInput(sharedUrl);
      void handleFetchInfo(sharedUrl);
    },
    [handleFetchInfo]
  );

  useShareIntent(handleSharedUrl);

  useEffect(() => {
    let active = true;
    async function checkClipboardBanner() {
      try {
        const text = await Clipboard.getStringAsync();
        if (!active || !text) {
          return;
        }
        const check = validateMediaUrl(text);
        if (check.ok && check.url !== urlInput.trim()) {
          setClipboardBanner({ url: check.url, platform: check.platform });
        } else {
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
  }, [urlInput]);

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
    return buildQualityOptions(mediaInfo.formats, mode);
  }, [mediaInfo, mode]);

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
      queuedItem?: QueuedDownloadRequest
    ) => {
      Keyboard.dismiss();
      const targetUrl =
        queuedItem?.url ??
        retryRecord?.url ??
        (directMode ? urlInput : (mediaInfo?.url ?? urlInput));
      const targetMode = queuedItem?.mode ?? retryRecord?.mode ?? mode;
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
              audioFormat,
              downloadSections: showSectionInput ? downloadSections : undefined,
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
          audioFormat: targetMode === "audio" ? audioFormat : undefined,
          downloadSections: showSectionInput ? downloadSections : undefined,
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
          modeLabel: result.mode === "audio" ? "Áudio" : "Vídeo",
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
    setUrlInput(retryRequest.record.url);
    setMode(retryRequest.record.mode);
    void handleDownload(retryRequest.record);
  }, [retryRequest, handleDownload]);

  useEffect(() => {
    if (!downloading && queuedDownloads.length > 0) {
      const [nextItem, ...rest] = queuedDownloads;
      if (nextItem) {
        setQueuedDownloads(rest);
        void handleDownload(undefined, true, nextItem);
      }
    }
  }, [downloading, handleDownload, queuedDownloads]);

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
          <AnimatedBrandLogo active={loadingInfo || downloading} size={46} />
          <View style={styles.flex}>
            <Text style={styles.title}>Media Box</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Cole o link do vídeo</Text>
          <View style={styles.inputRow}>
            <TextInput
              ref={urlInputRef}
              style={[styles.input, styles.flex, { minWidth: 0 }]}
              placeholder="URL do YouTube, TikTok, Instagram ou X/Twitter"
              placeholderTextColor={colors.muted}
              value={urlInput}
              onChangeText={setUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="search"
              onSubmitEditing={() => void handleFetchInfo()}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Colar link da área de transferência"
              hitSlop={6}
              onPress={() => void handlePasteClipboard()}
              style={styles.iconActionBtn}
            >
              <Ionicons name="copy-outline" size={18} color={colors.text} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar campo de link"
              hitSlop={6}
              onPress={() => {
                Keyboard.dismiss();
                urlInputRef.current?.clear();
                setUrlInput("");
                setMediaInfo(null);
                setSelectedFormatId(undefined);
                setErrorMessage(null);
                setCompletedModal(null);
              }}
              style={styles.iconActionBtn}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          {clipboardBanner ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Colar link detectado da área de transferência"
              onPress={() => {
                setUrlInput(clipboardBanner.url);
                setClipboardBanner(null);
              }}
              style={styles.clipboardBanner}
            >
              <Ionicons
                name="clipboard-outline"
                size={15}
                color={colors.primary}
              />
              <Text style={styles.clipboardBannerText} numberOfLines={1}>
                Link do{" "}
                {PLATFORM_LABELS[clipboardBanner.platform] ??
                  clipboardBanner.platform}{" "}
                detectado — Colar
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.modeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Selecionar formato vídeo MP4"
              onPress={() => {
                setMode("video");
                setSelectedFormatId(undefined);
              }}
              style={[
                styles.modeChip,
                mode === "video" && styles.modeChipActive,
              ]}
            >
              <Ionicons
                name="videocam-outline"
                size={16}
                color={mode === "video" ? colors.chipActiveText : colors.muted}
              />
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
              style={[
                styles.modeChip,
                mode === "audio" && styles.modeChipActive,
              ]}
            >
              <Ionicons
                name="musical-notes-outline"
                size={16}
                color={mode === "audio" ? colors.chipActiveText : colors.muted}
              />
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
                    style={[
                      styles.subOptionChip,
                      active && styles.subOptionChipActive,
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
            style={styles.trimToggleRow}
          >
            <Ionicons
              name="cut-outline"
              size={14}
              color={showSectionInput ? colors.primary : colors.muted}
            />
            <Text style={styles.trimToggleText}>
              {showSectionInput
                ? "Ocultar corte de trecho"
                : "Cortar trecho (opcional)"}
            </Text>
          </Pressable>

          {showSectionInput ? (
            <TextInput
              style={styles.trimInput}
              placeholder="Ex: 00:30-01:15"
              placeholderTextColor={colors.muted}
              value={downloadSections}
              onChangeText={setDownloadSections}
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
              style={[
                styles.primaryBtn,
                styles.flex,
                (loadingInfo || downloading) && styles.btnDisabled,
              ]}
            >
              {loadingInfo ? (
                <ActivityIndicator color={colors.primaryText} />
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
              style={styles.directBtn}
            >
              <Ionicons
                name={downloading ? "add-circle-outline" : "flash-outline"}
                size={18}
                color={colors.primary}
              />
              <Text style={styles.directBtnText}>
                {downloading ? "Na fila" : "Direto"}
              </Text>
            </Pressable>
          </View>

          {queuedDownloads.length > 0 ? (
            <View style={styles.queuePill}>
              <Ionicons
                name="layers-outline"
                size={14}
                color={colors.chipActiveText}
              />
              <Text style={styles.queuePillText}>
                Na fila: {queuedDownloads.length}{" "}
                {queuedDownloads.length === 1 ? "download" : "downloads"}
              </Text>
            </View>
          ) : null}

          {!mediaInfo && downloading && progress ? (
            <View style={styles.progressSection}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, Math.max(4, progress.progress))}%`,
                    },
                  ]}
                />
              </View>
              {progress.speedText ? (
                <Text style={styles.progressMeta} numberOfLines={1}>
                  {progress.speedText}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar download em andamento"
                onPress={handleCancelDownload}
                style={styles.cancelBtn}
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
              color={colors.primary}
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
              {mediaInfo.thumbnailUrl ? (
                <Image
                  source={{ uri: mediaInfo.thumbnailUrl }}
                  style={styles.thumbnail}
                />
              ) : null}
              <View style={styles.flex}>
                <Text style={styles.badge}>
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
                        style={[
                          styles.qualityChip,
                          active && styles.qualityChipActive,
                        ]}
                      >
                        <View style={styles.qualityTitleRow}>
                          <Text
                            style={[
                              styles.qualityChipText,
                              active && styles.qualityChipTextActive,
                            ]}
                          >
                            {opt.tierLabel}
                          </Text>
                          {opt.recommended ? (
                            <Text style={styles.recommendedTag}>Recomendado</Text>
                          ) : null}
                        </View>
                        <Text style={styles.qualitySubText}>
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
              style={[styles.primaryBtn, downloading && styles.btnDisabled]}
            >
              <View style={styles.btnContent}>
                <Ionicons
                  name="download-outline"
                  size={18}
                  color={colors.primaryText}
                />
                <Text style={styles.primaryBtnText}>
                  {downloading
                    ? `Baixando... ${Math.round(progress?.progress ?? 0)}%`
                    : (() => {
                        const selected = qualityOptions.find(
                          (o) => o.formatId === selectedFormatId
                        );
                        const mb =
                          selected?.sizeBytes && selected.sizeBytes > 0
                            ? ` • ~${(selected.sizeBytes / (1024 * 1024)).toFixed(selected.sizeBytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`
                            : "";
                        return `Baixar ${mode === "audio" ? "Áudio" : "Vídeo"}${mb}`;
                      })()}
                </Text>
              </View>
            </Pressable>

            {downloading && progress ? (
              <View style={styles.progressSection}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.min(100, Math.max(4, progress.progress))}%`,
                      },
                    ]}
                  />
                </View>
                {progress.speedText ? (
                  <Text style={styles.progressMeta} numberOfLines={1}>
                    {progress.speedText}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar download em andamento"
                  onPress={handleCancelDownload}
                  style={styles.cancelBtn}
                >
                  <Ionicons
                    name="stop-circle-outline"
                    size={16}
                    color={colors.danger}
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
                badge: completedModal.modeLabel,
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
                          void onShareFile(completedModal.savedUri),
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
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 26,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    marginTop: 2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 16,
    gap: 12,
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
    gap: 8,
  },
  iconActionBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    backgroundColor: colors.inputBg,
    color: colors.text,
    fontFamily: fonts.mono,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13,
  },
  rowGap: {
    flexDirection: "row",
    gap: 10,
  },
  modeRow: {
    flexDirection: "row",
    gap: 10,
  },
  modeChip: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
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
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "stretch",
  },
  directBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: radii.md,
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
  secondaryBtn: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.dangerText,
    fontFamily: fonts.body,
    fontSize: 14,
  },
  successBox: {
    backgroundColor: colors.successBg,
    borderRadius: radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
    gap: 10,
  },
  successText: {
    color: colors.successText,
    fontFamily: fonts.body,
    fontSize: 14,
  },
  shareSavedBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  shareSavedBtnText: {
    color: colors.primaryText,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  mediaHeader: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  thumbnail: {
    width: 84,
    height: 60,
    borderRadius: radii.sm,
    backgroundColor: colors.inputBg,
  },
  badge: {
    color: colors.primary,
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
    gap: 8,
  },
  qualityHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggleQualitiesText: {
    color: colors.primary,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  qualityTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  recommendedTag: {
    color: colors.primary,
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
    gap: 8,
  },
  qualityChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.sm,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  qualityChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
  },
  qualityChipText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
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
    gap: 6,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.inputBg,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: colors.primary,
  },
  cancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.35)",
    backgroundColor: "rgba(239, 68, 68, 0.08)",
  },
  cancelBtnText: {
    color: colors.danger,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  progressMeta: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 11,
  },
  clipboardBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
  },
  clipboardBannerText: {
    flex: 1,
    color: colors.chipActiveText,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  subOptionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  subOptionChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingVertical: 2,
  },
  trimToggleText: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  trimInput: {
    backgroundColor: colors.inputBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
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
    borderRadius: radii.lg,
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

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import { SafeAreaView } from "react-native-safe-area-context";
import type {
  DownloadMode,
  DownloadProgress,
  MediaFormat,
  MediaInfo,
} from "../domain/mediaTypes.ts";
import { validateMediaUrl } from "../domain/urlValidator.ts";
import { useShareIntent } from "../hooks/useShareIntent.ts";
import {
  NativeMediaExtractor,
  mapExtractorError,
} from "../services/mediaExtractor.ts";
import {
  openAppHistoryDb,
  toDownloadDisplayItem,
  type DownloadRecord,
  type HistoryRepository,
} from "../storage/historyDb.ts";
import { saveMediaToDeviceLibrary } from "../storage/mediaStorage.ts";

const PLATFORM_LABELS: Record<string, string> = {
  tiktok: "TikTok",
  twitter: "Twitter / X",
  youtube: "YouTube",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Aguardando",
  downloading: "Baixando",
  completed: "Salvo",
  failed: "Falhou",
};

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds <= 0) {
    return "";
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function HomeScreen() {
  const extractor = useMemo(() => new NativeMediaExtractor(), []);

  const [urlInput, setUrlInput] = useState("");
  const [mode, setMode] = useState<DownloadMode>("video");
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [selectedFormatId, setSelectedFormatId] = useState<string | undefined>(
    undefined
  );
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [updatingYtDlp, setUpdatingYtDlp] = useState(false);

  const [historyRepo, setHistoryRepo] = useState<HistoryRepository | null>(
    null
  );
  const [history, setHistory] = useState<DownloadRecord[]>([]);

  const refreshHistory = useCallback(async (repo: HistoryRepository) => {
    const items = await repo.listDownloads(30);
    setHistory(items);
  }, []);

  useEffect(() => {
    let mounted = true;
    void openAppHistoryDb()
      .then(async (repo) => {
        if (!mounted) {
          return;
        }
        setHistoryRepo(repo);
        await refreshHistory(repo);
      })
      .catch(() => {
        // Falha silenciosa ao abrir histórico offline
      });
    return () => {
      mounted = false;
    };
  }, [refreshHistory]);

  const handleFetchInfo = useCallback(
    async (rawUrl?: string) => {
      const targetUrl = rawUrl ?? urlInput;
      setErrorMessage(null);
      setStatusMessage(null);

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
        const firstMatching = info.formats.find((f: MediaFormat) =>
          mode === "audio" ? !f.hasVideo : f.hasVideo
        );
        setSelectedFormatId(firstMatching?.formatId);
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

  const handlePasteClipboard = useCallback(async () => {
    setErrorMessage(null);
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        setErrorMessage("A área de transferência está vazia.");
        return;
      }
      setUrlInput(text.trim());
      await handleFetchInfo(text);
    } catch {
      setErrorMessage("Não foi possível ler a área de transferência.");
    }
  }, [handleFetchInfo]);

  const availableFormats: MediaFormat[] = useMemo(() => {
    if (!mediaInfo) {
      return [];
    }
    return mediaInfo.formats.filter((f: MediaFormat) =>
      mode === "audio" ? !f.hasVideo : f.hasVideo
    );
  }, [mediaInfo, mode]);

  const handleDownload = useCallback(
    async (retryRecord?: DownloadRecord) => {
      const targetUrl = retryRecord?.url ?? mediaInfo?.url ?? urlInput;
      const targetMode = retryRecord?.mode ?? mode;
      const validation = validateMediaUrl(targetUrl);
      if (!validation.ok) {
        setErrorMessage(validation.error);
        return;
      }

      setErrorMessage(null);
      setStatusMessage(null);
      setDownloading(true);
      setProgress({
        progress: 0,
        etaSeconds: null,
        speedText: null,
        status: "downloading",
      });

      const activeFormat = availableFormats.find(
        (f) => f.formatId === selectedFormatId
      );

      let recordId = retryRecord?.id;
      if (historyRepo) {
        try {
          if (recordId === undefined) {
            const created = await historyRepo.recordDownload({
              url: validation.url,
              platform: mediaInfo?.platform ?? validation.platform,
              title: mediaInfo?.title ?? "Mídia",
              mode: targetMode,
              qualityLabel: activeFormat?.label ?? null,
              status: "downloading",
            });
            recordId = created.id;
          } else {
            await historyRepo.updateStatus(recordId, "downloading");
          }
          await refreshHistory(historyRepo);
        } catch {
          // Segue o download mesmo se o histórico falhar
        }
      }

      try {
        const result = await extractor.downloadMedia({
          url: validation.url,
          mode: targetMode,
          formatId: retryRecord ? undefined : selectedFormatId,
          onProgress: (prog: DownloadProgress) => {
            setProgress(prog);
          },
        });

        const saved = await saveMediaToDeviceLibrary(
          result.filePath,
          result.mode
        );

        if (historyRepo && recordId !== undefined) {
          await historyRepo.updateStatus(recordId, "completed", {
            fileUri: saved.savedUri,
            errorMessage: null,
          });
          await refreshHistory(historyRepo);
        }

        setStatusMessage(
          `Salvo na galeria (${saved.albumName}): ${result.title}`
        );
      } catch (error) {
        const friendlyError = mapExtractorError(error);
        setErrorMessage(friendlyError);
        if (historyRepo && recordId !== undefined) {
          try {
            await historyRepo.updateStatus(recordId, "failed", {
              errorMessage: friendlyError,
            });
            await refreshHistory(historyRepo);
          } catch {
            // Ignora falha secundária de SQLite
          }
        }
      } finally {
        setDownloading(false);
        setProgress(null);
      }
    },
    [
      availableFormats,
      extractor,
      historyRepo,
      mediaInfo,
      mode,
      refreshHistory,
      selectedFormatId,
      urlInput,
    ]
  );

  const handleUpdateExtractor = useCallback(async () => {
    setUpdatingYtDlp(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await extractor.updateYtDlp();
      setStatusMessage(res.message);
    } catch (error) {
      setErrorMessage(mapExtractorError(error));
    } finally {
      setUpdatingYtDlp(false);
    }
  }, [extractor]);

  const handleClearHistory = useCallback(async () => {
    if (!historyRepo) {
      return;
    }
    await historyRepo.clearHistory();
    await refreshHistory(historyRepo);
  }, [historyRepo, refreshHistory]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.title}>Media Box</Text>
            <Text style={styles.subtitle}>
              TikTok, Twitter/X e YouTube — vídeo ou áudio direto no aparelho.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Cole o link do vídeo</Text>
            <TextInput
              style={styles.input}
              placeholder="https://www.tiktok.com/... ou youtube.com/..."
              placeholderTextColor="#64748B"
              value={urlInput}
              onChangeText={setUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="search"
              onSubmitEditing={() => void handleFetchInfo()}
            />

            <View style={styles.rowGap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Colar link da área de transferência"
                onPress={() => void handlePasteClipboard()}
                style={[styles.secondaryBtn, styles.flex]}
              >
                <Text style={styles.secondaryBtnText}>Colar</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Limpar campo de link"
                onPress={() => {
                  setUrlInput("");
                  setMediaInfo(null);
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>Limpar</Text>
              </Pressable>
            </View>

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
                accessibilityLabel="Selecionar formato áudio M4A"
                onPress={() => {
                  setMode("audio");
                  setSelectedFormatId(undefined);
                }}
                style={[
                  styles.modeChip,
                  mode === "audio" && styles.modeChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    mode === "audio" && styles.modeChipTextActive,
                  ]}
                >
                  Áudio (M4A)
                </Text>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buscar informações da mídia"
              disabled={loadingInfo || downloading}
              onPress={() => void handleFetchInfo()}
              style={[
                styles.primaryBtn,
                (loadingInfo || downloading) && styles.btnDisabled,
              ]}
            >
              {loadingInfo ? (
                <ActivityIndicator color="#0F172A" />
              ) : (
                <Text style={styles.primaryBtnText}>Buscar mídia</Text>
              )}
            </Pressable>
          </View>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          {statusMessage ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{statusMessage}</Text>
            </View>
          ) : null}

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

              {availableFormats.length > 0 ? (
                <View style={styles.qualityList}>
                  {availableFormats.slice(0, 5).map((fmt) => {
                    const active = selectedFormatId === fmt.formatId;
                    return (
                      <Pressable
                        key={fmt.formatId}
                        accessibilityRole="button"
                        onPress={() => setSelectedFormatId(fmt.formatId)}
                        style={[
                          styles.qualityChip,
                          active && styles.qualityChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.qualityChipText,
                            active && styles.qualityChipTextActive,
                          ]}
                        >
                          {fmt.label} ({fmt.ext.toUpperCase()})
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Baixar mídia selecionada"
                disabled={downloading}
                onPress={() => void handleDownload()}
                style={[styles.primaryBtn, downloading && styles.btnDisabled]}
              >
                <Text style={styles.primaryBtnText}>
                  {downloading
                    ? `Baixando... ${Math.round(progress?.progress ?? 0)}%`
                    : `Baixar ${mode === "audio" ? "Áudio" : "Vídeo"}`}
                </Text>
              </Pressable>

              {downloading && progress ? (
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.min(100, Math.max(4, progress.progress))}%` },
                    ]}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.card}>
            <View style={styles.historyHeader}>
              <Text style={styles.sectionTitle}>Histórico recente</Text>
              {history.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleClearHistory()}
                >
                  <Text style={styles.linkText}>Limpar</Text>
                </Pressable>
              ) : null}
            </View>

            {history.length === 0 ? (
              <Text style={styles.emptyText}>
                Nenhum download registrado ainda.
              </Text>
            ) : (
              history.map((record) => {
                const display = toDownloadDisplayItem(record);
                return (
                  <View key={record.createdAt + record.url} style={styles.historyItem}>
                    <View style={styles.flex}>
                      <Text style={styles.historyTitle} numberOfLines={1}>
                        {display.title}
                      </Text>
                      <Text style={styles.historyMeta}>
                        {PLATFORM_LABELS[display.platform] ?? display.platform} •{" "}
                        {display.mode === "audio" ? "Áudio" : "Vídeo"} •{" "}
                        {STATUS_LABELS[display.status] ?? display.status}
                      </Text>
                    </View>
                    {display.status === "failed" ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void handleDownload(record)}
                        style={styles.retryBtn}
                      >
                        <Text style={styles.retryBtnText}>Tentar</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={updatingYtDlp}
            onPress={() => void handleUpdateExtractor()}
            style={styles.updateBtn}
          >
            <Text style={styles.updateBtnText}>
              {updatingYtDlp
                ? "Atualizando extrator..."
                : "Atualizar extrator (yt-dlp)"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#0F172A",
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  header: {
    gap: 4,
  },
  title: {
    color: "#F8FAFC",
    fontSize: 28,
    fontWeight: "800",
  },
  subtitle: {
    color: "#94A3B8",
    fontSize: 14,
  },
  card: {
    backgroundColor: "#1E293B",
    borderRadius: 14,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  label: {
    color: "#E2E8F0",
    fontSize: 14,
    fontWeight: "600",
  },
  input: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#334155",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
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
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#0F172A",
    borderWidth: 1,
    borderColor: "#334155",
    alignItems: "center",
  },
  modeChipActive: {
    borderColor: "#38BDF8",
    backgroundColor: "#0C4A6E",
  },
  modeChipText: {
    color: "#94A3B8",
    fontWeight: "600",
    fontSize: 14,
  },
  modeChipTextActive: {
    color: "#E0F2FE",
  },
  primaryBtn: {
    backgroundColor: "#38BDF8",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryBtn: {
    backgroundColor: "#334155",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  secondaryBtnText: {
    color: "#F8FAFC",
    fontSize: 14,
    fontWeight: "600",
  },
  btnDisabled: {
    opacity: 0.6,
  },
  errorBox: {
    backgroundColor: "#450A0A",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#DC2626",
  },
  errorText: {
    color: "#FECACA",
    fontSize: 14,
  },
  successBox: {
    backgroundColor: "#052E16",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#16A34A",
  },
  successText: {
    color: "#BBF7D0",
    fontSize: 14,
  },
  mediaHeader: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  thumbnail: {
    width: 84,
    height: 60,
    borderRadius: 8,
    backgroundColor: "#0F172A",
  },
  badge: {
    color: "#38BDF8",
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 4,
  },
  mediaTitle: {
    color: "#F8FAFC",
    fontSize: 15,
    fontWeight: "600",
  },
  qualityList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  qualityChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#0F172A",
    borderWidth: 1,
    borderColor: "#334155",
  },
  qualityChipActive: {
    borderColor: "#38BDF8",
    backgroundColor: "#0C4A6E",
  },
  qualityChipText: {
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "600",
  },
  qualityChipTextActive: {
    color: "#E0F2FE",
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#0F172A",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#38BDF8",
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    color: "#F8FAFC",
    fontSize: 16,
    fontWeight: "700",
  },
  linkText: {
    color: "#38BDF8",
    fontSize: 13,
    fontWeight: "600",
  },
  emptyText: {
    color: "#64748B",
    fontSize: 14,
  },
  historyItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#334155",
  },
  historyTitle: {
    color: "#E2E8F0",
    fontSize: 14,
    fontWeight: "600",
  },
  historyMeta: {
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 2,
  },
  retryBtn: {
    backgroundColor: "#334155",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryBtnText: {
    color: "#38BDF8",
    fontSize: 12,
    fontWeight: "700",
  },
  updateBtn: {
    alignItems: "center",
    paddingVertical: 12,
  },
  updateBtnText: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "600",
  },
});

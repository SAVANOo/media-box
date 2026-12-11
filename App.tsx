import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk";
import * as Sharing from "expo-sharing";
import { AnimatedBrandLogo } from "./src/components/AnimatedBrandLogo.tsx";
import {
  ConfirmDialog,
  type ConfirmDialogAction,
} from "./src/components/ConfirmDialog.tsx";
import { SafeErrorBoundary } from "./src/components/SafeErrorBoundary.tsx";
import {
  AnalyticsTab,
  type AnalyticsSummary,
} from "./src/screens/AnalyticsTab.tsx";
import { DownloadsTab } from "./src/screens/DownloadsTab.tsx";
import {
  HomeScreen,
  type RetryDownloadRequest,
} from "./src/screens/HomeScreen.tsx";
import {
  NativeMediaExtractor,
  mapExtractorError,
} from "./src/services/mediaExtractor.ts";
import { checkSavanoStoreUpdate } from "./src/services/storeUpdateCheck.ts";
import { appLogger } from "./src/observability/logger.ts";
import {
  sendTelemetryBatch,
  toSanitizedTelemetryPayload,
  validateTelemetryEndpoint,
} from "./src/observability/telemetryClient.ts";
import { platformCircuitBreaker } from "./src/services/circuitBreaker.ts";
import {
  openAppHistoryDb,
  type DownloadRecord,
  type HistoryRepository,
} from "./src/storage/historyDb.ts";
import { openAppMediaCache } from "./src/storage/mediaCache.ts";
import {
  openAppTelemetryQueue,
  type TelemetryQueueRepository,
} from "./src/storage/telemetryQueue.ts";
import { deleteMediaFile, openSavedMedia } from "./src/storage/mediaStorage.ts";
import type { DownloadMode } from "./src/domain/mediaTypes.ts";
import { colors, fonts, radii } from "./src/theme/tokens.ts";

type AppTab = "download" | "downloads" | "analytics";

const TAB_ITEMS: {
  key: AppTab;
  label: string;
  icon: "download-outline" | "folder-open-outline" | "settings-outline";
  activeIcon: "download" | "folder-open" | "settings";
}[] = [
  {
    key: "download",
    label: "Baixar",
    icon: "download-outline",
    activeIcon: "download",
  },
  {
    key: "downloads",
    label: "Downloads",
    icon: "folder-open-outline",
    activeIcon: "folder-open",
  },
  {
    key: "analytics",
    label: "Ajustes",
    icon: "settings-outline",
    activeIcon: "settings",
  },
];

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  const extractor = useMemo(() => new NativeMediaExtractor(), []);

  const [activeTab, setActiveTab] = useState<AppTab>("download");
  const [splashDone, setSplashDone] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const [historyRepo, setHistoryRepo] = useState<HistoryRepository | null>(
    null
  );
  const [history, setHistory] = useState<DownloadRecord[]>([]);
  const [downloading, setDownloading] = useState(false);
  const [retryRequest, setRetryRequest] = useState<RetryDownloadRequest | null>(
    null
  );

  const [updatingYtDlp, setUpdatingYtDlp] = useState(false);
  const [extractorVersion, setExtractorVersion] = useState<string | null>(null);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [logsRevision, setLogsRevision] = useState(0);
  const [telemetryQueue, setTelemetryQueue] =
    useState<TelemetryQueueRepository | null>(null);
  const [telemetryEnabled, setTelemetryEnabled] = useState(false);
  const [telemetryEndpoint, setTelemetryEndpoint] = useState("");
  const [telemetryKey, setTelemetryKey] = useState("");
  const [telemetryPendingCount, setTelemetryPendingCount] = useState(0);
  const [syncingTelemetry, setSyncingTelemetry] = useState(false);
  const [telemetryStatusMessage, setTelemetryStatusMessage] = useState<
    string | null
  >(null);
  const [checkingAppUpdate, setCheckingAppUpdate] = useState(false);
  const [appUpdateMessage, setAppUpdateMessage] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<{
    visible: boolean;
    title: string;
    message: string;
    actions: ConfirmDialogAction[];
  }>({
    visible: false,
    title: "",
    message: "",
    actions: [],
  });

  const showDialog = useCallback((title: string, message: string) => {
    setDialogState({
      visible: true,
      title,
      message,
      actions: [{ label: "Entendi", variant: "primary" }],
    });
  }, []);

  const refreshHistory = useCallback(async (repo?: HistoryRepository | null) => {
    const target = repo ?? historyRepo;
    if (!target) {
      return;
    }
    const items = await target.listDownloads(100);
    setHistory(items);
  }, [historyRepo]);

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
      (enabled) => {
        setReduceMotion(enabled);
      }
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (reduceMotion) {
        setSplashDone(true);
        return;
      }
      Animated.timing(splashOpacity, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }).start(() => {
        setSplashDone(true);
      });
    }, 1050);
    if (Platform.OS === "android" && Platform.Version >= 33) {
      void PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      ).catch(() => {});
    }
    return () => {
      clearTimeout(timer);
    };
  }, [reduceMotion, splashOpacity]);

  useEffect(() => {
    let mounted = true;
    void extractor
      .updateYtDlp()
      .then((res) => {
        if (mounted) {
          setExtractorVersion(res.version);
          appLogger.logExperience("ytdlp_auto_check", {
            message: res.message,
          });
        }
      })
      .catch(() => {
        // Auto-check silencioso não bloqueia inicialização
      });
    return () => {
      mounted = false;
    };
  }, [extractor]);

  useEffect(() => {
    let mounted = true;
    void openAppHistoryDb()
      .then(async (repo) => {
        if (!mounted) {
          return;
        }
        setHistoryRepo(repo);
        const items = await repo.listDownloads(100);
        if (mounted) {
          setHistory(items);
        }
      })
      .catch(() => {
        // Falha silenciosa ao abrir histórico offline
      });
    void openAppMediaCache()
      .then((cache) => {
        if (mounted) {
          extractor.setPersistentCache(cache);
        }
      })
      .catch(() => {
        // Cache persistente opcional
      });
    return () => {
      mounted = false;
    };
  }, [extractor]);

  const syncTelemetryQueue = useCallback(
    async (
      queueRepo: TelemetryQueueRepository | null,
      endpoint: string,
      enabled: boolean,
      interactive = false,
      apiKey?: string
    ) => {
      if (!queueRepo || !enabled) {
        return;
      }
      const urlCheck = validateTelemetryEndpoint(endpoint);
      if (!urlCheck.ok) {
        if (interactive) {
          setTelemetryStatusMessage(urlCheck.error);
        }
        return;
      }
      setSyncingTelemetry(true);
      try {
        const pending = await queueRepo.listPending(25);
        if (pending.length === 0) {
          setTelemetryPendingCount(0);
          if (interactive) {
            setTelemetryStatusMessage("Nenhum evento pendente na fila.");
          }
          return;
        }
        const ids = pending.map((item) => item.eventId);
        const result = await sendTelemetryBatch(
          urlCheck.url,
          pending.map((item) => item.payload),
          fetch,
          apiKey
        );
        if (result.ok) {
          await queueRepo.markSent(ids);
          if (interactive) {
            setTelemetryStatusMessage(
              `${result.sentCount} evento(s) enviado(s) com sucesso.`
            );
          }
        } else {
          await queueRepo.markFailed(ids);
          if (interactive) {
            setTelemetryStatusMessage(
              `Mantido na fila offline (${result.reason}).`
            );
          }
        }
        setTelemetryPendingCount(await queueRepo.countPending());
      } finally {
        setSyncingTelemetry(false);
      }
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    void openAppTelemetryQueue()
      .then(async (queue) => {
        if (!mounted) {
          return;
        }
        setTelemetryQueue(queue);
        const enabledVal = (await queue.getSetting("telemetry_enabled")) === "1";
        const endpointVal =
          (await queue.getSetting("telemetry_endpoint")) ?? "";
        const keyVal = (await queue.getSetting("telemetry_key")) ?? "";
        const pendingCount = await queue.countPending();
        if (!mounted) {
          return;
        }
        setTelemetryEnabled(enabledVal);
        setTelemetryEndpoint(endpointVal);
        setTelemetryKey(keyVal);
        setTelemetryPendingCount(pendingCount);
        if (enabledVal && endpointVal) {
          void syncTelemetryQueue(queue, endpointVal, true, false, keyVal);
        }
      })
      .catch(() => {
        // Fila offline opcional
      });
    return () => {
      mounted = false;
    };
  }, [syncTelemetryQueue]);

  useEffect(() => {
    if (!telemetryQueue || !telemetryEnabled) {
      return;
    }
    return appLogger.subscribe((entry) => {
      const payload = toSanitizedTelemetryPayload(entry, "0.3.2");
      void telemetryQueue
        .enqueue(payload)
        .then(() => telemetryQueue.countPending())
        .then((count) => setTelemetryPendingCount(count))
        .catch(() => {
          // Ignora falha silenciosa na fila local
        });
    });
  }, [telemetryEnabled, telemetryQueue]);

  useEffect(() => {
    function handleDeepLink(rawUrl: string | null | undefined) {
      if (!rawUrl || !rawUrl.startsWith("mediabox://telemetry")) {
        return;
      }
      try {
        const parsed = new URL(rawUrl);
        const endpointParam = parsed.searchParams.get("endpoint") ?? "";
        const keyParam = parsed.searchParams.get("key") ?? "";
        const urlCheck = validateTelemetryEndpoint(endpointParam);
        if (!urlCheck.ok) {
          showDialog("Link inválido", urlCheck.error);
          return;
        }
        setTelemetryEnabled(true);
        setTelemetryEndpoint(urlCheck.url);
        setTelemetryKey(keyParam);
        setActiveTab("analytics");
        setTelemetryStatusMessage("Endpoint configurado via QR Code.");
        if (telemetryQueue) {
          void telemetryQueue.setSetting("telemetry_enabled", "1");
          void telemetryQueue.setSetting("telemetry_endpoint", urlCheck.url);
          void telemetryQueue.setSetting("telemetry_key", keyParam);
          void syncTelemetryQueue(
            telemetryQueue,
            urlCheck.url,
            true,
            true,
            keyParam
          );
        }
        showDialog(
          "Diagnóstico remoto ativado",
          "O endereço do seu PC foi configurado automaticamente."
        );
      } catch {
        showDialog("Link inválido", "Não foi possível ler o QR Code.");
      }
    }

    void Linking.getInitialURL().then(handleDeepLink);
    const sub = Linking.addEventListener("url", (ev) => handleDeepLink(ev.url));
    return () => {
      sub.remove();
    };
  }, [showDialog, syncTelemetryQueue, telemetryQueue]);

  const handleDeleteManyDownloads = useCallback(
    async (records: DownloadRecord[], deleteFiles: boolean) => {
      for (const record of records) {
        if (deleteFiles && record.fileUri) {
          await deleteMediaFile(record.fileUri);
        }
        if (historyRepo) {
          await historyRepo.deleteDownload(record.id);
        }
      }
      if (historyRepo) {
        await refreshHistory(historyRepo);
      }
    },
    [historyRepo, refreshHistory]
  );

  const handleDeleteDownloadItem = useCallback(
    async (record: DownloadRecord, deleteFile: boolean) => {
      if (deleteFile && record.fileUri) {
        await deleteMediaFile(record.fileUri);
      }
      if (!historyRepo) {
        return;
      }
      await historyRepo.deleteDownload(record.id);
      await refreshHistory(historyRepo);
    },
    [historyRepo, refreshHistory]
  );

  const tabAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    tabAnim.setValue(0);
    Animated.timing(tabAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [activeTab, tabAnim]);

  const handleShareFile = useCallback(
    async (fileUri: string, mode?: DownloadMode) => {
      try {
        const openedNatively = await openSavedMedia(fileUri, mode);
        if (openedNatively) {
          return;
        }
        const available = await Sharing.isAvailableAsync();
        if (!available) {
          showDialog(
            "Compartilhamento indisponível",
            "Não foi possível abrir o menu de compartilhamento neste aparelho."
          );
          return;
        }
        await Sharing.shareAsync(fileUri);
      } catch {
        showDialog(
          "Erro ao abrir arquivo",
          "O arquivo pode ter sido movido ou removido de Download/MediaBox."
        );
      }
    },
    [showDialog]
  );

  const handleRetryDownload = useCallback((record: DownloadRecord) => {
    setActiveTab("download");
    setRetryRequest({ record, nonce: Date.now() });
  }, []);

  const handleUpdateYtDlp = useCallback(async () => {
    setUpdatingYtDlp(true);
    setUpdateError(null);
    setUpdateMessage(null);
    try {
      const res = await extractor.updateYtDlp();
      setExtractorVersion(res.version);
      setUpdateMessage(res.message);
    } catch (error) {
      setUpdateError(mapExtractorError(error));
    } finally {
      setUpdatingYtDlp(false);
    }
  }, [extractor]);

  const handleCheckAppUpdate = useCallback(async () => {
    setCheckingAppUpdate(true);
    setAppUpdateMessage(null);
    try {
      const result = await checkSavanoStoreUpdate();
      if (result.status === "update_available") {
        setAppUpdateMessage(
          `Nova versão v${result.latestVersionName} disponível na Savano Store.`
        );
      } else if (result.status === "up_to_date") {
        setAppUpdateMessage("Você já está na versão mais recente.");
      } else {
        setAppUpdateMessage(result.message);
      }
    } finally {
      setCheckingAppUpdate(false);
    }
  }, []);

  const analyticsSummary: AnalyticsSummary = useMemo(() => {
    const loggerSummary = appLogger.getAnalyticsSummary();
    let completedHistory = 0;
    let failedHistory = 0;
    for (const item of history) {
      if (item.status === "completed") {
        completedHistory += 1;
      } else if (item.status === "failed") {
        failedHistory += 1;
      }
    }
    return {
      experiencesCount: loggerSummary.totalExperiences + completedHistory,
      errorsCount: loggerSummary.totalErrors + failedHistory,
      successCount: completedHistory,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, activeTab, logsRevision]);

  const analyticsEvents = useMemo(
    () =>
      appLogger.getEvents().map((ev) => ({
        id: ev.id,
        level: ev.kind === "error" ? ("error" as const) : ("info" as const),
        category:
          ev.kind === "error"
            ? ("technical" as const)
            : ("experience" as const),
        message: ev.message,
        timestamp: ev.timestamp,
        platform: ev.platform,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history, activeTab, logsRevision]
  );

  const circuitStates = useMemo(
    () => platformCircuitBreaker.getAllStates(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history, activeTab, logsRevision]
  );

  const handleCopyDiagnostics = useCallback(async () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        extractorVersion,
        circuitStates,
        summary: analyticsSummary,
        recentEvents: appLogger.getEvents().slice(0, 25),
      };
      await Clipboard.setStringAsync(JSON.stringify(payload, null, 2));
      showDialog(
        "Diagnóstico copiado",
        "Resumo sanitizado copiado para a área de transferência."
      );
    } catch {
      showDialog(
        "Erro ao copiar",
        "Não foi possível copiar o diagnóstico para a área de transferência."
      );
    }
  }, [analyticsSummary, circuitStates, extractorVersion, showDialog]);

  const handleClearLogs = useCallback(() => {
    appLogger.clear();
    setLogsRevision((prev) => prev + 1);
  }, []);

  if (!splashDone || (!fontsLoaded && !fontError)) {
    return (
      <Animated.View
        style={[styles.loadingScreen, { opacity: splashOpacity }]}
      >
        <AnimatedBrandLogo variant="splash" size={88} />
        <Text style={styles.splashTitle}>Media Box</Text>
        <Text style={styles.splashSubtitle}>Preparando tudo para você...</Text>
        <StatusBar style="light" />
      </Animated.View>
    );
  }

  return (
    <SafeErrorBoundary>
      <View style={styles.safeArea}>
          <Animated.View
            style={[
              styles.content,
              {
                opacity: tabAnim,
                transform: [
                  {
                    translateY: tabAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [6, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View
              style={[
                styles.tabPane,
                activeTab !== "download" && styles.hiddenPane,
              ]}
            >
              <HomeScreen
                extractor={extractor}
                historyRepo={historyRepo}
                onHistoryUpdated={() => refreshHistory()}
                onDownloadingChange={setDownloading}
                onShareFile={handleShareFile}
                onGoToDownloads={() => setActiveTab("downloads")}
                retryRequest={retryRequest}
                onRetryHandled={() => setRetryRequest(null)}
              />
            </View>

            {activeTab === "downloads" ? (
              <View style={styles.tabPane}>
                <DownloadsTab
                  history={history}
                  downloading={downloading}
                  onRetry={handleRetryDownload}
                  onDeleteMany={(records, deleteFiles) =>
                    void handleDeleteManyDownloads(records, deleteFiles)
                  }
                  onDeleteItem={(record, deleteFile) =>
                    void handleDeleteDownloadItem(record, deleteFile)
                  }
                  onShare={(uri, mode) => void handleShareFile(uri, mode)}
                />
              </View>
            ) : null}

            {activeTab === "analytics" ? (
              <View style={styles.tabPane}>
                <AnalyticsTab
                  events={analyticsEvents}
                  summary={analyticsSummary}
                  circuitStates={circuitStates}
                  extractorVersion={extractorVersion}
                  updatingYtDlp={updatingYtDlp}
                  updateMessage={updateMessage}
                  updateError={updateError}
                  onUpdateYtDlp={() => void handleUpdateYtDlp()}
                  onCopyDiagnostics={() => void handleCopyDiagnostics()}
                  onClearLogs={handleClearLogs}
                  telemetryEnabled={telemetryEnabled}
                  telemetryEndpoint={telemetryEndpoint}
                  telemetryPendingCount={telemetryPendingCount}
                  syncingTelemetry={syncingTelemetry}
                  telemetryStatusMessage={telemetryStatusMessage}
                  onToggleTelemetry={(enabled) => {
                    setTelemetryEnabled(enabled);
                    setTelemetryStatusMessage(null);
                    if (telemetryQueue) {
                      void telemetryQueue.setSetting(
                        "telemetry_enabled",
                        enabled ? "1" : "0"
                      );
                    }
                  }}
                  onChangeTelemetryEndpoint={(nextUrl) => {
                    setTelemetryEndpoint(nextUrl);
                    setTelemetryStatusMessage(null);
                    if (telemetryQueue) {
                      void telemetryQueue.setSetting(
                        "telemetry_endpoint",
                        nextUrl.trim()
                      );
                    }
                  }}
                  onSyncTelemetry={() =>
                    void syncTelemetryQueue(
                      telemetryQueue,
                      telemetryEndpoint,
                      telemetryEnabled,
                      true,
                      telemetryKey
                    )
                  }
                  checkingAppUpdate={checkingAppUpdate}
                  appUpdateMessage={appUpdateMessage}
                  onCheckAppUpdate={() => void handleCheckAppUpdate()}
                />
              </View>
            ) : null}
          </Animated.View>

          <View style={styles.tabBar}>
            {TAB_ITEMS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={tab.label}
                  onPress={() => setActiveTab(tab.key)}
                  style={({ pressed }) => [
                    styles.tabItem,
                    active && styles.tabItemActive,
                    pressed && styles.tabItemPressed,
                  ]}
                >
                  <Ionicons
                    name={active ? tab.activeIcon : tab.icon}
                    size={20}
                    color={active ? colors.primaryOnTint : colors.muted}
                  />
                  <Text
                    style={[styles.tabLabel, active && styles.tabLabelActive]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <StatusBar style="light" />
          <ConfirmDialog
            visible={dialogState.visible}
            title={dialogState.title}
            message={dialogState.message}
            actions={dialogState.actions}
            onClose={() =>
              setDialogState((prev) => ({ ...prev, visible: false }))
            }
          />
      </View>
    </SafeErrorBoundary>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  splashTitle: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 26,
  },
  splashSubtitle: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
  },
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: Platform.OS === "android" ? (RNStatusBar.currentHeight ?? 24) : 0,
  },
  content: {
    flex: 1,
  },
  tabPane: {
    flex: 1,
  },
  hiddenPane: {
    display: "none",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: Platform.OS === "android" ? 12 : 10,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    borderRadius: radii.md,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: colors.chipActiveBg,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  tabItemPressed: {
    opacity: 0.78,
  },
  tabLabel: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
  },
  tabLabelActive: {
    color: colors.chipActiveText,
  },
});

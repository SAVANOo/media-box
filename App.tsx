import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk";
import * as Sharing from "expo-sharing";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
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
import { appLogger } from "./src/observability/logger.ts";
import { platformCircuitBreaker } from "./src/services/circuitBreaker.ts";
import {
  openAppHistoryDb,
  type DownloadRecord,
  type HistoryRepository,
} from "./src/storage/historyDb.ts";
import { colors, fonts, radii } from "./src/theme/tokens.ts";

type AppTab = "download" | "downloads" | "analytics";

const TAB_ITEMS: {
  key: AppTab;
  label: string;
  icon: "download-outline" | "folder-open-outline" | "analytics-outline";
  activeIcon: "download" | "folder-open" | "analytics";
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
    label: "Analytics",
    icon: "analytics-outline",
    activeIcon: "analytics",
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
    return () => {
      mounted = false;
    };
  }, []);

  const handleClearHistory = useCallback(async () => {
    if (!historyRepo) {
      return;
    }
    await historyRepo.clearHistory();
    await refreshHistory(historyRepo);
  }, [historyRepo, refreshHistory]);

  const handleShareFile = useCallback(async (fileUri: string) => {
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert(
          "Compartilhamento indisponível",
          "Não foi possível abrir o menu de compartilhamento neste aparelho."
        );
        return;
      }
      await Sharing.shareAsync(fileUri);
    } catch {
      Alert.alert(
        "Erro ao abrir arquivo",
        "O arquivo pode ter sido movido ou removido da galeria."
      );
    }
  }, []);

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
  }, [history]);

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
    [history, activeTab]
  );

  const circuitStates = useMemo(
    () => platformCircuitBreaker.getAllStates(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history, activeTab]
  );

  if (!fontsLoaded && !fontError) {
    return (
      <SafeAreaProvider>
        <View style={styles.loadingScreen}>
          <ActivityIndicator size="large" color={colors.primary} />
          <StatusBar style="light" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeErrorBoundary>
        <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
          <View style={styles.content}>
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
                retryRequest={retryRequest}
              />
            </View>

            {activeTab === "downloads" ? (
              <View style={styles.tabPane}>
                <DownloadsTab
                  history={history}
                  downloading={downloading}
                  onRetry={handleRetryDownload}
                  onClear={() => void handleClearHistory()}
                  onShare={(uri) => void handleShareFile(uri)}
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
                />
              </View>
            ) : null}
          </View>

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
                  style={[styles.tabItem, active && styles.tabItemActive]}
                >
                  <Ionicons
                    name={active ? tab.activeIcon : tab.icon}
                    size={20}
                    color={active ? colors.primary : colors.muted}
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
        </SafeAreaView>
      </SafeErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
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
    paddingVertical: 8,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    borderRadius: radii.md,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: colors.chipActiveBg,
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

import { useMemo, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SkeletonCard } from "../components/SkeletonCard.tsx";
import {
  toDownloadDisplayItem,
  type DownloadRecord,
  type DownloadStatus,
} from "../storage/historyDb.ts";
import { colors, fonts, radii } from "../theme/tokens.ts";

type FilterKey = "all" | "video" | "audio" | "failed";

interface DownloadsTabProps {
  history: DownloadRecord[];
  loading?: boolean;
  downloading?: boolean;
  onRetry: (record: DownloadRecord) => void;
  onClear: () => void;
  onShare: (fileUri: string) => void;
}

const FILTER_OPTIONS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "video", label: "Vídeo" },
  { key: "audio", label: "Áudio" },
  { key: "failed", label: "Falhos" },
];

const PLATFORM_LABELS: Record<string, string> = {
  tiktok: "TikTok",
  twitter: "Twitter / X",
  youtube: "YouTube",
};

const STATUS_LABELS: Record<DownloadStatus, string> = {
  queued: "Na fila",
  downloading: "Baixando",
  completed: "Salvo",
  failed: "Falhou",
  pending_retry: "Aguardando",
};

function getStatusColor(status: DownloadStatus): string {
  switch (status) {
    case "completed":
      return colors.success;
    case "failed":
      return colors.danger;
    case "pending_retry":
    case "downloading":
      return colors.warning;
    default:
      return colors.muted;
  }
}

export function DownloadsTab({
  history,
  loading = false,
  downloading = false,
  onRetry,
  onClear,
  onShare,
}: DownloadsTabProps) {
  const [filter, setFilter] = useState<FilterKey>("all");

  const filteredHistory = useMemo(() => {
    switch (filter) {
      case "video":
        return history.filter((item) => item.mode === "video");
      case "audio":
        return history.filter((item) => item.mode === "audio");
      case "failed":
        return history.filter(
          (item) => item.status === "failed" || item.status === "pending_retry"
        );
      default:
        return history;
    }
  }, [filter, history]);

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <Text style={styles.title}>Seus downloads</Text>
          <Text style={styles.subtitle}>
            {history.length}{" "}
            {history.length === 1 ? "item salvo" : "itens salvos"} em Download/MediaBox
          </Text>
        </View>
        {history.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpar histórico de downloads"
            onPress={onClear}
            style={styles.clearBtn}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={styles.clearBtnText}>Limpar</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.filterRow}>
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.key;
          return (
            <Pressable
              key={opt.key}
              accessibilityRole="button"
              accessibilityLabel={`Filtrar por ${opt.label}`}
              onPress={() => setFilter(opt.key)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  active && styles.filterChipTextActive,
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <SkeletonCard variant="list" />
      ) : filteredHistory.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons
            name="folder-open-outline"
            size={32}
            color={colors.muted}
          />
          <Text style={styles.emptyTitle}>Nenhum download aqui</Text>
          <Text style={styles.emptyText}>
            {history.length === 0
              ? "Os vídeos e áudios baixados aparecerão nesta lista."
              : "Nenhum item corresponde ao filtro selecionado."}
          </Text>
        </View>
      ) : (
        <View style={styles.listContainer}>
          {filteredHistory.map((record) => {
            const display = toDownloadDisplayItem(record);
            const statusColor = getStatusColor(display.status);
            const canShare =
              display.status === "completed" && Boolean(display.fileUri);
            const canRetry =
              display.status === "failed" || display.status === "pending_retry";

            return (
              <View
                key={`${record.id}-${record.createdAt}`}
                style={styles.itemCard}
              >
                <View style={styles.itemHeader}>
                  {display.thumbnailUrl ? (
                    <Image
                      source={{ uri: display.thumbnailUrl }}
                      style={styles.itemThumb}
                    />
                  ) : (
                    <View style={styles.modeBadge}>
                      <Ionicons
                        name={
                          display.mode === "audio"
                            ? "musical-notes-outline"
                            : "videocam-outline"
                        }
                        size={18}
                        color={colors.primary}
                      />
                    </View>
                  )}
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle} numberOfLines={2}>
                      {display.title}
                    </Text>
                    <Text style={styles.itemMeta}>
                      {PLATFORM_LABELS[display.platform] ?? display.platform} •{" "}
                      {display.mode === "audio" ? "Áudio" : "Vídeo"}
                      {display.qualityLabel ? ` • ${display.qualityLabel}` : ""}
                    </Text>
                    {display.status === "completed" ? (
                      <Text style={styles.pathMeta} numberOfLines={1}>
                        Download/MediaBox
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      { borderColor: statusColor },
                    ]}
                  >
                    <Text style={[styles.statusText, { color: statusColor }]}>
                      {STATUS_LABELS[display.status]}
                    </Text>
                  </View>
                </View>

                {display.status === "failed" && display.errorMessage ? (
                  <Text style={styles.errorMeta} numberOfLines={2}>
                    {display.errorMessage}
                  </Text>
                ) : null}

                {canShare || canRetry ? (
                  <View style={styles.actionsRow}>
                    {canShare && display.fileUri ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Abrir ou compartilhar ${display.title}`}
                        onPress={() => onShare(display.fileUri!)}
                        style={styles.shareBtn}
                      >
                        <Ionicons
                          name="share-social-outline"
                          size={16}
                          color={colors.primaryText}
                        />
                        <Text style={styles.shareBtnText}>
                          Abrir / Compartilhar
                        </Text>
                      </Pressable>
                    ) : null}

                    {canRetry ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Tentar novamente ${display.title}`}
                        disabled={downloading}
                        onPress={() => onRetry(record)}
                        style={[
                          styles.retryBtn,
                          downloading && styles.btnDisabled,
                        ]}
                      >
                        <Ionicons
                          name="refresh-outline"
                          size={16}
                          color={colors.chipActiveText}
                        />
                        <Text style={styles.retryBtnText}>Tentar</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  flex: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  clearBtnText: {
    color: colors.danger,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  filterChipActive: {
    backgroundColor: colors.chipActiveBg,
    borderColor: colors.primary,
  },
  filterChipText: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  filterChipTextActive: {
    color: colors.chipActiveText,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 28,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    color: colors.text,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
  },
  emptyText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    textAlign: "center",
  },
  listContainer: {
    gap: 12,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  itemThumb: {
    width: 60,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.bg,
  },
  pathMeta: {
    color: colors.primary,
    fontSize: 11,
    fontFamily: fonts.mono,
    marginTop: 2,
  },
  modeBadge: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  itemMeta: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 12,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
    borderWidth: 1,
    backgroundColor: colors.inputBg,
  },
  statusText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
  },
  errorMeta: {
    color: colors.dangerText,
    fontFamily: fonts.body,
    fontSize: 12,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  shareBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  shareBtnText: {
    color: colors.primaryText,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  retryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.chipActiveBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  retryBtnText: {
    color: colors.chipActiveText,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});

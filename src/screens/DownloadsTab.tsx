import { useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  ConfirmDialog,
  type ConfirmDialogAction,
} from "../components/ConfirmDialog.tsx";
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
  onDeleteMany: (records: DownloadRecord[], deleteFiles: boolean) => void;
  onDeleteItem: (record: DownloadRecord, deleteFile: boolean) => void;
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
  instagram: "Instagram",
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
  onDeleteMany,
  onDeleteItem,
  onShare,
}: DownloadsTabProps) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deleteBatch, setDeleteBatch] = useState<{
    records: DownloadRecord[];
    label: string;
  } | null>(null);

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

  const selectionMode = selectedIds.length > 0;
  const activeFilterLabel =
    FILTER_OPTIONS.find((opt) => opt.key === filter)?.label ?? "Todos";

  const toggleSelection = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const listHeader = (
    <View style={styles.headerBlock}>
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <Text style={styles.title}>Seus downloads</Text>
          <Text style={styles.subtitle}>
            {selectionMode
              ? `${selectedIds.length} selecionado(s)`
              : `${filteredHistory.length} ${
                  filteredHistory.length === 1 ? "item" : "itens"
                } (${activeFilterLabel})`}
          </Text>
        </View>
        {selectionMode ? (
          <View style={styles.selectionActionsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Selecionar todos do filtro"
              onPress={() =>
                setSelectedIds(filteredHistory.map((item) => item.id))
              }
              style={styles.smallHeaderBtn}
            >
              <Text style={styles.smallHeaderBtnText}>Todos</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar seleção"
              onPress={() => setSelectedIds([])}
              style={styles.smallHeaderBtn}
            >
              <Text style={styles.smallHeaderBtnText}>Sair</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Excluir selecionados"
              onPress={() => {
                const chosen = filteredHistory.filter((item) =>
                  selectedIds.includes(item.id)
                );
                if (chosen.length > 0) {
                  setDeleteBatch({
                    records: chosen,
                    label: `${chosen.length} selecionado(s)`,
                  });
                }
              }}
              style={styles.clearBtn}
            >
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
            </Pressable>
          </View>
        ) : filteredHistory.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpar downloads do filtro atual"
            onPress={() =>
              setDeleteBatch({
                records: filteredHistory,
                label:
                  filter === "all"
                    ? `todos os ${filteredHistory.length} itens`
                    : `os ${filteredHistory.length} itens de ${activeFilterLabel}`,
              })
            }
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
              onPress={() => {
                setFilter(opt.key);
                setSelectedIds([]);
              }}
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
    </View>
  );

  if (loading) {
    return (
      <View style={styles.scrollContent}>
        {listHeader}
        <SkeletonCard variant="list" />
      </View>
    );
  }

  const batchHasFiles = Boolean(
    deleteBatch?.records.some((item) => Boolean(item.fileUri))
  );

  const deleteDialogActions: ConfirmDialogAction[] = deleteBatch
    ? [
        ...(batchHasFiles
          ? [
              {
                label:
                  deleteBatch.records.length === 1
                    ? "Lista e arquivo"
                    : "Lista e arquivos",
                variant: "danger" as const,
                onPress: () => {
                  if (deleteBatch.records.length === 1) {
                    onDeleteItem(deleteBatch.records[0]!, true);
                  } else {
                    onDeleteMany(deleteBatch.records, true);
                  }
                  setSelectedIds([]);
                },
              },
            ]
          : []),
        {
          label: "Apenas da lista",
          variant: "primary",
          onPress: () => {
            if (deleteBatch.records.length === 1) {
              onDeleteItem(deleteBatch.records[0]!, false);
            } else {
              onDeleteMany(deleteBatch.records, false);
            }
            setSelectedIds([]);
          },
        },
        {
          label: "Cancelar",
          variant: "default",
        },
      ]
    : [];

  return (
    <View style={styles.flex}>
      <FlatList
      data={filteredHistory}
      keyExtractor={(record) => `${record.id}-${record.createdAt}`}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={5}
      removeClippedSubviews
      ListHeaderComponent={listHeader}
      ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
      ListEmptyComponent={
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
      }
      renderItem={({ item: record }) => {
        const display = toDownloadDisplayItem(record);
        const statusColor = getStatusColor(display.status);
        const canShare =
          display.status === "completed" && Boolean(display.fileUri);
        const canRetry =
          display.status === "failed" || display.status === "pending_retry";

        const isSelected = selectedIds.includes(record.id);

        return (
          <Pressable
            onLongPress={() => toggleSelection(record.id)}
            onPress={
              selectionMode ? () => toggleSelection(record.id) : undefined
            }
            style={[styles.itemCard, isSelected && styles.itemCardSelected]}
          >
            <View style={styles.itemHeader}>
              {selectionMode ? (
                <Ionicons
                  name={isSelected ? "checkbox" : "square-outline"}
                  size={20}
                  color={isSelected ? colors.primary : colors.muted}
                />
              ) : null}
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
              <View style={[styles.statusPill, { borderColor: statusColor }]}>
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

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Excluir ${display.title}`}
                onPress={() =>
                  setDeleteBatch({
                    records: [record],
                    label: display.title,
                  })
                }
                style={styles.deleteItemBtn}
              >
                <Ionicons
                  name="trash-outline"
                  size={16}
                  color={colors.danger}
                />
              </Pressable>
            </View>
          </Pressable>
        );
      }}
    />

      <ConfirmDialog
        visible={deleteBatch !== null}
        title={
          deleteBatch && deleteBatch.records.length > 1
            ? `Excluir ${deleteBatch.label}`
            : "Excluir download"
        }
        message={
          batchHasFiles
            ? "Deseja remover apenas da lista ou apagar também os arquivos salvos no aparelho?"
            : "Deseja remover da lista de histórico?"
        }
        actions={deleteDialogActions}
        onClose={() => setDeleteBatch(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 20,
    paddingBottom: 32,
  },
  headerBlock: {
    gap: 14,
    marginBottom: 14,
  },
  itemSeparator: {
    height: 12,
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
  deleteItemBtn: {
    width: 40,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  itemCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.chipActiveBg,
  },
  selectionActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  smallHeaderBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  smallHeaderBtnText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
});

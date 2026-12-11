import { useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  ConfirmDialog,
  type ConfirmDialogAction,
} from "../components/ConfirmDialog.tsx";
import { SkeletonCard } from "../components/SkeletonCard.tsx";
import type { DownloadMode } from "../domain/mediaTypes.ts";
import {
  toDownloadDisplayItem,
  type DownloadRecord,
  type DownloadStatus,
} from "../storage/historyDb.ts";
import { colors, fonts, radii, spacing, tabularNums } from "../theme/tokens.ts";

type FilterKey = "all" | "video" | "audio" | "failed";

interface DownloadsTabProps {
  history: DownloadRecord[];
  loading?: boolean;
  downloading?: boolean;
  onRetry: (record: DownloadRecord) => void;
  onDeleteMany: (records: DownloadRecord[], deleteFiles: boolean) => void;
  onDeleteItem: (record: DownloadRecord, deleteFile: boolean) => void;
  onShare: (fileUri: string, mode?: DownloadMode) => void;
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
      return colors.primaryOnTint;
    case "failed":
      return colors.dangerText;
    case "pending_retry":
    case "downloading":
      return colors.warningText;
    default:
      return colors.muted;
  }
}

function getStatusBorderColor(status: DownloadStatus): string {
  switch (status) {
    case "completed":
      return colors.primary;
    case "failed":
      return colors.danger;
    case "pending_retry":
    case "downloading":
      return colors.warning;
    default:
      return colors.border;
  }
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || seconds <= 0) {
    return null;
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const startOfDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86_400_000
  );
  const timeStr = date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (diffDays === 0) {
    return `Hoje, ${timeStr}`;
  }
  if (diffDays === 1) {
    return `Ontem, ${timeStr}`;
  }
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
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
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [failedThumbIds, setFailedThumbIds] = useState<number[]>([]);
  const [deleteBatch, setDeleteBatch] = useState<{
    records: DownloadRecord[];
    label: string;
  } | null>(null);

  const filteredHistory = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (filter === "video" && item.mode !== "video") {
        return false;
      }
      if (filter === "audio" && item.mode !== "audio") {
        return false;
      }
      if (
        filter === "failed" &&
        item.status !== "failed" &&
        item.status !== "pending_retry"
      ) {
        return false;
      }
      if (query.length > 0) {
        const platLabel = (
          PLATFORM_LABELS[item.platform] ?? item.platform
        ).toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(query);
        const matchesPlatform = platLabel.includes(query);
        if (!matchesTitle && !matchesPlatform) {
          return false;
        }
      }
      return true;
    });
  }, [filter, history, searchQuery]);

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
          <Text style={[styles.subtitle, tabularNums]}>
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
              style={({ pressed }) => [
                styles.smallHeaderBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.smallHeaderBtnText}>Todos</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar seleção"
              onPress={() => setSelectedIds([])}
              style={({ pressed }) => [
                styles.smallHeaderBtn,
                pressed && styles.pressed,
              ]}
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
              style={({ pressed }) => [
                styles.clearBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="trash-outline"
                size={16}
                color={colors.dangerText}
              />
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
            style={({ pressed }) => [
              styles.clearBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="trash-outline"
              size={16}
              color={colors.dangerText}
            />
            <Text style={styles.clearBtnText}>Limpar</Text>
          </Pressable>
        ) : null}
      </View>

      <View
        style={[
          styles.searchRow,
          searchFocused && styles.searchRowFocused,
        ]}
      >
        <Ionicons name="search-outline" size={16} color={colors.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por título ou plataforma..."
          placeholderTextColor={colors.muted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {searchQuery.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpar busca"
            onPress={() => setSearchQuery("")}
            style={({ pressed }) => [
              styles.searchClearBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="close" size={16} color={colors.text} />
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
              style={({ pressed }) => [
                styles.filterChip,
                active && styles.filterChipActive,
                pressed && styles.pressed,
              ]}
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
                : "Nenhum item corresponde à busca ou ao filtro selecionado."}
            </Text>
          </View>
        }
        renderItem={({ item: record }) => {
          const display = toDownloadDisplayItem(record);
          const statusColor = getStatusColor(display.status);
          const statusBorder = getStatusBorderColor(display.status);
          const canShare =
            display.status === "completed" && Boolean(display.fileUri);
          const canRetry =
            display.status === "failed" || display.status === "pending_retry";
          const isSelected = selectedIds.includes(record.id);
          const thumbFailed = failedThumbIds.includes(record.id);
          const durationStr = formatDuration(display.durationSeconds);
          const relDate = formatRelativeDate(display.createdAt);

          return (
            <View
              style={[styles.itemCard, isSelected && styles.itemCardSelected]}
            >
              <Pressable
                onLongPress={() => toggleSelection(record.id)}
                onPress={
                  selectionMode ? () => toggleSelection(record.id) : undefined
                }
                style={styles.itemHeader}
              >
                {selectionMode ? (
                  <Ionicons
                    name={isSelected ? "checkbox" : "square-outline"}
                    size={22}
                    color={isSelected ? colors.primaryOnTint : colors.muted}
                  />
                ) : null}
                {display.thumbnailUrl && !thumbFailed ? (
                  <Image
                    source={{ uri: display.thumbnailUrl }}
                    style={styles.itemThumb}
                    onError={() =>
                      setFailedThumbIds((prev) =>
                        prev.includes(record.id) ? prev : [...prev, record.id]
                      )
                    }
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
                      color={colors.primaryOnTint}
                    />
                  </View>
                )}
                <View style={styles.flex}>
                  <Text style={styles.itemTitle} numberOfLines={2}>
                    {display.title}
                  </Text>
                  <Text style={[styles.itemMeta, tabularNums]}>
                    {PLATFORM_LABELS[display.platform] ?? display.platform} •{" "}
                    {display.mode === "audio" ? "Áudio" : "Vídeo"}
                    {display.qualityLabel ? ` • ${display.qualityLabel}` : ""}
                    {durationStr ? ` • ${durationStr}` : ""}
                    {relDate ? ` • ${relDate}` : ""}
                  </Text>
                </View>
                <View
                  style={[styles.statusPill, { borderColor: statusBorder }]}
                >
                  <Text style={[styles.statusText, { color: statusColor }]}>
                    {STATUS_LABELS[display.status]}
                  </Text>
                </View>
              </Pressable>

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
                    disabled={selectionMode}
                    onPress={() => onShare(display.fileUri!, display.mode)}
                    style={({ pressed }) => [
                      styles.shareBtn,
                      selectionMode && styles.btnDisabled,
                      pressed && styles.pressed,
                    ]}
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
                    disabled={downloading || selectionMode}
                    onPress={() => onRetry(record)}
                    style={({ pressed }) => [
                      styles.retryBtn,
                      (downloading || selectionMode) && styles.btnDisabled,
                      pressed && styles.pressed,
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
                  disabled={selectionMode}
                  onPress={() =>
                    setDeleteBatch({
                      records: [record],
                      label: display.title,
                    })
                  }
                  style={({ pressed }) => [
                    styles.deleteItemBtn,
                    selectionMode && styles.btnDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={colors.dangerText}
                  />
                </Pressable>
              </View>
            </View>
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
    padding: spacing.xl,
    paddingBottom: 32,
  },
  pressed: {
    opacity: 0.78,
  },
  headerBlock: {
    gap: 12,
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
    minHeight: 44,
    minWidth: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.inner,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  clearBtnText: {
    color: colors.dangerText,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  searchRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderInput,
  },
  searchRowFocused: {
    borderColor: colors.borderFocus,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  searchClearBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
  },
  filterChip: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderInput,
    alignItems: "center",
    justifyContent: "center",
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
    borderRadius: radii.card,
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
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: radii.cardPadding,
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
    borderRadius: radii.thumb,
    backgroundColor: colors.bg,
  },
  modeBadge: {
    width: 44,
    height: 44,
    borderRadius: radii.thumb,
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
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radii.inner,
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
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.chipActiveBg,
    borderRadius: radii.inner,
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
    opacity: 0.5,
  },
  deleteItemBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderInput,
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
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  smallHeaderBtnText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
});

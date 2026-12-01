import { useEffect, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radii } from "../theme/tokens.ts";

export interface ConfirmDialogAction {
  label: string;
  variant?: "default" | "primary" | "danger";
  onPress?: () => void;
}

export interface ConfirmDialogPreview {
  title: string;
  subtitle?: string;
  badge?: string;
  thumbnailUrl?: string | null;
}

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  preview?: ConfirmDialogPreview;
  actions: ConfirmDialogAction[];
  onClose: () => void;
}

/**
 * Modal de confirmação/aviso alinhado ao design system escuro do Media Box.
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  preview,
  actions,
  onClose,
}: ConfirmDialogProps) {
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [preview?.thumbnailUrl, visible]);

  const showThumbnail = Boolean(preview?.thumbnailUrl && !thumbFailed);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.dialogCard} onPress={() => {}}>
          <Text style={styles.title}>{title}</Text>

          {preview ? (
            <View style={styles.previewCard}>
              <View style={styles.previewThumbWrap}>
                {showThumbnail && preview.thumbnailUrl ? (
                  <Image
                    source={{ uri: preview.thumbnailUrl }}
                    style={styles.previewThumb}
                    resizeMode="cover"
                    onError={() => setThumbFailed(true)}
                  />
                ) : (
                  <Ionicons
                    name="film-outline"
                    size={24}
                    color={colors.primary}
                  />
                )}
              </View>

              <View style={styles.previewInfo}>
                {preview.badge ? (
                  <View style={styles.previewBadge}>
                    <Text style={styles.previewBadgeText}>{preview.badge}</Text>
                  </View>
                ) : null}
                <Text style={styles.previewTitle} numberOfLines={2}>
                  {preview.title}
                </Text>
                {preview.subtitle ? (
                  <Text style={styles.previewSubtitle} numberOfLines={2}>
                    {preview.subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}

          {message.trim().length > 0 ? (
            <Text style={styles.message}>{message}</Text>
          ) : null}

          <View style={styles.actionsColumn}>
            {actions.map((action, index) => {
              const isPrimary = action.variant === "primary";
              const isDanger = action.variant === "danger";
              return (
                <Pressable
                  key={`${action.label}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  onPress={() => {
                    onClose();
                    action.onPress?.();
                  }}
                  style={[
                    styles.actionBtn,
                    isPrimary && styles.primaryBtn,
                    isDanger && styles.dangerBtn,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionText,
                      isPrimary && styles.primaryText,
                      isDanger && styles.dangerText,
                    ]}
                  >
                    {action.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  dialogCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 12,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 18,
  },
  previewCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
  },
  previewThumbWrap: {
    width: 68,
    height: 68,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  previewThumb: {
    width: "100%",
    height: "100%",
  },
  previewInfo: {
    flex: 1,
    gap: 4,
  },
  previewBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.chipActiveBg,
    marginBottom: 2,
  },
  previewBadgeText: {
    color: colors.chipActiveText,
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
  },
  previewTitle: {
    color: colors.text,
    fontFamily: fonts.bodyBold,
    fontSize: 14,
    lineHeight: 19,
  },
  previewSubtitle: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
  message: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
  },
  actionsColumn: {
    marginTop: 6,
    gap: 8,
  },
  actionBtn: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dangerBtn: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
  },
  actionText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  primaryText: {
    color: colors.primaryText,
    fontFamily: fonts.bodyBold,
  },
  dangerText: {
    color: colors.dangerText,
    fontFamily: fonts.bodyBold,
  },
});

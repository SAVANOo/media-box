import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radii } from "../theme/tokens.ts";

export interface ConfirmDialogAction {
  label: string;
  variant?: "default" | "primary" | "danger";
  onPress?: () => void;
}

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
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
  actions,
  onClose,
}: ConfirmDialogProps) {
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
          <Text style={styles.message}>{message}</Text>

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
  message: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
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

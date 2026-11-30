import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { appLogger } from "../observability/logger.ts";
import { colors, fonts, radii } from "../theme/tokens.ts";

interface SafeErrorBoundaryProps {
  children: React.ReactNode;
}

interface SafeErrorBoundaryState {
  hasError: boolean;
}

/**
 * Error boundary raiz para impedir vazamento de stack traces ou caminhos internos (Rule 4.6).
 */
export class SafeErrorBoundary extends React.Component<
  SafeErrorBoundaryProps,
  SafeErrorBoundaryState
> {
  constructor(props: SafeErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): SafeErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    appLogger.logError("ui_error_boundary", {
      error,
      message: "Erro inesperado capturado na interface",
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
  };

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Algo inesperado aconteceu</Text>
          <Text style={styles.message}>
            Não foi possível concluir a operação agora. Tente novamente.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tentar novamente"
            onPress={this.handleReset}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Recarregar tela</Text>
          </Pressable>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 22,
    marginBottom: 8,
    textAlign: "center",
  },
  message: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 15,
    marginBottom: 20,
    textAlign: "center",
  },
  button: {
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: radii.md,
  },
  buttonText: {
    color: colors.primaryText,
    fontFamily: fonts.bodyBold,
    fontSize: 15,
  },
});

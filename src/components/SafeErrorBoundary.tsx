import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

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

  override componentDidCatch(): void {
    // Log estruturado privado sem expor detalhes ao usuário final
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
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    color: "#F8FAFC",
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 8,
    textAlign: "center",
  },
  message: {
    color: "#94A3B8",
    fontSize: 15,
    marginBottom: 20,
    textAlign: "center",
  },
  button: {
    backgroundColor: "#38BDF8",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonText: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "700",
  },
});

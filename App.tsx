import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";
import { SafeErrorBoundary } from "./src/components/SafeErrorBoundary";

export default function App() {
  return (
    <SafeErrorBoundary>
      <View style={styles.container}>
        <Text style={styles.title}>Media Box</Text>
        <Text style={styles.subtitle}>
          Baixe vídeos e áudios do TikTok, Twitter/X e YouTube sem anúncios.
        </Text>
        <StatusBar style="light" />
      </View>
    </SafeErrorBoundary>
  );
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
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 8,
  },
  subtitle: {
    color: "#94A3B8",
    fontSize: 15,
    textAlign: "center",
  },
});

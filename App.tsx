import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SafeErrorBoundary } from "./src/components/SafeErrorBoundary.tsx";
import { HomeScreen } from "./src/screens/HomeScreen.tsx";

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeErrorBoundary>
        <HomeScreen />
        <StatusBar style="light" />
      </SafeErrorBoundary>
    </SafeAreaProvider>
  );
}

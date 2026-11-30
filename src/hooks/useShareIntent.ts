import { useEffect } from "react";
import { AppState, Linking, NativeModules } from "react-native";
import { extractFirstUrlFromText } from "../domain/urlValidator.ts";

interface NativeShareModule {
  getSharedText?: () => Promise<string | null>;
}

/**
 * Escuta links compartilhados via Intent ACTION_SEND do Android ou deep linking (MB-08).
 */
export function useShareIntent(onSharedUrl: (url: string) => void): void {
  useEffect(() => {
    let active = true;

    async function checkIncomingLink(): Promise<void> {
      try {
        const nativeModule = NativeModules.MediaBoxYtDlp as
          | NativeShareModule
          | undefined;
        if (nativeModule?.getSharedText) {
          const sharedText = await nativeModule.getSharedText();
          if (active && sharedText) {
            const extracted = extractFirstUrlFromText(sharedText);
            if (extracted) {
              onSharedUrl(extracted);
              return;
            }
          }
        }

        const initialUrl = await Linking.getInitialURL();
        if (active && initialUrl && !initialUrl.startsWith("mediabox://telemetry")) {
          const extracted = extractFirstUrlFromText(initialUrl);
          if (extracted) {
            onSharedUrl(extracted);
          }
        }
      } catch {
        // Ignora falhas silenciosas ao ler intent inicial
      }
    }

    void checkIncomingLink();

    const urlSub = Linking.addEventListener("url", (event) => {
      if (event.url.startsWith("mediabox://telemetry")) {
        return;
      }
      const extracted = extractFirstUrlFromText(event.url);
      if (extracted) {
        onSharedUrl(extracted);
      }
    });

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void checkIncomingLink();
      }
    });

    return () => {
      active = false;
      urlSub.remove();
      appStateSub.remove();
    };
  }, [onSharedUrl]);
}

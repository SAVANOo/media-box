import { NativeModules, Platform } from "react-native";
import * as MediaLibrary from "expo-media-library";
import type { DownloadMode } from "../domain/mediaTypes.ts";

interface NativeMediaStoreModule {
  saveToDownloads?: (
    filePath: string,
    mode: DownloadMode
  ) => Promise<{ savedUri: string; displayPath: string }>;
  deleteMediaUri?: (uriString: string) => Promise<boolean>;
  openOrShareMedia?: (
    uriString: string,
    mimeType?: string
  ) => Promise<boolean>;
}

export interface SavedMediaLocation {
  savedUri: string;
  albumName: string;
  displayPath: string;
}

const ALBUM_NAME = "Download";

function extractFileName(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || "media-box";
}

/**
 * Salva o arquivo baixado na pasta pública Downloads (Download/MediaBox) via MediaStore.
 */
export async function saveMediaToDeviceLibrary(
  filePath: string,
  mode: DownloadMode
): Promise<SavedMediaLocation> {
  if (Platform.OS === "android") {
    const nativeModule = NativeModules.MediaBoxYtDlp as
      | NativeMediaStoreModule
      | undefined;
    if (nativeModule?.saveToDownloads) {
      const saved = await nativeModule.saveToDownloads(filePath, mode);
      return {
        savedUri: saved.savedUri,
        albumName: "Download/MediaBox",
        displayPath: saved.displayPath,
      };
    }
  }

  const permission = await MediaLibrary.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Permissão de mídia negada. Autorize o acesso para salvar em Downloads."
    );
  }

  const normalizedUri = filePath.startsWith("file://")
    ? filePath
    : `file://${filePath}`;

  const asset = await MediaLibrary.createAssetAsync(normalizedUri);
  const existingAlbum = await MediaLibrary.getAlbumAsync(ALBUM_NAME);

  if (existingAlbum) {
    await MediaLibrary.addAssetsToAlbumAsync([asset], existingAlbum, false);
  } else {
    await MediaLibrary.createAlbumAsync(ALBUM_NAME, asset, false);
  }

  const fileName = extractFileName(filePath);
  return {
    savedUri: asset.uri,
    albumName: "Download/MediaBox",
    displayPath: `Download/MediaBox/${fileName}`,
  };
}

/**
 * Remove o arquivo salvo no aparelho quando o usuário opta por excluir mídia + histórico.
 */
export async function deleteMediaFile(fileUri: string): Promise<void> {
  if (!fileUri) {
    return;
  }
  if (Platform.OS === "android") {
    const nativeModule = NativeModules.MediaBoxYtDlp as
      | NativeMediaStoreModule
      | undefined;
    if (nativeModule?.deleteMediaUri) {
      await nativeModule.deleteMediaUri(fileUri);
      return;
    }
  }
}

/**
 * Abre ou compartilha mídia salva (suporta content:// do MediaStore e file://).
 */
export async function openSavedMedia(
  fileUri: string,
  mode?: DownloadMode
): Promise<boolean> {
  if (!fileUri) {
    return false;
  }
  if (Platform.OS === "android") {
    const nativeModule = NativeModules.MediaBoxYtDlp as
      | NativeMediaStoreModule
      | undefined;
    if (nativeModule?.openOrShareMedia) {
      const mimeType = mode === "audio" ? "audio/*" : "video/*";
      return nativeModule.openOrShareMedia(fileUri, mimeType);
    }
  }
  return false;
}

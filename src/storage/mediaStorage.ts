import * as MediaLibrary from "expo-media-library";
import type { DownloadMode } from "../domain/mediaTypes.ts";

export interface SavedMediaLocation {
  savedUri: string;
  albumName: string;
}

const ALBUM_NAME = "MediaBox";

/**
 * Salva o arquivo baixado no Scoped Storage do Android (Movies/MediaBox ou Music/MediaBox via MediaStore).
 */
export async function saveMediaToDeviceLibrary(
  filePath: string,
  _mode: DownloadMode
): Promise<SavedMediaLocation> {
  const permission = await MediaLibrary.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Permissão de mídia negada. Autorize o acesso para salvar na galeria do aparelho."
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

  return {
    savedUri: asset.uri,
    albumName: ALBUM_NAME,
  };
}

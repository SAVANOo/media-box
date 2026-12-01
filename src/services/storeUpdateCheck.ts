import { z } from "zod";

export const SAVANO_STORE_CATALOG_URL =
  "https://savanoo.github.io/savano-store/catalog/catalog.json";
export const CURRENT_APP_VERSION_CODE = 106;
export const MEDIA_BOX_PACKAGE_ID = "com.savano.mediabox";

const StoreCatalogSchema = z.object({
  apps: z.array(
    z.object({
      packageId: z.string(),
      versionName: z.string(),
      versionCode: z.number().int().positive(),
    })
  ),
});

export type StoreUpdateCheckResult =
  | {
      status: "update_available";
      latestVersionName: string;
      latestVersionCode: number;
    }
  | { status: "up_to_date"; currentVersionCode: number }
  | { status: "error"; message: string };

/**
 * Consulta o catálogo público da Savano Store para verificar se há versão mais nova do Media Box.
 */
export async function checkSavanoStoreUpdate(
  currentVersionCode = CURRENT_APP_VERSION_CODE,
  fetchImpl: typeof fetch = fetch
): Promise<StoreUpdateCheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetchImpl(SAVANO_STORE_CATALOG_URL, {
      method: "GET",
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        status: "error",
        message: "Não foi possível consultar a Savano Store agora.",
      };
    }
    const raw = (await response.json()) as unknown;
    const parsed = StoreCatalogSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        status: "error",
        message: "Catálogo da Savano Store em formato inesperado.",
      };
    }
    const entry = parsed.data.apps.find(
      (app) => app.packageId === MEDIA_BOX_PACKAGE_ID
    );
    if (!entry) {
      return { status: "up_to_date", currentVersionCode };
    }
    if (entry.versionCode > currentVersionCode) {
      return {
        status: "update_available",
        latestVersionName: entry.versionName,
        latestVersionCode: entry.versionCode,
      };
    }
    return { status: "up_to_date", currentVersionCode };
  } catch {
    return {
      status: "error",
      message: "Sem conexão para verificar atualizações na Savano Store.",
    };
  } finally {
    clearTimeout(timer);
  }
}

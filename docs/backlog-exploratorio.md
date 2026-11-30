# Backlog Exploratório — Media Box (`Rule 3.1`)

## 1. Objetivo
Construir um aplicativo mobile Android (ecossistema Savano, distribuído via Savano Store) para baixar **vídeo** e **áudio** a partir de links colados de **TikTok**, **Twitter/X** e **YouTube**, sem anúncios, sem redirecionamentos e com experiência direta ("colar link → escolher vídeo ou áudio → baixar para o aparelho").

## 2. Hipóteses de Produto e Arquitetura
- **H1 — Motor unificado com `yt-dlp` + `FFmpeg`:** Assim como validado localmente com `yt-dlp.exe` + `FFmpeg` e nas referências open-source (`yt-dlp`, `Universal-Downloader`, `social-media-video-downloader`, `DouyinGo`), `yt-dlp` já resolve os três alvos (TikTok, Twitter/X e YouTube) com suporte a seleção de qualidade, remoção de marca d'água quando disponível no provedor e extração de áudio.
- **H2 — Duas opções de execução do motor (decisão arquitetural P0):**
  - **Opção A — Backend/Sidecar próprio (FastAPI + `yt-dlp` + `FFmpeg`):** App Expo/React Native envia a URL validada para uma API própria (padrão `social-media-video-downloader`), que extrai os metadados/streams ou faz o transcode/muxing e entrega o arquivo via HTTPS.
    - *Prós:* APK leve (~15–25 MB), atualização instantânea do `yt-dlp` sem precisar publicar novo APK, fácil extração de áudio MP3/M4A via `FFmpeg`.
    - *Contras:* Depende de servidor online e consome banda do servidor.
  - **Opção B — Motor embarcado no Android (CPython + `yt-dlp` via módulo nativo Kotlin/Expo Config Plugin + `MediaMuxer`):** Tudo roda no dispositivo sem servidor externo.
    - *Prós:* 100% independente de servidor, privacidade total (IP do próprio usuário).
    - *Contras:* +10–15 MB no APK (`arm64-v8a`), exige Development Build/Gradle nativo (sem Expo Go) e atualização do `yt-dlp` exige update de APK ou bundle Python remoto assinado.
  - **Opção C — Híbrida (recomendada para avaliar no MVP):** App Expo/React Native com interface desacoplada por contrato Zod (`MediaExtractorProvider`), começando com motor remoto/local configurável ou embarcado conforme definição de infraestrutura.

## 3. Restrições Técnicas (SO, Rede, Segurança e Ecossistema Savano)
- **Plataforma alvo:** Android (APK assinado v2/v3 com `release-manifest.json` para Savano Store, `Rule 1.1`–`Rule 2.3`).
- **Stack alinhada ao Playbook (`Rule 1.3`, `Rule 5.1`, `Rule 5.5`):** TypeScript (`strict: true`), Expo / React Native, `oxlint` (0 warnings/erros), `tsc --noEmit`, `SafeErrorBoundary`, `KeyboardAvoidingView` + `ScrollView` nos formulários.
- **Segurança & Anti-SSRF (`Rule 4.2`, `Rule 4.3`):**
  - Validar toda URL colada com schema Zod estrito (`https://` obrigatório).
  - Permitir apenas hosts conhecidos das plataformas alvo (`tiktok.com`, `vm.tiktok.com`, `x.com`, `twitter.com`, `t.co`, `youtube.com`, `youtu.be`, `music.youtube.com` e subdomínios oficiais).
  - Bloquear IPs privados, loopback (`127.0.0.1`, `::1`), link-local e esquemas `file://` / `http://`.
- **Armazenamento Android (Scoped Storage):** Salvar vídeos/áudios nas pastas públicas de mídia (`Movies/MediaBox` e `Music/MediaBox` ou `Download/MediaBox`) via `MediaStore` / `expo-media-library` respeitando permissões do Android 13+.
- **Offline-first (`Rule 4.5`):** Histórico de downloads e fila local persistidos em SQLite com consultas parametrizadas (sem SQL concatenado).

## 4. Riscos e Mitigações
| Risco | Impacto | Mitigação |
| :--- | :--- | :--- |
| Quebra de extratores por mudança no YouTube/TikTok/X | Alto | Isolar extrator atrás de interface única; manter `yt-dlp` facilmente atualizável |
| Bloqueio / rate-limit de IP em servidor compartilhado (se Opção A) | Médio | Avaliar execução on-device (Opção B) ou cache curto de metadados + rate limit por usuário |
| Tamanho e complexidade de build nativo Android no Windows (`Rule 1.3`) | Médio | Configurar `android.overridePathCheck=true`, `JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8` e `buildStagingDirectory` fora de paths longos |
| Falha de muxing áudio+vídeo em streams adaptativos (YouTube 1080p+) | Médio | Usar `FFmpeg` (backend) ou `MediaExtractor`/`MediaMuxer` nativo no Android |
| Vazamento de stack trace ou erro cru na UI (`Rule 4.6`) | Baixo | Mapear erros para mensagens amigáveis em PT-BR e usar `SafeErrorBoundary` |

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

## 5. Auditoria de Lacunas & Evolução (Fase 2)
Mapeamento pós-MVP para elevar confiabilidade, observabilidade, testes e experiência de uso:

- **Testes atuais vs. E2E:** hoje existem 18 testes unitários (`node --test`), mas ainda falta uma suíte **E2E isolada** (`test:e2e:isolated` — `Rule 5.2`) exercitando o fluxo ponta a ponta (`URL -> CircuitBreaker -> Extrator -> SQLite isolado -> Logger`) e testes de `mediaStorage`.
- **Healthcheck & `doctor` (`Rule 5.2`):** criar `scripts/doctor.mjs` (estritamente **somente leitura**) para checar ambiente dev (`Node`, `oxlint`, `tsc`, `Java`, `ANDROID_HOME`, `app.json`) e `getHealthStatus()` no app (`yt-dlp`, `FFmpeg`, permissão de galeria, SQLite).
- **Circuit Breaker por plataforma:** isolar falhas por provedor (`tiktok`, `twitter`, `youtube`) em `src/services/circuitBreaker.ts` (`closed` / `open` / `half-open`) com cooldown configurável para evitar falhas em cascata.
- **Observabilidade (Erro vs. Experiência):** substituir comentários stub no `SafeErrorBoundary` e descartes em `mapExtractorError` por um logger estruturado privado (`src/observability/logger.ts`), separando eventos de `experience` (fluxo normal do usuário) de `error` (falha técnica sanitizada, sem PII/stack trace na UI).
- **Identidade visual & Atalho Desktop:** criar logo/ícone oficial do Media Box (`.png` + `.ico`) e scripts `scripts/install-desktop-shortcut.ps1` + `scripts/launch-media-box.ps1` seguindo o padrão do `savano-store`.
- **UX de Download:** suporte a MP3 além de M4A, botão "Abrir/Compartilhar" após baixar, detecção opcional de link no clipboard ao focar o app e modal de diagnóstico local ("Saúde do App").

## 6. Frente de Performance, Timeouts & Fallback (Fase 3)
Diagnóstico em emulador Android revelou travamentos quando links contêm parâmetros de playlist (`&list=RD...`) ou quando `updateYtDlp()` concorre na mesma fila de thread de `getMediaInfo()`:
- **Timeouts explícitos:** `25s` em `getMediaInfo`, `30s` em `updateYtDlp` e `300s` em `downloadMedia` na camada JS (`withTimeout`) + `--socket-timeout 15 --retries 2 --force-ipv4 --no-playlist` no nativo, impedindo skeleton/loading infinito.
- **Isolamento de filas nativas:** separar `updateExecutor` do pool `executor` (2 threads) com `ensureInitialized()` `@Synchronized` para que auto-checks de atualização nunca bloqueiem buscas do usuário.
- **Cache em memória de metadados (TTL 10 min):** evitar re-extração de Python/rede quando o usuário troca entre Vídeo/Áudio ou busca o mesmo link novamente.
- **Próximos ganhos mapeados (`MB-24`, `MB-25`):** virtualização da lista de downloads com `FlatList` para históricos grandes e botão de cancelamento ativo de processo em andamento (`YoutubeDL.destroyProcessById`).

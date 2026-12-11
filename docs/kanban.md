# Kanban — Media Box (`Rule 3.2`)

> **Convenção (`Rule 5.6`):** Nenhum cartão vai para `Concluído` sem atender `oxlint`, `tsc --noEmit`, testes unitários em ambiente isolado e validação nativa quando aplicável.

## A Fazer (Backlog Priorizado)

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
| — | — | — | — |

## Em Progresso

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
| — | — | — | — |

## Concluído

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
| MB-37 | P0 | Remodelagem Frontend Craft & Anti-AI-Slop (*Obsidian Emerald* — Estúdio de Mídia / Instrumento Industrial) + elementos sazonais de Natal | `docs/design-preview.html`, `docs/style-guide.md`, `AnimatedBrandLogo` vetorial, `progressFormatter`, `seasonal`, correções de clipboard/fila/MIME, `oxlint`, `tsc`, `55` testes `node --test`, `e2e:isolated`, `doctor` e Playwright + `@axe-core/playwright` com `0` violações AA |
| MB-00 | P0 | Onboarding do repositório com `savano-playbook` (`AGENTS.md`, `.savano-playbook/`, skills, hooks, template de PR) + estudo exploratório | Estrutura completa sincronizada, `docs/backlog-exploratorio.md` e `docs/kanban.md` criados |
| MB-01 | P0 | Decidir arquitetura do motor (On-device Android vs API `yt-dlp`) e registrar ADR | Decisão on-device registrada em `docs/adr-001-motor-download.md` |
| MB-02 | P0 | Inicializar projeto Expo/React Native TypeScript com `oxlint`, `tsconfig` `strict: true` e `SafeErrorBoundary` | `oxlint`, `tsc --noEmit` e `node --test` verdes com `SafeErrorBoundary` na raiz |
| MB-03 | P0 | Criar módulo de validação e sanitização de URLs (TikTok, Twitter/X, YouTube) com Zod + Anti-SSRF | `src/domain/urlValidator.ts` com 6 testes `node --test` passando |
| MB-04 | P0 | Implementar serviço/adaptador de extração de metadados (`getMediaInfo`: título, duração, thumbnail, formatos vídeo/áudio) | `src/domain/mediaTypes.ts`, `src/services/mediaExtractor.ts`, `MediaBoxYtDlpModule.kt` compilado via Gradle (`:app:compileDebugKotlin`) e 7 testes passando |
| MB-05 | P0 | Construir tela principal ("Colar link" + botão Colar da área de transferência + seleção Vídeo/Áudio + qualidade) | `src/screens/HomeScreen.tsx` com `KeyboardAvoidingView` + `ScrollView`, `oxlint` e `tsc --noEmit` limpos |
| MB-06 | P0 | Implementar download com progresso e salvamento no Scoped Storage (`Movies/MediaBox` e `Music/MediaBox`) | `src/storage/mediaStorage.ts` integrado ao progresso em tempo real e `expo-media-library` |
| MB-07 | P1 | Persistir histórico de downloads em SQLite parametrizado com retry offline | `src/storage/historyDb.ts` sem concatenação SQL (`Rule 4.5`) e 4 testes `node:sqlite` passando |
| MB-08 | P1 | Adicionar suporte a compartilhamento direto do Android ("Compartilhar para Media Box") via Intent Filter | `ACTION_SEND` (`text/plain`) no `withYtDlpAndroid.js`, `getSharedText` em Kotlin e `src/hooks/useShareIntent.ts` |
| MB-09 | P1 | Configurar pipeline de build APK release Windows (`Rule 1.3`) + `scripts/build-mobile-release.ps1` + `release-manifest.json` | `scripts/build-mobile-release.ps1` e `withYtDlpAndroid.js` validados com `expo prebuild` + Gradle |
| MB-10 | P2 | Criar CI no GitHub Actions (`oxlint`, `tsc`, `node --test`) com `permissions: contents: read` (`Rule 3.6`) | `.github/workflows/ci.yml` criado com `permissions: contents: read` |
| MB-11 | P2 | Publicar primeira release v0.1.0 via `gh release` e cadastrar na Savano Store (`Rule 2.2`–`Rule 2.3`) | Repositório público, keystore externa em `../media-box-keys/`, APK `v0.1.0` assinado (`apksigner`), release publicada e `savano-store/catalog/catalog.json` atualizado |
| MB-26 | P1 | Adicionar suporte a links do Instagram (`instagram.com`, `instagr.am`) e preparar `v0.2.0` (`versionCode: 101`) | `urlValidator`, `mediaTypes`, `circuitBreaker`, `healthcheck`, `logger`, telas, `app.json` e `39` testes `node --test` + `oxlint` + `tsc` verdes |
| MB-27 | P0 | Corrigir `Array#toSorted()` no Hermes, fechar teclado ao colar, adicionar trava `hermesCompat.test.mjs` + `scripts/test-release-e2e.ps1` (`v0.2.1`) | `oxlint` (0 warnings), `tsc`, `40` testes `node --test` e E2E real no emulador passando antes de publicar `v0.2.1` |
| MB-19 | P2 | Exportar/limpar logs sanitizados direto na aba `Analytics` (Telemetria Fase 1) | Botões **Copiar** (JSON sanitizado via `expo-clipboard`) e **Limpar** (`appLogger.clear()`) na aba `Analytics` |
| MB-28 | P2 | Fila offline de telemetria sanitizada para servidor/túnel local (Telemetria Fase 2) | `telemetry_queue` no SQLite (`telemetryQueue.ts`), `telemetryClient.ts` (HTTPS + anti-SSRF + timeout `3s`), opt-in na aba `Analytics`, `scripts/telemetry-receiver.mjs` e 4 testes `node --test` |
| MB-30 | P1 | Botão **Direto** (pula `getMediaInfo` e baixa na melhor qualidade) + benchmark real no emulador | `HomeScreen.tsx` + `MediaBoxYtDlpModule.kt` (`--concurrent-fragments 4`, skip `getInfo` duplicado) |
| MB-18 | P2 | Banner discreto de link detectado no clipboard ao abrir o app | `HomeScreen.tsx` sugere colar link válido sem sobrescrever input sem clique |
| MB-31 | P1 | Limpeza automática do cache temporário após `saveToDownloads` e órfãos na inicialização | `MediaBoxYtDlpModule.kt` (`pruneOrphanedCacheFiles` + delete pós-cópia) |
| MB-32 | P0 | Cancelamento robusto de download (mesmo após limpar link) + `onNewIntent` no `MainActivity.kt` | `handleCancelDownload` + `MainActivity.kt` (`onNewIntent`) |
| MB-33 | P1 | Remover parâmetros de rastreamento (`si`, `igsh`, `utm_*`) no `urlValidator.ts` | 1 novo teste em `urlValidator.test.mjs` |
| MB-34 | P1 | Modal escuro de resultado do download + seletor `M4A / MP3` + tamanho estimado + dica de share + multisseleção com checkbox e `Limpar` por filtro | `HomeScreen.tsx` + `DownloadsTab.tsx` + `--write-info-json` para capa/título no `Direto` |
| MB-35 | P1 | Chave efêmera `X-MediaBox-Key` no QR Code, corte de trecho (`--download-sections`) e `mediaCache.ts` SQLite | `start-telemetry.ps1`, `telemetry-receiver.mjs`, `telemetryClient.ts`, `mediaCache.ts` e `46` testes `node --test` |
| MB-36 | P1 | Notificação dedicada ao concluir/falhar download + `POST_NOTIFICATIONS`, fila sequencial, `mediaCache` conectado e checagem de update na Savano Store | `MediaBoxYtDlpModule.kt` (`mediabox_downloads_done`), `HomeScreen.tsx` (fila sequencial), `storeUpdateCheck.ts` e `49` testes `node --test` + Kotlin + bundle verdes |
| MB-12 | P0 | Implementar logger estruturado privado diferenciando `error` vs `experience` | `src/observability/logger.ts` integrado ao `NativeMediaExtractor`, `SafeErrorBoundary` e `AnalyticsTab` (6 testes passando) |
| MB-13 | P0 | Implementar Circuit Breaker por plataforma (`tiktok`, `twitter`, `youtube`) | `src/services/circuitBreaker.ts` integrado ao `NativeMediaExtractor` e `AnalyticsTab` (6 testes passando) |
| MB-14 | P0 | Criar script `doctor` somente-leitura e healthcheck interno | `npm run doctor` (`10 OK, 0 WARN, 0 FAIL`) + `src/services/healthcheck.ts` (3 testes passando) |
| MB-15 | P1 | Criar suíte E2E isolada (`test:e2e:isolated`) | `npm run test:e2e:isolated` passando em SQLite temporário isolado |
| MB-16 | P1 | Ícone oficial do Media Box + atalho na Área de Trabalho | `assets/icon.png`, `assets/media-box.ico` e `C:\Users\savio\Desktop\Media Box.lnk` criados |
| MB-17 | P1 | Evoluir UX de download (tamanhos, abrir/compartilhar mídia salva) | `expo-sharing` integrado na aba `Baixar` e na aba `Downloads` |
| MB-20 | P0 | Style Guide `Obsidian Emerald`, fontes customizadas, logo animada e 3 abas | `src/theme/tokens.ts`, `AnimatedBrandLogo`, `Space Grotesk` + `Plus Jakarta Sans` e 3 abas |
| MB-21 | P1 | Notificação de progresso de download no Android | `NotificationChannel` e barra de progresso em `MediaBoxYtDlpModule.kt` compilados via Gradle |
| MB-22 | P0 | Bateria real de testes de download (`yt-dlp`) | `scripts/test-real-downloads.mjs` validado com `yt-dlp` `v2026.11.23` |
| MB-23 | P0 | Timeouts explícitos, `--no-playlist`, `--force-ipv4`, pool isolado e cache TTL 10min | Sem loading infinito em URLs com playlist/IPv6 e concorrência isolada de `updateYtDlp` |
| MB-24 | P1 | Virtualizar lista de downloads (`FlatList`) + deduplicação de buscas em voo | `DownloadsTab` com `FlatList` e `inFlightGetInfo` em `NativeMediaExtractor` |
| MB-25 | P1 | Botão cancelar download em andamento (`destroyProcessById`) | `cancelActiveDownload()` no Kotlin/JS e botão na `HomeScreen` |

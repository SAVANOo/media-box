# Kanban — Media Box (`Rule 3.2`)

> **Convenção (`Rule 5.6`):** Nenhum cartão vai para `Concluído` sem atender `oxlint`, `tsc --noEmit`, testes unitários em ambiente isolado e validação nativa quando aplicável.

## A Fazer (Backlog Priorizado)

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
| MB-20 | P0 | Consolidar Style Guide (`Obsidian Emerald`), fonte customizada (`Space Grotesk` + `Plus Jakarta Sans`), logo animada, ícones e navegação em 3 abas (`Baixar`, `Downloads`, `Analytics`) | `src/theme/tokens.ts`, `AnimatedBrandLogo`, 3 abas, ícones oficiais em `assets/` e `oxlint`/`tsc` limpos |
| MB-21 | P1 | Exibir progresso do download na notificação do Android (`NotificationCompat` + `POST_NOTIFICATIONS`) | Notificação persistente com barra de progresso durante `downloadMedia` no Kotlin |
| MB-22 | P0 | Executar bateria real de testes de download (YouTube, TikTok e Twitter/X — vídeo e áudio) | Script `scripts/test-real-downloads.mjs` validando extração de metadados e download real com `yt-dlp` |
| MB-12 | P0 | Implementar logger estruturado privado diferenciando `error` vs `experience` (`Rule 4.6`, `Rule 4.7`) | `src/observability/logger.ts` integrado ao `SafeErrorBoundary` e `HomeScreen`, com testes de sanitização sem vazar stack trace/PII |
| MB-13 | P0 | Implementar Circuit Breaker por plataforma (`tiktok`, `twitter`, `youtube`) | `src/services/circuitBreaker.ts` (`closed`/`open`/`half-open`) integrado ao `NativeMediaExtractor` e testado com `node --test` |
| MB-14 | P0 | Criar script `doctor` somente-leitura (`Rule 5.2`) e healthcheck interno do app | `npm run doctor` validando ambiente sem alterar arquivos + `getHealthStatus()` cobrindo `yt-dlp`, `FFmpeg`, SQLite e permissão |
| MB-15 | P1 | Criar suíte E2E isolada (`test:e2e:isolated`) e testes de `mediaStorage` (`Rule 5.2`) | `npm run test:e2e:isolated` cobrindo fluxo completo em banco temporário isolado |
| MB-16 | P1 | Gerar ícone oficial do Media Box + atalho na Área de Trabalho (`install-desktop-shortcut.ps1` + `launch-media-box.ps1`) | Ícones oficiais em `assets/` e atalho funcional na Área de Trabalho no padrão `savano-store` |
| MB-17 | P1 | Evoluir UX de download (opção MP3, abrir/compartilhar mídia salva e tamanho estimado) | Usuário escolhe MP4/M4A/MP3 e abre/compartilha o arquivo direto do card de sucesso |
| MB-18 | P2 | Banner discreto de link detectado no clipboard ao abrir o app | Sugere colar link válido de TikTok/X/YouTube sem sobrescrever input sem clique |
| MB-19 | P2 | Modal local de "Saúde do App & Diagnóstico" | Exibe status do extrator, circuit breakers e permite exportar/limpar logs sanitizados |
| MB-11 | P2 | Publicar primeira release v0.1.0 via `gh release` e cadastrar na Savano Store (`Rule 2.2`–`Rule 2.3`) | Configurar `../media-box-keys/keystore.properties` + `release.keystore`, rodar `scripts/build-mobile-release.ps1` e publicar na Savano Store quando decidir abrir o repositório (`Rule 3.11`) |

## Em Progresso

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
| — | — | — | — |

## Concluído

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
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

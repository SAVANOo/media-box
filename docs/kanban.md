# Kanban — Media Box (`Rule 3.2`)

> **Convenção (`Rule 5.6`):** Nenhum cartão vai para `Concluído` sem atender `oxlint`, `tsc --noEmit`, testes unitários em ambiente isolado e validação nativa quando aplicável.

## A Fazer (Backlog Priorizado)

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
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

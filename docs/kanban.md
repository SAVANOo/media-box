# Kanban — Media Box (`Rule 3.2`)

> **Convenção (`Rule 5.6`):** Nenhum cartão vai para `Concluído` sem atender `oxlint`, `tsc --noEmit`, testes unitários em ambiente isolado e validação nativa quando aplicável.

## A Fazer (Backlog Priorizado)

| ID | Prioridade | Cartão | Critério de verificação |
| :--- | :--- | :--- | :--- |
| MB-03 | P0 | Criar módulo de validação e sanitização de URLs (TikTok, Twitter/X, YouTube) com Zod + Anti-SSRF | Testes `node --test` cobrindo URLs válidas, encurtadores, HTTP, IPs privados/loopback e domínios inválidos |
| MB-04 | P0 | Implementar serviço/adaptador de extração de metadados (`getMediaInfo`: título, duração, thumbnail, formatos vídeo/áudio) | Contrato Zod validado com mocks e teste de integração com 1 link público de cada plataforma |
| MB-05 | P0 | Construir tela principal ("Colar link" + botão Colar da área de transferência + seleção Vídeo/Áudio + qualidade) | `KeyboardAvoidingView` + `ScrollView`, feedback de carregamento e erro amigável em PT-BR |
| MB-06 | P0 | Implementar download com progresso e salvamento no Scoped Storage (`Movies/MediaBox` e `Music/MediaBox`) | Arquivo baixado reproduzível na galeria/player nativo do Android com notificação de progresso |
| MB-07 | P1 | Persistir histórico de downloads em SQLite parametrizado com retry offline | Testes unitários em `DB_PATH` isolado verificando inserção, listagem e remoção sem SQL concatenado |
| MB-08 | P1 | Adicionar suporte a compartilhamento direto do Android ("Compartilhar para Media Box") via Intent Filter | Compartilhar um link do TikTok/X/YouTube abre o app já com a URL preenchida |
| MB-09 | P1 | Configurar pipeline de build APK release Windows (`Rule 1.3`) + `scripts/build-mobile-release.ps1` + `release-manifest.json` | `apksigner verify --verbose --print-certs` válido (v2/v3) e `release-manifest.json` completo |
| MB-10 | P2 | Criar CI no GitHub Actions (`oxlint`, `tsc`, `node --test`) com `permissions: contents: read` (`Rule 3.6`) | Workflow verde em PR seguindo `.github/pull_request_template.md` |
| MB-11 | P2 | Publicar primeira release v0.1.0 via `gh release` e cadastrar na Savano Store (`Rule 2.2`–`Rule 2.3`) | APK disponível na Savano Store com SHA-256 verificado |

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

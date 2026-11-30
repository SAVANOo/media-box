# ADR-001: Motor de Download On-Device no Android (`yt-dlp` + `FFmpeg` / `MediaMuxer`)

- **Status:** Aceito
- **Data:** 2026-11-30
- **Cartão:** `MB-01`

## Contexto
O Media Box precisa baixar **vídeo** e **áudio** de **TikTok**, **Twitter/X** e **YouTube** apenas colando o link, sem anúncios e sem custo de infraestrutura paga.

### Por que não GitHub Pages?
O GitHub Pages serve apenas conteúdo estático (HTML/CSS/JS). Ele não executa Python, `yt-dlp` ou `FFmpeg` no servidor, e requisições diretas do navegador para as plataformas alvo esbarram em CORS e desafios de assinatura.

## Decisão
Adotar arquitetura **100% On-Device no Android** usando **Expo / React Native (Development Build)** integrado a um módulo nativo Kotlin com **`yt-dlp` embarcado** (`youtubedl-android` / CPython ARM64) + **`FFmpeg` / `MediaMuxer`** para muxing de streams adaptativos e extração de áudio (`MP3`/`M4A`).

### Atualização do extrator sem novo APK
O módulo nativo deve suportar atualização sob demanda do pacote `yt-dlp` a partir das releases oficiais verificadas no GitHub, permitindo corrigir quebras de extratores (especialmente YouTube) sem exigir publicação imediata de novo APK na Savano Store.

## Consequências
- **Positivas:**
  - Custo zero de servidor e sem limite de banda/horário.
  - Privacidade total: downloads acontecem diretamente no IP e aparelho do usuário.
  - Distribuição direta via GitHub Releases + Savano Store (que já usa GitHub Pages para o catálogo).
- **Trade-offs:**
  - APK maior (~15–25 MB extras para runtime Python/FFmpeg `arm64-v8a`).
  - Requer build nativo Android (Gradle / Development Build, sem Expo Go), seguindo `Rule 1.3` no Windows.

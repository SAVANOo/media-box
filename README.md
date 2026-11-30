<div align="center">

<img src="./assets/icon.png" alt="Media Box" width="112" height="112" />

# Media Box

**Baixe vídeos e áudios de TikTok, Twitter/X e YouTube direto no seu Android — sem anúncios, sem rastreadores e sem servidores intermediários.**

![Platform](https://img.shields.io/badge/Android-arm64--v8a-3DDC84?style=flat-square&logo=android&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-React%20Native-0F172A?style=flat-square&logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![CI](https://img.shields.io/github/actions/workflow/status/SAVANOo/media-box/ci.yml?branch=main&label=CI&style=flat-square)

</div>

---

## Por que usar o Media Box?

| Recurso | Como funciona no Media Box |
| :--- | :--- |
| **TikTok, Twitter/X e YouTube** | Cole o link (ou compartilhe direto do app) para extrair mídia pública com seleção de qualidade. |
| **Vídeo & Áudio** | Salve vídeos em MP4 ou extraia apenas o áudio em MP3/M4A diretamente na pasta de mídia do aparelho. |
| **Zero Anúncios** | Interface limpa, direta ao ponto e sem banners, pop-ups ou redirecionamentos. |
| **100% On-device** | Todo o processamento acontece localmente no seu Android, garantindo privacidade e custo zero de servidor. |
| **Histórico Offline** | Downloads registrados localmente em SQLite para consulta rápida e reutilização mesmo sem conexão. |

---

<details>
<summary><strong>Detalhes Técnicos, Arquitetura e Comandos de Desenvolvimento</strong></summary>

### Arquitetura

- **App Mobile:** Expo / React Native com TypeScript (`strict: true`) e `SafeErrorBoundary` na raiz.
- **Motor On-Device (`ADR-001`):** Extração e muxing executados localmente no Android (`yt-dlp` embarcado + `FFmpeg` / `MediaMuxer`), sem backend externo.
- **Armazenamento & Histórico:** Salvamento via Scoped Storage (`Movies/MediaBox` e `Music/MediaBox`) e histórico local em `expo-sqlite` com consultas parametrizadas.
- **Validação & Segurança:** Sanitização estrita de URLs com Zod + proteção anti-SSRF antes de qualquer requisição.

### Comandos de Desenvolvimento

```bash
# Instalar dependências
npm ci

# Lint (oxlint)
npm run lint

# Verificação de tipos (TypeScript)
npm run typecheck

# Testes unitários (node --test)
npm test
```

### Build Android Release (Windows)

```powershell
# Requer keystore externa em ../media-box-keys/ (UTF-8 sem BOM)
.\scripts\build-mobile-release.ps1
```

### Documentação do Projeto

- [Estudo Exploratório (`docs/backlog-exploratorio.md`)](./docs/backlog-exploratorio.md)
- [Quadro Kanban (`docs/kanban.md`)](./docs/kanban.md)
- [ADR-001 — Motor de Download On-Device (`docs/adr-001-motor-download.md`)](./docs/adr-001-motor-download.md)

</details>

# Style Guide Oficial — Media Box (`Rule 3.12`)

Direção visual aprovada: **Variante B — Obsidian Emerald** (estúdio de áudio e vídeo, alto contraste, zero anúncios).

## 1. Paleta de Cores (WCAG AA ≥ 4.5:1)
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `bg` | `#09090B` | Fundo principal das telas |
| `surface` | `#18181B` | Cards, modais e barra de abas |
| `inputBg` | `#09090B` | Campos de texto e chips inativos |
| `border` | `#27272A` | Bordas sutis de cards e divisores |
| `text` | `#FAFAFA` | Títulos e texto principal |
| `muted` | `#A1A1AA` | Subtítulos, metadados e placeholders |
| `primary` | `#10B981` | Ação principal, progresso, destaque ativo |
| `primaryText` | `#052E16` | Texto sobre botão primário `#10B981` |
| `chipActiveBg` | `#064E3B` | Fundo de chip/aba selecionada |
| `chipActiveText` | `#D1FAE5` | Texto de chip selecionado |
| `danger` | `#EF4444` | Erros críticos e estado `open` do circuit breaker |
| `warning` | `#F59E0B` | Alertas e estado `half-open` |
| `success` | `#10B981` | Estado `closed` (saudável) e download salvo |

## 2. Tipografia
- **Display / Títulos:** `SpaceGrotesk_700Bold` (`@expo-google-fonts/space-grotesk`)
- **Corpo / Botões:** `PlusJakartaSans_500Medium` / `PlusJakartaSans_700Bold` (`@expo-google-fonts/plus-jakarta-sans`)
- **Monospace (URLs / Logs / Tamanhos):** fonte monoespaçada do sistema em `12px`–`13px`.

## 3. Navegação & Arquitetura de Telas
- **3 Abas inferiores:**
  1. **Baixar:** Colar link / Clipboard / Share Intent + preview dinâmico com resoluções/qualidades reais do vídeo + barra de progresso.
  2. **Downloads:** Histórico SQLite completo, filtro rápido, abrir/compartilhar mídia salva e retry offline.
  3. **Analytics & Status:** Saúde dos extratores (**TikTok**, **Twitter/X**, **YouTube**), estado dos **Circuit Breakers**, separação de **Erros Técnicos vs. Experiências**, versão do `yt-dlp` e botão de atualização.

## 4. Logo, Animação & Ícones
- **Logo:** Caixa/cubo geométrico com seta de download direta em `#10B981` sobre `#09090B` (`assets/icon.png` + `assets/media-box.ico`).
- **Animação do Logo:** `AnimatedBrandLogo` com entrada suave + pulso contínuo discreto durante busca/download.
- **Ícones da UI (`@expo/vector-icons` / Ionicons):** `clipboard-outline`, `close-circle-outline`, `search-outline`, `videocam-outline`, `musical-notes-outline`, `download-outline`, `refresh-outline`, `shield-checkmark-outline`, `analytics-outline`, `folder-open-outline`.

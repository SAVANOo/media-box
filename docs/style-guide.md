# Style Guide Oficial — Media Box (`Rule 3.12`)

Direção visual aprovada: **Estúdio de Mídia / Instrumento Industrial — Obsidian Emerald** (alto contraste, zero anúncios, precisão tátil).

## 1. Paleta de Cores (WCAG AA ≥ 4.5:1)
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `bg` | `#09090B` | Fundo principal das telas |
| `surface` | `#18181B` | Cards, modais e barra de abas |
| `surfaceElevated` | `#1F1F24` | Superfícies elevadas e chips interativos em foco |
| `inputBg` | `#09090B` | Campos de texto e chips inativos |
| `border` | `#27272A` | Bordas sutis de cards e divisores |
| `borderInput` | `#3F3F46` | Borda de inputs com contraste ≥ 3:1 para foco/contorno |
| `borderFocus` | `#10B981` | Borda de foco ativo em campos de texto |
| `text` | `#FAFAFA` | Títulos e texto principal |
| `muted` | `#A1A1AA` | Subtítulos, metadados e placeholders |
| `primary` | `#10B981` | Ação principal, progresso, destaque ativo |
| `primaryText` | `#052E16` | Texto sobre botão primário `#10B981` |
| `primaryOnTint` | `#6EE7B7` | Texto/ícone esmeralda sobre superfícies escuras/tintadas (`≥ 7.8:1` em `#064E3B`) |
| `chipActiveBg` | `#064E3B` | Fundo de chip/aba selecionada |
| `chipActiveText` | `#D1FAE5` | Texto de chip selecionado |
| `danger` | `#EF4444` | Bordas e ícones de alerta crítico |
| `dangerBg` | `#450A0A` | Fundo de alertas e erro |
| `dangerText` | `#FECACA` | Texto de erro e botão cancelar (`≥ 4.5:1`) |
| `warning` | `#F59E0B` | Alertas e verificação de instabilidade |
| `success` | `#10B981` | Estado saudável e download salvo |

## 2. Tipografia & Números Tabulares
- **Display / Títulos:** `SpaceGrotesk_700Bold` (`700`) via `@expo-google-fonts/space-grotesk`
- **Corpo / Botões:** `PlusJakartaSans_400Regular` (`400`), `PlusJakartaSans_600SemiBold` (`600`), `PlusJakartaSans_700Bold` (`700`) via `@expo-google-fonts/plus-jakarta-sans`
- **Monospace (URLs / Corte de trecho / Logs):** fonte monoespaçada do sistema em `12px`–`13px`.
- **Tabular Nums (`fontVariant: ["tabular-nums"]`):** obrigatório em porcentagens, velocidade (`MB/s`), ETA, duração (`mm:ss`), datas relativas e contadores.

## 3. Espaçamentos & Raios Concêntricos
- **Espaçamentos:** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `xxl: 24`.
- **Raios Concêntricos (`R_externo = R_interno + padding`):**
  - `card`: `20` (com `cardPadding: 12` → `inner: 8`)
  - `modal`: `24` (com `preview: 12` → `thumb: 6`)
  - `sm: 8`, `md: 10`, `lg: 14`, `pill: 9999`
- **Alvos de toque:** mínimo `44×44px` em botões, chips e controles de ação.

## 4. Navegação & Arquitetura de Telas
- **3 Abas inferiores (`Baixar`, `Downloads`, `Ajustes`):**
  1. **Baixar:** Fluxo 1-toque de clipboard (plataforma detectada + `"Baixar agora"` + `"Escolher"` + dispensar), seletor Vídeo (`MP4`) / Áudio (`M4A` / `MP3`), corte de trecho opcional (`mm:ss-mm:ss`), preview dinâmico em grade de 2 colunas com resoluções/FPS (`1080p60`), progresso semântico em PT-BR e modal de concluído com tamanho + `"Ver em Downloads"`.
  2. **Downloads:** Histórico SQLite completo com busca local por título/plataforma, filtros rápidos (`Todos`, `Vídeo`, `Áudio`, `Falhos`), duração e data relativa, multisseleção segura, abrir/compartilhar e retry offline.
  3. **Ajustes:** Saúde & Ajustes dos extratores (**TikTok**, **Twitter/X**, **YouTube**, **Instagram**), atualização do motor de captura e do app na Savano Store, e seção expansível **Diagnóstico avançado** (telemetria remota, eventos e logs sanitizados).

## 5. Assinatura Geométrica Animada, Movimento & Ícones (`Rule 5.8`)
- **Marca Geométrica (`AnimatedBrandLogo`):** Símbolo vetorial puro em React Native (`Animated.View` + `useNativeDriver: true`) composto por moldura de caixa de mídia, seta de captura descendente e bandeja inferior.
  - `variant="splash"`: desenho sequencial suave na inicialização com fade-out ao entrar no app.
  - `variant="inline"`: modo compacto (`18–22px`) com pulso discreto de fluxo durante buscas e atualizações.
  - **Acessibilidade:** respeita `AccessibilityInfo.isReduceMotionEnabled()` no app e `@media (prefers-reduced-motion: reduce)` no preview web.
- **Ícones da UI (`@expo/vector-icons` / Ionicons):** `clipboard-outline`, `close`, `search-outline`, `flash-outline`, `videocam-outline`, `musical-notes-outline`, `cut-outline`, `download-outline`, `refresh-outline`, `shield-checkmark-outline`, `settings-outline`, `folder-open-outline`, `share-social-outline`, `trash-outline`.

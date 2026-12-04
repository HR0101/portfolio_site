---
name: Ryuto Hara Portfolio — Cosmos to Tokyo Wet Alley
colors:
  background: '#000000'
  on-background: '#f5f5f7'
  surface: '#000000'
  surface-bright: '#272729'
  surface-dim: '#0d0d10'
  surface-container-lowest: '#000000'
  surface-container-low: '#111113'
  surface-container: '#1d1d1f'
  surface-container-high: '#272729'
  surface-container-highest: '#38383a'
  on-surface: '#f5f5f7'
  on-surface-variant: '#aeaeb2'
  inverse-surface: '#ffffff'
  inverse-on-surface: '#1d1d1f'
  outline: '#76767a'
  outline-variant: '#38383a'
  primary: '#2997ff'
  on-primary: '#0d0d10'
  primary-container: '#182d47'
  on-primary-container: '#6db2ff'
  secondary: '#0066cc'
  on-secondary: '#ffffff'
  secondary-container: '#e9f0fa'
  on-secondary-container: '#0066cc'
  tertiary: '#24d4ac'
  on-tertiary: '#0d0d10'
  world-learn-dark: '#ffb829'
  world-apps-dark: '#9b6bff'
  world-hardware-dark: '#24d4ac'
  world-trust-dark: '#6db2ff'
  world-learn-light: '#a85d00'
  world-apps-light: '#6938d8'
  world-hardware-light: '#0b8468'
  world-trust-light: '#1466d6'
  light-background: '#ffffff'
  light-surface-soft: '#f5f5f7'
  light-on-surface: '#1d1d1f'
  light-on-surface-variant: '#6e6e73'
  light-outline: '#d2d2d7'
  error: '#f87171'
  on-error: '#ffffff'
typography:
  display-hero:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 76px
    fontWeight: '650'
    lineHeight: 1.26
    letterSpacing: -0.065em
  display-section:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 48px
    fontWeight: '400'
    lineHeight: 1.15
    letterSpacing: -0.045em
  headline-md:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 1.4
    letterSpacing: -0.02em
  body-base:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 1.8
    letterSpacing: 0.01em
  mono-technical:
    fontFamily: "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Monaco, monospace"
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 1.5
    letterSpacing: 0.02em
rounded:
  sm: 6px
  md: 12px
  lg: 20px
  card: 28px
  panel: 36px
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  section: 96px
---

# Design System: Ryuto Hara Portfolio (`HR0101`)

本書は本ポートフォリオサイトにおける色・書体・質感・動き・レイアウトの **唯一の正本（Single Source of Truth）** です．コード上のトークンは [src/app/globals.css](src/app/globals.css)（`@theme` プリミティブ）と [src/app/design-tokens.css](src/app/design-tokens.css)（役割別トークン），および [src/lib/world/palette.ts](src/lib/world/palette.ts)（Canvas / WebGL 用世界色）に同期しています．

---

## 1. Visual Theme & Atmosphere

**「宇宙から東京の雨上がりの路地へ降りる」** 連続体験を軸に，Apple 純正プラットフォームの静謐な設計文法と，水溜まり・点描惑星・線の正四面体という 2 系統の独自オーナメントを融合させたダーク基調ポートフォリオです．

- **既定テーマ**: **Dark Mode**（`<html class="dark">` で SSR 配信，localStorage に `light` が保存されているときのみ Light Mode へ切替）．
- **純黒 `#000000`・純白 `#ffffff` の意図**: Dark の純黒 `#000000` は Hero の宇宙天頂（`--sky-zenith`）・OLED ディスプレイ・Apple.com の展示文法とシームレスに繋ぐための意図的な選択です．Light の純白 `#ffffff` は雨上がりの明るい曇天とペールシルバーの濡れ路面に合わせた清潔な基準面です．
- **装飾の厳格な限定**: サイトの飾りは **「丸い点（点描惑星・言語ドット・フッター文字粒子）」** と **「線の三角錐（自己紹介の 3D 脳・切手印）」** の 2 種類のみとし，外部テンプレート由来の無関係な装飾を混ぜません．
- **言葉の原則**: 抽象的なキャッチコピーは置かず，GitHub の実績・公開作品・実画面・検証済みの技術事実のみで語ります．日本語 UI の句読点は全角の **`，` と `．`** に統一します（各アプリ固有ページで既存の表記方針がある箇所を除く）．

---

## 2. Color Palette & Roles

### Primary Foundation（基準面・線）

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Cosmos Black / Pure White** | `#000000` | `#ffffff` | `--site-surface` / `--color-night` / `--color-cream` | ページ基準背景・Hero 天頂の連続面 |
| **Graphite / Mist Soft** | `#1d1d1f` | `#f5f5f7` | `--site-surface-soft` / `--color-night-soft` / `--color-mist` | フッターの乾いた軒下・補助パネル |
| **Elevated Slate / White** | `#272729` | `#ffffff` | `--site-surface-raised` | 不透明カード（`SurfaceCard variant="card"`） |
| **Hairline Rule** | `#38383a` | `#e0e0e0` | `--site-line` | 1px の構造区切り線（影の代わり） |
| **Input Control Border** | `rgb(255 255 255 / 0.45)` | `rgb(0 0 0 / 0.50)` | `.contact-input` | フォーム入力枠（WCAG 1.4.11 準拠：周囲比 3.9〜4.5:1） |

### Accent & Interactive（操作の色）

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Action Blue** | `#2997ff` | `#0066cc` | `--site-accent` / `--color-accent-dark` / `--color-accent` | 押せるテキストリンク・ナビ現在地マーカー・選択状態 |
| **Primary Fill / Focus Ring** | `#2997ff` | `#0071e3` | `--site-focus` / `--color-accent-strong` | プライマリボタン塗り・フォーカスリング |
| **Soft Selection Tint** | `#182d47` | `#e9f0fa` | `--site-accent-soft` | 押下中・選択中タブの淡い面 |

### 4 World Colors（章・装飾専用．`lib/world/palette.ts` と完全同期）

| Chapter | Dark | Light | CSS Token | 担当セクション |
|---|---|---|---|---|
| **Learn（学ぶ・金）** | `#ffb829` | `#a85d00` | `--world-learn` | About / Profile / Works / Python |
| **Apps（アプリ・紫）** | `#9b6bff` | `#6938d8` | `--world-apps` | Projects（Apps）/ Swift |
| **Hardware（組込み・緑青）** | `#24d4ac` | `#0b8468` | `--world-hardware` | Skills / GitHub / C・Arduino / Contributions |
| **Trust（信頼・青）** | `#6db2ff` | `#1466d6` | `--world-trust` | Hero / Contact / TypeScript・Next.js |

> **境界ルール**: 各アプリ詳細ページ（`src/app/apps/{arkserver,bustimeapp,ekihub,subghost,tsumugi}/`）は各製品ブランド固有の配色をモジュール内で完結させて管理し，サイト共通トークンを強制上書きしません．

### Typography & Text Hierarchy

| Role | Dark | Light | CSS Token | 用途 |
|---|---|---|---|---|
| **Primary Ink** | `#f5f5f7` | `#1d1d1f` | `--site-ink` | 見出し・本文・主要ラベル |
| **Muted Ink** | `#aeaeb2` | `#6e6e73` | `--site-muted` / `--color-night-subtle` / `--color-subtle` | 補足説明・メタ情報 |
| **Float Muted Ink** | `#c8c8ce` | `#4b4b52` | `.float` 内 `--float-muted` | 水溜まり上に直接置く枠なし文字（4.5:1+ 確保） |

---

## 3. Typography Rules

- **フォントファミリー（外部 Web フォント不使用・OS 純正）**:
  - **Sans (`--font-sans`)**: `-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Segoe UI', 'Yu Gothic Medium', 'Yu Gothic', 'Noto Sans JP', 'Meiryo', sans-serif`
  - **Mono (`--font-mono`)**: `ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Monaco, 'Courier New', monospace`
- **サイズ・太さ階層**:
  - **Hero H1**: `clamp(42px, 5.1vw, 76px)` / `weight: 650` / `letter-spacing: -0.065em`
  - **Section H2**: `weight: 400` / `letter-spacing: -0.045em`（About の章題と統一した静かな佇まい）
  - **Sub-heading H3**: `24px` / `weight: 600`（必ず親 `H2` 以下に保ち，装飾的な大文字氏名等は `<p>` を使う）
  - **Body**: `14px–16px` / `line-height: 1.8` / `font-feature-settings: 'palt' 1` / `text-wrap: pretty`
  - **最小文字サイズ下限**: 実画面の可読文字は原則 **`11px` 以上**．数値・時計・件数は **`font-variant-numeric: tabular-nums`** を必須とする．

---

## 4. Component Stylings

### Surfaces（2 つの面 + 枠なし float）
1. **Wet Glass (`.glass` / `.glass-dense` / `.glass-tinted`)** — [src/app/refinements.css](src/app/refinements.css):
   - 濡れたガラスの質感（`backdrop-filter: blur(14px–22px) saturate(150%–170%)`，1px の繊細な縁と白リム光，ホバー／フォーカス時のみ章の色で灯る）．
   - 影は原則付けず（`--site-shadow-card: none`），**製品画像・アプリアイコンのみ** `--site-shadow-product` を許可する．
2. **Opaque Card (`SurfaceCard variant="card"`)** — [src/components/SurfaceCard.module.css](src/components/SurfaceCard.module.css):
   - 角丸 `--site-radius-card`（`28px`），1px 罫線 `--site-line`，情報密度の高い再生履歴や CTA バーに使用．
3. **Frameless Float (`SurfaceCard variant="float"`)**:
   - 枠・背景板を持たず水溜まり上に直接文字を配置．`puddleShaders` の `textMask` が文字ブロック裏の反射ハイライトを自動で和らげ，CSS の `--float-halo` と合わせて視認性を担保する．

### Buttons & Controls
- プライマリ CTA はピル型（`rounded-full`），最小タッチターゲット **`44×44px`**（フッターナビ含む）．
- 押下時は `.press-effect` で `scale(0.95)`・`120ms`．`transition: all` は禁止し，遷移プロパティを明示する．

### Navigation & Forms
- **Navbar**: 固定高 `64px`，スクロールで半透明ガラス化．メガメニュー・モバイルメニューともに `overscroll-behavior: contain` で背面スクロール貫通を防止．
- **Contact フォーム**: 28px 角丸＋`overflow: clip` 内に収めた `::before` 4 色エアメール帯．入力欄は `16px` 相当のズーム防止サイズ＋周囲比 3.9〜4.5:1 の明確な境界線．

### Technical Diagrams（エディトリアル SVG 図解）
- 最大 7 ノード・直交コネクタ（`rx=6`・角丸エルボー `r=8`）・影なし・焦点色 1〜2 色・`role="img"` + `<title>` / `<desc>` 必須・4px 格子整合．

---

## 5. Layout Principles

- **グリッドと余白**: 4px 基準単位（`4 / 8 / 12 / 16 / 24 / 32 / 48 / 64`），コンテナ最大幅 `max-w-6xl`（`1152px`，Hero は `1500px`）．
- **横はみ出し防御**: `html, body` に `overflow-x: clip`（`position: sticky` を壊さない）と `viewportFit: 'cover'` を標準適用．
- **モバイル基準**: `320px`・`390px` で横溢れゼロ，CTA と装飾（惑星等）は垂直領域を分離して干渉させない．
- **動きの共通規約**:
  - 曲線：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`，`--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`，`--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`（`ease-in` は不使用）．
  - 時間：`--dur-press: 120ms` / `--dur-fast: 160ms` / `--dur-base: 240ms` / `--dur-slow: 420ms` / `--dur-enter: 640ms`．
  - OS の `prefers-reduced-motion: reduce` およびサイト内「動きを止める」スイッチ（`html[data-motion-paused="true"]`）の双方で全連続演出を静止させる．

---

## 6. Design System Notes for Stitch & AI Agents

### Language to Use
- *"Pure cosmos black (`#000000`) descending into a rain-slicked Tokyo night alley with soft reflections, frosted wet-glass panels (`28px` radius, hairline borders, zero drop shadows), and Apple system Japanese typography (`Hiragino Sans` + `SF Pro`)."*
- *"Editorial restraint: no marketing slogans, no generic gradient cards, no glowing cyan/purple SaaS clichés. Color appears only as Action Blue (`#2997ff` / `#0066cc`) for controls and the 4 subtle World Accents for chapter markers."*

### Guardrails for Future Changes
1. 新しい色・余白・動きを足す前に必ず [src/app/globals.css](src/app/globals.css) と [src/app/design-tokens.css](src/app/design-tokens.css) の既存トークンを再利用すること．
2. `transition: all`，絵文字アイコン，11px 未満の本文，3:1 未満の入力枠，24px 未満のクリック領域を新規に持ち込まないこと．
3. 変更後は必ず Dark / Light × Desktop (`1440px`) / Mobile (`390px`, `320px`) × `reduced-motion` で目視検証すること．

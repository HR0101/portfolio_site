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
  primary: '#f5f5f7'
  on-primary: '#1d1d1f'
  primary-container: '#2c2c2e'
  on-primary-container: '#f5f5f7'
  secondary: '#1d1d1f'
  on-secondary: '#ffffff'
  secondary-container: '#ececee'
  on-secondary-container: '#1d1d1f'
  card-dark: 'rgb(15 15 18 / 0.86)'
  card-line-dark: 'rgb(255 255 255 / 0.14)'
  card-light: 'rgb(252 252 254 / 0.89)'
  card-line-light: 'rgb(29 29 31 / 0.18)'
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
    fontWeight: '700'
    lineHeight: 1.26
    letterSpacing: -0.065em
  display-section:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 48px
    fontWeight: '600'
    lineHeight: 1.15
    letterSpacing: -0.045em
  headline-md:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 1.4
    letterSpacing: -0.02em
  body-base:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 15px
    fontWeight: '500'
    lineHeight: 1.8
    letterSpacing: 0.01em
  mono-technical:
    fontFamily: "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Monaco, monospace"
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 1.5
    letterSpacing: 0.02em
rounded:
  tag: 2px
  card: 2px
  panel: 2px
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
| **Elevated Slate / White** | `#272729` | `#ffffff` | `--site-surface-raised` | 補助パネルの基準面 |
| **Hairline Rule** | `#38383a` | `#e0e0e0` | `--site-line` | 1px の構造区切り線（影の代わり） |
| **Input Control Border** | `rgb(255 255 255 / 0.45)` | `rgb(0 0 0 / 0.50)` | `.contact-input` | フォーム入力枠（WCAG 1.4.11 準拠：周囲比 3.9〜4.5:1） |

### Accent & Interactive（操作の色．2026-12-04 から白と黒だけ）

ユーザー指定「色を使いすぎているのでシンプルに」「白と黒だけ（青も外す）」により，UI（文字・カード・ボタン・選択状態・見出しの番号）から色をなくした．操作は**下線**と**白黒の反転**で示す．背景の演出（水溜まりに映る路地・地面に広く当たる 4 色のネオンの光（形は映さない．ピンク `#ff3d9a`・シアン `#2de2ff`・アンバー `#ffa63a`・紫 `#9d6bff`）・点描の惑星・自己紹介の脳・読み込み画面の地図・フッターの灯り）は色を残す．問い合わせの入力の誤りの赤も残す（機能の色）．

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Ink Accent** | `#f5f5f7` | `#1d1d1f` | `--site-accent` | 以前の青の受け口．いまは本文と同じ墨色．文の中のリンクは下線で見分ける |
| **Focus Ring** | `#f5f5f7` | `#1d1d1f` | `--site-focus` | キーボードの輪郭（2px） |
| **Soft Selection Tint** | `#2c2c2e` | `#ececee` | `--site-accent-soft` | 押下中・候補のホバーの淡い面 |
| **Card / Card Line** | `#141416` / `rgb(255 255 255 / 0.10)` | `#ffffff` / `rgb(29 29 31 / 0.09)` | `--site-card` / `--site-card-line` | 静かな一枚の不透明の面と髪の毛の線 |
| **Card Text** | `rgb(245 245 247 / 0.86)` / `0.60` | `rgb(29 29 31 / 0.86)` / `0.60` | `--site-card-ink` / `--site-card-muted` | カードの中の説明（濃い墨）と，ラベル・補足 |

製品の紹介ページ（`[data-product-page]`）では `--site-accent` などを以前の青へ戻している（`globals.css`）．

### 4 World Colors（背景の演出専用．`lib/world/palette.ts` と完全同期．UI には使わない）

| Chapter | Dark | Light | CSS Token | 以前の担当（2026-12-04 から UI では使わない） |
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
- **サイズ・太さ階層**（2026-12-04．ユーザー指定「文字をもっと太く」「しっかり太く」．以前の「500 は使わない」決まりはやめた）:
  - **Hero H1**: `clamp(42px, 5.1vw, 76px)` / `weight: 700` / `letter-spacing: -0.065em`
  - **Section H2**: `weight: 600` / `letter-spacing: -0.045em`
  - **Sub-heading H3・カードの題名**: `24px` / `weight: 700`（必ず親 `H2` 以下に保ち，装飾的な大文字氏名等は `<p>` を使う）
  - **小さなラベル・ボタン**: `weight: 600`（以前は 400 / 500）
  - **Body**: `14px–16px` / `weight: 500`（`body` の既定）/ `line-height: 1.8` / `font-feature-settings: 'palt' 1` / `text-wrap: pretty`
  - 製品の紹介ページ（`[data-product-page]`・BusTimeApp の Web 版・規約）は以前の太さ（本文 400）のまま．
  - **最小文字サイズ下限**: 実画面の可読文字は原則 **`11px` 以上**．数値・時計・件数は **`font-variant-numeric: tabular-nums`** を必須とする．

---

## 4. Component Stylings

### Surfaces（静かな一枚 + 枠なし float．2026-12-05 から）
1. **Quiet Card (`.glass` / `.glass-dense` / `.glass-flat`)** — [src/app/refinements.css](src/app/refinements.css):
   - ユーザー指定「A 静かな一枚」（taste-skill の cards.md の考え方）．**ページから一段だけ浮く不透明の面**（`--site-card`．ダーク `#141416`／ライト `#ffffff`）＋ **髪の毛の線 `1px`**（`--site-card-line`）＋ **角丸 `20px`**（`--site-radius-card`）．ダークだけ上の縁の内側に薄い光 `1px`（`--site-card-highlight`）．ぼかし・グラデーション・縁の光（ポインタ追従）は使わない．
   - **角丸は入れ子の深さで決める**：カード `20px` → その中の操作・枠（ボタン・入力欄・切替・EkiHub の画面の枠．`.glass`）`12px`（`--site-radius-panel`）→ 小さな札 `6px`（`--site-radius-tag`）．Apps の壁のタイルは，小さいときはアイコンの角丸で，育つにつれて `20px` へ移る（`Projects.tsx` の `PANEL_RADIUS`）．
   - 余白は `32px`（1024px 未満 `28px`，スマホ `24px`．`SurfaceCard` の `padding="lg"`）．
   - リンクを持つカードはホバーで `2px` 浮き，線が締まる．キーボードのフォーカスで線が締まり，選ばれている状態（`aria-pressed`・`aria-checked`・`aria-current`）は白黒を反転する．
   - 落ち影は付けず（`--site-shadow-card: none`），**製品画像・アプリアイコンのみ** `--site-shadow-product` を許可する．
2. **カードの中の文字の組み方**：番号とラベルは本文の書体の `13px`・`600`・普通の書き方（`Learning` のように．字間をあけた大文字にしない）．飾りの点は置かない．題名 `24px`・`700`．説明は小さな灰色にせず `15px` の濃い墨（`--site-card-ink`）．補足の 2 項目は「・」でつながず行を分ける．
3. **Primary Button (`.glass-tinted`)**: 白黒を反転したピル（ライトは墨色の面に白い文字，ダークは白い面に黒い文字）．
4. **SurfaceCard `variant="card"`** — [src/components/SurfaceCard.module.css](src/components/SurfaceCard.module.css): 上の静かな一枚で包む．`radius="bar"` は `.glass` の `12px`．
5. **小さなタグ・札**: 角丸 `--site-radius-tag`（`6px`）．点・丸い印・アプリのアイコンの角丸・端末の枠は丸いまま．
6. **Frameless Float (`SurfaceCard variant="float"`)**:
   - 枠・背景板を持たず水溜まり上に直接文字を配置．`puddleShaders` の `textMask` が文字ブロック裏の反射ハイライトを自動で和らげ，CSS の `--float-halo` と合わせて視認性を担保する．

### Buttons & Controls
- プライマリ CTA は白黒を反転したピルのボタン（`.glass-tinted`），最小タッチターゲット **`44×44px`**（フッターナビ含む）．
- 押下時は `.press-effect` で `scale(0.95)`・`120ms`．`transition: all` は禁止し，遷移プロパティを明示する．

### Navigation & Forms
- **Navbar**: 固定高 `64px`，スクロールで半透明ガラス化．メガメニュー・モバイルメニューともに `overscroll-behavior: contain` で背面スクロール貫通を防止．
- **Contact フォーム**: 鋭角 2px＋`overflow: clip` 内に収めた `::before` の墨色の斜線の帯（以前は 4 色のエアメール帯）．入力欄は `16px` 相当のズーム防止サイズ＋周囲比 3.9〜4.5:1 の明確な境界線．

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
- *"Pure cosmos black (`#000000`) descending into a rain-slicked Tokyo night alley with soft reflections, quiet opaque cards one step off the page (`#141416` on black / white on light, `1px` hairline, `20px` radius, `32px` padding, no blur or glow), and Apple system Japanese typography (`Hiragino Sans` + `SF Pro`)."*
- *"Editorial restraint: no marketing slogans, no generic gradient cards, no glowing cyan/purple SaaS clichés. The interface is strictly black and white: links are underlined, primary buttons invert ink and paper, and color lives only in the background scenes (puddle reflections, dot planet, brain)."*

### Guardrails for Future Changes
1. 新しい色・余白・動きを足す前に必ず [src/app/globals.css](src/app/globals.css) と [src/app/design-tokens.css](src/app/design-tokens.css) の既存トークンを再利用すること．
2. `transition: all`，絵文字アイコン，11px 未満の本文，3:1 未満の入力枠，24px 未満のクリック領域を新規に持ち込まないこと．
3. 変更後は必ず Dark / Light × Desktop (`1440px`) / Mobile (`390px`, `320px`) × `reduced-motion` で目視検証すること．

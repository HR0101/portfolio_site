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

### Accent & Interactive（コバルトブルーの差し色＋スモークガラスカード）

宇宙黒（`#020408`）から深い群青（`#0c1e4a`）・コバルト（`#1d52c9`）・スカイブルー（`#4a98f7`）へと続く夜景の空気感の上に，極細白線（`1px`）・強めの背面ぼかし（`backdrop-filter: blur(20px)`）・全面の微細フィルムグレイン・`CardAtmosphere`（巨大なぼかし番号/記号ウォーターマーク）・発光コバルト（`#0094ff`）の差し色を重ねたスモークガラスカードで構成します．

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Cobalt Accent** | `#0094ff` | `#0094ff` | `--site-cobalt-accent` | アクティブピル・蛍光ペンハイライト（唯一の UI 差し色） |
| **Focus Ring** | `#f5f5f7` | `#1d1d1f` | `--site-focus` | キーボードの輪郭（2px） |
| **Glass Surface / Border** | `rgb(4 10 28 / 0.56) → rgb(24 64 164 / 0.38)` / `rgb(255 255 255 / 0.62)` | `rgb(248 252 255 / 0.74) → rgb(212 232 255 / 0.62)` / `rgb(255 255 255 / 0.92)` | `--site-card` / `--site-card-line` | 落ち影なしの 1px 白枠スモークガラス（`blur(22px)`＋フィルムグレイン，`28px` 角丸） |
| **Card Text Hierarchy** | `rgb(255 255 255 / 0.98)` / `0.78` / `0.62` | `rgb(10 22 54 / 0.96)` / `0.78` / `0.62` | `--site-card-ink` / `-secondary` / `-muted` | 透明度だけで作る 3 段階の情報階層（`100%` / `78%` / `60%`） |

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
- **サイズ・太さ階層**（2026-12-07．Apple Web 設計に準拠：本文 `17px / 400`，見出し `600`，`500` は原則不使用）:
  - **Hero H1**: `clamp(36px, 5vw, 56px)` / `weight: 600` / `line-height: 1.07` / `letter-spacing: -0.028em`
  - **Section H2**: `clamp(32px, 4vw, 48px)`（display 版は `clamp(2.25rem, 4.4vw, 3.5rem)`） / `weight: 600` / `line-height: 1.1` / `letter-spacing: -0.025em`
  - **Sub-heading H3・カードの題名**: `22px–28px` / `weight: 600`（必ず親 `H2` 以下に保ち，装飾的な大文字氏名等は `<p>` を使う）
  - **小さなラベル・ナビ**: ナビ項目 `12px / 400`，ラベル `13px–14px / 600`
  - **Body**: `17px` / `weight: 400`（`body` の既定）/ `line-height: 1.65` / `letter-spacing: -0.015em` / `font-feature-settings: 'palt' 1` / `text-wrap: pretty`
  - 製品の紹介ページ（`[data-product-page]`・BusTimeApp の Web 版・規約）も本文 `400` を維持する．
  - **最小文字サイズ下限**: 実画面の可読文字は原則 **`11px` 以上**．数値・時計・件数は **`font-variant-numeric: tabular-nums`** を必須とする．

---

## 4. Component Stylings

### Surfaces（宇宙黒〜コバルトのスモークガラス＋透明層．2026-12-07）
1. **Smoked Cobalt Glass (`.glass` / `.glass-dense` / `.glass-flat`)** — [src/app/refinements.css](src/app/refinements.css):
   - ダークは `rgb(4 10 28 / 0.56) → rgb(24 64 164 / 0.38)`，ライトは `rgb(248 252 255 / 0.74) → rgb(212 232 255 / 0.62)` の透過グラデーション面＋強めの背面ぼかし（`backdrop-filter: blur(22px) saturate(1.22)`）＋極細の `1px` 白枠（`--site-card-line`）＋外周リング（`--site-card-outer-ring`）＋大きめの角丸 **`28px`**（`--site-radius-card`）．落ち影は付けず，細い白線と内側の上ハイライトだけで輪郭を立てる．
   - **微細フィルムグレイン**: `.glass-dense::after` にごく薄い単色 SVG フラクタルノイズ（`mix-blend-mode: overlay`）を乗せ，平坦なデジタル面を排して写真的な奥行きを与える．
   - **入れ子の角丸階層**: 外枠カード `28px` → 内側パネル（`.glass`，操作枠・ステージ枠）`16px`（`--site-radius-panel`）→ カプセルバッジ・選択ピル `9999px`（`--site-radius-tag`）．
   - **余白と階層**: 内側余白は `32px`（1024px 未満 `28px`，スマホ `24px`）．文字色は不透明度 **`100%`（`.ink-tier-100`）→ `78%`（`.ink-tier-78`）→ `60%`（`.ink-tier-60`）** の 3 段階で主従を表し，本文内の核心フレーズ 1 か所だけを角丸なしの蛍光コバルト（`.cobalt-highlight`，`#0094ff`）でマーキングする．
2. **象徴的な背景オーナメント**:
   - **`CardAtmosphere`** — [src/components/CardAtmosphere.tsx](src/components/CardAtmosphere.tsx): 各カードの背後に配置する専用の透明層．画面高さに映える巨大なぼかし文字ウォーターマーク（上から下へ消える縦グラデーション）だけで静かな奥行きを作る．
3. **Primary Button & Selected Pill (`.glass-tinted` / `[aria-pressed="true"]`)**: 発光コバルト（`#0094ff`）に白文字．補助ラベルは見出し上の中抜き `1px` 白枠カプセル（`.capsule-badge`）を使う．
4. **Frameless Float (`SurfaceCard variant="float"`)**:
   - 枠・背景板を持たず水溜まり上に直接文字を配置．`puddleShaders` の `textMask` が文字ブロック裏の反射ハイライトを自動で和らげ，CSS の `--float-halo` と合わせて視認性を担保する．

### Buttons & Controls
- プライマリ CTA は発光コバルトピル（`.glass-tinted`），最小タッチターゲット **`44×44px`**（フッターナビ含む）．
- 押下時は `.press-effect` で `scale(0.95)`・`120ms`．`transition: all` は禁止し，遷移プロパティを明示する．

### Navigation & Forms
- **Navbar**: Apple 準拠の固定高 `44px`・`max-w-[1024px]` スリムバー，スクロールで半透明ガラス化．メガメニュー・モバイルメニューともに `overscroll-behavior: contain` で背面スクロール貫通を防止．
- **Contact フォーム**: `.letter` の `overflow: clip` 内に `CardAtmosphere`（`watermark="06"`）とコバルト斜線ストライプ `::before` を配置．入力欄は `16px` 相当のズーム防止サイズ＋周囲比 3.9〜4.5:1 の明確な境界線を維持する．

### Technical Diagrams（エディトリアル SVG 図解）
- 最大 7 ノード・直交コネクタ（`rx=6`・角丸エルボー `r=8`）・影なし・焦点色 1〜2 色・`role="img"` + `<title>` / `<desc>` 必須・4px 格子整合．

---

## 5. Layout Principles

- **グリッドと余白（Apple 配置規律）**: 8px 基本格子（`4 / 8 / 12 / 16 / 24 / 32 / 48 / 64`），グローバルナビ `44px` 高・`1024px` 幅，編集・技術仕様セクション（Hero / Profile / Skills / GitHub / Contact / Footer）`980px` 幅，プロモタイル・展示セクション（About / Projects / Works）`1120px` 幅．
- **ギャラリー型リズム**: 各セクション見出しは中央揃え（装飾罫線なし），About は対称 2 列プロモタイル，Hero は中央揃え 1 カラム見出し＋下部ショーケース台座，Profile / Skills は仕様表・2 列構造，Footer は `980px` 内の 4 列ディレクトリ構成とする．
- **横はみ出し防御**: `html, body` に `overflow-x: clip`（`position: sticky` を壊さない）と `viewportFit: 'cover'` を標準適用．
- **モバイル基準**: `320px`・`390px` で横溢れゼロ，CTA と装飾（惑星等）は垂直領域を分離して干渉させない．
- **動きの共通規約**:
  - 曲線：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`，`--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`，`--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`（`ease-in` は不使用）．
  - 時間：`--dur-press: 120ms` / `--dur-fast: 160ms` / `--dur-base: 240ms` / `--dur-slow: 420ms` / `--dur-enter: 640ms`．
  - OS の `prefers-reduced-motion: reduce` およびサイト内「動きを止める」スイッチ（`html[data-motion-paused="true"]`）の双方で全連続演出を静止させる．

---

## 6. Design System Notes for Stitch & AI Agents

### Language to Use
- *"Pure cosmos black (`#020408`) into deep cobalt (`#0c1e4a` → `#1d52c9`) rain-slicked Tokyo night scenes layered under smoked cobalt glass cards (`backdrop-filter: blur(22px) saturate(1.22)`, crisp `1px` white hairline border, `28px` corner radius, zero drop shadow, subtle monochrome SVG film grain), paired with Apple-aligned centered gallery rhythm (`44px` nav, `980px/1120px` containers) and OS-native Japanese typography (`Hiragino Sans` + `SF Pro`)."*
- *"Card craft discipline: one vivid `#0094ff` cobalt UI accent, single sharp-corner highlight marks (`.cobalt-highlight`), hollow `1px` capsule badges (`.capsule-badge`), `100% / 78% / 60%` opacity hierarchy, and giant blurred vertically-fading architectural character watermarks (`CardAtmosphere`)."*

### Guardrails for Future Changes
1. 新しい色・余白・動きを足す前に必ず [src/app/globals.css](src/app/globals.css) と [src/app/design-tokens.css](src/app/design-tokens.css) の既存トークンを再利用すること．
2. `transition: all`，絵文字アイコン，11px 未満の本文，3:1 未満の入力枠，24px 未満のクリック領域を新規に持ち込まないこと．
3. 変更後は必ず Dark / Light × Desktop (`1440px`) / Mobile (`390px`, `320px`) × `reduced-motion` で目視検証すること．

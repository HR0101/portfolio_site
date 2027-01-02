---
name: Ryuto Hara Portfolio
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
    fontSize: 180px
    fontWeight: '700'
    lineHeight: 1.1
    letterSpacing: -0.03em
  display-section:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', sans-serif"
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 1.15
    letterSpacing: -0.018em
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
  tag: 9999px
  panel: 16px
  card: 28px
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  section: 76px
---

# Design System: Ryuto Hara Portfolio (`HR0101`)

本書は本ポートフォリオサイトにおける色・書体・質感・動き・レイアウトの **唯一の正本（Single Source of Truth）** です．コード上のトークンは [src/app/globals.css](src/app/globals.css)（`@theme` プリミティブ）と [src/app/design-tokens.css](src/app/design-tokens.css)（役割別トークン），および [src/lib/world/palette.ts](src/lib/world/palette.ts)（Canvas / WebGL 用世界色）に同期しています．

---

## 1. Visual Theme & Atmosphere

ホームは，**白い面と薄い灰色の面を交互に重ねた，簡潔な 1 列の構成**です（2027-01-02．ユーザー指定．[holyfox-portfolio.pages.dev](https://holyfox-portfolio.pages.dev/) の並べ方・寸法・余白・文字の大きさにならう．キャラクター・題字・絵・文章・コードは写さない）．色と動きは作品の画面に任せ，面・線・文字は白・黒・灰だけにします．

- **既定テーマ**: **Light Mode**（`<html>` に `.dark` を付けずに配信し，localStorage に `dark` が保存されているときだけ，最初の描画から Dark Mode にする）．
- **章の区切りは，面の色の交互だけで見せます**（`home.css` の `.home-section` と `data-tone="soft"`）．線・影・章の番号・英語のラベルは置きません．

  | 順 | 章 | 面 | 並べ方 |
  | --- | --- | --- | --- |
  | 1 | 最初の画面（`#hero`） | 白 | 幅いっぱいの名前と，その周りに小さく散らした 10 個のアイコン．下は左に名乗り，右に公開している場所への 6 つのリンク |
  | 2 | 自己紹介（`#about`） | 白 | 左に文章，右につくっているものと基本のプロフィール（`#profile`） |
  | 3 | 使っている技術（`#skills`） | 白 | 左に実画面 1 枚，右に 4 つの言語 |
  | 4 | 開発の軌跡・最近聴いた曲 | 白 | 2 列の小さな一覧．曲は取れたときだけ出す |
  | 5 | 代表作（`#featured`） | 灰 | EkiHub の大きな 1 枚と，Subghost・Fomura・QuickMemo の 3 枚 |
  | 6 | 最近の制作記録（`#github`） | 白 | 画像つきの 3 件．下に GitHub の言語の割合と草を小さく |
  | 7 | 作品一覧（`#works`．一覧は `#projects`） | 灰 | 21 本の行と，選ぶと右に出る画面（狭い画面では行の下に開く） |
  | 8 | お問い合わせ（`#contact`） | 白 | 見出しと，メールを書くボタン 1 つの横長の面 |
  | 9 | 雨の東京（`TokyoScene`） | 夜の路面 | 画面いっぱいの時刻と，時間帯・雨を変えるボタン |

- **雨の東京は，ページのいちばん最後だけに敷きます**．最初の画面とほかの章には背景の演出を置きません．サイトの明暗にかかわらず夜の見え方で描き（`PuddleBackdrop` の `variant="band"`・`tone="dark"`），画面の外では描画を止めます．
- **代表作は，動く画面をカードの中で見せます**．カードは面の色の差だけで分け，影も枠も付けません．
- **作品一覧は，21 本すべてを 1 つの一覧にまとめます**．最初は画面のある 10 本だけを出し，残りの 11 本は「ほかの 11 本も表示」で開きます．絞り込みは「すべて・iPhone・iPad・Mac・Web・ゲーム」です．広い画面では選んだ行をもう一度押しても閉じず，狭い画面では閉じます．行を切り替えたとき，押した行の位置は動かしません．
- 実画面のあるアプリだけに「画面をもっと見る」を付け，今までのダイアログ（作品ごとの場面）を開きます．
- 仕組みの説明（「スクロールに合わせて…」など）は添えません．再現・見本・合成で作った画面には，そのことを近くの文に書きます．
- **言葉の原則**: 抽象的なキャッチコピーは置かず，GitHub の実績・公開作品・実画面・検証済みの技術事実のみで語ります．日本語 UI の句読点は全角の **`，` と `．`** に統一します（各アプリ固有ページで既存の表記方針がある箇所を除く）．

---

## 2. Color Palette & Roles

### Primary Foundation（基準面・線）

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Cosmos Black / Pure White** | `#000000` | `#ffffff` | `--site-surface` / `--color-night` / `--color-cream` | ページ基準背景 |
| **Graphite / Mist Soft** | `#1d1d1f` | `#f5f5f7` | `--site-surface-soft` / `--color-night-soft` / `--color-mist` | ホームの灰色の章・フッター・補助パネル |
| **Elevated Slate / White** | `#272729` | `#ffffff` | `--site-surface-raised` | 補助パネルの基準面 |
| **Hairline Rule** | `#38383a` | `#e0e0e0` | `--site-line` | 1px の構造区切り線（影の代わり） |
| **Home Card** | `#2a2a2d` | `#ffffff` | `--home-card` | ホームの灰色の面に置くカードと，選んでいる行 |
| **Home Fill** | `#39393d` | `#e8e8ed` | `--home-fill` | 絞り込み・切り替えの台，画像の地 |

### Accent & Interactive（操作と差し色）

ホームの操作は白と黒だけで示します：主なボタンは文字色と背景色の反転，サイト内へのリンクは淡い下線，選んでいるものは台より明るい面．色を使うのは，作品の画面と `[data-scene]` の面だけです．

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Focus Ring** | `#f5f5f7` | `#1d1d1f` | `--site-focus` | キーボードの輪郭（2px）．部品の角丸は変えない（丸めるのは角丸のない文字のリンクだけ `4px`） |
| **Work Scene** | 作品ごとに固定 | 作品ごとに固定 | `[data-scene]`（`home.css`） | 代表作のカードの中とダイアログ．サイトのテーマが変わっても同じ色 |
| **Glass Surface / Border** | `design-tokens.css` | `design-tokens.css` | `--site-card` / `--site-card-line` | ゲームのページなどに残る 1px 枠の面．ホームの章では使わない |

製品の紹介ページ（`[data-product-page]`）では `--site-accent` などを以前の青へ戻している（`globals.css`）．

### 4 World Colors（背景の演出専用．`lib/world/palette.ts` と完全同期．UI には使わない）

| Chapter | Dark | Light | CSS Token | 以前の担当（2026-12-04 から UI では使わない） |
|---|---|---|---|---|
| **Learn（学ぶ・金）** | `#ffb829` | `#a85d00` | `--world-learn` | About / Profile / Works / Python |
| **Apps（アプリ・紫）** | `#9b6bff` | `#6938d8` | `--world-apps` | Projects（Apps）/ Swift |
| **Hardware（組込み・緑青）** | `#24d4ac` | `#0b8468` | `--world-hardware` | Skills / GitHub / C・Arduino / Contributions |
| **Trust（信頼・青）** | `#6db2ff` | `#1466d6` | `--world-trust` | Hero / Contact / TypeScript・Next.js |

> **境界ルール**: 各アプリ詳細ページ（`src/app/apps/{arkserver,bustimeapp,ekihub,quickmemo,subghost,tsumugi}/`）は各製品ブランド固有の配色をモジュール内で完結させて管理し，サイト共通トークンを強制上書きしません．

### Typography & Text Hierarchy

| Role | Dark | Light | CSS Token | 用途 |
|---|---|---|---|---|
| **Primary Ink** | `#f5f5f7` | `#1d1d1f` | `--site-ink` | 見出し・本文・主要ラベル |
| **Muted Ink** | `#aeaeb2` | `#6e6e73` | `--site-muted` / `--color-night-subtle` / `--color-subtle` | 補足説明・メタ情報 |

---

## 3. Typography Rules

- **フォントファミリー（OS の書体だけを使い，Web フォントは読み込まない．ホームも同じ）**: 欧文は San Francisco，和文はヒラギノ角ゴシック．Apple 以外の端末では Segoe UI・游ゴシックなどで表示します．
  - **Sans (`--font-sans`，[globals.css](src/app/globals.css))**: `-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Segoe UI', 'Yu Gothic Medium', 'Yu Gothic', 'Noto Sans JP', 'Meiryo', sans-serif`
  - **Mono (`--font-mono`，[globals.css](src/app/globals.css))**: `ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Monaco, 'Courier New', monospace`
  - 等幅は，ターミナルとコードの再現，数式，URL，紹介ページのキーの表示だけに使います．日付・件数・時計は `--font-sans` に `tabular-nums` を付けます．
  - 例外は，QuickMemo の紹介ページでアプリの付箋を再現する手書き風の Yomogi（使う文字だけを同梱）です．
- **サイズ・太さ階層**（本文 `17px / 400` 基準・見出し `600`〜`700`・補助要素 `500`）:
  - ホームの H1 は `RyutoWordmark` の SVG（名と姓の 2 つに分けて置く）と，読み上げ用の名前を組み合わせます．
  - **ホームの見出し（`.home-heading`）**: `36px / 700`・`line-height: 1.15`・`letter-spacing: -0.018em`（767px 以下は `26px`）．章の中の見出し（`.home-subheading`）は `26px / 700`（同 `20px`）．
  - **ホームの小見出し**: EkiHub `28px`，代表作のカード `20px`，作品一覧の行 `17px`，詳細の作品名 `24px`（いずれも `700`）．
  - **ホームの文章**: 名乗り `22px / 600`，本文 `15px〜16px / 400`，補足 `13px〜14px`．
  - **ほかのページの H2・H3**: 各ページのモジュールで決めます．必ず親の見出し以下の大きさに保ちます．
  - **ナビ**: `14px / 400`（いま読んでいる章だけ `600`）．
  - **Body**: `17px` / `weight: 400`（`body` の既定）/ `line-height: 1.65` / `letter-spacing: normal` / `font-feature-settings: 'palt' 1` / `text-wrap: pretty`
  - 製品の紹介ページ（`[data-product-page]`・BusTimeApp の Web 版・規約）も基本本文 `400` を基準とします．
  - **最小文字サイズ下限**: 実画面の可読文字は原則 **`11px` 以上**．数値・時計・件数は **`font-variant-numeric: tabular-nums`** を必須とする．
  - **字間を詰めるのは大きな見出し（`h1`・`h2` と，名前などの大きな文字）だけ**．本文・ラベル・小見出し（`h3`・`h4`）は `normal`．字間をあけた大文字のラベルも使わない（アプリの画面の再現と，ゲームの店名は除く）．
  - **見出しの上に，番号つきの章ラベルや英語のラベルを置かない**（`01 Apps`・`02 / READ` など．2026-12-31 に外した）．章は見出しそのもので示す．EkiHub の紹介ページのシールは EkiHub の見た目の一部なので残し，中は日本語にする．順番に意味のある手順の番号は使ってよい．

---

## 4. Component Stylings

### Surfaces（面）
1. **ホームの面** — [src/app/home.css](src/app/home.css): 白と薄い灰色の平らな面だけを使い，影・線・ぼかし・グラデーションを付けません．角丸は入れ子の深さで決めます：外の面 `28px`（`--home-radius`．767px 以下は `22px`）→ 中の画面 `18px`（`--home-radius-inner`．同 `16px`）→ ボタンと切り替えは丸い端．影を付けてよいのは，面に置いた端末の画面（`--site-shadow-product`）だけです．
2. **そのほかのページの面（`.glass` など）** — [src/app/refinements.css](src/app/refinements.css): ゲームのページのリンクと，録画の操作に残る 1px 枠の面です．`backdrop-filter` もグレインも使いません．ホームの章には足しません．
3. **選んでいる状態**: 絞り込みは `.home-segments`（台より明るい面＋`600`．1023px 以下では文字色と背景色の反転），EkiHub の画面は上の線の色と濃い文字，作品一覧の行は白い面で示します．
4. **作品の場面（代表作のカードと，作品一覧から開くダイアログ）** — `src/sections/appScenes/` & [src/components/WorkPreviewDialog.module.css](src/components/WorkPreviewDialog.module.css):
   - 色・画面の置き方・動きは，アプリごとに作り分けます（`data-scene`．色は `home.css` の `[data-scene]` だけに書き，カードとダイアログの両方で使う）．色は実際のアプリの画面から取り，サイトのテーマが変わっても同じ色で見せます．文字は 4.5:1 以上です．
   - ダイアログで共通にするのは，窓の大きさ（幅 `1040px`・高さ `min(90dvh, 800px)`）と，閉じるボタン・下のリンクの位置です．
   - 開くのは `--dur-base`，閉じるのは `--dur-fast`．閉じる動きが終わるまで中身を残し，終わったら外します（`onExited`）．`overlay` に対応しないブラウザでは，すぐに閉じます．面と背景にぼかしは使いません．
   - 動き続けるもの（Subghost のノッチ，Fomura の録画）には一時停止ボタンを付け，画面の外では止めます．動きを止める設定では，内容の分かる 1 コマで静止します．再現・見本・シミュレータの画面は，画面の中に注記します．

### Buttons & Controls
- ホームの主なボタンは `.home-button`（文字色と背景色の反転・丸い端・高さ `44px`）．ホームで矢印を付けるのは，外部サイトへのリンク（↗）だけ（紹介ページは各ページの矢印を残す）．サイトの中への移動は，矢印の代わりに淡い下線（`.home-link`）で示す．操作領域の高さは `44px` 以上にする．
- **「上へ」ボタン**（`BackToTopButton`）は，600px を超えて読み進めたあと，上へ戻り始めたときだけ出す．読み進めている間は出さない．進捗の輪は付けない．スマホの幅のホームでは出さない（`home.css`）．
- 押下時は `.press-effect` で `scale(0.95)`・`120ms`（紹介ページのボタンも同じ深さ）．色の切り替え（文字・背景・枠）も `.press-effect` が `--dur-fast` で受け持つ．ほかの項目も動かす部品は，自分の `transition` に `transform` と色を含める．`transition: all` は禁止し，遷移プロパティを明示する．

### Navigation & Forms
- **Navbar**（全ページ共通）: 高さ `52px`（`--apple-nav-height`）・幅 `1200px` の 1 本の帯．左に名前，右に `About`・`Featured`・`Works`・`Contact` の 4 つの文字リンク，GitHub，テーマの切り替え．最上部では地を敷かず，16px 動いたら半透明の面を敷く．767px 以下は，同じ 4 つを開くボタンにまとめる．大きなメニューは置かない（ほかの入口はフッターと ⌘K にある）．いつも明るい配色の EkiHub の紹介ページでは，ナビも同じ配色にそろえる（`ekihub/product.module.css`）．
- **Footer**（全ページ共通）: 文字のリンクは，ナビと同じ 4 つに `Games` と `Other Apps` を足した 6 つだけ．見出しで分けず，833px 以下は名前の下，600px 以下は 3 つずつ 2 行に置く．同じ行き先や，章の中の見出し・作品ごとのページは並べない（GitHub とメールは下の段のアイコン，そのほかは各章と ⌘K から行ける）．
- **お問い合わせ**は，メールを書くボタン 1 つだけです．入力フォームは置きません．
- 章へ移ったときに止まる位置は，`globals.css` の `scroll-padding-top` だけで決めます（章ごとに `scroll-margin` を足すのは，章の途中にある `#profile` と `#projects` だけ）．`html` に `scroll-behavior: smooth` は付けません．URL の `#` で開いたとき，送っている途中で「最近聴いた曲」や草のグラフの高さが変わり，目的の章からずれて止まるためです．

### Technical Diagrams（エディトリアル SVG 図解）
- 最大 7 ノード・直交コネクタ（`rx=6`・角丸エルボー `r=8`）・影なし・焦点色 1〜2 色・`role="img"` + `<title>` / `<desc>` 必須・4px 格子整合．

---

## 5. Layout Principles

- **グリッドと余白**: 4px 格子．ホームの中身は幅 `min(1200px, 100% - 96px)`（767px 以下は左右 `20px`），章の上下は `76px`（同 `60px`）．ナビとフッターも同じ幅にそろえます．
- **列の切り替え**: 代表作のカードは 960px 以上で 3 列，768〜959px で 2 列（3 枚目は幅いっぱい），767px 以下で 1 列．作品一覧は 1023px 以下で，右に詳細を出す形から，行の下に開く形へ変わります．名前は 767px 以下で 2 行にします．
- **横はみ出し防御**: `html, body` に `overflow-x: clip`（`position: sticky` を壊さない）と `viewportFit: 'cover'` を標準適用．
- **モバイル基準**: `320px`・`390px` で横溢れゼロ，CTA と端末の画面を重ねない．
- **動きの共通規約**:
  - 曲線：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`，`--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`，`--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`（`ease-in` と弾む曲線は不使用．例外は 2 つ．404 の数字のリールは，止まる手前でわずかに行き過ぎる．名前の周りから落ちるアイコンは，横へ流れずにまっすぐ落ち，落ちるほど速くなり，着地で 20px 以内だけ弾む）．新しく書く動きでは，曲線を直接書かず，この 3 つから選ぶ（`--site-ease` は `--ease-out` の別名）．
  - 時間：`--dur-press: 120ms` / `--dur-fast: 160ms` / `--dur-base: 240ms` / `--dur-slow: 420ms` / `--dur-enter: 640ms`．
  - 開閉で高さ・余白を少しずつ動かさない．高さは一度に変え，動きは `opacity` と `transform`（`translate`・`scale`）で付ける．
  - OS の `prefers-reduced-motion: reduce` およびサイト内「動きを止める」スイッチ（`html[data-motion-paused="true"]`）の双方で全連続演出を静止させる．「動きを止める」の間は，登場の演出を一瞬で終わらせて最後の姿を見せる（`animation-play-state: paused` は，透明な最初のコマで止まって中身が消えるので使わない）．

---

## 6. Design System Notes for Stitch & AI Agents

### Language to Use
- *"A quiet single-column home: alternating pure white and soft gray bands (`76px` padding, `1200px` container), flat cards with nested `28px` / `18px` radii and no borders or shadows, ink-inverted pill buttons, underlined text links, one oversized name with ten small app icons scattered around it that fall and land on the components below as you scroll, and color that comes only from the works themselves. OS-native typography throughout (`SF Pro` + `Hiragino Sans`, no web fonts)."*
- *"The rain-slicked Tokyo scene appears once, as the full-bleed closing scene under the contact bar."*

### Guardrails for Future Changes
1. 新しい色・余白・動きを足す前に必ず [src/app/globals.css](src/app/globals.css) と [src/app/design-tokens.css](src/app/design-tokens.css) の既存トークンを再利用すること．
2. `transition: all`，絵文字アイコン，11px 未満の本文，3:1 未満の入力枠，24px 未満のクリック領域を新規に持ち込まないこと．
3. 変更後は必ず Dark / Light × Desktop (`1440px`) / Mobile (`390px`, `320px`) × `reduced-motion` で目視検証すること．

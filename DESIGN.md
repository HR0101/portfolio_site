---
name: Ryuto Hara Portfolio — Rain in Tokyo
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
  section: 96px
---

# Design System: Ryuto Hara Portfolio (`HR0101`)

本書は本ポートフォリオサイトにおける色・書体・質感・動き・レイアウトの **唯一の正本（Single Source of Truth）** です．コード上のトークンは [src/app/globals.css](src/app/globals.css)（`@theme` プリミティブ）と [src/app/design-tokens.css](src/app/design-tokens.css)（役割別トークン），および [src/lib/world/palette.ts](src/lib/world/palette.ts)（Canvas / WebGL 用世界色）に同期しています．

---

## 1. Visual Theme & Atmosphere

**「雨の東京，ある開発者の日常．」** ホームでは，バスの出発や待ち合わせなど身近な場面からアプリを紹介します．水面の反射と時計の文字色が東京の時刻に合わせて変わります．時刻と雨の演出は時計で切り替えられます．

- **既定テーマ**: **Dark Mode**（`<html class="dark">` で SSR 配信，localStorage に `light` が保存されているときのみ Light Mode へ切替）．
- 純黒と純白を基準面に，ホームでは [home.css](src/app/home.css) の `--city-light` と `--signal` をガラス面・時計・選択中の下線に使います．
- **雨の東京は Hero だけに敷きます**．その下は静かな無地の面（`home.css` の `.plain-flow`．ライト `#f4f5f6`／ダーク `#0b0d10`）にして，色と動きは作品に任せます．路面は，無地の面の上端 180px（`--plain-edge`）で溶かします．`PuddleBackdrop` は溶けきった所（`[data-puddle-end]`）より下を描かず，Hero が画面から出たら描画も止めます．
- **場面を変えるのは，背景ではなく作品です**．Apps の 3 つの帯が，作品ごとの色（`[data-scene]`）で暗い面 → 明るい面 → 暗い面と替わります．見出しの位置と並べ方も章ごとに変えます．

  | 章 | 面 | 並べ方 |
  | --- | --- | --- |
  | Hero | 雨の路面（東京の今の時刻） | 左に名前，右に代表作品 |
  | Apps | 作品の色の帯 3 つ，そのあと無地 | 左寄せの大見出し，動く場面 3 つ，正方形の一覧 4 枚，文字の目録 |
  | Web Services | 無地 | 中央の見出し，全幅の実画面 3 枚 |
  | About / Profile | 無地 | 左に留まる自己紹介，右に流れるプロフィール |
  | Skills | 無地 | 言語の小さな表（左に名前，中央に説明，右に作品への入口） |
  | GitHub | 無地 | 大見出しは「最近の制作記録」．3 件の記録の下に，GitHub の言語の割合と草を小さくまとめる |
  | Contact | 無地 | 左に見出しと連絡先，右にフォーム |

  Hero の時間帯や無地の面の色を変えたら，文字が 4.5:1 以上あるかを画面の画素で測り直します．
- ホームでは作品の画面と名前を主役にします．作品の切り替えや技術名の選択には下線を使い，本文に色帯を敷きません．
- **Apps では，18 本のアプリをそれぞれ 1 か所だけで紹介します**．動きで伝わる Subghost・Fomura・QuickMemo は，画面の幅いっぱいの帯に動く場面をそのまま置きます（角丸の箱に入れず，帯の間もあけない）．BusTimeApp・Ark Server・Tsumugi・TeleDeck は正方形の一覧で並べ，押すと実際の画面のダイアログを開きます．残りの 11 本は文字の目録です．
- **後半の章は，道具の名前ではなく，つくったものの話を大きくします**．言語名や草のグラフは小さく置き，演出のターミナルは置きません．App Store で公開している作品は，Hero でそのことと入口を示します（URL は `apps.ts` の `appStoreUrl`）．
- 正方形の一覧は，枠に線も影も付けず，角も丸めません．色は，作品の画像と，作品ごとの地の色だけに任せます．寄りの画面と，余白を取って置いた画面を混ぜて，単調にしません．
- 開発の軌跡は，公演の日程表のように，左に大きな時期（24px），右に内容を置き，細い線で区切ります．スクロールでは動かしません．「スクロールに合わせて…たどれます」のような仕組みの説明は添えません．横に送れることを伝える案内など，操作に必要なものは残します．
- **言葉の原則**: 抽象的なキャッチコピーは置かず，GitHub の実績・公開作品・実画面・検証済みの技術事実のみで語ります．日本語 UI の句読点は全角の **`，` と `．`** に統一します（各アプリ固有ページで既存の表記方針がある箇所を除く）．

---

## 2. Color Palette & Roles

### Primary Foundation（基準面・線）

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Cosmos Black / Pure White** | `#000000` | `#ffffff` | `--site-surface` / `--color-night` / `--color-cream` | ページ基準背景 |
| **Graphite / Mist Soft** | `#1d1d1f` | `#f5f5f7` | `--site-surface-soft` / `--color-night-soft` / `--color-mist` | フッターの乾いた軒下・補助パネル |
| **Elevated Slate / White** | `#272729` | `#ffffff` | `--site-surface-raised` | 補助パネルの基準面 |
| **Hairline Rule** | `#38383a` | `#e0e0e0` | `--site-line` | 1px の構造区切り線（影の代わり） |
| **Input Control Border** | `--site-ink` 50% | `--site-ink` 50% | `ContactIntro.module.css` | フォーム入力枠（欄の内側に対して 3:1 以上） |

### Accent & Interactive（ガラスサーフェスと差し色）

共通トークン（[design-tokens.css](src/app/design-tokens.css)）ではコバルトのガラス面（`--site-card`・`--site-card-line`・`--site-cobalt-accent: #0094ff`）を基準としつつ，[refinements.css](src/app/refinements.css) で背面 WebGL2（`PuddleBackdrop`）の描画負荷を抑えるため `.glass-dense::after` の SVG フィルムグレインを無効化しています．ホームの `.puddle-content-flow`（[home.css](src/app/home.css)）では東京の時刻に応じた `--city-light`（夜間 `#b4dbfa` / 明け方 `#dec7ed` / 昼 `#c3e9e9` / 夕方 `#ffbd86`）と `--lamp`（`#ffd699`）を `--glass-floor` へ混ぜた面（背景のぼかしは使わない）と白黒反転＋`--signal` の選択面を用います．

| Role | Dark | Light | CSS Token | 役割 |
|---|---|---|---|---|
| **Home Signal / Base Cobalt** | `color-mix(in srgb, var(--city-light) 82%, white)` / `#0094ff` | `color-mix(in srgb, var(--city-light) 23%, #142838)` / `#0094ff` | `--signal` / `--site-cobalt-accent` | ホームの強調色（`home.css` で `--site-cobalt-accent` へも割当）／基底差し色 |
| **Focus Ring** | `#f5f5f7` | `#1d1d1f` | `--site-focus` | キーボードの輪郭（2px）．部品の角丸は変えない（丸めるのは角丸のない文字のリンクだけ `4px`） |
| **Glass Surface / Border** | `home.css`：`rgb(10 19 29 / 0.66)` 基準 `150deg` グラデ / `ink 14%`（基底は `rgb(4 10 28 / 0.56) → rgb(24 64 164 / 0.38)` / `white 62%`） | `home.css`：`rgb(244 249 250 / 0.75)` 基準 `150deg` グラデ / `ink 14%`（基底は `rgb(248 252 255 / 0.74) → rgb(212 232 255 / 0.62)` / `white 92%`） | `--site-card` / `--site-card-line` | 落ち影なしの 1px 枠の面（背景のぼかし・グレインなし・`28px` 角丸．無地の面の上では平らな白／`#14171b`） |
| **Card Text Hierarchy** | `rgb(255 255 255 / 0.98)` / `0.78` / `rgb(235 244 255 / 0.62)`（ホーム `--site-card-muted` は `ink 80%`） | `rgb(10 22 54 / 0.96)` / `0.78` / `0.62`（ホーム `--site-card-muted` は `ink 80%`） | `--site-card-ink` / `-secondary` / `-muted` | 透明度だけで作る情報階層（`.ink-tier-100` / `.ink-tier-78` / `.ink-tier-60`） |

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
| **Float Muted Ink** | `#d5dde4` | `#37424c` | `.float` 内 `--float-muted` | 水溜まり上に直接置く枠なし文字（4.5:1+ 確保） |

---

## 3. Typography Rules

- **フォントファミリー（OS の書体だけを使い，Web フォントは読み込まない．ホームも同じ）**: 欧文は San Francisco，和文はヒラギノ角ゴシック．Apple 以外の端末では Segoe UI・游ゴシックなどで表示します．
  - **Sans (`--font-sans`，[globals.css](src/app/globals.css))**: `-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Segoe UI', 'Yu Gothic Medium', 'Yu Gothic', 'Noto Sans JP', 'Meiryo', sans-serif`
  - **Mono (`--font-mono`，[globals.css](src/app/globals.css))**: `ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Monaco, 'Courier New', monospace`
  - 等幅は，ターミナルとコードの再現，数式，URL，紹介ページのキーの表示だけに使います．日付・件数・時計は `--font-sans` に `tabular-nums` を付けます．
  - 例外は，QuickMemo の紹介ページでアプリの付箋を再現する手書き風の Yomogi（使う文字だけを同梱）です．
- **サイズ・太さ階層**（本文 `17px / 400` 基準・見出し `600`〜`700`・補助要素 `500`）:
  - ホームの H1 は RyutoWordmark の SVG と読み上げ用の名前を組み合わせます．
  - **Section H2**: `clamp(32px, 4vw, 48px)`（display 版は `clamp(2.25rem, 4.4vw, 3.5rem)`） / `weight: 600`（ホーム `.puddle-content-flow` は `700`） / `line-height: 1.1`（ホームは `1.23`） / `letter-spacing: -0.025em`（ホームは `-0.02em`．San Francisco は大きな文字で自動的に詰まるので，詰めすぎない）
  - **Sub-heading H3・カードの題名**: `22px–28px` / `weight: 600`〜`700`（必ず親 `H2` 以下に保ち，装飾的な大文字氏名等は `<p>` を使う）
  - **小さなラベル・ナビ・補助本文**: ナビ項目 `12px / 400`，ラベル `13px–14px / 600`．`font-weight: 500` は時計や導入文（`Hero.module.css`, `HeroShowcase.module.css`）・概要やメタ情報（`WorkDetails.module.css`, `Projects.module.css`, `Profile.module.css`, `Works.module.css`, `DevLog.module.css`, `RecentMusic.module.css`, `WorkPreviewDialog.module.css`, `AppVisualPanel.module.css`, `refinements.css`）などの補助要素に限定して使用します．
  - **Body**: `17px` / `weight: 400`（`body` の既定）/ `line-height: 1.65` / `letter-spacing: normal` / `font-feature-settings: 'palt' 1` / `text-wrap: pretty`
  - 製品の紹介ページ（`[data-product-page]`・BusTimeApp の Web 版・規約）も基本本文 `400` を基準とします．
  - **最小文字サイズ下限**: 実画面の可読文字は原則 **`11px` 以上**．数値・時計・件数は **`font-variant-numeric: tabular-nums`** を必須とする．
  - **字間を詰めるのは大きな見出し（`h1`・`h2` と，名前などの大きな文字）だけ**．本文・ラベル・小見出し（`h3`・`h4`）は `normal`．字間をあけた大文字のラベルも使わない（アプリの画面の再現と，ゲームの店名は除く）．
  - **見出しの上に，番号つきの章ラベルや英語のラベルを置かない**（`01 Apps`・`02 / READ` など．2026-12-31 に外した）．章は見出しそのもので示す．EkiHub の紹介ページのシールは EkiHub の見た目の一部なので残し，中は日本語にする．順番に意味のある手順の番号は使ってよい．

---

## 4. Component Stylings

### Surfaces（ガラス面＋透明層）
1. **Glass Surfaces (`.glass` / `.glass-dense` / `.glass-flat`)** — [src/app/refinements.css](src/app/refinements.css) & [src/app/home.css](src/app/home.css):
   - **コンポジタ最適化（`refinements.css`）**: 背面 WebGL2 `PuddleBackdrop` の連続描画と競合しないよう，基底の `.glass` / `.glass-dense` / `.glass-flat` は `backdrop-filter: none`・`.glass-dense::after { content: none; display: none; }`（SVG フィルムグレイン無効）とし，極細 `1px` 境界（`--site-card-line`）と上辺ハイライト（`--site-card-highlight`）で輪郭を立てます．
   - **ホーム水溜まり層（`home.css` `.puddle-content-flow`）**: `--glass-floor`（ライト `rgb(244 249 250 / .75)` / ダーク `rgb(10 19 29 / .66)`）へ `--city-light` と `--lamp` を混ぜた `150deg` グラデーションを `--site-card` に設定し，背景のぼかし（`backdrop-filter`）も落ち影も付けません．Hero の下の無地の面（`.plain-flow`）では，混ぜる色とハイライトもなくし，`--site-card`（ライト白／ダーク `#14171b`）の平らな面にします．枠（`color-mix(in srgb, var(--site-ink) 14%, transparent)`）・上辺ハイライト・外側の輪は，`home.css` の 1 か所だけで決めます．
   - **入れ子の角丸階層（`design-tokens.css`）**: 外枠カード（`.glass-dense`）**`28px`**（`--site-radius-card`）→ 内側パネル（`.glass`，操作枠・ステージ枠）**`16px`**（`--site-radius-panel`）→ カプセルバッジ・選択ピル **`9999px`**（`--site-radius-tag`）．
   - **余白と階層**: 内側余白は `32px`（1024px 未満 `28px`，スマホ `24px`）．文字色は不透明度 **`100%`（`.ink-tier-100`）→ `78%`（`.ink-tier-78`）→ `60%`（`.ink-tier-60`）** の 3 段階で主従を表す．本文の一部に背景色を付けない．
2. **象徴的な背景オーナメント**:
   - **`CardAtmosphere`** — [src/components/CardAtmosphere.tsx](src/components/CardAtmosphere.tsx): 各カードの背後に配置する専用の透明層．画面高さに映える巨大なぼかし文字ウォーターマーク（上から下へ消える縦グラデーション）だけで静かな奥行きを作る．
3. **Primary Button & Selected Pill (`.glass-tinted` / `[aria-pressed="true"]`)**: 基底は `--site-cobalt-accent`（`#0094ff`）に白文字．ホーム `.puddle-content-flow`（`home.css`）では白黒反転（`color: var(--site-surface); background: var(--site-ink);`，ホバー時は `background: var(--signal)`）に上書きします．見出しの上に補助ラベルは置かない．
4. **Frameless Float (`SurfaceCard variant="float"`)**:
   - 枠・背景板を持たず水溜まり上に直接文字を配置．`puddleShaders` の `textMask` が文字ブロック裏の反射ハイライトを自動で和らげ，CSS の `--float-halo` と合わせて視認性を担保する．水溜まりの上に文字を置くのは Hero だけで，その下の無地の面では，にじみも落ち影も付けない（`SurfaceCard.module.css`）．
5. **作品の場面（Apps の帯と，正方形の一覧から開くダイアログ）** — `src/sections/appScenes/` & [src/components/WorkPreviewDialog.module.css](src/components/WorkPreviewDialog.module.css):
   - 色・画面の置き方・動きは，アプリごとに作り分けます（`data-scene`．色は `home.css` の `[data-scene]` だけに書き，帯とダイアログの両方で使う）．色は実際のアプリの画面から取り，サイトのテーマが変わっても同じ色で見せます．文字は 4.5:1 以上です．
   - ダイアログで共通にするのは，窓の大きさ（幅 `1040px`・高さ `min(90dvh, 800px)`）と，閉じるボタン・下のリンクの位置です．
   - 開くのは `--dur-base`，閉じるのは `--dur-fast`．閉じる動きが終わるまで中身を残し，終わったら外します（`onExited`）．`overlay` に対応しないブラウザでは，すぐに閉じます．面と背景にぼかしは使いません．
   - 動き続けるもの（Subghost のノッチ，Fomura の録画）には一時停止ボタンを付け，画面の外では止めます．動きを止める設定では，内容の分かる 1 コマで静止します．再現・見本・シミュレータの画面は，画面の中に注記します．

### Buttons & Controls
- ホームでは主要な操作に文字色と背景色を反転したボタンを使う．ホームで矢印を付けるのは，外部サイトへのリンク（↗）と，左右に送るボタンだけ（紹介ページは各ページの矢印を残す）．ホームからサイトの中への移動は，矢印の代わりに淡い下線（`.quiet-link`．`home.css`）で示す．操作領域の高さは `44px` 以上にする．
- **「上へ」ボタン**（`BackToTopButton`）は，600px を超えて読み進めたあと，上へ戻り始めたときだけ出す．読み進めている間は出さない．進捗の輪は付けない．スマホの幅のホームでは出さない（`home.css`）．
- 選んでいるタブの下線は `TabUnderline` の 1 本の線で，文字の幅に合わせて隣のタブへ滑らせる（`--dur-base`・`--ease-in-out`）．折り返した別の行へはすぐ移す．
- 押下時は `.press-effect` で `scale(0.95)`・`120ms`（紹介ページのボタンも同じ深さ）．色の切り替え（文字・背景・枠）も `.press-effect` が `--dur-fast` で受け持つ．ほかの項目も動かす部品は，自分の `transition` に `transform` と色を含める．`transition: all` は禁止し，遷移プロパティを明示する．

### Navigation & Forms
- **Navbar**: Apple 準拠の固定高 `44px`・`max-w-[1024px]` スリムバー，スクロールで半透明ガラス化．メガメニュー・モバイルメニューともに `overscroll-behavior: contain` で背面スクロール貫通を防止．
- **Contact フォーム**は連絡先と入力欄を横に並べ，幅 `767px` 以下では縦に並べる．入力欄は文字サイズ `16px`，角丸 `12px` とし，フォーカス時には外側に `2px` の輪郭を表示する．

### Technical Diagrams（エディトリアル SVG 図解）
- 最大 7 ノード・直交コネクタ（`rx=6`・角丸エルボー `r=8`）・影なし・焦点色 1〜2 色・`role="img"` + `<title>` / `<desc>` 必須・4px 格子整合．

---

## 5. Layout Principles

- **グリッドと余白（Apple 配置規律）**: 8px 基本格子（`4 / 8 / 12 / 16 / 24 / 32 / 48 / 64`），グローバルナビ `44px` 高・`1024px` 幅，編集・技術仕様セクション（Profile / Skills / GitHub / Contact / Footer）`980px` 幅，プロモタイル・展示セクション（Hero / About / Projects / Works）`1120px` 幅．
- ホームの最初の画面は左に名前と導入，右に代表作品を配置します．幅 860px 以下では縦に並べ，その下に時計を置きます．
- **横はみ出し防御**: `html, body` に `overflow-x: clip`（`position: sticky` を壊さない）と `viewportFit: 'cover'` を標準適用．
- **モバイル基準**: `320px`・`390px` で横溢れゼロ，CTA と装飾（惑星等）は垂直領域を分離して干渉させない．
- **動きの共通規約**:
  - 曲線：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`，`--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`，`--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`（`ease-in` と弾む曲線は不使用．404 の数字のリールだけは，止まる手前でわずかに行き過ぎる）．新しく書く動きでは，曲線を直接書かず，この 3 つから選ぶ（`--site-ease` は `--ease-out` の別名）．
  - 時間：`--dur-press: 120ms` / `--dur-fast: 160ms` / `--dur-base: 240ms` / `--dur-slow: 420ms` / `--dur-enter: 640ms`．
  - 開閉で高さ・余白を少しずつ動かさない．高さは一度に変え，動きは `opacity` と `transform`（`translate`・`scale`）で付ける．
  - OS の `prefers-reduced-motion: reduce` およびサイト内「動きを止める」スイッチ（`html[data-motion-paused="true"]`）の双方で全連続演出を静止させる．「動きを止める」の間は，登場の演出を一瞬で終わらせて最後の姿を見せる（`animation-play-state: paused` は，透明な最初のコマで止まって中身が消えるので使わない）．

---

## 6. Design System Notes for Stitch & AI Agents

### Language to Use
- *"Pure cosmos black (`#000000`) and crisp pure white (`#ffffff`) foundations over rain-slicked Tokyo puddle reflections (`--city-light` / `--lamp`), limited to the Hero and dissolving into a quiet plain surface (`.plain-flow`) where the works carry the color, with flat card surfaces (`1px` hairline borders, no backdrop blur, `28px` / `16px` / `9999px` nested radii, no SVG film grain), paired with Apple-aligned gallery rhythm (`44px` nav, `980px/1120px` containers), and OS-native typography throughout (`SF Pro` + `Hiragino Sans`, no web fonts)."*
- *"Card craft discipline: monochrome ink-inverted primary/selected pills (`--site-ink` / `--signal` on home), no eyebrow labels above headings, `100% / 78% / 60%` opacity hierarchy (`.ink-tier-*`), and vertically-fading architectural character watermarks (`CardAtmosphere`)."*

### Guardrails for Future Changes
1. 新しい色・余白・動きを足す前に必ず [src/app/globals.css](src/app/globals.css) と [src/app/design-tokens.css](src/app/design-tokens.css) の既存トークンを再利用すること．
2. `transition: all`，絵文字アイコン，11px 未満の本文，3:1 未満の入力枠，24px 未満のクリック領域を新規に持ち込まないこと．
3. 変更後は必ず Dark / Light × Desktop (`1440px`) / Mobile (`390px`, `320px`) × `reduced-motion` で目視検証すること．

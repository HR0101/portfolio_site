import {
  Boxes,
  Bus,
  Cast,
  Clapperboard,
  Disc3,
  Dumbbell,
  Inbox,
  Keyboard,
  LayoutDashboard,
  LayoutGrid,
  LockKeyhole,
  Map,
  NotebookPen,
  Radar,
  Server,
  StickyNote,
  type LucideIcon,
} from 'lucide-react';

// アプリが動作するプラットフォーム
export type AppPlatform = 'ios' | 'macos' | 'both';

// ホームの「画面を表示」で開く場面の名前．色は WorkPreviewDialog.module.css，並べ方は sections/appScenes で決める
export type AppScene = 'subghost' | 'quickmemo' | 'bustimeapp' | 'fomura' | 'arkserver' | 'teledeck' | 'tsumugi';

// GitHub 上のリポジトリへの参照
export interface AppRepository {
  // リポジトリ名（GitHub 上の名称）
  name: string;
  // 補足ラベル（例: "iOS クライアント"）．2リポジトリ構成のアプリで使う
  role?: string;
}

// 紹介するアプリ 1 件分の定義
export interface SwiftApp {
  // 表示名
  name: string;
  // 対応プラットフォーム
  platform: AppPlatform;
  // 1 行のキャッチコピー
  tagline: string;
  // ホームで紹介する作品の短い説明．詳細はプレビューに掲載する．
  summary?: string;
  // 詳細説明
  description: string;
  // 使用技術タグ
  tags: string[];
  // 公開・開発年（表示用の文字列）
  year: string;
  // カードのアイコン
  icon: LucideIcon;
  // 公式アプリアイコン（用意できる場合のみ．public からの絶対パス）
  imageSrc?: string;
  // 注目カードに表示する実際のアプリ画面
  screenshotSrc?: string;
  // 実際のアプリ画面の大きさ（px）
  screenshotSize?: { width: number; height: number };
  // スクリーンショットの内容を表す代替テキスト
  screenshotAlt?: string;
  // ダイアログの場面（なければ，アイコンと説明だけの共通の見せ方になる）
  scene?: AppScene;
  // 縦長画面をカード内で切り抜く際の焦点位置
  screenshotPosition?: string;
  // 実画面の見どころ．領域は画像の幅・高さに対する 0〜1 の割合．
  // 印が近づく領域だけ，画像に対する割合で印の位置を補正する．
  focusAreas?: { id: string; label: string; note: string; region: { x: number; y: number; w: number; h: number }; markerPosition?: { x: number; y: number } }[];
  // カードヘッダーのグラデーション
  gradient: string;
  // 大きなカードで目立たせるかどうか
  featured: boolean;
  // 関連する GitHub リポジトリ（1〜2件）
  repositories: AppRepository[];
  // サイト内に専用の紹介ページがある場合のパス
  detailHref?: string;
  // App Store で配信している場合のページ（紹介ページの入手ボタンと構造化データの installUrl に使う）
  appStoreUrl?: string;
  // App Store での名前が表示名と違う場合の名前（紹介ページで「〇〇の名前で配信」と添える）
  appStoreName?: string;
}

// GitHub（HR0101）で公開している Swift 製アプリのカタログ．
// 2リポジトリで 1 プロダクトを構成するもの（サーバー＋クライアント等）はまとめて 1 件として扱う．
export const SWIFT_APPS: SwiftApp[] = [
  {
    name: 'Subghost',
    platform: 'macos',
    tagline: 'AI CLI のタスク状態を Mac のノッチで見張る常駐アプリ',
    summary: 'Claude Code や Codex CLI で作業を始めたら，別のウィンドウに移っても進み具合を確認できます．完了の通知から，元のターミナルに戻れます．',
    description:
      'Claude Code / Codex CLI のフックイベントを受信し，実行中のタスクを「Working」「Done」の2状態でノッチに表示します．完了時はノッチ・通知・サウンドで知らせ，対象ターミナルへのジャンプや完了後のスリープにも対応．CLI へは一切送信しない監視専用の設計です．',
    tags: ['SwiftUI', 'macOS 14+', 'Hook 連携', 'ユーザー通知'],
    year: '2026',
    icon: Radar,
    imageSrc: '/projects/subghost.webp',
    scene: 'subghost',
    gradient: 'from-violet-300 to-indigo-400',
    featured: true,
    repositories: [{ name: 'subghost' }],
    detailHref: '/apps/subghost',
  },
  {
    name: 'QuickMemo',
    platform: 'macos',
    tagline: 'ターミナルのタブごとに開く，AI CLI のためのメモアプリ',
    summary: 'Claude Code や Codex CLI の横にメモを置き，頼みたいことを書きためます．ショートカットを押すたびに，指示が上から1件ずつ元のタブに入ります．',
    description:
      'ターミナルのタブごとに専用のメモを開き，AI への指示を1件ずつ送れます．送った項目には完了の印が付き，タブを切り替えるとメモも入れ替わります．メニューバーに常駐し，付箋や黒板など8種類のテーマ，Markdown の閲覧モード，保存ファイルの暗号化を備えています．',
    tags: ['AppKit', 'SwiftUI', 'macOS 13+', 'Markdown'],
    year: '2026',
    icon: StickyNote,
    // アプリのアイコン（QuickMemo の Resources/AppIcon.svg）を，角丸と影を除いて四角いっぱいに描いたもの
    imageSrc: '/projects/quickmemo.webp',
    scene: 'quickmemo',
    screenshotSrc: '/projects/quickmemo-screens/lineup.webp',
    screenshotSize: { width: 840, height: 524 },
    screenshotAlt: 'QuickMemoの付箋のメモ．ログインの修正の3項目が並び，1つに完了の印が付いている',
    gradient: 'from-amber-200 to-yellow-400',
    featured: true,
    repositories: [{ name: 'QuickMemo' }],
    detailHref: '/apps/quickmemo',
  },
  {
    name: 'BusTimeApp',
    platform: 'ios',
    tagline: '「次に乗れる便」を最短の操作で示すバス時刻表アプリ',
    summary: '現在地と前回の行き先から，次に乗れる便を選びます．ホーム画面のウィジェットやロック画面でも，出発までの時間を確認できます．',
    description:
      '時刻表を並べるのではなく，現在地・時間帯・前回の行き先・当日の残り便・土日祝・午前4時の運行日境界まで考慮して，いま見るべき経路と便だけを提示します．通知・Live Activity・ウィジェット・Siri が同じ時刻表と経路判断を共有しています．',
    tags: ['SwiftUI', 'WidgetKit', 'Live Activity', 'App Intents'],
    year: '2026',
    icon: Bus,
    imageSrc: '/projects/bustimeapp.webp',
    scene: 'bustimeapp',
    screenshotSrc: '/projects/bustimeapp-screens/morning.webp',
    screenshotSize: { width: 840, height: 1827 },
    screenshotAlt: 'BusTimeAppで次に乗れるバスを案内しているホーム画面',
    screenshotPosition: '50% 31%',
    focusAreas: [
      { id: 'route', label: '現在地ボタン', region: { x: 0.575, y: 0.272, w: 0.352, h: 0.060 }, note: '位置を示す矢印と「現在地に合わせる」の文字を表示しています．' },
      { id: 'when', label: '日付の並び', region: { x: 0.072, y: 0.424, w: 0.480, h: 0.090 }, note: '「今日」の15日が青く選ばれ，土曜日には青い線が付いています．' },
      { id: 'result', label: 'おすすめの便', region: { x: 0.076, y: 0.608, w: 0.420, h: 0.110 }, note: '「おすすめの便」として「8:00発」を大きく表示しています．' },
      { id: 'next', label: '残り時間と到着時刻', region: { x: 0.600, y: 0.608, w: 0.340, h: 0.110 }, note: '「あと8分」と，到着時刻の「8:08着」を表示しています．' },
    ],
    gradient: 'from-sky-300 to-blue-400',
    featured: true,
    repositories: [{ name: 'BusTimeApp' }],
    detailHref: '/apps/bustimeapp',
    // 2026-12-06 に App Store で公開（無料）．ストアでの名前は「コロンブスバスタイムテーブル」
    appStoreUrl: 'https://apps.apple.com/jp/app/%E3%82%B3%E3%83%AD%E3%83%B3%E3%83%96%E3%82%B9%E3%83%90%E3%82%B9%E3%82%BF%E3%82%A4%E3%83%A0%E3%83%86%E3%83%BC%E3%83%96%E3%83%AB/id6790441873',
    appStoreName: 'コロンブスバスタイムテーブル',
  },
  {
    name: 'Fomura',
    platform: 'ios',
    tagline: 'カメラで骨格を推定し，筋トレのフォームを採点する',
    summary: 'iPhone のカメラで体の動きを捉え，回数を自動で数えます．運動中は画面から目を離していても，音声と振動でフォームを確認できます．',
    description:
      'MediaPipe（BlazePose）による33関節のリアルタイムトラッキングでレップを自動カウントし，関節角度や深度から種目ごとにスコアを算出します．ハプティクスと音声でその場でコーチングし，履歴と統計は SwiftData に蓄積されます．',
    tags: ['SwiftUI', 'AVFoundation', 'MediaPipe', 'SwiftData'],
    year: '2026',
    icon: Dumbbell,
    imageSrc: '/projects/fomura.webp',
    scene: 'fomura',
    screenshotSrc: '/projects/fomura-screens/live.webp',
    screenshotSize: { width: 840, height: 1827 },
    screenshotAlt: 'Fomuraがスクワットの骨格を描き，回数とスコアを表示している判定画面',
    gradient: 'from-emerald-300 to-teal-400',
    featured: true,
    repositories: [{ name: 'Fomura' }],
  },
  {
    name: 'Ark Server × VideoPlayer',
    platform: 'both',
    tagline: 'Mac の動画と写真を，iPhone やブラウザで再生',
    summary: '同じ Wi-Fi に接続した Mac を iPhone が自動で見つけます．動画や写真を端末にコピーせずに，Mac のアルバムをそのまま開けます．',
    description:
      'Ark Server は，Mac の動画・写真・アルバムを，同じ Wi‑Fi の iPhone（VideoPlayer）とブラウザから見られる個人用メディアサーバーです．Mac 側が HTTP 配信サーバー・ブラウザ UI・サムネイル自動生成を担い，iPhone 側は Bonjour で自動検出して接続します．6桁 PIN 認証とアクセスログ，3世代のバックアップで守り，お楽しみ再生・差分切り替え再生・シーン抽出も備えます．',
    tags: ['SwiftUI', 'Swifter', 'Bonjour', 'AVFoundation'],
    year: '2025 – 2026',
    icon: Server,
    imageSrc: '/projects/arkserver.svg',
    scene: 'arkserver',
    screenshotSrc: '/projects/arkserver-screens/library.webp',
    screenshotSize: { width: 840, height: 525 },
    screenshotAlt: 'Ark Serverの動画ライブラリ．色とりどりのサムネイルが並ぶ一覧画面',
    screenshotPosition: '50% 40%',
    gradient: 'from-amber-300 to-sky-400',
    featured: true,
    // GitHub のリポジトリは ArkServer に改名済み（旧名 AllServerForMac は GitHub が転送する）．名前を変えるときは，ここと arkserver/page.tsx の ARK_REPOSITORY を直す
    repositories: [
      { name: 'ArkServer', role: 'macOS サーバー（Ark Server）' },
      { name: 'VideoPlayer', role: 'iOS クライアント' },
    ],
    detailHref: '/apps/arkserver',
  },
  {
    name: 'TeleDeck',
    platform: 'both',
    tagline: 'iPad を Mac の操作デッキに変えるリモートコントローラ',
    summary: 'よく使うショートカットやウィンドウの配置を，iPad のボタンに割り当てられます．トラックパッドに切り替えて，Mac のポインターも操作できます．',
    description:
      'iPad 側は自由に組み替えられるボタンパネル・キーボード・トラックパッド・各種クロックを備え，Mac 側は Bonjour で待ち受けてショートカット実行・ウィンドウ配置・クリップボード共有を代行します．ペアリングは QR コードとキーチェーン保存のトークンで行います．',
    tags: ['SwiftUI', 'Bonjour', 'Keychain', 'Accessibility API'],
    year: '2026',
    icon: LayoutDashboard,
    imageSrc: '/projects/teledeck.webp',
    scene: 'teledeck',
    screenshotSrc: '/projects/teledeck-screens/panel.webp',
    screenshotSize: { width: 1280, height: 883 },
    screenshotAlt: 'TeleDeckの操作パネル．ウィンドウの配置やコピーなどのボタンが並ぶiPad画面',
    screenshotPosition: '50% 44%',
    gradient: 'from-rose-300 to-pink-400',
    featured: true,
    repositories: [
      { name: 'TeleDeck', role: 'iPad / iOS' },
      { name: 'TeleDeckMac', role: 'macOS エージェント' },
    ],
  },
  {
    name: 'Tsumugi',
    platform: 'ios',
    tagline: '共有シートで保存した記事を，その場で要約・診断する',
    summary: '気になった記事を共有メニューから保存すると，Apple Intelligence が要点をまとめます．情報の信頼度や鮮度をどう判断したかも，グラフで確認できます．',
    description:
      '共有シート（Share Extension）から保存した Web 記事に対し，要約・信頼度診断・情報の鮮度診断を自動で実行します．レーダーチャートや半減期グラフで判定根拠を可視化し，独自のサーバーは持たず，Apple Intelligence と端末内のルールベース診断を使い分けます．',
    tags: ['SwiftUI', 'Share Extension', 'Apple Intelligence'],
    year: '2026',
    icon: NotebookPen,
    imageSrc: '/projects/tsumugi.webp',
    scene: 'tsumugi',
    screenshotSrc: '/projects/tsumugi-screens/item-summary.webp',
    screenshotSize: { width: 840, height: 1827 },
    screenshotAlt: 'Tsumugiが記事の要約と信頼度・鮮度を表示している画面',
    screenshotPosition: '50% 34%',
    focusAreas: [
      { id: 'weave', label: '織りと凡例', region: { x: 0.041, y: 0.342, w: 0.460, h: 0.102 }, note: '織りの下に，経糸は信頼度，緯糸は鮮度を示す凡例があります．' },
      { id: 'credibility', label: '信頼度52点', region: { x: 0.041, y: 0.458, w: 0.444, h: 0.146 }, markerPosition: { x: 0.041, y: 0.525 }, note: '信頼度は「52点」で，「注意が必要」と表示されています．' },
      { id: 'freshness', label: '鮮度57点', region: { x: 0.516, y: 0.458, w: 0.444, h: 0.146 }, markerPosition: { x: 0.516, y: 0.525 }, note: '鮮度は「57点」で，「やや古い」と表示されています．' },
      { id: 'summary', label: '要約の冒頭', region: { x: 0.060, y: 0.768, w: 0.480, h: 0.136 }, note: '「TL;DR」の見出しと，要約の冒頭を表示しています．' },
    ],
    gradient: 'from-cyan-300 to-sky-400',
    featured: true,
    repositories: [{ name: 'Tsumugi' }],
    detailHref: '/apps/tsumugi',
  },
  {
    name: 'MenuDock',
    platform: 'macos',
    tagline: 'メニューバーから常用アプリを一発で起動するランチャー',
    description:
      'Dock を探す手間を省き，よく使うアプリをメニューバーの一箇所にまとめます．グローバルショートカットでどこからでも呼び出せ，半透明のガラス風 UI がライト・ダークどちらにもなじみます．',
    tags: ['SwiftUI', 'AppKit', 'macOS 14+'],
    year: '2026',
    icon: LayoutGrid,
    gradient: 'from-slate-300 to-slate-500',
    featured: false,
    repositories: [{ name: 'MenuDock' }],
  },
  {
    name: 'MyDock',
    platform: 'macos',
    tagline: 'Dock のアプリをフォルダにまとめるユーティリティ',
    description:
      'iOS のホーム画面フォルダのような「畳んで置く」体験を Dock に持ち込みます．グループアイコンをクリックすると内包アプリが展開し，Dock の配置方向（下・左・右）に追従してレイアウトが切り替わります．',
    tags: ['SwiftUI', 'AppKit', 'NSWorkspace'],
    year: '2026',
    icon: Boxes,
    gradient: 'from-indigo-300 to-violet-400',
    featured: false,
    repositories: [{ name: 'MyDock' }],
  },
  {
    name: 'BarPocket',
    platform: 'macos',
    tagline: 'メニューバーに常駐する一時ファイル置き場',
    description:
      'メニューバーのアイコンやウインドウにファイルをドラッグして一時的にストックし，必要なときに取り出せます．ドラッグで取り出すと消え，コピーなら残るという使い分けができ，専用フォルダに複製するため元ファイルを消しても安全です．',
    tags: ['SwiftUI', 'Drag & Drop', 'ログイン時起動'],
    year: '2026',
    icon: Inbox,
    gradient: 'from-teal-300 to-cyan-400',
    featured: false,
    repositories: [{ name: 'BarPocket' }],
  },
  {
    name: 'Glance × GlanceHost',
    platform: 'both',
    tagline: 'WebRTC で Mac の画面を iPhone に映して遠隔操作',
    description:
      'Mac 側で画面をキャプチャして WebRTC で低遅延に配信し，iPhone 側はトラックパッド風の操作面からマウス・キー入力を送り返します．シグナリングサーバーも自前で内蔵し，外部サービスなしに LAN 内で完結します．',
    tags: ['WebRTC', 'ScreenCaptureKit', 'SwiftUI'],
    year: '2026',
    icon: Cast,
    gradient: 'from-blue-300 to-indigo-400',
    featured: false,
    repositories: [
      { name: 'Glance', role: 'iOS ビューア' },
      { name: 'GlanceHost', role: 'macOS ホスト' },
    ],
  },
  {
    name: 'CIT-Campus-3D',
    platform: 'ios',
    tagline: 'キャンパスの3Dマップと時間割を1つにしたナビアプリ',
    description:
      '大学ポータルや manaba から時間割・課題・休講情報を取り込み，講義と建物を結びつけて次の教室まで案内します．学年暦や時限の情報をモデル化し，キャンパスを3Dで見ながら移動できることを目指しています．',
    tags: ['SwiftUI', 'MapKit', 'SwiftData', 'スクレイピング'],
    year: '2026',
    icon: Map,
    gradient: 'from-lime-300 to-emerald-400',
    featured: false,
    repositories: [{ name: 'CIT-Campus-3D' }],
  },
  {
    name: 'IntroDon',
    platform: 'both',
    tagline: 'レトロな UI で遊ぶイントロ当て音楽クイズ',
    description:
      'イントロを聴いて曲名を当てる音楽クイズアプリです．カタログの選択から出題・回答・採点までを一続きの流れにまとめ，レコードやカセットを思わせる UI で懐かしさのある体験に仕上げました．Mac 版も用意しています．',
    tags: ['SwiftUI', 'MusicKit', 'AVFoundation'],
    year: '2025 – 2026',
    icon: Disc3,
    gradient: 'from-amber-300 to-rose-300',
    featured: false,
    repositories: [
      { name: 'IntroDon', role: 'iOS' },
      { name: 'IntroDon-for-Mac', role: 'macOS' },
    ],
  },
  {
    name: 'PhotoVaultApp',
    platform: 'ios',
    tagline: '生体認証で守る写真・動画の金庫アプリ',
    description:
      '見られたくない写真や動画を，Face ID やパスコードでロックした専用の保管庫に隔離します．アルバム単位で整理でき，取り込んだメディアは端末内だけで完結して扱われます．',
    tags: ['SwiftUI', 'LocalAuthentication', 'FileManager'],
    year: '2025',
    icon: LockKeyhole,
    gradient: 'from-fuchsia-300 to-purple-400',
    featured: false,
    repositories: [{ name: 'PhotoVaultApp' }],
  },
  {
    name: 'VideoPlayer for Mac',
    platform: 'macos',
    tagline: '複数の動画を同時・同期再生できる Mac 用プレイヤー',
    description:
      '複数動画をグリッドに並べて同時に再生し，再生位置を同期できるプレイヤーです．サムネイル生成やスライドショー化，別端末からのリモート操作といった，普通のプレイヤーにない機能を積み上げています．',
    tags: ['SwiftUI', 'AVFoundation', 'Vision'],
    year: '2025 – 2026',
    icon: Clapperboard,
    gradient: 'from-orange-300 to-red-400',
    featured: false,
    repositories: [{ name: 'VideoPlayer-for-Mac' }],
  },
  {
    name: 'GymRoutineApp',
    platform: 'ios',
    tagline: '筋トレのメニューと記録を管理するトレーニングログ',
    description:
      '種目・重量・レップ数を素早く記録し，日々のトレーニングを振り返るためのアプリです．Fomura のフォーム評価に取り組む前段として，まず「記録する」体験を作り込みました．',
    tags: ['SwiftUI', 'MVVM', 'UserDefaults'],
    year: '2025',
    icon: Dumbbell,
    gradient: 'from-green-300 to-emerald-400',
    featured: false,
    repositories: [{ name: 'GymRoutineApp' }],
  },
  {
    name: 'WiFiKeyboard',
    platform: 'both',
    tagline: 'iPhone を Mac のワイヤレスキーボードにする2アプリ',
    description:
      'iPhone で打った文字やキー操作を LAN 経由で Mac に転送し，離れた場所から入力できるようにします．Mac 側はキーイベントを合成して実際の入力として反映させる，Glance へつながる最初の遠隔操作の実験でした．',
    tags: ['SwiftUI', 'Network.framework', 'CGEvent'],
    year: '2025',
    icon: Keyboard,
    gradient: 'from-sky-300 to-cyan-400',
    featured: false,
    repositories: [
      { name: 'WiFiKeyboard_iOS', role: 'iOS' },
      { name: 'WiFiKeyboard_Mac', role: 'macOS' },
    ],
  },
  {
    name: 'BusTime',
    platform: 'ios',
    tagline: 'BusTimeApp の原点となったシンプルな時刻表アプリ',
    description:
      '時刻表データから次の便を表示するだけの初期版です．ここで感じた「もっと迷わず乗りたい」という不足が，現在地や運行日境界まで踏まえて判断する BusTimeApp につながりました．',
    tags: ['SwiftUI', 'MVVM'],
    year: '2025',
    icon: Bus,
    gradient: 'from-slate-300 to-sky-500',
    featured: false,
    repositories: [{ name: 'BusTime' }],
  },
];

// アイコンの素材（imageSrc）を持つアプリ．トップの Apps セクション（アイコンの壁）に並べる．
// アイコンを用意して imageSrc を足せば，自動で壁に加わる
// 並びは，その上に流れる実画面（Projects.tsx の LINEUP_SCREENS）で最初に出てくる順．載っていないアプリ（実画面のない Subghost など）は後ろに続く
const WALL_ORDER: readonly string[] = ['BusTimeApp', 'Ark Server × VideoPlayer', 'Tsumugi', 'QuickMemo', 'Fomura', 'TeleDeck'];

function getWallRank(app: SwiftApp): number {
  const index = WALL_ORDER.indexOf(app.name);
  return index < 0 ? WALL_ORDER.length : index;
}

export const WALL_APPS: SwiftApp[] = SWIFT_APPS
  .filter((app) => Boolean(app.imageSrc))
  .sort((a, b) => getWallRank(a) - getWallRank(b));

// アイコンの素材がないアプリ．トップには並べず，別ページ（OTHER_APPS_PATH）でまとめて紹介する
export const OTHER_APPS: SwiftApp[] = SWIFT_APPS.filter((app) => !app.imageSrc);

// 「その他のアプリ」ページのパス
export const OTHER_APPS_PATH = '/apps/others';

// プラットフォーム絞り込みタブの定義
export interface PlatformFilter {
  // 絞り込みの識別子（'all' はすべて表示）
  id: AppPlatform | 'all';
  label: string;
}

export const PLATFORM_FILTERS: PlatformFilter[] = [
  { id: 'all', label: 'すべて' },
  { id: 'ios', label: 'iPhone / iPad' },
  { id: 'macos', label: 'Mac' },
];

// プラットフォーム表示用のラベル
export const PLATFORM_LABELS: Record<AppPlatform, string> = {
  ios: 'iOS',
  macos: 'macOS',
  both: 'iOS + macOS',
};

// 絞り込み条件にアプリが一致するかを判定する．
// 'both'（両対応）のアプリは iOS / macOS どちらの絞り込みでも表示する．
export function matchesPlatform(app: SwiftApp, filterId: AppPlatform | 'all'): boolean {
  if (filterId === 'all') {
    return true;
  }
  return app.platform === filterId || app.platform === 'both';
}

// GitHub リポジトリの URL を組み立てる
export function buildRepositoryUrl(githubUsername: string, repositoryName: string): string {
  return `https://github.com/${githubUsername}/${repositoryName}`;
}

// リポジトリ名 → アプリのキャッチコピーの対応表．
// GitHub 側に description が無いリポジトリの説明を補うために使う．
const TAGLINE_BY_REPOSITORY: Record<string, string> = SWIFT_APPS.reduce(
  (map, app) => {
    app.repositories.forEach((repository) => {
      map[repository.name.toLowerCase()] = app.tagline;
    });
    return map;
  },
  {} as Record<string, string>,
);

// リポジトリ名からキャッチコピーを取得する（該当が無ければ undefined）
export function findTaglineByRepository(repositoryName: string): string | undefined {
  return TAGLINE_BY_REPOSITORY[repositoryName.toLowerCase()];
}

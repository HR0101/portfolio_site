import type { ArchitectureDiagramSpec } from '../components/ArchitectureDiagram';

// Skills セクション：EkiHub の実構造に基づく Web 構成図（ダミー localhost 枠を置換）
export const SKILLS_WEB_DIAGRAM: ArchitectureDiagramSpec = {
  slug: 'skills-web-ekihub',
  width: 440,
  height: 112,
  title: 'EkiHub の処理フロー',
  desc: '複数の最寄駅を入力し，路線グラフと所要時間の公平性探索を経て中心駅候補を返す構成図．',
  nodes: [
    { id: 'input', x: 4, y: 16, w: 120, h: 80, tag: 'INPUT', title: '複数の最寄駅', sub: '出発地・人数' },
    { id: 'engine', x: 160, y: 16, w: 128, h: 80, tag: 'NEXT.JS', title: '公平性探索', sub: '路線 × 時間', focal: true },
    { id: 'output', x: 324, y: 16, w: 112, h: 80, tag: 'RESULT', title: '中心駅候補', sub: 'ekihub.jp' },
  ],
  edges: [
    { d: 'M 124 56 L 154 56', accent: true },
    { d: 'M 288 56 L 318 56', accent: true },
  ],
};

// Skills セクション：FraTerm の実構造に基づく Python パイプライン図（汎用 Data → Script → Done を置換）
export const SKILLS_PYTHON_DIAGRAM: ArchitectureDiagramSpec = {
  slug: 'skills-python-fraterm',
  width: 440,
  height: 112,
  title: 'FraTerm の動画変換パイプライン',
  desc: '動画フレームをデコード・縮小し，輝度から文字へ変換して端末に再生する構成図．',
  nodes: [
    { id: 'video', x: 4, y: 16, w: 120, h: 80, tag: 'FRAME', title: '動画フレーム', sub: 'デコード・縮小' },
    { id: 'convert', x: 160, y: 16, w: 128, h: 80, tag: 'FRATERM', title: '輝度→文字変換', sub: 'Python CLI', focal: true },
    { id: 'tty', x: 324, y: 16, w: 112, h: 80, tag: 'TTY', title: '端末で再生', sub: 'ANSI 出力' },
  ],
  edges: [
    { d: 'M 124 56 L 154 56', accent: true },
    { d: 'M 288 56 L 318 56', accent: true },
  ],
};

// BusTimeApp 詳細ページ：アプリ・Widget・Live Activity・Siri が共通の便判断を共有する構成
export const BUSTIME_ARCH_DIAGRAM: ArchitectureDiagramSpec = {
  slug: 'bustimeapp-architecture',
  width: 760,
  height: 276,
  eyebrow: 'ARCHITECTURE',
  title: '単一の便・経路判断をすべての入口で共有する構成',
  desc: '時刻表・祝日データと現在地・時間帯を単一の共有ロジックで評価し，SwiftUI 本体・WidgetKit / Live Activity・App Intents（Siri）へ同じ結果を届ける構成図．',
  caption: '午前 4 時の運行日境界や土日祝の判定を 1 か所にまとめ，アプリ本体・ウィジェット・Live Activity・Siri で判断が割れない構造にしています．',
  nodes: [
    { id: 'schedule', x: 16, y: 36, w: 188, h: 80, tag: 'DATA', title: '時刻表・祝日データ', sub: '午前4時 運行日境界' },
    { id: 'context', x: 16, y: 160, w: 188, h: 80, tag: 'CONTEXT', title: '現在地・時間帯', sub: '経路の先回り提案' },
    { id: 'core', x: 276, y: 88, w: 196, h: 100, tag: 'SHARED CORE', title: '共通の便・経路判断', sub: '残り便と次便を一元評価', focal: true },
    { id: 'app', x: 548, y: 20, w: 196, h: 68, tag: 'APP', title: 'SwiftUI 本体', sub: '時刻表・通知設定' },
    { id: 'widget', x: 548, y: 104, w: 196, h: 68, tag: 'EXTENSION', title: 'Widget / Live Activity', sub: 'WidgetKit · ActivityKit' },
    { id: 'siri', x: 548, y: 188, w: 196, h: 68, tag: 'VOICE', title: 'Siri・ショートカット', sub: 'App Intents' },
  ],
  edges: [
    { d: 'M 204 76 L 232 76 Q 240 76 240 84 L 240 112 Q 240 120 248 120 L 270 120' },
    { d: 'M 204 200 L 232 200 Q 240 200 240 192 L 240 164 Q 240 156 248 156 L 270 156' },
    { d: 'M 472 112 L 500 112 Q 508 112 508 104 L 508 62 Q 508 54 516 54 L 542 54', accent: true },
    { d: 'M 472 138 L 542 138', accent: true },
    { d: 'M 472 164 L 500 164 Q 508 164 508 172 L 508 214 Q 508 222 516 222 L 542 222', accent: true },
  ],
};

// EkiHub 詳細ページ：公的オープンデータと公平性算出・Leaflet 描画の全体構成
export const EKIHUB_ARCH_DIAGRAM: ArchitectureDiagramSpec = {
  slug: 'ekihub-architecture',
  width: 760,
  height: 276,
  eyebrow: 'ARCHITECTURE',
  title: 'オープンデータと公平性算出エンジンの構成',
  desc: 'OpenStreetMap・国土数値情報と公共交通オープンデータ（ODPT）を Next.js の算出エンジンで処理し，Leaflet 地図と共有出力へ返す構成図．',
  caption: '算出ロジックをフレームワークから分離し，API キー不要の Leaflet 地図と公的オープンデータで ekihub.jp を構成しています．',
  nodes: [
    { id: 'opendata', x: 16, y: 36, w: 188, h: 80, tag: 'OPEN DATA', title: 'OSM・国土数値情報', sub: '駅位置・乗降客数' },
    { id: 'odpt', x: 16, y: 160, w: 188, h: 80, tag: 'LIVE API', title: '公共交通データ ODPT', sub: '首都圏の鉄道運行情報', dashed: true },
    { id: 'engine', x: 276, y: 88, w: 196, h: 100, tag: 'NEXT.JS /API', title: '集合駅 算出エンジン', sub: '公平性・時間・運賃評価', focal: true },
    { id: 'map', x: 548, y: 36, w: 196, h: 80, tag: 'MAP UI', title: 'Leaflet 地図描画', sub: 'キー不要・経路と重心' },
    { id: 'share', x: 548, y: 160, w: 196, h: 80, tag: 'OUTPUT', title: '候補比較・共有出力', sub: 'URL・QR・周辺スポット' },
  ],
  edges: [
    { d: 'M 204 76 L 232 76 Q 240 76 240 84 L 240 112 Q 240 120 248 120 L 270 120' },
    { d: 'M 204 200 L 232 200 Q 240 200 240 192 L 240 164 Q 240 156 248 156 L 270 156', dashed: true },
    { d: 'M 472 120 L 500 120 Q 508 120 508 112 L 508 84 Q 508 76 516 76 L 542 76', accent: true },
    { d: 'M 472 156 L 500 156 Q 508 156 508 164 L 508 192 Q 508 200 516 200 L 542 200', accent: true },
  ],
};

// Subghost 詳細ページ：片方向 Unix Socket と「CLI へ逆送信しない」監視専用境界
export const SUBGHOST_ARCH_DIAGRAM: ArchitectureDiagramSpec = {
  slug: 'subghost-architecture',
  width: 760,
  height: 244,
  eyebrow: 'ARCHITECTURE',
  title: '非遮断ブリッジと片方向監視の境界',
  desc: 'CLI フックから 1 秒タイムアウトの軽量ブリッジと Unix Socket を経由して Subghost 本体が受信し，祖先プロセスから端末を特定してノッチと通知へ反映する片方向構成図．',
  caption: 'ソケット不在時はブリッジが即座に正常終了するため CLI の作業を止めず，本体から CLI へコマンドを逆送信しない監視専用の境界を守ります．',
  nodes: [
    { id: 'cli', x: 16, y: 28, w: 156, h: 84, tag: 'PROCESS', title: 'CLI エージェント', sub: '/bin/sh -c フック発火' },
    { id: 'bridge', x: 204, y: 28, w: 164, h: 84, tag: 'BRIDGE', title: '非遮断ブリッジ', sub: '1秒 timeout・失敗無視' },
    { id: 'app', x: 400, y: 28, w: 176, h: 84, tag: 'UNIX SOCKET', title: 'Subghost 本体', sub: '祖先10段で端末特定', focal: true },
    { id: 'hud', x: 608, y: 28, w: 136, h: 84, tag: 'MACOS UI', title: 'ノッチ・通知', sub: '状態表示・端末移動' },
    { id: 'boundary', x: 204, y: 156, w: 372, h: 68, tag: 'READ-ONLY BOUNDARY', title: 'CLI へ逆送信しない（監視専用）', sub: '承認・中断・ログ読取は既定で無効', dashed: true },
  ],
  edges: [
    { d: 'M 172 70 L 198 70' },
    { d: 'M 368 70 L 394 70', accent: true },
    { d: 'M 576 70 L 602 70', accent: true },
    { d: 'M 488 112 L 488 150', dashed: true },
  ],
};

// Tsumugi 詳細ページ：オンデバイス既定診断と任意 AI 診断・織り可視化の構成
export const TSUMUGI_ARCH_DIAGRAM: ArchitectureDiagramSpec = {
  slug: 'tsumugi-architecture',
  width: 760,
  height: 276,
  eyebrow: 'ARCHITECTURE',
  title: '端末内完結を既定にした診断と可視化の構成',
  desc: '共有シートから保存した記事本文を既定では端末内のルールベース診断で評価し，任意設定時のみ AI 診断を併用して織り可視化と検索へつなぐ構成図．',
  caption: '既定の診断は外部送信を行わず端末内で完結し，判定できない項目はスコアから除外して再計算します．',
  nodes: [
    { id: 'share', x: 16, y: 96, w: 168, h: 84, tag: 'ENTRY', title: '共有シート保存', sub: '記事本文を端末へ保持' },
    { id: 'local', x: 244, y: 28, w: 224, h: 92, tag: 'ON-DEVICE DEFAULT', title: '端末内ルールベース診断', sub: '5項目信頼度 × トピック半減期', focal: true },
    { id: 'ai', x: 244, y: 160, w: 224, h: 84, tag: 'OPTIONAL', title: '任意の AI 詳細診断', sub: '自身の API キー登録時のみ', dashed: true },
    { id: 'weave', x: 532, y: 36, w: 212, h: 80, tag: 'VISUAL', title: '織りの可視化（経×緯）', sub: '信頼度 × 鮮度スコア' },
    { id: 'search', x: 532, y: 160, w: 212, h: 80, tag: 'LIBRARY', title: '全文保持・検索', sub: 'タグ × 意味の近さ' },
  ],
  edges: [
    { d: 'M 184 124 L 208 124 Q 216 124 216 116 L 216 82 Q 216 74 224 74 L 238 74', accent: true },
    { d: 'M 184 152 L 208 152 Q 216 152 216 160 L 216 194 Q 216 202 224 202 L 238 202', dashed: true },
    { d: 'M 468 74 L 526 74', accent: true },
    { d: 'M 468 96 L 492 96 Q 500 96 500 104 L 500 180 Q 500 188 508 188 L 526 188' },
    { d: 'M 468 212 L 526 212', dashed: true },
  ],
};

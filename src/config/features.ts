// 追加した要素の表示スイッチ．false の要素は，ホーム・ナビ・⌘K・sitemap から外れる（コードは残してあり，true に戻せば復帰する）．
// lab・notes・studio は，ページ自体を src/disabled/ へ移してある．
// studio を戻すときは src/disabled/studio を src/app/studio へ，assets/cosmic_shallows/public_backup/* を public/ へ戻し，studio を true にする．
export const FEATURES = {
  // 3D作品展示室 /studio（高負荷フル3D＋2パス水中屈折＋実写スキャンPBR版）
  studio: false,
  // 実験室 /lab とホームの予告
  lab: false,
  // 制作ノート /notes とホームの予告
  notes: false,
  // Skills の「実装の展示室」（4 タブ）とカードからの導線
  skillLab: false,
  // 制作の姿勢の「EVIDENCE」
  evidence: false,
  // GitHub の「最近の制作記録」
  devLog: false,
  // Contact の「相談できること」
  contactIntro: false,
  // Apps の「順に見る／一覧で見る」の切り替えを，粘って移る流体タブにする（false なら，面が滑る今の表示）
  liquidTabs: true,
  // Apps の壁のパネルの実画面を，Z 方向の 4 層へ離す「分解」ボタン（false なら，今の画面のまま）
  explodedView: true,
  // 何もない所でカーソルに合わせて流れる流体（背景の canvas）．2026-11-21 に世界観の統一で外したが，2026-11-22 にユーザーの希望で戻した．
  // 2026-11-30 にユーザーの希望で既定をオフにした（背景を水溜まりへ作り直す検討中．true に戻せば復帰する）
  fluidCursor: false,
  // 章の間を横切る太い曲線（スクロールで描かれる）．2026-11-21 に外した（章の間には帯の飾りを置かない）．ホームでは使っていない
  strokeCurves: false,
  // 大きな文字が 1 語ずつ間隔を空けて広がる帯．2026-11-21 に外した（ホームでは使っていない）
  spreadWords: false,
  // 画面の枠の四隅の「＋」の印と，点つきの丸いボタン
  cornerMarks: true,
  // BusTimeApp の紹介ページで，録画の枠がスクロールで画面いっぱいに育つ
  growingReel: true,
  // 自己紹介より後のセクション帯（post-about-prism-band）と Contact の背景に敷く水溜まり（WebGL2）
  puddle: true,
} as const;

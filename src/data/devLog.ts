// 日付は表示用の YYYY-MM-DD．同日の記録は新しく編集したものを先頭に置く．
export interface DevLogEntry {
  id: string;
  date: string;
  title: string;
  change: string;
  benefit: string;
  // 作品のアイコン（正方形）．題名に作品名があるので，代わりの文は付けない
  imageSrc: string;
  link?: {
    href: string;
    label: string;
  };
}

// 作品に実際に加えた変更を，新しい順に3件掲載する．日付（日本時間）と内容は，公開リポジトリの履歴と App Store で確かめたものだけを書く．
export const devLog: readonly DevLogEntry[] = [
  {
    // HR0101/QuickMemo v0.14.0（#74）
    id: 'quickMemoSkill',
    date: '2026-12-30',
    title: 'QuickMemo のメモを，AI に読ませる',
    change: 'スキルを入れておくと，Claude Code に「メモを見て」と頼むだけで，そのタブのメモを読むようにしました．',
    benefit: '書きためた指示を，貼り付けずに渡せます．',
    imageSrc: '/projects/quickmemo.webp',
    link: { href: '/apps/quickmemo', label: 'QuickMemo の紹介へ' },
  },
  {
    // HR0101/subghost #32
    id: 'subghostPrivacy',
    date: '2026-12-28',
    title: '画面共有中は，Subghost の本文を隠す',
    change: '画面の共有・収録中とカメラの使用中は，本文とセッション名を自動で隠し，終わると元に戻すようにしました．',
    benefit: 'API キーやパスワードなど，形や項目名から分かる機密情報は，いつも伏せ字になります．',
    imageSrc: '/projects/subghost.webp',
    link: { href: '/apps/subghost', label: 'Subghost の紹介へ' },
  },
  {
    // App Store の公開日（apps.ts の appStoreUrl）
    id: 'busTimeAppStore',
    date: '2026-12-06',
    title: 'BusTimeApp を App Store で公開',
    change: '「コロンブスバスタイムテーブル」の名前で，無料で配信を始めました．',
    benefit: 'App Store から，iPhone にそのまま入れて使えます．',
    imageSrc: '/projects/bustimeapp.webp',
    link: { href: '/apps/bustimeapp', label: 'BusTimeApp の紹介へ' },
  },
];

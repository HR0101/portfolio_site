// 紹介ページの先頭で試せる再現の内容．
// 文章を変えたら，手書き風の書体（yomogi-demo.woff2）も作り直す．含まれない文字は OS の書体で表示される．
//   pyftsubset Yomogi-Regular.ttf --text="（この下の title・text・detail の文字）" --name-IDs='*' --flavor=woff2 --output-file=yomogi-demo.woff2
// 書体の使用許諾（SIL OFL 1.1）は public/fonts/yomogi-OFL.txt に置いてある．

export interface DemoItem {
  text: string;
  // 項目の下に字下げした補足．項目と一緒に送られる
  detail?: string;
  // AI の返事（再現用に書いたもの）
  answer: string;
}

export interface DemoTab {
  id: 'api' | 'docs';
  cli: string;
  title: string;
  items: DemoItem[];
}

export const DEMO_TABS: readonly DemoTab[] = [
  {
    id: 'api',
    cli: 'Claude Code',
    title: 'ログインの修正',
    items: [
      { text: '期限切れの判定を直す', answer: '直しました．token.ts:42' },
      { text: '401のときだけ1回再送する', detail: '2回目も失敗したらログアウト', answer: '再送は1回だけにしました．' },
      { text: 'テストを追加する', answer: '3件追加し，すべて通りました．' },
    ],
  },
  {
    id: 'docs',
    cli: 'Codex CLI',
    title: 'READMEの更新',
    items: [
      { text: 'スクリーンショットを撮り直す', answer: '4枚を差し替えました．' },
      { text: 'インストール手順を見直す', answer: '抜けていた手順を1つ足しました．' },
      { text: '英語版にも反映する', answer: 'README.md も更新しました．' },
    ],
  },
];

// 最初の 1 件は，送り終えた状態から始める
export const INITIAL_SENT_COUNT = 1;

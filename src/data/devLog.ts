// 日付は表示用の YYYY-MM-DD．同日の記録は新しく編集したものを先頭に置く．
export interface DevLogEntry {
  id: string;
  date: string;
  title: string;
  change: string;
  benefit: string;
  link?: {
    href: string;
    label: string;
  };
}

// このサイトで実際に変更した内容を，新しい順に3件掲載する。
export const devLog: readonly DevLogEntry[] = [
  {
    id: 'appOverview',
    date: '2026-12-13',
    title: '作品紹介を短く，読みやすく',
    change: '主なアプリの紹介を，どんなときにどう使うかがわかる短い文章にまとめました．',
    benefit: '作品を切り替えても，対応 OS や使った技術を同じ位置で確認できます．',
    link: { href: '/#projects', label: 'アプリを選ぶ' },
  },
  {
    id: 'tokyoLight',
    date: '2026-12-12',
    title: '東京の時間に合わせて光を変える',
    change: '東京の時刻に合わせて，水面に映る光と時計の文字色が変わるようにしました．',
    benefit: '東京の時計を開くと，朝から夜までの光と雨の強さを試せます．',
    link: { href: '/#hero', label: '時計のあるトップへ' },
  },
  {
    id: 'skillExamples',
    date: '2026-12-12',
    title: '使った技術と作品をつなぐ',
    change: 'ウィジェットに次の便を出すときは WidgetKit，筋トレの姿勢を読み取るときは MediaPipe を使っています．',
    benefit: '技術名から，その技術が実際に役立つ場面をたどれます．',
    link: { href: '/#skill-examples', label: '使用例を見る' },
  },
];

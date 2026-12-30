// 実際の QuickMemo のメモを，画面の外で2倍の大きさに描いて保存した画像（文章は見本）
export const SCREEN_DIR = '/projects/quickmemo-screens';

export const THEME_SIZE = { width: 880, height: 460 };
export const MODE_SIZE = { width: 880, height: 612 };
export const TAB_SIZE = { width: 800, height: 440 };

export interface MemoTheme {
  id: string;
  name: string;
  note: string;
}

// アプリの設定画面と同じ順に並べる
export const MEMO_THEMES: readonly MemoTheme[] = [
  { id: 'standard', name: '標準', note: 'macOS の外観に合わせて，明るい背景と暗い背景が切り替わります．' },
  { id: 'sticky-note', name: '付箋', note: '罫線の入った紙です．カラーラベルを付けると，紙の色が変わります．' },
  { id: 'whiteboard', name: 'ホワイトボード', note: 'マーカーで書いたような文字です．ダークモードでは黒板になります．' },
  { id: 'blackboard', name: '黒板', note: '木の枠が付いた黒板です．見出しは黄色のチョークの色です．' },
  { id: 'dot-grid', name: 'ドット方眼', note: '文字の行が，方眼の点の間隔にそろいます．' },
  { id: 'index-card', name: '情報カード', note: '見出しの下に赤い線を引いた，白いカードです．' },
  { id: 'blueprint', name: '設計図', note: '紺色の方眼紙に，白い文字で書きます．' },
  { id: 'terminal', name: 'ターミナル風', note: '黒い背景に，等幅の文字と緑の見出しです．' },
];

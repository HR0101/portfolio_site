import type { Metadata } from 'next';
import Link from 'next/link';
import { GitHubIcon } from '../../../components/icons/GitHubIcon';
import { siteConfig } from '../../../config/site';
import { buildRepositoryUrl } from '../../../data/apps';
import { CopyCommand } from './copy-command';
import { MemoDemo } from './memo-demo';
import { ModeToggle } from './mode-toggle';
import { SCREEN_DIR, TAB_SIZE } from './screens';
import { ThemePicker } from './theme-picker';
import styles from './quickmemo.module.css';

const title = 'QuickMemo — ターミナルのタブごとに，専用のメモを．';
const description = 'Claude Code，Codex CLI，Antigravity CLI の横に置く macOS 用のメモアプリです．AI への指示を書きためて，1件ずつ送れます．使い方，テーマ，インストール方法を紹介します．';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/apps/quickmemo' },
  openGraph: { title, description, url: '/apps/quickmemo', type: 'website' },
};

const REPOSITORY_URL = buildRepositoryUrl(siteConfig.githubUsername, 'QuickMemo');
const INSTALL_COMMAND = 'brew install --cask HR0101/tap/quickmemo';

// タブごとのメモ．重ねて置く順（手前が最後）
const TAB_MEMOS = [
  { id: 'release', alt: 'release のタブの緑のメモ．リリース準備の3項目のうち，2つに完了の印が付いている' },
  { id: 'docs', alt: 'docs のタブの青いメモ．READMEの更新の3項目が並ぶ' },
  { id: 'api', alt: 'api のタブの黄色いメモ．ログインの修正の3項目が並ぶ' },
];

const SEND_KEYS = [
  { keys: '⌥⌘↩', name: '1件ずつ任せる', text: '最初の未完了の項目を，字下げした補足と一緒に送って実行します．送れた項目には完了の印が付きます．' },
  { keys: '⌘↩', name: '下書きを渡す', text: '選んだ文章を入力欄に貼り付けます．何も選んでいなければ，ページ全体を貼り付けます．' },
  { keys: '⇧⌘↩', name: '貼り付けて実行する', text: '⌘↩ と同じ文章を，そのまま実行します．' },
];

const SAFETY = [
  { term: '保存', text: '初期設定では保存せず，QuickMemo を終了するか Mac を再起動すると消えます．残すときは，設定で期間を選びます．' },
  { term: '暗号化', text: 'Mac に保存するメモと送信履歴を暗号化できます．初期設定ではオフです．' },
  { term: '秘密の情報', text: '形式の決まった API キーや秘密鍵を見つけると，保存を止めます．見落とすこともあるため，残したくないメモは保存しない設定で開けます．' },
  { term: '権限', text: 'アクセシビリティと入力監視の許可は要りません．Ghostty，iTerm2，Terminal.app では，タブを見分けて文章を送るためにオートメーションの許可を使います．' },
];

const TERMINALS = [
  { name: 'Ghostty，iTerm2，WezTerm，Orca，tmux', memo: 'タブごと', send: '元のタブへ直接送る' },
  { name: 'Terminal.app', memo: 'タブごと', send: 'クリップボードにコピー' },
  { name: 'Warp（未確認）', memo: 'アプリ全体で1つ', send: 'クリップボードにコピー' },
];

export default function QuickMemoPage() {
  return (
    <article className={styles.page} data-product-page>
      <div className={styles.inner}>
        <nav className={styles.nav} aria-label="QuickMemo ナビゲーション">
          <Link href="/#projects">← アプリの一覧</Link>
          <strong>QuickMemo</strong>
          <a href="#quickmemo-install">インストール ↓</a>
        </nav>

        <header className={styles.hero}>
          <p className={styles.name} data-morph-title>
            <img data-morph-icon src="/projects/quickmemo.webp" alt="" width={40} height={40} />
            QuickMemo <small>macOS 13 以降</small>
          </p>
          <h1><span>ターミナルの</span><span>タブごとに，</span><br /><span>専用のメモを．</span></h1>
          <div className={styles.lead}>
            <p>Claude Code，Codex CLI，Antigravity CLI の横に置くメモアプリです．AI への指示を書きためて，1件ずつ送れます．</p>
            <div className={styles.links}>
              <a href="#quickmemo-install">インストール方法</a>
              <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
                <GitHubIcon className="w-4 h-4" /> ソースコード<span className="sr-only">（新しいタブで開きます）</span>
              </a>
            </div>
          </div>
        </header>
        <MemoDemo />

        <section aria-labelledby="quickmemo-steps">
          <h2 id="quickmemo-steps">使い方</h2>
          <ol className={styles.steps}>
            <li><kbd>!m</kbd><h3>メモを開く</h3><p>AI CLI の入力欄で打つと，そのタブのメモが開きます．普通のシェルでは <code>m</code> です．</p></li>
            <li><kbd aria-label="command + L">⌘L</kbd><h3>頼みたいことを書く</h3><p>書いた行でこのキーを押すと，その行がチェック項目になります．</p></li>
            <li><kbd aria-label="option + command + return">⌥⌘↩</kbd><h3>上から1件ずつ送る</h3><p>最初の未完了の項目を送って実行し，完了の印を付けます．</p></li>
          </ol>
          <p className={styles.note}>AI の作業中は，<code>!m</code> を打っても作業が終わるまで開かないことがあります．QuickMemo が起動していれば，<kbd aria-label="control + option + M">⌃⌥M</kbd> ですぐに開けます．</p>
        </section>

        <section className={styles.split} aria-labelledby="quickmemo-tabs">
          <div>
            <h2 id="quickmemo-tabs">タブごとに別のメモ</h2>
            <p>文章も，位置も，色も，タブごとに覚えています．タブを切り替えると，メモも入れ替わります．</p>
            <p>ブラウザなど別のアプリに移ると隠れ，ターミナルに戻るとまた現れます．入力中のフォーカスは奪いません．</p>
          </div>
          <figure className={styles.tabMemos}>
            {TAB_MEMOS.map(memo => (
              <img key={memo.id} src={`${SCREEN_DIR}/tab-${memo.id}.webp`} alt={memo.alt} {...TAB_SIZE} loading="lazy" decoding="async" />
            ))}
            <figcaption>実際のメモの画面です．文章は見本で，テーマは「付箋」です．</figcaption>
          </figure>
        </section>

        <section className={styles.split} data-reverse aria-labelledby="quickmemo-send">
          <div>
            <h2 id="quickmemo-send">AI への渡し方</h2>
            <dl className={styles.sendKeys}>
              {SEND_KEYS.map(({ keys, name, text }) => (
                <div key={keys}><dt><kbd>{keys}</kbd>{name}</dt><dd>{text}</dd></div>
              ))}
            </dl>
            <p>送り先は，メモを開いたタブだけです．見つからないときは別のタブへ送らず，クリップボードにコピーします．</p>
            <p>Claude Code には，「メモを見て」と頼んで読んでもらうこともできます．最初に一度，専用のスキルを入れます．</p>
          </div>
          <figure className={styles.sent}>
            <img src={`${SCREEN_DIR}/sent.webp`} alt="⌥⌘↩ を押した直後のメモ．2件目に完了の印が付き，右上に「送信しました（残り1件）」と表示されている" width={840} height={400} loading="lazy" decoding="async" />
            <figcaption>送った直後のメモ．テーマは「標準」です．</figcaption>
          </figure>
        </section>

        <section className={styles.split} aria-labelledby="quickmemo-modes">
          <div>
            <h2 id="quickmemo-modes"><span>Markdown で書いて，</span><span>整えて読む</span></h2>
            <p><kbd aria-label="command + E">⌘E</kbd> を押すと，見出し，表，チェックボックスを整えた閲覧モードになります．</p>
            <p>チェックボックスは，どちらのモードでもクリックで切り替えられます．</p>
          </div>
          <ModeToggle />
        </section>

        <section aria-labelledby="quickmemo-themes">
          <h2 id="quickmemo-themes">8種類のテーマ</h2>
          <p>紙や板の色と一緒に，文字の書体も変わります．</p>
          <ThemePicker />
        </section>

        <section aria-labelledby="quickmemo-safety">
          <h2 id="quickmemo-safety">保存と権限</h2>
          <dl className={styles.safety}>
            {SAFETY.map(({ term, text }) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}
          </dl>
          <div className={styles.tableWrap}>
            <table>
              <caption>対応ターミナル</caption>
              <thead><tr><th scope="col">ターミナル</th><th scope="col">メモの単位</th><th scope="col">メモからの送信</th></tr></thead>
              <tbody>
                {TERMINALS.map(({ name, memo, send }) => <tr key={name}><th scope="row">{name}</th><td>{memo}</td><td>{send}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>

        <section id="quickmemo-install" aria-labelledby="quickmemo-install-heading">
          <h2 id="quickmemo-install-heading">インストール</h2>
          <CopyCommand command={INSTALL_COMMAND} />
          <p>有料の Apple Developer ID で署名していないため，そのままでは macOS にブロックされます．配布元を確認したうえで，インストール後に表示される <code>xattr</code> のコマンドを実行してください．更新のたびに必要です．</p>
          <p>
            Homebrew を使わない入れ方，更新，アンインストールは，
            <a className={styles.textLink} href={`${REPOSITORY_URL}/blob/main/README.ja.md#インストール`} target="_blank" rel="noopener noreferrer">README で説明しています<span className="sr-only">（新しいタブで開きます）</span></a>．
          </p>
        </section>

        <section aria-labelledby="quickmemo-source">
          <h2 id="quickmemo-source">ソースコード</h2>
          <p>Swift と AppKit で作り，GPL-3.0 で公開しています．</p>
          <div className={styles.links}>
            <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
              <GitHubIcon className="w-4 h-4" /> QuickMemo<span className="sr-only">のソースコード（新しいタブで開きます）</span>
            </a>
          </div>
        </section>
      </div>
    </article>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { GitHubIcon } from '../../../components/icons/GitHubIcon';
import { siteConfig } from '../../../config/site';
import { buildRepositoryUrl } from '../../../data/apps';
import { ScreenTour } from './screen-tour';
import { PhoneTour } from './phone-tour';
import { MiniDemos } from './mini-demos';
import { AppearanceWipe } from './appearance-wipe';
import { SCREEN_DIR } from './screen-assets';
import styles from './overview.module.css';

const description = 'Mac に保存した動画と写真を、同じ Wi-Fi の iPhone やブラウザで楽しめる Ark Server の使い方と画面を紹介します。';

export const metadata: Metadata = {
  title: 'Ark Server — Mac の動画と写真を，iPhone やブラウザで．',
  description,
  alternates: { canonical: '/apps/arkserver' },
  openGraph: {
    title: 'Ark Server — Mac の動画と写真を，iPhone やブラウザで．',
    description,
    url: '/apps/arkserver',
    type: 'website',
  },
};

function RepositoryLink({ name }: { name: string }) {
  return (
    <a href={buildRepositoryUrl(siteConfig.githubUsername, name)} target="_blank" rel="noopener noreferrer">
      <GitHubIcon className="w-4 h-4" /> {name}
      <span className="sr-only">のソースコード（新しいタブで開きます）</span>
    </a>
  );
}

export default function ArkServerPage() {
  return (
    <article className={styles.page} data-product-page>
      <nav className={styles.nav} aria-label="Ark Server ナビゲーション">
        <Link href="/#projects">← アプリの一覧</Link>
        <strong>Ark Server</strong>
        <a href="#ark-screens">画面を見る ↓</a>
      </nav>
      <header className={styles.hero}>
        <div>
          <p className={styles.name} data-morph-title>
            <img data-morph-icon src="/projects/arkserver.svg" alt="" width={40} height={40} />
            Ark Server <small>macOS 15.5 以降</small>
          </p>
          <h1>Macの動画と写真を、<br />手元の端末で。</h1>
          <p>自宅の Mac をメディアサーバーに。同じ Wi-Fi につないだ iPhone やブラウザで、ライブラリを開けます。</p>
          <div className={styles.links}>
            <a href={buildRepositoryUrl(siteConfig.githubUsername, 'ArkServer')} target="_blank" rel="noopener noreferrer">
              <GitHubIcon className="w-4 h-4" /> ソースコード<span className="sr-only">（新しいタブで開きます）</span>
            </a>
            <a href="#ark-screens">画面を見る ↓</a>
          </div>
        </div>
        <figure data-morph-surface>
          <img data-morph-target src={SCREEN_DIR + '/dashboard.webp'} alt="Ark Server の Mac 用の接続画面" width={840} height={525} fetchPriority="high" />
        </figure>
      </header>
      <section>
        <h2>使い方</h2>
        <ol className={styles.steps}>
          <li><strong>Mac で配信を開始</strong><p>Ark Server に動画や写真を追加して、サーバーを起動します。</p></li>
          <li><strong>同じ Wi-Fi で接続</strong><p>iPhone の VideoPlayer で Mac を選ぶか、ブラウザで Mac に表示された接続先を開きます。</p></li>
          <li><strong>PIN を入力して再生</strong><p>6桁の PIN を入力し、見たい動画や写真をライブラリから選びます。</p></li>
        </ol>
        <p className={styles.note}>通信には HTTP を使うため、信頼できる自宅の Wi-Fi 内で利用します。Mac はライブラリの記録を3世代分保存し、破損時にはバックアップから復元します。</p>
      </section>
      <section id="ark-screens">
        <h2>端末ごとの画面</h2>
        <nav className={styles.deviceNav} aria-label="端末を選ぶ">
          <a href="#ark-mac">Mac</a><a href="#ark-iphone">iPhone</a><a href="#ark-browser">ブラウザ</a>
        </nav>
        <div className={styles.device} id="ark-mac">
          <h3>Mac で整理して、見たい場面を探す</h3>
          <p>アルバムの整理から、同じ場面を収めた動画の比較、見どころの切り出しまで。画面名を選ぶと、その操作を実画面で確認できます。</p>
          <ScreenTour />
          <details><summary>差分の切り替え・シーンの仕分け・頭出しを試す</summary><MiniDemos /></details>
          <details><summary>ライトとダークの外観を見比べる</summary><AppearanceWipe /></details>
        </div>
        <div className={styles.device} id="ark-iphone">
          <h3>iPhone で再生する、Mac を操作する</h3>
          <p>VideoPlayer は同じ Wi-Fi の Mac を自動で見つけます。Mac のアルバムや動画を手元で開け、端末に保存した動画はつながらないときも見られます。Mac で再生しているときは、iPhone がリモコンになります。</p>
          <PhoneTour />
        </div>
        <div className={styles.device} id="ark-browser">
          <h3>ブラウザで開いて、続きから見る</h3>
          <p>Mac の QR コードを「ブラウザ」に切り替えて読み取ると、ブラウザでライブラリが開きます。「ショート」で縦動画を送り、「続きを見る」で前回の再生位置に戻れます。「アルバム」ではファイルの追加や移動もできます。</p>
          <img className={styles.browserShot} src={SCREEN_DIR + '/web-home.webp'} alt="左にナビゲーション、右に動画の一覧が並ぶブラウザのホーム画面" width={840} height={525} loading="lazy" />
        </div>
      </section>
      <section id="source">
        <h2>ソースコード</h2>
        <p>Mac 用の Ark Server と iPhone 用の VideoPlayer を GitHub で公開しています。</p>
        <div className={styles.links}><RepositoryLink name="ArkServer" /><RepositoryLink name="VideoPlayer" /></div>
      </section>
    </article>
  );
}

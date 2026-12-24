import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Bell, LocateFixed, Layers, MoonStar, CloudRain, Waves, Wind, Snowflake, Sparkles } from 'lucide-react';
import { siteConfig } from '../../../config/site';
import { ArchitectureDiagram } from '../../../components/ArchitectureDiagram';
import { BUSTIME_ARCH_DIAGRAM } from '../../../data/architectureDiagrams';
import { SWIFT_APPS } from '../../../data/apps';
import { DemoScene } from './demo-scene';
import { SkyGallery } from './sky-gallery';
import { AppIconCube } from './app-icon-cube';
import { FeatureGallery } from './feature-gallery';
import { ProductMotion } from '../../../components/ProductMotion';
import styles from './product.module.css';

const description = '次に乗れる便を、迷わず確認。BusTimeAppの経路判断、時刻や天気で変わるドット絵の風景、通知・ウィジェットへのこだわりを紹介します。';
export const metadata: Metadata = {
  title: 'BusTimeApp — 次のバスへ、迷わず。', description,
  alternates: { canonical: '/apps/bustimeapp' },
  openGraph: { title: 'BusTimeApp — 次のバスへ、迷わず。', description, url: '/apps/bustimeapp', type: 'website', images: [{ url: '/projects/bustimeapp-background-cycle.png', width: 1600, height: 900, alt: 'BusTimeAppの実際の描画コードによる朝・昼・夕暮れ・夜の背景' }] },
};

const weatherDetails = [
  { icon: CloudRain, title: '雨の日には、雨の景色。', text: '降水量に合わせて雨粒の数が変化。雨の夜には、街灯の光が路面にいっそう明るく映ります。' },
  { icon: Snowflake, title: '雪は、足元にも。', text: 'ゆっくり揺れながら落ちる雪。雪の強さに合わせて、砂浜や道路にもまだらな白が重なります。' },
  { icon: Wind, title: '見えない風を、見える動きに。', text: '風が強まると雲が速く流れ、雨や雪は斜めに。海には白波が立ちやすくなります。' },
  { icon: MoonStar, title: '同じ夜は、ひとつもない。', text: '日付から月の満ち欠けを近似し、海に落ちる月明かりにも反映。星の瞬きや流れ星も、小さな楽しみに。' },
  { icon: Waves, title: '待つあいだも、海は動く。', text: '沖から寄せる波、波打ち際の泡、水面のきらめき。時刻に応じた潮位の演出や、水平線を渡る船も添えました。' },
  { icon: Sparkles, title: '季節も、空気も。', text: '春の淡い桃色、夏の青、秋の赤、冬の白い青。季節に応じて空の色と昼の長さを調整し、霧や雷も描きます。' },
];

// App Store のページ（apps.ts の BusTimeApp に一本化．無ければボタンを出さない）
const BUSTIME_APP = SWIFT_APPS.find((app) => app.detailHref === '/apps/bustimeapp');
const APP_STORE_URL = BUSTIME_APP?.appStoreUrl;
const APP_STORE_NAME = BUSTIME_APP?.appStoreName;

// App Store へのボタン（新しいタブで開く）
function AppStoreLink({ className, label }: { className: string; label: string }) {
  if (!APP_STORE_URL) return null;
  return (
    <a className={className} href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">
      {label} <ArrowUpRight size={17} aria-hidden="true" />
      <span className="sr-only">（App Store・新しいタブで開きます）</span>
    </a>
  );
}

export default function BusTimeAppPage() {
  return (
    <article className={styles.page} data-product-page>
      <ProductMotion />
      <nav className={styles.localNav} aria-label="BusTimeApp ナビゲーション">
        <Link href="/#projects">← アプリ一覧</Link>
        <span>BusTimeApp</span>
        <div className={styles.localNavActions}>
          {APP_STORE_URL && <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">App Store ↗<span className="sr-only">（新しいタブで開きます）</span></a>}
          <Link href="/apps/bustimeapp/app/">Web版を開く →</Link>
          <a href="#bustime-demo">画面を見る ↓</a>
        </div>
      </nav>

      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>BUILT FOR YOUR EVERYDAY</p>
          <div className={styles.appName} data-morph-title><img src="/projects/bustimeapp.webp" width={36} height={36} alt="" data-morph-icon />BusTimeApp <span>for iPhone</span></div>
          <h1>次のバスへ。<br /><em>迷わず、まっすぐ。</em></h1>
          <p className={styles.lead}>時刻表を探す時間を、<br />出かける余裕に変えよう。</p>
          <p className={styles.bodyCopy}>現在地や時間帯から、いま必要な経路と便へ。<br />移ろう空とともに、毎日の移動に寄り添うアプリです。</p>
          <div className={styles.heroActions}>
            <AppStoreLink className={styles.primaryLink} label="App Storeで入手" />
            <Link className={APP_STORE_URL ? styles.secondaryLink : styles.primaryLink} href="/apps/bustimeapp/app/">Web版で試してみる <span aria-hidden="true">→</span></Link>
            <a className={styles.secondaryLink} href="#bustime-demo">BusTimeAppを見てみる <span aria-hidden="true">↓</span></a>
          </div>
          {APP_STORE_NAME && <p className={styles.storeNote}>App Storeでは「{APP_STORE_NAME}」の名前で配信しています（無料）。</p>}
          <p className={styles.heroNote}>企画・デザイン・Swift / SwiftUI実装：{siteConfig.displayName}</p>
        </div>
        <div className={styles.heroProducts}>
          <AppIconCube />
          <figure className={styles.heroScreen} data-morph-surface>
            <div className={styles.phone} data-morph-target>
              <img src="/projects/bustimeapp-screens/morning.webp" alt="BusTimeAppの朝のホーム画面。経路、日付と時刻、あと8分で出るおすすめの便を表示" width={840} height={1826} fetchPriority="high" />
            </div>
            <figcaption>実際のアプリ画面</figcaption>
          </figure>
        </div>
      </header>

      <section className={styles.intro} aria-labelledby="bustime-purpose">
        <p className={styles.eyebrow}>LESS SEARCHING. MORE GOING.</p>
        <h2 data-product-enter id="bustime-purpose">知りたいのは、時刻表の全部じゃない。<br /><span>「次に、どれに乗れるか。」</span></h2>
        <p>行き先を選び直し、曜日を調べ、時刻表を目で追う。その小さな手間を減らすために、経路を選ぶところから設計しました。</p>
        <div className={styles.threeColumns}>
          {[{ icon: LocateFixed, title: '経路を、先回り。', text: '現在地・時間帯・前回の行き先を手がかりに、いま見るべき経路を提案。必要なら自分で切り替えられます。' }, { icon: Layers, title: '日付の境目まで、丁寧に。', text: '土日祝や当日の残り便を考慮。午前4時の運行日境界も扱い、日付だけでは判断できない時間帯に備えます。' }, { icon: Bell, title: '確認の、その先へ。', text: '通知、Live Activity、ウィジェット、Siriへ。アプリを開いていないときの確認方法も用意しました。' }].map(({ icon: Icon, title, text }) => <div key={title} data-product-enter><Icon size={27} aria-hidden="true" /><h3>{title}</h3><p>{text}</p></div>)}
        </div>
      </section>

      <section className={styles.intro} aria-labelledby="bustime-connectivity">
        <h2 id="bustime-connectivity">使いはじめと、時刻表の更新について。</h2>
        <p>iPhoneアプリは初回にインターネットから時刻表を取得し、端末に保存します。取得後はオフラインでも保存済みのダイヤを確認できます。更新確認では前回からの変更を調べ、変更された経路だけを取得して通信量を抑えます。</p>
        <p>自動の更新確認は、前回の確認成功から6時間以上経過した起動・前面復帰・回線復帰などの際に行います。手動更新も利用できますが、配信側の10分間のキャッシュや通信状況により反映が遅れる場合があります。リアルタイムの遅延・急な運休を知らせるサービスではないため、乗車前には運行元の最新案内をご確認ください。</p>
      </section>

      <section id="bustime-demo" className={styles.demo} aria-labelledby="bustime-demo-heading">
        <DemoScene />
      </section>

      <section className={styles.featureSection} aria-labelledby="bustime-features-heading">
        <div className={styles.sectionHeading}><p className={styles.eyebrow}>MADE FOR THE WAY YOU GO</p><h2 data-product-enter id="bustime-features-heading">確かめる。備える。<br /><span>いつもの移動を、自分のペースで。</span></h2><p>時刻表から、出発前の通知まで。<br />実際の画面で、使い心地を見てみよう。</p></div>
        <FeatureGallery />
      </section>

      <section className={styles.skySection} aria-labelledby="bustime-sky-heading">
        <div className={styles.sectionHeading}><p className={styles.eyebrow}>A LITTLE WORLD, ALWAYS CHANGING</p><h2 data-product-enter id="bustime-sky-heading">いつもの道に、<br /><span>今日だけの空。</span></h2><p>朝焼けから、星が見える夜へ。<br />時計と天気に呼応する、ドット絵の小さな海辺。</p></div>
        <SkyGallery />
        <div className={styles.weatherGrid}>{weatherDetails.map(({ icon: Icon, title, text }) => <div key={title} data-product-enter><Icon size={25} aria-hidden="true" /><h3>{title}</h3><p>{text}</p></div>)}</div>
        <p className={styles.finePrint}>天気は海浜幕張駅付近のOpen-Meteoデータを使用。月齢・潮位・天体の動きは背景演出のための近似で、天文・潮汐予報ではありません。</p>
      </section>

      <section className={styles.craft} aria-labelledby="bustime-craft-heading">
        <p className={styles.eyebrow}>THOUGHTFUL, INSIDE AND OUT</p>
        <h2 data-product-enter id="bustime-craft-heading">見えないところにも、<br /><span>使い続けられる理由を。</span></h2>
        <div className={styles.craftGrid}>
          <div data-product-enter><span className={styles.number}>01 / CONSISTENCY</span><h3>どの入口からも、同じ判断。</h3><p>アプリ・通知・Live Activity・ウィジェット・Siriが、同じ時刻表と経路判断を共有。入口が増えても、判断の根拠が分かれない構成です。</p><span className={styles.tech}>WidgetKit · ActivityKit · App Intents</span></div>
          <div data-product-enter><span className={styles.number}>02 / READABILITY</span><h3>風景が変わっても、読みやすく。</h3><p>空の明るさに合わせ、文字やカードの配色も調整。夕方に文字と背景が似た明るさになることを避け、必要な情報が埋もれないようにしています。</p><span className={styles.tech}>SwiftUI · 時刻連動パレット</span></div>
          <div data-product-enter><span className={styles.number}>03 / COMFORT</span><h3>動きを減らしても、伝わる。</h3><p>「視差効果を減らす」に対応。波や星のアニメーションを静止させ、雨や雪は静止した表現として残します。見た目の楽しさと負担の少なさを両立させます。</p><span className={styles.tech}>Canvas · アクセシビリティ</span></div>
        </div>
        <ArchitectureDiagram spec={BUSTIME_ARCH_DIAGRAM} />
      </section>

      <section className={styles.closing} aria-labelledby="bustime-end-heading">
        <img src="/projects/bustimeapp.webp" alt="" width={72} height={72} loading="lazy" />
        <h2 data-product-enter id="bustime-end-heading">毎日の「乗れるかな」を、<br />小さな安心に。</h2><p>{APP_STORE_URL ? 'App Storeで配信中です。設計と実装は、ソースコードで公開しています。' : 'BusTimeAppの設計と実装を、ソースコードで公開しています。'}</p>
        <div className={styles.closingActions}>
          <AppStoreLink className={styles.primaryLink} label="App Storeで入手" />
          <Link className={APP_STORE_URL ? styles.secondaryLink : styles.primaryLink} href="/apps/bustimeapp/app/">ブラウザで使ってみる <span aria-hidden="true">→</span></Link>
          <a className={styles.secondaryLink} href={`${siteConfig.githubUrl}/BusTimeApp`} target="_blank" rel="noopener noreferrer">GitHubでソースを見る <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
        <nav className={styles.legalLinks} aria-label="規約・ポリシー">
          <Link href="/apps/bustimeapp/privacy/">プライバシーポリシー</Link>
          <Link href="/apps/bustimeapp/terms/">利用規約</Link>
        </nav>
        <Link className={styles.backLink} href="/#projects">ほかのアプリも見る →</Link>
      </section>
    </article>
  );
}

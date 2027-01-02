import type { ReactNode } from 'react';
import { IconLanding } from '../components/FallingIcons';
import { SWIFT_APPS } from '../data/apps';
import { GAME_WORKS, WEB_WORKS } from '../data/works';
import { ProfileSpecs } from './Profile';
import styles from './About.module.css';

const MAKING = [
  { label: 'iPhone・iPad・Mac アプリ', count: SWIFT_APPS.length },
  { label: 'Web サービス', count: WEB_WORKS.length },
  { label: 'ブラウザゲーム', count: GAME_WORKS.length },
] as const;

// 左に文章，右に小さな一覧を 2 つ．使っている技術と開発の軌跡は，同じ章の続きとして children で受け取る
export function About({ children }: { children: ReactNode }) {
  return (
    <section id="about" data-testid="about-section" data-scroll-actor className="home-section">
      <div className="home-inner">
        <div className="home-heading-floor">
          <h2 className="home-heading">自己紹介</h2>
          <IconLanding name="ピッとマート" />
        </div>
        <div className={styles.intro}>
          <div className={styles.text}>
            <p className={styles.statement}>ソフトウェアからハードウェアまで，幅広い開発に取り組んでいます．</p>
            <p>
              2025年6月から Swift / SwiftUI での個人開発を本格化し，iPhone・Mac 向けに{SWIFT_APPS.length}本のプロダクトを制作．
              企画から設計・実装・公開まで一貫して1人で手がけ，すべてのソースコードを GitHub に公開しています．
              C / Arduino を使ったハードウェア寄りの開発も好きです．
            </p>
            <p>
              アプリを開くひと手間も，できるだけ減らしたい．
              次のバスはホーム画面に，作業の終わりは Mac のノッチに表示しています．
            </p>
          </div>
          <div className={styles.lists}>
            <div>
              <h3>つくっているもの</h3>
              <ul>
                {MAKING.map(item => <li key={item.label}>{item.label} <span>{item.count}本</span></li>)}
              </ul>
            </div>
            <ProfileSpecs />
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

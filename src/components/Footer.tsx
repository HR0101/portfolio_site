import { Mail } from 'lucide-react';
import { GitHubIcon } from './icons/GitHubIcon';
import { siteConfig } from '../config/site';
import { SWIFT_APPS } from '../data/apps';
import { ALL_WORKS } from '../data/works';
import { FooterWordmark, JapanClock, MotionPauseButton } from './FooterMotion';
import { RollLabel } from './RollLabel';
import './Footer.css';

// 上のメニューと同じ 4 つの章と，メニューにない 2 つのページだけを並べる．
// 章の中の見出し（プロフィール・使っている技術）や作品ごとのページは，それぞれの章と ⌘K から行ける
const FOOTER_LINKS = [
  { href: '/#about', label: 'About' },
  { href: '/#featured', label: 'Featured' },
  { href: '/#works', label: 'Works' },
  { href: '/games', label: 'Games' },
  { href: '/apps/others', label: 'Other Apps' },
  { href: '/#contact', label: 'Contact' },
] as const;

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer id="footer" className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-top">
          <div className="site-footer-brand">
            <a href="/#hero">{siteConfig.displayName}<span aria-hidden="true">.</span></a>
            <p>{SWIFT_APPS.length} のアプリと {ALL_WORKS.length} の Web サービス・ゲームを公開しています．</p>
          </div>
          <nav className="site-footer-directory" aria-label="フッターナビゲーション">
            {FOOTER_LINKS.map(({ href, label }) => (
              <a key={href} href={href} className="roll-label-host"><RollLabel text={label} /></a>
            ))}
          </nav>
        </div>
        <FooterWordmark text={`${siteConfig.displayName}.`} />
        <div className="site-footer-bottom">
          <div className="site-footer-meta">
            <p>© {currentYear} {siteConfig.displayName}. Built with Next.js &amp; Tailwind CSS.</p>
            <p><kbd>⌘K</kbd> でどこへでも移動できます．</p>
          </div>
          <div className="site-footer-social">
            <MotionPauseButton />
            <JapanClock />
            {/* 幅が足りないときも，2 つのアイコンは離さずに次の行へ送る */}
            <div className="site-footer-icons">
              <a
                href={siteConfig.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub プロフィールを開く"
                className="press-effect inline-flex h-11 w-11 items-center justify-center rounded text-subtle dark:text-night-subtle hover:bg-mist dark:hover:bg-night-soft hover:text-ink dark:hover:text-night-ink hover:scale-110 hover:-rotate-6 transition-[color,background-color,transform] duration-200"
              >
                <GitHubIcon className="w-5 h-5" />
              </a>
              <a
                href={`mailto:${siteConfig.email}`}
                aria-label="メールを送る"
                className="press-effect inline-flex h-11 w-11 items-center justify-center rounded text-subtle dark:text-night-subtle hover:bg-mist dark:hover:bg-night-soft hover:text-ink dark:hover:text-night-ink hover:scale-110 hover:rotate-6 transition-[color,background-color,transform] duration-200"
              >
                <Mail className="w-5 h-5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

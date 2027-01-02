"use client";

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { GitHubIcon } from './icons/GitHubIcon';
import { siteConfig } from '../config/site';
import { useActiveSection } from '../hooks/useActiveSection';
import { subscribeToScroll } from '../lib/scrollObserver';
import './Navbar.css';

// 上のメニュー．ホームの章へ移る 4 つの文字だけにする（そのほかの入口は，フッターと ⌘K にある）
const NAV_ITEMS = [
  { id: 'about', label: 'About' },
  { id: 'featured', label: 'Featured' },
  { id: 'works', label: 'Works' },
  { id: 'contact', label: 'Contact' },
] as const;

// いま読んでいる章を見分けるための並び．メニューにない章（GitHub）では，どれにも印を付けない
const SECTION_IDS = ['hero', 'about', 'featured', 'github', 'works', 'contact'];
// この量（px）を超えて下へ動いたら，すりガラスの面を敷く
const SOLID_SCROLL_PX = 16;

export function Navbar() {
  const isHome = usePathname() === '/';
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const activeSectionId = useActiveSection(SECTION_IDS);
  const closeMenu = () => setIsMenuOpen(false);

  useEffect(() => subscribeToScroll(() => setIsScrolled(window.scrollY > SOLID_SCROLL_PX)), []);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isMenuOpen]);

  const links = NAV_ITEMS.map(item => (
    <Link
      key={item.id}
      href={isHome ? `#${item.id}` : `/#${item.id}`}
      className="nav-link"
      aria-current={isHome && activeSectionId === item.id ? 'true' : undefined}
      onClick={closeMenu}
    >
      {item.label}
    </Link>
  ));

  return (
    <header
      ref={headerRef}
      className={`site-navbar ${isScrolled || isMenuOpen ? 'is-solid' : ''}`}
      data-testid="navbar"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
      }}
    >
      <div className="navbar-bar">
        <Link href="/#hero" onClick={closeMenu} aria-label="ホームへ戻る" className="nav-home">{siteConfig.displayName}.</Link>
        <nav className="nav-links" aria-label="メインナビゲーション">{links}</nav>
        <div className="nav-actions">
          <a href={siteConfig.githubUrl} target="_blank" rel="noopener noreferrer" aria-label="GitHub プロフィールを開く" className="press-effect nav-icon">
            <GitHubIcon className="h-5 w-5" />
          </a>
          <ThemeToggle />
          <button
            ref={menuButtonRef}
            type="button"
            className="press-effect nav-icon nav-menu-button"
            aria-label={isMenuOpen ? 'メニューを閉じる' : 'メニューを開く'}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setIsMenuOpen(value => !value)}
          >
            {isMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div className={`nav-collapse ${isMenuOpen ? 'is-open' : ''}`} aria-hidden={!isMenuOpen} ref={node => { if (node) node.inert = !isMenuOpen; }}>
        <div className="nav-collapse-inner">
          <nav id="mobile-navigation" className="mobile-links" aria-label="モバイルナビゲーション">{links}</nav>
        </div>
      </div>
    </header>
  );
}

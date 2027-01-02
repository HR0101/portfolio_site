import { Mail } from 'lucide-react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { IconLanding } from '../components/FallingIcons';
import { siteConfig } from '../config/site';
import { PROFILE_FACTS, normalizeProfileFacts } from '../data/profile';
import styles from './Contact.module.css';

const { availability } = normalizeProfileFacts(PROFILE_FACTS);

// お問い合わせ．横長の面に，一文とメールを書くボタンを 1 つだけ置く
export function Contact() {
  return (
    <section id="contact" data-testid="contact-section" data-scroll-actor className="home-section">
      <div className="home-inner">
        <div className={styles.bar}>
          <IconLanding name="TeleDeck" />
          <IconLanding name="Ark Server × VideoPlayer" />
          <div>
            <h2 className="home-heading">お問い合わせ</h2>
            <p>お仕事のご相談や作品についてのご質問など，お気軽にご連絡ください．</p>
            <AvailabilityBadge availability={availability} />
          </div>
          <a href={`mailto:${siteConfig.email}`} className="home-button">
            <Mail size={18} aria-hidden="true" />
            メールを書く
          </a>
        </div>
      </div>
    </section>
  );
}

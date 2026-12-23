"use client";

import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { ArrowUpRight, Mail } from 'lucide-react';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { CopyEmailButton } from '../components/CopyEmailButton';
import { siteConfig } from '../config/site';
import { FEATURES } from '../config/features';
import { PROFILE_FACTS, normalizeProfileFacts } from '../data/profile';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import introStyles from './ContactIntro.module.css';
import './ContactMotion.css';

const profile = normalizeProfileFacts(PROFILE_FACTS);

// フォーム入力値の型
interface ContactFormValues {
  name: string;
  email: string;
  message: string;
}

// 項目ごとのエラーメッセージ（未入力・書式不正のときだけ値が入る）
type ContactFormErrors = Partial<Record<keyof ContactFormValues, string>>;

const INITIAL_FORM_VALUES: ContactFormValues = {
  name: '',
  email: '',
  message: '',
};

// メールアドレスの簡易チェック（記号を含む一般的な形式を許容する）
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 本文の最低文字数（誤送信を防ぐ目安）
const MIN_MESSAGE_LENGTH = 10;
const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_MESSAGE_LENGTH = 2000;

// 入力値を検証し，項目ごとのエラーを返す
function validateForm(values: ContactFormValues): ContactFormErrors {
  const errors: ContactFormErrors = {};

  if (!values.name.trim()) {
    errors.name = 'お名前を入力してください．';
  } else if (values.name.trim().length > MAX_NAME_LENGTH) {
    errors.name = `お名前は${MAX_NAME_LENGTH}文字以内でご入力ください．`;
  }
  if (!values.email.trim()) {
    errors.email = 'メールアドレスを入力してください．';
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'メールアドレスの形式が正しくありません．';
  } else if (values.email.trim().length > MAX_EMAIL_LENGTH) {
    errors.email = `メールアドレスは${MAX_EMAIL_LENGTH}文字以内でご入力ください．`;
  }
  if (!values.message.trim()) {
    errors.message = 'メッセージを入力してください．';
  } else if (values.message.trim().length < MIN_MESSAGE_LENGTH) {
    errors.message = `メッセージは${MIN_MESSAGE_LENGTH}文字以上でご記入ください．`;
  } else if (values.message.trim().length > MAX_MESSAGE_LENGTH) {
    errors.message = `メッセージは${MAX_MESSAGE_LENGTH}文字以内でご記入ください．`;
  }

  return errors;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p
      id={id}
      className={`${introStyles.error} rounded-lg bg-[rgb(255_245_245/0.9)] px-2.5 py-1.5 font-medium [text-shadow:none] dark:bg-[rgb(32_12_14/0.72)]`}
    >
      {message}
    </p>
  ) : null;
}

const ERROR_SHAKE_DURATION_MS = 240;
const ERROR_SHAKE_DISTANCE_PX = 4;

export function Contact() {
  const reducedMotion = usePrefersReducedMotion();
  const fieldAnimations = useRef(new Map<Element, Animation>());
  useEffect(() => {
    const animations = fieldAnimations.current;
    return () => animations.forEach((animation) => animation.cancel());
  }, []);
  useEffect(() => {
    if (reducedMotion) fieldAnimations.current.forEach((animation) => animation.cancel());
  }, [reducedMotion]);
  const [formValues, setFormValues] = useState<ContactFormValues>(INITIAL_FORM_VALUES);
  const [formErrors, setFormErrors] = useState<ContactFormErrors>({});
  // 送信操作の結果（読み上げ用に aria-live 領域へ出す）
  const [statusMessage, setStatusMessage] = useState('');

  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));
    setStatusMessage('');
    // 入力を再開したら，その項目のエラー表示は消す
    setFormErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  // バックエンドを持たないため，既定のメーラーを起動して送信する方式
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const errors = validateForm(formValues);
    setFormErrors(errors);

    if (Object.keys(errors).length > 0) {
      setStatusMessage('各項目のエラーをご確認ください．');
      // 再送信でも前の揺れを止めてやり直し，連打による積み重なりを防ぎます．
      if (!reducedMotion) {
        const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim();
        Object.keys(errors).forEach((fieldName) => {
          const field = document.getElementById(`contact-${fieldName}`);
          if (!field || typeof field.animate !== 'function') return;
          fieldAnimations.current.get(field)?.cancel();
          const distance = ERROR_SHAKE_DISTANCE_PX;
          const animation = field.animate(
            [0, -distance, distance, -distance / 2, 0].map((offset) => ({ transform: `translateX(${offset}px)` })),
            { duration: ERROR_SHAKE_DURATION_MS, easing: easing || 'ease-out' },
          );
          fieldAnimations.current.set(field, animation);
        });
      }
      // 最初のエラー項目へフォーカスを移す
      const firstErrorField = (Object.keys(errors) as (keyof ContactFormValues)[])[0];
      const field = document.getElementById(`contact-${firstErrorField}`);
      field?.focus({ preventScroll: true });
      // 固定ヘッダーの下にラベルも収めるため，入力欄の scroll-margin を使う．
      field?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      return;
    }

    const subject = encodeURIComponent(
      `【ポートフォリオ】${formValues.name} 様からのお問い合わせ`,
    );
    const body = encodeURIComponent(
      `お名前: ${formValues.name}\nメールアドレス: ${formValues.email}\n\n${formValues.message}`,
    );
    window.location.href = `mailto:${siteConfig.email}?subject=${subject}&body=${body}`;
    setStatusMessage(
      'メールソフトで内容を確認してから送信してください．開かない場合は，記載のメールアドレスへ直接ご連絡ください．',
    );
  };

  return (
    <section id="contact" data-testid="contact-section" className="scroll-mt-24 relative isolate">
      <div className="max-w-[1120px] mx-auto px-6 relative z-[1]">
        <SurfaceCard variant="float">
          <SectionHeading
            label="07. Contact"
            title="お問い合わせ"
            description="お仕事のご相談や作品についてのご質問など，お気軽にご連絡ください．"
          />
        </SurfaceCard>

        <SurfaceCard variant="float" className={introStyles.layout}>
          <div className={introStyles.info}>
            <AvailabilityBadge availability={profile.availability} />
            {FEATURES.contactIntro && (
              <div className={introStyles.intro} data-testid="contact-entry">
                <h3>相談できること</h3>
                <p>Swift / SwiftUI による iPhone・Mac アプリ開発や，<span className="whitespace-nowrap">TypeScript / Next.js</span> による Web サービス制作．</p>
                <p>Python での自動化や C / Arduino を使った電子工作，ゲームづくりのご相談も歓迎です．</p>
                <p className={introStyles.methods}>メール・GitHub・フォームからご連絡いただけます．</p>
              </div>
            )}

            <div className={introStyles.links}>
              <div className={introStyles.email}>
                <a href={`mailto:${siteConfig.email}`} className="portfolio-text-link">
                  <Mail size={18} aria-hidden="true" />
                  {siteConfig.email}
                </a>
                <CopyEmailButton email={siteConfig.email} />
              </div>
              <a className="portfolio-text-link" href={siteConfig.githubUrl} target="_blank" rel="noopener noreferrer">
                <GitHubIcon className="h-[18px] w-[18px]" />
                github.com/{siteConfig.githubUsername}
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
              {profile.socialLinks?.map((link) => (
                <a key={link.url} href={link.url} className="portfolio-text-link" target="_blank" rel="noopener noreferrer">
                  {link.name}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className={introStyles.form} noValidate>
            <div>
              <label htmlFor="contact-name">
                お名前
              </label>
              <input
                id="contact-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={MAX_NAME_LENGTH}
                value={formValues.name}
                onChange={handleChange}
                placeholder="山田 太郎"
                aria-invalid={Boolean(formErrors.name)}
                aria-describedby={formErrors.name ? 'contact-name-error' : undefined}
                required
              />
              <FieldError id="contact-name-error" message={formErrors.name} />
            </div>
            <div>
              <label htmlFor="contact-email">
                メールアドレス
              </label>
              <input
                id="contact-email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                maxLength={MAX_EMAIL_LENGTH}
                value={formValues.email}
                onChange={handleChange}
                placeholder="example@example.com"
                aria-invalid={Boolean(formErrors.email)}
                aria-describedby={formErrors.email ? 'contact-email-error' : undefined}
                required
              />
              <FieldError id="contact-email-error" message={formErrors.email} />
            </div>
            <div>
              <label htmlFor="contact-message">
                メッセージ
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={5}
                maxLength={MAX_MESSAGE_LENGTH}
                value={formValues.message}
                onChange={handleChange}
                placeholder="ご相談やご質問の内容"
                aria-invalid={Boolean(formErrors.message)}
                aria-describedby={
                  formErrors.message
                    ? 'contact-message-hint contact-message-error'
                    : 'contact-message-hint'
                }
                required
              />
              <p
                id="contact-message-hint"
                className={`${introStyles.hint} rounded-lg bg-[rgb(244_249_250/0.84)] px-2.5 py-1 font-medium [--site-muted:var(--site-ink)] [text-shadow:none] dark:bg-transparent dark:px-0 dark:py-0 dark:font-normal dark:[--site-muted:var(--float-muted)] dark:[text-shadow:var(--float-halo)]`}
              >
                <span>{MIN_MESSAGE_LENGTH}文字以上</span>
                <span>{formValues.message.length} / {MAX_MESSAGE_LENGTH}文字</span>
              </p>
              <FieldError id="contact-message-error" message={formErrors.message} />
            </div>

            <div>
              <button type="submit" className={introStyles.submit}>
                メールソフトで確認する
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
              <p
                role="status"
                aria-live="polite"
                className={`${introStyles.status} rounded-lg bg-[rgb(244_249_250/0.88)] px-3 py-2 font-medium text-ink [text-shadow:none] empty:hidden dark:bg-transparent dark:px-0 dark:py-0 dark:font-normal dark:text-night-ink dark:[text-shadow:var(--float-halo)]`}
              >
                {statusMessage}
              </p>
            </div>
          </form>
        </SurfaceCard>
      </div>
    </section>
  );
}

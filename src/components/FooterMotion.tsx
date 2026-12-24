"use client";

import { Pause, Play, SunMoon } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useInView } from '../hooks/useInView';
import { createParticleWordmark, WORDMARK_PARTICLE_PADDING } from '../lib/particleWordmarkCanvas';
import { isMotionPaused, subscribeMotionPreference, toggleMotionPaused } from '../lib/motionPreference';
import { getJapanHour, getTimeBandAt, TIME_BAND_LABELS, type TimeBand } from '../lib/world/timeOfDay';
import { cycleWorldTimeTrial, getWorldTime, subscribeWorldTime } from '../lib/world/worldClock';

// ワードマークが画面にこの割合だけ入ったら文字を起こし始める
const WORDMARK_IN_VIEW_THRESHOLD = 0.35;
// 時計を更新する間隔の基準（1分）
const MS_PER_MINUTE = 60_000;
// 分の切り替わりよりわずかに遅らせ，表示が前の分のまま残らないようにする
const CLOCK_TICK_MARGIN_MS = 50;

// 日本時間の「時:分」（24時間表記）
const JAPAN_TIME_FORMATTER = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// フッターの大きな名前．マウスでなぞると点がほどけ，元の字形へ戻る．
// 名前はすぐ上のリンクで読めるため，この飾りは読み上げから外す
export function FooterWordmark({ text }: { text: string }) {
  const { ref, isInView } = useInView<HTMLDivElement>(WORDMARK_IN_VIEW_THRESHOLD);
  const textRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const characters = Array.from(text);

  useEffect(() => {
    const wordmark = ref.current;
    const fallbackText = textRef.current;
    const canvas = canvasRef.current;
    if (!wordmark || !fallbackText || !canvas) return;
    const enabled = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px) and (prefers-reduced-motion: no-preference)');
    let dispose = () => {};
    const setup = () => {
      dispose();
      if (!enabled.matches) return;
      dispose = createParticleWordmark(wordmark, fallbackText, canvas);
    };
    setup(); enabled.addEventListener('change', setup);
    return () => { dispose(); enabled.removeEventListener('change', setup); };
  }, [ref, text]);

  return (
    <div ref={ref} className={`footer-wordmark ${isInView ? 'is-visible' : ''}`} aria-hidden="true">
      <div ref={textRef} className="footer-wordmark-text">
        {characters.map((character, index) => (
          <span
            key={`${character}-${index}`}
            className={`footer-wordmark-char ${index === characters.length - 1 ? 'is-accent' : ''}`}
            style={{ '--char-index': index } as CSSProperties}
          >
            <span className="footer-letter" data-footer-letter>{character === ' ' ? ' ' : character}</span>
          </span>
        ))}
      </div>
      <canvas
        ref={canvasRef}
        className="footer-wordmark-canvas"
        style={{ '--particle-padding': `${WORDMARK_PARTICLE_PADDING}px` } as CSSProperties}
      />
    </div>
  );
}

// いまの日本時間を分単位で表示する時計．分が変わると数字が下から差し替わる．
// 押すと，路地・惑星・名前の光の時間帯を順に試せる（明け方 05:30 → 昼 12:00 → 夕暮れ 17:30 → 夜 22:00 の順に今の次から回り，5 回目で今に戻る）
export function JapanClock() {
  // サーバーとブラウザで時刻がずれて表示が食い違わないよう，時刻は表示後に入れる
  const [time, setTime] = useState<string | null>(null);
  // 試している時間帯（null は今）と，読み上げに使う今の時間帯の名前
  const [trial, setTrial] = useState<{ band: TimeBand | null; text: string } | null>(null);
  const [bandLabel, setBandLabel] = useState<string>('');

  useEffect(() => {
    let timeoutId = 0;
    const tick = () => {
      const now = new Date();
      setTime(JAPAN_TIME_FORMATTER.format(now));
      setBandLabel(TIME_BAND_LABELS[getWorldTime().band]);
      // 次の分の切り替わりに合わせて更新する
      const untilNextMinute = MS_PER_MINUTE - (now.getTime() % MS_PER_MINUTE);
      timeoutId = window.setTimeout(tick, untilNextMinute + CLOCK_TICK_MARGIN_MS);
    };
    tick();
    // ほかの部品・ページで試していた時間帯があれば，リアルタイムに同期する
    const syncWorld = () => {
      const world = getWorldTime();
      setTrial(world.trialBand ? { band: world.trialBand, text: world.clockText } : null);
      setBandLabel(TIME_BAND_LABELS[world.trialBand ?? getTimeBandAt(getJapanHour(new Date()))]);
    };
    syncWorld();
    const unsubscribeWorld = subscribeWorldTime(syncWorld);
    return () => {
      window.clearTimeout(timeoutId);
      unsubscribeWorld();
    };
  }, []);

  const onPress = () => {
    cycleWorldTimeTrial();
    const world = getWorldTime();
    setTrial(world.trialBand ? { band: world.trialBand, text: world.clockText } : null);
    setBandLabel(TIME_BAND_LABELS[world.trialBand ?? getTimeBandAt(getJapanHour(new Date()))]);
  };

  const shown = trial?.text ?? time;
  const [hours, minutes] = (shown ?? '--:--').split(':');
  const label = trial?.band
    ? `時間帯を切り替える．いまは${TIME_BAND_LABELS[trial.band]}を試しています`
    : `時間帯を切り替える．いまは${bandLabel || '日本時間'}`;

  return (
    <p className="footer-clock">
      <button type="button" className="footer-clock-button press-effect" onClick={onPress} aria-label={label} data-time-trial={trial?.band ?? undefined}>
        <span className="footer-clock-label">日本時間</span>
        <time className="footer-clock-time" dateTime={shown ?? undefined}>
          <span key={`h-${hours}`} className="footer-clock-digits">{hours}</span>
          <span className="footer-clock-colon">:</span>
          <span key={`m-${minutes}`} className="footer-clock-digits">{minutes}</span>
        </time>
        {/* 押せることが分かるよう，今の時間帯の名前としるしを添える（2026-12-02．ユーザー「どこを押せばよいか分からない」） */}
        <span className="footer-clock-band" aria-hidden="true">
          <SunMoon size={14} strokeWidth={1.5} />
          {trial?.band ? TIME_BAND_LABELS[trial.band] : bandLabel}
        </span>
      </button>
    </p>
  );
}

// 背景の水溜まり・惑星・3D粒子・連続 CSS アニメを一時停止／再開するスイッチ（WCAG 2.2.2）
export function MotionPauseButton() {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const sync = () => setPaused(isMotionPaused());
    sync();
    return subscribeMotionPreference(sync);
  }, []);

  return (
    <button
      type="button"
      className="footer-motion-button press-effect"
      onClick={() => setPaused(toggleMotionPaused())}
      aria-pressed={paused}
      aria-label={paused ? '背景の動きを再開する' : '背景の動きを一時停止する'}
      data-motion-paused={paused ? 'true' : undefined}
      data-testid="motion-pause-button"
    >
      <span className="icon-crossfade" aria-hidden="true">
        <span className="icon-crossfade-layer" data-active={!paused}>
          <Pause size={13} strokeWidth={1.6} />
        </span>
        <span className="icon-crossfade-layer" data-active={paused}>
          <Play size={13} strokeWidth={1.6} />
        </span>
      </span>
      <span>{paused ? '動きを再開' : '動きを止める'}</span>
    </button>
  );
}

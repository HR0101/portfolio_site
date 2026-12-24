// 次の作品へのリンクに使う，雨粒と二重の波紋．
export function RippleGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6">
      <ellipse cx="16" cy="22" rx="14" ry="5.5" opacity=".55" />
      <ellipse cx="16" cy="21.5" rx="7" ry="2.5" />
      <path d="M16 3C15 5 12 9 12 11a4 4 0 0 0 8 0c0-2-3-6-4-8Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
